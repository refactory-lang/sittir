import type {
	AnyUntypedNode,
	BuildSurface,
	BuilderMode,
	Engine,
	EngineIdentity,
	EngineOptions,
	EngineSettings,
	Interceptor,
	ErrorNode,
	ErrorRegion,
	FileChange,
	Language,
	LanguageAPI,
	LanguageIdentity,
	LanguageHooks,
	NativeEngineOptions,
	NodeStorage,
	ParseOptions,
	PortableSurface,
	PortableSurfaceOptions,
	PortableLanguageAPI,
	PortableModules,
	Pending,
	Rendered,
	RenderArgument,
	CreateEngineOptions,
	StructureTable,
	NativeSlot
} from '@semmetree/types';
import { engineClosed, engineOpened } from './engine-census.ts';
import { ParseErrors } from './parse-errors.ts';
import { bindTree, builderCountOf, rootKindOf, engineOf, foreignEngine, hydrateStored, inEngine, nodeStorageOf, pendingLeaves, takePendingLeaves, takePlacing, isPlacingBuilds, restorePlacing, stampEngineStorage, type EngineHandle, type OpenDraft, type TreeEngineHandle, type ViewNode } from './engine-scope.ts';
import { DraftNode, DraftSession, type TextCheck } from './draft.ts';
import type { DraftFunctions } from './draft-kinds.ts';
import { commentPlacedLeaves, draftCopy, draftUpdate } from './with-draft.ts';
import { keepLayout, layoutShell } from './exemplars.ts';
import { guardsOf, inLanguage as inLanguageOf, kindTestOf } from './language.ts';
import { dataBytes, metricsEnabled, recordFfi } from './metrics.ts';
import { checkHoisted, checkInput, checkRow, checkTexts, verifyStructure, type NamedMembership } from './verify-structure.ts';
import { Arena, type BuiltViews } from './built-arena.ts';
import { viewingErrors } from './error-view.ts';
import { ObjectStorage, objectsOf, type NodeData } from './object-storage.ts';
import { sideOwnersOf } from './node-data.ts';
import { readOwned } from './side-owners.ts';
import { isCoordinate, type TreeHandle } from './read.ts';
import { childView, hydrateWith } from './stored-slot.ts';
import { storedNodeOf } from './stored-node.ts';
import { queryFacet, type QueryHooks } from './query.ts';
import { refuseReviver } from './json-refusal.ts';
import { ARENA_FEATURE_REFUSED, createRenderHandle, nativeArenaRecords, saverOf, type TextWriter } from './engine.ts';
import { currentText, pendingFile, type FileVerb } from './pending.ts';
import { INPUT, isLeafLiteral, isObjectNode, isRecordPosition, type Held } from './handle.ts';
import { handleOf, isEmptyNode as isEmptyUntypedNode, isErrorNode, isNode, isNodeValue } from './utils.ts';

type Middleware<Call, Result> = (call: Call, next: () => Result) => Result;

type RenderCall<API extends LanguageAPI> = Parameters<NonNullable<Interceptor<API>['render']>>[0];

function interceptorChain<Call, Result>(
	hooks: readonly (Middleware<Call, Result> | undefined)[]
): ((call: Call, run: () => Result) => Result) | undefined {
	const active = hooks.filter((hook) => hook !== undefined);
	if (active.length === 0) return undefined;
	return (call, run) => {
		const invoke = (index: number): Result => {
			const hook = active[index];
			return hook === undefined ? run() : hook(call, () => invoke(index + 1));
		};
		return invoke(0);
	};
}

const loaded = new WeakMap<LanguageIdentity<LanguageAPI>, Promise<LanguageHooks<LanguageAPI>>>();

function loadLanguage<API extends LanguageAPI>(language: LanguageIdentity<API>): Promise<LanguageHooks<API>> {
	const cached = loaded.get(language);
	if (cached !== undefined) return cached as Promise<LanguageHooks<API>>;
	const loading = language.load().catch((cause: unknown) => {
		loaded.delete(language);
		throw new Error(`failed to load language "${language.name}"`, { cause });
	});
	loaded.set(language, loading);
	return loading;
}

async function loadNamespace<API extends LanguageAPI, M extends BuilderMode>(
	language: LanguageIdentity<API>,
	hooks: LanguageHooks<API>,
	mode: M
): Promise<API['build'][M]> {
	try {
		return await hooks.namespaces[mode]();
	} catch (cause) {
		throw new Error(`failed to load the ${mode} builder namespace of language "${language.name}"`, { cause });
	}
}

async function loadBuilders<API extends LanguageAPI, K extends keyof typeof BUILDER_MODULES>(language: LanguageIdentity<API>, hooks: LanguageHooks<API>, module: K): Promise<Awaited<ReturnType<LanguageHooks<API>[K]>>> {
	try {
		return (await hooks[module]()) as Awaited<ReturnType<LanguageHooks<API>[K]>>;
	} catch (cause) {
		throw new Error(`failed to load the ${BUILDER_MODULES[module]} of language "${language.name}"`, { cause });
	}
}

const BUILDER_MODULES = { records: 'arena storage', objects: 'object storage', draftBuilders: 'draft builders', setters: 'setters', resolveSlot: 'slot resolver', counts: 'argument counts' } as const;

