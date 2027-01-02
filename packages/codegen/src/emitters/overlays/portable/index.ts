import { holdsChildTests, resolveRoutes, uncapturedKinds, unreadClaims, unreadTokens, valueTokensOf, wrappedSlots, type GrammarInput, type GrammarRoutes, type ReadEntry } from '../../../bindings/routes.ts';
import type { SitePreference } from '../../../compiler/model/site-preferences.ts';
import { slotLayoutsOf } from './slot-layouts.ts';
import { byCodepoint, compositionOf, declaredModifiers, headOf, isDefaultForm, takesLists, textKind, type VocabularySlot, writtenPath } from '../../../bindings/vocabulary.ts';
import type { NodeMap } from '../../../compiler/types.ts';
import { fixedTextKinds, kindDiscriminantExpr } from '../../kind-discriminant.ts';
import { findKindEntry, type KindEnumEntry } from '../../../compiler/model/kind-discriminant.ts';
import type { QueryPlan, SlotSubject } from '@semmetree/types';
import { grammarNodeTypeName, moduleSpecifier } from '../../../grammars.ts';
import { PORTABLE_BUILD_FILE, PORTABLE_MAP_FILE, REFUSED_WORDS_FILE } from '@semmetree/model/grammars';
import { hasOptionalElements, storageNodeOf, surfaceNodeOf, valueParseKindsOf } from '../../../compiler/model/node-map.ts';
import { isSlotBearingCompound } from '../../../compiler/model/shared.ts';
import { chainStepsOf } from '../../../compiler/model/wrapper-chain.ts';
import { membershipKindsOf } from '../../membership.ts';
import { portableBuildTable, type PickDiagnostic } from './build.ts';
import { modifierPlansOf, slotModifiersOf } from './modifiers.ts';
import { emitPortableNodeModel } from './node-model.ts';
import { familyCoverageOf } from './covered.ts';
import { uncoveredListPresets } from './list-presets.ts';
import type { Body } from '@semmetree/model/render-body';
import { commentTextsOf, ownFactOf, ownTextClaimsOf, portableFactOf, presenceKeywordOf, readTestOf, slotsTestedPresent, slotSubjectOf } from './read-tests.ts';
import { emitPortableSurface, fixedTextsOf } from './surface.ts';
import { claimedTextsOf, guardedPathsOf } from './guarded-paths.ts';
import { steppedKindsOf } from './stepped-kinds.ts';
import { pathValuePlansOf, withPathValues } from './path-values.ts';
import { keptPathOf, pathValueName } from '../../../bindings/kind-modifiers.ts';
import { descendants, namespaceTree } from './namespaces.ts';
import { portableReadTable } from './read-table.ts';
import type { PortableReadTable } from '@semmetree/model/portable-read-table';
import { emitPortableMap, type PortableMapOutput } from './portable-map.ts';
import { grammarMapName, scalarInputsOf, VOCABULARY_MODULE, spellingsOf } from './grammar-map.ts';
import type { ExactSlots } from './exact.ts';
import { builtSlots, type PortableBuildArm, type PortableBuildTable, readsEmptyWhenAbsent, tableSeats, writtenModifiers } from '@semmetree/model/portable-table';
import type { PortableEmitInput, PortableEmitSlot } from '../../inputs/portable-build.ts';
import { foldNarrowingNameOf, foldNarrowingsOf } from '../../types.ts';

const withHeldSlots = (table: PortableBuildTable, exact: ExactSlots): PortableBuildTable => {
	const holding = new Map<number, Set<string>>();
	for (const seat of tableSeats(table))
		for (const { name } of (seat.within ?? []).flatMap((container) => container.slots ?? [])) for (const kind of seat.kinds) (holding.get(kind) ?? holding.set(kind, new Set()).get(kind)!).add(name);
	const statedOf = (path: string, kinds: readonly number[]): readonly string[] => [...new Set(kinds.flatMap((kind) => [...(holding.get(kind) ?? [])]))].filter((name) => exact.get(path)?.has(name) === true).sort(byCodepoint);
	return {
		...table,
		paths: Object.fromEntries(
			Object.entries(table.paths).map(([path, row]) => {
				const heldSlots = statedOf(path, row.arms.map((arm) => arm.kind));
				return [path, heldSlots.length === 0 ? row : { ...row, heldSlots }];
			})
		)
	};
};

