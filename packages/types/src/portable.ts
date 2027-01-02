import type { GrammarMap } from './vocabulary/map.ts';
import type { StatedBuild } from './vocabulary/input.ts';
import type { ModifiersAt } from './vocabulary/utils.ts';

/** A portable kind: one vocabulary path. */
export type PortableKind<Path extends string = string> = { readonly $path: Path };

/** A portable namespace: a prefix of vocabulary paths that is no path itself; it names the kinds beneath it, with no `$path` of its own. */
export type PortableNamespace<Path extends string = string> = { readonly $namespace: Path };

type SteppedBuild<Builds, Wraps, G extends GrammarMap, P, Listed> = P extends keyof Builds
	? P extends keyof Wraps
		? [Listed & keyof Wraps[P]] extends [never]
			? Builds[P]
			: Builds[P] extends (input: infer T) => unknown
				? StatedBuild<(input: T) => Wraps[P][Listed & keyof Wraps[P]], G, P>
				: never
		: Builds[P]
	: unknown;

/** Whether a path builds with the chosen names listed. A path that has no build of its own leaves that to the ones beneath it. */
type Takes<Builds, G extends GrammarMap, P, Listed> = P extends keyof Builds ? ([Listed] extends [ModifiersAt<G, P>] ? true : false) : true;

/**
 * A kind's build function with its modifiers as steps: `method.private.static(…)`. Each step leaves out what no longer goes with it: itself,
 * the other values of its fact, and a value whose path doesn't list what is chosen.
 *
 * @typeParam Builds - The build function of each path.
 * @typeParam Leads - For each path the values that can follow, each with the path it leads to.
 * @typeParam Wraps - For a path whose modifier is written by a node around it, that modifier with the node's type.
 * @typeParam G - The language's map.
 * @typeParam P - The path the steps have led to.
 * @typeParam Listed - The names chosen so far that the path lists in `$modifiers`.
 */
export type ModifierSteps<Builds, Leads, Wraps, G extends GrammarMap, P, Listed = never> = SteppedBuild<Builds, Wraps, G, P, Listed> & {
	readonly [M in Exclude<ModifiersAt<G, P>, Listed>]: ModifierSteps<Builds, Leads, Wraps, G, P, Listed | M>;
} & {
	readonly [S in keyof Leads[P & keyof Leads] as Takes<Builds, G, Leads[P & keyof Leads][S], Listed> extends true ? S : never]: ModifierSteps<Builds, Leads, Wraps, G, Leads[P & keyof Leads][S], Listed>;
};

type SegmentsMayMeet<A extends string, B extends string> = [A & B] extends [never]
	? false
	: A extends `${infer HeadA}.${infer RestA}`
		? B extends `${infer HeadB}.${infer RestB}`
			? {} extends Record<HeadA, 1>
				? true
				: {} extends Record<HeadB, 1>
					? true
					: [HeadA & HeadB] extends [never]
						? false
						: SegmentsMayMeet<RestA, RestB>
			: true
		: true;

type PathsMayMeet<A extends string, B extends string> = A extends unknown ? (B extends unknown ? SegmentsMayMeet<A, B> : never) : never;

declare const readsAs: unique symbol;

/**
 * Marks a value that a guard had to look into: what it is can't be told from its type alone. A guard that fails keeps such a value's type,
 * since one of the same type may have passed.
 *
 * @typeParam Names - What the guards that passed found: the paths, each with its own mark, so that one guard doesn't answer for another.
 */
export type ReadsAs<Names extends string> = { readonly [readsAs]: { readonly [N in Names]: true } };

type Lists<Names extends string> = [Names] extends [never] ? unknown : { readonly $modifiers: ReadsAs<Names> };

