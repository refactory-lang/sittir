import type { ByteSpan } from '@sittir/types';

export interface ReplacementRow<T> {
	readonly start: number;
	readonly length: number;
	readonly depth: number;
	readonly target: T;
}

export type ReplacementRows<T> = readonly ReplacementRow<T>[];

export interface HolderSlice extends ByteSpan {
	readonly depth: number;
}

export interface NoTable {
	readonly why: 'empty' | 'splits' | 'crosses-row' | 'crosses-edit' | 'same-place';
	readonly span: ByteSpan;
	readonly depth?: number | undefined;
}

const endOf = (row: ReplacementRow<unknown>): number => row.start + row.length;

const outermostFirst = (a: ReplacementRow<unknown>, b: ReplacementRow<unknown>): number => a.start - b.start || b.length - a.length || a.depth - b.depth;

const noTable = (why: NoTable['why'], start: number, end: number): NoTable => ({ why, span: { start, end } });

const liesInside = (edit: ReplacementRow<unknown>, row: ReplacementRow<unknown>): boolean =>
	row.start <= edit.start && endOf(edit) <= endOf(row) && (edit.length < row.length || edit.depth > row.depth);

const standsAround = (row: ReplacementRow<unknown>, { start, end, depth }: HolderSlice): boolean => row.start === start && endOf(row) === end && row.depth < depth;

function rowsBefore(rows: ReplacementRows<unknown>, from: number, end: number): number {
	let to = from;
	while (to < rows.length && rows[to]!.start < end) to++;
	return to;
}

function cutsRow(rows: ReplacementRows<unknown>, from: number, to: number, start: number, end: number): boolean {
	return from < to && (rows[from]!.start < start || endOf(rows[to - 1]!) > end);
}

export function composeReplacements<T>(
	rows: ReplacementRows<T>,
	edits: readonly ReplacementRow<T>[],
	cuts: (offset: number) => boolean
): { readonly rows: ReplacementRows<T>; readonly displaced: readonly T[] } | NoTable {
	const merged: ReplacementRow<T>[] = [];
	const displaced: T[] = [];
	let next = 0;
	let outer: ReplacementRow<T> | undefined;
	for (const edit of edits.toSorted(outermostFirst)) {
		const end = endOf(edit);
		if (edit.length <= 0) return noTable('empty', edit.start, edit.start);
		if (!cuts(edit.start) || !cuts(end)) return noTable('splits', edit.start, end);
		if (outer !== undefined && edit.start < endOf(outer)) {
			if (end > endOf(outer)) return noTable('crosses-edit', outer.start, end);
			if (edit.length === outer.length && edit.depth === outer.depth) return noTable('same-place', edit.start, end);
			displaced.push(edit.target);
			continue;
		}
		while (next < rows.length && endOf(rows[next]!) <= edit.start) merged.push(rows[next++]!);
		const to = rowsBefore(rows, next, end);
		const row = rows[next];
		if (row !== undefined && liesInside(edit, row)) return { ...noTable('crosses-row', row.start, endOf(row)), depth: row.depth };
		if (cutsRow(rows, next, to, edit.start, end)) return noTable('crosses-row', Math.min(edit.start, rows[next]!.start), Math.max(end, endOf(rows[to - 1]!)));
		while (next < to) displaced.push(rows[next++]!.target);
		merged.push(edit);
		outer = edit;
	}
	while (next < rows.length) merged.push(rows[next++]!);
	return { rows: merged, displaced };
}

export function rowsWithin<T>(rows: ReplacementRows<T>, slice: HolderSlice): { readonly from: number; readonly to: number } | undefined {
	const { start, end } = slice;
	let from = 0;
	let past = rows.length;
	while (from < past) {
		const middle = (from + past) >>> 1;
		if (endOf(rows[middle]!) <= start) from = middle + 1;
		else past = middle;
	}
	const to = rowsBefore(rows, from, end);
	return cutsRow(rows, from, to, start, end) || (from < to && standsAround(rows[from]!, slice)) ? undefined : { from, to };
}

export function projectRows<T, U>(rows: ReplacementRows<T>, slice: HolderSlice, copy: (target: T) => U | undefined): ReplacementRows<U> | undefined {
	const within = rowsWithin(rows, slice);
	if (within === undefined) return undefined;
	const projected: ReplacementRow<U>[] = [];
	for (let at = within.from; at < within.to; at++) {
		const { start, length, depth, target } = rows[at]!;
		const copied = copy(target);
		if (copied === undefined) return undefined;
		projected.push({ start, length, depth: depth - slice.depth, target: copied });
	}
	return projected;
}

export function translateSpan<T>(rows: ReplacementRows<T>, span: HolderSlice, width: (target: T) => number): ByteSpan | undefined {
	const within = rowsWithin(rows, span);
	if (within === undefined) return undefined;
	let { start, end } = span;
	for (let at = 0; at < within.to; at++) {
		const { length, target } = rows[at]!;
		const growth = width(target) - length;
		if (at < within.from) start += growth;
		end += growth;
	}
	return { start, end };
}
