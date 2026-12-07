import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { PerformanceObserver } from 'node:perf_hooks';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { harnessScript, type NodeStorage } from './paired-gate.ts';
import { CONSTRUCTION_ROW, KINDS, type HeldMode, type WorkerKind } from './paired-kinds.ts';

export interface EntryHashes {
	readonly name: string;
	readonly rendered?: string;
	readonly edits: Readonly<Record<string, string>>;
}

export interface Sample {
	readonly values: Readonly<Record<string, number>>;
	readonly identity: unknown;
	readonly part?: 'window';
	readonly facts?: Readonly<Record<string, string>>;
	readonly entries?: () => readonly EntryHashes[];
	readonly release?: () => void;
}

export type Workload =
	| {
			readonly calibrated: true;
			readonly warmup?: (batch: number) => void;
			readonly warmupBatches?: number;
			readonly sample: (batch: number) => Sample;
			readonly after?: (count: number) => Promise<readonly Sample[]>;
	  }
	| { readonly calibrated: false; readonly warmup?: (batch: number) => void; readonly measure: () => Sample | Promise<Sample> };

interface Disposable {
	[Symbol.dispose]?(): void;
}

type Setter = (...values: unknown[]) => Disposable;

interface EditableNode extends Disposable {
	readonly $with?: Readonly<Record<string, Setter>>;
	readonly [member: string]: unknown;
}

export interface Engine {
	parse(source: string, options?: object): EditableNode;
	render(node: object): { toString(): string } & Disposable;
	dispose(): void;
	readonly diagnostics: { readonly buildProfile?: string };
}

interface CorpusPhases {
	readonly renders: boolean;
	readonly edits: boolean;
}

interface BatchModule {
	corpusBatch(
		engine: Engine,
		sources: readonly string[],
		nonAscii: readonly string[],
		phases: CorpusPhases
	): {
		times: Record<string, number>;
		queried: number;
		roots: Disposable[];
		renders: string[];
		editedRenders: string[];
		editLabels: { entry: number; key: string }[];
		wholes: Disposable[];
		texts: string[];
	};
	builtBatch(engine: Engine, sources: readonly string[], nonAscii: readonly string[], built: unknown): { times: Record<string, number>; texts: string[]; counts: unknown };
	hash(value: unknown): string;
	nonAsciiSources(grammar: string, sources: readonly string[]): string[];
	corpusPhasesOf(rows: readonly string[]): CorpusPhases;
	editPhase(roots: readonly EditableNode[]): Disposable[];
	editableMembers(node: EditableNode): [key: string, setter: Setter, read: (this: EditableNode) => unknown][];
	setMember(node: EditableNode, setter: Setter, value: unknown): Disposable;
	workersOf(rows: readonly string[]): { readonly corpus: boolean; readonly built: boolean };
}

interface Case {
	readonly n: number;
}

interface ListSample {
	readonly items: number;
	readonly editMs: number;
	readonly renderMs: number;
	readonly releaseMs: number;
	readonly renderSha256: string;
}

interface ConstructionCases {
	warmup(batch: number): number;
	timed(shape: Case): { sample: Readonly<Record<string, number>>; text: string; edited: string };
}

interface ConstructionModule {
	readonly CASES: readonly Case[];
	readonly ROUNDS: number;
	readonly LIST_WARMUP_BATCHES: number;
	caseName(shape: Case): string;
	sha(text: string): string;
	constructionCases(engine: Engine): ConstructionCases;
	parsedList(cases: ConstructionCases): () => ListSample;
	retainedPopulation(cases: ConstructionCases): {
		sample: { retainedFunctionRoots: number; delta: Readonly<Record<string, number>> };
		sink: number;
	};
}

interface HeldModule {
	settle(): Promise<void>;
	heldTrees(
		engine: Engine,
		entries: readonly { readonly source: string }[],
		mode: HeldMode
	): Promise<{ entries: number; nodes: number; leaves: number; delta: Readonly<Record<string, number>>; release(): void }>;
}

export interface WorkloadRequest extends TreeRequest {
	readonly kind: WorkerKind;
	readonly gc: boolean;
	readonly rows?: readonly string[];
}

const CONSTRUCTION_STEPS = ['buildMs', 'renderMs', 'editMs', 'releaseMs', 'pipelineMs'] as const;

export const scriptModule = async <T>(path: string): Promise<T> => (await import(pathToFileURL(harnessScript(path)).href)) as T;

export interface TreeRequest {
	readonly tree: string;
	readonly grammar: string;
	readonly storage: NodeStorage;
}