/**
 * Whether `value` reads as a vocabulary path or one under it, narrowing it to the grammar kinds read there, or to their texts.
 *
 * @typeParam Ids - The grammar kinds read at or under the path, marked (`ReadsAs`) where the kind alone doesn't decide it.
 * @typeParam Node - The grammar's node union; a node of another language, or one whose language is unknown, is refused.
 * @typeParam Kind - The grammar's kind-id enum: a bare kind id of the language is read by its kind and fixed text. A value typed as
 * a plain `number` is still admitted by the type, since a numeric enum accepts one.
 * @typeParam Text - The fixed texts of the tokens read at or under the path. Where there are any, a string is admitted and holds when
 * it is the text of one of those tokens.
 * @typeParam Path - The `$path`s of the structures the guard holds for. Where there are any, a structure is admitted, and any string,
 * since a structure's slot may hold a bare text.
 * @typeParam Listed - The modifiers the guard asks for that a structure lists in `$modifiers`.
 * @param value - A node of the language, parsed or built, a kind id of the language, a token's text, or a structure. A node no
 * engine of the language stamped is not admitted.
 */
export type PortableGuard<
	Ids extends number,
	Node extends { readonly $type: number } = { readonly $type: number },
	Kind extends number = never,
	Text extends string = never,
	Path extends string = never,
	Listed extends string = never
> = <T extends Node | Kind | ([Path] extends [never] ? never : PortableKind | string) | ([Text] extends [never] ? never : string)>(
	value: T
) => value is T extends string
	? T & Text
	: T extends number
		? T & Ids
		: T extends PortableKind<Path>
			? T & Lists<Listed>
			: T extends PortableKind
				? true extends PathsMayMeet<T['$path'], Path>
					? T & PortableKind<Path> & Lists<Listed>
					: never
				: T & { readonly $type: Ids };

/** What types a language's guards, each by vocabulary path but for the last two. */
export interface PortableGuardTypes {
	/** The grammar kinds read at or under the path. */
	readonly ids: object;
	/** Those of them that are read as the path only where the node itself says so. */
	readonly tested: object;
	/** The fixed texts of the tokens read at or under the path. */
	readonly texts: object;
	/** The `$path`s of the structures the guard holds for. */
	readonly structures: object;
	/** The names a structure of the path lists in `$modifiers`. */
	readonly modifiers: object;
	/** For a path whose kind has modifier steps, the values that can follow, each with the path it leads to. */
	readonly leads: object;
	/** The grammar's node union. */
	readonly node: { readonly $type: number };
	/** The grammar's kind-id enum. */
	readonly kind: number;
}

type HeldAt<ByPath, P> = P extends keyof ByPath ? ByPath[P] : never;

type Marked<Held, Names extends string> = [Names] extends [never] ? Held : Held & ReadsAs<Names>;

type GuardedIds<Ids, Tested, P extends string> = [Tested] extends [never] ? Ids : Exclude<Ids, Tested> | (Tested & ReadsAs<P>);

/**
 * The guard of a path.
 *
 * @typeParam G - What types the language's guards.
 * @typeParam P - The path.
 * @typeParam Listed - The modifiers it also asks for that a structure of the path lists in `$modifiers`.
 */
export type PortableGuardAt<G extends PortableGuardTypes, P extends string, Listed extends string = never> = PortableGuard<
	Marked<GuardedIds<HeldAt<G['ids'], P>, HeldAt<G['tested'], P>, P>, Listed> & number,
	G['node'],
	G['kind'],
	Marked<HeldAt<G['texts'], P>, Listed> & string,
	HeldAt<G['structures'], P> & string,
	Listed
>;

/** Whether a path lists the chosen names. One that no build function makes leaves that to the paths beneath it. */
type ListsAll<ByPath, P, Listed> = P extends keyof ByPath ? ([Listed] extends [ByPath[P]] ? true : false) : true;

