import type { CellSite } from './record-cell.ts';
import type { AnyUntypedNode, ErrorNode, NodeMarker, NodeTrivia, NodeCoordinate, Pending, TriviaEntry, TriviaFacts, UnitSidesWire, WireNode } from '@sittir/types';
import { keepsSource, mapTriviaEntries, TRIVIA_SIDES, type TriviaSides } from './trivia.ts';
import { arenaOf, coordinateOf, couldHold, inOwnWrappers, isSameItem, nameEdit, PLAIN_KINDS, plainCoordinate, refuseErrorEntry, refuseReleasedCoordinate, setTriviaOf, setUnitSides, sideOf, sideEntries, sitedLeaf, slotOf, slotSeparatorOf, tableAt, textOf, toDetachedNodeData, toNodeData, treeHandleOf, triviaOf, unitSideEntries, writtenSides, type SideEntries } from './node-data.ts';
import { ERROR_KIND_ID } from './error-kind.ts';
import { engineArenaOf as handleArena, currentHandle, editorOf, engineOf, handleOf, hydrateOn, hydrateStored, inEngine, isLive, NO_ENGINE, renderText, treeArena, type EngineHandle, type TreeEngineHandle, type ViewNode, admitEngines } from './engine-scope.ts';
import { Delimiter } from './delimiter.ts';
import { isCoordinate, readNode, type ReadIdentity, type TreeHandle, type TriviaSideName } from './read.ts';
import { undoIfFillFails } from './list-fills.ts';
import { flanksLeft } from './flanks.ts';
import { childView, hydrateWith, isTypedNode, linked, linkOf, opaqueText, readChild, refusePartOfOpaque, standsAt, storedSlotRead, viewsOf, wasReadAt, type WrapNode } from './stored-slot.ts';
import { objectDispose, objectsOf, type NodeData, type SlotChange } from './object-storage.ts';
import { TREE, treeOf, treeTokenOf } from './tree-token.ts';
import { NODE_BRAND } from './node-brand.ts';
import { spelledForm } from './interior.ts';
import { refuseInnerSide, triviaEntryOf } from './trivia-entry.ts';
import { readingStored, spelledMember } from './spelled.ts';
import { snapshotOf } from './snapshot.ts';
import { refuseJSON } from './json-refusal.ts';
import { nodeEquals } from './equals.ts';
import { cacheOf, chosenSeparatorOf, recordSlot, recordSlots, rowTrivia, storedSlotValues } from './record-view.ts';
import { draftInScope } from './draft.ts';
import type { ListChange } from './draft-list.ts';
import { calledOn, dataOf, HANDLE, INPUT, isHandle, isObjectNode, isRecordPosition, optionSetter, RECEIVER, receiverOf, refuseExpired, SELF, setterOf, type Held, type LeafHandle, type ObjectLink, type Received, type RecordHandle, type RecordPosition, type WithMembers } from './handle.ts';
import { builtLeafOf, arenaRefOf, refuseReleasedLeaf, siteOf } from './built-ref.ts';
import { builtRecordOf, holdSideEntries, isArenaNode, isFlagPlace, isVerbatimPlace, patchCell, patchFlag, patchList, refuseArenaEntries, sideEntryOf, storeListOptions, type Arena, type BuiltDraft, type BuiltPlaceRow, patchCount } from './built-arena.ts';

export { Delimiter } from './delimiter.ts';
export { fillsSlot, refuseLostArm } from './arm-check.ts';
export { BLANK_KIND_ID, blankArmRead, blankArmStored } from './blank-arm.ts';
export { refuseJSON } from './json-refusal.ts';
export { readStored, spelledMember } from './spelled.ts';
import { EMPTY as NO_HOISTED_ITEMS, type HoistHop } from './hoist-read.ts';
export { hoistRead, type HoistHop } from './hoist-read.ts';
export { ERROR_KIND_ID, ERROR_KIND_NAME } from './error-kind.ts';
export type { ErrorNode };

type Scoped = <R>(fn: () => R) => R;

const NO_SAVE_ENGINE = 'node has no engine; write it with engine.write(path, node)';

/**
 * The items a list setter or list builder was called with: its arguments, the one array it was called with in their
 * place, or, given its items key, the items of the one config it was called with.
 *
 * @param items - The call's rest arguments, after any leading options.
 * @param key - The items key of the list kind's config, for a builder that takes its config.
 * @returns The item list.
 */
export function restItems<A extends readonly unknown[]>(items: A): A {
	return items.length === 1 && Array.isArray(items[0]) ? (items[0] as unknown as A) : items;
}

function queryOf(handle: EngineHandle, node: object): object {
	if (!isLive(handle.current)) throw new Error('query: engine disposed; parse the source again with a live engine');
	return handle.current.query(node);
}

type Positioned = { readonly $tree: TreeHandle };

export { handleOf };

export function handleQuery(this: Positioned): object {
	const handle = handleOf(this);
	if (handle === undefined) throw new Error(NO_ENGINE);
	return queryOf(handle, this);
}

export function handleSnapshot(this: object): unknown {
	if (coordinateOf(this) === undefined) throw new Error('$snapshot: this node holds no parsed tree: it was changed after it was read');
	return snapshotOf(this);
}

export function handleRender(this: Positioned): string {
	return renderText(handleOf(this), this);
}

export function handleSave(this: object, path: string): Pending {
	const engine = engineOf(this);
	if (engine === undefined) throw new Error(NO_SAVE_ENGINE);
	if (!isLive(engine)) throw new Error('engine disposed; write it through a live engine');
	return engine.write(path, this as AnyUntypedNode);
}
export function handleToString(this: { $render(): string }): string {
	return this.$render();
}

export function handleEngine(this: Positioned): EngineHandle['current'] | undefined {
	return handleOf(this)?.current;
}

export function callSetter(members: WithMembers, setter: string, args: readonly unknown[]): unknown {
	const node = receiverOf(members, `$with.${setter}`);
	return setterOf(handleOf(node))(node, setter, args);
}

export function handleUpdate(this: object | undefined, callback: unknown): void {
	const node = calledOn(this, '$update');
	editorOf(node).updateDraft(node, callback);
}

export function handleWithEdits(this: object | undefined, callback: unknown): object {
	const node = calledOn(this, '$withEdits');
	return editorOf(node).withDraft(node, callback);
}

export function triviaWith(this: Received<object> | undefined, sides: unknown): object {
	const node = receiverOf(this, '$trivia.with');
	return editorOf(node).withDraft(node, (draft: { readonly $trivia: { with(sides: unknown): void } }) => draft.$trivia.with(sides));
}

export function leafLeading(this: Received<LeafHandle>, ...items: unknown[]): AnyUntypedNode | readonly TriviaEntry[] {
	const node = receiverOf(this, '$trivia.leading');
	return triviaSide(node, handleOf(node), 'leading', items);
}

export function leafTrailing(this: Received<LeafHandle>, ...items: unknown[]): AnyUntypedNode | readonly TriviaEntry[] {
	const node = receiverOf(this, '$trivia.trailing');
	return triviaSide(node, handleOf(node), 'trailing', items);
}

export function leafInner(this: Received<LeafHandle>, ...items: unknown[]): AnyUntypedNode | readonly TriviaEntry[] {
	const node = receiverOf(this, '$trivia.inner');
	return triviaInner(node, handleOf(node), items);
}

