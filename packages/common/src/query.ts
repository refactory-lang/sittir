import type {
	AnyUntypedNode,
	Cond,
	CountRef,
	ItemRecorder,
	ItemPlace,
	KindMembership,
	PortableKind,
	PortableNamespace,
	PresenceRef,
	QueryModifiers,
	QueryPaths,
	QueryPlan,
	QuerySlotModifiers,
	QuerySlotPath,
	QuerySlotKinds,
	QuerySlotPaths,
	QuerySlots,
	Recorder,
	SlotRef,
	SlotSubject,
	TextRef,
	NodeCoordinate
} from '@sittir/types';
import { inTreeEngine } from './engine-scope.ts';
import type { CellSite } from './record-cell.ts';
import type { TreeHandle } from './read.ts';
import { treeOf } from './tree-token.ts';
import { handleArenaOf } from './built-ref.ts';
import { coordinateAddress, hydrateWith, nodeAddressOf, type NodeAddress } from './utils.ts';
import { nodeEquals } from './equals.ts';
import { slotItems } from './record-view.ts';
import { patternRefusal } from './query-pattern.ts';
import { kindOf, type KindTest } from './language.ts';

export interface DescendantWalk {
	readonly from: NodeAddress;
	readonly kinds?: readonly number[];
	readonly plan?: QueryPlan;
	readonly resume?: readonly number[];
	readonly limit: number;
	readonly depth?: number;
}

export interface NamedLeaf {
	readonly $node: number;
	readonly $site: CellSite;
	readonly $textRef: number;
}

export interface DescendantBatch {
	readonly items: readonly (NodeCoordinate | NamedLeaf | number)[];
	readonly resume: readonly number[] | null;
	readonly origin: NodeAddress;
}

export interface TreeQuery {
	descendants(walk: DescendantWalk): DescendantBatch;
	planHolds(addresses: readonly NodeAddress[], plan: QueryPlan): readonly boolean[];
}

export interface QueryHooks {
	readonly querySlots: QuerySlots;
	readonly querySlotPaths: QuerySlotPaths;
	readonly querySlotKinds: QuerySlotKinds;
	readonly queryPaths: QueryPaths | undefined;
	readonly queryModifiers: QueryModifiers | undefined;
	readonly querySlotModifiers: QuerySlotModifiers | undefined;
	readonly membership: KindMembership;
	readonly kindTest: KindTest;
	readonly kindName: (kind: number) => string | undefined;
	readonly wrap: (data: unknown, tree: unknown) => unknown;
}

export const BATCH_LIMITS: readonly number[] = [1, 4, 16, 64, 256];

const NO_TREE =
	'query: this node holds no parsed tree (a built node, a $with draft, or a copy that lost its tree); render it, parse the text, and query the root that parse returns';

export function queryFacet(node: object, hooks: QueryHooks): object {
	const tree = treeOf(node) ?? handleArenaOf(node)?.tree;
	const from = nodeAddressOf(node as AnyUntypedNode);
	if (tree?.query === undefined || from === undefined) throw new Error(NO_TREE);
	const kind = (node as AnyUntypedNode).$type;
	const context: Context = { tree, query: tree.query, hooks };
	return new Proxy<Facet>({ node, kind: typeof kind === 'number' ? kind : -1, from, context }, FACET);
}

interface Context {
	readonly tree: TreeHandle;
	readonly query: TreeQuery;
	readonly hooks: QueryHooks;
}

interface Facet {
	readonly node: object;
	readonly kind: number;
	readonly from: NodeAddress;
	readonly context: Context;
}

const FACET_NAMES = ['$children', '$descendants'] as const;

function facetNames(facet: Facet): readonly string[] {
	return [...FACET_NAMES, ...slotsOf(facet.context.hooks, facet.kind).keys()];
}

const FACET: ProxyHandler<Facet> = {
	get(facet, key) {
		if (typeof key !== 'string') return undefined;
		if (key === '$children') return walkView(facet, 1);
		if (key === '$descendants') return walkView(facet, undefined);
		if (slotsOf(facet.context.hooks, facet.kind).has(key))
			return view(facet.context, { slot: key, node: facet.node }, []);
		if (key === 'then') return undefined;
		return refuse(`query: ${kindLabel(facet.context, facet.kind)} has no slot '${key}'`);
	},
	has: (facet, key) => typeof key === 'string' && facetNames(facet).includes(key),
	ownKeys: (facet) => [...facetNames(facet)],
	getOwnPropertyDescriptor: (facet, key) =>
		typeof key === 'string' && facetNames(facet).includes(key)
			? { configurable: true, enumerable: true, value: FACET.get!(facet, key, facet) }
			: undefined,
	set: () => refuse('query: a facet is read-only'),
	defineProperty: () => refuse('query: a facet is read-only'),
	deleteProperty: () => refuse('query: a facet is read-only'),
	setPrototypeOf: () => refuse('query: a facet is read-only')
};

