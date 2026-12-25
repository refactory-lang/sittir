import type { QueryModifiers, QueryPlan, QuerySlots, QuerySubject } from './query.ts';
import type { PortableFact, PortableStep } from './query-plan.ts';
import type { GrammarMap } from './vocabulary/map.ts';

export type * from './query-plan.ts';

/** A portable kind: one vocabulary path, the same object for every language. */
export type PortableKind<Path extends string = string> = { readonly $path: Path };

/** A portable namespace: a prefix of vocabulary paths that is no path itself, the same object for every language; it names the kinds beneath it, with no `$path` of its own. */
export type PortableNamespace<Path extends string = string> = { readonly $namespace: Path };

/** One condition of a read entry's test: `plan` holds over the nodes the `via` steps reach, together, from the tested node (`up` 0) or its `up`-th enclosing context node. */
export interface PortableCondition {
	readonly up: number;
	readonly via: readonly PortableStep[];
	readonly plan: QueryPlan<QuerySubject>;
}

/**
 * A way a kind reads as a vocabulary path: its placement, nearest enclosing kind first (`null` admits any kind), the conditions that must all
 * hold, and the paths of the kind's other entries it refines, which it reads in place of whenever both hold.
 */
export interface PortableReadEntry {
	readonly path: string;
	readonly within: readonly (number | null)[];
	readonly test: readonly PortableCondition[];
	readonly refines?: readonly string[];
}

/**
 * A vocabulary path's kind ids, and whether they decide it: every way those kinds read lands at or under the path or one of its `targets`, one of
 * them unconditionally. `targets` lists what the aliases the language holds at or beneath the path reach, where there are any.
 */
export interface PortablePath {
	readonly ids: readonly number[];
	readonly exact: boolean;
	readonly targets?: readonly string[];
}

/**
 * A bound grammar's portable classification: each path's kind ids, each kind's read entries in the order they are tried, the text of each
 * fixed-literal kind id, and the fixed-literal kinds whose meaning is a value, which read as their path and not as their text. `texts`
 * lists, by text, the paths a node with slots reads as when that is its whole text (python's `str` in an annotation).
 */
export interface PortableTable {
	readonly paths: Readonly<Record<string, PortablePath>>;
	readonly entries: Readonly<Record<number, readonly PortableReadEntry[]>>;
	readonly facts?: Readonly<Record<number, readonly PortableFact[]>>;
	readonly fixedText: Readonly<Record<number, string>>;
	readonly literals: readonly number[];
	readonly texts?: Readonly<Record<string, readonly string[]>>;
}

/**
 * A fact a node's container spells beside it, with one item of its `items` slot (a decorator beside the definition it decorates). It holds
 * on the first item `test` holds on where, when `same` is set, the item's text at `same.item` equals the node's text at `same.node`, and,
 * when `own` is set, `own` holds on the node itself (python's getter takes a lone `self`). A holding fact reads the node as `path`, or
 * sets `modifier`; the read leaves its item out of the container's `slot` and records where it sat under `name` in `$at`, with the text of
 * the item's `spelled` slot as its spelling.
 */
/** What a bound grammar's engine reads portable classifications from: its {@link PortableTable}, the slots its conditions name, and each kind's modifier plans. */
export interface PortableRows {
	readonly table: PortableTable;
	readonly querySlots: QuerySlots;
	readonly modifiers: QueryModifiers;
}

/**
 * Whether `value` reads as a vocabulary path or one under it, narrowing it to the grammar kinds read there, or to their texts.
 *
 * @typeParam Ids - The grammar kinds read at or under the path.
 * @typeParam Node - The grammar's node union; a node of another language, or one whose language is unknown, is refused.
 * @typeParam Kind - The grammar's kind-id enum: a bare kind id of the language is read by its kind and fixed text. A value typed as
 * a plain `number` is still admitted by the type, since a numeric enum accepts one.
 * @typeParam Text - The fixed texts of the tokens read at or under the path. Where there are any, a string is admitted and holds when
 * it is the text of one of those tokens.
 * @param value - A node of the language, parsed or built, read by the rows of the engine that stamped it, a kind id of the
 * language, or a token's text, each read by the rows its engine loaded.
 * @throws When given a kind id or a text before an engine of the language has loaded.
 */
export type PortableGuard<
	Ids extends number,
	Node extends { readonly $type: number } = { readonly $type: number },
	Kind extends number = never,
	Text extends string = never
> = <T extends Node | Kind | ([Text] extends [never] ? never : string)>(
	value: T
) => value is T extends string ? T & Text : T extends number ? T & Ids : T & { readonly $type: Ids };

/** What a bound grammar adds for the portable engine: its grammar map, which types a parse's projection, its vocabulary namespaces of kind ids and of guards, and its build functions. */
export interface PortableSurface {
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

/** Loads a bound grammar's generated portable modules: its build functions by vocabulary path, and its projection. */
export interface PortableModules {
	readonly build: () => Promise<object>;
	readonly project: () => Promise<(node: { readonly $type: number } | number, carried?: PortableCarried) => unknown>;
}
