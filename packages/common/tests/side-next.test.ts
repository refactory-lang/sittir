import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SideRows } from '../src/record-cell.ts';
import {
	builtSideWords,
	CODEC_VERSION,
	decodeBuiltSide,
	decodeSideAtSite,
	decodeSideDelimiter,
	decodeSideOpaqueToken,
	decodeSideRows,
	decodeSideSeparatorKind,
	decodeSideSource,
	decodeSideSpan,
	decodeSideTable,
	decodeSideTrailingChoice,
	sideFormatOf,
	sideListSettingOffset,
	sideRowsHead,
	sideSiteRow,
	type BuiltSide,
	type SideConstants
} from '../src/side-next.ts';

type Words = readonly number[];

interface RowsForm {
	readonly next?: number;
	readonly leading?: number;
	readonly trailing?: number;
	readonly inner?: number;
	readonly sites?: SideRows['sites'];
}

interface SideForm extends RowsForm {
	readonly name: string;
	readonly at?: { readonly entry: number; readonly offset: number; readonly length: number };
	readonly edges?: Words;
	readonly span?: Words;
	readonly table?: number;
	readonly changed?: BuiltSide['changed'];
	readonly opaqueToken?: boolean;
	readonly trailingChoice?: boolean;
	readonly source?: number;
	readonly delimiter?: number;
	readonly separatorKind?: number;
	readonly flanks?: number;
	readonly slots?: readonly Words[];
	readonly depth?: number;
	readonly atSite?: { readonly word: number; readonly item: number };
	readonly spans?: readonly Words[];
	readonly starts?: Words;
	readonly spansAndStarts?: number;
	readonly breaksLf?: boolean;
	readonly words: Words;
}

const forms = JSON.parse(readFileSync(new URL('../../../rust/crates/sittir-core/src/arena/side-forms.json', import.meta.url), 'utf8')) as {
	readonly constants: SideConstants;
	readonly linked: readonly (RowsForm & { readonly name: string; readonly at: number; readonly words: Words })[];
	readonly refusedLinked: readonly { readonly why: string; readonly at: number; readonly words: Words }[];
	readonly sides: readonly SideForm[];
	readonly refused: readonly { readonly why: string; readonly mask?: true; readonly words: Words }[];
	readonly refusedByNative: readonly { readonly why: string; readonly words: Words }[];
	readonly refusedByVersion: { readonly version: number; readonly sides: readonly Words[] };
};

const { constants } = forms;
const format = sideFormatOf(constants);
const [ENTRY, TABLE] = [32780, 65536];

/** The linked side records of chunk 1, each at the address the fixture gives it. */
const held: readonly number[] = [...forms.linked, ...forms.refusedLinked].flatMap(({ words }) => words);

/** `words` as the last side record of chunk 1, after the ones a link names: its address, the word it starts at, and the chunk's words, which an arena lends no further than they were written. */
function placed(words: Words, before: Words = held) {
	const chunk = new Uint32Array([...before, ...words]);
	const records = {
		format,
		words: (address: number, length: number): Uint32Array => {
			const start = address - 2 ** constants.ARENA_CHUNK_SHIFT;
			if (!(start >= 0 && start + length <= chunk.length)) throw new Error(`words ${start}..${start + length} are past what the arena wrote`);
			return chunk;
		}
	};
	return { records, chunk, at: before.length, side: 2 ** constants.ARENA_CHUNK_SHIFT + before.length };
}

const NOTHING: BuiltSide = {
	rows: undefined,
	at: undefined,
	edges: undefined,
	span: undefined,
	table: undefined,
	changed: undefined,
	opaqueToken: false,
	trailingChoice: undefined,
	delimiter: undefined,
	separator: undefined,
	flanks: undefined,
	slots: undefined,
	depth: 0,
	atSite: undefined
};

const rowsOf = ({ next = 0, leading, trailing, inner, sites = [] }: RowsForm): SideRows => ({ next, leading, trailing, inner, sites });

