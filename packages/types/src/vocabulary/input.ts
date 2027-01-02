import type { AtMostOneArray, LeafLiteral, NamedWords, NodeMarker, RefusedWord } from '../index.ts';
import type { DefaultForms } from './contract.ts';
import type { Formed, FormsRead, GrammarMap, NodeInput, NodesAt, OnlyText, Paths, Read, Text, Valued } from './map.ts';
import type { Missing, NamedModifiers } from './utils.ts';

type Extra<G extends GrammarMap, P> = P extends keyof G['inputs'] ? Exclude<G['inputs'][P], string> : never;

type AtSlot<F, R, M, None> = R extends { readonly $path: infer P } ? (P extends keyof F ? (M extends keyof F[P] ? F[P][M] : None) : None) : None;

type Decided<G extends GrammarMap, R, M> = AtSlot<G['decided'], R, M, never>;

type Tails<G extends GrammarMap, R, M> = AtSlot<G['tails'], R, M, {}>;

type Narrowings<G extends GrammarMap, R, M> = AtSlot<G['narrowings'], R, M, {}>;

type Wrappers<G extends GrammarMap, R, M> = AtSlot<G['wrappers'], R, M, never>;

type BareText<G extends GrammarMap, R, M> = AtSlot<G['bareTexts'], R, M, never>;

type AtMostOneInput<T> = readonly T[] & { readonly '0'?: T; readonly '1'?: never };

type HoldsOneAtMost<T> = T extends AtMostOneArray<unknown> ? (T extends readonly [] | readonly [unknown] ? false : true) : false;

type TakesOneAtMost<T> = '1' extends keyof T ? (T extends readonly [unknown, unknown, ...unknown[]] ? false : true) : false;

type MemberInput<T, G extends GrammarMap, D, S, N, W, B> = T extends readonly unknown[]
	? HoldsOneAtMost<T> extends true
		? AtMostOneInput<MemberInput<T[number], G, D, S, N, W, B>>
		: { readonly [I in keyof T]: MemberInput<T[I], G, D, S, N, W, B> }
	: T extends { readonly $path: infer P }
		? T | _Inputs<T, G> | (P extends D ? Pathless<T, G> : never) | (P extends keyof S ? Tailed<T, G, S[P]> : never) | Extra<G, P> | (P extends B ? string : never) | (P extends keyof N ? N[P] : NodeInput<G, P>) | (P extends keyof G['words'] & string ? Text<G, P> : never) | W
		: T;

type Member<R, G extends GrammarMap, M extends keyof R> = MemberInput<R[M], G, Decided<G, R, M>, Tails<G, R, M>, Narrowings<G, R, M>, Wrappers<G, R, M>, BareText<G, R, M>>;

type _Inputs<R, G extends GrammarMap> = { readonly [M in keyof R]: Member<R, G, M> };

type Members<R, G extends GrammarMap> = { readonly [M in keyof R as M extends '$path' ? never : M]: Member<R, G, M> };

type Pathless<R, G extends GrammarMap> = R extends { readonly $path: infer P }
	? [keyof Members<R, G>] extends [never]
		? { readonly $path?: P }
		: Members<R, G> & { readonly $path?: P }
	: never;

type Tailed<R, G extends GrammarMap, S> = [S] extends [never] ? never : R extends { readonly $path: unknown } ? Members<R, G> & { readonly $path: S } : never;

export type InputOf<R, G extends GrammarMap> = _Inputs<NamedModifiers<G, Formed<G, R>>, G> | Valued<G, R>;

export type StructureInput<G extends GrammarMap, P extends keyof Paths<G>, A extends string = never> = _Inputs<NamedModifiers<G, FormsRead<G, P, A>>, G>;

type DefaultFormOf<G extends GrammarMap, P extends keyof DefaultForms> = DefaultForms[P] & keyof Paths<G>;

export type BuildInput<G extends GrammarMap, P extends keyof Paths<G>, A extends string = never> =
	| (P extends keyof G['words'] ? G['words'][P] : never)
	| (P extends keyof DefaultForms
			? TailInput<G, DefaultFormOf<G, P>, P> | Valued<G, Paths<G>[DefaultFormOf<G, P>]> | OnlyText<G, DefaultFormOf<G, P>>
			: StructureInput<G, P, A> | Valued<G, Paths<G>[P]> | OnlyText<G, P>);

export type TailInput<G extends GrammarMap, P extends keyof Paths<G>, S, A extends string = never> = Tailed<NamedModifiers<G, FormsRead<G, P, A>>, G, S>;

type Headed<R, G extends GrammarMap, H> = R extends { readonly $path: unknown } ? Members<R, G> & { readonly $path?: H } : never;

