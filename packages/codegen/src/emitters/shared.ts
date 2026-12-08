import { hasBlankArm } from '../compiler/model/site-preferences.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import type { SlotBearingCompound, StorageNode, AssembledAlias } from '../compiler/model/node-map.ts';
import { kindTypeName } from '../compiler/model/casing.ts';
import { CHOICE, SEQ, STRING } from '../types/rule-types.ts'; // @rule-type-consts
import type { NodeMap } from '../compiler/types.ts';
import {
	AssembledSupertypeEnvelope,
	storageNodeOf,
	concreteKindsOf,
	type FullFormAffix,
	isWordOrBuilderTextLeaf,
	isBuilderTextLeaf,
	suppliesNoContent,
	isBuilderlessPunctuationLeaf,
	isHiddenPresenceMarker,
	isDelimiterToken,
	spelledReadOf,
	storageKindIdByNameOf,
	kindIdText
} from '../compiler/model/node-map.ts';
import type {
	AssembledNonterminal,
	NodeOrTerminal,
	NodeBackedRef,
	AssembledNode,
	FieldStorageInfo,
	ValueStorage,
	NodeValueStorage,
	TextValueStorage
} from '../compiler/model/node-map.ts';
import { layoutTokenKindsOf } from '../compiler/model/layout-kinds.ts';
import {
	isAuthoredCompound,
	AssembledKeyword,
	AssembledPunctuation,
	AssembledEnum,
	AssembledSupertype,
	isNodeRef,
	isTerminalValue,
	isPatternValue,
	isRequired,
	isMultiple,
	isNonEmpty,
	storageCollapsesMultiplicity,
	hasOptionalElements,
	deriveSlotCardinality,
	deriveChildrenCardinality,
	storageKindOfRef,
	storageTargetOf,
	isSurfaceHiddenIn,
	surfaceHiddenOfRef,
	AbstractAssembledCompound, AssembledLexedPattern,
	AssembledLeaf,
	AssembledPattern,
	AssembledList,
	canonicalSeparatedListField,
	isFixedTextLeaf,
	slotFilledWhenOmitted,
	isTextStorage,
	textStoragesOf,
	unresolvedEnumTexts
} from '../compiler/model/node-map.ts';
import { matchesWordShape } from '../util/word-matcher.ts';
import { findOwnKindEntry } from '../dsl/symbol-table.ts';
import type { DelimiterMode, RenderRule } from '../types/rule.ts';

export function isSlotBearingCompound(node: StorageNode): node is SlotBearingCompound;
export function isSlotBearingCompound(node: AssembledNode): node is SlotBearingCompound | AssembledAlias<SlotBearingCompound>;
export function isSlotBearingCompound(node: AssembledNode): boolean {
	return storageNodeOf(node) instanceof AbstractAssembledCompound;
}

export { isAuthoredCompound, canonicalSeparatedListField };

export function isTextLeaf(node: StorageNode): node is AssembledKeyword | AssembledPunctuation | AssembledPattern | AssembledEnum;
export function isTextLeaf(node: AssembledNode): node is AssembledKeyword | AssembledPunctuation | AssembledPattern | AssembledEnum | AssembledAlias<AssembledKeyword | AssembledPunctuation | AssembledPattern | AssembledEnum>;
export function isTextLeaf(node: AssembledNode): boolean {
	return isBuilderTextLeaf(node) || storageNodeOf(node) instanceof AssembledPattern || storageNodeOf(node) instanceof AssembledEnum;
}

export interface ListDelimiters {
	readonly separator: string;
	readonly leadingDelimiter: DelimiterMode | 'none';
	readonly trailingDelimiter: DelimiterMode | 'none';
}

export function listDelimitersOf(slot: AssembledNonterminal | undefined, node: StorageNode | AbstractAssembledCompound): ListDelimiters {
	const delimiters: ListDelimiters = {
		separator: slot?.separator ?? '',
		leadingDelimiter: slot?.leadingDelimiter ?? 'none',
		trailingDelimiter: slot?.trailingDelimiter ?? 'none'
	};
	if (node instanceof AssembledList) return delimiters;
	for (const [side, mode] of [['leading', delimiters.leadingDelimiter], ['trailing', delimiters.trailingDelimiter]] as const) {
		if (mode !== 'optional') continue;
		throw emitShapeFailure({
			code: 'optional-delimiter-on-compound-slot',
			ownerKind: node.kind,
			slotName: slot?.name,
			message: `slot '${slot?.name}' of '${node.kind}' takes an optional ${side} separator, which only a list kind records per node`,
			details: { side, separator: delimiters.separator }
		});
	}
	return delimiters;
}
import type { KindEnumEntry } from './kind-discriminant.ts';
import {
	findKindEntry,
	kindIdRef,
	findKindEntryForLiteral,
	hasCatalogEntry,
	kindDiscriminantExpr,
	kindDiscriminantExprForId,
	kindDiscriminantExprForLiteral
} from './kind-discriminant.ts';
import { emptyForms, type InnerSideCtx } from '../compiler/model/trivia.ts';

export { isRequired, isMultiple, isNonEmpty, hasOptionalElements, deriveSlotCardinality, deriveChildrenCardinality };

export function collectAliasSourceKinds(nodeMap: NodeMap): Set<string> {
	const out = new Set<string>();
	for (const [, n] of nodeMap.nodes) {
		const nStorage = storageNodeOf(n);
		if (nStorage instanceof AssembledSupertype) {
			for (const name of Object.keys(nStorage.subtypeParseNames ?? {}))
				if (nodeMap.nodes.get(name)?.surfaceHidden === true) out.add(name);
		}
		for (const slot of nStorage.slots) {
			for (const v of slot.values) {
				if (!isNodeRef(v)) continue;
				const name = storageKindOfRef(v.node);
				if (nodeMap.nodes.get(name)?.surfaceHidden === true) out.add(name);
			}
		}
	}
	return out;
}

export function collectAliasTargetToSourceMap(nodeMap: NodeMap): Map<string, string> {
	const out = new Map<string, string>();
	for (const [kind, node] of nodeMap.nodes) {
		if (!node.surfaceHidden) continue;
		if (!node.userFacing) continue;
		if (storageNodeOf(node) instanceof AssembledPunctuation) continue;
		const visible = kind.replace(/^_+/, '');
		if (visible.length === 0) continue;
		if (nodeMap.nodes.has(visible)) continue;
		out.set(visible, kind);
	}
	for (const [, node] of nodeMap.nodes) {
		if (!(storageNodeOf(node) instanceof AssembledSupertype)) continue;
		for (const [storage, parse] of Object.entries((storageNodeOf(node) as AssembledSupertype).subtypeParseNames ?? {})) {
			if (!nodeMap.nodes.has(storage)) continue;
			if (!nodeMap.nodes.has(parse) && !out.has(parse)) out.set(parse, storage);
			const catalogKey = `_${parse}`;
			if (!nodeMap.nodes.has(catalogKey) && !out.has(catalogKey)) out.set(catalogKey, storage);
		}
	}
	return out;
}

export function referencedKinds(nodeMap: NodeMap): Set<string> {
	const referenced = new Set<string>();
	for (const [, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AbstractAssembledCompound) {
			for (const s of nodeStorage.slots) for (const t of slotKindNames(s)) referenced.add(t);
		} else if (nodeStorage instanceof AssembledSupertype) {
			for (const t of nodeStorage.subtypeNames) referenced.add(t);
		}
	}
	return referenced;
}

export function slotAliases(f: AssembledNonterminal, nodeMap: NodeMap): AssembledSupertypeEnvelope[] {
	const aliases: AssembledSupertypeEnvelope[] = [];
	for (const kind of expandAndDedupeContentTypes(slotKindNames(f), nodeMap)) {
		const node = nodeMap.nodes.get(kind);
		if (node?.modelType === 'supertypeEnvelope' && node.rawFactoryName !== undefined) aliases.push(node);
	}
	return aliases;
}

export function slotKindNames(slot: { values: readonly NodeOrTerminal[] }): string[] {
	const out: string[] = [];
	for (const v of slot.values) {
		if (!isNodeRef(v)) continue;
		const name = storageKindOfRef(v.node);
		out.push(name);
	}
	return out;
}

export function holdsOwnKind(node: AssembledNode | undefined, nodeMap: NodeMap): boolean {
	if (node === undefined) return false;
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound)) return false;
	const slot = nodeStorage.soleSlot;
	if (slot === undefined) return false;
	const heldBy = (held: AssembledNonterminal): string[] => slotKindNames(held).flatMap((kind) => concreteKindsOf(kind, nodeMap));
	const held = heldBy(slot);
	if (held.includes(node.kind)) return true;
	const forwarded = forwardedTargetKind(node, nodeMap);
	return held.some((kind) => {
		const child = nodeMap.nodes.get(kind);
		const childStorage = child === undefined ? undefined : storageNodeOf(child);
		const takesItsElements =
			childStorage instanceof AssembledList ||
			(childStorage instanceof AbstractAssembledCompound && kind === forwarded && classifyFactoryShape(childStorage, nodeMap) === 'spread');
		const element = takesItsElements ? childStorage.soleSlot : undefined;
		return element !== undefined && heldBy(element).includes(node.kind);
	});
}

export function slotLiteralValues(slot: { values: readonly NodeOrTerminal[] }): string[] {
	return slot.values.filter(isTerminalValue).map((v) => v.value);
}

const IDENT_RE = /^[A-Za-z_$][\w$]*$/;

export function isValidIdent(s: string): boolean {
	return IDENT_RE.test(s);
}