const holdsRows = ({ leading, trailing, inner, sites = [] }: RowsForm): boolean => leading !== undefined || trailing !== undefined || inner !== undefined || sites.length > 0;

function sideOf(form: SideForm): BuiltSide {
	return {
		rows: holdsRows(form) || form.next !== undefined ? rowsOf(form) : undefined,
		at: form.at && { entry: form.at.entry, span: { start: form.at.offset, end: form.at.offset + form.at.length } },
		edges: form.edges,
		span: form.span,
		table: form.table,
		changed: form.changed,
		opaqueToken: form.opaqueToken ?? false,
		trailingChoice: form.trailingChoice,
		delimiter: form.delimiter,
		separator: form.separatorKind,
		flanks: form.flanks,
		slots: form.slots && [form.slots.length, ...form.slots.flat()],
		depth: form.depth ?? 0,
		atSite: form.atSite && [form.atSite.word, form.atSite.item]
	};
}

/** Whether `form` is one of a read's own side records, which no record's side record is written from. */
const isOfRead = ({ source, spans, starts, spansAndStarts, breaksLf }: SideForm): boolean => [source, spans, starts, spansAndStarts, breaksLf].some((field) => field !== undefined);

/** What a read of the rows of `form` answers: its own, or those of the side record it links to. */
function rowsRead(form: SideForm): SideRows | undefined {
	if (form.next === undefined) return holdsRows(form) ? rowsOf(form) : undefined;
	return { ...rowsOf(forms.linked.find(({ at }) => at === form.next)!), next: form.next };
}

/** Each read of the side record `words`, by what it reads. */
function reads(words: Words): Readonly<Record<string, () => unknown>> {
	const { records, chunk, at, side } = placed(words);
	return {
		whole: () => decodeBuiltSide(chunk, at, format),
		span: () => decodeSideSpan(chunk, at, format),
		table: () => decodeSideTable(chunk, at, format),
		source: () => decodeSideSource(chunk, at, format),
		delimiter: () => decodeSideDelimiter(chunk, at, format),
		separator: () => decodeSideSeparatorKind(chunk, at, format),
		trailingChoice: () => decodeSideTrailingChoice(chunk, at, format),
		opaqueToken: () => decodeSideOpaqueToken(chunk, at, format),
		atSite: () => decodeSideAtSite(chunk, at, format),
		rows: () => decodeSideRows(records, side),
		rowsHead: () => sideRowsHead(records, side),
		siteRow: () => sideSiteRow(records, side, 0)
	};
}

const refuses = (read: () => unknown): boolean => {
	try {
		read();
		return false;
	} catch {
		return true;
	}
};

const refusing = (words: Words): string[] =>
	Object.entries(reads(words))
		.filter(([, read]) => refuses(read))
		.map(([name]) => name);