const lackedListsOf = ({ grammar, vocabulary }: GrammarInput, table: PortableBuildTable): Readonly<Record<string, Readonly<Record<string, string | null>>>> => {
	const composed = vocabulary.featuresOf(compositionOf(grammar));
	const whyItemsAreRefused = ({ features }: VocabularySlot): string | null =>
		features === undefined || features.some((feature) => composed.has(feature)) ? null : `${grammar} lacks the feature${features.length > 1 ? 's' : ''} ${features.join(', ')}`;
	return Object.fromEntries(
		Object.entries(table.paths).flatMap(([path, row]) => {
			if (!vocabulary.kinds.has(path)) return [];
			const held = new Set([...(row.heldSlots ?? []), ...row.arms.flatMap((arm) => [...builtSlots(arm), ...(arm.readOnly ?? [])].map((route) => route.name))]);
			const apart = vocabulary.emptyListsKeptApart.get(path) ?? [];
			const lacked = [...vocabulary.slotsOfEveryComposition(path)].flatMap(([name, slot]) =>
				slot.arity === undefined || slot.modifier || held.has(name) || apart.includes(name) ? [] : [[name, whyItemsAreRefused(slot)] as const]
			);
			return lacked.length === 0 ? [] : [[path, Object.fromEntries(lacked.sort(([a], [b]) => byCodepoint(a, b)))] as const];
		})
	);
};

export interface PortableOutputs {
	readonly nodeModel: string;
	readonly surface: string;
	readonly read: PortableReadTable;
	readonly emit: PortableEmitInput<PortableBuildTable>;
	readonly map: PortableMapOutput;
	readonly pickDiagnostics: readonly PickDiagnostic[];
}

