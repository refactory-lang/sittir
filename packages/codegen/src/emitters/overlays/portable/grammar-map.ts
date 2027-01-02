import { GENERATED_HEADER } from '../../../util/generated-source.ts';
import { byCodepoint, compositionOf, headOf, lineageOf, takesLists, textKind, textValued } from '../../../bindings/vocabulary.ts';
import { posix } from 'node:path';
import { PORTABLE_FITS_TEST, PORTABLE_SURFACE_FILE, grammarDisplayName, moduleSpecifier } from '../../../grammars.ts';
import { PORTABLE_MAP_FILE, type GrammarName } from '@semmetree/model/grammars';
import { stringLiteral as q } from '../../../util/string-literal.ts';
import { type PortableBuildArm, type PortableBuildTable, type PortablePickTest, type PortableSlotRoute, builtModifiers, containerLists, containerSetModifiers, textBuilt } from '@semmetree/model/portable-table';
import { holdsList, kindsWithWrappers } from '@semmetree/model/portable-seats';
import type { NodeMap } from '../../../compiler/types.ts';
import type { AssembledNode } from '../../../compiler/model/node-map.ts';
import { isFoldedCopy, surfaceNodeOf } from '../../../compiler/model/node-map.ts';
import { findKindEntry } from '../../../compiler/model/kind-discriminant.ts';
import { kindDiscriminantExpr } from '../../kind-discriminant.ts';
import { emitShapeFailure } from '../../../compiler/diagnostics/emit-diagnostics.ts';
import { exactReadsOf, type ExactArms, type ExactReads, type ExactSet, type ExactSets, type ExactSlots } from './exact.ts';
import type { PortableMapInput } from './portable-map.ts';
import { refusedTextsOf, type SlotTexts } from './refused-texts.ts';
import type { WordType } from './id-paths.ts';
import { foldMemberNameOf, foldMemberTypeText, foldNarrowingNameOf, foldNarrowingsOf } from '../../types.ts';

export const VOCABULARY_MODULE = '@semmetree/types/vocabulary';

export const grammarMapName = (grammar: string): string => `${grammarDisplayName(grammar as GrammarName)}Map`;

const unmappedName = (grammar: string, kind: string): string => `${grammar}:${kind}`;

function unmappedKindsBlock(
	module: string,
	grammar: string,
	nodeMap: NodeMap,
	kinds: Iterable<string>
): string[] {
	const entries = [...new Set(kinds)].sort().flatMap((kind) => {
		const typeName = surfaceNodeOf(nodeMap.nodes.get(kind))?.typeName;
		return typeName === undefined ? [] : [`\t\treadonly ${q(unmappedName(grammar, kind))}: T.${typeName}.Parsed;`];
	});
	return entries.length === 0
		? []
		: [`declare module ${q(module)} {`, '\tinterface UnmappedKinds {', ...entries, '\t}', '}'];
}

type FormFact =
	| { readonly fact: 'required' | 'absent' | 'empty' | 'nonEmpty' | 'twoOrMore' | 'atMostOne'; readonly slot: string }
	| { readonly fact: 'typed'; readonly slot: string; readonly type: string };

type FormFacts = ReadonlyMap<string, FormFact>;

const factsOf = (facts: Iterable<FormFact>): FormFacts => new Map([...facts].map((fact) => [JSON.stringify(fact), fact]));

const requiring = (slots: Iterable<string>): readonly FormFact[] => [...slots].map((slot) => ({ fact: 'required', slot }));

const lacking = (slots: Iterable<string>): readonly FormFact[] => [...slots].map((slot) => ({ fact: 'absent', slot }));

const COVERED_BY: Readonly<Partial<Record<FormFact['fact'], FormFact['fact']>>> = { required: 'absent', nonEmpty: 'empty' };

function joinedForms(forms: readonly FormFacts[]): readonly FormFacts[] {
	const beyond = (a: FormFacts, b: FormFacts): readonly FormFact[] => [...a].flatMap(([key, fact]) => (b.has(key) ? [] : [fact]));
	const cover = (a: FormFacts, b: FormFacts): boolean => {
		const [[own, ...more], [other, ...rest]] = [beyond(a, b), beyond(b, a)];
		return own !== undefined && other !== undefined && more.length === 0 && rest.length === 0 && own.slot === other.slot && COVERED_BY[own.fact] === other.fact;
	};
	for (const [i, a] of forms.entries())
		for (const [j, b] of forms.entries()) {
			if (i === j) continue;
			if (beyond(b, a).length === 0) return joinedForms(forms.filter((_, at) => at !== i));
			if (cover(a, b)) return joinedForms(forms.flatMap((form, at) => (at === j ? [] : at === i ? [new Map([...a].filter(([key]) => b.has(key)))] : [form])));
		}
	return forms;
}

const slottedOf = ({ input: { vocabulary } }: PortableMapInput, path: string, sets: ReadonlyMap<string, ExactSet>): ReadonlyMap<string, ExactSet> => {
	const slotted = (slot: string): boolean =>
		vocabulary.kinds.get(lineageOf(path, (at) => vocabulary.kinds.get(at)).find((at) => vocabulary.kinds.get(at)?.own.has(slot)) ?? '')?.own.get(slot)?.slot === true;
	return new Map([...sets].filter(([slot]) => slotted(slot)).sort(([a], [b]) => byCodepoint(a, b)));
};

export function mapSlots(mapInput: PortableMapInput, exact: ExactSlots): ExactSlots {
	return new Map(
		[...exact]
			.sort(([a], [b]) => byCodepoint(a, b))
			.flatMap(([path, sets]): [string, ReadonlyMap<string, ExactSet>][] => {
				if (textKind(mapInput.input.vocabulary, path)) return [];
				const kept = slottedOf(mapInput, path, sets);
				return kept.size === 0 ? [] : [[path, kept]];
			})
	);
}

const armNameOf = (nodeMap: NodeMap, kind: string): string => {
	const node = nodeMap.nodes.get(kind);
	return node === undefined ? kind : foldMemberNameOf(node, (named) => named.kind);
};

interface HeldArms {
	readonly path: string;
	readonly kinds: readonly string[];
}

type ArmNames = Readonly<Record<string, readonly string[]>>;

export interface MapArms {
	readonly armsOf: (set: ExactSet) => readonly string[];
	readonly namesOf: (set: ExactSet) => ArmNames;
	readonly held: ReadonlyMap<string, HeldArms>;
}

export interface MapFoldNarrowings {
	readonly typeOf: (names: readonly string[]) => string;
	readonly rawOf: (kind: string, set: ExactSet) => readonly (readonly string[])[] | undefined;
}

