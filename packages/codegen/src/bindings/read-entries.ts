import { vocabularyNamespaces } from '@semmetree/common/portable';
import { kindOfPath, pathHasFacts } from '@semmetree/model/path-facts';
import type { PortableCondition, PortableReadEntry } from '@semmetree/model/portable-read-table';
import type { PortableStep, QueryPlan, QuerySubject } from '@semmetree/types/query-plan';
import { anchoredValues, holds, planSubjects, type PlanItems } from '@semmetree/model/plan-holds';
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

function reachedBy<N>(from: readonly unknown[], steps: readonly PortableStep[], { isNode, itemsIn }: PlanItems<N>): readonly unknown[] {
	return steps.reduce<readonly unknown[]>((reached, step) => reached.filter(isNode).flatMap((node) => anchoredValues(itemsIn(node, step) ?? [], step.anchor)), from);
}

const conditionHolds = <N>(condition: PortableCondition, value: unknown, items: PlanItems<N>): boolean => holds(condition.plan, planSubjects(reachedBy([value], condition.via, items), items));

export function entriesHolding<E extends Pick<PortableReadEntry, 'path' | 'test' | 'refines'>, N>(entries: readonly E[], value: unknown, items: PlanItems<N>): readonly E[] {
	const holding = entries.filter((entry) => entry.test.every((condition) => conditionHolds(condition, value, items)));
	return holding.filter((entry) => !holding.some((other) => refinedBy(other, entry)));
}
