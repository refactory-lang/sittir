import { createEngine } from '@sittir/common';
import type { ByteSpan } from '@sittir/types';
import { describe, expect, it } from 'vitest';
import { BaseRows, REPLACED_PARTS, withoutEnds, type FormerValue, type NotedRange, type PresentValue } from '../src/base-slice.ts';
import { cellFormatOf, tableRowWords } from '../src/record-cell.ts';
import { ReplacementTable } from '../src/replacement-table.ts';
import { getActiveBackend } from '../../rust/src/backend.ts';
import rust from '../../rust/src/index.ts';

const { all, leading, node, trailing, otherKind } = REPLACED_PARTS;
const SLICE = { start: 0, end: 90 };
const span = (start: number, end: number): ByteSpan => ({ start, end });
const rowsIn = (rows: BaseRows): string[] => Array.from(rows.replaced(), ({ word, item, part, span: { start, end } }) => `${word}.${item} ${part} ${start}..${end}`).sort();

const parsed = (over: ByteSpan, sides = new BaseRows()): FormerValue => ({ leaf: false, kind: 7, over, own: () => undefined, stood: () => undefined, sides: () => sides });
const elsewhere: PresentValue = { leaf: false, kind: 7, over: undefined };
const inPlace = (over: ByteSpan): PresentValue => ({ leaf: false, kind: 7, over });

