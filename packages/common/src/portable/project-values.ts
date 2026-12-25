import { engineOf, isLive } from '../engine-scope.ts';
import { keywordsRead, slotItems } from '../query-holds.ts';
import { integerValue } from '../number.ts';
import type { ErrorRegion, NodeTrivia, PortableCarried, PortableCarry, StepAnchor, UnitSidesWire } from '@sittir/types';
import { nodeText, parseErrorsOf, sidesOf, sourceTextOf, spanOf, unitSidesOf } from '../node-data.ts';
import { TRIVIA_SIDES } from '../trivia.ts';
import { isErrorNode } from '../utils.ts';
import { storedSlotRead } from '../stored-slot.ts';
import { treeOf } from '../tree-token.ts';
import { hasKind } from './classify.ts';
import { engineSlotsOf, treeOfNode } from '../record-view.ts';
import { spelledMember } from '../spelled.ts';

export interface ReadNode {
	readonly $type: number;
	readonly [accessor: string]: any;
}

export const isNode = hasKind as (value: unknown) => value is ReadNode;

export class PresentKeyword {
	constructor(
		readonly text: string,
		readonly kind: number | undefined
	) {}
}

export const accessedValues = (node: object, accessor: string): readonly unknown[] => slotItems(node, accessor).filter((item) => item !== null);

export const storedValues = (node: object, accessor: string, storage: string): readonly unknown[] => {
	const value = storedSlotRead(node, accessor, storage);
	return (Array.isArray(value) ? value : value === undefined ? [] : [value]).filter((item) => item !== null);
};

const rendered = new WeakMap<object, string>();

const renderedText = (node: { readonly $type: number }): string | undefined => {
	if (treeOf(node) !== undefined) return undefined;
	const engine = engineOf(node);
	if (engine === undefined || !isLive(engine)) return undefined;
	let text = rendered.get(node);
	if (text === undefined) {
		const output = engine.render(node);
		try {
			rendered.set(node, (text = output.toString()));
		} finally {
			output[Symbol.dispose]();
		}
	}
	return text;
};

export const valueText = (item: unknown, fixedText: (kind: number) => string | undefined): string | undefined => {
	if (item instanceof PresentKeyword) return item.text;
	if (typeof item === 'string') return item;
	if (typeof item === 'number') return fixedText(item);
	return hasKind(item) ? (sourceTextOf(item) ?? renderedText(item)) : undefined;
};

export const valueKinds = (item: unknown): readonly number[] =>
	item instanceof PresentKeyword ? (item.kind === undefined ? [] : [item.kind]) : item instanceof Carrying ? [item.element.$type] : typeof item === 'number' ? [item] : hasKind(item) ? [item.$type] : [];

export const delimitersOf = (item: unknown): readonly number[] => {
	const stamped = hasKind(item) ? (item as { readonly delimiter?: unknown }).delimiter : undefined;
	return typeof stamped === 'number' ? [stamped] : [];
};

export function anchoredValues<T>(items: readonly T[], anchor: StepAnchor | undefined): readonly T[];
export function anchoredValues<T>(items: T, anchor: StepAnchor | undefined): T;
export function anchoredValues(items: unknown, anchor: StepAnchor | undefined): unknown {
	return !Array.isArray(items) || anchor === undefined ? items : anchor === 'first' ? items.slice(0, 1) : anchor === 'last' ? items.slice(-1) : anchor === 'rest' ? items.slice(1) : items.length === 1 ? items : [];
}

export const asList = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);

export const presentValue = (value: unknown): unknown => (value === null || (Array.isArray(value) && value.length === 0) ? undefined : value);

export const storedRead = (node: object, native: (this: object) => unknown, accessor: string, storage: string): unknown =>
	treeOfNode(node) === undefined ? storedSlotRead(node, accessor, storage) : native.call(node);

export const presentItems = (value: unknown): readonly unknown[] => asList(value).filter((item) => item !== null);

export const keywordItems = (value: unknown, keyword: string, kind: number | undefined): readonly PresentKeyword[] =>
	asList(value).flatMap((item) => Array.from({ length: keywordsRead(item) }, () => new PresentKeyword(keyword, kind)));

export const unfit: unique symbol = Symbol('unfit');

type Open = (item: unknown) => unknown;