export function compareOrdinal(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

function _identOrQuoted(name: string): string {
	return IDENT_RE.test(name) ? name : JSON.stringify(name);
}

export function resolveHiddenKeywordLeaf(
	kindName: string,
	nodeMap: NodeMap
): AssembledKeyword | AssembledPunctuation | undefined {
	if (!isSurfaceHiddenIn(kindName, nodeMap)) return undefined;
	const node = nodeMap.nodes.get(kindName);
	if (node === undefined) return undefined;
	const target = storageNodeOf(storageTargetOf(node, nodeMap));
	return isFixedTextLeaf(target) ? target : undefined;
}

export type TypeComponent =
	| { kind: 'nodeKind'; value: string; rawKind: string }
	| {
			kind: 'literal';
			value: string;
			resolvedKindId?: number;
			rawKind?: string;
			immediate?: boolean;
			enumKind?: string;
	  }
	| { kind: 'missing'; value: string; rawKind: string };

export function classifyValueStorage(value: NodeOrTerminal, nodeMap: NodeMap): ValueStorage | undefined {
	if (isTerminalValue(value)) {
		if (value.resolvedKind === undefined) {
			return { via: 'literal', text: value.value, immediate: value.immediate };
		}
		return {
			via: 'kindId',
			kind: value.resolvedKind,
			kindId: value.resolvedKindId,
			text: value.value,
			immediate: value.immediate
		};
	}
	if (!isNodeRef(value)) return undefined;
	const kind = storageKindOfRef(value.node);
	const node = nodeMap.nodes.get(kind);
	if (node === undefined) {
		return {
			via: 'node',
			kind,
			typeName: kindTypeName(kind),
			missing: true
		};
	}
	const target = storageTargetOf(node, nodeMap);
	const targetStorage = storageNodeOf(target);
	if (targetStorage instanceof AssembledEnum) return { via: 'kindId', kind, members: targetStorage.members };
	if (isFixedTextLeaf(targetStorage)) {
		return { via: 'kindId', kind, kindId: keywordRefWireIdentity(value, targetStorage).kindId, text: targetStorage.text };
	}
	return { via: 'node', kind, typeName: node.typeName };
}

export function valueStorageOf(value: NodeOrTerminal, nodeMap: NodeMap): ValueStorage | undefined {
	return (value.storage ??= classifyValueStorage(value, nodeMap));
}

function typeComponentOf(storage: NodeValueStorage | TextValueStorage): TypeComponent {
	if (storage.via === 'node') {
		return storage.missing
			? { kind: 'missing', value: storage.typeName, rawKind: storage.kind }
			: { kind: 'nodeKind', value: storage.typeName, rawKind: storage.kind };
	}
	if (storage.via === 'kindId') {
		return {
			kind: 'literal',
			value: storage.text,
			rawKind: storage.kind,
			resolvedKindId: storage.kindId,
			immediate: storage.immediate,
			...(storage.enumKind === undefined ? {} : { enumKind: storage.enumKind })
		};
	}
	return { kind: 'literal', value: storage.text, immediate: storage.immediate };
}

export function fieldTypeComponents(field: AssembledNonterminal, nodeMap: NodeMap): TypeComponent[] {
	const out: TypeComponent[] = [];
	for (const value of field.values) {
		const storage = valueStorageOf(value, nodeMap);
		if (storage === undefined) continue;
		if (storage.via === 'node') out.push(typeComponentOf(storage));
		else for (const text of textStoragesOf(storage)) out.push(typeComponentOf(text));
	}
	return out;
}

export function childTypeComponents(child: AssembledNonterminal, nodeMap: NodeMap): TypeComponent[] {
	return fieldTypeComponents(child, nodeMap);
}

function resolveEntryLiteral(entry: NodeOrTerminal, nodeMap: NodeMap): string | undefined {
	const storage = valueStorageOf(entry, nodeMap);
	return storage !== undefined && isTextStorage(storage) ? storage.text : undefined;
}

function optionalChoiceTexts(field: AssembledNonterminal, nodeMap: NodeMap): ReadonlySet<string> | undefined {
	const texts = new Set<string>();
	for (const v of field.values) {
		const storage = valueStorageOf(v, nodeMap);
		const leaves = storage === undefined ? [] : textStoragesOf(storage);
		if (leaves.length === 0) return undefined;
		for (const leaf of leaves) texts.add(leaf.text);
	}
	return texts;
}

export function keywordPresenceKind(field: AssembledNonterminal, nodeMap: NodeMap): 'boolean' | 'count' | 'bitflag' | null {
	if (field.values.length === 0 || field.registeredOption === 'choice') return null;

	if (field.values.every((v) => v.multiplicity === 'optional') && optionalChoiceTexts(field, nodeMap)?.size === 1) return 'boolean';

	const literals: string[] = [];
	for (const v of field.values) {
		if (v.multiplicity !== 'array' && v.multiplicity !== 'nonEmptyArray') return null;
		const lit = resolveEntryLiteral(v, nodeMap);
		if (lit === undefined) return null;
		literals.push(lit);
	}
	const distinct = new Set(literals);
	if (distinct.size === 1) return 'count';
	if (distinct.size >= 2) return 'bitflag';
	return null;
}

export function keywordPresenceStorage(field: AssembledNonterminal, nodeMap: NodeMap): TextValueStorage | undefined {
	const kind = keywordPresenceKind(field, nodeMap);
	if (kind !== 'boolean' && kind !== 'count') return undefined;
	for (const v of field.values) {
		const storage = valueStorageOf(v, nodeMap);
		const leaf = storage === undefined ? undefined : textStoragesOf(storage)[0];
		if (leaf !== undefined) return leaf;
	}
	return undefined;
}
export function keywordPresenceValue(field: AssembledNonterminal, nodeMap: NodeMap): string | undefined {
	return keywordPresenceStorage(field, nodeMap)?.text;
}

export function keywordPresenceValues(field: AssembledNonterminal, nodeMap: NodeMap): readonly string[] {
	if (keywordPresenceKind(field, nodeMap) !== 'bitflag') return [];
	const seen = new Set<string>();
	const out: string[] = [];
	for (const v of field.values) {
		const lit = resolveEntryLiteral(v, nodeMap);
		if (lit !== undefined && !seen.has(lit)) {
			seen.add(lit);
			out.push(lit);
		}
	}
	return out;
}

export function keywordPresenceIsNonEmptyRepeat(field: AssembledNonterminal): boolean {
	if (field.values.length === 0) return false;
	return field.values.every((v) => v.multiplicity === 'nonEmptyArray');
}

export function countLeastOf(field: AssembledNonterminal): 0 | 1 {
	return keywordPresenceIsNonEmptyRepeat(field) ? 1 : 0;
}

export type PrimitiveFieldStorage = { kind: 'boolean' | 'count'; text: string } | { kind: 'verbatim' };

export function classifyPrimitiveField(
	field: AssembledNonterminal,
	nodeMap: NodeMap
): PrimitiveFieldStorage | undefined {
	if (field.values.length === 0) return undefined;
	const info = resolveFieldStorageInfo(field, nodeMap);
	if (info.kind === 'boolean' || info.kind === 'count') {
		const text = info.texts[0];
		return text !== undefined ? { kind: info.kind, text } : undefined;
	}
	if (isMultiple(field)) return undefined;
	if (!field.values.every((v) => isTerminalValue(v) || isPatternValue(v))) return undefined;
	if (info.kind === 'verbatim') return { kind: 'verbatim' };
	if (info.kind === 'kindEnum' && info.enumKinds.every((k) => nodeMap.nodes.get(k)?.hidden === false)) {
		return { kind: 'verbatim' };
	}
	return undefined;
}

export interface EnumArm {
	readonly kind: string;
	readonly id: number | undefined;
	readonly text: string | undefined;
}

export interface EnumArms {
	readonly arms: readonly EnumArm[];
	readonly texts: readonly string[];
	readonly sawNodeArm: boolean;
	readonly verbatim: boolean;
	readonly ownSymbolIds: readonly number[];
}

const layoutKindsCache = new WeakMap<NodeMap, ReadonlySet<string>>();

function layoutKindsOf(nodeMap: NodeMap): ReadonlySet<string> {
	let layout = layoutKindsCache.get(nodeMap);
	if (layout === undefined) {
		layout = layoutTokenKindsOf(nodeMap);
		layoutKindsCache.set(nodeMap, layout);
	}
	return layout;
}

function isLayoutArm(nodeMap: NodeMap, kind: string | undefined, id: number | undefined): boolean {
	const layout = layoutKindsOf(nodeMap);
	return (kind !== undefined && layout.has(kind)) || (id !== undefined && layout.has(nodeMap.nodeByKindId?.get(id)?.kind ?? ''));
}

export function enumArmsOf(field: AssembledNonterminal, nodeMap: NodeMap): EnumArms {
	const arms: EnumArm[] = [];
	const texts: string[] = [];
	const seenKinds = new Set<string>();
	const seenTexts = new Set<string>();
	const visitedSupertypes = new Set<string>();
	const ownSymbolIds: number[] = [];
	let sawNodeArm = false;
	let verbatim = false;
	const push = (kind: string, id: number | undefined, text: string): void => {
		const spelled = isLayoutArm(nodeMap, kind, id) ? undefined : text;
		if (!seenKinds.has(kind)) {
			seenKinds.add(kind);
			arms.push({ kind, id, text: spelled });
		}
		if (spelled !== undefined && !seenTexts.has(text)) {
			seenTexts.add(text);
			texts.push(text);
		}
	};
	const seatMembers = (value: NodeBackedRef, enumNode: AssembledEnum): boolean => {
		const storage = valueStorageOf(value, nodeMap);
		if (storage?.via !== 'kindId' || isTextStorage(storage) || storage.members.length === 0) return false;
		for (const member of storage.members) push(member.kind, member.kindId, member.text);
		const own = value.storageKindId;
		if (!enumNode.hidden && own !== undefined && !ownSymbolIds.includes(own)) ownSymbolIds.push(own);
		return true;
	};
	const seatKeyword = (value: NodeBackedRef, node: AssembledKeyword | AssembledPunctuation): boolean => {
		const text = node.text;
		const { kindName, kindId } = keywordRefWireIdentity(value, node);
		if (kindName === undefined || text === undefined) return false;
		push(kindName, kindId, text);
		return true;
	};
	const aliasedIntoAnotherKind = (parent: AssembledSupertype, node: AssembledNode): boolean => {
		const parse = parent.subtypeParseNames?.[node.kind];
		return parse !== undefined && parse !== node.display.name;
	};
	const visitSubtype = (
		parent: AssembledSupertype,
		value: NodeBackedRef,
		node: AssembledNode | undefined,
		visited: Set<string>
	): void => {
		if (node === undefined || aliasedIntoAnotherKind(parent, node)) {
			sawNodeArm = true;
			return;
		}
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledEnum) {
			if (!seatMembers(value, nodeStorage)) sawNodeArm = true;
			return;
		}
		if (nodeStorage instanceof AssembledKeyword || nodeStorage instanceof AssembledPunctuation) {
			if (!seatKeyword(value, nodeStorage)) sawNodeArm = true;
			return;
		}
		if (nodeStorage instanceof AssembledSupertype) {
			if (visited.has(node.kind)) return;
			visited.add(node.kind);
			for (const sub of nodeStorage.subtypes) {
				if (isNodeRef(sub)) visitSubtype(nodeStorage, sub, nodeMap.nodes.get(storageKindOfRef(sub.node)), visited);
			}
			return;
		}
		sawNodeArm = true;
	};
	for (const value of field.values) {
		if (isNodeRef(value)) {
			const node = nodeMap.nodes.get(storageKindOfRef(value.node));
			const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
			if (nodeStorage instanceof AssembledEnum) {
				if (!seatMembers(value, nodeStorage)) verbatim = true;
				continue;
			}
			if (nodeStorage instanceof AssembledKeyword || nodeStorage instanceof AssembledPunctuation) {
				if (!seatKeyword(value, nodeStorage)) verbatim = true;
				continue;
			}
			if (nodeStorage instanceof AssembledSupertype) {
				visitedSupertypes.add(node!.kind);
				for (const sub of nodeStorage.subtypes) {
					if (isNodeRef(sub)) visitSubtype(nodeStorage, sub, nodeMap.nodes.get(storageKindOfRef(sub.node)), visitedSupertypes);
				}
				continue;
			}
			sawNodeArm = true;
			continue;
		}
		if (!isTerminalValue(value)) {
			verbatim = true;
			continue;
		}
		if (value.resolvedKind !== undefined) push(value.resolvedKind, value.resolvedKindId, value.value);
		else if (!seenTexts.has(value.value)) {
			seenTexts.add(value.value);
			texts.push(value.value);
		}
	}
	return { arms, texts, sawNodeArm, verbatim, ownSymbolIds };
}

