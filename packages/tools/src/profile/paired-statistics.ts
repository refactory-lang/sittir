import { median } from './storage-common.ts';

export const DELTA = 0.02;
export const PAIRS_START = 3;
export const PAIRS_STEP = 2;
export const PAIRS_MAX = 9;

export type Decision = 'slower' | 'faster' | 'equal' | 'inconclusive' | 'contaminated';

export interface Range {
	readonly low: number;
	readonly high: number;
}

const band = (delta: number): Range => ({ low: 1 / (1 + delta), high: 1 + delta });

function mulberry32(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const nearestRank = (sorted: readonly number[], fraction: number): number =>
	sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1))]!;

export function bootstrapMedianRange(values: readonly number[], seed: number, resamples = 10_000): Range {
	if (!values.length) throw new Error('cannot bootstrap an empty sample');
	const random = mulberry32(seed);
	const medians = Array.from({ length: resamples }, () => 0);
	const draw = Array.from({ length: values.length }, () => 0);
	for (let at = 0; at < resamples; at++) {
		for (let index = 0; index < values.length; index++) draw[index] = values[Math.floor(random() * values.length)]!;
		medians[at] = median(draw);
	}
	medians.sort((a, b) => a - b);
	return { low: nearestRank(medians, 0.025), high: nearestRank(medians, 0.975) };
}

export function decidePairs(ratios: readonly number[], delta: number): Decision {
	if (!ratios.length) return 'inconclusive';
	const { low, high } = band(delta);
	if (ratios.every((ratio) => ratio > high)) return 'slower';
	if (ratios.every((ratio) => ratio < low)) return 'faster';
	if (ratios.every((ratio) => ratio >= low && ratio <= high)) return 'equal';
	return 'inconclusive';
}

export function decideFinal(ratios: readonly number[], delta: number, seed: number): Decision {
	if (!ratios.length) return 'inconclusive';
	const { low, high } = band(delta);
	const range = bootstrapMedianRange(ratios, seed);
	if (range.low > high) return 'slower';
	if (range.high < low) return 'faster';
	if (range.low >= low && range.high <= high) return 'equal';
	return 'inconclusive';
}

const unproven = (decision: Decision, pairs: number, borrowed: boolean): boolean => decision === 'slower' && borrowed && pairs < PAIRS_MAX;

export function settles(ratios: readonly number[], delta: number, borrowed: boolean): boolean {
	const agreed = decidePairs(ratios, delta);
	return agreed !== 'inconclusive' && !unproven(agreed, ratios.length, borrowed);
}

export function decideRow(ratios: readonly number[], delta: number, borrowed: boolean, seed: number): Decision {
	const agreed = decidePairs(ratios, delta);
	const decision = agreed === 'inconclusive' ? decideFinal(ratios, delta, seed) : agreed;
	return unproven(decision, ratios.length, borrowed) ? 'inconclusive' : decision;
}

export function morePairs(done: number, decision: Decision): number {
	if (decision !== 'inconclusive') return 0;
	return Math.max(0, Math.min(PAIRS_STEP, PAIRS_MAX - done));
}

export function noiseFloor(aaRatios: readonly number[]): number {
	if (!aaRatios.length) throw new Error('a noise floor needs at least one A/A pair');
	const spread = aaRatios.map((ratio) => Math.abs(Math.log(ratio))).sort((a, b) => a - b);
	return Math.exp(nearestRank(spread, 0.95)) - 1;
}

export function effectiveDelta(floor: number | null, declared: number = DELTA): number {
	return Math.max(declared, floor ?? 0);
}
