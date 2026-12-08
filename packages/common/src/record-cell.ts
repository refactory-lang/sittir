import type { ByteSpan } from '@sittir/types';
import { BLANK_KIND_ID } from './blank-arm.ts';
import { ERROR_KIND_ID } from './error-kind.ts';
import type { RecordWords } from './read.ts';

export type CellSite = readonly [word: number, item: number];

/** The record codec's constants as an addon built with the `arena` feature exports them. */
export interface RecordCodecConstants {
	readonly CELL_TAG_BUILT: number;
	readonly CELL_TAG_LEAF: number;
	readonly CELL_TAG_MISSING: number;
	readonly CELL_TAG_TEXT: number;
	readonly CELL_FORM_NODE: number;
	readonly CELL_FORM_UNIT: number;
	readonly CELL_FORM_TEXT: number;
	readonly CELL_FORM_BLANK: number;
	readonly CELL_BLANK_UNIT: number;
	readonly TEXT_REF_LENGTH_BITS: number;
	readonly TEXT_REF_WHOLE: number;
	readonly TEXT_REF_EXTENDED: number;
	readonly TEXT_REF_STARTS_BYTE: number;
	readonly KIND_BITS: number;
	readonly RECORD_FLAG_LINK: number;
	readonly RECORD_FLAG_BITS: number;
	readonly RECORD_RELEASED: number;
	readonly LAYOUT_CODE_BITS: number;
	readonly LAYOUT_LEADING_CODES: number;
	readonly LAYOUT_TRAILING_CODES: number;
	readonly LAYOUT_GAP_NONE: number;
	readonly LAYOUT_GAP_TIGHT: number;
	readonly LAYOUT_GAP_SPACE: number;
	readonly LAYOUT_GAP_TAB: number;
	readonly LAYOUT_GAP_NEWLINE: number;
	readonly LAYOUT_GAP_BLANKLINE: number;
	readonly LAYOUT_GAP_DOUBLE_BLANKLINE: number;
	readonly LINK_RECORD_WORDS: number;
	readonly RECORD_HEADER_WORDS: number;
	readonly COUNT_OWNED: number;
	readonly COUNT_SATURATED: number;
	readonly HELD_RECORD: number;
	readonly HELD_RUN: number;
	readonly HELD_SIDE: number;
	readonly HELD_TEXT: number;
	readonly HELD_REPLACED: number;
	readonly HELD_DROPPED: number;
	readonly ARENA_CHUNK_SHIFT: number;
	readonly SIDE_FIELD_AT: number;
	readonly SIDE_WORDS_AT: number;
	readonly SIDE_FIELD_EDGES: number;
	readonly SIDE_WORDS_EDGES: number;
	readonly SIDE_FIELD_SPAN: number;
	readonly SIDE_WORDS_SPAN: number;
	readonly SIDE_FIELD_SIDES: number;
	readonly SIDE_WORDS_SIDES: number;
	readonly SIDE_FIELD_SOURCE: number;
	readonly SIDE_WORDS_SOURCE: number;
	readonly SIDE_FIELD_READ: number;
	readonly SIDE_WORDS_READ: number;
	readonly SIDE_FIELD_CHANGED_LEADING: number;
	readonly SIDE_FIELD_CHANGED_TRAILING: number;
	readonly SIDE_FIELD_DELIMITER: number;
	readonly SIDE_FIELD_SEPARATOR_KIND: number;
	readonly SIDE_FIELD_NEXT: number;
	readonly SIDE_FIELD_LEADING: number;
	readonly SIDE_FIELD_TRAILING: number;
	readonly SIDE_FIELD_INNER: number;
	readonly SIDE_FIELD_SITES: number;
	readonly SIDE_WORDS_SITE: number;
	readonly SIDE_LEADING: number;
	readonly SIDE_TRAILING: number;
	readonly SIDE_INNER: number;
	readonly SIDE_SITE_SIDE_BITS: number;
	readonly SIDE_FIELD_REPLACED: number;
	readonly SIDE_WORDS_REPLACED: number;
	readonly SIDE_REPLACED_SIDE_BITS: number;
	readonly SIDE_REPLACED_SLOT: number;
	readonly SIDE_REPLACED_SITE_SHIFT: number;
	readonly SIDE_FIELD_FLANKS: number;
	readonly SIDE_FIELD_SLOTS: number;
	readonly SIDE_WORDS_SLOT_ENTRY: number;
	readonly SIDE_FIELD_PARENT: number;
	readonly SIDE_FIELD_NODE: number;
	readonly SIDE_FIELD_DEPTH: number;
	readonly SIDE_FIELD_RUN: number;
	readonly NODE_KIND_MASK: number;
	readonly NODE_ALIASED: number;
	readonly NODE_RECORD: number;
	readonly RUN_ROW_WORDS: number;
	readonly SOURCE_HEAD_BYTES: number;
	readonly NODE_ID_HOLDER_BITS: number;
	readonly NODE_ID_ITEM_BITS: number;
	readonly NODE_ID_WORD_BITS: number;
}

