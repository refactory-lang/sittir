import type { GrammarRule, PatternRule, StringRule } from '@semmetree/model/grammar-json';

export type AuthoringRule = GrammarRule | string | RegExp;

export type ToGrammarRule<S extends string | RegExp | GrammarRule> = S extends string
	? StringRule<S>
	: S extends RegExp
		? PatternRule<string>
		: S extends GrammarRule
			? S
			: S;

export type AuthoringRulesToRules<M extends readonly AuthoringRule[]> = M extends readonly [
	infer Head extends AuthoringRule,
	...infer Rest extends AuthoringRule[]
]
	? [ToGrammarRule<Head>, ...AuthoringRulesToRules<Rest>]
	: [];
