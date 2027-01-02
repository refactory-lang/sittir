import { WordLiteral } from './leaf-literal.ts';
import type { AnyUntypedNode, NodeTrivia, TriviaEntry, TriviaFacts, UnitSidesWire, WireNode } from '@semmetree/types';
import { builtLeafOf, arenaRefOf, refuseReleasedLeaf, siteOf } from './built-ref.ts';
import { refuseArenaEntries, sideEntryOf, type Arena } from './built-arena.ts';
import { engineOf, handleOf, hydrateOn, hydrateStored, inEngine, NO_ENGINE, type EngineHandle, type TreeEngineHandle } from './engine-scope.ts';
import { HANDLE, isObjectNode, type ObjectLink } from './handle.ts';
import { PLAIN_KINDS, refuseErrorEntry, setTriviaOf, setUnitSides, sideEntries, sidesOf, sitedLeaf, toNodeData, triviaOf, unitSideEntries, writtenSides, type SideEntries } from './node-data.ts';
import { objectsOf } from './object-storage.ts';
import type { LeafLiteral, LeafPlace } from './leaf-literal.ts';
import { isCoordinate, type TreeHandle, type TriviaSideName } from './read.ts';
import { snapshotOf } from './snapshot.ts';
import { isTypedNode, linked, linkOf, viewsOf } from './stored-slot.ts';
import { treeOf } from './tree-token.ts';
import { refuseInnerSide, refuseUnreadableComments, triviaEntryOf } from './trivia-entry.ts';
import { mapTriviaEntries, TRIVIA_SIDES, type TriviaSides } from './trivia.ts';
import { isEmptyNode } from './utils.ts';

export function writeTrivia(node: object, trivia: NodeTrivia): void {
	refuseErrorEntry(node);
	if (trivia.inner !== undefined && trivia.inner.length > 0 && !isEmptyNode(node as AnyUntypedNode)) {
		const { $type } = node as AnyUntypedNode;
		throw new Error(`trivia: ${engineOf(node)?.trivia.kindName($type) ?? String($type)} is not empty; attach to a child with leading/trailing`);
	}
	const sited = sitedLeaf(node);
	const leaf = sited === undefined ? undefined : builtLeafOf(sited);
	if (sited !== undefined && leaf !== undefined) {
		const { arena } = leaf;
		refuseReleasedLeaf(sited, arena);
		const [holder, word, item] = siteOf(sited.$site);
		return writeEach(wireSides(arena, trivia), (side, wire) => arena.writeLeafSide(holder!, word!, item!, side, wire, sited));
	}
	const built = arenaRefOf(node);
	if (built?.at !== undefined) {
		const { arena, at } = built;
		return writeEach(wireSides(arena, trivia), (side, wire) => arena.writeSide(at, side, wire, node));
	}
	refuseArenaEntries(trivia);
	if (isObjectNode(node)) return objectsOf(node[HANDLE]).writeSides(node, trivia as TriviaSides<unknown>);
	const own = triviaOf(node);
	setTriviaOf(node as AnyUntypedNode, own === undefined ? trivia : { ...own, ...trivia });
}

function writeEach(sides: TriviaSides<WireNode>, write: (side: TriviaSideName, entries: readonly WireNode[]) => void): void {
	for (const side of TRIVIA_SIDES) if (sides[side] !== undefined) write(side, sides[side]);
}

export function leafWireSides(leaf: object, arena: Arena): TriviaSides<WireNode> | undefined {
	const own = writtenSides(leaf);
	return own === undefined ? undefined : wireSides(arena, own);
}

export function entriesBeside(leaf: LeafLiteral, sides: TriviaSides<unknown>) {
	const handle = leaf[HANDLE]!;
	const entries = mapTriviaEntries(sides, (items) => inEngine(handle, () => items.map((item) => triviaEntryOf(item, handle))));
	for (const side of ['leading', 'trailing'] as const) refuseBeside(leaf, handle, side, entries[side] ?? []);
	return entries;
}

export function writePlacedSides(leaf: LeafLiteral, place: LeafPlace, sides: TriviaSides<unknown>): void {
	const handle = leaf[HANDLE]!;
	const entries = entriesBeside(leaf, sides);
	if (handle.arena !== undefined) handle.arena.writePlacedSides(place, wireSides(handle.arena, entries as NodeTrivia));
	else if (leaf instanceof WordLiteral) objectsOf(handle).writeWordSides(place, entries as never);
	else objectsOf(handle).writePlacedSides(place, entries);
}

export function writeUnitSides(node: object, units: readonly UnitSidesWire[]): void {
	const built = arenaRefOf(node);
	if (built?.at !== undefined) return built.arena.writeUnitSides(built.at, units.map((unit) => ({ ...unit, ...wireSides(built.arena, unit as NodeTrivia) })), node);
	for (const unit of units) refuseArenaEntries(unit);
	if (isObjectNode(node)) objectsOf(node[HANDLE]).writeUnitSides(node, units);
	else setUnitSides(node, units);
}

function wireSides(arena: Arena, trivia: NodeTrivia): TriviaSides<WireNode> {
	return mapTriviaEntries(trivia as TriviaSides<TriviaEntry>, (entries) => entries.map((entry) => entryWire(entry, arena)));
}

function entryWire(entry: TriviaEntry, arena: Arena): WireNode {
	if (typeof entry === 'number') return entry;
	return sideEntryOf(entry, arena) ?? toNodeData(snapshotOf(entry) as AnyUntypedNode, PLAIN_KINDS);
}

export function setSides(node: object, handle: EngineHandle, sides: TriviaSides<unknown>): void {
	const { trivia: facts } = handle.current;
	for (const side of TRIVIA_SIDES) {
		const items = sides[side];
		if (items === undefined) continue;
		if (side === 'inner') refuseInner(node, facts);
		const entries = inEngine(handle, () => items.map((item) => triviaEntryOf(item, handle)));
		if (side !== 'inner') refuseBeside(node as AnyUntypedNode, handle, side, entries);
		writeTrivia(node, { [side]: entries });
	}
}

function refuseBeside(node: { readonly $type: number }, handle: EngineHandle, side: 'leading' | 'trailing', entries: readonly unknown[]): void {
	refuseUnreadableComments(handle.current.trivia, handle.refusedComments?.(node.$type, side) ?? [], node.$type, side, entries);
}

function refuseInner(node: object, facts: TriviaFacts): void {
	const { $type } = node as AnyUntypedNode;
	refuseInnerSide(facts, facts.kindName($type) ?? String($type));
}

export function sideRead(node: object, handle: EngineHandle | undefined, side: TriviaSideName): readonly TriviaEntry[] {
	if (side === 'inner' && handle !== undefined) refuseInner(node, handle.current.trivia);
	return sideHeld(node, handle, side);
}

export function sideHeld(node: object, handle: EngineHandle | undefined, side: TriviaSideName): readonly TriviaEntry[] {
	if (handle === undefined) throw new Error(NO_ENGINE);
	return entryViews(node, handle, sideEntries(node, side), side);
}

export function sidesRead(node: object): TriviaSides<TriviaEntry> | undefined {
	const held = sidesOf(node);
	return held === undefined ? undefined : mapTriviaEntries(held as TriviaSides<TriviaEntry>, (_entries, side) => sideRead(node, handleOf(node), side));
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