function walkView(facet: Facet, depth: number | undefined): QueryView {
	return view(facet.context, { from: facet.from, depth }, []);
}

function kindLabel(context: Context, kind: number): string {
	return context.hooks.kindName(kind) ?? `kind ${kind}`;
}

interface SlotPath {
	readonly subjects: readonly SlotSubject[];
	readonly items: number;
}

interface QuerySlot {
	readonly path: SlotPath;
	readonly keyword: string | undefined;
	readonly keywordKind: number | undefined;
}

const slotTables = new WeakMap<QuerySlots, Map<number, ReadonlyMap<string, QuerySlot>>>();
const NO_SLOTS: ReadonlyMap<string, QuerySlot> = new Map();
const NO_SLOT: SlotPath = Object.freeze({ subjects: [{ slots: {} }], items: 0 });

function pathOf(kind: number, slot: number, through: QuerySlotPath | undefined): SlotPath {
	return { subjects: [[kind, slot] as const, ...(through?.steps ?? [])].map(([holder, number]) => Object.freeze({ slots: Object.freeze({ [holder]: number }) })), items: through?.items ?? 0 };
}

function heldAt({ subjects, items }: SlotPath, at: number | undefined, test: (subject: SlotSubject & ItemPlace) => QueryPlan): QueryPlan {
	const placed = subjects.map((subject, level) => (level === items && at !== undefined ? { at, ...subject } : subject));
	return placed.slice(0, -1).reduceRight((of, subject) => ({ op: 'child', ...subject, of }), test(placed.at(-1)!));
}

function slotsOf({ querySlots: table, querySlotPaths }: QueryHooks, kind: number): ReadonlyMap<string, QuerySlot> {
	let byKind = slotTables.get(table);
	if (byKind === undefined) slotTables.set(table, (byKind = new Map()));
	let slots = byKind.get(kind);
	if (slots === undefined)
		byKind.set(
			kind,
			(slots =
				table[kind] === undefined
					? NO_SLOTS
					: new Map(
							table[kind].map(([accessor, slot, keyword, , keywordKind]) => [
								accessor,
								{ path: pathOf(kind, slot, querySlotPaths(kind, accessor)), keyword, keywordKind }
							])
						))
		);
	return slots;
}

function everyAccessor(table: QuerySlots): ReadonlySet<string> {
	return new Set(Object.values(table).flatMap((row) => row.map(([accessor]) => accessor)));
}

function refuse(message: string): never {
	throw new TypeError(message);
}

const ALWAYS: QueryPlan = Object.freeze({ op: 'and', of: Object.freeze([]) });
const NEVER: QueryPlan = Object.freeze({ op: 'or', of: Object.freeze([]) });

function anyOf(plans: readonly QueryPlan[]): QueryPlan {
	const [only, ...rest] = plans;
	return only !== undefined && rest.length === 0 ? only : { op: 'or', of: plans };
}

function carriedBy(context: Context, kind: number, flag: string): QueryPlan {
	const plan = context.hooks.queryModifiers?.planOf(kind, flag);
	if (plan === undefined || plan === null) refuse(`query: ${kindLabel(context, kind)} has no plan for its modifier ${flag}`);
	return { op: 'and', of: [{ op: 'is', self: true, types: [kind] }, plan] };
}

function slotFlagRef(context: Context, slot: string, path: SlotPath, kind: number, accessor: string): (flag: string) => Cond {
	return (flag) => {
		if (typeof flag !== 'string') refuse(`query: ${slot}.is takes the name of a modifier`);
		const held = context.hooks.querySlotModifiers?.testOf(kind, accessor, flag);
		if (held === undefined) refuse(`query: no kind ${slot} holds declares the modifier ${flag}`);
		if ('kind' in held) refuse(`query: ${flag} on ${kindLabel(context, held.kind)}, which ${slot} holds, depends on the node's context`);
		const { types, kinds } = held;
		return cond(
			heldAt(path, undefined, ({ slots }) => {
				const always: QueryPlan[] = types.length === 0 ? [] : [{ op: 'is', slots, types }];
				const carried: QueryPlan[] = kinds.length === 0 ? [] : [{ op: 'child', slots, of: anyOf(kinds.map((kind) => carriedBy(context, kind, flag))) }];
				return anyOf([...always, ...carried]);
			})
		);
	};
}

function shapeFlagRef(context: Context, slot: string): (flag: string) => Cond {
	return (flag) => {
		if (typeof flag !== 'string') refuse(`query: ${slot}.is takes the name of a modifier`);
		if (context.hooks.querySlotModifiers?.isDeclared(slot, flag) !== true) refuse(`query: no kind a ${slot} slot of this grammar holds declares the modifier ${flag}`);
		return cond(ALWAYS);
	};
}

type ItemCondition = ((item: ItemRecorder<unknown>) => Cond) | undefined;

