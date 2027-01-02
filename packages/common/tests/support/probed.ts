import { readPortableReadTable } from '@semmetree/codegen/grammars';
import type { PortableCondition, PortableReadEntry, PortableReadTable } from '@semmetree/model/portable-read-table';
import type { GrammarName } from '@semmetree/model/grammars';
import type { LanguageSlots } from '@semmetree/types';
import { tableReader } from './table-reader.ts';

const PROBE = 'probe';

/** The one read entry of a kind whose nodes read as a path exactly when the condition holds on them. */
export const probeOf = (condition: PortableCondition): PortableReadEntry => ({ path: PROBE, within: [], test: [condition] });

export const isProbe = (path: string | undefined): boolean => path === PROBE;

/** What a grammar's nodes are read by in JavaScript: its read table and the slots of its kinds. */
export interface ReadRows {
	readonly table: PortableReadTable;
	readonly slots: LanguageSlots;
}

export const readRowsOf = (grammar: GrammarName, slots: LanguageSlots): ReadRows => ({ table: readPortableReadTable(grammar)!, slots });

/** Whether a condition holds on a node as JavaScript reads it, through the grammar's own rows. */
export const conditionReads = ({ table, slots }: ReadRows, node: { readonly $type: number }, condition: PortableCondition): boolean =>
	isProbe(tableReader({ ...table, entries: { [node.$type]: [probeOf(condition)] } }, slots)(node));
