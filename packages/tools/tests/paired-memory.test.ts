import { describe, expect, it } from 'vitest';
import { ARENA_CLASSES, CHUNK_ALLOWANCE_BYTES, arenaClassValues, arenaReadings, arenaSection, type ArenaClass } from '../src/profile/paired-memory.ts';

const measured = (rows: Record<string, number[]>, version = 'feature') => ({
	kind: 'held-read' as const,
	grammar: 'rust',
	version,
	rows: Object.fromEntries(Object.entries(rows).map(([row, values]) => [`held-read.${row}`, values])),
	sourceBytes: 1_000_000
});
const countTables = (ceiling: number | null): ArenaClass[] => [{ row: 'arenaCountTableBytes', field: 'counts', expected: 1.5, ceiling }];

describe('arena memory by class', () => {
	it('names a row for each class an engine reports, and none for the others', () => {
		expect(arenaClassValues({ chunks: 90, counts: 10, live: 3 })).toEqual({ arenaCountTableBytes: 10 });
		expect(arenaClassValues(undefined)).toEqual({});
	});

	it('holds a row to its multiple of the source bytes plus one chunk', () => {
		const at = 2 * 1_000_000 + CHUNK_ALLOWANCE_BYTES;
		const [within] = arenaReadings([measured({ arenaCountTableBytes: [at] })], countTables(2));
		const [over] = arenaReadings([measured({ arenaCountTableBytes: [at + 1] })], countTables(2));
		expect([within!.overCeiling, over!.overCeiling]).toEqual([false, true]);
	});

	it('keeps the largest figure of a version and fails nothing without a ceiling', () => {
		const readings = arenaReadings([measured({ arenaCountTableBytes: [5] }), measured({ arenaCountTableBytes: [9_000_000] }), measured({ arenaCountTableBytes: [7] })], countTables(null));
		expect(readings).toMatchObject([{ bytes: 9_000_000, pastExpected: true, overCeiling: false }]);
		expect(arenaSection(readings).join('\n')).toContain('| rust | held-read | arenaCountTableBytes | feature | 8.583 | 9.00 | 1.5 | – | past the design expectation |');
	});

	it('sets no ceiling before the first measurement of the class counters', () => {
		expect(ARENA_CLASSES.map((entry) => entry.ceiling)).toEqual([null, null, null, null, null]);
	});
});