export function mapFoldNarrowingsOf(mapInput: PortableMapInput): MapFoldNarrowings {
	const { nodeMap } = mapInput;
	const narrowing = foldNarrowingsOf(nodeMap, mapInput.kindEntries);
	const members = new Map([...narrowing.keys()].map((member) => [foldNarrowingNameOf(member), member] as const));
	const typeOf = (names: readonly string[]): string => {
		if (names.length === 1) return names[0]!;
		const held = names.map((name) => members.get(name)!);
		const fold = held[0]!.foldedInto!.typeName;
		const accessors = [...new Set(held.flatMap((member) => narrowing.get(member)!.map(([accessor]) => accessor)))].sort();
		const readOf = (member: AssembledNode, accessor: string): string => `ReturnType<${narrowing.get(member)!.some(([narrowed]) => narrowed === accessor) ? foldNarrowingNameOf(member) : `T.${fold}`}['${accessor}']>`;
		return `{ readonly $type: ${names[0]}['$type']; ${accessors.map((accessor) => `readonly ${accessor}: () => ${held.slice(1).reduce((read, member) => `Extract<${read}, ${readOf(member, accessor)}>`, readOf(held[0]!, accessor))}`).join('; ')} }`;
	};
	const rawOf = (kind: string, set: ExactSet): readonly (readonly string[])[] | undefined => {
		const member = nodeMap.nodes.get(kind);
		if (member === undefined || !narrowing.has(member)) return undefined;
		const held = [
			...new Map(
				Object.entries(set.narrowings)
					.filter(([child]) => set.kinds.includes(child))
					.flatMap(([, admitted]) => admitted)
					.filter((names) => members.get(names[0]!)!.foldedInto?.kind === member.foldedInto?.kind)
					.map((names) => [names.join(' & '), names] as const)
			).values()
		];
		const own = foldNarrowingNameOf(member);
		return held.length === 0 ? [[own]] : held.filter((names) => names.includes(own));
	};
	return { typeOf, rawOf };
}

const wordArmOf = (map: string, path: string, { shared }: WordType): string => (shared ? `V.Word<${q(path)}, V.Text<${map}, ${q(path)}>>` : `V.Word<${q(path)}>`);

export function mapArmsOf(mapInput: PortableMapInput, reads: ExactReads, map: string, exact: ExactArms, stated: MapForms['arms']): MapArms {
	const { nodeMap, input, table } = mapInput;
	const viewed = new Set(reads.viewed);
	const texts = new Set(reads.textPaths);
	const held = new Map<string, HeldArms>();
	const pickedByHolder = (path: string): boolean => (table.paths[path]?.arms ?? []).some((arm) => arm.holders !== undefined);
	const armsHeld = (path: string, kinds: readonly string[]): readonly string[] =>
		(kinds.length < (exact.get(path)?.size ?? 0) || pickedByHolder(path)) && kinds.every((kind) => stated.get(path)?.has(kind) === true) ? kinds : [];
	const namesOf = (set: ExactSet): ArmNames =>
		Object.fromEntries(
			set.kinds.flatMap((path) => {
				const kinds = armsHeld(path, set.readers[path] ?? []);
				return kinds.length === 0 ? [] : [[path, kinds.map((kind) => armNameOf(nodeMap, kind))]];
			})
		);
	const built = new Set(textBuiltPaths(mapInput));
	const readOf = (path: string, readers: readonly string[], structured: boolean): string => {
		const kinds = armsHeld(path, readers);
		const type = structured && built.has(path) && textValued(input.vocabulary, path) ? 'V.Structure' : 'V.Read';
		if (kinds.length === 0) return `${type}<${map}, ${q(path)}>`;
		const read = `${type}<${map}, ${q(path)}, ${kinds.map((kind) => q(armNameOf(nodeMap, kind))).join(' | ')}>`;
		held.set(read, { path, kinds });
		return read;
	};
	const pathArms = (path: string, readers: readonly string[] = [], structured = false): readonly string[] => {
		const word = texts.has(path) ? mapInput.words.get(path) : undefined;
		if (word !== undefined && !word.textToo) return [wordArmOf(map, path, word)];
		return [
			...(viewed.has(path) ? [readOf(path, readers, structured)] : []),
			...(texts.has(path) && !(structured && built.has(path)) ? [`V.Text<${map}, ${q(path)}>`] : []),
			...(word === undefined ? [] : [wordArmOf(map, path, word)])
		];
	};
	const { typeOf, rawOf } = mapFoldNarrowingsOf(mapInput);
	const lowOf = (kind: string, set: ExactSet): readonly string[] => {
		const narrowed = rawOf(kind, set);
		if (narrowed !== undefined) return narrowed.map((names) => `SupertypeSurface<${typeOf(names)}, T.ParsedByKindId>`);
		const typeName = surfaceNodeOf(nodeMap.nodes.get(kind))?.typeName;
		if (typeName === undefined) throw new Error(`portable: ${kind} reads raw but has no typed surface`);
		return [`T.${typeName}.Parsed`];
	};
	const armsOf = (set: ExactSet): readonly string[] => [
		...new Set([
			...set.kinds.flatMap((path) => pathArms(path, set.readers[path], set.structured)),
			...set.texts.map(q),
			...set.scalars,
			...(set.holes ? ['null'] : []),
			...set.unmapped.map((name) => `V.Unmapped<${q(name)}>`),
			...set.raw.flatMap((arm) => lowOf(arm.kind, set))
		])
	];
	return { armsOf, namesOf, held };
}

function namedArmsOf(texts: Iterable<string>, held: MapArms['held'], stated: MapForms['arms']): MapForms['arms'] {
	const named = new Map<string, Map<string, readonly string[]>>();
	const unread = new Map(held);
	const visit = (text: string): void => {
		for (const [read, { path, kinds }] of unread) {
			if (!text.includes(read)) continue;
			unread.delete(read);
			for (const kind of kinds) {
				const at = named.get(path) ?? named.set(path, new Map()).get(path)!;
				if (at.has(kind)) continue;
				const forms = stated.get(path)?.get(kind);
				if (forms === undefined) throw new Error(`portable: ${read} names the arm ${kind}, which the map does not state`);
				at.set(kind, forms);
				forms.forEach(visit);
			}
		}
	};
	for (const text of texts) visit(text);
	return new Map([...stated].flatMap(([path, kinds]) => (named.has(path) ? [[path, new Map([...kinds].filter(([kind]) => named.get(path)!.has(kind)))] as const] : [])));
}

export interface UnformedTest {
	readonly path: string;
	readonly slot: string;
}

type FormArm = Pick<PortableBuildArm, 'when' | 'slots' | 'owners' | 'modifiers' | 'builder'>;

export type NeededLists = ReadonlyMap<string, readonly (readonly (readonly string[])[])[]>;

