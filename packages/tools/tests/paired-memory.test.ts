import { describe, expect, it } from 'vitest';
import { HELD_CEILINGS, REBUILT_CEILINGS, arenaReadings, arenaSection, arenaValues, type ArenaMeasurement } from '../src/profile/paired-memory.ts';
import type { WorkerKind } from '../src/profile/paired-kinds.ts';

const measured = (kind: WorkerKind, figures: Record<string, (number | null)[]>, { grammar = 'rust', version = 'feature', storage = 'arena' }: { grammar?: string; version?: string; storage?: 'arena' | 'object' } = {}): ArenaMeasurement => ({
	kind,
	grammar,
	version,
	storage,
	rows: Object.fromEntries(Object.entries(figures).map(([figure, values]) => [`${kind}.${figure}`, values as number[]]))
});
const atCeilings = { arenaChunkBytes: [HELD_CEILINGS.rust!.arenaChunkBytes!], arenaCountTableBytes: [HELD_CEILINGS.rust!.arenaCountTableBytes!] };
const verdicts = (measurement: ArenaMeasurement) => arenaReadings([measurement]).map(({ figure, unread, overCeiling }) => ({ figure, unread, overCeiling }));

describe('the arena figures', () => {
	it('are the chunk and count table bytes an engine reports', () => {
		expect(arenaValues({ chunks: 90, counts: 10, live: 3 })).toEqual({ arenaChunkBytes: 90, arenaCountTableBytes: 10 });
		expect(arenaValues(undefined)).toEqual({});
	});
});

describe('the held rows\' ceilings', () => {
	it.each(['held-read', 'held-unread', 'held-dropped'] as const)('hold %s to its grammar\'s measured bytes, one byte over failing', (kind) => {
		expect(verdicts(measured(kind, atCeilings))).toMatchObject([{ overCeiling: false }, { overCeiling: false }]);
		const over = { ...atCeilings, arenaCountTableBytes: [HELD_CEILINGS.rust!.arenaCountTableBytes! + 1] };
		expect(verdicts(measured(kind, over))).toEqual([
			{ figure: 'arenaChunkBytes', unread: false, overCeiling: false },
			{ figure: 'arenaCountTableBytes', unread: false, overCeiling: true }
		]);
	});

	it('fail an arena worker that lacks a figure, or reads one that is not a finite number', () => {
		const lacking = { arenaChunkBytes: atCeilings.arenaChunkBytes };
		expect(verdicts(measured('held-read', lacking))).toMatchObject([{ unread: false }, { figure: 'arenaCountTableBytes', unread: true }]);
		for (const values of [[], [null], [1, Number.NaN]]) expect(verdicts(measured('held-read', { ...atCeilings, arenaChunkBytes: values }))).toMatchObject([{ unread: true }, { unread: false }]);
		expect(arenaReadings([measured('held-read', lacking), measured('held-read', atCeilings)])).toMatchObject([{ unread: false }, { bytes: null, unread: true }]);
	});

	it('read nothing from object storage, nor from a kind with no figure', () => {
		expect(arenaReadings([measured('held-read', {}, { storage: 'object' }), measured('corpus', {})])).toEqual([]);
	});

	it('read a grammar with no ceiling without failing it', () => {
		expect(arenaReadings([measured('held-read', { arenaChunkBytes: [9_000_000], arenaCountTableBytes: [5] }, { grammar: 'go' })])).toMatchObject([
			{ bytes: 9_000_000, ceiling: null, overCeiling: false },
			{ bytes: 5, ceiling: null, overCeiling: false }
		]);
	});

	it('keep the largest figure a version\'s workers read, and name each verdict in the summary', () => {
		const text = arenaSection(
			arenaReadings([
				measured('held-read', { arenaChunkBytes: [1], arenaCountTableBytes: [1] }, { grammar: 'python' }),
				measured('held-read', { arenaChunkBytes: [274_229], arenaCountTableBytes: [2] }, { grammar: 'python' }),
				measured('held-read', atCeilings)
			])
		).join('\n');
		expect(text).toContain('| python | held-read | arenaChunkBytes | feature | 274229 | 274228 | over its ceiling |');
		expect(text).toContain('| python | held-read | arenaCountTableBytes | feature | 2 | 36660 | below its ceiling: lower it |');
		expect(text).toContain('| rust | held-read | arenaChunkBytes | feature | 218424 | 218424 | within |');
	});
});

describe('the versions held to the ceilings', () => {
	it('are every version unless named, and a version not held is read and never failed', () => {
		const over = measured('held-read', { arenaChunkBytes: [9_000_000], arenaCountTableBytes: [1] }, { version: 'master' });
		expect(arenaReadings([over])).toMatchObject([{ judged: true, overCeiling: true }, { judged: true }]);
		const readings = arenaReadings([over], new Set(['feature']));
		expect(readings).toMatchObject([{ judged: false, overCeiling: true }, { judged: false }]);
		const text = arenaSection(readings).join('\n');
		expect(text).toContain('| rust | held-read | arenaChunkBytes | master | 9000000 | 218424 | over its ceiling, not held to it |');
		expect(text).not.toContain('lower it');
	});
});

describe('the rebuilt rows\' ceilings', () => {
	it('are the first measurement on master with the long-run rule, rounded up to the next 64 KiB', () => {
		expect(REBUILT_CEILINGS).toEqual({ 'rebuilt-flat': { arenaChunkBytes: 1_048_576 }, 'rebuilt-nested': { arenaChunkBytes: 1_572_864 } });
	});

	it('hold a row\'s chunk bytes, and read no count table from it', () => {
		expect(verdicts(measured('rebuilt-flat', { arenaChunkBytes: [1_048_576] }))).toEqual([{ figure: 'arenaChunkBytes', unread: false, overCeiling: false }]);
		expect(verdicts(measured('rebuilt-nested', { arenaChunkBytes: [1_572_865] }))).toEqual([{ figure: 'arenaChunkBytes', unread: false, overCeiling: true }]);
		expect(verdicts(measured('rebuilt-flat', {}))).toEqual([{ figure: 'arenaChunkBytes', unread: true, overCeiling: false }]);
	});

	it('do not ask to be lowered for the headroom their rounding leaves', () => {
		const text = arenaSection(arenaReadings([measured('rebuilt-flat', { arenaChunkBytes: [1_031_132] }), measured('rebuilt-nested', { arenaChunkBytes: [1_568_182] })])).join('\n');
		expect(text).toContain('| rust | rebuilt-flat | arenaChunkBytes | feature | 1031132 | 1048576 | within |');
		expect(text).toContain('| rust | rebuilt-nested | arenaChunkBytes | feature | 1568182 | 1572864 | within |');
		expect(text).not.toContain('lower it');
	});
});
