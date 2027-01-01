import { asciiJson } from '../util/generated-source.ts';
import { hasBlankArm } from '../compiler/model/site-preferences.ts';
import { canBeEmpty, needsMoreWhenHeld, wrapperChainFor } from '../compiler/model/wrapper-chain.ts';
import { constructorHolderOf, listSpreadTarget } from '../compiler/model/factories.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import type { TaggedLiteral, StorageNode } from '../compiler/model/node-map.ts';
import type { NodeMap } from '../compiler/types.ts';
import {
	AssembledSupertypeEnvelope,
	storageNodeOf,
	surfaceNodeOf,
	foldedKindOf,
	isFoldedCopy,
	isBuilderlessPunctuationLeaf,
	spelledReadOf,
	storageKindIdByNameOf
} from '../compiler/model/node-map.ts';
import type {
	AssembledNonterminal,
	NodeOrTerminal,
	AssembledNode,
	NodeValueStorage,
	TextValueStorage
} from '../compiler/model/node-map.ts';
import {
	isAuthoredCompound,
	isDeclaredSupertype,
	isSupertypeCopy,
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
	slotMinimum,
	slotMaximum,
	hasOptionalElements,
	deriveSlotCardinality,
	deriveChildrenCardinality,
	storageKindOfRef,
	storageKindOfValue,
	storageTargetOf,
	isSurfaceHiddenIn,
	AbstractAssembledCompound,
	AssembledLeaf,
	AssembledList,
	canonicalSeparatedListField,
	isFixedTextLeaf,
	slotFilledWhenOmitted,
	textStoragesOf
} from '../compiler/model/node-map.ts';
import { isValidIdent } from '../util/identifier-shape.ts';
import { expandAndDedupeContentTypes, slotKindNames } from '../compiler/model/slot-kinds.ts';
import {
	enumArmsOf,
	isLayoutArm,
	keywordPresenceKind,
	keywordRefWireIdentity,
	resolveFieldStorageInfo,
	valueStorageOf
} from '../compiler/model/field-storage.ts';
import { findOwnKindEntry } from '@sittir/model/symbol-table';
import type { DelimiterMode } from '@sittir/model/rule';

