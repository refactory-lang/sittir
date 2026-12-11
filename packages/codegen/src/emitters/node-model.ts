import type { AssembledAlias, AssembledEnum, AuthoredCompound, FullForm, StorageNode } from '../compiler/model/node-map.ts';
import { storageNodeOf } from '../compiler/model/node-map.ts';

import { seatOf, type Seat } from '../compiler/model/sub-factories.ts';
import { collectPolymorphWires, emittedArmPath, type PolymorphWires } from './overlays/polymorphs.ts';
import { parsesUnderOwnName, reservedWordset, type GeneratedIdTables, type KindEntryLike } from '../dsl/symbol-table.ts';
import type { DisplayUnionMember, NodeMap } from '../compiler/types.ts';
import type {
	AssembledNode,
	AssembledNonterminal,
	NodeOrTerminal
} from '../compiler/model/node-map.ts';
import {
	isNodeRef,
	isUnresolvedRef,
	isRequired,
	isMultiple,
	isNonEmpty,
	valueParseKindsOf,
	storageKindOfRef,
	storageKindOfValue,
	delimiterPreferenceOf,
	type DelimiterFacetRole,
	AbstractAssembledCompound,
	AssembledList,
	AssembledPunctuation
} from '../compiler/model/node-map.ts';
import { buildFactoryMap } from './factory-map.ts';
import { printRecordLines } from '../util/record-lines.ts';

import { anchoredLeafRegexLiteral } from '../compiler/model/leaf-pattern.ts';
import { admitsOnlyWhitespace, lineEndingsOf } from '../compiler/model/line-endings.ts';
import { collectKindEntries, findKindEntry } from '../compiler/model/kind-discriminant.ts';
import { bareAcceptClosure, transparentEnvelopeTextLeaves } from './from.ts';
import { interiorOf } from './interior.ts';
import { declaredDelimiterDefault } from './factories.ts';
import { layoutTokenKindsOf } from '../compiler/model/layout-kinds.ts';
import { chainReadsAsList, wrapperChainOfSlot } from '../compiler/model/wrapper-chain.ts';
import type { ModelSlot } from '../bindings/facts.ts';
import type { FactoryShape, FactorySlotMeta } from './factory-map.ts';
import type { PolymorphVariantMap } from '../polymorph-variant.ts';
import { resolveFieldStorageInfo } from '../compiler/model/field-storage.ts';
import { compareOrdinal } from '../util/ordinal.ts';
import { spelledTriviaTable } from '../compiler/model/spelled-trivia.ts';
import type { SpelledTriviaTable } from '../compiler/model/spelled-trivia.ts';
import { exportedIrKeyOf, surfaceOf } from '../compiler/model/surface.ts';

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
	const factoryData = buildFactoryMap(nodeMap, kindEntries);
	const wires = collectPolymorphWires(nodeMap, { silent: true });
	const bareAccepts = bareAcceptClosure(nodeMap, kindEntries);
	const displayUnions = Object.fromEntries([...(nodeMap.displayUnions ?? [])].sort(([a], [b]) => compareOrdinal(a, b)));
	const shownAs = shownAsOf(displayUnions, factoryData.fieldAliasMap, kindEntries);
	const unshown = [...shownAs.keys()].filter((storage) => !nodeMap.nodes.has(storage));
	if (unshown.length > 0)
		throw new Error(`node model: ${unshown.join(', ')} show as a display but have no node to carry it`);

	const layoutKinds = layoutTokenKindsOf(nodeMap);
	const nodes: SerializedNode[] = [];
	const kinds = Array.from(nodeMap.nodes.keys()).sort();
	for (const kind of kinds) {
		const node = nodeMap.nodes.get(kind);
		if (!node) continue;
		const factorySlots = factoryData.factorySlots[kind];
		if (factorySlots !== undefined && factoryData.factoryShapes[kind] === undefined) {
			throw new Error(`node model: '${kind}' has factory slots but no factory shape, so its readers cannot tell it has a factory`);
		}
		const serialized = serializeNode(node, nodeMap, wires, factorySlots, layoutKinds);
		if (serialized.modelType === 'alias') {
			nodes.push(serialized);
			continue;
		}
		const factoryShape = factoryData.factoryShapes[kind];
		if (factoryShape !== undefined) serialized.factoryShape = factoryShape;
		const forwardsTo = factoryData.forwardsTo[kind];
		if (forwardsTo !== undefined) serialized.forwardsTo = forwardsTo;
		if (factoryData.forwardsArguments.has(kind)) serialized.forwardsArguments = true;
		const factoryFields = factoryData.factoryFields[kind];
		if (factoryFields !== undefined) serialized.factoryFields = [...factoryFields];
		const accepts = bareAccepts.get(kind);
		if (accepts !== undefined && accepts.size > 0) serialized.bareAccepts = [...accepts].sort(compareOrdinal);
		const textLeavesThrough = transparentEnvelopeTextLeaves(node, nodeMap);
		if (textLeavesThrough.length > 0) serialized.textLeavesThrough = [...textLeavesThrough];
		const shown = shownAs.get(kind);
		if (shown !== undefined) serialized.shownAs = shown;
		if (findKindEntry(kindEntries, kind)?.anon === true) serialized.anon = true;
		nodes.push(serialized);
	}

	return {
		name: nodeMap.name,
		root: nodeMap.root ?? null,
		polymorphVariants: factoryData.polymorphVariants,
		fieldAliasMap: factoryData.fieldAliasMap,
		displayUnions,
		spelledTrivia: spelledTriviaTable(nodeMap) ?? null,
		fixedNameLiterals: nodeMap.fixedNameLiterals ?? {},
		reservedWordsets: Object.fromEntries(Object.keys(nodeMap.reserved ?? {}).map((set) => [set, reservedWordset(nodeMap.reserved, set, kindEntries).words])),
		nodes
	};
}

