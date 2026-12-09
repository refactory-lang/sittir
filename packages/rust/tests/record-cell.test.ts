import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	addressOf,
	cellFormatOf,
	chunkOf,
	decodeCell,
	decodeLinkedLeaf,
	decodeListCell,
	decodeSideAtSite,
	decodeSideDelimiter,
	decodeSideRead,
	decodeSideRow,
	decodeSideSource,
	decodeTextRef,
	wordOf,
	type RecordCell
} from '@sittir/common/engine';
import { getActiveBackend } from '../src/backend.ts';

type Entry = Record<string, unknown> & {
	readonly name: string;
	readonly form: RecordCell['form'];
	readonly word: number;
};

type Chunk = { readonly chunk: number; readonly words?: readonly number[]; readonly textRefs?: readonly number[]; readonly bytes?: readonly number[] };

type Link = {
	readonly kind: number;
	readonly at: number;
	readonly holder: number;
	readonly site: readonly [number, number] | null;
	readonly start: number;
	readonly spanEnd: number;
	readonly leading: boolean;
	readonly trailing: boolean;
	readonly word: number;
	readonly words: readonly number[];
};

const fixture = JSON.parse(
	readFileSync(new URL('../../../rust/crates/sittir-core/src/arena/cell-forms.json', import.meta.url), 'utf8')
) as {
	readonly chunks: readonly Chunk[];
	readonly cells: readonly Entry[];
	readonly refused: readonly { readonly why: string; readonly word: number }[];
	readonly lists: readonly { readonly word: number; readonly run: number; readonly len: number }[];
	readonly sides: readonly {
		readonly row: {
			readonly kind: number;
			readonly start: number;
			readonly endByte: number;
		} | null;
		readonly delimiter: number | null;
		readonly source: number | null;
		readonly read: number | null;
		readonly atSite?: { readonly word: number; readonly item: number };
		readonly words: readonly number[];
	}[];
	readonly addresses: readonly { readonly chunk: number; readonly word: number; readonly address: number }[];
	readonly links: readonly Link[];
	readonly linkLimits: {
		readonly read: readonly {
			readonly holder: number;
			readonly site: readonly [number, number] | null;
			readonly start: number;
			readonly spanEnd: number;
			readonly words: readonly number[];
		}[];
		readonly refused: readonly { readonly why: string; readonly words: readonly number[] }[];
	};
};

const changedOf = (entry: { readonly leading?: unknown; readonly trailing?: unknown }) => ({ leading: entry.leading as boolean, trailing: entry.trailing as boolean });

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

	it("decodes each link's holder, site and span as the native codec writes them", () => {
		const records = recordsOf(fixture.chunks);
		for (const link of fixture.links) {
			const changed = changedOf(link);
			expect(decodeCell(records, link.word)).toEqual({ form: 'linkedLeaf', kind: link.kind, at: link.at, holder: link.holder, site: link.site ?? undefined, span: { start: link.start, end: link.spanEnd }, changed });
		}
	});

	it.each(fixture.refused.map(({ why, word }) => [why, word] as const))('refuses %s', (_, word) => {
		expect(() => decodeCell(recordsOf(fixture.chunks), word)).toThrow();
	});

	it("reads a link at the limits of a node's id and refuses one past them, or naming no holder, or a span ending before it starts", () => {
		const at = addressOf(1, 1, format!);
		const changed = { leading: false, trailing: false };
		const decode = (words: readonly number[]) => () => decodeLinkedLeaf(recordsOf([{ chunk: 1, words: [0, ...words] }]), at, 12, changed);
		for (const link of fixture.linkLimits.read) {
			expect(decode(link.words)()).toEqual({ form: 'linkedLeaf', kind: 12, at, holder: link.holder, site: link.site ?? undefined, span: { start: link.start, end: link.spanEnd }, changed });
		}
		for (const link of fixture.linkLimits.refused) expect(decode(link.words), link.why).toThrow(link.why);
	});

	it('decodes every list cell, and packs and splits every address', () => {
		const records = recordsOf(fixture.chunks);
		for (const list of fixture.lists) expect(decodeListCell(records, list.word)).toEqual({ run: list.run, len: list.len });
		for (const { chunk, word, address } of fixture.addresses) {
			expect(addressOf(chunk, word, format!)).toBe(address);
			expect([chunkOf(address, format!), wordOf(address, format!)]).toEqual([chunk, word]);
		}
	});

	it("reads each side record's row, source, read, delimiters setting and own node's site past the fields before it", () => {
		for (const side of fixture.sides) {
			const row = side.row === null ? undefined : { kind: side.row.kind, span: { start: side.row.start, end: side.row.endByte } };
			expect(decodeSideRow(side.words, 0, format!)).toEqual(row);
			expect(decodeSideSource(side.words, 0, format!)).toBe(side.source ?? undefined);
			expect(decodeSideRead(side.words, 0, format!)).toBe(side.read ?? undefined);
			expect(decodeSideDelimiter(side.words, 0, format!)).toBe(side.delimiter ?? undefined);
			expect(decodeSideAtSite(side.words, 0, format!)).toEqual(side.atSite === undefined ? undefined : [side.atSite.word, side.atSite.item]);
		}
	});
});
