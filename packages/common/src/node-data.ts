import type { AnyUntypedNode, ByteSpan, ErrorRegion, NodeLayout, NodeTrivia, NodeCoordinate, TriviaEntry, UnitSidesWire } from '@sittir/types';
import { leafItemPastNames, type CellSite, type NodeIdFormat } from './record-cell.ts';
import { decodeIndex, isCoordinate, type TreeHandle, type TriviaSideName } from './read.ts';
import { assertHoldsTree, carryTree, holdTreeOn, releaseTreeOn, treeOf, treeOfToken, treeTokenOf, type TreeToken } from './tree-token.ts';
import { forEachTriviaList, mapTriviaEntries, TRIVIA_SIDES, type TriviaSides } from './trivia.ts';
import { arenaRefOf, refuseReleasedLeaf, siteOf, type ArenaRef } from './built-ref.ts';
import { refuseOtherEngine, type Arena } from './built-arena.ts';
import { HANDLE_FIELDS, isLeafHandle, isParsedPosition, RELEASE_COUNT, type LeafHandle, type RecordHandle } from './handle.ts';
import { hydrateOn, hydrateStored } from './engine-scope.ts';
import { storedSlotValues } from './record-view.ts';
import { readStored } from './spelled.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** The coordinate a read node came from (`$_layout.at`), or the node itself when it is a coordinate. */
export function coordinateOf(node: object): NodeCoordinate | undefined {
	if (isCoordinate(node)) return node;
	const at = (node as { readonly $_layout?: NodeLayout }).$_layout?.at;
	return at !== undefined && isCoordinate(at) ? at : undefined;
}

/**
 * The byte range of a parsed node in the source its tree was read from, or `undefined` for a node that was built. Internal: a node's position is not part of the public node surface, and the range belongs to the version of the tree the node was read from, so it says nothing about the node after an edit.
 */
export function spanOf(node: object): ByteSpan | undefined {
	const span = coordinateOf(node)?.$span;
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
	const read = (at as { readonly $node?: number }).$node;
	return read !== undefined && tree.arena !== undefined ? tree.arena.readText(read, span) : tree.text?.(span);
}

export function mapSideEntries<S extends TriviaSides<unknown>>(sides: S, each: (entry: unknown) => unknown): S {
	return mapTriviaEntries(sides, (entries) => entries.map(each)) as S;
}

export function mapUnitSides(units: readonly unknown[], each: (entry: unknown) => unknown): unknown[] {
	return units.map((unit) => ({ ...(unit as object), ...mapSideEntries(unit as TriviaSides<unknown>, each) }));
}