function shownAsOf(
	displayUnions: Readonly<Record<string, readonly DisplayUnionMember[]>>,
	fieldAliasMap: Readonly<Record<string, Readonly<Record<string, string>>>>,
	kindEntries: readonly KindEntryLike[]
): ReadonlyMap<string, readonly string[]> {
	const shown = new Map<string, Set<string>>();
	const show = (storage: string, display: string): void => {
		if (storage === display || parsesUnderOwnName(storage, kindEntries)) return;
		(shown.get(storage) ?? shown.set(storage, new Set()).get(storage)!).add(display);
	};
	for (const [display, members] of Object.entries(displayUnions))
		for (const member of members) if (!member.literal) show(member.storage, display);
	for (const aliases of Object.values(fieldAliasMap))
		for (const [display, storage] of Object.entries(aliases))
			if (!Object.hasOwn(displayUnions, display)) show(storage, display);
	return new Map([...shown].map(([storage, displays]) => [storage, [...displays].sort(compareOrdinal)]));
}

function enumMembersOf(node: AssembledEnum): { kind: string; text: string }[] {
	const members = node.members.map(({ kind, text }) => ({ kind, text }));
	const unresolved = node.values.filter((value) => !members.some((member) => member.text === value));
	if (unresolved.length > 0) throw new Error(`node model: enum '${node.kind}' has values no member resolves: ${unresolved.join(', ')}`);
	return members;
}

type FactorySlots = Readonly<Record<string, FactorySlotMeta>> | undefined;

function serializeAlias(node: AssembledAlias<StorageNode>, storage: StorageNode, nodeMap: NodeMap): SerializedAlias {
	return {
		kind: node.kind,
		modelType: 'alias',
		aliasStorage: storage.kind,
		typeName: node.typeName,
		irKey: exportedIrKeyOf(node, nodeMap),
		...(surfaceOf(node).builderPath === undefined ? {} : { builderPath: surfaceOf(node).builderPath }),
		...(surfaceOf(node).builderPathAlternates === undefined ? {} : { builderPathAlternates: surfaceOf(node).builderPathAlternates }),
		...(node.seated ? { seated: true as const } : {}),
		...(node.renamedFrom === undefined ? {} : { renamedFrom: node.renamedFrom }),
		...(node.splitFrom === undefined ? {} : { splitFrom: node.splitFrom }),
		...(node.variantOf === undefined ? {} : { variantOf: node.variantOf })
	};
}

function serializeNode(node: AssembledNode, nodeMap: NodeMap, wires: PolymorphWires, factorySlots: FactorySlots, layoutKinds: ReadonlySet<string>): SerializedNode {
	if (node.modelType === 'alias') return serializeAlias(node as AssembledAlias<StorageNode>, node.storageNode, nodeMap);
	const nodeStorage = storageNodeOf(node);
	const base: SerializedNodeBase = {
		kind: node.kind,
		modelType: node.modelType,
		typeName: node.typeName,
		irKey: exportedIrKeyOf(node, nodeMap),
		...(surfaceOf(node).builderPath === undefined ? {} : { builderPath: surfaceOf(node).builderPath }),
		...(surfaceOf(node).builderPathAlternates === undefined ? {} : { builderPathAlternates: surfaceOf(node).builderPathAlternates }),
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
			return serializeCompoundNode(node, base, nodeMap, wires, factorySlots);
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
				defaultDelimiter: declaredDelimiterDefault(node),
				...(node.separator === undefined ? {} : { separator: node.separator }),
				...(node.separatorCandidateKindNames.length === 0 ? {} : { separatorCandidates: [...node.separatorCandidateKindNames] }),
				elementKinds: [...valueParseKindsOf({ values: node.elements })],
				...seatsOfList(node, nodeMap, wires),
				slots: node.slots.map((slot) => serializeSlot(node, slot, nodeMap, wires, factorySlots))
			};
	}
}