describe('a side record is read and written as the shared fixture holds it', () => {
	it('gives each linked side record the address its links name', () => {
		let at = 2 ** constants.ARENA_CHUNK_SHIFT;
		for (const linked of [...forms.linked, ...forms.refusedLinked]) {
			expect(linked.at).toBe(at);
			at += linked.words.length;
		}
	});

	it.each(forms.sides.filter((form) => !isOfRead(form)).map((form) => [form.name, form] as const))('%s', (_name, form) => {
		const side = sideOf(form);
		expect(builtSideWords(side, format)).toEqual(form.words);
		const { chunk, at } = placed(form.words);
		expect(decodeBuiltSide(chunk, at, format)).toStrictEqual(side);
		// The cursor ends at the last word: one word less is refused.
		if (form.words.length > 1) expect(() => decodeBuiltSide(chunk.subarray(0, -1), at, format)).toThrow();
	});

	it.each(forms.sides.map((form) => [form.name, form] as const))('%s, field by field', (_name, form) => {
		const { records, chunk, at, side } = placed(form.words);
		expect(decodeSideSpan(chunk, at, format)).toEqual(sideOf(form).at);
		expect(decodeSideTable(chunk, at, format)).toBe(form.table);
		expect(decodeSideSource(chunk, at, format)).toBe(form.source);
		expect(decodeSideDelimiter(chunk, at, format)).toBe(form.delimiter);
		expect(decodeSideSeparatorKind(chunk, at, format)).toBe(form.separatorKind);
		expect(decodeSideTrailingChoice(chunk, at, format)).toBe(form.trailingChoice);
		expect(decodeSideOpaqueToken(chunk, at, format)).toBe(form.opaqueToken ?? false);
		expect(decodeSideAtSite(chunk, at, format)).toEqual(form.atSite && [form.atSite.word, form.atSite.item]);

		const rows = rowsRead(form);
		expect(decodeSideRows(records, side)).toEqual(rows);
		expect(sideRowsHead(records, side)?.count).toBe(rows?.sites.length);
		for (const [key, cell] of rows?.sites ?? []) expect(sideSiteRow(records, side, key)).toBe(cell);
		expect(sideSiteRow(records, side, 1)).toBeUndefined();
	});

	it.each(forms.linked.map((linked) => [linked.name, linked] as const))('%s, as a link names it', (_name, linked) => {
		expect(builtSideWords({ ...NOTHING, rows: rowsOf(linked) }, format)).toEqual(linked.words);
		expect(decodeSideRows(placed([]).records, linked.at)).toEqual(rowsOf(linked));
	});

	it('finds a list setting at the offset its other fields leave it', () => {
		const words = forms.sides.find(({ name }) => name === 'every field of a record with its rows')!.words;
		const [mask, { chunk, at }] = [words[0]!, placed(words)];
		expect(chunk[at + sideListSettingOffset(chunk, at, mask, format, format.sideDelimiter)]).toBe(2);
		expect(chunk[at + sideListSettingOffset(chunk, at, mask, format, format.sideSeparatorKind)]).toBe(12);
	});

	it('reads no side record at address 0', () => {
		const { records } = placed([]);
		expect([decodeSideRows(records, 0), sideRowsHead(records, 0), sideSiteRow(records, 0, 0)]).toEqual([undefined, undefined, undefined]);
	});
});

