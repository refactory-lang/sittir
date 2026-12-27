import type { NodeCoordinate } from '@sittir/types';
import { engineOf, hydrateStored, liveTreeOf, NO_ENGINE, treeEngineHandle, type EngineHandle, type TreeEngineHandle, type ViewNode } from './engine-scope.ts';
import { HANDLE, INPUT, isObjectNode, isRecordPosition, resolveRoot, type Held, type ObjectLink } from './handle.ts';
import { undoIfFillFails } from './list-fills.ts';
import type { NodeData } from './object-storage.ts';
import { isCoordinate, readNode, type TreeHandle } from './read.ts';
import { nativeSlotReader } from './record-view.ts';
import { treeOf } from './tree-token.ts';

type Members = Readonly<Record<string, unknown>>;

const isHeld = (value: unknown): value is object => typeof value === 'object' && value !== null;

export function linked(link: ObjectLink, key: string, item: number): ObjectLink {
	return { link, key, item, root: link.root };
}

export function linkOf(node: Held): ObjectLink | null {
	resolveRoot(node);
	const link = node.$link ?? null;
	if (link !== null && link.link === null) node[HANDLE]?.objects?.keep(link.root, node[INPUT]);
	return link;
}

const dataRead = new WeakMap<NodeCoordinate, object>();

export function readChild(coordinate: NodeCoordinate): unknown {
	const tree = liveTreeOf(coordinate);
	if (tree.arena !== undefined) return hydrateStored(coordinate);
	const known = dataRead.get(coordinate);
	if (known !== undefined) return known;
	const data = readNode(tree, coordinate);
	if (isHeld(data)) dataRead.set(coordinate, data);
	return data;
}

export function childView(stored: unknown, handle: EngineHandle | undefined, route: ObjectLink | null, view: ViewNode, given?: unknown): unknown {
	const read = isCoordinate(stored);
	const data = read ? readChild(stored) : stored;
	if (!isHeld(data) || isTypedNode(data)) return data;
	return view(data as NodeData, handle ?? (read ? treeEngineHandle(treeOf(stored)!) : undefined), route, given);
}

const routeUnder = (link: ObjectLink | null, key: string, item: number): ObjectLink | null => (link === null ? null : linked(link, key, item));

export function objectSlot(node: object, key: string, view: ViewNode): unknown {
	const held = node as Held;
	const link = linkOf(held);
	const stored = held[INPUT][key];
	if (!isHeld(stored) || Array.isArray(stored)) return stored;
	const cache = (held.$cache ??= {});
	return cache[key] ?? keptIn(cache, key, childView(stored, held[HANDLE], routeUnder(link, key, -1), view));
}

export function objectSlots(node: object, key: string, view: ViewNode): readonly unknown[] {
	const held = node as Held;
	const link = linkOf(held);
	const stored = held[INPUT][key];
	if (!Array.isArray(stored)) return [objectSlot(node, key, view)];
	const cache = (held.$cache ??= {});
	return (cache[key] ?? keptIn(cache, key, Object.freeze(stored.map((entry: unknown, item) => itemView(held, link, key, item, entry, view))))) as readonly unknown[];
}

export function objectList(node: object, key: string, view: ViewNode): unknown {
	const held = node as Held;
	const link = linkOf(held);
	const place = link === null || held.$cache?.[key] !== undefined ? undefined : listPlaceOf(node as unknown as ArrayLike<unknown>, link);
	if (place === undefined || place.key !== key) return objectSlot(node, key, view);
	return keptIn((held.$cache ??= {}), key, childView(held[INPUT][key], held[HANDLE], place, view, node));
}

function listPlaceOf(owner: ArrayLike<unknown>, link: ObjectLink): ObjectLink | undefined {
	for (let item = 0; item < owner.length; item++) {
		const place = placeUnder(owner[item], link);
		if (place !== undefined) return place;
	}
	return undefined;
}

function placeUnder(node: unknown, holder: ObjectLink): ObjectLink | undefined {
	let at = isHeld(node) ? (node as Partial<Held>).$link : undefined;
	while (at != null && at.link !== holder) at = at.link;
	return at ?? undefined;
}

function keptIn(cache: Record<string, unknown>, key: string, child: unknown): unknown {
	undoIfFillFails(cache, key, undefined);
	return (cache[key] = child);
}