function nativeEngineOptions<API extends LanguageAPI>(
	options: EngineSettings<API> | undefined,
	nodeStorage: NodeStorage
): NativeEngineOptions<API['options']> {
	return { ...(options?.render === undefined ? {} : { options: options.render }), nodeStorage };
}

function refuseWrite(): never {
	throw new Error('the builder namespace of an engine is read-only');
}

const storageOf = (handle: EngineHandle): Arena | ObjectStorage => handle.arena ?? objectsOf(handle);

function attempting<T>(handle: EngineHandle, run: () => T): T {
	return storageOf(handle).attempt(run);
}

type Builder = (...args: never[]) => unknown;

interface NameRoot {
	readonly from: object;
	readonly at: number;
}

type BuilderCall = (builder: Builder, self: unknown, args: readonly unknown[], path: string) => unknown;

type Attempt = (run: () => unknown) => unknown;

function placedCall(attempt: Attempt, build: (args: readonly unknown[]) => unknown, args: readonly unknown[], kindOf: (built: unknown) => number | undefined): unknown {
	const outer = takePlacing();
	let moved: readonly unknown[] | undefined;
	try {
		return attempt(() => {
			const built = build(args);
			const pending = takePlacing();
			const next = pending?.place(args, pending.ends, kindOf(built));
			if (next === undefined || next === args) return built;
			moved = next;
			throw moved;
		});
	} catch (error) {
		if (moved === undefined || error !== moved) throw error;
		const built = attempt(() => build(moved!));
		takePlacing();
		return built;
	} finally {
		restorePlacing(outer);
	}
}

function commentPlaced(storage: Arena | ObjectStorage): void {
	if (pendingLeaves.length !== 0 && !storage.building) commentPlacedLeaves(takePendingLeaves(storage));
}

function engineCall(handle: EngineHandle): BuilderCall {
	return (builder, self, args) =>
		inEngine(handle, () => {
			const storage = storageOf(handle);
			const built = storage.call((): unknown => handle.settle(Reflect.apply(builder, self, args)));
			commentPlaced(storage);
			return built;
		});
}

function placingEngineCall(handle: EngineHandle): BuilderCall {
	return (builder, self, args) =>
		inEngine(handle, () => {
			const storage = storageOf(handle);
			const built = placedCall(
				(run) => storage.call(run),
				(given) => handle.settle(Reflect.apply(builder, self, given)),
				args,
				(made) => (made as { readonly $type?: number }).$type
			);
			commentPlaced(storage);
			return built;
		});
}

function draftCall(session: DraftSession): BuilderCall {
	return (builder, self, args, path) => session.build(builder, self, args, path);
}

function placingDraftCall(session: DraftSession): BuilderCall {
	return (builder, self, args, path) =>
		placedCall(
			(run) => run(),
			(given) => session.build(builder, self, given, path),
			args,
			(made) => (made instanceof DraftNode ? session.dataOf(made).kind : undefined)
		);
}

type KindNamer = (kind: number | string) => string;

type SetterCounts = (kind: number, setter: string) => number | undefined;

function excessOf(args: ArrayLike<unknown>, takes: number): number | undefined {
	let given = args.length;
	while (given > takes && args[given - 1] === undefined) given--;
	return given > takes ? given : undefined;
}

function extraArguments(name: string, takes: number, given: number): TypeError {
	return new TypeError(`${name}: takes ${takes} argument${takes === 1 ? '' : 's'}, not ${given}`);
}

function builderName({ from, at }: NameRoot, path: string, kindName: KindNamer): string {
	const segments = path.split('.');
	const kind = rootKindOf(from) ?? (typeof from === 'function' ? builderCountOf(from as Builder)?.kind : undefined);
	return [kind === undefined ? segments[at]! : kindName(kind), ...segments.slice(at + 1)].join('.');
}

function countingSetters(withNode: EngineHandle['withNode'], takesOf: SetterCounts | undefined, kindName: KindNamer | undefined): EngineHandle['withNode'] {
	if (kindName === undefined || withNode === undefined || takesOf === undefined) return withNode;
	return (node, setter, args) => {
		const kind = (node as { readonly $type: number }).$type;
		const takes = takesOf(kind, setter);
		const given = takes === undefined ? undefined : excessOf(args, takes);
		if (given !== undefined) throw extraArguments(`${kindName(kind)}.$with.${setter}`, takes!, given);
		return withNode(node, setter, args);
	};
}

function countingCall(call: BuilderCall, named: NameRoot, kindName: KindNamer): BuilderCall {
	return (builder, self, args, path) => {
		const count = builderCountOf(builder);
		const given = count === undefined ? undefined : excessOf(args, count.takes);
		if (given !== undefined) throw extraArguments(builderName(named, path, kindName), count!.takes, given);
		return call(builder, self, args, path);
	};
}