function itemsMeeting(context: Context, slot: string, path: SlotPath, kind: number, accessor: string): (condition?: ItemCondition) => Cond {
	return (condition) => {
		if (condition === undefined) return cond(heldAt(path, undefined, (subject) => ({ op: 'present', ...subject })));
		if (typeof condition !== 'function') refuse(`query: ${slot}.some takes a callback that records a condition`);
		const kinds = context.hooks.querySlotKinds(kind, accessor);
		if (kinds.length === 0) refuse(`query: ${slot} holds texts, which have no slots to test; compare them with eq or match`);
		const about = kinds.flatMap((held) => {
			const plan = aboutPlanOf(condition(recorder(context, held, kinds, slot)));
			return plan === undefined ? [] : [[held, plan] as const];
		});
		if (about.length === 0) refuse(`query: no kind ${slot} holds has all the slots and modifiers its condition asks one item for`);
		const arms = mergedArms(about);
		const of = arms.length === 1 && about.length === kinds.length ? arms[0]!.plan : anyOf(arms.map(({ kinds: types, plan }): QueryPlan => ({ op: 'and', of: [{ op: 'is', self: true, types }, plan] })));
		return cond(heldAt(path, undefined, (subject) => ({ op: 'child', ...subject, of })));
	};
}

function shapeSome(context: Context, slot: string): (condition?: ItemCondition) => Cond {
	return (condition) => {
		if (condition === undefined) return cond(ALWAYS);
		if (typeof condition !== 'function') refuse(`query: ${slot}.some takes a callback that records a condition`);
		planOf(condition(recorder(context, undefined)));
		return cond(ALWAYS);
	};
}

function flagRef(context: Context, kind: number | undefined, among: readonly number[], owner: string): (flag: string) => Cond {
	return (flag) => {
		if (typeof flag !== 'string') refuse('query: is takes the name of a modifier');
		if (kind === undefined) {
			if (context.hooks.queryModifiers?.isDeclared(flag) !== true) refuse(`query: no kind of this grammar declares the modifier ${flag}`);
			return cond(ALWAYS);
		}
		const plan = context.hooks.queryModifiers?.planOf(kind, flag);
		if (plan === undefined) {
			if (among.some((other) => context.hooks.queryModifiers?.planOf(other, flag) !== undefined)) return SKIPPED;
			refuse(`query: ${owner} declares no modifier ${flag}`);
		}
		if (plan === null) refuse(`query: ${flag} on ${owner} depends on the node's context`);
		return cond(plan);
	};
}

type Source =
	| { readonly slot: string; readonly node: object }
	| { readonly from: NodeAddress; readonly depth: number | undefined };

type Where = (slots: Recorder<unknown>) => Cond;

type Step =
	| { readonly op: 'ofKinds'; readonly kinds: ReadonlySet<number> }
	| { readonly op: 'where'; readonly condition: Where }
	| { readonly op: 'slice'; readonly start: number; readonly end: number | undefined }
	| { readonly op: 'filter'; readonly fn: (node: unknown, index: number) => unknown }
	| { readonly op: 'map'; readonly fn: (node: unknown, index: number) => unknown }
	| { readonly op: 'flatMap'; readonly fn: (node: unknown, index: number) => unknown };

type Declarative = Extract<Step, { readonly op: 'ofKinds' | 'where' | 'slice' }>;

function isDeclarative(step: Step): step is Declarative {
	return step.op === 'ofKinds' || step.op === 'where' || step.op === 'slice';
}

export function splitPlan(steps: readonly Step[]): {
	readonly early: readonly Declarative[];
	readonly late: readonly Step[];
} {
	const early: Declarative[] = [];
	const late: Step[] = [];
	for (const step of steps) {
		if (late.length === 0 && isDeclarative(step)) early.push(step);
		else late.push(step);
	}
	return { early, late };
}

interface Entry {
	readonly kind: number | undefined;
	readonly address: NodeAddress | undefined;
	readonly hydrate: () => unknown;
}

type Fn = (node: unknown, index: number) => unknown;

interface QueryView extends Iterable<unknown> {
	filter(fn: Fn): QueryView;
	map(fn: Fn): QueryView;
	flatMap(fn: Fn): QueryView;
	slice(start?: number, end?: number): QueryView;
	ofType(kind: number | PortableKind | PortableNamespace): QueryView;
	where(condition: Where): QueryView;
	find(predicate?: Fn): unknown;
	findIndex(predicate: Fn): number;
	some(predicate: Fn): boolean;
	every(predicate: Fn): boolean;
	includes(node: unknown): boolean;
	reduce(fn: (accumulated: unknown, node: unknown, index: number) => unknown, ...initial: [unknown?]): unknown;
	forEach(fn: (node: unknown, index: number) => void): void;
	at(index: number): unknown;
}

