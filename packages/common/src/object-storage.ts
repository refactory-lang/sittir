import type { AnyUntypedNode, ByteSpan, CommitScope, NodeCoordinate, UnitSidesWire } from '@semmetree/types';
import { closes, runWithin, type OpenScope } from './commit-scope.ts';
import { ListChange, type DraftPlace } from './draft-list.ts';
import { admitChild, pendingLeaves, type EngineHandle, type TreeEngineHandle } from './engine-scope.ts';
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
import { WordLiteral, isPlaced, notePlace, type LeafLiteral, type LeafPlace } from './leaf-literal.ts';
import {
	coordinateOf,
	copiedPosition,
	CopyTokens,
	isStorageKey,
	isUnitItem,
	itemRuns,
	keepName,
	mapSideEntries,
	mapUnitSides,
	namesIn,
	PLAIN_KINDS,
	realignedUnits,
	storedLayoutOf,
	toDetachedNodeData,
	treeHandleOf,
	type CarriedLayout,
	type HeldItems,
	type KnownOrigins,
	type NodeDataLayout
} from './node-data.ts';
import { ERROR_KIND_ID } from './error-kind.ts';
import { flanksLeft, lostFlanks } from './flanks.ts';
import { isWithin, OUTER_SIDES, spanOver, withoutEnds, type BaseRows, type FormerValue, type NotedRange, type OuterSide } from './base-slice.ts';
import { standingRuns } from './list-runs.ts';
import { baseCoordinate, isOneTree, rowsOf, standingRows, type NodeBase } from './node-base.ts';
import { ReplacementTable } from './replacement-table.ts';
import { isCoordinate, type TriviaSideName } from './read.ts';
import { memberIn } from './spelled.ts';
import { ObjectNode } from './stored-node.ts';
import { linked, readChild } from './stored-slot.ts';
import { isCopyToken, TREE, treeTokenOf } from './tree-token.ts';
import { mapTriviaEntries, TRIVIA_SIDES, type TriviaSides } from './trivia.ts';

export interface NodeData {
	$type: number;
	$_layout?: (NodeDataLayout & { readonly at?: unknown }) | undefined;
	[TREE]?: unknown;
	[slot: string]: unknown;
}