export interface MapForms {
	readonly forms: ReadonlyMap<string, readonly string[]>;
	readonly arms: ReadonlyMap<string, ReadonlyMap<string, readonly string[]>>;
	readonly unformed: readonly UnformedTest[];
	readonly neededLists: NeededLists;
}

export function mapFormsOf(
	mapInput: PortableMapInput,
	reads: ExactReads,
	slots: ExactSlots,
	arms: ExactArms,
	armsOf: (set: ExactSet) => readonly string[]
): MapForms {
	const { input, kindEntries, table } = mapInput;
	const { vocabulary } = input;
	const kindsOfId = new Map<number, string[]>();
	for (const entry of kindEntries) (kindsOfId.get(entry.id) ?? kindsOfId.set(entry.id, []).get(entry.id)!).push(entry.kind);
	const readsId = (reader: string, id: number): boolean => findKindEntry(kindEntries, reader)?.id === id;
	const builtBy = (path: string, ids: ReadonlySet<number>): boolean => (table.paths[path]?.arms ?? []).some((arm) => ids.has(arm.kind));
	const listed = (path: string, slot: string): boolean => takesLists(vocabulary.slots(path).get(slot));
	const unionAt = (path: string, slot: string, set: ExactSet): string => {
		const arity = vocabulary.slots(path).get(slot)?.arity;
		const held = armsOf(set);
		const type = held.length === 0 ? 'never' : held.join(' | ');
		return arity === 'list' ? `(${type})[]` : arity === 'either' ? `${type} | (${type})[]` : type;
	};
	const narrowed = (path: string, slot: string, kinds: readonly number[], sets: ReadonlyMap<string, ExactSet> | undefined): readonly FormFact[] => {
		const set = sets?.get(slot);
		if (set === undefined) {
			unformed.push({ path, slot });
			return [];
		}
		const ids = new Set(kinds);
		const names = new Set(kinds.flatMap((id) => kindsOfId.get(id) ?? []));
		const reached = new Set(reads.readsIn([...names]).texts);
		const readers = Object.fromEntries(Object.entries(set.readers).map(([at, held]) => [at, held.filter((reader) => kinds.some((id) => readsId(reader, id)))]));
		const tested = {
			arms: set.arms,
			kinds: set.kinds.filter((at) => (readers[at] === undefined ? builtBy(at, ids) : readers[at].length > 0)),
			texts: set.texts.filter((text) => reached.has(text)),
			unmapped: set.unmapped.filter((name) => names.has(name.slice(name.indexOf(':') + 1))),
			scalars: [],
			raw: set.raw.filter((arm) => names.has(arm.kind)),
			narrowings: set.narrowings,
			holes: set.holes,
			readers,
			...(set.structured === undefined ? {} : { structured: set.structured })
		};
		return [{ fact: 'typed', slot, type: unionAt(path, slot, tested) }];
	};
	const unformed: UnformedTest[] = [];
	const ANY = 'V.Form';
	const listsByKind = containerLists(table);
	const heldListsOf = (path: string): ReadonlySet<string> => new Set((table.paths[path]?.arms ?? []).flatMap((arm) => [...(listsByKind.get(arm.kind) ?? [])]));
	const testFacts = (path: string, test: PortablePickTest, sets: ReadonlyMap<string, ExactSet> | undefined): readonly FormFact[] => {
		if ('absent' in test) {
			const kept = heldListsOf(path);
			return [...requiring(test.required), ...lacking(test.absent.filter((slot) => !kept.has(slot))), ...test.absent.filter((slot) => kept.has(slot)).map((slot): FormFact => ({ fact: 'empty', slot }))];
		}
		if ('kinds' in test) return narrowed(path, test.slot, test.kinds, sets);
		if ('literal' in test) return [{ fact: 'typed', slot: '$value', type: String(test.literal) }];
		if ('spelled' in test) return [...requiring([test.spelled]), { fact: 'typed', slot: test.spelled, type: test.list === true ? `[${q(test.value)}]` : q(test.value) }];
		return [];
	};
	const leftOut = (path: string, slot: string): readonly FormFact[] => [{ fact: vocabulary.slots(path).get(slot)?.arity === 'list' ? 'empty' : 'absent', slot }];
	const byName = (routes: readonly PortableSlotRoute[]): ReadonlyMap<string, readonly PortableSlotRoute[]> => {
		const named = new Map<string, PortableSlotRoute[]>();
		for (const route of routes) (named.get(route.name) ?? named.set(route.name, []).get(route.name)!).push(route);
		return named;
	};
	const formed = (path: string): readonly PortableBuildArm[] => (table.paths[path]?.arms ?? []).filter((arm) => !arm.when.some((test) => 'text' in test));
	const routesOf = (arm: FormArm): readonly (readonly PortableSlotRoute[])[] => (arm.owners ?? [arm.slots.map((_, i) => i)]).map((owner) => owner.map((i) => arm.slots[i]!));
	const entered = ({ steps }: PortableSlotRoute): boolean => steps.every((step) => step.optional !== true);
	const partsFrom = (route: PortableSlotRoute, other: PortableSlotRoute): boolean => {
		const at = route.steps.findIndex(({ key, builder }, i) => key !== other.steps[i]?.key || builder !== other.steps[i]!.builder);
		return at !== -1 && route.steps[at]!.key === other.steps[at]?.key;
	};
	const listEntered = (route: PortableSlotRoute): boolean => (route.list ?? route.multiple) && route.steps.slice(0, -1).every((step) => step.optional !== true);
	const tellsForm = (path: string, arm: FormArm, slot: string, at: readonly PortableSlotRoute[], own: ReadonlyMap<string, readonly PortableSlotRoute[]>): boolean => {
		const toldBeside = (other: PortableSlotRoute): boolean => [...own].some(([name, routes]) => name !== slot && routes.some((route) => entered(route) && partsFrom(route, other)));
		const tellsApart = (route: PortableSlotRoute, other: PortableSlotRoute): boolean => !own.has(other.name) && listEntered(route) && partsFrom(route, other) && !toldBeside(other);
		const otherWay = (others: readonly PortableSlotRoute[]): boolean =>
			others.length > 0 && at.every((route) => others.every((other) => partsFrom(route, other))) && (at.every(entered) || (others.every(entered) && !others.some(toldBeside)));
		const lacks = (routes: readonly PortableSlotRoute[]): boolean => routes.every(({ name }) => name !== slot);
		return (
			routesOf(arm).some((routes) => otherWay(routes.filter(({ name }) => name === slot))) ||
			formed(path)
				.flatMap(routesOf)
				.filter(lacks)
				.some((routes) => at.every((route) => entered(route) || routes.some((other) => tellsApart(route, other))))
		);
	};
	const routeFacts = (path: string, arm: FormArm, routes: readonly PortableSlotRoute[], held: ReadonlySet<string>): readonly FormFact[] => {
		const own = byName(routes);
		const all = new Set(arm.slots.map(({ name }) => name));
		return [...all].flatMap((slot): readonly FormFact[] => {
			const at = own.get(slot);
			if (at === undefined) return leftOut(path, slot);
			const least = listed(path, slot) ? Math.min(...at.map((route) => route.minimum ?? 0)) : 0;
			return [
				...(least > 0 ? [{ fact: least === 1 ? 'nonEmpty' : 'twoOrMore', slot } as const] : !held.has(slot) && tellsForm(path, arm, slot, at, own) ? requiring([slot]) : []),
				...(listed(path, slot) && !at.some(holdsList) ? [{ fact: 'atMostOne', slot } as const] : [])
			];
		});
	};
	const needsOf = (arm: FormArm, routes: readonly PortableSlotRoute[], { requires = [], steps }: PortableSlotRoute): readonly (readonly string[])[] => {
		const branch = arm.builder === undefined ? undefined : table.branches?.[arm.builder];
		const within = (keys: readonly string[], [step]: PortableSlotRoute['steps']): boolean => step !== undefined && keys.includes(step.key);
		if (branch === undefined || !within(branch.keys, steps) || within(branch.needed, steps)) return requires;
		return [...requires, ...routes.filter((route) => within(branch.needed, route.steps)).map(({ name }) => [name])];
	};
	const besideFacts = (path: string, arm: FormArm, routes: readonly PortableSlotRoute[], held: ReadonlySet<string>): readonly (readonly FormFact[])[] => {
		const besideOf = (name: string): readonly FormFact[] => (vocabulary.slots(path).get(name)?.arity === 'either' && routes.every((route) => route.name !== name || !holdsList(route)) ? [{ fact: 'nonEmpty', slot: name }] : requiring([name]));
		return [...byName(routes)].reduce<readonly (readonly FormFact[])[]>(
			(forms, [slot, at]) => {
				const [first, ...others] = at.map((route) => needsOf(arm, routes, route));
				const groups = first!.filter((group) => others.every((other) => other.some((names) => names.join() === group.join())) && !group.some((name) => held.has(name) || Object.hasOwn(arm.modifiers, name)));
				return groups.reduce((stated, group) => stated.flatMap((facts) => [...(held.has(slot) && !listed(path, slot) ? [] : [[...facts, ...leftOut(path, slot)]]), ...group.map((name) => [...facts, ...besideOf(name)])]), forms);
			},
			[[]]
		);
	};
	const formOf = (facts: readonly FormFact[], held: ReadonlySet<string>): readonly FormFacts[] => {
		const without = new Map(facts.flatMap((fact) => (fact.fact === 'absent' || fact.fact === 'empty' ? [[fact.slot, fact.fact] as const] : [])));
		if (facts.some(({ fact, slot }) => without.get(slot) === 'absent' && (fact === 'required' || held.has(slot)))) return [];
		const typed = new Map(facts.flatMap((fact) => (fact.fact === 'typed' ? [[fact.slot, fact] as const] : [])));
		const counted = new Set(facts.flatMap(({ fact, slot }) => (without.has(slot) || (fact !== 'nonEmpty' && fact !== 'twoOrMore') ? [] : [slot])));
		const states = (fact: FormFact): boolean => {
			if (fact.fact === 'required') return !counted.has(fact.slot);
			if (without.has(fact.slot)) return fact.fact === without.get(fact.slot);
			return fact.fact !== 'typed' || typed.get(fact.slot) === fact;
		};
		return [factsOf(facts.filter(states))];
	};
	const armForms = (path: string, arm: FormArm, held: ReadonlySet<string>, sets = slots.get(path), own: readonly FormFact[] = []): readonly FormFacts[] => {
		const tested = arm.when.flatMap((test) => testFacts(path, test, sets));
		return routesOf(arm).flatMap((routes) => besideFacts(path, arm, routes, held).flatMap((beside) => formOf([...own, ...routeFacts(path, arm, routes, held), ...tested, ...beside], held)));
	};
	const formTexts = (forms: readonly FormFacts[], held: ReadonlySet<string>): readonly string[] => joinedForms(forms).map((form) => formText(form, held));
	const formText = (form: FormFacts, held: ReadonlySet<string>): string => {
		const slotsWith = (fact: FormFact['fact']): ReadonlySet<string> => new Set([...form.values()].flatMap((own) => (own.fact === fact ? [own.slot] : [])));
		const [stated, nonEmpty, twoOrMore] = [slotsWith('required'), slotsWith('nonEmpty'), slotsWith('twoOrMore')];
		const types = new Map([...form.values()].flatMap((own) => (own.fact === 'typed' ? [[own.slot, own.type] as const] : own.fact === 'empty' ? [[own.slot, 'readonly []'] as const] : [])));
		const filled = new Set([...nonEmpty, ...twoOrMore]);
		const keys = (names: Iterable<string>): string => [...names].sort().map(q).join(' | ') || 'never';
		const typed = [...types]
			.sort(([a], [b]) => byCodepoint(a, b))
			.map(([slot, type]) => `readonly ${slot}${stated.has(slot) || held.has(slot) || filled.has(slot) ? '' : '?'}: ${type}`);
		const args = [
			keys([...stated].filter((slot) => !types.has(slot) && !filled.has(slot))),
			keys(slotsWith('absent')),
			typed.length === 0 ? '{}' : `{ ${typed.join('; ')} }`,
			keys(nonEmpty),
			keys(twoOrMore),
			keys(slotsWith('atMostOne'))
		];
		while (args.length > 0 && (args.at(-1) === 'never' || (args.length === 3 && args.at(-1) === '{}'))) args.pop();
		return args.length === 0 ? ANY : `V.Form<${args.join(', ')}>`;
	};
	const heldBy = (path: string): ReadonlySet<string> => new Set([...vocabulary.slots(path)].flatMap(([slot, facts]) => (facts.optional || facts.modifier ? [] : [slot])));
	const formsOf = (path: string): readonly string[] | undefined => {
		const built = formed(path);
		if (textKind(vocabulary, path) || table.paths[path]!.arms.length === 0) return undefined;
		const held = heldBy(path);
		const kinds = [...(arms.get(path)?.keys() ?? [])];
		const heldByName = (arm: PortableBuildArm): boolean => kinds.length > 1 && kinds.some((kind) => readsId(kind, arm.kind));
		const stands = (arm: PortableBuildArm, { fact, slot }: FormFact): boolean => fact !== 'required' || vocabulary.slots(path).has(slot) || (slot !== '$value' && heldByName(arm));
		const every = built.flatMap((arm) => armForms(path, arm, held).map((form) => ({ form, stated: [...form.values()].every((fact) => stands(arm, fact)) })));
		const stated = every.some((own) => own.stated) ? every.filter((own) => own.stated) : every;
		const texts = formTexts(stated.map(({ form }) => form), held);
		return texts.includes(ANY) ? undefined : texts;
	};
	const forms = new Map(
		Object.keys(table.paths)
			.sort(byCodepoint)
			.flatMap((path): [string, readonly string[]][] => {
				const at = formsOf(path);
				return at === undefined ? [] : [[path, at]];
			})
	);
	const armFormsOf = (path: string, kind: string, sets: ReadonlyMap<string, ExactSet>): readonly string[] | undefined => {
		const held = heldBy(path);
		const whole = slots.get(path)!;
		const own: readonly FormFact[] = [
			...lacking([...whole.keys()].filter((slot) => !sets.has(slot) && !held.has(slot))),
			...[...sets].flatMap(([slot, set]): readonly FormFact[] => (unionAt(path, slot, set) === unionAt(path, slot, whole.get(slot)!) ? [] : [{ fact: 'typed', slot, type: unionAt(path, slot, set) }]))
		];
		const built = formed(path).filter((arm) => readsId(kind, arm.kind));
		const stated = formTexts((built.length === 0 ? [{ when: [], slots: [], modifiers: {} }] : built).flatMap((arm) => armForms(path, arm, held, sets, own)), held);
		const every = forms.get(path) ?? [ANY];
		return stated.length === 0 || (stated.length === every.length && stated.every((form) => every.includes(form))) ? undefined : stated;
	};
	const formsByKind = new Map(
		[...arms]
			.filter(([path]) => slots.has(path))
			.sort(([a], [b]) => byCodepoint(a, b))
			.flatMap(([path, kinds]): [string, ReadonlyMap<string, readonly string[]>][] => {
				const stated = [...kinds].flatMap(([kind, sets]): [string, readonly string[]][] => {
					const at = armFormsOf(path, kind, slottedOf(mapInput, path, sets));
					return at === undefined ? [] : [[kind, at]];
				});
				return stated.length === 0 ? [] : [[path, new Map(stated)]];
			})
	);
	const neededIn = (path: string, arm: PortableBuildArm, routes: readonly PortableSlotRoute[], held: ReadonlySet<string>): readonly string[] => {
		const own = byName(routes);
		const [required, absent] = [new Set(arm.when.flatMap((test) => ('absent' in test ? test.required : []))), new Set(arm.when.flatMap((test) => ('absent' in test ? test.absent : [])))];
		return [...new Set(arm.slots.map(({ name }) => name))]
			.filter((slot) => listed(path, slot) && !absent.has(slot) && (held.has(slot) || required.has(slot) || (own.has(slot) && tellsForm(path, arm, slot, own.get(slot)!, own))))
			.sort(byCodepoint);
	};
	const neededLists = new Map(
		Object.entries(table.paths).flatMap(([path, { arms: built }]) => {
			const held = heldBy(path);
			const lists = built.map((arm) => (arm.when.some((test) => 'text' in test) ? [] : routesOf(arm).map((routes) => neededIn(path, arm, routes, held))));
			return lists.flat(2).length === 0 ? [] : [[path, lists] as const];
		})
	);
	return { forms, arms: formsByKind, unformed, neededLists };
}