function classifyFieldStorageInfo(
	field: AssembledNonterminal,
	nodeMap: NodeMap,
	owner?: AssembledNode
): FieldStorageInfo {
	const keywordKind = keywordPresenceKind(field, nodeMap);
	if (keywordKind === 'boolean' || keywordKind === 'count') {
		const text = keywordPresenceValue(field, nodeMap);
		return {
			kind: keywordKind,
			texts: text ? [text] : [],
			enumKinds: [],
			enumKindsById: new Map(),
			collapsesMultiplicity: storageCollapsesMultiplicity(keywordKind)
		};
	}
	if (keywordKind === 'bitflag') {
		return {
			kind: 'bitflag',
			texts: keywordPresenceValues(field, nodeMap),
			enumKinds: [],
			enumKindsById: new Map(),
			collapsesMultiplicity: storageCollapsesMultiplicity('bitflag')
		};
	}

	const verbatim = (): FieldStorageInfo => ({
		kind: 'verbatim',
		texts: [],
		enumKinds: [],
		enumKindsById: new Map(),
		collapsesMultiplicity: false
	});
	const walked = enumArmsOf(field, nodeMap);
	if (
		owner !== undefined && storageNodeOf(owner) instanceof AssembledLexedPattern &&
		!walked.verbatim &&
		!walked.sawNodeArm &&
		walked.texts.length > 0
	) {
		return {
			kind: 'verbatim',
			texts: [...walked.texts],
			enumKinds: [],
			enumKindsById: new Map(),
			collapsesMultiplicity: false
		};
	}
	if (walked.verbatim || walked.arms.length === 0) return verbatim();
	if (unresolvedEnumTexts(walked.texts, walked).length > 0) return verbatim();
	const enumKindsById = new Map<string, number>();
	for (const arm of walked.arms) if (arm.id !== undefined) enumKindsById.set(arm.kind, arm.id);
	return {
		kind: walked.sawNodeArm ? 'mixedEnum' : 'kindEnum',
		texts: [...walked.texts],
		enumKinds: walked.arms.map((a) => a.kind),
		enumKindsById,
		collapsesMultiplicity: false
	};
}

export function unresolvedEnumTextsOf(field: AssembledNonterminal, nodeMap: NodeMap, owner?: AssembledNode): string[] {
	if (owner !== undefined && storageNodeOf(owner) instanceof AssembledLexedPattern) return [];
	const walked = enumArmsOf(field, nodeMap);
	return walked.verbatim || walked.arms.length === 0 ? [] : unresolvedEnumTexts(walked.texts, walked);
}

export function isTextEnum(info: FieldStorageInfo): boolean {
	return info.kind === 'verbatim' && info.texts.length > 0;
}

export function computeFieldStorageInfo(nodeMap: NodeMap): void {
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			for (const value of slot.values) value.storage = classifyValueStorage(value, nodeMap);
			slot.storageInfo = classifyFieldStorageInfo(slot, nodeMap, node);
		}
	}
}

export function keywordRefWireIdentity(
	value: NodeBackedRef,
	node: { resolvedKind?: string; resolvedKindId?: number }
): { kindName: string | undefined; kindId: number | undefined } {
	const ownKind = storageKindOfRef(value.node);
	const aliased = value.parseKind !== undefined && value.parseKind.name !== ownKind;
	if (!aliased && surfaceHiddenOfRef(value.node)) {
		return {
			kindName: node.resolvedKind ?? value.parseKind?.name,
			kindId: node.resolvedKindId ?? value.parseKindId ?? value.storageKindId
		};
	}
	return {
		kindName: value.parseKind?.name ?? node.resolvedKind,
		kindId: value.parseKindId ?? value.storageKindId ?? node.resolvedKindId
	};
}

export function kindEnumTextIdPairs(
	field: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly { kind: string; id: number; symbolName?: string; anon?: boolean }[] | undefined
): readonly (readonly [string, number])[] {
	const out: (readonly [string, number])[] = [];
	const seen = new Set<string>();
	for (const arm of enumArmsOf(field, nodeMap).arms) {
		const id = arm.id ?? (kindEntries !== undefined ? findOwnKindEntry(kindEntries, arm.kind)?.id : undefined);
		if (id === undefined || arm.text === undefined || seen.has(arm.text)) continue;
		seen.add(arm.text);
		out.push([arm.text, id]);
	}
	return out;
}

export function kindEnumAltIdPairs(
	field: AssembledNonterminal,
	nodeMap: NodeMap
): readonly (readonly [number, number])[] {
	const out: (readonly [number, number])[] = [];
	const seen = new Set<number>();
	for (const value of field.values) {
		if (!isNodeRef(value)) continue;
		const node = nodeMap.nodes.get(storageKindOfRef(value.node));
		if (node === undefined) continue;
		const target = storageTargetOf(storageNodeOf(node), nodeMap);
		const targetStorage = storageNodeOf(target);
		if (!isFixedTextLeaf(targetStorage)) continue;
		const stored = keywordRefWireIdentity(value, targetStorage).kindId;
		if (stored === undefined) continue;
		for (const alt of [value.storageKindId, value.parseKindId, node.modelType === 'alias' ? undefined : targetStorage.resolvedKindId]) {
			if (alt === undefined || alt === stored || seen.has(alt)) continue;
			seen.add(alt);
			out.push([alt, stored]);
		}
	}
	return out;
}

export function resolveFieldStorageInfo(field: AssembledNonterminal, nodeMap: NodeMap): FieldStorageInfo {
	field.storageInfo ??= classifyFieldStorageInfo(field, nodeMap);
	return field.storageInfo;
}

export type ClassifiedFactoryShape = 'config' | 'spread' | 'text' | 'constant' | 'nullary' | 'direct' | 'elements' | 'forwarded';
export type FactoryShape = ClassifiedFactoryShape;
export type ChildFactorySurface = 'direct' | 'spread';

export function stringConstructibleTexts(kind: string, nodeMap: NodeMap): string[] {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined) return [];
	const isWord = (t: string | undefined): t is string => t !== undefined && matchesWordShape(t, nodeMap.wordMatcher);
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledKeyword) return isWord(nodeStorage.text) ? [nodeStorage.text] : [];
	if (!isAuthoredCompound(node)) return [];
	const own = wordConstructibleText(node, nodeMap);
	if (own !== undefined) return [own];
	const facts = soleSlotFacts(node, nodeMap);
	if (facts === null || facts.multiple) return [];
	const out: string[] = [];
	for (const k of slotKindNames(facts.slot)) {
		const child = nodeMap.nodes.get(k);
		const childStorage = child === undefined ? undefined : storageNodeOf(child);
		if (childStorage instanceof AssembledKeyword && isWord(childStorage.text)) out.push(childStorage.text);
		else if (child !== undefined && isAuthoredCompound(child)) {
			const t = wordConstructibleText(child, nodeMap);
			if (t !== undefined) out.push(t);
		}
	}
	return out;
}

