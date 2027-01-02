export interface PathValue {
	readonly segment: string;
	readonly fact: string;
	readonly beneath?: string;
}

export interface PathCase {
	readonly held: readonly number[];
	readonly path: string;
	readonly unlisted?: readonly string[];
}

export interface KindModifiers {
	readonly values: readonly PathValue[];
	readonly cases: readonly PathCase[];
	readonly unbuilt: readonly PathCase[];
	readonly listed: readonly string[];
}

export const needsSteps = ({ values, listed }: KindModifiers): boolean => listed.length > 0 || new Set(values.map(({ fact }) => fact)).size > 1;

export type Leads = ReadonlyMap<string, readonly (readonly [segment: string, path: string])[]>;

export const leadsOf = ({ values, cases, unbuilt }: KindModifiers, isOffered: (path: string) => boolean = () => true): Leads => {
	const offered = [...cases, ...unbuilt].filter(({ path }) => isOffered(path));
	return new Map(
		offered.map(({ path, held }) => [
			path,
			offered.flatMap((other) => {
				const [added, ...more] = other.held.filter((value) => !held.includes(value));
				return added !== undefined && more.length === 0 && other.held.length === held.length + 1 ? [[values[added]!.segment, other.path] as const] : [];
			})
		])
	);
};

export type KeptValues = readonly Readonly<Record<string, readonly string[]>>[];

export const keptValuesOf = ({ values }: KindModifiers): KeptValues =>
	[...Map.groupBy(values, ({ fact }) => fact).values()].map((held) =>
		Object.fromEntries(held.flatMap(({ segment, beneath }) => (beneath === undefined ? [[segment, held.flatMap((value) => (value.beneath === segment ? [value.segment] : []))] as const] : [])))
	);
