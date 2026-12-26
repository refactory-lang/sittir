import type * as V from '../../src/vocabulary/index.ts';
import type { NamespaceOf } from '../../src/vocabulary/map.ts';

type PathOf<G extends V.GrammarMap> = keyof V.Paths<G> & string;

type ArmsOf<G extends V.GrammarMap, P> = P extends keyof G['overrides'] ? (G['overrides'][P] extends { readonly $arms: infer A } ? keyof A & string : never) : never;

export type UnfitReads<G extends V.GrammarMap, P extends PathOf<G> = PathOf<G>> = {
	[Q in P]:
		| ([V.Read<G, Q>] extends [V.BuildInput<G, Q>] ? never : Q)
		| { [A in ArmsOf<G, Q>]: [V.Read<G, Q, A>] extends [V.BuildInput<G, Q, A>] ? never : `${Q} at ${A}` }[ArmsOf<G, Q>];
}[P];

type PathIn<P extends string, N extends string> = P extends unknown ? (NamespaceOf<P> extends N ? P : never) : never;

type AllFit<Unfit> = [Unfit] extends [never] ? true : Unfit;

export type ReadsFitIn<G extends V.GrammarMap, N extends NamespaceOf<PathOf<G>>> = AllFit<UnfitReads<G, PathIn<PathOf<G>, N>>>;

export type ReadsFitOutside<G extends V.GrammarMap, N extends NamespaceOf<PathOf<G>>> = AllFit<UnfitReads<G, Exclude<PathOf<G>, PathIn<PathOf<G>, N>>>>;