export function viewsOf(entries: readonly unknown[], handle: EngineHandle | undefined, holder: ObjectLink | null, key: string, view: ViewNode): readonly unknown[] {
	return entries.map((entry, item) => childView(entry, handle, routeUnder(holder, key, item), view));
}

function itemView(list: Held, link: ObjectLink | null, key: string, item: number, stored: unknown, view: ViewNode): unknown {
	const member = (list as unknown as Readonly<Record<number, unknown>>)[item];
	const place = link === null ? undefined : placeUnder(member, link);
	if (place === undefined || place.key !== key || place.item !== item) return childView(stored, list[HANDLE], routeUnder(link, key, item), view);
	const own = (member as Held).$link!;
	if (own === place) return member;
	const wrapper = childView(stored, list[HANDLE], place, view) as Held;
	if (own.link === place) wrapper.$cache = { [own.key]: member };
	return wrapper;
}

export function standsAt(node: unknown, link: ObjectLink, key: string, item: number): node is Held {
	const own = isHeld(node) ? (node as Partial<Held>).$link : undefined;
	return own != null && own.link === link && own.key === key && own.item === item;
}

export function wasReadAt(node: unknown, link: ObjectLink | null, key: string): boolean {
	const own = isHeld(node) ? (node as Partial<Held>).$link : undefined;
	return own != null && own.key === key && isSamePlace(own.link, link);
}

function isSamePlace(one: ObjectLink | null, other: ObjectLink | null): boolean {
	if (one === null || other === null) return false;
	return one === other || (one.key === other.key && one.item === other.item && isSamePlace(one.link, other.link));
}

/** Whether `node` is typed: it carries the methods `withMethods` attaches, so a wrap or a builder produced it. */
export function isTypedNode(node: object): boolean {
	return typeof (node as { readonly $render?: unknown }).$render === 'function';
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

export function opaqueText(node: object): string | undefined {
	const text = (node as { readonly $verbatim?: unknown }).$verbatim;
	return typeof text === 'string' ? text : undefined;
}

const notItsSlots = (node: object, text: string, accessor?: string): string => {
	const { $type: kind } = node as { readonly $type: number };
	return `${engineOf(node)?.trivia.kindName(kind) ?? String(kind)}${accessor === undefined ? '' : `.${accessor}`}: ${JSON.stringify(text)} is not made of this kind's slots`;
};

export function readInterior<T>(node: object, accessor: string, value: T): T {
	if (value !== undefined && value !== '') return value;
	const text = opaqueText(node);
	if (text !== undefined) throw new TypeError(`${notItsSlots(node, text, accessor)}, so it holds none to read`);
	return value;
}

export function slotTablesOf(node: object): TreeEngineHandle | undefined {
	return isObjectNode(node) ? (node[HANDLE] as TreeEngineHandle | undefined) : isRecordPosition(node) ? treeEngineHandle(node.$tree) : undefined;
}

export function refusePartOfOpaque(node: object, given: (key: string) => boolean): void {
	const text = opaqueText(node);
	if (text === undefined) return;
	const rows = slotTablesOf(node)?.querySlots[(node as { readonly $type: number }).$type] ?? [];
	if (rows.every(([, , , key]) => given(key))) return;
	throw new TypeError(`${notItsSlots(node, text)}, so a change gives all of them: ${rows.map(([accessor]) => accessor).join(', ')}`);
}

export function storedSlotRead(node: object, accessor: string, storage: string, many?: boolean, view?: ViewNode): unknown {
	if (!isObjectNode(node)) {
		const native = nativeSlotReader(node, accessor);
		if (native !== undefined) return native.call(node);
		if (!isRecordPosition(node)) return (node as Members)[storage];
		return opaqueText(node) === undefined ? (node as unknown as Record<string, (() => unknown) | undefined>)[accessor]?.call(node) : undefined;
	}
	const data = node[INPUT];
	if (!(storage in data) || opaqueText(data) !== undefined) return undefined;
	const viewed = view ?? (node[HANDLE] as TreeEngineHandle | undefined)?.view;
	if (viewed === undefined) throw new Error(NO_ENGINE);
	return (many ?? Array.isArray(data[storage])) ? objectSlots(node, storage, viewed) : objectList(node, storage, viewed);
}