export const textBuiltPaths = ({ table }: PortableMapInput): readonly string[] =>
	Object.entries(table.paths)
		.filter(([, built]) => built.arms.some((arm) => textBuilt(table, arm)))
		.map(([path]) => path)
		.sort(byCodepoint);

export const mapModifiersOf = ({ table }: PortableMapInput): readonly (readonly [path: string, flags: readonly string[]])[] => {
	const set = containerSetModifiers(table);
	return Object.keys(table.paths)
		.sort(byCodepoint)
		.map((path) => [path, [...new Set(table.paths[path]!.arms.flatMap((arm) => [...builtModifiers(arm), ...(set.get(arm.kind) ?? [])]))].sort(byCodepoint)]);
};

export type MapFacts = readonly (readonly [path: string, facts: readonly (readonly [fact: string, texts: readonly (readonly string[])[]])[]])[];

export const mapFactsOf = ({ table }: PortableMapInput): MapFacts =>
	Object.keys(table.paths)
		.sort(byCodepoint)
		.flatMap((path) => {
			const facts = new Map<string, Map<string, readonly string[]>>();
			for (const fact of table.paths[path]!.arms.flatMap((arm) => arm.facts ?? []))
				for (const { text } of fact.spellings) (facts.get(fact.name) ?? facts.set(fact.name, new Map()).get(fact.name)!).set(JSON.stringify(text), text);
			return facts.size === 0 ? [] : [[path, [...facts].sort(([a], [b]) => byCodepoint(a, b)).map(([fact, texts]) => [fact, [...texts.values()]] as const)] as const];
		});

