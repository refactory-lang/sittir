import type { Arena } from './built-arena.ts';
import type { DraftSession } from './draft.ts';
import type { DraftFunctions } from './draft-kinds.ts';
import type {
	AnyUntypedNode,
	EngineIdentity,
	KindMembership,
	NativeSlot,
	NodeCoordinate,
	NodeStorage,
	NodeStorageOptions,
	Pending,
	QuerySlots,
	Rendered,
	StructureTable,
	TriviaFacts
} from '@semmetree/types';
import { HANDLE, isLeafLiteral, isObjectNode, NOT_EDITABLE, type ObjectLink } from './handle.ts';
import type { NodeData, ObjectStorage } from './object-storage.ts';
import { assertHoldsTree, treeOf } from './tree-token.ts';
import type { TriviaSides } from './trivia.ts';
import { decodeTree, isCoordinate, type TreeHandle } from './read.ts';

export interface LiveEngine extends EngineIdentity {
	render(node: AnyUntypedNode | number, options?: object): Rendered;
	query(node: object): object;
	write(path: string, root: AnyUntypedNode): Pending;
}

export interface EngineHandle {
	current: LiveEngine | EngineIdentity;
	readonly trivia?: TriviaFacts;
	/** The arena an engine's record builders write into. */
	arena?: Arena;
	objects?: ObjectStorage;
	withNode?: (node: object, setter: string, args: readonly unknown[]) => unknown;
	editors?: DraftEditors;
	builders?: object;
	readonly refusedComments?: DraftFunctions['refusedComments'];
	readonly settle: <T>(node: T) => T;
	readonly admit?: (kindId: unknown, args: readonly unknown[], declared?: readonly string[], keysOnly?: boolean) => void;
	readonly admitText?: (kind: number, pattern: RegExp, text: string) => void;
	readonly admitGroup?: (kind: number, parts: Readonly<Record<string, unknown>>, needed: readonly string[]) => void;
	/** Checks that a node a loose builder of `kind` is given is one of that kind, for an engine verifying structure at run time. */
	readonly admitOwn?: (kind: number, input: unknown) => void;
	/** Checks the values a builder of `kind` stores before it writes them as a record, for an engine verifying structure at run time. */
	readonly verifyStored?: (kind: number, stored: Readonly<Record<string, unknown>>) => void;
	/** Checks the values a `$with` setter of hoisted slot `property` takes against the row of `kind`, for an engine verifying structure at run time. */
	readonly admitHoisted?: (kind: number, property: string, values: readonly unknown[]) => void;
}

export interface OpenDraft {
	readonly build: object;
	readonly session: DraftSession;
	readonly handle: TreeEngineHandle;
}

export interface DraftEditors {
	readonly open: () => OpenDraft;
	readonly withDraft: <N extends object>(node: N, callback: unknown) => N;
	readonly updateDraft: (node: object, callback: unknown) => void;
}

export type ViewNode = (data: NodeData, handle: EngineHandle | undefined, route: ObjectLink | null, given?: unknown, contents?: unknown) => object;

export interface TreeEngineHandle extends EngineHandle {
	hydrate: (value: unknown, tree: object) => unknown;
	readonly view: ViewNode;
	readonly querySlots: QuerySlots;
	readonly nativeSlot: NativeSlot;
	readonly structure: StructureTable;
	readonly membership: KindMembership;
}

export function sameLanguage(a: EngineIdentity, b: EngineIdentity): boolean {
	return a.language === b.language;
}

export interface PartEdit {
	readonly language: object;
	refuse(): never;
	held(part: Part, accessor: string): unknown;
	setSides(part: Part, sides: unknown): void;
}

export abstract class Part {
	abstract get $engine(): () => PartEdit;
}

export const isPart = (value: object): value is Part => value instanceof Part || Array.isArray(value);

type Owner = EngineHandle['current'] | PartEdit | undefined;

export function ownerOf(value: unknown): Owner {
	if (typeof value !== 'object' || value === null) return undefined;
	const bound = (value as { readonly $engine?: unknown }).$engine;
	if (typeof bound === 'function') return (bound as (this: unknown) => Owner).call(value);
	const tree = treeOf(value);
	return tree === undefined ? undefined : treeHandles.get(tree)?.current;
}

export function engineOf(value: unknown): EngineHandle['current'] | undefined {
	const owner = ownerOf(value);
	return owner !== undefined && 'refuse' in owner ? owner.refuse() : owner;
}

export function foreignEngine(value: unknown, identity: EngineIdentity): EngineHandle['current'] | undefined {
	const stamp = engineOf(value);
	return stamp !== undefined && !sameLanguage(stamp, identity) ? stamp : undefined;
}

const engineStorages = new WeakMap<object, NodeStorage>();

export function nodeStorageOf(options: NodeStorageOptions | undefined): NodeStorage {
	return options?.nodeStorage ?? 'arena';
}

/** Records how `engine`, a live engine or its identity, stores its nodes, which admission compares. */
export function stampEngineStorage(engine: object, storage: NodeStorage): void {
	engineStorages.set(engine, storage);
}

