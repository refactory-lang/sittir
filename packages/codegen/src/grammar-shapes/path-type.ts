import type { GrammarRule } from '@sittir/model/grammar-json';
import type { FieldPlaceholder } from '../dsl/primitives/field.ts';
import type { VariantPlaceholder } from '../dsl/primitives/variant.ts';
import type { AliasPlaceholder } from '../dsl/primitives/alias.ts';
import type { RulePlaceholder } from '../dsl/primitives/rule.ts';
import type { ArmDefaultPlaceholder } from '../dsl/primitives/arm.ts';
import type { FlattenPlaceholder } from '../dsl/primitives/flatten.ts';
import type { RegexPlaceholder } from '../dsl/primitives/regex.ts';
import type { LeadPlaceholder } from '../dsl/primitives/lead.ts';
import type { NarrowPlaceholder } from '../dsl/primitives/narrow.ts';
import type { MergePlaceholder } from '../dsl/primitives/merge.ts';
import type { RenamePlaceholder } from '../dsl/primitives/rename.ts';
import type { RefinePlaceholder } from '../dsl/primitives/refine.ts';
import type { FieldLike } from '../types/runtime-shapes.ts';
import type { ReplacingFn } from '@sittir/model/transform';
import type { ParserHiddenName } from '@sittir/model/rule-patterns';

type Prec = { readonly type: 'PREC' | 'PREC_LEFT' | 'PREC_RIGHT' | 'PREC_DYNAMIC'; readonly content: unknown };
type Container = { readonly type: 'SEQ' | 'CHOICE'; readonly members: readonly unknown[] };
type Field = { readonly type: 'FIELD'; readonly name: string; readonly content: unknown };
type Wrapper = { readonly type: 'OPTIONAL' | 'REPEAT' | 'REPEAT1' | 'FIELD' | 'TOKEN' | 'IMMEDIATE_TOKEN'; readonly content: unknown };
type Alias = { readonly type: 'ALIAS'; readonly content: unknown };
type Symbol = { readonly type: 'SYMBOL'; readonly name: string };
type LiftSymbol = Symbol & { readonly annotations: { readonly symbolSource: 'group-lift' } };
type VisibleGroupAlias = Alias & { readonly annotations: { readonly aliasSource: 'visible-group' } };
type EnrichedField = Field & { readonly annotations: { readonly fieldSource: 'enriched' } };
type ShownAlias = { readonly type: 'ALIAS'; readonly named: true; readonly value: string; readonly content: Symbol };

type NoRules = Record<never, never>;

type Unseen = { readonly type: 'UNSEEN' };

export type WithUnseenRules<Rules, Names extends PropertyKey> = { readonly [K in keyof Rules]: K extends Names ? Unseen : Rules[K] };

type PeelPrec<N> = N extends Prec ? PeelPrec<N['content']> : N;

type RuleOf<K, Rules> = K extends keyof Rules ? Rules[K] : never;

type AllPass<R> = [R] extends [never] ? false : false extends R ? false : true;

type AnyPasses<R> = true extends R ? true : false;

type FromEnd<M extends readonly unknown[], K extends number, Acc extends unknown[] = [0]> = M extends readonly [...infer Init, infer Last]
	? Acc['length'] extends K
		? Last
		: FromEnd<Init, K, [...Acc, 0]>
	: never;

type MemberAt<M extends readonly unknown[], S extends string> = S extends `-${infer K extends number}` ? FromEnd<M, K> : S extends `${number}` & keyof M ? M[S] : never;

type FirstLiteral<M extends readonly unknown[], T extends string> = M extends readonly [infer H, ...infer R]
	? H extends { readonly type: 'STRING'; readonly value: T }
		? H
		: FirstLiteral<R, T>
	: never;

type Apply<N, Segs extends readonly string[], Minted extends string, Rules> = [N] extends [never] ? false : ApplyAt<PeelPrec<N>, Segs, Minted, Rules>;

type ApplyAt<N, Segs extends readonly string[], Minted extends string, Rules> = Segs extends readonly []
	? true
	: N extends Unseen
		? true
		: N extends LiftSymbol
		? Apply<RuleOf<N['name'], Rules>, Segs, Minted, Rules>
		: N extends VisibleGroupAlias
			? Apply<N['content'], Segs, Minted, Rules>
			: Segs extends readonly [infer S extends string, ...infer Rest extends string[]]
				? AnyPasses<Step<N, S, Rest, Minted, Rules> | MintedLabel<N, S, Rest, Minted, Rules>>
				: never;

type Step<N, S extends string, Rest extends readonly string[], Minted extends string, Rules> = S extends `"${string}"`
	? PositionalStep<N, S, Rest, Minted, Rules>
	: S extends `(${infer Body})`
		? Body extends `${infer K} as ${string}`
			? AllPass<KindMatches<N, K, true, Rest, Minted, Rules, false, never>>
			: AllPass<KindMatches<N, Body, false, Rest, Minted, Rules, false, never>>
		: S extends `${infer L}:`
			? FieldStep<N, L, Rest, Minted, Rules>
			: PositionalStep<N, S, Rest, Minted, Rules>;