export { isAuthoredCompound, canonicalSeparatedListField };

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
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import type { NumericArguments } from './interior.ts';
import { notFollowing } from '../compiler/model/spelled-trivia.ts';
import type { SignatureInput, SignatureParameter, TypeParameter } from './inputs/types.ts';
import { printParameter, printSignatureLine, printTypeParameters } from './type-items.ts';
import { parenthesizeUnion, arrayType, genericType, intersectionType, literalType, objectType, parenthesizedType, predefinedType, printTypeExpression, qualifiedIdentifier, readonlyType, restType, stringUnionType, tupleParameter, tupleType, typeIdentifier, unionType, verbatimType } from './type-expression.ts';
import { kindIdType, kindIdRef, kindDiscriminantEntry, findKindEntryForLiteral, kindDiscriminantExpr, kindDiscriminantExprForId, kindDiscriminantExprForLiteral } from './kind-discriminant.ts';
import { findKindEntry, hasCatalogEntry } from '../compiler/model/kind-discriminant.ts';
import { emptyForms, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { classifyFactoryEmission, classifyFactoryShape, classifyFromEmission, classifyParserSymbolEmission, forwardedTargetKind, slotLiteralValues, type FactoryDispatchContext, type FromDispatchContext, type ParserSymbolDispatchContext, type ParserSymbolEmission } from '../compiler/model/shared.ts';
import { forwardsTargetArguments, registeredSlots } from '../compiler/model/shared.ts';
import { classifyKindsForResolver } from '../compiler/model/shared.ts';
import { bareTextTables, isAffixedLeaf, textRoutesAt } from '../compiler/model/bare-text.ts';
import { wordLeafKinds } from '../compiler/model/reserved-wordsets.ts';
import { arrayKindAt, bareContentSlot, bareNodeKindsOf, holdsList, opensAndCloses, placedSlotOf, slotResolverKinds, soleKindOf, wrapsChildren } from '../compiler/model/from.ts';
import { bareValueSlot, classifyChildFactorySurface, fromBareInput, isSlotBearingCompound, soleSlotFacts, transparentWrapperContentSlot } from '../compiler/model/shared.ts';

export { isRequired, isMultiple, isNonEmpty, slotMinimum, slotMaximum, hasOptionalElements, deriveSlotCardinality, deriveChildrenCardinality };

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

function slotKeywordBranchTexts(field: AssembledNonterminal, nodeMap: NodeMap): ReadonlySet<string> {
	const { branchKinds } = slotResolverKinds(field, nodeMap);
	return new Set(bareTextTables(nodeMap).keywordBranches.filter(({ kind }) => branchKinds.includes(kind)).map(({ text }) => text));
}

function slotKeywordTexts(field: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ReadonlySet<string> {
	return new Set(kindEnumSpelledEntries(field, nodeMap, kindEntries).filter((entry) => entry.keyword).map((entry) => entry.text));
}

export function shadowedMemberTexts(field: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly string[] {
	const { memberTexts, keywordTexts, sawNodeArm } = enumArmsOf(field, nodeMap);
	if (!sawNodeArm) return [];
	const branches = slotKeywordBranchTexts(field, nodeMap);
	const keywordRoutes = slotKeywordTexts(field, nodeMap, kindEntries);
	return memberTexts.filter((text) => !branches.has(text) && !keywordTexts.includes(text) && !keywordRoutes.has(text));
}

export function shadowedTextIdPairs(field: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly (readonly [string, number])[] {
	const shadowed = new Set(shadowedMemberTexts(field, nodeMap, kindEntries));
	return kindEnumTextIdPairs(field, nodeMap, kindEntries).filter(([text]) => shadowed.has(text));
}

function routedShadowTexts(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], seen: ReadonlySet<string>): readonly string[] {
	if (slot.bareRoutes.size === 0) return [];
	const claimed = slotKeywordTexts(slot, nodeMap, kindEntries);
	const shadowedBy = new Map<string, ReadonlySet<string>>();
	const out: string[] = [];
	for (const [text, via] of slot.bareRoutes) {
		if (claimed.has(text) || seen.has(via)) continue;
		let held = shadowedBy.get(via);
		if (held === undefined) {
			const node = nodeMap.nodes.get(via);
			const bare = node === undefined ? undefined : bareContentSlot(node, nodeMap);
			held = new Set(bare === undefined ? [] : [...shadowedMemberTexts(bare, nodeMap, kindEntries), ...routedShadowTexts(bare, nodeMap, kindEntries, new Set([...seen, via]))]);
			shadowedBy.set(via, held);
		}
		if (held.has(text)) out.push(text);
	}
	return out;
}

function forwardedShadowTexts(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], seen: ReadonlySet<string>): readonly string[] {
	const { leafKinds, branchKinds } = slotResolverKinds(slot, nodeMap);
	const via = branchKinds[0];
	if (leafKinds.length !== 0 || branchKinds.length !== 1 || via === undefined || seen.has(via)) return [];
	const node = nodeMap.nodes.get(via);
	if (node?.fromFunctionName === undefined) return [];
	const target = soleSlotFacts(node, nodeMap)?.slot ?? bareValueSlot(node, nodeMap);
	return target === undefined ? [] : shadowedTextsOf(via, target, nodeMap, kindEntries, new Set([...seen, via]));
}

type TextEnd = 'built' | 'reserved' | 'untaken';

function reservedTextEnds(slot: AssembledNonterminal, words: readonly string[], nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], seen: ReadonlySet<string>): ReadonlyMap<string, TextEnd> {
	const claimed = slotKeywordTexts(slot, nodeMap, kindEntries);
	const wordLeaves = wordLeafKinds(nodeMap);
	const routes = textRoutesAt(slot, words, { nodeMap, kindEntries });
	const ends = new Map<string, TextEnd>();
	const onward = new Map<string, string[]>();
	for (const text of words) {
		const route = routes.get(text);
		if (claimed.has(text)) ends.set(text, 'built');
		else if (route === undefined) ends.set(text, 'untaken');
		else if (route.via && !seen.has(route.kind)) onward.set(route.kind, [...(onward.get(route.kind) ?? []), text]);
		else ends.set(text, !route.via && wordLeaves.includes(route.kind) && slot.reservedWords?.includes(text) === true ? 'reserved' : 'built');
	}
	for (const [via, texts] of onward) {
		const content = bareContentSlot(nodeMap.nodes.get(via)!, nodeMap) ?? placedSlotOf(via, nodeMap);
		const held = content === undefined ? undefined : reservedTextEnds(content, texts, nodeMap, kindEntries, new Set([...seen, via]));
		for (const text of texts) ends.set(text, held?.get(text) ?? 'built');
	}
	return ends;
}

function reservedTextsOf(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly string[] {
	const words = [...new Set(Object.values(nodeMap.reservedWordsets).flat())];
	if (words.length === 0) return [];
	const ends = reservedTextEnds(slot, words, nodeMap, kindEntries, new Set());
	return [...ends.values()].includes('reserved') ? words.filter((text) => ends.get(text) !== 'built') : [];
}

function shadowedTextsOf(holder: string, field: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], seen: ReadonlySet<string>): readonly string[] {
	const chain = wrapperChainFor(nodeMap, holder, field.name);
	const slot = chain === undefined ? field : chain.slots[chain.slots.length - 1]!;
	const claimed = slotKeywordTexts(slot, nodeMap, kindEntries);
	return [...new Set([...shadowedMemberTexts(slot, nodeMap, kindEntries), ...routedShadowTexts(slot, nodeMap, kindEntries, new Set()), ...forwardedShadowTexts(slot, nodeMap, kindEntries, seen).filter((text) => !claimed.has(text)), ...reservedTextsOf(slot, nodeMap, kindEntries)])];
}

export function shadowedSlotTexts(holder: string, field: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly string[] {
	return shadowedTextsOf(holder, field, nodeMap, kindEntries, new Set());
}

export function shadowedWordsAt(holder: { readonly kind: string; readonly typeName: string }, slot: AssembledNonterminal | undefined, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], withRefused: boolean): TypeExpression | undefined {
	if (slot === undefined || shadowedSlotTexts(holder.kind, slot, nodeMap, kindEntries).length === 0) return undefined;
	const wordsAt = (name: string): TypeExpression => genericType(name, qualifiedIdentifier('T', holder.typeName), literalType(slot.propertyName));
	const shadowed = wordsAt('ShadowedTextsAt');
	return withRefused ? unionType([wordsAt('RefusedWordsAt'), shadowed]) : shadowed;
}

function startingWith(texts: readonly string[], starts: readonly string[]): TypeExpression {
	return unionType([...texts.map((text) => literalType(text)), genericType('StartingWith', stringUnionType(starts))]);
}

export function refusedStartsOf(node: AssembledNode): { readonly content: TypeExpression; readonly input: TypeExpression } | undefined {
	const nodeStorage = storageNodeOf(node);
	const form = nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.fullForm : undefined;
	const starts = form?.open.followedBy === undefined ? undefined : notFollowing(form.open.followedBy);
	if (form === undefined || starts === undefined) return undefined;
	const [open] = form.open.texts as [string];
	const bare = starts.filter((start) => !start.startsWith(open) && !open.startsWith(start));
	const input = form.close.texts[0] === '' ? startingWith(['', open], [...bare, ...starts.map((start) => `${open}${start}`)]) : startingWith([''], bare);
	return { content: startingWith([''], starts), input };
}

export function coercerShadow(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], withRefused: boolean): TypeExpression | undefined {
	const starts = refusedStartsOf(node);
	const shadow = shadowedInputOf(node, nodeMap, kindEntries, withRefused);
	if (starts === undefined) return shadow;
	return unionType([...(shadow === undefined ? [] : [shadow]), genericType('ShadowsTexts', starts.input)]);
}