export function emitPortable(input: GrammarInput, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], bodies: ReadonlyMap<string, Body>, sites: readonly SitePreference[] = []): PortableOutputs {
	const routes = resolveRoutes(input);
	const typeOf = (kind: string) => findKindEntry(kindEntries, kind)?.id;
	const readTest = (entry: ReadEntry) => readTestOf(entry, input.model, slotSubjectOf(nodeMap), presenceKeywordOf(nodeMap), typeOf);
	const kindIdOf = (kind: string) => kindDiscriminantExpr(kind, nodeMap, kindEntries);
	const root = namespaceTree(routes.readEntries, input.vocabulary.aliases, [...input.vocabulary.kinds.keys()]);
	const fixedText = fixedTextKinds(nodeMap, kindEntries);
	const literals = [...valueTokensOf(routes, new Map(fixedText))].sort();
	const modifierTest = (entry: ReadEntry) => readTest({ ...entry, guards: undefined });
	const written = (path: string): string => writtenPath(input.vocabulary, path);
	const ownRouteAt = (kind: string, slot: string): string | undefined => routes.slots.get(kind)?.find((route) => route.route === 'slot' && route.path.length === 1 && route.path[0]!.slot === slot)?.name;
	const ownSlotAt = (kind: string, slot: string): string | undefined => {
		const node = nodeMap.nodes.get(kind);
		const held = node === undefined ? undefined : storageNodeOf(node).slots.find(({ name }) => name === slot);
		if (held !== undefined && hasOptionalElements(held)) throw new Error(`portable: an item of ${kind}'s own list ${slot} states what the node is, but that list can have holes, which an item's place doesn't count`);
		return ownRouteAt(kind, slot);
	};
	const factOf = (entry: ReadEntry) =>
		entry.stated === undefined
			? portableFactOf(entry, entry.claim.modifier === undefined ? readTest(entry) : modifierTest(entry), input.model, slotSubjectOf(nodeMap), (container, slot) => routes.containers.get(container)?.slots?.find((candidate) => candidate.slot.name === slot)?.name, written)
			: ownFactOf(entry, entry.stated, readTest({ ...entry, stated: undefined, ...(entry.claim.modifier === undefined ? {} : { guards: undefined }) }), input.model, slotSubjectOf(nodeMap), typeOf, ownSlotAt, written);
	const typesOf = (kind: string): readonly number[] => [...new Set(membershipKindsOf([kind], nodeMap).flatMap((member) => typeOf(member) ?? []))];
	const flags = new Map<number, ReadonlyMap<string, QueryPlan | null>>();
	const plansByKind = new Map<string, ReadonlyMap<string, QueryPlan | null>>();
	for (const kind of [...new Set([...routes.slots.keys(), ...routes.readEntries.keys()])].sort()) {
		const id = typeOf(kind);
		if (id === undefined) continue;
		const plans = modifierPlansOf({
			kind,
			slots: routes.slots.get(kind) ?? [],
			claimModifiers: (routes.readEntries.get(kind) ?? []).flatMap((entry) =>
				entry.claim.modifier === undefined ? [] : [{ modifier: entry.claim.modifier, test: modifierTest(entry), placed: entry.claim.within.length > 0 }]
			),
			subjectOf: slotSubjectOf(nodeMap),
			presenceOf: presenceKeywordOf(nodeMap),
			typesOf
		});
		if (plans.size === 0) continue;
		const claimed = flags.get(id);
		if (claimed !== undefined && JSON.stringify([...claimed]) !== JSON.stringify([...plans])) throw new Error(`portable: kind id ${id} ('${kind}') has two modifier tables`);
		flags.set(id, plans);
		plansByKind.set(kind, plans);
	}
	const build = portableBuildTable({ routes, model: input.model, nodeMap, kindEntries, modifierPlans: plansByKind, unreadTokens: unreadTokens(input, routes), features: [...input.vocabulary.featuresOf(compositionOf(input.grammar))].sort(byCodepoint), factOf, readTest, modifiersOf: (path) => declaredModifiers(input.vocabulary, path), valueScalarOf: (path) => (input.vocabulary.kinds.has(path) ? input.vocabulary.slots(path).get('$value')?.scalar : undefined), readsText: (path) => textKind(input.vocabulary, path), headOf: (path) => headOf(input.vocabulary, path), isDefault: (claim) => isDefaultForm(input.vocabulary, claim), declares: (path, slot) => input.vocabulary.kinds.has(path) && input.vocabulary.slots(path).has(slot), bodies });
	const valuesOf = (path: string) => {
		const { kind, held } = keptPathOf(input.vocabulary, path);
		return { kind, names: held.map(pathValueName) };
	};
	const oneValued = new Set(
		Object.entries(build.table.slots ?? {}).flatMap(([kind, slots]) => Object.values(slots).flatMap(({ number, many }) => (many === true ? [] : [`${kind}.${number}`])))
	);
	const holdsOne = ({ slots }: SlotSubject): boolean => Object.entries(slots).every(([kind, number]) => oneValued.has(`${kind}.${number}`));
	const placed = new Map(
		[...routes.readEntries].flatMap(([kind, entries]) => {
			const id = typeOf(kind);
			const paths = entries.flatMap((entry) => (entry.claim.modifier === undefined && entry.claim.within.length > 0 ? [entry.vocab] : []));
			return id === undefined || paths.length === 0 ? [] : [[id, paths] as const];
		})
	);
	const pathValues = pathValuePlansOf({ claims: build.claims, placed, valuesOf, holdsOne });
	const askedByKind = new Map(
		[...new Set([...plansByKind.keys(), ...routes.readEntries.keys()])].sort().flatMap((kind) => {
			const plans = Object.entries(withPathValues(Object.fromEntries(plansByKind.get(kind) ?? []), pathValues[typeOf(kind) ?? -1]));
			return plans.length === 0 ? [] : [[kind, new Map(plans)] as const];
		})
	);
	const flagTypes = [...askedByKind].flatMap(([kind, plans]): (readonly [string, readonly string[]])[] => {
		const node = surfaceNodeOf(nodeMap.nodes.get(kind));
		const declared = [...plans].flatMap(([flag, plan]) => (plan === null ? [] : [flag]));
		return node !== undefined && isSlotBearingCompound(node) && declared.length > 0 ? [[node.typeName, declared]] : [];
	});
	const slotFlags = slotModifiersOf({
		nodes: nodeMap.nodes.values(),
		kindsOf: (node, slot) => membershipKindsOf(valueParseKindsOf(chainStepsOf(node, slot, nodeMap).at(-1)?.slot ?? slot), nodeMap),
		plans: askedByKind,
		typeOf,
		typesOf
	});
	const slotFlagTypes = [...slotFlags.values()].flatMap(({ node, slots }) => {
		const readable = [...slots].flatMap(([accessor, held]) => {
			const names = [...held].flatMap(([flag, value]) => ('kind' in value ? [] : [flag]));
			return names.length === 0 ? [] : [[accessor, names] as const];
		});
		return isSlotBearingCompound(node) && readable.length > 0 ? [[surfaceNodeOf(node).typeName, readable] as const] : [];
	});
	const textsOf = fixedTextsOf(fixedText, literals, kindIdOf, claimedTextsOf(build.table));
	const namedKinds = [...routes.readEntries.keys(), ...nodeMap.nodes.keys()];
	const kindNames = new Map(namedKinds.toReversed().flatMap((kind) => { const id = typeOf(kind); return id === undefined ? [] : [[id, kind] as const]; }));
	const fixedTexts = new Map(fixedTextKinds(nodeMap, kindEntries).flatMap(([kind, text]) => { const id = typeOf(kind); return id === undefined ? [] : [[id, text] as const]; }));
	const uncovered = uncoveredListPresets({
		table: build.table,
		kindOf: (id) => kindNames.get(id),
		slotAt: (kind, key) => {
			const node = nodeMap.nodes.get(kind);
			const slot = node === undefined ? undefined : storageNodeOf(node).slots.find((candidate) => candidate.propertyName === key);
			return slot === undefined ? undefined : { list: slot.multiple, kinds: membershipKindsOf(valueParseKindsOf(slot), nodeMap) };
		},
		textOfKind: (id) => fixedTexts.get(id),
		claimsAt: (path, kind) => (routes.readEntries.get(kind) ?? []).filter((entry) => entry.vocab === path).map(readTest),
		modifierPlanned: (kind, modifier) => (plansByKind.get(kind)?.get(modifier) ?? null) !== null
	});
	if (uncovered.length > 0)
		throw new Error(`portable: a preset whose route crosses a list is never one value to a read, so a claim or fact has to test what it writes; none does for ${uncovered.join('; ')}`);
	const coverage = familyCoverageOf({ routes, nodeMap, table: build.table, readTest, kindEntries });
	const map = emitPortableMap({ routes, input, nodeMap, kindEntries, readTest, table: build.table, claims: build.claims, holes: build.holes, presetCarried: build.presetCarried, covered: new Set([...coverage.map(({ entry }) => entry), ...[...routes.readEntries].flatMap(([kind, list]) => list.filter((entry) => !holdsChildTests(input.model, kind, entry.claim)))]), totalIntegerReads: build.totalIntegerReads, freeTextClosedBy: build.freeTextClosedBy, modifiers: new Map([...plansByKind].map(([kind, plans]) => [kind, [...plans.keys()]])) });
	const layouts = slotLayoutsOf(input.grammar, build.table, nodeMap, sites);
	const table = { ...withHeldSlots(build.table, map.slots), commentTexts: commentTextsOf(routes.readEntries, readTest, nodeMap, input.bindings.claims), ...(layouts === undefined ? {} : { slotLayouts: layouts }) };
	const read = portableReadTable({
		root,
		namespaces: input.vocabulary.namespaces,
		aliases: input.vocabulary.aliases,
		routes,
		readTest,
		factOf,
		typeOf,
		fixedText,
		literals,
		modifiers: flags,
		pathValues,
		slotModifiers: new Map([...slotFlags].map(([id, { slots }]) => [id, slots]))
	});
	const stepped = steppedKindsOf(input.vocabulary, build.table);
	const testedKinds = new Map(guardedPathsOf(read, []).map(({ path, tested }) => [path, new Set<number | undefined>(tested.map(({ kind }) => kind))]));
	return {
		emit: {
			grammar: input.grammar,
			map: grammarMapName(input.grammar),
			node: grammarNodeTypeName(input.grammar),
			imports: { vocabulary: VOCABULARY_MODULE, builders: moduleSpecifier(PORTABLE_BUILD_FILE, 'ir-strict.ts'), map: moduleSpecifier(PORTABLE_BUILD_FILE, PORTABLE_MAP_FILE), utils: '@semmetree/common/portable/utils', nodes: '@semmetree/common/utils', types: moduleSpecifier(PORTABLE_BUILD_FILE, 'types.ts'), internal: moduleSpecifier(PORTABLE_BUILD_FILE, 'types-internal.ts'), surface: '@semmetree/types', words: moduleSpecifier(PORTABLE_BUILD_FILE, REFUSED_WORDS_FILE) },
			table,
			lackedLists: lackedListsOf(input, table),
			slots: emitSlotsOf(map, build.table, (path, slot) => input.vocabulary.slots(path).get(slot)),
			viewed: map.reads.viewed,
			textPaths: map.reads.textPaths,
			fixedTexts: Object.fromEntries(descendants(root).flatMap((node) => (map.reads.textPaths.includes(node.path) ? [[node.path, textsOf(node)] as const] : []))),
			textInputs: map.textInputs,
			textValues: map.textValues,
			textKinds: [...input.vocabulary.kinds.keys()].filter((path) => textKind(input.vocabulary, path)).sort(byCodepoint),
			vocabularyPaths: [...input.vocabulary.kinds.keys()],
			holes: build.holes,
			readsEmptyWhenAbsent: Object.fromEntries(
				Object.entries(build.table.paths).flatMap(([path, row]) => {
					const names = [...new Set(row.arms.flatMap((arm) => arm.slots.map((route) => route.name)))].filter((name) => readsEmptyWhenAbsent(row.arms, name)).sort(byCodepoint);
					return names.length === 0 ? [] : [[path, names] as const];
				})
			),
			neededLists: Object.fromEntries(map.neededLists),
			textChoices: build.textChoices,
			valueBuilds: Object.fromEntries(
				Object.entries(build.table.values ?? {}).filter(([path, { text }]) => input.vocabulary.kinds.has(path) && (text !== undefined || input.vocabulary.slots(path).has('$value')))
			),
			modifierSteps: stepped,
			ownTextClaims: ownTextClaimsOf(routes.readEntries, readTest, nodeMap),
			decided: Object.fromEntries(map.decided.map(([path, slotKinds]) => [path, Object.fromEntries(slotKinds)])),
			narrowings: Object.fromEntries([...foldNarrowingsOf(nodeMap, kindEntries).keys()].flatMap((member) => (member.kindId === undefined ? [] : [[member.kindId, foldNarrowingNameOf(member)] as const]))),
			copies: map.copies,
			folds: Object.fromEntries(
				[...nodeMap.nodes.values()].flatMap((node) =>
					node.foldedKinds === undefined ? [] : [node, ...node.foldedKinds].flatMap((shown) => (shown.kindId === undefined ? [] : [[shown.kindId, node.typeName] as const]))
				)
			),
			tails: Object.fromEntries(map.tails.map(([path, slotTails]) => [path, Object.fromEntries(slotTails.map(([slot, at]) => [slot, spellingsOf(at)]))]))
		},
		map,
		pickDiagnostics: [
			...build.diagnostics,
			...routes.unplaced.map(
				(claim): PickDiagnostic => ({ code: 'portable-claim-unplaced', path: claim.vocab, kinds: [claim.kind ?? (claim.token === undefined ? '(_)' : `"${claim.token}"`)] })
			),
			...unreadClaims(routes).map(({ kind, vocab, claim }): PickDiagnostic => ({ code: 'portable-claim-unread', path: vocab, kinds: [kind], holder: claim.within[0]!, line: claim.line })),
			...uncapturedKinds(input, routes).map(({ entry, names, holder, slot, kinds }): PickDiagnostic => ({ code: 'portable-kind-uncaptured', path: entry.vocab, kinds, holder, slot, slots: names, line: entry.claim.line })),
			...unwrittenModifiers(routes, build.table, typeOf),
			...undeclaredSlots(input, routes),
			...unreadSlots(input, routes, build.table, typeOf),
			...[...map.slots].flatMap(([path, sets]) =>
				[...sets].flatMap(([slot, set]) =>
					Object.entries(set.narrowings)
						.filter(([child, admitted]) => set.kinds.includes(child) && (admitted.length === 0 || admitted.some((names) => names.length > 1)))
						.map(([child, admitted]): PickDiagnostic => ({ code: 'portable-narrowing-intersected', path, slot, kinds: [child, ...admitted.map((names) => names.join(' & '))] }))
				)
			)
		],
		nodeModel: emitPortableNodeModel(routes, readTest, coverage),
		surface: emitPortableSurface({
			nodeType: grammarNodeTypeName(input.grammar),
			namespaces: input.vocabulary.namespaces,
			aliases: input.vocabulary.aliases,
			root,
			kindIdOf,
			map: grammarMapName(input.grammar),
			stepped,
			isTested: (path, kind) => testedKinds.get(path)?.has(typeOf(kind)) === true,
			textsOf,
			modifierTypes: flagTypes,
			slotModifierTypes: slotFlagTypes
		}),
		read
	};
}