export function keywordAliasContent(
	node: AssembledNode,
	nodeMap: NodeMap
): { readonly ref: NodeBackedRef; readonly text: string } | undefined {
	if (node.modelType !== 'supertypeEnvelope' || node.slots.length !== 1) return undefined;
	const values = node.slots[0]!.values;
	const only = values.length === 1 ? values[0]! : undefined;
	if (only === undefined || !isNodeRef(only)) return undefined;
	const resolvedNode = nodeMap.nodes.get(storageKindOfRef(only.node));
	const resolved = resolvedNode === undefined ? undefined : storageNodeOf(resolvedNode);
	return resolved !== undefined && resolved.modelType === 'keyword' && isFixedTextLeaf(resolved)
		? { ref: only, text: resolved.text }
		: undefined;
}

export function wordConstructibleText(node: AssembledNode, nodeMap: NodeMap): string | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!isAuthoredCompound(nodeStorage)) return undefined;
	const text = nodeStorage.keywordConstructibleText ?? keywordAliasContent(node, nodeMap)?.text;
	return text !== undefined && matchesWordShape(text, nodeMap.wordMatcher) ? text : undefined;
}

export function transparentWrapperContentSlot(kind: string, nodeMap: NodeMap): AssembledNonterminal | undefined {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined || !isSlotBearingCompound(node) || node.rawFactoryName === undefined) return undefined;
	if (storageNodeOf(node).slots.length < 2) return undefined;
	const required = storageNodeOf(node).slots.filter((f) => isRequired(f));
	if (required.length !== 1 || isMultiple(required[0]!)) return undefined;
	return required[0];
}

export function listOptionsParam(optionsType: string): string {
	return `ListOptions<${optionsType}>`;
}

export function hasTopLevelUnion(type: string): boolean {
	let depth = 0;
	for (let i = 0; i < type.length; i++) {
		const ch = type[i]!;
		if (ch === '<' || ch === '(' || ch === '{' || ch === '[') depth++;
		else if (ch === '>' || ch === ')' || ch === '}' || ch === ']') depth--;
		else if (depth === 0 && type.startsWith(' | ', i)) return true;
	}
	return false;
}

export function parenthesizeUnion(elemType: string): string {
	return hasTopLevelUnion(elemType) ? `(${elemType})` : elemType;
}

export function arrayTypeOf(nonEmpty: boolean, element: string, form: 'readonly' | 'mutable'): string {
	if (nonEmpty) return `NonEmptyArray<${element}>`;
	return form === 'readonly' ? `readonly (${element})[]` : `${parenthesizeUnion(element)}[]`;
}

export function finalSeatOf(slot: AssembledNonterminal): { readonly rest: AssembledNonterminal; readonly last: AssembledNonterminal } | undefined {
	const last = slot.values.filter((v) => v.final === true);
	if (last.length === 0) return undefined;
	return { rest: slot.with({ values: slot.values.filter((v) => v.final !== true) }), last: slot.with({ values: last }) };
}

export function slotListTypeOf(slot: AssembledNonterminal, element: (slot: AssembledNonterminal) => string, form: 'readonly' | 'mutable', armRequired: boolean = false): string {
	const seat = finalSeatOf(slot);
	if (seat === undefined) return arrayTypeOf(isNonEmpty(slot) || armRequired, element(slot), form);
	return `${form === 'readonly' ? 'readonly ' : ''}[...${parenthesizeUnion(element(seat.rest))}[], ${element(seat.last)}]`;
}

export function listRestParamType(
	nonEmpty: boolean,
	element: string,
	options: string | undefined,
	optionsRequired = false
): string {
	const elements = nonEmpty ? `element: ${element}, ...elements: ${element}[]` : `...elements: ${element}[]`;
	if (options === undefined) return `[${elements}]`;
	const withOptions = `[options: ${listOptionsParam(options)}, ${elements}]`;
	return optionsRequired ? withOptions : `[${elements}] | ${withOptions}`;
}

export function transparentContentKindNames(kinds: readonly string[], nodeMap: NodeMap): string[] {
	if (kinds.length !== 1) return [...kinds];
	const content = transparentWrapperContentSlot(kinds[0]!, nodeMap);
	return content === undefined ? [...kinds] : [...kinds, ...slotKindNames(content)];
}

export function resolveSingleFieldFactorySlot(
	node: AssembledNode,
	nodeMap: NodeMap
): AssembledNonterminal | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!isSlotBearingCompound(nodeStorage)) return undefined;
	if (node.surfaceHidden && !node.userFacing) return undefined;
	const slot = nodeStorage.soleSlot;
	if (slot === undefined || isMultiple(slot)) return undefined;
	return keywordPresenceKind(slot, nodeMap) === null ? slot : undefined;
}

export function resolveDirectFactorySlot(node: AssembledNode, nodeMap: NodeMap): AssembledNonterminal | undefined {
	return resolveSingleFieldFactorySlot(node, nodeMap);
}

export function forwardedTargetKind(node: AssembledNode, nodeMap: NodeMap): string | null {
	const nodeStorage = storageNodeOf(node);
	if (!isSlotBearingCompound(nodeStorage)) return null;
	if (node.modelType === 'supertypeEnvelope') return null;
	const slot = nodeStorage.soleSlot;
	if (slot === undefined || isMultiple(slot)) return null;
	if (slotLiteralValues(slot).length > 0) return null;
	const kinds = slotKindNames(slot);
	if (kinds.length !== 1) return null;
	if (storageNodeOf(node).slots.some((f) => f.trailingDelimiter === 'optional' || f.leadingDelimiter === 'optional')) return null;
	const target = nodeMap.nodes.get(kinds[0]!);
	if (!target?.rawFactoryName) return null;
	if (storageNodeOf(target) instanceof AssembledEnum) return null;
	return kinds[0]!;
}

export function forwardsTargetArguments(node: AssembledNode, nodeMap: NodeMap): boolean {
	return forwardedTargetKind(node, nodeMap) !== null && registeredSlots(storageNodeOf(node)).length === 0;
}

export function forwardedOptionsTarget(node: AssembledNode, nodeMap: NodeMap): AssembledNode | undefined {
	if (!forwardsTargetArguments(node, nodeMap)) return undefined;
	const target = nodeMap.nodes.get(forwardedTargetKind(node, nodeMap)!)!;
	if (registeredSlots(storageNodeOf(target)).length === 0) return undefined;
	const shape = classifyFactoryShape(target, nodeMap);
	return shape === 'spread' || shape === 'elements' ? undefined : target;
}

export function resolveFactoryFieldNames(node: AssembledNode): readonly string[] | undefined {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AbstractAssembledCompound) {
		if (nodeStorage.slots.length === 0) return undefined;
		return nodeStorage.configSlots.map((field) => field.name);
	}
	if (nodeStorage instanceof AssembledList) return [canonicalSeparatedListField(nodeStorage).name];
	return undefined;
}

function classifyChildFactorySurface(node: AssembledNode, nodeMap: NodeMap): ChildFactorySurface | null {
	if (!(storageNodeOf(node) instanceof AbstractAssembledCompound)) return null;
	const shape = classifyFactoryShape(node, nodeMap);
	if (shape === 'spread') return 'spread';
	if (shape !== 'direct' && shape !== 'forwarded') return null;
	const directSlot = resolveDirectFactorySlot(node, nodeMap);
	if (
		directSlot !== undefined &&
		slotKindNames(directSlot).every((k) => {
			const kindNode = nodeMap.nodes.get(k);
			return kindNode !== undefined && storageNodeOf(kindNode) instanceof AssembledEnum;
		})
	) {
		return null;
	}
	return 'direct';
}

export function factoryTakesSpreadChildren(node: AssembledNode, nodeMap: NodeMap): boolean {
	return classifyChildFactorySurface(node, nodeMap) === 'spread';
}

export type FromBareInput = 'value' | 'elements';

export interface BooleanLeafKinds {
	readonly trueKind: string;
	readonly falseKind: string;
}

export interface ScalarLeafKinds {
	readonly boolean?: BooleanLeafKinds;
}

const BOOLEAN_TEXTS = ['true', 'false'] as const;

function booleanLeafKinds(nodeMap: NodeMap): BooleanLeafKinds | undefined {
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledEnum)) continue;
		const byText = new Map([...nodeStorage.resolvedByText].map(([text, entry]) => [text.toLowerCase(), entry.kind]));
		if (byText.size !== 2 || !BOOLEAN_TEXTS.every((t) => byText.has(t))) continue;
		return { trueKind: byText.get('true')!, falseKind: byText.get('false')! };
	}
	const keywords = new Map<string, string>();
	const hiddenKeywords = new Map<string, string>();
	for (const [kind, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledKeyword && BOOLEAN_TEXTS.includes(nodeStorage.text.toLowerCase() as 'true' | 'false'))
			(node.hidden ? hiddenKeywords : keywords).set(nodeStorage.text.toLowerCase(), node.hidden ? (nodeStorage.resolvedKind ?? kind) : kind);
	}
	for (const [text, kind] of hiddenKeywords) if (!keywords.has(text)) keywords.set(text, kind);
	if (!BOOLEAN_TEXTS.every((t) => keywords.has(t))) return undefined;
	return { trueKind: keywords.get('true')!, falseKind: keywords.get('false')! };
}

export function scalarLeafKinds(nodeMap: NodeMap): ScalarLeafKinds {
	return { boolean: booleanLeafKinds(nodeMap) };
}

export function lexedContentSlot(node: AssembledNode): AssembledNonterminal | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledLexedPattern) || isDelimiterToken(nodeStorage)) return undefined;
	const text = nodeStorage.slots.filter((slot) => slot.values.every(isPatternValue));
	return text.length === 1 && isRequired(text[0]!) ? text[0] : undefined;
}

export interface OwnTextLeaf {
	readonly slot: AssembledNonterminal;
	readonly open: string;
	readonly close: string;
	readonly spelledType: string;
}

