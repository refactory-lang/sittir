import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import {
	inFunction,
	RANGE_CONTEXTS,
	RANGE_TEXTS,
	rangeStatement,
	readingKey,
	type RangeContext,
	type RangeReadings
} from '../census/rust-ranges.ts';

const FIXTURE = resolve(import.meta.dirname, '../../tests/__fixtures__/rust-ranges.json');
const PROCESSES = 5;
const run = promisify(execFile);

function rangesIn(tree: string, source: string): readonly string[] {
	const lines = tree.split('\n');
	return lines.flatMap((line, at) => {
		const indent = /^(\s*)kind: Range\($/.exec(line)?.[1];
		if (indent === undefined) return [];
		const end = lines.indexOf(`${indent}),`, at);
		if (!/^\s*(HalfOpen|Closed),$/.test(lines[end - 1]!)) return [];
		const span = lines.slice(end).find((below) => below.startsWith(`${indent}span: `))!;
		const [, from, to] = /:\d+:(\d+): \d+:(\d+)/.exec(span)!;
		return [source.slice(Number(from) - 1, Number(to) - 1)];
	});
}

async function rustcRanges(folder: string, name: number, statement: string): Promise<readonly string[] | undefined> {
	const source = inFunction(statement);
	const file = join(folder, `${name}.rs`);
	writeFileSync(file, source);
	try {
		const { stdout } = await run('rustc', ['--edition', '2024', '-Z', 'unpretty=ast-tree', file], {
			env: { ...process.env, RUSTC_BOOTSTRAP: '1' },
			maxBuffer: 1 << 26
		});
		return rangesIn(stdout, source);
	} catch {
		return undefined;
	}
}

const rows = (held: Readonly<Record<string, unknown>>): string =>
	Object.entries(held)
		.map(([key, value]) => `\n\t\t${JSON.stringify(key)}: ${JSON.stringify(value)}`)
		.join(',');

const printed = ({ rustc, ranges, statements }: RangeReadings): string =>
	`{\n\t"rustc": ${JSON.stringify(rustc)},\n\t"ranges": {${rows(ranges)}\n\t},\n\t"statements": {${rows(statements)}\n\t}\n}\n`;

const recorded = JSON.parse(readFileSync(FIXTURE, 'utf8')) as RangeReadings;
const folder = mkdtempSync(join(tmpdir(), 'rust-ranges-'));
try {
	const jobs = [
		...RANGE_TEXTS.flatMap((range) =>
			RANGE_CONTEXTS.map((context) => ({ range, context, statement: rangeStatement(range, context) }))
		),
		...Object.keys(recorded.statements).map((statement) => ({ range: undefined, context: undefined, statement }))
	];
	const answers: (readonly string[] | undefined)[] = [];
	const rest = jobs.entries();
	await Promise.all(
		Array.from({ length: PROCESSES }, async () => {
			for (const [at, { statement }] of rest) answers[at] = await rustcRanges(folder, at, statement);
		})
	);
	const ranges: Record<string, Record<string, RangeContext[]>> = {};
	const statements: Record<string, readonly string[]> = {};
	for (const [at, { range, context, statement }] of jobs.entries()) {
		const answer = answers[at];
		if (answer === undefined) {
			if (range === undefined)
				throw new Error(`rustc refuses ${JSON.stringify(statement)}: take it out of the statements`);
			continue;
		}
		if (range === undefined) statements[statement] = answer;
		else ((ranges[range] ??= {})[readingKey(answer)] ??= []).push(context!);
	}
	const { stdout } = await run('rustc', ['--version']);
	writeFileSync(FIXTURE, printed({ rustc: stdout.trim(), ranges, statements }));
	console.log(
		`${stdout.trim()}: ${answers.filter((answer) => answer !== undefined).length} of ${jobs.length} statements read`
	);
} finally {
	rmSync(folder, { recursive: true });
}