function entryData(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(entryData);
	if (!isRecord(value) || isCoordinate(value)) return value;
	const out: Record<string, unknown> = {};
	for (const key of Object.keys(value)) out[key] = key === '$text' ? nodeText(value) : isStorageKey(key) ? entryData(value[key]) : value[key];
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

/** The ERROR and MISSING regions of the parse a read node came from: its tree's, or, where its parse kept no tree, its arena's for that parse. `undefined` for a node no parse produced. */
export function parseErrorsOf(node: object): readonly ErrorRegion[] | undefined {
	const tree = treeOf(node);
	const at = coordinateOf(node);
	if (tree?.arena === undefined || at === undefined || !('$node' in at)) return tree?.errors;
	return tree.arena.errorsOf(coordinateIndex(at, tree.arena.format.nodeId)) as readonly ErrorRegion[];
}

/** The trivia a node owns: its layout's, read or written. */
export function triviaOf(node: object): NodeLayout['trivia'] {
	return (node as { readonly $_layout?: NodeLayout }).$_layout?.trivia;
}

export function setTriviaOf(node: object, trivia: NodeTrivia | undefined): void {
	const record = node as { $_layout?: NodeLayout };
	record.$_layout = { ...record.$_layout, trivia };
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

/** `holdTree` for what a read returned: each object also records that a read produced it (`isParsed`). */
export function holdParsedTree(value: ReadOutput, token: TreeToken): void {
	forEachReadObject(value, (node) => holdParsed(node, token));
}

export function holdParsedCoordinate(coordinate: NodeCoordinate, token: TreeToken): void {
	if (typeof coordinate.$type === 'number') holdParsed(coordinate, token);
}

function holdParsed(node: object, token: TreeToken): void {
	holdTreeOn(node, token);
	markParsed(node);
}

const PARSED = Symbol('sittir.parsed');
const parsedNonExtensible = new WeakSet<object>();

type ReadStamped = { [PARSED]?: object };

function markParsed(node: object): void {
	if (Object.isExtensible(node)) (node as ReadStamped)[PARSED] = node;
	else parsedNonExtensible.add(node);
}

/** Whether a read produced `node`, or rebuilt it from one that did (`carryParsed`). A copy made any other way is not. */
export function isParsed(node: object): boolean {
	return isHeldParsed(node) || isParsedPosition(node);
}

export function isHeldParsed(node: object): boolean {
	return (node as ReadStamped)[PARSED] === node || parsedNonExtensible.has(node);
}

/** Make `to` count as read when `from` does, and return `to`: for a read node a wrap or a materialization rebuilds. */
export function carryParsed<T>(from: object, to: T): T {
	if (isParsed(from) && to !== null && typeof to === 'object') markParsed(to);
	return to;
}

/** `holdParsedTree` for one object a read of `from` produced: `to` holds `from`'s tree and read, and is returned. */
export function carryParsedTree<T extends object>(from: object, to: T): T {
	carryTree(from, to);
	return carryParsed(from, to);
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

/** The handle a node names its tree by: its own coordinate's, or, for a node rebuilt from a read one, its source's. */
export function sourceHandleOf(node: object): number | undefined {
	return coordinateOf(node)?.$treeHandle ?? placeOf(node)?.treeHandle;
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
	const words = (node as { readonly $words?: LeafHandle['$words'] }).$words;
	if (holder !== undefined && words !== undefined) arena.refuseReleasedView(holder, words, (node as Partial<RecordHandle>).$cache ?? ((at as { [RELEASE_COUNT]?: number })[RELEASE_COUNT] === undefined ? undefined : (at as { [RELEASE_COUNT]?: number })));
}

export function packedSite(site: CellSite | undefined, format: NodeIdFormat): number {
	if (site === undefined) return 0;
	const [word, item] = site;
	if (word <= 0 || word >= 2 ** format.wordBits) throw new Error(`the site at word ${word} is past the ${2 ** format.wordBits} words a record takes in arena storage`);
	if (item >= 2 ** format.itemBits) throw new Error(leafItemPastNames(item, format));
	return item * 2 ** format.wordBits + word;
}

export function unpackedSite(site: number, format: NodeIdFormat): readonly [word: number, item: number] {
	return [site % 2 ** format.wordBits, Math.floor(site / 2 ** format.wordBits)];
}

export function keyName(key: number, format: NodeIdFormat): { readonly node: number; readonly site: number } {
	const sites = 2 ** (format.itemBits + format.wordBits);
	return key >= 0 ? { node: key, site: 0 } : { node: Math.floor(-key / sites), site: -key % sites };
}

export function coordinateIndex(at: NodeCoordinate, format: NodeIdFormat | undefined): number {
	const { $node, $site } = at as { readonly $node?: number; readonly $site?: CellSite };
	if ($node === undefined) return decodeIndex(at.$treeHandle);
	if ($site === undefined) return $node;
	if (format === undefined) throw new Error(`the node at item ${$site[1]} of record ${$node} is named in arena storage, and no arena reads it`);
	if ($node >= 2 ** format.holderBits) throw new Error(`the record at ${$node} is past the ${2 ** format.holderBits} addresses a node's key holds`);
	return -($node * 2 ** (format.itemBits + format.wordBits) + packedSite($site, format));
}

/** Whether `key` names one of a node's slots (`_<name>`). */
export function isSlotKey(key: string): boolean {
	return key.charCodeAt(0) === 95;
}

/** Whether `key` names storage on a node: a slot (`_<name>`). */
export function isStorageKey(key: string): boolean {
	return isSlotKey(key);
}

const MEMBER_KEYS: ReadonlySet<string> = new Set(['$with', '$trivia', '$engine', '$render', '$has']);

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
	for (const key in node) if (isSlotKey(key)) return true;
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

/**
 * Where a node sits in the source it came from: the tree, held by its token,
 * and the node's coordinate there.
 */
export interface SourceIdentity {
	readonly token: TreeToken;
	readonly index: number;
	readonly treeHandle: number;
	readonly end: number;
	readonly span: { readonly start: number; readonly end: number };
	readonly kind: number;
}

const places = new WeakMap<object, SourceIdentity>();

/**
 * The source identity of a node: a read node's own coordinate and tree, or
 * the identity an edit carried forward from the node it rebuilt
 * (`carryPlace`). Evidence of layout only; nothing slices it.
 */
export function placeOf(node: object): SourceIdentity | undefined {
	const carried = places.get(node);
	if (carried !== undefined) return carried;
	const token = treeTokenOf(node);
	const at = coordinateOf(node);
	if (token === undefined || at === undefined) return undefined;
	return { token, index: coordinateIndex(at, treeOf(node)?.arena?.format.nodeId), treeHandle: at.$treeHandle, end: at.$end, span: at.$span, kind: at.$type };
}

/**
 * The display id of the alias envelope whose content `node` is, read from the same parser node:
 * its source identity carries the envelope's display id, which the reader stamps only there.
 * `undefined` for any other node. The envelope holds that parser node's sides.
 */
export function envelopeKindOf(node: object): number | undefined {
	return envelopeKindAt(node, placeOf(node));
}

function envelopeKindAt(node: object, place: SourceIdentity | undefined): number | undefined {
	const stamp = place?.kind ?? coordinateOf(node)?.$type;
	return stamp !== undefined && stamp !== (node as { readonly $type?: unknown }).$type ? stamp : undefined;
}

/** Make `to` keep the source identity `from` has: the node an edit rebuilt from it. */
export function carryPlace(from: object, to: object, source: SourceIdentity | undefined = placeOf(from)): void {
	if (source !== undefined) places.set(to, source);
}

/** A tree whose trivia table answers for a node: the tree and the node's index in it. */
interface TableAt {
	readonly tree: TreeHandle & Required<Pick<TreeHandle, 'triviaSide' | 'writeTriviaSide'>>;
	readonly index: number;
}

function writesSides(tree: TreeHandle | undefined): tree is TableAt['tree'] {
	return tree?.triviaSide !== undefined && tree.writeTriviaSide !== undefined;
}

function tableOf(tree: TreeHandle | undefined, index: number | undefined): TableAt | undefined {
	return writesSides(tree) && index !== undefined ? { tree, index } : undefined;
}

export function tableAt(node: object, built: ArenaRef | undefined = arenaRefOf(node)): TableAt | undefined {
	if (built === undefined) return tableOf(treeOf(node), indexOf(node));
	return built.at === undefined ? undefined : { tree: built.arena.tree, index: built.at };
}

/** The tree of the node a source identity names, while it lives. */
function sourceTree(source: SourceIdentity): TreeHandle | undefined {
	return treeOfToken(source.token);
}

/**
 * The sides of a node's unit children, by slot and item (`NodeLayout.units`): a built record's
 * store's, else the ones it holds, else its tree's for a parsed node, else those of the node it
 * was rebuilt from (`placeOf`); `undefined` when none answers.
 */
export function unitSidesOf(node: object, built: ArenaRef | undefined = arenaRefOf(node)): readonly UnitSidesWire[] | undefined {
	if (built !== undefined) return built.at === undefined ? undefined : built.arena.tree.unitSides(built.at);
	const held = heldUnitSides(node);
	if (held !== undefined) return held;
	const tree = treeOf(node);
	const index = indexOf(node);
	if (tree?.unitSides !== undefined && index !== undefined) return tree.unitSides(index);
	const source = placeOf(node);
	const from = source === undefined ? undefined : sourceTree(source);
	return source === undefined || from === undefined ? undefined : carriedUnitSides(node, source.index, from);
}

/**
 * The stored layout of a node's list slots (`NodeLayout.slots`): the ones it holds, else its
 * tree's for a parsed node, else those of the node it was rebuilt from (`placeOf`), which apply to
 * every gap of the slot, kept or inserted; `undefined` when none answers.
 */
export function slotsOf(node: object): readonly unknown[] | undefined {
	const held = (node as { readonly $_layout?: NodeDataLayout }).$_layout?.slots;
	if (held !== undefined) return held;
	const tree = treeOf(node);
	const index = indexOf(node);
	if (tree?.slotLayouts !== undefined && index !== undefined) return tree.slotLayouts(index);
	const source = placeOf(node);
	const from = source === undefined ? undefined : sourceTree(source);
	return source === undefined ? undefined : from?.slotLayouts?.(source.index);
}

/**
 * The separator a list writes between its items, as a grammar id: its tree's for a parsed list
 * (its slot's stored one, else the one the read-time options render), else that of the list it
 * was rebuilt from (`placeOf`); `undefined` when none answers.
 */
export function slotSeparatorOf(node: object): number | undefined {
	const tree = treeOf(node);
	const index = indexOf(node);
	if (tree?.slotSeparator !== undefined && index !== undefined) return tree.slotSeparator(index);
	const source = placeOf(node);
	const from = source === undefined ? undefined : sourceTree(source);
	return source === undefined ? undefined : from?.slotSeparator?.(source.index);
}

export function heldUnitSides(node: object): readonly UnitSidesWire[] | undefined {
	return (node as { readonly $_layout?: NodeDataLayout }).$_layout?.units as readonly UnitSidesWire[] | undefined;
}

export function setUnitSides(node: object, units: readonly UnitSidesWire[]): void {
	const record = node as { $_layout?: NodeDataLayout };
	record.$_layout = { ...record.$_layout, units };
}

function carriedUnitSides(node: object, index: number, tree: TreeHandle): readonly UnitSidesWire[] | undefined {
	const units = tree.unitSides?.(index);
	if (units === undefined || units.length === 0) return units;
	const read = tree.read?.(index, 1);
	return isRecord(read) ? realignedUnits(units, hydrateOn(tree, read) as object, node) : undefined;
}

export function realignedUnits(units: readonly UnitSidesWire[], before: object, after: object): UnitSidesWire[] {
	const moved = new Map<string, ReadonlyMap<number, number>>();
	const [itemsBefore, itemsAfter] = [slotItemsOf(before), slotItemsOf(after)];
	const carried: UnitSidesWire[] = [];
	for (const unit of units) {
		let aligned = moved.get(unit.slot);
		if (aligned === undefined) {
			aligned = alignedItems(itemsBefore(unit.slot), itemsAfter(unit.slot));
			moved.set(unit.slot, aligned);
		}
		const item = aligned.get(unit.item);
		if (item !== undefined && typeof itemsAfter(unit.slot)[item] === 'number') carried.push({ ...unit, item });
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

function itemIdentity(item: unknown): unknown {
	if (typeof item === 'number') return `kind:${item}`;
	if (!isRecord(item)) return undefined;
	const handle = sourceHandleOf(item);
	return handle === undefined ? item : `node:${handle}`;
}

/**
 * The new position of each unit of `before` that `after` keeps. The read nodes both keep anchor
 * the alignment, each by the handle it names: a unit is the unit of its kind at the same count in
 * the run of units that follows its anchor, the last kept node before it, at that node's new
 * place (the slot's start for a unit before every kept node). A unit no run places pairs, in order,
 * with a unit of its kind that nothing placed, so two units that crossed keep their place. Linear
 * in both slots. A node needs no alignment: its sides are its own.
 */
function alignedItems(before: readonly unknown[], after: readonly unknown[]): ReadonlyMap<number, number> {
	const nodeAt = new Map<unknown, number>();
	const runs = new Map<number, Map<unknown, number[]>>();
	let run = -1;
	after.forEach((item, j) => {
		const identity = itemIdentity(item);
		if (typeof item !== 'number') {
			if (identity !== undefined) nodeAt.set(identity, j);
			run = j;
			return;
		}
		if (identity === undefined) return;
		const kinds = runs.get(run) ?? new Map<unknown, number[]>();
		runs.set(run, kinds);
		const units = kinds.get(identity);
		if (units === undefined) kinds.set(identity, [j]);
		else units.push(j);
	});
	const aligned = new Map<number, number>();
	const placed = new Set<number>();
	let anchor = -1;
	let counts = new Map<unknown, number>();
	before.forEach((item, i) => {
		const identity = itemIdentity(item);
		if (typeof item !== 'number') {
			const kept = identity === undefined ? undefined : nodeAt.get(identity);
			if (kept !== undefined) {
				anchor = kept;
				counts = new Map();
			}
			return;
		}
		if (identity === undefined) return;
		const count = counts.get(identity) ?? 0;
		counts.set(identity, count + 1);
		const j = runs.get(anchor)?.get(identity)?.[count];
		if (j === undefined || placed.has(j)) return;
		aligned.set(i, j);
		placed.add(j);
	});
	const free = new Map<unknown, { readonly items: number[]; next: number }>();
	after.forEach((item, j) => {
		const identity = itemIdentity(item);
		if (identity === undefined || typeof item !== 'number' || placed.has(j)) return;
		const open = free.get(identity);
		if (open === undefined) free.set(identity, { items: [j], next: 0 });
		else open.items.push(j);
	});
	before.forEach((item, i) => {
		const identity = itemIdentity(item);
		const open = identity === undefined || typeof item !== 'number' || aligned.has(i) ? undefined : free.get(identity);
		const j = open?.items[open.next];
		if (open === undefined || j === undefined) return;
		aligned.set(i, j);
		open.next += 1;
	});
	return aligned;
}

/**
 * The entries of `side` of `node`: a parsed node's from its tree's trivia table, the written ones
 * or else the ones the table assigns it; a built node's stored side, else the side of the node it
 * was rebuilt from (`placeOf`).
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
	if (site !== undefined) return { entries: (siteSide(site, side) ?? []) as TriviaEntry[], tree: undefined };
	const at = tableAt(node, built ?? arenaRefOf(node));
	const place = at === undefined ? undefined : placeOf(node);
	if (at !== undefined && envelopeKindAt(node, place) !== undefined) return NO_SIDE;
	const written = at?.tree.triviaSide(at.index, side);
	if (written !== undefined) return { entries: written as TriviaEntry[], tree: treeOf(node) };
	const stored = triviaOf(node)?.[side];
	if (stored !== undefined) return { entries: stored, tree: undefined };
	const own = at === undefined ? placeOf(node) : place;
	const source = envelopeKindAt(node, own) === undefined ? own : undefined;
	const tree = source === undefined ? undefined : sourceTree(source);
	const table = source === undefined ? undefined : tableOf(tree, source.index);
	return table === undefined ? NO_SIDE : { entries: (table.tree.triviaSide(table.index, side) ?? []) as TriviaEntry[], tree };
}

export function sitedLeaf(node: object): (LeafHandle & { readonly $site: NonNullable<LeafHandle['$site']> }) | undefined {
	return isLeafHandle(node) && node.$site !== undefined ? (node as LeafHandle & { readonly $site: NonNullable<LeafHandle['$site']> }) : undefined;
}

function siteSide(leaf: LeafHandle & { readonly $site: NonNullable<LeafHandle['$site']> }, side: TriviaSideName): readonly unknown[] | undefined {
	const arena = leaf.$tree.arena;
	if (arena === undefined) return undefined;
	refuseReleasedLeaf(leaf, arena);
	const [holder, word, item] = siteOf(leaf.$site);
	return arena.leafSide(holder!, word!, item!, side);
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
	const sides: { -readonly [S in TriviaSideName]?: readonly TriviaEntry[] } = {};
	for (const side of TRIVIA_SIDES) {
		const entries = sideOf(node, side);
		if (entries.length > 0) sides[side] = entries;
	}
	return Object.keys(sides).length === 0 ? undefined : sides;
}

export function writtenSides(node: object, resolved?: ArenaRef): NodeTrivia | undefined {
	const site = sitedLeaf(node);
	if (site !== undefined) return sidesWhere((side) => siteSide(site, side));
	const built = resolved ?? arenaRefOf(node);
	if (built?.at === undefined) return triviaOf(node);
	return sidesWhere((side) => built.arena.tree.triviaSide(built.at, side));
}

/**
 * Turn a node into the plain data the native boundary accepts.
 *
 * The wrap surface carries accessor methods and `$with`; only data crosses
 * to napi. This copies the storage (`_`-keys) through and drops everything
 * callable. The render root's edges change (`rootEdges`), on the node that
 * holds its sides (`rootBearer`). A parsed node of
 * a live tree crosses as its coordinate alone,
 * which the render slices from the source the engine still holds and frames
 * with the sides its tree's trivia table gives it; one whose range holds a
 * write is read there instead. A built node crosses as its storage and the
 * sides it holds, and names the node it was rebuilt from (`$_layout.sides`)
 * for the sides it does not hold.
 */
export function toNodeData(node: AnyUntypedNode, view: KindView, owner?: object): AnyUntypedNode {
	return toNodeValue(node, view, rootEdges(node), true, rootBearer(node, view), true, owner) as AnyUntypedNode;
}

/**
 * `toNodeData` for data that will leave the tree it was read from: no
 * node crosses as its coordinate, so every node crosses as the slots its
 * reader gives, with its sides as data (`sidesOf`), the same in either
 * storage, and nothing in the result names the tree. An alias envelope and
 * its content are one parser node, whose sides the envelope holds.
 *
 * @throws when a coordinate it holds names a tree that is no longer live.
 */
export function toDetachedNodeData(node: AnyUntypedNode, view: KindView): AnyUntypedNode {
	return toNodeValue(node, view, rootEdges(node), false, rootBearer(node, view)) as AnyUntypedNode;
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
	const source = placeOf(node);
	if (source === undefined) return BOTH_EDGES;
	const arena = sourceTree(source)?.arena;
	return (arena === undefined ? source.index === 0 : arena.isRoot(source.index)) ? NO_EDGES : BOTH_EDGES;
}

/**
 * The node that takes a render root's edges: the root, unless it is an alias
 * envelope whose content is the same parser node (the content's coordinate
 * carries the envelope's display id, which the reader stamps only there), in
 * which case the content, whose coordinate names that node to the render,
 * takes the edges.
 */
function rootBearer(node: AnyUntypedNode, view: KindView): Record<string, unknown> | undefined {
	if (!isRecord(node)) return undefined;
	const evidence = evidenceOf(node, view);
	return evidence !== node && isAliasContent(node, evidence) ? evidence : node;
}

/** Whether `child` is the content of the alias envelope `holder`, the same parser node: its coordinate carries the envelope's display id. */
function isAliasContent(holder: Record<string, unknown>, child: unknown): child is Record<string, unknown> {
	return isRecord(child) && envelopeKindOf(child) === holder.$type;
}

/** The stored content that shares an envelope's parser row, regardless of its slot's name. */
export function aliasContentOf(holder: object): Record<string, unknown> | undefined {
	const data = holder as Record<string, unknown>;
	for (const key of Object.keys(data)) {
		const child = data[key];
		if (isStorageKey(key) && isAliasContent(data, child)) return child;
	}
	return undefined;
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
		if (placeOf(at) !== undefined || typeof at.$type !== 'number' || !view.isWrapper(at.$type)) return at;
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
 * it), a snapshot node's span, a snapshot root's
 * flanks as its read stamped them (`flanks`, opaque here), the node a built node takes its missing sides
 * and slots from (`sides`, a coordinate), and the edges whose neighbour
 * changed (`changed`), where its sides drop their layout runs. Absent when
 * the node has none of these.
 */
export interface NodeDataLayout {
	trivia?: unknown;
	units?: readonly unknown[];
	slots?: readonly unknown[];
	span?: PointSpanData;
	flanks?: number;
	sides?: Record<string, unknown>;
	changed?: ChangedEdges;
}

const DECIDED_LAYOUT_KEYS: ReadonlySet<string> = new Set(['at', 'trivia', 'units', 'slots', 'sides', 'changed']);

function setLayout<K extends keyof NodeDataLayout>(out: Record<string, unknown>, key: K, value: NodeDataLayout[K]): void {
	const layout = (out.$_layout ??= {}) as NodeDataLayout;
	layout[key] = value;
}

/** A coordinate crossing, with the edges whose neighbour changed. */
function coordinateCrossing(coordinate: Parameters<typeof plainCoordinate>[0], changed: ChangedEdges): Record<string, unknown> {
	return withChanged(plainCoordinate(coordinate), changed);
}

function withChanged(out: Record<string, unknown>, changed: ChangedEdges): Record<string, unknown> {
	if (changed.leading || changed.trailing) setLayout(out, 'changed', changed);
	return out;
}

const RENDERED_NODE = 'a node an engine renders';

function builtCrossing(arena: Arena, at: number, kind: unknown, changed: ChangedEdges): Record<string, unknown> {
	arena.refuseRender(at);
	arena.settle();
	return withChanged({ $node: at, $type: kind }, changed);
}

function assertTriviaHoldsTree(entries: readonly unknown[]): void {
	for (const entry of entries) if (isRecord(entry) && treeHandleOf(entry) !== undefined) assertHoldsTree(entry);
}

interface NodeValueTask {
	readonly value: unknown;
	readonly changed: ChangedEdges;
	readonly bearer: Record<string, unknown> | undefined;
	readonly sided: boolean;
	readonly holder: Record<string, unknown> | unknown[];
	readonly key: string | number;
	readonly slot: string | undefined;
}

interface NodeValueWalk {
	readonly view: KindView;
	readonly fold: boolean;
	readonly owner: object | undefined;
	readonly work: (NodeValueTask | (() => void))[];
	readonly path: Set<object>;
}

function toNodeValue(value: unknown, view: KindView, changed: ChangedEdges, fold: boolean, bearer?: Record<string, unknown>, sided = true, owner?: object): unknown {
	const root: Record<string, unknown> = {};
	const walk: NodeValueWalk = { view, fold, owner, work: [{ value, changed, bearer, sided, holder: root, key: 'value', slot: undefined }], path: new Set() };
	while (walk.work.length > 0) {
		const task = walk.work.pop()!;
		if (typeof task === 'function') task();
		else (task.holder as Record<string | number, unknown>)[task.key] = nodeValueStep(task, walk);
	}
	return root.value;
}

function nodeValueStep(task: NodeValueTask, walk: NodeValueWalk): unknown {
	const { view, fold, owner, work, path } = walk;
	const { value, changed, bearer, sided, slot } = task;
	if (Array.isArray(value)) {
		enterPath(path, value);
		work.push(() => path.delete(value));
		const out = value.map(() => undefined) as unknown[];
		const items: NodeValueTask[] = value.map((entry, index) => ({ value: entry, changed: NO_EDGES, bearer: isRecord(entry) ? evidenceOf(entry, view) : undefined, sided: true, holder: out, key: index, slot }));
		for (let at = items.length - 1; at >= 0; at -= 1) work.push(items[at]!);
		return out;
	}
	if (!isRecord(value)) return value;
	const bears = bearer === undefined || bearer === value;
	const edges = bears ? changed : NO_EDGES;
	if (owner !== undefined && slot !== undefined) refuseOtherEngine(RENDERED_NODE, value, owner);
	const built = arenaRefOf(value);
	if (fold && built?.at !== undefined && !isParsed(value)) return builtCrossing(built.arena, built.at, value.$type, edges);
	const at = coordinateOf(value);
	if (at !== undefined && (isCoordinate(value) || (fold && treeOf(value) !== undefined))) {
		if (fold) assertHoldsTree(value);
		const named = at as { readonly $node?: number; readonly $site?: CellSite };
		if (fold && typeof at.$treeHandle !== 'number' && named.$node !== undefined) return withChanged({ $node: named.$node, $site: named.$site, $span: { start: at.$span.start, end: at.$span.end }, $type: at.$type }, edges);
		if (typeof at.$treeHandle !== 'number') throw new Error(`the kind ${at.$type} node in ${slot === undefined ? 'the render root' : `slot ${slot}`} names no tree by its handle, so no render reads it`);
		return fold ? coordinateCrossing(at, edges) : nodeValueStep({ ...task, value: hydrateStored(value) }, walk);
	}
	enterPath(path, value);
	const out: Record<string, unknown> = {};
	const children: NodeValueTask[] = [];
	for (const key of Object.keys(value)) {
		if (!isDataKey(key) || key === '$_layout' || isStorageKey(key)) continue;
		if (key === '$text') {
			out.$text = nodeText(value);
			continue;
		}
		const raw = value[key];
		if (typeof raw !== 'function') out[key] = raw;
	}
	for (const [key, raw] of fold ? Object.keys(value).filter(isStorageKey).map((key): [string, unknown] => [key, value[key]]) : readStored(() => storedSlotValues(value))) {
		if (typeof raw === 'function') continue;
		out[key] = undefined;
		children.push({ value: raw, changed: bears ? NO_EDGES : changed, bearer: bears ? undefined : bearer, sided: fold || !isAliasContent(value, raw), holder: out, key, slot: key });
	}
	work.push(() => {
		finishNodeValue(value, out, edges, fold, sided, view);
		path.delete(value);
	});
	for (let index = children.length - 1; index >= 0; index -= 1) work.push(children[index]!);
	return out;
}

function finishNodeValue(value: Record<string, unknown>, out: Record<string, unknown>, edges: ChangedEdges, fold: boolean, sided: boolean, view: KindView): void {
	const entryOf = fold ? entryData : (entry: unknown): unknown => toNodeValue(entry, view, NO_EDGES, false);
	const given = (value as { readonly $_layout?: NodeDataLayout }).$_layout;
	for (const [key, held] of Object.entries(given ?? {})) {
		if (!DECIDED_LAYOUT_KEYS.has(key)) ((out.$_layout ??= {}) as Record<string, unknown>)[key] = held;
	}
	const slots = fold ? given?.slots : slotsOf(value);
	if (slots !== undefined && slots.length > 0) setLayout(out, 'slots', slots);
	const trivia = fold ? triviaOf(value) : sided ? sidesOf(value) : undefined;
	if (trivia != null) {
		if (fold) forEachTriviaList(trivia as TriviaSides<unknown>, assertTriviaHoldsTree);
		setLayout(out, 'trivia', mapSideEntries(trivia as TriviaSides<unknown>, entryOf));
	}
	const units = fold || sided ? unitSidesOf(value) : undefined;
	if (units !== undefined && units.length > 0) setLayout(out, 'units', mapUnitSides(units, entryOf));
	const source = fold ? placeOf(value) : undefined;
	if (source !== undefined && sourceTree(source) !== undefined) {
		setLayout(out, 'sides', plainCoordinate({ $treeHandle: source.treeHandle, $end: source.end, $span: source.span, $type: source.kind }));
	}
	const layout = out.$_layout as NodeDataLayout | undefined;
	if ((edges.leading || edges.trailing) && (layout?.trivia !== undefined || layout?.sides !== undefined)) setLayout(out, 'changed', edges);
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