export function objectLeading(this: Received<Held>, ...items: unknown[]): AnyUntypedNode | readonly TriviaEntry[] {
	const node = receiverOf(this, '$trivia.leading');
	return triviaSide(node, node[HANDLE], 'leading', items);
}

export function objectTrailing(this: Received<Held>, ...items: unknown[]): AnyUntypedNode | readonly TriviaEntry[] {
	const node = receiverOf(this, '$trivia.trailing');
	return triviaSide(node, node[HANDLE], 'trailing', items);
}

export function objectInner(this: Received<Held>, ...items: unknown[]): AnyUntypedNode | readonly TriviaEntry[] {
	const node = receiverOf(this, '$trivia.inner');
	return triviaInner(node, node[HANDLE], items);
}

export function objectRender(this: Held): string {
	return renderText(this[HANDLE], this);
}

export function objectEngine(this: Held): EngineHandle['current'] | undefined {
	return this[HANDLE]?.current;
}

function objectQuery(this: Held): object {
	const handle = this[HANDLE];
	if (handle === undefined) throw new Error(NO_ENGINE);
	return queryOf(handle, this);
}

export function objectText(this: Held): string {
	return textOf(this[INPUT]);
}

function positionIn({ $_layout: layout }: NodeData): { readonly at: unknown } | undefined {
	return layout?.at === undefined ? undefined : { at: layout.at };
}

export function showPosition(node: object): void {
	const read = node as { -readonly [K in keyof Held]: Held[K] } & { $_layout?: unknown; $query?: unknown; $snapshot?: unknown };
	read.$_layout = positionIn(read[INPUT]);
	if (read[HANDLE] === undefined) return;
	read.$query = objectQuery;
	read.$snapshot = handleSnapshot;
}

export function leafView(data: NodeData, handle: EngineHandle | undefined, route: ObjectLink | null): Held & { $trivia: object } {
	const node = {
		$type: data.$type,
		$_layout: positionIn(data),
		$link: route,
		$text: objectText,
		$render: objectRender,
		toString: handleToString,
		toJSON: refuseJSON,
		$equals: nodeEquals,
		$trivia: undefined as unknown as object,
		$engine: handle && objectEngine,
		$update: handleUpdate,
		[HANDLE]: handle,
		[INPUT]: data,
		[Symbol.dispose]: objectDispose
	};
	node.$trivia = { leading: objectLeading, trailing: objectTrailing, [RECEIVER]: node };
	return node;
}

export function interiorLeafView(data: NodeData, handle: EngineHandle | undefined, route: ObjectLink | null): object {
	const { $trivia: _trivia, ...node } = leafView(data, handle, route);
	return Object.assign(node, { [SELF]: node });
}

export function errorView(data: NodeData, handle: EngineHandle | undefined, route: ObjectLink | null): object {
	const node = leafView(data, handle, route);
	if (coordinateOf(data) !== undefined) showPosition(node);
	if (data.$errors !== undefined) Object.assign(node, { $errors: data.$errors });
	return node;
}

function editing<R>(node: object, handle: EngineHandle | undefined, make: () => R): R {
	const storage = handle?.arena ?? handle?.objects;
	return storage === undefined ? make() : storage.editing(node, make);
}

export function rebuilt<R>(source: object, handle: EngineHandle | undefined, build: () => R): R {
	return editing(source, handle, () => rebuiltNode(source, handle, build));
}

function rebuiltNode<R>(source: object, handle: EngineHandle | undefined, build: () => R): R {
	const node = source as AnyUntypedNode;
	const result = handle === undefined ? build() : inEngine(handle, build);
	if (!isNode(result)) return result;
	if ((result as object) !== node) nameEdit(result, node);
	const inner = sideOf(result, 'inner');
	if (inner.length > 0 && !isEmptyNode(result)) {
		const facts = handle?.current.trivia;
		const filled = isEmptyNode(node);
		if ((filled || facts?.innerRegions.has(node.$type) === false) && inner.some((entry) => typeof entry !== 'number')) {
			throw new Error(`trivia: ${facts?.kindName(node.$type) ?? String(node.$type)} holds inner comments; move them to leading/trailing on the new child`);
		}
		if (filled) writeTrivia(result, { inner: [] });
	}
	return handle === undefined ? result : handle.settle(result);
}

type StoredSlots = Readonly<Record<string, unknown>>;

export function isEmptyNode(node: AnyUntypedNode): boolean {
	const facts = engineOf(node)?.trivia;
	return storesNothingIn(node, typeof node.$type === 'number' ? facts?.innerRegions.get(node.$type) : undefined, facts?.namedUnits);
}

export function storesNothingIn(node: AnyUntypedNode, region: readonly string[] | undefined, namedUnits?: ReadonlySet<number>): boolean {
	const owns = (value: unknown): boolean => {
		if (typeof value === 'number') return namedUnits?.has(value) ?? true;
		if (value === null || value === undefined) return false;
		if (typeof value === 'object' && !isNode(value) && Symbol.iterator in value) return [...(value as Iterable<unknown>)].some(owns);
		return true;
	};
	const counted = (key: string): boolean => key.charCodeAt(0) === 95 && (region === undefined || region.includes(key));
	return opaqueText(node) === undefined && !storedSlotValues(node).some(([key, value]) => counted(key) && owns(value));
}

const scopedBy = (handle: EngineHandle | undefined): Scoped => (handle === undefined ? (fn) => fn() : (fn) => inEngine(handle, fn));

export function writeTrivia(node: object, trivia: NodeTrivia): void {
	refuseErrorEntry(node);
	if (trivia.inner !== undefined && trivia.inner.length > 0 && !isEmptyNode(node as AnyUntypedNode)) {
		const { $type } = node as AnyUntypedNode;
		throw new Error(`trivia: ${engineOf(node)?.trivia.kindName($type) ?? String($type)} is not empty; attach to a child with leading/trailing`);
	}
	const sited = sitedLeaf(node);
	const leaf = sited === undefined ? undefined : builtLeafOf(sited);
	if (sited !== undefined && leaf !== undefined) {
		refuseReleasedLeaf(sited, leaf.arena);
		const [holder, word, item] = siteOf(sited.$site);
		writeSiteSides(leaf.arena, [holder!, word!, item!], sited, trivia, wireSides(node, trivia));
		return;
	}
	const at = tableAt(node);
	if (at === undefined) {
		refuseArenaEntries(trivia);
		if (isObjectNode(node)) return objectsOf(node[HANDLE]).writeSides(node, trivia as TriviaSides<unknown>);
		const own = triviaOf(node);
		setTriviaOf(node as AnyUntypedNode, own === undefined ? trivia : { ...own, ...trivia });
		return;
	}
	const wired = wireSides(node, trivia);
	const read = liveIdentityOf(at.tree, node);
	for (const side of TRIVIA_SIDES) {
		const entries = trivia[side];
		const wire = wired[side];
		if (entries === undefined || wire === undefined) continue;
		at.tree.writeTriviaSide(at.index, read, side, wire, node);
		holdSideEntries(at.tree, `${at.index}:${side}`, namedEntries(at.tree, entries, wire));
	}
}

function liveIdentityOf(tree: TreeHandle, node: object): ReadIdentity | undefined {
	if (tree.arena !== undefined) return tree.arena.readOfView(node);
	refuseExpired(node);
	return undefined;
}