function countingTrivia<T extends LanguageHooks<LanguageAPI>['trivia']>(trivia: T, kindName: KindNamer | undefined): T {
	if (kindName === undefined) return trivia;
	const oneText =
		<N>(name: string, build: (text: string) => N) =>
		(...args: [string]): N => {
			const given = excessOf(args, 1);
			if (given !== undefined) throw extraArguments(name, 1, given);
			return build(...args);
		};
	const { comment, spelled } = trivia;
	return Object.freeze({
		...trivia,
		...(comment === undefined ? {} : { comment: oneText('trivia.comment', comment) }),
		...(spelled === undefined ? {} : { spelled: Object.freeze(spelled.map((form) => Object.freeze({ ...form, build: oneText('trivia.spelled', form.build) }))) })
	});
}

function scopedTrivia<T extends LanguageHooks<LanguageAPI>['trivia']>(trivia: T, call: BuilderCall): T {
	const inScope =
		<F extends (...args: never[]) => unknown>(build: F): F =>
		((...args: unknown[]) => call(build as unknown as Builder, undefined, args, '')) as unknown as F;
	const { comment, spelled } = trivia;
	return Object.freeze({
		...trivia,
		...(comment === undefined ? {} : { comment: inScope(comment) }),
		...(spelled === undefined ? {} : { spelled: Object.freeze(spelled.map((form) => Object.freeze({ ...form, build: inScope(form.build) }))) })
	});
}

type HeldMembers = Map<string | symbol, { readonly member: unknown; readonly wrapper: unknown }>;

function scopedBuild<B>(build: B, call: BuilderCall, checking?: (named: NameRoot) => BuilderCall): B {
	const perPath = checking !== undefined;
	const proxies = new WeakMap<object, unknown>();
	const scope = (value: unknown, key: string | symbol, holder?: string, from?: NameRoot): unknown => {
		if (value === null || (typeof value !== 'function' && typeof value !== 'object')) return value;
		const known = perPath ? undefined : proxies.get(value);
		if (known !== undefined) return known;
		const path = holder === undefined ? String(key) : `${holder}.${String(key)}`;
		const held: HeldMembers | undefined = perPath ? new Map() : undefined;
		const named: NameRoot | undefined = perPath ? (from ?? { from: value, at: 0 }) : undefined;
		const made = checking === undefined || named === undefined ? call : checking(named);
		const under = perPath && holder === undefined && rootKindOf(value) === undefined ? undefined : named;
		const shell = typeof value === 'function' ? () => undefined : {};
		const proxy = new Proxy(shell, {
			get: (_, key, receiver) => {
				const member: unknown = Reflect.get(value, key, receiver);
				if (!Object.hasOwn(value, key)) return member;
				return held === undefined ? scope(member, key, path) : heldIn(held, member, key, path, under);
			},
			has: (_, key) => Reflect.has(value, key),
			ownKeys: () => Reflect.ownKeys(value),
			getOwnPropertyDescriptor: (_, key) => {
				const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
				if (descriptor === undefined) return undefined;
				return 'value' in descriptor ? { ...descriptor, value: held === undefined ? scope(descriptor.value, key, path) : heldIn(held, descriptor.value, key, path, under), configurable: true } : { ...descriptor, configurable: true };
			},
			getPrototypeOf: () => Reflect.getPrototypeOf(value),
			apply: (_, self, args: unknown[]) => {
				if (typeof value !== 'function') throw new TypeError('builder is not callable');
				return made(value as Builder, self, args, path);
			},
			set: refuseWrite,
			defineProperty: refuseWrite,
			deleteProperty: refuseWrite,
			setPrototypeOf: refuseWrite,
			preventExtensions: refuseWrite
		});
		if (!perPath) proxies.set(value, proxy);
		return proxy;
	};
	const heldIn = (held: HeldMembers, member: unknown, key: string | symbol, path: string, named: NameRoot | undefined): unknown => {
		const known = held.get(key);
		if (known !== undefined && known.member === member) return known.wrapper;
		const wrapper = scope(member, key, path, named ?? { from: member as object, at: path.split('.').length });
		held.set(key, { member, wrapper });
		return wrapper;
	};
	return scope(build, 'build') as B;
}

function releasing(rendered: Rendered, release: () => void, writeText: TextWriter): Rendered {
	const printed = (): string => {
		const text = rendered.toString();
		release();
		return text;
	};
	return createRenderHandle(printed, saverOf(rendered), writeText, () => {
		try {
			rendered[Symbol.dispose]();
		} finally {
			release();
		}
	});
}

function interceptedRender<Call>(
	call: Call,
	chain: Middleware<Call, string>,
	rendered: Rendered,
	materialize: () => string,
	writeText: TextWriter
): Rendered {
	const output: Rendered = createRenderHandle(
		() => chain(call, materialize),
		(path, create) => writeText(path, output.toString(), create),
		writeText,
		() => rendered[Symbol.dispose]()
	);
	return output;
}

const builderScopes = new WeakMap<object, <T extends object>(table: T) => T>();

export function scopeBuilders<T extends object>(engine: object, table: T): T {
	const scope = builderScopes.get(engine);
	if (scope === undefined) throw new Error('scopeBuilders: the engine was not made by createEngine');
	return scope(table);
}

