export type { ByteSpan } from '@semmetree/types';
import type { ByteSpan } from '@semmetree/types';

/** A range of string indices (UTF-16 code units), as `String.prototype.slice` and a tree-sitter node's `startIndex` / `endIndex` count them. */
export interface IndexRange {
	readonly start: number;
	readonly end: number;
}

/** One source's byte spans, related to its text and its string indices. */
export interface SourceSpans {
	/** The source's length in UTF-8 bytes: the upper bound of a span. */
	readonly byteLength: number;
	/** The text a byte span covers. */
	slice(span: ByteSpan): string;
	/** The string indices of a byte span. */
	toIndices(span: ByteSpan): IndexRange;
	/** The byte span of a range of string indices. */
	toSpan(range: IndexRange): ByteSpan;
}

/**
 * The one path from a byte span to text or to string indices.
 *
 * A read node's `$span` and a trivia entry's offsets
 * count UTF-8 bytes (tree-sitter's byte range). A JS string indexes UTF-16
 * code units, so `source.slice(span.start, span.end)` and a comparison of a
 * span with a string index drift after the first multibyte character.
 *
 * @param source - The source the spans index.
 * @returns The source's spans. The source is encoded once, so keep the result
 * for a source that is sliced or converted many times.
 */
export function sourceSpans(source: string): SourceSpans {
	const text = source.toWellFormed();
	const table = byteIndexTable(text);
	const indexOf = (offset: number): number => (table === null ? offset : indexAt(table, offset));
	return {
		byteLength: text.length + (table === null ? 0 : table.deltas[table.deltas.length - 1]!),
		slice: (span) => text.slice(indexOf(span.start), indexOf(span.end)),
		toIndices: (span) => ({ start: indexOf(span.start), end: indexOf(span.end) }),
		toSpan: (range) => ({ start: table === null ? range.start : byteAt(table, range.start), end: table === null ? range.end : byteAt(table, range.end) })
	};
}

export interface ByteIndexTable {
	readonly ends: readonly number[];
	readonly deltas: readonly number[];
}

export function byteIndexTable(text: string): ByteIndexTable | null {
	const ends: number[] = [];
	const deltas: number[] = [];
	let bytes = 0;
	let delta = 0;
	for (let index = 0; index < text.length; index++) {
		const unit = text.charCodeAt(index);
		if (unit < 0x80) {
			bytes++;
			continue;
		}
		if (unit < 0x800) {
			bytes += 2;
			delta += 1;
		} else if (unit >= 0xd800 && unit <= 0xdbff && index + 1 < text.length) {
			bytes += 4;
			delta += 2;
			index++;
		} else {
			bytes += 3;
			delta += 2;
		}
		ends.push(bytes);
		deltas.push(delta);
	}
	return ends.length === 0 ? null : { ends, deltas };
}

export function indexAt(table: ByteIndexTable, byte: number): number {
	const { ends, deltas } = table;
	let low = 0;
	let high = ends.length;
	while (low < high) {
		const middle = (low + high) >>> 1;
		if (ends[middle]! <= byte) low = middle + 1;
		else high = middle;
	}
	return low === 0 ? byte : byte - deltas[low - 1]!;
}

export function byteAt(table: ByteIndexTable, index: number): number {
	const { ends, deltas } = table;
	let low = 0;
	let high = ends.length;
	while (low < high) {
		const middle = (low + high) >>> 1;
		if (ends[middle]! - deltas[middle]! <= index) low = middle + 1;
		else high = middle;
	}
	return low === 0 ? index : index + deltas[low - 1]!;
}

/**
 * A slicer of one source by byte span, for a source that is sliced many times.
 *
 * @param source - The source the spans index.
 * @returns A function giving the text a byte span covers.
 */
export function spanSlicer(source: string): (span: ByteSpan) => string {
	return sourceSpans(source).slice;
}

/**
 * The text a byte span covers.
 *
 * @param source - The source the span indexes.
 * @param span - A byte span, such as a read node's `$span`.
 * @returns The covered text.
 */
export function sliceSpan(source: string, span: ByteSpan): string {
	return sourceSpans(source).slice(span);
}

/** The length of `text` in UTF-8 bytes: the unit spans count in. */
export function byteLength(text: string): number {
	return new TextEncoder().encode(text).length;
}
