import type { PortableFact, PortablePath, PortableReadEntry, PortableRows, PortableStep, QueryPlan, QuerySlotEntry, QuerySubject, SlotSubject } from '@sittir/types';
import { engineOf, isLive } from '../engine-scope.ts';
import { holds, keywordsRead, planSubjects, reachedBy, slotItems, type PlanItems, type PlanSubjects } from '../query-holds.ts';
import { storedSlotRead } from '../stored-slot.ts';
import { treeOf } from '../tree-token.ts';
import { sourceTextOf } from '../node-data.ts';
import { entriesHolding, portablePathHasFacts, portableRowHasFacts, readableEntries, unplaced } from './facts.ts';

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

/** A fact a node's container spells that holds for the node: the fact, the index of its item among the container's items, and the item's spelling as read. */
export interface HoldingFact {
	readonly fact: PortableFact;
	readonly index: number;
	readonly spelling?: string;
}

type ChildStep = Extract<QueryPlan, { readonly op: 'child' }>;

export interface ModifierHolder {
	readonly slot: string;
	readonly holder: Node;
	readonly unclaimed: readonly (readonly [accessor: string, items: readonly unknown[]])[];
}

interface RowsReader {
	readonly classify: PortableClassifier;
	readonly factsOf: (node: Node, container: Node) => readonly HoldingFact[];
	readonly slotsOf: (node: Node) => readonly (readonly [accessor: string, items: readonly unknown[]])[];
	readonly readSlots: (node: Node, path: string, flags: readonly string[]) => ReadonlySet<string>;
	readonly otherTested: (node: Node, path: string) => ReadonlySet<string>;
	readonly modifierHolders: (node: Node, flags: readonly string[]) => readonly ModifierHolder[];
	readonly modifierHolds: (value: Node | number, flag: string) => boolean;
	readonly builtReadsAs: (path: string, node: Node) => boolean;
	readonly textOf: (value: unknown) => string | undefined;
}

const readers = new WeakMap<PortableRows, RowsReader>();

const readerOf = (rows: PortableRows): RowsReader => {
	let reader = readers.get(rows);
	if (reader === undefined) readers.set(rows, (reader = rowsReader(rows)));
	return reader;
};

export const portablePathOf = (rows: PortableRows, path: string): PortablePath | undefined =>
	Object.hasOwn(rows.table.paths, path) ? rows.table.paths[path] : undefined;

export const readsAs = (rows: PortableRows, path: string, value: Node | number): boolean => {
	const admitted = portablePathOf(rows, path);
	const kind = typeof value === 'number' ? value : value.$type;
	if (admitted === undefined || !admitted.ids.includes(kind)) return false;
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
	return readerOf(rows).classify;
}

/**
 * Whether a node, or a bare kind id, of a bound grammar sets `flag`: its kind's flag plan in `rows` holds over it. A kind with
 * no plan for the flag, or a plan that depends on where the value sits, answers false.
 */
export function modifierHolds(rows: PortableRows, value: Node | number, flag: string): boolean {
	return readerOf(rows).modifierHolds(value, flag);
}

/**
 * The facts `container` spells for `node`, in the order the grammar's bindings declare them: each the first of the container's items its
 * test holds on that no earlier fact took, and one per fact name.
 */
export function factsOf(rows: PortableRows, node: Node, container: Node): readonly HoldingFact[] {
	return readerOf(rows).factsOf(node, container);
}

export function slotsOf(rows: PortableRows, node: Node): readonly (readonly [accessor: string, items: readonly unknown[]])[] {
	return readerOf(rows).slotsOf(node);
}

export function readSlots(rows: PortableRows, node: Node, path: string, flags: readonly string[]): ReadonlySet<string> {
	return readerOf(rows).readSlots(node, path, flags);
}

export function otherTested(rows: PortableRows, node: Node, path: string): ReadonlySet<string> {
	return readerOf(rows).otherTested(node, path);
}

export interface PortableProjectionFacts {
	readonly tested: (path: string, kind: number) => { readonly base: readonly string[]; readonly byModifier: Readonly<Record<string, readonly string[]>>; readonly others: readonly string[] };
	readonly decidesKindId: (entry: PortableReadEntry) => boolean;
}

export const projectionFactsOf = (rows: PortableRows): PortableProjectionFacts => ({
	tested: (path, kind) => {
		const at = { $type: kind };
		const base = [...readSlots(rows, at, path, [])];
		return {
			base,
			byModifier: Object.fromEntries(Object.keys(rows.modifiers[kind] ?? {}).map((modifier) => [modifier, [...readSlots(rows, at, path, [modifier])].filter((slot) => !base.includes(slot))])),
			others: [...otherTested(rows, at, path)]
		};
	},
	decidesKindId
});