/** The bits a node's key gives its holder's address, its item and its slot word, the lowest. */
export interface NodeIdFormat {
	readonly holderBits: number;
	readonly itemBits: number;
	readonly wordBits: number;
}

/** A side record field before a list's delimiters setting: its mask bit and its words. */
export interface SideField {
	readonly bit: number;
	readonly words: number;
}

/** The layout codes a record header holds above its flags: the bits each takes, how many each side holds, and each code's gap kind id, by code, `none` at code 0 and for a gap the grammar has no member for. */
export interface HeaderLayoutFormat {
	readonly codeBits: number;
	readonly leadingCodes: number;
	readonly trailingCodes: number;
	readonly gapKinds: readonly number[];
	readonly none: number;
}

export interface SideRowFields {
	readonly next: number;
	readonly leading: number;
	readonly trailing: number;
	readonly inner: number;
	readonly sites: number;
	readonly siteWords: number;
	/** The bits a site's key gives its side, below its item. */
	readonly siteSideBits: number;
}

/** The code a key word holds each side as. */
export interface SideCodes {
	readonly leading: number;
	readonly trailing: number;
	readonly inner: number;
}

/** The forms a parsed cell holds, as a slot's `forms` stamp names them. */
export interface CellForms {
	readonly node: number;
	readonly unit: number;
	readonly text: number;
	/** Not a form: the slot admits a choice's blank arm, which a read takes for no child, so its cell never holds absent. */
	readonly blank: number;
}

export interface SideRunFormat {
	readonly fixed: readonly SideField[];
	readonly slots: SideField;
	readonly parent: number;
	readonly node: number;
	readonly depth: number;
	readonly run: number;
	readonly rowWords: number;
	readonly kindMask: number;
	readonly aliased: number;
	readonly record: number;
}

/** The cell tags and address packing a record's words are read with. */
export interface TextRefFormat {
	readonly lengthBits: number;
	readonly whole: number;
	readonly extended: number;
	readonly startsByte: number;
}

export interface CellFormat {
	/** The low two bits of a parsed cell, which name its form. */
	readonly tag: { readonly built: number; readonly leaf: number; readonly missing: number; readonly text: number };
	readonly forms: CellForms;
	/** The chunk-0 offset a built blank arm's cell names: apart from word 0, an unset slot, and from every unit's kind. */
	readonly blankUnit: number;
	readonly textRef: TextRefFormat;
	/** The bits a kind field takes, packed with its word's neighbours, in either arena. */
	readonly kindBits: number;
	/** The flag above a link record's kind field. */
	readonly linkFlag: number;
	/** The bits a record header's flags take above its kind field. */
	readonly flagBits: number;
	readonly released: number;
	readonly layout: HeaderLayoutFormat;
	readonly linkWords: number;
	readonly headerWords: number;
	readonly countOwned: number;
	readonly countSaturated: number;
	readonly held: { readonly record: number; readonly run: number; readonly side: number; readonly text: number; readonly replaced: number; readonly dropped: number };
	readonly chunkShift: number;
	/** The side record's `at`, its first field: a parsed node's coordinate kind and its byte span. */
	readonly sideAt: SideField;
	/** The fields a side record holds before a list's delimiters setting, in its order. */
	readonly sideBeforeDelimiter: readonly SideField[];
	readonly sideDelimiter: number;
	/** The side record's `sides`: the parsed node a built one stands for, by its tree, rows and byte span. */
	readonly sideSides: SideField;
	readonly sideSource: SideField;
	readonly sideRead: SideField;
	readonly sideReplaced: { readonly bit: number; readonly entryWords: number; readonly sideBits: number; readonly slot: number; readonly siteShift: number };
	readonly sourceEntry: { readonly headBytes: number };
	readonly sideChanged: { readonly leading: number; readonly trailing: number };
	/** The mask bit of a list's chosen separator, the one word after its delimiters setting. */
	readonly sideSeparatorKind: number;
	readonly sideRows: SideRowFields;
	readonly sideCodes: SideCodes;
	readonly sideRun: SideRunFormat;
	readonly nodeId: NodeIdFormat;
}

/** What a parsed node's coordinate names, as its record's side record stamps it. */
export interface SideRow {
	readonly kind: number;
	readonly span: ByteSpan;
}