const spellingType = (text: readonly string[]): string =>
	text.length === 1 ? q(text[0]!) : `\`${text.map((part) => part.replace(/[\\`]|\$(?=\{)/g, (escaped) => `\\${escaped}`)).join('${string}')}\``;

const SCALAR_TYPES = { integer: 'number', float: 'number', bigint: 'bigint' } as const;

export type ScalarInput = (typeof SCALAR_TYPES)[keyof typeof SCALAR_TYPES] | 'true' | 'false';

const scalarInputOf = (value: boolean | number): ScalarInput => (typeof value === 'number' ? 'number' : value ? 'true' : 'false');

const literalValuesOf = (built: PortableBuildTable['paths'][string]): readonly ScalarInput[] =>
	built.arms.length > 0 && built.arms.every((arm) => arm.literal?.value !== undefined) ? built.arms.map((arm) => scalarInputOf(arm.literal!.value!)) : [];

export const scalarInputsOf = (table: PortableBuildTable): ReadonlyMap<string, readonly ScalarInput[]> =>
	new Map(
		Object.entries(table.paths)
			.sort(([a], [b]) => byCodepoint(a, b))
			.map(([path, built]): [string, ScalarInput[]] => [
				path,
				[...new Set([...(Object.keys(built.builds ?? {}) as (keyof typeof SCALAR_TYPES)[]).map((scalar) => SCALAR_TYPES[scalar]), ...literalValuesOf(built)])].sort(byCodepoint)
			])
			.filter(([, inputs]) => inputs.length > 0)
	);

