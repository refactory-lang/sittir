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

/** What `build` holds at a path that the languages `L`, which have the contract's features, do not build. It can't be called. */
export interface NotBuiltBy<L> {
	readonly notBuiltBy: L;
}

export interface TakesText {}

export interface DefaultForms {}

export type Holding<C> = { [L in keyof LanguageFeatures]: keyof C & keyof FeatureOf extends LanguageFeatures[L] ? L : never }[keyof LanguageFeatures];

/** The vocabulary's map for every language that has the features the flags `C` stand for. */
export type FeatureContract<C> = Contract<Closed<C>> & { readonly holders: Holding<C> };

export type TreeMode = 'build' | 'is' | 'kinds';

/** The vocabulary's paths nested by segment, read as the builds, the guards or the kinds of `G`. */
export interface PathTree<G extends GrammarMap, M extends TreeMode> extends Record<never, M> {}

type Lacking<G extends GrammarMap, P> = P extends keyof NotBuilt ? (G extends { readonly holders: infer H } ? NotBuilt[P] & H : never) : never;

type Builder<G extends GrammarMap, P extends keyof Paths<G>> = [Lacking<G, P>] extends [never] ? (input: PathInput<G, P>) => Unmapped : NotBuiltBy<Lacking<G, P>>;

type Build<G extends GrammarMap, P extends keyof Paths<G>> = [Paths<G>[P]] extends [{ readonly $missing: unknown }] ? Paths<G>[P] : Builder<G, P>;

/**
 * Marks a member of a value's type that a failed guard of {@link FeatureContract} does not remove: a node, a text, a kind id,
 * or a structure under a path `$path` can't name exactly. It exists only in types. Nothing has a member of it to read.
 */
export declare class Unnarrowed {
	private readonly unnarrowed: true;
}

type TextArm<G extends GrammarMap, P> = P extends keyof TakesText ? (G extends { readonly holders: infer H } ? ([TakesText[P] & H] extends [never] ? never : string) : never) : never;

type KeptArms<V, Text> = Extract<V, { readonly $type: number } | number | Text> & Unnarrowed;

type NamesOnly<P extends string, Tail extends string> = [Tail] extends [P | `${P}.${string}`] ? true : false;

type StructureArms<V, S, Exact> = Extract<V, { readonly $path: string }> & S & { readonly $path: string } & (Exact extends true ? unknown : Unnarrowed);

/** A guard of a path: whether a value reads as it, narrowing a structure to `S`. */
export interface PathGuard<S, Text = never, Exact extends boolean = true> {
	<T extends { readonly $type: number } | number | string>(value: T): boolean;
	<V extends { readonly $path: string } | { readonly $type: number } | number | string | null | undefined>(value: V): value is KeptArms<V, Text> | StructureArms<V, S, Exact>;
	(value: unknown): boolean;
}

type Read<G extends GrammarMap, P extends keyof Paths<G>, U extends PropertyKey> = Structure<G, P> extends infer S ? (S extends unknown ? Omit<S, '$path' | U> : never) : never;

export type PathAt<G extends GrammarMap, P extends keyof Paths<G>, M extends TreeMode, Tail extends string, U extends PropertyKey = never> = M extends 'build'
	? Build<G, P>
	: M extends 'is'
		? PathGuard<Read<G, P, U> & { readonly $path: Tail }, TextArm<G, P>, NamesOnly<P & string, Tail>>
		: { readonly $path: P };

export type SpaceAt<G extends GrammarMap, P extends string, M extends TreeMode, Tail extends string> = M extends 'build'
	? unknown
	: M extends 'is'
		? PathGuard<{ readonly $path: Tail }, TextArm<G, P>, NamesOnly<P, Tail>>
		: { readonly $namespace: P };

export type AliasAt<P extends string, M extends TreeMode, At> = M extends 'build' ? unknown : M extends 'is' ? At : { readonly $namespace: P };
