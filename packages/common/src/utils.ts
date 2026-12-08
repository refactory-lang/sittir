import type { CellSite } from './record-cell.ts';
import type { AnyUntypedNode, EngineIdentity, ErrorNode, NodeTrivia, NodeCoordinate, Pending, TriviaEntry, TriviaFacts, UnitSidesWire, WireNode } from '@sittir/types';
import { mapTriviaEntries, TRIVIA_SIDES, type TriviaSides } from './trivia.ts';
import { carryParsed, carryPlace, coordinateOf, heldUnitSides, indexOf, isParsed, isStorageKey, PLAIN_KINDS, realignedUnits, refuseReleasedCoordinate, setTriviaOf, setUnitSides, sideOf, sideEntries, sitedLeaf, slotSeparatorOf, sourceHandleOf, placeOf, tableAt, textOf, toNodeData, triviaOf, unitSidesOf, writtenSides, type SourceIdentity } from './node-data.ts';
import { Source } from './source.ts';
import { ERROR_KIND_ID } from './error-kind.ts';
import { admitSlot, engineArenaOf as handleArena, currentHandle, engineOf, hydrateOn, hydrateStored, inEngine, isLive, NO_ENGINE, renderText, treeArena, treeEngineHandle, type EngineHandle } from './engine-scope.ts';
import { Delimiter } from './delimiter.ts';
import { isCoordinate, readNode, type TreeHandle, type TriviaSideName } from './read.ts';
import { undoIfFillFails } from './list-fills.ts';
import { hydrateSlotBy, hydrateSlotsBy, hydrateStoredSlot, hydrateStoredSlots, storedSlotRead } from './stored-slot.ts';
import { treeOf, treeOfToken, treeTokenOf } from './tree-token.ts';
import { sourceOf } from './source-stamp.ts';
import { spelledForm } from './interior.ts';
import { readingStored, spelledMember } from './spelled.ts';
import { snapshotOf } from './snapshot.ts';
import { cacheOf, chosenSeparatorOf, recordOf, recordSlot, recordSlots, rowTrivia, storedSlotValues } from './record-view.ts';
import { HANDLE, INPUT, isParsedPosition, LEAF_TEXT, READ_TREE, receiverOf, type Held, type LeafHandle, type Received, type RecordHandle, type RecordPosition } from './handle.ts';
import { builtLeafOf, arenaRefOf, handleArenaOf, refuseReleasedLeaf, siteOf, type ArenaRef } from './built-ref.ts';
import { builtRecordOf, holdSideEntries, isArenaNode, patchCell, patchFlag, patchList, refuseArenaEntries, refuseForeignEntry, sideEntryOf, type Arena } from './built-arena.ts';

export { Delimiter } from './delimiter.ts';
export { BLANK_KIND_ID, blankArmRead, blankArmStored } from './blank-arm.ts';
export { refuseJSON } from './json-refusal.ts';
export { readStored, spelledMember } from './spelled.ts';
import { EMPTY as NO_HOISTED_ITEMS, type HoistHop } from './hoist-read.ts';
export { hoistRead, type HoistHop } from './hoist-read.ts';
export { Source };
export { ERROR_KIND_ID, ERROR_KIND_NAME } from './error-kind.ts';
export type { ErrorNode };

type Scoped = <R>(fn: () => R) => R;

const NO_SAVE_ENGINE = 'node has no engine; write it with engine.write(path, node)';

/**
 * The items a list setter was called with.
 *
 * @param slot - The setter's name, for the message.
 * @param items - The setter's rest arguments.
 * @returns `items`, unchanged.
 * @throws When the setter was called with one array in place of its items.
 */
export function restItems<A extends readonly unknown[]>(slot: string, items: A): A {
	if (items.length === 1 && Array.isArray(items[0])) {
		throw new TypeError(`${slot} takes its items as arguments, not one array: call ${slot}(...items)`);
	}
	return items;
}

/** Whether `node` is typed: it carries the methods `withMethods` attaches, so a wrap or a builder produced it. */
export function isTypedNode(node: object): boolean {
	return typeof (node as { readonly $render?: unknown }).$render === 'function';
}

export function queryOf(handle: EngineHandle, node: object): object {
	if (!isLive(handle.current)) throw new Error('query: engine disposed; parse the source again with a live engine');
	return handle.current.query(node);
}

type Positioned = { readonly $tree: TreeHandle };

export function handleOf(node: Positioned): EngineHandle | undefined {
	return treeEngineHandle(node.$tree);
}

export function handleQuery(this: Positioned): object {
	const handle = handleOf(this);
	if (handle === undefined) throw new Error(NO_ENGINE);
	return queryOf(handle, this);
}

