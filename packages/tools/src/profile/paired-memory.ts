import { KINDS, type WorkerKind } from './paired-kinds.ts';

export const ARENA_FIGURES = { arenaChunkBytes: 'chunks', arenaCountTableBytes: 'counts' } as const;

export type ArenaFigure = keyof typeof ARENA_FIGURES;

export type ArenaCeilings = Readonly<Partial<Record<ArenaFigure, number>>>;

export const HELD_CEILINGS: Readonly<Record<string, ArenaCeilings>> = {
	python: { arenaChunkBytes: 274_228, arenaCountTableBytes: 36_660 },
	regex: { arenaChunkBytes: 58_124, arenaCountTableBytes: 8_972 },
	rust: { arenaChunkBytes: 218_424, arenaCountTableBytes: 30_008 },
	scm: { arenaChunkBytes: 58_124, arenaCountTableBytes: 8_972 },
	typescript: { arenaChunkBytes: 197_932, arenaCountTableBytes: 25_900 }
};

export const REBUILT_CEILINGS: Readonly<Partial<Record<WorkerKind, ArenaCeilings>>> = {
	'rebuilt-flat': { arenaChunkBytes: 1_048_576 },
	'rebuilt-nested': { arenaChunkBytes: 1_572_864 }
};

export const arenaValues = (memory: Readonly<Record<string, number>> | undefined): Record<string, number> =>
	Object.fromEntries(Object.entries(ARENA_FIGURES).flatMap(([figure, field]) => (memory?.[field] === undefined ? [] : [[figure, memory[field]]])));

const figuresOf = (kind: WorkerKind): readonly ArenaFigure[] => {
	if (KINDS[kind].held !== undefined) return Object.keys(ARENA_FIGURES) as ArenaFigure[];
	return KINDS[kind].rebuilt !== undefined ? ['arenaChunkBytes'] : [];
};

const ceilingOf = (kind: WorkerKind, grammar: string, figure: ArenaFigure): number | null =>
	(KINDS[kind].held !== undefined ? HELD_CEILINGS[grammar] : REBUILT_CEILINGS[kind])?.[figure] ?? null;

export interface ArenaMeasurement {
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly version: string;
	readonly storage: 'arena' | 'object';
	readonly rows: Readonly<Record<string, readonly number[]>>;
}

export interface ArenaReading {
	readonly kind: WorkerKind;
	readonly grammar: string;
	readonly version: string;
	readonly figure: ArenaFigure;
	readonly bytes: number | null;
	readonly ceiling: number | null;
	readonly unread: boolean;
	readonly overCeiling: boolean;
	readonly judged: boolean;
}

export function arenaReadings(measurements: readonly ArenaMeasurement[], held?: ReadonlySet<string>): ArenaReading[] {
	const readings = new Map<string, ArenaReading>();
	for (const { kind, grammar, version, storage, rows } of measurements) {
		if (storage !== 'arena') continue;
		for (const figure of figuresOf(kind)) {
			const key = `${kind} ${grammar} ${version} ${figure}`;
			const before = readings.get(key);
			if (before?.unread) continue;
			const values = rows[`${kind}.${figure}`] ?? [];
			const reading = { kind, grammar, version, figure, ceiling: ceilingOf(kind, grammar, figure), judged: held?.has(version) ?? true };
			if (values.length === 0 || !values.every(Number.isFinite)) {
				readings.set(key, { ...reading, bytes: null, unread: true, overCeiling: false });
				continue;
			}
			const bytes = Math.max(before?.bytes ?? -1, ...values);
			readings.set(key, { ...reading, bytes, unread: false, overCeiling: reading.ceiling !== null && bytes > reading.ceiling });
		}
	}
	return [...readings.values()];
}

const verdictOf = ({ kind, bytes, ceiling, unread, overCeiling, judged }: ArenaReading): string => {
	if (unread) return 'no figure read';
	if (ceiling === null) return 'no ceiling';
	if (overCeiling) return judged ? 'over its ceiling' : 'over its ceiling, not held to it';
	return judged && KINDS[kind].held !== undefined && bytes! < ceiling ? 'below its ceiling: lower it' : 'within';
};

export function arenaSection(readings: readonly ArenaReading[]): string[] {
	if (!readings.length) return [];
	return [
		'## Arena memory',
		'',
		'A held row has a ceiling per grammar, a rebuilt row one for its kind, both in bytes. A version held to the ceilings fails the run with a figure over one. An arena worker of any version that read no finite figure fails it too. Each figure is the largest a version\'s workers read.',
		'',
		'| grammar | kind | figure | version | bytes | ceiling | verdict |',
		'|---|---|---|---|---|---|---|',
		...readings.map((r) => `| ${r.grammar} | ${r.kind} | ${r.figure} | ${r.version} | ${r.bytes ?? '–'} | ${r.ceiling ?? '–'} | ${verdictOf(r)} |`),
		''
	];
}