export function leafWireSides(leaf: object): TriviaSides<WireNode> | undefined {
	const own = writtenSides(leaf);
	return own === undefined ? undefined : wireSides(leaf, own);
}

function wireSides(node: object, trivia: NodeTrivia): TriviaSides<WireNode> {
	return mapTriviaEntries(trivia as TriviaSides<TriviaEntry>, (entries, side) => entries.map(entryWire(node, side)));
}

function namedEntries(tree: TreeHandle, entries: readonly TriviaEntry[], wire: readonly WireNode[]): readonly TriviaEntry[] {
	return tree.arena === undefined ? entries.filter((_, item) => isCoordinate(wire[item])) : entries;
}

function writeSiteSides(arena: Arena, [holder, word, item]: readonly [holder: number, word: number, item: number], leaf: object, trivia: NodeTrivia, wired: TriviaSides<WireNode>): void {
	for (const side of TRIVIA_SIDES) {
		const entries = trivia[side];
		const wire = wired[side];
		if (entries === undefined || wire === undefined) continue;
		arena.writeLeafSide(holder, word, item, side, wire, leaf);
		holdSideEntries(arena.tree, `${holder}.${word}.${item}:${side}`, entries);
	}
}

export function writeUnitSides(node: object, units: readonly UnitSidesWire[]): void {
	const at = tableAt(node);
	if (at?.tree.writeUnitSides === undefined) {
		for (const unit of units) refuseArenaEntries(unit);
		if (isObjectNode(node)) objectsOf(node[HANDLE]).writeUnitSides(node, units);
		else setUnitSides(node, units);
		return;
	}
	const named: TriviaEntry[] = [];
	const wired = units.map((unit) => ({
		...unit,
		...mapTriviaEntries(unit as TriviaSides<TriviaEntry>, (entries, side) => {
			const wire = entries.map(entryWire(node, side, unit));
			named.push(...namedEntries(at.tree, entries, wire));
			return wire;
		})
	}));
	at.tree.writeUnitSides(at.index, liveIdentityOf(at.tree, node), wired, node);
	holdSideEntries(at.tree, `${at.index}:units`, named);
}

function entryWire(node: object, side: TriviaSideName, unit?: UnitSidesWire): (entry: TriviaEntry) => WireNode {
	const tree = treeOf(node);
	const built = arenaRefOf(node)?.arena;
	const arena = built ?? (tree === undefined ? undefined : treeArena(tree));
	const holder = built?.engine() ?? engineOf(node);
	let held: ReadonlySet<number | undefined> | undefined;
	const isOwn = (entry: object): boolean => {
		held ??= new Set((unit === undefined ? sideEntries(node, side) : unitSideEntries(node, unit.slot, unit.item, side)).entries.map((each) => (typeof each === 'object' ? treeHandleOf(each) : undefined)));
		if (held.has(treeHandleOf(entry)) && treeTokenOf(entry) === treeTokenOf(node)) return true;
		const link = isObjectNode(node) ? linkOf(node) : null;
		return wasReadAt(entry, unit === undefined || link === null ? link : linked(link, unit.slot, unit.item), side);
	};
	return (entry) => {
		if (typeof entry === 'number') return entry;
		if (arena === undefined) refuseExpired(entry);
		const named = sideEntryOf(entry, arena, holder);
		if (named === undefined) return toNodeData(snapshotOf(entry) as AnyUntypedNode, PLAIN_KINDS);
		if (arena !== undefined) return named;
		if (isOwn(entry) || (holder !== undefined && keepsSource(holder.trivia, entry.$type as number))) return plainCoordinate(named as NodeCoordinate) as unknown as WireNode;
		return toDetachedNodeData(entry as AnyUntypedNode, PLAIN_KINDS);
	};
}

function triviaWriter(target: object, handle: EngineHandle | undefined) {
	const node = target as AnyUntypedNode;
	if (handle === undefined) throw new Error(NO_ENGINE);
	const facts: TriviaFacts = handle.current.trivia;
	const scoped = scopedBy(handle);
	const kind = (): string => facts.kindName(node.$type) ?? String(node.$type);
	const read = (side: TriviaSideName): readonly TriviaEntry[] => entryViews(node, handle, sideEntries(node, side), side);
	const write = (side: TriviaSideName, items: readonly unknown[]): AnyUntypedNode => {
		writeTrivia(node, { [side]: scoped(() => items.map((item) => triviaEntryOf(item, handle.current))) });
		return node;
	};
	const inner = (items: readonly unknown[]): AnyUntypedNode | readonly TriviaEntry[] => {
		refuseInnerSide(facts, kind());
		return items.length === 0 ? read('inner') : write('inner', items);
	};
	return {
		set: (side: TriviaSideName, items: readonly unknown[]): AnyUntypedNode => {
			if (side === 'inner') refuseInnerSide(facts, kind());
			return write(side, items);
		},
		side: (position: 'leading' | 'trailing', items: readonly unknown[]): AnyUntypedNode | readonly TriviaEntry[] =>
			items.length === 0 ? read(position) : write(position, items),
		inner
	};
}

export function setSides(node: object, handle: EngineHandle, sides: TriviaSides<unknown>): void {
	const writer = triviaWriter(node, handle);
	for (const side of TRIVIA_SIDES) if (sides[side] !== undefined) writer.set(side, sides[side]);
}

export function sideRead(node: object, handle: EngineHandle, side: TriviaSideName): readonly TriviaEntry[] {
	const writer = triviaWriter(node, handle);
	return (side === 'inner' ? writer.inner([]) : writer.side(side, [])) as readonly TriviaEntry[];
}

export function unitSideRead(node: object, handle: EngineHandle, slot: string, item: number, side: TriviaSideName): readonly TriviaEntry[] {
	return entryViews(node, handle, unitSideEntries(node, slot, item, side), side, (link) => linked(link, slot, item));
}

function entryViews(node: object, handle: EngineHandle, { entries, tree }: SideEntries, side: TriviaSideName, holderIn = (link: ObjectLink): ObjectLink => link): readonly TriviaEntry[] {
	if (handle.arena === undefined && isObjectNode(node)) {
		const link = linkOf(node);
		return viewsOf(entries, handle, link === null ? null : holderIn(link), side, (handle as TreeEngineHandle).view) as readonly TriviaEntry[];
	}
	const hydrated = entries.map((entry) => hydrateTriviaEntry(entry, tree));
	return hydrated.every((entry, at) => entry === entries[at]) ? entries : hydrated;
}

export function hydrateTriviaEntry(entry: unknown, tree?: TreeHandle): TriviaEntry {
	if (isCoordinate(entry)) return hydrateStored(entry) as TriviaEntry;
	const from = tree ?? (typeof entry === 'object' && entry !== null && !isTypedNode(entry) ? treeOf(entry) : undefined);
	return (from === undefined ? entry : hydrateOn(from, entry)) as TriviaEntry;
}

export function patchesByCopy(source: object): boolean {
	const handle = currentHandle();
	return handle?.verifyStored === undefined && (isObjectNode(source) || arenaRefOf(source)?.at !== undefined);
}

export type { NodeData, SlotChange } from './object-storage.ts';

export function setSlot(source: object, kind: number, kindName: string, at: number, accessor: string, key: string, value: unknown): object {
	admitEngines(currentHandle(), kindName, accessor, value);
	return setSlots(source, kind, [{ at, key, value }]);
}