function storedVerifierOf(mode: EngineOptions<LanguageAPI>['verifyStructure'], table: StructureTable, membership: NamedMembership): EngineHandle['verifyStored'] {
	if (mode !== 'runtime') return undefined;
	return (kind, stored) => {
		const row = table[kind];
		if (row !== undefined) checkRow(stored, row, membership, table);
	};
}

function textCheckOf(table: StructureTable): TextCheck {
	return (kind, slots) => {
		const row = table[kind];
		if (row !== undefined) checkTexts(slots, row);
	};
}

function settlerOf(
	mode: EngineOptions<LanguageAPI>['verifyStructure'],
	table: StructureTable,
	membership: NamedMembership
): EngineHandle['settle'] {
	if (mode !== 'runtime') return (node) => node;
	const seen = new WeakSet<object>();
	return (node) => {
		verifyStructure(node, table, membership, seen);
		return node;
	};
}

function keepingBuilt(settle: EngineHandle['settle'], view: ((data: object) => object) | undefined): EngineHandle['settle'] {
	if (view === undefined) return settle;
	const layouts: object[] = [];
	const views: object[] = [];
	const keepView = (shell: object): void => {
		views.push(layoutShell(view(shell)));
	};
	return (node) => settle(typeof node === 'object' && node !== null ? keepLayout(layouts, node, keepView) : node);
}

function admitterOf(mode: EngineOptions<LanguageAPI>['verifyStructure'], table: StructureTable, membership: NamedMembership): EngineHandle['admit'] {
	if (mode !== 'runtime') return undefined;
	return (kindId, args, declared, keysOnly) => {
		if (typeof kindId !== 'number') return;
		const row = table[kindId];
		if (row !== undefined) checkInput(row, args, declared, keysOnly === true ? undefined : membership, kindId);
	};
}

function kindNamerOf(mode: EngineOptions<LanguageAPI>['verifyStructure'], table: StructureTable, trivia: LanguageHooks<LanguageAPI>['trivia']): KindNamer | undefined {
	if (mode !== 'runtime') return undefined;
	return (kind) => (typeof kind === 'string' ? kind : String(table[kind]?.kind ?? trivia.kindName(kind) ?? kind));
}

function textAdmitterOf(mode: EngineOptions<LanguageAPI>['verifyStructure'], table: StructureTable): EngineHandle['admitText'] {
	if (mode !== 'runtime') return undefined;
	return (kind, pattern, text) => {
		const name = table[kind]?.kind ?? String(kind);
		if (!pattern.test(text)) throw new TypeError(`${name}: ${JSON.stringify(text)} is not the text of a ${name}`);
	};
}

function groupAdmitterOf(mode: EngineOptions<LanguageAPI>['verifyStructure'], table: StructureTable): EngineHandle['admitGroup'] {
	if (mode !== 'runtime') return undefined;
	return (kind, parts, needed) => {
		const given = Object.keys(parts).find((part) => parts[part] !== undefined);
		const missing = needed.find((part) => parts[part] === undefined);
		if (given !== undefined && missing !== undefined) throw new TypeError(`${table[kind]?.kind ?? String(kind)}: ${given} is given without ${missing}`);
	};
}

function ownAdmitterOf(mode: EngineOptions<LanguageAPI>['verifyStructure'], table: StructureTable, membership: NamedMembership): EngineHandle['admitOwn'] {
	if (mode !== 'runtime') return undefined;
	return (kind, input) => {
		if (isNodeValue(input) && input.$type !== kind) throw new TypeError(`${table[kind]?.kind ?? membership.nameOf?.(kind) ?? kind}: takes its own input or a node of its own kind, not a node of kind ${membership.nameOf?.(input.$type) ?? input.$type}`);
	};
}

function hoistedAdmitterOf(mode: EngineOptions<LanguageAPI>['verifyStructure'], table: StructureTable, membership: NamedMembership): EngineHandle['admitHoisted'] {
	if (mode !== 'runtime') return undefined;
	return (kind, property, values) => {
		const row = table[kind];
		if (row !== undefined) checkHoisted(row, property, values, membership);
	};
}

interface NodeStorageModule {
	readonly view: ViewNode;
	readonly viewRead: (data: object, tree: TreeHandle) => unknown;
	readonly nativeSlot: NativeSlot;
}

function loadModules<API extends LanguageAPI>(language: LanguageIdentity<API>, hooks: LanguageHooks<API>, storage: NodeStorage, mode: BuilderMode, verify: EngineOptions<LanguageAPI>['verifyStructure']) {
	return Promise.all([
		loadBuilders(language, hooks, storage === 'arena' ? 'records' : 'objects'),
		loadBuilders(language, hooks, 'draftBuilders'),
		loadBuilders(language, hooks, 'setters'),
		mode === 'default' ? loadBuilders(language, hooks, 'resolveSlot') : undefined,
		verify === 'runtime' ? loadBuilders(language, hooks, 'counts') : undefined
	]);
}

