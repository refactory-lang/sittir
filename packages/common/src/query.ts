import type {
	AnyUntypedNode,
	Cond,
	KindMembership,
	PortableKind,
	PortableNamespace,
	PortableRows,
	PresenceRef,
	QueryFlags,
	QueryPlan,
	QuerySlotFlags,
	QuerySlots,
	Recorder,
	SlotRef,
	SlotSubject,
	NodeCoordinate
} from '@sittir/types';
import { inTreeEngine } from './engine-scope.ts';
import type { CellSite } from './record-cell.ts';
import type { ReadIdentity, TreeHandle } from './read.ts';
import type { Arena } from './built-arena.ts';
import { refuseExpiredLink, type Link, type ObjectLink } from './handle.ts';
import { linkOf } from './object-route.ts';
import { viewAt } from './stored-slot.ts';
import { treeOf } from './tree-token.ts';
import { handleArenaOf } from './built-ref.ts';
import { coordinateAddress, hydrateWith, nodeAddressOf, type NodeAddress } from './utils.ts';
import { linkUnder, routeReadOf } from './record-view.ts';
import { nodeEquals } from './equals.ts';
import { refuse, slotItems } from './query-holds.ts';
import { portablePathOf, readsAs } from './portable/classify.ts';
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

export interface DescendantBatch extends BatchRoutes {
	readonly items: readonly (NodeCoordinate | NamedLeaf | number)[];
	readonly resume: readonly number[] | null;
	readonly origin: NodeAddress;
}

export interface BatchRoutes {
	readonly prefixes: readonly number[];
	readonly routes: readonly number[];
}

export interface TreeQuery {
	descendants(walk: DescendantWalk, read: ReadIdentity | undefined): DescendantBatch;
	planHolds(addresses: readonly NodeAddress[], plan: QueryPlan, read: ReadIdentity | undefined): readonly boolean[];
}

export interface QueryHooks {
	readonly querySlots: QuerySlots;
	readonly queryFlags: QueryFlags;
	readonly querySlotFlags: QuerySlotFlags;
	readonly membership: KindMembership;
	readonly kindTest: KindTest;
	readonly portable: PortableRows | undefined;
	readonly kindName: (kind: number) => string | undefined;
	readonly wrap: (data: unknown, tree: unknown) => unknown;
}

export const BATCH_LIMITS: readonly number[] = [1, 4, 16, 64, 256];

const NO_TREE =
	'query: this node holds no parsed tree (it was built, changed after it was parsed, or copied without its tree): parse its text and query the root that gives, engine.parse(String(node)).$query()';

export function queryFacet(node: object, hooks: QueryHooks): object {
	const tree = treeOf(node) ?? handleArenaOf(node)?.tree;
	const from = nodeAddressOf(node as AnyUntypedNode);
	if (tree?.query === undefined || from === undefined) throw new Error(NO_TREE);
	const kind = (node as AnyUntypedNode).$type;
	const context: Context = { tree, query: tree.query, hooks, start: startAt(node, tree.arena), read: routeReadOf(node) };
	return new Proxy<Facet>({ node, kind: typeof kind === 'number' ? kind : -1, from, context }, FACET);
}

type Start = { readonly arena: undefined; readonly link: ObjectLink | undefined } | { readonly arena: Arena; readonly link: Link | null };

function startAt(node: object, arena: Arena | undefined): Start {
	return arena === undefined ? { arena, link: linkOf(node) } : { arena, link: linkUnder(node, arena) };
}

interface Context {
	readonly tree: TreeHandle;
	readonly query: TreeQuery;
	readonly hooks: QueryHooks;
	readonly start: Start;
	readonly read: ReadIdentity | undefined;
}

interface Facet {
	readonly node: object;
	readonly kind: number;
	readonly from: NodeAddress;
	readonly context: Context;
}

const FACET_NAMES = ['$children', '$descendants'] as const;

function facetNames(facet: Facet): readonly string[] {
	return [...FACET_NAMES, ...slotsOf(facet.context.hooks.querySlots, facet.kind).keys()];
}

const FACET: ProxyHandler<Facet> = {
	get(facet, key) {
		if (typeof key !== 'string') return undefined;
		if (key === '$children') return walkView(facet, 1);
		if (key === '$descendants') return walkView(facet, undefined);
		if (slotsOf(facet.context.hooks.querySlots, facet.kind).has(key))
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

interface QuerySlot {
	readonly subject: SlotSubject;
	readonly keyword: string | undefined;
}

const slotTables = new WeakMap<QuerySlots, Map<number, ReadonlyMap<string, QuerySlot>>>();
const NO_SLOTS: ReadonlyMap<string, QuerySlot> = new Map();
const NO_SLOT: SlotSubject = Object.freeze({ slots: Object.freeze({}) });

function slotsOf(table: QuerySlots, kind: number): ReadonlyMap<string, QuerySlot> {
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
							table[kind].map(([accessor, slot, keyword]) => [
								accessor,
								{ subject: Object.freeze({ slots: Object.freeze({ [kind]: slot }) }), keyword }
							])
						))
		);
	return slots;
}