const slotNames = (slots: ReadEntry['slots']): ReadonlySet<string> => new Set(slots.flatMap(({ name, modifier }) => (modifier === true || name.startsWith('$') ? [] : [name])));

function undeclaredSlots(input: GrammarInput, routes: GrammarRoutes): readonly PickDiagnostic[] {
	const undeclared = (path: string, slot: string, kind: string, line: number): readonly PickDiagnostic[] => (input.vocabulary.slots(path).has(slot) ? [] : [{ code: 'portable-slot-undeclared', path, kinds: [kind], slot, line }]);
	const found = [
		...[...routes.readEntries].flatMap(([kind, entries]) => entries.flatMap(({ vocab, claim, slots }) => [...slotNames(slots)].flatMap((slot) => undeclared(vocab, slot, kind, claim.line)))),
		...wrappedSlots(input, routes).flatMap(({ container, entry, name }) => undeclared(entry.vocab, name, container.kind, container.pattern.line))
	];
	return [...new Map(found.map((diagnostic) => [JSON.stringify(diagnostic), diagnostic] as const)).values()];
}

const alwaysReads = (arm: PortableBuildArm, slot: string): boolean =>
	readsEmptyWhenAbsent([{ slots: arm.slots.map((route) => (route.readsAsList === true ? { ...route, list: true as const } : route)) }], slot) ||
	arm.when.some((test) => 'spelled' in test && test.spelled === slot) ||
	arm.slots.some((route) => route.name === slot && route.steps.every((step) => step.optional !== true));