/** One slot's cell, decoded. */
export type RecordCell =
	| { readonly form: 'absent' }
	| { readonly form: 'parsedLeaf'; readonly kind: number; readonly span: ByteSpan; readonly row: number }
	| { readonly form: 'parsedText'; readonly span: ByteSpan }
	| {
			readonly form: 'child';
			readonly kind: number;
			readonly at: number;
			readonly changed: { readonly leading: boolean; readonly trailing: boolean };
	  }
	| { readonly form: 'unit'; readonly kind: number; readonly row: number | undefined }
	| {
			readonly form: 'builtLeaf';
			readonly kind: number;
			readonly offset: number;
			readonly len: number;
			readonly changed: { readonly leading: boolean; readonly trailing: boolean };
	  }
	| { readonly form: 'builtText'; readonly offset: number; readonly len: number }
	| {
			readonly form: 'linkedLeaf';
			readonly kind: number;
			readonly at: number;
			readonly holder: number;
			readonly site: CellSite | undefined;
			readonly span: ByteSpan;
			readonly changed: { readonly leading: boolean; readonly trailing: boolean };
	  };

/** A list slot's cell: the address of its run's first item and the items in it. */
export interface RecordListCell {
	readonly run: number;
	readonly len: number;
}

const CODEC_KEYS = [
	'CELL_TAG_BUILT',
	'CELL_TAG_LEAF',
	'CELL_TAG_MISSING',
	'CELL_TAG_TEXT',
	'CELL_FORM_NODE',
	'CELL_FORM_UNIT',
	'CELL_FORM_TEXT',
	'CELL_FORM_BLANK',
	'CELL_BLANK_UNIT',
	'TEXT_REF_LENGTH_BITS',
	'TEXT_REF_WHOLE',
	'TEXT_REF_EXTENDED',
	'TEXT_REF_STARTS_BYTE',
	'KIND_BITS',
	'RECORD_FLAG_LINK',
	'RECORD_FLAG_BITS',
	'RECORD_RELEASED',
	'LAYOUT_CODE_BITS',
	'LAYOUT_LEADING_CODES',
	'LAYOUT_TRAILING_CODES',
	'LAYOUT_GAP_NONE',
	'LAYOUT_GAP_TIGHT',
	'LAYOUT_GAP_SPACE',
	'LAYOUT_GAP_TAB',
	'LAYOUT_GAP_NEWLINE',
	'LAYOUT_GAP_BLANKLINE',
	'LAYOUT_GAP_DOUBLE_BLANKLINE',
	'LINK_RECORD_WORDS',
	'RECORD_HEADER_WORDS',
	'COUNT_OWNED',
	'COUNT_SATURATED',
	'HELD_RECORD',
	'HELD_RUN',
	'HELD_SIDE',
	'HELD_TEXT',
	'HELD_REPLACED',
	'HELD_DROPPED',
	'ARENA_CHUNK_SHIFT',
	'SIDE_FIELD_AT',
	'SIDE_WORDS_AT',
	'SIDE_FIELD_EDGES',
	'SIDE_WORDS_EDGES',
	'SIDE_FIELD_SPAN',
	'SIDE_WORDS_SPAN',
	'SIDE_FIELD_SIDES',
	'SIDE_WORDS_SIDES',
	'SIDE_FIELD_SOURCE',
	'SIDE_WORDS_SOURCE',
	'SIDE_FIELD_READ',
	'SIDE_WORDS_READ',
	'SIDE_FIELD_CHANGED_LEADING',
	'SIDE_FIELD_CHANGED_TRAILING',
	'SIDE_FIELD_DELIMITER',
	'SIDE_FIELD_SEPARATOR_KIND',
	'SIDE_FIELD_NEXT',
	'SIDE_FIELD_LEADING',
	'SIDE_FIELD_TRAILING',
	'SIDE_FIELD_INNER',
	'SIDE_FIELD_SITES',
	'SIDE_WORDS_SITE',
	'SIDE_LEADING',
	'SIDE_TRAILING',
	'SIDE_INNER',
	'SIDE_SITE_SIDE_BITS',
	'SIDE_FIELD_REPLACED',
	'SIDE_WORDS_REPLACED',
	'SIDE_REPLACED_SIDE_BITS',
	'SIDE_REPLACED_SLOT',
	'SIDE_REPLACED_SITE_SHIFT',
	'SIDE_FIELD_FLANKS',
	'SIDE_FIELD_SLOTS',
	'SIDE_WORDS_SLOT_ENTRY',
	'SIDE_FIELD_PARENT',
	'SIDE_FIELD_NODE',
	'SIDE_FIELD_DEPTH',
	'SIDE_FIELD_RUN',
	'NODE_KIND_MASK',
	'NODE_ALIASED',
	'NODE_RECORD',
	'RUN_ROW_WORDS',
	'SOURCE_HEAD_BYTES',
	'NODE_ID_HOLDER_BITS',
	'NODE_ID_ITEM_BITS',
	'NODE_ID_WORD_BITS'
] as const satisfies readonly (keyof RecordCodecConstants)[];