export function modifierHolders(rows: PortableRows, node: Node, flags: readonly string[]): readonly ModifierHolder[] {
	return readerOf(rows).modifierHolders(node, flags);
}

export function builtReadsAs(rows: PortableRows, path: string, node: Node): boolean {
	return readerOf(rows).builtReadsAs(path, node);
}

export function portableTextOf(rows: PortableRows, value: unknown): string | undefined {
	return readerOf(rows).textOf(value);
}

const itemsOf = (node: object, [accessor, , keyword, storage, , blank, spellings]: QuerySlotEntry): readonly unknown[] => {
	if (keyword !== undefined || blank !== undefined || spellings !== undefined) return slotItems(node, accessor);
	const value = storedSlotRead(node, accessor, storage);
	return Array.isArray(value) ? value : value === undefined ? [] : [value];
};

function rowsReader({ table, querySlots, modifiers: flags }: PortableRows): RowsReader {
	const itemsIn = (node: Node, subject: SlotSubject): readonly unknown[] => {
		const number = subject.slots[node.$type];
		const slot = number === undefined ? undefined : querySlots[node.$type]?.find(([, n]) => n === number);
		if (slot === undefined) return [];
		const [, , keyword, , keywordKind] = slot;
		const items = itemsOf(node, slot).filter((item) => item !== null);
		if (keyword === undefined) return items;
		const present = new Keyword(keyword, keywordKind);
		return items.flatMap((item) => Array.from({ length: keywordsRead(item) }, () => present));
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
	const isChild = (item: unknown): boolean => typeOf(item).length > 0;
	const items: PlanItems<Node> = { isNode: hasKind, isChild, itemsIn, textOf, typeOf, delimiterOf };
	const subjectsOf = (reached: readonly unknown[]): PlanSubjects => planSubjects(reached, items);
	const entriesWhere = (keep: (entry: PortableReadEntry) => boolean): ReadonlyMap<number, readonly PortableReadEntry[]> =>
		new Map(Object.entries(table.entries).map(([kind, entries]) => [Number(kind), readableEntries(entries).filter(keep)]));
	const nodeEntries = entriesWhere(() => true);
	const kindIdEntries = entriesWhere(decidesKindId);
	const classify: PortableClassifier = (value) =>
		entriesHolding((typeof value === 'number' ? kindIdEntries.get(value) : nodeEntries.get(value.$type)) ?? [], value, items)[0]?.path;
	const textsAt = (node: Node, steps: readonly PortableStep[]): readonly string[] => reachedBy([node], steps, items).flatMap((item) => textOf(item) ?? []);
	const sameText = (a: readonly string[], b: readonly string[]): boolean => a.length === 1 && b.length === 1 && a[0] === b[0];
	const factsOf = (node: Node, container: Node): readonly HoldingFact[] => {
		const facts = (table.facts?.[node.$type] ?? []).filter((fact) => fact.container === container.$type);
		const holding: HoldingFact[] = [];
		const taken = new Set<number>();
		for (const fact of facts) {
			if (holding.some((held) => held.fact.name === fact.name)) continue;
			if (fact.own !== undefined && !holds(fact.own, subjectsOf([node]))) continue;
			const items = itemsIn(container, fact.items);
			const index = items.findIndex(
				(item, i) =>
					!taken.has(i) &&
					hasKind(item) &&
					holds(fact.test, subjectsOf([item])) &&
					(fact.same === undefined || sameText(textsAt(item, fact.same.item), textsAt(node, fact.same.node)))
			);
			if (index < 0) continue;
			taken.add(index);
			const spelled = fact.spelled === undefined || fact.same !== undefined ? undefined : textsAt(items[index] as Node, [fact.spelled]);
			holding.push({ fact, index, ...(spelled?.length === 1 ? { spelling: spelled[0]! } : {}) });
		}
		return holding;
	};
	const flagHolds = (value: Node | number, flag: string): boolean => {
		const plan = flags[typeof value === 'number' ? value : value.$type]?.[flag];
		return plan !== undefined && plan !== null && holds(plan, subjectsOf([value]));
	};
	const slotsOf = (node: Node): readonly (readonly [string, readonly unknown[]])[] =>
		(querySlots[node.$type] ?? []).map((row) => [row[0], itemsOf(node, row)] as const);
	const numbersIn = (value: unknown, kind: number, into: Set<number>): void => {
		if (Array.isArray(value)) for (const item of value) numbersIn(item, kind, into);
		else if (typeof value === 'object' && value !== null)
			for (const [key, held] of Object.entries(value)) {
				if (key === 'slots' && typeof held === 'object' && held !== null) {
					const number = (held as Readonly<Record<number, number>>)[kind];
					if (number !== undefined) into.add(number);
				} else numbersIn(held, kind, into);
			}
	};
	const readSlots = (node: Node, path: string, flagNames: readonly string[]): ReadonlySet<string> => {
		const kind = node.$type;
		const numbers = new Set<number>();
		for (const entry of table.entries[kind] ?? []) if (entry.path === path) numbersIn(entry.test, kind, numbers);
		for (const flag of flagNames) numbersIn(flags[kind]?.[flag], kind, numbers);
		return new Set((querySlots[kind] ?? []).flatMap(([accessor, number]) => (numbers.has(number) ? [accessor] : [])));
	};
	const NONE: ReadonlySet<string> = new Set();
	const NO_HOLDERS: readonly ModifierHolder[] = [];
	const tested = new Map<number, ReadonlyMap<string, ReadonlySet<string>>>();
	const testedBy = (kind: number): ReadonlyMap<string, ReadonlySet<string>> => {
		const known = tested.get(kind);
		if (known !== undefined) return known;
		const entries = table.entries[kind] ?? [];
		const paths = [...new Set(entries.map((entry) => entry.path))];
		const slotsAt = (path: string): Set<number> => {
			const numbers = new Set<number>();
			for (const entry of entries) if (entry.path === path) numbersIn(entry.test, kind, numbers);
			return numbers;
		};
		const own = new Map(paths.map((path) => [path, slotsAt(path)] as const));
		const others = new Map<string, ReadonlySet<string>>();
		for (const path of paths) {
			const numbers = new Set(paths.flatMap((other) => (other === path ? [] : [...own.get(other)!].filter((number) => !own.get(path)!.has(number)))));
			if (numbers.size > 0) others.set(path, new Set((querySlots[kind] ?? []).flatMap(([accessor, number]) => (numbers.has(number) ? [accessor] : []))));
		}
		tested.set(kind, others);
		return others;
	};
	const otherTested = (node: Node, path: string): ReadonlySet<string> => testedBy(node.$type).get(path) ?? NONE;
	const childSteps = new Map<number, readonly (readonly [flag: string, step: ChildStep])[]>();
	const childStepsOf = (kind: number): readonly (readonly [flag: string, step: ChildStep])[] => {
		const known = childSteps.get(kind);
		if (known !== undefined) return known;
		const found = Object.entries(flags[kind] ?? {}).flatMap(([flag, plan]) => (plan?.op === 'child' ? [[flag, plan] as const] : []));
		childSteps.set(kind, found);
		return found;
	};
	const flagHolders = (node: Node, flagNames: readonly string[]): readonly ModifierHolder[] => {
		const steps = childStepsOf(node.$type);
		if (steps.length === 0) return NO_HOLDERS;
		const set = steps.flatMap(([flag, step]) => (flagNames.includes(flag) ? [step] : []));
		if (set.length === 0) return NO_HOLDERS;
		return [...new Set(set.map((step) => step.slots[node.$type]))].flatMap((number) => {
			const row = querySlots[node.$type]?.find(([, n]) => n === number);
			if (row === undefined) return [];
			const claims = set.flatMap((step) => (step.slots[node.$type] === number && step.of.op === 'eq' ? [step.of] : []));
			return itemsOf(node, row)
				.filter(hasKind)
				.map((holder) => ({
					slot: row[0],
					holder,
					unclaimed: (querySlots[holder.$type] ?? []).map(
						(held) => [held[0], itemsOf(holder, held).filter((item) => !claims.some((claim) => claim.slots[holder.$type] === held[1] && textOf(item) === claim.text))] as const
					)
				}));
		});
	};
	const builtReadsAs = (path: string, node: Node): boolean => {
		const entries = (table.entries[node.$type] ?? []).filter((entry) => portablePathHasFacts(path, entry.path));
		if (entries.length === 0 || !entries.every(unplaced)) return true;
		return portablePathHasFacts(path, classify(node));
	};
	return { classify, factsOf, slotsOf, readSlots, otherTested, modifierHolders: flagHolders, modifierHolds: flagHolds, builtReadsAs, textOf };
}