export function mapInputsOf(mapInput: PortableMapInput): readonly (readonly [path: string, inputs: readonly string[]])[] {
	const { table } = mapInput;
	const inputs = new Map<string, string[]>(textBuiltPaths(mapInput).map((path) => [path, ['string']]));
	const add = (path: string, input: string): void => {
		const at = inputs.get(path) ?? inputs.set(path, []).get(path)!;
		if (!at.includes(input)) at.push(input);
	};
	for (const [path, scalars] of scalarInputsOf(table)) for (const scalar of scalars) add(path, scalar);
	for (const [path, built] of Object.entries(table.paths).sort(([a], [b]) => byCodepoint(a, b))) {
		if (!built.root || Object.keys(built.builds ?? {}).length < 2) continue;
		for (const [scalar, kind] of Object.entries(built.builds!) as [keyof typeof SCALAR_TYPES, number][])
			for (const [target, other] of Object.entries(table.paths))
				if (target !== path && other.builds?.[scalar] === kind) add(target, `{ readonly $path: ${q(path)}; readonly $value: ${SCALAR_TYPES[scalar]} }`);
	}
	return [...inputs].sort(([a], [b]) => byCodepoint(a, b));
}

const shownKindIdOf = (kind: string, nodeMap: NodeMap, kindEntries: PortableMapInput['kindEntries']): string => kindDiscriminantExpr(surfaceNodeOf(nodeMap.nodes.get(kind))?.kind ?? kind, nodeMap, kindEntries);

export function mapNodesOf({ nodeMap, kindEntries }: PortableMapInput, reads: ExactReads): readonly (readonly [path: string, ids: readonly string[]])[] {
	const ids = new Map<string, string[]>();
	for (const [kind, list] of reads.entries) {
		const id = shownKindIdOf(kind, nodeMap, kindEntries);
		for (const path of [...reads.readPathsOf(list), ...reads.placedPathsOf(list)]) {
			const at = ids.get(path) ?? ids.set(path, []).get(path)!;
			if (!at.includes(id)) at.push(id);
		}
	}
	return [...ids].sort(([a], [b]) => byCodepoint(a, b));
}

export type MapDecided = readonly (readonly [path: string, slots: readonly (readonly [slot: string, decided: string])[]])[];

export function mapDecidedOf({ input }: PortableMapInput, slots: ReadonlyMap<string, ReadonlyMap<string, ExactSet>>, viewed: ReadonlySet<string>): MapDecided {
	const structured = (path: string): boolean => input.vocabulary.kinds.has(path) && !input.vocabulary.slots(path).has('$value');
	return [...slots].flatMap(([path, sets]) => {
		const decided = [...sets].flatMap(([slot, set]) => {
			const built = set.kinds.filter(structured);
			return built.length === 1 && viewed.has(built[0]!) ? [[slot, built[0]!] as const] : [];
		});
		return decided.length === 0 ? [] : [[path, decided] as const];
	});
}

export type MapNarrowings = readonly (readonly [path: string, slots: readonly (readonly [slot: string, narrowings: readonly (readonly [child: string, admitted: readonly (readonly string[])[]])[]])[]])[];

export function mapNarrowingsOf(slots: ReadonlyMap<string, ReadonlyMap<string, ExactSet>>): MapNarrowings {
	return [...slots].flatMap(([path, sets]) => {
		const narrowed = [...sets].flatMap(([slot, set]) => {
			const at = Object.entries(set.narrowings).filter(([child]) => set.kinds.includes(child));
			return at.length === 0 ? [] : [[slot, at] as const];
		});
		return narrowed.length === 0 ? [] : [[path, narrowed] as const];
	});
}

export type MapWrappers = readonly (readonly [path: string, slots: readonly (readonly [slot: string, ids: readonly string[]])[]])[];

export function mapWrappersOf({ table, nodeMap, kindEntries }: PortableMapInput, slots: ExactSlots): MapWrappers {
	const nameOf = new Map(kindEntries.map((entry) => [entry.id, entry.kind]));
	const kindsOf = (path: string): readonly number[] => (table.paths[path]?.arms ?? []).map((arm) => arm.kind);
	return [...slots].flatMap(([path, sets]) => {
		const routes = (table.paths[path]?.arms ?? []).flatMap((arm) => arm.slots);
		const wrapped = [...sets].flatMap(([slot, set]) => {
			const seats = routes.flatMap((route) => (route.name === slot ? route.seats : []));
			const held = new Set(set.kinds.flatMap(kindsOf));
			const ids = new Set(kindsWithWrappers(seats, [...held]).flatMap((kind) => (held.has(kind) ? [] : [shownKindIdOf(nameOf.get(kind)!, nodeMap, kindEntries)])));
			return ids.size === 0 ? [] : [[slot, [...ids].sort(byCodepoint)] as const];
		});
		return wrapped.length === 0 ? [] : [[path, wrapped] as const];
	});
}

export type MapTails = readonly (readonly [path: string, slots: readonly (readonly [slot: string, tails: readonly (readonly [admitted: string, tail: string])[]])[]])[];

export function tailsOf(admitted: readonly string[], viewed: ReadonlySet<string> = new Set(admitted), taken: readonly string[] = []): readonly (readonly [admitted: string, tail: string])[] {
	if (admitted.length < 2) return [];
	const stated = admitted.filter((path) => viewed.has(path));
	return stated.flatMap((path) => {
		const segments = path.split('.');
		for (let length = 1; length < segments.length; length++) {
			const tail = segments.slice(-length).join('.');
			if (!admitted.includes(tail) && !taken.includes(tail) && !stated.some((other) => other !== path && other.endsWith(`.${tail}`))) return [[path, tail] as const];
		}
		return [];
	});
}

export const spellingsOf = (tails: readonly (readonly [admitted: string, spelling: string])[]): Readonly<Record<string, readonly string[]>> =>
	Object.fromEntries([...Map.groupBy(tails, ([admitted]) => admitted)].map(([admitted, at]) => [admitted, at.map(([, spelling]) => spelling)]));

export function mapTailsOf(slots: ReadonlyMap<string, ReadonlyMap<string, ExactSet>>, grammarPaths: ReadonlySet<string>, viewed: ReadonlySet<string>, headOf: (path: string) => string | undefined = () => undefined, every: ReadonlyMap<string, ReadonlyMap<string, ExactSet>> = slots): MapTails {
	const headsOf = ({ kinds }: ExactSet) =>
		kinds.flatMap((admitted) => {
			const head = viewed.has(admitted) ? headOf(admitted) : undefined;
			return head === undefined || kinds.includes(head) ? [] : [[admitted, head] as const];
		});
	return [...every].sort(([a], [b]) => byCodepoint(a, b)).flatMap(([path, sets]) => {
		const tailed = [...sets].sort(([a], [b]) => byCodepoint(a, b)).flatMap(([slot, set]) => {
			const heads = headsOf(set);
			if (slots.get(path)?.has(slot) !== true) return heads.length === 0 ? [] : [[slot, heads] as const];
			const tails = tailsOf(set.kinds, viewed, heads.map(([, head]) => head));
			for (const [admitted, tail] of tails)
				if (grammarPaths.has(tail))
					throw emitShapeFailure({
						code: 'portable-emit-tail-is-path',
						message: `${path}.${slot}: ${admitted}'s tail ${tail} is the full name of the path ${tail}`,
						details: { path, slot, admitted, tail }
					});
			return tails.length + heads.length === 0 ? [] : [[slot, [...tails, ...heads]] as const];
		});
		return tailed.length === 0 ? [] : [[path, tailed] as const];
	});
}

