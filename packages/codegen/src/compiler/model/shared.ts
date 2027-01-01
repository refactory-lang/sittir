import { asciiJson } from '../../util/generated-source.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import type { SlotBearingCompound, StorageNode, AssembledAlias } from './node-map.ts';
import type { NodeMap } from '../types.ts';
import { storageNodeOf, isWordOrBuilderTextLeaf, isBuilderTextLeaf, suppliesNoContent, isBuilderlessPunctuationLeaf, isHiddenPresenceMarker, isDelimiterToken, AssembledSupertype, isNodeRef, storageKindOfRef, canonicalSeparatedListField } from './node-map.ts';
import { type FullFormAffix } from '@semmetree/model/node-model-members';
import type { AssembledNonterminal, NodeOrTerminal, AssembledNode } from './node-map.ts';
import { isNamelessCopy, AssembledKeyword, AssembledPunctuation, AssembledEnum, isTerminalValue, isPatternValue, isRequired, isMultiple, AbstractAssembledCompound, AssembledLexedPattern, AssembledPattern, AssembledList } from './node-map.ts';
import { slotKindNames } from './slot-kinds.ts';
import { keywordPresenceKind, resolveFieldStorageInfo } from './field-storage.ts';
import type { KindEnumEntry } from './kind-discriminant.ts';
import { hasCatalogEntry } from './kind-discriminant.ts';
import { isNonEmpty } from './node-map.ts';
import type { ClassifiedFactoryShape } from '@semmetree/model/node-model-members';

export function isSlotBearingCompound(node: StorageNode): node is SlotBearingCompound;

export function isSlotBearingCompound(node: AssembledNode): node is SlotBearingCompound | AssembledAlias<SlotBearingCompound>;

export function isSlotBearingCompound(node: AssembledNode): boolean {
	return storageNodeOf(node) instanceof AbstractAssembledCompound;
}

export function isTextLeaf(node: StorageNode): node is AssembledKeyword | AssembledPunctuation | AssembledPattern | AssembledEnum;

export function isTextLeaf(node: AssembledNode): node is AssembledKeyword | AssembledPunctuation | AssembledPattern | AssembledEnum | AssembledAlias<AssembledKeyword | AssembledPunctuation | AssembledPattern | AssembledEnum>;

export function isTextLeaf(node: AssembledNode): boolean {
	return isBuilderTextLeaf(node) || storageNodeOf(node) instanceof AssembledPattern || storageNodeOf(node) instanceof AssembledEnum;
}

export function slotLiteralValues(slot: { values: readonly NodeOrTerminal[] }): string[] {
	return slot.values.filter(isTerminalValue).map((v) => v.value);
}

export function soleSlotOf(node: AssembledNode): AssembledNonterminal | undefined {
	const nodeStorage = storageNodeOf(node);
	return isSlotBearingCompound(nodeStorage) ? nodeStorage.soleSlot : undefined;
}

export function resolveSingleFieldFactorySlot(
	node: AssembledNode,
	nodeMap: NodeMap,
	slot: AssembledNonterminal | undefined = soleSlotOf(node)
): AssembledNonterminal | undefined {
	if (node.surfaceHidden && !node.userFacing) return undefined;
	if (slot === undefined || isMultiple(slot)) return undefined;
	return keywordPresenceKind(slot, nodeMap) === null ? slot : undefined;
}

export function resolveDirectFactorySlot(node: AssembledNode, nodeMap: NodeMap): AssembledNonterminal | undefined {
	return resolveSingleFieldFactorySlot(node, nodeMap);
}

export function forwardedTargetKind(node: AssembledNode, nodeMap: NodeMap, slot: AssembledNonterminal | undefined = soleSlotOf(node)): string | null {
	if (node.modelType === 'supertypeEnvelope') return null;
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

export function lexedContentSlot(node: AssembledNode): AssembledNonterminal | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledLexedPattern) || isDelimiterToken(nodeStorage)) return undefined;
	const text = nodeStorage.slots.filter((slot) => slot.values.every(isPatternValue));
	return text.length === 1 && isRequired(text[0]!) ? text[0] : undefined;
}

