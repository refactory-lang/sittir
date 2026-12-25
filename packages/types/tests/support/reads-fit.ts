import type * as V from '../../src/vocabulary/index.ts';

type PathOf<G extends V.GrammarMap> = keyof V.Paths<G> & keyof G['nodes'] & string;

type ArmsOf<G extends V.GrammarMap, P> = P extends keyof G['overrides'] ? (G['overrides'][P] extends { readonly $arms: infer A } ? keyof A & string : never) : never;

export type UnfitReads<G extends V.GrammarMap> = {
	[P in PathOf<G>]:
		| ([V.Read<G, P>] extends [V.BuildInput<G, P>] ? never : P)
		| { [A in ArmsOf<G, P>]: [V.Read<G, P, A>] extends [V.BuildInput<G, P, A>] ? never : `${P} at ${A}` }[ArmsOf<G, P>];
}[PathOf<G>];