describe('a side record the format does not hold', () => {
	it.each(forms.refused.filter(({ mask }) => mask).map(({ why, words }) => [why, words] as const))('%s is refused by every read', (_why, words) => {
		expect(refusing(words)).toEqual(Object.keys(reads(words)));
	});

	it.each(forms.refused.filter(({ mask }) => !mask).map(({ why, words }) => [why, words] as const))('%s is refused by the reads of it', (_why, words) => {
		const leadsToRows = (words[0]! & (constants.SIDE_FIELD_NEXT | constants.SIDE_FIELD_LEADING | constants.SIDE_FIELD_TRAILING | constants.SIDE_FIELD_INNER | constants.SIDE_FIELD_SITES)) !== 0;
		// A whole read hands a link back unread; the reads of the rows follow it.
		const linked = (words[0]! & constants.SIDE_FIELD_NEXT) !== 0 && words[1] !== 0;
		expect(refusing(words)).toEqual(expect.arrayContaining([...(leadsToRows ? ['rows'] : []), ...(linked ? [] : ['whole'])]));
	});

	it('a link to address 0 is refused as one by the whole read and by the rows', () => {
		const { whole, rowsHead } = reads([constants.SIDE_FIELD_NEXT, 0]);
		for (const read of [whole!, rowsHead!]) expect(read).toThrow('link is 0');
	});

	it.each(forms.refusedLinked.map(({ why, at }) => [why, at] as const))('a link to %s is refused by the reads of the rows alone', (_why, at) => {
		expect(refusing([constants.SIDE_FIELD_NEXT | constants.SIDE_FIELD_AT, at, 5, ENTRY, 3])).toEqual(['rows', 'rowsHead', 'siteRow']);
	});

	it.each([
		['span', [constants.SIDE_FIELD_AT, 65535, ENTRY]],
		['span', [constants.SIDE_FIELD_AT, 65541, ENTRY, 3]],
		['span', [constants.SIDE_FIELD_AT, 65534, ENTRY, 4294967295, 65534]],
		['span', [constants.SIDE_FIELD_AT]],
		['table', [constants.SIDE_FIELD_AT | constants.SIDE_FIELD_TABLE, 5, ENTRY, 3, 0]],
		['table', [constants.SIDE_FIELD_AT | constants.SIDE_FIELD_TABLE, 5, ENTRY, 3]],
		['source', [constants.SIDE_FIELD_SOURCE, 0]],
		['source', [constants.SIDE_FIELD_SOURCE]],
		['delimiter', [constants.SIDE_FIELD_DELIMITER]],
		['separator', [constants.SIDE_FIELD_SEPARATOR_KIND]],
		['atSite', [constants.SIDE_FIELD_AT_SITE]],
		['atSite', [constants.SIDE_FIELD_AT_SITE, 32]],
		['atSite', [constants.SIDE_FIELD_AT_SITE | constants.SIDE_FIELD_SLOTS, 0, 4]],
		['atSite', [constants.SIDE_FIELD_AT_SITE | constants.SIDE_FIELD_SITES, 0, 4]],
		['rows', [constants.SIDE_FIELD_SITES, 1, 4, 2]],
		['siteRow', [constants.SIDE_FIELD_SITES, 1, 0, 2]],
		['rowsHead', [constants.SIDE_FIELD_INNER, 3]],
		['rowsHead', [constants.SIDE_FIELD_SITES, 0]],
		['rowsHead', [constants.SIDE_FIELD_NEXT, 0]]
	] as const)('its %s read alone is refused in %j', (name, words) => {
		expect(refusing(words)).toContain(name);
	});

	it('a site table past the words is refused before a site of it is read', () => {
		const read: number[] = [];
		const words = new Proxy<Words>([constants.SIDE_FIELD_SITES, 2, 4, 0], {
			get: (held, key) => {
				if (typeof key === 'string' && key !== 'length') read.push(Number(key));
				return Reflect.get(held, key);
			}
		});
		expect(() => decodeBuiltSide(words, 0, format)).toThrow('fields end at word 4');
		expect(Math.max(...read)).toBe(1);
	});

	it("a read's own side record is no record's to write over", () => {
		for (const form of forms.sides.filter(isOfRead)) expect(() => reads(form.words)['whole']!(), form.name).toThrow("a read's own");
		expect(() => decodeBuiltSide([constants.SIDE_FIELD_SOURCE, ENTRY], 0, format)).toThrow("a read's own");
	});

	it.each(forms.refusedByNative.map(({ why, words }) => [why, words] as const))('%s is passed on as its words, which native alone refuses', (_why, words) => {
		expect(builtSideWords(decodeBuiltSide(words, 0, format), format)).toEqual(words);
	});

	it.each<readonly [string, Partial<BuiltSide>]>([
		['a replacement table without a base slice', { table: TABLE }],
		['a replacement table at address 0', { at: { entry: ENTRY, span: { start: 0, end: 5 } }, table: 0 }],
		['an opaque token without its text', { opaqueToken: true }],
		['an opaque token with a replacement table', { at: { entry: ENTRY, span: { start: 0, end: 5 } }, opaqueToken: true, table: TABLE }],
		['an opaque token at a site of its own', { at: { entry: ENTRY, span: { start: 0, end: 5 } }, opaqueToken: true, atSite: [4, 0] }],
		['a link beside rows', { rows: { next: ENTRY, leading: 8, trailing: undefined, inner: undefined, sites: [] } }],
		['a span of no entry', { at: { entry: 0, span: { start: 0, end: 5 } } }],
		['a span that ends before it starts', { at: { entry: ENTRY, span: { start: 5, end: 0 } } }],
		['a span past the last byte an offset reaches', { at: { entry: ENTRY, span: { start: 4294967295, end: 4294967300 } } }],
		['a leading row marking changed edges', { rows: { next: 0, leading: 1, trailing: undefined, inner: undefined, sites: [] } }],
		['a trailing row marking changed edges', { rows: { next: 0, leading: undefined, trailing: 2, inner: undefined, sites: [] } }],
		['an inner row marking changed edges', { rows: { next: 0, leading: undefined, trailing: undefined, inner: 3, sites: [] } }],
		["a site's row marking changed edges", { rows: { next: 0, leading: undefined, trailing: undefined, inner: undefined, sites: [[4, 2]] } }],
		['sites out of key order', { rows: { next: 0, leading: undefined, trailing: undefined, inner: undefined, sites: [[4, 0], [2, 0]] } }],
		['edges of one word', { edges: [0] }],
		['a span of three words', { span: [1, 2, 3] }],
		['a slot table of no slot', { slots: [0] }],
		['a slot table short of its count', { slots: [2, 2, 1, 0, 9, 0, 4] }],
		['flanks that are none', { flanks: 0 }],
		['a delimiters setting that is no word', { delimiter: -1 }],
		['a separator that is no word', { separator: 1.5 }],
		['a depth past its word', { depth: 2 ** 31 }],
		['a depth of a fraction', { depth: 0.5 }],
		['a site at no word', { atSite: [0, 1] }]
	])('no write makes %s', (_why, fields) => {
		expect(() => builtSideWords({ ...NOTHING, ...fields }, format)).toThrow();
	});

	it('names no side record for a record that has nothing to keep in one', () => {
		expect(builtSideWords(NOTHING, format)).toEqual([0]);
	});
});