function view(context: Context, source: Source, steps: readonly Step[]): QueryView {
	const next = (...added: Step[]): QueryView => view(context, source, [...steps, ...added]);
	const items = (): Iterable<unknown> => run(context, source, steps);
	return {
		filter: (fn) => next({ op: 'filter', fn }),
		map: (fn) => next({ op: 'map', fn }),
		flatMap: (fn) => next({ op: 'flatMap', fn }),
		slice: (start, end) => next(sliceStep(start, end)),
		ofType: (kind) => next(...ofTypeSteps(context, kind)),
		where: (condition) => next(whereStep(context, steps, condition)),
		find: (predicate) => find(items(), predicate),
		findIndex: (predicate) => findIndex(items(), predicate),
		some: (predicate) => findIndex(items(), predicate) >= 0,
		every: (predicate) => findIndex(items(), (node, index) => !predicate(node, index)) < 0,
		includes: (node) => findIndex(items(), (candidate) => candidate === node || (typeof candidate === 'object' && candidate !== null && nodeEquals.call(candidate, node))) >= 0,
		reduce: (fn, ...initial) => reduce(items(), fn, initial),
		forEach: (fn) => forEach(items(), fn),
		at: (index) => at(items(), index),
		[Symbol.iterator]: () => items()[Symbol.iterator]()
	};
}

function sliceStep(start: number | undefined, end: number | undefined): Step {
	return {
		op: 'slice',
		start: toIntegerOrInfinity(start),
		end: end === undefined ? undefined : toIntegerOrInfinity(end)
	};
}

function ofTypeSteps(context: Context, kind: unknown): readonly Step[] {
	if (typeof kind === 'number') return [{ op: 'ofKinds', kinds: new Set(context.hooks.membership.membersOf(kind)) }];
	const path = portablePathArgument(kind);
	if (path === undefined) refuse('query: ofType takes a kind id, a portable kind or a portable namespace');
	const read = context.hooks.queryPaths?.(path);
	const ofKinds: Step = { op: 'ofKinds', kinds: new Set(read?.kinds) };
	const reads = read?.reads;
	return reads === undefined ? [ofKinds] : [ofKinds, { op: 'filter', fn: (node) => (typeof node === 'number' ? reads(node) : reads((node as AnyUntypedNode).$type as number, node as AnyUntypedNode)) }];
}

function portablePathArgument(value: unknown): string | undefined {
	if (typeof value !== 'object' || value === null) return undefined;
	const { $path, $namespace } = value as Partial<PortableKind & PortableNamespace>;
	return typeof $path === 'string' ? $path : typeof $namespace === 'string' ? $namespace : undefined;
}

function whereStep(context: Context, steps: readonly Step[], condition: Where): Step {
	const kinds = knownKinds(context, steps);
	if (kinds === undefined) planOf(condition(recorder(context, undefined)));
	else for (const kind of kinds) compileFor(context, condition, kind);
	return { op: 'where', condition };
}

function* run(context: Context, source: Source, steps: readonly Step[]): Iterable<unknown> {
	const { early, late } = splitPlan(steps);
	const entries = 'slot' in source ? slotEntries(context, source, early) : walkEntries(context, source, early);
	let items: Iterable<unknown> = hydrated(entries);
	for (const step of late) items = applyStep(step, items, context);
	yield* items;
}

function* slotEntries(
	context: Context,
	source: { readonly slot: string; readonly node: object },
	early: readonly Declarative[]
): Iterable<readonly Entry[]> {
	yield* declarativeSteps([viewedItems(context, source).map(entryOfItem)], early, context);
}

function viewedItems(context: Context, { slot, node }: { readonly slot: string; readonly node: object }): readonly unknown[] {
	const items = slotItems(node, slot);
	const held = slotsOf(context.hooks, (node as AnyUntypedNode).$type as number).get(slot);
	return held?.keyword === undefined ? items : items.flatMap((item) => (typeof item === 'number' ? Array.from({ length: item }, () => held.keywordKind) : [item]));
}

function* walkEntries(
	context: Context,
	source: { readonly from: NodeAddress; readonly depth: number | undefined },
	early: readonly Declarative[]
): Iterable<readonly Entry[]> {
	const pushed = pushdown(context, early);
	if (pushed === 'none') return;
	yield* declarativeSteps(batches(context, source, pushed.kinds, pushed.plan), early.slice(pushed.count), context);
}

function pushdown(
	context: Context,
	early: readonly Declarative[]
): { kinds: readonly number[]; plan: QueryPlan | undefined; count: number } | 'none' {
	let kinds: ReadonlySet<number> | undefined;
	const plans: QueryPlan[] = [];
	let count = 0;
	for (const step of early) {
		if (step.op === 'ofKinds') {
			kinds = narrowed(kinds, step.kinds);
			if (kinds.size === 0) return 'none';
		} else if (step.op === 'where') {
			const plan = kinds === undefined ? undefined : sharedPlan(context, step.condition, kinds);
			if (plan === undefined) break;
			plans.push(plan);
		} else break;
		count++;
	}
	return {
		kinds: kinds === undefined ? [] : [...kinds],
		plan: plans.length === 0 ? undefined : plans.length === 1 ? plans[0] : { op: 'and', of: plans },
		count
	};
}

