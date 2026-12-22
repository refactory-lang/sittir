import { describe, expect, it } from 'vitest';
import { ARENA_CLASSES, CHUNK_ALLOWANCE_BYTES, REBUILT_CEILINGS, arenaClassValues, arenaReadings, arenaSection, rebuiltReadings, rebuiltSection, type ArenaClass } from '../src/profile/paired-memory.ts';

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

describe('the rebuilt rows\' absolute ceilings', () => {
	const rebuilt = (kind: 'rebuilt-flat' | 'rebuilt-nested', values: (number | null)[], version = 'feature', storage: 'arena' | 'object' = 'arena') => ({ kind, grammar: 'rust', version, storage, rows: { [`${kind}.arenaChunkBytes`]: values as number[] } });

	it('are the first measurement on master with the long-run rule, rounded up to a whole chunk allowance', () => {
		expect(REBUILT_CEILINGS).toEqual({ 'rebuilt-flat': 1_048_576, 'rebuilt-nested': 1_572_864 });
		for (const bytes of Object.values(REBUILT_CEILINGS)) expect(bytes % CHUNK_ALLOWANCE_BYTES).toBe(0);
	});

	it('hold a row to its ceiling, taking the largest figure a version\'s workers read', () => {
		const [within] = rebuiltReadings([rebuilt('rebuilt-flat', [1_031_132, REBUILT_CEILINGS['rebuilt-flat']])]);
		const [over] = rebuiltReadings([rebuilt('rebuilt-flat', [1_031_132, REBUILT_CEILINGS['rebuilt-flat'] + 1])]);
		expect([within!.overCeiling, over!.overCeiling]).toEqual([false, true]);
		expect(over!.bytes).toBe(REBUILT_CEILINGS['rebuilt-flat'] + 1);
	});

	it('read nothing from a kind that has no ceiling or no arena figure, and name a row over its ceiling in the summary', () => {
		expect(rebuiltReadings([{ kind: 'held-read', grammar: 'rust', version: 'feature', storage: 'arena', rows: {} }])).toEqual([]);
		expect(rebuiltReadings([rebuilt('rebuilt-nested', [2_000_000], 'feature', 'object')])).toEqual([]);
		const text = rebuiltSection(rebuiltReadings([rebuilt('rebuilt-nested', [2_000_000])])).join('\n');
		expect(text).toContain('| rust | rebuilt-nested | feature | 1.907 | 1.500 | over its ceiling |');
	});

	it('fail an arena worker that read no figure, or one that is not a finite number, and let an object worker omit it', () => {
		const noRow = { kind: 'rebuilt-flat' as const, grammar: 'rust', version: 'feature', storage: 'arena' as const, rows: {} };
		const unread = [rebuiltReadings([noRow]), rebuiltReadings([rebuilt('rebuilt-flat', [])]), rebuiltReadings([rebuilt('rebuilt-flat', [null])]), rebuiltReadings([rebuilt('rebuilt-flat', [1_000, Number.NaN])])];
		for (const readings of unread) expect(readings).toMatchObject([{ kind: 'rebuilt-flat', bytes: null, unread: true, overCeiling: false }]);
		expect(rebuiltReadings([{ ...noRow, storage: 'object' as const }, rebuilt('rebuilt-flat', [], 'feature', 'object')])).toEqual([]);
		expect(rebuiltSection(unread[0]!).join('\n')).toContain('| rust | rebuilt-flat | feature | – | 1.000 | no figure read |');
	});
});
