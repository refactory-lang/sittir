// Usage: node run.mts <out-dir> <tree> <corpora-dir> <grammar> [<batches>] [<rounds>]
// Rounds of the corpus reference over <grammar>'s corpora that admit.mjs
// admitted in <corpora-dir>, each admitted manifest copied into <out-dir> for
// the summary. Each round runs, for each corpus, fresh processes: semmetree
// (built at <tree>) in object and in arena storage and the arena whole read's
// native call alone (deep-read), each timing <batches> batches
// (reference-worker.mjs); for typescript also oxfmt's format(), as another
// worker, and oxlint. The order rotates by round and reverses on odd rounds.
// oxlint runs as its command from <tree>'s node_modules, single-threaded, from
// the corpus directory over the admitted files' paths, <batches> times; each run
// is paired with a run of the same command over one empty file from an empty
// directory, its startup. Each oxlint run records its wall time, peak RSS
// (peak-rss.mts) and the time oxlint reports for itself. When WALK names a built
// walk probe for <grammar>, each round also runs its timing mode (tree-sitter's
// parse, a TreeCursor walk into flat rows and the tree's drop, <batches>
// passes), and after the rounds its memory mode once per corpus
// (<corpus>-walk-memory.json). Each receipt records the one-minute load beside
// the process. A corpus with no admitted file is not measured. Defaults: 10
// batches, 5 rounds.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, copyFileSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { cpuModel } from '../../arena-benchmark-cpu.mjs';
import { oxlintOf } from './corpus.mjs';

interface Manifest {
	readonly name: string;
	readonly grammar: string;
	readonly url: string;
	readonly commit: string;
	readonly license: string;
	readonly files: readonly { readonly path: string; readonly bytes: number }[];
	readonly refused: readonly unknown[];
}

const here = path.dirname(fileURLToPath(import.meta.url));
const [outArg, treeArg, corporaArg, grammar, batchesArg = '10', roundsArg = '5'] = process.argv.slice(2);
assert(grammar !== undefined, 'usage: run.mts <out-dir> <tree> <corpora-dir> <grammar> [<batches>] [<rounds>]');
const out = path.resolve(outArg!);
const tree = path.resolve(treeArg!);
const corpora = path.resolve(corporaArg!);
const batches = Number(batchesArg);
const rounds = Number(roundsArg);
const walk = process.env['WALK'];
const treeSitter = /^tree-sitter = "=([^"]+)"/m.exec(readFileSync(path.join(here, 'walk/Cargo.toml'), 'utf8'))![1];
const TOOLS = ['object', 'arena', 'deep-read', ...(grammar === 'typescript' ? ['oxfmt', 'oxlint'] : []), ...(walk ? ['walk'] : [])];
const OXLINT_FLAGS = ['--threads=1', '--silent', '--disable-nested-config', '--no-ignore'];
const REPORT = /Found (\d+) warnings? and (\d+) errors?\.\s*Finished in ([\d.]+)(ms|s) on (\d+) files? with (\d+) rules/;
const env = { ...process.env, NODE_ENV: 'production' };
const cpu = cpuModel();
const now = (): string => new Date().toISOString();
const writeJson = (file: string, value: unknown, indent = 1): void => writeFileSync(file, `${JSON.stringify(value, null, indent)}\n`);

mkdirSync(out, { recursive: true });
const empty = path.join(out, 'oxlint-empty');
const oxlint = TOOLS.includes('oxlint') ? oxlintOf(tree) : undefined;
if (oxlint) {
	mkdirSync(empty, { recursive: true });
	writeFileSync(path.join(empty, 'empty.ts'), '');
}

const manifests = readdirSync(corpora)
	.filter((file) => file.endsWith('.admitted.json'))
	.sort()
	.map((file) => ({ file: path.join(corpora, file), manifest: JSON.parse(readFileSync(path.join(corpora, file), 'utf8')) as Manifest }))
	.filter(({ manifest }) => manifest.grammar === grammar);
assert(manifests.length, `no admitted ${grammar} corpus in ${corpora}`);
for (const { file } of manifests) copyFileSync(file, path.join(out, path.basename(file)));
const measured = manifests.filter(({ manifest }) => manifest.files.length);

const receipts: object[] = [];
writeJson(path.join(out, 'receipts.json'), receipts, 2);
const start = now();

function orderOf(index: number): string[] {
	const k = index % TOOLS.length;
	const order = [...TOOLS.slice(k), ...TOOLS.slice(0, k)];
	return index % 2 ? order.reverse() : order;
}

function logged(command: readonly string[], cwd: string, extra: NodeJS.ProcessEnv, label: string): number {
	const stdout = openSync(path.join(out, `${label}.stdout.txt`), 'w');
	const stderr = openSync(path.join(out, `${label}.stderr.txt`), 'w');
	try {
		const result = spawnSync(command[0]!, command.slice(1), { cwd, env: { ...env, ...extra }, stdio: ['ignore', stdout, stderr] });
		if (result.error) throw result.error;
		return result.status ?? 1;
	} finally {
		closeSync(stdout);
		closeSync(stderr);
	}
}

const outputOf = (label: string, stream: 'stdout' | 'stderr'): string => readFileSync(path.join(out, `${label}.${stream}.txt`), 'utf8');