describe('the fields a side record holds together', () => {
	const rows = { next: 0, leading: 196612, trailing: 0, inner: undefined, sites: [[4, 196628] as const] };
	const link = { next: 16384, leading: undefined, trailing: undefined, inner: undefined, sites: [] };
	const values: { readonly [Name in keyof BuiltSide]?: readonly BuiltSide[Name][] } = {
		rows: [undefined, rows, link],
		at: [undefined, { entry: ENTRY, span: { start: 3, end: 8 } }, { entry: ENTRY, span: { start: 0, end: 65534 } }],
		table: [undefined, TABLE],
		opaqueToken: [false, true],
		trailingChoice: [undefined, false, true],
		changed: [undefined, { leading: false, trailing: true }],
		delimiter: [undefined, 0],
		separator: [undefined, 12],
		slots: [undefined, [1, 2, 1, 0, 9, 0, 4]],
		depth: [0, -2],
		atSite: [undefined, [4, 0]]
	};
	const sides = Object.entries(values).reduce<BuiltSide[]>((made, [name, held]) => made.flatMap((side) => held.map((value) => ({ ...side, [name]: value }))), [NOTHING]);

	it('are written and read back in every combination, and in no other', () => {
		let refused = 0;
		for (const side of sides) {
			const allowed = !(side.table !== undefined && side.at === undefined) && !(side.opaqueToken && (side.at === undefined || side.table !== undefined || side.atSite !== undefined));
			if (!allowed) {
				if (!refuses(() => builtSideWords(side, format))) throw new Error(`written: ${JSON.stringify(side)}`);
				refused++;
				continue;
			}
			const words = builtSideWords(side, format);
			if (words[0] !== 0) expect(decodeBuiltSide([7, ...words], 1, format)).toStrictEqual(side);
		}
		expect([sides.length, refused]).toEqual([6912, 3456]);
	});
});