describe('the ranges of a base slice', () => {
	it('hold nothing for a value that stands where it stood, changed or not', () => {
		const rows = new BaseRows();
		expect(rows.noteValue(3, 1, parsed(span(10, 20)), inPlace(span(10, 20)), SLICE)).toBe(true);
		expect(rowsIn(rows)).toEqual([]);
	});

	it('hold the node alone of a leaf that keeps its comments, each side apart where only one is kept', () => {
		const commented = (): BaseRows => {
			const rows = new BaseRows();
			rows.stand(3, 1, 'leading', span(4, 9));
			rows.stand(3, 1, 'trailing', span(20, 27));
			rows.noteValue(3, 1, { ...parsed(span(10, 20)), leaf: true }, { ...elsewhere, leaf: true }, SLICE);
			return rows;
		};
		expect(rowsIn(commented())).toEqual([`3.1 ${leading} 4..10`, `3.1 ${node} 10..20`, `3.1 ${trailing} 20..27`]);
		const both = commented();
		both.keepSides(3, 1, ['leading', 'trailing']);
		expect(rowsIn(both)).toEqual([`3.1 ${node} 10..20`]);
		expect(both.replacedNode(3, 1)).toEqual(span(10, 20));
		const one = commented();
		one.keepSides(3, 1, ['leading']);
		expect(rowsIn(one)).toEqual([`3.1 ${node} 10..20`, `3.1 ${trailing} 20..27`]);
		both.noteValue(3, 1, { ...parsed(span(10, 20)), leaf: true, over: undefined }, { ...elsewhere, leaf: true }, SLICE);
		expect(rowsIn(both)).toEqual(rowsIn(commented()));
	});

	it('hold the comments a wrapper keeps inside it at its edges as sides of what it wraps', () => {
		const rows = new BaseRows();
		rows.noteValue(3, 0, { ...parsed(span(4, 27)), own: () => span(10, 20) }, elsewhere, SLICE);
		expect(rowsIn(rows)).toEqual([`3.0 ${leading} 4..10`, `3.0 ${node} 10..20`, `3.0 ${trailing} 20..27`]);
	});

	it('keep no side of a value that had no comment', () => {
		const rows = new BaseRows();
		rows.noteValue(3, 1, parsed(span(10, 20)), elsewhere, SLICE);
		rows.keepSides(3, 1, ['leading', 'trailing']);
		expect(rowsIn(rows)).toEqual([`3.1 ${all} 10..20`]);
	});

	it('hold the whole place of a value replaced, from its first comment to its last, in three parts', () => {
		const sides = new BaseRows();
		sides.stand(0, 0, 'leading', span(4, 9));
		sides.stand(0, 0, 'trailing', span(20, 27));
		const rows = new BaseRows();
		expect(rows.noteValue(3, 0, parsed(span(10, 20), sides), elsewhere, SLICE)).toBe(true);
		expect(rowsIn(rows)).toEqual([`3.0 ${leading} 4..10`, `3.0 ${node} 10..20`, `3.0 ${trailing} 20..27`]);
		expect(rows.holdsAll(3, 0)).toBe(true);
	});

	it('hold a leaf\'s comments where its holder has them', () => {
		const rows = new BaseRows();
		rows.stand(3, 0, 'trailing', span(12, 19));
		expect(rows.noteValue(3, 0, { ...parsed(span(10, 11)), leaf: true }, elsewhere, SLICE)).toBe(true);
		expect(rowsIn(rows)).toEqual([`3.0 ${leading} 10..10`, `3.0 ${node} 10..11`, `3.0 ${trailing} 11..19`]);
	});

	it('tell a value of another kind, also in a place already replaced', () => {
		const rows = new BaseRows();
		rows.noteValue(3, 0, parsed(span(10, 20)), elsewhere, SLICE);
		expect(rowsIn(rows)).toEqual([`3.0 ${all} 10..20`]);
		rows.noteValue(3, 0, { ...parsed(span(10, 20)), over: undefined }, { ...elsewhere, kind: 8 }, SLICE);
		expect(rowsIn(rows)).toEqual([`3.0 ${otherKind} 10..20`]);
	});

	it('refuse a value that comes from another place of the slice, and one whose place is not known', () => {
		const rows = new BaseRows();
		expect(rows.noteValue(3, 0, parsed(span(10, 20)), { ...elsewhere, over: span(30, 40) }, SLICE)).toBe(false);
		expect(rows.noteValue(3, 0, { ...parsed(span(10, 20)), over: undefined }, elsewhere, SLICE)).toBe(false);
		expect(rowsIn(rows)).toEqual([]);
	});

	it('hold a side from the node to the end of what stood there, and an empty range where nothing did', () => {
		const rows = new BaseRows();
		rows.stand(0, 0, 'leading', span(0, 6));
		rows.replaceSide(0, 0, 'leading', span(8, 60));
		rows.replaceSide(0, 0, 'trailing', span(8, 60));
		expect(rowsIn(rows)).toEqual([`0.0 ${leading} 0..8`, `0.0 ${trailing} 60..60`]);
		rows.replaceSide(0, 0, 'leading', span(8, 60));
		expect(rowsIn(rows)).toEqual([`0.0 ${leading} 0..8`, `0.0 ${trailing} 60..60`]);
	});

	it('leave a node laid out anew its own sides and no value', () => {
		const rows = new BaseRows();
		rows.replaceSide(0, 0, 'leading', span(8, 60));
		rows.noteValue(3, 0, parsed(span(10, 20)), elsewhere, SLICE);
		expect(rows.whole).toBe(false);
		rows.layAnew(span(8, 60));
		expect(rows.whole).toBe(true);
		expect(rowsIn(rows)).toEqual([`0.0 ${leading} 8..8`, `0.0 ${node} 8..60`]);
	});

	it('tell where a slice that lost a flank ends, at the first comment of a value that is only changed', () => {
		const sides = new BaseRows();
		sides.stand(0, 0, 'leading', span(4, 9));
		const rows = new BaseRows();
		const noted: NotedRange = { span: undefined };
		rows.noteValue(3, 0, parsed(span(10, 20), sides), inPlace(span(10, 20)), SLICE, noted);
		rows.noteValue(3, 1, parsed(span(30, 40)), elsewhere, SLICE, noted);
		expect(rowsIn(rows)).toEqual([`3.1 ${all} 30..40`]);
		expect(noted.span).toEqual(span(4, 40));
		expect(withoutEnds(SLICE, [true, false], noted)).toEqual(span(4, 90));
		expect(withoutEnds(SLICE, [false, true], noted)).toEqual(span(0, 40));
		expect(withoutEnds(SLICE, [true, true], { span: undefined })).toEqual(SLICE);
	});
});

describe('the ranges an open edit stages', () => {
	const settled = (): BaseRows => {
		const rows = new BaseRows();
		rows.noteValue(3, 0, parsed(span(10, 20)), elsewhere, SLICE);
		rows.noteValue(3, 1, parsed(span(30, 40)), elsewhere, SLICE);
		return rows;
	};

	it('are read over the ones already there, which they leave alone until the edit is in', () => {
		const rows = settled();
		const staged = rows.staged();
		staged.noteValue(3, 2, parsed(span(50, 60)), elsewhere, SLICE);
		staged.noteValue(3, 0, parsed(span(10, 20)), { ...elsewhere, kind: 8 }, SLICE);
		expect(rowsIn(staged)).toEqual([`3.0 ${otherKind} 10..20`, `3.1 ${all} 30..40`, `3.2 ${all} 50..60`]);
		expect(rowsIn(rows)).toEqual([`3.0 ${all} 10..20`, `3.1 ${all} 30..40`]);
		expect(staged.settled()).toBe(rows);
		expect(rowsIn(rows)).toEqual([`3.0 ${otherKind} 10..20`, `3.1 ${all} 30..40`, `3.2 ${all} 50..60`]);
	});

	it('settle in the ones first there, however many edits were staged over one another', () => {
		const rows = settled();
		const first = rows.staged();
		first.noteValue(3, 2, parsed(span(50, 60)), elsewhere, SLICE);
		const second = first.staged();
		second.layAnew(SLICE);
		expect(first.settled()).toBe(rows);
		expect(second.settled()).toBe(rows);
		expect(rowsIn(rows)).toEqual([`0.0 ${node} 0..90`]);
		expect(rows.size).toBe(1);
	});

	it('are a copy\'s own', () => {
		const staged = settled().staged();
		staged.noteValue(3, 1, parsed(span(30, 40)), { ...elsewhere, kind: 8 }, SLICE);
		const copy = staged.copy();
		copy.layAnew(SLICE);
		expect(rowsIn(staged)).toEqual([`3.0 ${all} 10..20`, `3.1 ${otherKind} 30..40`]);
		expect(rowsIn(copy)).toEqual([`0.0 ${node} 0..90`]);
	});
});