export function setListOptions(source: object, kind: number, delimiter: number | undefined, separator: number | undefined): object {
	return setSlots(source, kind, NO_CHANGES, [delimiter, separator]);
}

const NO_CHANGES: readonly SlotChange[] = [];

export function setSlots(source: object, kind: number, changes: readonly SlotChange[], listOptions?: readonly [delimiter: number | undefined, separator: number | undefined], shown?: SlotChange): object {
	const handle = currentHandle();
	if (changes.length > 0) refusePartOfOpaque(source, (key) => changes.some((change) => change.key === key));
	if (isObjectNode(source)) return handle?.arena === undefined ? objectsOf(handle).setSlots(source, kind, changes, listOptions, shown?.value) : source;
	const arena = handleArena(handle);
	return arena.scope(() => {
		const record = arena.copy(source, kind);
		const flanks = changes.length === 0 ? undefined : arena.flanksAt(record.at);
		const left = flanks === undefined ? undefined : flanksLeft(flanks, source, changes);
		if (left !== flanks) arena.setFlanks(record.at, left);
		const places = arena.placesOf(kind);
		for (const { at, value } of changes) setPlace(arena, record, places[at]!, value);
		if (changes.length > 0 && opaqueText(source) !== undefined) setPlace(arena, record, places.find(isVerbatimPlace)!, undefined);
		if (listOptions !== undefined) storeListOptions(arena, record, ...listOptions);
		return shown === undefined ? arena.view(record) : arena.view(record, places[shown.at]![0] as number, shown.value);
	});
}

function setPlace(arena: Arena, record: BuiltDraft, place: BuiltPlaceRow, value: unknown): void {
	if (place.length === 1) patchCount(record, place[0], value);
	else if (isFlagPlace(place)) patchFlag(record, place[0], 2 ** place[1], value);
	else if (place[0] !== 'side') {
		if (!place[1]) patchCell(arena, record, place[0], value);
		else patchList(arena, record, place[0], value as readonly unknown[] | ListChange);
	}
}

/** How a query names a read node: the handle its coordinate names it by. */
export type NodeAddress = { readonly handle: number } | { readonly $node: number; readonly $site?: CellSite };

/** The address a query names `node` by; `undefined` for a node no read gave. */
export function nodeAddressOf(node: AnyUntypedNode): NodeAddress | undefined {
	const named = coordinateOf(node);
	if (named === undefined) return undefined;
	refuseReleasedCoordinate(node, named);
	return coordinateAddress(named);
}

export function coordinateAddress(coordinate: NodeCoordinate): NodeAddress {
	const { $node, $site } = coordinate as { readonly $node?: number; readonly $site?: CellSite };
	if ($node === undefined) return { handle: coordinate.$treeHandle };
	return $site === undefined ? { $node } : { $node, $site };
}

/** `node.$has(name)`: whether the slot `name` holds a value on this node, read through the node's own getter, so object and arena storage answer alike. Where the slot decides which shape a node has, a true answer narrows the node to its present shape and a false one to its absent shape. */
export function hasSlot(this: object, name: string): boolean {
	if (opaqueText(this) !== undefined) return false;
	const read = (this as Readonly<Record<string, unknown>>)[name];
	return typeof read === 'function' && (read as () => unknown).call(this) !== undefined;
}

/** `node.$trivia.leading(...)` and `.trailing(...)`: set the position and return the node, or read it with no items. */
export function triviaSide(
	node: object,
	handle: EngineHandle | undefined,
	position: 'leading' | 'trailing',
	items: readonly unknown[]
): AnyUntypedNode | readonly TriviaEntry[] {
	return triviaWriter(node, handle).side(position, items);
}

/** `node.$trivia.inner(...)`: the inner side of a kind with an inner site. */
export function triviaInner(
	node: object,
	handle: EngineHandle | undefined,
	items: readonly unknown[]
): AnyUntypedNode | readonly TriviaEntry[] {
	return triviaWriter(node, handle).inner(items);
}

export function applySetter(args: readonly unknown[], set: (...args: never[]) => unknown): unknown {
	return (set as (...values: readonly unknown[]) => unknown)(...args);
}

export function handleTrivia(node: RecordPosition, wrap: (data: object, tree: TreeHandle) => unknown, side: string, items: readonly unknown[]): unknown {
	if (node.$tree.arena === undefined) return rowTrivia(node, wrap, side, items);
	const handle = handleOf(node);
	return side === 'inner' ? triviaInner(node, handle, items) : triviaSide(node, handle, side as 'leading' | 'trailing', items);
}

interface ElementConfig {
	readonly keys?: readonly string[];
	readonly make: (config: never) => unknown;
	readonly wrapper?: { readonly kind: number; readonly content: string; readonly place?: (item: unknown) => unknown };
}

interface ListSlotSpec {
	readonly slot: string;
	readonly kind: number;
	readonly items: string;
	readonly nests?: boolean;
	readonly optional: boolean;
	readonly empty?: () => unknown;
	readonly make: (...args: never[]) => unknown;
	readonly element?: ElementConfig;
	readonly forms?: readonly number[];
	readonly units?: readonly number[];
	readonly arrays?: true;
	readonly place?: (value: unknown, itemsOf: number) => unknown;
	readonly inner?: number;
	readonly alone?: readonly number[];
}

type Members = Record<string, (...args: unknown[]) => unknown>;

const READONLY_ARRAY_METHODS = [
	'at',
	'concat',
	'entries',
	'every',
	'filter',
	'find',
	'findIndex',
	'findLast',
	'findLastIndex',
	'flat',
	'flatMap',
	'forEach',
	'includes',
	'indexOf',
	'join',
	'keys',
	'lastIndexOf',
	'map',
	'reduce',
	'reduceRight',
	'slice',
	'some',
	'toReversed',
	'toSorted',
	'toLocaleString',
	'toSpliced',
	'toString',
	'values',
	'with'
] as const satisfies readonly (keyof ReadonlyArray<unknown>)[];

type ObjectMembers = 'length' | number | typeof Symbol.iterator | typeof Symbol.unscopables;
const readonlyArrayCovered: [Exclude<keyof ReadonlyArray<unknown>, (typeof READONLY_ARRAY_METHODS)[number] | ObjectMembers>] extends [never]
	? true
	: false = true;
void readonlyArrayCovered;

export const LIST_VIEW_MEMBERS: readonly string[] = [...READONLY_ARRAY_METHODS, 'length'];

function decorationIn(node: object, decoration: ListViewWrapper['decorations'][number]): unknown {
	if (typeof decoration === 'string') return (node as Members)[decoration]!.call(node);
	return isObjectNode(node) ? node[INPUT][decoration.storage] : storedSlotRead(node, decoration.accessor, decoration.storage, decoration.many);
}

function isPlainWrapper(item: unknown, wrapper: ListViewWrapper): item is object {
	return typeof item === 'object' && item !== null && (item as { $type?: unknown }).$type === wrapper.kind && !wrapper.decorations.some((decoration) => holdsDecoration(decorationIn(item, decoration)));
}

const collapseWrapper = (item: unknown, wrapper: ListViewWrapper | undefined): unknown => (wrapper !== undefined && isPlainWrapper(item, wrapper) ? (item as Members)[wrapper.content]!.call(item) : item);

