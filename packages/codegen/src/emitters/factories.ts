import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import type { NameParts } from '../compiler/model/name-text.ts';
import { isListKind, itemsSlotOf, listViewTarget } from '../compiler/model/bare-text.ts';
import type { StructureRow } from '@semmetree/types';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { LIST_VIEW_MEMBERS } from '@semmetree/common/utils';
import { NO_REPARSE_HOSTS, hostTemplateFor } from '@semmetree/common';
import { armsAfter, armsRequireSlot } from '@semmetree/model/arms';
import { withHoists, groupSeatReaders, triviaPositionsOf, listSelfViewParts, ObjectViewTable, ownerViewParts, seatedSetters, triviaInnerImports, appliedSetter, hoistedArgsWrap, type HeldRead, type SetterEntry, type StoredAccessor, type StoredHoist } from './node-members.ts';
import { viewedKinds } from './viewed-kinds.ts';
import { findOwnKindEntry } from '@semmetree/model/symbol-table';
import type { AssembledAlias, AuthoredCompound, NodesCtx, StorageNode } from '../compiler/model/node-map.ts';
import type { ModelType } from '@semmetree/model/node-model-members';
import type { NodeMap } from '../compiler/types.ts';
import { buildableMembersOf, delimiterPreferenceOf, holdsFixedText, isBuilderTextLeaf, isPatternValue, separatorRequired, slotFilledWhenOmitted, storesNodes, spelledReadOf, storageNodeOf, nodeOfRef, isFoldedCopy, surfaceNodeOf } from '../compiler/model/node-map.ts';
import { BLANK_KIND_ID } from '@semmetree/model/blank-arm';
import { hasBlankArm } from '../compiler/model/site-preferences.ts';
import type { JoinFacts } from '@semmetree/model/join-seams';
import { depthTriviaKinds, whitespaceTriviaKinds, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { relaxedKeywordsOf, wordLeafKinds } from '../compiler/model/reserved-wordsets.ts';
import { bareArrayType, foldMemberType, foldMemberTypeText, foldNarrowingsOf, foldPositionsOf, foldPositionTypes, type FoldNarrowing } from './types.ts';
import { interiorSlotGuards, numberInputType, numberTextArgs, numericLiteralArgument, numericLiteralSignature, numericConfigSlots, numericSlotKeys, optionalGroupPeers, numericSlotInputs, groupedTextGuard, storedTextExpression } from './interior.ts';
import { interiorOf, leafNumberShape, slotNumberShape } from '../compiler/model/interior.ts';
import type { GeneratedIdTables, GeneratedKindEntry } from '../dsl/symbol-table.ts';
import type { PropertySignature, TypeExpression } from './inputs/type-expression.ts';
import { genericType, literalType, objectType, predefinedType, printTypeExpression, propertyName, qualifiedIdentifier, stringPropertyName, unionType, verbatimType } from './type-expression.ts';
import { kindEnumEntryOf, kindIdRef, kindIdType, kindDiscriminantExpr, kindDiscriminantType as kindDiscriminantTypeExpression, findKindEntryForLiteral } from './kind-discriminant.ts';
import { stringValue, valueOfKindType } from './value-expression.ts';
import type { ValueExpression } from './inputs/value-expression.ts';
import { collectKindEntries, findKindEntry, hasCatalogEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import {
	type AssembledNode,
	type AssembledNonterminal,
	AssembledPattern,
	AssembledSupertypeEnvelope,
	AssembledEnum,
	AbstractAssembledCompound,
	AssembledList,
	AssembledSupertype,
	AssembledKeyword,
	AssembledPunctuation,
	type NodeOrTerminal,
	type TextValueStorage,
	type FieldStorageInfo
} from '../compiler/model/node-map.ts';
import {
	isNodeRef,
	isTerminalValue,
	isFixedTextLeaf,
	hasOptionalElements,
	textStoragesOf,
	delimiterMembersFor
} from '../compiler/model/node-map.ts';
import { anchoredLeafRegex, leadingRegex, regexLiteral } from '../compiler/model/leaf-pattern.ts';
import type { BuilderSurface } from './overlays/module.ts';
import { keyTest, oneOfTest, storedIdsOf, arrayTypeOf, openItemsOver, type OpenItems, bareNodesType, DELIMITER_IMPORT, finalSeatOf, itemsTypeOf, slotItemsTypeOf, slotListTypeOf, isRequired, isMultiple, isNonEmpty, standsEmpty, narrowedTypeText, nodeTypeText, forwardedOptionsTarget, reportSkippedParserSymbol, needsNonEmptyHoist, emptyDefaultOf, assertOmittedSlotsFilled, kindEnumTextEntries, kindEnumSpelledEntries, type KindEnumTextEntry, canonicalSeparatedListField, escForSource, emitsPlainBuiltAlias, isAuthoredCompound, enumMemberDiscriminant, optionKeysOf, emptyOverloads, listOptionsParam, listRestParamType, resolvesLooseInput, looseElementType, pruneUnusedImports, blankFromInput, blankArmImports, blankForRead, leadingOptionsOf, slotAliases, type LeadingOptions, declaredOverload, signatureText, type Signature, optionalRefusing, plainParams, refuseUndeclared, typeText, refusingParam, refusingTypeParam, declaredParameters, arityOf, type BuilderStamp, parameterListText, type Parameter, withTrailingParam, type RefusingParams, spelledReadImports, importLocalName, optionsTypeOf, LIST_ROW_TYPES, slotMaximum } from './shared.ts';
import { quoteKey } from '../util/identifier-shape.ts';
import { escapeRegexLiteral } from '../util/word-matcher.ts';
import { parenthesizeUnion } from './type-expression.ts';
import type { TypeParameter } from './inputs/types.ts';
import { soleSlotFacts, type SoleSlotFacts } from '../compiler/model/shared.ts';
import { transparentWrapperContentSlot, transparentContentKindNames } from '../compiler/model/shared.ts';
import { forwardsTargetArguments, registeredSlots } from '../compiler/model/shared.ts';
import { slotLiteralValues, classifyFactoryShape, isSlotBearingCompound, classifyFactoryEmission, forwardedTargetKind, ownTextLeaf, type OwnTextLeaf, isListStorage } from '../compiler/model/shared.ts';
import { childBuildersIn, DataConstructors, type DataParam } from './data-constructors.ts';
import { DraftKindTable, refusedCommentsLines, triviaInteriorLines, type DraftFacts, type DraftGroupKey, type DraftItems } from './draft-kinds.ts';
import { defaultFormOf, formDefinedProperties, pinnedPropertiesOf, type BuilderForm } from '../compiler/model/refine-forms.ts';
import { omittableWithDefault } from './refine-emit.ts';
import { BuiltViewTable, patchTwinLines, RECORD_CONSTRUCTION_IMPORTS, RECORD_VIEW_TYPES, recordParts, recordRefusalLines, SETTER_IMPORTS } from './record-construction.ts';
import { listNests, membershipKindsOf } from './membership.ts';
import { configKeysOf, configTupleKindAt, elementsSeatOf, emittedElementsSeats, flattenSeatsOf, prefixedKey } from '../compiler/model/sub-factories.ts';
import { alwaysHeld, onlyNodeKind, heldSlotOf, chainWrapExpr, needsMoreWhenHeld, readThroughSlots, wrapperChainFor, wrapperChainOfSlot, type WrapperChain } from '../compiler/model/wrapper-chain.ts';
import { aloneInArray, buildsFromItems, chainReadsAsList, hoistedListKind, holdsOwnKind, itemsWrapped, listKindAt, type HoistedList } from '../compiler/model/held-lists.ts';
import { splicedDisplayOf, splicedEnvelopeOf } from '../compiler/model/spliced-envelopes.ts';
import type { CodegenEmitter } from './emitter.ts';
import { slotKindNames, expandAndDedupeContentTypes } from '../compiler/model/slot-kinds.ts';
import { countLeastOf, valueStorageOf, resolveFieldStorageInfo, isTextEnum } from '../compiler/model/field-storage.ts';
import { arrayKindAt, bareContentSlot, defaultArrayKind, nodePlacementsAt, placedSlotOf } from '../compiler/model/from.ts';
import { placedAt, placedIn, placedItems, placerAt, placerTexts } from './place.ts';
import { optionSlotFunction, optionSlotNames } from './option-slots.ts';
import { coOptionalBranchOf, coOptionalBranchOfNode, constructorHolderOf, exclusiveArmsOf, factoryArgumentsOf, forwardedChildTarget, forwardedConstructorTarget, forwardedDirectKind, listSpreadTarget, restForwardTarget, type ExclusiveArms, type FieldCarryingNode } from '../compiler/model/factories.ts';

export type Backend =
	| { readonly name: 'objects'; readonly data: DataConstructors; readonly views: ObjectViewTable; readonly counts: Map<string, BuilderStamp> }
	| { readonly name: 'records'; readonly data: DataConstructors; readonly views: BuiltViewTable; readonly setters: string[] }
	| { readonly name: 'drafts'; readonly data: DataConstructors; readonly kinds: DraftKindTable };

function givenItems(backend: Backend, args: string): string {
	return backend.name === 'drafts' ? `(isNodeValue(${args}[0]) ? ${args} : restItems(${args}))` : `restItems(${args})`;
}

function optionSlotsImportLine(names: readonly string[], folder: string): string {
	return `import { ${names.join(', ')} } from '${folder}/option-slots.js';`;
}

function utilsImportLine(names: readonly string[]): string {
	return `import { ${[...new Set(names)].join(', ')} } from '@semmetree/common/utils';`;
}

type BuilderModule = Backend['name'] | 'objectViews' | 'data' | 'setters';

const FACTORIES_FROM: Readonly<Record<BuilderModule, string>> = { objects: '../factories', objectViews: '../factories', records: '../factories', setters: '.', drafts: '../factories', data: '.' };

const MODULE_IMPORTS: Readonly<Record<BuilderModule, readonly string[]>> = {
	objects: ["import * as D from '../factories/data.js';"],
	objectViews: [],
	records: [`import type { ${RECORD_VIEW_TYPES.join(', ')} } from '@semmetree/common/utils';`, "import * as D from '../factories/data.js';"],
	setters: ["import type { RecordHandle } from '@semmetree/common/utils';", "import * as D from './data.js';"],
	drafts: ["import { stageLeaf, stageNode } from '@semmetree/common/utils';", "import * as D from '../factories/data.js';", "import * as R from '../factories/raw.js';"],
	data: []
};

const MODULE_UTILS: { readonly [M in BuilderModule]?: readonly string[] } = { records: RECORD_CONSTRUCTION_IMPORTS, setters: SETTER_IMPORTS, drafts: ['isNodeValue'] };

function childBuilderImports(output: readonly string[], placers: ReadonlyMap<string, string>): string[] {
	const names = new Set(output.flatMap((text) => childBuildersIn(text)));
	const words = new Set(output.flatMap((text) => text.match(/\bplace\w+/g) ?? []));
	for (const placer of placers.keys()) if (words.has(placer)) names.add(placer);
	return names.size === 0 ? [] : [`import { ${[...names].sort().join(', ')} } from './raw.js';`];
}

function sharedNames(declarations: readonly string[]): string[] {
	return declarations.flatMap((line) => {
		const declared = /^export (const|type) (\w+)/.exec(line);
		return declared === null ? [] : [declared[1] === 'type' ? `type ${declared[2]}` : declared[2]!];
	});
}

export interface EmitFactoriesConfig extends InnerSideCtx {
	grammar: string;
	strict?: boolean;
	generatedIdTables: GeneratedIdTables;
	inlineKinds?: readonly string[];
	synthesizedKinds?: ReadonlySet<string>;
	triviaKinds?: readonly string[];
	commentSides?: JoinFacts['commentSides'];
}

function collectStorageCoercionImports(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string[] {
	const imports = new Set<string>();
	for (const node of nodeMap.nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			const coercion = slotStorageCoercion(slot, nodeMap, kindEntries, slot.registeredOption === 'choice' && node.typeName);
			if (coercion !== undefined && coercion.generated !== true) imports.add(coercion.helper);
			if (isListStorage(slot, nodeMap)) imports.add('listStorage');
			if (!isMultiple(slot) && emptyDefaultOf(slot, nodeMap, kindEntries)) imports.add('orDefault');
			if (isMultiple(slot) && hasOptionalElements(slot)) imports.add('admitHoles');
			if (slotAliases(slot, nodeMap).length > 0) imports.add('admitAliasContent');
			if (splicedEnvelopeOf(slot, nodeMap) !== undefined) imports.add('admitSplicedEnvelope');
		}
		const positional = positionalElementSlot(node, nodeMap, kindEntries);
		if (positional !== undefined && strictNodeExpectation(positional, nodeMap) !== undefined) imports.add('rejectBareText');
		if (delimiterPreferenceOf(node) !== undefined) imports.add('preferredFacet');
	}
	for (const node of nodeMap.nodes.values()) {
		if (numericSlotKeys(node).length > 0 || leafNumberShape(node) !== undefined) imports.add('numberText');
		if (ownTextLeaf(node) !== undefined) imports.add('unaffixed');
	}
	return [...imports].sort();
}

function emitFluentSetterHelpers(): string[] {
	return [];
}

function followedBy(node: AssembledNode): string | undefined {
	const nodeStorage = storageNodeOf(node);
	return nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.fullForm?.open.followedBy : undefined;
}

function followedByKey(kind: string): string {
	return `${kind} followedBy`;
}

function slotGuardKey(kind: string, slot: string): string {
	return `${kind}\0${slot}`;
}

export function leafReDeclaration(kind: string, node: AssembledNode): { constName: string; regex: RegExp; literal: string } | undefined {
	if (node.surfaceHidden && isFixedTextLeaf(node)) return undefined;
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage.modelType !== 'pattern') return undefined;
	const regex = anchoredLeafRegex(kind, nodeStorage.textPattern);
	if (regex === undefined) return undefined;
	return { constName: `_leafRe_${node.rawFactoryName!}`, regex, literal: regexLiteral(regex) };
}

function hasDelimited(nodeMap: NodeMap): boolean {
	return [...nodeMap.nodes.values()].some((node) => { const nodeStorage = storageNodeOf(node); return nodeStorage instanceof AbstractAssembledCompound && nodeStorage.delimited !== undefined && node.rawFactoryName !== undefined; });
}

function delimitedKey(kind: string): string {
	return `delimited\0${kind}`;
}

function charClassSource(ranges: readonly (readonly [number, number])[]): string {
	const code = (point: number) => `\\u{${point.toString(16)}}`;
	return ranges.map(([lo, hi]) => (lo === hi ? code(lo) : `${code(lo)}-${code(hi)}`)).join('');
}

function kindToSupertypes(nodeMap: NodeMap): Map<string, string[]> {
	const result = new Map<string, string[]>();
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype)) continue;
		for (const subtype of nodeStorage.subtypeNames) result.set(subtype, [...(result.get(subtype) ?? []), node.kind]);
	}
	return result;
}

function delimitedHost(
	kind: string,
	nodeMap: NodeMap,
	triviaKinds: ReadonlySet<string>
): string {
	const host = hostTemplateFor(kind, nodeMap.reparseHosts ?? NO_REPARSE_HOSTS, kindToSupertypes(nodeMap), { root: nodeMap.root ?? undefined });
	if (host !== undefined) return host;
	if (triviaKinds.has(kind)) return '$r';
	throw emitShapeFailure({
		code: 'reparse-host-missing',
		ownerKind: kind,
		message: `${kind}: its delimiters need a parse-back host, and the grammar's reparseHosts block names none for it`,
		proposal: `name a host for ${kind} in the wire layer's reparseHosts block`
	});
}

function buildDelimitedConsts(
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	triviaKinds: ReadonlySet<string>,
	leafReConsts: Map<string, string>,
	lines: string[]
): void {
	for (const [kind, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AbstractAssembledCompound) || nodeStorage.delimited === undefined || node.rawFactoryName === undefined) continue;
		const { open, close, excluded, excludedEnds, nodeKinds } = nodeStorage.delimited;
		const constName = delimitedSpecName(node.rawFactoryName);
		leafReConsts.set(delimitedKey(kind), constName);
		const fields = [
			`kind: ${asciiJson(kind)}`,
			`id: ${factoryTypeDiscriminant(kind, nodeMap, kindEntries)}`,
			`excluded: ${regexLiteral(new RegExp([`[${charClassSource(excluded)}]`, ...excludedEnds.map((end) => `${escapeRegexLiteral(end)}$`)].join('|'), 'u'))}`,
			...(open.text === undefined ? [] : [`open: ${asciiJson(open.text)}`]),
			...(close.text === undefined ? [] : [`close: ${asciiJson(close.text)}`]),
			`host: ${asciiJson(delimitedHost(kind, nodeMap, triviaKinds))}`,
			...(nodeKinds.length === 0 ? [] : [`nodeKinds: ${oneOfTest('kind', nodeKinds.map((name) => factoryTypeDiscriminant(name, nodeMap, kindEntries)))}`])
		];
		lines.push(`export const ${constName}: DelimitedSpec = { ${fields.join(', ')} };`);
	}
}

function delimitedSpecName(rawFactoryName: string): string {
	return `_delimited_${rawFactoryName}`;
}

function delimitedCheck(
	node: AssembledNode,
	slots: readonly AssembledNonterminal[],
	spec: string,
	valueOf: (slot: AssembledNonterminal) => string
): string | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound) || nodeStorage.delimited === undefined) return undefined;
	const { open, close } = nodeStorage.delimited;
	const slotOf = (end: { readonly slot?: string }): AssembledNonterminal | undefined => {
		if (end.slot === undefined) return undefined;
		const slot = slots.find((f) => f.name === end.slot);
		if (slot === undefined) throw new Error(`${node.kind}: its delimiter slot '${end.slot}' is not a slot of the builder`);
		return slot;
	};
	const [openSlot, closeSlot] = [slotOf(open), slotOf(close)];
	const content = slots.filter((f) => f.storageKey !== openSlot?.storageKey && f.storageKey !== closeSlot?.storageKey).map(valueOf);
	const [openValue, closeValue] = [openSlot === undefined ? undefined : valueOf(openSlot), closeSlot === undefined ? undefined : valueOf(closeSlot)];
	const ends = closeValue === undefined ? (openValue === undefined ? '' : `, ${openValue}`) : `, ${openValue ?? 'undefined'}, ${closeValue}`;
	return `checkDelimited(handle, node, ${spec}, [${content.join(', ')}]${ends})`;
}

function delimitedCheckCall(
	node: AssembledNode,
	slots: readonly AssembledNonterminal[],
	leafReConsts: ReadonlyMap<string, string>
): string | undefined {
	const constName = leafReConsts.get(delimitedKey(node.kind));
	return constName === undefined ? undefined : delimitedCheck(node, slots, constName, (f) => f.storageKey);
}

function buildLeafReConsts(
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	lines: string[]
): Map<string, string> {
	const leafReConsts = new Map<string, string>();
	const word = nodeMap.word ? nodeMap.nodes.get(nodeMap.word) : undefined;
	const relaxed = new Set(relaxedKeywordsOf(nodeMap));
	const reserved = (nodeMap.reservedWordsets.global ?? []).filter((text) => !relaxed.has(text));
	const leafReserved = nodeMap.wordLeafReserved ?? [];
	if (word?.rawFactoryName) {
		const typeName = reservedWordTypeName(word.rawFactoryName);
		const sameAsGlobal = leafReserved.length === reserved.length && leafReserved.every((text) => reserved.includes(text));
		const emitGuard = (testName: string, words: readonly string[]): void => {
			for (const kind of wordLeafKinds(nodeMap)) {
				leafReConsts.set(reservedGuardKey(kind), testName);
				leafReConsts.set(reservedTypeKey(kind), typeName);
			}
			lines.push(`export type ${typeName} = ${words.map((text) => asciiJson(text)).join(' | ')};`);
			lines.push(`export const ${testName} = (text: string): boolean => {`, '  switch (text) {', ...words.map((text) => `    case ${asciiJson(text)}:`), '      return true;', '  }', '  return false;', '};');
		};
		if (wordLeafGuarded(nodeMap)) {
			if (sameAsGlobal) emitGuard(`_isReserved_${word.rawFactoryName}`, reserved);
			else emitGuard(`_isReservedLeaf_${word.rawFactoryName}`, leafReserved);
		}
	}
	const declared = new Map<string, string>();
	const declare = (constName: string, literal: string): void => {
		const first = declared.get(literal);
		if (first === undefined) declared.set(literal, constName);
		lines.push(`export const ${constName} = ${first ?? literal};`);
	};
	for (const [kind, node] of nodeMap.nodes) {
		const declaration = leafReDeclaration(kind, node);
		if (declaration === undefined) continue;
		leafReConsts.set(kind, declaration.constName);
		declare(declaration.constName, declaration.literal);
	}
	for (const node of nodeMap.nodes.values()) {
		const guard = node.rawFactoryName === undefined ? undefined : groupedTextGuard(node);
		if (guard !== undefined) declare(guard.constName, regexLiteral(guard.regex));
	}
	for (const [kind, node] of nodeMap.nodes) {
		for (const { slot, literal, constName } of interiorSlotGuards(kind, node)) {
			leafReConsts.set(slotGuardKey(kind, slot), constName);
			declare(constName, literal);
		}
	}
	for (const [kind, node] of nodeMap.nodes) {
		const pattern = node.rawFactoryName === undefined ? undefined : followedBy(node);
		if (pattern === undefined) continue;
		const constName = `_followingRe_${node.rawFactoryName!}`;
		leafReConsts.set(followedByKey(kind), constName);
		declare(constName, regexLiteral(leadingRegex(kind, pattern)));
	}
	return leafReConsts;
}

export function textLeaves(f: AssembledNonterminal, nodeMap: NodeMap): (AssembledPattern | AssembledAlias<AssembledPattern>)[] {
	const leaves = new Set<AssembledPattern | AssembledAlias<AssembledPattern>>();
	for (const value of f.values) {
		const storage = valueStorageOf(value, nodeMap);
		if (storage === undefined || storage.via !== 'node' || storage.missing) continue;
		const node = nodeMap.nodes.get(storage.kind);
		if (node !== undefined && storageNodeOf(node) instanceof AssembledPattern && node.rawFactoryName !== undefined) leaves.add(node as AssembledPattern | AssembledAlias<AssembledPattern>);
	}
	return [...leaves];
}

function bareTextExpectation(f: AssembledNonterminal, nodeMap: NodeMap): string | undefined {
	const kind = resolveFieldStorageInfo(f, nodeMap).kind;
	if (kind === 'boolean' || kind === 'count' || kind === 'kindEnum') return undefined;
	return strictNodeExpectation(f, nodeMap) ?? (kind === 'mixedEnum' ? 'a kind id' : undefined);
}

function storedKindIds(f: AssembledNonterminal, nodeMap: NodeMap): number[] {
	const info = resolveFieldStorageInfo(f, nodeMap);
	const ids = info.enumKinds.map((kind) => {
		const id = info.enumKindsById.get(kind) ?? nodeMap.nodes.get(kind)?.kindId;
		if (id === undefined) throw new Error(`${f.propertyName}: kind ${kind} stores no kind id`);
		return id;
	});
	return (hasBlankArm(f) ? [BLANK_KIND_ID, ...ids] : ids).sort((a, b) => a - b);
}

function slotNodeKindIds(f: AssembledNonterminal, nodeMap: NodeMap): number[] | undefined {
	const stored = f.values.map((value) => valueStorageOf(value, nodeMap));
	if (stored.some((storage) => storage === undefined)) return undefined;
	const ids = new Set<number>();
	for (const kind of isMultiple(f) ? transparentContentKindNames(slotKindNames(f), nodeMap) : slotKindNames(f)) {
		const id = nodeMap.nodes.get(kind)?.kindId;
		if (id !== undefined) {
			ids.add(id);
			continue;
		}
		const members = membershipKindsOf([kind], nodeMap).map((member) => nodeMap.nodes.get(member)?.kindId);
		if (members.length === 0 || members.some((member) => member === undefined)) return undefined;
		for (const member of members) ids.add(member!);
	}
	return ids.size === 0 ? undefined : [...ids].sort((a, b) => a - b);
}

function slotHeldKindIds(f: AssembledNonterminal, nodeMap: NodeMap): number[] | undefined {
	const nodes = slotNodeKindIds(f, nodeMap);
	const stored = resolveFieldStorageInfo(f, nodeMap).kind;
	if (nodes === undefined) return stored === 'kindEnum' ? storedKindIds(f, nodeMap) : undefined;
	if (stored !== 'kindEnum' && stored !== 'mixedEnum') return nodes;
	const members = new Set(membershipKindsOf(slotKindNames(f), nodeMap).map((kind) => nodeMap.nodes.get(kind)?.kindId));
	return [...new Set([...nodes, ...storedKindIds(f, nodeMap).filter((id) => !members.has(id))])].sort((a, b) => a - b);
}

function bareTextLabel(f: AssembledNonterminal, typeName: string): string {
	return `${typeName}.${f.propertyName}`;
}

const seatsWord = (f: AssembledNonterminal, nodeMap: NodeMap): boolean => textLeaves(f, nodeMap).some((leaf) => leaf.kind === nodeMap.word);

