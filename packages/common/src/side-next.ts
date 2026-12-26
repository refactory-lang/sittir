import { BLANK_KIND_ID } from './blank-arm.ts';
import { packedSite, rowFieldWords, sideFieldWords, sideRowsIn, sideRowsOf, siteRowIn, unpackedSite, wordOf, wordsFrom, type CellFormat, type CellSite, type RecordCodecConstants, type SideField, type SideRows, type SideRowsHead, type SideSpan, type SideSpanField } from './record-cell.ts';
import { decodeTextRef, isWord, writeTextRef } from './text-ref.ts';

export const CODEC_VERSION = 3;

export interface SideConstants
	extends Pick<
		RecordCodecConstants,
		| 'ARENA_CHUNK_SHIFT'
		| 'TEXT_REF_LENGTH_BITS'
		| 'TEXT_REF_WHOLE'
		| 'TEXT_REF_EXTENDED'
		| 'NODE_ID_HOLDER_BITS'
		| 'NODE_ID_ITEM_BITS'
		| 'NODE_ID_WORD_BITS'
		| 'SIDE_FIELD_NEXT'
		| 'SIDE_FIELD_LEADING'
		| 'SIDE_FIELD_TRAILING'
		| 'SIDE_FIELD_INNER'
		| 'SIDE_FIELD_SITES'
		| 'SIDE_WORDS_SITE'
		| 'SIDE_SITE_SIDE_BITS'
		| 'SIDE_FIELD_AT'
		| 'SIDE_FIELD_EDGES'
		| 'SIDE_WORDS_EDGES'
		| 'SIDE_FIELD_SPAN'
		| 'SIDE_WORDS_SPAN'
		| 'SIDE_FIELD_SOURCE'
		| 'SIDE_WORDS_SOURCE'
		| 'SIDE_FIELD_DELIMITER'
		| 'SIDE_FIELD_SEPARATOR_KIND'
		| 'SIDE_FIELD_FLANKS'
		| 'SIDE_FIELD_SLOTS'
		| 'SIDE_WORDS_SLOT_ENTRY'
		| 'SIDE_FIELD_DEPTH'
		| 'SIDE_FIELD_AT_SITE'
		| 'SIDE_WORDS_AT_SITE'
		| 'SIDE_FIELD_CHANGED_LEADING'
		| 'SIDE_FIELD_CHANGED_TRAILING'
	> {
	readonly RECORD_CODEC_VERSION: number;
	readonly SIDE_FIELD_ALL: number;
	readonly SIDE_FIELD_TABLE: number;
	readonly SIDE_WORDS_TABLE: number;
	readonly SIDE_FIELD_TRAILING_CHOICE: number;
	readonly SIDE_FIELD_TRAILING_CHOICE_VALUE: number;
	readonly SIDE_FIELD_OPAQUE_TOKEN: number;
}

export interface SideFormat extends Pick<CellFormat, 'textRef' | 'chunkShift' | 'sideAt' | 'sideDelimiter' | 'sideSource' | 'sideChanged' | 'sideSeparatorKind' | 'sideFlanks' | 'sideRows' | 'nodeId'> {
	readonly sideAll: number;
	readonly sidePlain: number;
	readonly sideOfRecord: number;
	readonly sideOwnRows: number;
	readonly sideLeadsToRows: number;
	readonly sideFixed: readonly (SideField | SideSpanField)[];
	readonly sideEdges: SideField;
	readonly sideSpan: SideField;
	readonly sideTable: SideField;
	readonly sideSlots: SideField;
	readonly sideDepth: number;
	readonly sideAtSite: SideField;
	readonly sideTrailingChoice: { readonly bit: number; readonly value: number };
	readonly sideOpaqueToken: number;
}