function unreadSlots({ vocabulary }: GrammarInput, { readEntries }: GrammarRoutes, table: PortableBuildTable, typeOf: (kind: string) => number | undefined): readonly PickDiagnostic[] {
	return [...readEntries].flatMap(([kind, entries]) =>
		entries.flatMap((entry) => {
			const { vocab, claim, slots, emptySlots = [] } = entry;
			if (textKind(vocabulary, vocab)) return [];
			const present = new Set([...slotsTestedPresent(entry), ...emptySlots]);
			const read = slotNames(slots).union(new Set(emptySlots));
			const arms = (table.paths[vocab]?.arms ?? []).filter((arm) => arm.kind === typeOf(kind));
			const unread = [...vocabulary.slots(vocab)].filter(([slot, facts]) => !facts.optional && !slot.startsWith('$') && (!read.has(slot) || (!facts.modifier && !present.has(slot) && arms.some((arm) => !alwaysReads(arm, slot)))));
			return unread.map(([slot]): PickDiagnostic => ({ code: 'portable-slot-unread', path: vocab, kinds: [kind], slot, line: claim.line }));
		})
	);
}

function unwrittenModifiers({ readEntries }: GrammarRoutes, table: PortableBuildTable, typeOf: (kind: string) => number | undefined): readonly PickDiagnostic[] {
	return [...readEntries].flatMap(([kind, entries]) =>
		entries.flatMap(({ vocab, claim, slots }) => {
			const arms = (table.paths[vocab]?.arms ?? []).filter((arm) => arm.kind === typeOf(kind));
			if (arms.every((arm) => arm.builder === undefined && arm.seated === undefined)) return [];
			const written = new Set(arms.flatMap(writtenModifiers));
			const read = new Set([...slots.flatMap((route) => (route.modifier === true ? [route.name] : [])), ...(claim.modifier === undefined ? [] : [claim.modifier])]);
			return [...read.difference(written)].map((modifier): PickDiagnostic => ({ code: 'portable-modifier-unwritten', path: vocab, kinds: [kind], slot: modifier, line: claim.line }));
		})
	);
}

