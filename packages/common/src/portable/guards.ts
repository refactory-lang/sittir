import { inLanguage } from '../language.ts';
import { hasKind } from './slot-values.ts';

export { storedSlotRead } from '../stored-slot.ts';
export { anchoredValues, delimitersOf, isNode, keywordItems, presentItems, sameText, textsOf, valueKind, valueText } from './slot-values.ts';

/** Whether a kind reads as a path; `node` is the node of that kind, absent for a bare kind id. */
export type PathTest = (kind: number, node?: object) => boolean;

/** Whether a text reads as a path though no kind is fixed to it: the whole text of a node with slots (python's `str` in an annotation). */
export type TextTest = (text: string) => boolean;

/** Whether a structure with this `$path` reads as a path. */
export type StructureTest = (path: string) => boolean;

type Guard = (value: unknown) => boolean;

type At = (path: string, test: PathTest, beneath?: object, claimed?: TextTest) => object;

type Stepped = (kind: object, values: KeptValues, listed: Readonly<Record<string, PathTest>>) => object;

/**
 * A language's vocabulary paths, nested by segment: built by what makes a kind's node, what makes a namespace's, and what gives a kind its
 * modifiers as steps: `values` are those its paths keep, and `listed` the others, each with what tells that a node has it.
 */
export type PathTree = (kind: At, namespace: At, stepped: Stepped) => object;

/** The entry of a kind's path in a tree of kinds, holding the entries beneath it. */
export const pathKind = (path: string, beneath: object = {}): object => Object.freeze({ $path: path, ...beneath });

/** The entry of a namespace's path in a tree of kinds, holding the entries beneath it. */
export const namespaceKind = (path: string, beneath: object = {}): object => Object.freeze({ $namespace: path, ...beneath });

export const pathKinds = (tree: PathTree): object =>
	Object.freeze(
		tree(
			(path, _test, beneath) => pathKind(path, beneath),
			(path, _test, beneath) => namespaceKind(path, beneath),
			(kind) => kind
		)
	);

const isStructure = (value: unknown): value is { readonly $path: string; readonly $modifiers?: readonly string[] } => typeof value === 'object' && value !== null && typeof (value as { readonly $path?: unknown }).$path === 'string';

/** Whether a `$path` is `root` or lies under it. */
export const liesUnder = (path: string, root: string): boolean => path === root || (path.startsWith(root) && path[root.length] === '.');

/** The test of a `$path` that is `root` or lies under it. */
export const pathsUnder = (root: string): StructureTest => (path) => liesUnder(path, root);

/** Freezes a tree of guards, from its leaves up. */
export const frozenGuards = <T extends object>(tree: T): T => {
	for (const beneath of Object.values(tree)) frozenGuards(beneath);
	return Object.freeze(tree);
};

/**
 * The values a kind's paths keep, one entry per fact. Each value has the names of its narrower ones (rust's `public`, with `restricted`), whose
 * guards stand beneath its own.
 */
export type KeptValues = readonly Readonly<Record<string, readonly string[]>>[];

/**
 * Gives the guard of a kind, and the guards of the values its paths keep, every modifier of the kind as a step. A step's guard holds where the
 * guard before it and the modifier's own both hold, so the order doesn't matter. Once a value is chosen, its narrower ones are steps, and the
 * other values of its fact are none.
 *
 * @param kind - The kind's guard, with the guard of each value beneath it. It is changed and returned, so it can't be frozen yet.
 * @param values - The values kept in the kind's paths.
 * @param listed - The guard of each modifier that is listed in `$modifiers`.
 */
