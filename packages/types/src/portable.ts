import type { GrammarMap } from './vocabulary/map.ts';

/** A portable kind: one vocabulary path. */
export type PortableKind<Path extends string = string> = { readonly $path: Path };

/** A portable namespace: a prefix of vocabulary paths that is no path itself; it names the kinds beneath it, with no `$path` of its own. */
export type PortableNamespace<Path extends string = string> = { readonly $namespace: Path };

/**
 * Whether `value` reads as a vocabulary path or one under it, narrowing it to the grammar kinds read there, or to their texts.
 *
 * @typeParam Ids - The grammar kinds read at or under the path.
 * @typeParam Node - The grammar's node union; a node of another language, or one whose language is unknown, is refused.
 * @typeParam Kind - The grammar's kind-id enum: a bare kind id of the language is read by its kind and fixed text. A value typed as
 * a plain `number` is still admitted by the type, since a numeric enum accepts one.
 * @typeParam Text - The fixed texts of the tokens read at or under the path. Where there are any, a string is admitted and holds when
 * it is the text of one of those tokens.
 * @param value - A node of the language, parsed or built, a kind id of the language, or a token's text. A node no engine of the
 * language stamped is not admitted.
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
