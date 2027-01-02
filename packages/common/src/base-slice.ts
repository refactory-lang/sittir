import type { ByteSpan } from '@semmetree/types';
import type { ItemRun } from './list-runs.ts';

export const REPLACED_PARTS = { all: 0, leading: 1, node: 2, trailing: 3, otherKind: 4, added: 5, kept: 6, moved: 7 } as const;

export const STANDING_PARTS = { leading: 8, node: 9, trailing: 10 } as const;

export const OUTER_SIDES = ['leading', 'trailing'] as const;
const NO_SIDES: readonly OuterSide[] = [];

export type OuterSide = (typeof OUTER_SIDES)[number];

const PARTS_OF_SIDES = [REPLACED_PARTS.leading, REPLACED_PARTS.trailing, STANDING_PARTS.leading, STANDING_PARTS.trailing];
const PARTS_OF_VALUE = [...PARTS_OF_SIDES, REPLACED_PARTS.node, STANDING_PARTS.node];
const WHOLE_PARTS: readonly number[] = [REPLACED_PARTS.all, REPLACED_PARTS.otherKind, REPLACED_PARTS.moved];

const ITEM_RANGE = 2 ** 32;
const PART_RANGE = 2 ** 4;

const rowKey = (word: number, item: number, part: number): number => (word * ITEM_RANGE + item) * PART_RANGE + part;

const NODE_ITSELF = rowKey(0, 0, REPLACED_PARTS.node);
const OWN_SIDES = PARTS_OF_SIDES.map((part) => rowKey(0, 0, part));

export const isSameSpan = (one: ByteSpan, other: ByteSpan): boolean => one.start === other.start && one.end === other.end;

export const isWithin = (inner: ByteSpan, outer: ByteSpan): boolean => outer.start <= inner.start && inner.end <= outer.end;

export const spanOver = (one: ByteSpan | undefined, other: ByteSpan): ByteSpan => (one === undefined ? other : { start: Math.min(one.start, other.start), end: Math.max(one.end, other.end) });

interface SideStands extends ByteSpan {
	readonly stretches?: readonly ByteSpan[];
}

const nearOf = (side: OuterSide, stands: SideStands): SideStands => {
	const { stretches } = stands;
	const near = side === 'leading' ? stretches?.at(-1) : stretches?.[0];
	return near === undefined ? stands : { ...near, stretches };
};

export interface FormerValue {
	readonly leaf: boolean;
	readonly kind: number | undefined;
	readonly over: ByteSpan | undefined;
	readonly own: () => ByteSpan | undefined;
	readonly stood: () => ByteSpan | undefined;
	readonly sides: () => BaseRows | undefined;
}

export interface PresentValue {
	readonly leaf: boolean;
	readonly kind: number | undefined;
	readonly over: ByteSpan | undefined;
}

export interface NotedRange {
	span: ByteSpan | undefined;
}

export interface ReplacedRow {
	readonly word: number;
	readonly item: number;
	readonly part: number;
	readonly span: ByteSpan;
}

interface ItemPlace extends ByteSpan {
	readonly node: number;
}

interface KeptItems {
	readonly from: number;
	readonly item: number;
	readonly length: number;
	readonly first: ItemPlace;
	readonly last: ItemPlace;
	readonly follows: number;
}

interface KeptList {
	readonly stood: number;
	readonly length: number;
	readonly over: ByteSpan;
	readonly runs: readonly KeptItems[];
}

export class BaseRows {
	#under: BaseRows | undefined;
	#spans = new Map<number, SideStands | undefined>();
	#lists = new Map<number, KeptList | undefined>();
	readonly valueEnds: readonly OuterSide[];

	constructor(valueEnds: readonly OuterSide[] = NO_SIDES) {
		this.valueEnds = valueEnds;
	}

	#at(key: number): SideStands | undefined {
		if (this.#under === undefined || this.#spans.has(key)) return this.#spans.get(key);
		return this.#under.#at(key);
	}

