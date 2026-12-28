import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { noiseHistoryPath, readNoiseHistory, type NoiseEntry } from './paired-history.ts';
import type { WorkerKind } from './paired-kinds.ts';
import { PairTally, floorOf, ratioOf, rechecked, rowSummaries, valueTable, valuesOf } from './paired-rows.ts';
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

function redecidedMarkdown(summary: PairedSummary, changes: readonly RowChange[], from: string): string {
	const earlier = ('rebuilt' in summary && (summary.rebuilt as readonly unknown[]).length > 0) || summary.arena.some((reading) => !('figure' in reading));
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
		'',
		...(earlier ? [`The run's memory figures were recorded by an earlier runner and stand as written in ${join(from, 'summary.md')} and summary.json.`, ''] : [])
	].join('\n');
	return summaryMarkdown(earlier ? { ...summary, arena: [] } : summary).replace('# Paired run\n', () => note);
}

export function redecide(from: string, into: string, seed = 1): RowChange[] {
	if (existsSync(into) && realpathSync(into) === realpathSync(from)) throw new Error(`--output ${into} is the run it reads, whose summaries it would overwrite`);
	const summary = json<PairedSummary>(join(from, 'summary.json'));
	const receipts = json<Receipt[]>(join(from, 'receipts.json'));
	const beside = join(from, 'noise-history.jsonl');
	const history = readNoiseHistory(existsSync(beside) ? beside : noiseHistoryPath(resolve(from)));
	const earlier = history.filter((entry) => entry.at < receipts[0]!.start);
	const result = (receipt: Receipt): WorkerResult => json<WorkerResult>(join(from, 'results', basename(dirname(receipt.result)), basename(receipt.result)));
	const controlled = new Map<string, string>();
	for (const receipt of receipts) if (receipt.aa && !controlled.has(receipt.kind)) controlled.set(receipt.kind, receipt.grammar);
	const minimumIn = (kind: WorkerKind, grammar: string): number => receipts.find((receipt) => receipt.kind === kind && receipt.grammar === grammar)?.minimum ?? 1;
	const comparisons = [...new Set(receipts.flatMap((receipt) => (receipt.versus === null ? [] : [receipt.versus])))];
	const pairsOf = (held: readonly Receipt[], [first, second]: readonly [string, string]) =>
		[...new Set(held.map((receipt) => receipt.pair))]
			.sort((a, b) => a - b)
			.map((pair) => {
				const both = held.filter((receipt) => receipt.pair === pair);
				const base = both.find((receipt) => receipt.version === first);
				const other = both.find((receipt) => receipt.version === second);
				const { kind, grammar, versus } = both[0]!;
				if (both.length !== 2 || !base || !other) throw new Error(`pair ${pair} of ${kind} ${grammar} in ${versus} has one side, or one side twice`);
				return { base, other, reasons: [...new Set(both.flatMap((receipt) => receipt.contaminated))] };
			});
	const series = (held: readonly Receipt[]) => distinct(held, (receipt) => `${receipt.versus} ${receipt.kind} ${receipt.grammar}`).map(({ versus, kind, grammar }) => ({ kind, grammar, versus: versus!, held: held.filter((receipt) => receipt.versus === versus && receipt.kind === kind && receipt.grammar === grammar) }));
	const noiseOf = (controls: readonly Receipt[]): NoiseEntry[] =>
		series(controls).flatMap(({ grammar, versus, held }) => {
			const base = versus.split('/')[1]!;
			return pairsOf(held, [`${base}-a`, `${base}-b`]).flatMap((pair) =>
				pair.reasons.length
					? []
					: [...valuesOf(result(pair.base), result(pair.other), () => true)].flatMap(([row, values]) => {
							const ratio = ratioOf(values);
							return ratio === null ? [] : [{ at: pair.other.end, cpu: summary.cpu, grammar, row, ratio, minimum: held[0]!.minimum ?? 1 }];
						})
			);
		});
	const historyAt = (end: number): NoiseEntry[] => [...earlier, ...noiseOf(receipts.slice(0, end).filter((receipt) => receipt.aa))];
	const rows: RowSummary[] = [];
	const values = valueTable();
	for (const versus of comparisons) {
		const [otherName, baseName] = versus.split('/') as [string, string];
		const paired = receipts.filter((receipt) => receipt.versus === versus && !receipt.aa);
		const opening = historyAt(receipts.indexOf(paired[0]!));
		const closing = historyAt(receipts.findLastIndex((receipt) => receipt.versus === versus) + 1);
		for (const { kind, grammar, held } of series(paired)) {
			const recorded = new Set(summary.rows.filter((row) => row.versus === versus && row.kind === kind && row.grammar === grammar).map((row) => row.row));
			const tally = new PairTally();
			for (const pair of pairsOf(held, [baseName, otherName])) {
				tally.add({ values: valuesOf(result(pair.base), result(pair.other), (row) => recorded.has(row)), reasons: pair.reasons });
				if (tally.contaminated) break;
			}
			const floorsFrom = (entries: readonly NoiseEntry[]) => (row: string) => floorOf(entries, controlled.get(kind)!, grammar, row, (named) => minimumIn(kind, named));
			values.add(kind, grammar, { base: { name: baseName }, other: { name: otherName } }, tally);
			rows.push(...rowSummaries(tally, { kind, grammar, versus }, floorsFrom(opening), seed).map((row) => rechecked(row, floorsFrom(closing)(row.row), seed)));
		}
	}
	const decidedRows = new Set(rows.map(keyOfRow));
	const lost = summary.rows.find((row) => !decidedRows.has(keyOfRow(row)));
	if (lost) throw new Error(`no receipt holds ${keyOfRow(lost)}, which the run's summary has`);
	const recordedRows = new Map(summary.rows.map((row) => [keyOfRow(row), row]));
	const changes = rows.flatMap((row): RowChange[] => {
		const was = recordedRows.get(keyOfRow(row));
		if (!was || was.decision === row.decision) return [];
		return [{ versus: row.versus, grammar: row.grammar, row: row.row, from: was.decision, fromPairs: was.ratios.length, to: row.decision, toPairs: row.ratios.length }];
	});
	const decided: PairedSummary = { ...summary, rows, values: values.medians() };
	mkdirSync(into, { recursive: true });
	writeFileSync(join(into, 'summary.json'), JSON.stringify(decided, null, 2) + '\n');
	writeFileSync(join(into, 'summary.md'), redecidedMarkdown(decided, changes, from));
	return changes;
}