/**
 * A kind's guard with its modifiers as steps: `is.declaration.member.method.async.private(x)`. Each step asks for one modifier more, in any
 * order, and leaves out what no longer goes with it: itself, the other values of its fact, and a value whose path doesn't list what is
 * chosen. A step that fails doesn't rule out the kind.
 *
 * A node is read by itself. A modifier that a node around it writes (typescript's `declare`, python's `@override`) is found only on a
 * structure, which lists it in `$modifiers`. The step is false for every node, until the grammar makes them one node. So is the step for what
 * a statement adds to the expression in it, such as the `;` of rust's `m!();`.
 *
 * @typeParam G - What types the language's guards.
 * @typeParam P - The path the steps have led to.
 * @typeParam Listed - The names chosen so far that the path lists in `$modifiers`.
 */
export type PortableGuardSteps<G extends PortableGuardTypes, P extends string, Listed extends string = never> = PortableGuardAt<G, P, Listed> & {
	readonly [M in Exclude<HeldAt<G['modifiers'], P>, Listed> & string]: PortableGuardSteps<G, P, Listed | M>;
} & {
	readonly [S in keyof HeldAt<G['leads'], P> as ListsAll<G['modifiers'], HeldAt<G['leads'], P>[S], Listed> extends true ? S : never]: PortableGuardSteps<G, HeldAt<G['leads'], P>[S] & string, Listed>;
};

type StepsAt<G extends PortableGuardTypes, P> = P extends keyof G['leads'] ? HeldAt<G['modifiers'], P> | keyof G['leads'][P] : never;

/**
 * The guards of a language's portable surface: at each path of `Is`, the guard of that path. It is computed where it is read, so a program
 * that never looks at a surface's `is` pays nothing for it.
 *
 * @typeParam Is - The language's guards, whose segments are the paths.
 * @typeParam G - What types them.
 */
export type PortableSurfaceGuards<Is, G extends PortableGuardTypes, At extends string = ''> = (At extends keyof G['leads']
	? PortableGuardSteps<G, At>
	: At extends keyof G['ids']
		? PortableGuardAt<G, At>
		: unknown) & {
	readonly [K in Exclude<keyof Is & string, StepsAt<G, At>>]: PortableSurfaceGuards<Is[K], G, At extends '' ? K : `${At}.${K}`>;
};

/** A language's portable types: its grammar map, which types a parse's projection, its vocabulary namespaces of kind ids and of guards, and its build functions. */
export interface PortableTypes {
	readonly map: GrammarMap;
	readonly kinds: object;
	readonly is: object;
	readonly build: object;
}

/**
 * Why a projection kept a node in place of a structure: its kind has no vocabulary path (`unclaimed`); its text spells no number of its path
 * (`scalar`), or no form of it (`text`); a build of its path would write other tokens (`preset`), or the same path would build another kind
 * (`readOnly`); its interior has no parse (`opaque`); a parse error sits on it (`error`); it sets modifiers no build of its path writes
 * (`modifiers`); or a slot of it holds what its path does not read (`unread`).
 */
export type PortableCarry =
	| { readonly reason: 'unclaimed' | 'scalar' | 'text' | 'preset' | 'opaque' | 'readOnly' }
	| { readonly reason: 'error' }
	| { readonly reason: 'modifiers'; readonly modifiers: readonly string[] }
	| { readonly reason: 'unread'; readonly slot: string };

/** Hears of each node a projection keeps, with the reason. */
export type PortableCarried = (node: { readonly $type: number }, carry: PortableCarry) => void;

/** Loads a bound grammar's generated portable modules: its build functions by vocabulary path, its projection, and its guards' tests of structures. */
export interface PortableModules {
	readonly build: () => Promise<object>;
	readonly project: () => Promise<(node: { readonly $type: number } | number, carried?: PortableCarried) => unknown>;
	/**
	 * Wraps the language's guards so that each also holds for the structures read as its path, and adds a guard and a kind for
	 * each path of the vocabulary the language never reads.
	 */
	readonly structures: () => Promise<(guards: any, kinds: object) => { readonly is: object; readonly kinds: object }>;
}
