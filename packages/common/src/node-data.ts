import type { AnyUntypedNode, ByteSpan, ErrorRegion, NodeLayout, NodeTrivia, NodeCoordinate, TriviaEntry, UnitSidesWire } from '@semmetree/types';
import { ERROR_KIND_ID } from './error-kind.ts';
import { packedSite, type CellSite, type NodeIdFormat } from './record-cell.ts';
import { rowsWire, type NodeBase, type NodeBaseWire } from './node-base.ts';
import { decodeIndex, isCoordinate, type NodeLayoutWire, type ReadIdentity, type TreeHandle, type TriviaSideName } from './read.ts';
import { assertHoldsTree, copyTreeToken, holdsTree, holdTreeOn, nodeNameOf, releaseTreeOn, treeOf, treeStandsAsRead, treeTokenOf, type TreeToken } from './tree-token.ts';
import { forEachTriviaList, mapTriviaEntries, TRIVIA_SIDES, type TriviaSides } from './trivia.ts';
import { arenaRefOf, handleArenaOf, refuseReleasedLeaf, siteOf, type ArenaRef } from './built-ref.ts';
import { refuseOtherEngine, type Arena, type SideOwners } from './built-arena.ts';
import { dataOf, HANDLE_FIELDS, hasHolder, isLeafHandle, isRecordPosition, LINK, RELEASE_COUNT, resolveRoot, type LeafHandle, type RecordHandle, type Routed, type RoutedCoordinate } from './handle.ts';
import { DATA_READ } from './data-read.ts';
import { hydrateStored, ownerOf } from './engine-scope.ts';
import { routeReadOf, storedSlotValues } from './record-view.ts';
import { readStored } from './spelled.ts';
import { addRun, type ItemRun } from './list-runs.ts';
import { ListChange, type KeptRun } from './draft-list.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** The coordinate a read node came from (`$_layout.at`), or the node itself when it is a coordinate. */
export function coordinateOf(node: object): NodeCoordinate | undefined {
	const data = dataOf(node);
	if (isCoordinate(data)) return data;
	const at = (data as StoredLayout).$_layout?.at;
	return at !== undefined && isCoordinate(at) ? at : undefined;
}

interface StoredLayout {
	$_layout?: (NodeLayout & NodeDataLayout) | undefined;
}

const layoutIn = (node: object): StoredLayout['$_layout'] => (dataOf(node) as StoredLayout).$_layout;

function setLayoutIn(node: object, part: NodeLayout & NodeDataLayout): void {
	const data = dataOf(node) as StoredLayout;
	data.$_layout = { ...data.$_layout, ...part };
}

/**
 * The byte range of a parsed node in the source its tree was read from, or `undefined` for a node that was built. Internal: a node's position is not part of the public node surface, and the range belongs to the version of the tree the node was read from, so it says nothing about the node after an edit.
 */
export function spanOf(node: object): ByteSpan | undefined {
	const span = treeStandsAsRead(node) ? coordinateOf(node)?.$span : undefined;
	return span === undefined ? undefined : { start: span.start, end: span.end };
}

/**
 * A node's source text: its `$text` when it holds one, else the text its coordinate spans in `tree` (its own tree by default), read by the tree's native text call. `undefined` for a node with neither, a built or edited compound: rendered text is not source text.
 */
export function sourceTextOf(node: object, tree: TreeHandle | undefined = treeOf(node)): string | undefined {
	const own = nodeText(node);
	if (own !== undefined) return own;
	const at = coordinateOf(node);
	if (at === undefined || tree === undefined) return undefined;
	const span = { start: at.$span.start, end: at.$span.end };
	const named = (at as { readonly $node?: number }).$node;
	return named !== undefined && tree.arena !== undefined ? tree.arena.readText(named, span, tree.arena.readOfView(node)!) : tree.text?.(span);
}

export function mapSideEntries<S extends TriviaSides<unknown>>(sides: S, each: (entry: unknown) => unknown): S {
	return mapTriviaEntries(sides, (entries) => entries.map(each)) as S;
}

export function mapUnitSides(units: readonly unknown[], each: (entry: unknown) => unknown): unknown[] {
	return units.map((unit) => ({ ...(unit as object), ...mapSideEntries(unit as TriviaSides<unknown>, each) }));
}

function withoutBase(layout: NodeDataLayout | undefined): NodeDataLayout | undefined {
	if (layout?.base === undefined) return layout;
	const { base: _, ...rest } = layout;
	return rest;
}

function entryData(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(entryData);
	if (!isRecord(value) || isCoordinate(value)) return value;
	const out: Record<string, unknown> = {};
	for (const key of Object.keys(value)) out[key] = key === '$text' ? nodeText(value) : key === '$_layout' ? withoutBase(value[key] as NodeDataLayout | undefined) : isStorageKey(key) ? entryData(value[key]) : value[key];
	return out;
}

/**
 * A leaf's text, from either form `nodeText` reads, for a value that must have one.
 *
 * @throws When the value holds no text.
 */
export function textOf(value: object): string {
	const text = nodeText(value);
	if (text === undefined) throw new Error('a leaf holds no text');
	return text;
}

/**
 * Whether a value has a text member, a node's `$text()` or the string `$text` of native node data, decided without calling the method.
 */
export function hasNodeText(value: object): boolean {
	const text: unknown = (value as { readonly $text?: unknown }).$text;
	return typeof text === 'string' || typeof text === 'function';
}

/**
 * The text a leaf holds: a node's `$text()`, or the `$text` of native node data, which carries it as a string. `undefined` for a value with neither.
 */
export function nodeText(value: unknown): string | undefined {
	if (value === null || typeof value !== 'object') return undefined;
	const text: unknown = (value as { readonly $text?: unknown }).$text;
	const read = typeof text === 'function' ? (text as (this: object) => unknown).call(value) : text;
	return typeof read === 'string' ? read : undefined;
}

export function slotOf(child: unknown, accessor: string): unknown {
	const held = (child as Readonly<Record<string, unknown>>)[accessor];
	return typeof held === 'function' ? (held as (this: unknown) => unknown).call(child) : held;
}

/** The ERROR and MISSING regions of the parse a read node came from: its tree's, or, where its parse kept no tree, its arena's for that parse. `undefined` for a node no parse produced. */
export function parseErrorsOf(node: object): readonly ErrorRegion[] | undefined {
	const tree = treeOf(node);
	const at = coordinateOf(node);
	if (tree?.arena === undefined || at === undefined || !('$node' in at)) return tree?.errors;
	return tree.arena.errorsOf(tree.arena.readOfView(node)) as readonly ErrorRegion[];
}