export interface SlotChange {
	readonly at: number;
	readonly key: string;
	readonly value: unknown;
	readonly ends?: () => readonly [first: DraftPlace | undefined, last: DraftPlace | undefined];
	readonly known?: () => KnownOrigins;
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

const GIVEN_BY_READ = [TREE, '$errors'] as const;

const LIST_CHOICES = ['_delimiter', '_separator'] as const;
const NOT_HELD = -1;
const MOVED_HERE = -2;
const SIDES_AFTER_SLOTS = 2 ** 20;
const FEWEST_SWEPT = 1024;
const BUILT_BY_FAILED_CALL = 'this node was built by a call that failed: build it again';
const UNROUTED_NODE = '$update: this node was reached by no route from the root of its tree, so nothing says what to change: read it from its root';
const NOT_KEPT = '$update: the tree this node was read from was collected, because nothing kept its root: keep the root as long as you edit through its children';

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;
const isBuilt = (value: object): value is NodeData => (value as NodeData)[TREE] == null;

const isStart = (link: ObjectLink): link is ObjectRoot => 'born' in link;

const isRouted = (value: object): boolean => isObjectNode(value) && value.$link != null;
const entryKey = (entry: object): unknown => treeHandleOf(entry) ?? dataOf(entry);
const heldEntries = (sides: readonly (TriviaSides<unknown> | null | undefined)[]): HeldEntries =>
	new Map(sides.flatMap((side) => TRIVIA_SIDES.flatMap((name) => side?.[name] ?? [])).filter(isObject).map((entry) => [entryKey(entry), entry]));

function ownData(node: object): NodeData {
	return toDetachedNodeData(node as AnyUntypedNode, PLAIN_KINDS) as unknown as NodeData;
}

function newStart(born: number, read = false): ObjectRoot {
	const start: ObjectRoot = { link: null, key: '', item: -1, root: undefined as unknown as ObjectRoot, owner: undefined, held: undefined, heldAt: NOT_HELD, born, read };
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

const itemsOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);

function coordinateIn(value: object, base: NodeCoordinate): NodeCoordinate | undefined {
	const at = coordinateOf(value) ?? (value as NodeData).$_layout?.base?.at;
	return at !== undefined && isOneTree(at, base) ? at : undefined;
}

interface StagedRows {
	readonly table: ReplacementTable<object>;
	readonly holder: object;
	readonly from: object;
}

export class ObjectStorage {
	readonly #handle: TreeEngineHandle | undefined;
	readonly #commits: CommitMark[] = [];
	readonly #made: ObjectRoot[] = [];
	readonly #moved: (ObjectRoot | undefined)[] = [];
	readonly #held: (ObjectRoot | undefined)[] = [];
	readonly #claims: Claim[] = [];
	readonly #notedLeaves: (LeafLiteral | undefined)[] = [];
	readonly #staged: StagedRows[] = [];
	readonly #slotKeys: (readonly string[] | undefined)[] = [];
	#table: ReplacementTable<object> | undefined;
	#notedLeafCount = 0;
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
		const notedLeaves = this.#notedLeafCount;
		const commented = pendingLeaves.length;
		const staged = this.#staged.length;
		if (this.#scopes === 0) this.time++;
		this.#scopes++;
		try {
			const built = build();
			const start = this.#movedCount > moved || this.#notedLeafCount > notedLeaves ? unplacedStartOf(built) : undefined;
			if (start !== undefined) this.keep(start, (built as unknown as Held)[INPUT]);
			if (publishes) {
				if (this.#notedLeafCount > notedLeaves) this.#settleNotedLeaves(notedLeaves, true);
				this.#publish(built, claims, moved);
			}
			if (this.#scopes === 1 && this.#staged.length > 0) for (const { table, holder, from } of this.#staged.splice(0)) table.settle(holder, from, holder);
			return built;
		} catch (error) {
			pendingLeaves.length = commented;
			for (const { table, holder } of this.#staged.splice(staged)) table.drop(holder);
			this.#claims.length = claims;
			this.#settleNotedLeaves(notedLeaves, false);
			this.#abandon(moved, standing);
			throw error;
		} finally {
			if (--this.#scopes === 0) this.#table = undefined;
		}
	}

	#publish(built: unknown, claims: number, moved: number): void {
		this.#settleClaims(built, claims);
		this.#settleMoved(moved);
		this.#registerMade(built);
		if (this.#scopes > 1) this.time++;
	}

	noteLeaf(leaf: LeafLiteral, holder: ObjectLink, key: string, item: number): void {
		notePlace(leaf, holder, key, item);
		this.#notedLeaves[this.#notedLeafCount++] = leaf;
	}

	#settleNotedLeaves(from: number, kept: boolean): void {
		for (let n = from; n < this.#notedLeafCount; n++) {
			if (!kept) notePlace(this.#notedLeaves[n]!, undefined, 0, -1);
			this.#notedLeaves[n] = undefined;
		}
		this.#notedLeafCount = from;
	}

	leafRoute({ holder, at, item }: LeafPlace): ObjectRoute {
		const link = holder as ObjectLink;
		refuseExpiredLink(link);
		const { top, steps } = pathOf(link);
		const data = heldDataOf(top);
		if (data === undefined) throw new Error(NOT_KEPT);
		return { start: top, steps: [...steps, ...(typeof at === 'object' ? at : [{ key: at as string, item }])], data };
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

	#abandon(moved: number, standing: ObjectRoot | undefined): void {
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

	get building(): boolean {
		return this.#scopes > 0;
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
		const start = newStart(this.time, true);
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

	unrouted(data: object): object {
		return isBuilt(data) ? this.#handle!.view(data, this.#handle, null) : data;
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
		const copy = this.#copied(data, open);
		for (let node = open.pop(); node !== undefined; node = open.pop()) this.#ownContent(node, open, tokens);
		return copy;
	}

	#copied(data: NodeData, open: NodeData[]): NodeData {
		const copy = { ...data };
		open.push(copy);
		return copy;
	}

	#ownContent(node: NodeData, open: NodeData[], tokens: CopyTokens): void {
		for (const key in node) if (isStorageKey(key)) node[key] = this.#ownValue(node[key], open, tokens);
		if (node.$_layout === undefined) return;
		const layout = mapLayout(node.$_layout, (entry) => this.#ownValue(entry, open, tokens));
		if (layout.base !== undefined) layout.base = this.#copiedBase(layout.base);
		node.$_layout = layout;
	}

	#ownValue(value: unknown, open: NodeData[], tokens: CopyTokens): unknown {
		if (!isObject(value)) return value;
		if (Array.isArray(value)) return value.map((item) => this.#ownValue(item, open, tokens));
		return isBuilt(value) ? this.#copied(value, open) : copiedPosition(value, tokens);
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
		const made = { ...from };
		const stored = storedLayoutOf(source);
		const layout = stored.flanks === undefined || changes.length === 0 ? stored : { ...stored, flanks: flanksLeft(stored.flanks, source, changes) };
		made.$type = kind;
		made.$_layout = undefined;
		if (!isBuilt(from)) for (const key of GIVEN_BY_READ) if (made[key] !== undefined) made[key] = undefined;
		if (changes.length > 0 && made.$verbatim !== undefined) made.$verbatim = undefined;
		if (survives) keepName(made, from);
		if (tokens !== undefined) for (const key in from) if (isStorageKey(key) && !changes.some((change) => change.key === key)) made[key] = this.#ownCopy(from[key], tokens);
		for (const { key, value } of changes) {
			const held = from[key];
			if (value instanceof ListChange) {
				const items = itemsOf(held);
				made[key] = value.assembled(items, (given, item) => this.#standingUnit(items[item], placeItem(handle, kind, key, start, key, item, given), tokens));
				continue;
			}
			if (typeof value === 'string' && typeof held === 'string' && memberIn(handle.querySlots[kind], key, held) === value) continue;
			if (isObject(value) && isObject(held) && isSameData(held, dataOf(value))) made[key] = keeps && !isRouted(value) ? held : this.#ownCopy(held, tokens);
			else {
				const placed = placeSlot(handle, kind, key, start, key, value);
				const items = itemsOf(held);
				made[key] = Array.isArray(placed) ? placed.map((item, at) => this.#standingUnit(items[at], item, tokens)) : this.#standingUnit(items[0], placed, tokens);
			}
		}
		if (options !== undefined) for (const [at, key] of LIST_CHOICES.entries()) if (options[at] !== undefined || key in made) made[key] = options[at];
		made.$_layout = this.#carriedLayout({ ...layout, base: this.#baseLeft(from, made, changes, stored, layout.flanks, survives) }, from, changes, tokens);
		const view = handle.view(made, handle, start, given) as Held;
		if (moves || (rewrites && isBuilt(from) && this.#placedHere(link))) this.#claims.push({ node: source, place: start, data: made, made: view, from: moves ? from : undefined });
		return view;
	}

	#standingUnit(held: unknown, placed: unknown, tokens: CopyTokens | undefined): unknown {
		if (typeof placed !== 'number' || !isObject(held) || !isCoordinate(held) || held.$type !== placed) return placed;
		return tokens === undefined ? held : this.#ownCopy(held, tokens);
	}

	#ownCopy(value: unknown, tokens = new CopyTokens()): unknown {
		if (Array.isArray(value)) return value.map((item) => (isObject(item) ? this.copyOf(item, tokens) : item));
		return isObject(value) ? this.copyOf(value, tokens) : value;
	}

	#slotKeysOf(kind: number): readonly string[] {
		return (this.#slotKeys[kind] ??= this.#handle?.querySlots[kind]?.map((row) => row[3]) ?? []);
	}

	#openTable(): ReplacementTable<object> {
		return (this.#table ??= (this.#updated === undefined ? undefined : heldDataOf(this.#updated)?.$_layout?.base?.table) ?? new ReplacementTable(new WeakMap()));
	}

	#baseWith(base: Pick<NodeBase, 'at' | 'slots'>, table: ReplacementTable<object>, rows: BaseRows): NodeBase {
		const holder = {};
		table.give(holder, rows);
		return { at: base.at, table, holder, slots: base.slots };
	}

	#copiedBase(base: NodeBase): NodeBase {
		return this.#baseWith(base, this.#openTable(), rowsOf(base).copy());
	}

	#stagedBase(base: NodeBase): NodeBase {
		const staged = this.#baseWith(base, base.table, rowsOf(base).staged());
		this.#staged.push({ table: base.table, holder: staged.holder, from: base.holder });
		return staged;
	}

	#baseOf(from: NodeData, stored: CarriedLayout, survives: boolean): NodeBase | undefined {
		const at = coordinateOf(from);
		if (at === undefined) {
			const base = from.$_layout?.base;
			return base === undefined ? undefined : survives ? this.#stagedBase(base) : this.#copiedBase(base);
		}
		if (stored.text !== undefined || from.$type === ERROR_KIND_ID) return undefined;
		return this.#baseWith({ at: baseCoordinate(at, from, stored.written), slots: this.#slotKeysOf(from.$type) }, this.#openTable(), standingRows(stored));
	}

	#baseLeft(from: NodeData, made: NodeData, changes: readonly SlotChange[], stored: CarriedLayout, flanks: number | undefined, survives: boolean): NodeBase | undefined {
		const base = this.#baseOf(from, stored, survives);
		if (base === undefined) return undefined;
		const { $span: slice } = base.at;
		const rows = rowsOf(base);
		const keeps = made.$type === from.$type && LIST_CHOICES.every((key) => made[key] === from[key] || base.slots.includes(key));
		const lost = lostFlanks(stored.flanks, flanks);
		const noted = lost.includes(true) ? { span: undefined } : undefined;
		if (!rows.whole && !(keeps && changes.every((change) => this.#noteSlot(rows, base, change, from[change.key], made[change.key], noted)))) rows.layAnew(slice);
		return noted === undefined || rows.whole ? base : { ...base, at: { ...base.at, $span: withoutEnds(slice, lost, noted) } };
	}

	#noteSlot(rows: BaseRows, base: NodeBase, { key, value: given, known }: SlotChange, was: unknown, is: unknown, noted: NotedRange | undefined): boolean {
		if (was === is) return true;
		const word = base.slots.indexOf(key) + 1;
		if (!Array.isArray(was) && !Array.isArray(is)) return this.#noteItem(rows, base, word, 0, was, is, noted);
		const [stood, stands] = [itemsOf(was), itemsOf(is)];
		const runs = standingRuns(itemRuns(given instanceof ListChange ? given : itemsOf(given), this.#itemsIn(stood, base), known), stood.length, stands.length);
		for (const run of runs) {
			if (run.untouched && !run.others) continue;
			for (let n = 0; n < run.length; n++) {
				const [was, is] = [stood[run.from + n], stands[run.item + n]];
				if (run.others && isUnitItem(is)) return false;
				if (!run.untouched && !this.#noteItem(rows, base, word, run.from + n, was, is, noted, true)) return false;
			}
		}
		return rows.noteItems(word, stood.length, stands.length, runs, (item) => this.#formerItem(stood[item], undefined, base), noted);
	}

	#itemsIn(stood: readonly unknown[], { at: slice }: NodeBase): HeldItems<unknown> {
		const { own, source } = namesIn(undefined);
		const nameOf = (item: unknown): unknown => (isObject(item) ? coordinateIn(item, slice)?.$treeHandle : undefined) ?? own.held(item);
		return { length: stood.length, at: (item) => stood[item], isAt: (item, at) => nameOf(item) === nameOf(stood[at]), names: { own: { given: nameOf, held: nameOf }, source } };
	}

	#noteItem(rows: BaseRows, base: NodeBase, word: number, item: number, was: unknown, is: unknown, noted: NotedRange | undefined, inList = false): boolean {
		if (was === is) return true;
		if (is === undefined || is === null) return false;
		const former = this.#formerItem(was, is, base);
		return former !== undefined && rows.noteValue(word, item, former, { leaf: false, kind: isObject(is) ? (is as NodeData).$type : undefined, over: isObject(is) ? this.#overBoth(was, is, base) ?? coordinateIn(is, base.at)?.$span : undefined }, base.at.$span, noted, inList);
	}

	#overBoth(was: unknown, is: unknown, { at: slice }: NodeBase): ByteSpan | undefined {
		if (!isObject(was) || !isObject(is)) return undefined;
		const [stood, stands] = [coordinateIn(was, slice), coordinateIn(is, slice)];
		return stood !== undefined && stands?.$treeHandle === stood.$treeHandle && (isWithin(stood.$span, stands.$span) || isWithin(stands.$span, stood.$span)) ? spanOver(stood.$span, stands.$span) : undefined;
	}

	#formerItem(was: unknown, is: unknown, base: NodeBase): FormerValue | undefined {
		if (!isObject(was)) return undefined;
		const stood = coordinateIn(was, base.at);
		const own = this.#overBoth(was, is, base);
		const layout = own === undefined ? storedLayoutOf(was) : undefined;
		return {
			leaf: false,
			kind: (was as NodeData).$type,
			over: own ?? (stood === undefined ? undefined : spanOver(layout?.written, stood.$span)),
			own: () => stood?.$span,
			stood: () => undefined,
			sides: () => {
				if (stood === undefined) return undefined;
				const stored = layout ?? storedLayoutOf(was) ?? {};
				return stored.base === undefined ? standingRows(stored) : rowsOf(stored.base);
			}
		};
	}

	#carriedLayout({ trivia, units, slots, flanks, trailing, text, base }: CarriedLayout & Pick<NodeDataLayout, 'base'>, from: NodeData, changes: readonly SlotChange[], tokens: CopyTokens | undefined): NodeData['$_layout'] {
		const own = tokens === undefined ? (entry: unknown): unknown => entry : (entry: unknown): unknown => this.#ownCopy(entry, tokens);
		const carried: NodeDataLayout = {};
		if (trivia != null) carried.trivia = mapSideEntries(trivia as TriviaSides<unknown>, own);
		if (units !== undefined && units.length > 0) {
			const moved = realignedUnits(units as readonly UnitSidesWire[], from, Object.fromEntries(changes.map(({ key, value }) => [key, value])));
			if (moved.length > 0) carried.units = mapUnitSides(moved, own);
		}
		if (slots !== undefined && slots.length > 0) carried.slots = slots;
		if (flanks !== undefined) carried.flanks = flanks;
		if (trailing !== undefined) carried.trailing = trailing;
		if (text !== undefined && changes.length === 0) carried.text = text;
		if (base !== undefined) carried.base = { ...base, at: own(base.at) as NodeCoordinate };
		return Object.keys(carried).length === 0 ? undefined : carried;
	}

	keepSides(holder: object, key: string, item: number, sides: readonly OuterSide[]): void {
		const base = (holder as Held)[INPUT].$_layout?.base;
		if (base !== undefined) rowsOf(base).keepSides(base.slots.indexOf(key) + 1, item, sides);
	}

	writeSides(node: Held, trivia: TriviaSides<unknown>): void {
		this.#writing(node, (holder, stays) => {
			const data = node[INPUT];
			const own = data.$_layout?.trivia as TriviaSides<unknown> | undefined;
			const written = mapTriviaEntries(trivia, (entries, side) => this.#entriesAt(holder, side, entries, heldEntries([{ [side]: own?.[side] }]), stays));
			const layout: NodeDataLayout = { ...data.$_layout, trivia: { ...own, ...written } };
			if (written.inner !== undefined) delete layout.flanks;
			replaceIn(layout, (rows, slice) => {
				if (written.inner !== undefined) rows.layAnew(slice);
				for (const side of OUTER_SIDES) if (written[side] !== undefined) rows.replaceOwnSide(side, slice);
			});
			data.$_layout = layout;
		});
	}

	writePlacedSides(place: LeafPlace, sides: TriviaSides<unknown>): void {
		const { data, steps } = this.leafRoute(place);
		let held: unknown = data;
		for (const step of steps) {
			const cell = cellAt(held as NodeData, step, undefined)!;
			held = (cell.holder as Readonly<Record<PropertyKey, unknown>>)[cell.key];
		}
		const { holder, at, item } = place;
		this.writeSides(this.#handle!.view(held as NodeData, this.#handle, linked(holder as ObjectLink, at as string, item)) as Held, sides);
	}

	writeWordSides(place: LeafPlace, sides: TriviaSides<unknown>): void {
		const { data, steps } = this.leafRoute(place);
		let held: unknown = data;
		for (const step of steps.slice(0, -1)) {
			const cell = cellAt(held as NodeData, step, undefined)!;
			held = (cell.holder as Readonly<Record<PropertyKey, unknown>>)[cell.key];
		}
		const { holder, at, item } = place;
		const node = this.#handle!.view(held as NodeData, this.#handle, holder as ObjectLink) as Held;
		const units = (node[INPUT].$_layout?.units ?? []) as readonly UnitSidesWire[];
		this.writeUnitSides(node, [...units, { slot: at as string, item: Math.max(item, 0), ...sides } as UnitSidesWire]);
	}

	writeUnitSides(node: Held, units: readonly UnitSidesWire[]): void {
		this.#writing(node, (holder, stays) => {
			const data = node[INPUT];
			const held = heldEntries((data.$_layout?.units ?? []) as readonly TriviaSides<unknown>[]);
			const written = units.map((unit) => ({ ...unit, ...mapTriviaEntries(unit as TriviaSides<unknown>, (entries, side) => this.#entriesAt(holder === null ? null : linked(holder, unit.slot, unit.item), side, entries, held, stays)) }));
			const layout: NodeDataLayout = { ...data.$_layout, units: written };
			if (!isSameUnits((data.$_layout?.units ?? []) as readonly UnitEntries[], written)) replaceIn(layout, (rows, slice) => rows.layAnew(slice));
			data.$_layout = layout;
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
		if (isBuilt(placed)) return !isRouted(entry) && placed === dataOf(entry) ? this.copyOf(placed) : placed;
		return (placed as NodeData).$type === ERROR_KIND_ID ? placed : ownData(entry);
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
			Object.assign(data, from);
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

	refreshRoot(root: object): void {
		this.#refresh(root as Writable<Held>);
	}

	#refresh(view: Writable<Held>): void {
		const fresh = this.#handle!.view(view[INPUT], this.#handle, view.$link ?? null) as Held;
		takeMembers(view, fresh);
		if (view.$cache !== fresh.$cache) view.$cache = fresh.$cache;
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
			mapLayout(from.$_layout ?? {}, (entry) => (shared.add(entry), entry));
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
		if (!isStart(own) || own.link === null) return false;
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

function replaceIn({ base }: NodeDataLayout, replace: (rows: BaseRows, slice: ByteSpan) => void): void {
	if (base !== undefined) replace(rowsOf(base), base.at.$span);
}

type UnitEntries = TriviaSides<unknown> & Pick<UnitSidesWire, 'slot' | 'item'>;

function isSameUnits(stood: readonly UnitEntries[], stands: readonly UnitEntries[]): boolean {
	const entriesOf = (units: readonly UnitEntries[]): readonly unknown[] => units.flatMap((unit) => TRIVIA_SIDES.flatMap((side) => (unit[side] ?? []).flatMap((entry) => [unit.slot, unit.item, side, entry])));
	return isSameEntry(entriesOf(stood), entriesOf(stands));
}

function isSameEntry(one: unknown, other: unknown): boolean {
	if (one === other) return true;
	if (Array.isArray(one)) return Array.isArray(other) && one.length === other.length && one.every((item, n) => isSameEntry(item, other[n]));
	if (!isObject(one) || !isObject(other)) return false;
	const [at, own] = [coordinateOf(one), coordinateOf(other)];
	if (at !== undefined && own !== undefined) return at.$treeHandle === own.$treeHandle;
	const [held, holds] = [one, other].map((entry) => (isCoordinate(entry) ? readChild(entry) : entry)) as [NodeData, NodeData];
	return held.$type === holds.$type && held.$text === holds.$text && [...new Set([...Object.keys(held), ...Object.keys(holds)])].filter(isStorageKey).every((key) => isSameEntry(held[key], holds[key]));
}

function mapLayout(layout: NodeDataLayout, each: (entry: unknown) => unknown): NodeDataLayout {
	const { trivia, units, base } = layout;
	return { ...layout, ...(base !== undefined && { base: { ...base, at: each(base.at) as NodeCoordinate } }), ...(trivia != null && { trivia: mapSideEntries(trivia as TriviaSides<unknown>, each) }), ...(units !== undefined && { units: mapUnitSides(units, each) }) };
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
	for (let item = 0; item < items.length; item++) items[item] = placeItem(handle, kind, slot, holder, key, item, items[item]);
	return items;
}

function placeItem(handle: EngineHandle | undefined, kind: string | number, slot: string, holder: ObjectLink, key: string, item: number, given: unknown): unknown {
	return typeof given === 'object' && given !== null ? placeOne(handle, kind, slot, holder, key, item, given) : given;
}

function placeOne(handle: EngineHandle | undefined, kind: string | number, slot: string, holder: ObjectLink | null, key: string, item: number, value: object): unknown {
	const node = value as Partial<Held> & { readonly [LEAF_TEXT]?: string };
	const own = node[HANDLE] === handle;
	if (!own && handle !== undefined) admitChild(handle.current, undefined, kind, slot, value);
	if (node[INPUT] === undefined) {
		const text = node[LEAF_TEXT];
		if (text !== undefined && own && holder !== null && !isPlaced(value as LeafLiteral)) objectsOf(handle).noteLeaf(value as LeafLiteral, holder, key, item);
		if (value instanceof WordLiteral) return node.$type;
		return text === undefined ? objectsOf(handle).givenData(value) : { $type: node.$type, $text: text, $_layout: undefined };
	}
	return objectsOf(handle).place(node as Held, holder, key, item, own);
}

export function objectDispose(this: Held): void {
	this[HANDLE]?.objects?.release(this);
}