function shadowedInputOf(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], withRefused: boolean): TypeExpression | undefined {
	const storage = storageNodeOf(node);
	if (storage instanceof AssembledList) return storage.slots.length === 1 ? shadowedWordsAt(node, storage.slots[0], nodeMap, kindEntries, false) : undefined;
	const bare = fromBareInput(node, nodeMap) === 'value' ? bareValueSlot(node, nodeMap) : undefined;
	const own = shadowedWordsAt(node, bare, nodeMap, kindEntries, withRefused) ?? shadowedWordsAt(node, soleSlotFacts(node, nodeMap)?.slot, nodeMap, kindEntries, false);
	if (own !== undefined || bare === undefined) return own;
	const spread = isAuthoredCompound(node) ? listSpreadTarget(node, nodeMap, kindEntries) : null;
	const target = spread === null ? undefined : nodeMap.nodes.get(spread);
	return target === undefined ? undefined : coercerShadow(target, nodeMap, kindEntries, false);
}

export function listOptionsParam(optionsType: string): string {
	return `ListOptions<${optionsType}>`;
}

export function arrayTypeExpression(minimum: 0 | 1 | 2, element: TypeExpression, form: 'readonly' | 'mutable'): TypeExpression {
	if (minimum === 2) return genericType('TwoOrMoreArray', element);
	if (minimum === 1) return genericType('NonEmptyArray', element);
	return form === 'readonly' ? readonlyType(arrayType(element)) : arrayType(element);
}

export const arrayTypeOf = (minimum: 0 | 1 | 2, element: string, form: 'readonly' | 'mutable'): string => printTypeExpression(arrayTypeExpression(minimum, verbatimType(element), form));

export function finalSeatOf(slot: AssembledNonterminal): { readonly rest: AssembledNonterminal; readonly last: AssembledNonterminal } | undefined {
	const last = slot.values.filter((v) => v.final === true);
	if (last.length === 0) return undefined;
	return { rest: slot.with({ values: slot.values.filter((v) => v.final !== true) }), last: slot.with({ values: last }) };
}

function lastTakesRest({ rest, last }: NonNullable<ReturnType<typeof finalSeatOf>>): boolean {
	const taken = new Set(last.values.map((value) => storageKindOfValue(value)));
	return rest.values.every((value) => taken.has(storageKindOfValue(value)));
}

export const LIST_ROW_TYPES = ['ListItems', 'ListOptions', 'NonEmptyArgs', 'TwoOrMoreArgs'] as const;

export function itemsTypeOf(minimum: 0 | 1 | 2, element: string): string {
	if (minimum === 2) return `TwoOrMoreArgs<${element}>`;
	return minimum === 1 ? `NonEmptyArgs<${element}>` : `${parenthesizeUnion(element)}[]`;
}

export function slotItemsTypeOf(slot: AssembledNonterminal, element: (slot: AssembledNonterminal) => string): string {
	return finalSeatOf(slot) === undefined && slotMaximum(slot) === undefined ? itemsTypeOf(slotMinimum(slot), element(slot)) : slotListTypeOf(slot, element, 'mutable');
}

export function slotListType(slot: AssembledNonterminal, element: (slot: AssembledNonterminal) => TypeExpression, form: 'readonly' | 'mutable', armRequired: boolean = false): TypeExpression {
	const seat = finalSeatOf(slot);
	const minimum = armRequired ? (Math.max(1, slotMinimum(slot)) as 1 | 2) : slotMinimum(slot);
	const tuple = (items: readonly TypeExpression[]): TypeExpression => (form === 'readonly' ? readonlyType(tupleType(items)) : tupleType(items));
	if (seat !== undefined) {
		const [each, rest] = [element(seat.rest), restType(arrayType(element(seat.rest)))];
		const ended = tuple([rest, element(seat.last)]);
		return lastTakesRest(seat) ? unionType([form === 'readonly' ? arrayTypeExpression(1, each, form) : tuple([each, rest]), ended]) : ended;
	}
	if (slotMaximum(slot) !== 1) return arrayTypeExpression(minimum, element(slot), form);
	return minimum === 0 ? unionType([tuple([element(slot)]), tuple([])]) : tuple([element(slot)]);
}

export function possiblyEmptyListTypes(slot: AssembledNonterminal, element: (slot: AssembledNonterminal) => TypeExpression, form: 'readonly' | 'mutable' = 'readonly'): readonly TypeExpression[] {
	const formed = (list: TypeExpression): TypeExpression => (form === 'readonly' ? readonlyType(list) : list);
	const seat = finalSeatOf(slot);
	if (seat === undefined) return [formed(arrayType(element(slot)))];
	const empty = lastTakesRest(seat) ? arrayType(element(seat.rest)) : tupleType([]);
	return [slotListType(slot, element, form), formed(empty)];
}

export interface OpenItems {
	readonly items: string;
	readonly array: string;
}

export const openItemsOver = (slot: AssembledNonterminal, element: (slot: AssembledNonterminal) => string): OpenItems => {
	const items = printTypeExpression(unionType(possiblyEmptyListTypes(slot, (own) => verbatimType(element(own)), 'mutable')));
	return { items, array: finalSeatOf(slot) === undefined ? `ListItems<${items}>` : `Readonly<${items}>` };
};

export const slotListTypeOf = (slot: AssembledNonterminal, element: (slot: AssembledNonterminal) => string, form: 'readonly' | 'mutable', armRequired: boolean = false): string =>
	printTypeExpression(slotListType(slot, (s) => verbatimType(element(s)), form, armRequired));

export function listRestParamType(items: string, options: string | undefined, optionsRequired = false, arrayItems = items, lone?: string): string {
	return listRows([`...elements: ${items}`, `elements: ListItems<${arrayItems}>`, ...(lone === undefined ? [] : [lone])], options, optionsRequired);
}