export interface BuiltSide {
	readonly rows: SideRows | undefined;
	readonly at: SideSpan | undefined;
	readonly edges: readonly number[] | undefined;
	readonly span: readonly number[] | undefined;
	readonly table: number | undefined;
	readonly changed: { readonly leading: boolean; readonly trailing: boolean } | undefined;
	readonly opaqueToken: boolean;
	readonly trailingChoice: boolean | undefined;
	readonly delimiter: number | undefined;
	readonly separator: number | undefined;
	readonly flanks: number | undefined;
	readonly slots: readonly number[] | undefined;
	readonly depth: number;
	readonly atSite: CellSite | undefined;
}

interface SideRecords {
	readonly format: SideFormat;
	words(address: number, length: number): ArrayLike<number>;
}

export function sideFormatOf(codec: SideConstants): SideFormat {
	const version: number | undefined = codec.RECORD_CODEC_VERSION;
	if (version !== CODEC_VERSION) throw new Error(`the addon's record codec has ${version === undefined ? 'no version' : `version ${version}`}, and this package reads version ${CODEC_VERSION}`);
	const sideRows = {
		next: codec.SIDE_FIELD_NEXT,
		leading: codec.SIDE_FIELD_LEADING,
		trailing: codec.SIDE_FIELD_TRAILING,
		inner: codec.SIDE_FIELD_INNER,
		sites: codec.SIDE_FIELD_SITES,
		siteWords: codec.SIDE_WORDS_SITE,
		siteSideBits: codec.SIDE_SITE_SIDE_BITS
	};
	const sideOwnRows = sideRows.leading | sideRows.trailing | sideRows.inner | sideRows.sites;
	const sideEdges = { bit: codec.SIDE_FIELD_EDGES, words: codec.SIDE_WORDS_EDGES };
	const sideSpan = { bit: codec.SIDE_FIELD_SPAN, words: codec.SIDE_WORDS_SPAN };
	const sideTable = { bit: codec.SIDE_FIELD_TABLE, words: codec.SIDE_WORDS_TABLE };
	const sideSource = { bit: codec.SIDE_FIELD_SOURCE, words: codec.SIDE_WORDS_SOURCE };
	const sideSlots = { bit: codec.SIDE_FIELD_SLOTS, words: codec.SIDE_WORDS_SLOT_ENTRY };
	const sideAtSite = { bit: codec.SIDE_FIELD_AT_SITE, words: codec.SIDE_WORDS_AT_SITE };
	const sideChanged = { leading: codec.SIDE_FIELD_CHANGED_LEADING, trailing: codec.SIDE_FIELD_CHANGED_TRAILING };
	const sideTrailingChoice = { bit: codec.SIDE_FIELD_TRAILING_CHOICE, value: codec.SIDE_FIELD_TRAILING_CHOICE_VALUE };
	return {
		textRef: { lengthBits: codec.TEXT_REF_LENGTH_BITS, whole: codec.TEXT_REF_WHOLE, extended: codec.TEXT_REF_EXTENDED },
		chunkShift: codec.ARENA_CHUNK_SHIFT,
		nodeId: { holderBits: codec.NODE_ID_HOLDER_BITS, itemBits: codec.NODE_ID_ITEM_BITS, wordBits: codec.NODE_ID_WORD_BITS },
		sideAll: codec.SIDE_FIELD_ALL,
		sidePlain: codec.SIDE_FIELD_ALL & ~(sideRows.next | sideTable.bit | sideTrailingChoice.value | codec.SIDE_FIELD_OPAQUE_TOKEN),
		sideOfRecord:
			sideRows.next |
			sideOwnRows |
			codec.SIDE_FIELD_AT |
			sideEdges.bit |
			sideSpan.bit |
			sideTable.bit |
			sideChanged.leading |
			sideChanged.trailing |
			codec.SIDE_FIELD_OPAQUE_TOKEN |
			sideTrailingChoice.bit |
			sideTrailingChoice.value |
			codec.SIDE_FIELD_DELIMITER |
			codec.SIDE_FIELD_SEPARATOR_KIND |
			codec.SIDE_FIELD_FLANKS |
			sideSlots.bit |
			codec.SIDE_FIELD_DEPTH |
			sideAtSite.bit,
		sideRows,
		sideOwnRows,
		sideLeadsToRows: sideRows.next | sideOwnRows,
		sideFixed: [
			{ bit: codec.SIDE_FIELD_AT, span: true },
			sideEdges,
			sideSpan,
			sideTable,
			sideSource,
			{ bit: codec.SIDE_FIELD_DELIMITER, words: 1 },
			{ bit: codec.SIDE_FIELD_SEPARATOR_KIND, words: 1 },
			{ bit: codec.SIDE_FIELD_FLANKS, words: 1 }
		],
		sideAt: codec.SIDE_FIELD_AT,
		sideEdges,
		sideSpan,
		sideTable,
		sideSource,
		sideDelimiter: codec.SIDE_FIELD_DELIMITER,
		sideSeparatorKind: codec.SIDE_FIELD_SEPARATOR_KIND,
		sideFlanks: { bit: codec.SIDE_FIELD_FLANKS },
		sideSlots,
		sideDepth: codec.SIDE_FIELD_DEPTH,
		sideAtSite,
		sideChanged,
		sideTrailingChoice,
		sideOpaqueToken: codec.SIDE_FIELD_OPAQUE_TOKEN
	};
}