export const engineOf = async (request: TreeRequest): Promise<Engine> =>
	((await import(pathToFileURL(`${request.tree}/packages/${request.grammar}/dist/index.js`).href)).default as { createEngine(options: { nodeStorage: NodeStorage }): Promise<Engine> }).createEngine({
		nodeStorage: request.storage
	});

export const addonOf = <T>(request: TreeRequest): T => createRequire(import.meta.url)(`${request.tree}/packages/${request.grammar}/native/index.cjs`) as T;

export interface Tally {
	n: number;
	ms: number;
}

export const tally = (into: Map<string, Tally>, key: string, ms: number): void => {
	const entry = into.get(key) ?? { n: 0, ms: 0 };
	entry.n++;
	entry.ms += ms;
	into.set(key, entry);
};

const GC_KINDS: Readonly<Record<number, string>> = { 1: 'minor', 2: 'major', 4: 'incremental', 8: 'weakcb' };

export function observeGcs(onGc: (kind: string, ms: number) => void): PerformanceObserver {
	const observer = new PerformanceObserver((list) => {
		for (const entry of list.getEntries()) {
			const detail: unknown = 'detail' in entry ? entry.detail : undefined;
			const kind = typeof detail === 'object' && detail !== null && 'kind' in detail && typeof detail.kind === 'number' ? detail.kind : undefined;
			onGc((kind === undefined ? undefined : GC_KINDS[kind]) ?? String(kind), entry.duration);
		}
	});
	observer.observe({ entryTypes: ['gc'] });
	return observer;
}

export const batchModule = (): Promise<BatchModule> => scriptModule<BatchModule>('scripts/ci/paired-refs/corpus-batch.mjs');

export async function kindsOfRows(rows: readonly string[]): Promise<WorkerKind[]> {
	const timed = rows.filter((row) => !row.startsWith(CONSTRUCTION_ROW));
	const workers = (await batchModule()).workersOf(timed);
	return (['corpus', 'built', 'construction'] as const).filter((kind) => (kind === 'construction' ? timed.length < rows.length : workers[kind]));
}

export const corpusEntries = (grammar: string): { name: string; source: string }[] =>
	JSON.parse(readFileSync(harnessScript(`scripts/ci/paired-refs/corpus-${grammar}.json`), 'utf8')) as { name: string; source: string }[];

const memoryValues = (delta: Readonly<Record<string, number>>) => ({
	heapPlusExternalBytes: delta['heapUsed']! + delta['external']!,
	rssBytes: delta['rss']!
});

async function corpusWorkload(request: WorkloadRequest, engine: Engine): Promise<Workload> {
	const batches = await batchModule();
	const entries = corpusEntries(request.grammar);
	const sources = entries.map((entry) => entry.source);
	const nonAscii = batches.nonAsciiSources(request.grammar, sources);
	const phases = batches.corpusPhasesOf(request.rows ?? []);
	const sample = (): Sample => {
		const run = batches.corpusBatch(engine, sources, nonAscii, phases);
		return {
			values: run.times,
			identity: {
				rendered: batches.hash(run.renders),
				edits: batches.hash(run.editedRenders),
				texts: batches.hash(run.texts),
				entries: run.roots.length,
				editCount: run.editedRenders.length,
				leaves: run.texts.length,
				queried: run.queried
			},
			facts: { 'leaf texts': batches.hash(run.texts), leaves: String(run.texts.length), 'descendants queried': String(run.queried) },
			entries: () => {
				const hashes = entries.map((entry, at) => ({ name: entry.name, ...(phases.renders && { rendered: batches.hash(run.renders[at]) }), edits: {} as Record<string, string> }));
				run.editLabels.forEach(({ entry, key }, at) => (hashes[entry]!.edits[key] = batches.hash(run.editedRenders[at])));
				return hashes;
			},
			release: () => {
				for (const node of [...run.roots, ...run.wholes]) node[Symbol.dispose]?.();
			}
		};
	};
	if (!request.gc || !phases.renders) return { calibrated: true, sample };
	const { settle } = await scriptModule<HeldModule>('scripts/ci/paired-refs/held-trees.mjs');
	return {
		calibrated: true,
		sample,
		after: async (count) => {
			await settle();
			const matched: Sample[] = [];
			for (let batch = 0; batch < count; batch++) {
				const run = sample();
				matched.push({ part: 'window', values: { matchedPipelineMs: run.values['pipelineMs']! }, identity: run.identity });
				run.release?.();
				await nextTurn();
			}
			return matched;
		}
	};
}

