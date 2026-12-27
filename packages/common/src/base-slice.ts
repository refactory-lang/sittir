import type { ByteSpan } from '@sittir/types';

export const REPLACED_PARTS = { all: 0, leading: 1, node: 2, trailing: 3, otherKind: 4 } as const;

export const STANDING_PARTS = { leading: 5, node: 6, trailing: 7 } as const;

export const OUTER_SIDES = ['leading', 'trailing'] as const;

export type OuterSide = (typeof OUTER_SIDES)[number];

const PARTS_OF_SIDES = [REPLACED_PARTS.leading, REPLACED_PARTS.trailing, STANDING_PARTS.leading, STANDING_PARTS.trailing];
const PARTS_OF_VALUE = [...PARTS_OF_SIDES, REPLACED_PARTS.node, STANDING_PARTS.node];

const ITEM_RANGE = 2 ** 32;
const PART_RANGE = 2 ** 3;

const rowKey = (word: number, item: number, part: number): number => (word * ITEM_RANGE + item) * PART_RANGE + part;

const NODE_ITSELF = rowKey(0, 0, REPLACED_PARTS.node);
const OWN_SIDES = PARTS_OF_SIDES.map((part) => rowKey(0, 0, part));

export const isSameSpan = (one: ByteSpan, other: ByteSpan): boolean => one.start === other.start && one.end === other.end;

export const isWithin = (inner: ByteSpan, outer: ByteSpan): boolean => outer.start <= inner.start && inner.end <= outer.end;

export const spanOver = (one: ByteSpan | undefined, other: ByteSpan): ByteSpan => (one === undefined ? other : { start: Math.min(one.start, other.start), end: Math.max(one.end, other.end) });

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

export class BaseRows {
	#under: BaseRows | undefined;
	#spans = new Map<number, ByteSpan | undefined>();

	#at(key: number): ByteSpan | undefined {
		if (this.#under === undefined || this.#spans.has(key)) return this.#spans.get(key);
		return this.#under.#at(key);
	}