function refusedFields(mask: number, format: SideFormat): string | undefined {
	const span = (mask & format.sideAt) !== 0;
	const table = (mask & format.sideTable.bit) !== 0;
	if (mask === 0) return 'no field';
	if ((mask & ~format.sideAll) !== 0) return 'an unused bit';
	if ((mask & format.sideRows.next) !== 0 && (mask & format.sideOwnRows) !== 0) return 'a link beside rows';
	if ((mask & format.sideTrailingChoice.value) !== 0 && (mask & format.sideTrailingChoice.bit) === 0) return "a trailing choice's value without the choice";
	if (table && !span) return 'a replacement table without a base slice';
	if ((mask & format.sideOpaqueToken) === 0) return undefined;
	if (!span) return 'an opaque token without its text';
	if (table) return 'an opaque token with a replacement table';
	return (mask & format.sideAtSite.bit) === 0 ? undefined : 'an opaque token at a site of its own';
}

function checkMask(mask: number | undefined, format: SideFormat): void {
	const refused = mask === undefined ? 'no word' : refusedFields(mask, format);
	if (refused !== undefined) throw new Error(`a side record holds ${refused}, which no writer writes`);
}

function maskAt(words: ArrayLike<number>, at: number, format: SideFormat): number {
	const mask = words[at]!;
	if (!mask || (mask & ~format.sidePlain) !== 0) checkMask(mask, format);
	return mask;
}

function wordAt(words: ArrayLike<number>, at: number, what: string): number {
	const word = words[at];
	if (word === undefined) throw new Error(`a side record's ${what} ends at word ${at}`);
	return word;
}

function nonzero(word: number, what: string): number {
	if (word === 0) throw new Error(`a side record's ${what} is 0, which no writer writes`);
	return word;
}

function within(words: ArrayLike<number>, end: number): number {
	if (end > words.length) throw new Error(`a side record's fields end at word ${words.length}`);
	return end;
}

function rowCell(cell: number): number {
	if ((cell & 3) !== 0) throw new Error("a side record's row marks changed edges, which no writer writes");
	return cell;
}

function checkSites(sites: SideRows['sites']): void {
	let last = -1;
	for (const [key, cell] of sites) {
		if (key <= last) throw new Error(`a side record's site key ${key} is not past the one before it`);
		last = key;
		rowCell(cell);
	}
}

function rowsWidth(words: ArrayLike<number>, at: number, mask: number, { sideRows }: SideFormat): number {
	const width = rowFieldWords(mask, sideRows);
	if ((mask & sideRows.sites) === 0) return width;
	return width + 1 + nonzero(wordAt(words, at + 1 + width, 'site table'), 'site table') * sideRows.siteWords;
}