	#put(key: number, span: SideStands): void {
		this.#spans.set(key, span);
	}

	#drop(key: number): boolean {
		if (this.#at(key) === undefined) return false;
		if (this.#under === undefined) this.#spans.delete(key);
		else this.#spans.set(key, undefined);
		return true;
	}

	*#held(): Generator<readonly [key: number, span: SideStands]> {
		for (const [key, span] of this.#spans) if (span !== undefined) yield [key, span];
		if (this.#under !== undefined) for (const row of this.#under.#held()) if (!this.#spans.has(row[0])) yield row;
	}

	#listAt(word: number): KeptList | undefined {
		if (this.#under === undefined || this.#lists.has(word)) return this.#lists.get(word);
		return this.#under.#listAt(word);
	}

	*#heldLists(): Generator<readonly [word: number, list: KeptList]> {
		for (const [word, list] of this.#lists) if (list !== undefined) yield [word, list];
		if (this.#under !== undefined) for (const held of this.#under.#heldLists()) if (!this.#lists.has(held[0])) yield held;
	}

	#stoodAt(word: number, item: number): number | undefined {
		const list = this.#listAt(word);
		if (list === undefined) return item;
		const run = list.runs[lastUpTo(list.runs, 'item', item)];
		return run === undefined || item >= run.item + run.length ? undefined : run.from + item - run.item;
	}

	#standsAt(word: number, stood: number): number | undefined {
		const list = this.#listAt(word);
		if (list === undefined) return stood;
		const run = list.runs[lastUpTo(list.runs, 'from', stood)];
		return run === undefined || stood >= run.from + run.length ? undefined : run.item + stood - run.from;
	}

	*replaced(): Generator<ReplacedRow> {
		for (const [word, list] of this.#heldLists()) for (const [item, part, span] of listRows(list)) yield { word, item, part, span };
		for (const [key, span] of this.#held()) {
			const part = key % PART_RANGE;
			if (part >= STANDING_PARTS.leading) continue;
			const site = Math.floor(key / PART_RANGE);
			const [word, stood] = [Math.floor(site / ITEM_RANGE), site % ITEM_RANGE];
			const item = this.#standsAt(word, stood);
			if (item === undefined) continue;
			if (span.stretches !== undefined && !WHOLE_PARTS.includes(part)) {
				yield { word, item, part, span: { start: span.start, end: span.end } };
				for (const gone of part === REPLACED_PARTS.leading ? span.stretches.slice(0, -1) : span.stretches.slice(1)) yield { word, item, part: REPLACED_PARTS.kept, span: gone };
				continue;
			}
			const own = WHOLE_PARTS.includes(part) ? this.#at(rowKey(word, stood, STANDING_PARTS.node)) : undefined;
			if (own === undefined) yield { word, item, part, span };
			else {
				for (const gone of span.stretches?.slice(0, -1) ?? []) yield { word, item, part: REPLACED_PARTS.kept, span: gone };
				yield { word, item, part: REPLACED_PARTS.leading, span: { start: nearOf('leading', span).start, end: own.start } };
				yield { word, item, part: part === REPLACED_PARTS.all ? REPLACED_PARTS.node : part, span: own };
				yield { word, item, part: REPLACED_PARTS.trailing, span: { start: own.end, end: span.end } };
			}
		}
	}

	copy(): BaseRows {
		const copy = new BaseRows(this.valueEnds);
		for (const [key, span] of this.#held()) copy.#spans.set(key, span);
		for (const [word, list] of this.#heldLists()) copy.#lists.set(word, list);
		return copy;
	}

	staged(): BaseRows {
		const staged = new BaseRows(this.valueEnds);
		staged.#under = this;
		return staged;
	}

	settled(): BaseRows {
		const under = this.#under?.settled();
		if (under === undefined) return this;
		for (const [key, span] of this.#spans) {
			if (span === undefined) under.#spans.delete(key);
			else under.#spans.set(key, span);
		}
		for (const [word, list] of this.#lists) {
			if (list === undefined) under.#lists.delete(word);
			else under.#lists.set(word, list);
		}
		return under;
	}

	get size(): number {
		let size = this.#spans.size;
		for (const list of this.#lists.values()) size += 1 + (list?.runs.length ?? 0);
		return size;
	}

	get whole(): boolean {
		return this.#at(NODE_ITSELF) !== undefined;
	}

	stand(word: number, item: number, part: keyof typeof STANDING_PARTS, span: ByteSpan): void {
		const key = rowKey(word, item, STANDING_PARTS[part]);
		const stands = this.#at(key);
		this.#put(key, stands === undefined ? span : { ...spanOver(stands, span), stretches: [...(stands.stretches ?? [stands]), span] });
	}

	standingNode(word: number, item: number): ByteSpan | undefined {
		const stood = this.#stoodAt(word, item);
		return stood === undefined ? undefined : this.#at(rowKey(word, stood, STANDING_PARTS.node));
	}

	takeStanding(word: number, item: number, from: BaseRows): void {
		for (const part of Object.values(STANDING_PARTS)) {
			const span = from.#at(rowKey(word, item, part));
			if (span !== undefined) this.#put(rowKey(word, item, part), span);
		}
	}

	#sideOver(word: number, stood: number, side: OuterSide, own: ByteSpan): SideStands {
		return this.#at(rowKey(word, stood, REPLACED_PARTS[side])) ?? this.#at(rowKey(word, stood, STANDING_PARTS[side])) ?? own;
	}

	replaceOwnSide(side: OuterSide, own: ByteSpan): void {
		this.#putSide(0, 0, side, own, nearOf(side, this.#sideOver(0, 0, side, own)));
	}

	replaceSide(word: number, item: number, side: OuterSide, own: ByteSpan): boolean {
		const stood = this.#stoodAt(word, item);
		if (stood === undefined) return true;
		const over = this.#sideOver(word, stood, side, own);
		if (over.stretches !== undefined && side === 'trailing') return false;
		this.#putSide(word, stood, side, own, nearOf(side, over));
		return true;
	}

	#putSide(word: number, stood: number, side: OuterSide, own: ByteSpan, over: SideStands): void {
		this.#drop(rowKey(word, stood, STANDING_PARTS[side]));
		this.#put(rowKey(word, stood, REPLACED_PARTS[side]), { ...over, ...(side === 'leading' ? { end: own.start } : { start: own.end }) });
	}

	holdsAll(word: number, item: number): boolean {
		const stood = this.#stoodAt(word, item);
		return stood === undefined || this.#wholeAt(word, stood) !== undefined;
	}

	#wholeAt(word: number, stood: number): { readonly part: number; readonly span: SideStands } | undefined {
		for (const part of WHOLE_PARTS) {
			const span = this.#at(rowKey(word, stood, part));
			if (span !== undefined) return { part, span };
		}
		return undefined;
	}

	#withSides(word: number, stood: number, own: ByteSpan): SideStands | undefined {
		const [{ start, stretches }, trailing] = [this.#sideOver(word, stood, 'leading', own), this.#sideOver(word, stood, 'trailing', own)];
		if (trailing.stretches !== undefined) return undefined;
		return stretches === undefined ? { start, end: trailing.end } : { start: stretches[0]!.start, end: trailing.end, stretches };
	}

	replaceAll(word: number, item: number, own: ByteSpan): boolean {
		const stood = this.#stoodAt(word, item);
		if (stood === undefined) return true;
		const all = this.#withSides(word, stood, own);
		if (all !== undefined) this.#putAll(word, stood, own, all, REPLACED_PARTS.all);
		return all !== undefined;
	}

	#putAll(word: number, stood: number, own: ByteSpan, all: SideStands, whole: number): void {
		for (const part of PARTS_OF_VALUE) this.#drop(rowKey(word, stood, part));
		this.#put(rowKey(word, stood, whole), all);
		if (!isSameSpan(own, all)) this.#put(rowKey(word, stood, STANDING_PARTS.node), own);
	}

	keepSides(word: number, item: number, sides: readonly OuterSide[]): void {
		const stood = this.#stoodAt(word, item);
		if (stood === undefined) return;
		const all = rowKey(word, stood, REPLACED_PARTS.all);
		const [span, own] = [this.#at(all), this.#at(rowKey(word, stood, STANDING_PARTS.node))];
		if (span === undefined || own === undefined) return;
		this.#drop(all);
		this.#drop(rowKey(word, stood, STANDING_PARTS.node));
		this.#put(rowKey(word, stood, REPLACED_PARTS.node), own);
		for (const side of OUTER_SIDES) {
			const over = side === 'leading' ? { ...span, end: own.start } : { start: own.end, end: span.end };
			if (sides.includes(side)) this.#put(rowKey(word, stood, STANDING_PARTS[side]), over);
			else this.#putSide(word, stood, side, own, nearOf(side, over));
		}
	}

	replacedNode(word: number, item: number): ByteSpan | undefined {
		const stood = this.#stoodAt(word, item);
		return stood === undefined ? undefined : this.#at(rowKey(word, stood, REPLACED_PARTS.node));
	}

	layAnew(span: ByteSpan): void {
		for (const key of Array.from(this.#held(), ([held]) => held)) if (!OWN_SIDES.includes(key)) this.#drop(key);
		for (const word of Array.from(this.#heldLists(), ([held]) => held)) this.#putList(word, undefined);
		this.#put(NODE_ITSELF, span);
	}

	#rangeOf(word: number, stood: number, was: FormerValue): { readonly node: ByteSpan; readonly range: SideStands } | undefined {
		const own = was.over ?? was.stood();
		const node = own ?? this.#at(rowKey(word, stood, REPLACED_PARTS.node));
		const sides = was.leaf || own === undefined ? this : was.sides();
		if (node === undefined || sides === undefined) return undefined;
		const range = sides === this ? this.#withSides(word, stood, node) : sides.#withSides(0, 0, node);
		return range === undefined ? undefined : { node, range };
	}

	noteValue(word: number, item: number, was: FormerValue, is: PresentValue, slice: ByteSpan, noted?: NotedRange, inList = false): boolean {
		const stood = this.#stoodAt(word, item);
		if (stood === undefined) return true;
		const all = this.#wholeAt(word, stood);
		const ofKind = was.kind === is.kind;
		const inSlice = is.over !== undefined && isWithin(is.over, slice);
		const whole = inList && inSlice ? REPLACED_PARTS.moved : ofKind && all?.part !== REPLACED_PARTS.otherKind ? REPLACED_PARTS.all : REPLACED_PARTS.otherKind;
		if (all !== undefined) {
			if (noted !== undefined) noted.span = spanOver(noted.span, all.span);
			if (whole !== all.part && this.#drop(rowKey(word, stood, all.part))) this.#put(rowKey(word, stood, whole), all.span);
			return true;
		}
		const { over } = was;
		const stays = over !== undefined && is.over !== undefined && ofKind && was.leaf === is.leaf && isSameSpan(over, is.over);
		if (stays) this.#drop(rowKey(word, stood, REPLACED_PARTS.node));
		if (stays && noted === undefined) return true;
		if (!stays && !inList && inSlice) return false;
		const found = this.#rangeOf(word, stood, was);
		if (found === undefined) return false;
		if (!stays) this.#putAll(word, stood, was.own() ?? found.node, found.range, whole);
		if (noted !== undefined) noted.span = spanOver(noted.span, found.range);
		return true;
	}

	noteItems(word: number, before: number, after: number, runs: readonly ItemRun[], formerOf: (item: number) => FormerValue | undefined, noted?: NotedRange): boolean {
		const inPlace = before === after && runs.every(({ from, item }) => from === item);
		if (inPlace && noted === undefined) return true;
		const placeOf = oncePerItem((item): ItemPlace | undefined => {
			const stood = this.#stoodAt(word, item)!;
			const whole = this.#wholeAt(word, stood)?.span;
			const former = whole === undefined ? formerOf(item) : undefined;
			const found = whole === undefined ? former && this.#rangeOf(word, stood, former) : { node: this.#at(rowKey(word, stood, STANDING_PARTS.node)) ?? whole, range: whole };
			if (found === undefined || found.range.stretches !== undefined) return undefined;
			return { start: found.range.start, end: found.range.end, node: found.node.start };
		});
		const list = this.#listAt(word) ?? wholeList(before, placeOf);
		if (list === undefined) return false;
		if (noted !== undefined) noted.span = spanOver(noted.span, list.over);
		if (inPlace) return true;
		const kept = keptItems(list.runs, runs, placeOf);
		if (kept === undefined || kept.length === 0) return false;
		const stands = after === list.stood && kept.length === 1 && kept[0]!.length === after;
		this.#putList(word, stands ? undefined : { ...list, length: after, runs: kept });
		return true;
	}

	#putList(word: number, list: KeptList | undefined): void {
		if (list === undefined && this.#under === undefined) this.#lists.delete(word);
		else this.#lists.set(word, list);
	}
}

function lastUpTo<Key extends string>(runs: readonly Readonly<Record<Key, number>>[], key: Key, value: number): number {
	let [low, high] = [0, runs.length];
	while (low < high) {
		const middle = (low + high) >>> 1;
		if (runs[middle]![key] <= value) low = middle + 1;
		else high = middle;
	}
	return low - 1;
}

function oncePerItem<T>(placeOf: (item: number) => T): (item: number) => T {
	const places = new Map<number, T>();
	return (item) => {
		if (!places.has(item)) places.set(item, placeOf(item));
		return places.get(item) as T;
	};
}

function wholeList(length: number, placeOf: (item: number) => ItemPlace | undefined): KeptList | undefined {
	const [first, last] = length === 0 ? [undefined, undefined] : [placeOf(0), placeOf(length - 1)];
	if (first === undefined || last === undefined) return undefined;
	return { stood: length, length, over: { start: first.start, end: last.end }, runs: [{ from: 0, item: 0, length, first, last, follows: first.start }] };
}

function keptItems(held: readonly KeptItems[], runs: readonly ItemRun[], placeOf: (item: number) => ItemPlace | undefined): readonly KeptItems[] | undefined {
	const kept: KeptItems[] = [];
	let next = 0;
	for (const { from, item, length } of runs) {
		while (next < held.length && held[next]!.item + held[next]!.length <= from) next++;
		for (let at = next; at < held.length && held[at]!.item < from + length; at++) {
			const run = held[at]!;
			const [start, end] = [Math.max(from, run.item), Math.min(from + length, run.item + run.length)];
			const last = end === run.item + run.length ? run.last : placeOf(end - 1);
			if (last === undefined) return undefined;
			const place = { from: run.from + start - run.item, item: item + start - from, length: end - start };
			const before = kept.at(-1);
			if (before !== undefined && before.from + before.length === place.from && before.item + before.length === place.item) {
				kept[kept.length - 1] = { ...before, length: before.length + place.length, last };
				continue;
			}
			const first = start === run.item ? run.first : placeOf(start);
			const follows = start === run.item ? run.follows : placeOf(start - 1)?.end;
			if (first === undefined || follows === undefined) return undefined;
			kept.push({ ...place, first, last, follows });
		}
	}
	return kept;
}

function* listRows({ length, over, runs }: KeptList): Generator<readonly [item: number, part: number, span: ByteSpan]> {
	let written = 0;
	let before: ItemPlace | undefined;
	const until = (item: number, end: number): (readonly [item: number, part: number, span: ByteSpan])[] => {
		const start = before?.end ?? over.start;
		if (item > written) return [[written, REPLACED_PARTS.added, { start: before?.node ?? start, end: start }], [item, REPLACED_PARTS.kept, { start, end }]];
		return end > start ? [[item, REPLACED_PARTS.kept, { start, end }]] : [];
	};
	for (const run of runs) {
		yield* until(run.item, before === undefined ? run.first.start : run.follows);
		[written, before] = [run.item + run.length, run.last];
	}
	yield* until(length, over.end);
}

export function withoutEnds({ start, end }: ByteSpan, [lostStart, lostEnd]: readonly [start: boolean, end: boolean], { span }: NotedRange): ByteSpan {
	return { start: lostStart && span !== undefined ? span.start : start, end: lostEnd && span !== undefined ? span.end : end };
}