	#put(key: number, span: ByteSpan): void {
		this.#spans.set(key, span);
	}

	#drop(key: number): boolean {
		if (this.#at(key) === undefined) return false;
		if (this.#under === undefined) this.#spans.delete(key);
		else this.#spans.set(key, undefined);
		return true;
	}

	*#held(): Generator<readonly [key: number, span: ByteSpan]> {
		for (const [key, span] of this.#spans) if (span !== undefined) yield [key, span];
		if (this.#under !== undefined) for (const row of this.#under.#held()) if (!this.#spans.has(row[0])) yield row;
	}

	*replaced(): Generator<ReplacedRow> {
		for (const [key, span] of this.#held()) {
			const part = key % PART_RANGE;
			if (part > REPLACED_PARTS.otherKind) continue;
			const site = Math.floor(key / PART_RANGE);
			const [word, item] = [Math.floor(site / ITEM_RANGE), site % ITEM_RANGE];
			const own = part === REPLACED_PARTS.all || part === REPLACED_PARTS.otherKind ? this.#at(rowKey(word, item, STANDING_PARTS.node)) : undefined;
			if (own === undefined) yield { word, item, part, span };
			else {
				yield { word, item, part: REPLACED_PARTS.leading, span: { start: span.start, end: own.start } };
				yield { word, item, part: part === REPLACED_PARTS.all ? REPLACED_PARTS.node : part, span: own };
				yield { word, item, part: REPLACED_PARTS.trailing, span: { start: own.end, end: span.end } };
			}
		}
	}

	copy(): BaseRows {
		const copy = new BaseRows();
		for (const [key, span] of this.#held()) copy.#spans.set(key, span);
		return copy;
	}

	staged(): BaseRows {
		const staged = new BaseRows();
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
		return under;
	}

	get size(): number {
		return this.#spans.size;
	}

	get whole(): boolean {
		return this.#at(NODE_ITSELF) !== undefined;
	}

	stand(word: number, item: number, part: keyof typeof STANDING_PARTS, span: ByteSpan): void {
		this.#put(rowKey(word, item, STANDING_PARTS[part]), span);
	}

	standingNode(word: number, item: number): ByteSpan | undefined {
		return this.#at(rowKey(word, item, STANDING_PARTS.node));
	}

	takeStanding(word: number, item: number, from: BaseRows): void {
		for (const part of Object.values(STANDING_PARTS)) {
			const span = from.#at(rowKey(word, item, part));
			if (span !== undefined) this.#put(rowKey(word, item, part), span);
		}
	}

	edge(word: number, item: number, side: OuterSide, own: ByteSpan): number {
		const span = this.#at(rowKey(word, item, REPLACED_PARTS[side])) ?? this.#at(rowKey(word, item, STANDING_PARTS[side])) ?? own;
		return side === 'leading' ? span.start : span.end;
	}

	replaceSide(word: number, item: number, side: OuterSide, own: ByteSpan): void {
		const edge = this.edge(word, item, side, own);
		this.#drop(rowKey(word, item, STANDING_PARTS[side]));
		this.#put(rowKey(word, item, REPLACED_PARTS[side]), side === 'leading' ? { start: edge, end: own.start } : { start: own.end, end: edge });
	}

	holdsAll(word: number, item: number): boolean {
		return this.#allOf(word, item) !== undefined;
	}

	#allOf(word: number, item: number): ByteSpan | undefined {
		return this.#at(rowKey(word, item, REPLACED_PARTS.all)) ?? this.#at(rowKey(word, item, REPLACED_PARTS.otherKind));
	}

	#withSides(word: number, item: number, own: ByteSpan): ByteSpan {
		return { start: this.edge(word, item, 'leading', own), end: this.edge(word, item, 'trailing', own) };
	}

	replaceAll(word: number, item: number, own: ByteSpan, all = this.#withSides(word, item, own), ofKind = true): void {
		for (const part of PARTS_OF_VALUE) this.#drop(rowKey(word, item, part));
		this.#put(rowKey(word, item, ofKind ? REPLACED_PARTS.all : REPLACED_PARTS.otherKind), all);
		if (!isSameSpan(own, all)) this.#put(rowKey(word, item, STANDING_PARTS.node), own);
	}

	keepSides(word: number, item: number, sides: readonly OuterSide[]): void {
		const all = rowKey(word, item, REPLACED_PARTS.all);
		const [span, own] = [this.#at(all), this.#at(rowKey(word, item, STANDING_PARTS.node))];
		if (span === undefined || own === undefined) return;
		this.#drop(all);
		this.#drop(rowKey(word, item, STANDING_PARTS.node));
		this.#put(rowKey(word, item, REPLACED_PARTS.node), own);
		for (const side of OUTER_SIDES) {
			const part = (sides.includes(side) ? STANDING_PARTS : REPLACED_PARTS)[side];
			this.#put(rowKey(word, item, part), side === 'leading' ? { start: span.start, end: own.start } : { start: own.end, end: span.end });
		}
	}

	replacedNode(word: number, item: number): ByteSpan | undefined {
		return this.#at(rowKey(word, item, REPLACED_PARTS.node));
	}

	layAnew(span: ByteSpan): void {
		for (const key of Array.from(this.#held(), ([held]) => held)) if (!OWN_SIDES.includes(key)) this.#drop(key);
		this.#put(NODE_ITSELF, span);
	}

	noteValue(word: number, item: number, was: FormerValue, is: PresentValue, slice: ByteSpan, noted?: NotedRange): boolean {
		const all = this.#allOf(word, item);
		const ofKind = was.kind === is.kind;
		if (all !== undefined) {
			if (noted !== undefined) noted.span = spanOver(noted.span, all);
			if (!ofKind && this.#drop(rowKey(word, item, REPLACED_PARTS.all))) this.#put(rowKey(word, item, REPLACED_PARTS.otherKind), all);
			return true;
		}
		const { over } = was;
		const stays = over !== undefined && is.over !== undefined && ofKind && was.leaf === is.leaf && isSameSpan(over, is.over);
		if (stays) this.#drop(rowKey(word, item, REPLACED_PARTS.node));
		if (stays && noted === undefined) return true;
		if (!stays && is.over !== undefined && isWithin(is.over, slice)) return false;
		const own = over ?? was.stood();
		const replaced = own ?? this.replacedNode(word, item);
		const sides = was.leaf || own === undefined ? this : was.sides();
		if (replaced === undefined || sides === undefined) return false;
		const range = sides === this ? this.#withSides(word, item, replaced) : sides.#withSides(0, 0, replaced);
		if (!stays) this.replaceAll(word, item, was.own() ?? replaced, range, ofKind);
		if (noted !== undefined) noted.span = spanOver(noted.span, range);
		return true;
	}
}

export function withoutEnds({ start, end }: ByteSpan, [lostStart, lostEnd]: readonly [start: boolean, end: boolean], { span }: NotedRange): ByteSpan {
	return { start: lostStart && span !== undefined ? span.start : start, end: lostEnd && span !== undefined ? span.end : end };
}
