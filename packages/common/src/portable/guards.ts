import { inLanguage } from '../language.ts';
import { hasKind } from './slot-values.ts';

export { storedSlotRead } from '../stored-slot.ts';
export { anchoredValues, delimitersOf, isNode, keywordItems, presentItems, valueKind, valueText } from './slot-values.ts';

/** Whether a kind reads as a path; `node` is the node of that kind, absent for a bare kind id. */
export type PathTest = (kind: number, node?: object) => boolean;

type At = (path: string, test: PathTest, beneath?: object) => object;

/** A language's vocabulary paths, nested by segment: built by what makes a kind's node and what makes a namespace's. */
export type PathTree = (kind: At, namespace: At) => object;

export const pathKinds = (tree: PathTree): object =>
	Object.freeze(
		tree(
			(path, _test, beneath) => Object.freeze({ $path: path, ...beneath }),
			(path, _test, beneath) => Object.freeze({ $namespace: path, ...beneath })
		)
	);

export const pathGuards = (tree: PathTree, kindsOfText: (text: string) => readonly number[], language: object): object => {
	const ofLanguage = inLanguage(language);
	const guard: At = (_path, test, beneath = {}) =>
		Object.freeze(
			Object.defineProperties((value: unknown): boolean => {
				if (typeof value === 'number') return test(value);
				if (typeof value === 'string') return kindsOfText(value).some((kind) => test(kind));
				return hasKind(value) && ofLanguage(value) && test(value.$type, value);
			}, Object.getOwnPropertyDescriptors(beneath))
		);
	return Object.freeze(tree(guard, guard));
};