/** The items of a list view: its elements, each wrapper that carries only its content read as that content. */
export function listItems(elements: readonly unknown[], wrapper: ListViewWrapper | undefined): readonly unknown[] {
	return wrapper === undefined ? elements : elements.map((element) => collapseWrapper(element, wrapper));
}

/** The `ReadonlyArray` methods of a list node but `toString`: `Array.prototype`'s own, which read the node's own elements. */
type ListMethod = (this: ArrayLike<unknown>, ...args: never[]) => unknown;

export const LIST_METHODS = Object.fromEntries(
	READONLY_ARRAY_METHODS.filter((name) => name !== 'toString').map((name) => [name, Array.prototype[name] as ListMethod] as const)
) as Readonly<Record<Exclude<(typeof READONLY_ARRAY_METHODS)[number], 'toString'>, ListMethod>>;

/** The iterator member of a list node. */
export const listIterator: (this: ArrayLike<unknown>) => ArrayIterator<unknown> = Array.prototype.values;

export { holdListItems, holdReadItems } from './list-fills.ts';
import { holdListItems, holdReadItems, holdsDecoration, type ListViewWrapper } from './list-fills.ts';

type Indexed = Record<number, unknown>;

export function holdBuiltItems(node: object, key: string, view: ViewNode, given: unknown, contents?: unknown, wrapper?: ListViewWrapper): void {
	const list = node as Held;
	const link = list.$link!;
	if (isObjectNode(given)) return given.$link === link.link ? holdListItems(node, given as unknown as ArrayLike<unknown>) : holdMovedItems(list, link, given, view);
	const stored = storedElements(list[INPUT][key]);
	const [nodes, shown] = [storedElements(given), storedElements(contents)];
	for (let item = 0; item < stored.length; item++) {
		const own = nodes[item];
		const member = standsAt(own, link, key, item) ? own : childView(stored[item], list[HANDLE], linked(link, key, item), view);
		(node as Indexed)[item] = wrapper === undefined ? member : contentIn(member, shown[item], wrapper);
	}
}

function contentIn(member: unknown, content: unknown, wrapper: ListViewWrapper): unknown {
	const held = isObjectNode(member) && isObjectNode(content) && content.$link?.link === member.$link;
	return held && isPlainWrapper(member, wrapper) ? content : collapseWrapper(member, wrapper);
}

function holdMovedItems(list: Held, link: ObjectLink, given: Held, view: ViewNode): void {
	const from = given.$link!;
	const routeOf = (at: ObjectLink): ObjectLink => (at === from ? link : linked(routeOf(at.link!), at.key, at.item));
	const items = given as unknown as ArrayLike<unknown>;
	for (let item = 0; item < items.length; item++) {
		const own = items[item];
		(list as unknown as Indexed)[item] = isObjectNode(own) ? view(own[INPUT], list[HANDLE], routeOf(own.$link!)) : own;
	}
}

export function holdOwnedItems<N extends object>(node: N, key: string, count: string, list: object | undefined, view: ViewNode, given?: unknown, read?: ListViewWrapper | ((this: N) => readonly unknown[])): void {
	if (list === undefined) return;
	if (isRecordPosition(list)) return holdListItems(node, list as unknown as ArrayLike<unknown>);
	const owner = node as N & Held;
	const link = owner.$link ?? null;
	if (link !== null && standsAt(given, link, key, -1)) return holdListItems(node, given as unknown as ArrayLike<unknown>);
	if (link !== null && isObjectNode(given) && given[INPUT] === list && given.$link != null) {
		const moved = view(given[INPUT], owner[HANDLE], linked(link, key, -1), given);
		owner.$cache = { [key]: moved };
		return holdListItems(node, moved as unknown as ArrayLike<unknown>);
	}
	holdReadItems(node, typeof read === 'function' ? read : () => listItems(viewsOf(storedElements((list as StoredSlots)[count]), owner[HANDLE], link === null ? null : linked(link, key, -1), count, view), read));
}

export function ownedList(stored: unknown): object | undefined {
	if (typeof stored !== 'object' || stored === null) return undefined;
	return isCoordinate(stored) ? (readChild(stored) as object) : dataOf(stored);
}

export function listLength(list: object | undefined, count: string): number {
	if (list === undefined) return 0;
	return isRecordPosition(list) ? (list as unknown as ArrayLike<unknown>).length : storedElements((list as StoredSlots)[count]).length;
}

/** What an owner knows of the list it holds: the list itself, hydrated by `hydrate` when it is a read stub, and its stored elements (undefined while the stub cannot be read). */
export interface OwnerView {
	readonly list: Record<string, unknown> | undefined;
	readonly stored: readonly unknown[] | undefined;
	readonly length: number | undefined;
}

export function ownerView(stored: unknown, count: string, hydrate?: (list: object) => unknown): OwnerView {
	const list = stored as (object & Partial<AnyUntypedNode>) | null | undefined;
	if (list == null) return { list: undefined, stored: [], length: 0 };
	const source = !isCoordinate(list) && (count in list || isArenaNode(list) || !isRecordPosition(list)) ? list : hydrate?.(list);
	if (source === undefined) return { list: undefined, stored: undefined, length: undefined };
	const held = dataOf(source as object) as Record<string, unknown>;
	if (isRecordPosition(source)) return { list: held, stored: undefined, length: held.length as number };
	const items = storedElements(held[count]);
	return { list: held, stored: items, length: items.length };
}

/** The elements a list stores: its array, or the one element it holds, or none. */
export function storedElements(stored: unknown): readonly unknown[] {
	return Array.isArray(stored) ? stored : stored == null ? [] : [stored];
}

/** The elements a list reads through its own reader, none for an absent list. */
export function ownerElements(list: unknown, reader: string): readonly unknown[] {
	if (list == null) return [];
	if (Array.isArray(list)) return list;
	const read = (list as Record<string, unknown>)[reader] as ((this: object) => readonly unknown[] | undefined) | undefined;
	return read?.call(list) ?? [];
}

export function listElementsHop(owner: string | undefined, reader: string): HoistHop {
	return function (this: never) {
		const elements = ownerElements(owner === undefined ? this : (this as Record<string, () => unknown>)[owner]!.call(this), reader);
		return elements.length === 0 ? NO_HOISTED_ITEMS : Object.freeze([...elements]);
	};
}

/** A list option the owner reads from its list, or the option's default. */
export function listOption(list: unknown, key: string, fallback: unknown): unknown {
	const held = list as Record<string, unknown> | null | undefined;
	return (isRecordPosition(held) ? (held as Record<string, unknown>)[key] : held?.[`_${key}`]) ?? fallback;
}

export function listSeparatorOf(node: object, fallback?: unknown): unknown {
	return chosenSeparatorOf(node) ?? slotSeparatorOf(node) ?? (treeTokenOf(node) === undefined ? fallback : undefined);
}

export const isGroupConfig = (value: unknown, keys: readonly string[]): boolean =>
	typeof value === 'object' &&
	value !== null &&
	!('$type' in value) &&
	Object.keys(value).length > 0 &&
	Object.keys(value).every((key) => keys.includes(key));

export function toElement(item: unknown, element: ElementConfig): unknown {
	const make = element.make as (config: unknown) => unknown;
	if (element.keys !== undefined && isGroupConfig(item, element.keys)) return make(item);
	const wrapper = element.wrapper;
	return wrapper === undefined || isNodeOfKind(item, wrapper.kind) ? item : make({ [wrapper.content]: wrapper.place === undefined ? item : wrapper.place(item) });
}

