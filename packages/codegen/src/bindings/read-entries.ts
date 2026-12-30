import { vocabularyNamespaces } from '@sittir/common/portable';
import { anchoredValues } from '@sittir/common/portable/utils';
import { kindOfPath, pathHasFacts } from '@sittir/model/path-facts';
import type { PortableCondition, PortableReadEntry } from '@sittir/model/portable-read-table';
import type { ItemPlace, PortableStep, QueryPlan, QuerySubject, SlotSubject } from '@sittir/types/query-plan';
import { holds, type PlanSubjects } from './plan-holds.ts';
import { vocabularyNestedValues } from './vocabulary-nested-values.ts';

const namespaces: ReadonlySet<string> = new Set(vocabularyNamespaces);
const nestedValues: ReadonlySet<string> = new Set(vocabularyNestedValues);

export const portableKindOfPath = (path: string): string => kindOfPath(namespaces, path);

export const portablePathHasFacts = (path: string, read: string | undefined): boolean => pathHasFacts(namespaces, path, read, nestedValues);

export const portableRowHasFacts = (path: string, targets: readonly string[] | undefined, read: string | undefined): boolean =>
	portablePathHasFacts(path, read) || (targets ?? []).some((target) => portablePathHasFacts(target, read));

type Placement = Pick<PortableReadEntry, 'path' | 'refines'> & { readonly within: readonly unknown[]; readonly test: readonly Pick<PortableCondition, 'up'>[] };

const refinedBy = (by: Pick<PortableReadEntry, 'refines'>, entry: Pick<PortableReadEntry, 'path'>): boolean => by.refines?.includes(entry.path) === true;

const unplaced = (entry: Placement): boolean => entry.within.length === 0 && entry.test.every((condition) => condition.up === 0);

export function readableEntries<E extends Placement>(entries: readonly E[]): readonly E[] {
	const candidates = entries.filter(unplaced);
	const always = (entry: E): boolean => entry.test.length === 0;
	const readable: E[] = [];
	for (const entry of candidates) {
		if (candidates.some((other) => always(other) && refinedBy(other, entry))) continue;
		readable.push(entry);
		if (always(entry) && !candidates.some((other) => refinedBy(other, entry))) break;
	}
	return readable;
}

const readsItself = (plan: QueryPlan<QuerySubject>): boolean => {
	switch (plan.op) {
		case 'eq':
		case 'match':
		case 'is':
			return 'self' in plan;
		case 'present':
		case 'absent':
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

export const decidesKindId = (entry: PortableReadEntry): boolean => entry.test.every((condition) => condition.via.length === 0 && readsItself(condition.plan));

export interface PlanItems<N> {
	readonly isNode: (item: unknown) => item is N;
	readonly isChild: (item: unknown) => boolean;
	readonly itemsIn: (node: N, subject: SlotSubject) => readonly unknown[] | undefined;
	readonly textOf: (item: unknown) => string | undefined;
	readonly typeOf: (item: unknown) => readonly number[];
	readonly delimiterOf: (item: unknown) => readonly number[];
}

function reachedBy<N>(from: readonly unknown[], steps: readonly PortableStep[], { isNode, itemsIn }: PlanItems<N>): readonly unknown[] {
	return steps.reduce<readonly unknown[]>((reached, step) => reached.filter(isNode).flatMap((node) => anchoredValues(itemsIn(node, step) ?? [], step.anchor)), from);
}

const itemsAt = (items: readonly unknown[], at: number | undefined): readonly unknown[] => (at === undefined ? items : items.slice(at, at === -1 ? undefined : at + 1));

function planSubjects<N>(reached: readonly unknown[], items: PlanItems<N>): PlanSubjects {
	const { isNode, isChild, itemsIn, textOf, typeOf, delimiterOf } = items;
	const listsIn = (subject: SlotSubject): readonly (readonly unknown[])[] =>
		reached
			.filter(isNode)
			.map((node) => itemsIn(node, subject))
			.filter((held) => held !== undefined);
	const subjects = (subject: QuerySubject & ItemPlace): readonly unknown[] => ('self' in subject ? reached : listsIn(subject).flatMap((held) => itemsAt(held, subject.at)));
	return {
		texts: (subject) => subjects(subject).flatMap((item) => textOf(item) ?? []),
		types: (subject) => subjects(subject).flatMap(typeOf),
		children: (subject) => subjects(subject).filter((item) => item === null || isChild(item)).map((child) => (child === null ? undefined : planSubjects([child], items))),
		empty: (subject) => listsIn(subject).some((held) => held.length === 0),
		count: (subject) => {
			const lists = listsIn(subject);
			return lists.length === 0 ? undefined : lists.flat().length;
		},
		delimiters: () => reached.flatMap(delimiterOf)
	};
}

const conditionHolds = <N>(condition: PortableCondition, value: unknown, items: PlanItems<N>): boolean => holds(condition.plan, planSubjects(reachedBy([value], condition.via, items), items));

export function entriesHolding<E extends Pick<PortableReadEntry, 'path' | 'test' | 'refines'>, N>(entries: readonly E[], value: unknown, items: PlanItems<N>): readonly E[] {
	const holding = entries.filter((entry) => entry.test.every((condition) => conditionHolds(condition, value, items)));
	return holding.filter((entry) => !holding.some((other) => refinedBy(other, entry)));
}
