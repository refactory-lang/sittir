import type { ByteSpan, NodeCoordinate } from '@semmetree/types';
import { BaseRows, OUTER_SIDES, spanOver } from './base-slice.ts';
import { coordinateOf, type CarriedLayout } from './node-data.ts';
import { decodeTree } from './read.ts';
import type { ReplacementTable } from './replacement-table.ts';
import { holdTreeOn, treeTokenOf } from './tree-token.ts';
import type { TriviaSides } from './trivia.ts';

export interface NodeBase {
	readonly at: NodeCoordinate;
	readonly table: ReplacementTable<object>;
	readonly holder: object;
	readonly slots: readonly string[];
}

export interface ReplacedRowWire {
	readonly slot: string;
	readonly item: number;
	readonly part: number;
	readonly span: ByteSpan;
}

export interface NodeBaseWire {
	readonly at: NodeCoordinate;
	readonly rows: readonly ReplacedRowWire[];
}

export function baseCoordinate(at: NodeCoordinate, holder: object, written: ByteSpan | undefined): NodeCoordinate {
	const own = { ...at, $span: spanOver(written, at.$span) };
	holdTreeOn(own, treeTokenOf(holder)!);
	return own;
}

export function standingRows({ trivia, withSides, stretches }: CarriedLayout): BaseRows {
	const rows = new BaseRows();
	for (const [at, side] of OUTER_SIDES.entries()) {
		const divided = stretches?.[at] ?? [];
		for (const span of divided) rows.stand(0, 0, side, span);
		if (divided.length > 0) continue;
		const entries: readonly unknown[] = (trivia as TriviaSides<unknown> | undefined)?.[side] ?? [];
		const spans = entries.flatMap((entry) => (typeof entry === 'object' && entry !== null ? (coordinateOf(entry)?.$span ?? withSides ?? []) : []));
		if (spans.length > 0) rows.stand(0, 0, side, spans.reduce((over, span) => spanOver(over, span)));
	}
	return rows;
}

export const rowsOf = ({ table, holder }: NodeBase): BaseRows => table.rowsOf(holder);

export const rowsWire = (base: NodeBase): readonly ReplacedRowWire[] => Array.from(rowsOf(base).replaced(), ({ word, item, part, span }) => ({ slot: base.slots[word - 1] ?? '', item, part, span }));

export const isOneTree = (one: NodeCoordinate, other: NodeCoordinate): boolean => decodeTree(one.$treeHandle) === decodeTree(other.$treeHandle);