/**
 * An arm's mount is the spelling the overlay actually emitted, which nests
 * when the arm's kind was minted inside another variant's rule
 * (`withLeft.withRight`). Its readers walk the dots.
 */
function spelledSeat(parentKind: string, seat: Seat | undefined, wires: PolymorphWires): Seat | undefined {
	if (seat === undefined || seat.shape !== 'arm' || seat.mount === undefined) return seat;
	const mount = emittedArmPath(parentKind, [seat.mount], wires).join('.');
	return mount === seat.mount ? seat : { ...seat, mount };
}

function seatsOfList(node: AssembledList, nodeMap: NodeMap, wires: PolymorphWires): { elementSeats?: Seat[] } {
	const slot = node.slots.find((f) => f.arity === 'many') ?? node.slots[0];
	if (slot === undefined) return {};
	const seats: Seat[] = [];
	for (const v of node.elements) {
		const seat = spelledSeat(node.kind, seatOf(node, slot, v, nodeMap, wires.byKind.get(node.kind)), wires);
		if (seat !== undefined) seats.push(seat);
	}
	return seats.length === 0 ? {} : { elementSeats: seats };
}

function serializeCompoundNode(
	node: AuthoredCompound,
	base: SerializedNodeBase,
	nodeMap: NodeMap,
	wires: PolymorphWires,
	factorySlots: FactorySlots
): SerializedCompoundNode {
	const out: SerializedCompoundNode = {
		...base,
		modelType: node.modelType,
		slots: node.slots.map((slot) => serializeSlot(node, slot, nodeMap, wires, factorySlots))
	};
	if (node.fullForm !== undefined) out.fullForm = node.fullForm;
	if (node.delimiterOf !== undefined) out.delimiterOf = node.delimiterOf;
	if (Object.keys(node.spelledFields).length > 0) out.spelledFields = node.spelledFields;
	const preference = delimiterPreferenceOf(node);
	if (preference !== undefined) out.preference = { name: preference.facet.propertyName, slot: preference.facet.name, open: preference.open.name, default: preference.facet.optionDefaultArm! };
	const parts = interiorOf(node)?.slots ?? [];
	if (parts.length === 1 && parts[0]!.flag !== true) out.interiorPart = parts[0]!.name;
	return out;
}

function serializeSlot(
	parent: AssembledNode,
	slot: AssembledNonterminal,
	nodeMap: NodeMap,
	wires: PolymorphWires,
	factorySlots: FactorySlots
): SerializedSlot {
	const meta = factorySlots?.[slot.name];
	const chain = wrapperChainOfSlot(nodeMap, slot);
	const out: SerializedSlot = {
		name: slot.name,
		accessor: slot.propertyName,
		required: isRequired(slot),
		multiple: isMultiple(slot),
		nonEmpty: isNonEmpty(slot),
		storage: resolveFieldStorageInfo(slot, nodeMap).kind,
		...(meta?.registered === true ? { registered: true } : {}),
		...(meta?.valueSource === true ? { valueSource: true } : {}),
		...(meta?.blank === true ? { blank: true } : {}),
		...(meta?.optionDefault === undefined ? {} : { optionDefault: meta.optionDefault }),
		...(meta?.separator === undefined ? {} : { separator: meta.separator }),
		...(slot.delimiterRole === undefined ? {} : { delimiterRole: slot.delimiterRole }),
		values: slot.values.map((v) =>
			serializeValue(v, spelledSeat(parent.kind, seatOf(parent, slot, v, nodeMap, wires.byKind.get(parent.kind)), wires))
		),
		...(chain === undefined ? {} : { chain: { storage: chain.storage, slots: chain.slots.map((inner) => inner.name), ...(chainReadsAsList(nodeMap, chain, slot) ? { list: true as const } : {}) } })
	};
	return out;
}

function serializeValue(v: NodeOrTerminal, seat: Seat | undefined): SerializedValue {
	if (isNodeRef(v)) {
		const name = storageKindOfValue(v);
		const out: SerializedValue = {
			kind: 'node-ref',
			multiplicity: v.multiplicity
		};
		if (v.parseKind?.name !== name) out.name = name;
		if (v.parseKind?.name !== undefined) out.parseKind = v.parseKind.name;
		if (isUnresolvedRef(v.node)) out.unresolved = true;
		if (seat !== undefined) out.seat = seat;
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