export function seatedKeywordTexts(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string[] {
	if (!seatsWord(f, nodeMap)) return [];
	const textsOf = (slot: AssembledNonterminal): readonly string[] => keywordArmTextEntries(slot, nodeMap, kindEntries).map((entry) => entry.text);
	const underFold = (f.foldedSlots ?? []).filter((held) => held.some((slot) => seatsWord(slot, nodeMap))).map((held) => new Set(held.flatMap(textsOf)));
	return textsOf(f).filter((text) => underFold.every((held) => held.has(text)));
}

export function foldKeywordEntries(f: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly KindEnumTextEntry[] {
	if (f.foldedSlots === undefined || !seatsWord(f, nodeMap)) return [];
	const shared = seatedKeywordTexts(f, nodeMap, kindEntries);
	return keywordArmTextEntries(f, nodeMap, kindEntries).filter((entry) => !shared.includes(entry.text));
}

export function wordSiteOf(f: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ReadonlyMap<string, string> | undefined {
	const refused = new Map<string, string>((f.reservedWords ?? []).map((text) => [text, 'is a reserved word']));
	for (const text of seatedKeywordTexts(f, nodeMap, kindEntries)) refused.set(text, "is this slot's keyword");
	return refused.size === 0 ? undefined : refused;
}

export function strictNodeExpectation(f: AssembledNonterminal, nodeMap: NodeMap): string | undefined {
	const leaves = textLeaves(f, nodeMap);
	if (leaves.length > 0) return leaves.map((leaf) => `${leaf.rawFactoryName}(…)`).join(' / ');
	const nodeTypes = new Set<string>();
	for (const value of f.values) {
		const storage = valueStorageOf(value, nodeMap);
		if (storage === undefined || storage.via === 'literal') return undefined;
		if (storage.via === 'node') nodeTypes.add(narrowedTypeText(storage.kind, nodeMap, '') ?? storage.typeName);
	}
	return nodeTypes.size === 0 ? undefined : `a built ${[...nodeTypes].join(' / ')}`;
}

function factoryTypeDiscriminant(
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string {
	if (!hasCatalogEntry(kindEntries, kind)) {
		throw new Error(
			`factoryTypeDiscriminant: kind '${kind}' has no parser symbol (TSGrammar-only). ` +
				`Filter this kind at the emitter entry point before calling factoryTypeDiscriminant.`
		);
	}
	return `${kindDiscriminantExpr(kind, nodeMap, kindEntries)} as const`;
}

function buildFluentKindEntries(
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): FluentKindEntry[] {
	const entries: FluentKindEntry[] = [];
	for (const [kind, node] of nodeMap.nodes) {
		if (classifyFactoryEmission(kind, node, { nodeMap, kindEntries }) !== 'emit') continue;
		const fluent = emitsPlainBuiltAlias(kind, node, { nodeMap, kindEntries });
		entries.push({
			kind,
			typeName: node.typeName,
			fluent
		});
	}
	return entries;
}

function emitFluentKindMap(entries: FluentKindEntry[]): string[] {
	const lines: string[] = [];
	lines.push('export type FluentKindMap = {');
	for (const { kind, typeName, fluent } of entries) {
		if (fluent) {
			lines.push(`  ${asciiJson(kind)}: T.${typeName}.Bound;`);
		} else {
			lines.push(`  ${asciiJson(kind)}: T.${typeName};`);
		}
	}
	lines.push('};');
	return lines;
}

export namespace factory {
	export function leaf(
		backend: Backend,
		output: string[],
		node: AssembledNode,
		ctx: InnerSideCtx,
		leafReConsts: Map<string, string>,
		kindEntries: readonly KindEnumEntry[]
	): void {
		if (!node.rawFactoryName) return;
		const { nodeMap } = ctx;
		const patternLeaf = (leaf: AssembledPattern | AssembledAlias<AssembledPattern>): string | undefined => {
			const guards = buildLeafGuards(leaf, leafReConsts);
			const shape = leafNumberShape(leaf);
			if (shape !== undefined) guards.unshift(`text = numberText(${numberTextArgs(shape)}, text);`);
			const reservedType = leafReConsts.get(reservedTypeKey(leaf.kind));
			const reservedGuard = leafReConsts.get(reservedGuardKey(leaf.kind));
			const word = wordLeafKinds(nodeMap).includes(leaf.kind);
			if (reservedType === undefined || reservedGuard === undefined)
				return emitTextFactory(
					backend,
					leaf,
					word ? 'text: W' : parameterListText(leafTextParams(leaf)),
					leafTextType(leaf),
					guards.join(' '),
					kindEntries,
					ctx,
					word ? WORD_TEXT_PARAMS : '',
					shape === undefined ? undefined : numericLiteralSignature(leaf.rawFactoryName!, shape, 'text', leafLiteralTypeOf(leaf.typeName))
				);
			const guarded = [...guards, `if (${reservedGuard}(text)) throw new Error(\`${leaf.kind}: '\${text}' is a reserved word\`);`].join(' ');
			return [
				emitTextFactory(backend, leaf, `text: W extends ${reservedType} ? never : W`, 'string', guarded, kindEntries, ctx, WORD_TEXT_PARAMS, undefined),
				'',
				...textFactoryFunction(backend, leaf, unguardedFactoryName(leaf.rawFactoryName!), '', 'text: string', 'string', guards.join(' '), kindEntries, ctx)
			].join('\n');
		};
		let result: string | undefined;
		switch (node.modelType) {
			case 'alias':
				switch (node.storageNode.modelType) {
					case 'pattern':
						result = patternLeaf(node as AssembledAlias<AssembledPattern>);
						break;
					default:
						break;
				}
				break;
			case 'pattern':
				result = patternLeaf(node);
				break;
			default:
				break;
		}
		if (result) output.push(result);

	}

	export function constant(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | undefined {
		const stored = node.modelType === 'alias' ? node.storageNode.modelType : node.modelType;
		if (stored !== 'keyword' && stored !== 'punctuation') return undefined;
		const leaf = node as AssembledKeyword | AssembledPunctuation | AssembledAlias<AssembledKeyword | AssembledPunctuation>;
		return leaf.rawFactoryName && isBuilderTextLeaf(leaf) ? emitKindIdFactory(leaf, kindEntries, nodeMap) : undefined;
	}

	export function branch(
		backend: Backend,
		output: string[],
		node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
		ctx: InnerSideCtx,
		kindEntries: readonly KindEnumEntry[],
		leafReConsts: Map<string, string>
	): void {
		output.push(emitFieldCarryingFactory(backend, node, storageNodeOf(node).slots, ctx, kindEntries, leafReConsts));
	}

	export function separatedList(
		backend: Backend,
		output: string[],
		node: AssembledList | AssembledAlias<AssembledList>,
		ctx: InnerSideCtx,
		kindEntries: readonly KindEnumEntry[]
	): void {
		const result = emitSeparatedListFactory(backend, node, ctx, kindEntries);
		if (result) output.push(result);
	}
}

function leafTextParams(node: AssembledNode): Parameter[] {
	return [{ label: 'text', type: leafTextType(node) }];
}

function leafTextType(node: AssembledNode): string {
	const shape = leafNumberShape(node);
	return shape === undefined ? 'string' : `string | ${numberInputType(shape)}`;
}

function patternMismatchThrow(label: string, valueExpr: string): string {
	return `throw new Error(\`${label}: text does not match pattern: \${describeValue(${valueExpr})}\`);`;
}

function textTypeMismatchThrow(label: string, valueExpr: string): string {
	return `throw new Error(\`${label}: text must be a string: \${describeValue(${valueExpr})}\`);`;
}

function buildLeafGuards(node: { kind: string; textPattern?: string }, leafReConsts: Map<string, string>): string[] {
	const reConst = leafReConsts.get(node.kind);
	const guards = [`if (typeof text !== 'string') ${textTypeMismatchThrow(node.kind, 'text')}`];
	if (!anchoredLeafRegex(node.kind, node.textPattern)?.test('')) {
		guards.push(`if (text.length === 0) throw new Error(\`${node.kind}: text must be non-empty\`);`);
	}
	if (reConst) guards.push(`if (!${reConst}.test(text)) ${patternMismatchThrow(node.kind, 'text')}`);
	return guards;
}

const reservedWordTypeName = (wordFactory: string): string => `_ReservedWord_${wordFactory}`;

export function nameWordTypesOf({ node, qualifier, name }: NameParts, typeOf: (typeName: string) => TypeExpression): readonly [first: TypeExpression, later: TypeExpression] {
	const at = (slot: AssembledNonterminal): TypeExpression => genericType('NameWordsAt', typeOf(node.typeName), literalType(slot.propertyName));
	return [at(qualifier), at(name)];
}

export function reservedWordTypeOf(node: { readonly kind: string }, nodeMap: NodeMap): string | undefined {
	const word = nodeMap.word ? nodeMap.nodes.get(nodeMap.word)?.rawFactoryName : undefined;
	return word === undefined || !wordLeafGuarded(nodeMap) || !wordLeafKinds(nodeMap).includes(node.kind) ? undefined : reservedWordTypeName(word);
}

function wordLeafGuarded(nodeMap: NodeMap): boolean {
	return (nodeMap.wordLeafReserved ?? []).length > 0;
}

function unguardedFactoryName(rawFactoryName: string): string {
	return `${rawFactoryName}_unguarded`;
}

export function wordMakerOf(node: AssembledNode, nodeMap: NodeMap): string | undefined {
	if (!node.rawFactoryName || !wordLeafKinds(nodeMap).includes(node.kind)) return undefined;
	return wordLeafGuarded(nodeMap) ? unguardedFactoryName(node.rawFactoryName) : node.rawFactoryName;
}


function reservedGuardKey(kind: string): string {
	return `${kind}\0\0reserved`;
}

function reservedTypeKey(kind: string): string {
	return `${kind}\0\0reservedType`;
}

export function childElementType(
	node: { children: readonly AssembledNonterminal[] },
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string {
	const parts = new Set<string>();
	const narrowing = foldNarrowingsOf(nodeMap, kindEntries);
	for (const c of node.children) {
		const slotInfo = resolveFieldStorageInfo(c, nodeMap);
		const folds = foldPositionTypes(c.values, narrowing, nodeMap, kindEntries, 'T.');
		for (const value of c.values) {
			if (isPatternValue(value)) {
				parts.add('string');
				continue;
			}
			const storage = valueStorageOf(value, nodeMap);
			if (storage === undefined) continue;
			if (storage.via !== 'node') {
				for (const text of textStoragesOf(storage)) {
					parts.add(valueKindIdExpr(text, slotInfo, kindEntries) ?? asciiJson(text.text));
				}
				continue;
			}
			const members = folds.get(`T.${storage.typeName}`);
			if (members !== undefined) {
				for (const member of members) parts.add(member);
				continue;
			}
			if (storage.missing) {
				parts.add(`T.${storage.typeName}`);
				continue;
			}
			let ref = nodeMap.nodes.get(storage.kind);
			if (!ref) {
				parts.add(asciiJson(storage.kind));
				continue;
			}
			if (ref.surfaceHidden && storageNodeOf(ref) instanceof AssembledPunctuation) {
				const visible = nodeMap.nodes.get(storage.kind.slice(1));
				if (visible) ref = visible;
			}
			parts.add(nodeTypeText(storage.kind, ref.typeName, nodeMap, 'T.', (member) => foldMemberTypeText(member, nodeMap, kindEntries, narrowing, 'T.')));
		}
	}
	if (parts.size === 0) return 'never';
	const union = [...parts].join(' | ');
	return parts.size > 1 ? `(${union})` : union;
}

export function takenKeywordEntries(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): KindEnumTextEntry[] {
	return resolveFieldStorageInfo(f, nodeMap).kind === 'mixedEnum' ? keywordArmTextEntries(f, nodeMap, kindEntries) : [];
}

function keywordArmTextEntries(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): KindEnumTextEntry[] {
	return kindEnumSpelledEntries(f, nodeMap, kindEntries).filter((entry) => entry.keyword);
}

function slotStorageFromValueExpr(
	f: AssembledNonterminal,
	valueExpr: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	typeName: string
): string {
	return admittedSlotInput(f, storedSlotValueExpr(f, valueExpr, nodeMap, kindEntries, typeName), nodeMap, kindEntries, typeName);
}

function admittedSlotInput(
	f: AssembledNonterminal,
	expr: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	typeName: string
): string {
	return aliasContentAdmission(f, checkedSlotInput(f, expr, nodeMap, kindEntries, typeName), nodeMap, kindEntries, storedSlotType(f, typeName));
}

function positionalElementSlot(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): AssembledNonterminal | undefined {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledList)
		return nodeStorage.slots.length > 1 || separatedListSurface(node as AssembledList | AssembledAlias<AssembledList>, nodeMap, kindEntries).wrapper !== undefined ? undefined : canonicalSeparatedListField(nodeStorage);
	return isSlotBearingCompound(nodeStorage) ? (factoryArgumentsOf(node as FieldCarryingNode | AssembledAlias<FieldCarryingNode>, nodeMap).spreadFacts?.slot) : undefined;
}

function bareElementRejection(f: AssembledNonterminal, expr: string, nodeMap: NodeMap, typeName: string): string {
	const expected = strictNodeExpectation(f, nodeMap);
	return expected === undefined ? expr : `rejectBareText(${expr}, '${typeName}.${f.propertyName}', ${asciiJson(expected)})`;
}

function checkedSlotInput(f: AssembledNonterminal, expr: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], typeName: string): string {
	const holed = isMultiple(f) && hasOptionalElements(f) ? `admitHoles(${expr}, '${typeName}.${f.propertyName}')` : expr;
	return splicedEnvelopeAdmission(f, holed, nodeMap, kindEntries, typeName);
}

export function storedSlotType(f: AssembledNonterminal, typeName: string): string {
	return `NonNullable<T.${typeName}[${asciiJson(f.storageKey)}]>`;
}

function splicedEnvelopeAdmission(
	f: AssembledNonterminal,
	expr: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	typeName: string
): string {
	const envelope = splicedDisplayOf(f, nodeMap);
	if (envelope === undefined) return expr;
	const entry = findKindEntry(kindEntries, envelope.kind);
	const spec = `[${kindDiscriminantExpr(envelope.kind, nodeMap, kindEntries)}, ${asciiJson(storageNodeOf(envelope).slots[0]!.propertyName)}, ${asciiJson(entry?.parseName ?? envelope.kind)}]`;
	return `admitSplicedEnvelope<${storedSlotType(f, typeName)}>(${expr}, ${spec}, '${typeName}.${f.propertyName}')`;
}

export function splicedEnvelopeTypeExpression(f: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression | undefined {
	const envelope = splicedEnvelopeOf(f, nodeMap);
	if (envelope === undefined) return undefined;
	return genericType('Admit', isFoldedCopy(envelope) ? foldMemberType(envelope, nodeMap, kindEntries, foldNarrowingsOf(nodeMap, kindEntries), 'T.') : qualifiedIdentifier('T', envelope.typeName));
}

function splicedEnvelopeType(f: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | undefined {
	const type = splicedEnvelopeTypeExpression(f, nodeMap, kindEntries);
	return type === undefined ? undefined : printTypeExpression(type);
}

export function widenSlotInputsType(type: TypeExpression, node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression {
	const whole = new Map<string, TypeExpression[]>();
	const elements = new Map<string, TypeExpression[]>();
	const envelopes = storageNodeOf(node).slots.flatMap((slot) => {
		const input = splicedEnvelopeTypeExpression(slot, nodeMap, kindEntries);
		return input === undefined ? [] : [[slot, input] as const];
	});
	for (const [slot, input] of [...numericSlotInputs(node), ...envelopes]) {
		const inputs = isMultiple(slot) ? elements : whole;
		inputs.set(slot.propertyName, [...(inputs.get(slot.propertyName) ?? []), input]);
	}
	if (whole.size === 0 && elements.size === 0) return type;
	const map = (inputs: ReadonlyMap<string, readonly TypeExpression[]>): TypeExpression =>
		objectType([...inputs].map(([slot, types]) => ({ name: stringPropertyName(slot), type: unionType(types) })));
	return elements.size === 0 ? genericType('WidenSlots', type, map(whole)) : genericType('WidenSlots', type, map(whole), map(elements));
}

export function widenSlotInputs(type: string, node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	return printTypeExpression(widenSlotInputsType(verbatimType(type), node, nodeMap, kindEntries));
}

function admittedTypes(slots: readonly AssembledNonterminal[], nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string[] {
	return [
		...new Set(
			slots.flatMap((slot) => {
				const envelope = splicedEnvelopeType(slot, nodeMap, kindEntries);
				return [...slotAliases(slot, nodeMap).map((alias) => `T.${alias.typeName}.Types`), ...(envelope === undefined ? [] : [envelope])];
			})
		)
	];
}

function withAdmittedTypes(type: string, f: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	return [type, ...admittedTypes([f], nodeMap, kindEntries)].join(' | ');
}

function kindIdsOf(kind: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): number[] {
	const node = nodeMap.nodes.get(kind);
	const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
	if (nodeStorage instanceof AssembledEnum) return [...nodeStorage.resolvedKindIds];
	const id = findOwnKindEntry(kindEntries, kind)?.id;
	return id === undefined ? [] : [id];
}

export function slotStoredIds(f: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): number[] {
	const nodeIds = expandAndDedupeContentTypes(slotKindNames(f), nodeMap).flatMap((kind) => kindIdsOf(kind, nodeMap, kindEntries));
	const terminalIds = f.values.flatMap((value) =>
		isTerminalValue(value) && value.resolvedKindId !== undefined ? [value.resolvedKindId] : []
	);
	return [...new Set([...nodeIds, ...terminalIds])];
}

function aliasContentAdmission(
	f: AssembledNonterminal,
	expr: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	storedType: string
): string {
	const aliases = slotAliases(f, nodeMap);
	if (aliases.length === 0) return expr;
	const direct = new Set(slotStoredIds(f, nodeMap, kindEntries));
	const cases = aliases.flatMap((alias) => {
		const ids = alias.slots.flatMap((slot) => slotStoredIds(slot, nodeMap, kindEntries)).filter((id) => !direct.has(id));
		return ids.length === 0 ? [] : [`${ids.map((id) => `case ${id}: `).join('')}return ${alias.rawFactoryName}(v as never);`];
	});
	if (cases.length === 0) return expr;
	return `admitAliasContent<${storedType}>(${expr}, (kind, v) => { switch (kind) { ${cases.join(' ')} default: return v; } })`;
}

export interface SlotStorageCoercion {
	readonly helper: string;
	readonly args: string;
	readonly typed: boolean;
	readonly generated?: true;
}

export function storageCallExpr(
	valueExpr: string,
	coercion: SlotStorageCoercion | undefined,
	list: boolean,
	stored?: string,
	holes = false
): string {
	const typeArg = stored === undefined ? '' : `<${stored}>`;
	if (list) {
		const item = coercion === undefined ? undefined : coercion.args === '' ? coercion.helper : `(item) => ${coercion.helper}(item${coercion.args})`;
		const args = holes ? [valueExpr, item ?? 'undefined', 'true'] : item === undefined ? [valueExpr] : [valueExpr, item];
		return `listStorage${typeArg}(${args.join(', ')})`;
	}
	if (coercion === undefined) return valueExpr;
	const call = (types: string): string => `${coercion.helper}${types}(${valueExpr}${coercion.args})`;
	return coercion.generated === true && stored !== undefined ? `(${call('')} as ${stored})` : call(coercion.typed ? typeArg : '');
}

export function slotStorageCoercion(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	optionOf: string | false
): SlotStorageCoercion | undefined {
	const storageInfo = resolveFieldStorageInfo(f, nodeMap);
	switch (storageInfo.kind) {
		case 'boolean':
			return { helper: optionOf ? 'coerceBooleanKeywordStorage' : 'strictBooleanStorage', args: '', typed: false };
		case 'count':
			return { helper: 'countStorage', args: `, ${countLeastOf(f)}, ${asciiJson(f.propertyName)}`, typed: false };
		case 'kindEnum':
		case 'mixedEnum':
			return optionOf && storageInfo.spelled
				? { helper: optionSlotFunction(f, nodeMap, kindEntries), args: `, ${asciiJson(`${optionOf}.${f.propertyName}`)}`, typed: true, generated: true }
				: { helper: 'kindIdStorage', args: '', typed: true };
		case 'verbatim':
			return undefined;
	}
}

function storedSlotValueExpr(
	f: AssembledNonterminal,
	valueExpr: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	typeName: string,
	textInput = false
): string {
	return storageCallExpr(
		valueExpr,
		slotStorageCoercion(f, nodeMap, kindEntries, textInput && typeName),
		isListStorage(f, nodeMap),
		storedSlotType(f, typeName),
		hasOptionalElements(f)
	);
}

function narrowedStorageExpr(
	f: AssembledNonterminal,
	literal: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	typeName: string
): string {
	const kind = resolveFieldStorageInfo(f, nodeMap).kind;
	if (kind === 'boolean') return 'true as const';
	if (kind === 'kindEnum' || kind === 'mixedEnum') {
		const entry = kindEnumTextEntries(f, nodeMap, kindEntries).find((candidate) => candidate.text === literal);
		if (entry === undefined)
			throw emitShapeFailure({
				code: 'refine-literal-unknown',
				ownerKind: typeName,
				slotName: f.name,
				message: `refine form: '${typeName}.${f.name}' is narrowed to ${JSON.stringify(literal)}, which names no kind of the slot`
			});
		return admittedSlotInput(f, `${entry.discriminant} as const`, nodeMap, kindEntries, typeName);
	}
	return slotStorageFromValueExpr(f, `${asciiJson(literal)} as const`, nodeMap, kindEntries, typeName);
}

function slotStorageExpr(
	f: AssembledNonterminal,
	configAccess: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	typeName: string
): string {
	return slotStorageFromValueExpr(f, defaultedValueExpr(f, `${configAccess}.${f.propertyName}`, nodeMap, kindEntries), nodeMap, kindEntries, typeName);
}

function hoistedValueExpr(f: AssembledNonterminal, valueExpr: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	const chain = wrapperChainOfSlot(nodeMap, f);
	if (chain === undefined) return valueExpr;
	const wrap = chainWrapExpr(chain, nodeMap, !isRequired(f));
	const kind = kindDiscriminantExpr(chain.storage[0]!, nodeMap, kindEntries);
	return isMultiple(f) ? `wrapHoistedEach(${valueExpr}, ${wrap}, ${kind})` : `wrapHoisted(${valueExpr}, ${wrap}, ${kind})`;
}

function defaultedValueExpr(
	f: AssembledNonterminal,
	valueExpr: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string {
	const hoisted = hoistedValueExpr(f, valueExpr, nodeMap, kindEntries);
	if (isListStorage(f, nodeMap)) return isNonEmpty(f) ? hoisted : `(${hoisted} ?? [])`;
	const emptyDefault = emptyDefaultOf(f, nodeMap, kindEntries);
	if (!emptyDefault) return hoisted;
	const wrapper = nodeMap.nodes.get(wrapperChainOfSlot(nodeMap, f)?.storage[0] ?? '');
	const built = wrapper === undefined || foldSlotsOf(wrapper, nodeMap).length === 0 ? '' : `<T.${wrapper.typeName}.Bound>`;
	return `orDefault${built}(${hoisted}, () => ${emptyDefault})`;
}

function setterValueSignature(f: AssembledNonterminal, elemType: string, required: boolean = isRequired(f)): string {
	if (required) return `value: ${admitNodes(elemType)}`;
	return `value?: ${admitNodes(elemType)}`;
}

function setterElemType(
	f: AssembledNonterminal,
	elemType: string,
	paramType: string,
	nodeMap: NodeMap,
	fnTakesFieldDirectly = false
): string {
	if (resolveFieldStorageInfo(f, nodeMap).kind !== 'verbatim' || wrapperChainOfSlot(nodeMap, f) !== undefined) {
		return fnTakesFieldDirectly ? `NonNullable<${paramType}>` : `NonNullable<${paramType}>['${f.propertyName}']`;
	}
	return elemType;
}

export interface SlotSetter {
	readonly name: string;
	readonly input: string;
	readonly optional: boolean;
	readonly rest: boolean;
}

export interface RowParam {
	readonly label: string;
	readonly strictType: string;
	readonly strictOptional: boolean;
	readonly looseType: string;
	readonly looseOptional: boolean;
	readonly trailing?: string;
}

export function rowTuple(row: RowParam, flavor: 'strict' | 'loose', type: string): string {
	const optional = flavor === 'strict' ? row.strictOptional : row.looseOptional;
	return `[${row.label}${optional ? '?' : ''}: ${type}${row.trailing === undefined ? '' : `, ${row.trailing}`}]`;
}

export interface BuiltTypeSurface {
	readonly row?: RowParam;
	readonly mainType: string | undefined;
	readonly members: readonly string[];
	readonly setters: readonly SlotSetter[];
	readonly buildArgs: string;
	readonly looseArgs: string;
	readonly maxArgs: number | undefined;
}

export function holedType(f: { values: readonly NodeOrTerminal[] }, element: TypeExpression): TypeExpression {
	return hasOptionalElements(f) ? unionType([element, literalType(null)]) : element;
}

export const withHoles = (f: { values: readonly NodeOrTerminal[] }, elemType: string): string => printTypeExpression(holedType(f, verbatimType(elemType)));

export function restSetterType(
	f: AssembledNonterminal,
	configType: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	armRequired: boolean = false,
	narrowing: FoldNarrowing = foldNarrowingsOf(nodeMap, kindEntries)
): string | undefined {
	if (!isListStorage(f, nodeMap)) return undefined;
	return slotListTypeOf(
		f,
		(s) =>
			withHoles(
				s,
				resolveFieldStorageInfo(s, nodeMap).kind === 'verbatim' && wrapperChainOfSlot(nodeMap, s) === undefined
					? constructionFieldElementType(s, nodeMap, kindEntries, narrowing)
					: `Extract<NonNullable<NonNullable<${configType}>['${s.propertyName}']>, readonly unknown[]>[number]`
			),
		'mutable',
		armRequired
	);
}

export function slotSetter(
	f: AssembledNonterminal,
	configType: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	armRequired: boolean = false,
	narrowing: FoldNarrowing = foldNarrowingsOf(nodeMap, kindEntries)
): SlotSetter {
	const optional = !isRequired(f) && !armRequired;
	const restType = restSetterType(f, configType, nodeMap, kindEntries, armRequired, narrowing);
	if (restType !== undefined) return { name: f.propertyName, input: restType, optional, rest: true };
	const elemType = setterElemType(f, constructionFieldElementType(f, nodeMap, kindEntries, narrowing), configType, nodeMap);
	return { name: f.propertyName, input: armRequired && !isRequired(f) ? `NonNullable<${elemType}>` : elemType, optional, rest: false };
}

const armRowsBy = ({ arms }: ExclusiveArms): readonly (readonly [holds: readonly string[], needs: readonly string[]])[] => arms.map((arm) => [arm.keys, arm.needed] as const);

export function armCrossingClears(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, slots: readonly AssembledNonterminal[], slot: AssembledNonterminal): readonly AssembledNonterminal[] {
	const found = exclusiveArmsOf(node, slots);
	if (found === undefined || !found.keys.includes(slot.propertyName)) return [];
	const kept = armsAfter(armRowsBy(found), found.keys, slot.propertyName, true);
	return slots.filter((other) => found.keys.includes(other.propertyName) && !kept.includes(other.propertyName));
}

function setAcrossArms(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	slots: readonly AssembledNonterminal[],
	slot: AssembledNonterminal,
	value: string,
	set: (cleared: readonly AssembledNonterminal[]) => string
): string {
	const crossed = armCrossingClears(node, slots, slot);
	return crossed.length === 0 ? set([]) : `fillsSlot(${value}) ? ${set(crossed)} : ${set([])}`;
}

export function armRequiredSlot(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, slots: readonly AssembledNonterminal[], slot: AssembledNonterminal): boolean {
	const found = exclusiveArmsOf(node, slots);
	return found !== undefined && armsRequireSlot(armRowsBy(found), slot.propertyName);
}

function setterRequired(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, slots: readonly AssembledNonterminal[], slot: AssembledNonterminal): boolean {
	return isRequired(slot) || armRequiredSlot(node, slots, slot);
}

export function armClearsOfNode(node: AssembledNode): ReadonlyMap<string, readonly string[]> {
	if (!isAuthoredCompound(node)) return new Map();
	const slots = storageNodeOf(node).slots;
	const found = exclusiveArmsOf(node, slots);
	if (found === undefined) return new Map();
	const clears = slots
		.filter((slot) => found.keys.includes(slot.propertyName))
		.map((slot) => [slot.propertyName, armCrossingClears(node, slots, slot).map((other) => other.propertyName)] as const)
		.filter(([, cleared]) => cleared.length > 0);
	return new Map(clears);
}

const armPairs = (arms: ExclusiveArms): string => `[${arms.arms.map((arm) => `[${keyUnion(arm.keys)}, ${keyUnion(arm.needed)}]`).join(', ')}]`;

const keyUnion = (keys: readonly string[]): string => (keys.length === 0 ? 'never' : keys.map((key) => `'${key}'`).join(' | '));

function fieldCarryingBuiltTypeSurface(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode> | AssembledAlias<FieldCarryingNode>,
	slots: readonly AssembledNonterminal[],
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): BuiltTypeSurface {
	const nodeStorage = storageNodeOf(node);
	const surface = resolveFactorySurface(node, nodeMap, kindEntries);
	const { spreadFacts, singleField } = surface;
	const spreadTarget = listSpreadTarget(node, nodeMap, kindEntries);
	const spreadArgs = (row: ArgumentRow): string =>
		spreadTarget === null ? '' : ` | ${heldArgumentsText(nodeStorage.soleSlot!, nodeMap.nodes.get(spreadTarget)!, row, nodeMap, kindEntries)}`;
	let setters: SlotSetter[];
	if (spreadFacts) {
		setters = [
			{ name: spreadFacts.slot.propertyName, input: slotListTypeOf(spreadFacts.slot, (s) => withHoles(s, spreadElementType(s, nodeMap, kindEntries)), 'mutable'), optional: false, rest: true },
			...registeredSlots(nodeStorage).map((f) => slotSetter(f, optionsTypeOf(node), nodeMap, kindEntries))
		];
	} else if (singleField) {
		const setterType = setterElemType(singleField, surface.directParamType!, surface.directParamType!, nodeMap, true);
		setters = [
			{ name: singleField.propertyName, input: setterType, optional: !isRequired(singleField), rest: false },
			...registeredSlots(nodeStorage).map((f) => slotSetter(f, optionsTypeOf(node), nodeMap, kindEntries))
		];
	} else {
		const configType = surface.configType ?? `T.${surfaceNodeOf(node).typeName}.Config`;
		const registeredHere = new Set(registeredSlots(nodeStorage));
		const formDefined = formDefinedProperties(node, nodeMap);
		setters = [
			...slots.filter((f) => !registeredHere.has(f) && !formDefined.has(f.propertyName)).map((f) => slotSetter(f, configType, nodeMap, kindEntries, armRequiredSlot(node, slots, f))),
			...registeredSlots(nodeStorage).map((f) => slotSetter(f, optionsTypeOf(node), nodeMap, kindEntries))
		];
	}
	const ownText = ownTextLeaf(node);
	if (ownText !== undefined) {
		const args = ownTextArgs(ownText, ownTextContentType(ownText));
		return { mainType: `T.${node.typeName}`, members: [], setters, buildArgs: args, looseArgs: args, maxArgs: 2 };
	}
	const rowsOf = (params: readonly Parameter[]): string =>
		surface.leadingOptions === undefined
			? paramsToTuple(params)
			: `${paramsToTuple(params)} | ${paramsToTuple(withLeadingOptions(surface.leadingOptions.type, params))}`;
	const arrayArgs = (strict: boolean): string => {
		const array = itemsArrayOf(surface, strict);
		return array === undefined ? '' : ` | ${rowsOf([parameterOf({ ...array.param, rest: false }, array.type)])}`;
	};
	const branch = coOptionalBranchOf(node, slots);
	if (branch !== undefined && (spreadTarget !== null || arrayArgs(false) !== '' || surface.leadingOptions !== undefined || forwardedConstruction(node, surface, nodeMap, kindEntries) !== null)) {
		throw new Error(`[factories] kind '${node.kind}': an optional branch is not typed on a builder that spreads, forwards or leads with options`);
	}
	const arms = exclusiveArmsOf(node, slots);
	if (branch !== undefined && arms !== undefined) {
		throw new Error(`[factories] kind '${node.kind}': an optional branch beside a choice of arms is not typed`);
	}
	if (arms !== undefined && (spreadTarget !== null || arrayArgs(false) !== '' || surface.leadingOptions !== undefined || forwardedConstruction(node, surface, nodeMap, kindEntries) !== null)) {
		throw new Error(`[factories] kind '${node.kind}': a choice of arms is not typed on a builder that spreads, forwards or leads with options`);
	}
	const branchRows = (rows: string): string =>
		arms !== undefined
			? `ArmRows<${rows}, ${keyUnion(arms.keys)}, ${armPairs(arms)}>`
			: branch === undefined
				? rows
				: `CoOptionalRows<${rows}, ${keyUnion(branch.keys)}, ${keyUnion(branch.needed)}, ${keyUnion(branch.options)}>`;
	return {
		...(spreadTarget === null && surface.nullary !== true && !surface.param.rest ? { row: rowParamOf(node, surface.param, nodeMap, kindEntries) } : {}),
		mainType: `T.${node.typeName}`,
		members: [],
		setters,
		buildArgs:
			spreadTarget === null
				? (forwardedConstruction(node, surface, nodeMap, kindEntries)?.rows.join(' | ') ?? `${branchRows(rowsOf(surface.rowParams))}${arrayArgs(true)}`)
				: [`${rowsOf(surface.rowParams)}${spreadArgs('BuildArgs')}`, ...openItemsOf(node, nodeMap, kindEntries).flatMap(({ items, array }) => [items, `[elements: ${array}]`])].join(' | '),
		looseArgs: `${branchRows(rowsOf(surface.rowLooseParams))}${arrayArgs(false)}${spreadArgs('LooseArgs')}`,
		maxArgs: spreadTarget === null ? surface.arity : undefined
	};
}

function ownTextContentType(leaf: OwnTextLeaf): string {
	const shape = slotNumberShape(leaf.slot);
	return shape === undefined ? 'string' : `string | ${numberInputType(shape)}`;
}

function ownTextArgs(leaf: OwnTextLeaf, contentType: string): string {
	return `[content: ${contentType}, affix?: true] | [text: ${leaf.spelledType}, affix: false]`;
}

function rowParamOf(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	param: FactoryParam,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): RowParam {
	const nodeStorage = storageNodeOf(node);
	const strictType = param.rowStrictType ?? param.strictType;
	return {
		label: param.label,
		strictType: param.admitsNodes ? admitNodes(strictType) : strictType,
		strictOptional: param.optional,
		looseType: param.rowLooseType ?? param.looseType,
		looseOptional: param.rowLooseOptional ?? param.optional,
		...(spellingTypeOf(nodeStorage, nodeMap, kindEntries) === undefined ? {} : { trailing: `options?: ${optionsTypeOf(node)}` })
	};
}

function leafBuiltTypeSurface(
	node: AssembledNode,
	params: readonly Parameter[],
	textType: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): BuiltTypeSurface {
	return {
		mainType: undefined,
		members: [
			`  readonly $type: ${kindDiscriminantType(node.kind, nodeMap, kindEntries)};`,
			`  $text(): ${textType};`
		],
		setters: [],
		buildArgs: paramsToTuple(params),
		looseArgs: paramsToTuple(params),
		maxArgs: 1
	};
}

export function builtTypeSurfaceOf(
	node: AssembledNode,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): BuiltTypeSurface | undefined {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledList) return listBuiltTypeSurface(node as AssembledList | AssembledAlias<AssembledList>, nodeMap, kindEntries);
	if (isSlotBearingCompound(nodeStorage)) return fieldCarryingBuiltTypeSurface(node as FieldCarryingNode | AssembledAlias<FieldCarryingNode>, nodeStorage.slots, nodeMap, kindEntries);
	switch (node.modelType) {
		case 'alias':
			return node.storageNode.modelType === 'pattern' ? leafBuiltTypeSurface(node, leafTextParams(node), 'string', nodeMap, kindEntries) : undefined;
		case 'pattern':
			return leafBuiltTypeSurface(node, leafTextParams(node), 'string', nodeMap, kindEntries);
		default:
			return undefined;
	}
}

function buildableSpellingType(slot: AssembledNonterminal): string | undefined {
	return buildableMembersOf(slot)?.map((member) => asciiJson(member)).join(' | ');
}

export function constructionChildElementType(
	node: { children: readonly AssembledNonterminal[] },
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string {
	const [sole] = node.children;
	const spelled = node.children.length === 1 && sole !== undefined ? buildableSpellingType(sole) : undefined;
	if (spelled !== undefined) return spelled;
	const base = childElementType(node, nodeMap, kindEntries);
	const admitted = admittedTypes(node.children, nodeMap, kindEntries);
	return admitted.length === 0 ? base : `(${[base, ...admitted].join(' | ')})`;
}

export function constructionFieldElementType(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	narrowing: FoldNarrowing = foldNarrowingsOf(nodeMap, kindEntries)
): string {
	const spelled = buildableSpellingType(f);
	if (spelled !== undefined) return spelled;
	const type = withAdmittedTypes(fieldElementType(f, nodeMap, kindEntries, narrowing), f, nodeMap, kindEntries);
	const shape = slotNumberShape(f);
	return shape === undefined ? type : `${type} | ${numberInputType(shape)}`;
}

export function fieldElementType(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	narrowing: FoldNarrowing = foldNarrowingsOf(nodeMap, kindEntries)
): string {
	const literals = slotLiteralValues(f);
	const kindNames = slotKindNames(f);

	if (literals.length > 0 && kindNames.length === 0 && f.registeredOption !== 'choice') {
		return literals.map((v) => asciiJson(v)).join(' | ');
	}
	if (kindNames.length === 0 && literals.length === 0) return 'string';

	const slotInfo = resolveFieldStorageInfo(f, nodeMap);
	const folds = foldPositionTypes(f.values, narrowing, nodeMap, kindEntries, 'T.');
	const parts: string[] = [];
	for (const value of f.values) {
		const storage = valueStorageOf(value, nodeMap);
		if (storage === undefined) continue;
		if (storage.via === 'node') {
			const members = folds.get(`T.${storage.typeName}`);
			if (members !== undefined) {
				parts.push(...members);
				continue;
			}
			parts.push(storage.missing ? `T.${storage.typeName}` : nodeTypeText(storage.kind, storage.typeName, nodeMap, 'T.', (member) => foldMemberTypeText(member, nodeMap, kindEntries, narrowing, 'T.')));
			continue;
		}
		for (const text of textStoragesOf(storage)) {
			parts.push(valueKindIdExpr(text, slotInfo, kindEntries) ?? asciiJson(text.text));
		}
	}
	return [...new Set(parts)].join(' | ');
}

function delimiterType(list: {
	readonly leadingDelimiter: 'mandatory' | 'optional' | 'none';
	readonly trailingDelimiter: 'mandatory' | 'optional' | 'none';
}): TypeExpression {
	return unionType(
		delimiterMembersFor(list).map((member) => {
			const dot = member.lastIndexOf('.');
			return qualifiedIdentifier(member.slice(0, dot), member.slice(dot + 1));
		})
	);
}

const delimiterUnionFor = (list: Parameters<typeof delimiterType>[0]): string => printTypeExpression(delimiterType(list));

interface FactoryParam {
	readonly label: string;
	readonly optional: boolean;
	readonly rest: boolean;
	readonly strictType: string;
	readonly looseType: string;
	readonly openItems?: OpenItems;
	readonly rowStrictType?: string;
	readonly rowLooseType?: string;
	readonly rowLooseOptional?: boolean;
	readonly defaultValue?: string;
	readonly admitsNodes?: true;
	readonly generic?: RefusingParams;
}

interface FactorySurfaceFields {
	readonly spreadFacts: ReturnType<typeof soleSlotFacts> | null;
	readonly singleField: AssembledNonterminal | undefined;
	readonly params: readonly Parameter[];
	readonly rowParams: readonly Parameter[];
	readonly rowLooseParams: readonly Parameter[];
	readonly generic?: RefusingParams;
	readonly arity: number | undefined;
	readonly elementType?: string;
	readonly directParamType?: string;
	readonly directParamOptional: boolean;
	readonly configType?: string;
	readonly refineDefault?: BuilderForm;
	readonly opt: '' | '?';
	readonly spellingType?: string;
	readonly leadingOptions?: LeadingOptions;
	readonly optionsParam?: true;
}

interface ParamFactorySurface extends FactorySurfaceFields {
	readonly nullary?: undefined;
	readonly param: FactoryParam;
}

interface NullaryFactorySurface extends FactorySurfaceFields {
	readonly nullary: true;
	readonly param?: undefined;
	readonly spreadFacts: null;
	readonly leadingOptions?: undefined;
}

type FactorySurface = ParamFactorySurface | NullaryFactorySurface;

function parameterOf(param: FactoryParam, type: string): Parameter {
	return {
		label: param.label,
		optional: param.optional && !param.rest && param.defaultValue === undefined,
		rest: param.rest,
		type,
		...(param.defaultValue === undefined ? {} : { initializer: param.defaultValue })
	};
}

function renderSurfaceParams(param: FactoryParam): {
	params: Parameter[];
	rowParams: Parameter[];
	rowLooseParams: Parameter[];
	generic?: RefusingParams;
	arity: number | undefined;
} {
	const strict = (type: string): string => (param.admitsNodes ? admitNodes(type) : type);
	return {
		...(param.generic === undefined ? {} : { generic: param.generic }),
		arity: param.rest ? undefined : 1,
		params: [parameterOf(param, strictParamType(param))],
		rowParams: [parameterOf(param, strict(param.rowStrictType ?? param.strictType))],
		rowLooseParams: [
			parameterOf({ ...param, optional: param.rowLooseOptional ?? param.optional }, param.rowLooseType ?? param.looseType)
		]
	};
}

function dataParamOf(param: FactoryParam): DataParam {
	const type = strictParamType(param);
	return { name: param.label, type: param.optional && param.defaultValue === undefined ? `(${type}) | undefined` : type };
}

function strictParamType(param: FactoryParam): string {
	return param.admitsNodes ? admitNodes(param.strictType) : param.strictType;
}

function refusingWhole(param: FactoryParam, node: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): FactoryParam {
	return { ...param, generic: refusingParam(param.label, strictParamType(param), { optional: param.optional, rest: param.rest, ...refusedWordsAt(node, slot, nodeMap, kindEntries) }) };
}

function refusedWordsAt(node: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): { readonly declared?: TypeExpression } {
	return wordSiteOf(slot, nodeMap, kindEntries) === undefined ? {} : { declared: genericType('RefusedWordsAt', qualifiedIdentifier('T', node.typeName), literalType(slot.propertyName)) };
}

function slotTypeParam(slot: AssembledNonterminal): string {
	return `${slot.propertyName.charAt(0).toUpperCase()}${slot.propertyName.slice(1)}Slot`;
}

function foldConfigSlots(node: FieldCarryingNode, nodeMap: NodeMap): readonly AssembledNonterminal[] {
	return node.configSlots.filter((slot) => storesNodes(resolveFieldStorageInfo(slot, nodeMap)) || foldedKindsDifferAt(node, slot));
}

function refusedConfigSlots(node: FieldCarryingNode, nodeMap: NodeMap): readonly AssembledNonterminal[] {
	const held = foldConfigSlots(node, nodeMap);
	return node.configSlots.filter((slot) => held.includes(slot) || resolveFieldStorageInfo(slot, nodeMap).kind === 'count');
}

function foldedKindsDifferAt(node: FieldCarryingNode, slot: AssembledNonterminal): boolean {
	return (node.foldedKinds ?? []).some((kind) => (storageNodeOf(kind).slots.find(({ name }) => name === slot.name)?.values.length ?? 0) < slot.values.length);
}

function refusingSlots(
	param: FactoryParam,
	nodeType: string,
	configType: string,
	numeric: { readonly typeParam: TypeParameter; readonly type: string } | undefined,
	slots: readonly AssembledNonterminal[],
	defaulted: boolean,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): RefusingParams | undefined {
	if (slots.length === 0 && numeric === undefined) return undefined;
	const slotParams = slots.map((slot) => ({ key: slot.propertyName, name: slotTypeParam(slot), constraint: `${configType}[${asciiJson(slot.propertyName)}]`, required: isRequired(slot) }));
	const words = slots.some((slot) => wordSiteOf(slot, nodeMap, kindEntries) !== undefined) ? `, ${nodeType}` : '';
	const refusing = `RefusingConfig<${param.strictType}, { ${slotParams.map(({ key, name }) => `${quoteKey(key)}: ${name}`).join('; ')} }${words}>`;
	const defaultOf = (required: boolean, constraint: TypeExpression): { readonly default?: TypeExpression } => (!defaulted ? {} : { default: required ? constraint : predefinedType('undefined') });
	return {
		typeParams: [...(numeric === undefined ? [] : [numeric.typeParam]), ...slotParams.map(({ name, constraint, required }) => ({ name, constraint: verbatimType(constraint), ...defaultOf(required, verbatimType(constraint)) }))],
		params: [parameterOf(param, numeric === undefined ? refusing : slotParams.length === 0 ? numeric.type : `${numeric.type} & ${refusing}`)]
	};
}

export function foldSlotsOf(node: AssembledNode, nodeMap: NodeMap): readonly AssembledNonterminal[] {
	if (node.foldedKinds === undefined) return [];
	const storage = storageNodeOf(node);
	if (!(storage instanceof AssembledList)) return isAuthoredCompound(storage) ? foldConfigSlots(storage, nodeMap) : [];
	const items = storage.slots.length === 1 ? canonicalSeparatedListField(storage) : undefined;
	return items === undefined ? [] : [items];
}

export type FoldInput =
	| { readonly shape: 'slots'; readonly reads: readonly { readonly slot: AssembledNonterminal; readonly param: string }[] }
	| { readonly shape: 'config'; readonly param: string; readonly direct?: AssembledNonterminal }
	| { readonly shape: 'value'; readonly param: string }
	| { readonly shape: 'items'; readonly param: string; readonly options: readonly string[]; readonly keyed: boolean };

export function foldBuiltType(node: AssembledNode, input: FoldInput, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | undefined {
	const [first] = foldSlotsOf(node, nodeMap);
	if (first === undefined) return undefined;
	const id = kindDiscriminantExpr(node.kind, nodeMap, kindEntries);
	const slot = asciiJson(first.propertyName);
	const selfHeld = holdsOwnKind(node, nodeMap);
	const valueAt = (param: string, key: string): string => `FoldGiven<${param}, ${id}, ${key}${selfHeld ? ', true' : ''}>`;
	const given = ((): string => {
		switch (input.shape) {
			case 'slots':
				return `{ ${input.reads.map((read) => `readonly ${quoteKey(read.slot.propertyName)}: ${read.param}`).join('; ')} }`;
			case 'config':
				return input.direct === undefined ? input.param : valueAt(input.param, asciiJson(input.direct.propertyName));
			case 'value':
				return valueAt(input.param, slot);
			case 'items': {
				const options = input.options.length === 0 ? 'false' : input.options.map((key) => asciiJson(key)).join(' | ');
				return `FoldItems<${input.param}, ${id}, ${slot}, ${options}, ${input.keyed}${selfHeld ? ', true' : ''}>`;
			}
		}
	})();
	return `FoldBuilt<${given}, ${id}, T.FoldFacts>`;
}

export function foldItemsBuiltType(node: AssembledNode, items: AssembledNode, keyed: boolean, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | undefined {
	const storage = storageNodeOf(items);
	const options = storage instanceof AssembledList ? listOptionKeys(separatedListSurface(storage, nodeMap, kindEntries)) : (leadingOptionsOf(items, nodeMap)?.keys ?? []);
	return foldBuiltType(node, { shape: 'items', param: refusingTypeParam(true), options, keyed }, nodeMap, kindEntries);
}

function foldReadsOf(node: FieldCarryingNode, surface: FactorySurface, nodeMap: NodeMap): readonly { readonly slot: AssembledNonterminal; readonly param: string }[] {
	if (surface.spreadFacts) return [{ slot: surface.spreadFacts.slot, param: refusingTypeParam(surface.spreadFacts.multiple) }];
	if (surface.singleField !== undefined) return [{ slot: surface.singleField, param: refusingTypeParam(false) }];
	return foldConfigSlots(node, nodeMap).map((slot) => ({ slot, param: slotTypeParam(slot) }));
}

interface OverloadParams {
	readonly params: readonly Parameter[];
	readonly optionsParam?: true;
	readonly valueForm?: true;
}

function publicParams(surface: {
	readonly params: readonly Parameter[];
	readonly generic?: RefusingParams;
	readonly optionsParam?: true;
	readonly param?: FactoryParam;
}): RefusingParams {
	const declared = surface.generic ?? plainParams(surface.params);
	return {
		...declared,
		...(surface.optionsParam === true ? { optionsParam: true as const } : {}),
		...(surface.param?.label === 'value' ? { valueForm: true as const } : {})
	};
}

function declarationOf(declared: RefusingParams): RefusingParams {
	return { ...declared, params: declaredParameters(declared.params) };
}

function ledByOptions(optionsType: string, declared: RefusingParams): RefusingParams {
	return { ...declared, params: withLeadingOptions(optionsType, declared.params), optionsParam: true };
}

function coercedChildElementType(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	const elementType = childElementType({ children: [slot] }, nodeMap, kindEntries);
	return resolvesLooseInput(slot, nodeMap) ? looseElementType(elementType, slot, nodeMap) : elementType;
}

function paramsToTuple(params: readonly Parameter[]): string {
	return `[${parameterListText(declaredParameters(params))}]`;
}

function admitNodes(type: string): string {
	return `Admit<${type}>`;
}

function looseValueOf(elementType: string, nodes?: string, beside?: string): string {
	const given = beside === undefined ? (nodes === undefined ? [] : [nodes]) : [nodes ?? 'unknown', beside];
	return `LooseValue<${[elementType, 'T.LeafScalarMap', 'T.LeafStringMap', 'T.NamespaceMap', ...given].join(', ')}>`;
}

function looseSeatOf(element: (slot: AssembledNonterminal) => string, owner: AssembledNode, whole: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): (slot: AssembledNonterminal) => string {
	const held = element(whole);
	return (slot) => {
		const own = element(slot);
		return looseSlotOf(own, owner, slot, nodeMap, kindEntries, own === held ? undefined : held);
	};
}

function looseSlotOf(elementType: string, owner: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], beside?: string): string {
	const array = defaultArrayKind(slot, nodeMap);
	const taken = bareNodesType(owner.kind, slot, nodeMap, kindEntries);
	const nodes = taken === undefined ? undefined : isFoldedCopy(owner) ? printTypeExpression(taken) : `BareNodesAt<T.${owner.typeName}, ${asciiJson(slot.name)}>`;
	return looseValueOf(array === undefined ? elementType : `${elementType} | ${printTypeExpression(bareArrayType(slot, array, nodeMap, kindEntries, foldNarrowingsOf(nodeMap, kindEntries), 'T.'))}`, nodes, beside);
}

function looseNodeOf(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], own = `T.${node.typeName}.Loose`): string {
	return node.foldedInto === undefined ? own : looseValueOf(foldMemberTypeText(node, nodeMap, kindEntries, foldNarrowingsOf(nodeMap, kindEntries), 'T.'));
}

const looseListOf = (node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string =>
	looseNodeOf(node, nodeMap, kindEntries, `Admit<T.${node.typeName}> | T.${node.typeName}.LooseConfig`);

function registeredSlotSource(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	slot: AssembledNonterminal,
	hasConfig: boolean,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string {
	if (slot.registeredOption === 'choice') {
		return storedSlotValueExpr(slot, blankFromInput(hasBlankArm(slot), `options?.${slot.propertyName}`), nodeMap, kindEntries, node.typeName, true);
	}
	const value =
		slot.delimiterRole !== undefined || slot.optionDefaultArm === undefined
			? `options?.${slot.propertyName}`
			: `options?.${slot.propertyName} ?? ${asciiJson(slot.optionDefaultArm)}`;
	const present = (hasConfig ? presencePeersOf(node, slot) : []).map((peer) => `config.${peer.propertyName} !== undefined`);
	return present.length === 0 ? value : `(${present.join(' || ')}) ? (${value}) : undefined`;
}

function presencePeersOf(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, slot: AssembledNonterminal): AssembledNonterminal[] {
	if (slot.registeredOption === 'choice') return [];
	return (optionalGroupPeers(node, slot.name) ?? [])
		.map((name) => storageNodeOf(node).slots.find((candidate) => candidate.name === name))
		.filter((peer): peer is AssembledNonterminal => peer !== undefined && peer.registeredOption === undefined);
}

export function omitRegisteredType(type: TypeExpression, node: { readonly slots: readonly AssembledNonterminal[] }, omitter: 'OmitEach' | 'OmitRegistered' = 'OmitEach'): TypeExpression {
	const keys = optionKeysOf(node);
	return keys.length === 0 ? type : genericType(omitter, type, unionType(keys.map((key) => literalType(key))));
}

export function omitRegistered(type: string, node: { readonly slots: readonly AssembledNonterminal[] }, omitter: 'OmitEach' | 'OmitRegistered' = 'OmitEach'): string {
	return printTypeExpression(omitRegisteredType(verbatimType(type), node, omitter));
}

export function spellingKeysOf(node: { readonly slots: readonly AssembledNonterminal[] }): readonly string[] {
	const preference = delimiterPreferenceOf(node);
	return [...registeredSlots(node), ...(preference === undefined ? [] : [preference.facet])].map((slot) => slot.propertyName);
}

export function spellingTypeExpression(node: { readonly slots: readonly AssembledNonterminal[] }, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression | undefined {
	const preference = delimiterPreferenceOf(node);
	const registered = [...registeredSlots(node), ...(preference === undefined ? [] : [preference.facet])];
	if (registered.length === 0) return undefined;
	return objectType(
		registered.map((slot) => {
			const element = verbatimType(constructionFieldElementType(slot, nodeMap, kindEntries));
			return { name: propertyName(slot.propertyName), readonly: true, optional: true, type: hasBlankArm(slot) ? unionType([element, literalType(null)]) : element };
		})
	);
}

export function spellingTypeOf(node: { readonly slots: readonly AssembledNonterminal[] }, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | undefined {
	const type = spellingTypeExpression(node, nodeMap, kindEntries);
	return type === undefined ? undefined : printTypeExpression(type);
}

function resolveFactorySurface(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): FactorySurface {
	const nodeStorage = storageNodeOf(node);
	const surface = resolveConfigFactorySurface(node, nodeMap, kindEntries);
	if (surface.nullary === true) return surface;
	const spellingType = spellingTypeOf(nodeStorage, nodeMap, kindEntries);
	if (spellingType === undefined) {
		const forwarded = forwardedOptionsTarget(node, nodeMap);
		return forwarded === undefined ? surface : withTrailingOptions(surface, optionsTypeOf(forwarded));
	}
	const leadingOptions = leadingOptionsOf(node, nodeMap);
	if (leadingOptions !== undefined) return { ...surface, spellingType, leadingOptions };
	return { ...withTrailingOptions(surface, optionsTypeOf(node)), spellingType };
}

function withTrailingOptions(surface: FactorySurface, optionsType: string): FactorySurface {
	const trailing: Parameter = { label: 'options', optional: true, type: optionsType };
	return {
		...surface,
		params: [...surface.params, trailing],
		...(surface.generic === undefined ? {} : { generic: withTrailingParam(surface.generic, trailing) }),
		rowParams: [...surface.rowParams, trailing],
		rowLooseParams: [...surface.rowLooseParams, trailing],
		arity: surface.arity === undefined ? undefined : surface.arity + 1,
		optionsParam: true
	};
}

function seatedElementOf(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ((row: 'BuildArgs' | 'LooseArgs', own: string, slot: AssembledNonterminal) => string) | undefined {
	const seated = emittedElementsSeats(node, nodeMap, kindEntries);
	if (seated.length === 0) return undefined;
	return (row, own, slot) => `(${[own, ...seated.filter((seat) => slotKindNames(slot).includes(seat.group.kind)).map((seat) => `T.${seat.group.typeName}.${row}[0]`)].join(' | ')})`;
}

function spreadElementType(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	return constructionChildElementType({ children: [slot] }, nodeMap, kindEntries);
}

function resolveConfigFactorySurface(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): FactorySurface {
	const nodeStorage = storageNodeOf(node);
	const { spreadFacts, singleField } = factoryArgumentsOf(node, nodeMap);
	if (spreadFacts) {
		const elementType = spreadElementType(spreadFacts.slot, nodeMap, kindEntries);
		const looseChild = childElementType({ children: [spreadFacts.slot] }, nodeMap, kindEntries);
		if (spreadFacts.multiple) {
			const looseSeats = [(s: AssembledNonterminal) => childElementType({ children: [s] }, nodeMap, kindEntries), (s: AssembledNonterminal) => coercedChildElementType(s, nodeMap, kindEntries)].map((typeOf) =>
				looseSeatOf((s) => withHoles(spreadFacts.slot, typeOf(s)), node, spreadFacts.slot, nodeMap, kindEntries)
			);
			const looseElementOf = (s: AssembledNonterminal): string => [...new Set(looseSeats.map((seat) => seat(s)))].join(' | ');
			const { nonEmpty } = spreadFacts;
			const strictOf = (s: AssembledNonterminal): string => spreadElementType(s, nodeMap, kindEntries);
			const seated = seatedElementOf(node, nodeMap, kindEntries);
			const rowLooseElement = (s: AssembledNonterminal): string => (seated === undefined ? looseElementOf(s) : seated('LooseArgs', looseElementOf(s), s));
			const param = refusingWhole(
				{
					label: 'children',
					optional: false,
					rest: true,
					strictType: slotItemsTypeOf(spreadFacts.slot, (s) => withHoles(spreadFacts.slot, nonEmpty ? admitNodes(strictOf(s)) : strictOf(s))),
					openItems: openItemsOver(spreadFacts.slot, (s) => withHoles(spreadFacts.slot, admitNodes(strictOf(s)))),
					...(seated === undefined ? {} : { rowStrictType: slotItemsTypeOf(spreadFacts.slot, (s) => withHoles(spreadFacts.slot, seated('BuildArgs', admitNodes(strictOf(s)), s))) }),
					looseType: slotItemsTypeOf(spreadFacts.slot, looseElementOf),
					rowLooseType: `${slotItemsTypeOf(spreadFacts.slot, rowLooseElement)} | [${looseListOf(node, nodeMap, kindEntries)}]`,
					...(nonEmpty ? {} : { admitsNodes: true as const })
				},
				node,
				spreadFacts.slot,
				nodeMap,
				kindEntries
			);
			return {
				spreadFacts,
				singleField,
				param,
				...renderSurfaceParams(param),
				elementType,
				directParamOptional: false,
				opt: ''
			};
		}
		const param = refusingWhole(
			{
				label: 'child',
				optional: !spreadFacts.required,
				rest: false,
				strictType: elementType,
				looseType: looseSlotOf(looseChild, node, spreadFacts.slot, nodeMap, kindEntries),
				rowLooseType: looseNodeOf(node, nodeMap, kindEntries),
				rowLooseOptional: !spreadFacts.required || nodeStorage.argumentOptional(nodeMap),
				admitsNodes: true
			},
			node,
			spreadFacts.slot,
			nodeMap,
			kindEntries
		);
		return {
			spreadFacts,
			singleField,
			param,
			...renderSurfaceParams(param),
			elementType,
			directParamType: elementType,
			directParamOptional: !spreadFacts.required,
			opt: spreadFacts.required ? '' : '?'
		};
	}
	if (singleField) {
		const baseType = constructionChildElementType({ children: [singleField] }, nodeMap, kindEntries);
		const singleShape = slotNumberShape(singleField);
		const withNumber = (type: string): string => (singleShape === undefined ? type : `${type} | ${numberInputType(singleShape)}`);
		const elemType = withNumber(baseType);
		const directOptional = !isRequired(singleField) || holdsFixedText(singleField);
		const optional = slotFilledWhenOmitted(singleField, nodeMap);
		const valueParam: FactoryParam = {
			label: 'value',
			optional,
			rest: false,
			strictType: elemType,
			looseType: looseSlotOf(withNumber(childElementType({ children: [singleField] }, nodeMap, kindEntries)), node, singleField, nodeMap, kindEntries),
			rowLooseType: looseNodeOf(node, nodeMap, kindEntries),
			rowLooseOptional: optional || nodeStorage.argumentOptional(nodeMap),
			admitsNodes: true
		};
		const param: FactoryParam =
			singleShape === undefined
				? refusingWhole(valueParam, node, singleField, nodeMap, kindEntries)
				: {
						...valueParam,
						generic: {
							typeParams: [{ name: 'N', const: true, constraint: verbatimType(`string | ${numberInputType(singleShape)}`) }],
							params: [parameterOf(valueParam, admitNodes(`${baseType} | (${numericLiteralArgument(singleShape)})`))]
						}
					};
		return {
			spreadFacts,
			singleField,
			param,
			...renderSurfaceParams(param),
			directParamType: elemType,
			directParamOptional: directOptional,
			opt: optional ? '?' : ''
		};
	}
	const configType = resolveConfigType(node, nodeMap.refineForms?.has(node.kind) ?? false);
	if (classifyFactoryShape(node, nodeMap) === 'nullary') {
		return { nullary: true, spreadFacts: null, singleField, params: [], rowParams: [], rowLooseParams: [{ label: 'input', optional: true, type: looseNodeOf(node, nodeMap, kindEntries) }], arity: 0, configType, directParamOptional: false, opt: '' };
	}
	const slots = nodeStorage.slots;
	const opt = nodeStorage.argumentOptional(nodeMap) ? '?' : '';
	const hasConfigReads = slots.length > 0;
	const allOptional = opt === '?' && hasConfigReads;
	const widen = (type: string): string => widenSlotInputs(type, node, nodeMap, kindEntries);
	const declaredDefault = defaultFormOf(node, nodeMap);
	const publicConfigType = declaredDefault === undefined ? configType : omittableWithDefault(configType, pinnedPropertiesOf(declaredDefault));
	const strictType = allOptional ? `Partial<${widen(publicConfigType)}>` : widen(publicConfigType);
	const rowConfig = omitRegistered(`ConfigOf<T.${node.typeName}>`, nodeStorage, 'OmitRegistered');
	const rowConfigType =
		declaredDefault === undefined
			? rowConfig
			: omittableWithDefault(rowConfig, pinnedPropertiesOf(declaredDefault));
	const numericSlots = numericConfigSlots(node);
	const configParam: FactoryParam = {
		label: 'config',
		optional: opt === '?',
		rest: false,
		strictType,
		looseType: looseNodeOf(node, nodeMap, kindEntries),
		rowStrictType: allOptional ? `Partial<${widen(rowConfigType)}>` : widen(rowConfigType),
		...(allOptional ? { defaultValue: '{}' } : {})
	};
	const generic = refusingSlots(
		configParam,
		`T.${node.typeName}`,
		configType,
		numericSlots === undefined ? undefined : { typeParam: { name: 'C', const: true, constraint: verbatimType(strictType) }, type: `C & NumericConfig<C, ${typeText(numericSlots)}> & ${typeText(refuseUndeclared('C', strictType))}` },
		refusedConfigSlots(nodeStorage, nodeMap),
		nodeStorage.foldedKinds !== undefined,
		nodeMap,
		kindEntries
	);
	const param: FactoryParam = generic === undefined ? configParam : { ...configParam, generic };
	return {
		spreadFacts,
		singleField,
		param,
		...renderSurfaceParams(param),
		configType,
		refineDefault: declaredDefault,
		directParamOptional: false,
		opt
	};
}

interface ForwardedConstruction {
	readonly target: string;
	readonly targetParams: readonly Parameter[] | undefined;
	readonly overloads: readonly RefusingParams[];
	readonly rows: readonly string[];
	readonly hasOwnOptions: boolean;
	readonly optionsOnly: boolean;
}

function overloadKey(declared: RefusingParams): string {
	return JSON.stringify({ ...declared, params: parameterListText(declared.params) });
}

const OPTION_CHAIN_MAX_HOPS = 8;

function refuseOptionDepth(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, nodeMap: NodeMap): void {
	const owns = (n: AssembledNode): boolean => registeredSlots(storageNodeOf(n)).length > 0;
	const next = (n: AssembledNode): AssembledNode | undefined => {
		const kind = forwardedTargetKind(n, nodeMap);
		const child = kind === null ? undefined : nodeMap.nodes.get(kind);
		return child === undefined || classifyFactoryShape(child, nodeMap) === 'spread' ? undefined : child;
	};
	const refuse = (message: string, details: Readonly<Record<string, string>>): never => {
		throw emitShapeFailure({ code: 'option-chain-depth', ownerKind: node.kind, message, details: { ...details } });
	};
	if (owns(node)) {
		let hop = next(node);
		for (let hops = 1; hop !== undefined && hops < OPTION_CHAIN_MAX_HOPS; hops++) {
			if (owns(hop)) {
				refuse(
					`${node.kind} carries its own options and forwards to ${hop.kind}, which takes options too; two option bags on one chain are not supported`,
					{ owner: hop.kind }
				);
			}
			hop = next(hop);
		}
		return;
	}
	let hop = next(node);
	for (let hops = 1; hop !== undefined && hops < OPTION_CHAIN_MAX_HOPS; hops++) {
		if (owns(hop)) {
			if (hops >= 2) {
				refuse(
					`${node.kind} forwards its options ${hops} hops to ${hop.kind}, which takes them; options are supported one hop from the forwarder`,
					{ owner: hop.kind, hops: String(hops) }
				);
			}
			const after = next(hop);
			if (after !== undefined && storageNodeOf(after).modelType === 'pattern') {
				refuse(
					`${node.kind} forwards its options to ${hop.kind}, which forwards into the pattern ${after.kind}; the pattern cannot take the options`,
					{ owner: hop.kind, pattern: after.kind }
				);
			}
			return;
		}
		hop = next(hop);
	}
}

function listMayBeLeftOut(node: AssembledNode, nodeMap: NodeMap): boolean {
	const slot = soleSlotFacts(node, nodeMap)?.slot;
	const chain = slot === undefined ? undefined : wrapperChainFor(nodeMap, node.kind, slot.name);
	return chain !== undefined && chainReadsAsList(nodeMap, chain, slot!) && !alwaysHeld(chain, slot!);
}

const itemFormsOf = (label: string, { items, array }: OpenItems, refused: ReturnType<typeof refusedWordsAt>): readonly { readonly params: readonly Parameter[]; readonly declared: RefusingParams }[] => [
	{ params: [{ label, rest: true, type: items }], declared: refusingParam(label, items, { rest: true, ...refused }) },
	{ params: [{ label, type: array }], declared: refusingParam(label, array, refused) }
];

const openTypesOf = ({ param }: Pick<FactorySurface, 'param'>): readonly OpenItems[] => (param?.openItems === undefined || param.openItems.items === strictParamType(param) ? [] : [param.openItems]);

const openFormsOf = (node: AssembledNode, surface: FactorySurface | undefined, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ReturnType<typeof itemFormsOf> =>
	surface === undefined ? [] : openTypesOf(surface).flatMap((open) => itemFormsOf(surface.param!.label, open, surface.spreadFacts === null ? {} : refusedWordsAt(node, surface.spreadFacts.slot, nodeMap, kindEntries)));

function openItemsOf(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly OpenItems[] {
	if (!listMayBeLeftOut(node, nodeMap)) return [];
	return constructorKindsOf(node, nodeMap, kindEntries).flatMap((kind) => {
		if (storageNodeOf(kind) instanceof AssembledList) return [separatedListSurface(kind as AssembledList | AssembledAlias<AssembledList>, nodeMap, kindEntries).openItems];
		return isAuthoredCompound(kind) ? openTypesOf(resolveFactorySurface(kind, nodeMap, kindEntries)) : [];
	});
}

function forwardedConstruction(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	surface: FactorySurface,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): ForwardedConstruction | null {
	const nodeStorage = storageNodeOf(node);
	refuseOptionDepth(node, nodeMap);
	const target = forwardedConstructorTarget(node, nodeMap, kindEntries);
	if (target === null) return null;
	const targetNode = nodeMap.nodes.get(target)!;
	const withheld = registeredSlots(nodeStorage).length > 0 && restForwardTarget(node, nodeMap, kindEntries) !== null;
	const forwardedOptions = forwardedOptionsTarget(node, nodeMap);
	const trailingOptionsType =
		forwardedOptions !== undefined
			? optionsTypeOf(forwardedOptions)
			: spellingTypeOf(nodeStorage, nodeMap, kindEntries) === undefined
				? undefined
				: optionsTypeOf(node);
	const trailingParameter: Parameter | undefined = trailingOptionsType === undefined ? undefined : { label: 'options', optional: true, type: trailingOptionsType };
	const trailingOptions = trailingParameter === undefined ? undefined : parameterListText([trailingParameter]);
	const leftOut = listMayBeLeftOut(node, nodeMap);
	const targets = forwardedKindsOf(node, nodeMap, kindEntries).map((held) => ({
		held,
		surface: constructorSurface(held, held, nodeMap, kindEntries, leftOut),
		chained: constructorKindsOf(held, nodeMap, kindEntries).map((end) => constructorSurface(held, end, nodeMap, kindEntries, leftOut))
	}));
	const built = targets.every(({ surface: held }) => held !== undefined);
	const targetParams = targets[0]!.surface?.params;
	const trailingFor = (entry: Pick<OverloadParams, 'optionsParam' | 'valueForm'>): Parameter | undefined =>
		entry.optionsParam === true || (forwardedOptions !== undefined && entry.valueForm === true) ? undefined : trailingParameter;
	const surfaceOverloads = (surfaceOf: ConstructorSurface, trailing?: (entry: OverloadParams) => Parameter | undefined): readonly (readonly Parameter[])[] =>
		(surfaceOf?.paramsOverloads ?? (surfaceOf?.params === undefined ? [] : [{ params: surfaceOf.params, optionsParam: surfaceOf.optionsParam }])).map((entry) => {
			const extra = trailing?.(entry);
			return extra === undefined ? entry.params : [...entry.params, extra];
		});
	const inOneArray = (entry: OverloadParams): boolean => entry.optionsParam !== true && entry.params.length === 1 && entry.params[0]!.rest !== true;
	const arrays = !withheld || !leftOut ? [] : targets.flatMap(({ chained }) => chained.flatMap((end) => (end === undefined || end.paramsOverloads === undefined ? [] : [end])));
	const targetOverloads = withheld
		? arrays.flatMap((end) => surfaceOverloads({ ...end, paramsOverloads: end.paramsOverloads!.filter(inOneArray) }, trailingFor))
		: !built
			? undefined
			: [...new Map(targets.flatMap(({ surface: held, chained }) => [...surfaceOverloads(held), ...chained.flatMap((end) => surfaceOverloads(end, trailingFor))]).map((list) => [parameterListText(list), list])).values()];
	const withTrailing = (entry: RefusingParams): RefusingParams => {
		const extra = trailingFor(entry);
		return extra === undefined ? entry : withTrailingParam(entry, extra);
	};
	const targetDeclarations = withheld
		? arrays.flatMap((end) => end.declarations.filter(inOneArray).map(withTrailing))
		: !built
			? undefined
			: [
					...new Map(
						targets
							.flatMap(({ held, surface: own, chained }) => {
								const forwarding = isAuthoredCompound(held) ? forwardedConstruction(held, resolveFactorySurface(held, nodeMap, kindEntries), nodeMap, kindEntries)?.overloads : undefined;
								return forwarding?.map(withTrailing) ?? [...own!.declarations, ...chained.flatMap((end) => (end?.declarations ?? []).map(withTrailing))];
							})
							.map((entry) => [overloadKey(entry), entry])
					).values()
				];
	const ownSurface = forwardedOptionsTarget(node, nodeMap) === undefined ? surface : resolveConfigFactorySurface(node, nodeMap, kindEntries);
	const ordered = <E>(all: readonly E[], paramsOf: (entry: E) => string): E[] => [
		...all.filter((entry) => paramsOf(entry) === ''),
		...all.filter((entry) => paramsOf(entry) !== '')
	];
	const rows = ordered([ownSurface.rowParams, ...(targetOverloads ?? [[{ label: 'args', rest: true, type: heldArgumentsType(nodeStorage.soleSlot!, targetNode, 'BuildArgs', nodeMap, kindEntries) }]])], parameterListText).map(paramsToTuple);
	return {
		target,
		targetParams,
		hasOwnOptions: spellingTypeOf(nodeStorage, nodeMap, kindEntries) !== undefined,
		optionsOnly: trailingOptions !== undefined && (targetDeclarations ?? []).some((entry) => parameterListText(entry.params) === trailingOptions),
		overloads: ordered(
			[publicParams(ownSurface), ...(targetDeclarations ?? [plainParams([{ label: 'args', rest: true, type: `Parameters<typeof ${targetNode.rawFactoryName!}>` }])])].map(declarationOf),
			(declared) => parameterListText(declared.params)
		),
		rows
	};
}

function forwardedFoldType(node: AssembledNode, { typeParams }: RefusingParams, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | undefined {
	const [slot, ...others] = foldSlotsOf(node, nodeMap);
	const [given, ...more] = typeParams;
	if (slot === undefined || others.length > 0 || given === undefined || more.length > 0) return undefined;
	return foldBuiltType(node, { shape: 'slots', reads: [{ slot, param: given.name }] }, nodeMap, kindEntries);
}

export type ArgumentRow = 'BuildArgs' | 'LooseArgs';

function kindsHeldAs(slot: AssembledNonterminal, kind: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly AssembledNode[] {
	const shape = classifyFactoryShape(kind, nodeMap);
	const takesItems = shape === 'elements' || shape === 'spread' || shape === 'forwarded';
	const held = takesItems ? foldHoldingsOf(slot.values, foldNarrowingsOf(nodeMap, kindEntries), new Set(), nodeMap).get(kind) : undefined;
	return held !== undefined && held !== 'whole' && held.every((each) => classifyFactoryShape(each, nodeMap) === shape) ? held : [kind];
}

export function heldArgumentsType(slot: AssembledNonterminal, kind: AssembledNode, row: ArgumentRow, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression {
	return unionType(
		kindsHeldAs(slot, kind, nodeMap, kindEntries).map((held) =>
			held === kind ? qualifiedIdentifier(`T.${kind.typeName}`, row) : verbatimType(builtTypeSurfaceOf(held, nodeMap, kindEntries)![row === 'BuildArgs' ? 'buildArgs' : 'looseArgs'])
		)
	);
}

export function heldNodeCast(slot: AssembledNonterminal, kind: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	return foldPositionsOf(slot.values, foldNarrowingsOf(nodeMap, kindEntries), nodeMap).has(kind) ? ` as unknown as ${admitNodes(fieldElementType(slot, nodeMap, kindEntries))}` : '';
}

export const heldArgumentsText = (...args: Parameters<typeof heldArgumentsType>): string => printTypeExpression(heldArgumentsType(...args));

function forwardedKindsOf(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly AssembledNode[] {
	const kind = forwardedTargetKind(node, nodeMap);
	return kind === null ? [] : kindsHeldAs(soleSlotFacts(node, nodeMap)!.slot, nodeMap.nodes.get(kind)!, nodeMap, kindEntries);
}

function constructorKindsOf(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly AssembledNode[] {
	return forwardedDirectKind(node, nodeMap) === null ? [node] : forwardedKindsOf(node, nodeMap, kindEntries).flatMap((held) => constructorKindsOf(held, nodeMap, kindEntries));
}

function chainParamOptional(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): boolean {
	if (!isAuthoredCompound(node)) return false;
	const surface = resolveFactorySurface(node, nodeMap, kindEntries);
	if (surface.directParamType === undefined) return false;
	return surface.directParamOptional || forwardedKindsOf(node, nodeMap, kindEntries).some((held) => chainParamOptional(held, nodeMap, kindEntries));
}

type ConstructorSurface =
	| {
			params: readonly Parameter[];
			paramsOverloads?: readonly OverloadParams[];
			declarations: readonly RefusingParams[];
			optionsParam?: true;
	  }
	| undefined;

function constructorSurface(from: AssembledNode, target: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], leftOut = false): ConstructorSurface {
	switch (target.modelType) {
		case 'alias':
			return constructorFamilySurface(from, target, target.storageNode.modelType, nodeMap, kindEntries, leftOut);
		default:
			return constructorFamilySurface(from, target, target.modelType, nodeMap, kindEntries, leftOut);
	}
}

function itemsArrayOf(surface: FactorySurface, strict: boolean): { readonly slot: AssembledNonterminal; readonly param: FactoryParam; readonly type: string } | undefined {
	if (surface.spreadFacts === null || !surface.spreadFacts.multiple) return undefined;
	return { slot: surface.spreadFacts.slot, param: surface.param, type: `ListItems<${strict ? strictParamType(surface.param) : surface.param.looseType}>` };
}

function itemsArrayForm(
	node: AssembledNode,
	surface: FactorySurface,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): { readonly params: readonly Parameter[]; readonly declared: RefusingParams; readonly reads: readonly { readonly slot: AssembledNonterminal; readonly param: string }[] } | undefined {
	const array = itemsArrayOf(surface, true);
	if (array === undefined) return undefined;
	return {
		params: [{ label: array.param.label, type: array.type }],
		declared: refusingParam(array.param.label, array.type, refusedWordsAt(node, array.slot, nodeMap, kindEntries)),
		reads: [{ slot: array.slot, param: refusingTypeParam(false) }]
	};
}

function constructorFamilySurface(
	from: AssembledNode,
	target: AssembledNode,
	family: Exclude<ModelType, 'alias'>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	leftOut: boolean
): ConstructorSurface {
	const plain = (params: readonly Parameter[]): readonly RefusingParams[] => [plainParams(params)];
	switch (family) {
		case 'list': {
			const list = separatedListSurface(target as AssembledList | AssembledAlias<AssembledList>, nodeMap, kindEntries);
			const refused = refusedWordsAt(target, canonicalSeparatedListField(storageNodeOf(target) as AssembledList), nodeMap, kindEntries);
			const formsOf = (items: OpenItems) => itemFormsOf('elements', items, refused);
			const forms = formsOf({ items: list.itemsType, array: `ListItems<${list.itemsType}>` });
			const open = leftOut ? formsOf(list.openItems) : [];
			return list.optionsType === undefined
				? { params: forms[0]!.params, paramsOverloads: [...forms, ...open].map(({ params }) => ({ params })), declarations: [...forms, ...open].map(({ declared }) => declared) }
				: {
						params: forms[0]!.params,
						paramsOverloads: [...forms.flatMap(({ params }) => [{ params: withLeadingOptions(list.optionsType!, params), optionsParam: true as const }, { params }]), ...open.map(({ params }) => ({ params }))],
						declarations: [...forms.flatMap(({ declared }) => [ledByOptions(list.optionsType!, declared), declared]), ...open.map(({ declared }) => declared)]
					};
		}
		case 'envelope':
		case 'branch':
		case 'lexedPattern':
		case 'polymorph':
		case 'supertypeEnvelope': {
			if (storageNodeOf(target) instanceof AssembledSupertype) return undefined;
			const surface = resolveFactorySurface(target as AuthoredCompound | AssembledAlias<AuthoredCompound>, nodeMap, kindEntries);
			const [first, ...others] = surface.params;
			const optionalized = chainParamOptional(from, nodeMap, kindEntries) && first !== undefined && !first.rest && !first.optional;
			const declared = publicParams(surface);
			const array = itemsArrayForm(target, surface, nodeMap, kindEntries);
			const forms = [{ params: surface.params, declared }, ...(array === undefined ? [] : [array]), ...openFormsOf(target, leftOut ? surface : undefined, nodeMap, kindEntries)];
			return {
				params: optionalized ? [{ ...first, optional: true }, ...others] : surface.params,
				...(surface.leadingOptions === undefined
					? array === undefined
						? { declarations: [optionalized ? optionalRefusing(declared) : declared] }
						: { paramsOverloads: forms.map(({ params }) => ({ params })), declarations: forms.map((form) => form.declared) }
					: {
							paramsOverloads: forms.flatMap(({ params }) => [{ params: withLeadingOptions(surface.leadingOptions!.type, params), optionsParam: true as const }, { params }]),
							declarations: forms.flatMap((form) => [ledByOptions(surface.leadingOptions!.type, form.declared), form.declared])
						}),
				...(surface.optionsParam === true ? { optionsParam: true as const } : {})
			};
		}
		case 'keyword':
		case 'punctuation':
			if (!isBuilderTextLeaf(target)) return undefined;
			return { params: [], declarations: plain([]) };
		case 'pattern':
			return { params: leafTextParams(target), declarations: plain(leafTextParams(target)) };
		case 'enum': {
			const params = [{ label: 'value', type: enumMemberDiscriminant(storageNodeOf(target as AssembledEnum | AssembledAlias<AssembledEnum>), kindEntries) }];
			return { params, declarations: plain(params) };
		}
		default:
			return undefined;
	}
}

function emittedSlots(
	slots: readonly AssembledNonterminal[],
	spreadFacts: SoleSlotFacts | null,
	registered: ReadonlySet<AssembledNonterminal>
): readonly AssembledNonterminal[] {
	return spreadFacts === null ? slots : slots.filter((f) => f === spreadFacts.slot || registered.has(f));
}

export function compoundStructureRow(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): StructureRow | undefined {
	const nodeStorage = storageNodeOf(node);
	const { spreadFacts, leadingOptions } = resolveFactorySurface(node, nodeMap, kindEntries);
	const registered = new Set(registeredSlots(nodeStorage));
	const stored = emittedSlots(nodeStorage.slots, spreadFacts, registered).filter((f) => !registered.has(f));
	const required = stored.filter((f) => isRequired(f) && !isMultiple(f)).map((f) => [f.storageKey, f.propertyName] as const);
	const nonEmpty = stored
		.filter((f) => needsNonEmptyHoist(f, nodeMap))
		.map((f) => [f.storageKey, `${node.kind}.${f === spreadFacts?.slot ? 'children' : f.propertyName}`] as const);
	const emitted = emittedSlots(nodeStorage.slots, spreadFacts, registered);
	const checks = slotStorageChecks(
		emitted.map((f) => [f, f.storageKey] as const),
		node.typeName,
		nodeMap
	);
	const single = emitted.filter((f) => !isMultiple(f)).map((f) => [f.storageKey, bareTextLabel(f, node.typeName)] as const);
	const shape = classifyFactoryShape(node, nodeMap);
	const configFirst = shape === 'config';
	const arrival = configFirst ? 'key' : leadingOptions === undefined ? 0 : 1;
	const lists = stored.filter(isMultiple).map((f) => [f.propertyName, hasOptionalElements(f), arrival] as const);
	const options = optionKeysOf(nodeStorage);
	const final = stored.flatMap((f) => finalRowsOf(f, f.storageKey, `${node.kind}.${f === spreadFacts?.slot ? 'children' : f.propertyName}`, nodeMap));
	const hoisted = stored.flatMap((f) => {
		const chain = wrapperChainFor(nodeMap, node.kind, f.name);
		const list = heldListAt(node, f, nodeMap, kindEntries);
		const kinds = chain === undefined ? undefined : hoistedKindIds(chain, list?.arrays?.kind ?? list?.kind, nodeMap, kindEntries);
		return kinds === undefined ? [] : [[f.propertyName, bareTextLabel(f, node.typeName), bareTextExpectation(f, nodeMap) ?? 'a built node', kinds] as const];
	});
	const folds = stored.flatMap((f) => foldPlacementsOf(f, f.storageKey, `${node.kind}.${f === spreadFacts?.slot ? 'children' : f.propertyName}`, nodeMap, kindEntries));
	const row = structureRow(node.kind, {
		required,
		single,
		nonEmpty,
		final,
		...checks,
		hoisted,
		folds,
		narrowings: foldNarrowingRows(node, nodeMap, kindEntries),
		config: configFirst || isWrapperShape(shape) ? [...new Set([...configKeysOf(nodeStorage), ...options])] : [],
		lists,
		options,
		arms: armRowsOf(node)
	});
	return row ?? (shape === 'nullary' ? { kind: node.kind, config: [] } : undefined);
}

function armRowsOf(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>): NonNullable<StructureRow['arms']> {
	const slots = storageNodeOf(node).slots;
	const found = exclusiveArmsOf(node, slots);
	if (found === undefined) return [];
	const storageKeyOf = new Map(slots.map((slot) => [slot.propertyName, slot.storageKey]));
	const stored = (key: string): string => storageKeyOf.get(key)!;
	return found.arms.map((arm) => [arm.keys.map((key) => [stored(key), key] as const), arm.needed.map(stored)] as const);
}

type NarrowingRead = NonNullable<StructureRow['narrowings']>[number][1][number];

function foldPlacementsOf(slot: AssembledNonterminal, storageKey: string, label: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): NonNullable<StructureRow['folds']> {
	return foldsHeldBy(slot, nodeMap, kindEntries).map(([fold, held]) => [storageKey, label, fold, held] as const);
}

function foldsHeldBy(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly (readonly [fold: number, held: readonly string[]])[] {
	return [...foldHoldingsOf(slot.values, foldNarrowingsOf(nodeMap, kindEntries), new Set(), nodeMap)].flatMap(([fold, members]) =>
		fold.kindId === undefined || members === 'whole' || fold.foldedKinds?.every((kind) => members.includes(kind)) ? [] : [[fold.kindId, members.map((member) => narrowingNameOf(member, nodeMap, kindEntries))] as const]
	);
}

function foldNarrowingRows(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): NonNullable<StructureRow['narrowings']> {
	if (node.foldedKinds === undefined) return [];
	return [...foldNarrowingsOf(nodeMap, kindEntries)].flatMap(([member, narrowed]) => (member.foldedInto === node ? [[narrowingNameOf(member, nodeMap, kindEntries), foldReadsUnder(member, narrowed, nodeMap, kindEntries)] as const] : []));
}

function narrowingNameOf(member: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	if (!isFoldedCopy(member)) return member.kind;
	const kindName = (id: number): string => {
		const entry = kindEntries.find((candidate) => candidate.id === id);
		if (entry === undefined) throw new Error(`factories: the copy '${member.kind}' narrows a slot to kind id ${id}, which has no kind entry.`);
		return entry.kind;
	};
	const reads = foldReadsUnder(member, foldNarrowingsOf(nodeMap, kindEntries).get(member) ?? [], nodeMap, kindEntries);
	const read = ([accessor, kinds, required, folds, items]: NarrowingRead): string => {
		const heldOf = new Map(folds);
		return `${accessor} is ${kinds.length === 0 ? 'absent' : `${items === undefined ? '' : 'one '}${kinds.map((id) => (heldOf.has(id) ? `(${heldOf.get(id)!.join(' or ')})` : kindName(id))).join(' / ')}${required ? '' : ' or absent'}`}`;
	};
	return `a ${member.foldedInto!.kind} whose ${reads.map(read).join(' and whose ')}`;
}

function foldHoldingsOf(values: readonly NodeOrTerminal[], narrowing: FoldNarrowing, seen: Set<AssembledNode>, ctx: NodesCtx): ReadonlyMap<AssembledNode, readonly AssembledNode[] | 'whole'> {
	const holdings = new Map<AssembledNode, readonly AssembledNode[] | 'whole'>();
	const hold = (fold: AssembledNode, members: readonly AssembledNode[] | 'whole'): void => {
		const held = holdings.get(fold);
		holdings.set(fold, held === 'whole' || members === 'whole' ? 'whole' : [...new Set([...(held ?? []), ...members])]);
	};
	const narrowed = foldPositionsOf(values, narrowing, ctx);
	for (const value of values) {
		if (!isNodeRef(value)) continue;
		const node = nodeOfRef(value, ctx);
		if (node === undefined) continue;
		if (node.foldedKinds !== undefined) {
			hold(node, narrowed.get(node) ?? 'whole');
			continue;
		}
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype) || seen.has(node)) continue;
		seen.add(node);
		for (const [fold, members] of foldHoldingsOf(nodeStorage.subtypes, narrowing, seen, ctx)) hold(fold, members);
	}
	return holdings;
}

function foldReadsUnder(member: AssembledNode, narrowed: readonly (readonly [accessor: string, read: unknown])[], nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly NarrowingRead[] {
	const fold = member.foldedInto;
	if (fold === undefined) return [];
	const memberStorage = storageNodeOf(member);
	const foldStorage = storageNodeOf(fold);
	if (!isSlotBearingCompound(memberStorage) || !isSlotBearingCompound(foldStorage)) return [];
	return narrowed.flatMap(([accessor]): NarrowingRead[] => {
		const source = foldStorage.slots.find((slot) => slot.propertyName === accessor);
		const own = memberStorage.slots.find((slot) => slot.name === source?.name);
		if (source === undefined || own === undefined) return [[accessor, [], false]];
		const chain = wrapperChainFor(nodeMap, fold.kind, source.name);
		const through = (slot: AssembledNonterminal): readonly AssembledNonterminal[] => (chain === undefined ? [slot] : readThroughSlots(nodeMap, chain, slot));
		const slots = through(own);
		const last = slots[slots.length - 1]!;
		const kinds = slotHeldKindIds(last, nodeMap);
		if (kinds === undefined) return [];
		const placed = new Set(foldsHeldBy(through(source).at(-1)!, nodeMap, kindEntries).map((entry) => JSON.stringify(entry)));
		const held = foldsHeldBy(last, nodeMap, kindEntries).filter((entry) => !placed.has(JSON.stringify(entry)));
		const read = [accessor, kinds, slots.every(isRequired)] as const;
		const list = slots.find(isMultiple);
		const items = list === undefined ? undefined : slotMaximum(list);
		return [items !== undefined ? [...read, held, items] : held.length === 0 ? read : [...read, held]];
	});
}

function hoistedKindIds(chain: WrapperChain, list: AssembledNode | undefined, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): number[] | undefined {
	const ids = new Set<number>();
	let complete = true;
	const visited = new Set<AssembledNode>();
	const add = (kind: string): void => {
		const node = nodeMap.nodes.get(kind);
		if (node === undefined || visited.has(node)) return;
		visited.add(node);
		if (node.kindId !== undefined) ids.add(node.kindId);
		else complete = false;
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledList) visitSlot(canonicalSeparatedListField(nodeStorage));
		else if (nodeStorage instanceof AssembledSupertypeEnvelope) for (const slot of nodeStorage.slots) visitSlot(slot);
		else if (node === list) visitSlot(soleSlotFacts(node, nodeMap)!.slot);
		for (const name of transparentContentKindNames([kind], nodeMap)) if (name !== kind) add(name);
	};
	const visitSlot = (slot: AssembledNonterminal): void => {
		for (const value of slot.values) {
			const storage = valueStorageOf(value, nodeMap);
			if (storage?.via === 'node') add(storage.kind);
		}
		for (const id of slotHeldKindIds(slot, nodeMap) ?? []) ids.add(id);
	};
	for (const kind of chain.storage) {
		const node = nodeMap.nodes.get(kind);
		if (node?.kindId !== undefined) ids.add(node.kindId);
	}
	const last = chain.slots[chain.slots.length - 1]!;
	visitSlot(last);
	for (const id of storedIdsOf(nodePlacementsAt(last, nodeMap).map(({ kind }) => kind), nodeMap, kindEntries)) ids.add(id);
	if (list !== undefined) visitSlot(soleSlotFacts(list, nodeMap)!.slot);
	return complete ? [...ids].sort((a, b) => a - b) : undefined;
}

function slotStorageChecks(
	slots: readonly (readonly [slot: AssembledNonterminal, storageKey: string])[],
	typeName: string,
	nodeMap: NodeMap
): Required<Pick<StructureRow, 'nodeOnly' | 'booleans' | 'kindIds' | 'texts'>> {
	const storageOf = (f: AssembledNonterminal) => resolveFieldStorageInfo(f, nodeMap);
	const label = (f: AssembledNonterminal) => bareTextLabel(f, typeName);
	return {
		nodeOnly: slots.flatMap(([f, key]) => {
			const expected = bareTextExpectation(f, nodeMap);
			if (expected === undefined) return [];
			const kinds = slotHeldKindIds(f, nodeMap);
			return [kinds === undefined ? ([key, label(f), expected] as const) : ([key, label(f), expected, kinds] as const)];
		}),
		booleans: slots.filter(([f]) => storageOf(f).kind === 'boolean').map(([f, key]) => [key, label(f)] as const),
		kindIds: slots.filter(([f]) => storageOf(f).kind === 'kindEnum').map(([f, key]) => [key, label(f), storedKindIds(f, nodeMap)] as const),
		texts: slots.filter(([f]) => isTextEnum(storageOf(f))).map(([f, key]) => [key, label(f), storageOf(f).texts] as const)
	};
}

export function structureRowOfKind(
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): StructureRow | undefined {
	const node = nodeMap.nodes.get(kind);
	const listStorage = node === undefined ? undefined : storageNodeOf(node);
	if (listStorage instanceof AssembledList) return listStructureRow(node as AssembledList | AssembledAlias<AssembledList>, nodeMap, kindEntries);
	return node !== undefined && isAuthoredCompound(node) ? compoundStructureRow(node, nodeMap, kindEntries) : undefined;
}

function isWrapperShape(shape: ReturnType<typeof classifyFactoryShape>): boolean {
	return shape === 'direct' || shape === 'forwarded';
}

function groupStatement(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string[] {
	const branch = coOptionalBranchOfNode(node);
	if (branch === undefined) return [];
	const kind = kindDiscriminantExpr(node.kind, nodeMap, kindEntries);
	const { slots } = storageNodeOf(node);
	const stored = (key: string): string => `${key}: ${slots.find((slot) => slot.propertyName === key)!.storageKey}`;
	const group = (parts: readonly string[]): string => `  currentHandle()?.admitGroup?.(${kind}, { ${parts.join(', ')} }, [${branch.needed.map((key) => asciiJson(key)).join(', ')}]);`;
	const guard = groupedTextGuard(node);
	if (guard === undefined) return [group(branch.keys.map(stored))];
	const spelled = branch.options.length === 0 ? [] : [group([...branch.options.map((key) => `${key}: options?.${key}`), ...branch.needed.map(stored)])];
	return [...spelled, `  currentHandle()?.admitText?.(${kind}, ${guard.constName}, ${storedTextExpression(node)});`];
}

export function admitStatement(
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	args: string,
	loose?: 'config' | 'wrapper'
): string[] {
	const row = structureRowOfKind(kind, nodeMap, kindEntries);
	if (kindEntries === undefined || (row?.config === undefined && row?.lists === undefined)) return [];
	const node = nodeMap.nodes.get(kind);
	const shape = node === undefined ? null : classifyFactoryShape(node, nodeMap);
	if ((loose !== 'wrapper' && isWrapperShape(shape)) || (loose === undefined && shape === 'nullary')) return [];
	return [`  currentHandle()?.admit?.(${kindDiscriminantExpr(kind, nodeMap, kindEntries)}, ${args}${loose === undefined ? '' : ', undefined, true'});`];
}

function finalRowsOf(slot: AssembledNonterminal, storageKey: string, label: string, nodeMap: NodeMap): NonNullable<StructureRow['final']> {
	const seat = finalSeatOf(slot);
	return seat === undefined ? [] : [[storageKey, label, slotHeldKindIds(seat.rest, nodeMap) ?? [], slotHeldKindIds(seat.last, nodeMap) ?? []]];
}

export function listStructureRow(node: AssembledList | AssembledAlias<AssembledList>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): StructureRow | undefined {
	const nodeStorage = storageNodeOf(node);
	const elements = canonicalSeparatedListField(nodeStorage);
	return structureRow(node.kind, {
		nonEmpty: nodeStorage.nonEmpty ? [[listContentStorageKey(nodeStorage), `${node.kind}.elements`]] : [],
		final: finalRowsOf(elements, listContentStorageKey(nodeStorage), `${node.kind}.elements`, nodeMap),
		...slotStorageChecks([[elements, listContentStorageKey(nodeStorage)]], node.typeName, nodeMap),
		folds: foldPlacementsOf(elements, listContentStorageKey(nodeStorage), `${node.kind}.elements`, nodeMap, kindEntries),
		narrowings: foldNarrowingRows(node, nodeMap, kindEntries),
		lists: [[elements.propertyName, hasOptionalElements(elements), 0]],
		options: listOptionKeys(listOptionParts(nodeStorage, nodeMap, kindEntries))
	});
}

function structureRow(kind: string, checks: { readonly [K in Exclude<keyof StructureRow, 'kind'>]?: NonNullable<StructureRow[K]> }): StructureRow | undefined {
	const present = Object.entries(checks).filter(([, entries]) => entries.length > 0);
	return present.length === 0 ? undefined : { kind, ...Object.fromEntries(present) };
}

function listContentStorageKey(node: AssembledList): string {
	return node.slots.length > 1 ? '_content' : canonicalSeparatedListField(node).storageKey;
}

function stageLine(kind: string, fields: readonly string[], result: string): string {
	return `  return stageNode(${kind}, { ${fields.join(', ')} }) as unknown as ${result};`;
}

interface DraftArguments {
	readonly value?: string;
	readonly items?: string;
	readonly config?: readonly AssembledNonterminal[];
	readonly settings?: readonly (readonly [option: string, storageKey: string])[];
}

function draftBuildOf(builder: string, { value, items, config = [], settings }: DraftArguments): string {
	const held = (settings ?? []).map(([option, storageKey]) => `${option}: slots.${storageKey}, `).join('');
	const options = settings === undefined ? [] : [`{ ${held}...options } as never`];
	const values =
		items !== undefined
			? [settings === undefined ? `...((slots.${items} ?? []) as unknown as Parameters<typeof R.${builder}>)` : `(slots.${items} ?? []) as never`]
			: value !== undefined
				? [`slots.${value} as never`]
				: config.length === 0 && settings === undefined
					? []
					: [`{ ${config.map((slot) => `${slot.propertyName}: slots.${slot.storageKey}`).join(', ')} } as never`];
	return `R.${builder}(${(items === undefined ? [...values, ...options] : [...options, ...values]).join(', ')})`;
}

function draftWrappers(holder: AssembledNode, slot: AssembledNonterminal, table: DraftKindTable, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly string[] {
	const chain = wrapperChainFor(nodeMap, holder.kind, slot.name);
	const hops = (chain?.storage ?? []).map((kind, hop) => {
		const storage = storageNodeOf(nodeMap.nodes.get(kind)!);
		const content = storage instanceof AssembledList ? canonicalSeparatedListField(storage) : chain!.slots[hop]!;
		return { wrapper: kindDiscriminantExpr(kind, nodeMap, kindEntries), content: content.propertyName };
	});
	table.addChain(`${holder.kind}.${slot.propertyName}`, hops);
	return hops.map(({ wrapper }) => wrapper);
}

function draftGroupKeys(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly DraftGroupKey[] {
	return groupSeatHints(node, nodeMap, kindEntries).flatMap((hint) =>
		hint.keys.map(({ name, field }) => {
			if (name !== field) throw new Error(`${node.kind}: the key '${name}' of its group is '${field}' in the group, and a draft reads both by one name`);
			return { name, slot: hint.slot, group: kindDiscriminantExpr(hint.kind, nodeMap, kindEntries) };
		})
	);
}

function draftItemsOf(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): DraftItems | undefined {
	const view = listViewPlanOf(node, nodeMap, kindEntries);
	if (view === undefined) return undefined;
	return {
		slot: itemsNameOf(node, nodeMap),
		...(view.wrapper === undefined || view.owner !== undefined ? {} : { wrapper: view.wrapper })
	};
}

function draftLoneDelimiterOf(node: AssembledNode, settings: DraftFacts['settings'], nodeMap: NodeMap): DraftFacts['lone'] {
	const storage = storageNodeOf(node);
	const side = storage instanceof AssembledList ? loneDelimiterSideOf(storage) : undefined;
	return side === undefined || !settings.some(({ option }) => option === 'delimiter') ? undefined : [itemsNameOf(node, nodeMap), side];
}

function readsAsList(node: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap): boolean {
	const chain = wrapperChainFor(nodeMap, node.kind, slot.name);
	return chain !== undefined && chainReadsAsList(nodeMap, chain, slot);
}

function draftFactsOf(node: AssembledNode, table: DraftKindTable, spec: string | undefined, settings: DraftFacts['settings'], nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): DraftFacts {
	const storage = storageNodeOf(node);
	const { slots } = storage;
	const storedAs = (slot: AssembledNonterminal) => resolveFieldStorageInfo(slot, nodeMap).kind;
	const accessorOf = (slot: AssembledNonterminal): string => (storage instanceof AssembledList && isMultiple(slot) ? canonicalSeparatedListField(storage) : slot).propertyName;
	const wrappers = slots.map((slot) => [slot, draftWrappers(node, slot, table, nodeMap, kindEntries)[0]] as const);
	const branch = coOptionalBranchOfNode(node);
	return {
		many: slots.filter((slot) => isMultiple(slot) && storedAs(slot) !== 'count').map(accessorOf),
		units: slots.filter((slot) => storedAs(slot) === 'mixedEnum').map(accessorOf),
		texts: slots.filter((slot) => storedAs(slot) === 'verbatim' && bareTextExpectation(slot, nodeMap) === undefined).map((slot) => slot.propertyName),
		counts: slots.filter((slot) => storedAs(slot) === 'count' && countLeastOf(slot) > 0).map((slot) => slot.propertyName),
		crosses: isAuthoredCompound(node)
			? slots.flatMap((slot) => {
					const crossed = armCrossingClears(node, slots, slot);
					return crossed.length === 0 ? [] : [[slot.propertyName, crossed.map((other) => other.propertyName)] as const];
				})
			: [],
		branch: branch === undefined ? undefined : { slots: [...branch.keys, ...branch.options], required: branch.required },
		settings,
		wrappers: wrappers.flatMap(([slot, wrapper]) => (wrapper === undefined ? [] : [[slot.propertyName, wrapper] as const])),
		keys: draftGroupKeys(node, nodeMap, kindEntries),
		lists: wrappers.flatMap(([slot, wrapper]) => {
			const list = wrapper === undefined ? listKindAt(slot, nodeMap) : undefined;
			if (list === undefined) return [];
			const kind = kindDiscriminantExpr(list.kind, nodeMap, kindEntries);
			if (!isRequired(slot) && listViewPlanOf(list, nodeMap, kindEntries) === undefined) table.addChain(`${node.kind}.${slot.propertyName}`, [{ wrapper: kind, content: itemsNameOf(list, nodeMap) }]);
			return [[slot.propertyName, kind] as const];
		}),
		listed: slots.filter((slot) => !isMultiple(slot) && readsAsList(node, slot, nodeMap)).map((slot) => slot.propertyName),
		items: draftItemsOf(node, nodeMap, kindEntries),
		lone: draftLoneDelimiterOf(node, settings, nodeMap),
		check: spec === undefined ? undefined : delimitedCheck(node, slots, spec, (slot) => `node.${slot.propertyName}!()`)
	};
}

function assertFacetDrafted(node: AssembledNode, { open, facet }: NonNullable<ReturnType<typeof delimiterPreferenceOf>>, nodeMap: NodeMap): void {
	for (const kind of slotKindNames(open)) {
		const target = nodeMap.nodes.get(kind);
		const storage = target === undefined ? undefined : storageNodeOf(target);
		if (target === undefined || storage === undefined || !isAuthoredCompound(target) || factoryArgumentsOf(target, nodeMap).singleField === undefined || !registeredSlots(storage as FieldCarryingNode).some((slot) => slot.propertyName === facet.propertyName)) {
			throw new Error(`${node.kind}: its draft sets ${facet.propertyName} on the ${kind} it is given, whose builder takes no value and options`);
		}
	}
}

interface FactoryHeld {
	readonly local: string;
	readonly type: string;
	readonly recorded: string;
}

function recordInputLines(held: readonly FactoryHeld[]): HeldRead[] {
	return held.map((field) => ({ local: field.local, line: `  const ${field.local} = ${field.recorded} as ${field.type};` }));
}

interface AdmittedSlot {
	readonly name: string;
	readonly storage: string;
}

function admittedSlot(slot: AssembledNonterminal): AdmittedSlot {
	return { name: slot.propertyName, storage: slot.storageKey };
}

function builderHandleLines(node: AssembledNode, slots: readonly AdmittedSlot[]): string[] {
	const handle = '  const handle = currentHandle();';
	if (slots.length === 0) return [handle];
	const admitted = slots.map(({ name, storage }) => `${name}: ${storage}`).join(', ');
	return [handle, `  if (handle !== undefined) admitChildren(handle, '${node.kind}', { ${admitted} });`];
}

function objectField(node: AssembledNode, slot: AssembledNonterminal, { name, storage }: AdmittedSlot, nodeMap: NodeMap): string {
	return storesNodes(resolveFieldStorageInfo(slot, nodeMap)) ? `${storage}: placeSlot(handle, '${node.kind}', ${asciiJson(name)}, start, ${asciiJson(storage)}, ${storage})` : storage;
}

interface ObjectTail {
	readonly type: string;
	readonly view: string;
	readonly fields: readonly string[];
	readonly given: readonly string[];
	readonly check?: string;
	readonly result: string;
}

function objectTailLines({ type, view, fields, given, check, result }: ObjectTail): string[] {
	const data = `{ ${[`$type: ${type}`, ...fields, '$_layout: undefined'].join(', ')} }`;
	const made = `${view}(${[data, 'handle', 'start', ...given].join(', ')}) as unknown as ${result}`;
	return ['  const handle = currentHandle();', '  const start = startOf(handle);', ...(check === undefined ? [`  return ${made};`] : [`  const node = ${made};`, `  ${check};`, '  return node;'])];
}

export function builderArityOf(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): number | undefined {
	if (!isAuthoredCompound(node)) return undefined;
	const surface = resolveFactorySurface(node, nodeMap, kindEntries);
	return arityOfConstruction(node, surface, forwardedConstruction(node, surface, nodeMap, kindEntries), nodeMap, kindEntries);
}

function arityOfConstruction(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, surface: FactorySurface, forwarded: ForwardedConstruction | null, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): number | undefined {
	if (forwarded !== null) return arityOf(forwarded.overloads);
	if (surface.leadingOptions !== undefined || surface.spreadFacts?.multiple === true) return undefined;
	if (ownTextLeaf(node) !== undefined) return 2;
	return arityOf([{ params: forwardedOptionsTarget(node, nodeMap) === undefined ? surface.params : resolveConfigFactorySurface(node, nodeMap, kindEntries).params }]);
}

function emitFieldCarryingFactory(
	backend: Backend,
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	slots: readonly AssembledNonterminal[],
	ctx: InnerSideCtx,
	kindEntries: readonly KindEnumEntry[],
	leafReConsts: ReadonlyMap<string, string>
): string {
	const after: string[] = [];
	const text = fieldCarryingFactoryText(backend, node, slots, ctx, kindEntries, leafReConsts, after);
	return withLinesAfter(backend, text, after);
}

function withLinesAfter(backend: Backend, text: string, after: readonly string[]): string {
	if (after.length === 0) return text;
	if (backend.name !== 'records') return [text, '', ...after].join('\n');
	backend.setters.push(after.join('\n'));
	return text;
}

function fieldCarryingFactoryText(
	backend: Backend,
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	slots: readonly AssembledNonterminal[],
	ctx: InnerSideCtx,
	kindEntries: readonly KindEnumEntry[],
	leafReConsts: ReadonlyMap<string, string>,
	after: string[]
): string {
	const { nodeMap } = ctx;
	const nodeStorage = storageNodeOf(node);
	const exportName = node.rawFactoryName!;
	const fn = exportName;
	const exportKw = 'export ';
	slots = slots ?? [];
	const typeKind = node.kind;
	assertOmittedSlotsFilled({ kind: node.kind, configSlots: nodeStorage.configSlots }, nodeMap, kindEntries);
	const surface = resolveFactorySurface(node, nodeMap, kindEntries);
	const { spreadFacts, singleField } = surface;

	const builtName = `T.${node.typeName}.Bound`;
	const configType = surface.configType ?? `T.${node.typeName}.Config`;
	const leadingOptions = surface.leadingOptions;
	const recordParams = forwardedOptionsTarget(node, nodeMap) === undefined ? surface.params : resolveConfigFactorySurface(node, nodeMap, kindEntries).params;
	const takesItems = spreadFacts !== null && spreadFacts.multiple;
	const signature =
		leadingOptions === undefined && !takesItems
			? `${exportKw}function ${fn}(${parameterListText(recordParams)}): ${builtName} {`
			: `${exportKw}function ${fn}(...args: unknown[]): ${builtName} {`;
	let valueSourceFor: (f: AssembledNonterminal) => string;
	const registered = registeredSlots(nodeStorage);
	const registeredSet = new Set(registered);
	const slotsToEmit = spreadFacts ? emittedSlots(slots, spreadFacts, registeredSet) : slots;
	const preference = delimiterPreferenceOf(node);
	const forwarded = forwardedConstruction(node, surface, nodeMap, kindEntries);
	const overloadText = (signature: Signature): string => signatureText(`${exportKw}function ${fn}`, signature);
	const forwardTarget = forwarded?.target ?? null;
	const ownText = ownTextLeaf(node);
	const plan = seatPlanOf(node, ctx, kindEntries);
	const owner = plan.viewPlan?.owner;
	const check = delimitedCheckCall(node, slotsToEmit, leafReConsts);
	const optionsType = leadingOptions?.type ?? optionsTypeOf(node);
	const configShaped = singleField === undefined && spreadFacts === null;
	const setFn = forwardTarget === null ? fn : `_${fn}`;
	const crossRead = new Set<AssembledNonterminal>([
		...(configShaped ? registered.flatMap((r) => (presencePeersOf(node, r).length === 0 ? [] : [r, ...presencePeersOf(node, r)])) : []),
		...(preference === undefined ? [] : [preference.open, preference.facet])
	]);
	const copies = ownText === undefined && plan.viewPlan === undefined && check === undefined && (spreadFacts !== null || leadingOptions === undefined);
	const copied: CopiedSlot[] = [];
	const call = (callee: string, args: string): string => `${callee}$patch(node, ${args})`;
	const setBy = (f: AssembledNonterminal, slot: Omit<CopiedSlot, 'slot'>, input: string, full: Pick<SetterEntry, 'body' | 'reads'>, led?: LeadingOptions): Pick<SetterEntry, 'body' | 'reads'> => {
		if (!copies || crossRead.has(f)) return full;
		copied.push({ slot: f, ...slot });
		const set = (value: string): string => `${setFn}$set(node, ${asciiJson(f.propertyName)}, ${value})`;
		if (led === undefined) return { body: set(input), reads: [] };
		const placed = (items: string): string => placedAt(node, f, items, nodeMap);
		const setWith = (items: string, given: GivenOption): string => call(setFn, `${optionsGiven(led, given, (key) => `(builtInputs(node).options as ${led.type}).${key}`)}, ...${placed(items)}`);
		return { body: leadingOptionsSet(led, (items) => set(placed(items)), setWith), reads: [] };
	};
	const spellingWith = (rebuild: (patch: string) => string, reads: readonly string[]): SetterEntry[] =>
		registered.map((f) => ({
			name: f.propertyName,
			params: `spelling: ${constructionFieldElementType(f, nodeMap, kindEntries)}${hasBlankArm(f) ? ' | null' : ''}`,
			...setBy(f, { local: 'options', input: optionsType, partial: true }, `{ ${f.propertyName}: spelling }`, { body: rebuild(`{ ...options, ${f.propertyName}: spelling }`), reads })
		}));
	let setters: SetterEntry[];
	let patchParams: readonly PatchParam[];
	let valueType = 'never';

	if (spreadFacts) {
		const setter = spreadFacts.slot.propertyName;
		const optionsFirst = leadingOptions === undefined ? '' : 'options, ';
		valueSourceFor = (f) => (f === spreadFacts.slot ? admittedSlotInput(f, bareElementRejection(f, 'children', nodeMap, node.typeName), nodeMap, kindEntries, node.typeName) : '');
		const placed = (items: string): string => placedAt(node, spreadFacts.slot, items, nodeMap);
		const contentWith = (items: string, given: GivenOption): string => call(fn, `${optionsGiven(leadingOptions!, given, (key) => `options.${key}`)}, ...${placed(items)}`);
		const content = { body: leadingOptionsSet(leadingOptions, (items) => call(fn, `${optionsFirst}...${placed(items)}`), contentWith), reads: optionsFirst === '' ? [] : ['options'] };
		setters = [
			{
				name: setter,
				params: `...vs: ${slotItemsTypeOf(spreadFacts.slot, (s) => admitNodes(spreadElementType(s, nodeMap, kindEntries)))}`,
				...(leadingOptions === undefined ? content : setBy(spreadFacts.slot, { local: 'children', input: strictParamType(surface.param), partial: false }, 'restItems(vs)', content, leadingOptions))
			},
			...spellingWith((patch) => call(fn, `${patch}, ...children`), ['options', 'children'])
		];
		patchParams = [{ local: 'options' }, { local: 'children', rest: true }];
	} else if (singleField) {
		const elemType = surface.directParamType!;
		valueSourceFor = (f) =>
			slotStorageFromValueExpr(f, holdsFixedText(f) || (isRequired(f) && forwardedChildTarget(node, nodeMap, kindEntries) === null) ? defaultedValueExpr(f, 'value', nodeMap, kindEntries) : 'value', nodeMap, kindEntries, node.typeName);
		const setterType = setterElemType(singleField, elemType, elemType, nodeMap, true);
		const setterSig = setterValueSignature(singleField, setterType);
		valueType = isRequired(singleField) ? admitNodes(setterType) : `${admitNodes(setterType)} | undefined`;
		const rebuildDirect = (options: string): string => call(setFn, `value, ${options}`);
		const placed = placedAt(node, singleField, 'value', nodeMap);
		const whole = { body: call(setFn, `${placed}, options`), reads: ['options'] };
		const valueSlots = slotsToEmit.filter((f) => !registeredSet.has(f));
		setters = [
			{
				name: singleField.propertyName,
				params: setterSig,
				...(registered.length === 0
					? { body: call(setFn, placed), reads: [] }
					: valueSlots.length === 1
						? setBy(singleField, { local: 'value', input: valueType, partial: false }, placed, whole)
						: whole)
			},
			...spellingWith(rebuildDirect, ['value', 'options'])
		];
		patchParams = [{ local: 'value' }, { local: 'options' }];
	} else {
		const configAccess = 'config';
		const declaredDefault = surface.refineDefault;
		const defaultedStorage = (f: AssembledNonterminal): string => {
			const pinned = declaredDefault?.pins.find((pin) => pin.slot === f)?.storage.text;
			if (pinned === undefined) return slotStorageExpr(f, configAccess, nodeMap, kindEntries, node.typeName);
			return `_pinned.${f.propertyName} === undefined ? ${narrowedStorageExpr(f, pinned, nodeMap, kindEntries, node.typeName)} : ${slotStorageExpr(f, '_pinned', nodeMap, kindEntries, node.typeName)}`;
		};
		valueSourceFor = (f) => {
			if (f !== preference?.open) return defaultedStorage(f);
			const facet = preference.facet.propertyName;
			const input = `${configAccess}.${f.propertyName}`;
			const preferred = `preferredFacet(${slotStorageFromValueExpr(f, input, nodeMap, kindEntries, node.typeName)}, ${asciiJson(facet)}, options?.${facet})`;
			const made = emptyDefaultOf(f, nodeMap, kindEntries, '', `undefined, { ${facet}: options?.${facet} }`);
			return made === null ? preferred : `${input} === undefined ? ${made} : ${preferred}`;
		};
		setters = [];
		const optionsArg = registered.length === 0 && preference === undefined ? '' : ', options';
		const branch = coOptionalBranchOf(node, slots);
		const withoutBranch = (config: string, options: string): string => {
			const cleared = (keys: readonly string[]): string => keys.map((key) => `${key}: undefined`).join(', ');
			const givenOptions = branch!.options.length === 0 ? '' : `, { ...${options}, ${cleared(branch!.options)} }`;
			return call(fn, `{ ...${config}, ${cleared(branch!.keys)} }${givenOptions}`);
		};
		const slotSet = (f: AssembledNonterminal, value: string): Pick<SetterEntry, 'body' | 'reads'> => {
			const placed = placedAt(node, f, value, nodeMap);
			const setOf = (cleared: readonly AssembledNonterminal[]): string => call(fn, `{ ...${configAccess}, ${[...cleared.map((other) => `${other.propertyName}: undefined`), `${f.propertyName}: ${placed}`].join(', ')} }${optionsArg}`);
			const filled = setAcrossArms(node, slots, f, value, setOf);
			const reads = optionsArg === '' ? [configAccess] : [configAccess, 'options'];
			const needed = branch?.needed.includes(f.propertyName) === true;
			const orAbsent = (body: string, config: string, options: string): string => (needed ? `${value} === undefined ? ${withoutBranch(config, options)} : ${body}` : body);
			const full = { body: orAbsent(filled, configAccess, 'options'), reads };
			if (armCrossingClears(node, slots, f).length > 0) return full;
			const set = setBy(f, { local: configAccess, input: `Partial<${configType}>`, partial: true }, `{ ${f.propertyName}: ${placed} }`, full);
			if (set === full) return set;
			return { ...set, body: orAbsent(set.body, `(builtInputs(node).config as ${configType})`, `(builtInputs(node).options as ${optionsType})`) };
		};
		const formDefined = formDefinedProperties(node, nodeMap);
		for (const f of slots) {
			if (registeredSet.has(f) || formDefined.has(f.propertyName)) continue;
			const method = f.propertyName;
			const restType = restSetterType(f, configType, nodeMap, kindEntries, armRequiredSlot(node, slots, f));
			if (restType !== undefined) {
				setters.push({ name: method, params: `...values: ${admitNodes(restType)}`, ...slotSet(f, 'restItems(values)') });
			} else {
				const elemType = setterElemType(f, constructionFieldElementType(f, nodeMap, kindEntries), configType, nodeMap);
				const setterSig = setterValueSignature(f, elemType, setterRequired(node, slots, f));
				setters.push({ name: method, params: setterSig, ...slotSet(f, 'value') });
			}
		}
		setters.push(...spellingWith((patch) => call(fn, `${configAccess}, ${patch}`), [configAccess, 'options']));
		patchParams = [{ local: configAccess }, ...(optionsArg === '' ? [] : [{ local: 'options' }])];
	}

	const lines: string[] =
		ownText === undefined
			? [signature]
			: [
					slotNumberShape(ownText.slot) === undefined
						? `${exportKw}function ${fn}(content: ${ownTextContentType(ownText)}, affix?: true): ${builtName};`
						: numericLiteralSignature(fn, slotNumberShape(ownText.slot)!, 'content', builtName).replace(/\): /, ', affix?: true): '),
					`${exportKw}function ${fn}(text: ${ownText.spelledType}, affix: false): ${builtName};`,
					`${exportKw}function ${fn}(input: ${ownTextContentType(ownText)}, affix: boolean = true): ${builtName} {`
				];
	if (backend.name === 'drafts') lines.splice(0, lines.length - 1);
	if (backend.name === 'objects') {
		const takes = arityOfConstruction(node, surface, forwarded, nodeMap, kindEntries);
		if (takes !== undefined) backend.counts.set(fn, { builds: kindDiscriminantExpr(node.kind, nodeMap, kindEntries), takes });
	}
	const dataHead: string[] =
		ownText === undefined
			? []
			: [
					'  let value = input;',
					'  if (!affix) {',
					`    if (typeof input !== 'string') ${textTypeMismatchThrow(`${node.kind}.${ownText.slot.name}`, 'input')}`,
					`    value = unaffixed(input, ${asciiJson(ownText.open)}, ${asciiJson(ownText.close)}, ${asciiJson(node.kind)});`,
					'  }'
				];
	const dataParams: readonly DataParam[] =
		ownText === undefined
			? [
					...(surface.param === undefined ? [] : [dataParamOf(surface.param)]),
					{ name: 'options', type: leadingOptions === undefined ? `${optionsType} | undefined` : optionsType }
				]
			: [
					{ name: 'input', type: ownTextContentType(ownText) },
					{ name: 'affix', type: 'boolean' }
				];
	if (takesItems) {
		if (leadingOptions !== undefined) lines.push(...leadingOptionsSplit(leadingOptions, 'given', 'readonly unknown[]'));
		lines.push(`  const children = ${givenItems(backend, leadingOptions === undefined ? 'args' : 'given')} as unknown as ${strictParamType(surface.param!)};`);
	} else if (surface.leadingOptions !== undefined) {
		lines.push(...leadingOptionsSplit(surface.leadingOptions, 'children', strictParamType(surface.param)));
	}
	if (backend.name !== 'drafts') lines.push(...admitStatement(node.kind, nodeMap, kindEntries, surface.spreadFacts === null ? '[config]' : surface.leadingOptions === undefined ? 'children' : 'args'));
	const pinnedByDefault = singleField === undefined && spreadFacts === null ? surface.refineDefault : undefined;
	if (pinnedByDefault !== undefined) {
		const properties = pinnedPropertiesOf(pinnedByDefault);
		const values = `[${properties.map((name) => `_pinned.${name}`).join(', ')}]`;
		dataHead.push(`  const _pinned: Partial<${configType}> = config;`);
		if (properties.length > 1)
			dataHead.push(
				`  if (${values}.some((v) => v !== undefined) && ${values}.some((v) => v === undefined)) throw new TypeError(${asciiJson(`refine(${node.kind}): give ${properties.map((name) => `'${name}'`).join(' and ')}, or neither`)});`
			);
	}
	const slotHeads = new Map<string, readonly string[]>();
	for (const f of slotsToEmit) {
		const shape = slotNumberShape(f);
		const source =
			registeredSet.has(f)
				? registeredSlotSource(node, f, singleField === undefined && spreadFacts === null, nodeMap, kindEntries)
				: shape === undefined
					? valueSourceFor(f)
					: `numberText(${numberTextArgs(shape)}, ${valueSourceFor(f)})`;
		const stored = owner?.storage === f.storageKey ? `hydrateStored(${source})` : source;
		const head = [`  const ${f.storageKey} = ${stored};`];
		const guard = leafReConsts.get(slotGuardKey(node.kind, f.name));
		const requiredUnfilled = isRequired(f) && !registeredSet.has(f) && !slotFilledWhenOmitted(f, nodeMap);
		if (guard !== undefined) {
			const present = requiredUnfilled ? '' : `${f.storageKey} !== undefined && `;
			const label = `${node.kind}.${f.name}`;
			head.push(
				`  if (${present}typeof ${f.storageKey} !== 'string') ${textTypeMismatchThrow(label, f.storageKey)}`,
				`  if (${present}!${guard}.test(${f.storageKey})) ${patternMismatchThrow(label, f.storageKey)}`
			);
		}
		const following = leafReConsts.get(followedByKey(node.kind));
		if (following !== undefined) {
			const [opening] = (nodeStorage as AbstractAssembledCompound).fullForm!.open.texts;
			head.push(`  if (!${following}.test(nodeText(${f.storageKey}) ?? '')) throw new Error(\`${node.kind}: \${JSON.stringify(nodeText(${f.storageKey}) ?? '')} cannot follow ${asciiJson(opening!)}\`);`);
		}
		dataHead.push(...head);
		slotHeads.set(f.storageKey, head);
	}
	dataHead.push(...groupStatement(node, nodeMap, kindEntries));
	lines.push(...backend.data.construct(backend.name, { builder: fn, node: node.typeName, params: dataParams, head: dataHead, fields: slotsToEmit.map((f) => f.storageKey) }));
	if (backend.name === 'records') lines.push(...builderHandleLines(node, slotsToEmit.map(admittedSlot)));
	const seated = seatedSetters(withHoists(inSlotOrder(setters, nodeStorage.slots), node, nodeMap, kindEntries), plan);
	const typeExpr = factoryTypeDiscriminant(typeKind, nodeMap, kindEntries);
	const held: FactoryHeld[] = [
		...(spreadFacts !== null && registered.length > 0 ? [{ local: 'children', type: strictParamType(surface.param), recorded: 'inputs.elements' }] : []),
		...(singleField !== undefined && registered.length > 0
			? [{ local: 'value', type: valueType, recorded: `inputs.config[${asciiJson(singleField.propertyName)}]` }]
			: []),
		...(configShaped && setters.length > 0 ? [{ local: 'config', type: configType, recorded: 'inputs.config' }] : []),
		...(leadingOptions !== undefined || registered.length > 0 || preference !== undefined ? [{ local: 'options', type: optionsType, recorded: 'inputs.options' }] : [])
	];
	if (backend.name === 'records') {
		const readers = groupSeatReaders(plan, (hint) => `builtInputs(node).config[${asciiJson(hint.slot)}] as object | undefined`);
		const parts = recordParts({ node, kind: typeExpr, slots: slotsToEmit, setters: seated, inputs: recordInputLines(held), readers, check, result: builtName, ownerStorage: owner?.storage }, nodeMap, backend.views);
		if (parts.patchTail !== undefined) after.push(renameUnusedConfigParam(patchTwinLines(lines, fn, setFn, parts.patchTail)));
		if (copied.length > 0) {
			const cases = copied.map(({ slot, ...set }): SetCase => {
				const head = slotHeads.get(slot.storageKey);
				if (head === undefined) throw new Error(`setTwinLines: ${node.kind}.${slot.name} has no builder lines`);
				const pinned = pinnedByDefault !== undefined && head.some((line) => line.includes('_pinned.')) ? [`  const _pinned: Partial<${configType}> = config;`] : [];
				return { ...set, slots: [slot.propertyName], lines: [...pinned, ...head, ...parts.slotTail(slot.storageKey)] };
			});
			after.push(...setTwinLines({ fn: setFn, builtName, held, params: patchParams, cases }));
		}
		lines.push(...parts.tail);
		after.push(...parts.after);
	} else if (backend.name === 'drafts') {
		if (preference !== undefined) assertFacetDrafted(node, preference, nodeMap);
		const settings = registered.length === 0 && preference === undefined ? undefined : registered.map((f) => [f.propertyName, f.storageKey] as const);
		const taken: DraftArguments =
			spreadFacts !== null
				? { items: spreadFacts.slot.storageKey, ...(leadingOptions === undefined ? {} : { settings }) }
				: { ...(singleField === undefined ? { config: slots.filter((f) => !registeredSet.has(f)) } : { value: singleField.storageKey }), settings };
		backend.kinds.add({ kind: typeExpr, build: draftBuildOf(fn, taken), facts: draftFactsOf(node, backend.kinds, leafReConsts.get(delimitedKey(node.kind)), [], nodeMap, kindEntries) });
		lines.push(stageLine(typeExpr, slotsToEmit.map((f) => f.storageKey), builtName));
	} else {
		const members = objectMembersOf(node.typeName);
		backend.views.add(node.kind, {
			members,
			type: typeExpr,
			accessors: slotsToEmit.map((f) => storedAccessor(node, f.propertyName, f.storageKey, f, nodeMap)),
			setters: seated.map(({ name }) => name),
			plan,
			list: plan.viewPlan === undefined || owner === undefined ? undefined : ownerViewParts(plan.viewPlan, owner, members),
			trivia: triviaPositionsOf(typeKind, ctx),
			shapes: hasShapes(node, nodeMap, kindEntries),
			root: node.grammarRoot === true,
			verbatim: interiorOf(node) !== undefined
		});
		lines.push(...objectTailLines({ type: typeExpr, view: backend.views.viewOfBuilt(members), fields: slotsToEmit.map((f) => objectField(node, f, admittedSlot(f), nodeMap)), given: owner === undefined ? [] : [owner.storage], check, result: builtName }));
	}
	lines.push('}');

	const { directParamOptional } = surface;
	if (forwarded !== null && forwardTarget !== null) {
		const targetFn = nodeMap.nodes.get(forwardTarget)!.rawFactoryName!;
		lines[0] = lines[0]!.replace(`${exportKw}function ${fn}(`, `function _${fn}(`);
		const targetSurfaceParams = forwarded.targetParams;
		const targetNode = nodeMap.nodes.get(forwardTarget);
		const targetIsConstant = targetNode !== undefined && isBuilderTextLeaf(targetNode);
		const targetBuilt = (args: string): string =>
			targetIsConstant ? targetFn : `(${targetFn} as (...a: unknown[]) => unknown)(${args})`;
		const targetEmpty = targetIsConstant ? targetFn : `${targetFn}()`;
		const targetTakesNoArgs =
			targetSurfaceParams !== undefined && targetNode !== undefined && storageNodeOf(targetNode).argumentOptional(nodeMap);
		const omittedInputArgs = targetNode !== undefined && classifyFactoryShape(targetNode, nodeMap) === 'spread' ? '...args.slice(1)' : '...args';
		const splicedEnvelope = surface.singleField === undefined ? undefined : splicedEnvelopeOf(surface.singleField, nodeMap);
		const targetShape = targetNode === undefined ? null : classifyFactoryShape(targetNode, nodeMap);
		const targetTakesNodes = targetShape === 'spread' || targetShape === 'elements' || targetShape === 'forwarded' || targetShape === 'direct';
		const givenType = '(args[0] as { $type?: unknown }).$type';
		const prebuiltKinds = [forwardTarget, ...(splicedEnvelope === undefined ? [] : [splicedEnvelope.kind])];
		const prebuiltTest = targetTakesNodes
			? prebuiltKinds.map((kind) => `${givenType} === (${factoryTypeDiscriminant(kind, nodeMap, kindEntries)})`).join(' || ')
			: `typeof ${givenType} === 'number'`;
		const prebuiltCheck = `(${prebuiltTest})`;
		const absentTest = surface.singleField !== undefined && !isRequired(surface.singleField) && listMayBeLeftOut(node, nodeMap) ? '(args[0] === undefined || (Array.isArray(args[0]) && args[0].length === 0))' : 'args[0] === undefined';
		const returnOf = (declared: RefusingParams): string => forwardedFoldType(node, declared, nodeMap, kindEntries) ?? `ReturnType<typeof _${fn}>`;
		const wrapper = [
			...[...emptyOverloads(ctx, node.kind), ...(backend.name === 'drafts' ? [] : forwarded.overloads.flatMap((declared) => declaredOverload(declared, returnOf(declared))))].map(overloadText),
			`${exportKw}function ${fn}(...args: unknown[]) {`
		];
		if (!forwardsTargetArguments(node, nodeMap)) {
			if (optionsOnlyRoutes(node, forwarded, nodeMap)) {
				wrapper.push(
					`  if (typeof args[0] === 'object' && args[0] !== null && !isNodeValue(args[0])) {`,
					`    return _${fn}(${targetEmpty} as Parameters<typeof _${fn}>[0], args[0] as never);`,
					`  }`
				);
			}
			if (!directParamOptional && targetTakesNoArgs) {
				wrapper.push(
					`  if (args.length === 0 || args[0] === undefined) {`,
					`    return _${fn}(${targetEmpty} as Parameters<typeof _${fn}>[0], args[1] as never);`,
					`  }`
				);
			}
			wrapper.push(
				`  if (${absentTest}) {`,
				`    return _${fn}(undefined as unknown as Parameters<typeof _${fn}>[0], args[1] as never);`,
				`  }`
			);
			wrapper.push(
				`  const prebuilt =`,
				`    typeof args[0] === 'object' && args[0] !== null &&`,
				`    ${prebuiltCheck};`,
				...(forwarded.hasOwnOptions
					? [
							`  if (args.slice(1).some((arg) => arg !== undefined) && typeof args[0] === 'object' && args[0] !== null && (args[0] as { $type?: unknown }).$type === (${factoryTypeDiscriminant(node.kind, nodeMap, kindEntries)})) {`,
							`    throw new TypeError('${node.typeName}: a built node carries its own options; pass them when the node is built');`,
							`  }`
						]
					: []),
				`  return prebuilt`,
				`    ? _${fn}(args[0] as Parameters<typeof _${fn}>[0], args[1] as never)`,
				`    : _${fn}(${targetBuilt('args[0]')} as Parameters<typeof _${fn}>[0], args[1] as never);`,
				'}'
			);
		} else {
			if (!directParamOptional && targetTakesNoArgs) {
				wrapper.push(`  if (args.length === 0 || args[0] === undefined) {`, `    return _${fn}(${targetBuilt(omittedInputArgs)} as Parameters<typeof _${fn}>[0]);`, `  }`);
			}
			wrapper.push(
				`  if (args.length === 0 || (args.length === 1 && ${absentTest})) {`,
				`    return _${fn}(undefined as unknown as Parameters<typeof _${fn}>[0]);`,
				`  }`,
				`  const built =`,
				`    typeof args[0] === 'object' && args[0] !== null &&`,
				`    ${prebuiltCheck};`,
				`  const builtSelf =`,
				`    typeof args[0] === 'object' && args[0] !== null &&`,
				`    (args[0] as { $type?: unknown }).$type === (${factoryTypeDiscriminant(node.kind, nodeMap, kindEntries)});`,
				`  if ((built || builtSelf) && typeof args[1] === 'object' && args[1] !== null && (args[1] as { $type?: unknown }).$type === undefined) {`,
				`    throw new TypeError('${node.typeName}: a built node carries its own options; pass them when the node is built');`,
				`  }`,
				`  return built && args[1] === undefined`,
				`    ? _${fn}(args[0] as Parameters<typeof _${fn}>[0])`,
				`    : _${fn}(${targetBuilt('...args')} as Parameters<typeof _${fn}>[0]);`,
				'}'
			);
		}
		lines.unshift(...wrapper);
		return renameUnusedConfigParam(lines);
	}
	if (ownText !== undefined) return lines.join('\n');
	if (backend.name === 'drafts') return renameUnusedConfigParam(lines);
	const declared = declarationOf(publicParams(surface));
	const builtOf = (reads: readonly { readonly slot: AssembledNonterminal; readonly param: string }[]): string => (surface.generic === undefined ? undefined : foldBuiltType(node, { shape: 'slots', reads }, nodeMap, kindEntries)) ?? builtName;
	const array = itemsArrayForm(node, surface, nodeMap, kindEntries);
	const forms = [{ params: declared, built: builtOf(foldReadsOf(storageNodeOf(node), surface, nodeMap)) }, ...(array === undefined ? [] : [{ params: array.declared, built: builtOf(array.reads) }])];
	if (leadingOptions !== undefined) {
		const overloads = [
			...emptyOverloads(ctx, node.kind),
			...forms.flatMap((form) => [...declaredOverload(form.params, form.built), ...declaredOverload(ledByOptions(leadingOptions.type, form.params), form.built)])
		];
		return renameUnusedConfigParam([...overloads.map(overloadText), ...lines]);
	}
	const plainImplementation = surface.generic === undefined && !takesItems;
	const overloads = [
		...emptyOverloads(ctx, node.kind, plainImplementation ? { typeParams: [], params: declaredParameters(surface.params), returnType: builtName } : undefined),
		...(plainImplementation ? [] : forms.flatMap((form) => declaredOverload(form.params, form.built)))
	];
	return renameUnusedConfigParam([...overloads.map(overloadText), ...lines]);
}

export function slotStoresKindIds(info: FieldStorageInfo | undefined): boolean {
	return info === undefined || info.kind === 'kindEnum' || info.kind === 'mixedEnum';
}

export function valueKindEntry(
	storage: TextValueStorage,
	slotInfo: FieldStorageInfo | undefined,
	kindEntries: readonly KindEnumEntry[]
): KindEnumEntry | undefined {
	if (storage.via !== 'kindId' || !slotStoresKindIds(slotInfo)) return undefined;
	return storage.kindId !== undefined ? kindEntries.find((e) => e.id === storage.kindId) : findKindEntry(kindEntries, storage.kind);
}

export function valueKindIdExpr(
	storage: TextValueStorage,
	slotInfo: FieldStorageInfo | undefined,
	kindEntries: readonly KindEnumEntry[]
): string | undefined {
	const entry = valueKindEntry(storage, slotInfo, kindEntries);
	return entry === undefined ? undefined : kindIdRef(entry);
}

export function valueStorageValue(storage: TextValueStorage, slotInfo: FieldStorageInfo | undefined, kindEntries: readonly KindEnumEntry[]): ValueExpression {
	const entry = valueKindEntry(storage, slotInfo, kindEntries);
	return entry === undefined ? stringValue(storage.text) : valueOfKindType(kindIdType(entry));
}

export function valueStorageExpr(
	storage: TextValueStorage,
	slotInfo: FieldStorageInfo | undefined,
	kindEntries: readonly KindEnumEntry[]
): string {
	return valueKindIdExpr(storage, slotInfo, kindEntries) ?? `'${escForSource(storage.text)}'`;
}

export function kindEnumTextValue(text: string, kindEntries: readonly KindEnumEntry[]): ValueExpression {
	const entry = findKindEntryForLiteral(kindEntries, text);
	return entry === undefined ? stringValue(text) : valueOfKindType(kindIdType(entry));
}

function inSlotOrder(setters: readonly SetterEntry[], slots: readonly AssembledNonterminal[]): SetterEntry[] {
	const at = new Map(slots.map((slot, index) => [slot.propertyName, index]));
	return [...setters].sort((a, b) => (at.get(a.name) ?? slots.length) - (at.get(b.name) ?? slots.length));
}

interface CopiedSlot {
	readonly slot: AssembledNonterminal;
	readonly local: string;
	readonly input: string;
	readonly partial: boolean;
}

interface PatchParam {
	readonly local: string;
	readonly rest?: true;
}

interface SetCase {
	readonly slots: readonly string[];
	readonly local: string;
	readonly input: string;
	readonly partial: boolean;
	readonly bound?: string;
	readonly lines: readonly string[];
}

interface SetTwin {
	readonly fn: string;
	readonly builtName: string;
	readonly held: readonly FactoryHeld[];
	readonly params: readonly PatchParam[];
	readonly cases: readonly SetCase[];
}

function setTwinLines({ fn, builtName, held, params, cases }: SetTwin): string[] {
	const reads = new Map(held.map((field) => [field.local, `${field.recorded} as ${field.type}`]));
	const arg = (param: PatchParam, set: SetCase): string => {
		const read = reads.get(param.local);
		if (read === undefined) throw new Error(`setTwinLines: ${fn} holds no ${param.local}`);
		const value = param.local !== set.local ? read : set.partial ? `{ ...(${read}), ...input }` : 'input';
		return param.rest === true ? `...(${value})` : value;
	};
	const inputs = cases.flatMap((set) => set.slots.map((slot) => `[${asciiJson(slot)}, ${set.input}]`));
	const fallbacks = new Map<string, string[]>();
	for (const set of cases) {
		const call = `${fn}$patch(source, ${params.map((param) => arg(param, set)).join(', ')})`;
		fallbacks.set(call, [...(fallbacks.get(call) ?? []), ...set.slots]);
	}
	return [
		`function ${fn}$set(source: object, ...[slot, input]: ${inputs.join(' | ')}): ${builtName} {`,
		'  if (!patchesByCopy(source)) {',
		'    const inputs = builtInputs(source);',
		'    switch (slot) {',
		...[...fallbacks].flatMap(([call, slots]) => [...slots.map((slot) => `      case ${asciiJson(slot)}:`), `        return ${call};`]),
		'    }',
		'  }',
		'  switch (slot) {',
		...cases.flatMap((set) => [
			...set.slots.map((slot, n) => `    case ${asciiJson(slot)}:${n === set.slots.length - 1 ? ' {' : ''}`),
			`      const ${set.local} = ${set.bound ?? 'input'};`,
			...set.lines.map((line) => `    ${line}`),
			'    }'
		]),
		'  }',
		'}'
	];
}

function renameUnusedConfigParam(lines: string[]): string {
	const idx = lines.findIndex((l) => /^(?:export )?function [\w$]+\((?:source: object, )?config\??:/.test(l));
	if (idx === -1) return lines.join('\n');
	if (!/\bconfig\b/.test(lines.slice(idx + 1).join('\n'))) {
		lines[idx] = lines[idx]!.replace(/\bconfig(\??:)/, '_config$1');
	}
	return lines.join('\n');
}

function resolveConfigType(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, hasRefineForms: boolean): string {
	const nodeStorage = storageNodeOf(node);
	if (hasRefineForms) return omitRegistered(`ConfigOf<T.${node.typeName}>`, nodeStorage);
	return `T.${surfaceNodeOf(node).typeName}.Config`;
}

export function listOptionKeys(surface: {
	readonly hasSeparatorKindOption: boolean;
	readonly hasDelimiterOption: boolean;
}): readonly string[] {
	return [
		...(surface.hasSeparatorKindOption ? ['separator'] : []),
		...(surface.hasDelimiterOption ? ['delimiter'] : [])
	];
}

const loneDelimiterSideOf = (list: AssembledList): 'leading' | 'trailing' | undefined => (list.singleElementNeedsTrailing ? 'trailing' : list.singleElementNeedsLeading ? 'leading' : undefined);

function loneItemDelimiter(list: AssembledList): { readonly dropped: (items: string, delimiter: string) => string; readonly refusal: string } | undefined {
	const side = loneDelimiterSideOf(list);
	if (side === undefined) return undefined;
	return { dropped: (items, delimiter) => `${items}.length === 1 && ${delimiter} === Delimiter.None`, refusal: `refuseLoneDelimiter(${asciiJson(list.kind)}, ${asciiJson(side)})` };
}

interface ListSetting {
	readonly option: string;
	readonly storageKey: string;
	readonly check: (value: string) => string;
}

function listSettings(node: AssembledList | AssembledAlias<AssembledList>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly ListSetting[] {
	const nodeStorage = storageNodeOf(node);
	const { candidateKindNames } = listOptionParts(nodeStorage, nodeMap, kindEntries);
	const setting = (option: string, refuse: string, members: readonly string[]): readonly ListSetting[] =>
		members.length === 0
			? []
			: [
					{
						option,
						storageKey: `_${option}`,
						check: (value) => `if (${['undefined', ...members].map((member) => `${value} !== ${member}`).join(' && ')}) ${refuse}(${asciiJson(`${node.typeName}.${option}`)}, ${asciiJson(members.map((member) => member.replace(/^TSKindId\./, 'kinds.')).join(', '))}, ${value});`
					}
				];
	return [...setting('separator', 'refuseSeparator', candidateKindNames.map((kind) => kindDiscriminantExpr(kind, nodeMap, kindEntries))), ...setting('delimiter', 'refuseSetting', delimiterMembersFor(nodeStorage))];
}

export function listOptionStorageSignatures({ optionMembers }: { readonly optionMembers: readonly PropertySignature[] }): readonly PropertySignature[] {
	return optionMembers.map(({ name, type }) => ({ name: `_${name}`, readonly: true, optional: true, type }));
}

export function listOptionDefaults(
	node: AssembledList,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): readonly { readonly key: string; readonly default: string }[] {
	const parts = listOptionParts(node, nodeMap, kindEntries);
	return [
		...(parts.hasSeparatorKindOption
			? [{ key: 'separator', default: declaredSeparatorDefault(node, nodeMap, kindEntries) ?? 'undefined' }]
			: []),
		...(parts.hasDelimiterOption ? [{ key: 'delimiter', default: 'undefined' }] : [])
	];
}

export function listHasOptions(node: AssembledList): boolean {
	return (
		node.separatorCandidateKindNames.length > 0 || node.leadingDelimiter === 'optional' || node.trailingDelimiter === 'optional'
	);
}

function listOptionParts(
	node: AssembledList,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
) {
	const hasSeparatorKindOption = node.separatorCandidateKindNames.length > 0;
	const candidateKindNames = hasSeparatorKindOption
		? node.separatorCandidateKindNames.filter((k) => hasCatalogEntry(kindEntries, k))
		: [];
	const hasDelimiterOption = node.leadingDelimiter === 'optional' || node.trailingDelimiter === 'optional';
	const separatorKind = unionType(candidateKindNames.map((k) => kindDiscriminantTypeExpression(k, nodeMap, kindEntries)));
	const required = separatorRequired(node);
	const optionMembers: PropertySignature[] = [
		...(hasSeparatorKindOption ? [{ name: 'separator', optional: !required, type: separatorKind }] : []),
		...(hasDelimiterOption ? [{ name: 'delimiter', optional: true, type: delimiterType(node) }] : [])
	];
	const optionsShape = optionMembers.length > 0 ? objectType(optionMembers) : undefined;
	return {
		separatorKindUnion: printTypeExpression(separatorKind),
		candidateKindNames,
		hasSeparatorKindOption,
		separatorRequired: required,
		hasDelimiterOption,
		optionMembers,
		optionsShape,
		optionsType: optionsShape === undefined ? undefined : printTypeExpression(optionsShape)
	};
}

export function listOptionsType(
	node: AssembledList,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string | undefined {
	return listOptionParts(node, nodeMap, kindEntries).optionsType;
}

export interface GroupSeatKey {
	readonly name: string;
	readonly field: string;
	readonly rest: boolean;
	readonly required: boolean;
}

export interface GroupSeatHint {
	readonly slot: string;
	readonly stored: string;
	readonly kind: string;
	readonly group: string;
	readonly factory: string;
	readonly optional: boolean;
	readonly keys: readonly GroupSeatKey[];
}

export function hasShapes(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): boolean {
	return groupSeatHints(node, nodeMap, kindEntries).length > 0 || coOptionalBranchOfNode(node) !== undefined;
}

export function anyShapes(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): boolean {
	return [...nodeMap.nodes.values()].some((node) => hasShapes(node, nodeMap, kindEntries));
}

function optionsOnlyRoutes(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, forwarded: ForwardedConstruction, nodeMap: NodeMap): boolean {
	if (!forwarded.optionsOnly || forwardsTargetArguments(node, nodeMap)) return false;
	const targetNode = nodeMap.nodes.get(forwarded.target);
	return forwarded.targetParams !== undefined && targetNode !== undefined && storageNodeOf(targetNode).argumentOptional(nodeMap);
}

function anyOptionsOnlyRoutes(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): boolean {
	return [...nodeMap.nodes.values()].some((node) => {
		if (!isAuthoredCompound(node)) return false;
		const forwarded = forwardedConstruction(node, resolveFactorySurface(node, nodeMap, kindEntries), nodeMap, kindEntries);
		return forwarded !== null && optionsOnlyRoutes(node, forwarded, nodeMap);
	});
}

export function groupSeatHints(
	node: AssembledNode,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): readonly GroupSeatHint[] {
	if (!isSlotBearingCompound(storageNodeOf(node))) return [];
	return flattenSeatsOf(node, nodeMap).flatMap((seat) => {
		const groupStorage = storageNodeOf(seat.group);
		if (!isSlotBearingCompound(groupStorage)) return [];
		const restKeys = new Set(
			(builtTypeSurfaceOf(seat.group, nodeMap, kindEntries)?.setters ?? []).filter((setter) => setter.rest).map((setter) => setter.name)
		);
		const slotByKey = new Map(groupStorage.slots.map((slot) => [slot.propertyName, slot]));
		const keys = seat.keys.map(({ key, field }) => {
			const slot = slotByKey.get(field)!;
			return {
				name: key === field ? slot.propertyName : prefixedKey(seat.slot.propertyName, slot.propertyName),
				field: slot.propertyName,
				rest: restKeys.has(slot.propertyName),
				required: isRequired(slot)
			};
		});
		return [
			{
				slot: seat.slot.propertyName,
				stored: `_${seat.slot.storageName}`,
				kind: seat.group.kind,
				group: seat.group.typeName,
				factory: seat.group.rawFactoryName!,
				optional: !isRequired(seat.slot),
				keys
			}
		];
	});
}

function groupSeatRuntimeSpecs(
	node: AssembledNode,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): readonly (readonly string[])[] {
	return groupSeatHints(node, nodeMap, kindEntries).map((hint) =>
		hint.keys.map((key) => {
			const missing = hint.keys.filter((other) => other !== key && other.required).map((other) => other.name);
			return `{ slot: ${asciiJson(hint.slot)}, key: ${asciiJson(key.name)}, field: ${asciiJson(key.field)},${key.rest ? ' rest: true,' : ''}${missing.length === 0 ? '' : ` missing: ${asciiJson(missing.join(', '))},`} make: ${hint.factory} }`;
		})
	);
}

export interface ElementConfigFact {
	readonly slot: string;
	readonly group: string;
	readonly factory: string;
	readonly keys: readonly string[];
	readonly config: TypeExpression;
}

export function elementConfigsOf(node: AssembledNode, nodeMap: NodeMap): readonly ElementConfigFact[] {
	return elementsSeatOf(node, nodeMap).map((seat) => ({
		slot: seat.slot.propertyName,
		group: seat.group.typeName,
		factory: seat.group.rawFactoryName!,
		keys: configKeysOf(seat.group),
		config: qualifiedIdentifier(`T.${seat.group.typeName}`, 'Config')
	}));
}

function elementConfigFields(fact: ElementConfigFact): string {
	return `keys: ${keyTest(fact.keys)}, make: ${fact.factory}`;
}

interface ListElementFacts {
	readonly items: string;
	readonly keys: readonly string[] | undefined;
	readonly factory: string;
	readonly wrapper: { readonly kindId: string; readonly content: string; readonly placer: string | undefined } | undefined;
}

function listElementFacts(list: AssembledList | AssembledAlias<AssembledList>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ListElementFacts | undefined {
	const items = canonicalSeparatedListField(storageNodeOf(list)).propertyName;
	const seat = elementConfigsOf(list, nodeMap).find((fact) => fact.slot === items);
	const wrapper = separatedListSurface(list, nodeMap, kindEntries).wrapper;
	if (wrapper === undefined) return seat === undefined ? undefined : { items, keys: seat.keys, factory: seat.factory, wrapper: undefined };
	if (seat !== undefined && seat.factory !== wrapper.factory) {
		throw new Error(`emitFactories: '${list.kind}' builds its element seat with ${seat.factory} but wraps its items with ${wrapper.factory}`);
	}
	return { items, keys: seat?.keys, factory: wrapper.factory, wrapper: { kindId: wrapper.kindId, content: wrapper.contentKey, placer: placerAt(bareContentSlot(wrapper.node, nodeMap)!, nodeMap) } };
}

function listElementFields(facts: ListElementFacts, configs: boolean): string {
	return [
		...(configs && facts.keys !== undefined ? [`keys: ${keyTest(facts.keys)}`] : []),
		`make: ${facts.factory}`,
		...(facts.wrapper === undefined ? [] : [`wrapper: { kind: ${facts.wrapper.kindId}, content: ${asciiJson(facts.wrapper.content)}${configs && facts.wrapper.placer !== undefined ? `, place: ${facts.wrapper.placer}` : ''} }`])
	].join(', ');
}

function elementSpecOf(kind: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	const list = listViewTarget(kind, nodeMap)?.list;
	if (list !== undefined) {
		const facts = listElementFacts(list, nodeMap, kindEntries);
		return facts === undefined ? '' : `, element: { ${listElementFields(facts, true)} }`;
	}
	const fact = itemsElementConfigOf(kind, nodeMap);
	return fact === undefined ? '' : `, element: { ${elementConfigFields(fact)} }`;
}

export function itemsElementConfigOf(kind: AssembledNode, nodeMap: NodeMap): ElementConfigFact | undefined {
	const items = itemsSlotOf(kind, nodeMap);
	return items === undefined ? undefined : elementConfigsOf(items.holder, nodeMap).find((fact) => fact.slot === items.slot.propertyName);
}

function elementSeatSpecs(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly { readonly slot: string; readonly spec: string }[] {
	const facts = storageNodeOf(node) instanceof AssembledList ? listElementFacts(node as AssembledList | AssembledAlias<AssembledList>, nodeMap, kindEntries) : undefined;
	const seats = elementConfigsOf(node, nodeMap)
		.filter((fact) => fact.slot !== facts?.items)
		.map((fact) => ({ slot: fact.slot, spec: elementConfigFields(fact) }));
	return facts === undefined ? seats : [...seats, { slot: facts.items, spec: listElementFields(facts, true) }];
}

export interface ListViewFacts {
	readonly element: string;
	readonly options: TypeExpression;
	readonly factory: string;
	readonly accessors: readonly string[];
}

export function listViewHint(
	node: AssembledNode,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): ListViewFacts | undefined {
	const target = listViewTarget(node, nodeMap);
	if (target === undefined) return undefined;
	const surface = separatedListSurface(target.list, nodeMap, kindEntries);
	const options = listOptionDefaults(storageNodeOf(target.list), nodeMap, kindEntries).map((option) => option.key);
	const accessors = [
		...(isSlotBearingCompound(storageNodeOf(node)) ? storageNodeOf(node).slots.map((slot) => slot.propertyName) : []),
		...options
	];
	const clash = accessors.find((name) => LIST_VIEW_MEMBERS.includes(name));
	if (clash !== undefined) {
		throw emitShapeFailure({
			code: 'list-view-slot-collision',
			ownerKind: node.kind,
			slotName: clash,
			message: `'${node.kind}' reads as a list, and its '${clash}' collides with the ReadonlyArray member of that name`,
			proposal: `rename the slot in the grammar layer: field('<name>', ...)`
		});
	}
	return {
		element: hoistedItemRead(target.list, nodeMap)?.type ?? surface.elemType,
		options: surface.optionsShape ?? objectType([]),
		factory: target.list.rawFactoryName!,
		accessors
	};
}

export function hoistedItemRead(node: AssembledNode, nodeMap: NodeMap): { readonly slot: string; readonly type: string } | undefined {
	const storage = storageNodeOf(node);
	if (!(storage instanceof AssembledList)) return undefined;
	const items = canonicalSeparatedListField(storage);
	if (wrapperChainFor(nodeMap, node.kind, items.name) === undefined) return undefined;
	return { slot: items.propertyName, type: `ReturnType<T.${node.typeName}[${asciiJson(items.propertyName)}]>[number]` };
}

export function listViewOwners(nodeMap: NodeMap): readonly AssembledNode[] {
	return [...nodeMap.nodes.values()].filter((node) => listViewTarget(node, nodeMap)?.owner !== undefined);
}

export function wrappedItemLists(
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): readonly { readonly list: AssembledList | AssembledAlias<AssembledList>; readonly wrapper: AssembledNode }[] {
	return [...nodeMap.nodes.values()].flatMap((node) => {
		if (!(storageNodeOf(node) instanceof AssembledList)) return [];
		const list = node as AssembledList | AssembledAlias<AssembledList>;
		const wrapper = separatedListSurface(list, nodeMap, kindEntries).wrapper;
		return wrapper === undefined ? [] : [{ list, wrapper: wrapper.node }];
	});
}

export interface ListViewPlan {
	readonly owner?: { readonly accessor: string; readonly storage: string };
	readonly elements: string;
	readonly count: string;
	readonly hoisted: boolean;
	readonly options: readonly { readonly key: string; readonly default: string }[];
	readonly wrapper?: string;
}

export function listViewPlanOf(
	node: AssembledNode,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): ListViewPlan | undefined {
	const target = listViewTarget(node, nodeMap);
	return target === undefined ? undefined : viewPlanOfTarget(target, nodeMap, kindEntries);
}

export function listSelfViewPlan(list: AssembledList | AssembledAlias<AssembledList>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ListViewPlan {
	return viewPlanOfTarget({ list }, nodeMap, kindEntries);
}

function decoratedTest(decorations: readonly { readonly accessor: string; readonly storage: string; readonly many: boolean }[]): string {
	if (decorations.length === 0) return '';
	return `, decorated: (node, holds) => ${decorations.map(({ accessor, storage, many }) => `holds(node, ${asciiJson(accessor)}, ${asciiJson(storage)}, ${many})`).join(' || ')}`;
}

function viewPlanOfTarget(
	target: { readonly owner?: AssembledNonterminal; readonly list: AssembledList | AssembledAlias<AssembledList> },
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): ListViewPlan {
	const wrapper = separatedListSurface(target.list, nodeMap, kindEntries).wrapper;
	const elements = canonicalSeparatedListField(storageNodeOf(target.list));
	return {
		...(target.owner === undefined ? {} : { owner: { accessor: target.owner.propertyName, storage: target.owner.storageKey } }),
		elements: elements.propertyName,
		count: elements.storageKey,
		hoisted: hoistedItemRead(target.list, nodeMap) !== undefined,
		options: listOptionDefaults(storageNodeOf(target.list), nodeMap, kindEntries),
		...(wrapper === undefined
			? {}
			: { wrapper: `{ kind: ${wrapper.kindId}, content: ${asciiJson(wrapper.contentProperty)}${decoratedTest(wrapper.decorations)} }` })
	};
}

interface HeldList extends HoistedList {
	readonly arrays?: ArrayBuild;
}

interface ArrayBuild {
	readonly holder: AssembledNonterminal;
	readonly kind: AssembledNode;
	readonly through: readonly AssembledNode[];
}

interface ListSlotTarget extends HeldList {
	readonly slot: AssembledNonterminal;
	readonly clears: boolean;
	readonly argumentsOf: AssembledNode | undefined;
}

function listSlotTargets(node: AssembledNode, ctx: InnerSideCtx, kindEntries: readonly KindEnumEntry[]): readonly ListSlotTarget[] {
	const { nodeMap } = ctx;
	const nodeStorage = storageNodeOf(node);
	const target = (slot: AssembledNonterminal, held: HeldList): ListSlotTarget => ({ slot, ...held, clears: !isRequired(slot) && !standsEmpty(held.wrappers[0] ?? held.kind, ctx, slot), argumentsOf: [...held.wrappers, held.kind].find((kind) => kind === configTupleKindAt(node, slot, nodeMap)) });
	if (!isSlotBearingCompound(nodeStorage) || node.foldedInto !== undefined) return [];
	return nodeStorage.slots.flatMap((slot) => {
		if (isMultiple(slot)) return [];
		const kinds = slotKindNames(slot);
		const own = kinds.length === 1 ? nodeMap.nodes.get(kinds[0]!) : undefined;
		if (own !== undefined && buildsFromItems(own, nodeMap) && takesItems(own, nodeMap, kindEntries)) {
			const arrays = itemsWrapped(node, slot, nodeMap) ? { arrays: { holder: slot, kind: own, through: [] } } : {};
			return [target(slot, { holder: slot, kind: own, wrappers: [], emptied: undefined, ...arrays })];
		}
		const held = heldListAt(node, slot, nodeMap, kindEntries);
		return held === undefined ? [] : [target(slot, held)];
	});
}

function heldListAt(node: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): HeldList | undefined {
	return hoistedListKind(node, slot, nodeMap) ?? heldByArray(node, slot, nodeMap, kindEntries);
}

function heldByArray(node: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): HeldList | undefined {
	const chain = wrapperChainFor(nodeMap, node.kind, slot.name);
	const holder = chain?.slots.at(-1) ?? slot;
	const arrays = arrayBuildAt(holder, nodeMap, kindEntries);
	return arrays === undefined ? undefined : { holder, kind: arrays.through[0] ?? arrays.kind, wrappers: chain?.storage.map((name) => nodeMap.nodes.get(name)!) ?? [], emptied: undefined, arrays };
}

function takesItems(kind: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): boolean {
	const forwards = isAuthoredCompound(kind) && listSpreadTarget(kind, nodeMap, kindEntries) !== null;
	return forwards || (buildsFromItems(kind, nodeMap) && listViewTarget(kind, nodeMap)?.owner === undefined);
}

function arrayBuildAt(holder: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ArrayBuild | undefined {
	const kind = isMultiple(holder) ? undefined : arrayKindAt(holder, nodeMap);
	if (kind === undefined) return undefined;
	if (takesItems(kind, nodeMap, kindEntries)) return { holder, kind, through: [] };
	const within = arrayBuildAt(heldSlotOf(holder, soleSlotFacts(kind, nodeMap)!.slot, nodeMap), nodeMap, kindEntries);
	return within === undefined ? undefined : { ...within, through: [kind, ...within.through] };
}

export interface ListSlotHintFacts {
	readonly slot: string;
	readonly holder: AssembledNonterminal;
	readonly kind: AssembledNode;
	readonly empty: 'refused' | 'cleared' | 'kept' | 'emptied';
	readonly alone: readonly AssembledNode[];
	readonly arrays?: ArrayBuild;
}

export function listSlotHints(node: AssembledNode, ctx: InnerSideCtx, kindEntries: readonly KindEnumEntry[]): readonly ListSlotHintFacts[] {
	return listSlotTargets(node, ctx, kindEntries).map(({ slot, holder, kind, emptied, clears, arrays, argumentsOf }) => {
		const fills = !isRequired(slot) || storageNodeOf(arrays?.kind ?? kind).argumentOptional(ctx.nodeMap);
		return { slot: slot.propertyName, holder, kind, alone: argumentsOf === undefined ? [] : aloneInArray(argumentsOf, ctx.nodeMap, true).map((name) => ctx.nodeMap.nodes.get(name)!), ...(arrays === undefined ? {} : { arrays }), empty: needsMoreWhenHeld(kind, holder, ctx.nodeMap) ? 'refused' : clears ? 'cleared' : emptied !== undefined ? 'emptied' : fills ? 'kept' : 'refused' };
	});
}

function formsSpecOf({ holder, forms }: Pick<HeldList, 'holder' | 'forms'>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	const held = membershipKindsOf((forms ?? []).map((form) => form.kind), nodeMap);
	const stored = held.filter((kind) => {
		const member = nodeMap.nodes.get(kind);
		return member !== undefined && storageNodeOf(member).storage === 'kindId';
	});
	const holderInfo = resolveFieldStorageInfo(holder, nodeMap);
	const words = holder.values.flatMap((value) => {
		const storage = valueStorageOf(value, nodeMap);
		return storage === undefined ? [] : textStoragesOf(storage).flatMap((text) => valueKindIdExpr(text, holderInfo, kindEntries) ?? []);
	});
	const units = [...new Set([...stored.map((kind) => kindDiscriminantExpr(kind, nodeMap, kindEntries)), ...words])];
	return `${forms === undefined ? '' : `, forms: ${oneOfTest('kind', held.map((kind) => kindDiscriminantExpr(kind, nodeMap, kindEntries)))}`}${units.length === 0 ? '' : `, units: ${oneOfTest('kind', units)}`}`;
}

function lonePlacerOf({ holder, forms = [] }: Pick<HeldList, 'holder' | 'forms'>, nodeMap: NodeMap): string | undefined {
	return forms.length === 0 ? undefined : placerAt(holder, nodeMap);
}

function listPlacersOf(ctx: InnerSideCtx, kindEntries: readonly KindEnumEntry[]): ReadonlySet<string> {
	const { nodeMap } = ctx;
	return new Set([...nodeMap.nodes.values()].flatMap((node) => listSlotTargets(node, ctx, kindEntries)).flatMap((target) => lonePlacerOf(target, nodeMap) ?? []));
}

function loneSpecOf(held: Pick<HeldList, 'holder' | 'forms'>, nodeMap: NodeMap): string {
	const placer = lonePlacerOf(held, nodeMap);
	return placer === undefined ? '' : `, place: ${placer}`;
}

function aloneSpecOf({ slot, kind, argumentsOf }: ListSlotTarget, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	const alone = wrapperChainOfSlot(nodeMap, slot) === undefined ? aloneInArray(kind, nodeMap, argumentsOf === kind) : [];
	return alone.length === 0 ? '' : `, alone: ${oneOfTest('kind', alone.map((name) => kindDiscriminantExpr(name, nodeMap, kindEntries)))}`;
}

function innerListOf(kind: AssembledNode, nodeMap: NodeMap): string | undefined {
	const content = placedSlotOf(kind.kind, nodeMap);
	return content === undefined || isMultiple(content) ? undefined : onlyNodeKind(content);
}

function innerListSpecOf(kind: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	const inner = innerListOf(kind, nodeMap);
	return inner === undefined ? '' : `, inner: ${kindDiscriminantExpr(inner, nodeMap, kindEntries)}`;
}

function listMakeText(holder: AssembledNonterminal, kind: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	const make = `${kind.rawFactoryName}`;
	const target = constructorHolderOf(holder, kind, nodeMap).kind;
	const inner = nodeMap.nodes.get(innerListOf(kind, nodeMap) ?? '');
	if (inner !== undefined && target !== kind && holdsOwnKind(inner, nodeMap)) {
		const calls = (text: string): string => `((${text}) as unknown as (...items: never[]) => never)`;
		const list = listMakeText(heldSlotOf(holder, placedSlotOf(kind.kind, nodeMap)!, nodeMap), inner, nodeMap, kindEntries);
		return `(...items: never[]) => items.length === 0 ? ${calls(make)}() : ${calls(make)}(${calls(list)}(...items))`;
	}
	const storage = storageNodeOf(target);
	const slot = storage instanceof AssembledList ? canonicalSeparatedListField(storage) : soleSlotFacts(target, nodeMap)?.slot;
	const chain = slot === undefined ? undefined : wrapperChainFor(nodeMap, target.kind, slot.name);
	const items = slot === undefined || !isMultiple(slot) ? 'items' : chain === undefined ? placedItems(slot, 'items', nodeMap) : `(${hoistedArgsWrap(chain, nodeMap, kindEntries, slot)})(items) as never[]`;
	return items === 'items' ? make : `(...items: never[]) => (${make} as unknown as (...items: never[]) => never)(...${items})`;
}

function arrayMakeText({ holder, kind, through }: ArrayBuild, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	const make = listMakeText(holder, kind, nodeMap, kindEntries);
	return through.length === 0 ? make : `(...items: never[]) => ${through.reduceRight((held, wrapper) => `${wrapper.rawFactoryName}(${held})`, `((${make}) as unknown as (...items: never[]) => never)(...items)`)}`;
}

function itemsNameOf(kind: AssembledNode, nodeMap: NodeMap): string {
	return (listViewTarget(kind, nodeMap)?.owner ?? itemsSlotOf(kind, nodeMap)?.slot ?? soleSlotFacts(kind, nodeMap)!.slot).propertyName;
}

function emptyListText({ slot, kind, wrappers, emptied, clears }: ListSlotTarget, nodeMap: NodeMap): string {
	const calling = (kinds: readonly AssembledNode[]): string => `, empty: () => ${kinds.reduceRight((held, wrapper) => `${wrapper.rawFactoryName}(${held})`, '')}`;
	if (clears) return '';
	if (emptied !== undefined && !storageNodeOf(kind).argumentOptional(nodeMap)) return calling(emptied);
	return isRequired(slot) ? '' : calling([...wrappers, kind]);
}

function formsBeside(slot: AssembledNonterminal, forms: HeldList['forms'], nodeMap: NodeMap): HeldList['forms'] {
	const spliced = splicedDisplayOf(slot, nodeMap);
	return spliced === undefined ? forms : [...(forms ?? []), spliced];
}

function listSlotSpecs(
	node: AssembledNode,
	ctx: InnerSideCtx,
	kindEntries: readonly KindEnumEntry[]
): readonly { readonly slot: string; readonly spec: string; readonly wrap?: string }[] {
	const { nodeMap } = ctx;
	return listSlotTargets(node, ctx, kindEntries).map((target) => ({ ...target, empty: emptyListText(target, nodeMap), alone: aloneSpecOf(target, nodeMap, kindEntries) })).map(({ slot, kind, holder, wrappers, forms, arrays, empty, alone }) => ({
		slot: slot.propertyName,
		spec: `kind: ${factoryTypeDiscriminant(kind.kind, nodeMap, kindEntries)}, items: ${asciiJson(itemsNameOf(kind, nodeMap))},${listNests(kind.kind, forms?.map((form) => form.kind) ?? [], nodeMap) ? ' nests: true,' : ''} optional: ${!isRequired(slot)}${empty}, make: ${arrays === undefined ? listMakeText(holder, kind, nodeMap, kindEntries) : arrayMakeText(arrays, nodeMap, kindEntries)}${elementSpecOf(constructorHolderOf(arrays?.holder ?? holder, arrays?.kind ?? kind, nodeMap).kind, nodeMap, kindEntries)}${arrays !== undefined ? ', arrays: true' : `${formsSpecOf({ holder, forms: formsBeside(slot, forms, nodeMap) }, nodeMap, kindEntries)}${loneSpecOf({ holder, forms }, nodeMap)}`}${innerListSpecOf(arrays?.kind ?? kind, nodeMap, kindEntries)}${alone}`,
		...(wrappers.length === 0 ? {} : { wrap: wrappers.reduceRight((inner, wrapper) => `${wrapper.rawFactoryName}(${inner})`, placedIn(holder, 'list', nodeMap)) })
	}));
}

export interface SeatPlan {
	readonly viewPlan: ListViewPlan | undefined;
	readonly slots: readonly { readonly slot: string; readonly spec: string; readonly wrap?: string }[];
	readonly groups: readonly { readonly hint: GroupSeatHint; readonly specs: readonly string[]; readonly given: readonly (string | undefined)[] }[];
	readonly elements: readonly { readonly slot: string; readonly spec: string }[];
}

export function seatPlanOf(
	node: AssembledNode,
	ctx: InnerSideCtx,
	kindEntries: readonly KindEnumEntry[]
): SeatPlan {
	const { nodeMap } = ctx;
	const specs = groupSeatRuntimeSpecs(node, nodeMap, kindEntries);
	return {
		viewPlan: listViewPlanOf(node, nodeMap, kindEntries),
		slots: listSlotSpecs(node, ctx, kindEntries),
		groups: groupSeatHints(node, nodeMap, kindEntries).map((hint, index) => ({ hint, specs: specs[index]!, given: hint.keys.map((key) => absentGroupValue(hint, key, ctx, kindEntries)) })),
		elements: elementSeatSpecs(node, nodeMap, kindEntries)
	};
}

function absentGroupValue(hint: GroupSeatHint, key: GroupSeatKey, ctx: InnerSideCtx, kindEntries: readonly KindEnumEntry[]): string | undefined {
	const { nodeMap } = ctx;
	const group = nodeMap.nodes.get(hint.kind)!;
	const groupStorage = storageNodeOf(group);
	if (!hint.optional || !isSlotBearingCompound(groupStorage)) return undefined;
	const slot = groupStorage.slots.find((candidate) => candidate.propertyName === key.field)!;
	const own: SetterEntry = { name: key.field, params: key.rest ? '...value: never[]' : 'value: never', body: placedAt(group, slot, 'value', nodeMap) };
	const [entry] = seatedSetters(withHoists([own], { kind: group.kind, slots: groupStorage.slots }, nodeMap, kindEntries), seatPlanOf(group, ctx, kindEntries));
	if (entry!.hoist === undefined && entry!.body === 'value') return undefined;
	const seated = entry!.hoist !== undefined || entry!.body !== own.body;
	const node = seated ? `const node = { $type: ${kindDiscriminantExpr(hint.kind, nodeMap, kindEntries)} }; ` : '';
	return `(args: readonly unknown[]) => { ${node}return ${appliedSetter(entry!, (body) => body)}; }`;
}

function storedHopOf(node: AssembledNode, slot: AssembledNonterminal): string {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledList) {
		const canonical = canonicalSeparatedListField(nodeStorage);
		return `storedSlotRead(this, ${asciiJson(canonical.propertyName)}, ${asciiJson(listContentStorageKey(nodeStorage))}, true, viewNode)`;
	}
	return `storedSlotRead(this, ${asciiJson(slot.propertyName)}, ${asciiJson(slot.storageKey)}, ${isMultiple(slot)}, viewNode)`;
}

export function chainItemsHop(nodeMap: NodeMap, chain: WrapperChain, hop: number): string {
	const target = listViewTarget(nodeMap.nodes.get(chain.storage[hop]!)!, nodeMap)!;
	const list = target.owner === undefined ? 'this' : `(this as unknown as Record<string, () => unknown>)[${asciiJson(target.owner.propertyName)}]!()`;
	return `hoistElements(ownerElements(${list}, ${asciiJson(canonicalSeparatedListField(storageNodeOf(target.list)).propertyName)}))`;
}

export function chainItemsAt(nodeMap: NodeMap, chain: WrapperChain): number | undefined {
	const last = chain.storage.length - 1;
	for (let hop = 0; hop <= last; hop++) {
		const node = nodeMap.nodes.get(chain.storage[hop]!)!;
		if (!isListKind(node, nodeMap)) continue;
		const lastNode = nodeMap.nodes.get(chain.storage[last]!);
		return hop === last || (hop === last - 1 && lastNode !== undefined && storageNodeOf(lastNode) instanceof AssembledList) ? hop : undefined;
	}
	return undefined;
}

function storedHoistOf(holder: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap): StoredHoist | undefined {
	const chain = wrapperChainFor(nodeMap, holder.kind, slot.name);
	if (chain === undefined) return undefined;
	const itemsAt = chainItemsAt(nodeMap, chain);
	const hops = chain.storage.slice(0, itemsAt === undefined ? undefined : itemsAt).map((kind, hop) => storedHopOf(nodeMap.nodes.get(kind)!, chain.slots[hop]!));
	if (itemsAt !== undefined) hops.push(chainItemsHop(nodeMap, chain, itemsAt));
	return { hops, list: chainReadsAsList(nodeMap, chain, slot) };
}

function storedAccessor(
	holder: AssembledNode,
	name: string,
	read: string,
	slot: AssembledNonterminal,
	nodeMap: NodeMap
): StoredAccessor {
	const required = isRequired(slot);
	if (!storesNodes(resolveFieldStorageInfo(slot, nodeMap))) return { name, read: blankForRead(hasBlankArm(slot), `this[INPUT].${read}`), required };
	const hoist = storedHoistOf(holder, slot, nodeMap);
	return { name, read, required, hydrates: isMultiple(slot) ? 'many' : 'one', ...(spelledReadOf(slot) === undefined ? {} : { slot }), ...(hoist === undefined ? {} : { hoist }) };
}

export function seatedSetterImports(ctx: InnerSideCtx, kindEntries: readonly KindEnumEntry[]): readonly string[] {
	const names = new Set<string>();
	for (const node of ctx.nodeMap.nodes.values()) {
		const plan = seatPlanOf(node, ctx, kindEntries);
		if (plan.slots.length > 0) names.add('listSlotWith');
		for (const name of ['hoistedWith', 'hoistRead', 'hoistThrough', 'hoistElements', 'ownerElements', 'wrapHoisted', 'wrapHoistedEach', 'isNodeOfKind', 'wholeOr']) names.add(name);
		if (plan.elements.length > 0) names.add('elementsWith');
		if (plan.groups.some(({ hint }) => hint.keys.length > 0)) for (const name of ['seatWith', 'groupField']) names.add(name);
		if (plan.viewPlan !== undefined) {
			const names_ =
				plan.viewPlan.owner === undefined
					? ['LIST_METHODS', 'listIterator', 'holdBuiltItems', 'holdReadItems', 'listItems', 'ownerElements', 'storedElements']
					: ['LIST_METHODS', 'listIterator', 'holdOwnedItems', 'hydrateStored'];
			for (const name of names_) names.add(name);
		}
	}
	return [...names];
}

export function separatedListSurface(
	node: AssembledList | AssembledAlias<AssembledList>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): {
	readonly elemType: string;
	readonly storageElemType: string;
	readonly strictElemType: string;
	readonly elementsType: string;
	readonly itemsType: string;
	readonly openItems: OpenItems;
	readonly itemsOver: (surface: BuilderSurface, element: (own: string, slot: AssembledNonterminal) => string) => string;
	readonly rawElementsType: string;
	readonly separatorKindUnion: string;
	readonly candidateKindNames: readonly string[];
	readonly hasSeparatorKindOption: boolean;
	readonly separatorRequired: boolean;
	readonly hasDelimiterOption: boolean;
	readonly optionMembers: readonly PropertySignature[];
	readonly optionsShape: TypeExpression | undefined;
	readonly optionsType: string | undefined;
	readonly wrapper?: {
		readonly kindId: string;
		readonly factory: string;
		readonly contentKey: string;
		readonly contentProperty: string;
		readonly node: AssembledNode;
		readonly decorations: readonly { readonly accessor: string; readonly storage: string; readonly many: boolean }[];
		readonly typeName: string;
	};
	readonly storageElementsType: string;
} {
	const nodeStorage = storageNodeOf(node);
	const contentSlot = canonicalSeparatedListField(nodeStorage);
	const baseElemType = fieldElementType(contentSlot, nodeMap, kindEntries);
	let elemType = withAdmittedTypes(baseElemType, contentSlot, nodeMap, kindEntries);
	let looseElemType = baseElemType;
	let wrapper: ReturnType<typeof separatedListSurface>['wrapper'];
	const contentKinds = slotKindNames(contentSlot);
	if (contentKinds.length === 1 && kindEntries) {
		const wKind = contentKinds[0]!;
		const entry = findKindEntry(kindEntries, wKind);
		const content = transparentWrapperContentSlot(wKind, nodeMap);
		const wrapperNode = nodeMap.nodes.get(wKind);
		const factoryName = wrapperNode?.rawFactoryName;
		const wrapperStorage = storageNodeOf(wrapperNode);
		const wrapperSlots = wrapperStorage !== undefined && isSlotBearingCompound(wrapperStorage) ? wrapperStorage.slots : [];
		if (wrapperNode !== undefined && entry !== undefined && content !== undefined && factoryName !== undefined) {
			wrapper = {
				kindId: kindIdRef(entry),
				factory: factoryName,
				contentKey: content.propertyName,
				contentProperty: content.propertyName,
				node: wrapperNode,
				decorations: wrapperSlots.filter((slot) => slot !== content).map((slot) => ({ accessor: slot.propertyName, storage: slot.storageKey, many: isMultiple(slot) })),
				typeName: wrapperNode.typeName
			};
			const contentType = fieldElementType(content, nodeMap, kindEntries);
			elemType = `${elemType} | ${withAdmittedTypes(contentType, content, nodeMap, kindEntries)}`;
			looseElemType = `${looseElemType} | ${contentType}`;
		}
	}
	const strictElemType = admitNodes(elemType);
	const seated = finalSeatOf(contentSlot) !== undefined;
	const listType = (whole: string, seat: (slot: AssembledNonterminal) => string): string =>
		seated ? slotListTypeOf(contentSlot, seat, 'mutable') : arrayTypeOf(nodeStorage.minimum, whole, 'mutable');
	const storageOf = (slot: AssembledNonterminal): string => fieldElementType(slot, nodeMap, kindEntries);
	const rawOf = (slot: AssembledNonterminal): string => withAdmittedTypes(storageOf(slot), slot, nodeMap, kindEntries);
	const looseElemTypeForArray = parenthesizeUnion(looseElemType);
	const looseSeat = looseSeatOf(storageOf, node, contentSlot, nodeMap, kindEntries);
	const itemsOver = (side: BuilderSurface, element: (own: string, slot: AssembledNonterminal) => string): string =>
		seated
			? slotItemsTypeOf(contentSlot, (slot) => element(side === 'strict' ? admitNodes(rawOf(slot)) : looseSeat(slot), slot))
			: itemsTypeOf(nodeStorage.minimum, element(side === 'strict' ? strictElemType : looseSlotOf(looseElemTypeForArray, node, contentSlot, nodeMap, kindEntries), contentSlot));
	return {
		elemType,
		storageElemType: baseElemType,
		strictElemType,
		elementsType: listType(strictElemType, (slot) => admitNodes(rawOf(slot))),
		itemsType: itemsOver('strict', (own) => own),
		openItems: openItemsOver(contentSlot, seated ? (slot) => admitNodes(rawOf(slot)) : () => strictElemType),
		itemsOver,
		rawElementsType: listType(elemType, rawOf),
		...listOptionParts(nodeStorage, nodeMap, kindEntries),
		wrapper,
		storageElementsType: listType(baseElemType, storageOf)
	};
}

function listBuiltTypeSurface(
	node: AssembledList | AssembledAlias<AssembledList>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): BuiltTypeSurface {
	const nodeStorage = storageNodeOf(node);
	const canonical = nodeStorage.slots.length > 1 ? undefined : canonicalSeparatedListField(nodeStorage);
	const contentAccessorName = canonical?.propertyName ?? 'content';
	const surface = separatedListSurface(node, nodeMap, kindEntries);
	const setters: SlotSetter[] = [
		{ name: contentAccessorName, input: surface.rawElementsType, optional: false, rest: true },
		...(surface.hasSeparatorKindOption
			? [{ name: 'separator', input: surface.separatorKindUnion, optional: false, rest: false }]
			: []),
		...(surface.hasDelimiterOption ? [{ name: 'delimiter', input: delimiterUnionFor(nodeStorage), optional: true, rest: false }] : [])
	];
	const seated = seatedElementOf(node, nodeMap, kindEntries);
	const element =
		(row: 'BuildArgs' | 'LooseArgs') =>
		(own: string, slot: AssembledNonterminal): string =>
			seated === undefined ? `(${own})` : seated(row, own, slot);
	const looseElement = element('LooseArgs');
	return {
		mainType: `T.${node.typeName}`,
		members: [],
		setters,
		buildArgs: listRestParamType(surface.itemsOver('strict', element('BuildArgs')), surface.optionsType, surface.separatorRequired),
		looseArgs: listRestParamType(
			surface.itemsOver('loose', (own, slot) => looseElement([own, ...(surface.wrapper === undefined ? [] : [`T.${surface.wrapper.typeName}.LooseConfig`])].join(' | '), slot)),
			surface.optionsType,
			surface.separatorRequired,
			undefined,
			`list: ${looseListOf(node, nodeMap, kindEntries)}`
		),
		maxArgs: undefined
	};
}

export function declaredSeparatorDefault(
	node: AssembledList,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string | undefined {
	const declared = node.resolvedSeparatorArm;
	return declared === undefined ? undefined : kindDiscriminantExpr(declared, nodeMap, kindEntries);
}


export function withLeadingOptions(optionsType: string, params: readonly Parameter[]): Parameter[] {
	return [{ label: 'options', type: listOptionsParam(optionsType) }, ...params];
}


function leadingOptionsTest(head: string, keys: readonly string[]): string {
	return (
		`typeof ${head} === 'object' && ${head} !== null && !Array.isArray(${head}) && !('$type' in (${head} as object)) && ` +
		`Object.keys(${head} as object).every(${keyTest(keys)})`
	);
}

type GivenOption = (key: string) => string;

export function leadingOptionsSet(options: LeadingOptions | undefined, set: (items: string) => string, setWith: (items: string, given: GivenOption) => string, param = 'vs'): string {
	const items = set(`restItems(${param})`);
	if (options === undefined) return items;
	const head = `${param}[0]`;
	return `${leadingOptionsTest(head, options.keys)} ? ${setWith(`(restItems(${param}.slice(1)) as unknown as typeof ${param})`, (key) => `(${head} as unknown as ${options.type}).${key}`)} : ${items}`;
}

function optionsGiven({ type, keys }: LeadingOptions, given: GivenOption, current: (key: string) => string): string {
	return `{ ${keys.map((key) => `${key}: ${given(key)} ?? ${current(key)}`).join(', ')} } as ${type}`;
}

export function leadingOptionsSplit(options: LeadingOptions, restName: string, restType: string, source = 'args'): string[] {
	const head = `${source}[0]`;
	return [
		`  const _optsFirst = ${leadingOptionsTest(head, options.keys)};`,
		`  const options = (_optsFirst ? (${head} as unknown) : {}) as ${options.type};`,
		`  const ${restName} = (_optsFirst ? ${source}.slice(1) : ${source}) as unknown as ${restType};`
	];
}

function emitSeparatedListFactory(
	backend: Backend,
	node: AssembledList | AssembledAlias<AssembledList>,
	ctx: InnerSideCtx,
	kindEntries: readonly KindEnumEntry[]
): string | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!node.rawFactoryName) return undefined;
	const { nodeMap } = ctx;
	const fn = node.rawFactoryName;

	const isMultiField = nodeStorage.slots.length > 1;
	const canonical = isMultiField ? undefined : canonicalSeparatedListField(nodeStorage);
	const contentStorageKey = listContentStorageKey(nodeStorage);
	const contentAccessorName = canonical?.propertyName ?? 'content';
	const surface = separatedListSurface(node, nodeMap, kindEntries);
	const { elementsType, separatorKindUnion, hasSeparatorKindOption, hasDelimiterOption } = surface;
	const delimiterUnion = delimiterUnionFor(nodeStorage);
	const hasOptions = surface.optionsType !== undefined;
	const optionsType = surface.optionsType ?? '{  }';

	const lines: string[] = [];
	const listBuiltName = `T.${node.typeName}.Bound`;
	const refusedWords = canonical === undefined ? {} : refusedWordsAt(node, canonical, nodeMap, kindEntries);
	const elements = refusingParam('elements', surface.itemsType, { rest: true, ...refusedWords });
	const elementsArray = refusingParam('elements', `ListItems<${surface.itemsType}>`, refusedWords);
	const narrowedFor = (rest: boolean): string | undefined => (canonical === undefined ? undefined : foldBuiltType(node, { shape: 'slots', reads: [{ slot: canonical, param: refusingTypeParam(rest) }] }, nodeMap, kindEntries));
	const elementsNarrowed = narrowedFor(true);
	const elementsArrayNarrowed = narrowedFor(false);
	const elementsBuilt = elementsNarrowed ?? `ReturnType<typeof _${fn}>`;
	const elementsArrayBuilt = elementsArrayNarrowed ?? `ReturnType<typeof _${fn}>`;
	const overload = (...declared: readonly Signature[]): void => {
		if (backend.name !== 'drafts') lines.push(...declared.map((signature) => signatureText(`export function ${fn}`, signature)));
	};
	if (hasOptions) {
		if (!surface.separatorRequired) {
			overload({ ...elements, returnType: elementsBuilt }, { ...elementsArray, returnType: elementsArrayBuilt });
		}
		overload(...declaredOverload(ledByOptions(optionsType, elements), elementsBuilt), ...declaredOverload(ledByOptions(optionsType, elementsArray), elementsArrayBuilt));
		lines.push(`export function ${fn}(...args: unknown[]) {`);
		lines.push(...leadingOptionsSplit({ type: optionsType, keys: listOptionKeys(surface) }, 'given', 'readonly unknown[]'));
		lines.push(`  const elements = ${givenItems(backend, 'given')} as unknown as ${elementsType};`);
		lines.push(`  return _${fn}(elements, options);`);
		lines.push('}');
		lines.push(`function _${fn}(elements: ${elementsType}, options: ${optionsType}): ${listBuiltName} {`);
	} else {
		overload({ ...elements, returnType: elementsNarrowed ?? listBuiltName }, { ...elementsArray, returnType: elementsArrayNarrowed ?? listBuiltName });
		lines.push(`export function ${fn}(...given: unknown[]): ${listBuiltName} {`);
		lines.push(`  const elements = ${givenItems(backend, 'given')} as unknown as ${elementsType};`);
	}
	if (backend.name !== 'drafts') lines.push(...admitStatement(node.kind, nodeMap, kindEntries, 'elements'));
	const w = surface.wrapper;
	const contentHead: string[] = [];
	if (w !== undefined) {
		contentHead.push(`  const _mapped = elements.map((e): T.${w.typeName} => toElement(e, { ${listElementFields(listElementFacts(node, nodeMap, kindEntries)!, false)} }) as T.${w.typeName});`);
		contentHead.push(`  const ${contentStorageKey} = _mapped;`);
	} else {
		const checked = canonical === undefined ? 'elements' : checkedSlotInput(canonical, bareElementRejection(canonical, 'elements', nodeMap, node.typeName), nodeMap, kindEntries, node.typeName);
		const admitted = aliasContentAdmission(canonicalSeparatedListField(nodeStorage), checked, nodeMap, kindEntries, surface.storageElementsType);
		contentHead.push(`  const ${contentStorageKey} = ${admitted};`);
	}
	const sideHead: string[] = [];
	if (hasSeparatorKindOption) {
		if (declaredSeparatorDefault(nodeStorage, nodeMap, kindEntries) === undefined) {
			sideHead.push(`  if (options.separator === undefined) throw new Error('${node.kind}: its separator has no declared default; pass options.separator');`);
		}
		sideHead.push('  const _separator = options.separator;');
	}
	const lone = loneItemDelimiter(nodeStorage);
	if (hasDelimiterOption) {
		sideHead.push('  const _delimiter = options.delimiter;');
	}
	const settings = listSettings(node, nodeMap, kindEntries);
	sideHead.push(...settings.map(({ storageKey, check }) => `  ${check(storageKey)}`));
	const dataHead = [
		...contentHead,
		...sideHead,
		...(lone === undefined ? [] : [`  if (${lone.dropped('elements', '_delimiter')}) ${lone.refusal};`])
	];
	const dataParams: readonly DataParam[] = [
		{ name: 'elements', type: elementsType },
		{ name: 'options', type: optionsType }
	];
	const dataFields = [contentStorageKey, ...(hasSeparatorKindOption ? ['_separator'] : []), ...(hasDelimiterOption ? ['_delimiter'] : [])];
	lines.push(...backend.data.construct(backend.name, { builder: fn, node: node.typeName, params: dataParams, head: dataHead, fields: dataFields }));

	if (backend.name === 'drafts') {
		const kind = factoryTypeDiscriminant(node.kind, nodeMap, kindEntries);
		backend.kinds.add({ kind, build: draftBuildOf(fn, { items: contentStorageKey, ...(settings.length === 0 ? {} : { settings: settings.map(({ option, storageKey }) => [option, storageKey] as const) }) }), facts: draftFactsOf(node, backend.kinds, undefined, settings, nodeMap, kindEntries) });
		lines.push(stageLine(kind, dataFields, listBuiltName), '}');
		return lines.join('\n');
	}
	const plan = seatPlanOf(node, ctx, kindEntries);
	{
		const impl = hasOptions ? `_${fn}` : fn;
		const copies = canonical !== undefined && hasOptions && lone === undefined;
		const optionsSet = (option: string): Pick<SetterEntry, 'body' | 'reads'> =>
			copies
				? { body: `${impl}$set(node, ${asciiJson(option)}, { ${option}: v })`, reads: [] }
				: { body: `${impl}$patch(node, elements, { ...options, ${option}: v })`, reads: ['elements', 'options'] };
		const carriedOf = (items: string): string => (lone === undefined ? 'options' : `(${lone.dropped(items, 'options.delimiter')} ? { ...options, delimiter: undefined } : options)`);
		const setTo = (items: string, options: string | undefined): string => {
			const placed = placedAt(node, canonicalSeparatedListField(nodeStorage), items, nodeMap);
			return options === undefined ? `${impl}$patch(node, ...${placed})` : `${impl}$patch(node, ${placed}, ${options})`;
		};
		const contentSetOf = (items: string): string =>
			copies ? `${impl}$set(node, ${asciiJson(contentAccessorName)}, ${placedAt(node, canonicalSeparatedListField(nodeStorage), items, nodeMap)})` : setTo(items, hasOptions ? carriedOf(items) : undefined);
		const led: LeadingOptions | undefined = hasOptions ? { type: optionsType, keys: listOptionKeys(surface) } : undefined;
		const contentWith = (items: string, given: GivenOption): string => {
			const current = (key: string): string =>
				copies ? `(listSettingsOf(node) as ${optionsType} | undefined)?.${key}` : lone !== undefined && key === 'delimiter' ? `(${lone.dropped(items, 'options.delimiter')} ? undefined : options.delimiter)` : `options.${key}`;
			return setTo(items, optionsGiven(led!, given, current));
		};
		const contentSet = leadingOptionsSet(led, contentSetOf, contentWith);
		const setters: SetterEntry[] = [{ name: contentAccessorName, params: `...vs: ${elementsType}`, body: contentSet, reads: hasOptions && !copies ? ['options'] : [] }];
		if (hasSeparatorKindOption) {
			setters.push({ name: 'separator', params: `v: ${separatorKindUnion}`, ...optionsSet('separator') });
		}
		if (hasDelimiterOption) {
			setters.push({ name: 'delimiter', params: `v?: ${delimiterUnion}`, ...optionsSet('delimiter') });
		}
		const content: AdmittedSlot = { name: contentAccessorName, storage: contentStorageKey };
		if (backend.name === 'records') lines.push(...builderHandleLines(node, [content]));
		const typeExpr = factoryTypeDiscriminant(node.kind, nodeMap, kindEntries);
		const seated = seatedSetters(withHoists(setters, node, nodeMap, kindEntries), plan);
		const after: string[] = [];
		const held: FactoryHeld[] = [
			...(hasSeparatorKindOption || hasDelimiterOption ? [{ local: 'elements', type: elementsType, recorded: 'inputs.elements' }] : []),
			...(hasOptions ? [{ local: 'options', type: optionsType, recorded: 'inputs.options' }] : [])
		];
		if (backend.name === 'records' && canonical === undefined) {
			lines.push(...recordRefusalLines(node));
		} else if (backend.name === 'records') {
			const parts = recordParts(
				{
					node,
					kind: typeExpr,
					slots: [canonical!],
					listOptions: { delimiter: hasDelimiterOption, separator: hasSeparatorKindOption },
					setters: seated,
					inputs: recordInputLines(held),
					result: listBuiltName
				},
				nodeMap,
				backend.views
			);
			if (parts.patchTail !== undefined) after.push(...patchTwinLines(lines, impl, impl, parts.patchTail));
			if (copies) {
				const sideTail = parts.optionsTail;
				if (sideTail === undefined) throw new Error(`${node.kind}: a list with options has no place for them`);
				const cases: SetCase[] = [
					{
						slots: [contentAccessorName],
						local: 'elements',
						input: elementsType,
						partial: false,
						lines: [...contentHead, ...parts.slotTail(contentStorageKey)]
					},
					{
						slots: [...(hasSeparatorKindOption ? ['separator'] : []), ...(hasDelimiterOption ? ['delimiter'] : [])],
						local: 'options',
						input: optionsType,
						partial: true,
						bound: `{ ...(listSettingsOf(source) as ${optionsType}), ...input }`,
						lines: [...sideHead, ...sideTail]
					}
				];
				after.push(...setTwinLines({ fn: impl, builtName: listBuiltName, held, params: [{ local: 'elements' }, { local: 'options' }], cases }));
			}
			lines.push(...parts.tail);
			after.push(...parts.after);
		} else {
			const viewPlan = plan.viewPlan!;
			const members = objectMembersOf(node.typeName);
			const slot = canonicalSeparatedListField(nodeStorage);
			backend.views.add(node.kind, {
				members,
				type: typeExpr,
				accessors: [storedAccessor(node, contentAccessorName, contentStorageKey, slot, nodeMap)],
				setters: seated.map(({ name }) => name),
				plan,
				list: listSelfViewParts(viewPlan, contentStorageKey, contentAccessorName, members),
				trivia: triviaPositionsOf(node.kind, ctx),
				shapes: false,
				root: node.grammarRoot === true,
				verbatim: interiorOf(node) !== undefined
			});
			lines.push(
				...objectTailLines({
					type: typeExpr,
					view: backend.views.viewOfBuilt(members),
					fields: [objectField(node, slot, content, nodeMap), ...(hasSeparatorKindOption ? ['_separator'] : []), ...(hasDelimiterOption ? ['_delimiter'] : [])],
					given: viewPlan.hoisted ? [] : [contentStorageKey, ...(viewPlan.wrapper === undefined ? [] : ['elements'])],
					result: listBuiltName
				})
			);
		}
		lines.push('}');
		return withLinesAfter(backend, lines.join('\n'), after);
	}
}

interface TextFactoryNode {
	readonly kind: string;
	readonly kindEntry?: GeneratedKindEntry | undefined;
	readonly typeName: string;
	readonly rawFactoryName?: string;
}

function emitKindIdFactory(
	node: TextFactoryNode,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap
): string {
	const fn = node.rawFactoryName!;
	const id = kindDiscriminantType(node.kind, nodeMap, kindEntries);
	return `export const ${fn}: ${id} = ${id};`;
}

function kindDiscriminantType(
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string {
	return kindDiscriminantExpr(kind, nodeMap, kindEntries);
}

function emitTextFactory(
	backend: Backend,
	node: TextFactoryNode,
	params: string,
	textType: string,
	guard: string,
	kindEntries: readonly KindEnumEntry[],
	ctx: InnerSideCtx,
	typeParams: string,
	publicSignature: string | undefined
): string {
	const { nodeMap } = ctx;
	const typeExpr = factoryTypeDiscriminant(node.kind, nodeMap, kindEntries);
	const body: string[] = [...(publicSignature === undefined || backend.name === 'drafts' ? [] : [publicSignature]), ...textFactoryFunction(backend, node, node.rawFactoryName!, typeParams, params, textType, guard, kindEntries, ctx)];
	if (backend.name !== 'records') return body.join('\n');
	const leaf = backend.views.leaf({ kind: node.kind, kindId: nodeMap.nodes.get(node.kind)?.kindId, typeName: node.typeName }, typeExpr, triviaPositionsOf(node.kind, ctx));
	return [...body, ...(leaf.lines.length === 0 ? [] : ['', ...leaf.lines])].join('\n');
}

function textFactoryFunction(
	backend: Backend,
	node: TextFactoryNode,
	fn: string,
	typeParams: string,
	params: string,
	textType: string,
	guard: string,
	kindEntries: readonly KindEnumEntry[],
	ctx: InnerSideCtx
): string[] {
	const typeExpr = factoryTypeDiscriminant(node.kind, ctx.nodeMap, kindEntries);
	const literal = leafLiteralTypeOf(node.typeName, typeParams === WORD_TEXT_PARAMS ? 'W' : undefined);
	const body = [`export function ${fn}${typeParams}(${params}): ${literal} {`];
	if (backend.name === 'objects') backend.counts.set(fn, { builds: kindDiscriminantExpr(node.kind, ctx.nodeMap, kindEntries), takes: 1 });
	const textExpr = backend.data.text(backend.name, fn, textType, guard);
	if (backend.name === 'drafts' && fn === node.rawFactoryName) backend.kinds.addLeaf(kindEnumEntryOf(node.kindEntry!, kindEntries), textExpr);
	body.push(`  return ${backend.name === 'drafts' ? 'stageLeaf' : 'leafLiteral'}(${typeExpr}, ${textExpr}) as unknown as ${literal};`, '}');
	return body;
}

const WORD_TEXT_PARAMS = '<const W extends string>';

function leafLiteralTypeOf(typeName: string, text?: string): string {
	return `LeafLiteral<T.${typeName}.Bound['$type']${text === undefined ? '' : `, ${text}`}>`;
}

interface FluentKindEntry {
	kind: string;
	typeName: string;
	fluent: boolean;
}

export class FactoryEmitter implements CodegenEmitter<string> {
	readonly #ctx: EmitFactoriesConfig;
	readonly #kindEntries: readonly KindEnumEntry[];
	readonly #inlineKinds: readonly string[] | undefined;
	readonly #synthesizedKinds: ReadonlySet<string> | undefined;
	readonly #leafReConsts: Map<string, string>;
	readonly #preambleLines: string[];
	readonly #utilsImportAt: number;
	readonly #optionSlots: { readonly at: number; readonly names: readonly string[] };
	readonly #utilsImports: readonly string[];
	readonly #shared: { readonly from: number; readonly to: number; readonly names: readonly string[] };
	readonly #output: string[] = [];
	readonly #records: string[] = [];
	readonly #setters: string[] = [];
	readonly #drafts: string[] = [];
	readonly #data: DataConstructors;
	readonly #views = new BuiltViewTable();
	readonly #objectViews = new ObjectViewTable();
	readonly #counts = new Map<string, BuilderStamp>();
	readonly #draftKinds = new DraftKindTable();
	readonly #backends: readonly { readonly backend: Backend; readonly output: string[] }[];
	readonly #structure = new Map<number, StructureRow>();
	readonly #constants = new Map<string, string>();

	constructor(config: EmitFactoriesConfig) {
		const { nodeMap, generatedIdTables, inlineKinds, synthesizedKinds } = config;
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);

		const lines: string[] = [GENERATED_HEADER, ''];

		lines.push(`import type * as T from '../types-internal.js';`);
		lines.push(DELIMITER_IMPORT);
		lines.push(`import { TSKindId } from '../kinds.js';`);
		const optionSlots = optionSlotNames(nodeMap, kindEntries);
		const optionSlotsAt = lines.length;
		if (optionSlots.length > 0) lines.push(optionSlotsImportLine(optionSlots, FACTORIES_FROM.data));
		const usesElementWrap = wrappedItemLists(nodeMap, kindEntries).length > 0;
		const storageCoercionImports = collectStorageCoercionImports(nodeMap, kindEntries);
		lines.push(`import type { ${SMTREE_TYPES_IMPORT_CANDIDATES.join(', ')} } from '@semmetree/types';`);
		if (hasDelimited(nodeMap)) lines.push(`import type { DelimitedSpec } from '@semmetree/common/utils';`);
		lines.push(`import type { ${OBJECT_MEMBER_TYPES.join(', ')} } from '@semmetree/common/utils';`);
		const utilsImports = ['currentHandle', 'admitChildren', ...(hasDelimited(nodeMap) ? ['checkDelimited'] : []), ...([...nodeMap.nodes.values()].some((node) => followedBy(node) !== undefined) ? ['nodeText'] : []), ...(anyShapes(nodeMap, kindEntries) ? ['hasSlot'] : []), ...(anyOptionsOnlyRoutes(nodeMap, kindEntries) ? ['isNodeValue'] : []),...seatedSetterImports(config, kindEntries), 'rebuilt', 'refuseJSON', 'nodeEquals', 'RECEIVER', ...OBJECT_MEMBER_VALUES, ...triviaInnerImports(config), 'describeValue', 'restItems', ...blankArmImports(nodeMap), ...spelledReadImports(nodeMap), ...(usesElementWrap ? ['toElement'] : []), ...storageCoercionImports];
		const utilsImportAt = lines.length;
		lines.push(utilsImportLine(utilsImports));
		lines.push('');
		lines.push(...emitFluentSetterHelpers());
		lines.push('');

		const sharedFrom = lines.length;
		const leafReConsts = buildLeafReConsts(nodeMap, kindEntries, lines);
		buildDelimitedConsts(nodeMap, kindEntries, new Set(config.triviaKinds ?? []), leafReConsts, lines);
		const shared = lines.slice(sharedFrom);
		if (leafReConsts.size > 0) lines.push('');

		this.#data = new DataConstructors(new Map([...nodeMap.nodes.values()].flatMap((node) => (node.rawFactoryName === undefined ? [] : [[node.rawFactoryName, node.typeName] as const]))));
		this.#backends = [
			{ backend: { name: 'objects', data: this.#data, views: this.#objectViews, counts: this.#counts }, output: this.#output },
			{ backend: { name: 'records', data: this.#data, views: this.#views, setters: this.#setters }, output: this.#records },
			{ backend: { name: 'drafts', data: this.#data, kinds: this.#draftKinds }, output: this.#drafts }
		];
		this.#ctx = config;
		this.#kindEntries = kindEntries;
		this.#inlineKinds = inlineKinds;
		this.#synthesizedKinds = synthesizedKinds;
		this.#leafReConsts = leafReConsts;
		this.#preambleLines = lines;
		this.#utilsImportAt = utilsImportAt;
		this.#utilsImports = utilsImports;
		this.#optionSlots = { at: optionSlotsAt, names: optionSlots };
		this.#shared = { from: sharedFrom, to: sharedFrom + shared.length, names: sharedNames(shared) };
	}

	emitLeaf(node: AssembledPattern | AssembledKeyword | AssembledPunctuation | AssembledEnum | AssembledAlias<AssembledPattern | AssembledKeyword | AssembledPunctuation | AssembledEnum>): void {
		const constant = factory.constant(node, this.#ctx.nodeMap, this.#kindEntries);
		if (constant !== undefined) {
			this.#constants.set(node.rawFactoryName!, constant);
			return;
		}
		for (const { backend, output } of this.#backends) factory.leaf(backend, output, node, this.#ctx, this.#leafReConsts, this.#kindEntries);
	}

	#emitAlias(node: AssembledAlias<StorageNode>): void {
		switch (node.storageNode.modelType) {
			case 'supertype':
				return;
			case 'pattern':
			case 'enum':
				this.emitLeaf(node as AssembledAlias<AssembledPattern | AssembledEnum>);
				return;
			case 'keyword':
			case 'punctuation':
				if (isBuilderTextLeaf(node)) this.emitLeaf(node as AssembledAlias<AssembledKeyword | AssembledPunctuation>);
				return;
			case 'list':
				this.emitSeparatedList(node as AssembledAlias<AssembledList>);
				return;
			default:
				this.emitBranch(node as AssembledAlias<FieldCarryingNode>);
		}
	}
	emitBranch(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>): void {
		for (const { backend, output } of this.#backends) factory.branch(backend, output, node, this.#ctx, this.#kindEntries, this.#leafReConsts);
		this.#recordStructure(node, compoundStructureRow(node, this.#ctx.nodeMap, this.#kindEntries));
	}

	emitSeparatedList(node: AssembledList | AssembledAlias<AssembledList>): void {
		for (const { backend, output } of this.#backends) factory.separatedList(backend, output, node, this.#ctx, this.#kindEntries);
		this.#recordStructure(node, listStructureRow(node, this.#ctx.nodeMap, this.#kindEntries));
	}

	#recordStructure(node: AssembledNode, row: StructureRow | undefined): void {
		if (row !== undefined && node.rawFactoryName !== undefined && node.kindId !== undefined) this.#structure.set(node.kindId, row);
	}

	get structure(): ReadonlyMap<number, StructureRow> {
		return this.#structure;
	}

	settersOf(kind: string): readonly string[] {
		return this.#objectViews.settersOf(kind);
	}

	dispatchNode(kind: string, node: AssembledNode): void {
		const emission = classifyFactoryEmission(kind, node, {
			nodeMap: this.#ctx.nodeMap,
			kindEntries: this.#kindEntries,
			inlineKinds: this.#inlineKinds,
			synthesizedKinds: this.#synthesizedKinds
		});
		if (
			emission === 'skip-inline-kind' ||
			emission === 'skip-synthesized-kind' ||
			emission === 'skip-missing-parser-symbol'
		) {
			reportSkippedParserSymbol(kind, 'factory', emission);
		}
		if (emission !== 'emit') return;

		switch (node.modelType) {
			case 'alias':
				this.#emitAlias(node);
				break;
			case 'pattern':
			case 'enum':
				this.emitLeaf(node);
				break;
			case 'keyword':
			case 'punctuation':
				if (isBuilderTextLeaf(node)) this.emitLeaf(node);
				break;
			case 'envelope':
			case 'branch':
			case 'lexedPattern':
				this.emitBranch(node);
				break;
			case 'polymorph':
			case 'supertypeEnvelope':
				if (storageNodeOf(node) instanceof AssembledSupertype) break;
				this.emitBranch(node);
				break;
			case 'list':
				this.emitSeparatedList(node);
				break;
			default:
				break;
		}
	}

	finalize(): string {
		return this.#module('objects', this.#output);
	}

	finalizeViews(): string {
		return this.#module('objectViews', []);
	}

	finalizeRecords(): string {
		return this.#module('records', this.#records);
	}

	finalizeSetters(): string {
		return this.#module('setters', this.#setters);
	}

	finalizeDrafts(): string {
		return this.#module('drafts', this.#drafts);
	}

	finalizeData(): string {
		return this.#module('data', [...this.#constants.values(), ...this.#data.lines()]);
	}

	finalizeWith(): string {
		return [GENERATED_HEADER, '', "import { callSetter, type WithMembers } from '@semmetree/common/utils';", '', ...this.#objectViews.setterFunctionLines(), ''].join('\n');
	}

	finalizeDispatch(objects: string): string {
		const builders = [...objects.matchAll(/^export (function|const) (build\w+)/gm)];
		const stray = builders.filter(([, form]) => form === 'const').map(([, , name]) => name!);
		if (stray.length > 0) throw new Error(`objects/build.ts declares ${stray.join(', ')}, a builder constant factories/data.ts does not hold`);
		const dispatched = [...new Set(builders.map(([, , name]) => name!))];
		const recorded = new Set([...this.#records.join('\n').matchAll(/^export function (build\w+)/gm)].map(([, name]) => name!));
		const unrecorded = dispatched.filter((name) => !recorded.has(name));
		if (unrecorded.length > 0) throw new Error(`arena storage has no builder for ${unrecorded.join(', ')}`);
		const placers = [...this.#placers().values()];
		const lines = [
			GENERATED_HEADER,
			'',
			"import type * as O from '../objects/build.js';",
			`import { ${['dispatched', 'engineBuilders', ...['hasLeading', 'withSidesOf'].filter((helper) => placers.some((placer) => placer.includes(`${helper}(`)))].join(', ')} } from '@semmetree/common/utils';`,
			...(placers.length === 0 ? [] : ["import { TSKindId } from '../kinds.js';"]),
			'',
			"export type * from '../objects/build.js';",
			`export { ${[...this.#shared.names, ...this.#constants.keys()].join(', ')} } from './data.js';`,
			'',
			'const builders = engineBuilders<typeof O>;',
			'',
			...dispatched.map((name) => `export const ${name} = /* @__PURE__ */ dispatched(() => builders().${name});`),
			'',
			...placers.flatMap((placer) => [placer, ''])
		];
		return lines.join('\n');
	}

	finalizeCounts(coercers: ReadonlyMap<string, BuilderStamp>): string {
		const marks = (module: string, stamps: ReadonlyMap<string, BuilderStamp>): string[] => [...stamps].map(([name, { builds, takes }]) => `counted(${module}.${name}, ${takes}, ${builds});`);
		const lines = [...marks('F', this.#counts), ...marks('C', coercers)];
		return [
			GENERATED_HEADER,
			'',
			"import * as C from './coerce.js';",
			"import * as F from './raw.js';",
			"import { counted } from '@semmetree/common/utils';",
			...(lines.some((line) => line.includes('TSKindId.')) ? ["import { TSKindId } from '../kinds.js';"] : []),
			'',
			...lines,
			''
		].join('\n');
	}

	#placers(): ReadonlyMap<string, string> {
		return placerTexts(this.#ctx.nodeMap, this.#kindEntries, listPlacersOf(this.#ctx, this.#kindEntries));
	}

	#sharedImportLines(module: Exclude<BuilderModule, 'data'>): string[] {
		const data = `'${FACTORIES_FROM[module]}/data.js'`;
		const constants = module === 'objects' || module === 'records' ? [...this.#constants.keys()] : [];
		const names = `{ ${this.#shared.names.join(', ')} }`;
		return [
			...(constants.length === 0 ? [] : [`import { ${constants.join(', ')} } from ${data};`, `export { ${constants.join(', ')} };`]),
			...(this.#shared.names.length === 0 ? [] : [`import ${names} from ${data};`, ...(module === 'objects' ? [`export ${names};`] : [])])
		];
	}

	#module(module: BuilderModule, output: readonly string[]): string {
		const lines = [...this.#preambleLines];
		const { at, names } = this.#optionSlots;
		if (names.length > 0) lines[at] = optionSlotsImportLine(names, FACTORIES_FROM[module]);
		const placers = this.#placers();
		if (module !== 'data') lines.splice(this.#shared.from, this.#shared.to - this.#shared.from, ...this.#sharedImportLines(module));
		const utils = [...this.#utilsImports, ...(MODULE_UTILS[module] ?? [])];
		const setterFunctions = module === 'objectViews' ? this.#objectViews.setterFunctionNames() : [];
		const built = module === 'objects' ? this.#objectViews.builtViewNames() : [];
		lines.splice(this.#utilsImportAt, 1, utilsImportLine(utils), ...MODULE_IMPORTS[module], ...(built.length === 0 ? [] : [`import { ${built.join(', ')} } from './views.js';`]), ...(setterFunctions.length === 0 ? [] : [`import { ${setterFunctions.join(', ')} } from '../factories/with.js';`]), ...(module === 'setters' ? childBuilderImports(output, placers) : []));
		for (const source of output) {
			lines.push(source);
			lines.push('');
		}
		if (module === 'objects' || module === 'records') lines.push(...emitFluentKindMap(buildFluentKindEntries(this.#ctx.nodeMap, this.#kindEntries)), '');
		if (module === 'objectViews') lines.push(...this.#objectViews.lines(viewedKinds(this.#ctx, this.#kindEntries, this.#objectViews)), '');
		if (module === 'records') lines.push(...this.#views.tableLines(), '');
		if (module === 'setters') lines.push(...this.#views.withNodeLines(), '');
		if (module === 'drafts') lines.push(...this.#draftKinds.lines(this.#kindEntries), '', ...triviaInteriorLines(viewedKinds(this.#ctx, this.#kindEntries, this.#objectViews), this.#ctx), '', ...refusedCommentsLines(this.#ctx.commentSides ?? new Map(), new Set([...whitespaceTriviaKinds(this.#ctx.nodeMap), ...depthTriviaKinds(this.#ctx.nodeMap)]), this.#kindEntries), '');
		return pruneUnusedImports(lines, ['T', 'TSKindId', 'kindIdFromName', 'Delimiter', 'DelimitedSpec', 'D', 'R', 'stageLeaf', 'stageNode', ...SMTREE_TYPES_IMPORT_CANDIDATES, ...OBJECT_MEMBER_TYPES, ...RECORD_VIEW_TYPES, ...utils, ...optionSlotNames(this.#ctx.nodeMap, this.#kindEntries), ...this.#shared.names.map(importLocalName)]).join('\n');
	}

}

function objectMembersOf(typeName: string): string {
	return `object${typeName}`;
}

const OBJECT_MEMBER_VALUES = ['HANDLE', 'SELF', 'TREE', 'INPUT', 'ERROR_KIND_ID', 'startOf', 'placeSlot', 'callSetter', 'objectSlot', 'objectSlots', 'objectList', 'ownedList', 'listLength', 'listSeparatorOf', 'listOption', 'readInterior', 'receiverOf', 'applySetter', 'fillsSlot', 'refuseLoneDelimiter', 'refuseSeparator', 'refuseSetting', 'storedSlotRead', 'triviaLeading', 'triviaTrailing', 'triviaWith', 'handleUpdate', 'handleWithEdits', 'objectRender', 'objectEngine', 'objectQuery', 'objectDispose', 'showPosition', 'leafView', 'interiorLeafView', 'errorView', 'handleToString', 'handleSave', 'renderText', 'leafLiteral'];
const OBJECT_MEMBER_TYPES = ['Held', 'Received', 'EngineHandle', 'ListViewWrapper', 'NodeData', 'ObjectLink', 'WithMembers'];

const SMTREE_TYPES_IMPORT_CANDIDATES = ['Admit', 'BareArray', 'BareNodesAt', 'LeafLiteral', ...LIST_ROW_TYPES, 'AnyUntypedNode', 'ConfigOf', 'LooseValue', 'NonEmptyArray', 'TwoOrMoreArray', 'NumberBeside', 'NumericConfig', 'NumericLiteral', 'OmitEach', 'RefuseUndeclared', 'RefusingArgument', 'RefusingConfig', 'SupertypeSurface', 'FoldBuilt', 'WidenSlots', 'RefusedWordsAt'];