type TextRead<G extends GrammarMap, P> = P extends keyof G['overrides'] ? (G['overrides'][P] extends { readonly $text: infer T } ? T : never) : never;

type ArmItems<A, E> = TakesOneAtMost<A> extends true ? AtMostOneInput<E> : { readonly [I in keyof A]: E };

type InputLists<V> = Exclude<Extract<V, readonly unknown[]>, readonly ({ readonly $type: unknown } | number)[]>;

type ArmSlot<V, E> = [Exclude<V, undefined>] extends [readonly never[]]
	? V
	: [Exclude<V, undefined>] extends [readonly unknown[]]
		? ArmItems<Exclude<V, undefined>, E> | Extract<V, undefined>
		: [InputLists<V>] extends [never]
			? E | Extract<V, undefined>
			: E | ArmItems<InputLists<V>, E> | Extract<V, undefined>;

export type ArmInput<I, S> = I extends { readonly $type: unknown } ? I : { readonly [K in keyof I]: K extends keyof S ? ArmSlot<I[K], S[K]> : I[K] };

export type PathInput<G extends GrammarMap, P extends keyof Paths<G>, S = never, A extends string = never> =
	| BuildInput<G, P, A>
	| (P extends keyof DefaultForms ? Headed<NamedModifiers<G, FormsRead<G, DefaultFormOf<G, P>, never>>, G, P> : Pathless<NamedModifiers<G, FormsRead<G, P, A>>, G>)
	| TailInput<G, P, S, A>
	| TextRead<G, P>;

type TextReads<G extends GrammarMap> = { readonly [P in keyof G['overrides']]: TextRead<G, P> }[keyof G['overrides']];

export type ReadOf<G extends GrammarMap> = Exclude<{ readonly [P in keyof Paths<G>]: Read<G, P> }[keyof Paths<G>], Missing<unknown>> | TextReads<G>;

type WordsIn<Table, P, M> = P extends keyof Table ? (M extends keyof Table[P] ? Table[P][M] : never) : never;

type WordsAt<G extends GrammarMap, P, M> = WordsIn<G['refusedWords'], P, M>;

type RootWordsAt<G extends GrammarMap, P, M> = [WordsIn<G['rootRefusedWords'], P, M>] extends [never] ? WordsAt<G, P, M> : WordsIn<G['rootRefusedWords'], P, M>;

/**
 * The words a slot of a path refuses of a name that a build of the path itself is given, for a builder that takes the slot's name as an argument.
 *
 * @typeParam G - the language's map.
 * @typeParam P - the path.
 * @typeParam M - its slot.
 */
export type PathWords<G extends GrammarMap, P extends keyof Paths<G>, M extends string> = NamedWords<RootWordsAt<G, P, M>>;

type IsUnion<T, Each = T> = [T] extends [never] ? false : Each extends unknown ? ([T] extends [Each] ? false : true) : never;

type PlainName = DefaultForms[keyof DefaultForms];

type TailedPath<Tails, S> = { readonly [Q in keyof Tails]: S extends Tails[Q] ? Q : never }[keyof Tails];

type StatedPath<G extends GrammarMap, P, M, S> = IsUnion<S> extends true ? never : S extends keyof DefaultForms ? DefaultForms[S] : S extends keyof Paths<G> ? S : TailedPath<WordsIn<G['tails'], P, M>, S>;

type PathGiven<G extends GrammarMap, P, M, V> = [V] extends [{ readonly $path: infer S }] ? StatedPath<G, P, M, S> : WordsIn<G['decided'], P, M>;

type Gives<Flags, Flag> = Flags extends readonly [infer First, ...infer Rest] ? ([First] extends [Flag] ? true : Gives<Rest, Flag>) : false;

type SurelyGives<V, Flag> = V extends { readonly $modifiers: infer Flags } ? Gives<Flags, Flag> : false;

type WordsUnless<Words, V> = Words extends { readonly words: infer W; readonly unless: infer Flag } ? (false extends SurelyGives<V, Flag> ? W : never) : Words;

type NameText<V, G extends GrammarMap> = V extends LeafLiteral<NodesAt<G, PlainName>['$type' & keyof NodesAt<G, PlainName>] & number, infer Text> ? Text : V;

type RefusingText<V, G extends GrammarMap, Words> = V extends unknown ? (NameText<V, G> extends infer Text extends string ? (string extends Text ? V : Text extends Words ? RefusedWord<Text, ''> : V) : V) : never;

type PathsOf<V> = V extends { readonly $path: infer S } ? S : never;

type WordText<V, G extends GrammarMap> = V extends { readonly $path: infer P } ? (P extends keyof G['words'] & string ? (V extends { readonly $value: infer T } ? T : Text<G, P>) : never) : never;

type RefusingWord<V, Text, Words> = string extends Text ? V : Text extends Words & string ? RefusedWord<Text, ''> : V;

