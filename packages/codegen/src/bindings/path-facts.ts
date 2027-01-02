import { ANY, type Declared, type DeclaredKind, type DeclaredSlot, type Feature, isKind, lineageOf, NEVER } from './vocabulary.ts';
import { camel, snake } from './names.ts';

export interface FactValue {
	readonly qname: string;
	readonly fact: string;
	readonly segments: readonly string[];
	readonly within: readonly string[];
	readonly without: readonly string[];
	readonly slots: readonly DeclaredSlot[];
	readonly feature: string;
}

export interface FactLine {
	readonly path: string;
	readonly fact: string;
	readonly takes: boolean;
	readonly values: readonly string[];
	readonly feature: string | undefined;
	readonly holder?: string;
}

export interface DerivedKind extends DeclaredKind {
	readonly owner: string;
	readonly value: string;
	readonly line: FactLine;
	readonly feature: string;
	readonly holder?: string;
}

export interface PathFacts {
	readonly order: readonly string[];
	readonly values: readonly FactValue[];
	readonly lines: readonly FactLine[];
	readonly derived: readonly DerivedKind[];
}

interface Declarations {
	readonly feature: string | undefined;
	readonly declared: readonly Declared[];
}

const factOf = (d: Declared, order: readonly string[]): string | undefined => {
	const top = camel(snake(d.qname.replace(/\..*$/, '')));
	return d.path === undefined && order.includes(top) ? top : undefined;
};

const isLine = (slot: DeclaredSlot, order: readonly string[]): boolean => order.includes(slot.name) && (slot.fact === true || slot.type === NEVER);

export const withoutFacts = <D extends Declared>(declared: readonly D[], order: readonly string[]): D[] =>
	declared.flatMap((d) => (factOf(d, order) !== undefined ? [] : [d.slots.some((slot) => isLine(slot, order)) ? { ...d, slots: d.slots.filter((slot) => !isLine(slot, order)) } : d]));

export function pathFacts(order: readonly string[], base: readonly Declared[], features: readonly Feature[]): PathFacts {
	const all: readonly Declarations[] = [{ feature: undefined, declared: base }, ...features.map((feature) => ({ feature: feature.name, declared: feature.stubs }))];
	const kinds = new Map(all.flatMap(({ declared }) => declared.filter(isKind).map((kind) => [kind.qname, kind] as const)));
	const values = all.flatMap(({ feature, declared }) =>
		declared.flatMap((d): FactValue[] => {
			const fact = factOf(d, order);
			if (fact === undefined) return [];
			if (feature === undefined) throw new Error(`vocabulary: a base file declares ${d.qname}, and only a feature declares a value of ${fact}`);
			const [top = '', ...beneath] = d.qname.split('.');
			return [{ qname: d.qname, fact, segments: beneath.length === 0 ? [top] : beneath, within: d.within ?? [], without: d.without ?? [], slots: d.slots, feature }];
		})
	);
	const lines = all.flatMap(({ feature, declared }) =>
		declared.flatMap((d) =>
			d.slots
				.filter((slot) => isLine(slot, order))
				.map((slot): FactLine => {
					const owner = kinds.get(d.qname)?.path;
					if (owner === undefined) throw new Error(`vocabulary: ${d.qname} takes ${slot.name} and is no kind`);
					return { path: owner, fact: slot.name, takes: slot.fact === true, values: slot.references.filter((name) => !name.endsWith(`.${ANY}`)), feature, ...(slot.holder === undefined ? {} : { holder: slot.holder }) };
				})
		)
	);
	return { order, values, lines, derived: derivedKinds(order, values, lines, [...kinds.values()]) };
}

function derivedKinds(order: readonly string[], values: readonly FactValue[], lines: readonly FactLine[], kinds: readonly DeclaredKind[]): DerivedKind[] {
	const linesAt = Map.groupBy(lines, ({ path, fact }) => `${path} ${fact}`);
	for (const said of linesAt.values()) {
		const named = said.flatMap(({ values: names }) => names);
		if (said.filter(({ values: names }) => names.length === 0).length > 1 || new Set(named).size < named.length || (said.length > 1 && said.some(({ takes }) => !takes)))
			throw new Error(`vocabulary: ${said[0]!.path} says twice whether it takes ${said[0]!.fact}`);
	}
	const lineTaking = (lineage: readonly string[], { fact, qname }: FactValue): FactLine | undefined => {
		let every: FactLine | undefined;
		for (const at of lineage) {
			const said = linesAt.get(`${at} ${fact}`) ?? [];
			if (said.some(({ takes }) => !takes)) return every;
			const named = said.find(({ values: names }) => names.includes(qname));
			if (named !== undefined) return named;
			every ??= said.find(({ values: names }) => names.length === 0);
		}
		return every;
	};
	const admits = ({ within, without }: FactValue, path: string): boolean => {
		const beneath = (at: string): boolean => path === at || path.startsWith(`${at}.`);
		return (within.length === 0 || within.some(beneath)) && !without.some(beneath);
	};
	const parentPath = new Map(kinds.map((kind) => [kind.qname, kind.path]));
	const lineage = new Map(kinds.map((kind) => [kind.path, { parent: kind.parent === undefined ? undefined : parentPath.get(kind.parent) }]));
	const beneath = (fact: string): readonly FactValue[] => values.filter((value) => value.fact === fact).sort((a, b) => a.segments.length - b.segments.length);
	return kinds.flatMap((kind) => {
		const line = lineageOf(kind.path, (at) => lineage.get(at));
		let bases: readonly { readonly qname: string; readonly path: string; readonly holder?: string }[] = [kind];
		const derived: DerivedKind[] = [];
		for (const fact of order) {
			const added = bases.flatMap((base) =>
				beneath(fact).flatMap((value): DerivedKind[] => {
					const taken = admits(value, kind.path) ? lineTaking(line, value) : undefined;
					if (taken === undefined) return [];
					const above = value.segments.slice(0, -1);
					const path = [base.path, ...value.segments.map(snake)].join('.');
					const holder = taken.holder ?? base.holder;
					if (base.holder !== undefined && base.holder !== holder) throw new Error(`vocabulary: ${path} stands in ${base.holder} and in ${holder}; the facts of a path name one holder`);
					return [
						{
							qname: [base.qname, ...value.segments].join('.'),
							path,
							parent: [base.qname, ...above].join('.'),
							heritage: [],
							restated: [],
							slots: value.slots,
							owner: kind.path,
							value: value.qname,
							line: taken,
							feature: value.feature,
							...(holder === undefined ? {} : { holder })
						}
					];
				})
			);
			derived.push(...added);
			bases = [...bases, ...added];
		}
		return derived;
	});
}
