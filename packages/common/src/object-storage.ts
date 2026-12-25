import type { AnyUntypedNode, CommitScope, UnitSidesWire } from '@sittir/types';
import { closes, runWithin, type OpenScope } from './commit-scope.ts';
import { admitChild, hydrateStored, type EngineHandle, type TreeEngineHandle } from './engine-scope.ts';
import {
	CALLBACK_IN_BUILD,
	dataOf,
	endRoot,
	EXPIRED_VIEW,
	giveOwner,
	HANDLE,
	heldRootOf,
	INPUT,
	isBeingUpdated,
	isInCallback,
	isObjectNode,
	LEAF_TEXT,
	noteChange,
	ownStartOf,
	PLACED_WHILE_UPDATED,
	refuseExpiredLink,
	RELEASED_ROOT,
	replaceStart,
	resolveRoot,
	RETURNED_ROOT,
	SCOPE_IN_BUILD,
	takeMembers,
	UPDATE_IN_BUILD,
	type Held,
	type ObjectLink,
	type ObjectRoot,
	type RouteStep,
	type TreeOwner
} from './handle.ts';
import {
	carryParsed,
	carryPlace,
	coordinateOf,
	copiedData,
	copiedPosition,
	CopyTokens,
	forEachReadObject,
	isParsed,
	isStorageKey,
	joinedUnits,
	mapSideEntries,
	mapUnitSides,
	nameAsCopy,
	PLAIN_KINDS,
	placeOf,
	realignedUnits,
	standForNothing,
	storedLayoutOf,
	toDetachedNodeData,
	treeHandleOf,
	type CarriedLayout,
	type NodeDataLayout,
	type ReadOutput
} from './node-data.ts';
import { flanksBeside, isCoordinate, type TriviaSideName } from './read.ts';
import { Source } from './source.ts';
import { SOURCE } from './source-stamp.ts';
import { memberIn } from './spelled.ts';
import { ObjectNode } from './stored-node.ts';
import { linked } from './stored-slot.ts';
import { isCopyToken, TREE, treeTokenOf } from './tree-token.ts';
import { keepsSource, mapTriviaEntries, standsForReplaced, TRIVIA_SIDES, type TriviaSides } from './trivia.ts';

export interface NodeData {
	$type: number;
	$_layout?: (NodeDataLayout & { readonly at?: unknown }) | undefined;
	[TREE]?: unknown;
	[SOURCE]?: Source | undefined;
	[slot: string]: unknown;
}

export interface SlotChange {
	readonly at: number;
	readonly key: string;
	readonly value: unknown;
}

export type ListOptions = readonly [delimiter: number | undefined, separator: number | undefined];

export interface ObjectRoute {
	readonly start: ObjectRoot;
	readonly steps: readonly RouteStep[];
	readonly data: NodeData;
}

interface CommitMark extends OpenScope {
	readonly openedAt: number;
	readonly made: number;
}

interface Claim {
	readonly node: Held;
	readonly place: ObjectLink;
	readonly data: NodeData;
	readonly made: Held | undefined;
	readonly from: NodeData | undefined;
}

interface Cell {
	readonly holder: Record<PropertyKey, unknown>;
	readonly key: PropertyKey;
}

type Writable<T> = { -readonly [K in keyof T]: T[K] };

type HeldEntries = Map<unknown, object>;
type Stays = (readonly [link: ObjectLink, item: number])[];

const GIVEN_BY_READ = [TREE, '$verbatim', '$errors'] as const;
const NOT_HELD = -1;
const MOVED_HERE = -2;
const SIDES_AFTER_SLOTS = 2 ** 20;
const FEWEST_SWEPT = 1024;
const BUILT_BY_FAILED_CALL = 'this node was built by a call that failed: build it again';
const UNROUTED_NODE = '$update: this node was reached by no route from the root of its tree, so nothing says what to change: read it from its root';
const NOT_KEPT = '$update: the tree this node was read from was collected, because nothing kept its root: keep the root as long as you edit through its children';

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;
const isBuilt = (value: object): value is NodeData => (value as NodeData)[SOURCE] === Source.Factory;

const isStart = (link: ObjectLink): link is ObjectRoot => 'born' in link;

const entryKey = (entry: object): unknown => treeHandleOf(entry) ?? dataOf(entry);
const heldEntries = (sides: readonly (TriviaSides<unknown> | null | undefined)[]): HeldEntries =>
	new Map(sides.flatMap((side) => TRIVIA_SIDES.flatMap((name) => side?.[name] ?? [])).filter(isObject).map((entry) => [entryKey(entry), entry]));

function ownData(node: object): NodeData {
	const data = toDetachedNodeData(node as AnyUntypedNode, PLAIN_KINDS) as unknown as NodeData;
	forEachReadObject(data as unknown as ReadOutput, (each) => void ((each as unknown as NodeData)[SOURCE] = Source.Factory));
	return data;
}

function newStart(born: number): ObjectRoot {
	const start: ObjectRoot = { link: null, key: '', item: -1, root: undefined as unknown as ObjectRoot, owner: undefined, held: undefined, heldAt: NOT_HELD, born };
	start.root = start;
	return start;
}