function* batches(
	context: Context,
	source: { readonly from: NodeAddress; readonly depth: number | undefined },
	kinds: readonly number[],
	plan: QueryPlan | undefined
): Iterable<readonly Entry[]> {
	const { query, tree, hooks } = context;
	let from = source.from;
	let resume: readonly number[] | undefined;
	for (let call = 0; ; call++) {
		const limit = BATCH_LIMITS[Math.min(call, BATCH_LIMITS.length - 1)]!;
		const batch = query.descendants({
			from,
			limit,
			...(kinds.length > 0 ? { kinds } : {}),
			...(plan === undefined ? {} : { plan }),
			...(resume === undefined ? {} : { resume }),
			...(source.depth === undefined ? {} : { depth: source.depth })
		});
		yield batch.items.map((item) => (typeof item === 'number' ? entryOfItem(item) : '$textRef' in item ? entryOfLeaf(item, tree, hooks) : entryOfCoordinate(item, tree, hooks)));
		if (batch.resume === null) return;
		from = batch.origin;
		resume = batch.resume;
	}
}

function find(items: Iterable<unknown>, predicate: Fn | undefined): unknown {
	let index = 0;
	for (const node of items) if (predicate === undefined || predicate(node, index++)) return node;
	return undefined;
}

function findIndex(items: Iterable<unknown>, predicate: Fn): number {
	let index = 0;
	for (const node of items) {
		if (predicate(node, index)) return index;
		index++;
	}
	return -1;
}

function reduce(
	items: Iterable<unknown>,
	fn: (accumulated: unknown, node: unknown, index: number) => unknown,
	initial: readonly unknown[]
): unknown {
	let index = 0;
	let started = initial.length > 0;
	let accumulated = initial[0];
	for (const node of items) {
		if (started) accumulated = fn(accumulated, node, index);
		else {
			accumulated = node;
			started = true;
		}
		index++;
	}
	if (!started) refuse('query: reduce of an empty view with no initial value');
	return accumulated;
}

function forEach(items: Iterable<unknown>, fn: (node: unknown, index: number) => void): void {
	let index = 0;
	for (const node of items) fn(node, index++);
}

function at(items: Iterable<unknown>, at: number): unknown {
	const index = toIntegerOrInfinity(at);
	if (index < 0) return [...items].at(index);
	let position = 0;
	for (const node of items) if (position++ === index) return node;
	return undefined;
}

function toIntegerOrInfinity(value: number | undefined): number {
	const number = Number(value);
	return Number.isNaN(number) ? 0 : Math.trunc(number);
}

function entryOfItem(item: unknown): Entry {
	const node = item !== null && typeof item === 'object' ? (item as AnyUntypedNode) : undefined;
	return {
		kind: kindOf(item),
		address: node === undefined ? undefined : nodeAddressOf(node),
		hydrate: () => item
	};
}

function entryOfCoordinate(coordinate: NodeCoordinate, tree: TreeHandle, hooks: QueryHooks): Entry {
	return {
		kind: coordinate.$type,
		address: coordinateAddress(coordinate),
		hydrate: () => inTreeEngine(tree, () => hydrateWith(coordinate, tree, hooks.wrap))
	};
}

function entryOfLeaf(leaf: NamedLeaf, tree: TreeHandle, hooks: QueryHooks): Entry {
	const arena = tree.arena;
	if (arena === undefined) throw new Error(`a query named the leaf at word ${leaf.$site[0]} of the record at ${leaf.$node} by its TextRef, but its tree has no arena`);
	return {
		kind: arena.textRefSlice(leaf.$textRef).kind,
		address: { $node: leaf.$node, $site: leaf.$site },
		hydrate: () => inTreeEngine(tree, () => hydrateWith(arena.named(leaf), tree, hooks.wrap))
	};
}

function* hydrated(batches: Iterable<readonly Entry[]>): Iterable<unknown> {
	for (const batch of batches) for (const entry of batch) yield entry.hydrate();
}

function* declarativeSteps(
	batches: Iterable<readonly Entry[]>,
	steps: readonly Declarative[],
	context: Context
): Iterable<readonly Entry[]> {
	let stream = batches;
	for (const step of steps) stream = declarativeStep(step, stream, context);
	yield* stream;
}

function declarativeStep(
	step: Declarative,
	batches: Iterable<readonly Entry[]>,
	context: Context
): Iterable<readonly Entry[]> {
	switch (step.op) {
		case 'ofKinds':
			return mapBatches(batches, (batch) => batch.filter((entry) => entry.kind !== undefined && step.kinds.has(entry.kind)));
		case 'where':
			return mapBatches(batches, (batch) => whereHolds(batch, step.condition, context));
		case 'slice':
			return sliceBatches(batches, step.start, step.end);
	}
}

