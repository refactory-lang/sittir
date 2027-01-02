import type { LeafLiteral, NodeMarker } from '../index.ts';
import type { Commented, NamedModifiers } from './utils.ts';

export interface GrammarMap {
	readonly features: object;
	readonly overrides: { readonly [path: string]: { readonly [member: string]: unknown } };
	readonly inputs: object;
	readonly nodes: object;
	readonly modifiers: object;
	readonly facts: object;
	readonly decided: object;
	readonly narrowings: object;
	readonly wrappers: object;
	readonly tails: object;
	readonly bareTexts: object;
	readonly onlyTexts: object;
	readonly words: object;
	readonly refusedWords: object;
	readonly rootRefusedWords: object;
}

export interface Contract<F extends object> extends GrammarMap {
	readonly composed: true;
	readonly features: F;
	readonly overrides: {};
	readonly inputs: { readonly [P in keyof TextPaths['texts'] | TextValued<Contract<F>>]: string };
	readonly nodes: {};
	readonly modifiers: {};
	readonly facts: {};
	readonly decided: {};
	readonly narrowings: {};
	readonly wrappers: {};
	readonly tails: {};
	readonly bareTexts: {};
	readonly onlyTexts: {};
	readonly words: {};
	readonly refusedWords: {};
	readonly rootRefusedWords: {};
}

export interface Paths<G extends GrammarMap> {}

type TextValued<G extends GrammarMap> = { readonly [P in keyof Paths<G>]-?: Paths<G>[P] extends { readonly $value: string } ? P : never }[keyof Paths<G>];

export interface TextPaths {
	readonly texts: {
		readonly 'clause.case.label.default': string;
		readonly 'clause.import.wildcard': string;
		readonly 'expression.meta': string;
		readonly 'identifier.simple': string;
		readonly 'statement.break': string;
		readonly 'statement.continue': string;
	};
}

export interface UnmappedKinds {}

export type Unmapped<K extends string = string> = K extends keyof UnmappedKinds
	? UnmappedKinds[K]
	: { readonly $type: number };

export type NamespaceOf<P> = P extends `${infer Namespace}.${string}` ? Namespace : P;

type OverrideAt<G extends GrammarMap, P extends string, M extends string> = [P] extends [keyof G['overrides']]
	? [M] extends [keyof G['overrides'][P]]
		? [G['overrides'][P][M]]
		: []
	: [];

type NodeOf<I, Bound, Parsed> = I extends keyof Bound ? Bound[I] | (I extends keyof Parsed ? Parsed[I] : never) : never;

export type NodesOf<Ids, Bound, Parsed> = { readonly [P in keyof Ids]: NodeOf<Ids[P], Bound, Parsed> };

export type NodesAt<G extends GrammarMap, P> = P extends keyof G['nodes'] ? G['nodes'][P] : never;

type LeafOf<N> = N extends NodeMarker & { readonly $type: infer Id extends number; $text(): string } ? LeafLiteral<Id> : never;

/**
 * The nodes a slot takes for the path `P`: a parsed or built one, and what the builder of a leaf returns, as `build.identifier('a')` does.
 *
 * @typeParam G - the language's map.
 * @typeParam P - the path.
 */
export type NodeInput<G extends GrammarMap, P> = NodesAt<G, P> | LeafOf<NodesAt<G, P>>;

type NodesOfAny<G extends GrammarMap, D> = D extends { readonly $path: infer P } ? NodesAt<G, P> : never;

type NodesNarrowed<G extends GrammarMap, N, D> = D extends { readonly $path: infer P } ? (P extends keyof N ? N[P] : NodesAt<G, P>) : never;

type NodesIn<G extends GrammarMap, H, M, D> = {} extends G['narrowings']
	? NodesOfAny<G, D>
	: H extends keyof G['narrowings']
		? M extends keyof G['narrowings'][H]
			? NodesNarrowed<G, G['narrowings'][H][M], D>
			: NodesOfAny<G, D>
		: NodesOfAny<G, D>;

type NodeArm<G extends GrammarMap, H, M, D> = {} extends G['nodes'] ? Unmapped : NodesIn<G, H, M, D>;

export type TextInput<G extends GrammarMap, P> = P extends keyof G['inputs'] ? Extract<G['inputs'][P], string> : never;

export type Valued<G extends GrammarMap, D> = D extends { readonly $path: infer P; readonly $value: string } ? TextInput<G, P> : never;

export type OnlyText<G extends GrammarMap, P> = P extends keyof G['onlyTexts'] ? G['onlyTexts'][P] : never;

export interface Outside<N extends string> {
	readonly $path: `${N}.${string}`;
	readonly $outside: never;
}