export const listed = (held: unknown, many: boolean): unknown => (held === undefined || held === null ? (many ? [] : undefined) : held);

export const openedIn = (held: unknown, open: Open, many: boolean): unknown =>
	held === undefined || held === null ? listed(held, many) : Array.isArray(held) ? held.flatMap((item) => openedOr(item, open)) : open(held);

export const openedOr = (item: unknown, open: Open): unknown => {
	const found = open(item);
	return found === unfit ? item : found;
};

export const unreadIn = (items: unknown, unreadOf: (item: ReadNode) => string | undefined): string | undefined => {
	for (const item of asList(items)) {
		const slot = isNode(item) ? unreadOf(item) : undefined;
		if (slot !== undefined) return slot;
	}
	return undefined;
};

export const severalIn = (items: unknown, admits: (kind: number) => boolean = () => true): boolean => asList(items).filter((item) => valueKinds(item).some(admits)).length > 1;

export const templated = (structure: Readonly<Record<string, unknown>>, slot: string, pattern: RegExp, holes: readonly string[], label: string): Readonly<Record<string, unknown>> => {
	const text = structure[slot];
	if (typeof text !== 'string') return structure;
	const groups = pattern.exec(text)?.groups;
	if (groups === undefined) throw new Error(`portable read: ${label}'s ${slot} ${JSON.stringify(text)} spells no ${label}`);
	return { ...structure, ...Object.fromEntries(holes.map((hole) => [hole, groups[hole]])) };
};

export const contentText = (item: unknown, contents: Readonly<Record<number, string>>): unknown => {
	const accessor = hasKind(item) ? contents[item.$type] : undefined;
	return accessor === undefined || !hasKind(item) ? item : (valueText(accessedValues(item, accessor)[0], () => undefined) ?? item);
};

export const leafText = (item: unknown, kinds: readonly number[]): unknown => (hasKind(item) && kinds.includes(item.$type) ? (nodeText(item) ?? item) : item);

export const textsOf = (items: readonly unknown[], fixedText: (kind: number) => string | undefined): readonly string[] => items.flatMap((item) => valueText(item, fixedText) ?? []);

export const sameText = (a: readonly string[], b: readonly string[]): boolean => a.length === 1 && b.length === 1 && a[0] === b[0];

export const factAt = (index: number, spelled: (position: number) => readonly string[]): { readonly index: number; readonly spelling?: string } | undefined => {
	if (index < 0) return undefined;
	const texts = spelled(index);
	return texts.length === 1 ? { index, spelling: texts[0]! } : { index };
};

export const spelledToken = (item: unknown, kind: number, text: string): unknown => (item === kind || (hasKind(item) && item.$type === kind) ? text : item);

export const kept = <T extends { readonly $type: number }>(node: T, carry: PortableCarry, carried: PortableCarried | undefined): T => {
	carried?.(node, carry);
	return handed(node);
};

export const keptWhole = <T extends { readonly $type: number }, H extends readonly (readonly [name: string, value: unknown, accessor: string])[]>(
	container: T,
	element: unknown,
	held: H,
	carried: PortableCarried | undefined,
	read: (carried: PortableCarried | undefined, held: H) => unknown
): unknown => {
	if (held.every(([, value]) => value === undefined)) return read(carried, held);
	let why: PortableCarry | undefined;
	const result = read((node, carry) => {
		if (node === element) why = carry;
		else carried?.(node, carry);
	}, held);
	if (result === element && why !== undefined) return kept(container, why, carried);
	const lost = held.find(([name, value]) => value !== undefined && !(typeof result === 'object' && result !== null && name in result));
	return lost === undefined ? result : kept(container, { reason: 'unread', slot: lost[2] }, carried);
};

const holders = new WeakMap<readonly ErrorRegion[], ReadonlySet<string>>();

const holderKey = (kind: number, span: { readonly start: number; readonly end: number }): string => `${kind}:${span.start}:${span.end}`;

const holdersOf = (errors: readonly ErrorRegion[]): ReadonlySet<string> => {
	const known = holders.get(errors);
	if (known !== undefined) return known;
	const found = new Set(errors.flatMap((region) => (region.kind === 'missing' ? [holderKey(region.holder.kind, region.holder.span)] : [])));
	holders.set(errors, found);
	return found;
};