async function builtWorkload(request: WorkloadRequest, engine: Engine): Promise<Workload> {
	const batches = await batchModule();
	const sources = corpusEntries(request.grammar).map((entry) => entry.source);
	const nonAscii = batches.nonAsciiSources(request.grammar, sources);
	const { checkedBuiltText } = await scriptModule<{
		checkedBuiltText(root: string, grammar: string, engine: Engine, storage: NodeStorage, sources: readonly string[], nonAscii: readonly string[]): Promise<{ built: unknown }>;
	}>('scripts/ci/paired-refs/built-text.mjs');
	const { built } = await checkedBuiltText(request.tree, request.grammar, engine, request.storage, sources, nonAscii);
	return {
		calibrated: true,
		sample: () => {
			const run = batches.builtBatch(engine, sources, nonAscii, built);
			const texts = batches.hash(run.texts);
			return {
				values: run.times,
				identity: { texts, leaves: run.texts.length, built: run.counts },
				facts: { 'leaf texts': texts, leaves: String(run.texts.length), 'built counts': batches.hash(run.counts) }
			};
		}
	};
}

function listSample(list: ListSample, prefix: string, name: string): Sample {
	return {
		values: { [`${prefix}editMs`]: list.editMs, [`${prefix}renderMs`]: list.renderMs, [`${prefix}releaseMs`]: list.releaseMs },
		identity: { items: list.items, rendered: list.renderSha256 },
		entries: () => [{ name, rendered: list.renderSha256, edits: {} }]
	};
}

async function rustWorkload(request: WorkloadRequest, engine: Engine): Promise<Workload> {
	const construction = await scriptModule<ConstructionModule>('scripts/ci/paired-refs/construction-cases.mjs');
	const cases = construction.constructionCases(engine);
	const warmup = (batch: number): void => void cases.warmup(batch);
	if (request.kind === 'memory')
		return {
			calibrated: false,
			warmup,
			measure: () => {
				const { sample, sink } = construction.retainedPopulation(cases);
				const facts = { 'function roots': String(sample.retainedFunctionRoots), 'rendered length': String(sink) };
				return { values: memoryValues(sample.delta), identity: facts, facts };
			}
		};
	const edit = construction.parsedList(cases);
	if (request.kind === 'list') {
		const name = (list: ListSample) => `${list.items} parsed items`;
		return {
			calibrated: true,
			warmupBatches: construction.LIST_WARMUP_BATCHES,
			sample: () => {
				const list = edit();
				return listSample(list, '', name(list));
			}
		};
	}
	return {
		calibrated: true,
		warmup,
		sample: (batch) => {
			const values: Record<string, number> = {};
			const texts = new Map<string, { rendered: string; edited: string }>();
			for (let at = 0; at < construction.CASES.length; at++) {
				const shape = construction.CASES[(at + batch) % construction.CASES.length]!;
				const { sample, text, edited } = cases.timed(shape);
				const name = construction.caseName(shape);
				texts.set(name, { rendered: construction.sha(text), edited: construction.sha(edited) });
				for (const step of CONSTRUCTION_STEPS) values[`${name}.${step}`] = sample[step]!;
			}
			const ordered = construction.CASES.map((shape) => {
				const name = construction.caseName(shape);
				return { name, ...texts.get(name)! };
			});
			return {
				values,
				identity: ordered,
				entries: () => ordered.map(({ name, rendered, edited }) => ({ name: `${name} function roots`, rendered, edits: { edit: edited } }))
			};
		},
		...(!request.rows?.length && {
			after: async () => {
				const lists: Sample[] = [];
				for (let round = 0; round < construction.ROUNDS; round++) {
					const list = edit();
					lists.push(listSample(list, 'longList.', `${list.items} parsed items after construction`));
					await nextTurn();
				}
				return lists;
			}
		})
	};
}

async function heldWorkload(request: WorkloadRequest, engine: Engine, mode: HeldMode): Promise<Workload> {
	const { heldTrees } = await scriptModule<HeldModule>('scripts/ci/paired-refs/held-trees.mjs');
	return {
		calibrated: false,
		measure: async () => {
			const held = await heldTrees(engine, corpusEntries(request.grammar), mode);
			const facts = { entries: String(held.entries), nodes: String(held.nodes), leaves: String(held.leaves) };
			return { values: memoryValues(held.delta), identity: facts, facts, release: () => held.release() };
		}
	};
}

export async function workload(request: WorkloadRequest, engine: Engine): Promise<Workload> {
	const { held, grammar } = KINDS[request.kind];
	if (held !== undefined) return heldWorkload(request, engine, held);
	if (grammar === 'rust') return rustWorkload(request, engine);
	return request.kind === 'built' ? builtWorkload(request, engine) : corpusWorkload(request, engine);
}