/** Why a list slot holding a leaf at `item` is refused in arena storage: past the leaf items a list slot holds there. */
export function leafItemPastNames(item: number, format: NodeIdFormat): string {
	return `a list slot holds a leaf at item ${item}, past the ${2 ** format.itemBits} leaf items a list slot holds in arena storage, whose node names give an item ${format.itemBits} bits; object storage holds the list`;
}

/** The cell format of `native`, `undefined` for an addon built without the record codec. */
export function cellFormatOf(native: object): CellFormat | undefined {
	const exported = native as Partial<Record<(typeof CODEC_KEYS)[number], unknown>>;
	if (!CODEC_KEYS.every((key) => typeof exported[key] === 'number')) return undefined;
	const codec = exported as RecordCodecConstants;
	const sideBeforeDelimiter = [
		{ bit: codec.SIDE_FIELD_REPLACED, words: 1 },
		{ bit: codec.SIDE_FIELD_AT, words: codec.SIDE_WORDS_AT },
		{ bit: codec.SIDE_FIELD_EDGES, words: codec.SIDE_WORDS_EDGES },
		{ bit: codec.SIDE_FIELD_SPAN, words: codec.SIDE_WORDS_SPAN },
		{ bit: codec.SIDE_FIELD_SIDES, words: codec.SIDE_WORDS_SIDES },
		{ bit: codec.SIDE_FIELD_SOURCE, words: codec.SIDE_WORDS_SOURCE },
		{ bit: codec.SIDE_FIELD_READ, words: codec.SIDE_WORDS_READ }
	];
	return {
		tag: { built: codec.CELL_TAG_BUILT, leaf: codec.CELL_TAG_LEAF, missing: codec.CELL_TAG_MISSING, text: codec.CELL_TAG_TEXT },
		forms: { node: codec.CELL_FORM_NODE, unit: codec.CELL_FORM_UNIT, text: codec.CELL_FORM_TEXT, blank: codec.CELL_FORM_BLANK },
		blankUnit: codec.CELL_BLANK_UNIT,
		textRef: { lengthBits: codec.TEXT_REF_LENGTH_BITS, whole: codec.TEXT_REF_WHOLE, extended: codec.TEXT_REF_EXTENDED, startsByte: codec.TEXT_REF_STARTS_BYTE },
		kindBits: codec.KIND_BITS,
		linkFlag: codec.RECORD_FLAG_LINK,
		flagBits: codec.RECORD_FLAG_BITS,
		released: codec.RECORD_RELEASED,
		layout: {
			codeBits: codec.LAYOUT_CODE_BITS,
			leadingCodes: codec.LAYOUT_LEADING_CODES,
			trailingCodes: codec.LAYOUT_TRAILING_CODES,
			gapKinds: [codec.LAYOUT_GAP_NONE, codec.LAYOUT_GAP_TIGHT, codec.LAYOUT_GAP_SPACE, codec.LAYOUT_GAP_TAB, codec.LAYOUT_GAP_NEWLINE, codec.LAYOUT_GAP_BLANKLINE, codec.LAYOUT_GAP_DOUBLE_BLANKLINE],
			none: codec.LAYOUT_GAP_NONE
		},
		linkWords: codec.LINK_RECORD_WORDS,
		headerWords: codec.RECORD_HEADER_WORDS,
		countOwned: codec.COUNT_OWNED,
		countSaturated: codec.COUNT_SATURATED,
		held: { record: codec.HELD_RECORD, run: codec.HELD_RUN, side: codec.HELD_SIDE, text: codec.HELD_TEXT, replaced: codec.HELD_REPLACED, dropped: codec.HELD_DROPPED },
		chunkShift: codec.ARENA_CHUNK_SHIFT,
		sideAt: { bit: codec.SIDE_FIELD_AT, words: codec.SIDE_WORDS_AT },
		sideBeforeDelimiter,
		sideDelimiter: codec.SIDE_FIELD_DELIMITER,
		sideSides: { bit: codec.SIDE_FIELD_SIDES, words: codec.SIDE_WORDS_SIDES },
		sideSource: { bit: codec.SIDE_FIELD_SOURCE, words: codec.SIDE_WORDS_SOURCE },
		sideRead: { bit: codec.SIDE_FIELD_READ, words: codec.SIDE_WORDS_READ },
		sideReplaced: {
			bit: codec.SIDE_FIELD_REPLACED,
			entryWords: codec.SIDE_WORDS_REPLACED,
			sideBits: codec.SIDE_REPLACED_SIDE_BITS,
			slot: codec.SIDE_REPLACED_SLOT,
			siteShift: codec.SIDE_REPLACED_SITE_SHIFT
		},
		sourceEntry: { headBytes: codec.SOURCE_HEAD_BYTES },
		sideChanged: { leading: codec.SIDE_FIELD_CHANGED_LEADING, trailing: codec.SIDE_FIELD_CHANGED_TRAILING },
		sideSeparatorKind: codec.SIDE_FIELD_SEPARATOR_KIND,
		sideRows: { next: codec.SIDE_FIELD_NEXT, leading: codec.SIDE_FIELD_LEADING, trailing: codec.SIDE_FIELD_TRAILING, inner: codec.SIDE_FIELD_INNER, sites: codec.SIDE_FIELD_SITES, siteWords: codec.SIDE_WORDS_SITE, siteSideBits: codec.SIDE_SITE_SIDE_BITS },
		sideCodes: { leading: codec.SIDE_LEADING, trailing: codec.SIDE_TRAILING, inner: codec.SIDE_INNER },
		sideRun: {
			fixed: [...sideBeforeDelimiter, { bit: codec.SIDE_FIELD_DELIMITER, words: 1 }, { bit: codec.SIDE_FIELD_SEPARATOR_KIND, words: 1 }, { bit: codec.SIDE_FIELD_FLANKS, words: 1 }],
			slots: { bit: codec.SIDE_FIELD_SLOTS, words: codec.SIDE_WORDS_SLOT_ENTRY },
			parent: codec.SIDE_FIELD_PARENT,
			node: codec.SIDE_FIELD_NODE,
			depth: codec.SIDE_FIELD_DEPTH,
			run: codec.SIDE_FIELD_RUN,
			rowWords: codec.RUN_ROW_WORDS,
			kindMask: codec.NODE_KIND_MASK,
			aliased: codec.NODE_ALIASED,
			record: codec.NODE_RECORD
		},
		nodeId: { holderBits: codec.NODE_ID_HOLDER_BITS, itemBits: codec.NODE_ID_ITEM_BITS, wordBits: codec.NODE_ID_WORD_BITS }
	};
}

