import type { SideOwners } from '../built-arena.ts';
import { hexFloatValue, holdsDecimal, holdsHexFloat, integerValue } from '../number.ts';
import type { ErrorRegion, NodeTrivia, PortableCarried, PortableCarry, UnitSidesWire } from '@semmetree/types';
import { coordinateOf, nodeText, parseErrorsOf, sidesOf, sourceTextOf, unitSidesOf } from '../node-data.ts';
import { sideHeld, unitSideRead } from '../sides.ts';
import { arenaRefOf } from '../built-ref.ts';
import { TRIVIA_SIDES } from '../trivia.ts';
import { sliceSpan, type ByteSpan } from '../span.ts';
import { owners } from '../side-owners.ts';
import { handleOf, isErrorNode } from '../utils.ts';
import { slotTablesOf, storedSlotRead } from '../stored-slot.ts';
import { slotItems } from '../record-view.ts';
import { asList, Carrying, hasKind, isNode, NO_KIND, presentItems, valueKind, valueText, type ReadNode } from './slot-values.ts';

export const accessedValues = (node: object, accessor: string): readonly unknown[] => slotItems(node, accessor).filter((item) => item !== null);

export const storedValues = (node: object, accessor: string, storage: string): readonly unknown[] => {
	const value = storedSlotRead(node, accessor, storage);
	return (Array.isArray(value) ? value : value === undefined ? [] : [value]).filter((item) => item !== null);
};

export const presentValue = (value: unknown): unknown => (value === null || (Array.isArray(value) && value.length === 0) ? undefined : value);

const firstText = (value: unknown): string | undefined => valueText(presentItems(value)[0], () => undefined);

export const facetText = (value: unknown): string => firstText(value) ?? '';

export const unfit: unique symbol = Symbol('unfit');

type Open = (item: unknown) => unknown;

export const listed = (held: unknown, many: boolean): unknown => (held === undefined || held === null ? (many ? [] : undefined) : held);

export const openedIn = (held: unknown, open: Open, many: boolean): unknown =>
	held === undefined || held === null ? listed(held, many) : Array.isArray(held) ? held.flatMap((item) => openedOr(item, open)) : open(held);

export const openedOr = (item: unknown, open: Open): unknown => {
	const found = open(item);
	if (found === unfit) return item;
	if (owners?.length !== 0 && found !== item && isNode(item)) lend(item, found);
	return found;
};

interface Lender {
	readonly wrapper: { readonly $type: number };
	readonly mark: boolean;
	readonly sides: readonly Side[];
}

let lentTo = new Map<object, readonly Lender[]>();
let lent = new Map<object, Set<Side>>();
let whole = new Set<object>();
let marks: Lender[] | undefined;

const OUTER = ['leading', 'trailing'] as const;

const lend = (wrapper: { readonly $type: number }, found: unknown): void => {
	const commented = ownsSides(wrapper) && sidesOf(wrapper) !== undefined;
	if (hasKind(found)) {
		if (!commented && (marks === undefined || marks.length === 0)) return;
		lentTo.set(found, [...(marks ?? []), ...(commented ? [{ wrapper, mark: false, sides: OUTER }] : [])]);
		if (marks !== undefined) marks = [];
	} else if (!commented) return;
	else if (typeof found === 'number') marks?.push({ wrapper, mark: true, sides: OUTER });
	else if (Array.isArray(found)) {
		lendSide(wrapper, found[0], 'leading');
		lendSide(wrapper, found.at(-1), 'trailing');
	}
};

const lendSide = (wrapper: { readonly $type: number }, found: unknown, side: Side): void => {
	if (hasKind(found)) lentTo.set(found, [...(lentTo.get(found) ?? []), { wrapper, mark: false, sides: [side] }]);
};

export const unreadIn = (items: unknown, unreadOf: (item: ReadNode) => string | undefined): string | undefined => {
	for (const item of asList(items)) {
		const slot = isNode(item) ? unreadOf(item) : undefined;
		if (slot !== undefined) return slot;
	}
	return undefined;
};

export const tokenIn = (items: unknown, among: (kind: number) => boolean): boolean => asList(items).some((item) => typeof item === 'number' && among(item));

