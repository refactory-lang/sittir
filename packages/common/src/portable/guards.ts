import { inLanguage } from '../language.ts';
import { hasKind } from './slot-values.ts';

export { storedSlotRead } from '../stored-slot.ts';
export { anchoredValues, delimitersOf, isNode, keywordItems, presentItems, valueKind, valueText } from './slot-values.ts';

/** Whether a kind reads as a path; `node` is the node of that kind, absent for a bare kind id. */
export type PathTest = (kind: number, node?: object) => boolean;

/** Whether a text reads as a path though no kind is fixed to it: the whole text of a node with slots (python's `str` in an annotation). */
export type TextTest = (text: string) => boolean;

/** Whether a structure with this `$path` reads as a path. */
export type StructureTest = (path: string) => boolean;

type Guard = (value: unknown) => boolean;

type At = (path: string, test: PathTest, beneath?: object, claimed?: TextTest) => object;

/** A language's vocabulary paths, nested by segment: built by what makes a kind's node and what makes a namespace's. */
export type PathTree = (kind: At, namespace: At) => object;

/** The entry of a kind's path in a tree of kinds, holding the entries beneath it. */
export const pathKind = (path: string, beneath: object = {}): object => Object.freeze({ $path: path, ...beneath });

/** The entry of a namespace's path in a tree of kinds, holding the entries beneath it. */
export const namespaceKind = (path: string, beneath: object = {}): object => Object.freeze({ $namespace: path, ...beneath });

export const pathKinds = (tree: PathTree): object =>
	Object.freeze(
		tree(
			(path, _test, beneath) => pathKind(path, beneath),
			(path, _test, beneath) => namespaceKind(path, beneath)
		)
	);

const isStructure = (value: unknown): value is { readonly $path: string } => typeof value === 'object' && value !== null && typeof (value as { readonly $path?: unknown }).$path === 'string';

/** Whether a `$path` is `root` or lies under it. */
export const liesUnder = (path: string, root: string): boolean => path === root || (path.startsWith(root) && path[root.length] === '.');

/** The test of a `$path` that is `root` or lies under it. */
export const pathsUnder = (root: string): StructureTest => (path) => liesUnder(path, root);

/** A portable surface's guard of a path: `guard`, which tests nodes, kind ids and texts, and `holds`, which tests a structure by its `$path`. */
export const structureGuard = (guard: Guard, holds: StructureTest, beneath: object = {}): Guard =>
	Object.freeze(Object.defineProperties((value: unknown): boolean => guard(value) || (isStructure(value) && holds(value.$path)), Object.getOwnPropertyDescriptors(beneath)));

/** A portable surface's guard of a path its language never reads: no node answers it, and a structure answers by its `$path`. */
export const unreadGuard = (holds: StructureTest, beneath: object = {}): Guard => structureGuard(() => false, holds, beneath);

export const pathGuards = (tree: PathTree, kindsOfText: (text: string) => readonly number[], language: object): object => {
	const ofLanguage = inLanguage(language);
	const guard: At = (_path, test, beneath = {}, claimed) =>
		Object.freeze(
			Object.defineProperties((value: unknown): boolean => {
				if (typeof value === 'number') return test(value);
				if (typeof value === 'string') return claimed?.(value) === true || kindsOfText(value).some((kind) => test(kind));
				return hasKind(value) && ofLanguage(value) && test(value.$type, value);
			}, Object.getOwnPropertyDescriptors(beneath))
		);
	return Object.freeze(tree(guard, guard));
};