export function bareTextSlot(node: AssembledNode): AssembledNonterminal | undefined {
	const content = lexedContentSlot(node);
	return content !== undefined && storageNodeOf(node).slots.every((slot) => slot === content || slot.registeredOption !== undefined || !isRequired(slot)) ? content : undefined;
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
	const literal = (text: string): string => asciiJson(text).slice(1, -1).replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
	return { slot, open, close, spelledType: `\`${literal(open)}\${string}${literal(close)}\`` };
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
		return configFactoryShape(node, nodeStorage.configSlots, nodeMap);
	}
	return null;
}

export type ConfigFactoryShape = Extract<ClassifiedFactoryShape, 'spread' | 'config' | 'forwarded' | 'direct'>;

export function configFactoryShape(node: AssembledNode, slots: readonly AssembledNonterminal[], nodeMap: NodeMap): ConfigFactoryShape {
	const [slot] = slots;
	if (slot === undefined || slots.length > 1) return 'config';
	if (isListStorage(slot, nodeMap)) return 'spread';
	if (resolveSingleFieldFactorySlot(node, nodeMap, slot) === undefined) return 'config';
	return forwardedTargetKind(node, nodeMap, slot) !== null ? 'forwarded' : 'direct';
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

export function isHiddenStructuralFactoryKind(node: AssembledNode): boolean {
	return node.surfaceHidden && node.foldedInto === undefined && (!(storageNodeOf(node) instanceof AssembledPunctuation) || isBuilderTextLeaf(node));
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

export function classifyFactoryEmission(
	kind: string,
	node: AssembledNode,
	context: FactoryDispatchContext
): FactoryEmission {
	if (!node.userFacing && !isHiddenStructuralFactoryKind(node)) return 'skip-non-surface-kind';
	if (isNamelessCopy(node)) return 'skip-nameless-copy';
	if (isHiddenPresenceMarker(node)) return 'skip-hidden-keyword-literal';
	const parserSymbolEmission = classifyParserSymbolEmission(kind, context);
	if (parserSymbolEmission !== 'emit') return parserSymbolEmission;
	return node.rawFactoryName ? 'emit' : 'skip-no-factory-name';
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

export function forwardsTargetArguments(node: AssembledNode, nodeMap: NodeMap): boolean {
	return forwardedTargetKind(node, nodeMap) !== null && registeredSlots(storageNodeOf(node)).length === 0;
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

export function registeredSlots(node: {
	readonly slots: readonly AssembledNonterminal[];
	readonly configSlots?: readonly AssembledNonterminal[];
}): readonly AssembledNonterminal[] {
	if (node.configSlots === undefined) return node.slots.filter((slot) => slot.registeredOption !== undefined);
	const config = new Set(node.configSlots);
	return node.slots.filter((slot) => !config.has(slot));
}

export function transparentWrapperContentSlot(kind: string, nodeMap: NodeMap): AssembledNonterminal | undefined {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined || !isSlotBearingCompound(node) || node.rawFactoryName === undefined) return undefined;
	if (storageNodeOf(node).slots.length < 2) return undefined;
	const required = storageNodeOf(node).slots.filter((f) => isRequired(f));
	if (required.length !== 1 || isMultiple(required[0]!)) return undefined;
	return required[0];
}

export function transparentContentKindNames(kinds: readonly string[], nodeMap: NodeMap): string[] {
	if (kinds.length !== 1) return [...kinds];
	const content = transparentWrapperContentSlot(kinds[0]!, nodeMap);
	return content === undefined ? [...kinds] : [...kinds, ...slotKindNames(content)];
}

export type FromBareInput = 'value' | 'elements';

export function bareValueSlot(node: AssembledNode, nodeMap: NodeMap): AssembledNonterminal | undefined {
	return resolveDirectFactorySlot(node, nodeMap) ?? bareTextSlot(node);
}

export function fromBareInput(node: AssembledNode, nodeMap: NodeMap): FromBareInput | null {
	if (storageNodeOf(node) instanceof AssembledList) return 'elements';
	const shape = classifyFactoryShape(node, nodeMap);
	if (shape === 'direct' || shape === 'forwarded') return 'value';
	return bareTextSlot(node) === undefined ? null : 'value';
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

export type ChildFactorySurface = 'direct' | 'spread';

export function classifyChildFactorySurface(node: AssembledNode, nodeMap: NodeMap): ChildFactorySurface | null {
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
