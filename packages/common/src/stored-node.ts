import type { AnyUntypedNode, LanguageSlots, NodeMarker } from '@semmetree/types';
import { isCellPlace, isFlagPlace, type Arena, type BuiltPlaceRow } from './built-arena.ts';
import { hydrateOn, type TreeEngineHandle } from './engine-scope.ts';
import { dataOf, HANDLE, isObjectNode, isRecordPosition, resolveRoot, type ObjectLink, type RecordPosition } from './handle.ts';
import type { CopyTokens } from './node-data.ts';
import { isCoordinate } from './read.ts';
import { childPosition, recordCount, recordFlag, recordItem, recordLength, recordSlot } from './record-view.ts';
import { NODE_BRAND } from './node-brand.ts';
import { hydrateWith, isTypedNode, linked, opaqueText, readChild, type WrapNode } from './stored-slot.ts';

type Members = Readonly<Record<string, unknown>>;
type Accessors = Readonly<Record<string, (() => unknown) | undefined>>;

export abstract class StoredNode {
	abstract readonly kind: number;
	abstract readonly node: AnyUntypedNode;
	protected readonly slots: LanguageSlots;

	constructor(slots: LanguageSlots) {
		this.slots = slots;
	}

	abstract slot(accessor: string): unknown;
	abstract lengthAt(accessor: string, key: string, slot: number): number;
	abstract item(accessor: string, at: number): unknown;

	length(accessor: string): number {
		const slot = this.slots.slotNamed(this.kind, accessor)!;
		return this.lengthAt(accessor, this.slots.slotKey(this.kind, slot)!, slot);
	}

	get opaqueText(): string | undefined {
		return opaqueText(this.node);
	}

	kept(_copies: CopyTokens | undefined): unknown {
		return this.node;
	}

	keptItem(accessor: string, at: number, copies: CopyTokens | undefined): unknown {
		const held = this.item(accessor, at);
		return held instanceof StoredNode ? held.kept(copies) : held;
	}
}

const viewOn: WrapNode = (data, tree) => hydrateOn(tree, data);

export class ObjectNode extends StoredNode {
	readonly data: Members & { readonly $type: number };
	readonly #stored: object;
	readonly #handle: TreeEngineHandle | undefined;
	readonly #link: ObjectLink | null;
	#node: AnyUntypedNode | undefined;

	constructor(data: object, slots: LanguageSlots, handle: TreeEngineHandle | undefined, link: ObjectLink | null, node?: object, stored: object = data) {
		super(slots);
		this.data = data as Members & { readonly $type: number };
		this.#stored = stored;
		this.#handle = handle;
		this.#link = link;
		this.#node = node as AnyUntypedNode | undefined;
	}

	get kind(): number {
		return this.data.$type;
	}

	get node(): AnyUntypedNode {
		return (this.#node ??= this.#handle!.view(this.data, this.#handle, this.#link) as AnyUntypedNode);
	}

	override get opaqueText(): string | undefined {
		return opaqueText(this.data);
	}

	override kept(copies: CopyTokens | undefined): unknown {
		const objects = this.#handle?.objects;
		if (objects === undefined) return this.node;
		return objects.unrouted(copies === undefined ? this.#stored : objects.copyOf(this.#stored, copies));
	}

	slot(accessor: string): unknown {
		const key = this.#keyOf(accessor);
		return this.#read(this.data[key], key, -1);
	}

	lengthAt(_accessor: string, key: string): number {
		const stored = this.data[key];
		return Array.isArray(stored) ? stored.length : stored === undefined || stored === null ? 0 : 1;
	}

	item(accessor: string, at: number): unknown {
		const key = this.#keyOf(accessor);
		return this.#read(this.#itemAt(key, at), key, Array.isArray(this.data[key]) ? at : -1);
	}

	override keptItem(accessor: string, at: number, copies: CopyTokens | undefined): unknown {
		const objects = this.#handle?.objects;
		if (objects === undefined) return super.keptItem(accessor, at, copies);
		const stored = this.#itemAt(this.#keyOf(accessor), at);
		if (typeof stored !== 'object' || stored === null) return stored;
		return objects.unrouted(copies === undefined ? stored : objects.copyOf(stored, copies));
	}

	#keyOf(accessor: string): string {
		return this.slots.slotKey(this.kind, this.slots.slotNamed(this.kind, accessor)!)!;
	}

	#itemAt(key: string, at: number): unknown {
		const stored = this.data[key];
		return Array.isArray(stored) ? (stored[at] as unknown) : stored;
	}