function* mapBatches(
	batches: Iterable<readonly Entry[]>,
	fn: (batch: readonly Entry[]) => readonly Entry[]
): Iterable<readonly Entry[]> {
	for (const batch of batches) {
		const kept = fn(batch);
		if (kept.length > 0) yield kept;
	}
}

function* sliceBatches(
	batches: Iterable<readonly Entry[]>,
	start: number,
	end: number | undefined
): Iterable<readonly Entry[]> {
	if (start < 0 || (end !== undefined && end < 0)) {
		yield [...batches].flat().slice(start, end);
		return;
	}
	let position = 0;
	for (const batch of batches) {
		if (end !== undefined && position >= end) return;
		const from = Math.max(start - position, 0);
		const to = end === undefined ? batch.length : Math.min(end - position, batch.length);
		position += batch.length;
		if (from < to) yield batch.slice(from, to);
	}
}

function whereHolds(batch: readonly Entry[], condition: Where, context: Context): readonly Entry[] {
	const byKind = new Map<number, Entry[]>();
	for (const entry of batch) {
		if (entry.kind === undefined || entry.address === undefined)
			refuse('query: where reads the slots of parsed nodes only');
		const group = byKind.get(entry.kind) ?? [];
		group.push(entry);
		byKind.set(entry.kind, group);
	}
	const kept = new Set<Entry>();
	for (const [kind, group] of byKind) {
		const holds = context.query.planHolds(
			group.map((entry) => entry.address!),
			compileFor(context, condition, kind)
		);
		group.forEach((entry, index) => holds[index] && kept.add(entry));
	}
	return batch.filter((entry) => kept.has(entry));
}

function applyStep(step: Step, items: Iterable<unknown>, context: Context): Iterable<unknown> {
	switch (step.op) {
		case 'slice':
			return sliceItems(items, step.start, step.end);
		case 'ofKinds': {
			const holds = (kind: number) => step.kinds.has(kind);
			return filterItems(items, (item) => context.hooks.kindTest(item, holds));
		}
		case 'where':
			return filterItems(items, (item) => whereHolds([entryOfItem(item)], step.condition, context).length > 0);
		case 'filter':
			return filterItems(items, step.fn);
		case 'map':
			return mapItems(items, step.fn, false);
		case 'flatMap':
			return mapItems(items, step.fn, true);
	}
}

function* filterItems(items: Iterable<unknown>, keep: (item: unknown, index: number) => unknown): Iterable<unknown> {
	let index = 0;
	for (const item of items) if (keep(item, index++)) yield item;
}

function* mapItems(
	items: Iterable<unknown>,
	fn: (item: unknown, index: number) => unknown,
	flat: boolean
): Iterable<unknown> {
	let index = 0;
	for (const item of items) {
		const mapped = fn(item, index++);
		if (flat && Array.isArray(mapped)) yield* mapped;
		else yield mapped;
	}
}

function* sliceItems(items: Iterable<unknown>, start: number, end: number | undefined): Iterable<unknown> {
	if (start < 0 || (end !== undefined && end < 0)) {
		yield* [...items].slice(start, end);
		return;
	}
	let position = 0;
	for (const item of items) {
		if (end !== undefined && position >= end) return;
		if (position++ >= start) yield item;
	}
}

function narrowed(kinds: ReadonlySet<number> | undefined, by: ReadonlySet<number>): ReadonlySet<number> {
	return kinds === undefined ? by : new Set([...kinds].filter((type) => by.has(type)));
}

function knownKinds(context: Context, steps: readonly Step[]): ReadonlySet<number> | undefined {
	let kinds: ReadonlySet<number> | undefined;
	for (const step of steps) {
		if (step.op === 'ofKinds') kinds = narrowed(kinds, step.kinds);
		else if (step.op === 'map' || step.op === 'flatMap') kinds = undefined;
	}
	return kinds;
}

const compiled = new WeakMap<QuerySlots, WeakMap<Where, Map<number, QueryPlan>>>();

function compileFor(context: Context, condition: Where, kind: number): QueryPlan {
	const slots = context.hooks.querySlots;
	let byCondition = compiled.get(slots);
	if (byCondition === undefined) compiled.set(slots, (byCondition = new WeakMap()));
	let byKind = byCondition.get(condition);
	if (byKind === undefined) byCondition.set(condition, (byKind = new Map()));
	let plan = byKind.get(kind);
	if (plan === undefined) byKind.set(kind, (plan = planOf(condition(recorder(context, kind)))));
	return plan;
}

function sharedPlan(context: Context, condition: Where, kinds: ReadonlySet<number>): QueryPlan | undefined {
	const merged = mergedAt([...kinds].map((kind) => compileFor(context, condition, kind)), undefined);
	return merged === CONFLICT ? undefined : (merged as QueryPlan | undefined);
}

