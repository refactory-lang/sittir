import { ALIAS, SYMBOL } from '@semmetree/model/rule-types';
import type { Rule } from '@semmetree/model/rule';

export function isAliasMintedRef(rule: Rule<'link'>, rules: Record<string, Rule<'link'>>): boolean {
	if (rule.type === ALIAS) return true;
	if (rule.type === SYMBOL) return !(rule.name in rules);
	return false;
}
