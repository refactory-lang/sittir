import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { PerformanceObserver } from 'node:perf_hooks';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { stableGrammars } from '@semmetree/codegen/grammars';
import { load } from '../codegen-surface.ts';
import { SAMPLE_SOURCE } from '../sample-source.ts';
import { harnessScript, type NodeStorage } from './paired-gate.ts';
import { arenaValues } from './paired-memory.ts';
import { namedKinds } from './paired-inputs.ts';
import { KINDS, fixedRowKindOf, kindOrder, stepKindOf, type HeldMode, type RebuiltShape, type WorkerKind } from './paired-kinds.ts';
import { collectGarbage } from './storage-common.ts';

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
	readonly inputs?: Readonly<Record<string, string>>;
	readonly entries?: () => readonly EntryHashes[];
	readonly release?: () => void;
}

export type Workload =
	| {
			readonly calibrated: true;
			readonly warmup?: (batch: number) => void;
			readonly warmupBatches?: number;
			readonly sample: (batch: number) => Sample | Promise<Sample>;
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
	renderPhase(engine: Engine, roots: readonly object[]): string[];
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

interface CommentedListModule {
	readonly COMMENTED_LIST_ITEMS: readonly number[];
	commentedListName(n: number): string;
	commentedLists(engine: Engine): { timed(n: number): { buildMs: number; renderMs: number; sha256: string } };
}

interface UpdatedListModule {
	readonly UPDATED_LIST_ITEMS: readonly number[];
	updatedListName(n: number): string;
	updatedLists(engine: Engine): { timed(n: number): { steps: Readonly<Record<string, number>>; sha256: string } };
}

interface TimedSteps {
	timed(): { readonly steps: Readonly<Record<string, number>>; readonly sha256: string };
}

interface LastSlotModule {
	readonly writtenMethodsName: string;
	writtenBodies(engine: Engine): TimedSteps;
}

interface PlainNamesModule {
	readonly PLAIN_NAMES: number;
	plainNames(direct: Engine, portable: Engine): TimedSteps;
}

interface ModifierStepsModule {
	readonly steppedFunctionsName: string;
	steppedFunctions(portable: Engine): TimedSteps;
}

interface HeldModule {
	settle(): Promise<void>;
	heldTrees(
		engine: Engine,
		entries: readonly { readonly source: string }[],
		mode: HeldMode
	): Promise<{ entries: number; nodes: number; leaves: number; sourceBytes: number; arena?: Readonly<Record<string, number>>; delta: Readonly<Record<string, number>>; release(): void }>;
}

interface RebuildModule {
	rebuiltList(
		engine: Engine,
		shape: RebuiltShape
	): Promise<{ items: number; steps: number; sha256: string; delta: Readonly<Record<string, number>>; arenaChunkBytes?: number; release(): void }>;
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

export const engineOf = async (request: TreeRequest, api?: 'portable'): Promise<Engine> =>
	((await import(pathToFileURL(`${request.tree}/packages/${request.grammar}/dist/index.js`).href)).default as { createEngine(options: { nodeStorage: NodeStorage; api?: 'portable' }): Promise<Engine> }).createEngine({
		nodeStorage: request.storage,
		...(api === undefined ? {} : { api })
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
	const kinds = new Set<WorkerKind>();
	const plain: string[] = [];
	for (const row of rows) {
		const kind = stepKindOf(row) ?? fixedRowKindOf(row);
		if (kind === undefined) plain.push(row);
		else kinds.add(kind);
	}
	const workers = (await batchModule()).workersOf(plain);
	for (const kind of ['corpus', 'built'] as const) if (workers[kind]) kinds.add(kind);
	return kindOrder(kinds);
}

export const corpusEntries = (grammar: string): { name: string; source: string }[] =>
	JSON.parse(readFileSync(harnessScript(`scripts/ci/paired-refs/corpus-${grammar}.json`), 'utf8')) as { name: string; source: string }[];

const memoryValues = (delta: Readonly<Record<string, number>>) => ({
	heapUsedBytes: delta['heapUsed']!,
	externalBytes: delta['external']!,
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
		checkedBuiltText(root: string, grammar: string, engine: Engine, sources: readonly string[], nonAscii: readonly string[]): Promise<{ built: unknown }>;
	}>('scripts/ci/paired-refs/built-text.mjs');
	const { built } = await checkedBuiltText(request.tree, request.grammar, engine, sources, nonAscii);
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

const stepsWorkload = (name: string, batch: TimedSteps): Workload => ({
	calibrated: true,
	warmup: () => void batch.timed(),
	sample: () => {
		const { steps, sha256 } = batch.timed();
		return {
			values: Object.fromEntries(Object.entries(steps).map(([step, ms]) => [`${name}.${step}`, ms])),
			identity: { name, rendered: sha256 },
			entries: () => [{ name, rendered: sha256, edits: {} }]
		};
	}
});

async function rustWorkload(request: WorkloadRequest, engine: Engine, other: (api: 'portable') => Promise<Engine>): Promise<Workload> {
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
	if (request.kind === 'commented-list') {
		const { COMMENTED_LIST_ITEMS, commentedListName, commentedLists } = await scriptModule<CommentedListModule>('scripts/ci/paired-refs/commented-list.mjs');
		const lists = commentedLists(engine);
		return {
			calibrated: true,
			warmup: () => void lists.timed(COMMENTED_LIST_ITEMS[0]!),
			sample: () => {
				const values: Record<string, number> = {};
				const identity = COMMENTED_LIST_ITEMS.map((n) => {
					const { buildMs, renderMs, sha256 } = lists.timed(n);
					values[`${commentedListName(n)}.buildMs`] = buildMs;
					values[`${commentedListName(n)}.renderMs`] = renderMs;
					return { name: commentedListName(n), rendered: sha256 };
				});
				return { values, identity, entries: () => identity.map(({ name, rendered }) => ({ name, rendered, edits: {} })) };
			}
		};
	}
	if (request.kind === 'update') {
		const { UPDATED_LIST_ITEMS, updatedListName, updatedLists } = await scriptModule<UpdatedListModule>('scripts/ci/paired-refs/update-in-place.mjs');
		const lists = updatedLists(engine);
		return {
			calibrated: true,
			warmup: () => void lists.timed(UPDATED_LIST_ITEMS[0]!),
			sample: () => {
				const values: Record<string, number> = {};
				const identity = UPDATED_LIST_ITEMS.map((n) => {
					const { steps, sha256 } = lists.timed(n);
					for (const [step, ms] of Object.entries(steps)) values[`${updatedListName(n)}.${step}`] = ms;
					return { name: updatedListName(n), rendered: sha256 };
				});
				return { values, identity, entries: () => identity.map(({ name, rendered }) => ({ name, rendered, edits: {} })) };
			}
		};
	}
	if (request.kind === 'last-slot') {
		const { writtenMethodsName, writtenBodies } = await scriptModule<LastSlotModule>('scripts/ci/paired-refs/last-slot.mjs');
		return stepsWorkload(writtenMethodsName, writtenBodies(engine));
	}
	if (request.kind === 'names') {
		const { PLAIN_NAMES, plainNames } = await scriptModule<PlainNamesModule>('scripts/ci/paired-refs/plain-names.mjs');
		return stepsWorkload(`${PLAIN_NAMES} plain names`, plainNames(engine, await other('portable')));
	}
	if (request.kind === 'modifiers') {
		const { steppedFunctionsName, steppedFunctions } = await scriptModule<ModifierStepsModule>('scripts/ci/paired-refs/modifier-steps.mjs');
		return stepsWorkload(steppedFunctionsName, steppedFunctions(await other('portable')));
	}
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
			const facts = { entries: String(held.entries), nodes: String(held.nodes), leaves: String(held.leaves), sourceBytes: String(held.sourceBytes) };
			return { values: { ...memoryValues(held.delta), ...arenaValues(held.arena) }, identity: facts, facts, release: () => held.release() };
		}
	};
}

async function rebuiltWorkload(engine: Engine, shape: RebuiltShape): Promise<Workload> {
	const { rebuiltList } = await scriptModule<RebuildModule>('scripts/ci/paired-refs/list-rebuild.mjs');
	return {
		calibrated: false,
		measure: async () => {
			const run = await rebuiltList(engine, shape);
			const facts = { items: String(run.items), rebuilds: String(run.steps), rendered: run.sha256 };
			const values = { ...memoryValues(run.delta), ...(run.arenaChunkBytes !== undefined && { arenaChunkBytes: run.arenaChunkBytes }) };
			return { values, identity: facts, facts, release: () => run.release() };
		}
	};
}

async function renderWorkload(request: WorkloadRequest, engine: Engine): Promise<Workload> {
	const batches = await batchModule();
	const { renderModuleFixturesPath } = await load('renderModulePaths');
	const fixtures = JSON.parse(readFileSync(join(request.tree, renderModuleFixturesPath(request.grammar)), 'utf8')) as { readonly kind: string; readonly input: object }[];
	const inputs = fixtures.flatMap((fixture) => (fixture.kind === 'render' ? [fixture.input] : []));
	const types = join(request.tree, 'packages', request.grammar, 'dist', 'types.js');
	const { KIND_NAMES } = (await import(pathToFileURL(types).href)) as { readonly KIND_NAMES: ReadonlyMap<number, string> };
	const digest = batches.hash(namedKinds(inputs, KIND_NAMES));
	return {
		calibrated: true,
		sample: () => {
			const start = performance.now();
			const texts = batches.renderPhase(engine, inputs);
			const fixtureRenderMs = performance.now() - start;
			const rendered = batches.hash(texts);
			const name = `${inputs.length} render fixtures`;
			return { values: { fixtureRenderMs }, identity: rendered, facts: { fixtures: String(inputs.length), rendered }, inputs: { 'render fixtures': digest }, entries: () => [{ name, rendered, edits: {} }] };
		}
	};
}

interface EngineHandle {
	readonly handle: unknown;
	dispose(): void;
}

interface NativeEngineModule {
	nativeEngine(addon: RecordAddon): EngineHandle;
}

interface RecordAddon {
	parseRecords(handle: unknown, source: string): string;
	arenaRenderAt(handle: unknown, root: number, leading: boolean, trailing: boolean, options: undefined, templates: undefined, read: readonly [number, number]): string;
}

interface ParsedRootRecord {
	readonly root: number;
	readonly read: readonly [number, number];
}

async function hydrationWorkload(request: WorkloadRequest): Promise<Workload> {
	const batches = await batchModule();
	const addon = addonOf<RecordAddon>(request);
	const { nativeEngine } = await scriptModule<NativeEngineModule>('scripts/ci/paired-refs/native-engine.mjs');
	const withEngine = <T>(use: (engine: EngineHandle) => T): T => {
		const engine = nativeEngine(addon);
		try {
			return use(engine);
		} finally {
			engine.dispose();
		}
	};
	const rootOf = (engine: EngineHandle, source: string): ParsedRootRecord => {
		const { root, read, allocation } = JSON.parse(addon.parseRecords(engine.handle, source)) as { readonly root: number | null; readonly read: number; readonly allocation: number };
		if (root === null) throw new Error('its root has no arena record');
		return { root, read: [read, allocation] };
	};
	const renderRoot = (engine: EngineHandle, { root, read }: ParsedRootRecord): string => addon.arenaRenderAt(engine.handle, root, false, false, undefined, undefined, read);
	const refused: string[] = [];
	const entries = withEngine((engine) =>
		corpusEntries(request.grammar).filter((entry) => {
			try {
				renderRoot(engine, rootOf(engine, entry.source));
				return true;
			} catch {
				refused.push(entry.name);
				return false;
			}
		})
	);
	return {
		calibrated: true,
		sample: () =>
			withEngine((engine) => {
				const start = performance.now();
				const roots = entries.map((entry) => rootOf(engine, entry.source));
				const parsed = performance.now();
				const texts = roots.map((root) => renderRoot(engine, root));
				const finished = performance.now();
				const rendered = batches.hash(texts);
				return {
					values: { recordParseMs: parsed - start, recordRenderMs: finished - parsed, recordPipelineMs: finished - start },
					identity: { rendered, refused },
					facts: { entries: String(entries.length), refused: String(refused.length), rendered },
					entries: () => entries.map((entry, at) => ({ name: entry.name, rendered: batches.hash(texts[at]), edits: {} }))
				};
			})
	};
}

const VALIDATION_MODULES = 'packages/tools/dist/profile';

interface ValidationBucketRun {
	readonly bucket: string;
	readonly counts: Readonly<Record<string, number>>;
	readonly timings: Readonly<Record<string, readonly number[]>>;
}

interface ValidationSampler {
	sampleValidationStorage(options: { grammar: string; storage: NodeStorage; warmup: number; iterations: number }): Promise<{ readonly corpus: { readonly sha256: string }; readonly buckets: readonly ValidationBucketRun[] }>;
}

interface ValidationFingerprint {
	bucketFingerprint(bucket: ValidationBucketRun): string;
}

const versionModule = async <T>(request: WorkloadRequest, file: string): Promise<T> => (await import(pathToFileURL(join(request.tree, VALIDATION_MODULES, file)).href)) as T;

async function validationWorkload(request: WorkloadRequest): Promise<Workload> {
	const batches = await batchModule();
	const sampler = await versionModule<ValidationSampler>(request, 'validation-storage-worker.js');
	const { bucketFingerprint } = await versionModule<ValidationFingerprint>(request, 'validation-storage.js');
	return {
		calibrated: true,
		sample: async () => {
			const { corpus, buckets } = await sampler.sampleValidationStorage({ grammar: request.grammar, storage: request.storage, warmup: 0, iterations: 1 });
			const fingerprints = buckets.map((bucket) => batches.hash(bucketFingerprint(bucket)));
			return {
				values: Object.fromEntries(buckets.flatMap(({ bucket, timings }) => Object.entries(timings).map(([phase, [ms]]) => [`${bucket}.${phase}Ms`, ms!]))),
				identity: fingerprints,
				facts: Object.fromEntries(buckets.map(({ bucket, counts }) => [bucket, Object.entries(counts).map(([name, count]) => `${name} ${count}`).join(', ')])),
				inputs: { corpus: corpus.sha256 },
				entries: () => buckets.map(({ bucket }, at) => ({ name: bucket, rendered: fingerprints[at], edits: {} }))
			};
		}
	};
}

async function libraryWorkload(request: WorkloadRequest): Promise<Workload> {
	const loaded = async (grammar: string): Promise<void> => {
		const source = SAMPLE_SOURCE[grammar];
		if (source === undefined) throw new Error(`no sample source for grammar ${grammar}`);
		const engine = await engineOf({ tree: request.tree, grammar, storage: request.storage });
		engine.render(engine.parse(source));
	};
	const residentAfter = async (grammars: readonly string[]): Promise<number> => {
		for (const grammar of grammars) await loaded(grammar);
		await collectGarbage();
		return process.memoryUsage.rss();
	};
	return {
		calibrated: false,
		measure: async () => {
			const others = stableGrammars().filter((grammar) => grammar !== request.grammar);
			const values = { oneGrammarRssBytes: await residentAfter([request.grammar]), allGrammarsRssBytes: await residentAfter(others) };
			const facts = { 'grammars loaded': [request.grammar, ...others].join(' ') };
			return { values, identity: facts, facts };
		}
	};
}

export async function workload(request: WorkloadRequest, engine: (api?: 'portable') => Promise<Engine>): Promise<Workload> {
	const { held, rebuilt, grammar } = KINDS[request.kind];
	if (held !== undefined) return heldWorkload(request, await engine(), held);
	if (rebuilt !== undefined) return rebuiltWorkload(await engine(), rebuilt);
	if (grammar === 'rust') return rustWorkload(request, await engine(), engine);
	switch (request.kind) {
		case 'built':
			return builtWorkload(request, await engine());
		case 'render':
			return renderWorkload(request, await engine());
		case 'hydration':
			return hydrationWorkload(request);
		case 'validation':
			return validationWorkload(request);
		case 'library':
			return libraryWorkload(request);
		default:
			return corpusWorkload(request, await engine());
	}
}