function timed(args: readonly string[], cwd: string, label: string) {
	const rssFile = path.join(out, `${label}.rss.txt`);
	const began = performance.now();
	const exit = logged(['node', '--import', path.join(here, 'peak-rss.mts'), ...args], cwd, { PEAK_RSS_OUT: rssFile }, label);
	const wallMs = performance.now() - began;
	const text = outputOf(label, 'stdout') + outputOf(label, 'stderr');
	const report = REPORT.exec(text);
	assert(report, `${label}: no oxlint report in ${JSON.stringify(text.slice(-400))}`);
	const [, warnings, errors, took, unit, files, rules] = report;
	return {
		wallMs,
		peakRssMB: Number(readFileSync(rssFile, 'utf8')) / 1024,
		reportedMs: Number(took) * (unit === 's' ? 1000 : 1),
		files: Number(files),
		rules: Number(rules),
		warnings: Number(warnings),
		errors: Number(errors),
		exit
	};
}

function runOxlint(manifest: Manifest, label: string): void {
	const paths = manifest.files.map((file) => file.path);
	const command = [oxlint!.bin, ...OXLINT_FLAGS];
	const samples = [];
	let signature: object | undefined;
	for (let i = 0; i < batches; i++) {
		const lint = timed([...command, ...paths], path.join(corpora, manifest.name), `${label}-lint-${i}`);
		const startup = timed([...command, 'empty.ts'], empty, `${label}-startup-${i}`);
		assert.equal(lint.files, paths.length, `oxlint linted ${lint.files} of ${paths.length} files`);
		const current = { files: lint.files, rules: lint.rules, warnings: lint.warnings, errors: lint.errors, exit: lint.exit };
		if (signature) assert.deepEqual(current, signature, 'oxlint changed its report');
		signature = current;
		samples.push({ lintMs: lint.wallMs, startupMs: startup.wallMs, reportedMs: lint.reportedMs, peakRssMB: lint.peakRssMB, startupPeakRssMB: startup.peakRssMB });
	}
	writeJson(path.join(out, `${label}.json`), {
		at: now(),
		tree,
		tool: 'oxlint',
		version: oxlint!.version,
		corpus: manifest.name,
		commit: manifest.commit,
		files: paths.length,
		bytes: manifest.files.reduce((total, file) => total + file.bytes, 0),
		node: process.version,
		cpu,
		loadAverage: os.loadavg(),
		protocol: `oxlint ${OXLINT_FLAGS.join(' ')} over the admitted paths from the corpus directory, each run paired with the same command over one empty file from an empty directory (startup); wall time, peak RSS and oxlint's own reported time per run.`,
		signature,
		samples
	});
}

function runWalk(mode: 'timing' | 'memory', manifest: Manifest, label: string) {
	const list = path.join(out, `${manifest.name}.files.txt`);
	writeFileSync(list, manifest.files.map((file) => `${file.path}\n`).join(''));
	const result = path.join(out, `${label}.json`);
	const command = [walk!, mode, path.join(corpora, manifest.name), list, ...(mode === 'timing' ? [String(batches)] : []), result];
	const code = logged(command, process.cwd(), {}, label);
	if (code === 0) {
		const probed = JSON.parse(readFileSync(result, 'utf8')) as { files: number };
		assert.equal(probed.files, manifest.files.length, `walk read ${probed.files} of ${manifest.files.length} files`);
		writeJson(result, { at: now(), tree, tool: 'walk', version: treeSitter, corpus: manifest.name, commit: manifest.commit, node: process.version, cpu, loadAverage: os.loadavg(), ...probed });
	}
	return { command, code };
}

function worker(tool: string, file: string, manifest: Manifest, round: number): void {
	const label = `${manifest.name}-${tool}-${round}`;
	const load1 = os.loadavg()[0]!;
	const began = now();
	let command: string[];
	let code = 0;
	if (tool === 'oxlint') {
		command = ['oxlint', ...OXLINT_FLAGS];
		runOxlint(manifest, label);
	} else if (tool === 'walk') {
		({ command, code } = runWalk('timing', manifest, label));
	} else {
		command = ['node', '--expose-gc', path.join(here, 'reference-worker.mjs'), tree, file, path.join(out, `${label}.json`), tool, String(batches)];
		code = logged(command, tree, {}, label);
	}
	receipts.push({ tool, corpus: manifest.name, round, load1, start: began, end: now(), command: command.slice(0, 6), exitCode: code, result: `${label}.json` });
	writeJson(path.join(out, 'receipts.json'), receipts, 2);
	console.log(label, code, `load1=${load1.toFixed(2)}`);
	if (code) {
		process.stderr.write(outputOf(label, 'stderr'));
		process.exit(code);
	}
}

for (let round = 0; round < rounds; round++) for (const { file, manifest } of measured) for (const tool of orderOf(round)) worker(tool, file, manifest, round);
if (walk)
	for (const { manifest } of measured) {
		const label = `${manifest.name}-walk-memory`;
		const { code } = runWalk('memory', manifest, label);
		console.log(label, code);
		if (code) {
			process.stderr.write(outputOf(label, 'stderr'));
			process.exit(code);
		}
	}
writeJson(
	path.join(out, 'complete.json'),
	{
		start,
		end: now(),
		cpu,
		node: process.version,
		tree,
		batches,
		rounds,
		workers: receipts.length,
		corpora: manifests.map(({ manifest }) => ({
			name: manifest.name,
			url: manifest.url,
			commit: manifest.commit,
			license: manifest.license,
			files: manifest.files.length,
			bytes: manifest.files.reduce((total, file) => total + file.bytes, 0),
			refused: manifest.refused.length
		}))
	},
	2
);
