import type { NodeMap } from '../compiler/types.ts';
import type { AssembledNode, AssembledNonterminal, DelimiterFacetRole } from '../compiler/model/node-map.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { armIdOf } from './render-options-rs.ts';
import { hasBlankArm } from '../compiler/model/site-preferences.ts';
import { numberSlotsOf } from './interior.ts';
import { AssembledList, deriveSlotCardinality, resolveSlotAliasPairs, storageNodeOf } from '../compiler/model/node-map.ts';
import { hoistedCardinality, wrapperChainOfSlot } from '../compiler/model/wrapper-chain.ts';
import { collectAliasSourceKinds, forwardsTargetArguments, resolveFactoryFieldNames, isAuthoredCompound, registeredSlots } from './shared.ts';
import { classifyFactoryShape, forwardedTargetKind } from '../compiler/model/shared.ts';
import { resolveFieldStorageInfo } from '../compiler/model/field-storage.ts';
import type { FactoryShape } from './shared.ts';
import type { PolymorphVariantDescriptor, PolymorphVariantMap } from '../polymorph-variant.ts';
import type { VariantChild } from '../compiler/model/variant-children.ts';

export type { FactoryShape } from './shared.ts';

export interface FactorySlotMeta {
	readonly propertyName: string;
	readonly required: boolean;
	readonly multiple: boolean;
	readonly nonEmpty: boolean;
	readonly registered?: boolean;
	readonly valueSource?: true;
	readonly blank?: boolean;
	readonly optionDefault?: number | string;
	readonly separator?: { readonly default?: number };
	readonly spellings?: Readonly<Record<string, string>>;
	readonly delimiterRole?: DelimiterFacetRole;
	readonly preferenceOf?: { readonly open: string; readonly facet: string };
}

export interface FactoryMapData {
	readonly factoryShapes: Readonly<Record<string, FactoryShape>>;
	readonly forwardsTo: Readonly<Record<string, string>>;
	readonly forwardsArguments: ReadonlySet<string>;
	readonly fieldAliasMap: Readonly<Record<string, Readonly<Record<string, string>>>>;
	readonly factoryFields: Readonly<Record<string, readonly string[]>>;
	readonly factorySlots: Readonly<Record<string, Readonly<Record<string, FactorySlotMeta>>>>;
	readonly polymorphVariants: PolymorphVariantMap;
}

function unbuilt(kind: string, node: AssembledNode, aliasSet: ReadonlySet<string>): boolean {
	return (node.surfaceHidden && !aliasSet.has(kind)) || node.foldedInto !== undefined;
}

