import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadCorpusEntries } from '@semmetree/codegen/corpus';
import { inputExceptions } from '../portable/input-census.ts';
import { parsePerf, thisHost, workerCommand, type Command } from './paired-launch.ts';

const WORKER = `import { readFileSync } from 'node:fs';
const [language, sources, rounds] = process.argv.slice(1);
const engine = await (await import(language)).default.createEngine({ api: 'portable' });
const reads = JSON.parse(readFileSync(sources, 'utf8')).map((source) => {
	try {
		const read = engine.parse(source);
		engine.build.file(read);
		return read;
	} catch {}
});
const built = reads.filter((read) => read !== undefined);
for (let round = 0; round < Number(rounds); round++) for (const read of built) engine.build.file(read);
console.log(JSON.stringify(reads.flatMap((read, i) => (read === undefined ? [] : [i]))));
`;

interface Counted {
	readonly instructions: number;
	readonly output: string;
}

const succeeded = ({ command, args }: Command): { readonly stdout: string; readonly stderr: string } => {
	const { status, stdout, stderr, error } = spawnSync(command, [...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
	if (error !== undefined) throw error;
	if (status !== 0) throw new Error(`${command} failed: ${stderr.slice(0, 2_000)}`);
	return { stdout, stderr };
};

export function instructionsRetired(args: readonly string[], scratch: string): Counted {
	const counted = (instructions: number | null | undefined, output: string): Counted => {
		if (instructions === null || instructions === undefined || !Number.isFinite(instructions)) throw new Error('this machine counted no instructions retired');
		return { instructions, output };
	};
	if (process.platform === 'darwin') {
		const { stdout, stderr } = succeeded({ command: '/usr/bin/time', args: ['-l', process.execPath, ...args] });
		return counted(Number(/(\d+)\s+instructions retired/.exec(stderr)?.[1]), stdout);
	}
	const failure = process.platform === 'linux' ? thisHost.perf() : `instructions retired are counted on macOS and Linux, not on ${process.platform}`;
	if (failure !== null) throw new Error(failure);
	const perfOutput = join(scratch, 'perf.csv');
	const { stdout } = succeeded(workerCommand(process.execPath, args, { cpus: null, perfOutput }));
	return counted(parsePerf(readFileSync(perfOutput, 'utf8')).instructions, stdout);
}

const median = (values: readonly number[]): number => {
	const sorted = [...values].sort((a, b) => a - b);
	const half = sorted.length >> 1;
	return sorted.length % 2 === 1 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
};

export interface BuildInstructions {
	readonly grammar: string;
	readonly sources: number;
	readonly base: readonly number[];
	readonly other: readonly number[];
	readonly ratio: number;
}

export interface BuildInstructionsOptions {
	readonly base: string;
	readonly other: string;
	readonly grammars?: readonly string[];
	readonly pairs?: number;
	readonly rounds?: number;
}

export function buildInstructions(grammar: string, { base, other, pairs = 4, rounds = 20 }: BuildInstructionsOptions): BuildInstructions | undefined {
	for (const [name, count] of Object.entries({ pairs, rounds })) if (!Number.isInteger(count) || count < 1) throw new Error(`${name} is ${count}: it must be a whole number of 1 or more`);
	const scratch = mkdtempSync(join(tmpdir(), 'semmetree-build-instructions-'));
	try {
		const languages = [base, other].map((tree) => {
			const language = join(resolve(tree), 'packages', grammar, 'dist', 'index.js');
			if (!existsSync(language)) throw new Error(`${language} isn't there: build the packages of ${tree} first`);
			return language;
		});
		const file = join(scratch, 'sources.json');
		const work = (language: string, times: number): Counted => instructionsRetired(['--single-threaded', '--input-type=module', '--eval', WORKER, language, file, String(times)], scratch);
		const every = loadCorpusEntries(grammar).map(({ source }) => source);
		writeFileSync(file, JSON.stringify(every));
		const [byBase, byOther] = languages.map((language) => new Set<number>(JSON.parse(work(language, 0).output))) as [Set<number>, Set<number>];
		const sources = every.filter((_, i) => byBase.has(i) && byOther.has(i));
		if (sources.length === 0) return undefined;
		writeFileSync(file, JSON.stringify(sources));
		const counts = languages.map((): number[] => []) as [number[], number[]];
		for (let pair = 0; pair < pairs; pair++) for (const [i, language] of languages.entries()) counts[i]!.push((work(language, rounds).instructions - work(language, 0).instructions) / rounds);
		return { grammar, sources: sources.length, base: counts[0], other: counts[1], ratio: median(counts[1]) / median(counts[0]) };
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}

const millions = (counts: readonly number[]): string => counts.map((count) => (count / 1e6).toFixed(1)).join(' ');

export function run(options: BuildInstructionsOptions): number {
	for (const grammar of options.grammars ?? Object.keys(inputExceptions())) {
		const measured = buildInstructions(grammar, options);
		if (measured === undefined) {
			process.stdout.write(`${grammar}: the two checkouts build no whole corpus source in common\n`);
			continue;
		}
		const { sources, base, other, ratio } = measured;
		process.stdout.write(`${grammar}: ${sources} corpus sources, millions of instructions a round: base ${millions(base)}, other ${millions(other)}; other/base ${ratio.toFixed(3)}\n`);
	}
	return 0;
}
