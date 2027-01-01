import { countedLike } from '../engine-scope.ts';

export type PathBuild = ((input: never) => unknown) | object;

const isStructure = (input: unknown): input is { readonly $modifiers?: readonly string[] } => typeof input === 'object' && input !== null && !Array.isArray(input) && !('$type' in input);

export function withModifiers(input: unknown, names: readonly string[]): unknown {
	if (input === undefined) return { $modifiers: names };
	if (typeof input !== 'object') return { $value: input, $modifiers: names };
	if (!isStructure(input)) return input;
	return { ...input, $modifiers: input.$modifiers?.length ? [...new Set([...input.$modifiers, ...names])] : names };
}

export function listing(build: PathBuild, names: readonly string[]): PathBuild {
	if (typeof build !== 'function') return {};
	const own = build as (input: never) => unknown;
	const once = [...new Set(names)];
	return countedLike((input: unknown) => own(withModifiers(input, once) as never), own);
}

export function steps<F extends PathBuild>(build: F, makers: Readonly<Record<string, () => PathBuild>>): F {
	for (const [name, make] of Object.entries(makers)) {
		if (Object.hasOwn(build, name)) continue;
		let made: PathBuild | undefined;
		Object.defineProperty(build, name, { get: () => (made ??= make()) });
	}
	return build;
}

export function unstepped(path: string, values: number, facts: readonly (readonly string[])[]): never {
	const chosen: string[] = [];
	let bit = 1;
	for (const names of facts) {
		const held: string[] = [];
		for (const name of names) {
			if ((values & bit) !== 0) held.push(name);
			bit *= 2;
		}
		for (const name of held) {
			const [wider, narrower] = name.split('.');
			if (narrower !== undefined && !held.includes(wider!)) throw new Error(`portable build: ${path} takes ${narrower} only after ${wider}`);
		}
		const apart = held.filter((name) => !name.includes('.'));
		if (apart.length > 1) throw new Error(`portable build: ${path} takes ${apart.join(' or ')}, not both`);
		chosen.push(...held);
	}
	throw new Error(`portable build: ${path} has no form that is ${chosen.join(' and ')}`);
}
