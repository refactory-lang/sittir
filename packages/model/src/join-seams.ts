import type { RuleId } from './rule.ts';
import type { SeamRole } from './spacing.ts';

export interface CommentSides {
	readonly leading: ReadonlySet<string>;
	readonly trailing: ReadonlySet<string>;
}

export interface JoinFacts {
	readonly joinsNext: ReadonlySet<RuleId>;
	readonly nextEnds: ReadonlyMap<RuleId, string>;
	readonly joinsPrevious: ReadonlySet<RuleId>;
	readonly joinsNextKinds: ReadonlySet<string>;
	readonly joinsNextTokens: ReadonlySet<string>;
	readonly pairs: readonly string[];
	readonly seamIds: ReadonlyMap<string, ReadonlySet<RuleId>>;
	readonly tight: ReadonlyMap<RuleId, ReadonlySet<SeamRole>>;
	readonly tightAfter: ReadonlyMap<RuleId, ReadonlySet<RuleId>>;
	readonly commentSides: ReadonlyMap<string, CommentSides>;
}

export const NO_JOINS: JoinFacts = {
	joinsNext: new Set(),
	nextEnds: new Map(),
	joinsPrevious: new Set(),
	joinsNextKinds: new Set(),
	joinsNextTokens: new Set(),
	pairs: [],
	seamIds: new Map(),
	tight: new Map(),
	tightAfter: new Map(),
	commentSides: new Map()
};