function assembleEngine<API extends LanguageAPI, M extends BuilderMode>(
	language: Language<API>,
	hooks: LanguageHooks<API>,
	mode: M,
	table: API['build'][M],
	options: EngineSettings<API> | undefined,
	storage: NodeStorage,
	[stored, draftBuilders, setters, resolveSlot]: Awaited<ReturnType<typeof loadModules>>
): Engine<API, M> {
	const nodes = stored as NodeStorageModule;
	const records = storage === 'arena' ? stored : undefined;
	const native = hooks.createNative(nativeEngineOptions(options, storage));
	let open = true;
	const kindName = kindNamerOf(options?.verifyStructure, hooks.structure, hooks.trivia);
	const identity: EngineIdentity<API> = Object.freeze({
		language,
		renderModuleHash: hooks.renderModuleHash,
		options: options?.render,
		trivia: countingTrivia(hooks.trivia, kindName),
		rootKinds: hooks.rootKinds
	});
	stampEngineStorage(identity, storage);
	const view = nodes.view;
	const viewed = (data: object): object => view(data as NodeData, handle, null);
	const named: NamedMembership = { ...hooks.membership, nameOf: (kind) => hooks.trivia.kindName(kind as API['kindId']), view: (stored) => storedNodeOf(hydrateStored(stored) as object, handle).node };
	const setterModule = setters as { readonly withNode?: EngineHandle['withNode']; readonly setterTakes?: SetterCounts };
	const handle: TreeEngineHandle = {
		current: identity,
		trivia: identity.trivia,
		hydrate: (value, tree) => hydrateWith(value, tree as TreeHandle, nodes.viewRead),
		view,
		withNode: countingSetters(setterModule.withNode, setterModule.setterTakes, kindName),
		querySlots: hooks.querySlots,
		refusedComments: (draftBuilders as DraftFunctions).refusedComments,
		nativeSlot: nodes.nativeSlot,
		structure: hooks.structure,
		membership: hooks.membership,
		settle: keepingBuilt(settlerOf(options?.verifyStructure, hooks.structure, named), records === undefined ? viewed : undefined),
		verifyStored: storedVerifierOf(options?.verifyStructure, hooks.structure, named),
		admit: admitterOf(options?.verifyStructure, hooks.structure, named),
		admitOwn: ownAdmitterOf(options?.verifyStructure, hooks.structure, named),
		admitText: textAdmitterOf(options?.verifyStructure, hooks.structure),
		admitGroup: groupAdmitterOf(options?.verifyStructure, hooks.structure),
		admitHoisted: hoistedAdmitterOf(options?.verifyStructure, hooks.structure, named)
	};
	const interceptors = options?.intercept ?? [];
	const parseChain = interceptorChain(interceptors.map((hook) => hook.parse?.bind(hook)));
	const renderChain = interceptorChain(interceptors.map((hook) => hook.render?.bind(hook)));
	const fileHooks = interceptors.flatMap((hook) => (hook.file === undefined ? [] : [hook.file.bind(hook)]));
	const scopedFor = <T extends object>(table: T, call: BuilderCall): T => scopedBuild(table, call, kindName === undefined ? undefined : (named) => countingCall(call, named, kindName));
	const call = engineCall(handle);
	const callOn = (table: object): BuilderCall => (isPlacingBuilds(table) ? placingEngineCall(handle) : call);
	const build = scopedFor(table, callOn(table)) as BuildSurface<API, M>;
	const materializeNative = (target: Parameters<typeof native.render>[0], rendered: Rendered): string => {
		if (!metricsEnabled) return rendered.toString();
		const kind =
			typeof target === 'number' ? String(target) : (hooks.trivia.kindName(target.$type) ?? String(target.$type));
		const before = performance.now();
		const text = rendered.toString();
		recordFfi(language.name, kind, dataBytes(target), performance.now() - before, text.length);
		return text;
	};
	const measured = (target: Parameters<typeof native.render>[0], rendered: Rendered): Rendered => {
		if (metricsEnabled) materializeNative(target, rendered);
		return rendered;
	};
	const renderCall = (target: RenderCall<API>['node'], renderOptions: API['options'] | undefined): RenderCall<API> => ({
		node: target,
		options: mergeRenderOptions(options?.render, renderOptions)
	});
	const refuseForeign = (target: unknown): void => {
		const foreign = foreignEngine(target, identity);
		if (foreign !== undefined) throw new Error(`cannot render a ${foreign.language.name} node through a ${language.name} engine`);
	};
	const isOfOther = (node: unknown): boolean => {
		const owner = engineOf(node);
		return owner !== undefined && owner !== engine && owner !== identity;
	};
	const returned = <T>(built: T): T => {
		if (handle.current !== engine) throw new Error('a callback of render or create disposed its engine: return the node, and dispose the engine afterwards');
		if (typeof built !== 'number' && typeof (built as { readonly $type?: unknown } | null | undefined)?.$type !== 'number') throw new TypeError(`a callback of render or create returns the node it built, not ${built === null ? 'null' : Array.isArray(built) ? 'an array' : typeof built}`);
		refuseForeign(built);
		if (isOfOther(built)) throw new Error('a callback of render or create returned a node another engine parsed or built: render or write it through that engine');
		return built;
	};
	const shown = <T>(built: T): T => {
		if (renderChain === undefined || typeof built !== 'object' || built === null || isLeafLiteral(built) || isRecordPosition(built)) return built;
		if (!isObjectNode(built)) return childView(built, handle, null, view) as T;
		return isCoordinate(built[INPUT]) ? (childView(built[INPUT], handle, built.$link ?? null, view) as T) : built;
	};
	const calling = <T>(verb: 'render' | 'create', callback: () => T): T => {
		if (handle.current !== engine) throw new Error(`${verb}: engine disposed; call it on a live engine`);
		return shown(attempting(handle, callback));
	};
	const renderInput = (target: RenderCall<API>['node'], renderOptions: API['options'] | undefined): Rendered => {
		refuseForeign(target);
		const rendered = native.render(target, renderOptions);
		return renderChain === undefined ? measured(target, rendered) : interceptedRender(renderCall(target, renderOptions), renderChain, rendered, () => materializeNative(target, rendered), writeText);
	};
	const parseAndBind = (source: string, parseOptions?: ParseOptions) => {
		const tree = native.parseTree(source, parseOptions);
		bindTree(tree, handle);
		return tree;
	};
	const writeText: TextWriter = (path, text, create) => native.writeText(path, text, create);
	type Source = string | ReturnType<NonNullable<typeof native.readSource>>;
	const readAndBind = (source: Source, parseOptions?: ParseOptions) => {
		const read =
			typeof source === 'string' ? native.parseAndRead(source, parseOptions) : source.parseAndRead(parseOptions);
		bindTree(read.tree, handle);
		return read;
	};
	const parse = (source: Source, parseOptions?: ParseOptions): API['root'] => {
		const file: { text?: string } | undefined = typeof source === 'string' ? undefined : {};
		const run = (): API['root'] => {
			if (handle.arena !== undefined)
				return handle.arena.parse(
					typeof source === 'string' ? source : source.handle,
					parseOptions,
					file
				) as API['root'];
			const { root } = readAndBind(source, parseOptions);
			return handle.objects!.parsedRoot({ ...(root as object) } as NodeData) as API['root'];
		};
		if (parseChain === undefined) return run();
		return parseChain({ source: () => (typeof source === 'string' ? source : (file!.text ??= source.text())) }, run);
	};
	const sourceFrom = (from: string | Uint8Array): Source => {
		if (!native.readSource) throw new Error(`${typeof from === 'string' ? 'engine.read' : 'engine.parse of bytes'} needs a native file reader`);
		return native.readSource(from, parseChain !== undefined);
	};
	const inLanguage = inLanguageOf(language);
	const refuseTexts = mode === 'strict' ? textCheckOf(hooks.structure) : undefined;
	const kindNameOf = (kind: number): string => hooks.trivia.kindName(kind as API['kindId']) ?? String(kind);
	type RootInput = Parameters<Engine<API, M>['write']>[1];
	const writable = (root: RootInput): RootInput => {
		if (isOfOther(root)) throw new Error(`cannot write a root another engine parsed or built; write it through that engine`);
		const kind = (root as AnyUntypedNode).$type as number;
		if (!hooks.rootKinds.includes(kind)) throw new Error(`cannot write ${kindNameOf(kind)} as a file: write and create take a ${hooks.rootKinds.map(kindNameOf).join(' or ')} root`);
		return root;
	};
	const fileChangeOf = (path: string, rendered: Rendered): FileChange => Object.freeze({ path, before: currentText(path), after: rendered.toString() });
	const pendingWrite = (path: string, verb: FileVerb, root: () => RootInput, release?: () => void): Pending =>
		pendingFile(
			path,
			verb,
			() => {
				let rendered: Rendered | undefined;
				const renderedNow = (): Rendered => (rendered ??= engine.render(root()));
				return {
					diff: () => fileChangeOf(path, renderedNow()),
					commit: () => {
						saverOf(renderedNow())(path, verb === 'create');
					},
					[Symbol.dispose]: () => {
						try {
							rendered?.[Symbol.dispose]();
						} finally {
							release?.();
						}
					}
				};
			},
			() => {
				using rendered = engine.render(root());
				return fileChangeOf(path, rendered);
			},
			fileHooks
		);
	const queryHooks: QueryHooks = {
		querySlots: hooks.querySlots,
		querySlotPaths: hooks.querySlotPaths,
		querySlotKinds: hooks.querySlotKinds,
		visitStored: hooks.visitStored,
		visitPlaces: hooks.visitPlaces,
		queryPaths: hooks.queryPaths,
		queryModifiers: hooks.queryModifiers,
		querySlotModifiers: hooks.querySlotModifiers,
		membership: hooks.membership,
		kindTest: kindTestOf(language),
		kindName: (kind) => hooks.trivia.kindName(kind),
		viewRead: nodes.viewRead,
		view
	};
	const engine: Engine<API, M> = {
		...identity,
		trivia: scopedTrivia(identity.trivia, call),
		build,
		is: guardsOf(language),
		kinds: language.kinds,
		types: undefined as unknown as API['types'],
		diagnostics: {
			buildProfile: native.buildProfile,
			arenaMemory: () => native.arenaMemory?.(handle.arena?.builderChunks()),
			renderTemplates: (node) => native.renderTemplates(node),
			parseTree: parseAndBind,
			parseAndRead: readAndBind
		},
		isNode: (value): value is API['node'] => isNode(value) && inLanguage(value),
		isErrorNode: (value): value is ErrorNode => isErrorNode(value) && inLanguage(value),
		reviver: refuseReviver,
		isEmptyNode: ((node: AnyUntypedNode): boolean => {
			const kind = hooks.trivia.kindName(node.$type);
			return (
				engine.isNode(node) &&
				kind !== undefined &&
				hooks.trivia.innerKinds.has(kind) &&
				isEmptyUntypedNode(node)
			);
		}) as Engine<API, M>['isEmptyNode'],
		parse: (source, parseOptions) => parse(typeof source === 'string' ? source : sourceFrom(source), parseOptions),
		query: ((node: object) => {
			if (handle.current !== engine)
				throw new Error('query: engine disposed; parse the source again with a live engine');
			const foreign = foreignEngine(node, identity);
			if (foreign !== undefined) {
				throw new Error(`cannot query a ${foreign.language.name} node through a ${language.name} engine`);
			}
			return queryFacet(node, queryHooks);
		}) as Engine<API, M>['query'],
		async read(path, parseOptions) {
			if (!open) throw new Error('read: engine disposed');
			return parse(sourceFrom(path), parseOptions);
		},
		render(node: RenderArgument<API, M>, renderOptions?: API['options']) {
			if (typeof node !== 'function') return renderInput(node, renderOptions);
			const built = calling('render', () => returned(node(build)));
			const release = (): void => engine.release(built);
			try {
				return releasing(renderInput(built, renderOptions), release, writeText);
			} catch (error) {
				release();
				throw error;
			}
		},
		create(path, fn) {
			let root: RootInput | undefined = calling('create', () => writable(returned(fn(build))));
			const own = (): RootInput => {
				if (root === undefined) throw new Error(`the create of ${path} is done, and the root it wrote is released`);
				if (!open) throw new Error('create: engine disposed; nothing is written');
				return root;
			};
			return pendingWrite(path, 'create', own, () => {
				const made = root;
				root = undefined;
				if (made !== undefined) engine.release(made);
			});
		},
		write(path, root) {
			return pendingWrite(path, 'write', () => writable(root));
		},
		release(node) {
			const owner = handleOf(node as unknown as Held);
			if (owner !== undefined && owner !== handle) throw new Error('an engine releases only the nodes its own builders returned');
			native.release(node);
			handle.objects?.release(node);
		},
		scope() {
			if (handle.current !== engine) throw new Error('scope: engine disposed; open a scope on a live engine');
			return storageOf(handle).commit();
		},
		dispose() {
			handle.current = identity;
			if (open) {
				open = false;
				engineClosed();
			}
			handle.arena?.engineDisposed();
			native.dispose();
		},
		[Symbol.dispose]() {
			engine.dispose();
		}
	};
	handle.current = engine;
	const frozen = Object.freeze(engine);
	stampEngineStorage(frozen, storage);
	builderScopes.set(frozen, (table) => scopedFor(table, callOn(table)));
	const openDraft = (): OpenDraft => {
		const session = new DraftSession(handle, draftBuilders, refuseTexts, resolveSlot);
		return { session, handle, build: scopedFor(table, isPlacingBuilds(table) ? placingDraftCall(session) : draftCall(session)) };
	};
	handle.editors = Object.freeze({
		open: openDraft,
		withDraft: <N extends object>(node: N, callback: unknown): N => {
			const copy = draftCopy(openDraft(), node, callback);
			commentPlaced((handle.arena ?? handle.objects)!);
			return copy;
		},
		updateDraft: (node: object, callback: unknown): void => {
			draftUpdate(openDraft(), node, callback);
			commentPlaced((handle.arena ?? handle.objects)!);
		}
	});
	if (records !== undefined) {
		const built = nativeArenaRecords(native);
		if (built === undefined) throw new Error(ARENA_FEATURE_REFUSED);
		const views = (records as { readonly builtViews?: BuiltViews }).builtViews;
		if (views === undefined) throw new Error(`the record builders of language "${language.name}" export no builtViews`);
		handle.arena = new Arena(built, viewingErrors(nodes.viewRead), handle, views);
	} else handle.objects = new ObjectStorage(handle);
	handle.builders = stored;
	engineOpened();
	return frozen;
}

