import type { RuleId } from './rule.ts';

export const RULE_ID_SCHEME = 'rule:';

export function ruleIdOwner(id: RuleId): string {
	return decodeURIComponent(id.slice(RULE_ID_SCHEME.length, id.indexOf(':', RULE_ID_SCHEME.length)));
}
