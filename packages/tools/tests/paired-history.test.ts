import { mkdtempSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appendNoiseHistory, noiseHistoryPath, readNoiseHistory, rowFloor, type NoiseEntry } from '../src/profile/paired-history.ts';

const entry = (ratio: number, row = 'corpus.parseMs', grammar = 'regex'): NoiseEntry => ({ at: '2000-01-01T00:00:00.000Z', cpu: 'test cpu', grammar, row, ratio });

describe('the noise-floor history', () => {
	it("lives beside the peer hold's ledger on macOS, in ~/.cache/semmetree on Linux, and in the run's output in CI", () => {
		expect(noiseHistoryPath('/o', 'darwin', {})).toBe(join(homedir(), 'Library', 'Caches', 'semmetree', 'paired-noise-history.jsonl'));
		expect(noiseHistoryPath('/o', 'linux', {})).toBe(join(homedir(), '.cache', 'semmetree', 'paired-noise-history.jsonl'));
		expect(noiseHistoryPath('/o', 'linux', { CI: 'true' })).toBe('/o/noise-history.jsonl');
	});

	it('is appended to and read back, empty before the first run', () => {
		const path = join(mkdtempSync(join(tmpdir(), 'paired-history-')), 'deep', 'history.jsonl');
		expect(readNoiseHistory(path)).toEqual([]);
		appendNoiseHistory(path, [entry(1.01)]);
		appendNoiseHistory(path, [entry(0.99), entry(1.02)]);
		expect(readNoiseHistory(path).map((e) => e.ratio)).toEqual([1.01, 0.99, 1.02]);
	});

	it("takes each row's floor from its last twenty ratios", () => {
		const history = [entry(2), ...Array.from({ length: 20 }, () => entry(1.1)), entry(3, 'corpus.renderMs'), entry(3, 'corpus.parseMs', 'rust')];
		expect(rowFloor(history, 'regex', 'corpus.parseMs')).toBeCloseTo(0.1, 10);
		expect(rowFloor(history, 'regex', 'corpus.editMs')).toBeNull();
	});

	it('pools only ratios measured under the same minimum batch count, an unstamped ratio counting as 1', () => {
		const row = 'built.parsedTextAgainMs';
		const stamped = (ratio: number, minimum: number): NoiseEntry => ({ ...entry(ratio, row, 'typescript'), minimum });
		const history = [entry(1.2, row, 'typescript'), entry(1.2, row, 'typescript'), ...Array.from({ length: 18 }, () => stamped(1, 18))];
		expect(rowFloor(history, 'typescript', row, 18)).toBeCloseTo(0, 10);
		expect(rowFloor(history, 'typescript', row)).toBeCloseTo(0.2, 10);
		expect(rowFloor(history.slice(0, 2), 'typescript', row, 18)).toBeNull();
	});
});
