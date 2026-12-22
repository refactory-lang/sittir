import { hydrateOn, hydrateStored } from './engine-scope.ts';
import { isRecordPosition, isReplaced, READ_TREE, type Held, type LinkedObject, type ObjectLink } from './handle.ts';
import { LEAF_HOLDER, LEAF_LITERAL, viewOfLiteral, type HeldLeaf } from './leaf-literal.ts';
import { undoIfFillFails } from './list-fills.ts';
import { coordinateOf, placeOf, standFor } from './node-data.ts';
import { enterRoute, linkOf, storedData } from './object-route.ts';
import { isCoordinate, readNode, type TreeHandle } from './read.ts';
import { nativeSlotReader } from './record-view.ts';

export type HydrateOne = (value: unknown) => unknown;

type Slots = Record<string, unknown> & LinkedObject;

const hydratedLists = new WeakMap<readonly unknown[], ObjectLink | null>();

const isHeld = (value: unknown): value is object & LinkedObject => typeof value === 'object' && value !== null;
const isCurrent = (holder: ObjectLink): boolean => holder.link !== null || !isReplaced(holder.root);

export function hydrateSlotBy(node: object, key: string, hydrateOne: HydrateOne): unknown {
	const slots = node as Slots;
	const stored = slots[key];
	if (!isHeld(stored)) return stored;
	const holder = slots.$link;
	if (holder != null) return stored.$link?.link === holder && isCurrent(holder) ? stored : routedSlot(slots, key, hydrateOne);
	const own = viewOfLiteral(stored, node) as object;
	const child = isTypedNode(own) ? own : hydrateOne(own);
	if (child !== stored) {
		undoIfFillFails(slots, key, stored);
		slots[key] = child;
	}
	return child;
}

export function hydrateSlotsBy(node: object, key: string, hydrateOne: HydrateOne): readonly unknown[] {
	const slots = node as Slots;
	const stored = slots[key];
	if (!Array.isArray(stored)) return [hydrateSlotBy(node, key, hydrateOne)];
	const holder = slots.$link;
	const heldBy = hydratedLists.get(stored);
	if (holder != null) return heldBy === holder && isCurrent(holder) ? stored : routedSlots(slots, key, hydrateOne);
	return heldBy === null ? stored : holdList(slots, key, stored, null, (entry) => hydrateOne(viewOfLiteral(entry, node)));
}

function holdList(slots: Slots, key: string, stored: readonly unknown[], holder: ObjectLink | null, hydrate: (entry: unknown, item: number) => unknown): readonly unknown[] {
	const children = Object.freeze(stored.map(hydrate));
	hydratedLists.set(children, holder);
	undoIfFillFails(slots, key, stored);
	slots[key] = children;
	return children;
}

function routedSlot(slots: Slots, key: string, hydrateOne: HydrateOne): unknown {
	const holder = linkOf(slots)!;
	const stored = slots[key];
	if (!isHeld(stored) || stored.$link?.link === holder) return stored;
	const child = viewAt({ link: holder, key, item: -1, root: holder.root }, stored, slots, hydrateOne);
	if (child !== stored) {
		undoIfFillFails(slots, key, stored);
		slots[key] = child;
	}
	return child;
}

function routedSlots(slots: Slots, key: string, hydrateOne: HydrateOne): readonly unknown[] {
	const holder = linkOf(slots)!;
	return holdList(slots, key, slots[key] as readonly unknown[], holder, (entry, item) => viewAt({ link: holder, key, item, root: holder.root }, entry, slots, hydrateOne));
}

export function viewAt(route: ObjectLink, stored: unknown, node: object, hydrateOne: HydrateOne): unknown {
	if (!isHeld(stored)) return stored;
	const held = stored as Partial<HeldLeaf> & { $link?: ObjectLink | null } & Partial<Held>;
	if (held[LEAF_HOLDER] === node && held.$link === null) {
		held.$link = route;
		return held;
	}
	enterRoute(route);
	try {
		const leaf = viewOfLiteral(stored, node);
		if (leaf !== stored || held[LEAF_LITERAL] !== undefined) return leaf;
		return isTypedNode(stored) ? viewOfNode(stored, (held[READ_TREE] ?? (node as Held)[READ_TREE] ?? route.root.tree)!) : hydrateOne(stored);
	} finally {
		enterRoute(null);
	}
}

function viewOfNode(stored: object, tree: TreeHandle): unknown {
	const view = hydrateOn(tree, storedData(stored)) as object;
	if (coordinateOf(stored) === undefined) standFor(view, placeOf(stored));
	return view;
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

/** The value of slot `key` of a wrapped node, hydrated by `hydrateWith` and written back into the slot. */
export function hydrateSlotWith(node: object, key: string, tree: TreeHandle, wrap: WrapNode): unknown {
	return hydrateSlotBy(node, key, (value) => hydrateWith(value, tree, wrap));
}

/** `hydrateSlotWith` for a list slot. */
export function hydrateSlotsWith(node: object, key: string, tree: TreeHandle, wrap: WrapNode): readonly unknown[] {
	return hydrateSlotsBy(node, key, (value) => hydrateWith(value, tree, wrap));
}

const wrapOn: WrapNode = (data, tree) => hydrateOn(tree, data);

export function objectSlot(node: object, key: string): unknown {
	const tree = (node as Held)[READ_TREE];
	return tree === undefined ? hydrateSlotBy(node, key, hydrateStored) : hydrateSlotWith(node, key, tree, wrapOn);
}

export function objectSlots(node: object, key: string): readonly unknown[] {
	const tree = (node as Held)[READ_TREE];
	return tree === undefined ? hydrateSlotsBy(node, key, hydrateStored) : hydrateSlotsWith(node, key, tree, wrapOn);
}

export function storedSlotRead(node: object, accessor: string, storage: string, many = Array.isArray((node as Record<string, unknown>)[storage])): unknown {
	if ((node as Held)[READ_TREE] === undefined) {
		const native = nativeSlotReader(node, accessor);
		if (native !== undefined) return native.call(node);
		if (isRecordPosition(node)) return (node as unknown as Record<string, (() => unknown) | undefined>)[accessor]?.call(node);
	}
	if (!(storage in node)) return undefined;
	return many ? objectSlots(node, storage) : objectSlot(node, storage);
}