const ABANDONED: TreeOwner<ObjectRoot> = {
	start: newStart(-1),
	follow: () => {
		throw new Error(BUILT_BY_FAILED_CALL);
	}
};

const ended = (refusal: string): TreeOwner<ObjectRoot> => ({ start: newStart(-1), follow: () => {}, refusal });
const RELEASED = ended(RELEASED_ROOT);
const RETURNED = ended(RETURNED_ROOT);

function heldDataOf({ held }: ObjectRoot): NodeData | undefined {
	return (held instanceof WeakRef ? held.deref() : held) as NodeData | undefined;
}

function pathOf(link: ObjectLink): { readonly top: ObjectRoot; readonly steps: readonly ObjectLink[] } {
	const steps: ObjectLink[] = [];
	let top = link;
	for (; top.link !== null; top = top.link) steps.push(top);
	return { top: top as ObjectRoot, steps: steps.reverse() };
}

const isSide = (key: string): key is TriviaSideName => !isStorageKey(key);
const cellOf = (holder: object, key: PropertyKey): Cell => ({ holder: holder as Cell['holder'], key });

function cellAt(data: NodeData, step: RouteStep, unit: RouteStep | undefined): Cell | undefined {
	if (!isSide(step.key)) {
		const held = data[step.key];
		return Array.isArray(held) ? cellOf(held, step.item) : cellOf(data, step.key);
	}
	const { trivia, units } = data.$_layout ?? {};
	const sides = unit === undefined ? trivia : (units as readonly UnitSidesWire[] | undefined)?.find(({ slot, item }) => slot === unit.key && item === unit.item);
	const entries = (sides as TriviaSides<unknown> | undefined)?.[step.key];
	return entries === undefined ? undefined : cellOf(entries, step.item);
}

function isSameData(held: unknown, data: object): boolean {
	if (held === data) return true;
	if (!isObject(held)) return false;
	const [at, own] = [coordinateOf(held), coordinateOf(data)];
	return at !== undefined && own !== undefined && at.$treeHandle === own.$treeHandle && treeTokenOf(held) === treeTokenOf(data);
}

export class ObjectStorage {
	readonly #handle: TreeEngineHandle | undefined;
	readonly #commits: CommitMark[] = [];
	readonly #made: ObjectRoot[] = [];
	readonly #moved: (ObjectRoot | undefined)[] = [];
	readonly #held: (ObjectRoot | undefined)[] = [];
	readonly #claims: Claim[] = [];
	readonly #overwritten = new Map<NodeData, NodeData['$_layout']>();
	#commitCount = 0;
	#movedCount = 0;
	#heldCount = 0;
	#weakens = false;
	#scopes = 0;
	#openedAt = 0;
	#sweepAt = FEWEST_SWEPT;
	#receiver: ObjectRoot | undefined;
	#updated: ObjectRoot | undefined;
	#rewritten: object | undefined;
	#repeated = false;
	time = 0;

	constructor(handle?: TreeEngineHandle) {
		this.#handle = handle;
	}

	call<T>(build: () => T): T {
		return this.#run(build, true);
	}

	scope<T>(build: () => T, standing?: ObjectRoot): T {
		return this.#run(build, this.#scopes === 0, standing);
	}

	#run<T>(build: () => T, publishes: boolean, standing?: ObjectRoot): T {
		const moved = this.#movedCount;
		const claims = this.#claims.length;
		const overwritten = this.#overwritten.size;
		if (this.#scopes === 0) this.time++;
		this.#scopes++;
		try {
			const built = build();
			const start = this.#movedCount > moved ? unplacedStartOf(built) : undefined;
			if (start !== undefined) this.keep(start, (built as unknown as Held)[INPUT]);
			if (publishes) this.#publish(built, claims, moved, overwritten);
			return built;
		} catch (error) {
			this.#claims.length = claims;
			this.#abandon(moved, overwritten, standing);
			throw error;
		} finally {
			this.#scopes--;
		}
	}

	#publish(built: unknown, claims: number, moved: number, overwritten: number): void {
		this.#settleClaims(built, claims);
		this.#settleMoved(moved);
		if (this.#overwritten.size > overwritten) for (const data of [...this.#overwritten.keys()].slice(overwritten)) this.#overwritten.delete(data);
		this.#registerMade(built);
		if (this.#scopes > 1) this.time++;
	}

	#settleMoved(from: number): void {
		const noted = isInCallback();
		for (let n = from; n < this.#movedCount; n++) {
			const start = this.#moved[n]!;
			this.#moved[n] = undefined;
			start.held = undefined;
			start.heldAt = NOT_HELD;
			if (noted) noteChange(start);
		}
		this.#movedCount = from;
	}

	#abandon(moved: number, overwritten: number, standing: ObjectRoot | undefined): void {
		for (const [data, layout] of [...this.#overwritten].slice(overwritten)) {
			this.#overwritten.delete(data);
			data.$_layout = layout;
			standForNothing(data);
		}
		while (this.#movedCount > moved) {
			const start = this.#moved[--this.#movedCount]!;
			this.#moved[this.#movedCount] = undefined;
			const holder = heldRootOf(start.link!);
			if (holder !== standing) giveOwner(holder, ABANDONED);
			start.link = null;
			start.key = '';
			start.item = -1;
			start.root = start;
			start.heldAt = NOT_HELD;
			const { held } = start;
			if (held !== undefined && !(held instanceof WeakRef)) this.#hold(start, held);
		}
	}