function emitSlotsOf(
	{ slots: mapped, exact, slotArms, wrappers }: Pick<PortableMapOutput, 'slots' | 'exact' | 'slotArms' | 'wrappers'>,
	table: PortableBuildTable,
	factsOf: (path: string, slot: string) => VocabularySlot | undefined
): PortableEmitInput<PortableBuildTable>['slots'] {
	const scalars = scalarInputsOf(table);
	const routed = new Map(mapped);
	const wrapped = new Map(wrappers.map(([path, slots]) => [path, new Set(slots.map(([slot]) => slot))]));
	for (const [path, row] of Object.entries(table.paths))
		for (const { name } of row.arms.flatMap((arm) => arm.slots)) {
			const set = exact.get(path)?.get(name);
			if (set !== undefined && routed.get(path)?.has(name) !== true) routed.set(path, new Map(routed.get(path)).set(name, set));
		}
	return Object.fromEntries(
		[...routed].map(([path, slots]) => [
			path,
			Object.fromEntries([...slots].map(([slot, set]): [string, PortableEmitSlot] => [
				slot,
				{
					paths: set.kinds,
					texts: set.texts,
					unmapped: set.unmapped,
					string: set.scalars.includes('string'),
					scalars: [...new Set(set.kinds.flatMap((at) => scalars.get(at) ?? []))].sort(),
					optional: factsOf(path, slot)?.optional === true,
					...(takesLists(factsOf(path, slot)) ? { lists: true as const } : {}),
					narrowed: Object.keys(set.narrowings).filter((child) => set.kinds.includes(child)),
					...(wrapped.get(path)?.has(slot) ? { wrapped: true as const } : {}),
					...(set.holes ? { holes: true as const } : {}),
					...(set.textPath === undefined ? {} : { textPath: set.textPath }),
					...(set.structured === undefined ? {} : { structured: set.structured }),
					...(slotArms.get(path)?.has(slot) ? { arms: slotArms.get(path)!.get(slot)! } : {})
				}
			]))
		])
	);
}