export function sideOwnersOf(node: object): SideOwners | undefined {
	const tree = treeOf(node);
	if (tree === undefined || !treeStandsAsRead(node)) return undefined;
	if (tree.arena === undefined) return tree.sideOwners?.();
	const at = coordinateOf(node);
	return at === undefined || !('$node' in at) ? undefined : tree.arena.sideOwnersOf(tree.arena.readOfView(node));
}

/** The trivia a node owns: its layout's, read or written. */
export function triviaOf(node: object): NodeLayout['trivia'] {
	return layoutIn(node)?.trivia;
}

export function setTriviaOf(node: object, trivia: NodeTrivia | undefined): void {
	setLayoutIn(node, { trivia });
}

/**
 * Give every parsed object under `value` the tree's token, through slots and
 * trivia. A coordinate is a number, which keeps nothing alive: a leaf is
 * plain data, and once a built node is all that holds it, nothing else of
 * its tree is reachable. Every object needs the token because any of them
 * can cross as a coordinate on its own.
 */
export function holdTree(value: unknown, token: TreeToken): void {
	forEachParsedObject(value, (node) => holdTreeOn(node, token));
}

declare const readOutput: unique symbol;

export type ReadOutput = object & { readonly [readOutput]: true };

export function asReadOutput<T extends object>(value: T): T & ReadOutput {
	return value as T & ReadOutput;
}

/** `holdTree` for what a read returned. */
export function holdParsedTree(value: ReadOutput, token: TreeToken): void {
	forEachReadObject(value, (node) => holdTreeOn(node, token));
}

export function holdParsedCoordinate(coordinate: NodeCoordinate, token: TreeToken): void {
	if (typeof coordinate.$type === 'number') holdTreeOn(coordinate, token);
}

export class CopyTokens {
	#from: TreeToken | undefined;
	#copy: TreeToken | undefined;
	#others: Map<TreeToken, TreeToken> | undefined;