type Held<G extends GrammarMap, D> = D extends { readonly $missing: unknown }
	? HeldMissing<G, D>
	: D extends { readonly $path: infer P }
		? HeldAt<G, P, D>
		: D;

type HeldMissing<G extends GrammarMap, D> = G extends { readonly composed: true } ? never : {} extends G['nodes'] ? D : never;

type HeldAt<G extends GrammarMap, P, D> =
	| (G extends { readonly composed: true }
			? P extends keyof Paths<G>
				? Paths<G>[P] extends { readonly $missing: unknown }
					? Outsides[NamespaceOf<P> & keyof Outsides]
					: D
				: D
			: {} extends G['nodes']
				? D
				: P extends keyof G['nodes']
					? D
					: never)
	| (D extends { readonly $value: string } ? TextInput<G, P> : never);

type Outsides = { readonly [N in NamespaceOf<keyof Paths<GrammarMap>>]: Outside<N> };

export type AnyOutside = Outsides[keyof Outsides];

export type Slot<G extends GrammarMap, P extends string, M extends string, D> =
	OverrideAt<G, P, M> extends [infer O] ? O : NamedModifiers<G, Held<G, D>> | NodeArm<G, P, M, D>;

export type Text<G extends GrammarMap, P extends string> = OverrideAt<G, P, '$text'> extends [infer O] ? O : string;

export interface Form<R extends PropertyKey = never, A extends PropertyKey = never, M extends object = {}, N extends PropertyKey = never, T extends PropertyKey = never, O extends PropertyKey = never> {
	readonly required: R;
	readonly absent: A;
	readonly members: M;
	readonly nonEmpty: N;
	readonly twoOrMore: T;
	readonly atMostOne: O;
}

type FormsAt<G extends GrammarMap, P> = [P] extends [keyof G['overrides']]
	? G['overrides'][P] extends { readonly $forms: infer F }
		? [F]
		: []
	: [];

type ArmsAt<G extends GrammarMap, P, A> = P extends keyof G['overrides'] ? (G['overrides'][P] extends { readonly $arms: infer Arms } ? (A extends keyof Arms ? Arms[A] : never) : never) : never;

type NonEmptyOf<T> = T extends readonly (infer E)[] ? [E, ...E[]] : T;

type AtMostOneOf<T> = T extends readonly (infer E)[] ? E[] & { readonly length: 0 | 1 } : T;

type OneOf<T> = T extends readonly (infer E)[] ? [E] : T;

type TwoOrMoreOf<T> = T extends readonly (infer E)[] ? [E, E, ...E[]] : T;

type MemberOf<R, Members, M> = Exclude<M extends keyof Members ? Members[M] : M extends keyof R ? R[M] : never, undefined>;

type FilledMembers<R, Members, NonEmpty extends PropertyKey, TwoOrMore extends PropertyKey, AtMostOne extends PropertyKey> = {
	readonly [M in NonEmpty & (keyof R | keyof Members)]-?: M extends AtMostOne ? OneOf<MemberOf<R, Members, M>> : NonEmptyOf<MemberOf<R, Members, M>>;
} & { readonly [M in TwoOrMore & (keyof R | keyof Members)]-?: TwoOrMoreOf<MemberOf<R, Members, M>> };

type SingleMembers<R, AtMostOne, Required> = { readonly [M in keyof R as M extends Exclude<AtMostOne, Required> ? M : never]: AtMostOneOf<R[M]> } & {
	readonly [M in keyof R as M extends AtMostOne & Required ? M : never]-?: AtMostOneOf<Exclude<R[M], undefined>>;
};

type Applied<R, F> =
	F extends Form<infer Required, infer Absent, infer Members, infer NonEmpty, infer TwoOrMore, infer AtMostOne>
		? Omit<R, Required | Absent | keyof Members | NonEmpty | TwoOrMore | AtMostOne> & {
				readonly [M in Exclude<Required, NonEmpty | TwoOrMore | AtMostOne> & keyof R]-?: Exclude<R[M], undefined>;
			} & { readonly [M in Absent & keyof R]?: never } & ([NonEmpty | TwoOrMore] extends [never] ? Members : Omit<Members, NonEmpty | TwoOrMore> & FilledMembers<R, Members, NonEmpty, TwoOrMore, AtMostOne>) &
				([AtMostOne] extends [never] ? unknown : SingleMembers<R, Exclude<AtMostOne, NonEmpty | keyof Members>, Required>)
		: never;

export type Formed<G extends GrammarMap, R> = R extends { readonly $path: infer P }
	? FormsAt<G, P> extends [infer F]
		? Applied<R, F>
		: R
	: R;

export type FormsRead<G extends GrammarMap, P extends keyof Paths<G>, A extends string> = [A] extends [never] ? Formed<G, Paths<G>[P]> : Applied<Paths<G>[P], ArmsAt<G, P, A>>;

