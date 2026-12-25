import type { PortableCondition, PortableReadEntry, PortableRows } from '@sittir/types';
import { classifierOf } from '../../src/portable/classify.ts';

const PROBE = 'probe';

/** The one read entry of a kind whose nodes read as a path exactly when the condition holds on them. */
export const probeOf = (condition: PortableCondition): PortableReadEntry => ({ path: PROBE, within: [], test: [condition] });

export const isProbe = (path: string | undefined): boolean => path === PROBE;

/** Whether a condition holds on a node as the JavaScript evaluator reads it, through the grammar's own rows. */
export const conditionReads = (rows: PortableRows, node: { readonly $type: number }, condition: PortableCondition): boolean =>
	isProbe(classifierOf({ ...rows, table: { ...rows.table, entries: { ...rows.table.entries, [node.$type]: [probeOf(condition)] } } })(node));
