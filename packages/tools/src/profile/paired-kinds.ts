export type WorkerKind = 'corpus' | 'built' | 'construction' | 'list' | 'memory' | 'held-read' | 'held-unread' | 'held-dropped';

export type HeldMode = 'read' | 'unread' | 'dropped';

export interface KindTraits {
	readonly grammar?: 'rust';
	readonly calibrated: boolean;
	readonly forcedGc: boolean;
	readonly unit: 'ms' | 'bytes';
	readonly held?: HeldMode;
}

const timed = { calibrated: true, forcedGc: false, unit: 'ms' } as const;
const held = (mode: HeldMode): KindTraits => ({ calibrated: false, forcedGc: true, unit: 'bytes', held: mode });

export const KINDS: Readonly<Record<WorkerKind, KindTraits>> = {
	corpus: timed,
	built: timed,
	construction: { ...timed, grammar: 'rust' },
	list: { ...timed, grammar: 'rust' },
	memory: { calibrated: false, forcedGc: true, unit: 'bytes', grammar: 'rust' },
	'held-read': held('read'),
	'held-unread': held('unread'),
	'held-dropped': held('dropped')
};

const isKind = (name: string): name is WorkerKind => Object.hasOwn(KINDS, name);

export function selectedKinds(named: readonly string[] | undefined, gc: boolean): WorkerKind[] {
	const all = Object.keys(KINDS) as WorkerKind[];
	if (!named?.length) return all.filter((kind) => gc || !KINDS[kind].forcedGc);
	return named.map((name) => {
		if (!isKind(name)) throw new Error(`a worker kind is one of ${all.join(', ')}, not ${name}`);
		return name;
	});
}

export const CONSTRUCTION_ROW = 'construction:';

export const rowName = (kind: WorkerKind, row: string): string => `${kind === 'construction' ? CONSTRUCTION_ROW : ''}${row.slice(row.lastIndexOf('.') + 1)}`;

export function grammarsOf(kind: WorkerKind, grammars: readonly string[]): readonly string[] {
	const only = KINDS[kind].grammar;
	return only === undefined ? grammars : grammars.filter((grammar) => grammar === only);
}