const convertElements = (args: readonly unknown[], element: ElementConfig | undefined): readonly unknown[] => {
	if (element === undefined) return args;
	return args.map((item) => toElement(item, element));
};

/**
 * A list slot's `$with` setter. No arguments clear an optional slot or build the empty list; an empty
 * array does the same, except that it builds the empty form (`empty`) of an optional slot whose list has
 * one. One argument that is the list itself (or `undefined`) sets it as it is. Anything else is the
 * list's items, set on the list the slot holds or, where it holds none, building one.
 */
export function listSlotWith(
	node: object,
	args: readonly unknown[],
	spec: ListSlotSpec,
	set: (...args: never[]) => unknown
): unknown {
	const run = set as (...args: unknown[]) => unknown;
	return (args.length === 0 && (spec.optional || spec.arrays === true)) || leavesOut(args, spec) ? run() : run(listSlotValue(args, spec, node, spec.slot));
}

const isEmptyArray = (args: readonly unknown[]): boolean => args.length === 1 && Array.isArray(args[0]) && args[0].length === 0;

const leavesOut = (args: readonly unknown[], spec: Omit<ListSlotSpec, 'slot'>): boolean => spec.optional && spec.empty === undefined && isEmptyArray(args);

function isWholeListSlotValue(value: unknown, spec: Omit<ListSlotSpec, 'slot'>): boolean {
	if (value === undefined) return true;
	if (typeof value === 'number') return spec.units?.includes(value) === true;
	const type = (value as { $type?: unknown } | null)?.$type;
	return type === spec.kind || spec.forms?.includes(type as number) === true;
}

const takenAlone = (args: readonly unknown[], kinds: readonly number[]): readonly unknown[] => {
	const items = args.length === 1 ? args[0] : undefined;
	return Array.isArray(items) && items.length === 1 && kinds.some((kind) => isNodeOfKind(items[0], kind)) ? items : args;
};

function listSlotValue(given: readonly unknown[], spec: Omit<ListSlotSpec, 'slot'>, holder?: object, slot?: string): unknown {
	const make = spec.make as (...args: unknown[]) => unknown;
	const args = spec.alone === undefined ? given : takenAlone(given, spec.alone);
	if (args.length === 0) return make();
	const whole = args.length === 1 && (spec.arrays === true ? !Array.isArray(args[0]) : isWholeListSlotValue(args[0], spec));
	if (args.length === 1 && spec.inner !== undefined && isNodeOfKind(args[0], spec.inner)) return args[0];
	const placed = spec.place === undefined || whole || args.length > 1 ? undefined : spec.place(args[0], spec.kind);
	if (placed !== args[0] && isNodeValue(placed)) return placed;
	if (whole && !(spec.nests === true && couldHold(holder, args[0]))) return args[0];
	const held = holder === undefined ? undefined : readSlot(holder, slot!);
	const list = isNodeOfKind(held, spec.kind) ? (held as object) : undefined;
	if (whole && (list === undefined || !givesItem(readSlot(list, spec.items), args[0], arenaOf(list)))) return args[0];
	return list === undefined ? make(...convertElements(restItems(args), spec.element)) : settersOf(list)![spec.items]!(...args);
}

function givesItem(content: unknown, item: unknown, arena: Arena | undefined): boolean {
	const items = typeof content === 'object' && content !== null && Symbol.iterator in content ? [...(content as Iterable<unknown>)] : [content];
	return typeof item !== 'number' && items.some((own) => isSameItem(own, item, arena));
}

type Setters = Readonly<Record<string, ((...args: unknown[]) => unknown) | undefined>>;

const settersOf = (node: unknown): Setters | undefined => (node as { readonly $with?: Setters }).$with;

const readSlot = (node: object, accessor: string): unknown => (node as Readonly<Record<string, (() => unknown) | undefined>>)[accessor]?.call(node);

interface ElementsSeatSpec extends ElementConfig {
	readonly slot: string;
}

/** An elements slot's `$with` setter: its elements, or one array of them, each element group built into its element. */
export function elementsWith(
	node: object,
	args: readonly unknown[],
	spec: ElementsSeatSpec,
	set: (...args: never[]) => unknown
): unknown {
	const given = restItems(args);
	const items = spec.wrapper === undefined || !('length' in node) ? given : inOwnWrappers(given, arenaOf(node), () => ({ wrappers: readSlot(node, spec.slot) as readonly unknown[], contents: node as ArrayLike<unknown> }), node);
	if (items.some(Array.isArray)) {
		throw new TypeError(`$with.${spec.slot} takes its elements, $with.${spec.slot}(a, b), or one array of them, $with.${spec.slot}([a, b]); an element is never an array`);
	}
	return (set as (...args: unknown[]) => unknown)(...convertElements(items, spec));
}

interface GroupSeatKey {
	readonly name: string;
	readonly field?: string;
	readonly rest: boolean;
	readonly required?: boolean;
}

interface GroupSeatSpec {
	readonly slot: string;
	readonly stored: string;
	readonly make: (config: never) => unknown;
	readonly keys: readonly GroupSeatKey[];
}

export function groupField(group: object | undefined, field: string): unknown {
	return (group as Members | undefined)?.[field]?.call(group);
}

/**
 * A seated key's `$with` setter. Through a present group it writes the group's own field; with no
 * value it leaves the group absent; with a value it builds an absent group from that field alone
 * when no other field is required, and refuses otherwise. `given` turns the arguments into what the
 * group's builder takes, where that isn't the argument itself.
 */
export function seatWith(
	spec: GroupSeatSpec,
	keyName: string,
	args: readonly unknown[],
	set: (...args: never[]) => unknown,
	readGroup: () => object | undefined,
	given?: (args: readonly unknown[]) => unknown
): unknown {
	const seat = set as (...args: unknown[]) => unknown;
	const key = spec.keys.find((candidate) => candidate.name === keyName)!;
	const make = spec.make as (config: unknown) => unknown;
	const fieldName = key.field ?? key.name;
	const group = readGroup() as { readonly $with: unknown } | undefined;
	if (group !== undefined) {
		return seat(((group.$with as unknown as Members)[fieldName] as (...values: unknown[]) => unknown)(...args));
	}
	const value = key.rest ? args : args[0];
	if (key.rest ? args.length === 0 : value === undefined) return seat();
	const missing = spec.keys.filter((other) => other !== key && other.required === true).map((other) => other.name);
	if (missing.length > 0) {
		throw new TypeError(
			`$with.${key.name} cannot build the absent '${spec.slot}' group without its required ${missing.join(', ')}; set ${missing.length === 1 ? 'it' : 'them'} first, or pass the whole group to $with.${spec.slot}`
		);
	}
	return seat(make({ [fieldName]: given === undefined ? value : given(args) }));
}

export function isNode(v: unknown): v is AnyUntypedNode {
	if (v === null || typeof v !== 'object') return false;
	if (typeof (v as { readonly $type?: unknown }).$type !== 'number') return false;
	return (v as Partial<NodeMarker>)[NODE_BRAND] === true || isHandle(v) || isObjectNode(v) || treeTokenOf(v) !== undefined;
}

