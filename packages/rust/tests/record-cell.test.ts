import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	addressOf,
	cellFormatOf,
	chunkOf,
	decodeCell,
	decodeListCell,
	decodeSideAtSite,
	decodeSideDelimiter,
	decodeSideSpan,
	decodeSideSource,
	decodeTextRef,
	wordOf,
	type RecordCell
} from '@semmetree/common/engine';
import { builtSideWords, decodeBuiltSide, storedSeparatorIn, type BuiltSide } from '../../common/src/record-cell.ts';
import { getActiveBackend } from '../src/backend.ts';

type Entry = Record<string, unknown> & {
	readonly name: string;
	readonly form: RecordCell['form'];
	readonly word: number;
};

type Chunk = { readonly chunk: number; readonly words?: readonly number[]; readonly textRefs?: readonly number[]; readonly bytes?: readonly number[] };

const fixture = JSON.parse(
	readFileSync(new URL('../../../rust/crates/semmetree-core/src/arena/cell-forms.json', import.meta.url), 'utf8')
) as {
	readonly chunks: readonly Chunk[];
	readonly cells: readonly Entry[];
	readonly refused: readonly { readonly why: string; readonly word: number }[];
	readonly lists: readonly { readonly word: number; readonly run: number; readonly len: number }[];
	readonly sides: readonly {
		readonly span: {
			readonly entry: number;
			readonly start: number;
			readonly endByte: number;
		} | null;
		readonly delimiter: number | null;
		readonly source: number | null;
		readonly atSite?: { readonly word: number; readonly item: number };
		readonly words: readonly number[];
	}[];
	readonly changedSides: readonly (Partial<Pick<BuiltSide, 'trailingChoice' | 'delimiter' | 'separator' | 'flanks'>> & {
		readonly name: string;
		readonly base: { readonly entry: number; readonly start: number; readonly end: number; readonly table: number };
		readonly slots?: readonly (readonly number[])[];
		readonly words: readonly number[];
	})[];
	readonly addresses: readonly { readonly chunk: number; readonly word: number; readonly address: number }[];
};

const changedOf = (entry: Entry) => ({ leading: entry.leading as boolean, trailing: entry.trailing as boolean });

function expected(entry: Entry): RecordCell {
	switch (entry.form) {
		case 'absent':
			return { form: 'absent' };
		case 'unit':
			return { form: 'unit', kind: entry.kind as number };
		case 'child':
			return { form: 'child', kind: entry.kind as number, at: entry.at as number, changed: changedOf(entry) };
		case 'leaf':
			return { form: 'leaf', kind: entry.kind as number, text: entry.text as number, changed: changedOf(entry) };
		case 'text':
			return { form: 'text', text: entry.text as number };
		default:
			throw new Error(`the fixture holds no ${entry.form} cell`);
	}
}