/** The kind a packed kind field of `bits` bits in `word` holds: all-ones is `ERROR`. */
export function kindField(word: number, bits: number): number {
	const mask = 2 ** bits - 1;
	const kind = word & mask;
	return kind === mask ? ERROR_KIND_ID : kind;
}

/** `kind` as a kind field of `bits` bits. */
export function withKind(kind: number, bits: number): number {
	const mask = 2 ** bits - 1;
	if (kind === ERROR_KIND_ID) return mask;
	if (!Number.isInteger(kind) || kind < 0 || kind >= mask) throw new Error(`kind ${kind} does not fit a ${bits}-bit kind field`);
	return kind;
}

export function headerOf(word: number, format: Pick<CellFormat, 'kindBits' | 'flagBits'>): { readonly kind: number; readonly flags: number } {
	return { kind: kindField(word, format.kindBits), flags: (word >>> format.kindBits) & (2 ** format.flagBits - 1) };
}

/** The kind a record header word names, refusing a header with flags: a link record's, which names a node of another tree. */
export function headerKind(word: number, format: Pick<CellFormat, 'kindBits' | 'flagBits'>): number {
	const { kind, flags } = headerOf(word, format);
	if (flags !== 0) throw new Error(`a record header holds flags ${flags}: a link record is no record of its own arena`);
	return kind;
}

/** The chunk a packed address names. */
export function chunkOf(address: number, format: CellFormat): number {
	return address >>> format.chunkShift;
}

export function wordMaskOf(format: CellFormat): number {
	return (1 << format.chunkShift) - 1;
}

/** The word within its chunk a packed address names. */
export function wordOf(address: number, format: CellFormat): number {
	return address & wordMaskOf(format);
}

/** The address of `word` in `chunk`, packed as a cell holds it. */
export function addressOf(chunk: number, word: number, format: CellFormat): number {
	return ((chunk << format.chunkShift) | word) >>> 0;
}

export function builtUnitCell(address: number, format: CellFormat): Extract<RecordCell, { readonly form: 'unit' }> {
	const kind = wordOf(address, format);
	return { form: 'unit', kind: kind === format.blankUnit ? BLANK_KIND_ID : kind, row: undefined };
}

function oneWord(words: ArrayLike<number>, at: number, forms: number, format: CellFormat): void {
	if ((forms & format.forms.text) === 0) return;
	const second = cellWord(words, at, 1);
	if (second !== 0) throw new Error(`word ${at + 1} holds ${second} after a one-word cell`);
}

function cellWord(words: ArrayLike<number>, at: number, n: number): number {
	const value = words[at + n];
	if (value === undefined) throw new Error(`a cell at word ${at} ends at word ${at + n}`);
	return value;
}

