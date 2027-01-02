import type { VisitPlaces } from '@semmetree/types';
import { BLANK_KIND_ID } from './blank-arm.ts';
import { recordWordsOf, type Arena } from './built-arena.ts';
import { arenaRefOf } from './built-ref.ts';
import { refuseExpiredLink, type Link, type Routed } from './handle.ts';
import type { ChunkWords, RecordWords } from './read.ts';
import { decodeCell, decodeListCell, kindField, wordMaskOf, wordOf, type RecordCell } from './record-cell.ts';
import { linkUnder, recordDelimiter } from './record-view.ts';

export interface StoredRecord {
	readonly arena: Arena;
	readonly kind: number;
	readonly at: number | undefined;
	readonly text: () => string | undefined;
	readonly link: () => Link | null;
	readonly view: () => unknown;
}

export function recordIn(arena: Arena, at: number, kind: number, holder: Link | null, word: number, item: number): StoredRecord {
	return {
		arena,
		kind,
		at,
		text: () => arena.standingText(at, holder, word, item),
		link: () => (holder === null ? null : arena.linkTo(holder, word, item, at)),
		view: () => arena.node(at, holder, word, item)
	};
}

export function leafIn(arena: Arena, textRef: number, kind: number, holder: number, link: Link | null, word: number, item: number): StoredRecord {
	return {
		arena,
		kind,
		at: undefined,
		text: () => arena.textOf(textRef, link, word, item),
		link: () => null,
		view: () => arena.leafAt(kind, textRef, holder, word, item, arena.allocationOf(holder), link)
	};
}

export function storedRecordOf(node: object): StoredRecord | undefined {
	const held = arenaRefOf(node);
	if (held === undefined) return undefined;
	const { arena, at, text } = held;
	const kind = (node as { readonly $type: number }).$type;
	const view = (): unknown => node;
	if (at === undefined) return { arena, kind, at, text: () => arena.textOfBuilt(text), link: () => null, view };
	const { $link: holder, $cellWord: word, $item: item } = node as Routed;
	return { arena, kind, at, text: () => arena.standingText(at, holder, word, item), link: () => linkUnder(node, arena), view };
}

export function delimiterIn({ arena, kind, at }: StoredRecord): number | undefined {
	return at === undefined ? undefined : recordDelimiter({ $type: kind, $tree: arena.tree, $at: at, $_layout: undefined });
}

export function valuesIn(record: StoredRecord, number: number, visitPlaces: VisitPlaces): readonly unknown[] | number | undefined {
	const { arena, kind, at } = record;
	if (at === undefined || arena.opaqueText(at) !== undefined) return undefined;
	const records = recordWordsOf(arena);
	const { format } = records;
	const base = wordOf(at, format);
	const wordAt = (word: number): number => records.words(at, word + 1)[base + word]!;
	let link: Link | null | undefined;
	const valueOf = (cell: RecordCell, word: number, item: number): unknown => {
		switch (cell.form) {
			case 'absent':
				return null;
			case 'unit':
				return cell.kind;
			case 'text':
				return arena.textOf(cell.text, (link ??= record.link()), word, item);
			case 'leaf':
				return leafIn(arena, cell.text, cell.kind, at, (link ??= record.link()), word, item);
			case 'child':
				return recordIn(arena, cell.at, cell.kind, (link ??= record.link()), word, item);
		}
	};
	let values: readonly unknown[] | number = [];
	visitPlaces(
		kind,
		(slot, word) => {
			if (slot !== number) return true;
			const cell = decodeCell(records, wordAt(word));
			if (cell.form !== 'absent' && !(cell.form === 'unit' && cell.kind === BLANK_KIND_ID)) values = [valueOf(cell, word, 0)];
			return false;
		},
		(slot, word) => {
			if (slot !== number) return true;
			const { run, len } = decodeListCell(records, wordAt(word));
			if (len > 0) {
				const words = records.words(run, len);
				const first = wordOf(run, format);
				values = Array.from({ length: len }, (_, item) => valueOf(decodeCell(records, words[first + item]!), word, item));
			}
			return false;
		},
		(slot, word, bit) => {
			if (slot !== number) return true;
			values = (wordAt(word) >>> bit) & 1;
			return false;
		},
		(slot, word) => {
			if (slot !== number) return true;
			values = wordAt(word);
			return false;
		}
	);
	return values;
}

export interface RecordHit {
	readonly form: 'record' | 'part' | 'leaf' | 'unit';
	readonly kind: number;
	readonly at: number;
	readonly holder: number;
	readonly link: Link;
	readonly word: number;
	readonly item: number;
}

export interface RecordWalkOver {
	readonly visitPlaces: VisitPlaces;
	readonly kinds: ReadonlySet<number> | undefined;
	readonly deep: boolean;
	readonly parts: boolean;
}

export class RecordWalk {
	readonly #arena: Arena;
	readonly #records: RecordWords;
	readonly #over: RecordWalkOver;
	readonly #start: Link;
	readonly #shift: number;
	readonly #mask: number;
	readonly #kindBits: number;
	readonly #blankUnit: number;
	#chunks: ChunkWords[] = [];
	#texts: (ChunkWords | null)[] = [];
	readonly #cells: number[] = [];
	readonly #words: number[] = [];
	readonly #items: number[] = [];
	readonly #ends: number[] = [];
	readonly #nexts: number[] = [];
	readonly #holders: number[] = [];
	readonly #entered: number[] = [];
	readonly #links: (Link | undefined)[] = [];
	#depth = -1;
	#held: ChunkWords;
	#base = 0;