export function ownTextLeaf(node: AssembledNode | undefined): OwnTextLeaf | undefined {
	if (node === undefined) return undefined;
	const slot = lexedContentSlot(node);
	const nodeStorage = storageNodeOf(node);
	if (slot === undefined || !(nodeStorage instanceof AbstractAssembledCompound) || nodeStorage.slots.length !== 1) return undefined;
	const form = nodeStorage.fullForm;
	if (form === undefined) return undefined;
	const fixed = (affix: FullFormAffix): string => {
		const [text] = affix.texts;
		if (text === undefined || affix.texts.length !== 1 || affix.slot !== undefined) {
			throw emitShapeFailure({ code: 'leaf-affix-not-one-text', message: `'${node.kind}' is a leaf whose affix is not one fixed text, so its spelled form has no type` });
		}
		return text;
	};
	const open = fixed(form.open);
	const close = fixed(form.close);
	const literal = (text: string): string => JSON.stringify(text).slice(1, -1).replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
	return { slot, open, close, spelledType: `\`${literal(open)}\${string}${literal(close)}\`` };
}

export function isAffixedLeaf(node: AssembledNode | undefined): boolean {
	if (node === undefined || lexedContentSlot(node) === undefined) return false;
	const rule = (storageNodeOf(node) as AbstractAssembledCompound).renderRule;
	return rule.type === SEQ && rule.members.some((member) => member.type === STRING && member.fieldName === undefined);
}

export function bareValueSlot(node: AssembledNode, nodeMap: NodeMap): AssembledNonterminal | undefined {
	return resolveDirectFactorySlot(node, nodeMap) ?? lexedContentSlot(node);
}

export function fromBareInput(node: AssembledNode, nodeMap: NodeMap): FromBareInput | null {
	if (storageNodeOf(node) instanceof AssembledList) return 'elements';
	const shape = classifyFactoryShape(node, nodeMap);
	if (shape === 'direct' || shape === 'forwarded') return 'value';
	return lexedContentSlot(node) === undefined ? null : 'value';
}

export function fromEmitsChildrenCoercer(node: AssembledNode, nodeMap: NodeMap): boolean {
	return classifyChildFactorySurface(node, nodeMap) === 'spread';
}

export function fromForwardsToChildFactory(node: AssembledNode, nodeMap: NodeMap): boolean {
	return classifyChildFactorySurface(node, nodeMap) !== null;
}

export function testConstructsWithChildren(node: AssembledNode, nodeMap: NodeMap): boolean {
	return classifyChildFactorySurface(node, nodeMap) !== null;
}

export interface SoleSlotFacts {
	readonly slot: AssembledNonterminal;
	readonly multiple: boolean;
	readonly required: boolean;
	readonly nonEmpty: boolean;
}

export function soleSlotFacts(node: AssembledNode, nodeMap: NodeMap): SoleSlotFacts | null {
	const nodeStorage = storageNodeOf(node);
	if (!isSlotBearingCompound(nodeStorage)) return null;
	const slot = nodeStorage.soleSlot;
	if (slot === undefined) return null;
	return { slot, multiple: isListStorage(slot, nodeMap), required: isRequired(slot), nonEmpty: isNonEmpty(slot) };
}

export interface KindEnumTextEntry {
	readonly text: string;
	readonly discriminant: string;
	readonly keyword: boolean;
	readonly layout?: true;
}

function isKeywordKindIn(nodeMap: NodeMap, kind: string | undefined): boolean {
	const node = kind === undefined ? undefined : nodeMap.nodes.get(kind);
	return node !== undefined && storageNodeOf(node).modelType === 'keyword';
}

export function fixedTextEntryOf(
	value: NodeOrTerminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): KindEnumTextEntry | undefined {
	if (isNodeRef(value)) {
		const resolved = nodeMap.nodes.get(storageKindOfRef(value.node));
		const resolvedStorage = storageNodeOf(resolved);
		if (resolvedStorage === undefined || !isFixedTextLeaf(resolvedStorage)) return undefined;
		const text = resolvedStorage.text;
		const { kindName, kindId } = keywordRefWireIdentity(value, resolvedStorage);
		const discriminant =
			(kindId !== undefined ? kindDiscriminantExprForId(kindId, kindEntries) : undefined) ??
			(kindName !== undefined && hasCatalogEntry(kindEntries, kindName)
				? kindDiscriminantExpr(kindName, nodeMap, kindEntries)
				: findKindEntryForLiteral(kindEntries, text) !== undefined
					? kindDiscriminantExprForLiteral(text, kindEntries)
					: undefined);
		return discriminant === undefined
			? undefined
			: { text, discriminant, keyword: resolvedStorage.modelType === 'keyword', ...(isLayoutArm(nodeMap, kindName, kindId) ? { layout: true as const } : {}) };
	}
	if (!isTerminalValue(value)) return undefined;
	const discriminant =
		(value.resolvedKindId !== undefined ? kindDiscriminantExprForId(value.resolvedKindId, kindEntries) : undefined) ??
		(findKindEntryForLiteral(kindEntries, value.value) !== undefined
			? kindDiscriminantExprForLiteral(value.value, kindEntries)
			: undefined);
	return discriminant === undefined
		? undefined
		: {
				text: value.value,
				discriminant,
				keyword: isKeywordKindIn(nodeMap, findKindEntryForLiteral(kindEntries, value.value)?.kind),
				...(isLayoutArm(nodeMap, value.resolvedKind, value.resolvedKindId) ? { layout: true as const } : {})
			};
}

export function kindEnumTextEntries(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): KindEnumTextEntry[] {
	const storageInfo = resolveFieldStorageInfo(f, nodeMap);
	if (storageInfo.kind !== 'kindEnum' && storageInfo.kind !== 'mixedEnum') return [];
	const byText: KindEnumTextEntry[] = [];
	for (const value of f.values) {
		const fixed = fixedTextEntryOf(value, nodeMap, kindEntries);
		if (fixed !== undefined) {
			byText.push(fixed);
			continue;
		}
		if (!isNodeRef(value)) continue;
		const resolvedNode = nodeMap.nodes.get(storageKindOfRef(value.node));
		const resolved = resolvedNode === undefined ? undefined : storageNodeOf(resolvedNode);
		if (!resolved || resolved.modelType !== 'enum') continue;
		for (const text of resolved.values) {
			const rec = resolved.resolvedByText.get(text);
			const discriminant =
				rec !== undefined
					? (kindDiscriminantExprForId(rec.id, kindEntries) ?? kindDiscriminantExpr(rec.kind, nodeMap, kindEntries))
					: findKindEntryForLiteral(kindEntries, text) !== undefined
						? kindDiscriminantExprForLiteral(text, kindEntries)
						: hasCatalogEntry(kindEntries, resolved.kind)
							? kindDiscriminantExpr(resolved.kind, nodeMap, kindEntries)
							: `kindIdFromName(${JSON.stringify(resolved.kind)})`;
			const keywordKind = rec !== undefined ? rec.kind : findKindEntryForLiteral(kindEntries, text)?.kind;
			byText.push({
				text,
				discriminant,
				keyword: isKeywordKindIn(nodeMap, keywordKind),
				...(keywordKind !== undefined && isLayoutArm(nodeMap, keywordKind, rec?.id) ? { layout: true as const } : {})
			});
		}
	}
	return byText;
}

export function kindEnumSpelledEntries(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): KindEnumTextEntry[] {
	return kindEnumTextEntries(f, nodeMap, kindEntries).filter((entry) => !entry.layout);
}

export function emptyDefaultOf(
	field: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	factoryNs = '',
	args = ''
): string | null {
	if (!isRequired(field) || !slotFilledWhenOmitted(field, nodeMap)) return null;
	const sole = field.values[0]!;
	const fixed = fixedTextEntryOf(sole, nodeMap, kindEntries);
	if (fixed !== undefined) return `${fixed.discriminant} as const`;
	if (!isNodeRef(sole) || sole.storageKindId === undefined) return null;
	const target = nodeMap.nodeByKindId.get(sole.storageKindId);
	return target?.rawFactoryName === undefined || isFixedTextLeaf(target) ? null : `${factoryNs}${target.rawFactoryName}(${args})`;
}

export function assertOmittedSlotsFilled(
	node: { readonly kind: string; readonly configSlots: readonly AssembledNonterminal[] },
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): void {
	for (const slot of node.configSlots) {
		if (isRequired(slot) && slotFilledWhenOmitted(slot, nodeMap) && emptyDefaultOf(slot, nodeMap, kindEntries) === null) {
			throw emitShapeFailure({ code: 'required-slot-without-empty-default', message: `${node.kind}: its builder may omit the required slot ${slot.name}, which has no empty default` });
		}
	}
}

export function registeredSlots(node: {
	readonly slots: readonly AssembledNonterminal[];
	readonly configSlots?: readonly AssembledNonterminal[];
}): readonly AssembledNonterminal[] {
	if (node.configSlots === undefined) return node.slots.filter((slot) => slot.registeredOption !== undefined);
	const config = new Set(node.configSlots);
	return node.slots.filter((slot) => !config.has(slot));
}

export function optionKeysOf(node: {
	readonly slots: readonly AssembledNonterminal[];
	readonly configSlots?: readonly AssembledNonterminal[];
}): readonly string[] {
	return registeredSlots(node).map((slot) => slot.propertyName);
}

export function blankArmImports(nodeMap: NodeMap): readonly string[] {
	return [...nodeMap.nodes.values()].some((node) => storageNodeOf(node).slots.some(hasBlankArm)) ? ['blankArmRead', 'blankArmStored'] : [];
}

export function blankFromInput(blank: boolean, expr: string): string {
	return blank ? `blankArmStored(${expr})` : expr;
}

export function blankForRead(blank: boolean, expr: string): string {
	return blank ? `blankArmRead(${expr})` : expr;
}

export function spelledReadImports(nodeMap: NodeMap): readonly string[] {
	return [...nodeMap.nodes.values()].some((node) => storageNodeOf(node).slots.some((slot) => spelledReadOf(slot) !== undefined)) ? ['spelledMember'] : [];
}

