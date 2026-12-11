import type { AssembledAlias, AssembledEnum, AuthoredCompound, StorageNode } from '../compiler/model/node-map.ts';
import type { FullForm } from '@sittir/model/node-model-members';
import { storageNodeOf } from '../compiler/model/node-map.ts';

import { type Seat } from '@sittir/model/node-model-members';
import { type GeneratedIdTables } from '../dsl/symbol-table.ts';
import type { NodeMap } from '../compiler/types.ts';
import type { DisplayUnionMember } from '@sittir/model/node-model-members';
import type {
	AssembledNode,
	AssembledNonterminal,
	NodeOrTerminal
} from '../compiler/model/node-map.ts';
import { isNodeRef, isUnresolvedRef, isRequired, isMultiple, isNonEmpty, valueParseKindsOf, storageKindOfRef, storageKindOfValue, delimiterPreferenceOf, AbstractAssembledCompound, AssembledList, AssembledPunctuation } from '../compiler/model/node-map.ts';
import { type DelimiterFacetRole } from '@sittir/model/node-model-members';
import { optionDefaultOf } from '../compiler/model/factory-map.ts';
import { shownAsOf } from '../compiler/model/node-model.ts';
import { armIdOf } from '../compiler/model/render-options-rs.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { deriveSlotCardinality } from '../compiler/model/node-map.ts';
import { registeredSlots } from '../compiler/model/shared.ts';
import { printRecordLines } from '../util/record-lines.ts';

import { anchoredLeafRegexLiteral } from '../compiler/model/leaf-pattern.ts';
import { admitsOnlyWhitespace, lineEndingsOf } from '../compiler/model/line-endings.ts';
import { collectKindEntries, findKindEntry } from '../compiler/model/kind-discriminant.ts';
import type { ModelSlot } from '../bindings/facts.ts';
import type { FactoryShape } from '@sittir/model/node-model-members';
import type { PolymorphVariantMap } from '@sittir/model/node-model-members';
import { resolveFieldStorageInfo } from '../compiler/model/field-storage.ts';
import { compareOrdinal } from '../util/ordinal.ts';
import type { SpelledTriviaTable } from '@sittir/model/node-model-members';
import { exportedIrKeyOf } from '../compiler/model/surface.ts';

export interface EmitNodeModelConfig {
	grammar: string;
	nodeMap: NodeMap;
	generatedIdTables: GeneratedIdTables;
}

interface SerializedValue {
	kind: 'node-ref' | 'terminal';
	multiplicity: string;
	name?: string;
	parseKind?: string;
	unresolved?: boolean;
	value?: string;
	canonical?: string;
	readOnly?: true;
	seat?: Seat;
	default?: true;
	relaxedKeywords?: readonly string[];
	reservedWordsets?: readonly string[];
}

interface SerializedSlot {
	name: string;
	accessor: string;
	required: boolean;
	multiple: boolean;
	nonEmpty: boolean;
	storage: string;
	registered?: true;
	valueSource?: true;
	blank?: true;
	optionDefault?: number | string;
	separator?: { default?: number };
	delimiterRole?: DelimiterFacetRole;
	values: SerializedValue[];
	chain?: ModelSlot['chain'];
}

interface SerializedNodeBase {
	kind: string;
	modelType: string;
	typeName: string;
	irKey?: string;
	builderPath?: readonly string[];
	builderPathAlternates?: readonly (readonly string[])[];
	seated?: true;
	unbuildable?: true;
	unit?: true;
	layout?: true;
	anon?: true;
	renamedFrom?: string;
	splitFrom?: string;
	foldedKinds?: readonly string[];
	kindId?: number;
	variantOf?: string;
	factoryShape?: FactoryShape;
	forwardsTo?: string;
	forwardsArguments?: true;
	factoryFields?: string[];
	bareAccepts?: string[];
	textLeavesThrough?: string[];
	shownAs?: readonly string[];
	templateLayout?: unknown;
}

interface SerializedCompoundNode extends SerializedNodeBase {
	modelType: 'branch' | 'lexedPattern' | 'envelope' | 'polymorph' | 'supertypeEnvelope';
	slots: SerializedSlot[];
	fullForm?: FullForm;
	interiorPart?: string;
	delimiterOf?: string;
	spelledFields?: Readonly<Record<string, string>>;
	preference?: { readonly name: string; readonly slot: string; readonly open: string; readonly default: string };
}

interface SerializedLeaf extends SerializedNodeBase {
	modelType: 'pattern';
	pattern?: string;
	leafPattern?: string;
	text?: string;
	admitsOnlyWhitespace?: true;
}