/**
 * What `Read` gives for the path `P`, without the bare text that a path made of text also reads as. The generated map writes it where a place holds
 * no bare text: python's `case` holds the pattern `r'a'` as `{ $path: 'literal.string.raw', $value: 'a' }`, never as `'a'`.
 */
export type Structure<G extends GrammarMap, P extends keyof Paths<G>, A extends string = never> = NamedModifiers<G, FormsRead<G, P, A>>;

/**
 * What the portable reader returns for the path `P` in the language whose map is `G`: `V.Read<PythonMap, 'expression.call'>`.
 * Each language's package exports its map: `import type { PythonMap } from '@semmetree/python'`.
 *
 * Some paths read from several kinds of node, and a place may hold only some of them. The generated map writes those kinds
 * as the third argument. To name what a place holds, index the place instead of writing kinds yourself:
 * `V.Read<PythonMap, 'expression.subscript'>['index']`.
 */
export type Read<G extends GrammarMap, P extends keyof Paths<G>, A extends string = never> =
	| Structure<G, P, A>
	| Valued<G, Paths<G>[P]>
	| OnlyText<G, P>
	| G['words'][P & keyof G['words']];

/**
 * What the portable reader returns for a word: a path that a single token writes, such as `this`. It has no members; `$trivia` holds the comments
 * written beside the word. `T` is the word's text, for a path that more than one word reads as.
 */
export type Word<P extends string, T extends string = never> = Commented<[T] extends [never] ? { readonly $path: P } : { readonly $path: P; readonly $value: T }>;

type Defaults<G extends GrammarMap> = Paths<Contract<G['features']>>;

type Element<T> = T extends readonly (infer E)[] ? E : T;

type PathOf<T> = T extends { readonly $path: infer K } ? K : never;

type Within<O, D> = unknown extends D
	? true
	: [PathOf<O>] extends [PathOf<D>]
		? [Exclude<O, { readonly $path: string }>] extends [Exclude<D, { readonly $path: string }>]
			? true
			: false
		: false;

interface Misfit<P, M> {
	readonly fitsNoDefault: `${P & string}.${M & string}`;
}

type Unworded<G extends GrammarMap, O> = O extends { readonly $path: infer P } ? (P extends keyof G['words'] & string ? Text<G, P> : O) : O;



type FormMisfit<G extends GrammarMap, P extends keyof Defaults<G>, F, N extends string = '$forms'> =
	F extends Form<PropertyKey, PropertyKey, infer Members, PropertyKey, PropertyKey, PropertyKey>
		? {
				readonly [M in keyof Members]-?: M extends keyof Defaults<G>[P]
					? Within<
							Unworded<G, Element<Exclude<Members[M], undefined>>>,
							M extends keyof G['overrides'][P] ? Unworded<G, G['overrides'][P][M]> : Element<Defaults<G>[P][M]>
						> extends true
						? never
						: Misfit<P, M>
					: Misfit<P, M>;
			}[keyof Members]
		: Misfit<P, N>;

type ArmMisfit<G extends GrammarMap, P extends keyof Defaults<G>, Arms> = {
	readonly [A in keyof Arms & string]-?:
		| FormMisfit<G, P, Arms[A], `$arms.${A}`>
		| (P extends keyof Paths<G> ? ([Applied<Paths<G>[P], Arms[A]>] extends [Formed<G, Paths<G>[P]>] ? never : Misfit<P, `$arms.${A}`>) : never);
}[keyof Arms & string];

type MemberMisfit<
	G extends GrammarMap,
	P extends keyof G['overrides'],
	M extends keyof G['overrides'][P]
> = P extends keyof Defaults<G>
	? M extends '$forms'
		? FormMisfit<G, P, G['overrides'][P][M]>
		: M extends '$arms'
		? ArmMisfit<G, P, G['overrides'][P][M]>
		: M extends '$text'
			? [G['overrides'][P][M]] extends [string]
				? P extends keyof TextPaths['texts']
					? never
					: [Defaults<G>[P]] extends [string]
						? never
						: Misfit<P, M>
				: Misfit<P, M>
			: M extends keyof Defaults<G>[P]
				? Within<Unworded<G, G['overrides'][P][M]>, Element<Defaults<G>[P][M]>> extends true
					? never
					: Misfit<P, M>
				: Misfit<P, M>
	: Misfit<P, M>;

type Misfits<G extends GrammarMap> = {
	readonly [P in keyof G['overrides']]-?: {
		readonly [M in keyof G['overrides'][P]]-?: MemberMisfit<G, P, M>;
	}[keyof G['overrides'][P]];
}[keyof G['overrides']];

export type Fits<G extends GrammarMap> = [Misfits<G>] extends [never] ? true : Misfits<G>;

export type Assert<T extends true> = T;
