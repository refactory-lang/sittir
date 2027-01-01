import type { SeqRule, ChoiceRule, FieldRule, RepeatRule, Repeat1Rule, TokenRule, AliasRule, SymbolRule, StringRule, PrecRule, PrecLeftRule, PrecRightRule, PrecDynamicRule, ReservedRule, ImmediateTokenRule, BlankRule, EofRule } from '@semmetree/model/grammar-json';
import type { AuthoringRule, ToGrammarRule, AuthoringRulesToRules } from '../grammar-shapes/authoring-rule.ts';
import type { GrammarResult } from './enrich.ts';
import type { LayerOptions, PendingBase } from './layer.ts';

declare global {
	function grammar<B>(base: PendingBase<B>, options: LayerOptions<B>): GrammarResult;

	function seq<M extends readonly AuthoringRule[]>(...members: M): SeqRule<AuthoringRulesToRules<M>>;
	function choice<M extends readonly AuthoringRule[]>(...members: M): ChoiceRule<AuthoringRulesToRules<M>>;
	function field<const N extends string, R extends AuthoringRule>(name: N, rule: R): FieldRule<N, ToGrammarRule<R>>;
	function optional<R extends AuthoringRule>(rule: R): ChoiceRule<[ToGrammarRule<R>, BlankRule]>;
	function repeat<R extends AuthoringRule>(rule: R): RepeatRule<ToGrammarRule<R>>;
	function repeat1<R extends AuthoringRule>(rule: R): Repeat1Rule<ToGrammarRule<R>>;

	declare const token: {
		<R extends AuthoringRule>(rule: R): TokenRule<ToGrammarRule<R>>;
		immediate<R extends AuthoringRule>(rule: R): ImmediateTokenRule<ToGrammarRule<R>>;
	};

	declare const prec: {
		<R extends AuthoringRule>(value: number | string, rule: R): PrecRule<ToGrammarRule<R>>;
		left<R extends AuthoringRule>(rule: R): PrecLeftRule<ToGrammarRule<R>>;
		left<R extends AuthoringRule>(value: number | string, rule: R): PrecLeftRule<ToGrammarRule<R>>;
		right<R extends AuthoringRule>(rule: R): PrecRightRule<ToGrammarRule<R>>;
		right<R extends AuthoringRule>(value: number | string, rule: R): PrecRightRule<ToGrammarRule<R>>;
		dynamic<R extends AuthoringRule>(value: number, rule: R): PrecDynamicRule<ToGrammarRule<R>>;
	};

	function reserved<R extends AuthoringRule>(contextName: string, rule: R): ReservedRule<ToGrammarRule<R>>;

	function alias<R extends AuthoringRule, V extends string>(
		rule: R,
		value: V | SymbolRule<V>
	): AliasRule<V, ToGrammarRule<R>>;

	function sym<N extends string>(name: N): SymbolRule<N>;

	function string<const S extends string>(value: S): StringRule<S>;
	function indent(): StringRule<string>;
	function dedent(): StringRule<string>;

	function blank(): BlankRule;
	function eof(): EofRule;
}

export {};
