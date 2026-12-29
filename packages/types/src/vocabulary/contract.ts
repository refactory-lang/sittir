import type { PathInput } from './input.ts';
import type { Contract, GrammarMap, Paths, Structure, Unmapped } from './map.ts';

export interface FeatureOf {}

type Meet<U> = (U extends unknown ? (of: U) => void : never) extends (of: infer I) => void ? I : never;

export type Closed<C> = [keyof C & keyof FeatureOf] extends [never] ? {} : Meet<FeatureOf[keyof C & keyof FeatureOf]> & object;

export interface Lacks<K> {
	readonly lacks: K;
}

export type Offered<C, Held> = { readonly [K in keyof C]: K extends keyof Held ? true : Lacks<K> };

export type FeatureContract<C> = Contract<Closed<C>>;

export type TreeMode = 'build' | 'is' | 'kinds';

export interface PathTree<G extends GrammarMap, M extends TreeMode> extends Record<never, M> {}

type Build<G extends GrammarMap, P extends keyof Paths<G>> = [Paths<G>[P]] extends [{ readonly $missing: unknown }] ? Paths<G>[P] : (input: PathInput<G, P>) => Unmapped;

export interface PathGuard<S> {
	<T extends { readonly $type: number } | number | string>(value: T): boolean;
	(value: { readonly $path: string } | { readonly $type: number } | number | string | null | undefined): value is S & { readonly $path: string };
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
