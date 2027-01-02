import type { GrammarMap } from './map.ts';

export type Under<P extends string> = P | `${P}.${string}`;

export type SubKindOf<T extends { readonly $path: string }, Restated extends keyof T = never> = {
	readonly [K in keyof T as K extends Restated ? never : K]: T[K];
};

/**
 * A kind that is a token, typed as its text, declaring the modifiers its texts carry: `T` itself. The modifiers name the kind's modifier segments,
 * which claims and portable guards use, without adding a member to the text.
 */
export type Modified<T, F extends string> = [F] extends [never] ? T : T;

/**
 * A kind that takes one value of a fact its path keeps: the kind's members, and in place of those the value declares, the value's. A value adds a
 * member, or leaves one out by declaring it `never`.
 */
export type RefinedBy<Owner extends { readonly $path: string }, Value> = SubKindOf<Owner, Extract<keyof Owner, keyof Value>> & Value;

declare const modifier: unique symbol;

/**
 * Marks a modifier. `readonly async?: Modifier` declares one a node's `$modifiers` lists. `readonly accessLevel?: Modifier<Values>` says a kind takes
 * a fact its path keeps: the kind, and every kind beneath it, has a path for each value of `Values` that its bound admits, and `never` in its place
 * says that a kind beneath takes none. No value satisfies the marker, and the member itself is no slot.
 *
 * `Holder` names the one kind in whose slots the modifier stands, where the language takes it nowhere else: a typescript parameter has an access level
 * only in a constructor. The holder's own paths for a fact are the same holder, and a kind beneath it is not.
 */
export type Modifier<Values = true, Holder extends string = string> = { readonly [modifier]: readonly [Values, Holder] };

/**
 * `T` where a place takes none of the modifiers `F`. The generated map writes it at a slot whose kind isn't a modifier's holder.
 *
 * @typeParam T - what the slot holds otherwise.
 * @typeParam F - the modifiers the slot doesn't take.
 */
export type WithoutModifiers<T, F extends string> = T extends { readonly $modifiers?: readonly (infer N)[] }
	? { readonly [K in keyof T]: K extends '$modifiers' ? readonly Exclude<N, F>[] : T[K] }
	: T;

/** The facts a path keeps, in the order it writes them. */
export type PathFacts = readonly ['extern', 'accessLevel'];

type Composing<C, F, T> = C extends F ? T : Missing<F>;

/**
 * `T` where the grammar map `G` has the feature `F`, else `Missing<F>`: a path or member the map's features lack
 * holds no value, so a language without the feature refuses it by naming the feature. Over a union of maps it is the
 * union of each map's, so a union of maps is a supertype of each of them, member by member.
 */
export type In<G extends GrammarMap, F, T> = Composing<G['features'], F, T>;

/** What a path or member of the feature `F` is under a grammar map without `F`: a type no value has. */
export interface Missing<F> {
	readonly $missing: F;
	readonly $absent: never;
	readonly $path: `$missing:${string}`;
}

export interface ModifierSynonyms {}

export interface ModifierFeatures {}

type Has<C, F, N> = C extends F ? N : never;

type FeatureModifiersAt<G extends GrammarMap, P> = P extends keyof ModifierFeatures
	? { readonly [N in keyof ModifierFeatures[P]]-?: Has<G['features'], ModifierFeatures[P][N], N> }[keyof ModifierFeatures[P]] & string
	: never;

type ModifiersAt<G extends GrammarMap, P> = P extends keyof G['modifiers'] ? G['modifiers'][P] & string : FeatureModifiersAt<G, P>;

type Dropped<T, N> = { readonly [M in keyof T as M extends N ? never : M]: T[M] };

type FactsAt<G extends GrammarMap, P> = P extends keyof G['facts'] ? G['facts'][P] : {};

type Named<T, D extends string, N extends string, F> = [D | N | keyof F] extends [never]
	? T
	: Dropped<T & { readonly $modifiers?: readonly N[]; readonly $at?: { readonly [M in keyof F]?: { readonly index: number; readonly spelling?: F[M] } } }, D | N>;

export type NamedModifiers<G extends GrammarMap, T> = T extends readonly unknown[]
	? { readonly [I in keyof T]: NamedModifiers<G, T[I]> }
	: T extends { readonly $path: infer P }
		? Named<T, FeatureModifiersAt<G, P>, ModifiersAt<G, P>, FactsAt<G, P>>
		: T;