const holdsMissing = (node: { readonly $type: number }, errors: readonly ErrorRegion[]): boolean => {
	const span = spanOf(node);
	return span !== undefined && holdersOf(errors).has(holderKey(node.$type, span));
};

export const erred = (node: { readonly $type: number }): boolean => {
	if (isErrorNode(node)) return true;
	const errors = parseErrorsOf(node);
	if (errors?.length === 0) return false;
	const holdsError = (sides: NodeTrivia | UnitSidesWire): boolean => TRIVIA_SIDES.some((side) => sides[side]?.some(isErrorNode) === true);
	return holdsError(sidesOf(node) ?? {}) || (unitSidesOf(node) ?? []).some(holdsError) || (errors !== undefined && holdsMissing(node, errors));
};

let handedOn = new Set<string>();

export const withRead = <T>(read: () => T): T => {
	const outer = handedOn;
	handedOn = new Set();
	try {
		return read();
	} finally {
		handedOn = outer;
	}
};

export const handed = <T extends { readonly $type: number }>(node: T): T => {
	const span = spanOf(node);
	if (span !== undefined) handedOn.add(holderKey(node.$type, span));
	return node;
};

const wasHanded = (node: { readonly $type: number }): boolean => {
	const span = spanOf(node);
	return span !== undefined && handedOn.has(holderKey(node.$type, span));
};

type ReadThrough = Readonly<Record<number, readonly string[]>>;

const usedUpErred = (node: { readonly $type: number }, readThrough: ReadThrough): boolean =>
	engineSlotsOf(node)(node.$type).some(([accessor, , keyword, storage, , blank, spellings]) => {
		const items = keyword !== undefined || blank !== undefined || spellings !== undefined ? accessedValues(node, accessor) : storedValues(node, accessor, storage);
		const through = items.length === 1 && readThrough[node.$type]?.includes(accessor) === true;
		return items.some((item) => hasKind(item) && (through || !wasHanded(item)) && (erred(item) || usedUpErred(item, readThrough)));
	});

export const settled = (node: { readonly $type: number }, result: unknown, carried: PortableCarried | undefined, readThrough: ReadThrough): unknown =>
	result === node || parseErrorsOf(node)?.length === 0 || !usedUpErred(node, readThrough) ? result : kept(node, { reason: 'error' }, carried);

export const withHeld = (
	structure: Readonly<Record<string, unknown>>,
	held: readonly (readonly [name: string, value: unknown])[] | undefined,
	taken: Readonly<Record<string, readonly number[]>> | undefined,
	read: (item: unknown) => unknown
): Readonly<Record<string, unknown>> => {
	if (held === undefined) return structure;
	const added = held.flatMap(([name, value]) =>
		name in structure || value === undefined ? [] : [[name, Array.isArray(value) ? value.filter((_, position) => taken?.[name]?.includes(position) !== true).map(read) : read(value)] as const]
	);
	return added.length === 0 ? structure : { ...structure, ...Object.fromEntries(added) };
};

export const unclaimed = <T extends { readonly $type: number }>(node: T, carried: PortableCarried | undefined, spellsText: boolean): unknown =>
	(spellsText ? nodeText(node) : undefined) ?? kept(node, { reason: 'unclaimed' }, carried);

export const spelledText = <T extends { readonly $type: number }>(node: T, text: string | undefined, mode: number, built: boolean, path: string, carried: PortableCarried | undefined): unknown =>
	text === undefined ? kept(node, { reason: 'text' }, carried) : mode !== 1 ? text : built ? { $path: path, $value: text } : kept(node, { reason: 'text' }, carried);

export { nodeText };

export const floatFrom = (text: string | undefined): number | undefined => {
	if (text === undefined) return undefined;
	const digits = text.replace(/(?<=\d)_(?=\d)/g, '');
	if (!/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(digits)) return undefined;
	const value = Number(digits);
	return Number.isFinite(value) ? value : undefined;
};

export const integerFrom = (text: string | undefined, base: 2 | 8 | 10 | 16, affix: string, big: boolean): number | bigint | undefined => {
	const value = text === undefined ? undefined : integerValue(base, affix, text);
	return value === undefined || big || value > BigInt(Number.MAX_SAFE_INTEGER) ? value : Number(value);
};

