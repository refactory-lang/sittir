import { byCodepoint, pathAbove, type Vocabulary } from './vocabulary.ts';

export interface PathValue {
	readonly segment: string;
	readonly fact: string;
	readonly beneath?: string;
}

export interface PathCase {
	readonly held: readonly PathValue[];
	readonly path: string;
}

export interface KindModifiers {
	readonly values: readonly PathValue[];
	readonly cases: readonly PathCase[];
	readonly listed: readonly string[];
}

interface KeptPath {
	readonly kind: string;
	readonly held: readonly PathValue[];
}

function keptBy({ kinds }: Pick<Vocabulary, 'kinds'>, path: string): KeptPath {
	const held: PathValue[] = [];
	let kind = path;
	for (let fact = kinds.get(kind)?.fact; fact !== undefined; ) {
		const above = pathAbove(kind);
		const next = kinds.get(above)?.fact;
		held.unshift({ segment: kind.slice(above.length + 1), fact, ...(next === fact ? { beneath: above.slice(pathAbove(above).length + 1) } : {}) });
		[kind, fact] = [above, next];
	}
	return { kind, held };
}

const keyOf = ({ segment, fact, beneath = '' }: PathValue): string => `${fact} ${beneath} ${segment}`;

const nameOf = ({ segment, beneath }: PathValue): string => (beneath === undefined ? segment : `${beneath}.${segment}`);

export function kindModifiersOf(vocabulary: Pick<Vocabulary, 'kinds'>, modifiers: ReadonlyMap<string, readonly string[]>): ReadonlyMap<string, KindModifiers> {
	const byKind = Map.groupBy(
		[...modifiers].map(([path, listed]) => ({ path, listed, ...keptBy(vocabulary, path) })),
		({ kind }) => kind
	);
	return new Map(
		[...byKind].sort(([a], [b]) => byCodepoint(a, b)).flatMap(([kind, kept]): [string, KindModifiers][] => {
			const known = new Map(kept.flatMap(({ held }) => held.map((value) => [keyOf(value), value] as const)));
			const values = [...known.values()].sort((a, b) => byCodepoint(nameOf(a), nameOf(b)));
			const listed = [...new Set(kept.flatMap((at) => at.listed))].sort(byCodepoint);
			const twice = values.find(({ segment }) => listed.includes(segment));
			if (twice !== undefined) throw new Error(`bindings: ${kind} keeps ${twice.segment} in its path and also lists it in $modifiers; one name names one step`);
			if (values.length === 0 && listed.length === 0) return [];
			return [[kind, { values, cases: kept.map(({ held, path }) => ({ path, held: held.map((value) => known.get(keyOf(value))!) })), listed }]];
		})
	);
}