interface SerializedFixedText extends SerializedNodeBase {
	modelType: 'keyword' | 'punctuation';
	text: string;
}

interface SerializedEnum extends SerializedNodeBase {
	modelType: 'enum';
	members: { kind: string; text: string }[];
}

interface SerializedSupertype extends SerializedNodeBase {
	modelType: 'supertype';
	subtypes: string[];
	defaultSubtype?: string;
}

interface SerializedList extends SerializedNodeBase {
	modelType: 'list';
	nonEmpty: boolean;
	leadingDelimiter: 'mandatory' | 'optional' | 'none';
	trailingDelimiter: 'mandatory' | 'optional' | 'none';
	singleElementNeedsTrailing?: true;
	defaultDelimiter: string;
	separator?: string;
	separatorCandidates?: string[];
	elementKinds: string[];
	elementSeats?: Seat[];
	slots: SerializedSlot[];
}

interface SerializedAlias {
	kind: string;
	modelType: 'alias';
	aliasStorage: string;
	typeName: string;
	irKey?: string;
	builderPath?: readonly string[];
	builderPathAlternates?: readonly (readonly string[])[];
	seated?: true;
	renamedFrom?: string;
	splitFrom?: string;
	variantOf?: string;
}

type SerializedNode =
	| SerializedAlias
	| SerializedCompoundNode
	| SerializedLeaf
	| SerializedFixedText
	| SerializedEnum
	| SerializedSupertype
	| SerializedList;

export interface SerializedNodeModel {
	name: string;
	root: string | null;
	polymorphVariants: PolymorphVariantMap;
	fieldAliasMap: Readonly<Record<string, Readonly<Record<string, string>>>>;
	displayUnions: Readonly<Record<string, readonly DisplayUnionMember[]>>;
	spelledTrivia: SpelledTriviaTable | null;
	fixedNameLiterals: Readonly<Record<string, readonly string[]>>;
	reservedWordsets: Readonly<Record<string, readonly string[]>>;
	nodes: SerializedNode[];
}

export function emitNodeModel(config: EmitNodeModelConfig): string {
	return printNodeModel(buildNodeModel(config.nodeMap, config.generatedIdTables));
}

export function printNodeModel(data: SerializedNodeModel): string {
	return printRecordLines(data);
}

export function buildNodeModel(nodeMap: NodeMap, generatedIdTables: GeneratedIdTables): SerializedNodeModel {
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const displayUnions = Object.fromEntries([...(nodeMap.displayUnions ?? [])].sort(([a], [b]) => compareOrdinal(a, b)));
	const unshown = [...shownAsOf(displayUnions, nodeMap.fieldAliasMap, kindEntries).keys()].filter((storage) => !nodeMap.nodes.has(storage));
	if (unshown.length > 0)
		throw new Error(`node model: ${unshown.join(', ')} show as a display but have no node to carry it`);

	const nodes: SerializedNode[] = [];
	const kinds = Array.from(nodeMap.nodes.keys()).sort();
	for (const kind of kinds) {
		const node = nodeMap.nodes.get(kind);
		if (!node) continue;
		const serialized = serializeNode(node, nodeMap, kindEntries, nodeMap.layout);
		if (serialized.modelType === 'alias') {
			nodes.push(serialized);
			continue;
		}
		if (node.factoryShape !== undefined) serialized.factoryShape = node.factoryShape;
		if (node.forwardsTo !== undefined) serialized.forwardsTo = node.forwardsTo;
		if (node.forwardsArguments) serialized.forwardsArguments = true;
		if (node.factoryFields !== undefined) serialized.factoryFields = [...node.factoryFields];
		const accepts = node.bareAccepts;
		if (accepts !== undefined && accepts.size > 0) serialized.bareAccepts = [...accepts].sort(compareOrdinal);
		if (node.textLeavesThrough.length > 0) serialized.textLeavesThrough = [...node.textLeavesThrough];
		if (node.shownAs !== undefined) serialized.shownAs = node.shownAs;
		if (findKindEntry(kindEntries, kind)?.anon === true) serialized.anon = true;
		nodes.push(serialized);
	}

	return {
		name: nodeMap.name,
		root: nodeMap.root ?? null,
		polymorphVariants: nodeMap.polymorphVariants,
		fieldAliasMap: nodeMap.fieldAliasMap,
		displayUnions,
		spelledTrivia: nodeMap.spelledTrivia ?? null,
		fixedNameLiterals: nodeMap.fixedNameLiterals ?? {},
		reservedWordsets: nodeMap.reservedWordsets,
		nodes
	};
}