export function buildFactoryMap(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): FactoryMapData {
	const aliasSet = collectAliasSourceKinds(nodeMap);

	const factoryShapes: Record<string, FactoryShape> = {};
	const forwardsTo: Record<string, string> = {};
	const forwardsArguments = new Set<string>();
	for (const [kind, node] of nodeMap.nodes) {
		if (unbuilt(kind, node, aliasSet)) continue;
		const shape = shapeOf(node, nodeMap);
		if (shape) factoryShapes[kind] = shape;
		if (shape === 'forwarded') forwardsTo[kind] = forwardedTargetKind(node, nodeMap)!;
		if (shape === 'forwarded' && forwardsTargetArguments(node, nodeMap)) forwardsArguments.add(kind);
	}

	const fieldAliasMap: Record<string, Record<string, string>> = {};
	for (const [kind, node] of nodeMap.nodes) {
		for (const f of storageNodeOf(node).slots) {
			const pairs = (resolveSlotAliasPairs(f, nodeMap) ?? []).filter(([t, s]) => t !== s);
			if (pairs.length === 0) continue;
			fieldAliasMap[`${kind}.${f.name}`] = Object.fromEntries(pairs);
		}
	}

	const factoryFields: Record<string, readonly string[]> = {};
	for (const [kind, node] of nodeMap.nodes) {
		if (unbuilt(kind, node, aliasSet)) continue;
		const fieldNames = resolveFactoryFieldNames(node);
		if (fieldNames) factoryFields[kind] = fieldNames;
	}

	const factorySlots: Record<string, Record<string, FactorySlotMeta>> = {};
	for (const [kind, node] of nodeMap.nodes) {
		if (unbuilt(kind, node, aliasSet)) continue;
		const slots: Record<string, FactorySlotMeta> = {};
		const nodeStorage = storageNodeOf(node);
		const registered = new Set(registeredSlots(nodeStorage));
		const valueSources = new Set(factoryShapes[kind] === undefined ? [] : numberSlotsOf(node, factoryShapes[kind] === 'config').filter((slot) => !registered.has(slot)));
		for (const field of nodeStorage.slots) {
			const cardinality = cardinalityOf(nodeMap, field);
			slots[field.name] = {
				...createFactorySlotMeta(
					field.propertyName,
					{ ...cardinality, multiple: cardinality.multiple && !resolveFieldStorageInfo(field, nodeMap).collapsesMultiplicity },
					registered.has(field) ? { registered: true, ...(hasBlankArm(field) ? { blank: true } : {}), ...optionDefaultOf(field, kindEntries, `${kind}.${field.name}`) } : {}
				),
				...(valueSources.has(field) ? { valueSource: true as const } : {})
			};
		}
		const itemSlot = nodeStorage instanceof AssembledList && nodeStorage.separatorCandidateKindNames.length > 0 ? nodeStorage.slots.find((slot) => deriveSlotCardinality(slot).multiple) : undefined;
		if (itemSlot !== undefined) {
			const declared = (storageNodeOf(node) as AssembledList).resolvedSeparatorArm;
			slots[itemSlot.name] = {
				...slots[itemSlot.name]!,
				separator: declared === undefined ? {} : { default: armIdOf(kindEntries, { value: declared }, `${kind}.${itemSlot.name}`) }
			};
		}
		if (Object.keys(slots).length > 0) factorySlots[kind] = slots;
	}

	const polymorphVariants = collectVariantAdoptedBranches(nodeMap, aliasSet);

	return { factoryShapes, forwardsTo, forwardsArguments, fieldAliasMap, factoryFields, factorySlots, polymorphVariants };
}

function collectVariantAdoptedBranches(
	nodeMap: NodeMap,
	aliasSet: ReadonlySet<string>
): Record<string, PolymorphVariantDescriptor> {
	const polymorphVariants: Record<string, PolymorphVariantDescriptor> = {};
	for (const [kind, node] of nodeMap.nodes) {
		if (node.modelType === 'alias' || !isAuthoredCompound(node) || node.variantChildKinds.length === 0) continue;
		if (unbuilt(kind, node, aliasSet)) continue;
		polymorphVariants[kind] = {
			definedBy: node.variantChildKinds.every((child) => child.definedBy === 'enrich') ? 'enrich' : 'override',
			childKind: mapVariantChildKindsToNames(node.variantChildKinds)
		};
	}
	return polymorphVariants;
}

function mapVariantChildKindsToNames(variantChildKinds: readonly VariantChild[]): Record<string, string> {
	const childKind: Record<string, string> = {};
	for (const child of variantChildKinds) {
		childKind[child.kind] = child.name;
	}
	return childKind;
}

function shapeOf(node: AssembledNode, nodeMap: NodeMap): FactoryShape | null {
	return classifyFactoryShape(node, nodeMap);
}

function cardinalityOf(nodeMap: NodeMap, field: AssembledNonterminal): ReturnType<typeof deriveSlotCardinality> {
	const chain = wrapperChainOfSlot(nodeMap, field);
	return chain === undefined ? deriveSlotCardinality(field) : hoistedCardinality(chain, field, nodeMap);
}

function createFactorySlotMeta(
	propertyName: string,
	cardinality: ReturnType<typeof deriveSlotCardinality>,
	registration: Pick<FactorySlotMeta, 'registered' | 'blank' | 'optionDefault'> = {}
): FactorySlotMeta {
	return { propertyName, ...cardinality, ...registration };
}

function optionDefaultOf(
	slot: AssembledNonterminal,
	kindEntries: readonly KindEnumEntry[],
	at: string
): Pick<FactorySlotMeta, 'optionDefault'> {
	const value = slot.optionDefaultArm;
	if (value === undefined || slot.delimiterRole !== undefined) return {};
	if (slot.registeredOption === 'spelling') return { optionDefault: value };
	return { optionDefault: armIdOf(kindEntries, { value, kind: slot.optionDefaultKind }, at) };
}