	constructor(arena: Arena, start: Link, over: RecordWalkOver) {
		this.#arena = arena;
		this.#records = recordWordsOf(arena);
		this.#over = over;
		this.#start = start;
		const { format } = this.#records;
		this.#shift = format.chunkShift;
		this.#mask = wordMaskOf(format);
		this.#kindBits = format.kindBits;
		this.#blankUnit = format.blankUnit;
		this.#held = this.#wordsAt(start.at);
		this.#enter(start.at, -1);
	}

	next(limit: number): readonly RecordHit[] {
		refuseExpiredLink(this.#start);
		this.#arena.refuseReleasedRead(this.#start.at, this.#start.allocation);
		this.#chunks = [];
		this.#texts = [];
		const { kinds, deep, parts } = this.#over;
		const hits: RecordHit[] = [];
		while (hits.length < limit && this.#depth >= 0) {
			const depth = this.#depth;
			const n = this.#nexts[depth]!;
			if (n === this.#ends[depth]) {
				this.#leave();
				continue;
			}
			this.#nexts[depth] = n + 1;
			const at = this.#cells[n]! >>> 2;
			if (at >>> this.#shift === 0) {
				if (kinds === undefined || kinds.has(at)) hits.push(this.#hit('unit', at, at, n));
				continue;
			}
			const texts = this.#textsAt(at);
			if (texts !== null) {
				const kind = texts[at & this.#mask]! >>> this.#records.format.textRef.lengthBits;
				if (kind === BLANK_KIND_ID || (kinds !== undefined && !kinds.has(kind)) || this.#isOwnNode(depth, n)) continue;
				hits.push(this.#hit('leaf', kind, at, n));
				continue;
			}
			const words = this.#wordsAt(at);
			const base = at & this.#mask;
			const kind = kindField(words[base]!, this.#kindBits);
			if (parts && words[base + 1] !== 0 && this.#arena.readsInOneText(at)) {
				hits.push(this.#hit('part', kind, at, n));
				continue;
			}
			if (kinds === undefined || kinds.has(kind)) hits.push(this.#hit('record', kind, at, n));
			if (deep) this.#enter(at, n);
		}
		return hits;
	}

	get done(): boolean {
		return this.#depth < 0;
	}

	#wordsAt(at: number): ChunkWords {
		return (this.#chunks[at >>> this.#shift] ??= this.#records.words(at, 1));
	}

	#textsAt(at: number): ChunkWords | null {
		const chunk = at >>> this.#shift;
		const known = this.#texts[chunk];
		return known === undefined ? (this.#texts[chunk] = this.#records.textRefs(at) ?? null) : known;
	}

	#isOwnNode(depth: number, n: number): boolean {
		const holder = this.#holders[depth]!;
		return this.#wordsAt(holder)[(holder & this.#mask) + 1] !== 0 && this.#arena.namesOwnNode(holder, this.#words[n]!, this.#items[n]!);
	}

	#hit(form: RecordHit['form'], kind: number, at: number, n: number): RecordHit {
		const depth = this.#depth;
		return { form, kind, at, holder: this.#holders[depth]!, link: this.#linkAt(depth), word: this.#words[n]!, item: this.#items[n]! };
	}

	#linkAt(depth: number): Link {
		let known = depth;
		while (known > 0 && this.#links[known] === undefined) known--;
		let link = known === 0 ? this.#start : this.#links[known]!;
		for (let at = known + 1; at <= depth; at++) {
			const n = this.#entered[at]!;
			link = this.#links[at] = this.#arena.linkTo(link, this.#words[n]!, this.#items[n]!, this.#holders[at]!);
		}
		return link;
	}

	#enter(at: number, n: number): void {
		const depth = ++this.#depth;
		const words = (this.#held = this.#wordsAt(at));
		this.#base = at & this.#mask;
		this.#nexts[depth] = this.#cells.length;
		this.#holders[depth] = at;
		this.#entered[depth] = n;
		this.#links[depth] = undefined;
		this.#over.visitPlaces(kindField(words[this.#base]!, this.#kindBits), this.#cell, this.#list, this.#flag, this.#count);
		this.#ends[depth] = this.#cells.length;
	}

	#leave(): void {
		const n = this.#entered[this.#depth]!;
		const first = this.#depth === 0 ? 0 : this.#ends[this.#depth - 1]!;
		this.#cells.length = this.#words.length = this.#items.length = first;
		this.#depth = n < 0 ? -1 : this.#depth - 1;
	}

	#add(cell: number, word: number, item: number, named: readonly number[]): void {
		const at = cell >>> 2;
		if (at >>> this.#shift === 0 && (at === 0 || at === this.#blankUnit || !named.includes(at))) return;
		this.#push(cell, word, item);
	}

	#push(cell: number, word: number, item: number): void {
		this.#cells.push(cell);
		this.#words.push(word);
		this.#items.push(item);
	}

	readonly #cell = (_slot: number, word: number, named: readonly number[]): boolean => {
		this.#add(this.#held[this.#base + word]!, word, 0, named);
		return true;
	};

	readonly #list = (_slot: number, word: number, named: readonly number[]): boolean => {
		const run = this.#held[this.#base + word]! >>> 2;
		if (run === 0) return true;
		const words = this.#wordsAt(run);
		const first = (run & this.#mask) + 1;
		const length = words[first - 1]!;
		for (let item = 0; item < length; item++) this.#add(words[first + item]!, word, item, named);
		return true;
	};

	readonly #flag = (_slot: number, word: number, bit: number, kind?: number): boolean => {
		if (kind !== undefined && ((this.#held[this.#base + word]! >>> bit) & 1) === 1) this.#push(kind * 4, word, bit);
		return true;
	};

	readonly #count = (_slot: number, word: number, kind?: number): boolean => {
		if (kind !== undefined) for (let n = this.#held[this.#base + word]!; n > 0; n--) this.#push(kind * 4, word, 0);
		return true;
	};
}