export function spelledReadExpr(slot: AssembledNonterminal, expr: string): string {
	const spelled = spelledReadOf(slot);
	return spelled === undefined ? expr : `spelledMember(${expr}, ${JSON.stringify(spelled.spellings)})`;
}

export function spelledReadType(slot: AssembledNonterminal): string | undefined {
	return spelledReadOf(slot)
		?.members.map((member) => JSON.stringify(member))
		.join(' | ');
}

export interface LeadingOptions {
	readonly type: string;
	readonly keys: readonly string[];
}

export function leadingOptionsOf(node: AssembledNode, nodeMap: NodeMap): LeadingOptions | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound) || classifyFactoryShape(node, nodeMap) !== 'spread') return undefined;
	const registered = registeredSlots(nodeStorage);
	return registered.length === 0
		? undefined
		: { type: `T.${node.typeName}.Options`, keys: registered.map((slot) => slot.propertyName) };
}

export function isListStorage(f: AssembledNonterminal, nodeMap: NodeMap): boolean {
	return isMultiple(f) && !resolveFieldStorageInfo(f, nodeMap).collapsesMultiplicity;
}

export function classifyFactoryShape(
	node: AssembledNode,
	nodeMap: NodeMap,
	options?: { includeTokenText?: boolean }
): ClassifiedFactoryShape | null {
	const nodeStorage = storageNodeOf(node);
	if (suppliesNoContent(node)) return nodeStorage instanceof AbstractAssembledCompound ? 'nullary' : 'constant';
	if (nodeStorage instanceof AssembledPattern || nodeStorage instanceof AssembledEnum || isWordOrBuilderTextLeaf(node)) return 'text';
	if (isBuilderlessPunctuationLeaf(node)) return options?.includeTokenText ? 'text' : null;
	if (nodeStorage instanceof AssembledList) return 'elements';
	if (nodeStorage instanceof AbstractAssembledCompound) {
		const slot = nodeStorage.soleSlot;
		if (slot !== undefined) {
			if (isListStorage(slot, nodeMap)) return 'spread';
			if (!resolveDirectFactorySlot(node, nodeMap)) return 'config';
			return forwardedTargetKind(node, nodeMap) !== null ? 'forwarded' : 'direct';
		}
		return 'config';
	}
	return null;
}

export interface ParserSymbolDispatchContext {
	kindEntries: readonly KindEnumEntry[];
	inlineKinds?: readonly string[];
	synthesizedKinds?: ReadonlySet<string>;
}

export type ParserSymbolEmission = 'emit' | 'skip-inline-kind' | 'skip-synthesized-kind' | 'skip-missing-parser-symbol';

export function classifyParserSymbolEmission(kind: string, context: ParserSymbolDispatchContext): ParserSymbolEmission {
	const { kindEntries, inlineKinds, synthesizedKinds } = context;
	if (hasCatalogEntry(kindEntries, kind)) return 'emit';
	if (inlineKinds?.includes(kind)) return 'skip-inline-kind';
	if (synthesizedKinds?.has(kind)) return 'skip-synthesized-kind';
	return 'skip-missing-parser-symbol';
}

export function reportSkippedParserSymbol(
	kind: string,
	emitter: 'factory' | 'wrap',
	emission: Exclude<ParserSymbolEmission, 'emit'>
): void {
	if (emission !== 'skip-inline-kind') return;
	console.log(
		`[codegen] '${kind}' is in inline: array — no parser symbol expected. ` +
			`Skipping ${emitter} emission. ` +
			`Future: map to decomposition.`
	);
}

function isHiddenStructuralFactoryKind(kind: string, node: AssembledNode): boolean {
	return node.surfaceHidden && (!(storageNodeOf(node) instanceof AssembledPunctuation) || isBuilderTextLeaf(node));
}

export interface FactoryDispatchContext extends ParserSymbolDispatchContext {
	nodeMap: NodeMap;
}

export type FactoryEmission =
	| 'emit'
	| Exclude<ParserSymbolEmission, 'emit'>
	| 'skip-non-surface-kind'
	| 'skip-nameless-copy'
	| 'skip-hidden-keyword-literal'
	| 'skip-no-factory-name';

export function enumMemberDiscriminant(node: AssembledEnum, kindEntries: readonly KindEnumEntry[]): string {
	const members: string[] = [];
	for (const value of node.values) {
		const rec = node.resolvedByText.get(value);
		const entry = rec !== undefined ? findKindEntry(kindEntries, rec.kind) : findKindEntry(kindEntries, value);
		if (entry) {
			members.push(kindIdRef(entry));
		}
	}
	if (members.length === 0) return 'number';
	return members.join(' | ');
}

export function expandToConcreteParseKinds(names: readonly string[], nodeMap: NodeMap): string[] {
	const expanded = new Set<string>();
	for (const name of names) {
		const node = nodeMap.nodes.get(name);
		const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype)) {
			expanded.add(name);
			continue;
		}
		for (const v of nodeStorage.transitiveParseKinds ?? []) {
			const parseName = v.parseKind?.name;
			if (parseName !== undefined) expanded.add(parseName);
		}
	}
	return [...expanded];
}

export interface WireRoutes {
	readonly fields: readonly string[];
	readonly kinds: readonly string[];
}

export function classifyFactoryEmission(
	kind: string,
	node: AssembledNode,
	context: FactoryDispatchContext
): FactoryEmission {
	if (!node.userFacing && !isHiddenStructuralFactoryKind(kind, node)) return 'skip-non-surface-kind';
	if (isNamelessCopy(node)) return 'skip-nameless-copy';
	if (isHiddenPresenceMarker(node)) return 'skip-hidden-keyword-literal';
	const parserSymbolEmission = classifyParserSymbolEmission(kind, context);
	if (parserSymbolEmission !== 'emit') return parserSymbolEmission;
	return node.rawFactoryName ? 'emit' : 'skip-no-factory-name';
}

export function emitsPlainBuiltAlias(kind: string, node: AssembledNode, context: FactoryDispatchContext): boolean {
	if (classifyFactoryEmission(kind, node, context) !== 'emit') return false;
	return storageNodeOf(node) instanceof AbstractAssembledCompound || storageNodeOf(node) instanceof AssembledList;
}

export function emitsBuildArgsAlias(kind: string, node: AssembledNode, context: FactoryDispatchContext): boolean {
	if (classifyFactoryEmission(kind, node, context) !== 'emit') return false;
	if (isBuilderlessPunctuationLeaf(node) || storageNodeOf(node) instanceof AssembledSupertype) return false;
	return true;
}

export interface FromDispatchContext {
	nodeMap: NodeMap;
	kindEntries: readonly KindEnumEntry[];
}

export type FromEmission =
	| 'emit'
	| Exclude<ParserSymbolEmission, 'emit'>
	| 'skip-hidden-kind'
	| 'skip-delimiter-token'
	| 'skip-no-raw-factory'
	| 'skip-no-from-surface';

export function classifyFromEmission(kind: string, node: AssembledNode, context: FromDispatchContext): FromEmission {
	if (node.surfaceHidden && !node.userFacing) return 'skip-hidden-kind';
	if (isDelimiterToken(node)) return 'skip-delimiter-token';
	if (classifyFactoryEmission(kind, node, context) !== 'emit') return 'skip-no-raw-factory';
	const parserSymbolEmission = classifyParserSymbolEmission(kind, { kindEntries: context.kindEntries });
	if (parserSymbolEmission !== 'emit') return parserSymbolEmission;
	return node.rawFactoryName && node.fromFunctionName ? 'emit' : 'skip-no-from-surface';
}

export function emitsFieldResolvers(
	kind: string,
	node: AssembledNode,
	context: FromDispatchContext
): node is Extract<AssembledNode, { modelType: 'branch' | 'lexedPattern' }> {
	if (classifyFromEmission(kind, node, context) !== 'emit') return false;
	if (!isAuthoredCompound(node)) return false;
	return classifyChildFactorySurface(node, context.nodeMap) !== 'spread';
}

export function fieldResolverName(parentTypeName: string, field: AssembledNonterminal): string {
	return `resolve${parentTypeName}_${field.propertyName}`;
}

export function needsNonEmptyHoist(field: AssembledNonterminal, nodeMap: NodeMap): boolean {
	return isNonEmpty(field) && isMultiple(field) && keywordPresenceKind(field, nodeMap) === null;
}

export function isWrapChildrenKind(
	kind: string,
	node: AssembledNode,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): boolean {
	const nodeStorage = storageNodeOf(node);
	const compound = nodeStorage instanceof AbstractAssembledCompound;
	if (!compound && !(nodeStorage instanceof AssembledList)) return false;
	if (!node.rawFactoryName) return false;
	if (node.surfaceHidden && !node.userFacing) return false;
	if (!hasCatalogEntry(kindEntries, kind)) return false;
	return nodeStorage instanceof AssembledList || classifyChildFactorySurface(node, nodeMap) !== null;
}

export type WrapEmission = 'emit' | Exclude<ParserSymbolEmission, 'emit'>;

export function classifyWrapEmission(
	kind: string,
	_node: AssembledNode,
	context: ParserSymbolDispatchContext
): WrapEmission {
	const parserSymbolEmission = classifyParserSymbolEmission(kind, context);
	if (parserSymbolEmission !== 'emit') return parserSymbolEmission;
	return 'emit';
}

export type TemplateEmission = 'emit' | 'skip-non-user-facing' | 'skip-leaf-model-type';

export function classifyTemplateEmission(node: AssembledNode): TemplateEmission {
	if (!node.userFacing) return 'skip-non-user-facing';
	if (storageNodeOf(node) instanceof AssembledLeaf || storageNodeOf(node) instanceof AssembledSupertype) {
		return 'skip-leaf-model-type';
	}
	return 'emit';
}