function slotsWidth(words: ArrayLike<number>, at: number, mask: number, { sideSlots }: SideFormat): number {
	return (mask & sideSlots.bit) === 0 ? 0 : 1 + nonzero(wordAt(words, at, 'slot table'), 'slot table') * sideSlots.words;
}

export function sideListSettingOffset(words: ArrayLike<number>, at: number, mask: number, format: SideFormat, bit: number): number {
	let offset = (mask & format.sideLeadsToRows) === 0 ? 1 : 1 + rowsWidth(words, at, mask, format);
	for (const field of format.sideFixed) {
		if (field.bit === bit) break;
		if ((mask & field.bit) !== 0) offset += sideFieldWords(field, words, at + offset, format);
	}
	return offset;
}

function fixedWord(words: ArrayLike<number>, at: number, format: SideFormat, bit: number, what: string): number | undefined {
	const mask = maskAt(words, at, format);
	return (mask & bit) === 0 ? undefined : wordAt(words, at + sideListSettingOffset(words, at, mask, format, bit), what);
}

function addressField(words: ArrayLike<number>, at: number, format: SideFormat, bit: number, what: string): number | undefined {
	const address = fixedWord(words, at, format, bit, what);
	return address === undefined ? undefined : nonzero(address, what);
}

function spanAt(words: ArrayLike<number>, at: number, format: SideFormat): SideSpan {
	const { kind, entry, offset, length } = decodeTextRef(words, at, format);
	if (kind !== BLANK_KIND_ID || length === undefined || !isWord(offset + length)) throw new Error(`a side record's span at word ${at} is no slice of the blank kind that ends where an offset reaches`);
	return { entry, span: { start: offset, end: offset + length } };
}

function siteAt(words: ArrayLike<number>, at: number, { nodeId }: SideFormat): CellSite {
	const site = unpackedSite(wordAt(words, at, 'site'), nodeId);
	packedSite(site, nodeId);
	return site;
}

function trailingChoiceOf(mask: number, { sideTrailingChoice: { bit, value } }: SideFormat): boolean | undefined {
	return (mask & bit) === 0 ? undefined : (mask & value) !== 0;
}

export function decodeSideSpan(words: ArrayLike<number>, at: number, format: SideFormat): SideSpan | undefined {
	const mask = maskAt(words, at, format);
	return (mask & format.sideAt) === 0 ? undefined : spanAt(words, at + sideListSettingOffset(words, at, mask, format, format.sideAt), format);
}

export function decodeSideTable(words: ArrayLike<number>, at: number, format: SideFormat): number | undefined {
	return addressField(words, at, format, format.sideTable.bit, 'replacement table');
}

export function decodeSideSource(words: ArrayLike<number>, at: number, format: SideFormat): number | undefined {
	return addressField(words, at, format, format.sideSource.bit, 'source');
}

export function decodeSideDelimiter(words: ArrayLike<number>, at: number, format: SideFormat): number | undefined {
	return fixedWord(words, at, format, format.sideDelimiter, 'delimiters setting');
}

export function decodeSideSeparatorKind(words: ArrayLike<number>, at: number, format: SideFormat): number | undefined {
	return fixedWord(words, at, format, format.sideSeparatorKind, 'chosen separator');
}

export function decodeSideTrailingChoice(words: ArrayLike<number>, at: number, format: SideFormat): boolean | undefined {
	return trailingChoiceOf(maskAt(words, at, format), format);
}

export function decodeSideOpaqueToken(words: ArrayLike<number>, at: number, format: SideFormat): boolean {
	return (maskAt(words, at, format) & format.sideOpaqueToken) !== 0;
}

export function decodeSideAtSite(words: ArrayLike<number>, at: number, format: SideFormat): CellSite | undefined {
	const mask = maskAt(words, at, format);
	if ((mask & format.sideAtSite.bit) === 0) return undefined;
	const slots = at + sideListSettingOffset(words, at, mask, format, format.sideSlots.bit);
	return siteAt(words, slots + slotsWidth(words, slots, mask, format) + ((mask & format.sideDepth) === 0 ? 0 : 1), format);
}

