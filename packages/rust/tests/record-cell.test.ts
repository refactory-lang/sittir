import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	addressOf,
	cellFormatOf,
	chunkOf,
	decodeLinkedLeaf,
	decodeListCell,
	decodeParsedCell,
	decodeSideDelimiter,
	decodeSideRead,
	decodeSideRow,
	decodeSideSource,
	wordOf,
	type RecordCell
} from '@sittir/common/engine';
import { getActiveBackend } from '../src/backend.ts';

type Entry = Record<string, unknown> & {
	readonly form: RecordCell['form'];
	readonly forms: number;
	readonly words: readonly number[];
};

const fixture = JSON.parse(
	readFileSync(new URL('../../../rust/crates/sittir-core/src/arena/cell-forms.json', import.meta.url), 'utf8')
) as {
	readonly parsed: {
		readonly holder: number;
		readonly chunks: readonly { readonly chunk: number; readonly words: readonly number[] }[];
		readonly cells: readonly Entry[];
	};
	readonly built: {
		readonly chunks: readonly { readonly chunk: number; readonly words?: readonly number[] }[];
		readonly lists: readonly { readonly word: number; readonly run: number; readonly len: number }[];
	};
	readonly sides: readonly {
		readonly row: {
			readonly kind: number;
			readonly start: number;
			readonly endByte: number;
		} | null;
		readonly delimiter: number | null;
		readonly source: number | null;
		readonly read: number | null;
		readonly words: readonly number[];
	}[];
	readonly addresses: readonly { readonly chunk: number; readonly word: number; readonly address: number }[];
	readonly links: readonly {
		readonly kind: number;
		readonly at: number;
		readonly holder: number;
		readonly site: readonly [number, number] | null;
		readonly start: number;
		readonly spanEnd: number;
		readonly leading: boolean;
		readonly trailing: boolean;
		readonly words: readonly number[];
	}[];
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

function expected(entry: Entry): RecordCell {
	const span = { start: entry.start as number, end: entry.end as number };
	switch (entry.form) {
		case 'absent':
			return { form: 'absent' };
		case 'parsedLeaf':
			return { form: 'parsedLeaf', kind: entry.kind as number, span, row: entry.row as number };
		case 'parsedText':
			return { form: 'parsedText', span };
		case 'child':
			return {
				form: 'child',
				kind: entry.kind as number,
				at: entry.at as number,
				changed: { leading: entry.leading as boolean, trailing: entry.trailing as boolean }
			};
		case 'unit':
			return { form: 'unit', kind: entry.kind as number, row: (entry.row as number | null) ?? undefined };
		default:
			throw new Error(`the parsed fixture holds no ${entry.form} cell`);
	}
}

describe('the record cell decoder reads what the native codec writes', () => {
	const backend = getActiveBackend();
	const format = backend.name === 'native' ? cellFormatOf(backend.native) : undefined;

	it('takes its tags, forms and address packing from the addon', () => {
		expect(format).toBeDefined();
	});

	const recordsOf = (chunked: readonly { readonly chunk: number; readonly words?: readonly number[] }[]) => {
		const chunks = new Map(chunked.flatMap(({ chunk, words }) => (words === undefined ? [] : [[chunk, Uint32Array.from(words)] as const])));
		return { format: format!, words: (address: number) => chunks.get(chunkOf(address, format!))! };
	};
	const { holder } = fixture.parsed;

	it.each(fixture.parsed.cells.map((entry) => [JSON.stringify(entry.words), entry.forms, entry] as const))(
		'decodes %s in a slot of forms %i as the codec wrote it',
		(_, forms, entry) => {
			expect(decodeParsedCell(recordsOf(fixture.parsed.chunks), holder, entry.words, 0, forms)).toEqual(expected(entry));
		}
	);

	it('decodes a cell at its offset in a record', () => {
		const entry = fixture.parsed.cells.find((cell) => cell.form === 'parsedLeaf' && cell.row !== 1)!;
		expect(decodeParsedCell(recordsOf(fixture.parsed.chunks), holder, [7, 7, ...entry.words], 2, entry.forms)).toEqual(expected(entry));
	});

	it("decodes each link's holder, site and span as the native codec writes them", () => {
		const [chunk] = fixture.parsed.chunks;
		const records = recordsOf([{ chunk: chunk!.chunk, words: [...chunk!.words, ...fixture.links.flatMap((link) => link.words)] }]);
		fixture.links.forEach((link, at) => {
			expect(wordOf(link.at, format!)).toBe(chunk!.words.length + at * format!.linkWords);
			const changed = { leading: link.leading, trailing: link.trailing };
			expect(decodeLinkedLeaf(records, link.at, link.kind, changed)).toEqual({ form: 'linkedLeaf', kind: link.kind, at: link.at, holder: link.holder, site: link.site ?? undefined, span: { start: link.start, end: link.spanEnd }, changed });
		});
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
		const records = recordsOf(fixture.built.chunks);
		for (const list of fixture.built.lists) expect(decodeListCell(records, list.word)).toEqual({ run: list.run, len: list.len });
		for (const { chunk, word, address } of fixture.addresses) {
			expect(addressOf(chunk, word, format!)).toBe(address);
			expect([chunkOf(address, format!), wordOf(address, format!)]).toEqual([chunk, word]);
		}
	});

	it("reads each side record's row, source, read and delimiters setting past the fields before it", () => {
		for (const side of fixture.sides) {
			const row = side.row === null ? undefined : { kind: side.row.kind, span: { start: side.row.start, end: side.row.endByte } };
			expect(decodeSideRow(side.words, 0, format!)).toEqual(row);
			expect(decodeSideSource(side.words, 0, format!)).toBe(side.source ?? undefined);
			expect(decodeSideRead(side.words, 0, format!)).toBe(side.read ?? undefined);
			expect(decodeSideDelimiter(side.words, 0, format!)).toBe(side.delimiter ?? undefined);
		}
	});

	it('refuses a form its slot does not hold, a row its holder has not, a reversed span, and a cell cut short', () => {
		const records = recordsOf(fixture.parsed.chunks);
		const { node, unit, text } = format!.forms;
		const decode = (words: readonly number[], forms: number) => () => decodeParsedCell(records, holder, words, 0, forms);
		expect(decode([(9 << 2) | 2], node)).toThrow(/which its slot of forms 1 does not hold/);
		expect(decode([(4 << 2) | 1, 0], text)).toThrow(/which its slot of forms 4 does not hold/);
		expect(decode([(4 << 2) | 1], unit)).toThrow(/which its slot of forms 2 does not hold/);
		expect(decode([(99 << 2) | 1], node)).toThrow(/row 99, which no row of its holder's run starts/);
		expect(decode([(2 << 2) | 1], node)).toThrow(/row 2, which no row of its holder's run starts/);
		expect(decode([(5 << 2) | 1], node)).toThrow(/row 5, which spans 7 to 0, ending before it starts/);
		expect(decode([1], node)).toThrow(/row 0/);
		expect(decode([0, 5], text)).toThrow(/word 1 holds 5 after a one-word cell/);
		expect(decode([(4 << 2) | 1, 9], node | text)).toThrow(/word 1 holds 9 after a one-word cell/);
		expect(decode([(3 << 2) | 3, 0xfffffffe], text)).toThrow(/a captured string past the end of a source/);
		expect(decode([(4 << 2) | 1], node | text)).toThrow(/ends at word 1/);
		expect(decode([0], node | unit | format!.forms.blank)).toThrow(/absent in a slot that admits a blank arm/);
	});
});
