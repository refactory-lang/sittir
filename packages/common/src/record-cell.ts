import type { ByteSpan } from '@sittir/types';
import type { ReplacedRow } from './base-slice.ts';
import { BLANK_KIND_ID } from './blank-arm.ts';
import { ERROR_KIND_ID } from './error-kind.ts';
import type { RecordWords } from './read.ts';
import { decodeTextRef, textRefWords, writeTextRef } from './text-ref.ts';

export type CellSite = readonly [word: number, item: number];

/** The record codec's constants as an addon built with the `arena` feature exports them. */
export interface RecordCodecConstants {
	readonly RECORD_CODEC_VERSION: number;
	readonly CELL_BLANK_UNIT: number;
	readonly TEXT_REF_LENGTH_BITS: number;
	readonly TEXT_REF_WHOLE: number;
	readonly TEXT_REF_EXTENDED: number;
	readonly KIND_BITS: number;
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
	readonly RECORD_HEADER_WORDS: number;
	readonly COUNT_OWNED: number;
	readonly COUNT_SATURATED: number;
	readonly HELD_RECORD: number;
	readonly HELD_RUN: number;
	readonly HELD_SIDE: number;
	readonly HELD_TEXT: number;
	readonly HELD_REPLACED: number;
	readonly HELD_TABLE: number;
	readonly HELD_DROPPED: number;
	readonly ARENA_CHUNK_SHIFT: number;
	readonly ARENA_FIRST_CHUNK_WORDS: number;
	readonly ARENA_LONG_RUN_WORDS: number;
	readonly SIDE_FIELD_AT: number;
	readonly SIDE_FIELD_EDGES: number;
	readonly SIDE_WORDS_EDGES: number;
	readonly SIDE_FIELD_SPAN: number;
	readonly SIDE_WORDS_SPAN: number;
	readonly SIDE_FIELD_SOURCE: number;
	readonly SIDE_WORDS_SOURCE: number;
	readonly SIDE_FIELD_READ: number;
	readonly SIDE_WORDS_READ: number;
	readonly SIDE_FIELD_CHANGED_LEADING: number;
	readonly SIDE_FIELD_CHANGED_TRAILING: number;
	readonly SIDE_FIELD_DELIMITER: number;
	readonly SIDE_FIELD_SEPARATOR_KIND: number;
	readonly SIDE_FIELD_TRAILING_CHOICE: number;
	readonly SIDE_FIELD_TRAILING_CHOICE_VALUE: number;
	readonly SIDE_FIELD_OPAQUE_TOKEN: number;
	readonly SIDE_FIELD_KEEPS_TEXT: number;
	readonly SIDE_FIELD_TABLE: number;
	readonly TABLE_WORDS: number;
	readonly TABLE_ROW_WORDS: number;
	readonly TABLE_ROW_PART_BITS: number;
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
	readonly SIDE_SLOT_ENTRY_SEPARATOR: number;
	readonly SIDE_FIELD_PARENT: number;
	readonly SIDE_FIELD_NODE: number;
	readonly SIDE_FIELD_DEPTH: number;
	readonly SIDE_FIELD_RUN: number;
	readonly SIDE_FIELD_AT_SITE: number;
	readonly SIDE_WORDS_AT_SITE: number;
	readonly SIDE_FIELD_SPANS_AND_POSITIONS: number;
	readonly SIDE_FIELD_POSITIONS: number;
	readonly SIDE_WORDS_POSITION: number;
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

/** The side record field holding a parsed record's span, a `TextRef` whose head gives its words: its mask bit. */
export interface SideSpanField {
	readonly bit: number;
	readonly span: true;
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

export interface SideRunFormat {
	readonly fixed: readonly (SideField | SideSpanField)[];
	readonly slots: SideField & { readonly separator: number };
	readonly parent: number;
	readonly node: number;
	readonly depth: number;
	readonly run: number;
	readonly atSite: SideField;
	readonly aliased: number;
	readonly record: number;
}

export interface TextRefFormat {
	readonly lengthBits: number;
	readonly whole: number;
	readonly extended: number;
}

/** The address packing and side record layout a record's words are read with. */
export interface CellFormat {
	/** The chunk-0 offset a built blank arm's cell names: apart from word 0, an unset slot, and from every unit's kind. */
	readonly blankUnit: number;
	readonly textRef: TextRefFormat;
	/** The bits a kind field takes, packed with its word's neighbours, in either arena. */
	readonly kindBits: number;
	/** The bits a record header's flags take above its kind field. */
	readonly flagBits: number;
	readonly released: number;
	readonly layout: HeaderLayoutFormat;
	readonly headerWords: number;
	readonly countOwned: number;
	readonly countSaturated: number;
	readonly held: { readonly record: number; readonly run: number; readonly side: number; readonly text: number; readonly replaced: number; readonly table: number; readonly dropped: number };
	readonly chunkShift: number;
	readonly firstChunkWords: number;
	readonly longRunWords: number;
	/** The side record's `at`, its first field: a parsed node's coordinate kind and its byte span. */
	readonly sideAt: number;
	readonly sideOpaqueToken: number;
	readonly sideKeepsText: number;
	readonly sideTable: number;
	/** A replacement table: the words of its entry, of one of its rows, and the bits a row's key gives its part (`tableRowWords`). */
	readonly table: { readonly words: number; readonly rowWords: number; readonly partBits: number };
	/** The fields a side record holds before a list's delimiters setting, in its order. */
	readonly sideBeforeDelimiter: readonly (SideField | SideSpanField)[];
	readonly sideDelimiter: number;
	readonly sideSource: SideField;
	readonly sideRead: SideField;
	readonly sideReplaced: { readonly bit: number; readonly entryWords: number; readonly sideBits: number; readonly slot: number; readonly siteShift: number };
	readonly sourceEntry: { readonly headBytes: number };
	readonly sideChanged: { readonly leading: number; readonly trailing: number };
	/** The mask bit of a list's chosen separator, the one word after its delimiters setting. */
	readonly sideSeparatorKind: number;
	/** The mask bits of a list's own trailing choice, which take no words: whether it holds one, and whether that is for a separator. */
	readonly sideTrailingChoice: { readonly bit: number; readonly value: number };
	readonly sideFlanks: { readonly bit: number };
	readonly sideRows: SideRowFields;
	readonly sideCodes: SideCodes;
	readonly sideRun: SideRunFormat;
	/** A read's positions: the field of its own side record that names the side record holding them, their mask bit there, and the words of one, an address and the bytes it starts and ends at. */
	readonly sidePositions: { readonly heldIn: SideField; readonly bit: number; readonly words: number };
	readonly nodeId: NodeIdFormat;
}

/** A parsed record's span, as its side record holds it: the pool entry of its read's source, and its bytes there. */
export interface SideSpan {
	readonly entry: number;
	readonly span: ByteSpan;
}

/** A side record's span, with whether it is the text its record keeps in place of one (`BuiltSide.text`). */
export interface HeldSpan extends SideSpan {
	readonly opaqueToken: boolean;
	readonly kept: boolean;
}

/** One slot's cell, decoded, a read's or a builder's: a leaf and captured text name their TextRef's address. */
export type RecordCell =
	| { readonly form: 'absent' }
	| {
			readonly form: 'leaf';
			readonly kind: number;
			readonly text: number;
			readonly changed: { readonly leading: boolean; readonly trailing: boolean };
	  }
	| { readonly form: 'text'; readonly text: number }
	| {
			readonly form: 'child';
			readonly kind: number;
			readonly at: number;
			readonly changed: { readonly leading: boolean; readonly trailing: boolean };
	  }
	| { readonly form: 'unit'; readonly kind: number };

/** A list slot's cell: the address of its run's first item and the items in it. */
export interface RecordListCell {
	readonly run: number;
	readonly len: number;
}

const RECORD_CODEC_VERSION = 11;

const CODEC_KEYS = [
	'RECORD_CODEC_VERSION',
	'CELL_BLANK_UNIT',
	'TEXT_REF_LENGTH_BITS',
	'TEXT_REF_WHOLE',
	'TEXT_REF_EXTENDED',
	'KIND_BITS',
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
	'RECORD_HEADER_WORDS',
	'COUNT_OWNED',
	'COUNT_SATURATED',
	'HELD_RECORD',
	'HELD_RUN',
	'HELD_SIDE',
	'HELD_TEXT',
	'HELD_REPLACED',
	'HELD_TABLE',
	'HELD_DROPPED',
	'ARENA_CHUNK_SHIFT',
	'ARENA_FIRST_CHUNK_WORDS',
	'ARENA_LONG_RUN_WORDS',
	'SIDE_FIELD_AT',
	'SIDE_FIELD_EDGES',
	'SIDE_WORDS_EDGES',
	'SIDE_FIELD_SPAN',
	'SIDE_WORDS_SPAN',
	'SIDE_FIELD_SOURCE',
	'SIDE_WORDS_SOURCE',
	'SIDE_FIELD_READ',
	'SIDE_WORDS_READ',
	'SIDE_FIELD_CHANGED_LEADING',
	'SIDE_FIELD_CHANGED_TRAILING',
	'SIDE_FIELD_DELIMITER',
	'SIDE_FIELD_SEPARATOR_KIND',
	'SIDE_FIELD_TRAILING_CHOICE',
	'SIDE_FIELD_TRAILING_CHOICE_VALUE',
	'SIDE_FIELD_OPAQUE_TOKEN',
	'SIDE_FIELD_KEEPS_TEXT',
	'SIDE_FIELD_TABLE',
	'TABLE_WORDS',
	'TABLE_ROW_WORDS',
	'TABLE_ROW_PART_BITS',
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
	'SIDE_SLOT_ENTRY_SEPARATOR',
	'SIDE_FIELD_PARENT',
	'SIDE_FIELD_NODE',
	'SIDE_FIELD_DEPTH',
	'SIDE_FIELD_RUN',
	'SIDE_FIELD_AT_SITE',
	'SIDE_WORDS_AT_SITE',
	'SIDE_FIELD_SPANS_AND_POSITIONS',
	'SIDE_FIELD_POSITIONS',
	'SIDE_WORDS_POSITION',
	'NODE_ALIASED',
	'NODE_RECORD',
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
	const missing = CODEC_KEYS.filter((key) => typeof exported[key] !== 'number');
	if (missing.length === CODEC_KEYS.length) return undefined;
	const version = exported.RECORD_CODEC_VERSION;
	if (version !== RECORD_CODEC_VERSION)
		throw new Error(`the native addon keeps arena records in version ${version ?? 'none'}, and this package reads version ${RECORD_CODEC_VERSION}: build or install both from one version`);
	if (missing.length > 0) throw new Error(`the native addon exports no ${missing.join(', ')}, which reading arena records needs`);
	const codec = exported as RecordCodecConstants;
	const sideBeforeDelimiter: (SideField | SideSpanField)[] = [
		{ bit: codec.SIDE_FIELD_REPLACED, words: 1 },
		{ bit: codec.SIDE_FIELD_AT, span: true },
		{ bit: codec.SIDE_FIELD_EDGES, words: codec.SIDE_WORDS_EDGES },
		{ bit: codec.SIDE_FIELD_SPAN, words: codec.SIDE_WORDS_SPAN },
		{ bit: codec.SIDE_FIELD_TABLE, words: 1 },
		{ bit: codec.SIDE_FIELD_SOURCE, words: codec.SIDE_WORDS_SOURCE },
		{ bit: codec.SIDE_FIELD_READ, words: codec.SIDE_WORDS_READ }
	];
	return {
		blankUnit: codec.CELL_BLANK_UNIT,
		textRef: { lengthBits: codec.TEXT_REF_LENGTH_BITS, whole: codec.TEXT_REF_WHOLE, extended: codec.TEXT_REF_EXTENDED },
		kindBits: codec.KIND_BITS,
		flagBits: codec.RECORD_FLAG_BITS,
		released: codec.RECORD_RELEASED,
		layout: {
			codeBits: codec.LAYOUT_CODE_BITS,
			leadingCodes: codec.LAYOUT_LEADING_CODES,
			trailingCodes: codec.LAYOUT_TRAILING_CODES,
			gapKinds: [codec.LAYOUT_GAP_NONE, codec.LAYOUT_GAP_TIGHT, codec.LAYOUT_GAP_SPACE, codec.LAYOUT_GAP_TAB, codec.LAYOUT_GAP_NEWLINE, codec.LAYOUT_GAP_BLANKLINE, codec.LAYOUT_GAP_DOUBLE_BLANKLINE],
			none: codec.LAYOUT_GAP_NONE
		},
		headerWords: codec.RECORD_HEADER_WORDS,
		countOwned: codec.COUNT_OWNED,
		countSaturated: codec.COUNT_SATURATED,
		held: { record: codec.HELD_RECORD, run: codec.HELD_RUN, side: codec.HELD_SIDE, text: codec.HELD_TEXT, replaced: codec.HELD_REPLACED, table: codec.HELD_TABLE, dropped: codec.HELD_DROPPED },
		chunkShift: codec.ARENA_CHUNK_SHIFT,
		firstChunkWords: codec.ARENA_FIRST_CHUNK_WORDS,
		longRunWords: codec.ARENA_LONG_RUN_WORDS,
		sideAt: codec.SIDE_FIELD_AT,
		sideOpaqueToken: codec.SIDE_FIELD_OPAQUE_TOKEN,
		sideKeepsText: codec.SIDE_FIELD_KEEPS_TEXT,
		sideTable: codec.SIDE_FIELD_TABLE,
		table: { words: codec.TABLE_WORDS, rowWords: codec.TABLE_ROW_WORDS, partBits: codec.TABLE_ROW_PART_BITS },
		sideBeforeDelimiter,
		sideDelimiter: codec.SIDE_FIELD_DELIMITER,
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
		sideTrailingChoice: { bit: codec.SIDE_FIELD_TRAILING_CHOICE, value: codec.SIDE_FIELD_TRAILING_CHOICE_VALUE },
		sideFlanks: { bit: codec.SIDE_FIELD_FLANKS },
		sideRows: { next: codec.SIDE_FIELD_NEXT, leading: codec.SIDE_FIELD_LEADING, trailing: codec.SIDE_FIELD_TRAILING, inner: codec.SIDE_FIELD_INNER, sites: codec.SIDE_FIELD_SITES, siteWords: codec.SIDE_WORDS_SITE, siteSideBits: codec.SIDE_SITE_SIDE_BITS },
		sideCodes: { leading: codec.SIDE_LEADING, trailing: codec.SIDE_TRAILING, inner: codec.SIDE_INNER },
		sideRun: {
			fixed: [...sideBeforeDelimiter, { bit: codec.SIDE_FIELD_DELIMITER, words: 1 }, { bit: codec.SIDE_FIELD_SEPARATOR_KIND, words: 1 }, { bit: codec.SIDE_FIELD_FLANKS, words: 1 }],
			slots: { bit: codec.SIDE_FIELD_SLOTS, words: codec.SIDE_WORDS_SLOT_ENTRY, separator: codec.SIDE_SLOT_ENTRY_SEPARATOR },
			parent: codec.SIDE_FIELD_PARENT,
			node: codec.SIDE_FIELD_NODE,
			depth: codec.SIDE_FIELD_DEPTH,
			run: codec.SIDE_FIELD_RUN,
			atSite: { bit: codec.SIDE_FIELD_AT_SITE, words: codec.SIDE_WORDS_AT_SITE },
			aliased: codec.NODE_ALIASED,
			record: codec.NODE_RECORD
		},
		sidePositions: { heldIn: { bit: codec.SIDE_FIELD_SPANS_AND_POSITIONS, words: 1 }, bit: codec.SIDE_FIELD_POSITIONS, words: codec.SIDE_WORDS_POSITION },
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

export function wordMaskOf(format: Pick<CellFormat, 'chunkShift'>): number {
	return (1 << format.chunkShift) - 1;
}

/** The word within its chunk a packed address names. */
export function wordOf(address: number, format: Pick<CellFormat, 'chunkShift'>): number {
	return address & wordMaskOf(format);
}

/** The address of `word` in `chunk`, packed as a cell holds it. */
export function addressOf(chunk: number, word: number, format: CellFormat): number {
	return ((chunk << format.chunkShift) | word) >>> 0;
}

export function builtUnitCell(address: number, format: CellFormat): Extract<RecordCell, { readonly form: 'unit' }> {
	const kind = wordOf(address, format);
	return { form: 'unit', kind: kind === format.blankUnit ? BLANK_KIND_ID : kind };
}

/**
 * The cell `word` names in `records`, a read's record's or a builder's: absent for 0; a unit for an address in chunk 0, the blank arm at the reserved offset; in a TextRef chunk, a leaf of its TextRef's kind, or captured text for the blank kind; in a word chunk, a record.
 *
 * @throws For a word no writer writes: a unit or captured text marking changed edges, a record of the blank kind or whose header holds flags, and a cell naming a pool entry or no chunk.
 */
export function decodeCell(records: RecordWords, word: number): RecordCell {
	if (word === 0) return { form: 'absent' };
	const { format } = records;
	const edges = word & 3;
	const changed = { leading: (edges & 1) !== 0, trailing: (edges & 2) !== 0 };
	const at = word >>> 2;
	if (chunkOf(at, format) === 0) {
		if (edges !== 0) throw new Error(`a unit cell ${word} marks changed edges`);
		return builtUnitCell(at, format);
	}
	const refs = records.textRefs(at);
	if (refs !== undefined) {
		const { kind } = decodeTextRef(refs, wordOf(at, format), format);
		if (kind !== BLANK_KIND_ID) return { form: 'leaf', kind, text: at, changed };
		if (edges !== 0) throw new Error(`a captured text cell ${word} marks changed edges`);
		return { form: 'text', text: at };
	}
	const header = records.words(at, 1)[wordOf(at, format)];
	if (header === undefined) throw new Error(`a cell ${word} names no record a writer wrote`);
	const { kind, flags } = headerOf(header, format);
	if (kind === BLANK_KIND_ID) throw new Error(`a cell ${word} names a record of the blank kind, which no writer writes`);
	if (flags !== 0) throw new Error(`a record header holds flags ${flags}, which no writer writes`);
	return { form: 'child', kind, at, changed };
}

/** The site of the cell that names its record's own node, as the side record at `at` in `words` holds it, read past the fields before it; `undefined` when no cell names it. */
export function decodeSideAtSite(words: ArrayLike<number>, at: number, format: CellFormat): CellSite | undefined {
	const run = format.sideRun;
	const word = (n: number): number => {
		const value = words[at + n];
		if (value === undefined) throw new Error(`a side record's fields end at word ${at + n}`);
		return value;
	};
	const mask = word(0);
	if ((mask & run.atSite.bit) === 0) return undefined;
	let offset = 1;
	for (const field of run.fixed) if ((mask & field.bit) !== 0) offset += sideFieldWords(field, words, at + offset, format);
	if ((mask & run.slots.bit) !== 0) offset += 1 + word(offset) * run.slots.words;
	if ((mask & run.parent) !== 0) offset += 1;
	if ((mask & run.node) !== 0) offset += (word(offset) & run.aliased) !== 0 && (word(offset) & run.record) === 0 ? 2 : 1;
	if ((mask & run.depth) !== 0) offset += 1;
	if ((mask & run.run) !== 0) offset += 1 + word(offset);
	return unpackedSite(word(offset), format.nodeId);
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

/** The span the side record at `at` in `words` holds, `undefined` when it holds none. */
export function decodeSideSpan(words: ArrayLike<number>, at: number, format: CellFormat): HeldSpan | undefined {
	const mask = words[at];
	if (mask === undefined) throw new Error(`no side record at word ${at}`);
	if ((mask & format.sideAt) === 0) return undefined;
	const { entry, offset, length } = decodeTextRef(words, at + sideFieldOffset(words, at, mask, format, format.sideAt), format);
	if (length === undefined) throw new Error(`the side record at word ${at} spans a whole string, not a slice of its read's source`);
	return { entry, span: { start: offset, end: offset + length }, kept: (mask & format.sideKeepsText) !== 0, opaqueToken: (mask & format.sideOpaqueToken) !== 0 };
}

function sideCodesIn({ kindBits, flagBits, layout: { codeBits, leadingCodes, trailingCodes } }: CellFormat, side: 'leading' | 'trailing' | 'inner'): readonly [bit: number, count: number] {
	const bit = kindBits + flagBits;
	return side === 'leading' ? [bit, leadingCodes] : [bit + leadingCodes * codeBits, side === 'trailing' ? trailingCodes : 0];
}

export function headerSideBits(format: CellFormat, side: 'leading' | 'trailing' | 'inner'): number {
	const [bit, count] = sideCodesIn(format, side);
	return ((2 ** (count * format.layout.codeBits) - 1) * 2 ** bit) >>> 0;
}

export function headerGapCodes(kinds: readonly (number | undefined)[], format: CellFormat, side: 'leading' | 'trailing' | 'inner'): number | undefined {
	const [bit, count] = sideCodesIn(format, side);
	if (kinds.length === 0 || kinds.length > count) return undefined;
	const { codeBits, gapKinds } = format.layout;
	let codes = 0;
	for (let n = 0; n < kinds.length; n++) {
		const code = kinds[n] === undefined ? 0 : gapKinds.indexOf(kinds[n]!);
		if (code <= 0) return undefined;
		codes |= code << (bit + n * codeBits);
	}
	return codes >>> 0;
}

/** The gap kind ids the record header `header` keeps as the whole of `side`, by its layout codes up to the first empty one: none for an inner side. */
export function headerGapKinds(header: number, format: CellFormat, side: 'leading' | 'trailing' | 'inner'): number[] {
	const { codeBits, gapKinds, none } = format.layout;
	const [bit, count] = sideCodesIn(format, side);
	const kinds: number[] = [];
	for (let n = 0; n < count; n++) {
		const code = (header >>> (bit + n * codeBits)) & ((1 << codeBits) - 1);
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
	const head = sideRowsHead(records, side);
	return head === undefined ? undefined : sideRowsOf(head, records.format);
}

export function sideRowsOf(head: SideRowsHead, { sideRows: { siteWords } }: Pick<CellFormat, 'sideRows'>): SideRows {
	const { table, at } = head;
	const sites = Array.from({ length: head.count }, (_, n) => [table[at + n * siteWords]!, table[at + n * siteWords + 1]!] as const);
	return { next: head.next, leading: head.leading, trailing: head.trailing, inner: head.inner, sites };
}

/** The row the side record at `side` holds for the site whose key is `key` (`siteKey`), found by key among its sites, which it keeps in key order; `undefined` for none. */
export function sideSiteRow(records: RecordWords, side: number, key: number): number | undefined {
	const head = sideRowsHead(records, side);
	return head === undefined ? undefined : siteRowIn(head, key, records.format);
}

export function siteRowIn(head: SideRowsHead, key: number, format: Pick<CellFormat, 'sideRows'>): number | undefined {
	const at = siteIndexIn(head, key, format);
	return at < 0 ? undefined : head.table[head.at + at * format.sideRows.siteWords + 1];
}

export function siteIndexIn(head: SideRowsHead, key: number, format: Pick<CellFormat, 'sideRows'>, near = -1): number {
	const { siteWords } = format.sideRows;
	const { table, at, count } = head;
	if (near >= 0 && near < count) {
		if (table[at + near * siteWords] === key) return near;
		if (near > 0 && table[at + (near - 1) * siteWords] === key) return near - 1;
		if (near + 1 < count && table[at + (near + 1) * siteWords] === key) return near + 1;
	}
	let low = 0;
	let high = count;
	while (low < high) {
		const middle = (low + high) >>> 1;
		if (table[at + middle * siteWords]! < key) low = middle + 1;
		else high = middle;
	}
	return low < count && table[at + low * siteWords] === key ? low : -1;
}

export type SideRowsHead = Omit<SideRows, 'sites'> & { readonly count: number; readonly table: ArrayLike<number>; readonly at: number };

/** The fields of the side record of rows at `side` before its sites, and its `count` sites from word `at` of `table`; `undefined` for none or a side record that holds no rows. */
export function sideRowsHead(records: RecordWords, side: number): SideRowsHead | undefined {
	if (side === 0) return undefined;
	const start = wordOf(side, records.format);
	return sideRowsIn(records, side, start, records.words(side, 1)[start]!);
}

export function rowFieldWords(mask: number, { next, leading, trailing, inner }: CellFormat['sideRows']): number {
	return ((mask & next) === 0 ? 0 : 1) + ((mask & leading) === 0 ? 0 : 1) + ((mask & trailing) === 0 ? 0 : 1) + ((mask & inner) === 0 ? 0 : 1);
}

export function sideRowsIn(records: { readonly format: Pick<CellFormat, 'sideRows'>; words(address: number, length: number): ArrayLike<number> }, side: number, start: number, mask: number): SideRowsHead | undefined {
	const rows = records.format.sideRows;
	if ((mask & (rows.next | rows.leading | rows.trailing | rows.inner | rows.sites)) === 0) return undefined;
	const fields = rowFieldWords(mask, rows);
	const head = records.words(side, 1 + fields + ((mask & rows.sites) === 0 ? 0 : 1));
	let at = start + 1;
	const field = (bit: number): number | undefined => ((mask & bit) === 0 ? undefined : head[at++]!);
	const next = field(rows.next) ?? 0;
	const leading = field(rows.leading);
	const trailing = field(rows.trailing);
	const inner = field(rows.inner);
	const count = field(rows.sites) ?? 0;
	const table = count === 0 ? head : records.words(side, at - start + count * rows.siteWords);
	return { next, leading, trailing, inner, count, table, at };
}

/** The key of `side` of the unit or leaf at item `item` of the slot whose stamped word is `word`, as native's `RowFields::site_key` makes it; `undefined` for an inner side, which a site has none of. */
export function siteKey(word: number, item: number, side: 'leading' | 'trailing' | 'inner', format: CellFormat): number | undefined {
	if (side === 'inner') return undefined;
	return (((word << format.nodeId.itemBits) | item) << format.sideRows.siteSideBits) | format.sideCodes[side];
}

export interface BuiltSide {
	readonly delimiter: number | undefined;
	readonly separator: number | undefined;
	readonly trailingChoice: boolean | undefined;
	readonly flanks: number | undefined;
	readonly slots: readonly number[] | undefined;
	readonly text?: SideSpan | undefined;
	readonly opaqueToken?: boolean;
	readonly base?: BaseSlice | undefined;
}

/** A changed record's base slice, the bytes the record it was changed from had, and the address of the table that holds the ranges of them its edits replaced. */
export interface BaseSlice extends SideSpan {
	readonly table: number;
}

/** The words of the row of the record at `holder` over a range its edits replaced: of the value at the row's word and item, or, at word 0, of the record itself. */
export function tableRowWords(holder: number, { word, item, part, span }: ReplacedRow, format: CellFormat): readonly [holder: number, start: number, end: number, key: number] {
	return [holder, span.start, span.end, ((((word << format.nodeId.itemBits) | item) << format.table.partBits) | part) >>> 0];
}

export function wordsFrom(words: ArrayLike<number>, at: number, length: number): number[] {
	return Array.from({ length }, (_, n) => words[at + n]!);
}

export function decodeBuiltSide(words: ArrayLike<number>, at: number, format: CellFormat): BuiltSide {
	const { fixed, slots } = format.sideRun;
	const mask = words[at];
	if (mask === undefined) throw new Error(`no side record at word ${at}`);
	let delimiter: number | undefined;
	let separator: number | undefined;
	let flanks: number | undefined;
	let table: number | undefined;
	let next = at + 1;
	for (const field of fixed) {
		if ((mask & field.bit) === 0) continue;
		const length = sideFieldWords(field, words, next, format);
		if (field.bit === format.sideDelimiter) delimiter = words[next];
		else if (field.bit === format.sideSeparatorKind) separator = words[next];
		else if (field.bit === format.sideFlanks.bit) flanks = words[next];
		else if (field.bit === format.sideTable) table = words[next];
		next += length;
	}
	const { bit, value } = format.sideTrailingChoice;
	const choice = mask & (bit | value);
	if (choice === value) throw new Error(`the side record at word ${at} holds a trailing choice's value without the choice, which no writer writes`);
	const trailingChoice = choice === 0 ? undefined : choice !== bit;
	const side: BuiltSide = { delimiter, separator, trailingChoice, flanks, slots: (mask & slots.bit) === 0 ? undefined : wordsFrom(words, next, 1 + words[next]! * slots.words) };
	return table === undefined ? side : { ...side, base: { ...decodeSideSpan(words, at, format)!, table } };
}

export function storedSeparatorIn({ slots }: BuiltSide, { sideRun }: CellFormat): number | undefined {
	const { words, separator } = sideRun.slots;
	for (let at = 1; slots !== undefined && at < slots.length; at += words) if (slots[at + separator] !== 0) return slots[at + separator]! - 1;
	return undefined;
}

export function builtSideWords({ delimiter, separator, trailingChoice, flanks, slots, text, opaqueToken, base }: BuiltSide, format: CellFormat): number[] {
	const words = [0];
	const put = (bit: number, field: readonly number[]): void => {
		words[0] = (words[0]! | bit) >>> 0;
		words.push(...field);
	};
	const at = text ?? base;
	if (at !== undefined) {
		const span: number[] = [];
		writeTextRef(span, 0, { kind: BLANK_KIND_ID, entry: at.entry, offset: at.span.start, length: at.span.end - at.span.start }, format);
		put(format.sideAt | (text === undefined ? 0 : format.sideKeepsText) | (opaqueToken === true ? format.sideOpaqueToken : 0), span);
	}
	if (base !== undefined) put(format.sideTable, [base.table]);
	if (delimiter !== undefined) put(format.sideDelimiter, [delimiter]);
	if (separator !== undefined) put(format.sideSeparatorKind, [separator]);
	if (trailingChoice !== undefined) put(trailingChoice ? format.sideTrailingChoice.bit | format.sideTrailingChoice.value : format.sideTrailingChoice.bit, []);
	if (flanks !== undefined) put(format.sideFlanks.bit, [flanks]);
	if (slots !== undefined) put(format.sideRun.slots.bit, slots);
	return words;
}

/** The slot word, the item and the side a site's key holds (`siteKey`). */
export function siteOfKey(key: number, format: CellFormat): { readonly word: number; readonly item: number; readonly side: 'leading' | 'trailing' } {
	const site = key >>> format.sideRows.siteSideBits;
	const side = key & ((1 << format.sideRows.siteSideBits) - 1);
	return { word: site >>> format.nodeId.itemBits, item: site & ((1 << format.nodeId.itemBits) - 1), side: side === format.sideCodes.trailing ? 'trailing' : 'leading' };
}

export function sideUnderRows(records: RecordWords, side: number): number {
	return sideRowsHead(records, side)?.next ?? side;
}

export function decodeSideDelimiter(words: ArrayLike<number>, at: number, format: CellFormat): number | undefined {
	return sideListSetting(words, at, format, format.sideDelimiter, 'delimiters setting');
}

export function decodeSideSeparatorKind(words: ArrayLike<number>, at: number, format: CellFormat): number | undefined {
	return sideListSetting(words, at, format, format.sideSeparatorKind, 'chosen separator');
}

export function sideListSettingOffset(words: ArrayLike<number>, at: number, mask: number, format: CellFormat, bit: number): number {
	const before = sideFieldOffset(words, at, mask, format, format.sideDelimiter);
	return bit === format.sideDelimiter || (mask & format.sideDelimiter) === 0 ? before : before + 1;
}

export function sideFieldOffset(words: ArrayLike<number>, at: number, mask: number, format: CellFormat, bit: number): number {
	let offset = 1;
	for (const field of format.sideBeforeDelimiter) {
		if (field.bit === bit) break;
		if ((mask & field.bit) !== 0) offset += sideFieldWords(field, words, at + offset, format);
	}
	return offset;
}

export function sideFieldWords(field: SideField | SideSpanField, words: ArrayLike<number>, at: number, format: Pick<CellFormat, 'textRef'>): number {
	if (!('span' in field)) return field.words;
	const head = words[at];
	if (head === undefined) throw new Error(`a side record's span ends at word ${at}`);
	return textRefWords(head, format);
}

export function decodeSideSource(words: ArrayLike<number>, at: number, format: CellFormat): number | undefined {
	return sideAddress(words, at, format, format.sideSource, 'source');
}

export function decodeSideRead(words: ArrayLike<number>, at: number, format: CellFormat): number | undefined {
	return sideAddress(words, at, format, format.sideRead, 'read');
}

export function decodePosition(records: RecordWords, read: number, at: number): ByteSpan | undefined {
	const { format } = records;
	const { heldIn, bit, words } = format.sidePositions;
	const holder = sideAddress(records.words(read, 1), wordOf(read, format), format, heldIn, 'positions');
	if (!holder) return undefined;
	const head = wordOf(holder, format);
	const held = records.words(holder, 2);
	if ((held[head]! & bit) === 0) return undefined;
	const count = held[head + 1]!;
	const table = records.words(holder + 2, count * words);
	const first = head + 2;
	let low = 0;
	let high = count;
	while (low < high) {
		const middle = (low + high) >>> 1;
		if (table[first + middle * words]! < at) low = middle + 1;
		else high = middle;
	}
	const row = first + low * words;
	return low < count && table[row] === at ? { start: table[row + 1]!, end: table[row + 2]! } : undefined;
}

function sideAddress(words: ArrayLike<number>, at: number, format: CellFormat, field: SideField, what: string): number | undefined {
	const mask = words[at];
	if (mask === undefined) throw new Error(`no side record at word ${at}`);
	if ((mask & field.bit) === 0) return undefined;
	const offset = sideFieldOffset(words, at, mask, format, field.bit);
	const address = words[at + offset];
	if (address === undefined) throw new Error(`a side record's ${what} ends at word ${at + offset}`);
	return address;
}

function sideListSetting(words: ArrayLike<number>, at: number, format: CellFormat, bit: number, what: string): number | undefined {
	const mask = words[at];
	if (mask === undefined) throw new Error(`no side record at word ${at}`);
	if ((mask & bit) === 0) return undefined;
	const offset = sideListSettingOffset(words, at, mask, format, bit);
	const setting = words[at + offset];
	if (setting === undefined) throw new Error(`a side record's ${what} ends at word ${at + offset}`);
	return setting;
}
