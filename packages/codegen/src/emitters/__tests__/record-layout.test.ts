import { describe, expect, it } from 'vitest';
import { RECORD_HEADER_WORDS, firstCell, recordArgs, recordLayoutOf, slotRecordForm } from '../record-layout.ts';
import { argumentsText } from './rust-arguments-text.ts';

describe('recordLayoutOf', () => {
	it('places the presence bits in words after the header, then each cell in field order, one word each', () => {
		const layout = recordLayoutOf([
			{ field: 'pattern', form: slotRecordForm(false, false) },
			{ field: 'mutable', form: slotRecordForm(true, false) },
			{ field: 'items', form: slotRecordForm(false, true) },
			{ field: 'text', form: slotRecordForm(false, false) }
		]);
		expect(layout.places).toEqual([
			{ field: 'pattern', word: RECORD_HEADER_WORDS + 1, run: false },
			{ field: 'mutable', word: RECORD_HEADER_WORDS, bit: 0 },
			{ field: 'items', word: RECORD_HEADER_WORDS + 2, run: true },
			{ field: 'text', word: RECORD_HEADER_WORDS + 3, run: false }
		]);
		expect(layout.words).toBe(RECORD_HEADER_WORDS + 4);
		expect(firstCell(layout)).toBe(RECORD_HEADER_WORDS + 1);
	});

	it('opens a new presence word every 32 bits', () => {
		const bits = Array.from({ length: 33 }, (_, i) => ({ field: `k${i}`, form: { tag: 'bit' } as const }));
		const layout = recordLayoutOf(bits);
		expect(layout.places.at(31)).toEqual({ field: 'k31', word: RECORD_HEADER_WORDS, bit: 31 });
		expect(layout.places.at(32)).toEqual({ field: 'k32', word: RECORD_HEADER_WORDS + 1, bit: 0 });
		expect(layout.words).toBe(RECORD_HEADER_WORDS + 2);
		expect(firstCell(layout)).toBe(layout.words);
	});

	it('gives a record with no fields its header alone', () => {
		expect(recordLayoutOf([])).toEqual({ words: RECORD_HEADER_WORDS, places: [] });
	});

	it("names a child's record from a cell, and a list of them from a cell naming the run of their cells", () => {
		const layout = recordLayoutOf([{ field: 'child', form: slotRecordForm(false, false) }]);
		expect(layout).toEqual({ words: 3, places: [{ field: 'child', word: 2, run: false }] });
		expect(argumentsText(recordArgs(layout.places[0]!))).toBe('word = 2');
		expect(slotRecordForm(false, true)).toEqual({ tag: 'cell', run: true });
	});

	it('counts a keyword a slot repeats in a word of its own', () => {
		expect(slotRecordForm(true, true)).toEqual({ tag: 'count' });
		expect(recordLayoutOf([{ field: 'dots', form: slotRecordForm(true, true) }]).places).toEqual([{ field: 'dots', word: RECORD_HEADER_WORDS, count: true }]);
	});
});

describe('recordArgs', () => {
	it('spells a cell, a list cell, a count and a bit as the derive reads them on a slot', () => {
		expect(argumentsText(recordArgs({ field: 'a', word: 3, run: false }))).toBe('word = 3');
		expect(argumentsText(recordArgs({ field: 'a', word: 8, run: true }))).toBe('word = 8, run');
		expect(argumentsText(recordArgs({ field: 'a', word: 4, count: true }))).toBe('word = 4, count');
		expect(argumentsText(recordArgs({ field: 'a', word: 2, bit: 7 }))).toBe('word = 2, bit = 7');
	});
});
