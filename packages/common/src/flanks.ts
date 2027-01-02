import type { Arena } from './built-arena.ts';
import { arenaRefOf } from './built-ref.ts';
import type { DraftPlace } from './draft-list.ts';
import { ERROR_KIND_ID } from './error-kind.ts';
import { dataOf, INPUT, isObjectNode } from './handle.ts';
import { arenaOf, isSameItem } from './node-data.ts';
import type { SlotChange } from './object-storage.ts';
import { storedNodeOf } from './stored-node.ts';
import { slotTablesOf } from './stored-slot.ts';

const FLANK_RANGE = 2 ** 8;

const errorTextOf = (item: unknown): unknown => ((item as { readonly $type?: unknown } | undefined)?.$type === ERROR_KIND_ID ? (dataOf(item as object) as { readonly $text?: unknown }).$text : undefined);

function stays(stood: unknown, stands: unknown, arena: Arena | undefined): boolean {
	if (stood === stands || isSameItem(stood, stands, arena)) return true;
	if (arena !== undefined) return false;
	const text = errorTextOf(stood);
	return text !== undefined && text === errorTextOf(stands);
}

function flanksKept(flanks: number, before: boolean, after: boolean): number | undefined {
	const first = flanks % FLANK_RANGE;
	return (before ? first : 0) + (after ? flanks - first : 0) || undefined;
}

export function lostFlanks(stood = 0, stands = 0): readonly [before: boolean, after: boolean] {
	const [had, has] = [stood % FLANK_RANGE, stands % FLANK_RANGE];
	return [had !== 0 && has === 0, stood > had && stands === has];
}

export function flanksBeside(flanks: number, stood: readonly unknown[], stands: readonly unknown[], arena: Arena | undefined): number | undefined {
	return flanksKept(flanks, stays(stood[0], stands[0], arena), stays(stood.at(-1), stands.at(-1), arena));
}

export function flanksLeft(flanks: number, root: object, changes: readonly SlotChange[]): number | undefined {
	const language = slotTablesOf(root)!.slots;
	const stored = storedNodeOf(root, language);
	const slots: HeldSlot[] = [];
	language.visitSlots(stored.kind, (accessor, key, slot) => slots.push({ accessor, length: stored.lengthAt(accessor, key, slot), given: givenEnds(changes, key) }) > 0);
	const kept = (end: 0 | 1): boolean => {
		const order = end === 0 ? slots : slots.toReversed();
		const original = ({ length }: HeldSlot): number => (end === 0 ? 0 : length - 1);
		const stood = order.find((slot) => slot.length > 0);
		const stands = order.find((slot) => (slot.given === undefined ? slot.length > 0 : slot.given[end] !== undefined));
		if (stood === undefined || stands === undefined) return stood === stands;
		const place = stands.given?.[end] ?? { original: original(stands), value: undefined };
		if (stands === stood && place.original === original(stood)) return true;
		return stays(stored.keptItem(stood.accessor, original(stood), undefined), place.original === undefined ? place.value : stored.keptItem(stands.accessor, place.original, undefined), arenaOf(root));
	};
	return flanksKept(flanks, kept(0), kept(1));
}

type SlotEnds = readonly [first: DraftPlace | undefined, last: DraftPlace | undefined];

interface HeldSlot {
	readonly accessor: string;
	readonly length: number;
	readonly given: SlotEnds | undefined;
}

function givenEnds(changes: readonly SlotChange[], key: string): SlotEnds | undefined {
	const change = changes.find((each) => each.key === key);
	if (change === undefined) return undefined;
	if (change.ends !== undefined) return change.ends();
	const items = Array.isArray(change.value) ? (change.value as readonly unknown[]) : [change.value];
	const placeOf = (item: unknown): DraftPlace | undefined => (item === undefined || item === null ? undefined : { original: undefined, value: item });
	return [placeOf(items[0]), placeOf(items.at(-1))];
}

export function flanksOf(node: object): number | undefined {
	if (isObjectNode(node)) return node[INPUT].$_layout?.flanks;
	const built = arenaRefOf(node);
	return built?.at === undefined ? undefined : built.arena.flanksAt(built.at);
}

export function setFlanks(node: object, flanks: number | undefined): void {
	if (isObjectNode(node)) {
		const data = node[INPUT];
		const { flanks: _, ...layout } = data.$_layout ?? {};
		data.$_layout = flanks === undefined ? layout : { ...layout, flanks };
		return;
	}
	const built = arenaRefOf(node);
	if (built?.at !== undefined) built.arena.setFlanks(built.at, flanks);
}