interface Arm {
	readonly kinds: readonly number[];
	readonly plan: QueryPlan;
}

function mergedArms(plans: readonly (readonly [kind: number, plan: QueryPlan])[]): readonly Arm[] {
	const arms: Arm[] = [];
	for (const [kind, plan] of plans) {
		const at = arms.findIndex((arm) => mergedAt([arm.plan, plan], undefined) !== CONFLICT);
		if (at < 0) arms.push({ kinds: [kind], plan });
		else arms[at] = { kinds: [...arms[at]!.kinds, kind], plan: mergedAt([arms[at]!.plan, plan], undefined) as QueryPlan };
	}
	return arms;
}

const CONFLICT = Symbol('sittir.conflict');

function mergedSlots(tables: readonly SlotSubject['slots'][]): unknown {
	const merged: Record<number, number> = {};
	for (const table of tables)
		for (const [kind, slot] of Object.entries(table)) {
			if ((merged[Number(kind)] ?? slot) !== slot) return CONFLICT;
			merged[Number(kind)] = slot;
		}
	return merged;
}

function mergedAt(values: readonly unknown[], key: string | undefined): unknown {
	const [first] = values;
	if (key === 'slots') return mergedSlots(values as readonly SlotSubject['slots'][]);
	if (typeof first !== 'object' || first === null) return values.every((value) => value === first) ? first : CONFLICT;
	if (Array.isArray(first)) {
		if (!values.every((value) => Array.isArray(value) && value.length === first.length)) return CONFLICT;
		const items = first.map((_, i) => mergedAt(values.map((value) => (value as unknown[])[i]), undefined));
		return items.includes(CONFLICT) ? CONFLICT : items;
	}
	const keys = Object.keys(first);
	const same = (value: unknown): boolean =>
		typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every((k) => k in value);
	if (!values.every(same)) return CONFLICT;
	const entries = keys.map((k) => [k, mergedAt(values.map((value) => (value as Record<string, unknown>)[k]), k)] as const);
	return entries.some(([, value]) => value === CONFLICT) ? CONFLICT : Object.fromEntries(entries);
}

const PLAN = Symbol('sittir.where');

const SKIPS = Symbol('sittir.skips');

type Recorded = Cond & { readonly [PLAN]: QueryPlan; readonly [SKIPS]: boolean };

function isCond(value: unknown): value is Recorded {
	return typeof value === 'object' && value !== null && PLAN in value;
}

function recorded(value: unknown): Recorded {
	if (!isCond(value))
		refuse('query: where takes a callback returning a recorded condition (c.slot.eq(...)); use filter for a predicate');
	return value;
}

const planOf = (value: unknown): QueryPlan => recorded(value)[PLAN];

function aboutPlanOf(value: unknown): QueryPlan | undefined {
	const { [PLAN]: plan, [SKIPS]: skips } = recorded(value);
	return skips ? undefined : plan;
}

function cond(plan: QueryPlan, skips = false): Cond {
	return Object.freeze({
		[PLAN]: plan,
		[SKIPS]: skips,
		and: (other: Cond) => (skips || recorded(other)[SKIPS] ? cond(NEVER, true) : cond({ op: 'and', of: [plan, planOf(other)] })),
		or: (other: Cond) => cond({ op: 'or', of: [plan, planOf(other)] }, skips && recorded(other)[SKIPS]),
		not: () => (skips ? cond(NEVER, true) : cond({ op: 'not', of: plan }))
	}) as unknown as Cond;
}

const SKIPPED = cond(NEVER, true);
const skipped = (): Cond => SKIPPED;
const SKIPPED_REF: SlotRef<string, unknown> = Object.freeze({
	eq: skipped,
	match: skipped,
	is: skipped,
	some: skipped,
	at: () => SKIPPED_REF,
	count: () => ({ eq: skipped, lt: skipped, lte: skipped, gt: skipped, gte: skipped })
});

function wholeCount(name: string, value: number): number {
	if (!Number.isSafeInteger(value) || value < 0) refuse(`query: ${name} takes a whole number from 0`);
	return value;
}

function countRef(slot: string, { subjects, items }: SlotPath): () => CountRef {
	const counted = (min: number, below?: number): Cond => {
		const count: QueryPlan = { op: 'count', min, ...(below === undefined ? {} : { below }), ...subjects[items]! };
		const inside = (of: QueryPlan, holder: SlotSubject): QueryPlan => {
			const child: QueryPlan = { op: 'child', ...holder, of };
			return min === 0 && below !== 0 ? { op: 'or', of: [{ op: 'absent', ...holder }, child] } : child;
		};
		return cond(subjects.slice(0, items).reduceRight(inside, count));
	};
	return () =>
		Object.freeze({
			eq: (count: number) => counted(wholeCount(`${slot}.count().eq`, count), count + 1),
			lt: (count: number) => counted(0, wholeCount(`${slot}.count().lt`, count)),
			lte: (count: number) => counted(0, wholeCount(`${slot}.count().lte`, count) + 1),
			gt: (count: number) => counted(wholeCount(`${slot}.count().gt`, count) + 1),
			gte: (count: number) => counted(wholeCount(`${slot}.count().gte`, count))
		});
}