const unionOf = (arms: readonly string[]): string => (arms.length === 0 ? 'never' : arms.join(' | '));

export interface GrammarMapOutput {
	readonly source: string;
	readonly fits: string;
	readonly unformed: readonly UnformedTest[];
	readonly neededLists: NeededLists;
	readonly slots: ReadonlyMap<string, ReadonlyMap<string, ExactSet>>;
	readonly textInputs: readonly string[];
	readonly textValues: readonly string[];
	readonly modifiers: readonly (readonly [path: string, flags: readonly string[]])[];
	readonly facts: readonly (readonly [path: string, facts: readonly string[]])[];
	readonly decided: MapDecided;
	readonly tails: MapTails;
	readonly wrappers: MapWrappers;
	readonly slotArms: ReadonlyMap<string, ReadonlyMap<string, ArmNames>>;
	readonly copies: readonly string[];
}

export function emitGrammarMap(mapInput: PortableMapInput, exact: ExactSets): GrammarMapOutput {
	const { input, nodeMap } = mapInput;
	const map = grammarMapName(input.grammar);
	const reads = exactReadsOf(mapInput);
	const slots = mapSlots(mapInput, exact.slots);
	const formsWith = (stated: MapForms['arms']): MapForms & MapArms => {
		const arms = mapArmsOf(mapInput, reads, map, exact.arms, stated);
		return { ...mapFormsOf(mapInput, reads, slots, exact.arms, arms.armsOf), ...arms };
	};
	const statedNames = (stated: MapForms['arms']): string => JSON.stringify([...stated].map(([path, kinds]) => [path, [...kinds.keys()]]));
	let stated: MapForms['arms'] = new Map();
	let formed = formsWith(stated);
	while (statedNames(formed.arms) !== statedNames(stated)) {
		stated = formed.arms;
		formed = formsWith(stated);
	}
	const { forms, arms: statedArms, unformed, neededLists, armsOf, namesOf, held } = formed;
	const flags = mapModifiersOf(mapInput);
	const facts = mapFactsOf(mapInput);
	const refused = refusedTextsOf(mapInput.table, nodeMap);
	const wordLists: (readonly string[])[] = [];
	const listIndex = new Map<string, number>();
	const wordsType = (words: readonly string[]): string => {
		const key = words.join(' ');
		const at = listIndex.get(key) ?? wordLists.push(words) - 1;
		listIndex.set(key, at);
		return `Words${at}`;
	};
	const wordLines = (texts: SlotTexts): readonly string[] =>
		[...texts].map(([path, held]) => `\t\treadonly ${q(path)}: { ${[...held].map(([slot, { words, unless }]) => `readonly ${slot}: ${unless === undefined ? wordsType(words) : `{ readonly words: ${wordsType(words)}; readonly unless: ${q(unless)} }`};`).join(' ')} };`);
	const lines = [
		GENERATED_HEADER,
		'',
		`import type * as V from ${q(VOCABULARY_MODULE)};`,
		`import type * as T from '${moduleSpecifier(PORTABLE_MAP_FILE, 'types.ts')}';`,
		`import type { TSKindId } from '${moduleSpecifier(PORTABLE_MAP_FILE, 'kinds.ts')}';`,
		`import type { PortableTexts } from '${moduleSpecifier(PORTABLE_MAP_FILE, PORTABLE_SURFACE_FILE)}';`,
		'',
		`export interface ${map} extends V.GrammarMap {`,
		`\treadonly features: V.${compositionOf(input.grammar)};`,
		'\treadonly overrides: {'
	];
	const entries = new Map<string, string[]>();
	for (const [path, sets] of slots)
		for (const [slot, set] of sets) {
			const arms = armsOf(set);
			(entries.get(path) ?? entries.set(path, []).get(path)!).push(`\t\t\treadonly ${slot}: ${arms.length === 0 ? 'never' : arms.join(' | ')};`);
		}
	for (const path of reads.textPaths)
		(entries.get(path) ?? entries.set(path, []).get(path)!).push(`\t\t\treadonly $text: PortableTexts[${q(path)}];`);
	for (const [path, at] of forms)
		(entries.get(path) ?? entries.set(path, []).get(path)!).push(`\t\t\treadonly $forms: ${at.length === 0 ? 'never' : at.join(' | ')};`);
	for (const [path, kinds] of namedArmsOf([...entries.values()].flat(), held, statedArms))
		(entries.get(path) ?? entries.set(path, []).get(path)!).push(`\t\t\treadonly $arms: { ${[...kinds].map(([kind, at]) => `readonly ${q(armNameOf(nodeMap, kind))}: ${at.join(' | ')};`).join(' ')} };`);
	for (const [path, fields] of [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
		lines.push(`\t\treadonly ${q(path)}: {`, ...fields, '\t\t};');
	const unmapped = [...slots.values()].flatMap((sets) =>
		[...sets.values()].flatMap((set) => set.unmapped.map((name) => name.slice(name.indexOf(':') + 1)))
	);
	const decided = mapDecidedOf(mapInput, slots, new Set(reads.viewed));
	const narrowings = mapNarrowingsOf(slots);
	const wrappers = mapWrappersOf(mapInput, slots);
	const { typeOf: narrowingTypeOf, rawOf } = mapFoldNarrowingsOf(mapInput);
	const narrowed = [
		...new Set([
			...narrowings.flatMap(([, slotNarrowings]) => slotNarrowings.flatMap(([, at]) => at.flatMap(([, admitted]) => admitted.flat()))),
			...[...slots.values()].flatMap((sets) => [...sets.values()].flatMap((set) => set.raw.flatMap((arm) => (rawOf(arm.kind, set) ?? []).flat())))
		])
	].sort();
	const narrowedNodes = (child: string, admitted: readonly (readonly string[])[]): string =>
		admitted.length === 0
			? 'never'
			: [`Exclude<${map}['nodes'][${q(child)}], { readonly $type: ${admitted[0]![0]}['$type'] }>`, ...admitted.map(narrowingTypeOf).flatMap((type) => [`SupertypeSurface<${type}, T.BoundByKindId>`, `SupertypeSurface<${type}, T.ParsedByKindId>`])].join(' | ');
	const tails = mapTailsOf(slots, new Set([...reads.readPaths, ...slots.keys(), ...[...slots.values()].flatMap((sets) => [...sets.values()].flatMap((set) => set.kinds))]), new Set(reads.viewed), (path) => headOf(input.vocabulary, path), exact.slots);
	lines.push(
		'\t};',
		'\treadonly inputs: {',
		...mapInputsOf(mapInput).map(([path, inputs]) => `\t\treadonly ${q(path)}: ${unionOf(inputs)};`),
		'\t};',
		'\treadonly nodes: V.NodesOf<{',
		...mapNodesOf(mapInput, reads).map(([path, ids]) => `\t\treadonly ${q(path)}: ${ids.join(' | ')};`),
		'\t}, T.BoundByKindId, T.ParsedByKindId>;',
		'\treadonly modifiers: {',
		...flags.map(([path, named]) => `\t\treadonly ${q(path)}: ${unionOf(named.map(q))};`),
		'\t};',
		'\treadonly facts: {',
		...facts.map(([path, named]) => `\t\treadonly ${q(path)}: { ${named.map(([fact, texts]) => `readonly ${fact}: ${unionOf(texts.map(spellingType))};`).join(' ')} };`),
		'\t};',
		'\treadonly decided: {',
		...decided.map(([path, slotKinds]) => `\t\treadonly ${q(path)}: { ${slotKinds.map(([slot, at]) => `readonly ${slot}: ${q(at)};`).join(' ')} };`),
		'\t};',
		'\treadonly narrowings: {',
		...narrowings.map(
			([path, slotNarrowings]) =>
				`\t\treadonly ${q(path)}: { ${slotNarrowings.map(([slot, at]) => `readonly ${slot}: { ${at.map(([child, admitted]) => `readonly ${q(child)}: ${narrowedNodes(child, admitted)};`).join(' ')} };`).join(' ')} };`
		),
		'\t};',
		'\treadonly wrappers: {',
		...wrappers.map(([path, slotWrappers]) => `\t\treadonly ${q(path)}: V.NodesOf<{ ${slotWrappers.map(([slot, ids]) => `readonly ${slot}: ${ids.join(' | ')};`).join(' ')} }, T.BoundByKindId, T.ParsedByKindId>;`),
		'\t};',
		'\treadonly tails: {',
		...tails.map(
			([path, slotTails]) => `\t\treadonly ${q(path)}: { ${slotTails.map(([slot, at]) => `readonly ${slot}: { ${Object.entries(spellingsOf(at)).map(([admitted, spellings]) => `readonly ${q(admitted)}: ${spellings.map(q).join(' | ')};`).join(' ')} };`).join(' ')} };`
		),
		'\t};',
		'\treadonly bareTexts: {',
		...[...slots].flatMap(([path, sets]) => {
			const bare = [...sets].flatMap(([slot, set]) => (set.textPath === undefined ? [] : [`readonly ${slot}: ${q(set.textPath)};`]));
			return bare.length === 0 ? [] : [`\t\treadonly ${q(path)}: { ${bare.join(' ')} };`];
		}),
		'\t};',
		'\treadonly words: {',
		...reads.textPaths.flatMap((path) => {
			const word = mapInput.words.get(path);
			return word === undefined ? [] : [`\t\treadonly ${q(path)}: ${wordArmOf(map, path, word)};`];
		}),
		'\t};',
		'\treadonly onlyTexts: {',
		...reads.textPaths.filter((path) => forms.get(path)?.length === 0).map((path) => `\t\treadonly ${q(path)}: PortableTexts[${q(path)}];`),
		'\t};',
		'\treadonly refusedWords: {',
		...wordLines(refused.slots),
		'\t};',
		'\treadonly rootRefusedWords: {',
		...wordLines(refused.root),
		'\t};',
		'}',
		'',
		...unmappedKindsBlock(VOCABULARY_MODULE, input.grammar, nodeMap, unmapped),
		''
	);
	const fits = [
		GENERATED_HEADER,
		'',
		`import type * as V from ${q(VOCABULARY_MODULE)};`,
		`import type { ${map} } from ${q(posix.relative(posix.dirname(PORTABLE_FITS_TEST), posix.join('src', PORTABLE_MAP_FILE)))};`,
		'',
		`export type ${map}Fits = V.Assert<V.Fits<${map}>>;`,
		''
	];
	const narrowing = foldNarrowingsOf(nodeMap, mapInput.kindEntries);
	const built = new Set(Object.values(mapInput.table.paths).flatMap(({ arms }) => arms.map((arm) => arm.kind)));
	const copies = [...narrowing.keys()].filter((member) => isFoldedCopy(member) && (narrowed.includes(foldNarrowingNameOf(member)) || (member.kindId !== undefined && built.has(member.kindId))));
	const copyNames = copies.map(foldNarrowingNameOf).sort();
	const imported = narrowed.filter((name) => !copyNames.includes(name));
	const wordTypes = wordLists.map((words, i) => `type Words${i} = ${words.map(q).join(' | ')};`);
	const copyTypes = copies.map((copy) => `export type ${foldNarrowingNameOf(copy)} = ${foldMemberTypeText(copy, nodeMap, mapInput.kindEntries, narrowing, 'T.')};`);
	const surfaces = [...['NonEmptyArray', 'TwoOrMoreArray'].filter((name) => copyTypes.some((type) => type.includes(`${name}<`))), ...(narrowed.length === 0 ? [] : ['SupertypeSurface'])].sort();
	lines.splice(
		lines.indexOf(''),
		0,
		...(surfaces.length === 0 ? [] : [`import type { ${surfaces.join(', ')} } from '@semmetree/types';`]),
		...(imported.length === 0 ? [] : [`import type { ${imported.join(', ')} } from '${moduleSpecifier(PORTABLE_MAP_FILE, 'types-internal.ts')}';`])
	);
	lines.splice(
		lines.findIndex((line) => line.startsWith(`export interface ${map} `)),
		0,
		...[...wordTypes, ...copyTypes].flatMap((type) => [type, ''])
	);
	const textInputs = textBuiltPaths(mapInput);
	return {
		source: lines.join('\n'),
		fits: fits.join('\n'),
		unformed,
		neededLists,
		slots,
		textInputs,
		textValues: textInputs.filter((path) => textValued(mapInput.input.vocabulary, path)),
		modifiers: flags,
		facts: facts.map(([path, named]) => [path, named.map(([fact]) => fact)] as const),
		decided,
		tails,
		wrappers,
		slotArms: new Map(
			[...exact.slots].map(([path, sets]) => [
				path,
				new Map(
					[...sets].flatMap(([slot, set]) => {
						const names = namesOf(set);
						return Object.keys(names).length === 0 ? [] : [[slot, names] as const];
					})
				)
			])
		),
		copies: copyNames
	};
}