function heldForm(form: number, forms: number, at: number): void {
	if ((forms & form) === 0) throw new Error(`word ${at} holds a cell of form ${form}, which its slot of forms ${forms} does not hold`);
}

function cellRowOf(word: number, at: number): number {
	const row = word >>> 2;
	if (row === 0) throw new Error(`word ${at} names row 0, which no cell names`);
	return row;
}

export function cellRow(records: RecordWords, holder: number, row: number): SideRow {
	const { format } = records;
	const run = format.sideRun;
	const outside = (): Error => new Error(`a cell names row ${row}, which no row of its holder's run starts`);
	const side = sideUnderRows(records, records.words(holder, 2)[wordOf(holder, format) + 1]!);
	if (side === 0) throw outside();
	const start = wordOf(side, format);
	const words = records.words(side, 1);
	const word = (n: number): number => {
		const value = words[start + n];
		if (value === undefined) throw outside();
		return value;
	};
	const mask = word(0);
	let offset = 1;
	for (const field of run.fixed) {
		if (field.bit === format.sideAt.bit && row === 1) {
			if ((mask & field.bit) === 0) throw outside();
			return { kind: word(offset), span: { start: word(offset + 1), end: word(offset + 2) } };
		}
		if ((mask & field.bit) !== 0) offset += field.words;
	}
	if ((mask & run.slots.bit) !== 0) offset += 1 + word(offset) * run.slots.words;
	if ((mask & run.parent) !== 0) offset += 1;
	if ((mask & run.node) !== 0) offset += (word(offset) & run.aliased) !== 0 && (word(offset) & run.record) === 0 ? 2 : 1;
	if ((mask & run.depth) !== 0) offset += 1;
	if ((mask & run.run) === 0 || row < 2 || row - 2 + run.rowWords > word(offset)) throw outside();
	const entry = offset + 1 + row - 2;
	const facts = word(entry);
	if ((facts & run.record) !== 0) throw outside();
	const kind = (facts & run.aliased) !== 0 ? word(entry + run.rowWords) : facts & run.kindMask;
	const span = { start: word(entry + 1), end: word(entry + 2) };
	if (span.start > span.end) throw new Error(`a cell names row ${row}, which spans ${span.start} to ${span.end}, ending before it starts`);
	return { kind, span };
}

/**
 * The parsed cell of a slot of `forms` whose words start at `at` in `words`, of the parsed record at `holder` in `records`, as the native hydration writes it: a child's kind from its record's header, a leaf's kind and span and a `MISSING` unit's kind from the row it names (`cellRow`).
 *
 * @throws When the cell holds a form its slot does not, a row its holder's run does not start, a word no parsed writer writes, or runs past `words`.
 */
export function decodeParsedCell(records: RecordWords, holder: number, words: ArrayLike<number>, at: number, forms: number): RecordCell {
	const { format } = records;
	const first = cellWord(words, at, 0);
	switch (first & 3) {
		case format.tag.leaf: {
			heldForm(format.forms.node, forms, at);
			oneWord(words, at, forms, format);
			const row = cellRowOf(first, at);
			return { form: 'parsedLeaf', ...cellRow(records, holder, row), row };
		}
		case format.tag.missing: {
			heldForm(format.forms.unit, forms, at);
			oneWord(words, at, forms, format);
			const row = cellRowOf(first, at);
			return { form: 'unit', kind: cellRow(records, holder, row).kind, row };
		}
		case format.tag.text: {
			heldForm(format.forms.text, forms, at);
			const start = cellWord(words, at, 1);
			const end = start + (first >>> 2);
			if (end > 0xffffffff) throw new Error(`word ${at} holds a captured string past the end of a source`);
			return { form: 'parsedText', span: { start, end } };
		}
		default: {
			oneWord(words, at, forms, format);
			if (first === 0) {
				if ((forms & format.forms.blank) !== 0) throw new Error(`word ${at} holds absent in a slot that admits a blank arm`);
				return { form: 'absent' };
			}
			const address = first >>> 2;
			if (chunkOf(address, format) === 0) {
				const unit = builtUnitCell(address, format);
				heldForm(unit.kind === BLANK_KIND_ID ? format.forms.blank : format.forms.unit, forms, at);
				return unit;
			}
			heldForm(format.forms.node, forms, at);
			const kind = headerKind(records.words(address, 1)[wordOf(address, format)]!, format);
			if (kind === BLANK_KIND_ID || kind === ERROR_KIND_ID) throw new Error(`word ${at} names record ${address} of kind ${kind}, which no parsed cell holds`);
			return { form: 'child', kind, at: address, changed: { leading: false, trailing: false } };
		}
	}
}

