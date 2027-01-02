export type WorkerKind =
	| 'corpus'
	| 'built'
	| 'construction'
	| 'list'
	| 'commented-list'
	| 'update'
	| 'last-slot'
	| 'names'
	| 'modifiers'
	| 'render'
	| 'hydration'
	| 'memory'
	| 'held-read'
	| 'held-unread'
	| 'held-dropped'
	| 'rebuilt-flat'
	| 'rebuilt-nested'
	| 'validation'
	| 'library';

export type HeldMode = 'read' | 'unread' | 'dropped';

export type RebuiltShape = 'flat' | 'nested';

export interface KindTraits {
	readonly grammar?: 'rust';
	readonly calibrated: boolean;
	readonly forcedGc: boolean;
	readonly unit: 'ms' | 'bytes';
	readonly held?: HeldMode;
	readonly rebuilt?: RebuiltShape;
	readonly onlyNamed?: true;
	readonly steps?: true;
	readonly rows?: readonly string[];
	readonly ownSampler?: string;
}

const timed = { calibrated: true, forcedGc: false, unit: 'ms' } as const;
const held = (mode: HeldMode): KindTraits => ({ calibrated: false, forcedGc: true, unit: 'bytes', held: mode });
const rebuilt = (shape: RebuiltShape): KindTraits => ({ calibrated: false, forcedGc: true, unit: 'bytes', grammar: 'rust', rebuilt: shape });

export const MINIMUM_BATCHES: Readonly<Partial<Record<WorkerKind, Readonly<Record<string, number>>>>> = { built: { typescript: 18 } };

export const minimumBatches = (kind: WorkerKind, grammar: string): number => MINIMUM_BATCHES[kind]?.[grammar] ?? 1;

export const KINDS: Readonly<Record<WorkerKind, KindTraits>> = {
	corpus: timed,
	built: timed,
	construction: { ...timed, grammar: 'rust', steps: true },
	list: { ...timed, grammar: 'rust' },
	'commented-list': { ...timed, grammar: 'rust', steps: true },
	update: { ...timed, grammar: 'rust', steps: true, onlyNamed: true },
	'last-slot': { ...timed, grammar: 'rust', steps: true, onlyNamed: true },
	names: { ...timed, grammar: 'rust', steps: true, onlyNamed: true },
	modifiers: { ...timed, grammar: 'rust', steps: true, onlyNamed: true },
	render: { ...timed, rows: ['fixtureRenderMs'] },
	hydration: { ...timed, rows: ['recordParseMs', 'recordRenderMs', 'recordPipelineMs'] },
	memory: { calibrated: false, forcedGc: true, unit: 'bytes', grammar: 'rust' },
	'held-read': held('read'),
	'held-unread': held('unread'),
	'held-dropped': held('dropped'),
	'rebuilt-flat': rebuilt('flat'),
	'rebuilt-nested': rebuilt('nested'),
	validation: { ...timed, forcedGc: true, onlyNamed: true, steps: true, ownSampler: "version's own validator" },
	library: { calibrated: false, forcedGc: true, unit: 'bytes', onlyNamed: true, rows: ['oneGrammarRssBytes', 'allGrammarsRssBytes'] }
};

const WORKER_KINDS = Object.keys(KINDS) as WorkerKind[];

const isKind = (name: string): name is WorkerKind => Object.hasOwn(KINDS, name);

export function selectedKinds(named: readonly string[] | undefined, gc: boolean): WorkerKind[] {
	if (!named?.length) return WORKER_KINDS.filter((kind) => !KINDS[kind].onlyNamed && (gc || !KINDS[kind].forcedGc));
	return named.map((name) => {
		if (!isKind(name)) throw new Error(`a worker kind is one of ${WORKER_KINDS.join(', ')}, not ${name}`);
		return name;
	});
}

const STEP = ':';

export const rowName = (kind: WorkerKind, row: string): string => `${KINDS[kind].steps ? `${kind}${STEP}` : ''}${row.slice(row.lastIndexOf('.') + 1)}`;

export function stepKindOf(row: string): WorkerKind | undefined {
	const at = row.indexOf(STEP);
	if (at < 0) return undefined;
	const kind = row.slice(0, at);
	if (!isKind(kind) || !KINDS[kind].steps) throw new Error(`${row} names no kind whose rows are steps (${WORKER_KINDS.filter((each) => KINDS[each].steps).join(', ')})`);
	return kind;
}

export const fixedRowKindOf = (row: string): WorkerKind | undefined => WORKER_KINDS.find((kind) => KINDS[kind].rows?.includes(row));

export const kindOrder = (kinds: Iterable<WorkerKind>): WorkerKind[] => {
	const named = new Set(kinds);
	return WORKER_KINDS.filter((kind) => named.has(kind));
};

export function grammarsOf(kind: WorkerKind, grammars: readonly string[]): readonly string[] {
	const only = KINDS[kind].grammar;
	return only === undefined ? grammars : grammars.filter((grammar) => grammar === only);
}
