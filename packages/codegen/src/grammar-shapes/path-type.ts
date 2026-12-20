import type { GrammarRule, PrecRuleUnion } from '@sittir/model/grammar-json';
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

type PeelPrec<N> = N extends PrecRuleUnion ? PeelPrec<N['content']> : N;

type Container = { readonly type: 'SEQ' | 'CHOICE'; readonly members: readonly unknown[] };
type Field = { readonly type: 'FIELD'; readonly name: string; readonly content: unknown };
type Wrapper = {
	readonly type: 'ALIAS' | 'REPEAT' | 'REPEAT1' | 'TOKEN' | 'IMMEDIATE_TOKEN';
	readonly content: unknown;
};
type Symbol = { readonly type: 'SYMBOL'; readonly name: string };
type Leaf = { readonly type: 'STRING' };
type Opaque = { readonly type: '?' };

type Literal<N> = N extends { readonly type: 'STRING'; readonly value: infer V extends string } ? `"${V}"` : never;

type NoRules = Record<never, never>;

type Finds<N, K extends string, Rules, InField extends boolean, Entered extends string> = N extends PrecRuleUnion
	? Finds<N['content'], K, Rules, InField, Entered>
	: N extends Container
		? Finds<N['members'][number], K, Rules, InField, Entered>
		: N extends { readonly type: 'REPEAT' | 'REPEAT1' | 'TOKEN' | 'IMMEDIATE_TOKEN'; readonly content: infer C }
			? Finds<C, K, Rules, InField, Entered>
			: N extends Field
				? Finds<N['content'], K, Rules, true, Entered>
				: N extends Symbol
					? N['name'] extends K
						? InField extends true
							? never
							: true
						: N['name'] extends ParserHiddenName & keyof Rules
							? N['name'] extends Entered
								? never
								: Finds<Rules[N['name']], K, Rules, false, Entered | N['name']>
							: never
					: never;

type KindOf<S extends string> = S extends `(${infer Body})` ? (Body extends `${infer K} as ${string}` ? K : Body) : never;

type BodyOf<K extends string, Rules> = K extends keyof Rules ? Rules[K] : Leaf;

type MatchKind<N, S extends string, Rules> = S extends `(${string})` ? (true extends Finds<N, KindOf<S>, Rules, false, never> ? BodyOf<KindOf<S>, Rules> : never) : never;

type NamedFields<N, L extends string> = N extends PrecRuleUnion
	? NamedFields<N['content'], L>
	: N extends Field
		? N extends { readonly name: L }
			? N['content']
			: never
		: N extends Container
			? NamedFields<N['members'][number], L>
			: N extends { readonly type: 'REPEAT' | 'REPEAT1' | 'TOKEN' | 'IMMEDIATE_TOKEN'; readonly content: infer C }
				? NamedFields<C, L>
				: never;

type FieldBelow<P, S extends string> = S extends `${infer L}:` ? NamedFields<P, L> : never;

type FromEnd<M extends readonly unknown[], K extends number, Acc extends unknown[] = [0]> = M extends readonly [
	...infer Init,
	infer Last
]
	? Acc['length'] extends K
		? Last
		: FromEnd<Init, K, [...Acc, 0]>
	: never;

type StepMembers<M extends readonly unknown[], S extends string, Beyond> = S extends '_'
	? M[number]
	: S extends `-${infer K extends number}`
		? FromEnd<M, K> | Beyond
		: S extends `${number}`
			? S extends keyof M
				? M[S]
				: Beyond
			: S extends Literal<M[number]>
				? Leaf
				: never;

type Step<P, S extends string, Rules> = P extends Opaque
	? Opaque
	: P extends Container
	?
			| StepMembers<P['members'], S, P extends { readonly type: 'CHOICE' } ? Opaque : never>
			| MatchKind<P, S, Rules>
			| FieldBelow<P, S>
	: P extends Field
		? S extends '0' | '-1' | '_' | `${P['name']}:`
			? P['content']
			: S extends Literal<P['content']>
				? Leaf
				: MatchKind<P, S, Rules>
		: P extends { readonly type: 'TOKEN' | 'IMMEDIATE_TOKEN'; readonly content: unknown }
			? S extends `${number}`
				? P['content'] | Opaque
				: S extends '-1' | '_'
					? P['content']
					: S extends Literal<P['content']>
						? Leaf
						: FieldBelow<P, S>
		: P extends Wrapper
			? S extends '0' | '-1' | '_'
				? P['content']
				: S extends Literal<P['content']>
					? Leaf
					: S extends `(${string})`
						? P extends { readonly type: 'ALIAS' }
							? never
							: MatchKind<P, S, Rules>
						: FieldBelow<P, S>
			: P extends Symbol
				? MatchKind<P, S, Rules>
				: never;

export type Segments<P extends string> = P extends `"${infer Lit}"/${infer Rest}`
	? [`"${Lit}"`, ...Segments<Rest>]
	: P extends `"${infer Lit}"`
		? [`"${Lit}"`]
		: P extends `${infer Seg}/${infer Rest}`
			? [Seg, ...Segments<Rest>]
			: [P];

type MintedLabel<N, S extends string, Rest extends string[], Minted extends string, Rules> = S extends `${infer L}:`
	? [L] extends [Minted]
		? PeelPrec<N> extends Field
			? false
			: Walk<N, Rest, Minted, Rules>
		: false
	: false;

type Walk<N, Segs extends readonly string[], Minted extends string, Rules> = Segs extends readonly [infer S extends string, ...infer Rest extends string[]]
	? (Step<PeelPrec<N>, S, Rules> extends infer C ? ([C] extends [never] ? false : Walk<C, Rest, Minted, Rules>) : never) | MintedLabel<N, S, Rest, Minted, Rules>
	: true;

export type IsPath<N, P extends string, Minted extends string = never, Rules = NoRules> = P extends '.'
	? true
	: true extends Walk<N, Segments<P>, Minted, Rules>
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