type Refusing<V, G extends GrammarMap, Words, Path, Root extends boolean = false> = 0 extends 1 & V
	? V
	: V extends string | NodeMarker
		? RefusingText<V, G, Words>
		: V extends object
			? [WordText<V, G>] extends [never]
				? RefusingWithin<V, G, Path, Words, Root>
				: RefusingWord<V, WordText<V, G>, Words>
			: V;

type RefusingAt<V, G extends GrammarMap, P, M, Words, Several = IsUnion<PathsOf<V>>> = 0 extends 1 & V
	? V
	: V extends readonly unknown[]
		? { readonly [I in keyof V]: RefusingAt<V[I], G, P, M, Words> }
		: Refusing<V, G, Words, Several extends true ? never : PathGiven<G, P, M, V>>;

type RefusingWithin<V, G extends GrammarMap, P, Words, Root extends boolean> = [P] extends [never]
	? V
	: {
			readonly [M in keyof V]: M extends '$value'
				? P extends PlainName
					? RefusingText<V[M], G, Words | WordsAt<G, P, '$value'>>
					: V[M]
				: M extends `$${string}`
					? V[M]
					: RefusingAt<V[M], G, P, M, WordsUnless<Root extends true ? RootWordsAt<G, P, M> : WordsAt<G, P, M>, V>>;
		};

type RefusingBuild<I, G extends GrammarMap, P> = P extends keyof DefaultForms ? RefusingBuild<I, G, DefaultForms[P]> : Refusing<I, G, RootWordsAt<G, P, '$value'>, P, true>;

/**
 * A build's parameter: `T`, for an input `I` that is inferred as it is written. A reserved word in it, as the text of a name at any depth, is
 * refused where it stands if the language's builder refuses it when it is called. A text whose type doesn't say what it is passes, and is
 * checked then. So is a structure whose type allows several paths.
 *
 * @typeParam I - the input as inferred.
 * @typeParam T - what the path's build takes.
 * @typeParam G - the language's map.
 * @typeParam P - the path.
 */
export type StatedInput<I, T, G extends GrammarMap, P> = [I] extends [never] ? I : NoInfer<[I] extends [RefusingBuild<I, G, P>] ? T : RefusingBuild<I, G, P>>;

/**
 * What the builder of a plain name returns for an input `I`: the leaf `Leaf` with the text that `I` states, so that a slot can refuse it by name.
 *
 * @typeParam I - the input as inferred.
 * @typeParam Leaf - the leaf the builder returns.
 */
export type StatedLeaf<I, Leaf> = Leaf extends LeafLiteral<infer Id, string> ? LeafLiteral<Id, I extends string ? I : I extends { readonly $value: infer Text extends string } ? Text : string> : Leaf;

/**
 * A build function `F` of the path `P` as its callers see it: the same function, with {@link StatedInput} as its parameter.
 *
 * @typeParam F - the function.
 * @typeParam G - the language's map.
 * @typeParam P - the path.
 */
export type StatedBuild<F, G extends GrammarMap, P> = F extends (input: infer T) => infer R ? <const I>(input: StatedInput<I, T, G, P>) => R : F;

type FillsSlot<V> = 0 extends 1 & V
	? boolean
	: V extends undefined | readonly []
		? false
		: V extends readonly [unknown, ...unknown[]] | readonly [...unknown[], unknown]
			? true
			: V extends readonly unknown[]
				? boolean
				: true;

type NamesFlag<V, F> = V extends readonly [infer First, ...infer Rest] ? ([First] extends [F] ? true : NamesFlag<Rest, F>) : boolean;

type SetsFlag<V, F> = 0 extends 1 & V ? boolean : V extends readonly unknown[] ? ([Extract<F, V[number]>] extends [never] ? (string extends V[number] ? boolean : false) : NamesFlag<V, F>) : false;

type Sure<B> = [B] extends [true] ? 'yes' : true extends B ? 'maybe' : 'no';

type StatesOne<I, S extends string, F extends string> =
	| { readonly [K in S]: K extends keyof I ? Sure<FillsSlot<I[K]>> : 'no' }[S]
	| ([F] extends [never] ? 'no' : '$modifiers' extends keyof I ? { readonly [K in F]: Sure<SetsFlag<I['$modifiers'], K>> }[F] : 'no');

type IsOpen<I> = [I] extends [never] ? true : 0 extends 1 & I ? true : false;

export type WrappedBuild<I, S extends string, F extends string, Inner, Wrapper> = IsOpen<I> extends true
	? Inner | Wrapper
	: I extends unknown
		? 'yes' extends StatesOne<I, S, F>
			? Wrapper
			: 'maybe' extends StatesOne<I, S, F>
				? Inner | Wrapper
				: Inner
		: never;