export function escForSource(s: string): string {
	return s
		.replace(/\\/g, '\\\\')
		.replace(/'/g, "\\'")
		.replace(/\n/g, '\\n')
		.replace(/\r/g, '\\r')
		.replace(/\t/g, '\\t');
}

export const DELIMITER_IMPORT = "import { Delimiter } from '@sittir/common/utils';";

const NAMED_IMPORT = /^(import (?:type )?)\{ (.*) \}( from .*)$/;
const NAMESPACE_IMPORT = /^import \* as (\w+) from /;

export function importLocalName(specifier: string): string {
	return specifier.split(' as ').at(-1)!;
}

export function isDeclaredSupertype(node: StorageNode | undefined): node is AssembledSupertype;
export function isDeclaredSupertype(node: AssembledNode | undefined): node is AssembledSupertype | AssembledAlias<AssembledSupertype>;
export function isDeclaredSupertype(node: AssembledNode | undefined): boolean {
	if (node === undefined) return false;
	const nodeStorage = storageNodeOf(node);
	return nodeStorage instanceof AssembledSupertype && nodeStorage.declared;
}

export function isAuthoredSupertype(node: StorageNode | undefined): node is AssembledSupertype;
export function isAuthoredSupertype(node: AssembledNode | undefined): node is AssembledSupertype | AssembledAlias<AssembledSupertype>;
export function isAuthoredSupertype(node: AssembledNode | undefined): boolean {
	return isDeclaredSupertype(node) && node.splitFrom === undefined;
}

export function isSupertypeCopy(node: AssembledNode | undefined): boolean {
	return isDeclaredSupertype(node) && node.splitFrom !== undefined;
}

export function isNamelessCopy(node: AssembledNode | undefined): boolean {
	return isSupertypeCopy(node) || (node !== undefined && node.splitFrom !== undefined && kindIdText(node) !== undefined);
}

export interface SupertypeCopyNarrowing {
	readonly source: string;
	readonly excluding: readonly string[];
	readonly including: readonly string[];
}

const supertypeCopyNarrowings = new WeakMap<NodeMap, Map<string, SupertypeCopyNarrowing | undefined>>();

function subtypeNodesOf(node: AssembledNode, nodeMap: NodeMap): AssembledNode[] {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledSupertype)) return [];
	return nodeStorage.subtypeNames.flatMap((name) => {
		const subtype = nodeMap.nodes.get(name) ?? nodeMap.nodes.get(`_${name}`);
		return subtype === undefined ? [] : [subtype];
	});
}

function leafKindsOf(node: AssembledNode, nodeMap: NodeMap, seen: Set<string> = new Set()): Set<string> {
	if (seen.has(node.kind)) return new Set();
	seen.add(node.kind);
	if (!(storageNodeOf(node) instanceof AssembledSupertype)) return new Set([node.kind]);
	return new Set(subtypeNodesOf(node, nodeMap).flatMap((subtype) => [...leafKindsOf(subtype, nodeMap, seen)]));
}

function namedCoverOf(kinds: ReadonlySet<string>, root: AssembledNode, nodeMap: NodeMap): string[] {
	const cover = new Set<string>();
	const visit = (node: AssembledNode): void => {
		const leaves = [...leafKindsOf(node, nodeMap)];
		const inside = leaves.filter((kind) => kinds.has(kind));
		if (inside.length === 0) return;
		const nameable = !isSupertypeCopy(node) && (!(storageNodeOf(node) instanceof AssembledSupertype) || isDeclaredSupertype(node));
		if (nameable && inside.length === leaves.length) cover.add(node.kind);
		else for (const subtype of subtypeNodesOf(node, nodeMap)) visit(subtype);
	};
	for (const subtype of subtypeNodesOf(root, nodeMap)) visit(subtype);
	return [...cover].sort();
}

function narrowingOf(kind: string, nodeMap: NodeMap): SupertypeCopyNarrowing | undefined {
	const copy = nodeMap.nodes.get(kind);
	if (copy === undefined || !isSupertypeCopy(copy)) return undefined;
	let source = nodeMap.nodes.get(copy.splitFrom!);
	while (source !== undefined && isSupertypeCopy(source)) source = nodeMap.nodes.get(source.splitFrom!);
	if (source === undefined) return undefined;
	const own = leafKindsOf(copy, nodeMap);
	const whole = leafKindsOf(source, nodeMap);
	return {
		source: source.kind,
		excluding: namedCoverOf(new Set([...whole].filter((leaf) => !own.has(leaf))), source, nodeMap),
		including: namedCoverOf(new Set([...own].filter((leaf) => !whole.has(leaf))), copy, nodeMap)
	};
}

export function supertypeCopyNarrowing(kind: string, nodeMap: NodeMap): SupertypeCopyNarrowing | undefined {
	const known = supertypeCopyNarrowings.get(nodeMap) ?? new Map<string, SupertypeCopyNarrowing | undefined>();
	supertypeCopyNarrowings.set(nodeMap, known);
	if (!known.has(kind)) known.set(kind, narrowingOf(kind, nodeMap));
	return known.get(kind);
}

export function narrowedTypeText(kind: string, nodeMap: NodeMap, prefix: string): string | undefined {
	const narrowing = supertypeCopyNarrowing(kind, nodeMap);
	if (narrowing === undefined) return undefined;
	const named = (member: string): string => `${prefix}${nodeMap.nodes.get(member)!.typeName}`;
	const kept = narrowing.excluding.length === 0 ? named(narrowing.source) : `Exclude<${named(narrowing.source)}, ${narrowing.excluding.map(named).join(' | ')}>`;
	const members = [kept, ...narrowing.including.map(named)];
	return members.length === 1 ? kept : `(${members.join(' | ')})`;
}

export function subtypesThroughCopies(subtypeNames: readonly string[], nodeMap: NodeMap): string[] {
	return [
		...new Set(
			subtypeNames.flatMap((name) => {
				const node = nodeMap.nodes.get(name) ?? nodeMap.nodes.get(`_${name}`);
				const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
				return isSupertypeCopy(node) && nodeStorage instanceof AssembledSupertype ? subtypesThroughCopies(nodeStorage.subtypeNames, nodeMap) : [name];
			})
		)
	];
}

export function nodeTypeText(kind: string, typeName: string, nodeMap: NodeMap, prefix: string): string {
	return narrowedTypeText(kind, nodeMap, prefix) ?? (isValidIdent(typeName) ? `${prefix}${typeName}` : JSON.stringify(kind));
}

export function pruneUnusedImports(lines: readonly string[], names: readonly string[]): string[] {
	const body = lines.filter((l) => !l.startsWith('import ')).join('\n');
	const unused = new Set(names.filter((name) => !new RegExp(`\\b${name}\\b`).test(body)));
	if (unused.size === 0) return [...lines];
	return lines.flatMap((l) => {
		const namespace = NAMESPACE_IMPORT.exec(l);
		if (namespace) return unused.has(namespace[1]!) ? [] : [l];
		const m = NAMED_IMPORT.exec(l);
		if (!m) return [l];
		const specifiers = m[2]!.split(', ');
		const kept = specifiers.filter((s) => !unused.has(importLocalName(s)));
		if (kept.length === specifiers.length) return [l];
		return kept.length === 0 ? [] : [`${m[1]}{ ${kept.join(', ')} }${m[3]}`];
	});
}

export function expandAndDedupeContentTypes(
	contentTypes: readonly string[],
	nodeMap: NodeMap,
	idByKind?: ReadonlyMap<string, number>
): string[] {
	const seen = new Set<string>();
	const expanded: string[] = [];
	const visit = (kind: string): void => {
		const node = nodeMap.nodes.get(kind);
		const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
		if (nodeStorage instanceof AssembledSupertype) {
			for (const subtype of nodeStorage.subtypeNames) visit(subtype);
			return;
		}
		const id = idByKind?.get(kind);
		const key = id !== undefined ? `#${id}` : `n:${kind}`;
		if (seen.has(key)) return;
		seen.add(key);
		expanded.push(kind);
	};
	for (const t of contentTypes) visit(t);
	return expanded;
}

const IDENTIFIER_KEY = /^[A-Za-z_$][\w$]*$/;

export function isIdentifierKey(key: string): boolean {
	return IDENTIFIER_KEY.test(key);
}

export function quoteKey(key: string): string {
	return isIdentifierKey(key) ? key : JSON.stringify(key);
}

export interface LooseRefusal {
	readonly signed: boolean;
}

export function refuseUndeclared(typeParam: string, declared?: string, loose?: LooseRefusal): string {
	if (declared === undefined) return `RefuseUndeclared<${typeParam}>`;
	return `RefuseUndeclared<${typeParam}, ${declared}${loose?.signed ? ', true' : ''}>`;
}

export type SeatGeneric = 'Seat' | 'ConfigSeat' | 'OptionalConfigSeat';

export interface RefusingParams {
	readonly typeParams: string;
	readonly params: string;
	readonly optionsParam?: true;
	readonly valueForm?: true;
	readonly seat?: { readonly generic: SeatGeneric; readonly declared: string; readonly signed: boolean; readonly numeric?: string; readonly branch?: string };
}

export function plainParams(params: string): RefusingParams {
	return { typeParams: '', params };
}

export function refusingParam(
	label: string,
	type: string,
	shape: { readonly optional?: boolean; readonly rest?: boolean; readonly loose?: LooseRefusal; readonly numeric?: string } = {}
): RefusingParams {
	const typeParam = shape.rest ? 'A' : 'V';
	const refusal = refuseUndeclared(typeParam, shape.loose === undefined ? undefined : type, shape.loose);
	const generic: SeatGeneric = shape.rest ? 'Seat' : shape.optional ? 'OptionalConfigSeat' : 'ConfigSeat';
	return {
		typeParams: `<${shape.loose === undefined ? '' : 'const '}${typeParam} extends ${type}>`,
		params: shape.rest
			? `...${label}: ${typeParam} & ${refusal}`
			: shape.optional
				? `...${label}: [${label}?: ${typeParam}] & ${refusal}`
				: `${label}: ${typeParam} & ${refusal}`,
		...(shape.loose === undefined ? {} : { seat: { generic, declared: type, signed: shape.loose.signed, ...(shape.numeric === undefined ? {} : { numeric: shape.numeric }) } })
	};
}

