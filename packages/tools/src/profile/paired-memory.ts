import type { WorkerKind } from './paired-kinds.ts';

export interface ArenaClass {
	readonly row: string;
	readonly field: string;
	readonly expected: number;
	readonly ceiling: number | null;
}

export const ARENA_CLASSES: readonly ArenaClass[] = [
	{ row: 'arenaSourceTextBytes', field: 'sources', expected: 1.25, ceiling: null },
	{ row: 'arenaReadRecordBytes', field: 'read', expected: 12, ceiling: null },
	{ row: 'arenaBuiltRecordBytes', field: 'built', expected: 0, ceiling: null },
	{ row: 'arenaTriviaBytes', field: 'trivia', expected: 1, ceiling: null },
	{ row: 'arenaCountTableBytes', field: 'counts', expected: 1.5, ceiling: null }
];

export const CHUNK_ALLOWANCE_BYTES = 64 * 1024;

export const arenaClassValues = (memory: Readonly<Record<string, number>> | undefined): Record<string, number> =>
	Object.fromEntries(ARENA_CLASSES.flatMap(({ row, field }) => (memory?.[field] === undefined ? [] : [[row, memory[field]]])));

export const classBound = (perSourceByte: number, sourceBytes: number): number => perSourceByte * sourceBytes + CHUNK_ALLOWANCE_BYTES;

export interface ArenaReading {
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly version: string;
	readonly row: string;
	readonly bytes: number;
	readonly sourceBytes: number;
	readonly expected: number;
	readonly ceiling: number | null;
	readonly pastExpected: boolean;
	readonly overCeiling: boolean;
}

export interface ArenaMeasurement {
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly version: string;
	readonly rows: Readonly<Record<string, readonly number[]>>;
	readonly sourceBytes: number;
}

export function arenaReadings(measurements: readonly ArenaMeasurement[], classes: readonly ArenaClass[] = ARENA_CLASSES): ArenaReading[] {
	const largest = new Map<string, ArenaReading>();
	for (const { kind, grammar, version, rows, sourceBytes } of measurements)
		for (const { row, expected, ceiling } of classes) {
			const values = rows[`${kind}.${row}`];
			if (values === undefined) continue;
			const bytes = Math.max(...values);
			const key = `${kind} ${grammar} ${version} ${row}`;
			if ((largest.get(key)?.bytes ?? -1) >= bytes) continue;
			largest.set(key, {
				kind,
				grammar,
				version,
				row,
				bytes,
				sourceBytes,
				expected,
				ceiling,
				pastExpected: bytes > classBound(expected, sourceBytes),
				overCeiling: ceiling !== null && bytes > classBound(ceiling, sourceBytes)
			});
		}
	return [...largest.values()];
}

export function arenaSection(readings: readonly ArenaReading[]): string[] {
	if (!readings.length) return [];
	const verdict = (reading: ArenaReading): string => (reading.overCeiling ? 'over its ceiling' : reading.pastExpected ? 'past the design expectation' : 'within');
	return [
		'## Arena memory by class',
		'',
		`A bound is its multiple of the corpus's source bytes plus ${CHUNK_ALLOWANCE_BYTES / 1024} KiB. A row over its ceiling fails the run; a ceiling shown as – is not set yet. Each figure is the largest a version's workers read.`,
		'',
		'| grammar | kind | row | version | MiB | per source byte | expected | ceiling | verdict |',
		'|---|---|---|---|---|---|---|---|---|',
		...readings.map(
			(r) =>
				`| ${r.grammar} | ${r.kind} | ${r.row} | ${r.version} | ${(r.bytes / 2 ** 20).toFixed(3)} | ${(r.bytes / r.sourceBytes).toFixed(2)} | ${r.expected} | ${r.ceiling ?? '–'} | ${verdict(r)} |`
		),
		''
	];
}

export const REBUILT_CEILINGS = { 'rebuilt-flat': 1_048_576, 'rebuilt-nested': 1_572_864 } as const;

export interface RebuiltReading {
	readonly kind: keyof typeof REBUILT_CEILINGS;
	readonly grammar: string;
	readonly version: string;
	readonly bytes: number | null;
	readonly ceiling: number;
	readonly unread: boolean;
	readonly overCeiling: boolean;
}

export interface RebuiltMeasurement {
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly version: string;
	readonly storage: 'arena' | 'object';
	readonly rows: Readonly<Record<string, readonly number[]>>;
}

const hasCeiling = (kind: WorkerKind): kind is keyof typeof REBUILT_CEILINGS => Object.hasOwn(REBUILT_CEILINGS, kind);

export function rebuiltReadings(measurements: readonly RebuiltMeasurement[]): RebuiltReading[] {
	const readings = new Map<string, RebuiltReading>();
	for (const { kind, grammar, version, storage, rows } of measurements) {
		if (!hasCeiling(kind) || storage !== 'arena') continue;
		const values = rows[`${kind}.arenaChunkBytes`] ?? [];
		const key = `${kind} ${grammar} ${version}`;
		const ceiling = REBUILT_CEILINGS[kind];
		const before = readings.get(key);
		if (before?.unread) continue;
		if (values.length === 0 || !values.every(Number.isFinite)) {
			readings.set(key, { kind, grammar, version, bytes: null, ceiling, unread: true, overCeiling: false });
			continue;
		}
		const bytes = Math.max(before?.bytes ?? -1, ...values);
		readings.set(key, { kind, grammar, version, bytes, ceiling, unread: false, overCeiling: bytes > ceiling });
	}
	return [...readings.values()];
}

export function rebuiltSection(readings: readonly RebuiltReading[]): string[] {
	if (!readings.length) return [];
	const verdict = (reading: RebuiltReading): string => (reading.unread ? 'no figure read' : reading.overCeiling ? 'over its ceiling' : 'within');
	return [
		'## Arena chunk bytes of the rebuilt rows',
		'',
		'A rebuilt row has no corpus, so its ceiling is an absolute amount. A row over its ceiling fails the run, and so does an arena worker that read no finite figure. Each figure is the largest a version\'s workers read.',
		'',
		'| grammar | kind | version | MiB | ceiling MiB | verdict |',
		'|---|---|---|---|---|---|',
		...readings.map((r) => `| ${r.grammar} | ${r.kind} | ${r.version} | ${r.bytes === null ? '–' : (r.bytes / 2 ** 20).toFixed(3)} | ${(r.ceiling / 2 ** 20).toFixed(3)} | ${verdict(r)} |`),
		''
	];
}