export function packedSite(site: CellSite | undefined, format: NodeIdFormat): number {
	if (site === undefined) return 0;
	const [word, item] = site;
	const wordMask = (1 << format.wordBits) - 1;
	if (word === 0 || (word & wordMask) !== word) throw new Error(`a site names word ${word}, where a record in arena storage holds a cell only at a whole word from 1 to ${wordMask}`);
	if ((item & ((1 << format.itemBits) - 1)) !== item) throw new Error(Number.isInteger(item) && item > 0 ? leafItemPastNames(item, format) : `a site names item ${item}, which is no whole number`);
	return (item << format.wordBits) | word;
}

export function unpackedSite(site: number, format: NodeIdFormat): readonly [word: number, item: number] {
	return [site & ((1 << format.wordBits) - 1), site >>> format.wordBits];
}

export function decodeLinkedLeaf(records: RecordWords, at: number, kind: number, changed: { readonly leading: boolean; readonly trailing: boolean }): RecordCell {
	const { format } = records;
	const start = wordOf(at, format);
	const link = records.words(at, format.linkWords);
	const holder = link[start + 1]!;
	if (holder === 0) throw new Error(`the link record at ${at} names no holder`);
	const packed = link[start + 2]!;
	if (packed !== 0) {
		const { holderBits, itemBits, wordBits } = format.nodeId;
		if (holder >>> holderBits !== 0) throw new Error(`the link record at ${at} names ${holder}, a holder past what a node's id holds`);
		if ((packed & ((1 << wordBits) - 1)) === 0) throw new Error(`the link record at ${at} names a site at word 0, its holder's header`);
		if (packed >>> (wordBits + itemBits) !== 0) throw new Error(`the link record at ${at} names item ${packed >>> wordBits}, an item past what a node's id holds`);
	}
	const site = packed === 0 ? undefined : unpackedSite(packed, format.nodeId);
	const span = { start: link[start + 3]!, end: link[start + 4]! };
	if (span.start > span.end) throw new Error(`the link record at ${at} spans ${span.start} to ${span.end}, ending before it starts`);
	return { form: 'linkedLeaf', kind, at, holder, site, span, changed };
}

/**
 * The list a list slot's one word names in `records`: its run's first item and the items in it. A run opens with its length; 0 is the empty list.
 *
 * @throws When the word marks changed edges, or names a run of no items.
 */
export function decodeListCell(records: RecordWords, word: number): RecordListCell {
	if (word === 0) return { run: 0, len: 0 };
	if ((word & 3) !== 0) throw new Error(`a list cell ${word} marks changed edges`);
	const at = word >>> 2;
	const len = records.words(at, 1)[wordOf(at, records.format)]!;
	if (len === 0) throw new Error('a list cell names a run of no items');
	return { run: at + 1, len };
}

/** The row the side record at `at` in `words` stamps, `undefined` when it holds none. */
export function decodeSideRow(words: ArrayLike<number>, at: number, format: CellFormat): SideRow | undefined {
	const mask = words[at];
	if (mask === undefined) throw new Error(`no side record at word ${at}`);
	if ((mask & format.sideAt.bit) === 0) return undefined;
	const word = (n: number): number => {
		const value = words[at + n];
		if (value === undefined) throw new Error(`a side record's row ends at word ${at + n}`);
		return value;
	};
	return { kind: word(1), span: { start: word(2), end: word(3) } };
}

/** The gap kind ids the record header `header` keeps at the head of `side`, by its layout codes up to the first empty one: none for an inner side. */
export function headerGapKinds(header: number, format: CellFormat, side: 'leading' | 'trailing' | 'inner'): number[] {
	if (side === 'inner') return [];
	const { codeBits, leadingCodes, trailingCodes, gapKinds, none } = format.layout;
	const [first, count] = side === 'leading' ? [0, leadingCodes] : [leadingCodes, trailingCodes];
	const codes = header >>> (format.kindBits + format.flagBits);
	const kinds: number[] = [];
	for (let n = first; n < first + count; n++) {
		const code = (codes >>> (n * codeBits)) & ((1 << codeBits) - 1);
		if (code === 0) break;
		const kind = gapKinds[code];
		if (kind === undefined || kind === none) throw new Error(`a record header's layout code ${code} names no gap kind of the grammar`);
		kinds.push(kind);
	}
	return kinds;
}

/** The rows a side record of rows holds, each a list cell: the side record it was written over, its record's own sides' rows, and its sites' rows by key, in key order. */
export interface SideRows {
	readonly next: number;
	readonly leading: number | undefined;
	readonly trailing: number | undefined;
	readonly inner: number | undefined;
	readonly sites: readonly (readonly [key: number, cell: number])[];
}

