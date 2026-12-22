import type { AnyUntypedNode, QuerySlotEntry } from '@sittir/types';
import { isFlagPlace, type Arena, type BuiltPlaceRow } from './built-arena.ts';
import { hydrateOn, hydrateStored } from './engine-scope.ts';
import { isRecordPosition, READ_TREE, resolveRoot, type Held, type RecordPosition } from './handle.ts';
import { viewOfLiteral } from './leaf-literal.ts';
import { carryPlace, coordinateOf } from './node-data.ts';
import type { TreeHandle } from './read.ts';
import { childPosition, recordCount, recordFlag, recordItem, recordLength, recordSlot } from './record-view.ts';
import { hydrateWith, isTypedNode, type WrapNode } from './stored-slot.ts';

type Members = Readonly<Record<string, unknown>>;
type Accessors = Readonly<Record<string, (() => unknown) | undefined>>;

export abstract class StoredNode {
	abstract readonly kind: number;
	abstract readonly node: AnyUntypedNode;
	abstract slot(row: QuerySlotEntry): unknown;
	abstract length(row: QuerySlotEntry): number;
	abstract item(row: QuerySlotEntry, at: number): unknown;

	placed(row: QuerySlotEntry, at: number): unknown {
		const held = this.item(row, at);
		return held instanceof StoredNode ? held.node : held;
	}
}

const viewOn: WrapNode = (data, tree) => hydrateOn(tree, data);
const asRead: WrapNode = (data) => data;

const hasKind = (value: unknown): value is Members & { readonly $type: number } => typeof value === 'object' && value !== null && typeof (value as Members).$type === 'number';

export class ObjectNode extends StoredNode {
	readonly #held: Members & { readonly $type: number };
	readonly #tree: TreeHandle | undefined;
	#node: AnyUntypedNode | undefined;

	constructor(held: Members & { readonly $type: number }, tree: TreeHandle | undefined) {
		super();
		this.#held = held;
		this.#tree = tree;
	}

	get kind(): number {
		return this.#held.$type;
	}

	get node(): AnyUntypedNode {
		return (this.#node ??= (isTypedNode(this.#held) ? this.#held : this.#hydrated()) as AnyUntypedNode);
	}

	#hydrated(): object {
		const node = hydrateWith(this.#held, this.#tree!, viewOn) as object;
		if (coordinateOf(this.#held) === undefined) carryPlace(this.#held, node);
		return node;
	}

	slot([, , , key]: QuerySlotEntry): unknown {
		return this.#read(this.#held[key]);
	}

	length([, , , key]: QuerySlotEntry): number {
		const stored = this.#held[key];
		return Array.isArray(stored) ? stored.length : stored === undefined || stored === null ? 0 : 1;
	}

	item(row: QuerySlotEntry, at: number): unknown {
		return this.#read(this.placed(row, at));
	}

	override placed([, , , key]: QuerySlotEntry, at: number): unknown {
		const stored = this.#held[key];
		return Array.isArray(stored) ? (stored[at] as unknown) : stored;
	}

	#read(stored: unknown): unknown {
		const literal = viewOfLiteral(stored, this.#held);
		const value = this.#tree === undefined ? hydrateStored(literal) : hydrateWith(literal, this.#tree, asRead);
		return hasKind(value) ? storedNodeOf(value, this.#tree) : value;
	}
}

export class RecordNode extends StoredNode {
	readonly #position: RecordPosition;
	readonly #arena: Arena;
	readonly #places: readonly BuiltPlaceRow[];
	#node: AnyUntypedNode | undefined;

	constructor(position: RecordPosition, arena: Arena, places: readonly BuiltPlaceRow[], node?: AnyUntypedNode) {
		super();
		this.#position = position;
		this.#arena = arena;
		this.#places = places;
		this.#node = node;
	}

	get kind(): number {
		return this.#position.$type;
	}

	get node(): AnyUntypedNode {
		const { $at, $link, $cellWord, $item } = this.#position;
		return (this.#node ??= this.#arena.node($at, $link, $cellWord, $item) as AnyUntypedNode);
	}

	slot([, slot]: QuerySlotEntry): unknown {
		const place = this.#places[slot];
		if (place === undefined || place[0] === 'side') return undefined;
		if (place.length === 1) return recordCount(this.#position, place[0]);
		if (isFlagPlace(place)) return recordFlag(this.#position, place[0], place[1]);
		const child = childPosition(this.#position, place[0]);
		return child === undefined ? hydrateWith(recordSlot(this.#position, place[0]), this.#position.$tree, viewOn) : recordNodeOf(child, this.#arena);
	}

	length(row: QuerySlotEntry): number {
		const word = this.#cellWord(row);
		return word === undefined ? 0 : recordLength(this.#position, word, true);
	}

	item(row: QuerySlotEntry, at: number): unknown {
		const word = this.#cellWord(row)!;
		const child = childPosition(this.#position, word, at);
		return child === undefined ? hydrateWith(recordItem(this.#position, word, at), this.#position.$tree, viewOn) : recordNodeOf(child, this.#arena);
	}

	#cellWord([, slot]: QuerySlotEntry): number | undefined {
		const place = this.#places[slot];
		return place === undefined || place.length === 1 || isFlagPlace(place) || place[0] === 'side' ? undefined : place[0];
	}
}

export class ViewNode extends StoredNode {
	readonly node: AnyUntypedNode;

	constructor(node: AnyUntypedNode) {
		super();
		this.node = node;
	}

	get kind(): number {
		return this.node.$type;
	}

	slot([accessor]: QuerySlotEntry): unknown {
		return (this.node as unknown as Accessors)[accessor]?.call(this.node);
	}

	length(row: QuerySlotEntry): number {
		return (this.slot(row) as readonly unknown[] | undefined)?.length ?? 0;
	}

	item(row: QuerySlotEntry, at: number): unknown {
		return (this.slot(row) as readonly unknown[])[at];
	}
}

function recordNodeOf(position: RecordPosition, arena: Arena, node?: AnyUntypedNode): StoredNode {
	const places = arena.writtenPlaces(position.$type);
	return places === undefined ? new ViewNode(node ?? (arena.node(position.$at, position.$link, position.$cellWord, position.$item) as AnyUntypedNode)) : new RecordNode(position, arena, places, node);
}

export function storedNodeOf(node: object, tree: TreeHandle | undefined = undefined): StoredNode {
	resolveRoot(node);
	if (!isRecordPosition(node)) return new ObjectNode(node as Members & { readonly $type: number }, (node as unknown as Held)[READ_TREE] ?? (isTypedNode(node) ? undefined : tree));
	const { arena } = node.$tree;
	return arena === undefined ? new ViewNode(node as unknown as AnyUntypedNode) : recordNodeOf(node, arena, node as unknown as AnyUntypedNode);
}
