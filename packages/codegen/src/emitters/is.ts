import { isBlankVariantName } from '@semmetree/model/variant';
import { findOwnKindEntry } from '@semmetree/model/symbol-table';
import type { NodeMap } from '../compiler/types.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import { AbstractAssembledCompound, AssembledEnum, isFixedTextLeaf, isPatternLeaf, isReadAsItsFold, storageNodeOf, type AssembledNode, isAuthoredSupertype, isDeclaredSupertype } from '../compiler/model/node-map.ts';
import { membershipKindsOf } from './membership.ts';
import { kindDiscriminantEntry, kindRefOf } from './kind-discriminant.ts';
import type { DiscriminantInput, GuardConstInput, GuardEntryInput, GuardMemberTypeInput, GuardTableEntryInput, GuardValueInput, IdSetInput, IsEmitInput, KindRefInput, MemberRowInput, PredicateInput } from './inputs/guards.ts';
import { collectKindEntries, findKindEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { wrapperChainFor, wrapperChainsOf } from '../compiler/model/wrapper-chain.ts';
import { flattenedVariantParents, formRoutesOf, seatedFormKinds, type FlattenedVariantRoute, type FormRoute } from '../compiler/model/ir-surface.ts';

export interface EmitIsConfig {
	grammar: string;
	nodeMap: NodeMap;
	generatedIdTables: GeneratedIdTables;
}

const RESERVED_GUARD_NAMES = new Set(['kind']);

const NUMBER: DiscriminantInput = { form: 'number' };

const kindsOf = (refs: readonly KindRefInput[]): DiscriminantInput => ({ form: 'kinds', refs });

const kindPredicate = (discriminant: DiscriminantInput): PredicateInput => ({ form: 'kind', discriminant });

const supertypePredicate = (discriminant: DiscriminantInput): PredicateInput => ({ form: 'narrow', discriminant });

function leafShapeOf(node: AssembledNode): 'text' | 'unit' | 'enum' | undefined {
	if (isPatternLeaf(node)) return 'text';
	if (storageNodeOf(node) instanceof AssembledEnum) return 'enum';
	return isFixedTextLeaf(node) ? 'unit' : undefined;
}

export function isEmitInput(config: EmitIsConfig): IsEmitInput {
	const { nodeMap, generatedIdTables } = config;

	const kindEntries: readonly KindEnumEntry[] = collectKindEntries(nodeMap, generatedIdTables);

	const kindIdOf = (kind: string): number | undefined =>
		findOwnKindEntry(kindEntries, kind)?.id;
	const refOfKind = (kind: string): KindRefInput => kindRefOf(kindDiscriminantEntry(kind, kindEntries));
	const single = (kind: string): DiscriminantInput => kindsOf([refOfKind(kind)]);

	const usedGuardKeys = new Set<string>();
	const claimGuardKey = (node: AssembledNode): string => {
		const key = node.typeKey;
		if (key === undefined) throw new Error(`is emitter: '${node.kind}' has no stamped type key.`);
		if (usedGuardKeys.has(key) || RESERVED_GUARD_NAMES.has(key)) {
			throw new Error(`is emitter: '${node.kind}' takes the guard key '${key}', which another guard or an is method already holds.`);
		}
		usedGuardKeys.add(key);
		return key;
	};

	const structuralKinds: Array<{
		kind: string;
		guardKey: string;
		ref?: KindRefInput;
	}> = [];

	const seated = seatedFormKinds(nodeMap);
	const guardedAtOwnKey = (kind: string, node: AssembledNode): boolean =>
		!node.hidden &&
		!isReadAsItsFold(node) &&
		storageNodeOf(node).modelType !== 'supertype' &&
		kindIdOf(kind) !== undefined &&
		findOwnKindEntry(kindEntries, kind)?.nameless !== true &&
		(node.builderPath === undefined || node.builderPath!.length === 1 || seated.has(kind));

	for (const [kind, node] of nodeMap.nodes) {
		if (!guardedAtOwnKey(kind, node) || leafShapeOf(node) !== undefined) continue;
		const guardKey = claimGuardKey(node);
		const own = findOwnKindEntry(kindEntries, kind);
		structuralKinds.push({ kind, guardKey, ref: own === undefined ? undefined : kindRefOf(own) });
	}

	const variantParents = flattenedVariantParents(nodeMap);
	const supertypeKindByKey = new Map(variantParents.map((parent) => [parent.key, parent.node.kind]));
	const formRoutes: ReadonlyMap<string, readonly FormRoute[]> = formRoutesOf(nodeMap);
	const formsOf = (kind: string): readonly FormRoute[] | undefined => (nodeMap.nodes.get(kind)!.builderPath === undefined ? undefined : formRoutes.get(kind));

	const supertypes: Array<{
		kind: string;
		id: number | undefined;
		ref: KindRefInput | undefined;
		guardKey: string;
		memberIds: number[];
		memberKindIds: KindRefInput[];
		variants: readonly FlattenedVariantRoute[];
		guarded: boolean;
	}> = [];
	for (const [kind, node] of nodeMap.nodes) {
		if (!isDeclaredSupertype(node)) continue;
		const st = node;
		const memberKinds: string[] = [];
		const memberIds: number[] = [];
		const memberKindIds: KindRefInput[] = [];
		for (const sub of membershipKindsOf([kind], nodeMap)) {
			memberKinds.push(sub);
			const entry = findKindEntry(kindEntries, sub);
			if (entry === undefined || memberIds.includes(entry.id)) continue;
			memberIds.push(entry.id);
			memberKindIds.push(kindRefOf(entry));
		}
		if (memberKinds.length === 0) continue;
		const guarded = isAuthoredSupertype(st);
		const own = findOwnKindEntry(kindEntries, kind);
		const guardKey = guarded ? claimGuardKey(st) : own?.nameless === true ? String(own.id) : node.typeKey!;
		const variants = (variantParents.find((parent) => parent.node === st)?.variants ?? []).filter((route) => !isBlankVariantName(route.name));
		supertypes.push({ kind, id: own?.id, ref: own === undefined ? undefined : kindRefOf(own), guardKey, memberIds, memberKindIds, variants, guarded });
	}

	const leafGuards: Array<{
		kind: string;
		guardKey: string;
		shape: 'text' | 'unit' | 'enum';
		discriminant: DiscriminantInput;
		memberIds: number[];
		memberRefs: KindRefInput[];
	}> = [];
	for (const [kind, node] of nodeMap.nodes) {
		const shape = leafShapeOf(node);
		if (shape === undefined || !guardedAtOwnKey(kind, node)) continue;
		const entry = findOwnKindEntry(kindEntries, kind);
		const guardKey = claimGuardKey(node);
		const memberEntries = storageNodeOf(node) instanceof AssembledEnum && kindEntries ? membershipKindsOf([kind], nodeMap).flatMap((member) => findKindEntry(kindEntries, member) ?? []) : [];
		leafGuards.push({
			kind,
			guardKey,
			shape,
			discriminant: storageNodeOf(node) instanceof AssembledEnum ? (memberEntries.length > 0 ? kindsOf(memberEntries.map(kindRefOf)) : NUMBER) : entry ? kindsOf([kindRefOf(entry)]) : NUMBER,
			memberIds: [...new Set(memberEntries.map((m) => m.id))],
			memberRefs: memberEntries.map(kindRefOf)
		});
	}
	const guardKeyOfSupertype = (key: string): string => {
		const nested = supertypes.find((s) => s.kind === supertypeKindByKey.get(key));
		if (nested === undefined) throw new Error(`is emitter: the nested variant parent '${key}' has no supertype guard.`);
		return nested.guardKey;
	};
	const testsIdOnly = (kind: string): boolean => {
		const shape = leafShapeOf(nodeMap.nodes.get(kind)!);
		return shape === 'unit' || shape === 'enum';
	};
	const ownPredicate = (kind: string): PredicateInput => (testsIdOnly(kind) ? supertypePredicate(single(kind)) : kindPredicate(single(kind)));
	const enumMembers = new Map(leafGuards.filter((leaf) => leaf.shape === 'enum' && leaf.memberIds.length > 0).map((leaf) => [leaf.kind, leaf]));
	const supertypeOf = new Map(supertypes.filter((s) => s.memberIds.length > 0).map((s) => [s.kind, s]));
	const holdsOf = (guardKey: string): string => `_holds_${guardKey}`;
	const baseGuard = (kind: string): GuardValueInput => {
		const held = enumMembers.get(kind) ?? supertypeOf.get(kind);
		if (held === undefined) return { form: 'kind', test: testsIdOnly(kind) ? 'mg' : 'g', ref: refOfKind(kind) };
		return { form: 'members', holds: holdsOf(held.guardKey), ...(testsIdOnly(kind) ? {} : { nodesOnly: true }) };
	};
	const named = (name: string): GuardValueInput => ({ form: 'name', name });
	const formGuardConst = (kind: string): string => `_form_${nodeMap.nodes.get(kind)!.typeName}_guard`;
	const kindConsts: GuardConstInput[] = [];
	const formConsts: GuardConstInput[] = [];
	const kindTestNames = new Map<string, string>();
	const kindTest = (kind: string): string => {
		let name = kindTestNames.get(kind);
		if (name === undefined) {
			name = `_kind_${nodeMap.nodes.get(kind)!.typeName}_guard`;
			kindTestNames.set(kind, name);
			kindConsts.push({ name, value: baseGuard(kind) });
		}
		return name;
	};
	const kindGuard = (kind: string): string => (formsOf(kind) !== undefined ? formGuard(kind) : kindTest(kind));
	const selfTest = (kind: string): string => (seated.has(kind) ? kindTest(kind) : kindGuard(kind));
	let seatsRead = false;
	const chainWrappers = new Set(wrapperChainsOf(nodeMap).flatMap((chain) => chain.storage));
	const guardTree = (kind: string, routes: readonly FormRoute[]): GuardValueInput => ({
		form: 'tree',
		base: baseGuard(kind),
		members: routes.map((route) => ({ name: route.name, value: formMember(kind, route) }))
	});
	const storedSeatKey = (kind: string, seat: string): string | undefined => {
		const node = nodeMap.nodes.get(kind);
		const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
		const slot = nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.slots.find((candidate) => candidate.propertyName === seat) : undefined;
		return slot !== undefined && wrapperChainFor(nodeMap, kind, slot.name) !== undefined ? slot.storageKey : undefined;
	};
	const formMember = (kind: string, route: FormRoute): GuardValueInput => {
		if (route.seat === undefined) return named(kindGuard(route.child.kind));
		const child = route.forms === undefined ? named(kindTest(route.child.kind)) : guardTree(route.child.kind, route.forms);
		seatsRead = true;
		const stored = storedSeatKey(kind, route.seat);
		return { form: 'seat', host: kindTest(kind), seat: route.seat, child, hoisted: chainWrappers.has(kind), ...(stored === undefined ? {} : { stored }) };
	};
	const formGuardNames = new Set<string>();
	const formGuard = (kind: string): string => {
		const name = formGuardConst(kind);
		if (formGuardNames.has(kind)) return name;
		formGuardNames.add(kind);
		formConsts.push({ name, value: guardTree(kind, formsOf(kind)!) });
		return name;
	};
	const seatedPredicate = (host: string, seat: FormRoute): PredicateInput => ({
		form: 'seated',
		refs: [host, ...(chainWrappers.has(host) ? [seat.child.kind] : [])].map(refOfKind)
	});
	const seatedMemberType = (host: string, route: FormRoute, seat: FormRoute = route): GuardMemberTypeInput => {
		if (route.forms === undefined) return { form: 'method', name: route.name, predicate: seatedPredicate(host, seat) };
		return { form: 'object', name: route.name, predicate: seatedPredicate(host, seat), members: route.forms.map((inner) => seatedMemberType(host, inner, seat)) };
	};
	const formGuardMembers = (kind: string): readonly GuardMemberTypeInput[] => formsOf(kind)!.map((route) => formMemberType(kind, route));
	const formMemberType = (host: string, route: FormRoute): GuardMemberTypeInput => {
		if (route.seat !== undefined) return seatedMemberType(host, route);
		return formsOf(route.child.kind) !== undefined
			? { form: 'object', name: route.name, predicate: ownPredicate(route.child.kind), members: formGuardMembers(route.child.kind) }
			: { form: 'method', name: route.name, predicate: ownPredicate(route.child.kind) };
	};

	const variantGuard = (route: FlattenedVariantRoute): { readonly type: GuardMemberTypeInput; readonly value: GuardValueInput } => {
		if (route.nestedParentKey !== undefined) {
			const nested = guardKeyOfSupertype(route.nestedParentKey);
			return { type: { form: 'nested', name: route.name, guardKey: nested }, value: named(`_supertype_${nested}_guard`) };
		}
		const type: GuardMemberTypeInput =
			formsOf(route.child.kind) !== undefined
				? { form: 'object', name: route.name, predicate: ownPredicate(route.child.kind), members: formGuardMembers(route.child.kind) }
				: { form: 'method', name: route.name, predicate: ownPredicate(route.child.kind) };
		return { type, value: named(kindGuard(route.child.kind)) };
	};

	const supertypeKey = (s: (typeof supertypes)[number]): KindRefInput | undefined =>
		s.memberIds.length === 0 ? undefined : s.ref;
	const enumKey = (leaf: (typeof leafGuards)[number]): KindRefInput | undefined =>
		leaf.shape === 'enum' && leaf.memberIds.length > 0 ? refOfKind(leaf.kind) : undefined;
	const memberRows: MemberRowInput[] = [
		...supertypes.flatMap((s): MemberRowInput[] => {
			const key = supertypeKey(s);
			return key === undefined ? [] : [{ key, members: s.memberKindIds, holds: holdsOf(s.guardKey), ids: s.memberIds }];
		}),
		...leafGuards.flatMap((leaf): MemberRowInput[] => {
			const key = enumKey(leaf);
			return key === undefined ? [] : [{ key, members: leaf.memberRefs, holds: holdsOf(leaf.guardKey), ids: leaf.memberIds }];
		})
	];
	const membersOfKey = (key: KindRefInput | undefined, inline: DiscriminantInput): DiscriminantInput => (key === undefined ? inline : { form: 'members', key });

	const narrowImport = supertypes.length > 0 || leafGuards.some((leaf) => leaf.shape !== 'text');

	const structural: GuardEntryInput[] = [];
	for (const s of structuralKinds) {
		const own = kindPredicate(s.ref === undefined ? NUMBER : kindsOf([s.ref]));
		const routes = seated.has(s.kind) ? undefined : formsOf(s.kind);
		if (routes === undefined) {
			structural.push({ form: 'method', key: s.guardKey, predicate: own });
			continue;
		}
		structural.push({ form: 'object', key: s.guardKey, predicate: own, members: routes.map((route) => formMemberType(s.kind, route)) });
	}
	const others: GuardEntryInput[] = [];
	for (const s of supertypes.filter((candidate) => candidate.guarded)) {
		const predicate = supertypePredicate(membersOfKey(supertypeKey(s), s.memberKindIds.length > 0 ? kindsOf(s.memberKindIds) : NUMBER));
		if (s.variants.length === 0) {
			others.push({ form: 'method', key: s.guardKey, predicate });
			continue;
		}
		others.push({ form: 'object', key: s.guardKey, predicate, members: s.variants.map((variant) => variantGuard(variant).type) });
	}
	for (const leaf of leafGuards) {
		others.push({
			form: 'method',
			key: leaf.guardKey,
			predicate: leaf.shape === 'text' ? kindPredicate(leaf.discriminant) : supertypePredicate(membersOfKey(enumKey(leaf), leaf.discriminant))
		});
	}

	const idSets: IdSetInput[] = [];
	for (const s of supertypes) {
		if (s.memberIds.length > 0 && (supertypeKey(s) !== undefined || s.guarded || s.variants.length > 0)) idSets.push({ name: holdsOf(s.guardKey), ids: s.memberIds });
	}
	for (const leaf of enumMembers.values()) idSets.push({ name: holdsOf(leaf.guardKey), ids: leaf.memberIds });
	const supertypeGuard = (s: (typeof supertypes)[number]): GuardValueInput => {
		if (s.memberIds.length > 0) return { form: 'members', holds: holdsOf(s.guardKey) };
		return s.ref === undefined ? { form: 'empty' } : { form: 'kind', test: 'mg', ref: s.ref };
	};

	const supertypeConsts: GuardConstInput[] = [];
	for (const parent of variantParents) {
		const s = supertypes.find((candidate) => candidate.kind === parent.node.kind);
		if (s === undefined || s.variants.length === 0) continue;
		const members = s.variants.map((variant) => ({ name: variant.name, value: variantGuard(variant).value }));
		supertypeConsts.push({ name: `_supertype_${s.guardKey}_guard`, value: { form: 'tree', base: supertypeGuard(s), members } });
	}
	const structuralTable: GuardTableEntryInput[] = structuralKinds.map((s) => ({ key: s.guardKey, value: named(selfTest(s.kind)) }));
	const otherTable: GuardTableEntryInput[] = [];
	for (const s of supertypes.filter((candidate) => candidate.guarded)) {
		if (s.variants.length > 0) otherTable.push({ key: s.guardKey, value: named(`_supertype_${s.guardKey}_guard`) });
		else otherTable.push({ key: s.guardKey, value: s.memberIds.length > 0 ? supertypeGuard(s) : { form: 'empty' } });
	}
	for (const leaf of leafGuards) otherTable.push({ key: leaf.guardKey, value: named(selfTest(leaf.kind)) });

	return {
		narrowImport,
		seats: seatsRead,
		memberRows,
		structural,
		others,
		idSets,
		varied: formConsts.length > 0 || supertypeConsts.length > 0,
		kindConsts,
		formConsts,
		supertypeConsts,
		structuralTable,
		otherTable
	};
}