async function loadPortableModules(language: LanguageIdentity<LanguageAPI>, { build, project, structures }: PortableModules) {
	try {
		return await Promise.all([build(), project(), structures()]);
	} catch (cause) {
		throw new Error(`failed to load the portable modules of language "${language.name}"`, { cause });
	}
}

function noFile(language: string, source: string | Uint8Array, errors: readonly ErrorRegion[]): string {
	const [first] = errors;
	const count = `${errors.length} syntax error${errors.length === 1 ? '' : 's'}`;
	if (first === undefined) return `the source does not read as a ${language} file`;
	const bytes = typeof source === 'string' ? new TextEncoder().encode(source) : source;
	const lines = new TextDecoder().decode(bytes.subarray(0, first.span.start)).split(/\r\n|\r|\n/);
	return `the source does not read as a ${language} file: ${count}, the first at line ${lines.length}, column ${lines.at(-1)!.length + 1}`;
}

async function assemblePortableSurface<API extends PortableLanguageAPI>(language: Language<API>, options: PortableSurfaceOptions<API>): Promise<PortableSurface<API>> {
	const hooks = await loadLanguage(language);
	if (hooks.portableModules === undefined) throw new Error(`language "${language.name}" has no portable surface: its grammar has no bindings`);
	const storage = nodeStorageOf(options);
	const [[build, project, structures], modules] = await Promise.all([loadPortableModules(language, hooks.portableModules), loadModules(language, hooks, storage, 'strict', options.verifyStructure)]);
	const engine = assembleEngine(language, hooks, 'strict', build as API['build']['strict'], options, storage, modules);
	const projected: PortableSurface<API>['project'] = (node, carried) => {
		const foreign = foreignEngine(node, engine);
		if (foreign !== undefined) throw new Error(`cannot project a ${foreign.language.name} node through a ${language.name} engine`);
		return readOwned(sideOwnersOf(node), () => project(node, carried)) as ReturnType<PortableSurface<API>['project']>;
	};
	const parse: PortableSurface<API>['parse'] = (source, parseOptions) => {
		const root = engine.parse(source, parseOptions);
		let keeps = false;
		try {
			const file = projected(root, () => void (keeps = true));
			if (file === root) throw new ParseErrors(root.$errors, noFile(language.name, source, root.$errors));
			return file as ReturnType<PortableSurface<API>['parse']>;
		} catch (cause) {
			keeps = false;
			throw cause;
		} finally {
			if (!keeps) engine.release(root);
		}
	};
	const surface = structures(guardsOf(language).portable, language.kinds.portable);
	const portableSurface: PortableSurface<API> = {
		language,
		renderModuleHash: engine.renderModuleHash,
		options: engine.options,
		trivia: engine.trivia,
		rootKinds: engine.rootKinds,
		build: engine.build as unknown as API['portable']['build'],
		kinds: surface.kinds as API['portable']['kinds'],
		is: surface.is as API['portable']['is'],
		parse,
		project: projected,
		render: (node, renderOptions) => engine.render(node as RenderArgument<API, 'strict'>, renderOptions),
		isNode: engine.isNode,
		release: engine.release,
		scope: engine.scope,
		dispose: engine.dispose,
		[Symbol.dispose]: engine.dispose,
		withFeatures: (() => frozen) as unknown as PortableSurface<API>['withFeatures']
	};
	const frozen = Object.freeze(portableSurface);
	stampEngineStorage(frozen, storage);
	builderScopes.set(frozen, (table) => scopeBuilders(engine, table));
	return frozen;
}

