import type { PortablePath, PortableReadEntry, PortableRows, PortableTable, QueryPlan, QuerySlotEntry, QuerySubject, SlotSubject } from '@sittir/types';
import { engineOf, isLive } from '../engine-scope.ts';
import { slotItems, type PlanItems } from '../query-holds.ts';
import { storedSlotRead } from '../stored-slot.ts';
import { treeOf } from '../tree-token.ts';
import { sourceTextOf } from '../node-data.ts';
import { entriesHolding, portableRowHasFacts, readableEntries } from './facts.ts';

type Node = { readonly $type: number };

class Keyword {
	constructor(
		readonly text: string,
		readonly kind: number | undefined
	) {}
}

/** Reads a node or a bare kind id of a bound grammar as the vocabulary path of its kind's first read entry that holds and that no other holding entry refines, if any. */
export type PortableClassifier = <T extends Node>(value: T | number) => string | undefined;

/** Whether a value is an object with a numeric kind id, the shape a classifier reads. */
export const hasKind = (value: unknown): value is Node =>
	typeof value === 'object' && value !== null && typeof (value as Node).$type === 'number';

const delimiterOf = (item: unknown): readonly number[] => {
	const stamped = hasKind(item) ? (item as { readonly delimiter?: unknown }).delimiter : undefined;
	return typeof stamped === 'number' ? [stamped] : [];
};

const readsItself = (plan: QueryPlan<QuerySubject>): boolean => {
	switch (plan.op) {
		case 'eq':
		case 'match':
		case 'is':
			return 'self' in plan;
		case 'present':
		case 'count':
		case 'delimiter':
		case 'child':
			return false;
		case 'not':
			return readsItself(plan.of);
		case 'and':
		case 'or':
			return plan.of.every(readsItself);
	}
};

export const decidesKindId = (entry: PortableReadEntry): boolean =>
	entry.test.every((condition) => condition.via.length === 0 && readsItself(condition.plan));

const classifiers = new WeakMap<PortableRows, PortableClassifier>();

export const portablePathOf = (rows: PortableRows, path: string): PortablePath | undefined =>
	Object.hasOwn(rows.table.paths, path) ? rows.table.paths[path] : undefined;

const kindsByText = new WeakMap<PortableTable, ReadonlyMap<string, readonly number[]>>();

const kindsOfText = (table: PortableTable, text: string): readonly number[] => {
	let byText = kindsByText.get(table);
	if (byText === undefined) {
		const kinds = new Map<string, number[]>();
		const literals = new Set(table.literals);
		for (const [kind, fixed] of Object.entries(table.fixedText)) if (!literals.has(Number(kind))) (kinds.get(fixed) ?? kinds.set(fixed, []).get(fixed)!).push(Number(kind));
		kindsByText.set(table, (byText = kinds));
	}
	return byText.get(text) ?? [];
};

const claimedPathsOf = ({ texts = {} }: PortableTable, text: string): readonly string[] => (Object.hasOwn(texts, text) ? texts[text]! : []);

export const readsAs = (rows: PortableRows, path: string, value: Node | number | string): boolean => {
	const admitted = portablePathOf(rows, path);
	if (admitted === undefined) return false;
	if (typeof value === 'string') return kindsOfText(rows.table, value).some((kind) => readsAs(rows, path, kind)) || claimedPathsOf(rows.table, value).some((at) => portableRowHasFacts(path, admitted.targets, at));
	const kind = typeof value === 'number' ? value : value.$type;
	if (!admitted.ids.includes(kind)) return false;
	return admitted.exact || portableRowHasFacts(path, admitted.targets, classifierOf(rows)(value));
};

/**
 * The classifier of a bound grammar's portable rows, built once per rows object.
 *
 * @param rows - The rows a bound grammar's engine carries.
 * @returns A function reading a node, or a bare kind id, as the path of its kind's first read entry that holds, passing over an
 * entry whose path another holding entry refines, so a refinement that holds reads over the path it refines. An entry that
 * depends on where the value sits (a placement, or a condition on an enclosing node) is skipped, so the value reads as its next
 * entry. A kind id reads its own text from the fixed texts; it shows no slot, so an entry whose test reads one is skipped for it
 * the same way.
 */
export function classifierOf(rows: PortableRows): PortableClassifier {
	let classifier = classifiers.get(rows);
	if (classifier === undefined) classifiers.set(rows, (classifier = rowsClassifier(rows)));
	return classifier;
}

const itemsOf = (node: object, [accessor, , keyword, storage, , blank, spellings]: QuerySlotEntry): readonly unknown[] => {
	if (keyword !== undefined || blank !== undefined || spellings !== undefined) return slotItems(node, accessor);
	const value = storedSlotRead(node, accessor, storage);
	return Array.isArray(value) ? value : value === undefined ? [] : [value];
};

function rowsClassifier({ table, querySlots }: PortableRows): PortableClassifier {
	const itemsIn = (node: Node, subject: SlotSubject): readonly unknown[] => {
		const number = subject.slots[node.$type];
		const slot = number === undefined ? undefined : querySlots[node.$type]?.find(([, n]) => n === number);
		if (slot === undefined) return [];
		const [, , keyword, , keywordKind] = slot;
		const items = itemsOf(node, slot).filter((item) => item !== null);
		if (keyword === undefined) return items;
		const present = new Keyword(keyword, keywordKind);
		return items.flatMap((item) => (item === true ? [present] : []));
	};
	const rendered = new WeakMap<object, string>();
	const renderedText = (node: Node): string | undefined => {
		if (treeOf(node) !== undefined) return undefined;
		const engine = engineOf(node);
		if (engine === undefined || !isLive(engine)) return undefined;
		let text = rendered.get(node);
		if (text === undefined) {
			const output = engine.render(node);
			try {
				rendered.set(node, (text = output.toString()));
			} finally {
				output[Symbol.dispose]();
			}
		}
		return text;
	};
	const textOf = (item: unknown): string | undefined => {
		if (item instanceof Keyword || typeof item === 'string') return typeof item === 'string' ? item : item.text;
		if (typeof item === 'number') return table.fixedText[item];
		return hasKind(item) ? (sourceTextOf(item) ?? renderedText(item)) : undefined;
	};
	const typeOf = (item: unknown): readonly number[] =>
		item instanceof Keyword ? (item.kind === undefined ? [] : [item.kind]) : typeof item === 'number' ? [item] : hasKind(item) ? [item.$type] : [];
	const items: PlanItems<Node> = { isNode: hasKind, itemsIn, textOf, typeOf, delimiterOf };
	const entriesWhere = (keep: (entry: PortableReadEntry) => boolean): ReadonlyMap<number, readonly PortableReadEntry[]> =>
		new Map(Object.entries(table.entries).map(([kind, entries]) => [Number(kind), readableEntries(entries).filter(keep)]));
	const nodeEntries = entriesWhere(() => true);
	const kindIdEntries = entriesWhere(decidesKindId);
	return (value) => entriesHolding((typeof value === 'number' ? kindIdEntries.get(value) : nodeEntries.get(value.$type)) ?? [], value, items)[0]?.path;
}
