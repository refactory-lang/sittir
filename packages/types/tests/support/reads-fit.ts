import type * as V from '../../src/vocabulary/index.ts';

type PathOf<G extends V.GrammarMap> = keyof V.Paths<G> & keyof G['nodes'] & string;

type ArmsOf<G extends V.GrammarMap, P> = P extends keyof G['overrides'] ? (G['overrides'][P] extends { readonly $arms: infer A } ? keyof A & string : never) : never;

type UnfitAt<G extends V.GrammarMap> = {
	[P in PathOf<G>]:
		| ([V.Read<G, P>] extends [V.BuildInput<G, P>] ? never : P)
		| { [A in ArmsOf<G, P>]: [V.Read<G, P, A>] extends [V.BuildInput<G, P, A>] ? never : `${P} at ${A}` }[ArmsOf<G, P>];
};

export type UnfitReads<G extends V.GrammarMap> = UnfitAt<G>[PathOf<G>];

type PathIn<P extends string, N extends string> = P extends unknown ? (V.NamespaceOf<P> extends N ? P : never) : never;

type AllFit<Unfit> = [Unfit] extends [never] ? true : Unfit;

export type ReadsFitIn<G extends V.GrammarMap, N extends V.NamespaceOf<PathOf<G>>> = AllFit<UnfitAt<G>[PathIn<PathOf<G>, N>]>;

export type ReadsFitOutside<G extends V.GrammarMap, N extends V.NamespaceOf<PathOf<G>>> = AllFit<UnfitAt<G>[Exclude<PathOf<G>, PathIn<PathOf<G>, N>>]>;