function enumMembersOf(node: AssembledEnum): { kind: string; text: string }[] {
	const members = node.members.map(({ kind, text }) => ({ kind, text }));
	const unresolved = node.values.filter((value) => !members.some((member) => member.text === value));
	if (unresolved.length > 0) throw new Error(`node model: enum '${node.kind}' has values no member resolves: ${unresolved.join(', ')}`);
	return members;
}

function serializeAlias(node: AssembledAlias<StorageNode>, storage: StorageNode): SerializedAlias {
	return {
		kind: node.kind,
		modelType: 'alias',
		aliasStorage: storage.kind,
		typeName: node.typeName,
		irKey: exportedIrKeyOf(node),
		...(node.builderPath === undefined ? {} : { builderPath: node.builderPath }),
		...(node.builderPathAlternates === undefined ? {} : { builderPathAlternates: node.builderPathAlternates }),
		...(node.seated ? { seated: true as const } : {}),
		...(node.renamedFrom === undefined ? {} : { renamedFrom: node.renamedFrom }),
		...(node.splitFrom === undefined ? {} : { splitFrom: node.splitFrom }),
		...(node.variantOf === undefined ? {} : { variantOf: node.variantOf })
	};
}

function serializeNode(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], layoutKinds: ReadonlySet<string>): SerializedNode {
	if (node.modelType === 'alias') return serializeAlias(node as AssembledAlias<StorageNode>, node.storageNode);
	const nodeStorage = storageNodeOf(node);
	const base: SerializedNodeBase = {
		kind: node.kind,
		modelType: node.modelType,
		typeName: node.typeName,
		irKey: exportedIrKeyOf(node),
		...(node.builderPath === undefined ? {} : { builderPath: node.builderPath }),
		...(node.builderPathAlternates === undefined ? {} : { builderPathAlternates: node.builderPathAlternates }),
		...(node.seated ? { seated: true } : {}),
		...(nodeStorage instanceof AssembledPunctuation && nodeStorage.unbuildable ? { unbuildable: true } : {}),
		...(nodeStorage.unit ? { unit: true } : {}),
		...(layoutKinds.has(node.kind) ? { layout: true } : {}),
		...(node.renamedFrom !== undefined ? { renamedFrom: node.renamedFrom } : {}),
		...(node.splitFrom !== undefined ? { splitFrom: node.splitFrom } : {}),
		...(node.foldedKinds !== undefined ? { foldedKinds: node.foldedKinds.map((folded) => folded.kind) } : {}),
		...(node.foldedInto !== undefined && node.kindId !== undefined ? { kindId: node.kindId } : {}),
		...(node.variantOf !== undefined ? { variantOf: node.variantOf } : {}),
		...(nodeStorage instanceof AbstractAssembledCompound ? { templateLayout: nodeStorage.templateLayout } : {})
	};
	switch (node.modelType) {
		case 'branch':
		case 'lexedPattern':
		case 'envelope':
		case 'polymorph':
		case 'supertypeEnvelope':
			return serializeCompoundNode(node, base, nodeMap, kindEntries);
		case 'supertype':
			return {
				...base,
				modelType: 'supertype',
				subtypes: node.subtypes.filter(isNodeRef).map((ref) => storageKindOfValue(ref)).sort(),
				...(node.defaultVariantSubtype === undefined ? {} : { defaultSubtype: storageKindOfRef(node.defaultVariantSubtype!.node) })
			};
		case 'pattern':
			return {
				...base,
				modelType: 'pattern',
				pattern: node.pattern,
				leafPattern: anchoredLeafRegexLiteral(node.kind, node.textPattern),
				text: node.fixedLiteralText,
				...(node.pattern !== undefined && admitsOnlyWhitespace(node.pattern, lineEndingsOf(nodeMap).whitespace) ? { admitsOnlyWhitespace: true as const } : {})
			};
		case 'keyword':
		case 'punctuation':
			return {
				...base,
				modelType: node.modelType,
				text: node.text
			};
		case 'enum':
			return { ...base, modelType: 'enum', members: enumMembersOf(node) };
		case 'list':
			return {
				...base,
				modelType: 'list',
				nonEmpty: node.nonEmpty,
				leadingDelimiter: node.leadingDelimiter,
				trailingDelimiter: node.trailingDelimiter,
				...(node.singleElementNeedsTrailing ? { singleElementNeedsTrailing: true as const } : {}),
				defaultDelimiter: node.defaultDelimiter,
				...(node.separator === undefined ? {} : { separator: node.separator }),
				...(node.separatorCandidateKindNames.length === 0 ? {} : { separatorCandidates: [...node.separatorCandidateKindNames] }),
				elementKinds: [...valueParseKindsOf({ values: node.elements })],
				...(node.elementSeats === undefined ? {} : { elementSeats: [...node.elementSeats] }),
				slots: node.slots.map((slot) => serializeSlot(node, slot, nodeMap, kindEntries))
			};
	}
}