export const decimalFrom = (integer: string | undefined, fraction: string | undefined, exponent: string | undefined, sign: string | undefined): number | undefined =>
	floatFrom(`${integer ?? '0'}.${fraction ?? '0'}${exponent === undefined ? '' : `e${sign ?? ''}${exponent}`}`);

export const joinedText = (texts: readonly (string | undefined)[]): string | undefined => (texts.every((text) => text !== undefined) ? texts.join('') : undefined);

export const slotValue = (value: unknown, seat: (item: unknown) => unknown, listed: boolean, flat: boolean, seatMany: boolean): unknown => {
	const one = (item: unknown): { readonly found: unknown; readonly many: boolean } => {
		const found = seat(item);
		return { found, many: seatMany || Array.isArray(found) };
	};
	const parts = Array.isArray(value) ? value.map(one) : [one(value)];
	const found = Array.isArray(value) ? parts.flatMap((part) => [part.found].flat()) : parts[0]!.found;
	const many = parts.some((part) => part.many);
	if (found === undefined) return undefined;
	if (!flat && Array.isArray(found)) return found.length === 0 ? undefined : found[0];
	return !Array.isArray(found) ? (listed ? [found] : found) : found.length === 0 || listed || many || Array.isArray(value) && value.length > 1 ? found : found[0];
};

export const mapped = (found: unknown, spell: (item: unknown) => unknown): unknown => {
	const each = (item: unknown): unknown => {
		const element = item instanceof Carrying ? item.element : item;
		if (hasKind(element) && erred(element)) return item;
		const spelled = spell(element);
		return item instanceof Carrying && hasKind(spelled) ? new Carrying(spelled, item.modifiers) : spelled;
	};
	return Array.isArray(found) ? found.map(each) : found === undefined ? undefined : each(found);
};

export interface ReadOnlyToken {
	readonly facet: string;
	readonly slots: readonly string[];
	readonly spellings?: Readonly<Record<string, string>>;
}

export const blockedBy = (node: object, held: readonly unknown[], readOnly: Readonly<Record<number, readonly ReadOnlyToken[]>>): 'opaque' | 'readOnly' | undefined => {
	const opaque = (item: unknown): boolean => hasKind(item) && typeof (item as { readonly $verbatim?: unknown }).$verbatim === 'string';
	if (opaque(node) || held.some(opaque)) return 'opaque';
	return held.some(
		(item) =>
			hasKind(item) &&
			readOnly[item.$type]?.some(({ facet, slots, spellings }) => {
				const text = valueText(accessedValues(item, facet)[0], () => undefined);
				return text !== undefined && slots.includes(spelledMember(text, spellings));
			})
	)
		? 'readOnly'
		: undefined;
};

const meaningfulText = (item: object & { readonly $type: number }, meaning: Readonly<Record<number, readonly string[]>>): string => {
	const facets = meaning[item.$type];
	if (facets === undefined) return valueText(item, () => undefined) ?? '';
	return facets
		.map((facet) => {
			const held = accessedValues(item, facet)[0];
			return typeof held === 'string' ? held : (valueText(held, () => undefined) ?? '');
		})
		.join('');
};

export const lostIn = (items: unknown, numbered: boolean, meaning: Readonly<Record<number, readonly string[]>>): boolean =>
	asList(items).some((item) => (hasKind(item) ? meaningfulText(item, meaning) !== '' : typeof item === 'number' && numbered));

export class Carrying {
	constructor(
		readonly element: { readonly $type: number },
		readonly modifiers: readonly string[]
	) {}
}

export const carry = (found: unknown, item: unknown, setsOf: (item: unknown, element: { readonly $type: number }) => readonly string[] | undefined): unknown => {
	const one = (element: unknown): unknown => {
		if (!hasKind(element)) return element;
		const flags = setsOf(item, element);
		return flags === undefined || flags.length === 0 ? element : new Carrying(element, flags);
	};
	return Array.isArray(found) ? found.map(one) : found === undefined ? undefined : one(found);
};

export const closerTexts = (items: readonly unknown[], closers: Readonly<Record<number, string>>): readonly string[] =>
	items.flatMap((item) => {
		if (!hasKind(item)) return [];
		const facet = closers[item.$type];
		if (facet === undefined) return [];
		const held = accessedValues(item, facet)[0];
		const text = typeof held === 'string' ? held : valueText(held, () => undefined);
		return text === undefined || text === '' ? [] : [text];
	});