function listRows(forms: readonly string[], options: string | undefined, optionsRequired: boolean): string {
	return forms
		.flatMap((items) => {
			const withOptions = options === undefined ? [] : [`[options: ${listOptionsParam(options)}, ${items}]`];
			return options !== undefined && optionsRequired ? withOptions : [`[${items}]`, ...withOptions];
		})
		.join(' | ');
}

export function forwardedOptionsTarget(node: AssembledNode, nodeMap: NodeMap): AssembledNode | undefined {
	if (!forwardsTargetArguments(node, nodeMap)) return undefined;
	const target = nodeMap.nodes.get(forwardedTargetKind(node, nodeMap)!)!;
	if (registeredSlots(storageNodeOf(target)).length === 0) return undefined;
	const shape = classifyFactoryShape(target, nodeMap);
	return shape === 'spread' || shape === 'elements' ? undefined : target;
}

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

export function fromEmitsChildrenCoercer(node: AssembledNode, nodeMap: NodeMap): boolean {
	return classifyChildFactorySurface(node, nodeMap) === 'spread';
}

export function fromForwardsToChildFactory(node: AssembledNode, nodeMap: NodeMap): boolean {
	return classifyChildFactorySurface(node, nodeMap) !== null;
}

export function testConstructsWithChildren(node: AssembledNode, nodeMap: NodeMap): boolean {
	return classifyChildFactorySurface(node, nodeMap) !== null;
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

export const catalogRowOfId = (id: number | undefined, kindEntries: readonly KindEnumEntry[]): KindEnumEntry | undefined => (id === undefined ? undefined : kindEntries.find((entry) => entry.id === id));

export function fixedTextEntryOf(
	value: NodeOrTerminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): (KindEnumTextEntry & { readonly row: KindEnumEntry }) | undefined {
	if (isNodeRef(value)) {
		const resolved = nodeMap.nodes.get(storageKindOfRef(value.node));
		const resolvedStorage = storageNodeOf(resolved);
		if (resolvedStorage === undefined || !isFixedTextLeaf(resolvedStorage)) return undefined;
		const text = resolvedStorage.text;
		const { kindName, kindId } = keywordRefWireIdentity(value, resolvedStorage);
		const row =
			catalogRowOfId(kindId, kindEntries) ??
			(kindName !== undefined && hasCatalogEntry(kindEntries, kindName) ? kindDiscriminantEntry(kindName, kindEntries) : findKindEntryForLiteral(kindEntries, text));
		return row === undefined
			? undefined
			: { text, discriminant: kindIdRef(row), row, keyword: resolvedStorage.modelType === 'keyword', ...(isLayoutArm(nodeMap, kindName, kindId) ? { layout: true as const } : {}) };
	}
	if (!isTerminalValue(value)) return undefined;
	const row = catalogRowOfId(value.resolvedKindId, kindEntries) ?? findKindEntryForLiteral(kindEntries, value.value);
	return row === undefined
		? undefined
		: {
				text: value.value,
				discriminant: kindIdRef(row),
				row,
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
		byText.push(...enumTextEntries(nodeMap.nodes.get(storageKindOfRef(value.node)), nodeMap, kindEntries));
	}
	return byText;
}

export function isOneOf(name: string, texts: readonly string[]): string {
	return texts.length === 0 ? 'false' : texts.map((text) => `${name} === ${text}`).join(' || ');
}

export function oneOfTest(name: string, texts: readonly string[]): string {
	return `(${texts.length === 0 ? '' : name}) => ${isOneOf(name, texts)}`;
}

export function keyTest(keys: readonly string[]): string {
	return oneOfTest('key', keys.map((key) => asciiJson(key)));
}

function enumTextEntries(node: AssembledNode | undefined, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): KindEnumTextEntry[] {
	const resolved = node === undefined ? undefined : storageNodeOf(node);
	if (resolved?.modelType !== 'enum') return [];
	return resolved.values.map((text) => {
		const rec = resolved.resolvedByText.get(text);
		const discriminant =
			rec !== undefined
				? (kindDiscriminantExprForId(rec.id, kindEntries) ?? kindDiscriminantExpr(rec.kind, nodeMap, kindEntries))
				: findKindEntryForLiteral(kindEntries, text) !== undefined
					? kindDiscriminantExprForLiteral(text, kindEntries)
					: hasCatalogEntry(kindEntries, resolved.kind)
						? kindDiscriminantExpr(resolved.kind, nodeMap, kindEntries)
						: `kindIdFromName(${asciiJson(resolved.kind)})`;
		const keywordKind = rec !== undefined ? rec.kind : findKindEntryForLiteral(kindEntries, text)?.kind;
		return {
			text,
			discriminant,
			keyword: isKeywordKindIn(nodeMap, keywordKind),
			...(keywordKind !== undefined && isLayoutArm(nodeMap, keywordKind, rec?.id) ? { layout: true as const } : {})
		};
	});
}

export function storedLeafTextEntries(leaf: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly Pick<KindEnumTextEntry, 'text' | 'discriminant'>[] {
	const storage = storageNodeOf(leaf);
	return isFixedTextLeaf(storage) ? [{ text: storage.text, discriminant: kindDiscriminantExpr(leaf.kind, nodeMap, kindEntries) }] : enumTextEntries(leaf, nodeMap, kindEntries);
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
	return spelled === undefined ? expr : `spelledMember(${expr}, ${asciiJson(spelled.spellings)})`;
}

export function spelledReadTypeExpression(slot: AssembledNonterminal): TypeExpression | undefined {
	const spelled = spelledReadOf(slot);
	return spelled === undefined ? undefined : unionType(spelled.members.map((member) => literalType(member)));
}

export function spelledReadType(slot: AssembledNonterminal): string | undefined {
	const type = spelledReadTypeExpression(slot);
	return type === undefined ? undefined : printTypeExpression(type);
}

export interface LeadingOptions {
	readonly type: string;
	readonly keys: readonly string[];
}

export const optionsTypeOf = (node: AssembledNode): string => `T.${surfaceNodeOf(node).typeName}.Options`;

export function leadingOptionsOf(node: AssembledNode, nodeMap: NodeMap): LeadingOptions | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound) || classifyFactoryShape(node, nodeMap) !== 'spread') return undefined;
	const registered = registeredSlots(nodeStorage);
	return registered.length === 0
		? undefined
		: { type: optionsTypeOf(node), keys: registered.map((slot) => slot.propertyName) };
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