function everyAccessor(table: QuerySlots): ReadonlySet<string> {
	return new Set(Object.values(table).flatMap((row) => row.map(([accessor]) => accessor)));
}

function everyFlag(table: QueryFlags): ReadonlySet<string> {
	return new Set(Object.values(table).flatMap((flags) => Object.keys(flags)));
}

const ALWAYS: QueryPlan = Object.freeze({ op: 'and', of: Object.freeze([]) });

function everySlotFlag(table: QuerySlotFlags, slot: string): ReadonlySet<string> {
	return new Set(Object.values(table).flatMap((slots) => Object.keys(slots[slot] ?? {})));
}

type SlotFlagRow = QuerySlotFlags[number][string] | undefined;

function anyOf(plans: readonly QueryPlan[]): QueryPlan {
	const [only, ...rest] = plans;
	return only !== undefined && rest.length === 0 ? only : { op: 'or', of: plans };
}

function carriedBy(context: Context, kind: number, flag: string): QueryPlan {
	const plan = context.hooks.queryFlags[kind]?.[flag];
	if (plan === undefined || plan === null) refuse(`query: ${kindLabel(context, kind)} has no plan for its flag ${flag}`);
	return { op: 'and', of: [{ op: 'is', self: true, types: [kind] }, plan] };
}

function slotFlagRef(context: Context, slot: string, subject: SlotSubject, row: SlotFlagRow): (flag: string) => Cond {
	return (flag) => {
		if (typeof flag !== 'string') refuse(`query: ${slot}.is takes the name of a flag`);
		const held = row?.[flag];
		if (held === undefined) refuse(`query: no kind ${slot} holds declares the flag ${flag}`);
		if ('kind' in held) refuse(`query: ${flag} on ${kindLabel(context, held.kind)}, which ${slot} holds, depends on the node's context`);
		const { types, kinds } = held;
		const always: QueryPlan[] = types.length === 0 ? [] : [{ op: 'is', slots: subject.slots, types }];
		const carried: QueryPlan[] = kinds.length === 0 ? [] : [{ op: 'child', slots: subject.slots, of: anyOf(kinds.map((kind) => carriedBy(context, kind, flag))) }];
		return cond(anyOf([...always, ...carried]));
	};
}

function shapeFlagRef(context: Context, slot: string): (flag: string) => Cond {
	return (flag) => {
		if (typeof flag !== 'string') refuse(`query: ${slot}.is takes the name of a flag`);
		if (!everySlotFlag(context.hooks.querySlotFlags, slot).has(flag)) refuse(`query: no kind a ${slot} slot of this grammar holds declares the flag ${flag}`);
		return cond(ALWAYS);
	};
}

