import { KINDS, minimumBatches, type WorkerKind } from './paired-kinds.ts';
import { rowFloor, type NoiseEntry } from './paired-history.ts';
import { bootstrapMedianRange, decideRow, effectiveDelta, type Decision } from './paired-statistics.ts';
import type { RowDecision, RowSummary } from './paired.ts';
import type { WorkerResult } from './paired-worker.ts';
import { median } from './storage-common.ts';

export interface RowValues {
	readonly base: number;
	readonly other: number;
}

export interface Pair {
	readonly values: ReadonlyMap<string, RowValues>;
	readonly reasons: readonly string[];
}

export interface Floor {
	readonly floor: number | null;
	readonly borrowed: boolean;
}

export const valuesOf = (base: Pick<WorkerResult, 'rows'>, other: Pick<WorkerResult, 'rows'>, keep: (row: string) => boolean): Map<string, RowValues> =>
	new Map(
		Object.keys(base.rows)
			.filter(keep)
			.map((row) => [row, { base: median(base.rows[row]!), other: median(other.rows[row] ?? []) }])
	);

export const ratioOf = ({ base, other }: RowValues): number | null => (base > 0 && other > 0 ? other / base : null);

export function floorOf(history: readonly NoiseEntry[], kind: WorkerKind, controlled: string, grammar: string, row: string): Floor {
	const own = rowFloor(history, grammar, row, minimumBatches(kind, grammar));
	if (own !== null) return { floor: own, borrowed: false };
	return { floor: rowFloor(history, controlled, row, minimumBatches(kind, controlled)), borrowed: grammar !== controlled };
}

interface CleanRow {
	readonly base: number[];
	readonly other: number[];
	readonly ratios: number[];
}

export class PairTally {
	readonly clean = new Map<string, CleanRow>();
	pairs = 0;
	reasons: string[] = [];
	#dirty = 0;
	readonly #seen = new Set<string>();
	readonly #unrated = new Set<string>();

	add({ values, reasons }: Pair): boolean {
		for (const row of values.keys()) this.#seen.add(row);
		if (reasons.length) {
			this.reasons = [...new Set([...this.reasons, ...reasons])];
			this.#dirty++;
			return false;
		}
		this.pairs++;
		for (const [row, pairValues] of values) {
			const entry = this.clean.get(row) ?? { base: [], other: [], ratios: [] };
			entry.base.push(pairValues.base);
			entry.other.push(pairValues.other);
			const ratio = ratioOf(pairValues);
			if (ratio === null) this.#unrated.add(row);
			else entry.ratios.push(ratio);
			this.clean.set(row, entry);
		}
		return true;
	}

	get contaminated(): boolean {
		return this.#dirty > 1;
	}

	rows(): string[] {
		return [...this.#seen];
	}

	ratios(row: string): readonly number[] {
		return this.clean.get(row)?.ratios ?? [];
	}

	rated(row: string): boolean {
		return !this.#unrated.has(row) && this.ratios(row).length > 0;
	}
}

const decisionOf = (ratios: readonly number[], { floor, borrowed }: Floor, seed: number): Decision => decideRow(ratios, effectiveDelta(floor), borrowed, seed);

const worded = (kind: WorkerKind, decision: Decision): RowDecision =>
	KINDS[kind].unit === 'ms' ? decision : decision === 'slower' ? 'larger' : decision === 'faster' ? 'smaller' : decision;

const medianOrNull = (values: readonly number[]): number | null => (values.length ? median(values) : null);

export function rowSummaries(
	tally: PairTally,
	at: { readonly kind: WorkerKind; readonly grammar: string; readonly versus: string },
	floors: (row: string) => Floor,
	seed: number
): RowSummary[] {
	return tally.rows().map((row) => {
		const entry = tally.clean.get(row) ?? { base: [], other: [], ratios: [] };
		const floor = floors(row);
		const final: Decision = tally.rated(row) && floor.floor !== null ? decisionOf(entry.ratios, floor, seed) : 'inconclusive';
		return {
			...at,
			row,
			unit: KINDS[at.kind].unit,
			base: medianOrNull(entry.base),
			other: medianOrNull(entry.other),
			ratios: entry.ratios,
			median: medianOrNull(entry.ratios),
			range: entry.ratios.length ? bootstrapMedianRange(entry.ratios, seed) : null,
			floor: floor.floor,
			delta: effectiveDelta(floor.floor),
			decision: worded(at.kind, tally.contaminated ? 'contaminated' : final)
		};
	});
}

export function rechecked(row: RowSummary, floor: Floor, seed: number): RowSummary {
	if (row.decision === 'inconclusive' || row.decision === 'contaminated') return row;
	if (worded(row.kind, decisionOf(row.ratios, floor, seed)) === row.decision) return row;
	return { ...row, floor: floor.floor, delta: effectiveDelta(floor.floor), decision: 'inconclusive', demoted: row.decision };
}

export function valueTable() {
	const table = new Map<string, { kind: WorkerKind; grammar: string; row: string; version: string; unit: RowSummary['unit']; values: number[] }>();
	return {
		add(kind: WorkerKind, grammar: string, comparison: { readonly base: { readonly name: string }; readonly other: { readonly name: string } }, tally: PairTally): void {
			for (const [row, entry] of tally.clean)
				for (const [version, values] of [
					[comparison.base.name, entry.base],
					[comparison.other.name, entry.other]
				] as const) {
					const key = `${kind} ${grammar} ${row} ${version}`;
					const held = table.get(key) ?? { kind, grammar, row, version, unit: KINDS[kind].unit, values: [] };
					held.values.push(...values);
					table.set(key, held);
				}
		},
		medians: () => [...table.values()].map(({ values, ...at }) => ({ ...at, value: median(values) }))
	};
}
