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
	VisitPlaces,
	VisitStored,
	QuerySlotPaths,
	QuerySlotEntry,
	QuerySlots,
	Recorder,
	SlotRef,
	SlotSubject,
	TextRef,
	TriviaSetter,
	NodeCoordinate
} from '@semmetree/types';
import { inTreeEngine, isLive, treeEngineHandle, type EngineHandle, type ViewNode } from './engine-scope.ts';
import type { CellSite } from './record-cell.ts';
import { isCoordinate, readNode, type ReadIdentity, type TreeHandle } from './read.ts';
import type { Arena } from './built-arena.ts';
import { dataOf, HANDLE, isLeafLiteral, isObjectNode, isRecordPosition, readOfLink, refuseEditedLink, refuseExpiredLink, rootChanges, type Held, type Link, type ObjectLink, type TextPlace } from './handle.ts';
import { childView, linked, linkOf, opaqueText, readChild } from './stored-slot.ts';
import { BLANK_KIND_ID } from './blank-arm.ts';
import { sourceTextOf } from './node-data.ts';
import { treeOf } from './tree-token.ts';
import { holds, planSubjects, type PlanItems } from '@semmetree/model/plan-holds';
import { handleArenaOf } from './built-ref.ts';
import { coordinateAddress, hydrateWith, nodeAddressOf, type NodeAddress } from './utils.ts';
import { linkUnder, routeReadOf } from './record-view.ts';
import { nodeEquals } from './equals.ts';
import { delimiterIn, leafIn, recordIn, RecordWalk, storedRecordOf, valuesIn, type RecordHit, type StoredRecord } from './record-walk.ts';
import { getterItems } from './record-view.ts';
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

export interface NamedRecord {
	readonly $node: number;
	readonly $site?: undefined;
	readonly $type: number;
}

export interface DescendantBatch extends BatchRoutes {
	readonly items: readonly (NodeCoordinate | NamedLeaf | NamedRecord | number)[];
	readonly resume: readonly number[] | null;
	readonly origin: NodeAddress;
}

export interface BatchRoutes {
	readonly prefixes: readonly number[];
	readonly routes: readonly number[];
	readonly offsets?: readonly number[] | undefined;
}

export interface StartsWalk {
	readonly starts: readonly NodeAddress[];
	readonly places?: number[] | undefined;
	readonly kinds?: readonly number[] | undefined;
	readonly plan?: QueryPlan | undefined;
	readonly resume?: StartsResume | undefined;
	readonly limit: number;
}

export interface StartsResume {
	readonly start: number;
	readonly path: readonly number[];
}

export interface StartHits extends BatchRoutes {
	readonly start: number;
	readonly own: boolean;
	readonly items: DescendantBatch['items'];
}

export interface StartsBatch {
	readonly parts: readonly StartHits[];
	readonly resume: StartsResume | null;
}

export interface TreeQuery {
	descendantsOfEach?(walk: StartsWalk): StartsBatch;
	descendants(walk: DescendantWalk, read: ReadIdentity | undefined, place?: TextPlace): DescendantBatch;
	planHolds(addresses: readonly NodeAddress[], plan: QueryPlan, read: ReadIdentity | undefined, places?: number[]): readonly boolean[];
}

export interface QueryHooks {
	readonly querySlots: QuerySlots;
	readonly querySlotPaths: QuerySlotPaths;
	readonly querySlotKinds: QuerySlotKinds;
	readonly visitStored: VisitStored;
	readonly visitPlaces: VisitPlaces;
	readonly queryPaths: QueryPaths | undefined;
	readonly queryModifiers: QueryModifiers | undefined;
	readonly querySlotModifiers: QuerySlotModifiers | undefined;
	readonly membership: KindMembership;
	readonly kindTest: KindTest;
	readonly kindName: (kind: number) => string | undefined;
	readonly viewRead: (data: object, tree: TreeHandle) => unknown;
	readonly view: ViewNode;
}

const BATCH_GROWTH = 4;
const LARGEST_BATCH = 65_536;

const NO_TREE =
	'query: this node holds no parsed tree (it was built, changed after it was parsed, or copied without its tree); render it, parse the text, and query the root that parse returns';