function ownRowsHead(records: SideRecords, side: number, start: number, mask: number): SideRowsHead {
	const head = sideRowsIn(records, side, start, mask)!;
	rowCell((head.leading ?? 0) | (head.trailing ?? 0) | (head.inner ?? 0));
	if ((mask & records.format.sideRows.sites) !== 0) nonzero(head.count, 'site table');
	return head;
}

function linkedRowsHead(records: SideRecords, next: number): SideRowsHead {
	const { format } = records;
	const start = wordOf(nonzero(next, 'link'), format);
	const mask = maskAt(records.words(next, 1), start, format);
	if ((mask & ~format.sideOwnRows) !== 0) throw new Error('a side record links to one that holds more than rows, which no writer writes');
	return { ...ownRowsHead(records, next, start, mask), next };
}

export function sideRowsHead(records: SideRecords, side: number): SideRowsHead | undefined {
	if (side === 0) return undefined;
	const { format } = records;
	const start = wordOf(side, format);
	const mask = maskAt(records.words(side, 1), start, format);
	if ((mask & format.sideLeadsToRows) === 0) return undefined;
	return (mask & format.sideRows.next) === 0 ? ownRowsHead(records, side, start, mask) : linkedRowsHead(records, records.words(side, 2)[start + 1]!);
}

function rowsOf(head: SideRowsHead, format: SideFormat): SideRows {
	const rows = sideRowsOf(head, format);
	checkSites(rows.sites);
	return rows;
}

export function decodeSideRows(records: SideRecords, side: number): SideRows | undefined {
	const head = sideRowsHead(records, side);
	return head === undefined ? undefined : rowsOf(head, records.format);
}

export function sideSiteRow(records: SideRecords, side: number, key: number): number | undefined {
	const head = sideRowsHead(records, side);
	const cell = head === undefined ? undefined : siteRowIn(head, key, records.format);
	return cell === undefined ? undefined : rowCell(cell);
}

export function decodeBuiltSide(words: ArrayLike<number>, at: number, format: SideFormat): BuiltSide {
	const mask = maskAt(words, at, format);
	if ((mask & ~format.sideOfRecord) !== 0) throw new Error(`the side record at word ${at} is a read's own, not one of a record`);
	let end = at + 1;
	let rows: SideRows | undefined;
	if ((mask & format.sideLeadsToRows) !== 0) {
		end = within(words, end + rowsWidth(words, at, mask, format));
		rows = (mask & format.sideRows.next) === 0 ? rowsOf(ownRowsHead({ format, words: () => words }, at, at, mask), format) : { next: nonzero(words[at + 1]!, 'link'), leading: undefined, trailing: undefined, inner: undefined, sites: [] };
	}
	let span: SideSpan | undefined;
	let edges: readonly number[] | undefined;
	let points: readonly number[] | undefined;
	let table: number | undefined;
	let delimiter: number | undefined;
	let separator: number | undefined;
	let flanks: number | undefined;
	for (const field of format.sideFixed) {
		if ((mask & field.bit) === 0) continue;
		const from = end;
		end += sideFieldWords(field, words, from, format);
		if (field.bit === format.sideDelimiter) delimiter = words[from];
		else if (field.bit === format.sideSeparatorKind) separator = words[from];
		else if (field.bit === format.sideAt) span = spanAt(words, from, format);
		else if (field.bit === format.sideTable.bit) table = nonzero(words[from]!, 'replacement table');
		else if (field.bit === format.sideEdges.bit) edges = wordsFrom(words, from, end - from);
		else if (field.bit === format.sideSpan.bit) points = wordsFrom(words, from, end - from);
		else flanks = nonzero(words[from]!, 'flanks');
	}
	const slotsFrom = end;
	end = within(words, slotsFrom + slotsWidth(words, slotsFrom, mask, format));
	const { leading, trailing } = format.sideChanged;
	return {
		rows,
		at: span,
		edges,
		span: points,
		table,
		changed: (mask & (leading | trailing)) === 0 ? undefined : { leading: (mask & leading) !== 0, trailing: (mask & trailing) !== 0 },
		opaqueToken: (mask & format.sideOpaqueToken) !== 0,
		trailingChoice: trailingChoiceOf(mask, format),
		delimiter,
		separator,
		flanks,
		slots: end === slotsFrom ? undefined : wordsFrom(words, slotsFrom, end - slotsFrom),
		depth: (mask & format.sideDepth) === 0 ? 0 : nonzero(wordAt(words, end++, 'depth'), 'depth') | 0,
		atSite: (mask & format.sideAtSite.bit) === 0 ? undefined : siteAt(words, end, format)
	};
}

