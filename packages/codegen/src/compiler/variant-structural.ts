import { ALIAS, SYMBOL } from '@sittir/model/rule-types';
import type { Rule } from '@sittir/model/rule';

export function isAliasMintedRef(rule: Rule<'link'>, rules: Record<string, Rule<'link'>>): boolean {
	if (rule.type === ALIAS) return true;
	if (rule.type === SYMBOL) return !(rule.name in rules);
	return false;
}