export function queryFacet(node: object, hooks: QueryHooks): object {
	const tree = treeOf(node) ?? handleArenaOf(node)?.tree;
	const from = nodeAddressOf(node as AnyUntypedNode);
	const type = (node as AnyUntypedNode).$type;
	const kind = typeof type === 'number' ? type : -1;
	if (tree?.query === undefined || from === undefined) {
		const arena = handleArenaOf(node);
		if (arena === undefined && !isObjectNode(node) && !isLeafLiteral(node)) throw new Error(NO_TREE);
		const context: Context = { native: undefined, hooks, start: arena !== undefined && !isRecordPosition(node) ? { arena, link: null } : startAt(node, arena) };
		return new Proxy<Facet>({ node, kind, from: { stored: node as Held }, context }, FACET);
	}
	const context: Context = { native: { tree, query: tree.query, read: routeReadOf(node) }, hooks, start: startAt(node, tree.arena) };
	return new Proxy<Facet>({ node, kind, from, context }, FACET);
}

type Start = { readonly arena: undefined; readonly link: ObjectLink | null } | { readonly arena: Arena; readonly link: Link | null };

function startAt(node: object, arena: Arena | undefined): Start {
	return arena === undefined ? { arena, link: isObjectNode(node) ? linkOf(node) : null } : { arena, link: linkUnder(node, arena) };
}

function placeIn(start: Start): TextPlace | undefined {
	return start.arena === undefined || start.link === null ? undefined : start.arena.placed(start.link);
}

function placesOf(places: readonly (TextPlace | undefined)[]): number[] | undefined {
	return places.every((place) => place !== undefined) ? places.flatMap(({ text, start }) => [text, start]) : undefined;
}

function placeOfEntry({ node, link, step }: Entry, arena: Arena | undefined): TextPlace | undefined {
	if (arena === undefined) return undefined;
	if (node !== undefined) return arena.placeOfView(node);
	return link && arena.placed(step === undefined ? link : arena.linkTo(link, ...step));
}

function refuseEnded(start: Start): void {
	if (start.arena === undefined) refuseEditedLink(start.link);
	else refuseExpiredLink(start.link);
}

interface Context {
	readonly native: NativeQuery | undefined;
	readonly hooks: QueryHooks;
	readonly start: Start;
}

interface NativeQuery {
	readonly tree: TreeHandle;
	readonly query: TreeQuery;
	readonly read: ReadIdentity | undefined;
}

function nativeOf({ native }: Context): NativeQuery {
	if (native === undefined) throw new Error(NO_TREE);
	return native;
}

type From = NodeAddress | { readonly stored: Held };