describe('the record cell decoder reads what the native codec writes', () => {
	const backend = getActiveBackend();
	const format = backend.name === 'native' ? cellFormatOf(backend.native) : undefined;

	it('takes its tags, forms and address packing from the addon', () => {
		expect(format).toBeDefined();
	});

	const recordsOf = (chunked: readonly Chunk[]) => {
		const held = (key: 'words' | 'textRefs') => new Map(chunked.flatMap((chunk) => (chunk[key] === undefined ? [] : [[chunk.chunk, Uint32Array.from(chunk[key])] as const])));
		const [words, textRefs] = [held('words'), held('textRefs')];
		return {
			format: format!,
			words: (address: number) => words.get(chunkOf(address, format!))!,
			textRefs: (address: number) => textRefs.get(chunkOf(address, format!))
		};
	};

	it.each(fixture.cells.map((entry) => [entry.name, entry] as const))('decodes %s as the codec wrote it', (_, entry) => {
		expect(decodeCell(recordsOf(fixture.chunks), entry.word)).toEqual(expected(entry));
	});

	it("decodes each leaf's and captured text's kind from its TextRef's head", () => {
		for (const entry of fixture.cells) {
			if (entry.form !== 'leaf' && entry.form !== 'text') continue;
			expect(decodeTextRef(entry.textRef as readonly number[], 0, format!).kind, entry.name).toBe(entry.form === 'text' ? 0 : entry.kind);
		}
	});

	it.each(fixture.refused.map(({ why, word }) => [why, word] as const))('refuses %s', (_, word) => {
		expect(() => decodeCell(recordsOf(fixture.chunks), word)).toThrow();
	});

	it('refuses a record whose header holds a flag, which no writer sets', () => {
		const at = addressOf(1, 1, format!);
		const records = recordsOf([{ chunk: 1, words: [0, (7 + 2 ** format!.kindBits) >>> 0, 0] }]);
		expect(decodeCell(recordsOf([{ chunk: 1, words: [0, 7, 0] }]), at * 4)).toEqual({ form: 'child', kind: 7, at, changed: { leading: false, trailing: false } });
		expect(() => decodeCell(records, at * 4)).toThrow('which no writer writes');
	});

	it('decodes every list cell, and packs and splits every address', () => {
		const records = recordsOf(fixture.chunks);
		for (const list of fixture.lists) expect(decodeListCell(records, list.word)).toEqual({ run: list.run, len: list.len });
		for (const { chunk, word, address } of fixture.addresses) {
			expect(addressOf(chunk, word, format!)).toBe(address);
			expect([chunkOf(address, format!), wordOf(address, format!)]).toEqual([chunk, word]);
		}
	});

	it.each([false, true])('reads the text a builder writes beside a record, of an opaque token: %s', (opaqueToken) => {
		const text = { entry: 12, span: { start: 0, end: 5 } };
		const words = builtSideWords({ delimiter: 1, separator: undefined, trailingChoice: undefined, flanks: undefined, slots: undefined, text, opaqueToken }, format!);
		expect(decodeSideSpan(words, 0, format!)).toEqual({ ...text, kept: true, opaqueToken });
		expect(decodeSideDelimiter(words, 0, format!)).toBe(1);
	});

	it("reads each side record's span, source, delimiters setting and own node's site past the fields before it", () => {
		for (const side of fixture.sides) {
			const span = side.span === null ? undefined : { entry: side.span.entry, span: { start: side.span.start, end: side.span.endByte }, kept: false, opaqueToken: false };
			expect(decodeSideSpan(side.words, 0, format!)).toEqual(span);
			expect(decodeSideSource(side.words, 0, format!)).toBe(side.source ?? undefined);
			expect(decodeSideDelimiter(side.words, 0, format!)).toBe(side.delimiter ?? undefined);
			expect(decodeSideAtSite(side.words, 0, format!)).toEqual(side.atSite === undefined ? undefined : [side.atSite.word, side.atSite.item]);
			expect(decodeBuiltSide(side.words, 0, format!).delimiter).toBe(side.delimiter ?? undefined);
		}
	});

	it.each(fixture.changedSides.map((form) => [form.name, form] as const))("writes and reads a changed record's side record as the codec does: %s", (_, { base, slots, trailingChoice, delimiter, separator, flanks, words }) => {
		const { entry, start, end, table } = base;
		const side: BuiltSide = { delimiter, separator, trailingChoice, flanks, slots: slots && [slots.length, ...slots.flat()], base: { entry, span: { start, end }, table } };
		expect(decodeBuiltSide([7, ...words], 1, format!)).toEqual({ ...side, base: { ...side.base, kept: false, opaqueToken: false } });
		expect(builtSideWords(side, format!)).toEqual(words);
	});

	it("writes what a copy keeps of a side record, its list's settings and trailing choice, its document's flanks and its slots' layouts, and reads each back", () => {
		const whole: BuiltSide = { delimiter: 2, separator: 5, trailingChoice: true, flanks: 1 + 8 * 2 ** 8, slots: [1, ...Array.from({ length: format!.sideSlots.words }, (_, n) => n + 1)] };
		const fields = Object.keys(whole) as (keyof BuiltSide)[];
		for (const trailingChoice of [true, false]) {
			for (let held = 0; held < 2 ** fields.length; held++) {
				const side = Object.fromEntries(fields.map((field, n) => [field, (held & (2 ** n)) === 0 ? undefined : field === 'trailingChoice' ? trailingChoice : whole[field]])) as unknown as BuiltSide;
				expect(decodeBuiltSide([7, ...builtSideWords(side, format!)], 1, format!)).toEqual(side);
			}
		}
		expect(builtSideWords({ delimiter: undefined, separator: undefined, trailingChoice: false, flanks: undefined, slots: undefined }, format!)).toEqual([format!.sideTrailingChoice.bit]);
		expect(storedSeparatorIn(whole, format!)).toBe(3);
		expect(storedSeparatorIn({ ...whole, slots: undefined }, format!)).toBeUndefined();
		expect(() => decodeBuiltSide([format!.sideTrailingChoice.value], 0, format!)).toThrow("a trailing choice's value without the choice");
	});
});