function slotRef(slot: string, path: SlotPath, is: (flag: string) => Cond, some: (condition?: ItemCondition) => Cond): SlotRef<string, unknown> {
	return Object.freeze({
		is,
		some,
		count: countRef(slot, path),
		at(index: number) {
			if (!Number.isSafeInteger(index)) refuse(`query: ${slot}.at takes a whole number`);
			return textRef(`${slot}.at(${index})`, path, index + 0);
		},
		...textRef(slot, path, undefined)
	});
}

function textRef(slot: string, path: SlotPath, at: number | undefined): TextRef {
	return Object.freeze({
		eq(text: string) {
			if (typeof text !== 'string') refuse(`query: ${slot}.eq takes the text to compare`);
			return cond(heldAt(path, at, (subject) => ({ op: 'eq', ...subject, text })));
		},
		match(pattern: RegExp) {
			if (!(pattern instanceof RegExp)) refuse(`query: ${slot}.match takes a RegExp`);
			if (pattern.flags.replace(/u/g, '') !== '')
				refuse(`query: ${slot}.match: flags ${pattern.flags} have no native equivalent`);
			const refusal = patternRefusal(pattern.source);
			if (refusal !== undefined) refuse(`query: ${slot}.match: ${refusal}`);
			return cond(heldAt(path, at, (subject) => ({ op: 'match', ...subject, pattern: pattern.source })));
		}
	});
}

function presenceRef(slot: string, path: SlotPath, keyword: string): PresenceRef {
	const refuseText = (): never =>
		refuse(`query: ${slot} holds the presence of ${JSON.stringify(keyword)}; compare it with eq(true) or eq(false)`);
	return Object.freeze({
		count: countRef(slot, path),
		eq(present: boolean) {
			if (typeof present !== 'boolean') refuseText();
			return cond({ op: present ? 'present' : 'absent', ...path.subjects[0]! });
		},
		match: refuseText
	});
}

const refOf = (context: Context, label: string, slot: QuerySlot, kind: number, accessor: string): SlotRef<string, unknown> | PresenceRef =>
	slot.keyword === undefined ? slotRef(label, slot.path, slotFlagRef(context, label, slot.path, kind, accessor), itemsMeeting(context, label, slot.path, kind, accessor)) : presenceRef(label, slot.path, slot.keyword);

function shapeRef(slot: string, is: (flag: string) => Cond, some: (condition?: ItemCondition) => Cond): SlotRef<string, unknown> {
	const text = slotRef(slot, NO_SLOT, is, some);
	const presence = presenceRef(slot, NO_SLOT, slot);
	return Object.freeze({
		eq: (value: string) => (typeof value === 'boolean' ? presence.eq(value) : text.eq(value)),
		match: text.match,
		is: text.is,
		some: text.some,
		at: text.at,
		count: text.count
	});
}

function recorder(context: Context, kind: number | undefined, among: readonly number[] = kind === undefined ? [] : [kind], holder?: string): Recorder<unknown> {
	const table = context.hooks.querySlots;
	const owner = kind === undefined ? 'this grammar' : kindLabel(context, kind);
	const named = holder === undefined ? owner : `any kind ${holder} holds`;
	const known = kind === undefined ? undefined : slotsOf(context.hooks, kind);
	const names: ReadonlySet<string> = known === undefined ? everyAccessor(table) : new Set(among.flatMap((held) => [...slotsOf(context.hooks, held).keys()]));
	const refFor = (key: string): SlotRef<string, unknown> | PresenceRef => {
		if (known === undefined || kind === undefined) return shapeRef(key, shapeFlagRef(context, key), shapeSome(context, key));
		const slot = known.get(key);
		return slot === undefined ? SKIPPED_REF : refOf(context, `${owner}.${key}`, slot, kind, key);
	};
	const refuseRecorder = (what: string): never =>
		refuse(`query: ${what}; a condition reads slots and compares them (c.slot.eq / .match)`);
	return new Proxy(Object.create(null) as Recorder<unknown>, {
		get(_, key) {
			if (key === 'is') return flagRef(context, kind, among, named);
			if (typeof key === 'string' && names.has(key)) return refFor(key);
			return refuseRecorder(`${String(key)} is not a slot of ${named}`);
		},
		set: () => refuseRecorder('a condition cannot assign'),
		has: (_, key) => typeof key === 'string' && names.has(key),
		ownKeys: () => [...names],
		getOwnPropertyDescriptor: (_, key) =>
			typeof key === 'string' && names.has(key)
				? { configurable: true, enumerable: true, value: refFor(key) }
				: undefined
	});
}
