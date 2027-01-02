import { countedLike } from '../engine-scope.ts';

export type PathBuild = ((input: never) => unknown) | object;

const isStructure = (input: unknown): input is { readonly $modifiers?: readonly string[] } => typeof input === 'object' && input !== null && !Array.isArray(input) && !('$type' in input);

export function withModifiers(input: unknown, names: readonly string[]): unknown {
	if (!isStructure(input)) return input;
	const stated = { ...input, $modifiers: input.$modifiers?.length ? [...new Set([...input.$modifiers, ...names])] : names };
	const prototype = Object.getPrototypeOf(input) as unknown;
	return prototype === Object.prototype || prototype === null ? stated : Object.create(input, Object.getOwnPropertyDescriptors(stated));
}

export type Unlisted = readonly [path: string, names: readonly string[]];

export function listing(build: PathBuild, names: readonly string[], unlisted?: Unlisted): PathBuild {
	const refused = unlisted?.[1].find((name) => names.includes(name));
	if (refused !== undefined) throw new Error(`portable build: ${unlisted![0]} builds no modifier ${refused}`);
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
	const refuse = (why: string): never => {
		throw new Error(`portable build: ${path} ${why}`);
	};
	const chosen: string[] = [];
	let bit = 1;
	for (const names of facts) {
		const held: string[] = [];
		for (const name of names) {
			if ((values & bit) !== 0) held.push(name);
			bit *= 2;
		}
		const lone = held.find((name) => name.includes('.') && !held.includes(name.slice(0, name.indexOf('.'))));
		const apart = held.filter((name) => !held.some((other) => other.startsWith(`${name}.`)));
		if (lone !== undefined) {
			const segment = lone.slice(lone.indexOf('.') + 1);
			const wider = names.flatMap((name) => (name.endsWith(`.${segment}`) ? [name.slice(0, -segment.length - 1)] : []));
			const others = apart.filter((name) => name !== lone);
			refuse(others.some((name) => wider.some((value) => name.endsWith(`.${value}`))) ? `takes ${[...others, segment].join(' or ')}, not both` : `takes ${segment} only after ${wider.join(' or ')}`);
		}
		const [one, other] = apart;
		if (one !== undefined && other !== undefined) {
			const [wide, narrow] = names.includes(`${other}.${one}`) ? [other, one] : [one, other];
			refuse(names.includes(`${wide}.${narrow}`) ? `takes ${narrow} only after ${wide}` : `takes ${apart.join(' or ')}, not both`);
		}
		chosen.push(...held);
	}
	return refuse(`has no form that is ${chosen.join(' and ')}`);
}