export function enumMemberDiscriminantType(node: AssembledEnum, kindEntries: readonly KindEnumEntry[]): TypeExpression {
	const members: TypeExpression[] = [];
	for (const value of node.values) {
		const rec = node.resolvedByText.get(value);
		const entry = rec !== undefined ? findKindEntry(kindEntries, rec.kind) : findKindEntry(kindEntries, value);
		if (entry) {
			members.push(kindIdType(entry));
		}
	}
	return members.length === 0 ? predefinedType('number') : unionType(members);
}

export function enumMemberDiscriminant(node: AssembledEnum, kindEntries: readonly KindEnumEntry[]): string {
	return printTypeExpression(enumMemberDiscriminantType(node, kindEntries));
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

export function emitsPlainBuiltAlias(kind: string, node: AssembledNode, context: FactoryDispatchContext): boolean {
	if (classifyFactoryEmission(kind, node, context) !== 'emit') return false;
	return storageNodeOf(node) instanceof AbstractAssembledCompound || storageNodeOf(node) instanceof AssembledList;
}

export function emitsBuildArgsAlias(kind: string, node: AssembledNode, context: FactoryDispatchContext): boolean {
	if (classifyFactoryEmission(kind, node, context) !== 'emit') return false;
	if (isBuilderlessPunctuationLeaf(node) || storageNodeOf(node) instanceof AssembledSupertype) return false;
	return true;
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

export function needsNonEmptyHoist(field: AssembledNonterminal, nodeMap: NodeMap): boolean {
	return isNonEmpty(field) && isMultiple(field) && keywordPresenceKind(field, nodeMap) === null;
}

export function isWrapChildrenKind(
	kind: string,
	node: AssembledNode,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): boolean {
	return hasCatalogEntry(kindEntries, kind) && wrapsChildren(node, nodeMap);
}

export function soleWrappedKindOf(
	slot: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): { readonly holder: AssembledNonterminal; readonly kind: string; readonly slots: readonly AssembledNonterminal[]; readonly list: AssembledNonterminal | undefined } | undefined {
	const kinds = isMultiple(slot) ? [] : slotKindNames(slot);
	const kind = kinds.length === 1 ? kinds[0]! : undefined;
	const node = kind === undefined ? undefined : nodeMap.nodes.get(kind);
	if (kind === undefined || node === undefined || !isWrapChildrenKind(kind, node, nodeMap, kindEntries)) return undefined;
	const { holder, kind: target } = constructorHolderOf(slot, node, nodeMap);
	const storage = storageNodeOf(target);
	const sole = soleSlotFacts(target, nodeMap);
	return isSlotBearingCompound(storage) ? { holder, kind: target.kind, slots: storage.slots, list: sole?.multiple === true ? sole.slot : undefined } : undefined;
}

export function storedIdsOf(kinds: Iterable<string>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): number[] {
	const ids = [...kinds].flatMap((kind) => {
		const node = nodeMap.nodes.get(kind);
		const storage = node === undefined ? undefined : storageNodeOf(node);
		if (storage instanceof AssembledEnum) return [...storage.resolvedKindIds];
		return findKindEntry(kindEntries, kind)?.id ?? [];
	});
	return [...new Set(ids)].sort((a, b) => a - b);
}

export function slotStoredIds(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): number[] {
	const { leafKinds, branchKinds, tokenKinds } = slotResolverKinds(slot, nodeMap);
	const members = new Set(kindEnumTextEntries(slot, nodeMap, kindEntries).map(({ discriminant }) => discriminant));
	const held = [...leafKinds, ...branchKinds].filter((kind) => storageNodeOf(nodeMap.nodes.get(kind))?.storage === 'kindId');
	const idOf = new Map(kindEntries.map((entry) => [kindIdRef(entry), entry.id]));
	return [...new Set([...members].flatMap((member) => idOf.get(member) ?? []).concat(storedIdsOf([...held, ...tokenKinds], nodeMap, kindEntries)))];
}

function bareNodeKindsAt(owner: string, slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly string[] | undefined {
	const seated = wrapperChainFor(nodeMap, owner, slot.name)?.slots.at(-1);
	const content = seated ?? slot;
	const wrapped = soleWrappedKindOf(content, nodeMap, kindEntries);
	const held = wrapped?.list ?? content;
	const kinds = slotKindNames(held);
	const within = kinds.length === 1 ? transparentWrapperContentSlot(kinds[0]!, nodeMap) : undefined;
	const taken = bareNodeKindsOf(within ?? held, nodeMap);
	if (taken === undefined) return undefined;
	const above = [...(seated === undefined ? [] : [seated]), ...(wrapped?.list === undefined ? [] : [wrapped.holder]), ...(within === undefined ? [] : [within])].map((at) => slotResolverKinds(at, nodeMap));
	return [...new Set([...taken, ...above.flatMap(({ leafKinds, branchKinds, tokenKinds }) => [...leafKinds, ...branchKinds, ...tokenKinds])])];
}

export function kindIdsType(ids: readonly number[], kindEntries: readonly KindEnumEntry[]): TypeExpression {
	const entries = kindEntries.filter(({ id }) => ids.includes(id));
	return entries.length === 0 ? predefinedType('never') : unionType(entries.map(kindIdType));
}

export function bareNodesType(owner: string, slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression | undefined {
	const kinds = bareNodeKindsAt(owner, slot, nodeMap, kindEntries);
	if (kinds === undefined) return undefined;
	return kindIdsType(storedIdsOf(kinds, nodeMap, kindEntries), kindEntries);
}

export function emptyArrayIsAbsent(slot: AssembledNonterminal, ctx: InnerSideCtx, kindEntries: readonly KindEnumEntry[]): boolean {
	const { nodeMap } = ctx;
	if (isRequired(slot) || isMultiple(slot)) return false;
	const { leafKinds, branchKinds } = slotResolverKinds(slot, nodeMap);
	if (leafKinds.length > 0 || branchKinds.length !== 1) {
		const list = arrayKindAt(slot, nodeMap);
		return list !== undefined && !standsEmpty(list, ctx, slot);
	}
	const only = nodeMap.nodes.get(branchKinds[0]!)!;
	return !(isWrapChildrenKind(branchKinds[0]!, only, nodeMap, kindEntries) && holdsList(only, nodeMap) && standsEmpty(only, ctx, slot));
}

export function standsEmpty(kind: AssembledNode, ctx: InnerSideCtx, holder?: AssembledNonterminal, within: ReadonlySet<AssembledNode> = new Set()): boolean {
	if (holder !== undefined && needsMoreWhenHeld(kind, holder, ctx.nodeMap)) return false;
	if (emptyForms(ctx).has(kind.kind)) return true;
	if (within.has(kind)) return false;
	const needed = storageNodeOf(kind).slots.filter((slot) => !canBeEmpty(slot));
	return needed.length === 0 ? opensAndCloses(kind.kind, ctx.nodeMap) : needed.every((slot) => {
		const only = soleKindOf(slot, ctx.nodeMap);
		return only !== undefined && standsEmpty(only, ctx, slot, new Set([...within, kind]));
	});
}

export type WrapEmission = 'emit' | Exclude<ParserSymbolEmission, 'emit'> | 'skip-folded-kind';

export function classifyWrapEmission(
	kind: string,
	node: AssembledNode,
	context: ParserSymbolDispatchContext
): WrapEmission {
	if (node.foldedInto !== undefined) return 'skip-folded-kind';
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
	return specifier.replace(/^type /, '').split(' as ').at(-1)!;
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
	return nodeStorage.subtypes.flatMap((ref) => {
		const name = storageKindOfRef(ref.node);
		const subtype = foldedKindOf(ref, nodeMap) ?? nodeMap.nodes.get(name) ?? nodeMap.nodes.get(`_${name}`);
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

export type FoldMemberType = (member: AssembledNode) => TypeExpression;

export type FoldMemberText = (member: AssembledNode) => string;

export const typeNamed = (prefix: string, name: string): TypeExpression => (prefix === '' ? typeIdentifier(name) : qualifiedIdentifier(prefix.slice(0, -1), name));

export function namedMemberType(node: AssembledNode, prefix: string): TypeExpression {
	return node.foldPlace === undefined ? typeNamed(prefix, node.typeName) : qualifiedIdentifier(prefix + node.foldedInto!.typeName, node.foldPlace);
}

export function narrowedType(kind: string, nodeMap: NodeMap, prefix: string, foldMemberType?: FoldMemberType): TypeExpression | undefined {
	const narrowing = supertypeCopyNarrowing(kind, nodeMap);
	if (narrowing === undefined) return undefined;
	const named = (member: string): TypeExpression => {
		const node = nodeMap.nodes.get(member)!;
		if (!isFoldedCopy(node)) return namedMemberType(node, prefix);
		return foldMemberType === undefined ? typeNamed(prefix, node.foldedInto!.typeName) : foldMemberType(node);
	};
	const kept = narrowing.excluding.length === 0 ? named(narrowing.source) : genericType('Exclude', named(narrowing.source), unionType(narrowing.excluding.map(named)));
	const members = [kept, ...narrowing.including.map(named)];
	return members.length === 1 ? kept : parenthesizedType(unionType(members));
}

const foldMemberTypeOf = (foldMemberText: FoldMemberText | undefined): FoldMemberType | undefined => (foldMemberText === undefined ? undefined : (member) => verbatimType(foldMemberText(member)));

export function narrowedTypeText(kind: string, nodeMap: NodeMap, prefix: string, foldMemberText?: FoldMemberText): string | undefined {
	const narrowed = narrowedType(kind, nodeMap, prefix, foldMemberTypeOf(foldMemberText));
	return narrowed === undefined ? undefined : printTypeExpression(narrowed);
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

export function nodeType(kind: string, typeName: string, nodeMap: NodeMap, prefix: string, foldMemberType?: FoldMemberType): TypeExpression {
	return narrowedType(kind, nodeMap, prefix, foldMemberType) ?? (isValidIdent(typeName) ? typeNamed(prefix, typeName) : literalType(kind));
}

export const nodeTypeText = (kind: string, typeName: string, nodeMap: NodeMap, prefix: string, foldMemberText?: FoldMemberText): string =>
	printTypeExpression(nodeType(kind, typeName, nodeMap, prefix, foldMemberTypeOf(foldMemberText)));

export function pruneUnusedImports(lines: readonly string[], names: readonly string[]): string[] {
	const body = lines.filter((l) => !l.startsWith('import ')).join('\n');
	const unused = new Set(names.filter((name) => !new RegExp(`(?<![\\w$])${name}(?![\\w$])`).test(body)));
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

export interface LooseRefusal {
	readonly signed: boolean;
}

export const typeExpressionOf = (type: TypeText): TypeExpression => (typeof type === 'string' ? verbatimType(type) : type);

export function refuseUndeclared(typeParam: string, declared?: TypeText, loose?: LooseRefusal): TypeExpression {
	const signed = declared !== undefined && loose?.signed ? [literalType(true)] : [];
	return genericType('RefuseUndeclared', typeIdentifier(typeParam), ...(declared === undefined ? [] : [typeExpressionOf(declared)]), ...signed);
}

export type SeatGeneric = 'Seat' | 'ConfigSeat' | 'OptionalConfigSeat';

export interface RefusingParams {
	readonly typeParams: readonly TypeParameter[];
	readonly params: readonly Parameter[];
	readonly optionsParam?: true;
	readonly valueForm?: true;
	readonly seat?: { readonly generic: SeatGeneric; readonly declared: TypeText; readonly signed: boolean; readonly numeric?: NumericArguments; readonly branch?: string; readonly words?: TypeExpression };
}

export function plainParams(params: readonly Parameter[]): RefusingParams {
	return { typeParams: [], params };
}

export function refusingTypeParam(rest: boolean): string {
	return rest ? 'A' : 'V';
}

export function refusingParam(
	label: string,
	type: TypeText,
	shape: { readonly optional?: boolean; readonly rest?: boolean; readonly loose?: LooseRefusal; readonly numeric?: NumericArguments; readonly declared?: TypeText; readonly words?: TypeExpression } = {}
): RefusingParams {
	const typeParam = refusingTypeParam(shape.rest === true);
	const typed = typeIdentifier(typeParam);
	const refusal = refuseUndeclared(typeParam, shape.loose === undefined ? shape.declared : type, shape.loose);
	const generic: SeatGeneric = shape.rest ? 'Seat' : shape.optional ? 'OptionalConfigSeat' : 'ConfigSeat';
	return {
		typeParams: [{ name: typeParam, ...(shape.loose === undefined ? {} : { const: true }), constraint: typeExpressionOf(type) }],
		params: [
			shape.rest
				? { label, rest: true, type: typed, refusal }
				: shape.optional
					? { label, rest: true, type: [{ label, optional: true, type: typed }], refusal }
					: { label, type: typed, refusal }
		],
		...(shape.loose === undefined ? {} : { seat: { generic, declared: type, signed: shape.loose.signed, ...(shape.numeric === undefined ? {} : { numeric: shape.numeric }), ...(shape.words === undefined ? {} : { words: shape.words }) } })
	};
}

export interface Parameter {
	readonly label: string;
	readonly optional?: boolean;
	readonly rest?: boolean;
	readonly type: TypeText | readonly Parameter[];
	readonly refusal?: TypeExpression;
	readonly initializer?: string;
}

export const isParameterTuple = (type: Parameter['type']): type is readonly Parameter[] => Array.isArray(type);

function signatureParameter({ label, optional, rest, type, refusal }: Parameter): SignatureParameter {
	const typed = isParameterTuple(type) ? tupleType(type.map(tupleMember)) : typeExpressionOf(type);
	return {
		name: label,
		...(optional ? { optional: true } : {}),
		...(rest ? { rest: true } : {}),
		type: refusal === undefined ? typed : intersectionType(typed, refusal)
	};
}

function withoutInitializer(parameter: Parameter): Parameter {
	if (parameter.initializer !== undefined) throw new Error(`'${parameter.label}' has a default, which this signature has no place for`);
	return parameter;
}

function tupleMember(member: Parameter): TypeExpression {
	return tupleParameter(member.label, signatureParameter(withoutInitializer(member)).type, member);
}

function placesOf(params: readonly Parameter[]): number | undefined {
	let places = 0;
	for (const parameter of params) {
		const held = parameter.rest !== true ? 1 : isParameterTuple(parameter.type) ? placesOf(parameter.type) : undefined;
		if (held === undefined) return undefined;
		places += held;
	}
	return places;
}

export function arityOf(signatures: readonly { readonly params: readonly Parameter[] }[]): number | undefined {
	const places = signatures.map(({ params }) => placesOf(params));
	return places.every((held) => held !== undefined) ? Math.max(...places) : undefined;
}

export interface BuilderStamp {
	readonly builds: string;
	readonly takes: number;
}

export function parameterListText(parameters: readonly Parameter[]): string {
	return parameters
		.map((parameter) => `${printParameter(signatureParameter(parameter))}${parameter.initializer === undefined ? '' : ` = ${parameter.initializer}`}`)
		.join(', ');
}

export function declaredParameters(parameters: readonly Parameter[]): Parameter[] {
	return parameters.map((parameter) => {
		if (parameter.initializer === undefined) return parameter;
		const { initializer: _initializer, ...declared } = parameter;
		return { ...declared, optional: true };
	});
}

export function withTrailingParam(refusing: RefusingParams, trailing: Parameter): RefusingParams {
	const [first, ...others] = refusing.params;
	const tuple = first !== undefined && others.length === 0 && isParameterTuple(first.type) ? { ...first, type: [...first.type, trailing] } : undefined;
	return {
		typeParams: refusing.typeParams,
		params: tuple === undefined ? [...refusing.params, trailing] : [tuple],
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
	const [first, ...others] = refusing.params;
	if (first === undefined || first.rest === true || first.optional === true) return refusing;
	if (first.refusal === undefined) return { typeParams: refusing.typeParams, params: [{ ...first, optional: true }, ...others], ...carriedFlagsOf(refusing) };
	const { refusal, ...required } = first;
	const params: Parameter[] = [{ label: first.label, rest: true, type: [{ ...required, optional: true }, ...others], refusal }];
	return refusing.seat?.generic === 'ConfigSeat' && others.length === 0
		? { typeParams: refusing.typeParams, params, seat: { ...refusing.seat, generic: 'OptionalConfigSeat' }, ...carriedFlagsOf(refusing) }
		: { typeParams: refusing.typeParams, params, ...carriedFlagsOf(refusing) };
}

type ParamSeat = NonNullable<RefusingParams['seat']>;

function seatRefusalArgs(seat: ParamSeat, padded: boolean): readonly TypeExpression[] {
	if (seat.numeric !== undefined) return [literalType(seat.signed), ...seat.numeric];
	if (padded) return [literalType(seat.signed), predefinedType('undefined'), objectType([])];
	return seat.signed ? [literalType(true)] : [];
}

const argumentList = (args: readonly TypeExpression[]): string => args.map((arg) => `, ${typeText(arg)}`).join('');

export type TypeText = string | TypeExpression;

export const typeText = (type: TypeText): string => (typeof type === 'string' ? type : printTypeExpression(type));

export interface Signature {
	readonly typeParams: readonly TypeParameter[];
	readonly params: readonly Parameter[];
	readonly returnType: TypeText;
}

export function signatureInput({ typeParams, params, returnType }: Signature): SignatureInput {
	return {
		typeParameters: typeParams,
		parameters: params.map((parameter) => signatureParameter(withoutInitializer(parameter))),
		returnType: typeExpressionOf(returnType)
	};
}

function signatureLine(head: string, { typeParams, params, returnType }: Signature): string {
	return printSignatureLine(head, typeParams, parameterListText(params), typeExpressionOf(returnType));
}

export function signatureText(head: string, signature: Signature): string {
	return `${signatureLine(head, signature)};`;
}

function seatOverloads(seat: ParamSeat, returnType: TypeText): Signature[] {
	const declared = typeExpressionOf(seat.declared);
	const admitted = seat.words === undefined ? declared : unionType([declared, seat.words]);
	const input = (typeParam: string): TypeExpression => genericType('RefusingInput', typeIdentifier(typeParam), admitted, ...seatRefusalArgs(seat, false));
	const taking = (typeParams: readonly TypeParameter[], parameter: Parameter): Signature => ({ typeParams, params: [parameter], returnType });
	const bound = (name: string, constraint: TypeText): TypeParameter[] => [{ name, const: true, constraint: typeExpressionOf(constraint) }];
	if (seat.generic === 'Seat') return [taking(bound('A', seat.declared), { label: 'args', rest: true, type: input('A') })];
	const argument = genericType('RefusingArgument', typeIdentifier('A'), admitted, ...seatRefusalArgs(seat, false));
	const only: Parameter = seat.generic === 'ConfigSeat' ? { label: 'input', type: declared } : { label: 'input', optional: true, type: unionType([declared, predefinedType('undefined')]) };
	return [taking(bound('A', tupleType([tupleMember(only)])), { label: 'input', rest: true, type: intersectionType(typeIdentifier('A'), argument) })];
}

export function declaredOverload(refusing: RefusingParams, returnType: TypeText): Signature[] {
	return refusing.seat === undefined ? [{ typeParams: refusing.typeParams, params: refusing.params, returnType }] : seatOverloads(refusing.seat, returnType);
}

export function functionTypeText({ typeParams, params, returnType }: Signature): string {
	return `${printTypeParameters(typeParams)}(${parameterListText(params)}) => ${typeText(returnType)}`;
}

export function functionTypeOf(refusing: RefusingParams, returnType: string, branch?: string): string {
	if (refusing.seat === undefined) return functionTypeText({ ...refusing, returnType });
	const seat = refusing.seat;
	if (seat.words !== undefined) {
		return seat.generic === 'Seat'
			? `Seat<${typeText(seat.declared)}, ${returnType}, ${seat.signed}, ${seat.numeric?.map(typeText).join(', ') ?? 'undefined'}, {}, ${branch ?? 'never'}, ${typeText(seat.words)}>`
			: `${seat.generic}<${typeText(seat.declared)}, ${returnType}, ${seat.signed}, ${typeText(seat.words)}>`;
	}
	return `${seat.generic}<${typeText(seat.declared)}, ${returnType}${argumentList(seatRefusalArgs(seat, branch !== undefined))}${branch === undefined ? '' : `, ${branch}`}>`;
}

export function emptyOverloads(ctx: InnerSideCtx, kind: string, general?: Signature): Signature[] {
	const empty = emptyForms(ctx).get(kind);
	if (empty === undefined) return [];
	const none: Signature = { typeParams: [], params: [], returnType: qualifiedIdentifier('T', empty.typeName) };
	return general === undefined ? [none] : [none, general];
}

export interface FunctionDeclaration {
	readonly name: string;
	readonly overloads: readonly Signature[];
	readonly implementation: Signature;
	readonly body: readonly string[];
}

export function functionText({ name, overloads, implementation, body }: FunctionDeclaration): string {
	const head = `export function ${name}`;
	return [...overloads.map((signature) => signatureText(head, signature)), `${signatureLine(head, implementation)} {`, ...body, '}'].join('\n');
}

export interface Implementation {
	readonly params: readonly Parameter[];
	readonly returnType: TypeText;
	readonly body: readonly string[];
}

export function seatFunction(ctx: InnerSideCtx, kind: string, name: string, seats: readonly RefusingParams[], { params, returnType, body }: Implementation): FunctionDeclaration {
	return {
		name,
		overloads: [...emptyOverloads(ctx, kind), ...seats.flatMap((seat) => declaredOverload(seat, returnType))],
		implementation: { typeParams: [], params, returnType },
		body
	};
}

export function seatDeclaration(ctx: InnerSideCtx, kind: string, name: string, type: string, expr: string): string {
	const empty = emptyForms(ctx).get(kind);
	return empty === undefined
		? `export const ${name}: ${type} = ${expr};`
		: `export const ${name}: EmptyForm<T.${empty.typeName}, ${type}> = withEmptyForm(${expr});`;
}

export function resolvesLooseInput(slot: AssembledNonterminal, nodeMap: NodeMap): boolean {
	if (isMultiple(slot) || slotLiteralValues(slot).length === 0) return true;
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
	const tagged = owner !== undefined && slot.fieldName !== undefined ? taggedLiteralsUnder(owner, slot.fieldName) : [];
	for (const literal of tagged) add(literal.text, literal.kindId);
	return ids;
}

function taggedLiteralsUnder(owner: AssembledNode, field: string): readonly TaggedLiteral[] {
	const nodeStorage = storageNodeOf(owner);
	return (nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.fieldTaggedLiterals.get(field) : undefined) ?? [];
}