function depthWord(depth: number): number {
	if ((depth | 0) !== depth) throw new RangeError(`a side record's depth holds no ${depth}`);
	return depth >>> 0;
}

function ofWidth(field: readonly number[], width: number, what: string): readonly number[] {
	if (field.length !== width) throw new Error(`a side record's ${what} takes ${width} words, not ${field.length}`);
	return field;
}

export function builtSideWords(side: BuiltSide, format: SideFormat): number[] {
	const words = [0];
	const put = (bit: number, ...field: readonly number[]): void => {
		words[0] = (words[0]! | bit) >>> 0;
		words.push(...field);
	};
	const { rows, at, edges, span, table, changed, trailingChoice, delimiter, separator, flanks, slots, depth, atSite } = side;
	if (rows !== undefined) {
		const { next, leading, trailing, inner, sites } = format.sideRows;
		checkSites(rows.sites);
		if (rows.next !== 0) put(next, rows.next);
		if (rows.leading !== undefined) put(leading, rowCell(rows.leading));
		if (rows.trailing !== undefined) put(trailing, rowCell(rows.trailing));
		if (rows.inner !== undefined) put(inner, rowCell(rows.inner));
		if (rows.sites.length > 0) put(sites, rows.sites.length);
		for (const [key, cell] of rows.sites) words.push(key, cell);
	}
	if (at !== undefined) {
		const from = words.length;
		put(format.sideAt);
		writeTextRef(words, from, { kind: BLANK_KIND_ID, entry: at.entry, offset: at.span.start, length: at.span.end - at.span.start }, format);
		spanAt(words, from, format);
	}
	if (edges !== undefined) put(format.sideEdges.bit, ...ofWidth(edges, format.sideEdges.words, 'edges'));
	if (span !== undefined) put(format.sideSpan.bit, ...ofWidth(span, format.sideSpan.words, 'span'));
	if (table !== undefined) put(format.sideTable.bit, nonzero(table, 'replacement table'));
	if (changed?.leading) put(format.sideChanged.leading);
	if (changed?.trailing) put(format.sideChanged.trailing);
	if (side.opaqueToken) put(format.sideOpaqueToken);
	if (trailingChoice !== undefined) put(format.sideTrailingChoice.bit);
	if (trailingChoice === true) put(format.sideTrailingChoice.value);
	if (delimiter !== undefined) put(format.sideDelimiter, delimiter);
	if (separator !== undefined) put(format.sideSeparatorKind, separator);
	if (flanks !== undefined) put(format.sideFlanks.bit, nonzero(flanks, 'flanks'));
	if (slots !== undefined) put(format.sideSlots.bit, ...ofWidth(slots, slotsWidth(slots, 0, format.sideSlots.bit, format), 'slot table'));
	if (depth !== 0) put(format.sideDepth, depthWord(depth));
	if (atSite !== undefined) put(format.sideAtSite.bit, packedSite(atSite, format.nodeId));
	for (const word of words) if (!isWord(word)) throw new RangeError(`a side record's word holds ${word}, which is no word`);
	if (words[0] !== 0) maskAt(words, 0, format);
	return words;
}
