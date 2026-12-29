import type { PathInput } from './input.ts';
import type { Contract, GrammarMap, Paths, Structure, Unmapped } from './map.ts';

export interface FeatureOf {}

type Meet<U> = (U extends unknown ? (of: U) => void : never) extends (of: infer I) => void ? I : never;

export type Closed<C> = [keyof C & keyof FeatureOf] extends [never] ? {} : Meet<FeatureOf[keyof C & keyof FeatureOf]> & object;

export interface Lacks<K> {
	readonly lacks: K;
}

export type Offered<C, Held> = { readonly [K in keyof C]: K extends keyof Held ? true : Lacks<K> };

export interface LanguageFeatures {}

export interface NotBuilt {}

export interface NotBuiltBy<L> {
	readonly notBuiltBy: L;
}

export type Holding<C> = { [L in keyof LanguageFeatures]: keyof C & keyof FeatureOf extends LanguageFeatures[L] ? L : never }[keyof LanguageFeatures];

export type FeatureContract<C> = Contract<Closed<C>> & { readonly holders: Holding<C> };

export type TreeMode = 'build' | 'is' | 'kinds';

export interface PathTree<G extends GrammarMap, M extends TreeMode> extends Record<never, M> {}

type Lacking<G extends GrammarMap, P> = P extends keyof NotBuilt ? (G extends { readonly holders: infer H } ? NotBuilt[P] & H : never) : never;

type Builder<G extends GrammarMap, P extends keyof Paths<G>> = [Lacking<G, P>] extends [never] ? (input: PathInput<G, P>) => Unmapped : NotBuiltBy<Lacking<G, P>>;

type Build<G extends GrammarMap, P extends keyof Paths<G>> = [Paths<G>[P]] extends [{ readonly $missing: unknown }] ? Paths<G>[P] : Builder<G, P>;

declare class Held {
	private readonly held: true;
}

type NodeArms<V> = Extract<V, { readonly $type: number }> & Held;

export interface PathGuard<S> {
	<T extends { readonly $type: number } | number | string>(value: T): boolean;
	<V extends { readonly $path: string } | { readonly $type: number } | number | string | null | undefined>(value: V): value is V & (NodeArms<V> | (S & { readonly $path: string }));
	(value: unknown): boolean;
}

type Read<G extends GrammarMap, P extends keyof Paths<G>, U extends PropertyKey> = Structure<G, P> extends infer S ? (S extends unknown ? Omit<S, '$path' | U> : never) : never;

export type PathAt<G extends GrammarMap, P extends keyof Paths<G>, M extends TreeMode, Tail extends string, U extends PropertyKey = never> = M extends 'build'
	? Build<G, P>
	: M extends 'is'
		? PathGuard<Read<G, P, U> & { readonly $path: Tail }>
		: { readonly $path: P };

export type SpaceAt<P extends string, M extends TreeMode, Tail extends string> = M extends 'build' ? unknown : M extends 'is' ? PathGuard<{ readonly $path: Tail }> : { readonly $namespace: P };

export type AliasAt<P extends string, M extends TreeMode, At> = M extends 'build' ? unknown : M extends 'is' ? At : { readonly $namespace: P };