const OPTIONAL_REFUSING = /^\.\.\.(\w+): \[(.*)\] & (RefuseUndeclared<\w+(?:, .+)?>)$/;
const REQUIRED_REFUSING = /^(\w+): (\w+) & (RefuseUndeclared<\w+(?:, [^,]+(?:, true)?)?>)((?:, .*)?)$/;

export function appendParam(params: string, param: string): string {
	return params === '' ? param : `${params}, ${param}`;
}

export function withTrailingParam(refusing: RefusingParams, trailing: string): RefusingParams {
	const optional = OPTIONAL_REFUSING.exec(refusing.params);
	return {
		typeParams: refusing.typeParams,
		params: optional === null ? appendParam(refusing.params, trailing) : `...${optional[1]}: [${optional[2]}, ${trailing}] & ${optional[3]}`,
		optionsParam: true
	};
}

function carriedFlagsOf(refusing: RefusingParams): { readonly optionsParam?: true; readonly valueForm?: true } {
	return {
		...(refusing.optionsParam === true ? { optionsParam: true as const } : {}),
		...(refusing.valueForm === true ? { valueForm: true as const } : {})
	};
}

export function optionalRefusing(refusing: RefusingParams): RefusingParams {
	const required = REQUIRED_REFUSING.exec(refusing.params);
	if (required === null) {
		const params = refusing.params.replace(/^(\w+): /, '$1?: ');
		return params === refusing.params ? refusing : { typeParams: refusing.typeParams, params, ...carriedFlagsOf(refusing) };
	}
	const params = `...${required[1]}: [${required[1]}?: ${required[2]}${required[4]}] & ${required[3]}`;
	return refusing.seat?.generic === 'ConfigSeat' && required[4] === ''
		? { typeParams: refusing.typeParams, params, seat: { ...refusing.seat, generic: 'OptionalConfigSeat' }, ...carriedFlagsOf(refusing) }
		: { typeParams: refusing.typeParams, params, ...carriedFlagsOf(refusing) };
}

type ParamSeat = NonNullable<RefusingParams['seat']>;

function seatRefusalArgs(seat: ParamSeat, padded: boolean): string {
	if (seat.numeric !== undefined) return `, ${seat.signed}, ${seat.numeric}`;
	if (padded) return `, ${seat.signed}, undefined, {}`;
	return seat.signed ? ', true' : '';
}

function seatOverloads(head: string, seat: ParamSeat, returnType: string): string[] {
	const input = (typeParam: string): string => `RefusingInput<${typeParam}, ${seat.declared}${seatRefusalArgs(seat, false)}>`;
	if (seat.generic === 'Seat') return [`${head}<const A extends ${seat.declared}>(...args: ${input('A')}): ${returnType};`];
	if (seat.generic === 'ConfigSeat') return [`${head}<const I extends ${seat.declared}>(input: ${input('I')}): ${returnType};`];
	return [`${head}<const I extends ${seat.declared} | undefined>(input: ${input('I')}): ${returnType};`, `${head}(input?: undefined): ${returnType};`];
}

export function declaredOverload(head: string, refusing: RefusingParams, returnType: string): string {
	return refusing.seat === undefined ? `${head}${refusing.typeParams}(${refusing.params}): ${returnType};` : seatOverloads(head, refusing.seat, returnType).join('\n');
}

export function functionTypeOf(refusing: RefusingParams, returnType: string, branch?: string): string {
	return refusing.seat === undefined
		? `${refusing.typeParams}(${refusing.params}) => ${returnType}`
		: `${refusing.seat.generic}<${refusing.seat.declared}, ${returnType}${seatRefusalArgs(refusing.seat, branch !== undefined)}${branch === undefined ? '' : `, ${branch}`}>`;
}

export function withEmptyOverload(
	ctx: InnerSideCtx,
	kind: string,
	head: string,
	lines: readonly string[],
	general?: string
): string[] {
	const empty = emptyForms(ctx).get(kind);
	if (empty === undefined) return [...lines];
	return [`${head}(): T.${empty.typeName};`, ...(general === undefined ? [] : [general]), ...lines];
}

export interface Implementation {
	readonly params: string;
	readonly returnType: string;
	readonly body: readonly string[];
}

export function seatFunction(ctx: InnerSideCtx, kind: string, name: string, seats: readonly RefusingParams[], implementation: Implementation): string {
	const head = `export function ${name}`;
	return [
		...withEmptyOverload(ctx, kind, head, [
			...seats.map((seat) => declaredOverload(head, seat, implementation.returnType)),
			`${head}(${implementation.params}): ${implementation.returnType} {`
		]),
		...implementation.body,
		'}'
	].join('\n');
}

export function seatDeclaration(ctx: InnerSideCtx, kind: string, name: string, type: string, expr: string): string {
	const empty = emptyForms(ctx).get(kind);
	return empty === undefined
		? `export const ${name}: ${type} = ${expr};`
		: `export const ${name}: EmptyForm<T.${empty.typeName}, ${type}> = withEmptyForm(${expr});`;
}

export function classifyKindsForResolver(
	expanded: string[],
	nodeMap: NodeMap
): { leafKinds: string[]; branchKinds: string[]; tokenKinds: string[] } {
	const leafKinds: string[] = [];
	const branchKinds: string[] = [];
	const tokenKinds: string[] = [];
	for (const t of expanded) {
		const n = nodeMap.nodes.get(t);
		if (!n) {
			branchKinds.push(t);
			continue;
		}
		const nStorage = storageNodeOf(n);
		if (nStorage instanceof AssembledPattern || nStorage instanceof AssembledEnum || isBuilderTextLeaf(n)) {
			leafKinds.push(t);
		} else if (isBuilderlessPunctuationLeaf(n)) {
			tokenKinds.push(t);
		} else {
			branchKinds.push(t);
		}
	}
	return { leafKinds, branchKinds, tokenKinds };
}

export function resolvesLooseInput(slot: AssembledNonterminal, nodeMap: NodeMap): boolean {
	if (slotLiteralValues(slot).length === 0) return true;
	const { leafKinds, branchKinds } = classifyKindsForResolver(
		expandAndDedupeContentTypes(slotKindNames(slot), nodeMap, storageKindIdByNameOf(slot)),
		nodeMap
	);
	return leafKinds.length + branchKinds.length > 0;
}

export function looseElementType(elementType: string, slot: AssembledNonterminal, nodeMap: NodeMap): string {
	const expanded = expandAndDedupeContentTypes(slotKindNames(slot), nodeMap, storageKindIdByNameOf(slot));
	const { leafKinds, branchKinds } = classifyKindsForResolver(expanded, nodeMap);
	const admitsText = leafKinds.length === 1 || leafKinds.some((kind) => !isAffixedLeaf(nodeMap.nodes.get(kind)));
	return admitsText && branchKinds.length === 0 ? `${elementType} | string` : elementType;
}

export function aliasEnvelopesOf(nodeMap: NodeMap): AssembledSupertypeEnvelope[] {
	return [...nodeMap.nodes.values()].filter((node) => node.modelType === 'supertypeEnvelope');
}

export function aliasEnvelopeIds(envelopes: readonly AssembledSupertypeEnvelope[]): number[] {
	return [...new Set(envelopes.map((node) => node.aliasTypeId))].sort((a, b) => a - b);
}

export interface TaggedLiteral {
	readonly text: string;
	readonly kindId?: number;
}

export function fieldTaggedLiterals(node: AssembledNode): ReadonlyMap<string, readonly TaggedLiteral[]> {
	const out = new Map<string, TaggedLiteral[]>();
	const walk = (rule: RenderRule, field: string | undefined): void => {
		const own = (rule as { fieldName?: string }).fieldName ?? field;
		switch (rule.type) {
			case STRING:
				if (own !== undefined && own !== (rule as { fieldName?: string }).fieldName) {
					const list = out.get(own) ?? [];
					const kindId = (rule as { aliasedToId?: number; resolvedKindId?: number }).aliasedToId ?? (rule as { resolvedKindId?: number }).resolvedKindId;
					if (!list.some((literal) => literal.text === rule.value && literal.kindId === kindId)) {
						list.push({ text: rule.value, ...(kindId === undefined ? {} : { kindId }) });
					}
					out.set(own, list);
				}
				return;
			case SEQ:
			case CHOICE:
				for (const member of rule.members) walk(member, own);
				return;
			default:
				return;
		}
	};
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AbstractAssembledCompound && !(nodeStorage instanceof AssembledLexedPattern)) walk(nodeStorage.renderRule, undefined);
	return out;
}

export function slotDropKindIds(slot: AssembledNonterminal, owner: AssembledNode | undefined, elided: boolean): number[] {
	const ids: number[] = [];
	const add = (text: string, kindId: number | undefined): void => {
		if (kindId === undefined) {
			throw new Error(`${owner?.kind ?? '(no owner)'}.${slot.name}'s separator ${JSON.stringify(text)} has no stamped kind id`);
		}
		if (!ids.includes(kindId)) ids.push(kindId);
	};
	for (const value of slot.values) {
		if (value.separator !== undefined && (!elided || value.optionalElement === true)) add(value.separator, value.separatorKindId);
	}
	const tagged = owner !== undefined && slot.fieldName !== undefined ? (fieldTaggedLiterals(owner).get(slot.fieldName) ?? []) : [];
	for (const literal of tagged) add(literal.text, literal.kindId);
	return ids;
}