export const severalIn = (items: unknown, admits: (kind: number) => boolean = () => true): boolean => asList(items).filter((item) => {
		const kind = valueKind(item);
		return kind !== NO_KIND && admits(kind);
	}).length > 1;

export const templated = (structure: Readonly<Record<string, unknown>>, slot: string, pattern: RegExp, holes: readonly string[], label: string): Readonly<Record<string, unknown>> => {
	const text = structure[slot];
	if (typeof text !== 'string') return structure;
	const groups = pattern.exec(text)?.groups;
	if (groups === undefined) throw new Error(`portable read: ${label}'s ${slot} ${JSON.stringify(text)} spells no ${label}`);
	return { ...structure, ...Object.fromEntries(holes.map((hole) => [hole, groups[hole]])) };
};

export const contentText = (item: unknown, content: unknown): unknown => firstText(content) ?? item;

export const betweenMarks = (text: string | undefined, mark: string, lineEnd: boolean): string | undefined => {
	if (text === undefined) return undefined;
	const held = lineEnd ? text.replace(/\r?\n$/u, '') : text;
	return held.startsWith(mark) ? held.slice(mark.length) : held;
};

export const leafText = (item: unknown, kinds: readonly number[], isComment?: (kind: number) => boolean): unknown =>
	hasKind(item) && kinds.includes(item.$type) && !(isComment !== undefined && holdsComment(item, isComment)) ? (nodeText(item) ?? item) : item;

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
	whole.add(node);
	return handed(node);
};

const holdsNothing = (value: unknown): boolean => value === undefined || (Array.isArray(value) && value.length === 0);

