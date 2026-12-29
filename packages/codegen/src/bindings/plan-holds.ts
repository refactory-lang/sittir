import { anchoredValues } from '@sittir/common/portable/utils';
import type { ItemPlace, QueryPlan, QuerySubject, SlotSubject } from '@sittir/types/query-plan';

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
		case 'child':
			return anchoredValues(plan.anchor === undefined ? children(plan) : children(plan).filter((child) => child !== undefined), plan.anchor).some((child) => child !== undefined && holds(plan.of, child));
		case 'not':
			return !holds(plan.of, subjects);
		case 'and':
			return plan.of.every((p) => holds(p, subjects));
		case 'or':
			return plan.of.some((p) => holds(p, subjects));
	}
}