export function handleSnapshot(this: object): unknown {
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

export function objectQuery(this: Held): object {
	const handle = this[HANDLE];
	if (handle === undefined) throw new Error(NO_ENGINE);
	return queryOf(handle, this);
}

export function objectText(this: Held & { readonly [LEAF_LITERAL]?: LeafLiteral }): string {
	const literal = this[LEAF_LITERAL];
	return literal === undefined ? textOf(this[INPUT] as object) : literal[LEAF_TEXT];
}

export function rebuilt<R>(source: object, handle: EngineHandle | undefined, build: () => R): R {
	const node = source as AnyUntypedNode;
	const built = handle === undefined ? build() : inEngine(handle, build);
	if (!isNode(built)) return built;
	let result = built;
	try {
		const from = arenaRefOf(node);
		const place = placeOf(node);
		result = sourcedRecord(node, built, true, place);
		carryParsed(node, result);
		if (place !== undefined) carryPlace(node, result, place);
		carryUnitSides(node, result, from);
		if (from === undefined) carryLeafSides(node as unknown as Record<string, unknown>, result);
		const facts = handle?.current.trivia;
		if (facts !== undefined) carryRebuiltSlots(node as unknown as Record<string, unknown>, result as unknown as Record<string, unknown>, standsIn(facts));
		const held = sideOf(node, 'inner', from);
		const inner = held.length === 0 || isEmptyNode(result) ? [] : held;
		if (inner.some((entry) => typeof entry !== 'number')) {
			const kind = facts?.kindName(node.$type) ?? String(node.$type);
			throw new Error(`trivia: ${kind} holds inner comments; move them to leading/trailing on the new child`);
		}
		const trivia = isReadRecord(from) ? undefined : writtenSides(node, from);
		if (inner.length > 0) writeTrivia(result, { ...trivia, inner: [] });
		else if (trivia !== undefined) writeTrivia(result, trivia);
		return handle === undefined ? result : handle.settle(result);
	} catch (error) {
		releaseBuilt(result);
		throw error;
	} finally {
		if (result !== built) releaseBuilt(built);
	}
}

function releaseBuilt(node: object): void {
	handleArenaOf(node)?.releaseHandle(node);
}

export function isEmptyNode(node: AnyUntypedNode): boolean {
	const tree = treeOf(node);
	const index = indexOf(node);
	if (tree?.isEmpty !== undefined && index !== undefined) return tree.isEmpty(index);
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
	return !storedSlotValues(node).some(([key, value]) => counted(key) && owns(value));
}

const scopedBy = (handle: EngineHandle | undefined): Scoped => (handle === undefined ? (fn) => fn() : (fn) => inEngine(handle, fn));

export function writeTrivia(node: object, trivia: NodeTrivia): void {
	if ((node as { readonly $type?: unknown }).$type === ERROR_KIND_ID && placeOf(node) === undefined) {
		throw new Error('an ERROR read as a side entry holds no sides: a side entry never holds sides of its own');
	}
	const sited = sitedLeaf(node);
	const leaf = sited === undefined ? undefined : builtLeafOf(sited);
	if (sited !== undefined && leaf !== undefined) {
		refuseReleasedLeaf(sited, leaf.arena);
		const [holder, word, item] = siteOf(sited.$site);
		writeSiteSides(leaf.arena, holder!, word!, item!, trivia, wireSides(node, trivia));
		return;
	}
	const at = tableAt(node);
	if (at === undefined) {
		refuseArenaEntries(trivia);
		const own = triviaOf(node);
		setTriviaOf(node as AnyUntypedNode, own === undefined ? trivia : { ...own, ...trivia });
		return;
	}
	const wired = wireSides(node, trivia);
	for (const side of TRIVIA_SIDES) {
		const entries = trivia[side];
		const wire = wired[side];
		if (entries === undefined || wire === undefined) continue;
		at.tree.writeTriviaSide(at.index, side, wire);
		holdSideEntries(at.tree, `${at.index}:${side}`, entries);
	}
}

export function leafWireSides(leaf: object): TriviaSides<WireNode> | undefined {
	const own = writtenSides(leaf);
	return own === undefined ? undefined : wireSides(leaf, own);
}

function wireSides(node: object, trivia: NodeTrivia): TriviaSides<WireNode> {
	const wire = entryWire(node);
	return mapTriviaEntries(trivia as TriviaSides<TriviaEntry>, (entries) => entries.map(wire));
}

function writeSiteSides(arena: Arena, holder: number, word: number, item: number, trivia: NodeTrivia, wired: TriviaSides<WireNode>): void {
	for (const side of TRIVIA_SIDES) {
		const entries = trivia[side];
		const wire = wired[side];
		if (entries === undefined || wire === undefined) continue;
		arena.writeLeafSide(holder, word, item, side, wire);
		holdSideEntries(arena.tree, `${holder}.${word}.${item}:${side}`, entries);
	}
}

export function writeUnitSides(node: object, units: readonly UnitSidesWire[]): void {
	const at = tableAt(node);
	if (at?.tree.writeUnitSides === undefined) {
		for (const unit of units) refuseArenaEntries(unit);
		setUnitSides(node, units);
		return;
	}
	const wire = entryWire(node);
	at.tree.writeUnitSides(at.index, units.map((unit) => ({ ...unit, ...mapTriviaEntries(unit as TriviaSides<TriviaEntry>, (entries) => entries.map(wire)) })));
	holdSideEntries(at.tree, `${at.index}:units`, units.flatMap((unit) => TRIVIA_SIDES.flatMap((side) => unit[side] ?? [])));
}

function isReadRecord(built: ArenaRef | undefined): boolean {
	return built?.at !== undefined && built.arena.parsed(built.at);
}

function carryUnitSides(from: object, to: object, source: ArenaRef | undefined = arenaRefOf(from)): void {
	const built = arenaRefOf(to);
	if (built?.at !== undefined && (source === undefined || isReadRecord(source))) built.arena.defer(built.at, () => carryUnitSidesNow(from, to, arenaRefOf(from), arenaRefOf(to)));
	else carryUnitSidesNow(from, to, source, built);
}

function carryUnitSidesNow(from: object, to: object, source: ArenaRef | undefined, built: ArenaRef | undefined): void {
	const units = built === undefined ? heldUnitSides(from) : unitSidesOf(from, source);
	if (units !== undefined && units.length > 0) writeUnitSides(to, realignedUnits(units, from, to));
}

function entryWire(node: object): (entry: TriviaEntry) => WireNode {
	const tree = treeOf(node);
	const built = arenaRefOf(node)?.arena;
	const arena = built ?? (tree === undefined ? undefined : treeArena(tree));
	const holder = built?.engine() ?? engineOf(node);
	return (entry) => (typeof entry === 'number' ? entry : (sideEntryOf(entry, arena, holder) ?? toNodeData(snapshotOf(entry) as AnyUntypedNode, PLAIN_KINDS)));
}

function triviaWriter(target: object, handle: EngineHandle | undefined) {
	const node = target as AnyUntypedNode;
	if (handle === undefined) throw new Error(NO_ENGINE);
	const facts: TriviaFacts = handle.current.trivia;
	const scoped = scopedBy(handle);
	const kind = (): string => facts.kindName(node.$type) ?? String(node.$type);
	const read = (side: TriviaSideName): readonly TriviaEntry[] => {
		const { entries, tree } = sideEntries(node, side);
		return hydratedEntries(entries, tree);
	};
	const write = (side: TriviaSideName, items: readonly unknown[]): AnyUntypedNode => {
		writeTrivia(node, { [side]: scoped(() => items.map((item) => triviaEntryOf(item, handle.current))) });
		return node;
	};
	const inner = (items: readonly unknown[]): AnyUntypedNode | readonly TriviaEntry[] => {
		if (!facts.innerKinds.has(kind())) throw new Error(`trivia: ${kind()} has no inner site; attach to a child with leading/trailing`);
		if (items.length === 0) return read('inner');
		if (!isEmptyNode(node)) throw new Error(`trivia: ${kind()} is not empty; attach to a child with leading/trailing`);
		return write('inner', items);
	};
	return {
		side: (position: 'leading' | 'trailing', items: readonly unknown[]): AnyUntypedNode | readonly TriviaEntry[] =>
			items.length === 0 ? read(position) : write(position, items),
		inner
	};
}

function hydratedEntries(entries: readonly TriviaEntry[], tree: TreeHandle | undefined): readonly TriviaEntry[] {
	if (tree !== undefined || entries.some(isCoordinate)) return entries.map((entry) => hydrateTriviaEntry(entry, tree));
	return entries;
}

export function hydrateTriviaEntry(entry: unknown, tree?: TreeHandle): TriviaEntry {
	if (isCoordinate(entry)) return hydrateStored(entry) as TriviaEntry;
	return (tree === undefined ? entry : hydrateOn(tree, entry)) as TriviaEntry;
}

function sourcedRecord<R extends object>(source: object, built: R, own: boolean, from: SourceIdentity | undefined): R {
	if (from === undefined) return built;
	const ref = arenaRefOf(built);
	const tree = treeOfToken(from.token);
	if (ref?.at === undefined) return built;
	if (tree?.arena === ref.arena) return ref.arena.rebuiltFromParsed(built, from.index, from.span, own) as R;
	if (tree?.id === undefined) return built;
	throw new Error(`a built record is rebuilt only from a node its own engine parsed, not from a node of tree ${tree.id}`);
}

/**
 * Hand an edited node's rebuilt wrapper slots what they keep of the wrappers they replace: that the
 * read produced them, and where they sit in the source.
 */
function carryLeafSides(source: Record<string, unknown>, result: object): void {
	const fresh = result as Record<string, unknown>;
	for (const key of Object.keys(source)) {
		if (!isStorageKey(key)) continue;
		const held = source[key];
		const taken = fresh[key];
		if (!Array.isArray(held)) {
			const sides = heldLeafSides(held, source, taken);
			if (sides !== undefined) writeTrivia(hydrateStoredSlot(result, key) as object, sides);
			continue;
		}
		if (!Array.isArray(taken)) continue;
		let items: readonly unknown[] | undefined;
		for (let index = 0; index < held.length; index++) {
			const sides = heldLeafSides(held[index], source, taken[index]);
			if (sides !== undefined) writeTrivia((items ??= hydrateStoredSlots(result, key))[index] as object, sides);
		}
	}
}

function heldLeafSides(held: unknown, holder: object, taken: unknown): NodeTrivia | undefined {
	const literal = heldLeafLiteral(held, holder);
	return literal !== undefined && literal === taken ? triviaOf(held as object) : undefined;
}

function carryRebuiltSlots(read: Record<string, unknown>, result: Record<string, unknown>, stands: (kindId: number) => boolean): void {
	for (const key of Object.keys(result)) {
		if (!isStorageKey(key)) continue;
		const fresh = result[key];
		const held = read[key];
		if (!carriesFrom(held, fresh, stands)) continue;
		const place = placeOf(held as object);
		if (place === undefined) {
			carrySides(held as object, fresh);
			continue;
		}
		carryParsed(held as object, fresh);
		carryPlace(held as object, fresh, place);
	}
}

export function patchesByCopy(source: object): boolean {
	const handle = currentHandle();
	if (handle === undefined || handle.verifyStored !== undefined || handle.arena === undefined) return false;
	if (builtRecordOf(source, handle.arena) !== undefined) return true;
	return isParsedPosition(source) && source.$tree.arena !== undefined;
}

export function setSlot(source: object, kind: number, kindName: string, at: number, accessor: string, value: unknown): object {
	const handle = currentHandle();
	admitSlot(handle, kindName, accessor, value);
	const arena = handleArena(handle);
	return arena.scope(() => {
		const record = arena.copy(source, kind, at);
		const place = arena.placeAt(kind, at);
		if (place.length === 2) patchFlag(record, place[0], 2 ** place[1], value);
		else if (place.length === 6) {
			if (place[4] === 0) patchCell(arena, record, place[1], place[0], carriedSlot(source, accessor, value));
			else patchList(arena, record, place[1], place[0], value as readonly unknown[]);
		}
		arena.carry(source, record, at);
		return arena.view(record);
	});
}

export function carriedSlot(source: object, accessor: string, value: unknown): unknown {
	if (value === null || typeof value !== 'object') {
		slotRead(source, accessor);
		return value;
	}
	const facts = currentHandle()?.current.trivia;
	if (facts === undefined || arenaRefOf(value)?.at === undefined) return value;
	const held = slotRead(source, accessor);
	if (!carriesFrom(held, value, standsIn(facts))) return value;
	const place = placeOf(held as object);
	if (place !== undefined) return sourcedRecord(held as object, value, false, place);
	carrySides(held as object, value);
	return value;
}

function standsIn(facts: TriviaFacts): (kindId: number) => boolean {
	return (kindId) => facts.rebuildWrappers.has(kindId) || facts.listKinds.has(kindId);
}

function slotRead(source: object, accessor: string): unknown {
	const read = (source as Record<string, unknown>)[accessor];
	if (typeof read !== 'function') throw new Error(`a $with of kind ${(source as AnyUntypedNode).$type} reads no slot ${accessor}`);
	return (read as () => unknown).call(source);
}

function carriesFrom(held: unknown, fresh: unknown, stands: (kindId: number) => boolean): fresh is AnyUntypedNode {
	if (fresh === null || typeof fresh !== 'object' || Array.isArray(fresh) || held === null || typeof held !== 'object' || Array.isArray(held) || fresh === held) return false;
	const kind = (fresh as { readonly $type?: unknown }).$type;
	return typeof kind === 'number' && kind === (held as { readonly $type?: unknown }).$type && stands(kind) && placeOf(fresh) === undefined;
}

function carrySides(held: object, fresh: object): void {
	const trivia = triviaOf(held);
	if (trivia !== undefined && triviaOf(fresh) === undefined) setTriviaOf(fresh as AnyUntypedNode, trivia);
	carryUnitSides(held, fresh);
}

/** How a query names a read node: the handle its coordinate names it by. */
export type NodeAddress = { readonly handle: number } | { readonly $node: number; readonly $site?: CellSite };

/** The address a query names `node` by; `undefined` for a node no read gave. */
export function nodeAddressOf(node: AnyUntypedNode): NodeAddress | undefined {
	const named = coordinateOf(node);
	if (named !== undefined) {
		refuseReleasedCoordinate(node, named);
		return coordinateAddress(named);
	}
	const handle = sourceHandleOf(node);
	return handle === undefined ? undefined : { handle };
}

export function coordinateAddress(coordinate: NodeCoordinate): NodeAddress {
	const { $node, $site } = coordinate as { readonly $node?: number; readonly $site?: CellSite };
	if ($node === undefined) return { handle: coordinate.$treeHandle };
	return $site === undefined ? { $node } : { $node, $site };
}

/** `node.$has(name)`: whether the slot `name` holds a value on this node, read through the node's own getter, so object and arena storage answer alike. Where the slot decides which shape a node has, a true answer narrows the node to its present shape and a false one to its absent shape. */
export function hasSlot(this: object, name: string): boolean {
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

/** One trivia item as its entry: a trivia node, a parsed ERROR node or a whitespace kind id as it is, a string by `textEntryOf`. */
function triviaEntryOf(item: unknown, holder: EngineIdentity): TriviaEntry {
	const facts: TriviaFacts = holder.trivia;
	if (typeof item === 'string') return textEntryOf(item, facts);
	if (typeof item !== 'number' && !isNode(item)) {
		throw new Error(`trivia: an entry is a node, a whitespace kind or a comment's text, not ${JSON.stringify(item)}`);
	}
	if (typeof item !== 'number') refuseForeignEntry(item, holder);
	if (isErrorNode(item)) return item;
	const type = typeof item === 'number' ? item : item.$type;
	const kind = facts.kindName(type);
	if (kind === undefined || !facts.kinds.has(kind)) throw new Error(`trivia: ${kind ?? String(type)} is not an extra`);
	return item;
}

/**
 * Loose text: whitespace text names the whitespace kind spelled exactly so; any other text is a comment's.
 * Where the grammar has several comment kinds told apart by how they open, text spelled in full is the
 * kind it opens as; any other text is the default comment kind's, as its content.
 */
function textEntryOf(text: string, facts: TriviaFacts): TriviaEntry {
	if (facts.whitespace?.run.test(text) === true) {
		const kindId = facts.whitespace.kindIdByText[text];
		if (kindId === undefined) throw new Error(`trivia: no whitespace kind is spelled ${JSON.stringify(text)}`);
		return kindId;
	}
	if (!('comment' in facts)) throw new Error(`trivia: ${JSON.stringify(text)} is text, and this grammar has no ir.comment`);
	if (facts.comment === undefined) throw new Error(`trivia: ${JSON.stringify(text)} is text, and ir.comment is bound when the factories load; import the factories`);
	const spelled = facts.spelled?.find((form) => spelledForm(text, [form.open], [form.close]) !== undefined);
	return spelled === undefined ? facts.comment(text) : spelled.build(text);
}

interface StoredDecoration {
	readonly accessor: string;
	readonly storage: string;
	readonly many: boolean;
}

interface ListViewWrapper {
	readonly kind: number;
	readonly content: string;
	readonly decorations: readonly (string | StoredDecoration)[];
}

interface ElementConfig {
	readonly keys?: readonly string[];
	readonly make: (config: never) => unknown;
	readonly wrapper?: { readonly kind: number; readonly content: string };
}

interface ListSlotSpec {
	readonly slot: string;
	readonly kind: number;
	readonly optional: boolean;
	readonly make: (...args: never[]) => unknown;
	readonly element?: ElementConfig;
	readonly forms?: readonly number[];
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

const holdsDecoration = (value: unknown): boolean => value !== undefined && value !== false && !(Array.isArray(value) && value.length === 0);

const collapseWrapper = (item: unknown, wrapper: ListViewWrapper | undefined): unknown => {
	if (wrapper === undefined || item === null || typeof item !== 'object') return item;
	const node = item as Members & Record<string, unknown>;
	if ((node as { $type?: unknown }).$type !== wrapper.kind) return item;
	if (wrapper.decorations.some((decoration) => holdsDecoration(typeof decoration === 'string' ? node[decoration]!.call(node) : storedSlotRead(node, decoration.accessor, decoration.storage, decoration.many)))) return item;
	return node[wrapper.content]!.call(node);
};

/** The items of a list view: its elements, each wrapper that carries only its content read as that content. */
export function listItems(elements: readonly unknown[], wrapper: ListViewWrapper | undefined): readonly unknown[] {
	return Object.freeze(elements.map((element) => collapseWrapper(element, wrapper)));
}

/** The `ReadonlyArray` methods of a list node but `toString`: `Array.prototype`'s own, which read the node's own elements. */
type ListMethod = (this: ArrayLike<unknown>, ...args: never[]) => unknown;

export const LIST_METHODS = Object.fromEntries(
	READONLY_ARRAY_METHODS.filter((name) => name !== 'toString').map((name) => [name, Array.prototype[name] as ListMethod] as const)
) as Readonly<Record<Exclude<(typeof READONLY_ARRAY_METHODS)[number], 'toString'>, ListMethod>>;

/** The iterator member of a list node. */
export const listIterator: (this: ArrayLike<unknown>) => ArrayIterator<unknown> = Array.prototype.values;

export { holdListItems, holdReadItems } from './list-fills.ts';

export function holdBuiltItems(node: object, key: string, wrapper?: ListViewWrapper): void {
	if ((node as Record<string, unknown>)[key] == null) return;
	const items = hydrateStoredSlots(node, key);
	const held = node as Record<number, unknown>;
	for (let index = 0; index < items.length; index++) held[index] = collapseWrapper(items[index], wrapper);
}

const NO_ITEMS: readonly unknown[] = Object.freeze([]);

export function heldItems(list: object | undefined): ArrayLike<unknown> {
	return list === undefined ? NO_ITEMS : (list as ArrayLike<unknown>);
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
	const source = !isCoordinate(list) && (count in list || isArenaNode(list) || isParsedNode(list) || recordOf(list) === undefined) ? list : hydrate?.(list);
	if (source === undefined) return { list: undefined, stored: undefined, length: undefined };
	if (recordOf(source) !== undefined) return { list: source as Record<string, unknown>, stored: undefined, length: (source as { readonly length: number }).length };
	const elements = (source as Record<string, unknown>)[count];
	const items = Array.isArray(elements) ? elements : elements == null ? [] : [elements];
	return { list: source as Record<string, unknown>, stored: items, length: items.length };
}

export function ownerRead<N extends object>(
	view: OwnerView,
	hydrate: (value: unknown) => unknown,
	wrapper: ListViewWrapper | undefined,
	read: (this: N) => readonly unknown[]
): (this: N) => readonly unknown[] {
	const stored = view.stored;
	return stored === undefined ? read : () => listItems(stored.map(hydrate), wrapper);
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
	return (recordOf(held) === undefined ? held?.[`_${key}`] : held?.[key]) ?? fallback;
}

export function listSeparatorOf(node: object): unknown {
	return chosenSeparatorOf(node) ?? slotSeparatorOf(node);
}

export function listSeparator(this: object): unknown {
	return listSeparatorOf(this);
}

/** The refusal of a list owner built over a read stub: a stub is a parsed list that cannot be counted without its tree, which a raw factory does not have, so the build names the stub as `engine.build` does. */
export function refuseParsedStub(storage: string): never {
	throw new Error(`list view: ${storage} is a read stub, which a node built without its tree cannot hold; build it from its tree`);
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
	return wrapper === undefined || isNodeOfKind(item, wrapper.kind) ? item : make({ [wrapper.content]: item });
}

const convertElements = (args: readonly unknown[], element: ElementConfig | undefined): readonly unknown[] => {
	if (element === undefined) return args;
	const convert = (item: unknown): unknown => toElement(item, element);
	return args.length === 1 && Array.isArray(args[0]) ? [args[0].map(convert)] : args.map(convert);
};

/**
 * A list slot's `$with` setter: no arguments clear an optional slot or build the empty list, one
 * argument that is the list itself (or `undefined`) sets it as it is, anything else is the list's
 * items and builds the list.
 */
export function listSlotWith(
	args: readonly unknown[],
	spec: Omit<ListSlotSpec, 'slot'>,
	set: (...args: never[]) => unknown
): unknown {
	const run = set as (...args: unknown[]) => unknown;
	return args.length === 0 && spec.optional ? run() : run(listSlotValue(args, spec));
}

function listSlotValue(args: readonly unknown[], spec: Omit<ListSlotSpec, 'slot'>): unknown {
	const make = spec.make as (...args: unknown[]) => unknown;
	if (args.length === 0) return make();
	const whole = args.length === 1 && (args[0] === undefined || (args[0] as { $type?: unknown } | null)?.$type === spec.kind || spec.forms?.includes((args[0] as { $type?: number } | null)?.$type as number) === true);
	return whole ? args[0] : make(...convertElements(args, spec.element));
}

interface ElementsSeatSpec extends ElementConfig {
	readonly slot: string;
}

/** An elements slot's `$with` setter: its elements as rest arguments, each element group built into its element. */
export function elementsWith(
	args: readonly unknown[],
	spec: ElementsSeatSpec,
	set: (...args: never[]) => unknown
): unknown {
	if (args.some(Array.isArray)) {
		throw new TypeError(
			`$with.${spec.slot} takes its elements as rest arguments, $with.${spec.slot}(a, b), not an array; spread it: $with.${spec.slot}(...items)`
		);
	}
	return (set as (...args: unknown[]) => unknown)(...convertElements(args, spec));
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
 * when no other field is required, and refuses otherwise.
 */
export function seatWith(
	spec: GroupSeatSpec,
	keyName: string,
	args: readonly unknown[],
	set: (...args: never[]) => unknown,
	readGroup: () => object | undefined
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
	return seat(make({ [fieldName]: value }));
}

export function isNode(v: unknown): v is AnyUntypedNode {
	if (v === null || typeof v !== 'object') return false;
	if (typeof (v as { readonly $type?: unknown }).$type !== 'number') return false;
	return sourceOf(v) !== undefined || treeTokenOf(v) !== undefined;
}

export function describeValue(v: unknown): string {
	if (typeof v === 'string') return v;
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

function describedData(v: unknown): unknown {
	if (typeof v === 'bigint') return `${v}n`;
	if (isNode(v)) return String(v);
	if (Array.isArray(v)) return v.map(describedData);
	if (v === null || typeof v !== 'object') return v;
	return Object.fromEntries(Object.entries(v).map(([key, member]) => [key, describedData(member)]));
}

/** Whether `v` is a node value a builder takes as one: a node, or a coordinate naming one past a read's depth. */
export function isNodeValue(v: unknown): v is AnyUntypedNode | NodeCoordinate {
	return isNode(v) || isCoordinate(v);
}

export function isNodeOfKind(v: unknown, kind: number): boolean {
	return isNodeValue(v) && v.$type === kind;
}

/** `node` with each defined option set through its `$with` setter; throws when the node has no setter for one. */
export function withOptions<N>(node: N, options: object): N {
	let out: unknown = node;
	for (const [key, value] of Object.entries(options)) {
		if (value === undefined) continue;
		const setters = (out as { readonly $with?: Readonly<Record<string, ((v: unknown) => unknown) | undefined>> }).$with;
		const set = setters?.[key];
		if (set === undefined) throw new Error(`cannot set the option '${key}': the node has no $with setter for it`);
		out = set.call(setters, value);
	}
	return out as N;
}

export function orDefault<V>(value: V | undefined, make: () => NoInfer<V>): V {
	return value ?? make();
}

export function preferredFacet<V>(token: V, facet: string, preference: string | undefined): V {
	if (preference === undefined) return token;
	const faceted = token as { readonly $with: Readonly<Record<string, (value: string) => V>> } & Readonly<Record<string, unknown>>;
	const read = faceted[facet];
	if (typeof read === 'function' && (read as () => unknown).call(token) === preference) return token;
	return faceted.$with[facet]!(preference);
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

export function configFieldOr(
	input: unknown,
	key: string,
	orElse: () => unknown,
	own: unknown,
	options?: readonly string[]
): unknown {
	return isWrapperConfig(input, key, own, options) ? input[key] : orElse();
}

/** Whether a read produced `v`, or rebuilt it from a node a read produced. */
export function isParsedNode(v: unknown): v is AnyUntypedNode {
	return isNode(v) && isParsed(v);
}

export function isFactoryNode(v: unknown): v is AnyUntypedNode {
	return isNode(v) && !isParsedNode(v);
}

export function isErrorNode(v: unknown): v is ErrorNode {
	return isParsedNode(v) && v.$type === ERROR_KIND_ID;
}

export function hasKind(v: object): v is { kind: string } & Record<string, unknown> {
	return 'kind' in v && typeof (v as Record<string, unknown>).kind === 'string';
}

/** How a hydrate turns a native node into its kind's node: the grammar's `wrapNode`. */
export type WrapNode = (data: object, tree: TreeHandle) => unknown;

/**
 * One stored value as an accessor returns it: a coordinate read `depth` levels down (one when absent) and
 * hydrated as the node it reads as, a native node wrapped, and anything else (a wrapped node, a kind id such
 * as a unit variant's, a boolean, text) as it is.
 */
export function hydrateWith(value: unknown, tree: TreeHandle, wrap: WrapNode, depth?: number): unknown {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
	if (isCoordinate(value)) {
		if (tree.arena !== undefined && '$node' in value) return hydrateWith(tree.arena.named(value as never), tree, wrap);
		return hydrateWith(readNode(tree, value, depth), tree, wrap);
	}
	if (isTypedNode(value) || typeof (value as { readonly $type?: unknown }).$type !== 'number') return value;
	return wrap(value, tree);
}

/** The value of slot `key` of a wrapped node, hydrated by `hydrateWith` and written back into the slot. */
export function hydrateSlotWith(node: object, key: string, tree: TreeHandle, wrap: WrapNode): unknown {
	return hydrateSlotBy(node, key, (value) => hydrateWith(value, tree, wrap));
}

export function childSlot(node: RecordHandle, word: number, width: number, forms: number, built: number, wrap?: WrapNode, spellings?: Readonly<Record<string, string>>): unknown {
	const cache = cacheOf(node);
	const uncached = spellings !== undefined && readingStored();
	if (!uncached && word in cache) return cache[word];
	const value = recordSlot(node, word, width, forms, built);
	const child = wrap === undefined ? value : hydrateWith(value, node.$tree, wrap);
	if (uncached) return child;
	undoIfFillFails(cache, word, undefined);
	return (cache[word] = spelledMember(child, spellings));
}

export function childItems(node: RecordHandle, word: number, width: number, run: number | undefined, forms: number, built: number, wrap?: WrapNode): readonly unknown[] {
	const cache = cacheOf(node);
	if (word in cache) return cache[word] as readonly unknown[];
	const items = recordSlots(node, word, width, run, forms, built, wrap === undefined ? undefined : (item) => hydrateWith(item, node.$tree, wrap));
	undoIfFillFails(cache, word, undefined);
	return (cache[word] = Object.freeze(items)) as readonly unknown[];
}

/** `hydrateSlotWith` for a list slot. */
export function hydrateSlotsWith(node: object, key: string, tree: TreeHandle, wrap: WrapNode): readonly unknown[] {
	return hydrateSlotsBy(node, key, (value) => hydrateWith(value, tree, wrap));
}

const wrapOn: WrapNode = (data, tree) => hydrateOn(tree, data);

export function objectSlot(node: Held, key: string): unknown {
	const tree = node[READ_TREE];
	return tree === undefined ? hydrateStoredSlot(node, key) : hydrateSlotWith(node, key, tree, wrapOn);
}

export function objectSlots(node: Held, key: string): readonly unknown[] {
	const tree = node[READ_TREE];
	return tree === undefined ? hydrateStoredSlots(node, key) : hydrateSlotsWith(node, key, tree, wrapOn);
}

export function objectHop(accessor: string, storage: string, many: boolean): HoistHop {
	return function (this: Held) {
		if (this[READ_TREE] === undefined) return storedSlotRead(this, accessor, storage, many);
		return many ? objectSlots(this, storage) : objectSlot(this, storage);
	};
}

export function hoistedWith(
	node: object,
	accessor: string,
	storage: string,
	slot: string,
	optional: boolean,
	list: Omit<ListSlotSpec, 'slot'> | undefined,
	handle: EngineHandle | undefined,
	args: readonly unknown[],
	apply: (args: readonly unknown[]) => unknown,
	place: ((value: unknown) => unknown) | undefined = undefined,
	wrap: ((args: readonly never[]) => readonly unknown[]) | undefined = undefined,
	kind: number | undefined = undefined,
	inner: ((args: readonly never[]) => readonly unknown[]) | undefined = undefined
): unknown {
	try {
		return hoistedWithUnchecked(node, accessor, storage, slot, optional, list, handle, args, apply, place, wrap, kind, inner);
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
	args: readonly unknown[],
	apply: (args: readonly unknown[]) => unknown,
	place: ((value: unknown) => unknown) | undefined,
	wrap: ((args: readonly never[]) => readonly unknown[]) | undefined,
	kind: number | undefined,
	inner: ((args: readonly never[]) => readonly unknown[]) | undefined
): unknown {
	const clears = optional && (args.length === 0 || (args.length === 1 && args[0] === undefined));
	if (!clears) handle?.admitHoisted?.((node as { readonly $type: number }).$type, accessor, args);
	if (!clears && args.length === 1 && kind !== undefined && isNodeOfKind(args[0], kind)) return (place ?? ((placed: unknown) => apply([placed])))(args[0]);
	const existing = clears ? undefined : storedSlotRead(node, accessor, storage, false);
	const set = existing === undefined || existing === null || Array.isArray(existing) ? undefined : (existing as { readonly $with?: Record<string, (...args: unknown[]) => unknown> }).$with;
	const through = inner !== undefined && list === undefined && !clears && args.length > 0 && !(kind !== undefined && args.length === 1 && isNodeOfKind(args[0], kind));
	const value = through ? (handle === undefined ? inner(args as readonly never[]) : inEngine(handle, () => inner(args as readonly never[]))) : list === undefined || clears || args.length === 0 ? args : [handle === undefined ? listSlotValue(args, list) : inEngine(handle, () => listSlotValue(args, list))];
	if (set?.[slot] !== undefined) return (place ?? ((placed: unknown) => apply([placed])))(set[slot](...value));
	if (wrap === undefined || clears || (kind !== undefined && value.length === 1 && isNodeOfKind(value[0], kind))) return apply(value);
	return apply(handle === undefined ? wrap(value as readonly never[]) : inEngine(handle, () => wrap(value as readonly never[])));
}

export function wrapHoisted<R>(value: unknown, wrap: (value: never) => R, kind: number): R | undefined {
	return value === undefined ? undefined : isNodeOfKind(value, kind) ? (value as R) : wrap(value as never);
}

export function wrapHoistedEach<R>(value: unknown, wrap: (value: never) => R, kind: number): R[] | undefined {
	if (value === undefined) return undefined;
	return (Array.isArray(value) ? value : [value]).map((item) => wrapHoisted(item, wrap, kind) as R);
}

export { hydrateStoredSlot, hydrateStoredSlots } from './stored-slot.ts';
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
export { admitChildren, admitSlot, engineArenaOf, currentHandle, dispatched, inEngine, hydrateStored, recordBuilders, renderText, type EngineHandle } from './engine-scope.ts';
export { checkDelimited, type DelimitedSpec } from './delimited-check.ts';
export { inTreeEngine } from './engine-scope.ts';
export { metricsEnabled, recordFfi } from './metrics.ts';
export { toNodeData, toDetachedNodeData, PLAIN_KINDS, coordinateOf, indexOf, spanOf, sourceTextOf, nodeText, hasNodeText, textOf, sideOf, sidesOf, writtenSides, carryPlace, type NodeDataLayout, type KindView, markEdited, detachCoordinate, treeHandleOf, isStorageKey, isDataKey, holdsSlots, holdTree, carryParsed, carryParsedTree, placeOf } from './node-data.ts';
export { TREE, holdTreeOn, treeOf, treeTokenOf, type TreeToken } from './tree-token.ts';
export { SOURCE, sourceOf } from './source-stamp.ts';
export { LEAF_HOLDER, LEAF_LITERAL, leafLiteral, leafText, type LeafLiteral } from './leaf-literal.ts';
export { isLeafLiteral, LEAF_TEXT } from './handle.ts';
import { heldLeafLiteral, LEAF_LITERAL, type LeafLiteral } from './leaf-literal.ts';
export { storedSlotRead } from './stored-slot.ts';
export { snapshotOf } from './snapshot.ts';
export {
	interiorPattern,
	projectInterior,
	lexedConfig,
	spelledForm,
	spelledInterior,
	unaffixed,
	refuseSiblingLead,
	type TokenInterior,
	type InteriorSlot,
	type ProjectedInterior
} from './interior.ts';
export { mapTriviaEntries };
export { nodeEquals } from './equals.ts';
export * from './runtime.ts';
export {
	positionWords,
	recordDelimiter,
	recordSeparator,
	recordFlag,
	recordLength,
	recordOf,
	recordPresent,
	recordSlot,
	recordSlots,
	rowData,
	rowOf,
	rowTrivia,
	rowWith,
	builtInputs,
	chosenSeparatorOf,
	listSettingsOf,
	slotValuesOf,
	storedSlotValues,
	type RefusedSlot
} from './record-view.ts';
export { callSetter, HANDLE, handleDispose, INPUT, isLeafHandle, isRecordPosition, OPTIONS, READ_TREE, RECEIVER, receiverOf, releaseNothing, RELEASE_COUNT, WITH, type Held, type LeafHandle, type LeafMaker, type LeafSite, type Received, type RecordHandle, type RecordPosition, type WithMembers } from './handle.ts';

export { Arena, builtRecordOf, isArenaNode, patchCell, patchFlag, patchList, patchListOptions, storeCell, storeFlag, storeList, storeListOptions, type BuiltDraft, type BuiltPlace, type BuiltText, type BuiltViews, type BuiltWith } from './built-arena.ts';

export interface KindDisplay {
	readonly display: string;
	readonly storage: string;
	readonly terminal: boolean;
}

export function foldDisplays(kinds: Iterable<KindDisplay>): ReadonlyMap<string, readonly string[]> {
	const items = [...kinds];
	const rules = new Set(items.map(({ storage }) => storage));
	const storagesOf = new Map<string, Set<string>>();
	for (const { display, storage, terminal } of items) {
		if (terminal || rules.has(display)) continue;
		storagesOf.set(display, (storagesOf.get(display) ?? new Set<string>()).add(storage));
	}
	return new Map([...storagesOf].filter(([, storages]) => storages.size >= 2).map(([display, storages]) => [display, [...storages]]));
}