export const guardSteps = <G extends object>(kind: G, values: KeptValues, listed: Readonly<Record<string, Guard>>): G => {
	type Guards = Readonly<Record<string, Guard>>;
	const at = kind as unknown as Readonly<Record<string, Guard & Guards>>;
	const factOf = new Map(values.flatMap((fact, i) => Object.keys(fact).map((value) => [value, i] as const)));
	const narrowerOf = (value: string): Guards => Object.fromEntries((values[factOf.get(value)!]?.[value] ?? []).map((name) => [name, at[value]![name]!]));
	const chosen = new WeakMap<object, { readonly facts: number; readonly narrower: Guards }>();
	const made = new WeakMap<object, Map<string, Guard>>();
	const choosing = (before: { readonly facts: number; readonly narrower: Guards }, name: string) =>
		name in before.narrower || !factOf.has(name) ? before : { facts: before.facts | (1 << factOf.get(name)!), narrower: { ...before.narrower, ...narrowerOf(name) } };
	const after = (held: Guard, name: string, asked: Guard): Guard => {
		const known = made.get(held) ?? new Map<string, Guard>();
		made.set(held, known);
		let step = known.get(name);
		if (step === undefined) {
			const both: Guard = (value) => held(value) && asked(value);
			const now = choosing(chosen.get(held)!, name);
			for (const [segment, guard] of Object.entries(now.narrower)) Object.defineProperty(both, segment, { get: () => after(both, segment, guard) });
			step = Object.freeze(give(both, now) as Guard);
			known.set(name, step);
		}
		return step;
	};
	const shared = new Map<number, object>();
	const stepsBeside = (facts: number): object => {
		const known = shared.get(facts);
		if (known !== undefined) return known;
		const open = [...factOf].filter(([, fact]) => (facts & (1 << fact)) === 0).map(([value]) => [value, at[value]!] as const);
		const steps = Object.defineProperties(
			Object.create(Function.prototype) as object,
			Object.fromEntries(
				[...open, ...Object.entries(listed)].map(([name, asked]) => [
					name,
					{
						get(this: Guard) {
							return after(this, name, asked);
						}
					}
				])
			)
		);
		shared.set(facts, Object.freeze(steps));
		return steps;
	};
	const give = (guard: object, now: { readonly facts: number; readonly narrower: Guards }): object => {
		chosen.set(guard, now);
		return Object.setPrototypeOf(guard, stepsBeside(now.facts)) as object;
	};
	const giveBeneath = (guard: object, before: { readonly facts: number; readonly narrower: Guards }, names: Iterable<string>): void => {
		for (const name of names) {
			const beneath = (guard as Guards)[name]!;
			const now = choosing(before, name);
			give(beneath, now);
			giveBeneath(beneath, now, Object.keys(beneath));
		}
	};
	const none = { facts: 0, narrower: {} };
	giveBeneath(kind, none, factOf.keys());
	give(kind, none);
	return kind;
};

/**
 * The guards of a kind's listed modifiers on a portable surface: a structure answers by its `$modifiers`, and anything else by the step of
 * the language's own guard.
 */
export const listedGuards = (guard: object, names: readonly string[]): Readonly<Record<string, Guard>> =>
	Object.fromEntries(
		names.map((name) => {
			let own: Guard | undefined;
			return [name, (value: unknown) => (isStructure(value) ? value.$modifiers?.includes(name) === true : (own ??= (guard as Readonly<Record<string, Guard>>)[name]!)(value))];
		})
	);

/** A portable surface's guard of a path: `guard`, which tests nodes, kind ids and texts, and `holds`, which tests a structure by its `$path`. */
export const structureGuard = (guard: Guard, holds: StructureTest, beneath: object = {}): Guard =>
	Object.defineProperties((value: unknown): boolean => guard(value) || (isStructure(value) && holds(value.$path)), Object.getOwnPropertyDescriptors(beneath));

/** A portable surface's guard of a path its language never reads: no node answers it, and a structure answers by its `$path`. */
export const unreadGuard = (holds: StructureTest, beneath: object = {}): Guard => structureGuard(() => false, holds, beneath);

export const pathGuards = (tree: PathTree, kindsOfText: (text: string) => readonly number[], language: object): object => {
	const ofLanguage = inLanguage(language);
	const tests =
		(test: PathTest, claimed?: TextTest): Guard =>
		(value) => {
			if (typeof value === 'number') return test(value);
			if (typeof value === 'string') return claimed?.(value) === true || kindsOfText(value).some((kind) => test(kind));
			return hasKind(value) && ofLanguage(value) && test(value.$type, value);
		};
	const guard: At = (_path, test, beneath = {}, claimed) => Object.defineProperties(tests(test, claimed), Object.getOwnPropertyDescriptors(beneath));
	const stepped: Stepped = (kind, values, listed) => guardSteps(kind, values, Object.fromEntries(Object.entries(listed).map(([name, test]) => [name, tests(test)])));
	return frozenGuards(tree(guard, guard, stepped));
};