	refuseUpdateInBuild(): void {
		if (this.#scopes > 0) throw new Error(UPDATE_IN_BUILD);
	}

	attempt<T>(build: () => T): T {
		if (this.#scopes > 0) throw new Error(CALLBACK_IN_BUILD);
		const mark = this.#open();
		return runWithin(this.#commits, mark, (scope) => this.#close(scope), () => this.#ownResult(build(), mark));
	}

	#ownResult<T>(built: T, mark: CommitMark): T {
		if (!isObject(built) || !isObjectNode(built)) return built;
		resolveRoot(built);
		const { $link: link, [INPUT]: data } = built as Held;
		refuseExpiredLink(link);
		const made = link != null && link.link === null && link.root.born >= mark.openedAt;
		if (made) this.#end(link.root, RETURNED);
		return this.#handle!.view(made ? data : (this.copyOf(data) as NodeData), this.#handle, newStart(0)) as T;
	}

	commit(): CommitScope {
		if (this.#scopes > 0) throw new Error(SCOPE_IN_BUILD);
		const mark = this.#open();
		return { [Symbol.dispose]: () => this.#close(mark) };
	}

	#open(): CommitMark {
		const mark: CommitMark = { number: ++this.#commitCount, openedAt: ++this.time, made: this.#made.length, closed: false };
		this.#commits.push(mark);
		this.#openedAt = mark.openedAt;
		return mark;
	}

	#close(mark: CommitMark): void {
		if (mark.closed) return;
		const releases = closes(this.#commits, mark, this.#scopes > 0, this.#handle!.current);
		this.#openedAt = this.#commits.at(-1)?.openedAt ?? 0;
		if (releases) for (let n = this.#made.length - 1; n >= mark.made; n--) this.#end(this.#made[n]!, RELEASED);
		this.#made.length = releases ? mark.made : 0;
	}

	parsedRoot(data: NodeData): object {
		const start = newStart(this.time);
		if (this.#commits.length > 0) this.#register(start);
		return this.#handle!.view(data, this.#handle, start);
	}

	#registerMade(built: unknown): void {
		if (this.#commits.length > 0 && this.#updated === undefined) this.#register(unplacedStartOf(built));
	}

	#register(start: ObjectRoot | undefined): void {
		if (start === undefined || start.born < this.#openedAt) return;
		this.#made.push(start);
		if (this.#scopes <= 1 && this.#made.length >= this.#sweepAt) this.#sweepPlaced(this.#commits.at(-1)!.made);
	}

	#sweepPlaced(from: number): void {
		let kept = from;
		for (let n = from; n < this.#made.length; n++) {
			const start = this.#made[n]!.owner?.start ?? this.#made[n]!;
			if (start.link === null && start.born >= 0) this.#made[kept++] = start;
		}
		this.#made.length = kept;
		this.#sweepAt = Math.max(FEWEST_SWEPT, 2 * kept);
	}

	keep(start: ObjectRoot, data: object): void {
		if (start.held === undefined) {
			if (start.born >= 0) this.#hold(start, data);
		} else if (start.heldAt < 0) heldDataOf(start);
	}

	#hold(start: ObjectRoot, data: object): void {
		start.held = data;
		start.heldAt = this.#heldCount;
		this.#held[this.#heldCount++] = start;
		if (this.#weakens) return;
		this.#weakens = true;
		queueMicrotask(this.#weaken);
	}

	readonly #weaken = (): void => {
		this.#weakens = false;
		for (let n = 0; n < this.#heldCount; n++) {
			const start = this.#held[n]!;
			this.#held[n] = undefined;
			start.held = new WeakRef(start.held!);
			start.heldAt = NOT_HELD;
		}
		this.#heldCount = 0;
	};

	#forget(start: ObjectRoot): void {
		const last = this.#held[--this.#heldCount]!;
		this.#held[this.#heldCount] = undefined;
		if (last !== start) {
			this.#held[start.heldAt] = last;
			last.heldAt = start.heldAt;
		}
		start.heldAt = NOT_HELD;
	}

	release(node: object): void {
		const link = isObjectNode(node) ? node.$link : undefined;
		if (link != null && link.link === null) this.#end(link.root, RELEASED);
	}

	#end(root: ObjectRoot, how: TreeOwner<ObjectRoot>): void {
		const start = root.owner?.start ?? root;
		if (start.link !== null || start.born < 0) return;
		if (start.heldAt >= 0) this.#forget(start);
		start.held = undefined;
		start.born = -1;
		endRoot(start, how, start.owner === undefined ? undefined : (view) => this.#standAt(view as Held, start));
	}

	#standAt(view: Writable<Held>, start: ObjectRoot): void {
		if (view.$link === start) return;
		view.$link = start;
		this.#refresh(view);
	}

	place(node: Held, holder: ObjectLink | null, key: string, item: number, own: boolean): object {
		resolveRoot(node);
		const data = node[INPUT];
		const start = node.$link;
		const built = isBuilt(data);
		if (built && start != null && start.link === null && own && holder !== null && this.#movable(start.root)) {
			this.#move(start.root, holder, key, item);
			return data;
		}
		if (!this.#isOfReleased(start)) refuseExpiredLink(start);
		if (!built) return copiedPosition(data);
		if (start == null) return data;
		const copy = this.copyOf(data);
		if (own && holder !== null && this.#placedHere(start)) this.#claims.push({ node, place: linked(holder, key, item), data: copy as NodeData, made: undefined, from: undefined });
		return copy;
	}

	givenData(value: object): object {
		const token = this.#updated === undefined ? treeTokenOf(value) : undefined;
		return token === undefined || isCopyToken(token) ? value : copiedPosition(value);
	}

	#isOfReleased(link: ObjectLink | null | undefined): boolean {
		return link != null && this.#receiver !== undefined && this.#receiver.born < 0 && heldRootOf(link) === this.#receiver;
	}

	#movable(start: ObjectRoot): boolean {
		if (start === this.#receiver || start === this.#updated) return false;
		if (isBeingUpdated(start)) throw new Error(PLACED_WHILE_UPDATED);
		return start.born >= this.#openedAt;
	}

	#move(start: ObjectRoot, holder: ObjectLink, key: string, item: number): void {
		if (start.heldAt >= 0) this.#forget(start);
		start.link = holder;
		start.key = key;
		start.item = item;
		start.root = holder.root;
		if (this.#scopes === 0) {
			start.held = undefined;
			noteChange(start);
			return;
		}
		start.heldAt = MOVED_HERE;
		this.#moved[this.#movedCount++] = start;
	}

	#placedHere(link: ObjectLink): boolean {
		if (this.#scopes === 0) return false;
		let holder = link.link;
		while (holder !== null && !isStart(holder)) holder = holder.link;
		return holder !== null && holder.born === this.time;
	}

	copyOf(data: object, tokens = new CopyTokens()): object {
		if (!isBuilt(data)) return copiedPosition(data, tokens);
		const open: NodeData[] = [];
		const copy = this.#copied(data, open, tokens);
		for (let node = open.pop(); node !== undefined; node = open.pop()) this.#ownContent(node, open, tokens);
		return copy;
	}

	#copied(data: NodeData, open: NodeData[], tokens: CopyTokens): NodeData {
		const copy = copiedData(data, tokens);
		if (this.#overwritten.has(data)) {
			copy.$_layout = this.#overwritten.get(data);
			standForNothing(copy);
		}
		open.push(copy);
		return copy;
	}

	#ownContent(node: NodeData, open: NodeData[], tokens: CopyTokens): void {
		for (const key in node) if (isStorageKey(key)) node[key] = this.#ownValue(node[key], open, tokens);
		if (node.$_layout !== undefined) node.$_layout = mapLayout(node.$_layout, (entry) => this.#ownValue(entry, open, tokens));
	}

	#ownValue(value: unknown, open: NodeData[], tokens: CopyTokens): unknown {
		if (!isObject(value)) return value;
		if (Array.isArray(value)) return value.map((item) => this.#ownValue(item, open, tokens));
		return isBuilt(value) ? this.#copied(value, open, tokens) : copiedPosition(value, tokens);
	}

	editing<T>(source: object, build: () => T): T {
		if (this.#receiver !== undefined || this.#updated !== undefined) {
			const built = this.scope(build);
			this.#registerMade(built);
			return built;
		}
		const link = isObjectNode(source) ? source.$link : undefined;
		if (link == null) return this.call(build);
		this.#receiver = heldRootOf(link);
		try {
			return this.call(build);
		} finally {
			this.#receiver = undefined;
		}
	}

	rewriting<T>(node: object, make: () => T, repeated = false): T {
		const outer = { rewritten: this.#rewritten, repeated: this.#repeated };
		this.#rewritten = node;
		this.#repeated = repeated;
		try {
			return make();
		} finally {
			this.#rewritten = outer.rewritten;
			this.#repeated = outer.repeated;
		}
	}

	updating<T>({ start }: ObjectRoute, publish: () => T): T {
		const openedAt = this.#openedAt;
		this.#openedAt = this.#commits.findLast((mark) => mark.openedAt <= start.born)?.openedAt ?? 0;
		this.#updated = start;
		try {
			return this.scope(publish);
		} finally {
			this.#openedAt = openedAt;
			this.#updated = undefined;
		}
	}

	setSlots(source: object, kind: number, changes: readonly SlotChange[], options: ListOptions | undefined, given: unknown): object {
		return this.scope(() => this.#changed(source as Held, kind, changes, options, given));
	}

	#changed(source: Held, kind: number, changes: readonly SlotChange[], options: ListOptions | undefined, given: unknown): object {
		resolveRoot(source);
		const from = source[INPUT];
		const link = source.$link ?? null;
		const survives = link !== null && !this.#repeated && this.#updated !== undefined && heldRootOf(link) === this.#updated;
		const rewrites = !survives && link !== null && source === this.#rewritten && source[HANDLE] === this.#handle;
		const moves = rewrites && link.link === null && isBuilt(from) && this.#movable(link.root);
		const keeps = survives || moves;
		const handle = this.#handle!;
		const start = startOf(handle);
		const tokens = keeps ? undefined : new CopyTokens();
		const made = copiedData(from, tokens);
		const overwritten = this.#overwritten.has(from);
		const layout = overwritten ? (this.#overwritten.get(from) ?? {}) : storedLayoutOf(source);
		made.$type = kind;
		made.$_layout = undefined;
		if (!isBuilt(from)) for (const key of GIVEN_BY_READ) if (made[key] !== undefined) made[key] = undefined;
		made[SOURCE] = Source.Factory;
		if (overwritten) standForNothing(made);
		else carryPlace(source, made, tokens);
		if (tokens !== undefined) for (const key in from) if (isStorageKey(key) && !changes.some((change) => change.key === key)) made[key] = this.#ownCopy(from[key], tokens);
		for (const { key, value } of changes) {
			const held = from[key];
			if (typeof value === 'string' && typeof held === 'string' && memberIn(handle.querySlots[kind], key, held) === value) continue;
			if (isObject(value) && isObject(held) && isSameData(held, dataOf(value))) made[key] = keeps && !isObjectNode(value) ? held : this.#ownCopy(held, tokens);
			else {
				const placed = placeSlot(handle, kind, key, start, key, value);
				made[key] = placed;
				if (isObject(placed) && !Array.isArray(placed)) this.#takeOver(held, placed as NodeData, tokens);
			}
		}
		if (options !== undefined) for (const [at, key] of (['_delimiter', '_separator'] as const).entries()) if (options[at] !== undefined || key in made) made[key] = options[at];
		made.$_layout = this.#carriedLayout(layout, from, made, changes, tokens);
		const view = handle.view(made, handle, start, given) as Held;
		if (moves || (rewrites && isBuilt(from) && this.#placedHere(link))) this.#claims.push({ node: source, place: start, data: made, made: view, from: moves ? from : undefined });
		return view;
	}

	#ownCopy(value: unknown, tokens = new CopyTokens()): unknown {
		if (Array.isArray(value)) return value.map((item) => (isObject(item) ? this.copyOf(item, tokens) : item));
		return isObject(value) ? this.copyOf(value, tokens) : value;
	}

	#carriedLayout({ trivia, units, slots, flanks }: CarriedLayout, from: NodeData, made: NodeData, changes: readonly SlotChange[], tokens: CopyTokens | undefined): NodeData['$_layout'] {
		const own = tokens === undefined ? (entry: unknown): unknown => entry : (entry: unknown): unknown => this.#ownCopy(entry, tokens);
		const carried: NodeDataLayout = {};
		if (trivia != null) carried.trivia = mapSideEntries(trivia as TriviaSides<unknown>, own);
		if (units !== undefined && units.length > 0) {
			const moved = this.#realigned(units as readonly UnitSidesWire[], from, made, changes);
			if (moved.length > 0) carried.units = mapUnitSides(moved, own);
		}
		if (slots !== undefined && slots.length > 0) carried.slots = slots;
		if (flanks !== undefined) carried.flanks = flanks;
		return Object.keys(carried).length === 0 ? undefined : carried;
	}

	#realigned(units: readonly UnitSidesWire[], from: NodeData, made: NodeData, changes: readonly SlotChange[]): readonly UnitSidesWire[] {
		const given = new Map(changes.map(({ key, value }) => [key, value]));
		for (const slot of new Set(units.map((unit) => unit.slot))) {
			const [before, after] = [given.has(slot) ? given.get(slot) : from[slot], made[slot]];
			if (!Array.isArray(before) || !Array.isArray(after)) continue;
			for (const [at, item] of before.entries()) if (isObject(item) && isObject(after[at]) && dataOf(item) !== after[at]) nameAsCopy(after[at], dataOf(item));
		}
		const isChanged = ({ slot }: UnitSidesWire): boolean => given.has(slot);
		return [...units.filter((unit) => !isChanged(unit)), ...realignedUnits(units.filter(isChanged), from, Object.fromEntries(given))];
	}

	#takeOver(held: unknown, fresh: NodeData, tokens = new CopyTokens()): void {
		if (!isObject(held) || (held as Partial<NodeData>).$type !== fresh.$type || !isBuilt(fresh)) return;
		if (!standsForReplaced(this.#handle!.current.trivia, fresh.$type) || placeOf(fresh) !== undefined) return;
		const { trivia, units, slots } = storedLayoutOf(held);
		const parsed = isParsed(held);
		if (!parsed && trivia == null && !units?.length && !slots?.length) return;
		const own = fresh.$_layout;
		const layout: NodeDataLayout = { ...own };
		const entries = (entry: unknown): unknown => this.#ownCopy(entry, tokens);
		if (trivia != null) layout.trivia = { ...mapSideEntries(trivia as TriviaSides<unknown>, entries), ...(own?.trivia as object | undefined) };
		if (units !== undefined && units.length > 0) {
			const moved = realignedUnits(units as readonly UnitSidesWire[], hydrateStored(held) as object, fresh);
			layout.units = joinedUnits([...(mapUnitSides(moved, entries) as UnitSidesWire[]), ...((own?.units ?? []) as readonly UnitSidesWire[])]);
		}
		if (slots !== undefined && slots.length > 0) layout.slots ??= slots;
		if (!this.#overwritten.has(fresh)) this.#overwritten.set(fresh, own);
		if (Object.keys(layout).length > 0) fresh.$_layout = layout;
		if (!parsed) return;
		carryParsed(held, fresh);
		carryPlace(held, fresh, tokens);
	}

	writeSides(node: Held, trivia: TriviaSides<unknown>): void {
		this.#writing(node, (holder, stays) => {
			const data = node[INPUT];
			const own = data.$_layout?.trivia as TriviaSides<unknown> | undefined;
			const written = mapTriviaEntries(trivia, (entries, side) => this.#entriesAt(holder, side, entries, heldEntries([{ [side]: own?.[side] }]), stays));
			const layout: NodeDataLayout = { ...data.$_layout, trivia: { ...own, ...written } };
			if (layout.flanks !== undefined && written.inner !== undefined) layout.flanks = flanksBeside(layout.flanks, (own?.inner ?? []).filter(isObject), new Set(written.inner.filter(isObject)));
			data.$_layout = layout;
		});
	}

	writeUnitSides(node: Held, units: readonly UnitSidesWire[]): void {
		this.#writing(node, (holder, stays) => {
			const data = node[INPUT];
			const held = heldEntries((data.$_layout?.units ?? []) as readonly TriviaSides<unknown>[]);
			const written = units.map((unit) => ({ ...unit, ...mapTriviaEntries(unit as TriviaSides<unknown>, (entries, side) => this.#entriesAt(holder === null ? null : linked(holder, unit.slot, unit.item), side, entries, held, stays)) }));
			data.$_layout = { ...data.$_layout, units: written };
		});
	}

	#entriesAt(holder: ObjectLink | null, side: TriviaSideName, entries: readonly unknown[], held: HeldEntries, stays: Stays): readonly unknown[] {
		return entries.map((entry, item) => {
			if (!isObject(entry)) return entry;
			const link = isObjectNode(entry) ? entry.$link : undefined;
			if (link?.link != null) refuseExpiredLink(link);
			const key = entryKey(entry);
			const own = held.get(key);
			if (own === undefined || treeTokenOf(own) !== treeTokenOf(entry)) return this.#ownEntry(entry, placeOne(this.#handle, '', side, holder, side, item, entry));
			held.delete(key);
			if (link?.link === holder) stays.push([link!, item]);
			return own;
		});
	}

	#ownEntry(entry: object, placed: unknown): unknown {
		if (!isObject(placed)) return placed;
		if (isBuilt(placed)) return placed === entry ? this.copyOf(placed) : placed;
		return this.#handle !== undefined && keepsSource(this.#handle.current.trivia, (placed as NodeData).$type) ? placed : ownData(entry);
	}

	#writing(node: Held, write: (holder: ObjectLink | null, stays: Stays) => void): void {
		resolveRoot(node);
		const holder = node.$link ?? null;
		refuseExpiredLink(holder);
		const moved = this.#movedCount;
		const stays: Stays = [];
		this.scope(
			() => {
				write(holder, stays);
				return node;
			},
			holder === null ? undefined : heldRootOf(holder)
		);
		for (const [link, item] of stays) (link as Writable<ObjectLink>).item = item;
		if (this.#scopes > 0 && holder !== null && heldRootOf(holder).born !== this.time) this.#settleMoved(moved);
	}

	rootOfView(node: object): ObjectRoot | undefined {
		resolveRoot(node);
		const link = isObjectNode(node) ? node.$link : undefined;
		return link == null ? undefined : heldRootOf(link);
	}

	routeTo(node: object): ObjectRoute {
		resolveRoot(node);
		const { $link: link, [INPUT]: own } = node as Held;
		if (link == null) throw new Error(UNROUTED_NODE);
		refuseExpiredLink(link);
		const { top, steps } = pathOf(link);
		const data = steps.length === 0 ? own : heldDataOf(top);
		if (data === undefined) throw new Error(NOT_KEPT);
		if (steps.length > 0 && !holdsAt(data, steps, own)) throw new Error(EXPIRED_VIEW);
		return { start: top, steps, data };
	}

	refuseStaleRoute(node: object): void {
		this.routeTo(node);
	}

	rootOf({ start, data }: ObjectRoute): ObjectNode {
		return new ObjectNode(data, this.#handle, start);
	}

	replaceRoot({ start, data }: ObjectRoute, made: object): void {
		const view = made as Writable<Held>;
		const from = view[INPUT];
		const next = view.$link as ObjectRoot;
		this.#settleClaims(made, 0);
		if (from !== data) {
			for (const key of Object.keys(data)) if (!(key in from)) data[key] = undefined;
			standForNothing(data);
			Object.assign(data, from);
			carryPlace(from, carryParsed(from, data));
			view[INPUT] = data;
		}
		next.born = start.born;
		const { held } = start;
		if (start.heldAt >= 0) this.#forget(start);
		start.held = undefined;
		if (next.heldAt >= 0) this.#forget(next);
		if (held !== undefined && !(held instanceof WeakRef)) this.#hold(next, data);
		else next.held = held;
		this.#follows(start, next);
		noteChange(next);
	}

	#follows(start: ObjectRoot, next: ObjectRoot): void {
		replaceStart(start, next, (view) => this.#follow(view as Held));
	}

	#follow(view: Writable<Held>): void {
		const { start } = view.$link!.root.owner!;
		view.$link = start;
		if (start.link !== null) view[INPUT] = this.#dataAt(start) ?? view[INPUT];
		this.#refresh(view);
	}

	#refresh(view: Writable<Held>): void {
		const fresh = this.#handle!.view(view[INPUT], this.#handle, view.$link ?? null) as Held;
		takeMembers(view, fresh);
		view.$cache = fresh.$cache;
		(view as unknown as NodeData)[SOURCE] = (fresh as unknown as NodeData)[SOURCE];
	}

	#dataAt(link: ObjectLink): NodeData | undefined {
		const { top, steps } = pathOf(link);
		const data = heldDataOf(top);
		const cell = data === undefined || steps.length === 0 ? undefined : cellUnder(data, steps);
		return cell === undefined ? data : (cell.holder[cell.key] as NodeData);
	}

	#settleClaims(built: unknown, from: number): void {
		if (this.#claims.length === from) return;
		const claims = this.#claims.splice(from);
		const result = isObject(built) && isObjectNode(built) ? (built as Held) : undefined;
		const top = result?.$link == null ? undefined : pathOf(result.$link).top;
		const topData = (start: ObjectRoot): NodeData | undefined => (result !== undefined && start === result.$link ? result[INPUT] : heldDataOf(start));
		this.#unshare(claims);
		const succeeding: Claim[] = [];
		let exchanged = false;
		for (const claim of this.#firstClaims(claims, top, topData)) {
			const { node, place, made } = claim;
			const own = node.$link!;
			const unplaced = own.link === null && this.#movable(own.root);
			if (!unplaced && !this.#precedes(place, own, top, topData)) continue;
			if (made === undefined && this.#exchange(claim, topData)) exchanged = true;
			else succeeding.push(claim);
		}
		for (const claim of succeeding) this.#succeed(claim);
		if (exchanged && result !== undefined) this.#refresh(result);
	}

	#unshare(claims: readonly Claim[]): void {
		const versions = new Map<NodeData, number>();
		for (const { from } of claims) if (from !== undefined) versions.set(from, (versions.get(from) ?? 0) + 1);
		for (const { node, data, made, from } of claims) {
			if (from === undefined || (versions.get(from) === 1 && node.$link!.link === null)) continue;
			for (const key in data) if (isStorageKey(key) && data[key] === from[key]) data[key] = this.#ownCopy(data[key]);
			const shared = new Set<unknown>();
			mapLayout((this.#overwritten.has(from) ? this.#overwritten.get(from) : from.$_layout) ?? {}, (entry) => (shared.add(entry), entry));
			if (shared.size > 0 && data.$_layout !== undefined) data.$_layout = mapLayout(data.$_layout, (entry) => (shared.has(entry) ? this.#ownCopy(entry) : entry));
			(made as Writable<Held>).$cache = undefined;
		}
	}

	#firstClaims(claims: readonly Claim[], top: ObjectRoot | undefined, topData: (start: ObjectRoot) => NodeData | undefined): Iterable<Claim> {
		const first = new Map<object, Claim>();
		for (const claim of claims) {
			const root = ownStartOf(claim.node);
			const known = first.get(root);
			if (known === undefined || this.#precedes(claim.place, known.place, top, topData)) first.set(root, claim);
		}
		return first.values();
	}

	#precedes(one: ObjectLink, other: ObjectLink, top: ObjectRoot | undefined, topData: (start: ObjectRoot) => NodeData | undefined): boolean {
		const [first, second] = [pathOf(one), pathOf(other)];
		if (first.top !== second.top) return first.top === top;
		const data = topData(first.top);
		if (data === undefined) return false;
		const [at, otherAt] = [this.#positionsOf(data, first.steps), this.#positionsOf(data, second.steps)];
		for (let n = 0; n < at.length && n < otherAt.length; n++) if (at[n] !== otherAt[n]) return at[n]! < otherAt[n]!;
		return at.length < otherAt.length;
	}

	#positionsOf(top: NodeData, steps: readonly RouteStep[]): readonly number[] {
		const positions: number[] = [];
		let data: unknown = top;
		let unit: RouteStep | undefined;
		for (const step of steps) {
			if (!isObject(data)) break;
			positions.push(isSide(step.key) ? SIDES_AFTER_SLOTS + TRIVIA_SIDES.indexOf(step.key) : this.#slotOf((data as NodeData).$type, step.key), step.item);
			const cell = cellAt(data as NodeData, step, unit);
			const held = cell?.holder[cell.key];
			unit = isObject(held) ? undefined : step;
			if (isObject(held)) data = held;
		}
		return positions;
	}

	#slotOf(kind: number, key: string): number {
		return this.#handle!.querySlots[kind]?.find((row) => row[3] === key)?.[1] ?? SIDES_AFTER_SLOTS;
	}

	#exchange({ node, place, data }: Claim, topData: (start: ObjectRoot) => NodeData | undefined): boolean {
		const own = node.$link!;
		const original = node[INPUT];
		if (!isStart(own) || own.link === null || this.#overwritten.has(original) || this.#overwritten.has(data)) return false;
		const [first, later] = [pathOf(place), pathOf(own)];
		const top = first.top === later.top ? topData(first.top) : undefined;
		if (top === undefined) return false;
		const [firstCell, laterCell] = [cellUnder(top, first.steps), cellUnder(top, later.steps)];
		if (firstCell === undefined || laterCell === undefined) return false;
		firstCell.holder[firstCell.key] = original;
		laterCell.holder[laterCell.key] = data;
		Object.assign(own, { link: place.link, key: place.key, item: place.item, root: place.root });
		return true;
	}

	#succeed({ node, place, data, made }: Claim): void {
		const view = node as Writable<Held>;
		const own = view.$link!;
		const next = made === undefined ? startAt(place, isStart(own) ? own.born : this.time) : (made.$link as ObjectRoot);
		if (isStart(own)) {
			if (own.heldAt >= 0) this.#forget(own);
			if (own.heldAt !== MOVED_HERE) own.held = undefined;
			this.#follows(own, next);
		}
		view.$link = next;
		view[INPUT] = made === undefined ? data : made[INPUT];
		this.#refresh(view);
		noteChange(next);
	}
}

function mapLayout(layout: NodeDataLayout, each: (entry: unknown) => unknown): NodeDataLayout {
	const { trivia, units } = layout;
	return { ...layout, ...(trivia != null && { trivia: mapSideEntries(trivia as TriviaSides<unknown>, each) }), ...(units !== undefined && { units: mapUnitSides(units, each) }) };
}

function startAt(place: ObjectLink, born: number): ObjectRoot {
	return Object.assign(newStart(born), { link: place.link, key: place.key, item: place.item, root: place.root });
}

function unplacedStartOf(built: unknown): ObjectRoot | undefined {
	if (!isObject(built) || !isObjectNode(built)) return undefined;
	const link = (built as Held).$link;
	return link == null || link.link !== null ? undefined : link.root;
}

function cellUnder(top: NodeData, steps: readonly RouteStep[]): Cell | undefined {
	let data = top;
	let unit: RouteStep | undefined;
	let cell: Cell | undefined;
	for (const step of steps) {
		cell = cellAt(data, step, unit);
		if (cell === undefined) return undefined;
		const held = cell.holder[cell.key];
		unit = isObject(held) ? undefined : step;
		if (isObject(held)) data = held as NodeData;
	}
	return cell;
}

function holdsAt(top: NodeData, steps: readonly RouteStep[], own: object): boolean {
	let data = top;
	let unit: RouteStep | undefined;
	for (const step of steps) {
		if (isSide(step.key) && !isBuilt(data)) return true;
		const cell = cellAt(data, step, unit);
		const held = cell?.holder[cell.key];
		if (isCoordinate(held)) return step !== steps.at(-1) || isSameData(held, own);
		if (held === undefined || held === null) return false;
		unit = isObject(held) ? undefined : step;
		if (isObject(held)) data = held as NodeData;
	}
	return isSameData(data, own);
}

const WITHOUT_ENGINE = new ObjectStorage();

export function objectsOf(handle: EngineHandle | undefined): ObjectStorage {
	return handle?.objects ?? WITHOUT_ENGINE;
}

export function startOf(handle: EngineHandle | undefined): ObjectRoot {
	return newStart(handle?.objects?.time ?? 0);
}

export function placeSlot(handle: EngineHandle | undefined, kind: string | number, slot: string, holder: ObjectLink, key: string, value: unknown): unknown {
	if (typeof value !== 'object' || value === null) return value;
	if (!Array.isArray(value)) return placeOne(handle, kind, slot, holder, key, -1, value);
	const items: unknown[] = [...value];
	for (let item = 0; item < items.length; item++) {
		const given = items[item];
		if (typeof given === 'object' && given !== null) items[item] = placeOne(handle, kind, slot, holder, key, item, given);
	}
	return items;
}

function placeOne(handle: EngineHandle | undefined, kind: string | number, slot: string, holder: ObjectLink | null, key: string, item: number, value: object): unknown {
	const node = value as Partial<Held> & { readonly [LEAF_TEXT]?: string };
	const own = node[HANDLE] === handle;
	if (!own && handle !== undefined) admitChild(handle.current, undefined, kind, slot, value);
	if (node[INPUT] === undefined) {
		const text = node[LEAF_TEXT];
		return text === undefined ? objectsOf(handle).givenData(value) : { $type: node.$type, $text: text, $_layout: undefined, [SOURCE]: Source.Factory };
	}
	return objectsOf(handle).place(node as Held, holder, key, item, own);
}

export function objectDispose(this: Held): void {
	this[HANDLE]?.objects?.release(this);
}
