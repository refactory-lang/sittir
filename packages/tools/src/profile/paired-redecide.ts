import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { noiseHistoryPath, readNoiseHistory, type NoiseEntry } from './paired-history.ts';
import { PairTally, floorOf, rechecked, rowSummaries, valueTable, valuesOf } from './paired-rows.ts';
import { summaryMarkdown, type PairedSummary, type Receipt, type RowDecision, type RowSummary } from './paired.ts';
import type { WorkerResult } from './paired-worker.ts';

export interface RowChange {
	readonly versus: string;
	readonly grammar: string;
	readonly row: string;
	readonly from: RowDecision;
	readonly fromPairs: number;
	readonly to: RowDecision;
	readonly toPairs: number;
}

const json = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

const distinct = <T>(items: readonly T[], keyOf: (item: T) => string): T[] => [...new Map(items.map((item) => [keyOf(item), item])).values()];

const keyOfRow = (row: RowSummary): string => `${row.versus} ${row.grammar} ${row.row}`;

function redecidedMarkdown(summary: PairedSummary, changes: readonly RowChange[]): string {
	const note = [
		'# Paired run',
		'',
		"Decided again from a finished run's receipts and raw samples; nothing was measured.",
		'',
		'## Decisions that changed',
		'',
		'| grammar | row | versus | was | on pairs | now | on pairs |',
		'|---|---|---|---|---|---|---|',
		...changes.map((c) => `| ${c.grammar} | ${c.row} | ${c.versus} | ${c.from} | ${c.fromPairs} | ${c.to} | ${c.toPairs} |`),
		''
	].join('\n');
	return summaryMarkdown(summary).replace('# Paired run\n', () => note);
}

export function redecide(from: string, into: string, seed = 1): RowChange[] {
	const summary = json<PairedSummary>(join(from, 'summary.json'));
	const receipts = json<Receipt[]>(join(from, 'receipts.json'));
	const beside = join(from, 'noise-history.jsonl');
	const historyPath = existsSync(beside) ? beside : noiseHistoryPath(resolve(from));
	const history = readNoiseHistory(historyPath);
	if (!history.length) throw new Error(`no noise history at ${historyPath}, so no row has the floor the run decided it on`);
	const result = (receipt: Receipt): WorkerResult => json<WorkerResult>(join(from, 'results', receipt.result.split('/results/')[1]!));
	const controlled = new Map<string, string>();
	for (const receipt of receipts) if (receipt.aa && !controlled.has(receipt.kind)) controlled.set(receipt.kind, receipt.grammar);
	const comparisons = [...new Set(receipts.flatMap((receipt) => (receipt.versus === null ? [] : [receipt.versus])))];
	const before = (start: string | undefined): NoiseEntry[] => history.filter((entry) => start === undefined || entry.at <= start);
	const rows: RowSummary[] = [];
	const values = valueTable();
	comparisons.forEach((versus, at) => {
		const [otherName, baseName] = versus.split('/') as [string, string];
		const paired = receipts.filter((receipt) => receipt.versus === versus && !receipt.aa);
		const opening = before(paired[0]?.start);
		const closing = before(receipts.find((receipt) => receipt.versus === comparisons[at + 1])?.start);
		for (const { kind, grammar } of distinct(paired, (receipt) => `${receipt.kind} ${receipt.grammar}`)) {
			const held = paired.filter((receipt) => receipt.kind === kind && receipt.grammar === grammar);
			const recorded = new Set(summary.rows.filter((row) => row.versus === versus && row.kind === kind && row.grammar === grammar).map((row) => row.row));
			const tally = new PairTally();
			for (const pair of [...new Set(held.map((receipt) => receipt.pair))].sort((a, b) => a - b)) {
				const both = held.filter((receipt) => receipt.pair === pair);
				const base = both.find((receipt) => receipt.version === baseName);
				const other = both.find((receipt) => receipt.version === otherName);
				if (!base || !other) continue;
				tally.add({ values: valuesOf(result(base), result(other), (row) => recorded.has(row)), reasons: [...new Set(both.flatMap((receipt) => receipt.contaminated))] });
				if (tally.contaminated) break;
			}
			const floorsFrom = (entries: readonly NoiseEntry[]) => (row: string) => floorOf(entries, controlled.get(kind)!, grammar, row);
			values.add(kind, grammar, { base: { name: baseName }, other: { name: otherName } }, tally);
			rows.push(...rowSummaries(tally, { kind, grammar, versus }, floorsFrom(opening), seed).map((row) => rechecked(row, floorsFrom(closing)(row.row), seed)));
		}
	});
	const recordedRows = new Map(summary.rows.map((row) => [keyOfRow(row), row]));
	const changes = rows.flatMap((row): RowChange[] => {
		const was = recordedRows.get(keyOfRow(row));
		if (!was || was.decision === row.decision) return [];
		return [{ versus: row.versus, grammar: row.grammar, row: row.row, from: was.decision, fromPairs: was.ratios.length, to: row.decision, toPairs: row.ratios.length }];
	});
	const decided: PairedSummary = { ...summary, rows, values: values.medians() };
	mkdirSync(into, { recursive: true });
	writeFileSync(join(into, 'summary.json'), JSON.stringify(decided, null, 2) + '\n');
	writeFileSync(join(into, 'summary.md'), redecidedMarkdown(decided, changes));
	return changes;
}
