import { describe, expect, it } from 'vitest';
import {
	bootstrapMedianRange,
	decideFinal,
	decidePairs,
	effectiveDelta,
	morePairs,
	noiseFloor
} from '../src/profile/paired-statistics.ts';

describe('the sampling policy', () => {
	it('decides on three pairs that agree outside the band', () => {
		expect(decidePairs([1.05, 1.04, 1.06], 0.02)).toBe('slower');
		expect(decidePairs([0.95, 0.96, 0.94], 0.02)).toBe('faster');
	});

	it('decides equal when every pair is inside the band', () => {
		expect(decidePairs([1.01, 0.99, 1.0], 0.02)).toBe('equal');
	});

	it('is inconclusive when pairs straddle a band edge', () => {
		expect(decidePairs([1.05, 1.01, 1.04], 0.02)).toBe('inconclusive');
		expect(decidePairs([], 0.02)).toBe('inconclusive');
	});

	it('adds two pairs at a time up to nine, and none once decided', () => {
		expect(morePairs(3, 'inconclusive')).toBe(2);
		expect(morePairs(7, 'inconclusive')).toBe(2);
		expect(morePairs(8, 'inconclusive')).toBe(1);
		expect(morePairs(9, 'inconclusive')).toBe(0);
		expect(morePairs(3, 'slower')).toBe(0);
		expect(morePairs(3, 'contaminated')).toBe(0);
	});

	it('reports a final range across a band edge as inconclusive, never more pairs', () => {
		expect(decideFinal([1.05, 1.0, 1.04, 1.01, 1.03, 0.99, 1.06, 1.0, 1.02], 0.02, 7)).toBe('inconclusive');
		expect(decideFinal([1.05, 1.06, 1.04, 1.07, 1.05, 1.04, 1.06, 1.05, 1.03], 0.02, 7)).toBe('slower');
		expect(decideFinal([0.95, 0.94, 0.96, 0.93, 0.95, 0.96, 0.94, 0.95, 0.97], 0.02, 7)).toBe('faster');
		expect(decideFinal([1.0, 1.005, 0.995, 1.0, 1.01, 0.99, 1.0, 1.005, 0.995], 0.02, 7)).toBe('equal');
	});
});

describe('the noise floor', () => {
	it('is the 95th percentile of |ln r|, as a ratio', () => {
		expect(noiseFloor([1.01, 0.99, 1.0, 1.02, 0.98])).toBeCloseTo(Math.exp(Math.abs(Math.log(0.98))) - 1, 10);
	});

	it('needs at least one A/A pair', () => {
		expect(() => noiseFloor([])).toThrow('A/A');
	});

	it('widens the declared band, never narrows it', () => {
		expect(effectiveDelta(0.035)).toBe(0.035);
		expect(effectiveDelta(0.01)).toBe(0.02);
		expect(effectiveDelta(null)).toBe(0.02);
		expect(effectiveDelta(null, 0.05)).toBe(0.05);
	});
});

describe('the bootstrap', () => {
	it('is reproducible for a seed and brackets the median', () => {
		const values = [1.02, 1.05, 0.99, 1.03, 1.04];
		const range = bootstrapMedianRange(values, 7);
		expect(bootstrapMedianRange(values, 7)).toEqual(range);
		expect(range.low).toBeLessThanOrEqual(1.03);
		expect(range.high).toBeGreaterThanOrEqual(1.03);
	});

	it('refuses an empty sample', () => {
		expect(() => bootstrapMedianRange([], 7)).toThrow();
	});
});