export function admitChildren(handle: EngineHandle, kind: string, slots: Readonly<Record<string, unknown>>): void {
	for (const slot in slots) admitEngines(handle, kind, slot, slots[slot]);
}

function kindLabel(current: EngineIdentity, kind: string | number): string {
	return typeof kind === 'string' ? kind : (current.trivia.kindName(kind) ?? String(kind));
}

export function admitChild(current: EngineIdentity, own: object | undefined, kind: string | number, slot: string, child: unknown): void {
	if (own !== undefined && typeof child === 'object' && child !== null && (child as { readonly $tree?: unknown }).$tree === own) return;
	const engine = engineOf(child);
	if (engine === undefined || engine === current) return;
	if (!sameLanguage(engine, current)) {
		throw new Error(`cannot build a ${current.language.name} ${kindLabel(current, kind)} with a ${engine.language.name} node in its ${slot}`);
	}
	if (isLeafLiteral(child)) return;
	const ours = engineStorages.get(current);
	const theirs = engineStorages.get(engine);
	if (ours !== undefined && theirs !== undefined && theirs !== ours) {
		throw new Error(`cannot build a ${kindLabel(current, kind)} with a node of an engine storing nodes as ${theirs} in its ${slot}; this engine stores them as ${ours}`);
	}
}

export function admitEngines(handle: EngineHandle | undefined, kind: string | number, slot: string, value: unknown): void {
	if (handle === undefined) return;
	const current = handle.current;
	const own = handle.arena?.tree;
	if (!Array.isArray(value)) admitChild(current, own, kind, slot, value);
	else for (const child of value) admitChild(current, own, kind, slot, child);
}

let active: EngineHandle | undefined;

export function inEngine<T>(handle: EngineHandle, fn: () => T): T {
	const previous = active;
	active = handle;
	try {
		return fn();
	} finally {
		active = previous;
	}
}

type PendingLeaf = readonly [leaf: object, sides: TriviaSides<unknown>, storage: object];

export const pendingLeaves: PendingLeaf[] = [];

export function commentOncePlaced(leaf: object, sides: TriviaSides<unknown>): void {
	pendingLeaves.push([leaf, sides, (active!.arena ?? active!.objects)!]);
}

export function takePendingLeaves(storage: object): readonly (readonly [leaf: object, sides: TriviaSides<unknown>])[] {
	const own: [leaf: object, sides: TriviaSides<unknown>][] = [];
	let kept = 0;
	for (const entry of pendingLeaves) {
		if (entry[2] === storage) own.push([entry[0], entry[1]]);
		else pendingLeaves[kept++] = entry;
	}
	pendingLeaves.length = kept;
	return own;
}

export type Placing = (args: readonly unknown[], ends: ReadonlySet<object>, kind: number | undefined) => readonly unknown[];

export interface PendingPlacing {
	readonly place: Placing;
	readonly ends: Set<object>;
}

const placingTables = new WeakSet<object>();

export function placingBuilds<T extends object>(builds: T): T {
	placingTables.add(builds);
	return builds;
}

export function isPlacingBuilds(builds: object): boolean {
	return placingTables.has(builds);
}

let placing: PendingPlacing | undefined;

export function placeOnceBuilt(place: Placing, ends: readonly object[]): void {
	placing ??= { place, ends: new Set() };
	for (const entry of ends) placing.ends.add(entry);
}

export function takePlacing(): PendingPlacing | undefined {
	const taken = placing;
	placing = undefined;
	return taken;
}

export function restorePlacing(outer: PendingPlacing | undefined): void {
	placing = outer;
}

export function currentHandle(): EngineHandle | undefined {
	return active;
}

export function viewInScope(data: NodeData): object {
	const handle = active as TreeEngineHandle | undefined;
	if (handle === undefined) throw new Error('a read node is viewed through the engine that read its tree, and no engine is in scope');
	return handle.view(data, handle, null);
}

export const NO_ENGINE = 'node has no engine; render it with engine.render(node)';

export const ENGINE_DISPOSED = 'engine disposed; render it with engine.render(node)';

export function renderText(handle: EngineHandle | undefined, node: object): string {
	if (handle === undefined) throw new Error(NO_ENGINE);
	if (!isLive(handle.current)) throw new Error(ENGINE_DISPOSED);
	return handle.current.render(node as AnyUntypedNode).toString();
}

const BUILDER_KIND = Symbol('semmetree.builderKind');
const BUILDER_TAKES = Symbol('semmetree.builderTakes');
const FORWARDS_TO: unique symbol = Symbol('semmetree.builderForwardsTo');
const TAKES_AT_LEAST: unique symbol = Symbol('semmetree.builderTakesAtLeast');

export interface BuilderCount {
	readonly kind?: number | string | undefined;
	readonly takes: number;
}

interface Counted {
	[BUILDER_KIND]?: number | string;
	[BUILDER_TAKES]?: number;
	[FORWARDS_TO]?: (...args: never[]) => unknown;
	[TAKES_AT_LEAST]?: number;
}