describe('the rows of a side record', () => {
	const sites = Array.from({ length: 40 }, (_, n) => [n * 3 + 2, (49153 + n * 4) << 2] as const);
	const rows: SideRows = { next: 0, leading: 196612, trailing: undefined, inner: undefined, sites };

	it.each([0, 1, 40])('are found by key among %i sites, in the side record itself and under its link', (count) => {
		const some = { ...rows, sites: sites.slice(0, count) };
		const alone = builtSideWords({ ...NOTHING, rows: some }, format);
		const own = placed(builtSideWords({ ...NOTHING, rows: some, delimiter: 2, atSite: [4, 0] }, format));
		const next = 2 ** constants.ARENA_CHUNK_SHIFT;
		const linked = placed(builtSideWords({ ...NOTHING, rows: { ...rowsOf({}), next }, delimiter: 2, atSite: [4, 0] }, format), alone);
		for (const [{ records, side, chunk, at }, read] of [
			[own, some],
			[linked, { ...some, next }]
		] as const) {
			expect(decodeSideRows(records, side)).toEqual(read);
			for (const [key, cell] of some.sites) expect(sideSiteRow(records, side, key)).toBe(cell);
			for (const key of [0, 1, 3, 200]) expect(sideSiteRow(records, side, key)).toBeUndefined();
			expect([decodeSideDelimiter(chunk, at, format), decodeSideAtSite(chunk, at, format)]).toEqual([2, [4, 0]]);
		}
	});

	it('are written for a list longer than a call takes arguments', () => {
		const many = Array.from({ length: 200_000 }, (_, key) => [key, 0] as const);
		const words = builtSideWords({ ...NOTHING, rows: { ...rows, sites: many } }, format);
		expect(words).toHaveLength(2 + 1 + 2 * many.length);
		expect(sideSiteRow(placed(words, []).records, 2 ** constants.ARENA_CHUNK_SHIFT, 199_999)).toBe(0);
	});

	it('stay one link away when the side record over them is written anew twice, and nothing names the first', () => {
		const alone = builtSideWords({ ...NOTHING, rows }, format);
		const next = 2 ** constants.ARENA_CHUNK_SHIFT;
		const over = (entry: number): number[] => builtSideWords({ ...NOTHING, rows: { ...rowsOf({}), next }, at: { entry, span: { start: 0, end: 5 } }, table: TABLE }, format);
		const first = over(ENTRY);
		const second = placed(over(ENTRY + 40), [...alone, ...first]);
		expect(first).toHaveLength(6);
		expect(decodeBuiltSide(second.chunk, second.at, format).rows).toEqual({ ...rowsOf({}), next });
		expect(decodeSideRows(second.records, second.side)).toEqual({ ...rows, next });
		expect([...second.chunk.subarray(second.at)]).not.toContain(next + alone.length);
	});
});

describe('the version of the record codec', () => {
	it('is the one the native codec writes', () => {
		expect(constants.RECORD_CODEC_VERSION).toBe(CODEC_VERSION);
	});

	it('is compared before a word is read, since no mask tells the words of another version apart', () => {
		const { version, sides } = forms.refusedByVersion;
		expect(sides).toHaveLength(7);
		for (const other of [version, CODEC_VERSION + 1]) {
			expect(() => sideFormatOf({ ...constants, RECORD_CODEC_VERSION: other })).toThrow(`version ${other}`);
			expect(() => sideFormatOf({ ...constants, RECORD_CODEC_VERSION: other })).toThrow(`version ${CODEC_VERSION}`);
		}
		const { RECORD_CODEC_VERSION: _version, ...unversioned } = constants;
		expect(() => sideFormatOf(unversioned as SideConstants)).toThrow('no version');
		// A word of the place that version's record was rebuilt from is taken for the delimiters behind it.
		const { chunk, at } = placed(sides[0]!);
		expect(sides[0]!.at(-1)).toBe(2);
		expect(decodeSideDelimiter(chunk, at, format)).toBe(5);
	});
});