interface Facet {
	readonly node: object;
	readonly kind: number;
	readonly from: From;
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

function slotFlagRef(context: Context, slot: string, path: SlotPath, kind: number, accessor: string, among: readonly number[]): (flag: string) => Cond {
	return (flag) => {
		if (typeof flag !== 'string') refuse(`query: ${slot}.is takes the name of a modifier`);
		const held = context.hooks.querySlotModifiers?.testOf(kind, accessor, flag);
		if (held === undefined) {
			if (among.some((other) => context.hooks.querySlotModifiers?.testOf(other, accessor, flag) !== undefined)) return SKIPPED;
			refuse(`query: no kind ${slot} holds declares the modifier ${flag}`);
		}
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

function itemsMeeting(context: Context, slot: string, path: SlotPath, kind: number, accessor: string, among: readonly number[]): (condition?: ItemCondition) => Cond {
	return (condition) => {
		if (condition === undefined) return cond(heldAt(path, undefined, (subject) => ({ op: 'present', ...subject })));
		if (typeof condition !== 'function') refuse(`query: ${slot}.some takes a callback that records a condition`);
		const kinds = context.hooks.querySlotKinds(kind, accessor);
		const alternatives = [...new Set(among.flatMap((other) => context.hooks.querySlotKinds(other, accessor)))];
		if (alternatives.length === 0) refuse(`query: ${slot} holds texts, which have no slots to test; compare them with eq or match`);
		const about = kinds.flatMap((held) => {
			const plan = aboutPlanOf(condition(recorder(context, held, alternatives, slot)));
			return plan === undefined ? [] : [[held, plan] as const];
		});
		if (about.length === 0 && alternatives.length > kinds.length) return SKIPPED;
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
	| { readonly from: From; readonly depth: number | undefined };

type Where = (slots: Recorder<unknown>) => Cond;
type PlanFor = (kind: number) => QueryPlan;

type Step =
	| { readonly op: 'ofKinds'; readonly kinds: ReadonlySet<number> }
	| { readonly op: 'where'; readonly planFor: PlanFor }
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
	readonly stored?: StoredNode | StoredRecord | undefined;
	readonly tree?: TreeHandle | undefined;
	readonly link?: Link | undefined;
	readonly step?: readonly [word: number, item: number, at: number] | undefined;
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
	const plans = new Map<number, QueryPlan>();
	const planFor: PlanFor = (kind) => {
		const plan = plans.get(kind) ?? planOf(condition(recorder(context, kind)));
		plans.set(kind, plan);
		return plan;
	};
	if (kinds === undefined) planOf(condition(recorder(context, undefined)));
	else for (const kind of kinds) planFor(kind);
	return { op: 'where', planFor };
}

function* run(context: Context, source: Source, steps: readonly Step[]): Iterable<unknown> {
	const { early, late } = splitPlan(steps);
	const entries = 'slot' in source ? slotEntries(context, source, early) : walkEntries(context, source, early);
	let items: Iterable<unknown> = hydrated(entries, context.start);
	for (const step of late) items = applyStep(step, items, context);
	yield* items;
}

function* slotEntries(
	context: Context,
	source: { readonly slot: string; readonly node: object },
	early: readonly Declarative[]
): Iterable<readonly Entry[]> {
	refuseEnded(context.start);
	yield* declarativeSteps([viewedItems(context, source).map(entryOfItem)], early, context);
}

function viewedItems(context: Context, { slot, node }: { readonly slot: string; readonly node: object }): readonly unknown[] {
	const items = getterItems(node, slot);
	const held = slotsOf(context.hooks, (node as AnyUntypedNode).$type as number).get(slot);
	return held?.keyword === undefined ? items : items.flatMap((item) => (typeof item === 'number' ? Array.from({ length: item }, () => held.keywordKind) : [item]));
}

function* walkEntries(
	context: Context,
	{ from, depth }: { readonly from: From; readonly depth: number | undefined },
	early: readonly Declarative[]
): Iterable<readonly Entry[]> {
	if ('stored' in from) {
		if (depth === 1) yield* declarativeSteps(context.start.arena === undefined ? storedEntries(context, from.stored) : recordsUnder(context, context.start), early, context);
		else {
			const pushed = pushdown(context, early);
			if (pushed === 'none') return;
			const steps = early.slice(0, pushed.count);
			yield* declarativeSteps(context.start.arena === undefined ? changedEntries(context, from.stored, steps, pushed) : changedRecords(context, context.start, steps, pushed), early.slice(pushed.count), context);
		}
		return;
	}
	const pushed = pushdown(context, early);
	if (pushed === 'none') return;
	yield* declarativeSteps(batches(context, { from, depth }, pushed.kinds, pushed.plan), early.slice(pushed.count), context);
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
			const plan = kinds === undefined ? undefined : sharedPlan(step.planFor, kinds);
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

interface StoredChild {
	readonly held: unknown;
	readonly key: string;
	readonly item: number;
	readonly link: ObjectLink | null;
}

function storedEntry(context: Context, from: Held, { held, key, item, link }: StoredChild): Entry & { readonly stored?: StoredNode | undefined } {
	if (typeof held === 'number') return { ...entryOfItem(held), stored: undefined };
	const data = dataOf((isCoordinate(held) ? readChild(held) : held) as object);
	const route = link === null ? null : linked(link, key, item);
	const view = (): unknown => childView(held, from[HANDLE], route, context.hooks.view);
	return { kind: kindOf(data), address: undefined, node: undefined, stored: { data, route, handle: from[HANDLE], view }, hydrate: view };
}

function* storedEntries(context: Context, from: Held): Iterable<readonly Entry[]> {
	yield storedChildren(context.hooks, dataOf(from), context.start.link as ObjectLink | null).map((child) => storedEntry(context, from, child));
}

interface ReadPart {
	readonly tree: TreeHandle;
	readonly record: number | undefined;
	readonly place?: (() => TextPlace) | undefined;
	readonly address: NodeAddress;
	readonly entry: Entry;
	readonly under: (hits: StartHits) => readonly Entry[];
}

type ArenaStart = Extract<Start, { readonly arena: Arena }>;

function recordEntry({ arena }: ArenaStart, { form, kind, at, holder, link, word, item }: RecordHit): Entry {
	if (form === 'unit') return entryOfItem(kind);
	const stored = form === 'leaf' ? leafIn(arena, at, kind, holder, link, word, item) : recordIn(arena, at, kind, link, word, item);
	return { kind, address: undefined, node: undefined, stored, hydrate: () => inTreeEngine(arena.tree, stored.view) };
}

function recordPart(context: Context, start: ArenaStart, hit: RecordHit): ReadPart {
	const { arena } = start;
	let link: Link | undefined;
	const linkOfHit = (): Link => (link ??= arena.linkTo(hit.link, hit.word, hit.item, hit.at));
	return {
		tree: arena.tree,
		record: hit.at,
		address: { $node: hit.at },
		entry: recordEntry(start, hit),
		place: () => arena.placed(linkOfHit()),
		under: (hits) => recordEntries(hits, { arena, link: linkOfHit() }, arena.tree, context.hooks)
	};
}

function* recordsUnder({ hooks }: Context, start: ArenaStart): Iterable<readonly Entry[]> {
	if (start.link === null) return;
	const walk = new RecordWalk(start.arena, start.link, { visitPlaces: hooks.visitPlaces, kinds: undefined, deep: false, parts: false });
	yield walk.next(Infinity).map((hit) => recordEntry(start, hit));
}

function* changedRecords(context: Context, start: ArenaStart, steps: readonly Declarative[], pushed: Pushed): Iterable<readonly Entry[]> {
	if (start.link === null) return;
	const kinds = pushed.kinds.length === 0 ? undefined : new Set(pushed.kinds);
	const walk = new RecordWalk(start.arena, start.link, { visitPlaces: context.hooks.visitPlaces, kinds, deep: true, parts: start.arena.tree.query?.descendantsOfEach !== undefined });
	for (let limit = 1; !walk.done; limit = Math.min(limit * BATCH_GROWTH, LARGEST_BATCH)) {
		const met = walk.next(limit).map((hit) => (hit.form === 'part' ? recordPart(context, start, hit) : recordEntry(start, hit)));
		yield* inOrder(context, met, steps, pushed, limit);
	}
}

function readPartOf({ hooks }: Context, from: Held, { held, key, item, link }: StoredChild): ReadPart | undefined {
	if (link === null || typeof held !== 'object' || held === null || !isCoordinate(held)) return undefined;
	const tree = treeOf(held);
	if (tree?.query?.descendantsOfEach === undefined) return undefined;
	const route = linked(link, key, item);
	const address = coordinateAddress(held);
	return { tree, record: undefined, address, entry: { kind: held.$type, address, node: undefined, tree, hydrate: () => childView(held, from[HANDLE], route, hooks.view) }, under: (hits) => treeEntries(hits, route, tree, hooks) };
}

type Pushed = { readonly kinds: readonly number[]; readonly plan: QueryPlan | undefined };

function* changedEntries(context: Context, from: Held, steps: readonly Declarative[], pushed: Pushed): Iterable<readonly Entry[]> {
	const pending = storedChildren(context.hooks, dataOf(from), context.start.link as ObjectLink | null).reverse();
	for (let limit = 1; pending.length > 0; limit = Math.min(limit * BATCH_GROWTH, LARGEST_BATCH)) {
		const met: (Entry | ReadPart)[] = [];
		while (met.length < limit && pending.length > 0) {
			const child = pending.pop()!;
			const part = readPartOf(context, from, child);
			if (part !== undefined) {
				met.push(part);
				continue;
			}
			const entry = storedEntry(context, from, child);
			met.push(entry);
			if (entry.stored !== undefined) pending.push(...storedChildren(context.hooks, entry.stored.data, entry.stored.route).reverse());
		}
		yield* inOrder(context, met, steps, pushed, limit);
	}
}

const isReadPart = (met: Entry | ReadPart): met is ReadPart => 'under' in met;

function* inOrder(context: Context, met: readonly (Entry | ReadPart)[], steps: readonly Declarative[], pushed: Pushed, limit: number): Iterable<readonly Entry[]> {
	const kept = new Set([...declarativeSteps([met.filter((each) => !isReadPart(each)) as Entry[]], steps, context)].flat());
	let entries: Entry[] = [];
	for (let at = 0; at < met.length; ) {
		const each = met[at]!;
		if (!isReadPart(each)) {
			if (kept.has(each)) entries.push(each);
			at++;
			continue;
		}
		if (entries.length > 0) yield entries;
		entries = [];
		const parts: { readonly part: ReadPart; readonly before: readonly Entry[] }[] = [];
		let before: Entry[] = [];
		for (; at < met.length; at++) {
			const next = met[at]!;
			if (!isReadPart(next)) {
				if (kept.has(next)) before.push(next);
			} else if (next.tree === each.tree) {
				parts.push({ part: next, before });
				before = [];
			} else break;
		}
		yield* partEntries(context, parts, pushed, limit);
		entries = before;
	}
	if (entries.length > 0) yield entries;
}

function* partEntries(context: Context, parts: readonly { readonly part: ReadPart; readonly before: readonly Entry[] }[], { kinds, plan }: Pushed, from: number): Iterable<readonly Entry[]> {
	const { tree } = parts[0]!.part;
	const starts = parts.map(({ part }) => part.address);
	const { start } = context;
	let settled: number | undefined;
	let shown = 0;
	let resume: StartsResume | undefined;
	for (let limit = from; ; limit = Math.min(limit * BATCH_GROWTH, LARGEST_BATCH)) {
		refuseEnded(start);
		if (start.arena !== undefined && settled !== start.arena.publications) {
			start.arena.finishMovesUnder(start.link!, parts.flatMap(({ part }) => part.record ?? []));
			settled = start.arena.publications;
		}
		const batch = tree.query!.descendantsOfEach!({ starts, places: placesOf(parts.map(({ part }) => part.place?.())), kinds: kinds.length > 0 ? kinds : undefined, plan, resume, limit });
		const entries: Entry[] = [];
		const showTo = (start: number): void => {
			for (; shown <= start && shown < parts.length; shown++) entries.push(...parts[shown]!.before);
		};
		for (const hits of batch.parts) {
			const { part } = parts[hits.start]!;
			showTo(hits.start);
			if (hits.own) entries.push(part.entry);
			entries.push(...part.under(hits));
		}
		showTo(batch.resume === null ? parts.length - 1 : batch.resume.start);
		if (entries.length > 0) yield entries;
		if (batch.resume === null) return;
		resume = batch.resume;
	}
}

function storedChildren(hooks: QueryHooks, data: object, link: ObjectLink | null): StoredChild[] {
	const children: StoredChild[] = [];
	const add = (held: unknown, key: string, item: number, words: readonly number[]): void => {
		if (typeof held === 'number' ? words.includes(held) : typeof held === 'object' && held !== null) children.push({ held, key, item, link });
	};
	hooks.visitStored(
		kindOf(data) ?? -1,
		data as Readonly<Record<string, unknown>>,
		(key, held, words) => {
			if (Array.isArray(held)) held.forEach((item, index) => add(item, key, index, words));
			else add(held, key, -1, words);
			return true;
		},
		(key, held, kind) => {
			for (let item = 0; item < Number(held ?? 0); item++) children.push({ held: kind, key, item, link });
			return true;
		}
	);
	return children;
}

export interface StoredNode {
	readonly data: object;
	readonly route: ObjectLink | null;
	readonly handle: EngineHandle | undefined;
	readonly view: () => unknown;
}

class StoredKeyword {
	constructor(
		readonly text: string,
		readonly kind: number | undefined
	) {}
}

export function storedNodeOf(node: Held): StoredNode {
	return { data: dataOf(node), route: linkOf(node), handle: node[HANDLE], view: () => node };
}

function printed(handle: EngineHandle | undefined, node: AnyUntypedNode | number): string {
	const engine = handle?.current;
	if (engine === undefined || !isLive(engine)) throw new Error('query: engine disposed; parse the source again with a live engine');
	using output = engine.render(node);
	return output.toString();
}

function printedBare(handle: EngineHandle | undefined, node: AnyUntypedNode): string {
	const { $trivia } = node as { readonly $trivia?: Partial<TriviaSetter<AnyUntypedNode>> };
	if ($trivia?.with === undefined) return printed(handle, node);
	const bare = $trivia.with({ leading: [], trailing: [] });
	try {
		return printed(handle, bare);
	} finally {
		if (handleArenaOf(bare) !== undefined && bare !== node) (bare as Partial<Disposable>)[Symbol.dispose]?.();
	}
}

interface HeldValues<N> {
	readonly isNode: (item: object) => item is N & object;
	readonly kindOf: (node: N) => number;
	readonly valuesOf: (node: N, slot: QuerySlotEntry) => readonly unknown[] | number | undefined;
	readonly textOf: (node: N) => string | undefined;
	readonly delimiterOf: (node: N) => unknown;
}

function itemsOver<N extends { readonly view: () => unknown }>(querySlots: QuerySlots, handle: EngineHandle | undefined, held: HeldValues<N>): PlanItems<N> {
	const words = new Map<number, string>();
	const wordText = (kind: number): string => {
		const known = words.get(kind);
		if (known !== undefined) return known;
		const text = printed(handle, kind);
		words.set(kind, text);
		return text;
	};
	const isNode = (item: unknown): item is N => typeof item === 'object' && item !== null && !(item instanceof StoredKeyword) && held.isNode(item);
	return {
		isNode,
		isChild: (item) => typeof item !== 'string',
		itemsIn(node, { slots }) {
			const kind = held.kindOf(node);
			const row = querySlots[kind]?.find(([, number]) => number === slots[kind]);
			const values = row === undefined ? undefined : held.valuesOf(node, row);
			return typeof values === 'number' ? Array.from({ length: values }, () => new StoredKeyword(row![2]!, row![4])) : values;
		},
		textOf(item) {
			if (typeof item === 'string') return item;
			if (typeof item === 'number') return wordText(item);
			if (item instanceof StoredKeyword) return item.text;
			return isNode(item) ? (held.textOf(item) ?? printedBare(handle, item.view() as AnyUntypedNode)) : undefined;
		},
		typeOf: (item) => (typeof item === 'number' ? [item] : item instanceof StoredKeyword ? (item.kind === undefined ? [] : [item.kind]) : isNode(item) ? [held.kindOf(item)] : []),
		delimiterOf(item) {
			const stamped = isNode(item) ? held.delimiterOf(item) : undefined;
			return typeof stamped === 'number' ? [stamped] : [];
		}
	};
}

export function storedItems({ querySlots, view }: Pick<QueryHooks, 'querySlots' | 'view'>, handle: EngineHandle | undefined): PlanItems<StoredNode> {
	return itemsOver<StoredNode>(querySlots, handle, {
		isNode: (item): item is StoredNode => 'data' in item,
		kindOf: ({ data }) => kindOf(data) ?? -1,
		valuesOf({ data, route }, [, , keyword, key]) {
			if (opaqueText(data) !== undefined) return undefined;
			const held = (data as Readonly<Record<string, unknown>>)[key];
			if (keyword !== undefined) return Number(held ?? 0);
			const itemOf = (value: unknown, item: number): unknown => {
				if (typeof value !== 'object' || value === null) return value;
				const link = route === null ? null : linked(route, key, item);
				return { data: dataOf(isCoordinate(value) ? (readChild(value) as object) : value), route: link, handle, view: () => childView(value, handle, link, view) } satisfies StoredNode;
			};
			if (Array.isArray(held)) return held.map(itemOf);
			return held === undefined || held === null || held === BLANK_KIND_ID ? [] : [itemOf(held, -1)];
		},
		textOf: ({ data }) => sourceTextOf(data),
		delimiterOf: ({ data }) => (data as { readonly _delimiter?: unknown })._delimiter
	});
}

export function recordItems({ querySlots, visitPlaces }: Pick<QueryHooks, 'querySlots' | 'visitPlaces'>, arena: Arena): PlanItems<StoredRecord> {
	return itemsOver<StoredRecord>(querySlots, treeEngineHandle(arena.tree), {
		isNode: (item): item is StoredRecord => 'arena' in item,
		kindOf: ({ kind }) => kind,
		valuesOf: (record, [, number]) => valuesIn(record, number, visitPlaces),
		textOf: ({ text }) => text(),
		delimiterOf: delimiterIn
	});
}

function* batches(
	context: Context,
	source: { readonly from: NodeAddress; readonly depth: number | undefined },
	kinds: readonly number[],
	plan: QueryPlan | undefined
): Iterable<readonly Entry[]> {
	const { start } = context;
	const { query, read } = nativeOf(context);
	let from = source.from;
	let resume: readonly number[] | undefined;
	for (let limit = 1; ; limit = Math.min(limit * BATCH_GROWTH, LARGEST_BATCH)) {
		refuseEnded(start);
		const batch = query.descendants(
			{
				from,
				limit,
				...(kinds.length > 0 ? { kinds } : {}),
				...(plan === undefined ? {} : { plan }),
				...(resume === undefined ? {} : { resume }),
				...(source.depth === undefined ? {} : { depth: source.depth })
			},
			read,
			placeIn(start)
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
	return context.start.arena === undefined ? treeEntries(batch, context.start.link, nativeOf(context).tree, context.hooks) : recordEntries(batch, context.start, nativeOf(context).tree, context.hooks);
}

const NO_ROUTES = 'a query answered nodes with no route to them';
const NO_ROUTE = -2;

function treeEntries({ items, prefixes, routes }: Pick<DescendantBatch, 'items' | 'prefixes' | 'routes'>, start: ObjectLink | null, tree: TreeHandle, hooks: QueryHooks): readonly Entry[] {
	const linkTo = start && routeLinks(start, prefixes, (link, step) => linked(link, storageKeyOf(hooks.querySlots, prefixes[step + 1]!, prefixes[step + 2]!), prefixes[step + 3]!));
	const handle = treeEngineHandle(tree);
	return items.map((item, index) => {
		if (typeof item === 'number') return entryOfItem(item);
		const coordinate = item as NodeCoordinate;
		const route = routes[index]!;
		const link = route === NO_ROUTE ? undefined : linkTo?.(route);
		return {
			kind: coordinate.$type,
			address: coordinateAddress(coordinate),
			node: undefined,
			tree,
			hydrate: () => childView(readNode(tree, coordinate), handle, link ?? null, hooks.view)
		};
	});
}

function storageKeyOf(slots: QuerySlots, kind: number, slot: number): string {
	const row = slots[kind]?.find(([, number]) => number === slot);
	if (row === undefined) throw new Error(NO_ROUTES);
	return row[3];
}

function recordEntries({ items, prefixes, routes, offsets = NO_OFFSETS }: Pick<DescendantBatch, 'items' | 'prefixes' | 'routes' | 'offsets'>, { arena, link: start }: { readonly arena: Arena; readonly link: Link | null }, tree: TreeHandle, hooks: QueryHooks): readonly Entry[] {
	if (start === null) throw new Error(NO_ROUTES);
	const isRead = readOfLink(start) !== undefined;
	if (isRead && offsets.length * PREFIX_LENGTH !== prefixes.length) throw new Error(NO_ROUTES);
	const source = isRead ? arena.placed(start.root).text : 0;
	const linkOf = routeLinks(start, prefixes, (link, step) => {
		const offset = offsets[step / PREFIX_LENGTH] ?? IN_OWN_TEXT;
		const inSource = offset !== IN_OWN_TEXT;
		return arena.linkTo(link, prefixes[step + 2]!, prefixes[step + 3]!, prefixes[step + 1]!, inSource ? source : 0, inSource ? offset : 0);
	});
	return items.map((item, index) => {
		if (typeof item === 'number') return entryOfItem(item);
		const route = routes[index]!;
		const named = item as Parameters<Arena['named']>[0] | NamedRecord;
		const { $node: node, $site: site } = named;
		const address = { $node: node, $site: site };
		if (named.$site !== undefined) {
			const kind = '$textRef' in named ? arena.textRefFields(named.$textRef).kind : named.$type;
			const link = linkOf(route);
			if (isRead) return { kind, address, node: undefined, link, hydrate: () => inTreeEngine(tree, () => hydrateWith(arena.named(named, link), tree, hooks.viewRead)) };
			if (!('$textRef' in named)) throw new Error(`a part of a changed tree names the node of kind ${kind} at ${node} with no text`);
			const stored = leafIn(arena, named.$textRef, kind, node, link, ...named.$site);
			return { kind, address: undefined, node: undefined, stored, hydrate: () => inTreeEngine(tree, stored.view) };
		}
		const from = route * PREFIX_LENGTH;
		const link = linkOf(prefixes[from]!);
		const word = prefixes[from + 2]!;
		const place = prefixes[from + 3]!;
		if (isRead) return { kind: named.$type, address, node: undefined, link, step: [word, place, node], hydrate: () => inTreeEngine(tree, () => arena.node(node, link, word, place)) };
		const stored = recordIn(arena, node, named.$type, link, word, place);
		return { kind: named.$type, address: undefined, node: undefined, stored, hydrate: () => inTreeEngine(tree, stored.view) };
	});
}

const PREFIX_LENGTH = 4;

const NO_OFFSETS: readonly number[] = [];

const IN_OWN_TEXT = -1;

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

function* hydrated(batches: Iterable<readonly Entry[]>, start: Start): Iterable<unknown> {
	let checked = -1;
	for (const batch of batches)
		for (const entry of batch) {
			if (rootChanges() !== checked) {
				refuseEnded(start);
				checked = rootChanges();
			}
			yield entry.hydrate();
		}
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
			return mapBatches(batches, (batch) => whereHolds(batch, step.planFor, context));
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

type StoredEntry = StoredNode | StoredRecord;

function storedOf({ stored, address, node }: Entry): StoredEntry | undefined {
	if (stored !== undefined || address !== undefined || node === undefined) return stored;
	return isObjectNode(node) ? storedNodeOf(node) : storedRecordOf(node);
}

function testerOf(hooks: QueryHooks): (stored: StoredEntry, plan: QueryPlan) => boolean {
	let nodes: PlanItems<StoredNode> | undefined;
	let records: PlanItems<StoredRecord> | undefined;
	return (stored, plan) => ('arena' in stored ? holds(plan, planSubjects([stored], (records ??= recordItems(hooks, stored.arena)))) : holds(plan, planSubjects([stored], (nodes ??= storedItems(hooks, stored.handle)))));
}

function whereHolds(batch: readonly Entry[], planFor: PlanFor, context: Context): readonly Entry[] {
	const groups: { readonly kind: number; readonly query: TreeQuery; readonly read: ReadIdentity | undefined; readonly entries: Entry[] }[] = [];
	const kept = new Set<Entry>();
	const test = testerOf(context.hooks);
	for (const entry of batch) {
		const { kind } = entry;
		const stored = storedOf(entry);
		if (kind !== undefined && stored !== undefined) {
			if (test(stored, planFor(kind))) kept.add(entry);
			continue;
		}
		if (kind === undefined || entry.address === undefined) refuse('query: where reads the slots of nodes only');
		const read = entry.node === undefined ? context.native?.read : routeReadOf(entry.node);
		const query = (entry.tree ?? (entry.node === undefined ? undefined : treeOf(entry.node)))?.query ?? nativeOf(context).query;
		const known = groups.find((group) => group.kind === kind && group.query === query && group.read === read);
		if (known === undefined) groups.push({ kind, query, read, entries: [entry] });
		else known.entries.push(entry);
	}
	for (const { kind, query, read, entries } of groups) {
		const holds = query.planHolds(
			entries.map((entry) => entry.address!),
			planFor(kind),
			read,
			placesOf(entries.map((entry) => placeOfEntry(entry, context.start.arena)))
		);
		entries.forEach((entry, index) => holds[index] && kept.add(entry));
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
			return filterItems(items, (item) => whereHolds([entryOfItem(item)], step.planFor, context).length > 0);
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

function sharedPlan(planFor: PlanFor, kinds: ReadonlySet<number>): QueryPlan | undefined {
	const merged = mergedAt([...kinds].map(planFor), undefined);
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

const CONFLICT = Symbol('semmetree.conflict');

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

const PLAN = Symbol('semmetree.where');

const SKIPS = Symbol('semmetree.skips');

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

const refOf = (context: Context, label: string, slot: QuerySlot, kind: number, accessor: string, among: readonly number[]): SlotRef<string, unknown> | PresenceRef =>
	slot.keyword === undefined ? slotRef(label, slot.path, slotFlagRef(context, label, slot.path, kind, accessor, among), itemsMeeting(context, label, slot.path, kind, accessor, among)) : presenceRef(label, slot.path, slot.keyword);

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
		return slot === undefined ? SKIPPED_REF : refOf(context, `${owner}.${key}`, slot, kind, key, among);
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