export function describeValue(v: unknown): string {
	if (typeof v === 'string') return v;
	if (typeof v === 'bigint') return `${v}n`;
	const kind = taggedKindName(v);
	if (kind !== undefined) return kind;
	try {
		return JSON.stringify(describedData(v)) ?? String(v);
	} catch {
		try {
			return String(v);
		} catch {
			return Object.prototype.toString.call(v);
		}
	}
}

function taggedKindName(v: unknown): string | undefined {
	if (typeof v !== 'object' || v === null || isNode(v)) return undefined;
	const { $type } = v as { readonly $type?: unknown };
	return typeof $type === 'number' ? currentHandle()?.current.trivia.kindName($type) : undefined;
}

function describedData(v: unknown): unknown {
	if (typeof v === 'bigint') return `${v}n`;
	if (isNode(v)) return draftInScope()?.describe(v) ?? String(v);
	if (Array.isArray(v)) return v.map(describedData);
	if (v === null || typeof v !== 'object') return v;
	return Object.fromEntries(Object.entries(v).map(([key, member]) => [key, describedData(member)]));
}

/** Whether `v` is a node value a builder takes as one: a node, or a coordinate naming one past a read's depth. */
export function isNodeValue(v: unknown): v is AnyUntypedNode | NodeCoordinate {
	return isNode(v) || (!Array.isArray(v) && isCoordinate(v));
}

export function isNodeOfKind(v: unknown, kind: number): boolean {
	return (v as { readonly $type?: unknown } | null | undefined)?.$type === kind && isNodeValue(v);
}

export function isNodeWhere(v: unknown, holds: (kind: number) => boolean): boolean {
	const kind = (v as { readonly $type?: unknown } | null | undefined)?.$type;
	return typeof kind === 'number' && holds(kind) && isNodeValue(v);
}

/**
 * `node` with each defined option set through its `$with` setter, or, for a callback's builder, staged with them; throws
 * when the node has no setter for one.
 */
export function withOptions<N>(node: N, options: object): N {
	const draft = draftInScope();
	if (draft !== undefined) return draft.withOptions(node, options) as N;
	let out: unknown = node;
	for (const [key, value] of Object.entries(options)) if (value !== undefined) out = optionSetter(out, key)(value);
	return out as N;
}

/** Refuses a list delimiter of `None` on one item, which always spells its separator. */
export function refuseLoneDelimiter(kind: string, side: 'leading' | 'trailing'): never {
	throw new Error(`${kind}: one element always spells its ${side} separator, so its delimiter is never None`);
}

export function orDefault<V>(value: V | undefined, make: () => NoInfer<V>): V {
	return value ?? make();
}

export function preferredFacet<V>(token: V, facet: string, preference: string | undefined): V {
	if (preference === undefined) return token;
	if (slotOf(token, facet) === preference) return token;
	return withOptions(token, { [facet]: preference });
}

export function isWrapperConfig(
	input: unknown,
	key: string,
	own: unknown,
	options?: readonly string[]
): input is Record<string, unknown> {
	return (
		input !== null &&
		typeof input === 'object' &&
		!Array.isArray(input) &&
		!isNodeValue(input) &&
		(!('$type' in input) || input.$type === own) &&
		(key in input || Object.keys(input).every((name) => name === '$type' || options?.includes(name) === true))
	);
}

export function configArguments(config: Readonly<Record<string, unknown>>, key: string, optionKeys?: readonly string[], given?: object): readonly unknown[] {
	const value = config[key];
	const items = value === undefined ? [] : Array.isArray(value) ? value : [value];
	if (optionKeys === undefined) return [items];
	const options: Record<string, unknown> = { ...given };
	for (const name of optionKeys) {
		if (config[name] === undefined) continue;
		if (options[name] !== undefined) throw new TypeError(`${name} is given twice: in the options and in the config`);
		options[name] = config[name];
	}
	return [options, items];
}

export function isItemConfig(input: unknown, ...holders: readonly unknown[]): boolean {
	return input !== null && typeof input === 'object' && !Array.isArray(input) && !isNodeValue(input) && '$type' in input && !holders.includes(input.$type);
}

export function configFieldOr(
	input: unknown,
	key: string,
	orElse: () => unknown,
	own: unknown,
	options?: readonly string[]
): unknown {
	return isWrapperConfig(input, key, own, options) ? input[key] : orElse();
}

export function isFormConfig(input: unknown, sole: string, own: number, pins: Readonly<Record<string, unknown>>, beside?: readonly string[]): input is Record<string, unknown> {
	return isWrapperConfig(input, sole, own, beside) && !('$type' in input && Object.keys(pins).some((key) => key in input));
}

export function formConfig(config: unknown, own: number, pins: Readonly<Record<string, unknown>>): Record<string, unknown> {
	currentHandle()?.admit?.(own, [config], Object.keys(config ?? {}).filter((key) => !Object.hasOwn(pins, key)), true);
	return config as Record<string, unknown>;
}

export function formArgument(args: readonly unknown[], held: number, build: (...args: readonly unknown[]) => unknown): unknown {
	const [head] = args;
	return args.length <= 1 && (head === undefined || isNodeOfKind(head, held)) ? head : build(...args);
}

export function isErrorNode(v: unknown): v is ErrorNode {
	return (v as { readonly $type?: unknown } | null | undefined)?.$type === ERROR_KIND_ID && isNode(v);
}

export function hasKind(v: object): v is { kind: string } & Record<string, unknown> {
	return 'kind' in v && typeof (v as Record<string, unknown>).kind === 'string';
}

export function childSlot(node: RecordHandle, word: number, wrap?: WrapNode, spellings?: Readonly<Record<string, string>>): unknown {
	const cache = cacheOf(node);
	const uncached = spellings !== undefined && readingStored();
	if (!uncached && word in cache) return cache[word];
	const value = recordSlot(node, word);
	const child = wrap === undefined ? value : hydrateWith(value, node.$tree, wrap);
	if (uncached) return child;
	undoIfFillFails(cache, word, undefined);
	return (cache[word] = spelledMember(child, spellings));
}

export function childItems(node: RecordHandle, word: number, run: boolean, wrap?: WrapNode): readonly unknown[] {
	const cache = cacheOf(node);
	if (word in cache) return cache[word] as readonly unknown[];
	const items = recordSlots(node, word, run, wrap === undefined ? undefined : (item) => hydrateWith(item, node.$tree, wrap));
	undoIfFillFails(cache, word, undefined);
	return (cache[word] = Object.freeze(items)) as readonly unknown[];
}

export function objectHop(accessor: string, storage: string, many: boolean, view?: ViewNode): HoistHop {
	return function (this: Held) {
		return storedSlotRead(this, accessor, storage, many, view);
	};
}

export function hoistedWith(
	node: object,
	accessor: string,
	storage: string,
	slot: string,
	optional: boolean,
	multiple: boolean,
	list: Omit<ListSlotSpec, 'slot'> | undefined,
	handle: EngineHandle | undefined,
	args: readonly unknown[],
	apply: (args: readonly unknown[]) => unknown,
	place: ((value: unknown) => unknown) | undefined = undefined,
	wrap: ((args: readonly never[]) => readonly unknown[]) | undefined = undefined,
	whole: readonly number[] = [],
	alone: readonly number[] = [],
	inner: ((args: readonly never[]) => readonly unknown[]) | undefined = undefined,
	nests = false
): unknown {
	const given = takenAlone(args, alone);
	const items = multiple ? restItems(given) : given;
	try {
		return editing(node, handle, () => hoistedWithUnchecked(node, accessor, storage, slot, optional, list, handle, list !== undefined && leavesOut(items, list) ? [] : items, apply, place, wrap, items === given ? whole : [], inner, nests));
	} catch (error) {
		throw new TypeError(`$with.${accessor} takes the items of the slot, its list node or a wrapper on its chain; this value was refused: ${(error as Error).message}`, { cause: error });
	}
}