type PositionalStep<N, S extends string, Rest extends readonly string[], Minted extends string, Rules> = N extends Container
	? S extends '_'
		? AnyPasses<Apply<N['members'][number], Rest, Minted, Rules>>
		: S extends `"${infer T}"`
			? Apply<FirstLiteral<N['members'], T>, Rest, Minted, Rules>
			: Apply<MemberAt<N['members'], S>, Rest, Minted, Rules>
	: N extends Wrapper | Alias
		? S extends '_' | '0' | '-1'
			? Apply<N['content'], Rest, Minted, Rules>
			: S extends `"${infer T}"`
				? N['content'] extends { readonly type: 'STRING'; readonly value: T }
					? Apply<N['content'], Rest, Minted, Rules>
					: false
				: false
		: false;

type FieldStep<N, L extends string, Rest extends readonly string[], Minted extends string, Rules> = N extends Field
	? N['name'] extends L
		? Apply<N['content'], Rest, Minted, Rules>
		: false
	: AllPass<FieldMatches<N, L, Rest, Minted, Rules, never>>;

type FieldMatches<N, L extends string, Rest extends readonly string[], Minted extends string, Rules, Seen extends string> = N extends Unseen
	? true
	: N extends Prec
	? FieldMatches<N['content'], L, Rest, Minted, Rules, Seen>
	: N extends LiftSymbol
		? N['name'] extends Seen
			? never
			: FieldMatches<RuleOf<N['name'], Rules>, L, Rest, Minted, Rules, Seen | N['name']>
		: N extends Field
			? N['name'] extends L
				? Apply<N['content'], Rest, Minted, Rules>
				: never
			: N extends Container
				? FieldMatches<N['members'][number], L, Rest, Minted, Rules, Seen>
				: N extends Wrapper
					? FieldMatches<N['content'], L, Rest, Minted, Rules, Seen>
					: never;

type Entered<K extends string, As extends boolean, Rest extends readonly string[], Minted extends string, Rules> = [Rest, As] extends [readonly [], false]
	? true
	: K extends keyof Rules
		? Apply<Rules[K], Rest, Minted, Rules>
		: false;

type KindMatches<N, K extends string, As extends boolean, Rest extends readonly string[], Minted extends string, Rules, InField extends boolean, Seen extends string> = N extends Unseen
	? true
	: N extends Prec
	? KindMatches<N['content'], K, As, Rest, Minted, Rules, InField, Seen>
	: N extends LiftSymbol
		? N['name'] extends Seen
			? never
			: KindMatches<RuleOf<N['name'], Rules>, K, As, Rest, Minted, Rules, InField, Seen | N['name']>
		: N extends Symbol
			? N['name'] extends K
				? InField extends true
					? never
					: Entered<K, As, Rest, Minted, Rules>
				: N['name'] extends ParserHiddenName & keyof Rules
					? N['name'] extends Seen
						? never
						: KindMatches<Rules[N['name']], K, As, Rest, Minted, Rules, false, Seen | N['name']>
					: never
			: N extends ShownAlias
				? N['value'] extends K
					? InField extends true
						? never
						: Entered<N['content']['name'], As, Rest, Minted, Rules>
					: never
				: N extends Field
					? KindMatches<N['content'], K, As, Rest, Minted, Rules, InField extends true ? true : N extends EnrichedField ? false : true, Seen>
					: N extends Wrapper
						? KindMatches<N['content'], K, As, Rest, Minted, Rules, InField, Seen>
						: N extends Container
							? KindMatches<N['members'][number], K, As, Rest, Minted, Rules, InField, Seen>
							: never;

export type Segments<P extends string> = P extends `"${infer Lit}"/${infer Rest}`
	? [`"${Lit}"`, ...Segments<Rest>]
	: P extends `"${infer Lit}"`
		? [`"${Lit}"`]
		: P extends `${infer Seg}/${infer Rest}`
			? [Seg, ...Segments<Rest>]
			: [P];

type MintedLabel<N, S extends string, Rest extends readonly string[], Minted extends string, Rules> = S extends `${infer L}:`
	? [L] extends [Minted]
		? PeelPrec<N> extends Field
			? Apply<PeelPrec<N>['content'], Rest, Minted, Rules>
			: Apply<N, Rest, Minted, Rules>
		: never
	: never;

export type IsPath<N, P extends string, Minted extends string = never, Rules = NoRules> = P extends '.'
	? true
	: true extends Apply<N, Segments<P>, Minted, Rules>
		? true
		: false;

export type TransformPatchValue =
	| RuleOrLiteral
	| GrammarRule
	| FieldPlaceholder
	| FieldLike
	| VariantPlaceholder
	| AliasPlaceholder
	| RulePlaceholder
	| ArmDefaultPlaceholder
	| FlattenPlaceholder
	| RegexPlaceholder
	| NarrowPlaceholder
	| LeadPlaceholder
	| RenamePlaceholder
	| MergePlaceholder
	| RefinePlaceholder
	| ReplacingFn;

export type TransformPatchMap = Partial<Record<string, TransformPatchValue>>;
