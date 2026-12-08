import { ALIAS, SYMBOL } from '../types/rule-types.ts';
import type { Rule } from '../types/rule.ts';

export function isAliasMintedRef(rule: Rule<'link'>, rules: Record<string, Rule<'link'>>): boolean {
	if (rule.type === ALIAS) return true;
	if (rule.type === SYMBOL) return !(rule.name in rules);
	return false;
}
