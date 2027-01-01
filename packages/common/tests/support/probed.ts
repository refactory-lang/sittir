import { readPortableReadTable } from '@semmetree/codegen/grammars';
import type { PortableCondition, PortableReadEntry, PortableReadTable } from '@semmetree/model/portable-read-table';
import type { GrammarName } from '@semmetree/model/grammars';
import type { QuerySlots } from '@semmetree/types';
import { tableReader } from './table-reader.ts';

const PROBE = 'probe';

/** The one read entry of a kind whose nodes read as a path exactly when the condition holds on them. */
export const probeOf = (condition: PortableCondition): PortableReadEntry => ({ path: PROBE, within: [], test: [condition] });

export const isProbe = (path: string | undefined): boolean => path === PROBE;

/** What a grammar's nodes are read by in JavaScript: its read table and its query slots. */
export interface ReadRows {
	readonly table: PortableReadTable;
	readonly querySlots: QuerySlots;
}

export const readRowsOf = (grammar: GrammarName, querySlots: QuerySlots): ReadRows => ({ table: readPortableReadTable(grammar)!, querySlots });

/** Whether a condition holds on a node as JavaScript reads it, through the grammar's own rows. */
export const conditionReads = ({ table, querySlots }: ReadRows, node: { readonly $type: number }, condition: PortableCondition): boolean =>
	isProbe(tableReader({ ...table, entries: { [node.$type]: [probeOf(condition)] } }, querySlots)(node));
