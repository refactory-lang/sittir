import type { RuleId } from './rule.ts';
import type { SeamRole } from './spacing.ts';

export interface JoinFacts {
	readonly joinsNext: ReadonlySet<RuleId>;
	readonly joinsPrevious: ReadonlySet<RuleId>;
	readonly joinsNextKinds: ReadonlySet<string>;
	readonly pairs: readonly string[];
	readonly seamIds: ReadonlyMap<string, ReadonlySet<RuleId>>;
	readonly tight: ReadonlyMap<RuleId, ReadonlySet<SeamRole>>;
	readonly tightAfter: ReadonlyMap<RuleId, ReadonlySet<RuleId>>;
}

export const NO_JOINS: JoinFacts = {
	joinsNext: new Set(),
	joinsPrevious: new Set(),
	joinsNextKinds: new Set(),
	pairs: [],
	seamIds: new Map(),
	tight: new Map(),
	tightAfter: new Map()
};
