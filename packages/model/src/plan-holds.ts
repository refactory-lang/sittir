import type { ItemPlace, QueryPlan, QuerySubject, SameText, SlotSubject, StepAnchor } from '@semmetree/types/query-plan';

function fail(message: string): never {
	throw new TypeError(message);
}

const NO_TYPES = (): never => fail('query: an is plan tests node types, and this caller reads none');

const NO_CHILDREN = (): never => fail('query: a child plan tests a node\'s children, and this caller reads none');

const NO_EMPTY = (): never => fail('query: an absent plan tests whether a node has a slot that holds nothing, and this caller reads none');

const NO_COUNT = (): never => fail('query: a count plan counts a slot\'s values, and this caller reads none');

const NO_DELIMITERS = (): never => fail('query: a delimiter plan tests a list\'s delimiter flags, and this caller reads none');

export interface PlanSubjects {
	readonly texts: (subject: QuerySubject & ItemPlace) => readonly string[];
	readonly types?: (subject: QuerySubject) => readonly number[];
	readonly children?: (subject: SlotSubject & ItemPlace) => readonly (PlanSubjects | undefined)[];
	readonly empty?: (subject: SlotSubject) => boolean;
	readonly count?: (subject: SlotSubject) => number | undefined;
	readonly delimiters?: () => readonly number[];
}

export function holds(plan: QueryPlan<QuerySubject>, subjects: PlanSubjects): boolean {
	const { texts, types = NO_TYPES, children = NO_CHILDREN, empty = NO_EMPTY, count = NO_COUNT, delimiters = NO_DELIMITERS } = subjects;
	switch (plan.op) {
		case 'eq':
			return texts(plan).includes(plan.text);
		case 'match': {
			const pattern = new RegExp(plan.pattern, 'u');
			return texts(plan).some((text) => pattern.test(text));
		}
		case 'present':
			return subjects.count === undefined ? texts(plan).length > 0 : (count(plan) ?? 0) > 0;
		case 'absent':
			return empty(plan);
		case 'count': {
			const held = count(plan);
			return held !== undefined && held >= plan.min && (plan.below === undefined || held < plan.below);
		}
		case 'delimiter':
			return delimiters().some((stamped) => (stamped & plan.delimiter) !== 0);
		case 'is':
			return types(plan).some((type) => plan.types.includes(type));
		case 'child': {
			const { same } = plan;
			const tested = anchoredValues(plan.anchor === undefined ? children(plan) : children(plan).filter((child) => child !== undefined), plan.anchor);
			return tested.some((child) => child !== undefined && holds(plan.of, child) && (same === undefined || agree(same, child, subjects)));
		}
		case 'not':
			return !holds(plan.of, subjects);
		case 'and':
			return plan.of.every((p) => holds(p, subjects));
		case 'or':
			return plan.of.some((p) => holds(p, subjects));
	}
}

function textsAt(subjects: PlanSubjects | undefined, [step, ...rest]: readonly SlotSubject[]): readonly string[] {
	if (subjects === undefined || step === undefined) return [];
	return rest.length === 0 ? subjects.texts(step) : (subjects.children ?? NO_CHILDREN)(step).flatMap((child) => textsAt(child, rest));
}

export const sameText = (a: readonly string[], b: readonly string[]): boolean => a.length === 1 && b.length === 1 && a[0] === b[0];

const agree = ({ item, node }: SameText, held: PlanSubjects, holder: PlanSubjects): boolean => sameText(textsAt(held, item), textsAt(holder, node));

export function anchoredValues<T>(items: readonly T[], anchor: StepAnchor | undefined): readonly T[];
export function anchoredValues<T>(items: T, anchor: StepAnchor | undefined): T;
export function anchoredValues(items: unknown, anchor: StepAnchor | undefined): unknown {
	return !Array.isArray(items) || anchor === undefined ? items : anchor === 'first' ? items.slice(0, 1) : anchor === 'last' ? items.slice(-1) : anchor === 'rest' ? items.slice(1) : items.length === 1 ? items : [];
}

export interface PlanItems<N> {
	readonly isNode: (item: unknown) => item is N;
	readonly isChild: (item: unknown) => boolean;
	readonly itemsIn: (node: N, subject: SlotSubject) => readonly unknown[] | undefined;
	readonly textOf: (item: unknown) => string | undefined;
	readonly typeOf: (item: unknown) => readonly number[];
	readonly delimiterOf: (item: unknown) => readonly number[];
}

const itemsAt = (items: readonly unknown[], at: number | undefined): readonly unknown[] => (at === undefined ? items : items.slice(at, at === -1 ? undefined : at + 1));

export function planSubjects<N>(reached: readonly unknown[], items: PlanItems<N>): PlanSubjects {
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