	#read(stored: unknown, key: string, at: number): unknown {
		const value = isCoordinate(stored) ? readChild(stored) : stored;
		if (typeof value !== 'object' || value === null || typeof (value as Members).$type !== 'number') return value;
		if (isTypedNode(value)) return storedNodeOf(value, this.slots);
		return new ObjectNode(value, this.slots, this.#handle, this.#link === null ? null : linked(this.#link, key, at), undefined, stored as object);
	}
}

const cellPlaceOf = (place: BuiltPlaceRow | undefined): readonly [word: number, run: boolean] | undefined => (place === undefined || !isCellPlace(place) ? undefined : [place[0], place[1]]);

export class RecordNode extends StoredNode {
	readonly #position: RecordPosition;
	readonly #arena: Arena;
	readonly #places: readonly BuiltPlaceRow[];
	#node: AnyUntypedNode | undefined;

	constructor(position: RecordPosition, slots: LanguageSlots, arena: Arena, places: readonly BuiltPlaceRow[], node?: AnyUntypedNode) {
		super(slots);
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

	override get opaqueText(): string | undefined {
		return this.#arena.opaqueText(this.#position.$at);
	}

	override kept(copies: CopyTokens | undefined): unknown {
		return copies === undefined ? bare(this.#position) : this.node;
	}

	slot(accessor: string): unknown {
		const place = this.#placeOf(accessor);
		if (place === undefined || place[0] === 'side') return undefined;
		if (place.length === 1) return recordCount(this.#position, place[0]);
		if (isFlagPlace(place)) return recordFlag(this.#position, place[0], place[1]);
		const child = childPosition(this.#position, place[0]);
		return child === undefined ? hydrateWith(recordSlot(this.#position, place[0]), this.#position.$tree, viewOn) : recordNodeOf(child, this.slots, this.#arena);
	}

	lengthAt(_accessor: string, _key: string, slot: number): number {
		const place = cellPlaceOf(this.#places[slot]);
		return place === undefined ? 0 : recordLength(this.#position, ...place);
	}

	item(accessor: string, at: number): unknown {
		const [word, run] = cellPlaceOf(this.#placeOf(accessor))!;
		if (!run) return this.slot(accessor);
		const child = childPosition(this.#position, word, at);
		return child === undefined ? hydrateWith(recordItem(this.#position, word, at), this.#position.$tree, viewOn) : recordNodeOf(child, this.slots, this.#arena);
	}

	#placeOf(accessor: string): BuiltPlaceRow | undefined {
		return this.#places[this.slots.slotNamed(this.kind, accessor)!];
	}
}

export class AccessorNode extends StoredNode {
	readonly node: AnyUntypedNode;
	readonly #position: RecordPosition | undefined;

	constructor(node: AnyUntypedNode, slots: LanguageSlots, position?: RecordPosition) {
		super(slots);
		this.node = node;
		this.#position = position;
	}

	get kind(): number {
		return this.node.$type;
	}

	override kept(copies: CopyTokens | undefined): unknown {
		return copies !== undefined || this.#position === undefined ? this.node : bare(this.#position);
	}

	slot(accessor: string): unknown {
		return (this.node as unknown as Accessors)[accessor]?.call(this.node);
	}

	lengthAt(accessor: string): number {
		return (this.slot(accessor) as readonly unknown[] | undefined)?.length ?? 0;
	}

	item(accessor: string, at: number): unknown {
		return (this.slot(accessor) as readonly unknown[])[at];
	}
}

function bare({ $type, $tree, $at, $link, $cellWord, $item }: RecordPosition): RecordPosition & NodeMarker {
	return { $type, $tree, $at, $_layout: undefined, $link, $cellWord, $item, [NODE_BRAND]: true };
}

function recordNodeOf(position: RecordPosition, slots: LanguageSlots, arena: Arena, node?: AnyUntypedNode): StoredNode {
	const places = arena.writtenPlaces(position.$type);
	return places === undefined ? new AccessorNode(node ?? (arena.node(position.$at, position.$link, position.$cellWord, position.$item) as AnyUntypedNode), slots, position) : new RecordNode(position, slots, arena, places, node);
}

export function storedNodeOf(node: object, slots: LanguageSlots, handle?: TreeEngineHandle): StoredNode {
	resolveRoot(node);
	if (isObjectNode(node)) return new ObjectNode(dataOf(node), slots, node[HANDLE] as TreeEngineHandle | undefined, node.$link ?? null, node);
	const view = isTypedNode(node) ? (node as AnyUntypedNode) : undefined;
	if (!isRecordPosition(node)) return new ObjectNode(node, slots, handle, null, view);
	const { arena } = node.$tree;
	return arena === undefined ? new AccessorNode(node as unknown as AnyUntypedNode, slots) : recordNodeOf(node, slots, arena, view);
}