export function counted<F extends (...args: never[]) => unknown>(builder: F, takes: number, kind?: number | string): F {
	const marked = builder as Counted;
	marked[BUILDER_TAKES] = takes;
	if (kind !== undefined) marked[BUILDER_KIND] = kind;
	return builder;
}

export function builderCountOf(builder: (...args: never[]) => unknown): BuilderCount | undefined {
	const { [BUILDER_KIND]: kind, [BUILDER_TAKES]: takes, [FORWARDS_TO]: target, [TAKES_AT_LEAST]: least = 0 } = builder as Counted;
	if (takes !== undefined) return { takes, kind };
	const forwarded = target === undefined ? undefined : builderCountOf(target);
	return forwarded === undefined ? undefined : { takes: Math.max(forwarded.takes, least), kind: forwarded.kind };
}

export function countedLike<F extends (...args: never[]) => unknown>(wrapper: F, builder: (...args: never[]) => unknown, least = 0): F {
	const forwarding = wrapper as Counted;
	forwarding[FORWARDS_TO] = builder;
	if (least > 0) forwarding[TAKES_AT_LEAST] = least;
	return wrapper;
}

const rootKinds = new WeakMap<object, string>();

export function namedRoot<T extends object>(root: T, kind: string): T {
	rootKinds.set(root, kind);
	return root;
}

export function rootKindOf(root: object): string | undefined {
	return rootKinds.get(root);
}

/** A builder that calls the builder `pick` returns on each call: what a language's `raw.ts` exports, so the engine in scope decides which backend builds. */
export function dispatched<F extends (...args: never[]) => unknown>(pick: () => F): F {
	return function (this: unknown, ...args: unknown[]): unknown {
		return Reflect.apply(pick(), this, args);
	} as unknown as F;
}

const NO_BUILDERS = 'a builder runs only inside an engine: build through engine.build';

export function engineBuilders<T extends object>(): T {
	const builders = currentHandle()?.builders;
	if (builders === undefined) throw new Error(NO_BUILDERS);
	return builders as T;
}

/**
 * The built arena of `handle`, the one a record builder writes into.
 *
 * @throws When no engine with record construction is in scope.
 */
export function engineArenaOf(handle: EngineHandle | undefined): Arena {
	const arena = handle?.arena;
	if (arena === undefined) throw new Error('a record builder runs only in an engine that builds records');
	return arena;
}

export function treeArena(tree: object): Arena | undefined {
	return treeHandles.get(tree)?.arena;
}

export function isLive(current: EngineHandle['current']): current is LiveEngine {
	return 'render' in current;
}

const treeHandles = new WeakMap<object, TreeEngineHandle>();

export function bindTree(tree: object, handle: TreeEngineHandle): void {
	treeHandles.set(tree, handle);
}

export function treeEngineHandle(tree: object): TreeEngineHandle | undefined {
	return treeHandles.get(tree);
}

export function handleOf(node: object): EngineHandle | undefined {
	return isObjectNode(node) ? node[HANDLE] : treeEngineHandle((node as { readonly $tree: object }).$tree);
}

export function editorOf(node: object): DraftEditors {
	return editorsOf(handleOf(node));
}

export function editorsOf(handle: EngineHandle | undefined): DraftEditors {
	if (handle === undefined) throw new Error(NOT_EDITABLE);
	if (!isLive(handle.current)) throw new Error(ENGINE_DISPOSED);
	if (handle.editors === undefined) throw new Error(NOT_EDITABLE);
	return handle.editors;
}

export function liveTreeOf(coordinate: NodeCoordinate, tree = treeOf(coordinate)): TreeHandle {
	assertHoldsTree(coordinate);
	const current = tree === undefined ? undefined : treeHandles.get(tree)?.current;
	if (tree === undefined || current === undefined || !isLive(current)) {
		throw new Error(`this coordinate names tree ${decodeTree(coordinate.$treeHandle)}, which is no longer live: its engine was disposed or its tree released`);
	}
	return tree;
}

export function hydrateStored(value: unknown): unknown {
	if (!isCoordinate(value)) return value;
	const tree = liveTreeOf(value);
	const handle = treeHandles.get(tree)!;
	const caller = currentHandle();
	if (caller !== undefined && !sameLanguage(caller.current, handle.current)) {
		throw new Error(`a ${handle.current.language.name} node read through a ${caller.current.language.name} engine`);
	}
	return handle.hydrate(value, tree);
}

export function treeSlotTable(tree: object): QuerySlots | undefined {
	return treeHandles.get(tree)?.querySlots;
}

/** `value` as an accessor of a node of `tree` returns it, through the engine `tree` is bound to; `value` as it is when none is. */
export function hydrateOn(tree: object, value: unknown): unknown {
	const handle = treeHandles.get(tree);
	return handle === undefined ? value : handle.hydrate(value, tree);
}

export function inTreeEngine<T>(tree: object, fn: () => T): T {
	const handle = treeHandles.get(tree);
	return handle === undefined || handle === active ? fn() : inEngine(handle, fn);
}