function serializeCompoundNode(
	node: AuthoredCompound,
	base: SerializedNodeBase,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): SerializedCompoundNode {
	const out: SerializedCompoundNode = {
		...base,
		modelType: node.modelType,
		slots: node.slots.map((slot) => serializeSlot(node, slot, nodeMap, kindEntries))
	};
	if (node.fullForm !== undefined) out.fullForm = node.fullForm;
	if (node.delimiterOf !== undefined) out.delimiterOf = node.delimiterOf;
	if (Object.keys(node.spelledFields).length > 0) out.spelledFields = node.spelledFields;
	const preference = delimiterPreferenceOf(node);
	if (preference !== undefined) out.preference = { name: preference.facet.propertyName, slot: preference.facet.name, open: preference.open.name, default: preference.facet.optionDefaultArm! };
	if (node.interiorPart !== undefined) out.interiorPart = node.interiorPart;
	return out;
}

function separatorDefaultOf(parent: AssembledNode, slot: AssembledNonterminal, kindEntries: readonly KindEnumEntry[]): { default?: number } | undefined {
	const list = storageNodeOf(parent);
	if (!(list instanceof AssembledList) || list.separatorCandidateKindNames.length === 0) return undefined;
	if (list.slots.find((item) => deriveSlotCardinality(item).multiple) !== slot) return undefined;
	const declared = list.resolvedSeparatorArm;
	return declared === undefined ? {} : { default: armIdOf(kindEntries, { value: declared }, `${parent.kind}.${slot.name}`) };
}

function serializeSlot(
	parent: AssembledNode,
	slot: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): SerializedSlot {
	const built = parent.factoryShape !== undefined;
	const registered = built && registeredSlots(storageNodeOf(parent)).includes(slot);
	const optionDefault = registered ? optionDefaultOf(slot, kindEntries, `${parent.kind}.${slot.name}`).optionDefault : undefined;
	const separator = built ? separatorDefaultOf(parent, slot, kindEntries) : undefined;
	const chain = slot.chain;
	const out: SerializedSlot = {
		name: slot.name,
		accessor: slot.propertyName,
		required: isRequired(slot),
		multiple: isMultiple(slot),
		nonEmpty: isNonEmpty(slot),
		storage: resolveFieldStorageInfo(slot, nodeMap).kind,
		...(registered ? { registered: true } : {}),
		...(built && slot.valueSource ? { valueSource: true } : {}),
		...(built && slot.blank ? { blank: true } : {}),
		...(optionDefault === undefined ? {} : { optionDefault }),
		...(separator === undefined ? {} : { separator }),
		...(slot.delimiterRole === undefined ? {} : { delimiterRole: slot.delimiterRole }),
		values: slot.values.map((v) =>
			serializeValue(v)
		),
		...(chain === undefined ? {} : { chain })
	};
	return out;
}

function serializeValue(v: NodeOrTerminal): SerializedValue {
	if (isNodeRef(v)) {
		const name = storageKindOfValue(v);
		const out: SerializedValue = {
			kind: 'node-ref',
			multiplicity: v.multiplicity
		};
		if (v.parseKind?.name !== name) out.name = name;
		if (v.parseKind?.name !== undefined) out.parseKind = v.parseKind.name;
		if (isUnresolvedRef(v.node)) out.unresolved = true;
		if (v.seat !== undefined) out.seat = v.seat;
		if (v.default === true) out.default = true;
		if (v.relaxedKeywords !== undefined) out.relaxedKeywords = v.relaxedKeywords;
		if (v.reservedWordsets !== undefined) out.reservedWordsets = v.reservedWordsets;
		return out;
	}
	const out: SerializedValue = {
		kind: 'terminal',
		multiplicity: v.multiplicity,
		value: v.value
	};
	if (v.canonical !== undefined && v.canonical !== v.value) out.canonical = v.canonical;
	if (v.readOnly === true) out.readOnly = true;
	if (v.parseKind?.name !== undefined) out.parseKind = v.parseKind.name;
	return out;
}