export const keptWhole = <T extends { readonly $type: number }, H extends readonly (readonly [name: string, value: unknown, accessor: string])[]>(
	container: T,
	element: unknown,
	held: H,
	carried: PortableCarried | undefined,
	read: (carried: PortableCarried | undefined, held: H) => unknown
): unknown => {
	if (held.every(([, value]) => holdsNothing(value))) return read(carried, held);
	let why: PortableCarry | undefined;
	const result = read((node, carry) => {
		if (node === element) why = carry;
		else carried?.(node, carry);
	}, held);
	if (result === element && why !== undefined) return kept(container, why, carried);
	const lost = held.find(([name, value]) => !holdsNothing(value) && !(typeof result === 'object' && result !== null && name in result));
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

const holdsMissing = (node: { readonly $type: number }, errors: readonly ErrorRegion[] | undefined): boolean => {
	const ref = arenaRefOf(node);
	if (ref?.at !== undefined) return ref.arena.holdsMissing(ref.at);
	const span = coordinateOf(node)?.$span;
	return errors !== undefined && span !== undefined && holdersOf(errors).has(holderKey(node.$type, span));
};

export const erred = (node: { readonly $type: number }): boolean => {
	if (isErrorNode(node)) return true;
	const errors = parseErrorsOf(node);
	if (errors?.length === 0) return false;
	const holdsError = (sides: NodeTrivia | UnitSidesWire): boolean => TRIVIA_SIDES.some((side) => sides[side]?.some(isErrorNode) === true);
	return holdsError(sidesOf(node) ?? {}) || (unitSidesOf(node) ?? []).some(holdsError) || holdsMissing(node, errors);
};

const firstFrom = (spans: SideOwners, start: number): number => {
	let low = 0;
	let high = spans.length >> 1;
	while (low < high) {
		const mid = (low + high) >> 1;
		if (spans[mid << 1]! < start) low = mid + 1;
		else high = mid;
	}
	return low << 1;
};

const ownsSides = (node: object): boolean => {
	if (owners === undefined) return true;
	const span = coordinateOf(node)?.$span;
	if (span === undefined) return true;
	for (let at = firstFrom(owners, span.start); at < owners.length && owners[at] === span.start; at += 2) if (owners[at + 1] === span.end) return true;
	return false;
};

const holdsOwner = (node: object): boolean => {
	if (owners === undefined) return true;
	const span = coordinateOf(node)?.$span;
	if (span === undefined) return true;
	const at = firstFrom(owners, span.start);
	return at < owners.length && owners[at]! <= span.end;
};

let handedOn = new Set<object>();
let takenFrom = new Map<object, readonly (() => void)[]>();
let wordUnits = new Map<object, Set<string>>();
let shownWords = new Map<object, Map<string, Structured>>();
let shownAs = new Map<object, Structured>();

export const withRead = <T>(read: () => T): T => {
	const outer = handedOn;
	const outerTaken = takenFrom;
	const outerWords = wordUnits;
	const outerShownWords = shownWords;
	const outerShown = shownAs;
	const outerLentTo = lentTo;
	const outerLent = lent;
	const outerWhole = whole;
	const outerMarks = marks;
	handedOn = new Set();
	takenFrom = new Map();
	wordUnits = new Map();
	shownWords = new Map();
	shownAs = new Map();
	lentTo = new Map();
	lent = new Map();
	whole = new Set();
	marks = undefined;
	try {
		return read();
	} finally {
		handedOn = outer;
		takenFrom = outerTaken;
		wordUnits = outerWords;
		shownWords = outerShownWords;
		shownAs = outerShown;
		lentTo = outerLentTo;
		lent = outerLent;
		whole = outerWhole;
		marks = outerMarks;
	}
};

export const handed = <T extends { readonly $type: number }>(node: T): T => {
	handedOn.add(node);
	return node;
};

type ReadThrough = (kind: number, accessor: string) => boolean;

type SlotRow = NonNullable<ReturnType<typeof slotTablesOf>>['querySlots'][number][number];

export const rowsOf = (node: { readonly $type: number }): readonly SlotRow[] => slotTablesOf(node)?.querySlots[node.$type] ?? [];

export const itemsAt = (node: object, [accessor, , keyword, storage, , blank, spellings]: SlotRow): readonly unknown[] =>
	keyword !== undefined || blank !== undefined || spellings !== undefined ? accessedValues(node, accessor) : storedValues(node, accessor, storage);

const usedUpErred = (node: { readonly $type: number }, readThrough: ReadThrough | undefined): boolean =>
	rowsOf(node).some((row) => {
		const [accessor] = row;
		const items = itemsAt(node, row);
		const through = items.length === 1 && readThrough?.(node.$type, accessor) === true;
		return items.some((item) => hasKind(item) && (through || !handedOn.has(item)) && (erred(item) || usedUpErred(item, readThrough)));
	});

export const settled = (node: { readonly $type: number }, result: unknown, carried: PortableCarried | undefined, readThrough?: ReadThrough): unknown =>
	result === node || parseErrorsOf(node)?.length === 0 || !usedUpErred(node, readThrough) ? result : kept(node, { reason: 'error' }, carried);

type Side = (typeof TRIVIA_SIDES)[number];
type Comments = Partial<Record<Side, unknown[]>>;
interface Structured {
	readonly $path: string;
	$trivia?: Comments;
}
type CommentReader = (entry: unknown, carried: PortableCarried | undefined, mode: number) => unknown;
type ReadComment = (entry: unknown) => unknown;

const isStructured = (value: unknown): value is Structured => typeof value === 'object' && value !== null && typeof (value as Structured).$path === 'string';

const commentViews = (entries: readonly unknown[], isComment: (kind: number) => boolean): unknown[] => entries.filter((entry) => hasKind(entry) && isComment(entry.$type));

const commentsOn = (node: object, isComment: (kind: number) => boolean): Comments | undefined => {
	const own = ownCommentsOn(node, isComment);
	const lenders = lentTo.get(node);
	if (lenders === undefined) return own;
	const leading: unknown[] = [];
	const trailing: unknown[] = [];
	const after: unknown[] = [];
	for (const { wrapper, mark, sides } of lenders) {
		takeBack(wrapper);
		const theirs = ownCommentsOn(wrapper, isComment);
		if (theirs === undefined) continue;
		const leads = sides.includes('leading') ? (theirs.leading ?? []) : [];
		const trails = sides.includes('trailing') ? (theirs.trailing ?? []) : [];
		if (mark) leading.push(...leads, ...trails);
		else {
			leading.push(...leads);
			after.push(...trails);
		}
	}
	leading.push(...(own?.leading ?? []));
	trailing.push(...(own?.trailing ?? []), ...after);
	if (leading.length === 0 && trailing.length === 0 && own?.inner === undefined) return own;
	return { ...(leading.length > 0 && { leading }), ...(trailing.length > 0 && { trailing }), ...(own?.inner !== undefined && { inner: own.inner }) };
};

const ownCommentsOn = (node: object, isComment: (kind: number) => boolean): Comments | undefined => {
	if (!ownsSides(node)) return undefined;
	const sides = sidesOf(node);
	if (sides === undefined) return undefined;
	const handle = handleOf(node);
	let found: Comments | undefined;
	for (const side of TRIVIA_SIDES) {
		if (sides[side] === undefined) continue;
		const comments = commentViews(sideHeld(node, handle, side), isComment);
		if (comments.length > 0) (found ??= {})[side] = comments;
	}
	return found;
};

type Place = 'start' | 'end' | 'ahead';

const leadingAhead = new WeakMap<Structured, number>();

const attach = (to: Structured, side: Side, comments: readonly unknown[], place: Place): (() => void) => {
	const trivia = (to.$trivia ??= {});
	const held = trivia[side] ?? [];
	const ahead = leadingAhead.get(to) ?? 0;
	if (place === 'ahead') leadingAhead.set(to, ahead + comments.length);
	trivia[side] = held.toSpliced(place === 'start' ? 0 : place === 'end' ? held.length : ahead, 0, ...comments);
	return () => {
		if (place === 'ahead') leadingAhead.set(to, (leadingAhead.get(to) ?? 0) - comments.length);
		const left = to.$trivia?.[side]?.filter((comment) => !comments.includes(comment)) ?? [];
		if (left.length > 0) to.$trivia![side] = left;
		else delete to.$trivia?.[side];
		if (to.$trivia !== undefined && Object.keys(to.$trivia).length === 0) delete to.$trivia;
	};
};

const takeBack = (node: object): void => {
	for (const undo of takenFrom.get(node) ?? []) undo();
	takenFrom.delete(node);
};

const wordAt = (node: object, slot: string, at: number): Structured | undefined => shownWords.get(node)?.get(`${slot}:${at}`);

type ShownItem = { readonly $type: number } | Structured;

const heldItemsAt = (node: { readonly $type: number }, row: SlotRow): readonly ShownItem[] =>
	itemsAt(node, row).flatMap((item, at): readonly ShownItem[] => {
		if (hasKind(item)) return [item];
		const word = wordAt(node, row[3], at);
		return word === undefined ? [] : [word];
	});

const edgeItem = (node: { readonly $type: number }, edge: 0 | -1): ShownItem | undefined =>
	rowsOf(node)
		.flatMap((row) => heldItemsAt(node, row))
		.at(edge);

const edgeShown = (node: { readonly $type: number }, edge: 0 | -1): Structured | undefined => {
	const own = shownAs.get(node);
	if (own !== undefined) return own;
	const item = edgeItem(node, edge);
	return item === undefined ? undefined : hasKind(item) ? edgeShown(item, edge) : item;
};

const sourcePart = (node: object, span: ByteSpan): string | undefined => {
	const text = sourceTextOf(node);
	return text === undefined ? undefined : sliceSpan(text, span);
};

const startsAtItsStructure = (node: { readonly $type: number }, isComment: (kind: number) => boolean): boolean => {
	const opening: { readonly $type: number }[] = [node];
	while (!shownAs.has(opening.at(-1)!)) {
		const item = edgeItem(opening.at(-1)!, 0);
		if (item === undefined) return false;
		if (!hasKind(item)) break;
		opening.push(item);
	}
	const from = coordinateOf(node)?.$span?.start;
	const to = coordinateOf(opening.at(-1)!)?.$span?.start;
	if (from === undefined || to === undefined || from === to) return true;
	let passed = sourcePart(node, { start: 0, end: to - from });
	for (const comment of opening.flatMap((item) => ownCommentsOn(item, isComment)?.leading ?? [])) passed = passed?.replace(sourceTextOf(comment as object) ?? '', '');
	return passed?.trim() === '';
};

const onlyFixedTokens = (item: unknown): boolean => {
	if (!hasKind(item)) return true;
	if (shownAs.has(item) || whole.has(item)) return false;
	if (shownWords.has(item)) return false;
	const items = rowsOf(item).flatMap((row) => itemsAt(item, row));
	return items.length > 0 && items.every(onlyFixedTokens);
};

interface Beside {
	readonly before?: Structured | undefined;
	readonly after?: Structured | undefined;
}

const besideOf = (node: object, slot: string, items: readonly unknown[], at: number, around: Beside): Beside => {
	const shown = (position: number, edge: 0 | -1): Structured | undefined => {
		const item = items[position];
		return hasKind(item) ? edgeShown(item, edge) : wordAt(node, slot, position);
	};
	return {
		before: at === 0 ? around.before : shown(at - 1, -1),
		after: at === items.length - 1 ? around.after : shown(at + 1, 0)
	};
};

const holderSide = (holder: Structured, onlyFixed: boolean): Side => (onlyFixed && holder.$trivia?.trailing !== undefined ? 'trailing' : 'leading');

const listedAfter = (node: object, previous: unknown, comment: unknown): boolean => {
	const from = coordinateOf(node)?.$span?.start;
	const end = hasKind(previous) ? coordinateOf(previous)?.$span?.end : undefined;
	const at = coordinateOf(comment as object)?.$span?.start;
	if (from === undefined || end === undefined || at === undefined) return false;
	return sourcePart(node, { start: end - from, end: at - from })?.includes(',') === true;
};

const takeUnitComments = (node: object, unit: UnitSidesWire, previous: unknown, beside: Beside, holder: Structured, atEnd: boolean, isComment: (kind: number) => boolean, read: ReadComment): void => {
	const commentsAt = (side: 'leading' | 'trailing'): unknown[] =>
		unit[side] === undefined || wordUnits.get(node)?.has(`${unit.slot}:${unit.item}:${side}`) === true ? [] : commentViews(unitSideRead(node, handleOf(node)!, unit.slot, unit.item, side), isComment);
	const leading = commentsAt('leading');
	if (leading.length > 0) {
		if (beside.before !== undefined && listedAfter(node, previous, leading[0])) attach(beside.before, 'trailing', leading.map(read), 'end');
		else attach(holder, holderSide(holder, atEnd), leading.map(read), 'end');
	}
	const trailing = commentsAt('trailing').map(read);
	if (trailing.length > 0) {
		if (beside.after !== undefined) attach(beside.after, 'leading', trailing, 'ahead');
		else attach(holder, atEnd ? 'trailing' : 'leading', trailing, 'end');
	}
};

const besideWord = (node: object, comments: readonly unknown[], side: 'leading' | 'trailing', text: string): boolean => {
	const own = coordinateOf(node)?.$span;
	const spans = comments.flatMap((comment) => coordinateOf(comment as object)?.$span ?? []);
	if (own === undefined || spans.length < comments.length) return true;
	const within = (at: number): number => Math.min(Math.max(at, own.start), own.end) - own.start;
	const between = (start: number, end: number): string | undefined => sourcePart(node, { start: within(start), end: within(end) })?.trim();
	if (spans.slice(1).some((span, at) => between(spans[at]!.end, span.start) !== '')) return false;
	return side === 'leading' ? between(spans.at(-1)!.end, own.end)?.startsWith(text) !== false : between(own.start, spans[0]!.start)?.endsWith(text) !== false;
};

export const worded = (node: unknown, accessor: string, value: unknown, word: (kind: number) => unknown, textOf: (kind: number) => string | undefined, isComment: (kind: number) => boolean, read: CommentReader): unknown => {
	if (owners?.length === 0 || !hasKind(node)) return value;
	const readComment: ReadComment = (entry) => read(entry, undefined, 1);
	const row = rowsOf(node).find(([name]) => name === accessor);
	if (row === undefined) return value;
	const units = ownsSides(node) ? (unitSidesOf(node) ?? []).filter((unit) => unit.slot === row[3]) : [];
	const shown = (item: unknown, at: number): unknown => {
		if (typeof item !== 'number') return item;
		const found = word(item);
		if (found === item) return item;
		const key = `${row[3]}:${at}`;
		let structure = wordAt(node, row[3], at);
		if (structure === undefined) {
			structure = { ...(found as Structured) };
			shownWords.set(node, (shownWords.get(node) ?? new Map()).set(key, structure));
			const unit = units.find((held) => held.item === at);
			for (const side of ['leading', 'trailing'] as const) {
				if (unit?.[side] === undefined) continue;
				const comments = commentViews(unitSideRead(node, handleOf(node)!, unit.slot, unit.item, side), isComment);
				if (comments.length === 0 || !besideWord(node, comments, side, textOf(item)!)) continue;
				attach(structure, side, comments.map(readComment), 'end');
				wordUnits.set(node, (wordUnits.get(node) ?? new Set()).add(`${key}:${side}`));
			}
		}
		return { $type: item, $word: structure };
	};
	return Array.isArray(value) ? value.map(shown) : shown(value, 0);
};

interface Standing {
	readonly around: Beside;
	readonly starts: boolean;
	readonly ends: boolean;
	readonly wrapped: boolean;
}

const THE_HOLDER: Standing = { around: {}, starts: true, ends: true, wrapped: false };

const shownIn = (node: { readonly $type: number }): readonly Structured[] => {
	const own = shownAs.get(node);
	return own !== undefined ? [own] : rowsOf(node).flatMap((row) => heldItemsAt(node, row).flatMap((item) => (hasKind(item) ? shownIn(item) : [item])));
};

const takeConsumed = (node: { readonly $type: number }, holder: Structured, isComment: (kind: number) => boolean, read: ReadComment, { around, starts, ends, wrapped }: Standing = THE_HOLDER): void => {
	if (!holdsOwner(node)) return;
	const units = ownsSides(node) ? (unitSidesOf(node) ?? []) : [];
	const parts = rowsOf(node).map((row) => ({ slot: row[3], items: itemsAt(node, row) }));
	const lastPart = parts.findLastIndex(({ slot, items }) => items.some((item, at) => hasKind(item) || wordAt(node, slot, at) !== undefined));
	const within = wrapped ? rowsOf(node).map((row) => heldItemsAt(node, row).flatMap((item) => (hasKind(item) ? shownIn(item) : [item]))) : [];
	const sole = within.flat().length === 1 ? within.flat()[0] : undefined;
	const solePart = sole === undefined ? -1 : within.findIndex((shown) => shown.length > 0);
	for (const [part, { slot, items }] of parts.entries()) {
		for (const [at, item] of items.entries()) {
			const atStart = starts && at === 0 && parts.slice(0, part).every((before) => before.items.length === 0);
			const atEnd = ends && part >= lastPart && items.slice(at + 1).every((later, offset) => onlyFixedTokens(later) && wordAt(node, slot, at + 1 + offset) === undefined);
			const unit = units.find((held) => held.slot === slot && held.item === at);
			const ahead = part < solePart && at === items.length - 1 ? { after: sole } : {};
			if (unit !== undefined) takeUnitComments(node, unit, items[at - 1], { ...besideOf(node, slot, items, at, {}), ...ahead }, holder, atEnd, isComment, read);
			if (!hasKind(item) || shownAs.has(item) || whole.has(item)) continue;
			const beside = { ...(items.length > 1 ? besideOf(node, slot, items, at, around) : around), ...ahead };
			takeBack(item);
			const comments = unlent(item, ownCommentsOn(item, isComment));
			const undone: (() => void)[] = [];
			if (comments?.leading !== undefined) {
				const first = atStart && !startsAtItsStructure(item, isComment) ? undefined : edgeShown(item, 0);
				const [to, side, place] = first !== undefined ? ([first, 'leading', 'ahead'] as const) : beside.before !== undefined && (!onlyFixedTokens(item) || listedAfter(node, items[at - 1], comments.leading[0])) ? ([beside.before, 'trailing', 'end'] as const) : ([holder, holderSide(holder, atEnd && onlyFixedTokens(item)), 'end'] as const);
				undone.push(attach(to, side, comments.leading.map(read), place));
			}
			if (comments?.inner !== undefined) undone.push(attach(holder, 'inner', comments.inner.map(read), 'end'));
			takeConsumed(item, holder, isComment, read, { around: beside, starts: atStart, ends: atEnd, wrapped: true });
			if (comments?.trailing !== undefined) {
				const last = edgeShown(item, -1);
				const [to, side, place] = last !== undefined ? ([last, 'trailing', 'end'] as const) : beside.after !== undefined ? ([beside.after, 'leading', 'ahead'] as const) : ([holder, atEnd ? 'trailing' : 'leading', 'end'] as const);
				undone.push(attach(to, side, comments.trailing.map(read), place));
			}
			if (comments !== undefined) takenFrom.set(item, undone);
		}
	}
};

const unlent = (node: object, comments: Comments | undefined): Comments | undefined => {
	const taken = lent.get(node);
	if (taken === undefined || comments === undefined) return comments;
	return Object.fromEntries(Object.entries(comments).filter(([side]) => !taken.has(side as Side)));
};

export const commented = <T>(node: { readonly $type: number }, result: T, isComment: (kind: number) => boolean, read: CommentReader, carried: PortableCarried | undefined): T => {
	if (owners?.length === 0 || (result as unknown) === node || !isStructured(result)) return result;
	const readComment: ReadComment = (entry) => read(entry, carried, 1);
	takeConsumed(node, result, isComment, readComment);
	if (result.$trivia?.leading !== undefined && handleOf(node)?.refusedComments?.(node.$type, 'leading').length) {
		const { leading, ...rest } = result.$trivia;
		result.$trivia = { ...rest, inner: [...leading, ...(rest.inner ?? [])] };
	}
	takeBack(node);
	const own = commentsOn(node, isComment);
	if (own !== undefined) {
		const taken = lent.get(node);
		for (const side of TRIVIA_SIDES) if (own[side] !== undefined && taken?.has(side) !== true) attach(result, side, own[side].map(readComment), side === 'leading' ? 'start' : 'end');
		for (const { wrapper, sides } of lentTo.get(node) ?? []) lent.set(wrapper, new Set([...(lent.get(wrapper) ?? []), ...sides]));
	}
	shownAs.set(node, result);
	return result;
};

type Held = readonly (readonly [name: string, value: unknown])[] | undefined;
type Taken = Readonly<Record<string, readonly number[]>> | undefined;

const itemsLeft = (name: string, items: readonly unknown[], taken: Taken, read: (item: unknown) => unknown): unknown[] =>
	items.filter((_, position) => taken?.[name]?.includes(position) !== true).map(read);

export const heldItems = (held: Held, name: string, taken: Taken, read: (item: unknown) => unknown): unknown[] => {
	const items = held?.find(([slot]) => slot === name)?.[1];
	return items === undefined ? [] : itemsLeft(name, items as readonly unknown[], taken, read);
};

export const withHeld = (
	structure: Readonly<Record<string, unknown>>,
	held: Held,
	taken: Taken,
	read: (item: unknown) => unknown
): Readonly<Record<string, unknown>> => {
	if (held === undefined) return structure;
	const added = held.flatMap(([name, value]) =>
		name in structure || value === undefined ? [] : [[name, Array.isArray(value) ? itemsLeft(name, value, taken, read) : read(value)] as const]
	);
	return added.length === 0 ? structure : { ...structure, ...Object.fromEntries(added) };
};

export const unclaimed = <T extends { readonly $type: number }>(node: T, carried: PortableCarried | undefined, spellsText: boolean): unknown =>
	(spellsText ? nodeText(node) : undefined) ?? kept(node, { reason: 'unclaimed' }, carried);

export const spelledText = <T extends { readonly $type: number }>(node: T, text: string | undefined, mode: number, built: boolean, path: string, carried: PortableCarried | undefined, isComment?: (kind: number) => boolean): unknown => {
	if (text === undefined) return kept(node, { reason: 'text' }, carried);
	if (mode !== 1) return built && isComment !== undefined && holdsComment(node, isComment) ? { $path: path, $value: text } : text;
	return built ? { $path: path, $value: text } : kept(node, { reason: 'text' }, carried);
};

const holdsComment = (node: object, isComment: (kind: number) => boolean): boolean => owners?.length !== 0 && commentsOn(node, isComment) !== undefined;

export { nodeText };

export const floatFrom = (text: string | undefined): number | undefined => {
	if (text === undefined) return undefined;
	const digits = text.replaceAll('_', '');
	if (!/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(digits)) return hexFloatValue(digits);
	const value = Number(digits);
	return Number.isFinite(value) ? value : undefined;
};

export const exactFloatFrom = (text: string | undefined): number | undefined => {
	const value = floatFrom(text);
	if (value === undefined) return undefined;
	const digits = text!.replaceAll('_', '');
	return (/^0x/i.test(digits) ? holdsHexFloat(digits) : holdsDecimal(digits, value)) ? value : undefined;
};

export const integerFrom = (text: string | undefined, base: 2 | 8 | 10 | 16, affix: string, big: boolean): number | bigint | undefined => {
	const value = text === undefined ? undefined : integerValue(base, affix, text);
	return value === undefined || big || value > BigInt(Number.MAX_SAFE_INTEGER) ? value : Number(value);
};

const decimalText = (integer: string | undefined, fraction: string | undefined, exponent: string | undefined, sign: string | undefined): string =>
	`${integer ?? '0'}.${fraction ?? '0'}${exponent === undefined ? '' : `e${sign ?? ''}${exponent}`}`;

export const decimalFrom = (integer: string | undefined, fraction: string | undefined, exponent: string | undefined, sign: string | undefined): number | undefined =>
	floatFrom(decimalText(integer, fraction, exponent, sign));

export const exactDecimalFrom = (integer: string | undefined, fraction: string | undefined, exponent: string | undefined, sign: string | undefined): number | undefined =>
	exactFloatFrom(decimalText(integer, fraction, exponent, sign));

export const joinedText = (texts: readonly (string | undefined)[]): string | undefined => (texts.every((text) => text !== undefined) ? texts.join('') : undefined);

export const slotValue = (value: unknown, seat: (item: unknown) => unknown, listed: boolean, flat: boolean, seatMany: boolean): unknown => {
	const one = (item: unknown): { readonly found: unknown; readonly many: boolean } => {
		const found = seat(item);
		return { found, many: seatMany || Array.isArray(found) };
	};
	const outer = marks;
	marks = Array.isArray(value) ? [] : undefined;
	const parts = Array.isArray(value) ? value.map(one) : [one(value)];
	marks = outer;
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

export const blockedBy = (node: object, held: readonly unknown[], readOnly?: (item: ReadNode) => boolean): 'opaque' | 'readOnly' | undefined => {
	const opaque = (item: unknown): boolean => hasKind(item) && typeof (item as { readonly $verbatim?: unknown }).$verbatim === 'string';
	if (opaque(node) || held.some(opaque)) return 'opaque';
	return readOnly !== undefined && held.some((item) => isNode(item) && readOnly(item)) ? 'readOnly' : undefined;
};

export const lostIn = (items: unknown, numbered: boolean, meaning?: (item: ReadNode) => string | undefined): boolean =>
	asList(items).some((item) => (isNode(item) ? (meaning?.(item) ?? valueText(item, () => undefined) ?? '') !== '' : numbered && (item === true || typeof item === 'number')));

export const carry = (found: unknown, item: unknown, setsOf: (item: unknown, element: { readonly $type: number }) => readonly string[] | undefined): unknown => {
	const one = (element: unknown): unknown => {
		if (!hasKind(element)) return element;
		const flags = setsOf(item, element);
		return flags === undefined || flags.length === 0 ? element : new Carrying(element, flags);
	};
	return Array.isArray(found) ? found.map(one) : found === undefined ? undefined : one(found);
};

export const closerTexts = (items: readonly unknown[], closer: (item: ReadNode) => string | undefined): readonly string[] =>
	items.flatMap((item) => (isNode(item) ? closer(item) || [] : []));
