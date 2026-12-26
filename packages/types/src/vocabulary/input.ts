import type { AtMostOneArray } from '../index.ts';
import type { Formed, FormsRead, GrammarMap, NodesAt, OnlyText, Paths, Read, Valued } from './map.ts';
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
		? Inputs<T, G> | (P extends D ? Pathless<T, G> : never) | (P extends keyof S ? Tailed<T, G, S[P]> : never) | Extra<G, P> | (P extends B ? string : never) | (P extends keyof N ? N[P] : NodesAt<G, P>) | W
		: T;

type Member<R, G extends GrammarMap, M extends keyof R> = MemberInput<R[M], G, Decided<G, R, M>, Tails<G, R, M>, Narrowings<G, R, M>, Wrappers<G, R, M>, BareText<G, R, M>>;

type Inputs<R, G extends GrammarMap> = { readonly [M in keyof R]: Member<R, G, M> };

type Members<R, G extends GrammarMap> = { readonly [M in keyof R as M extends '$path' ? never : M]: Member<R, G, M> };

type Pathless<R, G extends GrammarMap> = R extends { readonly $path: infer P }
	? [keyof Members<R, G>] extends [never]
		? { readonly $path?: P }
		: Members<R, G> & { readonly $path?: P }
	: never;

type Tailed<R, G extends GrammarMap, S> = [S] extends [never] ? never : R extends { readonly $path: unknown } ? Members<R, G> & { readonly $path: S } : never;

export type InputOf<R, G extends GrammarMap> = Inputs<NamedModifiers<G, Formed<G, R>>, G> | Valued<G, R>;

export type StructureInput<G extends GrammarMap, P extends keyof Paths<G>, A extends string = never> = Inputs<NamedModifiers<G, FormsRead<G, P, A>>, G>;

export type BuildInput<G extends GrammarMap, P extends keyof Paths<G>, A extends string = never> = StructureInput<G, P, A> | Valued<G, Paths<G>[P]> | OnlyText<G, P>;

export type TailInput<G extends GrammarMap, P extends keyof Paths<G>, S, A extends string = never> = Tailed<NamedModifiers<G, FormsRead<G, P, A>>, G, S>;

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
	| Pathless<NamedModifiers<G, FormsRead<G, P, A>>, G>
	| TailInput<G, P, S, A>
	| TextRead<G, P>;

type TextReads<G extends GrammarMap> = { readonly [P in keyof G['overrides']]: TextRead<G, P> }[keyof G['overrides']];

export type ReadOf<G extends GrammarMap> = Exclude<{ readonly [P in keyof Paths<G>]: Read<G, P> }[keyof Paths<G>], Missing<unknown>> | TextReads<G>;