function hoistedWithUnchecked(
	node: object,
	accessor: string,
	storage: string,
	slot: string,
	optional: boolean,
	list: Omit<ListSlotSpec, 'slot'> | undefined,
	handle: EngineHandle | undefined,
	given: readonly unknown[],
	apply: (args: readonly unknown[]) => unknown,
	place: ((value: unknown) => unknown) | undefined,
	wrap: ((args: readonly never[]) => readonly unknown[]) | undefined,
	whole: readonly number[],
	inner: ((args: readonly never[]) => readonly unknown[]) | undefined,
	nests: boolean
): unknown {
	const clears = optional && (given.length === 0 || (given.length === 1 && given[0] === undefined));
	if (!clears) handle?.admitHoisted?.((node as { readonly $type: number }).$type, accessor, given);
	const put = place ?? ((value: unknown) => apply([value]));
	const isWhole = (values: readonly unknown[]): boolean => values.length === 1 && whole.some((kind) => isNodeOfKind(values[0], kind));
	if (isWhole(given) && !(nests && couldHold(node, given[0]))) return put(given[0]);
	const existing = clears ? undefined : storedSlotRead(node, accessor, storage, false);
	const wrapper = existing == null || Array.isArray(existing) ? undefined : (existing as object);
	const emptied = list?.empty !== undefined && isEmptyArray(given);
	const built = <R>(build: () => R): R => (handle === undefined ? build() : inEngine(handle, build));
	if (emptied && wrapper === undefined) return put(built(list.empty!));
	const args = Array.isArray(existing) ? inOwnWrappers(given, handle?.arena, () => ({ wrappers: storedSlotRead(node, accessor, storage, true) as readonly unknown[], contents: readSlot(node, accessor) as readonly unknown[] }), node) : emptied ? [] : given;
	if (wrapper !== undefined && args.length === 1 && couldHold(node, args[0])) {
		const content = readSlot(wrapper, slot);
		if (isSameItem(content, args[0], handle?.arena)) return put(wrapper);
		if (isWhole(args) && !givesItem(content, args[0], handle?.arena)) return put(args[0]);
	} else if (isWhole(args)) return put(args[0]);
	const setters = wrapper === undefined ? undefined : settersOf(wrapper);
	const through = inner !== undefined && list === undefined && !clears && args.length > 0;
	if (setters?.[slot] !== undefined) {
		const placed = through ? built(() => inner(args as readonly never[])) : list?.forms === undefined || args.length === 0 ? args : [built(() => listSlotValue(args, list, wrapper, slot))];
		return put(setters[slot](...placed));
	}
	const value = through ? built(() => inner(args as readonly never[])) : list === undefined || clears || args.length === 0 ? args : [built(() => listSlotValue(args, list))];
	if (wrap === undefined || clears || isWhole(value)) return apply(value);
	return apply(built(() => wrap(value as readonly never[])));
}

export function wrapHoisted<R>(value: unknown, wrap: (value: never) => R, kind: number): R | undefined {
	return value === undefined ? undefined : isNodeOfKind(value, kind) ? (value as R) : wrap(value as never);
}

export function wholeOr(args: readonly never[], kinds: readonly number[]): readonly never[] {
	return args.length === 1 && kinds.some((kind) => isNodeOfKind(args[0], kind)) ? args[0]! : args;
}

export function wrapHoistedEach<R>(value: unknown, wrap: (value: never) => R, kind: number): R[] | undefined {
	if (value === undefined) return undefined;
	return (Array.isArray(value) && !isNodeOfKind(value, kind) ? value : [value]).map((item) => wrapHoisted(item, wrap, kind) as R);
}

export { hydrateWith, isTypedNode, objectList, objectSlot, objectSlots, type WrapNode } from './stored-slot.ts';
export { objectDispose, placeSlot, startOf } from './object-storage.ts';
export { numberRefusal, numberText, type NumberBase } from './number.ts';
export {
	decodeIndex,
	decodeTree,
	encodeHandle,
	isCoordinate,
	readNode,
	type ChunkWords,
	type TreeHandle,
	type TriviaSideName
} from './read.ts';
export { admitChildren, engineArenaOf, currentHandle, dispatched, inEngine, hydrateStored, recordBuilders, renderText, type EngineHandle, type ViewNode } from './engine-scope.ts';
export { checkDelimited, type DelimitedSpec } from './delimited-check.ts';
export { inTreeEngine } from './engine-scope.ts';
export { metricsEnabled, recordFfi } from './metrics.ts';
export { toNodeData, toDetachedNodeData, PLAIN_KINDS, coordinateOf, indexOf, spanOf, sourceTextOf, nodeText, hasNodeText, textOf, sideOf, sidesOf, hasLeading, layoutOf, writtenSides, type NodeDataLayout, type KindView, markEdited, detachCoordinate, treeHandleOf, isStorageKey, isDataKey, holdsSlots, holdTree } from './node-data.ts';
export { TREE, holdTreeOn, treeOf, treeTokenOf, type TreeToken } from './tree-token.ts';
export { stageLeaf, stageNode } from './draft.ts';
export type { ListViewWrapper } from './list-fills.ts';
export { leafLiteral, leafText, type LeafLiteral } from './leaf-literal.ts';
export { isLeafLiteral, LEAF_TEXT } from './handle.ts';
export { readInterior, storedSlotRead } from './stored-slot.ts';
export { snapshotOf } from './snapshot.ts';
export {
	interiorPattern,
	projectInterior,
	spelledForm,
	spelledInterior,
	unaffixed,
	type TokenInterior,
	type InteriorSlot,
	type ProjectedInterior
} from './interior.ts';
export { mapTriviaEntries };
export { nodeEquals };
export * from './runtime.ts';
export {
	positionWords,
	recordDelimiter,
	recordSeparator,
	recordCount,
	recordFlag,
	recordLength,
	recordOf,
	recordPresent,
	recordSlot,
	recordSlots,
	rowData,
	rowOf,
	rowTrivia,
	builtInputs,
	carryRoute,
	chosenSeparatorOf,
	listSettingsOf,
	slotValuesOf,
	storedSlotValues,
	type RefusedSlot
} from './record-view.ts';
export { dataOf, HANDLE, handleDispose, SELF, INPUT, isLeafHandle, isRecordPosition, LINK, RECEIVER, receiverOf, RELEASE_COUNT, type Held, type LeafHandle, type LeafMaker, type LeafSite, type Link, type ObjectLink, type Received, type RecordHandle, type RecordPosition, type WithMembers } from './handle.ts';

export { Arena, builtRecordOf, isArenaNode, patchCell, patchFlag, patchList, storeCell, storeFlag, storeList, storeListOptions, type BuiltDraft, type BuiltPlace, type BuiltText, type BuiltViews, patchCount, storeCount } from './built-arena.ts';
