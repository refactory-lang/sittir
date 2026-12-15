import { hydrateOn, hydrateStored } from './engine-scope.ts';
import { isCoordinate, readNode, type TreeHandle } from './read.ts';
import { isRecordPosition, READ_TREE, type Held } from './handle.ts';
import { viewOfLiteral } from './leaf-literal.ts';
import { undoIfFillFails } from './list-fills.ts';
import { nativeSlotReader } from './record-view.ts';

export type HydrateOne = (value: unknown) => unknown;

const hydratedLists = new WeakSet<readonly unknown[]>();

export function hydrateSlotBy(node: object, key: string, hydrateOne: HydrateOne): unknown {
	const slots = node as Record<string, unknown>;
	const child = hydrateOne(viewOfLiteral(slots[key], node));
	if (child !== slots[key]) {
		undoIfFillFails(slots, key, slots[key]);
		slots[key] = child;
	}
	return child;
}

export function hydrateSlotsBy(node: object, key: string, hydrateOne: HydrateOne): readonly unknown[] {
	const slots = node as Record<string, unknown>;
	const stored = slots[key];
	if (!Array.isArray(stored)) return [hydrateSlotBy(node, key, hydrateOne)];
	if (hydratedLists.has(stored)) return stored;
	const children = Object.freeze(stored.map((entry) => hydrateOne(viewOfLiteral(entry, node))));
	hydratedLists.add(children);
	undoIfFillFails(slots, key, stored);
	slots[key] = children;
	return children;
}

export function hydrateStoredSlot(node: object, key: string): unknown {
	return hydrateSlotBy(node, key, hydrateStored);
}

export function hydrateStoredSlots(node: object, key: string): readonly unknown[] {
	return hydrateSlotsBy(node, key, hydrateStored);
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

export function objectSlot(node: Held, key: string): unknown {
	const tree = node[READ_TREE];
	return tree === undefined ? hydrateStoredSlot(node, key) : hydrateSlotWith(node, key, tree, wrapOn);
}

export function objectSlots(node: Held, key: string): readonly unknown[] {
	const tree = node[READ_TREE];
	return tree === undefined ? hydrateStoredSlots(node, key) : hydrateSlotsWith(node, key, tree, wrapOn);
}

export function storedSlotRead(node: object, accessor: string, storage: string, many = Array.isArray((node as Record<string, unknown>)[storage])): unknown {
	const native = nativeSlotReader(node, accessor);
	if (native !== undefined) return native.call(node);
	if (isRecordPosition(node)) return (node as unknown as Record<string, (() => unknown) | undefined>)[accessor]?.call(node);
	if (!(storage in node)) return undefined;
	return many ? objectSlots(node as Held, storage) : objectSlot(node as Held, storage);
}