function flagRef(context: Context, kind: number | undefined, owner: string): (flag: string) => Cond {
	return (flag) => {
		if (typeof flag !== 'string') refuse('query: is takes the name of a flag');
		if (kind === undefined) {
			if (!everyFlag(context.hooks.queryFlags).has(flag)) refuse(`query: no kind of this grammar declares the flag ${flag}`);
			return cond(ALWAYS);
		}
		const plan = context.hooks.queryFlags[kind]?.[flag];
		if (plan === undefined) refuse(`query: ${owner} declares no flag ${flag}`);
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
	readonly node: object | undefined;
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
	const rows = context.hooks.portable;
	const read = rows === undefined ? undefined : portablePathOf(rows, path);
	if (rows === undefined || read === undefined) return [{ op: 'ofKinds', kinds: new Set() }];
	const ofKinds: Step = { op: 'ofKinds', kinds: new Set(read.ids) };
	return read.exact ? [ofKinds] : [ofKinds, { op: 'filter', fn: (node) => readsAs(rows, path, node as AnyUntypedNode | number) }];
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
	yield* declarativeSteps([slotItems(source.node, source.slot).map(entryOfItem)], early, context);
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
	const { query, start } = context;
	let from = source.from;
	let resume: readonly number[] | undefined;
	for (let call = 0; ; call++) {
		const limit = BATCH_LIMITS[Math.min(call, BATCH_LIMITS.length - 1)]!;
		if (start.arena !== undefined) refuseExpiredLink(start.link);
		const batch = query.descendants(
			{
				from,
				limit,
				...(kinds.length > 0 ? { kinds } : {}),
				...(plan === undefined ? {} : { plan }),
				...(resume === undefined ? {} : { resume }),
				...(source.depth === undefined ? {} : { depth: source.depth })
			},
			context.read
		);
		yield entriesOf(batch, context);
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
		node,
		hydrate: () => item
	};
}

function entriesOf(batch: DescendantBatch, context: Context): readonly Entry[] {
	const { prefixes, routes, items } = batch as Partial<DescendantBatch>;
	if (prefixes === undefined || routes === undefined || routes.length !== items?.length) throw new Error(NO_ROUTES);
	return context.start.arena === undefined ? treeEntries(batch, context.start.link, context) : recordEntries(batch, context.start, context);
}

const NO_ROUTES = 'a query answered nodes with no route to them';
const NO_ROUTE = -2;

function treeEntries({ items, prefixes, routes }: DescendantBatch, start: ObjectLink | undefined, { tree, hooks }: Context): readonly Entry[] {
	const linkTo = start && routeLinks(start, prefixes, (link, step) => ({ link, key: storageKeyOf(hooks.querySlots, prefixes[step + 1]!, prefixes[step + 2]!), item: prefixes[step + 3]!, root: link.root }));
	const hydrate = (held: unknown): unknown => hydrateWith(held, tree, hooks.wrap);
	return items.map((item, index) => {
		if (typeof item === 'number') return entryOfItem(item);
		const coordinate = item as NodeCoordinate;
		const route = routes[index]!;
		const link = route === NO_ROUTE ? undefined : linkTo?.(route);
		return {
			kind: coordinate.$type,
			address: coordinateAddress(coordinate),
			node: undefined,
			hydrate: () => inTreeEngine(tree, () => (link === undefined ? hydrate(coordinate) : viewAt(link, coordinate, coordinate, hydrate)))
		};
	});
}

function storageKeyOf(slots: QuerySlots, kind: number, slot: number): string {
	const row = slots[kind]?.find(([, number]) => number === slot);
	if (row === undefined) throw new Error(NO_ROUTES);
	return row[3];
}

function recordEntries({ items, prefixes, routes }: DescendantBatch, { arena, link: start }: { readonly arena: Arena; readonly link: Link | null }, { tree, hooks }: Context): readonly Entry[] {
	if (start === null) throw new Error(NO_ROUTES);
	const linkOf = routeLinks(start, prefixes, (link, step) => arena.linkTo(link, prefixes[step + 2]!, prefixes[step + 3]!, prefixes[step + 1]!));
	return items.map((item, index) => {
		if (typeof item === 'number') return entryOfItem(item);
		const route = routes[index]!;
		const named = item as Parameters<Arena['named']>[0];
		const address = { $node: named.$node, $site: named.$site };
		const kind = '$textRef' in named ? arena.textRefSlice(named.$textRef).kind : named.$type;
		if (named.$site !== undefined) {
			const link = linkOf(route);
			return { kind, address, node: undefined, hydrate: () => inTreeEngine(tree, () => hydrateWith(arena.named(named, link), tree, hooks.wrap)) };
		}
		const from = route * PREFIX_LENGTH;
		const link = linkOf(prefixes[from]!);
		const word = prefixes[from + 2]!;
		const place = prefixes[from + 3]!;
		return { kind, address, node: undefined, hydrate: () => inTreeEngine(tree, () => hydrateWith(arena.named(named, link, word, place), tree, hooks.wrap)) };
	});
}

const PREFIX_LENGTH = 4;

function routeLinks<L>(start: L, prefixes: readonly number[], next: (link: L, step: number) => L): (entry: number) => L {
	const links: (L | undefined)[] = [];
	return (entry) => {
		const known = entry < 0 ? start : links[entry];
		if (known !== undefined) return known;
		const climbed: number[] = [];
		let at = entry;
		while (at >= 0 && links[at] === undefined) {
			climbed.push(at);
			at = prefixes[at * PREFIX_LENGTH]!;
		}
		let link = at < 0 ? start : links[at]!;
		for (let entry = climbed.pop(); entry !== undefined; entry = climbed.pop()) link = links[entry] = next(link, entry * PREFIX_LENGTH);
		return link;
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
	const groups: { readonly kind: number; readonly read: ReadIdentity | undefined; readonly entries: Entry[] }[] = [];
	for (const entry of batch) {
		const { kind } = entry;
		if (kind === undefined || entry.address === undefined)
			refuse('query: where reads the slots of parsed nodes only');
		const read = entry.node === undefined ? context.read : routeReadOf(entry.node);
		const known = groups.find((group) => group.kind === kind && group.read === read);
		if (known === undefined) groups.push({ kind, read, entries: [entry] });
		else known.entries.push(entry);
	}
	const kept = new Set<Entry>();
	for (const { kind, read, entries } of groups) {
		const holds = context.query.planHolds(
			entries.map((entry) => entry.address!),
			compileFor(context, condition, kind),
			read
		);
		entries.forEach((entry, index) => holds[index] && kept.add(entry));
	}
	return batch.filter((entry) => kept.has(entry));
}

function applyStep(step: Step, items: Iterable<unknown>, context: Context): Iterable<unknown> {
	switch (step.op) {
		case 'slice':
			return sliceItems(items, step.start, step.end);
		case 'ofKinds':
			return filterItems(items, (item) => context.hooks.kindTest(item, step.kinds));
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

const CONFLICT = Symbol('sittir.conflict');

function mergedAt(values: readonly unknown[], key: string | undefined): unknown {
	const [first] = values;
	if (key === 'slots') return Object.assign({}, ...values);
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

type Recorded = Cond & { readonly [PLAN]: QueryPlan };

function isCond(value: unknown): value is Recorded {
	return typeof value === 'object' && value !== null && PLAN in value;
}

function planOf(value: unknown): QueryPlan {
	if (!isCond(value))
		refuse('query: where takes a callback returning a recorded condition (c.slot.eq(...)); use filter for a predicate');
	return value[PLAN];
}

function cond(plan: QueryPlan): Cond {
	return Object.freeze({
		[PLAN]: plan,
		and: (other: Cond) => cond({ op: 'and', of: [plan, planOf(other)] }),
		or: (other: Cond) => cond({ op: 'or', of: [plan, planOf(other)] }),
		not: () => cond({ op: 'not', of: plan })
	}) as unknown as Cond;
}

function slotRef(slot: string, subject: SlotSubject, is: (flag: string) => Cond): SlotRef<string> {
	return Object.freeze({
		is,
		eq(text: string) {
			if (typeof text !== 'string') refuse(`query: ${slot}.eq takes the text to compare`);
			return cond({ op: 'eq', slots: subject.slots, text });
		},
		match(pattern: RegExp) {
			if (!(pattern instanceof RegExp)) refuse(`query: ${slot}.match takes a RegExp`);
			if (pattern.flags.replace(/u/g, '') !== '')
				refuse(`query: ${slot}.match: flags ${pattern.flags} have no native equivalent`);
			return cond({ op: 'match', slots: subject.slots, pattern: pattern.source });
		}
	});
}

function presenceRef(slot: string, subject: SlotSubject, keyword: string): PresenceRef {
	const refuseText = (): never =>
		refuse(`query: ${slot} holds the presence of ${JSON.stringify(keyword)}; compare it with eq(true) or eq(false)`);
	return Object.freeze({
		eq(present: boolean) {
			if (typeof present !== 'boolean') refuseText();
			const leaf: QueryPlan = { op: 'present', slots: subject.slots };
			return cond(present ? leaf : { op: 'not', of: leaf });
		},
		match: refuseText
	});
}

const refOf = (context: Context, key: string, slot: QuerySlot, row: SlotFlagRow): SlotRef<string> | PresenceRef =>
	slot.keyword === undefined ? slotRef(key, slot.subject, slotFlagRef(context, key, slot.subject, row)) : presenceRef(key, slot.subject, slot.keyword);

function shapeRef(context: Context, slot: string): SlotRef<string> {
	const text = slotRef(slot, NO_SLOT, shapeFlagRef(context, slot));
	const presence = presenceRef(slot, NO_SLOT, slot);
	return Object.freeze({
		eq: (value: string) => (typeof value === 'boolean' ? presence.eq(value) : text.eq(value)),
		match: text.match,
		is: text.is
	});
}

function recorder(context: Context, kind: number | undefined): Recorder<unknown> {
	const table = context.hooks.querySlots;
	const owner = kind === undefined ? 'this grammar' : kindLabel(context, kind);
	const known = kind === undefined ? undefined : slotsOf(table, kind);
	const slotFlags = kind === undefined ? undefined : context.hooks.querySlotFlags[kind];
	const names: ReadonlySet<string> = known === undefined ? everyAccessor(table) : new Set(known.keys());
	const refFor = (key: string): SlotRef<string> | PresenceRef =>
		known === undefined ? shapeRef(context, key) : refOf(context, `${owner}.${key}`, known.get(key)!, slotFlags?.[key]);
	const refuseRecorder = (what: string): never =>
		refuse(`query: ${what}; a condition reads slots and compares them (c.slot.eq / .match)`);
	return new Proxy(Object.create(null) as Recorder<unknown>, {
		get(_, key) {
			if (key === 'is') return flagRef(context, kind, owner);
			if (typeof key === 'string' && names.has(key)) return refFor(key);
			return refuseRecorder(`${String(key)} is not a slot of ${owner}`);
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