describe('a replacement table', () => {
	it('puts the ranges an edit staged for a draft in the place of its record\'s', () => {
		const held = new Map<number, BaseRows>();
		const table = new ReplacementTable(held);
		const rows = new BaseRows();
		table.give(8, rows);
		table.give(24, rows.staged());
		table.rowsOf(24).layAnew(SLICE);
		expect(table.rowsOf(8).whole).toBe(false);
		table.settle(24, 8, 8);
		expect([...held.keys()]).toEqual([8]);
		expect(table.rowsOf(8)).toBe(rows);
		expect(rows.whole).toBe(true);
	});

	it('refuses a node it holds no ranges of, rather than print the slice as if none were replaced', () => {
		const table = new ReplacementTable(new WeakMap());
		const holder = {};
		expect(() => table.rowsOf(holder)).toThrow('has no rows of a changed node');
		table.give(holder, new BaseRows());
		expect(table.rowsOf(holder).size).toBe(0);
		table.drop(holder);
		expect(() => table.rowsOf(holder)).toThrow('has no rows of a changed node');
	});

	it('writes a row as four words, its key the one native code finds it by', () => {
		const status = getActiveBackend();
		if (status.name !== 'native') throw new Error(`native backend unavailable: ${status.reason}`);
		const format = cellFormatOf(status.native)!;
		const { itemBits, wordBits } = format.nodeId;
		const words = (word: number, item: number, part: number) => tableRowWords(24, { word, item, part, span: span(5, 9) }, format);
		expect(words(0, 0, leading)).toEqual([24, 5, 9, 1]);
		expect(words(3, 7, all)).toEqual([24, 5, 9, ((3 << itemBits) | 7) << 3]);
		expect(words(3, 7, trailing)).toEqual([24, 5, 9, (((3 << itemBits) | 7) << 3) | 3]);
		expect(words(2 ** wordBits - 1, 2 ** itemBits - 1, otherKind)[3]).toBe(2 ** (wordBits + itemBits + 3) - 4);
	});
});

describe.each(['object', 'arena'] as const)('two nodes that one edit changed, in %s storage', (nodeStorage) => {
	const SOURCE = 'fn a( x:X ) {}\n\nfn b( y:Y ) {}\n\nfn c( ) {}\n';

	it('print the bytes of their own the edit left, whichever of them goes first, and leave nothing behind', async () => {
		using engine: any = await createEngine(rust, { nodeStorage });
		const live = (): number => (nodeStorage === 'arena' ? engine.diagnostics.arenaMemory().live : 0);
		const after = (...dropped: readonly string[]): readonly unknown[] => {
			const root = engine.parse(SOURCE);
			root.$update((draft: any) => {
				draft.statements[0].name = 'p';
				draft.statements[1].name = 'q';
			});
			const seen: unknown[] = [String(root)];
			for (const name of dropped) {
				root.$update((draft: any) => void draft.statements.splice(draft.statements.findIndex((fn: any) => fn.name.text === name), 1));
				seen.push(String(root));
			}
			seen.push(live());
			engine.release(root);
			return [...seen, live()];
		};
		const [P, Q, C] = ['fn p( x:X ) {}\n', 'fn q( y:Y ) {}\n', 'fn c( ) {}\n'];
		const [first, second] = [after('p', 'q'), after('q', 'p')];
		expect(first.slice(0, 3).map((text) => String(text).replace(/\n+/g, '\n'))).toEqual([P + Q + C, Q + C, C]);
		expect(second.slice(0, 3).map((text) => String(text).replace(/\n+/g, '\n'))).toEqual([P + Q + C, P + C, C]);
		expect(first.slice(3)).toEqual(second.slice(3));
		expect(first.at(-1)).toBe(0);
	});
});