/** The rows the side record at `side` holds, `undefined` for none or a side record that holds no rows. */
export function decodeSideRows(records: RecordWords, side: number): SideRows | undefined {
	if (side === 0) return undefined;
	const rows = records.format.sideRows;
	const start = wordOf(side, records.format);
	const mask = records.words(side, 1)[start]!;
	if ((mask & (rows.next | rows.leading | rows.trailing | rows.inner | rows.sites)) === 0) return undefined;
	const fields = [rows.next, rows.leading, rows.trailing, rows.inner].filter((bit) => (mask & bit) !== 0).length;
	const head = records.words(side, 1 + fields + ((mask & rows.sites) === 0 ? 0 : 1));
	let at = start + 1;
	const field = (bit: number): number | undefined => ((mask & bit) === 0 ? undefined : head[at++]!);
	const next = field(rows.next) ?? 0;
	const leading = field(rows.leading);
	const trailing = field(rows.trailing);
	const inner = field(rows.inner);
	const count = field(rows.sites) ?? 0;
	const table = count === 0 ? head : records.words(side, at - start + count * rows.siteWords);
	const sites = Array.from({ length: count }, (_, n) => [table[at + n * rows.siteWords]!, table[at + n * rows.siteWords + 1]!] as const);
	return { next, leading, trailing, inner, sites };
}

/** The key of `side` of the unit or leaf at item `item` of the slot whose stamped word is `word`, as native's `RowFields::site_key` makes it; `undefined` for an inner side, which a site has none of. */
export function siteKey(word: number, item: number, side: 'leading' | 'trailing' | 'inner', format: CellFormat): number | undefined {
	if (side === 'inner') return undefined;
	return (((word << format.nodeId.itemBits) | item) << format.sideRows.siteSideBits) | format.sideCodes[side];
}

/** The slot word, the item and the side a site's key holds (`siteKey`). */
export function siteOfKey(key: number, format: CellFormat): { readonly word: number; readonly item: number; readonly side: 'leading' | 'trailing' } {
	const site = key >>> format.sideRows.siteSideBits;
	const side = key & ((1 << format.sideRows.siteSideBits) - 1);
	return { word: site >>> format.nodeId.itemBits, item: site & ((1 << format.nodeId.itemBits) - 1), side: side === format.sideCodes.trailing ? 'trailing' : 'leading' };
}

export function sideUnderRows(records: RecordWords, side: number): number {
	return decodeSideRows(records, side)?.next ?? side;
}

export function decodeSideDelimiter(words: ArrayLike<number>, at: number, format: CellFormat): number | undefined {
	return sideListSetting(words, at, format, format.sideDelimiter, 'delimiters setting');
}

export function decodeSideSeparatorKind(words: ArrayLike<number>, at: number, format: CellFormat): number | undefined {
	return sideListSetting(words, at, format, format.sideSeparatorKind, 'chosen separator');
}

export function sideListSettingOffset(mask: number, format: CellFormat, bit: number): number {
	const before = sideFieldOffset(mask, format, format.sideDelimiter);
	return bit === format.sideDelimiter || (mask & format.sideDelimiter) === 0 ? before : before + 1;
}

function sideFieldOffset(mask: number, format: CellFormat, bit: number): number {
	let offset = 1;
	for (const field of format.sideBeforeDelimiter) {
		if (field.bit === bit) break;
		if ((mask & field.bit) !== 0) offset += field.words;
	}
	return offset;
}

export function decodeSideSource(words: ArrayLike<number>, at: number, format: CellFormat): number | undefined {
	return sideAddress(words, at, format, format.sideSource, 'source');
}

export function decodeSideRead(words: ArrayLike<number>, at: number, format: CellFormat): number | undefined {
	return sideAddress(words, at, format, format.sideRead, 'read');
}

function sideAddress(words: ArrayLike<number>, at: number, format: CellFormat, field: SideField, what: string): number | undefined {
	const mask = words[at];
	if (mask === undefined) throw new Error(`no side record at word ${at}`);
	if ((mask & field.bit) === 0) return undefined;
	const offset = sideFieldOffset(mask, format, field.bit);
	const address = words[at + offset];
	if (address === undefined) throw new Error(`a side record's ${what} ends at word ${at + offset}`);
	return address;
}

function sideListSetting(words: ArrayLike<number>, at: number, format: CellFormat, bit: number, what: string): number | undefined {
	const mask = words[at];
	if (mask === undefined) throw new Error(`no side record at word ${at}`);
	if ((mask & bit) === 0) return undefined;
	const offset = sideListSettingOffset(mask, format, bit);
	const setting = words[at + offset];
	if (setting === undefined) throw new Error(`a side record's ${what} ends at word ${at + offset}`);
	return setting;
}