function mergeRenderOptions<O extends object>(engine: O | undefined, call: O | undefined): O {
	const merged: Record<string, unknown> = { ...engine, ...call };
	const layouts = [engine, call].flatMap((options) => {
		const layout = (options as { readonly layout?: unknown } | undefined)?.layout;
		return typeof layout === 'object' && layout !== null ? [layout] : [];
	});
	if (layouts.length > 0) merged['layout'] = Object.assign({}, ...layouts);
	return merged as O;
}

/**
 * Creates an engine for `language`, which builds with the builder namespace its `api` names: the loose builders of the
 * default engine, or the strict builders of `api: 'strict'`.
 *
 * @param options - Engine options. `api` picks the builder namespace, and only that one loads. `render` sets the engine's
 * render options and is checked against the language's options.
 * @returns The engine, once the language and its builder namespace have loaded.
 * @throws When the language or its builder namespace fails to load.
 */
export async function createEngine<
	API extends LanguageAPI,
	const R extends API['options'] = API['options'],
	const M extends BuilderMode = 'default'
>(language: Language<API>, options?: CreateEngineOptions<API, R, M>): Promise<Engine<API, M>>;
/**
 * Creates an engine for `language` over its portable vocabulary: it parses source into structures named by vocabulary path, and builds nodes from them.
 *
 * @param options - `api: 'portable'`, and the engine options every engine takes.
 * @returns The portable surface, once the language and its portable modules have loaded.
 * @throws When the language's grammar has no bindings, or the language fails to load.
 */
export async function createEngine<API extends PortableLanguageAPI, const R extends API['options'] = API['options']>(
	language: Language<API>,
	options: PortableSurfaceOptions<API, R>
): Promise<PortableSurface<API>>;
export async function createEngine<API extends LanguageAPI>(
	language: Language<API>,
	options?: CreateEngineOptions<API, API['options'], BuilderMode> | PortableSurfaceOptions<API>
): Promise<Engine<API, BuilderMode> | PortableSurface<API & PortableLanguageAPI>> {
	if (options?.api === 'portable') {
		return assemblePortableSurface(language as unknown as Language<API & PortableLanguageAPI>, options as unknown as PortableSurfaceOptions<API & PortableLanguageAPI>);
	}
	const hooks = await loadLanguage(language);
	const mode = options?.api ?? 'default';
	const storage = nodeStorageOf(options);
	const [table, modules] = await Promise.all([loadNamespace(language, hooks, mode), loadModules(language, hooks, storage, mode, options?.verifyStructure)]);
	return assembleEngine(language, hooks, mode, table, options, storage, modules);
}