	of(token: TreeToken): TreeToken {
		if (token === this.#from) return this.#copy!;
		if (this.#from === undefined) {
			this.#from = token;
			return (this.#copy = copyTreeToken(token));
		}
		const others = (this.#others ??= new Map());
		const known = others.get(token);
		if (known !== undefined) return known;
		const copy = copyTreeToken(token);
		others.set(token, copy);
		return copy;
	}
}

export function copiedPosition(data: object, tokens = new CopyTokens()): object {
	const at = coordinateOf(data);
	const token = at?.$treeHandle === undefined ? undefined : treeTokenOf(data);
	if (token === undefined) return data;
	const copy = isCoordinate(data) ? { ...at } : holdsSlots(data) ? { ...at, [DATA_READ]: { owner: data, data } } : { ...data };
	holdTreeOn(copy, tokens.of(token));
	return copy;
}

export function enterPath(path: Set<object>, value: object): void {
	if (path.has(value)) throw new TypeError('a node tree holds itself: a value is its own descendant');
	path.add(value);
}

export class Leave {
	constructor(readonly value: object) {}
}

function forEachParsedObject(value: unknown, visit: (node: Record<string, unknown>) => void): void {
	const work: unknown[] = [value];
	const path = new Set<object>();
	while (work.length > 0) {
		const next = work.pop();
		if (next instanceof Leave) {
			path.delete(next.value);
			continue;
		}
		if (Array.isArray(next)) {
			enterPath(path, next);
			work.push(new Leave(next));
			for (const entry of next) work.push(entry);
			continue;
		}
		if (!isRecord(next)) continue;
		enterPath(path, next);
		work.push(new Leave(next));
		if (typeof next.$type === 'number') visit(next);
		pushHeld(work, next);
	}
}

function forEachReadObject(value: ReadOutput, visit: (node: Record<string, unknown>) => void): void {
	const work: unknown[] = [value];
	while (work.length > 0) {
		const next = work.pop();
		if (Array.isArray(next)) {
			for (const entry of next) work.push(entry);
			continue;
		}
		if (!isRecord(next)) continue;
		if (typeof next.$type === 'number') visit(next);
		pushHeld(work, next);
	}
}

function pushHeld(work: unknown[], node: Record<string, unknown>): void {
	for (const key in node) {
		if (isStorageKey(key)) work.push(node[key]);
	}
	const trivia = triviaOf(node);
	if (trivia != null) forEachTriviaList(trivia as TriviaSides<unknown>, (entries) => work.push(entries));
}

/** The handle a read node or a coordinate names itself by: its tree and its descendant index. */
export function treeHandleOf(node: object): number | undefined {
	return coordinateOf(node)?.$treeHandle;
}

/** The descendant index a read node or a coordinate names itself by, in its tree. */
export function indexOf(node: object): number | undefined {
	const at = coordinateOf(node);
	if (at === undefined) return undefined;
	const arena = treeOf(node)?.arena;
	refuseReleasedCoordinate(node, at, arena);
	return coordinateIndex(at, arena?.format.nodeId);
}

export function refuseReleasedCoordinate(node: object, at: NodeCoordinate, arena: Arena | undefined = treeOf(node)?.arena): void {
	if (arena === undefined) return;
	const holder = (at as { readonly $node?: number }).$node;
	const allocation = (dataOf(node) as { readonly $allocation?: LeafHandle['$allocation'] }).$allocation;
	const leafMemo = at as { [RELEASE_COUNT]?: number };
	if (holder !== undefined && allocation !== undefined) arena.refuseReleasedView((node as Routed).$link ?? (at as RoutedCoordinate)[LINK], holder, allocation, (node as Partial<RecordHandle>).$cache ?? (leafMemo[RELEASE_COUNT] === undefined ? undefined : leafMemo));
}

export function keyName(key: number, format: NodeIdFormat): { readonly node: number; readonly site: number } {
	const sites = 2 ** (format.itemBits + format.wordBits);
	return key >= 0 ? { node: key, site: 0 } : { node: Math.floor(-key / sites), site: -key % sites };
}

function nodeKey(node: number, site: number, format: NodeIdFormat): number {
	if (site === 0) return node;
	if (node >= 2 ** format.holderBits) throw new Error(`the record at ${node} is past the ${2 ** format.holderBits} addresses a node's key holds`);
	return -(node * 2 ** (format.itemBits + format.wordBits) + site);
}

export function coordinateIndex(at: NodeCoordinate, format: NodeIdFormat | undefined): number {
	const { $node, $site } = at as { readonly $node?: number; readonly $site?: CellSite };
	if ($node === undefined) return decodeIndex(at.$treeHandle);
	if ($site === undefined) return $node;
	if (format === undefined) throw new Error(`the node at item ${$site[1]} of record ${$node} is named in arena storage, and no arena reads it`);
	return nodeKey($node, packedSite($site, format), format);
}

/** Whether `key` names one of a node's slots (`_<name>`). */
export function isSlotKey(key: string): boolean {
	return key.charCodeAt(0) === 95;
}

/** Whether `key` names storage on a node: a slot (`_<name>`). */
export function isStorageKey(key: string): boolean {
	return isSlotKey(key);
}

const MEMBER_KEYS: ReadonlySet<string> = new Set(['$with', '$withEdits', '$update', '$trivia', '$engine', '$render', '$has']);

/**
 * Whether `key` carries node data across the boundary: a storage key, or a `$` metadata key that
 * is neither one of the node's members nor a field of a handle's position. A reader, a list index,
 * `length` and a list option are members, so none of them is data.
 */
export function isDataKey(key: string): boolean {
	return isStorageKey(key) || (key.charCodeAt(0) === 36 && !MEMBER_KEYS.has(key) && !HANDLE_FIELDS.has(key));
}

/** Whether `node` holds storage: a slot. A text leaf and a token hold none. */
export function holdsSlots(node: object): boolean {
	for (const key in dataOf(node)) if (isSlotKey(key)) return true;
	return false;
}

/** A coordinate as node data: its four fields, holding no tree. */
function plainCoordinate(coordinate: { readonly $treeHandle: number; readonly $end: number; readonly $span: { readonly start: number; readonly end: number }; readonly $type?: number }): Record<string, unknown> {
	return { $treeHandle: coordinate.$treeHandle, $end: coordinate.$end, $span: { start: coordinate.$span.start, end: coordinate.$span.end }, $type: coordinate.$type };
}

/** `layout` without its coordinate; `undefined` when nothing else is left. */
function withoutAt(layout: NodeLayout | undefined): NodeLayout | undefined {
	if (layout === undefined) return undefined;
	const { at: _at, ...rest } = layout;
	return Object.keys(rest).length === 0 ? undefined : rest;
}

/**
 * Detach the fact an edit invalidates: the coordinate into the source this
 * node was read from. A `$with` setter spreads the node it edits, so without
 * this the new node would still fold to the pre-edit bytes. Recorded here,
 * at the edit, because an emptied node and a node that parsed childless have
 * the same shape afterwards and only the first is dirty.
 *
 * The rest-spread copies the tree token with the other members, so the token
 * is removed from the copy: a rebuilt node names no tree.
 */
export function markEdited<T extends object>(data: T): T {
	const { $_layout, ...rest } = data as T & { readonly $_layout?: NodeLayout };
	const layout = withoutAt($_layout);
	const out = (layout === undefined ? rest : { ...rest, $_layout: layout }) as T;
	releaseTreeOn(out);
	return out;
}

export const ENTRY_HOLDS_NO_SIDES = 'an ERROR read as a side entry holds no sides: a side entry never holds sides of its own';

export function refuseErrorEntry(node: object): void {
	const { $type, $link } = node as { readonly $type?: unknown; readonly $link?: object | null };
	if ($type === ERROR_KIND_ID && ($link == null ? coordinateOf(node) === undefined : hasHolder(node))) throw new Error(ENTRY_HOLDS_NO_SIDES);
}

/** A tree whose trivia table answers for a node: the tree and the node's index in it. */
interface TableAt {
	readonly tree: TreeHandle & Required<Pick<TreeHandle, 'triviaSide'>>;
	readonly index: number;
}

const holdsSides = (tree: TreeHandle | undefined): tree is TableAt['tree'] => tree?.triviaSide !== undefined;

function tableAt(node: object, built: ArenaRef | undefined): TableAt | undefined {
	if (built !== undefined) return built.at === undefined ? undefined : { tree: built.arena.tree, index: built.at };
	const tree = treeOf(node);
	const index = indexOf(node);
	return holdsSides(tree) && index !== undefined ? { tree, index } : undefined;
}

/**
 * The sides of a node's unit children, by slot and item (`NodeLayout.units`): a built record's
 * store's, else the ones it holds, else its tree's for a parsed node; `undefined` when none answers.
 */
export function unitSidesOf(node: object, built?: ArenaRef): readonly UnitSidesWire[] | undefined {
	return unitSidesIn(node, built).units;
}

interface UnitSides {
	readonly units: readonly UnitSidesWire[] | undefined;
	readonly tree: TreeHandle | undefined;
}

function unitSidesIn(node: object, built: ArenaRef | undefined = arenaRefOf(node)): UnitSides {
	if (built !== undefined) {
		const { tree } = built.arena;
		return { units: built.at === undefined ? undefined : tree.unitSides(built.at, node), tree };
	}
	const held = heldUnitSides(node);
	if (held !== undefined) return { units: held, tree: undefined };
	const tree = treeOf(node);
	const index = indexOf(node);
	return { units: index === undefined ? undefined : tree?.unitSides?.(index, node), tree };
}

export function unitSideEntries(node: object, slot: string, item: number, side: TriviaSideName): SideEntries {
	const { units, tree } = unitSidesIn(node);
	const unit = units?.find((held) => held.slot === slot && held.item === item);
	return { entries: (unit?.[side] ?? []) as readonly TriviaEntry[], tree };
}

/**
 * The stored layout of a node's list slots (`NodeLayout.slots`), which applies to every gap of the
 * slot, kept or inserted: the ones it holds, else its tree's for a parsed node; `undefined` when
 * none answers.
 */
export function slotsOf(node: object): readonly unknown[] | undefined {
	const held = layoutIn(node)?.slots;
	if (held !== undefined) return held;
	const tree = treeOf(node);
	const index = indexOf(node);
	return index === undefined ? undefined : tree?.slotLayouts?.(index, tree.arena?.readOfView(node));
}

export function layoutOf(node: object): CarriedLayout {
	const index = indexOf(node);
	const read = index === undefined ? undefined : treeOf(node)?.nodeLayout?.(index);
	if (read !== undefined) return read as CarriedLayout;
	const [slots, trivia, units] = [slotsOf(node), sidesOf(node), unitSidesOf(node)];
	return {
		...(slots !== undefined && slots.length > 0 && { slots }),
		...(trivia !== undefined && { trivia }),
		...(units !== undefined && units.length > 0 && { units })
	};
}

/**
 * The separator a list writes between its items, as a grammar id: its tree's for a parsed list
 * (its slot's stored one, else the one the read-time options render), else the one its own slot
 * stores, which an edit carries; `undefined` when none answers.
 */
export function slotSeparatorOf(node: object): number | undefined {
	const tree = treeOf(node);
	const index = indexOf(node);
	if (tree?.slotSeparator !== undefined && index !== undefined) return tree.slotSeparator(index, tree.arena?.readOfView(node));
	const arena = arenaRefOf(node);
	return arena?.at === undefined ? storedSeparator(layoutIn(node)?.slots) : arena.arena.storedSeparatorAt(arena.at);
}

function storedSeparator(slots: readonly unknown[] | undefined): number | undefined {
	return (slots as readonly { readonly separator?: number }[] | undefined)?.find(({ separator }) => separator !== undefined)?.separator;
}

function heldUnitSides(node: object): readonly UnitSidesWire[] | undefined {
	return layoutIn(node)?.units as readonly UnitSidesWire[] | undefined;
}

export function setUnitSides(node: object, units: readonly UnitSidesWire[]): void {
	setLayoutIn(node, { units });
}

export function joinedUnits(units: Iterable<UnitSidesWire>): UnitSidesWire[] {
	const joined = new Map<string, UnitSidesWire>();
	for (const unit of units) {
		const at = `${unit.slot} ${unit.item}`;
		joined.set(at, { ...joined.get(at), ...unit });
	}
	return [...joined.values()];
}

export type KnownOrigins = readonly (number | null | undefined)[];

export function realignedUnits(units: readonly UnitSidesWire[], before: object, given: Readonly<Record<string, unknown>>, known?: ReadonlyMap<string, KnownOrigins>): UnitSidesWire[] {
	const moved = new Map<string, ReadonlyMap<number, number>>();
	const itemsBefore = slotItemsOf(before);
	const names = namesIn(arenaOf(before));
	const carried: UnitSidesWire[] = [];
	for (const unit of units) {
		if (!(unit.slot in given)) {
			carried.push(unit);
			continue;
		}
		let places = moved.get(unit.slot);
		if (places === undefined) {
			places = unitPlaces(itemsOf(given[unit.slot]), itemsBefore(unit.slot), names, known?.get(unit.slot));
			moved.set(unit.slot, places);
		}
		const item = places.get(unit.item);
		if (item !== undefined) carried.push({ ...unit, item });
	}
	return carried;
}

function slotItemsOf(holder: object): (slot: string) => readonly unknown[] {
	const items = new Map(storedSlotValues(holder).map(([slot, value]) => [slot, itemsOf(value)]));
	return (slot) => items.get(slot) ?? [];
}

function itemsOf(value: unknown): readonly unknown[] {
	if (value === undefined) return [];
	if (Array.isArray(value)) return value;
	const list = isRecord(value) && typeof value.$type !== 'number' && Symbol.iterator in value;
	return list ? [...(value as Iterable<unknown>)] : [value];
}

export function isUnitItem(item: unknown): item is number | true {
	return typeof item === 'number' || item === true;
}

interface EditName {
	readonly name: unknown;
	readonly record?: number;
	readonly allocation?: number | undefined;
}

const editNames = new WeakMap<object, EditName>();
const builtNames = new WeakMap<object, object>();

export function nameEdit(made: object, source: object): void {
	const known = hasHolder(source) ? undefined : editNames.get(source);
	editNames.set(made, known ?? nameOfSource(source));
}

export function keepName(made: object, from: object): void {
	const name = builtNames.get(from);
	if (name !== undefined) builtNames.set(made, name);
}

function nameOfSource(source: object): EditName {
	const arena = arenaOf(source);
	const cell = arena === undefined ? undefined : cellOf(source, arena);
	if (cell !== undefined) return { name: cellNameOf(...cell), record: cell[0], allocation: arena!.allocationAt(cell[0]) };
	const identity = nodeIdentity(source, arena);
	if (typeof identity !== 'object' || identity === null) return { name: identity };
	let name = builtNames.get(identity);
	if (name === undefined) builtNames.set(identity, (name = {}));
	return { name };
}

function editNameOf(item: unknown, arena: Arena | undefined): unknown {
	const edit = isRecord(item) ? editNames.get(item) : undefined;
	return edit === undefined || (edit.record !== undefined && arena?.allocationAt(edit.record) !== edit.allocation) ? undefined : edit.name;
}

export const arenaOf = (node: object): Arena | undefined => handleArenaOf(node) ?? treeOf(node)?.arena;

export function nodeIdentity(item: unknown, arena: Arena | undefined): unknown {
	if (isUnitItem(item)) return item;
	if (!isRecord(item)) return undefined;
	const handle = coordinateOf(item)?.$treeHandle;
	if (handle !== undefined) return nodeNameOf(treeTokenOf(item), handle);
	const cell = arena === undefined ? undefined : cellOf(item, arena);
	return cell === undefined ? dataOf(item) : cellNameOf(...cell);
}

type CellOf = readonly [record: number, site?: CellSite];

function cellOf(item: object, arena: Arena): CellOf | undefined {
	if (isRecordPosition(item)) return item.$tree.arena === arena ? [item.$at] : undefined;
	if (arenaOf(item) !== arena) return undefined;
	const at = coordinateOf(item) as { readonly $node?: number; readonly $site?: CellSite } | undefined;
	if (at !== undefined) return [at.$node!, at.$site];
	if (!isLeafHandle(item) || item.$site === undefined) return undefined;
	const [holder, word, place] = siteOf(item.$site);
	return [holder!, [word!, place!]];
}

export const cellNameOf = (...[record, site]: CellOf): string => (site === undefined ? `node:${record}` : `node:${record}:${site[0]}:${site[1]}`);

export function isSameItem(item: unknown, other: unknown, arena: Arena | undefined): boolean {
	if (item === other) return item !== undefined;
	const identity = nodeIdentity(item, arena);
	return identity !== undefined && identity === nodeIdentity(other, arena);
}

export function couldHold(holder: object | undefined, item: unknown): boolean {
	return couldHoldIn(holder === undefined ? undefined : coordinateOf(holder)?.$span, item);
}

function couldHoldIn(outer: ByteSpan | undefined, item: unknown): boolean {
	if (isUnitItem(item)) return true;
	if (!isRecord(item)) return false;
	const inner = coordinateOf(item)?.$span;
	if (outer !== undefined) return inner !== undefined && outer.start <= inner.start && inner.end <= outer.end;
	return inner !== undefined || typeof item.$type !== 'number' || hasHolder(item) || ownerOf(item) === undefined;
}

export interface WrappedItems<Item = unknown> {
	readonly wrappers: readonly Item[];
	readonly contents: ArrayLike<Item>;
}

export function inOwnWrappers(given: readonly unknown[], arena: Arena | undefined, read: () => WrappedItems, holder?: object): readonly unknown[] {
	const outer = holder === undefined ? undefined : coordinateOf(holder)?.$span;
	const isOther = (item: unknown): boolean => !couldHoldIn(outer, item);
	if (given.every(isOther)) return given;
	const { wrappers, contents } = read();
	const isAt = (item: unknown, at: number): boolean => item === contents[at] || item === wrappers[at];
	const shorter = Math.min(given.length, contents.length);
	let start = 0;
	while (start < shorter && isAt(given[start], start)) start++;
	let end = 0;
	while (end < shorter - start && isAt(given[given.length - 1 - end], contents.length - 1 - end)) end++;
	const between = given.slice(start, given.length - end);
	if (between.every(isOther) && !hasUnit(contents, start, contents.length - end)) return [...wrappers.slice(0, start), ...between, ...wrappers.slice(contents.length - end)];
	const origins = originsOf(given, { wrappers, contents }, namesIn(arena), false);
	return given.map((item, at) => (origins[at]?.same === true ? wrappers[origins[at].at] : item));
}

function hasUnit(items: ArrayLike<unknown>, from: number, to: number): boolean {
	for (let at = from; at < to; at++) if (isUnitItem(items[at])) return true;
	return false;
}

interface Queue {
	readonly at: number[];
	next: number;
}

function queueAt<K>(queues: Map<K, Queue>, key: K, at: number): void {
	const queue = queues.get(key);
	if (queue === undefined) queues.set(key, { at: [at], next: 0 });
	else queue.at.push(at);
}

const takeFrom = (queue: Queue | undefined): number | undefined => (queue === undefined ? undefined : queue.at[queue.next++]);

interface ItemOrigin {
	readonly at: number;
	readonly same: boolean;
}

interface ItemName<Given, Held> {
	readonly given: (item: Given) => unknown;
	readonly held: (item: Held) => unknown;
}

export interface ItemNames<Given, Held> {
	readonly own: ItemName<Given, Held>;
	readonly source: ItemName<Given, Held>;
}

export function namesIn(arena: Arena | undefined): ItemNames<unknown, unknown> {
	const own = (item: unknown): unknown => nodeIdentity(item, arena);
	const held = (item: unknown): unknown => {
		const identity = own(item);
		return typeof identity === 'object' && identity !== null ? (builtNames.get(identity) ?? identity) : identity;
	};
	return { own: { given: own, held: own }, source: { given: (item) => editNameOf(item, arena) ?? held(item), held } };
}

type ItemOrUnit<Item> = Item | number | true;

export function unitPlaces<Given, Held>(given: readonly ItemOrUnit<Given>[], held: readonly ItemOrUnit<Held>[], names: ItemNames<Given, Held>, known?: KnownOrigins): ReadonlyMap<number, number> {
	const origins = originsOf(given, { wrappers: held, contents: held }, names, false, known);
	return new Map(origins.flatMap((origin, item) => (origin !== undefined && isUnitItem(given[item]) ? [[origin.at, item] as const] : [])));
}

export interface HeldItems<Held> {
	readonly length: number;
	readonly at: (item: number) => ItemOrUnit<Held>;
	readonly isAt: (item: unknown, at: number) => boolean;
	readonly names: ItemNames<unknown, Held>;
}

export function itemRuns<Held>(given: readonly unknown[] | ListChange, held: HeldItems<Held>, known?: () => KnownOrigins): readonly ItemRun[] {
	const runs = given instanceof ListChange ? [...given.runs] : runsAtEnds(given, held, known?.());
	const items = leftOut(runs.map(({ item, length }) => ({ start: item, length })), given.length);
	const places = items.length === 0 ? [] : leftOut(runs.map(({ from, length }) => ({ start: from, length })).sort((one, other) => one.start - other.start), held.length);
	if (places.length === 0) return runs;
	const contents = places.map(held.at);
	const values = given instanceof ListChange ? given.valuesAt(items) : items.map((item) => given[item]);
	originsOf(values, { wrappers: contents, contents }, held.names, true).forEach((origin, n) => {
		if (origin !== undefined) runs.push({ from: places[origin.at]!, item: items[n]!, length: 1, untouched: origin.same });
	});
	const joined: ItemRun[] = [];
	for (const run of runs.sort((one, other) => one.item - other.item)) addRun(joined, run);
	return joined;
}

function runsAtEnds<Held>(given: readonly unknown[], held: HeldItems<Held>, known: KnownOrigins = []): ItemRun[] {
	const isAt = (item: number, at: number): boolean => (known[item] === undefined ? held.isAt(given[item], at) : known[item] === at);
	const shorter = Math.min(given.length, held.length);
	let start = 0;
	while (start < shorter && isAt(start, start)) start++;
	let end = 0;
	while (end < shorter - start && isAt(given.length - 1 - end, held.length - 1 - end)) end++;
	const runs: ItemRun[] = [];
	const addPlaced = (from: number, item: number): void => addRun(runs, { from, item, length: 1, untouched: known[item] === undefined || held.isAt(given[item], from) });
	const addEnd = (from: number, item: number, length: number): void => {
		if (known.length === 0) addRun(runs, { from, item, length, untouched: true });
		else for (let n = 0; n < length; n++) addPlaced(from + n, item + n);
	};
	addEnd(0, 0, start);
	for (let item = start; item < given.length - end; item++) if (typeof known[item] === 'number') addPlaced(known[item]!, item);
	addEnd(held.length - end, given.length - end, end);
	return runs;
}

function leftOut(covered: readonly KeptRun[], length: number): readonly number[] {
	const left: number[] = [];
	let next = 0;
	for (const { start, length: count } of [...covered, { start: length, length: 0 }]) {
		for (; next < start; next++) left.push(next);
		next = Math.max(next, start + count);
	}
	return left;
}

function originsOf<Given, Held>(given: readonly ItemOrUnit<Given>[], { wrappers, contents }: WrappedItems<ItemOrUnit<Held>>, names: ItemNames<Given, Held>, alsoChanged: boolean, known: KnownOrigins = []): readonly (ItemOrigin | undefined)[] {
	const origins: (ItemOrigin | undefined)[] = given.map(() => undefined);
	const keptAt = new Map<number, number>();
	known.forEach((at, item) => {
		if (typeof at !== 'number') return;
		origins[item] = { at, same: true };
		keptAt.set(at, item);
	});
	const isOpen = (item: number): boolean => origins[item] === undefined && known[item] !== null;
	const claim = (held: ArrayLike<ItemOrUnit<Held>>, nameOf: (item: ItemOrUnit<Held>) => unknown, wanted: readonly unknown[], same: boolean): void => {
		if (!wanted.some((name, item) => name !== undefined && origins[item] === undefined)) return;
		const places = new Map<unknown, Queue>();
		for (let at = 0; at < held.length; at++) if (!keptAt.has(at)) queueAt(places, nameOf(held[at]!), at);
		wanted.forEach((name, item) => {
			const at = name === undefined || origins[item] !== undefined ? undefined : takeFrom(places.get(name));
			if (at === undefined) return;
			origins[item] = { at, same };
			keptAt.set(at, item);
		});
	};
	const claimBy = (named: ItemName<Given, Held>, same: boolean): void => {
		const nameOf = (item: ItemOrUnit<Held>): unknown => (isUnitItem(item) ? undefined : named.held(item));
		const wanted = given.map((item, at) => (isOpen(at) && !isUnitItem(item) ? named.given(item) : undefined));
		if (wrappers !== contents) claim(wrappers, nameOf, wanted, same);
		claim(contents, nameOf, wanted, same);
	};
	claimBy(names.own, true);
	const placesUnits = hasUnit(given, 0, given.length) && hasUnit(contents, 0, contents.length);
	if (placesUnits || alsoChanged) claimBy(names.source, false);
	if (!placesUnits) return origins;
	const runs = new Map<number, Map<unknown, Queue>>();
	let run = -1;
	given.forEach((item, at) => {
		if (origins[at] !== undefined) run = at;
		else if (isUnitItem(item) && isOpen(at)) {
			const units = runs.get(run) ?? new Map<unknown, Queue>();
			runs.set(run, units);
			queueAt(units, item, at);
		}
	});
	const unplaced: number[] = [];
	run = -1;
	for (let at = 0; at < contents.length; at++) {
		const kept = keptAt.get(at);
		if (kept !== undefined) run = kept;
		else if (isUnitItem(contents[at])) {
			const item = takeFrom(runs.get(run)?.get(contents[at]));
			if (item === undefined) unplaced.push(at);
			else origins[item] = { at, same: true };
		}
	}
	const free = new Map<unknown, Queue>();
	given.forEach((item, at) => {
		if (isUnitItem(item) && isOpen(at)) queueAt(free, item, at);
	});
	for (const at of unplaced) {
		const item = takeFrom(free.get(contents[at]));
		if (item !== undefined) origins[item] = { at, same: true };
	}
	return origins;
}

/**
 * The entries of `side` of `node`: a parsed node's from its tree's trivia table, the written ones
 * or else the ones the table assigns it; a built node's stored side.
 */
export function sideOf(node: object, side: TriviaSideName, built?: ArenaRef): readonly TriviaEntry[] {
	return sideEntries(node, side, built).entries;
}

/** One side of a node and the tree whose table holds it (`sideOf`'s source); `tree` is `undefined` for a side the node holds as its own data. */
export interface SideEntries {
	readonly entries: readonly TriviaEntry[];
	readonly tree: TreeHandle | undefined;
}

const NO_SIDE: SideEntries = { entries: [], tree: undefined };

export function sideEntries(node: object, side: TriviaSideName, built?: ArenaRef): SideEntries {
	const site = sitedLeaf(node);
	const at = site === undefined ? tableAt(node, built ?? arenaRefOf(node)) : undefined;
	const written = site === undefined ? at?.tree.triviaSide(at.index, side, node) : siteSide(site, side);
	if (written !== undefined) return { entries: written as TriviaEntry[], tree: site === undefined ? treeOf(node) : undefined };
	const stored = triviaOf(node)?.[side];
	return stored === undefined ? NO_SIDE : { entries: stored, tree: undefined };
}

export function storedLayoutOf(node: object): CarriedLayout {
	return indexOf(node) === undefined ? (layoutIn(node) ?? {}) : layoutOf(node);
}

export function hasLeading(value: unknown): boolean {
	return typeof value === 'object' && value !== null && sideEntries(value, 'leading').entries.length > 0;
}

export function sitedLeaf(node: object): (LeafHandle & { readonly $site: NonNullable<LeafHandle['$site']> }) | undefined {
	return isLeafHandle(node) && node.$site !== undefined ? (node as LeafHandle & { readonly $site: NonNullable<LeafHandle['$site']> }) : undefined;
}

function siteSide(leaf: LeafHandle & { readonly $site: NonNullable<LeafHandle['$site']> }, side: TriviaSideName): readonly unknown[] | undefined {
	const arena = leaf.$tree.arena;
	if (arena === undefined) return undefined;
	refuseReleasedLeaf(leaf, arena);
	const [holder, word, item] = siteOf(leaf.$site);
	return arena.leafSide(holder!, word!, item!, side, leaf.$link ?? null);
}

function sidesWhere(read: (side: TriviaSideName) => readonly unknown[] | undefined): NodeTrivia | undefined {
	const sides: { -readonly [S in TriviaSideName]?: readonly TriviaEntry[] } = {};
	for (const side of TRIVIA_SIDES) {
		const entries = read(side);
		if (entries !== undefined) sides[side] = entries as TriviaEntry[];
	}
	return Object.keys(sides).length === 0 ? undefined : sides;
}

export function sidesOf(node: object): NodeTrivia | undefined {
	return sidesWhere((side) => {
		const entries = sideOf(node, side);
		return entries.length > 0 ? entries : undefined;
	});
}

export function writtenSides(node: object, resolved?: ArenaRef): NodeTrivia | undefined {
	const site = sitedLeaf(node);
	if (site !== undefined) return sidesWhere((side) => siteSide(site, side));
	const built = resolved ?? arenaRefOf(node);
	if (built?.at === undefined) return triviaOf(node);
	return sidesWhere((side) => built.arena.tree.triviaSide(built.at, side, node));
}

/**
 * Turn a node into the plain data the native boundary accepts.
 *
 * The wrap surface carries accessor methods and `$with`; only data crosses
 * to napi. This copies the storage (`_`-keys) through and drops everything
 * callable. The render root's edges change (`rootEdges`). A parsed node of
 * a live tree crosses as its coordinate alone,
 * which the render slices from the source the engine still holds and frames
 * with the sides its tree's trivia table gives it; one whose range holds a
 * write is read there instead. A built node crosses as its storage and the
 * sides it holds.
 */
export function toNodeData(node: AnyUntypedNode, view: KindView, owner?: object, named?: object[]): AnyUntypedNode {
	return toNodeValue(node, view, rootEdges(node), true, owner, named) as AnyUntypedNode;
}

/**
 * `toNodeData` for data that will leave the tree it was read from: no
 * node crosses as its coordinate, so every node crosses as the slots its
 * reader gives, with its sides as data (`sidesOf`), the same in either
 * storage, and nothing in the result names the tree.
 *
 * @throws when a coordinate it holds names a tree that is no longer live.
 */
export function toDetachedNodeData(node: AnyUntypedNode, view: KindView): AnyUntypedNode {
	return toNodeValue(node, view, rootEdges(node), false) as AnyUntypedNode;
}

/** How the crossing tells kinds apart: a kind a rebuild constructs around an existing node. */
export interface KindView {
	readonly isWrapper: (kindId: number) => boolean;
}

/** The view of data with no wrapper kinds. */
export const PLAIN_KINDS: KindView = { isWrapper: () => false };

/** The edges of a node whose neighbour is not the one its source had there. */
export interface ChangedEdges {
	readonly leading: boolean;
	readonly trailing: boolean;
}

export const NO_EDGES: ChangedEdges = { leading: false, trailing: false };
const BOTH_EDGES: ChangedEdges = { leading: true, trailing: true };

/**
 * The edges of a render root: it renders with no neighbour, so both changed,
 * unless it is its tree's root, whose edges are the document's.
 */
export function rootEdges(node: object): ChangedEdges {
	const record = arenaRefOf(node);
	return (record === undefined ? indexOf(node) === 0 : record.at !== undefined && record.arena.isRoot(record.at)) ? NO_EDGES : BOTH_EDGES;
}

function isPresent(value: unknown): boolean {
	return value != null && !(Array.isArray(value) && value.length === 0);
}

/**
 * The node whose source identity stands for a list entry: the entry itself,
 * or, for an entry of a kind a rebuild constructs around an existing node
 * (`KindView.isWrapper`) that holds exactly one present node, that node.
 */
function evidenceOf(entry: Record<string, unknown>, view: KindView): Record<string, unknown> {
	let at = entry;
	let path: Set<object> | undefined;
	for (;;) {
		if (coordinateOf(at) !== undefined || typeof at.$type !== 'number' || !view.isWrapper(at.$type)) return at;
		const held = storedSlotValues(at).flatMap(([key, value]) => (isSlotKey(key) && isPresent(value) ? [value] : []));
		const [only] = held;
		if (held.length !== 1 || !isRecord(only)) return at;
		enterPath((path ??= new Set([entry])), only);
		at = only;
	}
}

/** A row and a byte column, as tree-sitter counts them. */
export interface PointData {
	readonly row: number;
	readonly column: number;
}

/** A snapshot node's span (`$_layout.span`), measured from the start of the native node that holds it. */
export interface PointSpanData {
	readonly start: PointData;
	readonly end: PointData;
}

/**
 * A node's layout as the native node sends it (`$_layout`): the trivia that
 * crosses with it, its list slots' stored layout (`slots`, as a read gives
 * it), a snapshot node's span, the flanks of a snapshot's root as its read
 * stamped them or those an edited root carries (`flanks`), a list's own
 * trailing choice (`trailing`), the text a directive prints in place of its
 * slots until one of them changes (`text`), the edges whose neighbour
 * changed (`changed`), where its sides drop their layout runs, and a changed
 * node's base slice (`base`), which only a render of the engine that holds
 * its tree takes. Absent when the node has none of these.
 */
export interface NodeDataLayout {
	trivia?: unknown;
	units?: readonly unknown[];
	slots?: readonly unknown[];
	span?: PointSpanData;
	flanks?: number;
	trailing?: boolean;
	text?: string;
	changed?: ChangedEdges;
	base?: NodeBase;
}

export type CarriedLayout = Pick<NodeDataLayout, 'trivia' | 'units' | 'slots' | 'flanks' | 'trailing' | 'text' | 'base'> & Pick<NodeLayoutWire, 'written' | 'withSides' | 'stretches'>;

const DECIDED_LAYOUT_KEYS: ReadonlySet<string> = new Set(['at', 'trivia', 'units', 'slots', 'sides', 'changed', 'base']);

type CrossingLayout = Omit<NodeDataLayout, 'base'> & { base?: NodeBaseWire };

function setLayout<K extends keyof CrossingLayout>(out: Record<string, unknown>, key: K, value: CrossingLayout[K]): void {
	const layout = (out.$_layout ??= {}) as CrossingLayout;
	layout[key] = value;
}

function withChanged(out: Record<string, unknown>, changed: ChangedEdges): Record<string, unknown> {
	if (changed.leading || changed.trailing) setLayout(out, 'changed', changed);
	return out;
}

const RENDERED_NODE = 'a node an engine renders';

function builtCrossing(at: number, kind: unknown, changed: ChangedEdges): Record<string, unknown> {
	return withChanged({ $node: at, $type: kind }, changed);
}

function nameIn(walk: NodeValueWalk, node: object): void {
	if (walk.named === undefined) throw new Error('this node data names a node of an arena, and its crossing takes no read');
	walk.named.push(node);
}

function namedRecordOf(node: object): number {
	const built = arenaRefOf(node);
	if (built?.at !== undefined) return built.at;
	const at = coordinateOf(node) as NodeCoordinate & { readonly $node: number };
	refuseReleasedCoordinate(node, at);
	return at.$node;
}

export function namedReads(nodes: readonly object[]): (readonly number[])[] | undefined {
	if (nodes.length === 0) return undefined;
	const records = new Map<ReadIdentity, number[]>();
	for (const node of nodes) {
		const at = namedRecordOf(node);
		const read = routeReadOf(node);
		if (read === undefined) continue;
		const known = records.get(read);
		if (known === undefined) records.set(read, [at]);
		else known.push(at);
	}
	return records.size === 0 ? undefined : Array.from(records, ([read, at]) => [...read, ...at]);
}

function assertTriviaHoldsTree(entries: readonly unknown[]): void {
	for (const entry of entries) if (isRecord(entry) && treeHandleOf(entry) !== undefined) assertHoldsTree(entry);
}

interface NodeValueTask {
	readonly value: unknown;
	readonly changed: ChangedEdges;
	readonly bearer: Record<string, unknown> | undefined;
	readonly holder: Record<string, unknown> | unknown[];
	readonly key: string | number;
	readonly slot: string | undefined;
}

interface NodeValueWalk {
	readonly view: KindView;
	readonly fold: boolean;
	readonly owner: object | undefined;
	readonly named: object[] | undefined;
	readonly work: (NodeValueTask | (() => void))[];
	readonly path: Set<object>;
}

function toNodeValue(value: unknown, view: KindView, changed: ChangedEdges, fold: boolean, owner?: object, named?: object[]): unknown {
	const root: Record<string, unknown> = {};
	const walk: NodeValueWalk = { view, fold, owner, named, work: [{ value, changed, bearer: undefined, holder: root, key: 'value', slot: undefined }], path: new Set() };
	while (walk.work.length > 0) {
		const task = walk.work.pop()!;
		if (typeof task === 'function') task();
		else (task.holder as Record<string | number, unknown>)[task.key] = nodeValueStep(task, walk);
	}
	return root.value;
}

function nodeValueStep(task: NodeValueTask, walk: NodeValueWalk): unknown {
	const { view, fold, owner, work, path } = walk;
	const { value, changed, bearer, slot } = task;
	if (Array.isArray(value)) {
		enterPath(path, value);
		work.push(() => path.delete(value));
		const out = value.map(() => undefined) as unknown[];
		const items: NodeValueTask[] = value.map((entry, index) => ({ value: entry, changed: NO_EDGES, bearer: isRecord(entry) ? evidenceOf(entry, view) : undefined, holder: out, key: index, slot }));
		for (let at = items.length - 1; at >= 0; at -= 1) work.push(items[at]!);
		return out;
	}
	if (!isRecord(value)) return value;
	resolveRoot(value);
	const data = dataOf(value) as Record<string, unknown>;
	const bears = bearer === undefined || bearer === value;
	const edges = bears ? changed : NO_EDGES;
	if (owner !== undefined && slot !== undefined) refuseOtherEngine(RENDERED_NODE, value, owner);
	const built = arenaRefOf(value);
	if (fold && built?.at !== undefined && treeTokenOf(value) === undefined) {
		nameIn(walk, value);
		return builtCrossing(built.at, value.$type, edges);
	}
	const at = coordinateOf(data);
	if (at !== undefined && (isCoordinate(data) || (fold && holdsTree(data)))) {
		if (fold) assertHoldsTree(value);
		const named = at as { readonly $node?: number; readonly $site?: CellSite };
		if (fold && typeof at.$treeHandle !== 'number' && named.$node !== undefined) {
			nameIn(walk, value);
			return withChanged({ $node: named.$node, $site: named.$site, $span: { start: at.$span.start, end: at.$span.end }, $type: at.$type }, edges);
		}
		if (typeof at.$treeHandle !== 'number') throw new Error(`the kind ${at.$type} node in ${slot === undefined ? 'the render root' : `slot ${slot}`} names no tree by its handle, so no render reads it`);
		return fold ? withChanged(plainCoordinate(at), edges) : nodeValueStep({ ...task, value: hydrateStored(value) }, walk);
	}
	enterPath(path, data);
	const out: Record<string, unknown> = {};
	const children: NodeValueTask[] = [];
	for (const key of Object.keys(data)) {
		if (!isDataKey(key) || key === '$_layout' || isStorageKey(key)) continue;
		if (key === '$text') {
			out.$text = nodeText(data);
			continue;
		}
		const raw = data[key];
		if (typeof raw !== 'function') out[key] = raw;
	}
	for (const [key, raw] of fold ? Object.keys(data).filter(isStorageKey).map((key): [string, unknown] => [key, data[key]]) : readStored(() => storedSlotValues(value))) {
		if (typeof raw === 'function') continue;
		out[key] = undefined;
		children.push({ value: raw, changed: bears ? NO_EDGES : changed, bearer: bears ? undefined : bearer, holder: out, key, slot: key });
	}
	work.push(() => {
		finishNodeValue(value, out, edges, walk);
		path.delete(data);
	});
	for (let index = children.length - 1; index >= 0; index -= 1) work.push(children[index]!);
	return out;
}

function finishNodeValue(value: Record<string, unknown>, out: Record<string, unknown>, edges: ChangedEdges, walk: NodeValueWalk): void {
	const { fold, view } = walk;
	const entryOf = fold ? entryData : (entry: unknown): unknown => toNodeValue(entry, view, NO_EDGES, false);
	const given: NodeDataLayout | undefined = layoutIn(value);
	for (const [key, held] of Object.entries(given ?? {})) {
		if (!DECIDED_LAYOUT_KEYS.has(key)) ((out.$_layout ??= {}) as Record<string, unknown>)[key] = held;
	}
	const { slots, trivia, units, text }: NodeDataLayout = fold ? { slots: given?.slots, trivia: triviaOf(value), units: unitSidesOf(value) } : layoutOf(value);
	if (text !== undefined) setLayout(out, 'text', text);
	if (slots !== undefined && slots.length > 0) setLayout(out, 'slots', slots);
	if (trivia != null) {
		if (fold) forEachTriviaList(trivia as TriviaSides<unknown>, assertTriviaHoldsTree);
		setLayout(out, 'trivia', mapSideEntries(trivia as TriviaSides<unknown>, entryOf));
	}
	if (units !== undefined && units.length > 0) setLayout(out, 'units', mapUnitSides(units, entryOf));
	const base = fold ? given?.base : undefined;
	if (base !== undefined && treeTokenOf(base.at) !== undefined) setLayout(out, 'base', { at: plainCoordinate(base.at) as unknown as NodeCoordinate, rows: rowsWire(base) });
	if ((edges.leading || edges.trailing) && (out.$_layout as NodeDataLayout | undefined)?.trivia !== undefined) setLayout(out, 'changed', edges);
	if (holdsSlots(out)) delete out.$text;
}

/**
 * `markEdited` for a node edited in place: the node keeps its identity and
 * methods, and loses the coordinate that would fold it back to its pre-edit
 * bytes.
 */
export function detachCoordinate(data: object): void {
	const record = data as { $_layout?: NodeLayout };
	const layout = withoutAt(record.$_layout);
	if (layout === undefined) delete record.$_layout;
	else record.$_layout = layout;
	releaseTreeOn(data);
}

/** Remove the tree token from everything under `value`, through slots and trivia: node data holds no tree. */
function dropTreeTokens(value: unknown): void {
	if (Array.isArray(value)) {
		for (const entry of value) dropTreeTokens(entry);
		return;
	}
	if (!isRecord(value)) return;
	releaseTreeOn(value);
	for (const key in value) if (isStorageKey(key)) dropTreeTokens(value[key]);
	dropTriviaTreeTokens(value);
}

function dropTriviaTreeTokens(node: Record<string, unknown>): void {
	const trivia = triviaOf(node);
	if (trivia != null) forEachTriviaList(trivia as TriviaSides<unknown>, dropTreeTokens);
}

/**
 * Drop the coordinate that would slice a node's pre-edit bytes from every
 * node that carries storage, in place, and return `root`. For native node data
 * that came through a path other than {@link toNodeData}. A coordinate
 * that survives, on a text leaf or a node past the read's depth, addresses
 * that node's bytes only.
 *
 * The result holds no tree: a surviving coordinate is valid only while the
 * caller keeps its tree live by other means.
 */
export function detachCoordinates<T>(root: T): T {
	const seen = new WeakSet<object>();
	const recurse = (value: unknown): void => {
		if (!isRecord(value) || typeof value.$type !== 'number') return;
		if (seen.has(value)) return;
		seen.add(value);
		if (holdsSlots(value)) detachCoordinate(value);
		releaseTreeOn(value);
		dropTriviaTreeTokens(value);
		for (const key of Object.keys(value)) {
			if (!isStorageKey(key)) continue;
			const child = value[key];
			if (Array.isArray(child)) for (const entry of child) recurse(entry);
			else recurse(child);
		}
	};
	recurse(root);
	return root;
}
