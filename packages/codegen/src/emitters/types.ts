import { asciiJson } from '../util/generated-source.ts';
import { formTypeName, pinnedReads, seatedRowsOf } from './overlays/polymorphs.ts';
import { collectPolymorphWires, type PolymorphWires } from '../compiler/model/polymorphs.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { findOwnKindEntry, modelKindOfEntry, treeNameOf } from '@semmetree/model/symbol-table';
import type { AssembledAlias, SlotBearingCompound } from '../compiler/model/node-map.ts';
import type { NodeMap } from '../compiler/types.ts';
import { AssembledSupertype, foldedKindOf, isBuilderlessPunctuationLeaf, isDeclaredSupertype, isFoldedCopy, isNamelessCopy, isNodeRef, isWordOrBuilderTextLeaf, nodeOfRef, slotMinimum, surfaceNodeOf, withoutMinimum, type NodeOrTerminal, type NodesCtx } from '../compiler/model/node-map.ts';
import { AbstractAssembledCompound, delimiterPreferenceOf, isFixedTextLeaf, isKindIdStored, separatorCandidateTexts, storageNodeOf } from '../compiler/model/node-map.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import { assertNever } from '../polymorph-variant.ts';
import { NUMBER_BESIDE_KINDS, numberInputTypeOf, numericLeaves } from './interior.ts';
import { bareInteriorText, kindNumberShape, leafNumberShape, takesNumber } from '../compiler/model/interior.ts';
import { namePartsAt, nameTextOf } from '../compiler/model/name-text.ts';
import { kindDiscriminantExpr, kindDiscriminantType, kindRefOf, errorKindEntry, findKindEntryForLiteral, fixedTextKinds, hasKindId, kindIdRef, kindIdType } from './kind-discriminant.ts';
import { aliasIdsOf, collectKindEntries, findKindEntry, kindNamesById, isUncarriedCopyEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { kindTypeName } from '../compiler/model/casing.ts';
import { grammarNodeTypeName } from '../grammars.ts';
import { grammarTypeMapName } from './engine.ts';
import type { KindsEmitInput } from './inputs/kinds.ts';
import type { TypesEmitInput } from './inputs/types.ts';
import { TypesLines, printItem, type DeclaredItem } from './type-items.ts';
import { referencesOf, usedImports } from './type-references.ts';
import type { PropertyName, PropertySignature, TypeExpression } from './inputs/type-expression.ts';
import type { EnumMemberItem, ImportSpecifierInput, InterfaceItem, KindNameCaseItem, NamespaceItem, NamespaceMember, TypeAliasItem } from './inputs/types.ts';
import { arrayType, computedPropertyName, functionType, genericType, keyofType, lookupType, readonlyType, tupleType, intersectionType, literalType, objectType, predefinedType, printTypeExpression, propertyName, qualifiedIdentifier, stringPropertyName, stringUnionType, typeIdentifier, typeofType, unionType, uniqueTypes, verbatimType } from './type-expression.ts';
import { buildTriviaNodeType, resolveTriviaTypeNames } from './client-utils.ts';
export { collectCatalogKinds, kindDiscriminantExpr } from './kind-discriminant.ts';
export { collectKindEntries, kindIdMemberName, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';

function stampedDiscriminantType(
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): TypeExpression {
	if (findKindEntry(kindEntries, kind) === undefined) return literalType(kind);
	return kindDiscriminantType(kind, nodeMap, kindEntries);
}

function kindIdOrNeverType(kind: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression {
	return hasKindId(kind, kindEntries) ? kindDiscriminantType(kind, nodeMap, kindEntries) : predefinedType('never');
}

function kindDiscriminantTypeOrLiteral(kind: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression {
	const hasEntry = findOwnKindEntry(kindEntries, kind) !== undefined;
	if (!hasEntry) return literalType(kind);
	return kindDiscriminantType(kind, nodeMap, kindEntries);
}

import type { AssembledNode, AssembledNonterminal } from '../compiler/model/node-map.ts';
import { triviaPositionsOf } from './node-members.ts';
import {
	AssembledList,
	AssembledEnum,
	fixedTextOfKind,
	snakeToCamel
} from '../compiler/model/node-map.ts';
import { LIST_ROW_TYPES, possiblyEmptyListTypes, bareNodesType, catalogRowOfId, kindIdsType, slotStoredIds, soleWrappedKindOf, optionsTypeOf, refusedStartsOf, shadowedSlotTexts, isRequired, isMultiple, slotListType, finalSeatOf, referencedKinds, fieldTypeComponents, nodeType, typeNamed, namedMemberType, subtypesThroughCopies, emitsBuildArgsAlias, emitsPlainBuiltAlias, scalarLeafKinds, canonicalSeparatedListField, enumMemberDiscriminantType, needsNonEmptyHoist, spelledReadTypeExpression, kindEnumTextEntries, storedLeafTextEntries, type KindEnumTextEntry } from './shared.ts';
import { placedIdsAt } from './place.ts';
import { arrayFormAt, arrayKindAt, bareContentSlot, defaultArrayKind, directSlotOf, heldContentSlot, nodePlacementsAt, slotResolverKinds } from '../compiler/model/from.ts';
import { bareTextSlot, fromBareInput, bareValueSlot, lexedContentSlot, soleSlotFacts } from '../compiler/model/shared.ts';
import { isAffixedLeaf, rankedTextChecks, slotTextKinds, stringConstructibleTexts } from '../compiler/model/bare-text.ts';
import { slotLiteralValues, isSlotBearingCompound, isListStorage, classifyFromEmission } from '../compiler/model/shared.ts';
import { chainReadsAsList } from '../compiler/model/held-lists.ts';
import { alwaysHeld, chainHeldBy, heldListItems, heldSlotsOf, wrapperChainFor, type WrapperChain } from '../compiler/model/wrapper-chain.ts';
import { armClearsOfNode, builtTypeSurfaceOf, heldArgumentsType, listViewHint, elementConfigsOf, hoistedItemRead, listSlotHints, type ListSlotHintFacts, groupSeatHints, omitRegisteredType, spellingTypeExpression, widenSlotInputsType, splicedEnvelopeTypeExpression, separatedListSurface, listOptionStorageSignatures, slotSetter, holedType, type BuiltTypeSurface, wordSiteOf, foldKeywordEntries, foldSlotsOf, reservedWordTypeOf } from './factories.ts';
import { coOptionalBranchOfNode } from '../compiler/model/factories.ts';
import { hasBlankArm } from '../compiler/model/site-preferences.ts';
import { BLANK_KIND_ID } from '@semmetree/model/blank-arm';
import { declaredFormsOf, defaultFormOf, pinnedPropertiesOf, type BuilderForm } from '../compiler/model/refine-forms.ts';
import { omittableWithDefaultType } from './refine-emit.ts';
import { layoutKindAliasesOf, hintEmitterOf, hintType, optionArmsType, type AddressTables, type HintEmitter, type HintRoot } from './options.ts';
import type { SitePreference } from '../compiler/model/site-preferences.ts';
import { displayNameOf, displayedKinds, ownsItsDisplay } from '../compiler/model/display-name.ts';
import { continuationTriviaKinds, emptyForms, type EmptyForm, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { slotKindNames } from '../compiler/model/slot-kinds.ts';
import { keywordPresenceKind, keywordPresenceStorage, resolveFieldStorageInfo } from '../compiler/model/field-storage.ts';

type StructuralNode = SlotBearingCompound | AssembledAlias<SlotBearingCompound>;

export interface EmitTypesConfig extends InnerSideCtx {
	grammar: string;
	generatedIdTables: GeneratedIdTables;
	sites?: readonly SitePreference[];
	addresses?: AddressTables;
	triviaKinds?: readonly string[];
	wires?: PolymorphWires;
	entryRows?: ReadonlyMap<string, string>;
}

const missingKindTypes = new Map<string, string>();

export interface TypesModules {
	readonly types: TypesEmitInput;
	readonly internal: TypesEmitInput;
	readonly kinds: KindsEmitInput;
}

export function printTypesInput(input: TypesEmitInput): string {
	return input.items.map(printItem).join('\n');
}

export function emitTypes(config: EmitTypesConfig): string {
	return printTypesInput(emitTypesModules(config).types);
}

export function emitTypesModules(config: EmitTypesConfig): TypesModules {
	missingKindTypes.clear();
	const { grammar, nodeMap } = config;
	const { generatedIdTables } = config;
	const { structNodes, leafKinds, supertypes, tokenTexts, leafValueMap } = collectNodesByCategory(nodeMap);

	const nodeKinds = structNodes.map((n) => n.kind);
	const allKinds = [...nodeKinds, ...leafKinds];
	const generatedTypes = new Set<string>();
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const namedKindEntries = kindEntries.filter((entry) => entry.nameless !== true);

	const lines = new TypesLines();

	const leafMapKey = (kind: string): PropertyName => computedPropertyName(kindDiscriminantTypeOrLiteral(kind, nodeMap, kindEntries));
	const scalars = scalarLeafKinds(nodeMap);
	const scalarEntries = new Map<string, TypeExpression>();
	if (scalars.boolean !== undefined) {
		scalarEntries.set(scalars.boolean.trueKind, literalType(true));
		scalarEntries.set(scalars.boolean.falseKind, literalType(false));
	}
	for (const [kind, bigints] of numericLeaves(nodeMap)) scalarEntries.set(kind, bigints ? unionType([NUMBER_BESIDE_KINDS, predefinedType('bigint')]) : NUMBER_BESIDE_KINDS);
	for (const kind of leafKinds) {
		const node = nodeMap.nodes.get(kind);
		const storage = node === undefined ? undefined : storageNodeOf(node);
		if (storage?.modelType === 'enum' && storage.values.every((v) => /^\d+$/.test(v))) scalarEntries.set(kind, NUMBER_BESIDE_KINDS);
	}
	lines.item({ kind: 'typeAlias', name: 'LeafScalarMap', exported: true, type: objectType([...scalarEntries].map(([kind, type]) => ({ name: leafMapKey(kind), type }))) });

	const openTextKinds = rankedTextChecks(nodeMap, kindEntries).flatMap(({ kind, pattern }) => (pattern === undefined || tokenTexts.has(kind) || (leafValueMap.get(kind)?.length ?? 0) > 0 ? [] : [kind]));
	lines.item({
		kind: 'typeAlias',
		name: 'LeafStringMap',
		exported: true,
		type: objectType([
			...[...tokenTexts].map(([kind, text]) => ({ name: leafMapKey(kind), type: literalType(text) })),
			...[...leafValueMap].filter(([, values]) => values.length > 0).map(([kind, values]) => ({ name: leafMapKey(kind), type: stringUnionType(values) })),
			...openTextKinds.map((kind) => ({ name: leafMapKey(kind), type: predefinedType('string') }))
		])
	});

	emitKindIdEnumAndLookups(lines, kindEntries.filter((entry) => !isUncarriedCopyEntry(entry, nodeMap)), nodeMap);
	const aliases = config.sites === undefined ? undefined : layoutKindAliasesOf(nodeMap, kindEntries, config.sites);
	if (aliases !== undefined) {
		lines.item({ kind: 'typeAlias', name: 'WhitespaceKindId', exported: true, type: optionArmsType(aliases.whitespace) });
		lines.item({ kind: 'typeAlias', name: 'LayoutKindId', exported: true, type: optionArmsType(aliases.layout) });
	}
	const hints = config.addresses !== undefined ? hintEmitterOf(config.addresses, kindEntries, aliases, displayedKinds(nodeMap)) : undefined;

	if (supertypes.length > 0) {
		lines.heading('Scoped enums per supertype');
		const emittedKindEnums = new Set<string>();
		for (const st of supertypes) {
			const stNode = nodeMap.nodes.get(st.kind);
			const typeName = stNode?.typeName ?? kindTypeName(st.kind);
			const enumName = typeName + 'Kind';
			if (emittedKindEnums.has(enumName)) continue;
			emittedKindEnums.add(enumName);
			const seenSubMembers = new Set<string>();
			const members: EnumMemberItem[] = [];
			for (const sub of st.subtypes) {
				const subNode = nodeMap.nodes.get(sub);
				const member = subNode?.typeName ?? kindTypeName(sub);
				if (seenSubMembers.has(member)) continue;
				seenSubMembers.add(member);
				members.push({ name: member, value: sub });
			}
			lines.item({ kind: 'enum', name: enumName, members });
		}
	}

	lines.heading('Node types: concrete interfaces');

	const wordUnions = new InternedUnions('_W');
	const nodeUnions = new InternedUnions('_N');

	for (const node of structNodes) {
		generatedTypes.add(node.typeName);

		emitInterface(
			lines,
			node,
			config,
			stampedDiscriminantType(node.kind, nodeMap, kindEntries),
			kindEntries,
			wordUnions,
			nodeUnions
		);
	}
	for (const item of [...wordUnions.aliases(), ...nodeUnions.aliases()]) lines.item(item);

	emitLeafTerminalAliases(lines, leafKinds, nodeMap, generatedTypes, kindEntries);

	for (const [kind, name] of missingKindTypes) {
		if (generatedTypes.has(name)) continue;
		generatedTypes.add(name);
		lines.item({ kind: 'typeAlias', name, exported: true, type: genericType('Terminal', kindDiscriminantTypeOrLiteral(kind, nodeMap, kindEntries), predefinedType('string')) });
	}

	const internalLines = new TypesLines();
	const emittedSupertypes = emitSupertypeUnionDeclarations(lines, internalLines, supertypes, nodeMap, generatedTypes, kindEntries);
	emitSupertypeNamespaces(lines, internalLines, emittedSupertypes);
	emitFoldFacts(internalLines, nodeMap, kindEntries);

	collectAndEmitTokenTypeAliases(lines, nodeMap, generatedTypes, kindEntries);

	lines.item({ kind: 'typeAlias', name: grammarNodeTypeName(grammar), exported: true, type: genericType('NodeOfNamespaces', typeIdentifier('NamespaceMap')) });

	emitOptionsHints(lines, internalLines, [...allKinds.map((kind) => ({ kind, typeName: nodeMap.nodes.get(kind)?.typeName })), ...emittedSupertypes], generatedTypes, hints, nodeMap);

	assertNoCamelCaseCollisions(nodeKinds);

	lines.heading('Per-kind namespace interfaces: one computed base per kind');
	const namespaceKinds = nodeKinds.filter(
		(kind) =>
			generatedTypes.has(nodeMap.nodes.get(kind)!.typeName) &&
			findKindEntry(kindEntries, kind) !== undefined
	);
	for (const kind of namespaceKinds) {
		const node = nodeMap.nodes.get(kind)!;
		emitNamespaceInterfaceLine(
			lines,
			node.typeName,
			emitsPlainBuiltAlias(kind, node, { nodeMap, kindEntries })
				? builtTypeSurfaceOf(node, nodeMap, kindEntries)
				: undefined,
			coercerRowArgs(kind, node, nodeMap, kindEntries),
			emptyForms(config).get(kind)?.typeName
		);
	}
	const keywordNamespaceKinds = leafKinds.filter((kind) => {
		const node = nodeMap.nodes.get(kind)!;
		return isFixedTextLeaf(node) && generatedTypes.has(node.typeName) && hasKindId(kind, kindEntries);
	});
	const layoutKinds = nodeMap.layout;
	for (const kind of keywordNamespaceKinds) {
		const node = nodeMap.nodes.get(kind)!;
		const id = kindDiscriminantType(kind, nodeMap, kindEntries);
		const text = fixedTextOfKind(node);
		if (!layoutKinds.has(kind) && text === undefined) throw new Error(`types emitter: keyword kind '${kind}' has no fixed text`);
		lines.item(namespaceInterface(node.typeName, layoutKinds.has(kind) || text === undefined ? genericType('LayoutNs', id, id) : genericType('KeywordNs', id, literalType(text), id), []));
	}
	const leafNamespaceKinds = leafKinds.filter((kind) => {
		const node = nodeMap.nodes.get(kind)!;
		return (
			!isKindIdStored(node) &&
			generatedTypes.has(node.typeName) &&
			emitsBuildArgsAlias(kind, node, { nodeMap, kindEntries })
		);
	});
	for (const kind of leafNamespaceKinds) {
		const node = nodeMap.nodes.get(kind)!;
		lines.item(
			namespaceInterface(
				node.typeName,
				genericType('LeafNs', typeIdentifier(node.typeName), leafConstructionType(node), qualifiedIdentifier(node.typeName, 'Bound'), kindIdOrNeverType(kind, nodeMap, kindEntries), ...nameArgsOf(node, nodeMap)),
				[]
			)
		);
	}

	const namespaceMapKinds = [
		...namespaceKinds,
		...keywordNamespaceKinds,
		...leafNamespaceKinds.filter((kind) => hasKindId(kind, kindEntries))
	];
	const keyedBy = (kinds: readonly string[], valueOf: (node: AssembledNode, kind: string) => TypeExpression | undefined): PropertySignature[] =>
		kinds.flatMap((kind) => {
			const value = valueOf(nodeMap.nodes.get(kind)!, kind);
			return value === undefined ? [] : [{ name: computedPropertyName(kindDiscriminantTypeOrLiteral(kind, nodeMap, kindEntries)), type: value }];
		});
	lines.item({ kind: 'interface', name: 'NamespaceMap', exported: true, members: keyedBy(namespaceMapKinds, (node) => typeIdentifier(`${node.typeName}Ns`)) });
	const surfaceKinds = [...namespaceKinds, ...leafNamespaceKinds.filter((kind) => hasKindId(kind, kindEntries))];
	for (const surfaceName of ['Bound', 'Parsed']) {
		lines.item({ kind: 'interface', name: `${surfaceName}ByKindId`, exported: true, members: keyedBy(surfaceKinds, (node) => qualifiedIdentifier(node.typeName, surfaceName)) });
	}
	lines.item({ kind: 'interface', name: 'PortableReads', exported: true, members: [] });

	const fixedTextKindIds = uniqueTypes(fixedTextKinds(nodeMap, kindEntries).map(([kind]) => kindDiscriminantType(kind, nodeMap, kindEntries)));
	lines.item({ kind: 'typeAlias', name: 'FixedTextKindId', exported: true, type: unionType(fixedTextKindIds) });

	lines.item({ kind: 'interface', name: 'TypeKeyOf', exported: true, members: keyedBy(namespaceMapKinds, (node, kind) => (node.typeKey === undefined || !hasKindId(kind, kindEntries) ? undefined : literalType(node.typeKey))) });

	for (const member of ['Config', 'Bound', 'Loose', 'LooseConfig', 'BuildArgs', 'LooseArgs']) {
		const map = typeIdentifier('NamespaceMap');
		lines.item({ kind: 'typeAlias', name: `${member}For`, exported: true, typeParameters: [{ name: 'K', constraint: keyofType(map) }], type: lookupType(lookupType(map, typeIdentifier('K')), literalType(member)) });
	}

	lines.heading('Namespace sugar: merges with each data interface so consumers can write');
	lines.heading('<TypeName>.Config / .Bound / .Parsed / .Loose alongside using <TypeName> as a type.');
	const wires = config.wires ?? collectPolymorphWires(nodeMap, { silent: true });
	for (const kind of namespaceKinds) {
		const node = nodeMap.nodes.get(kind)!;
		lines.item(namespaceSugarOf(kind, node, kindDiscriminantTypeOrLiteral(kind, nodeMap, kindEntries), config, kindEntries, wires));
	}
	for (const kind of [...keywordNamespaceKinds, ...leafNamespaceKinds]) {
		const node = nodeMap.nodes.get(kind)!;
		const ns = typeIdentifier(`${node.typeName}Ns`);
		const surface = isKindIdStored(node) ? undefined : builtTypeSurfaceOf(node, nodeMap, kindEntries);
		const row = (name: string, member = name): TypeAliasItem => ({ kind: 'typeAlias', name, exported: true, type: lookupType(ns, literalType(member)) });
		const members: NamespaceMember[] = [
			row('Config'),
			...(surface === undefined ? [row('Bound'), row('Parsed', 'Bound')] : nodeSurfaceInterfaces(node, config, surface)),
			row('Loose'),
			row('LooseConfig'),
			row('BuildArgs'),
			row('LooseArgs'),
			{ kind: 'typeAlias', name: 'Kind', exported: true, type: kindIdOrNeverType(kind, nodeMap, kindEntries) }
		];
		lines.item({ kind: 'namespace', name: node.typeName, exported: true, members });
	}

	emitGrammarTypeMap(lines, config);
	emitDraftSlots(lines, structNodes, config, kindEntries);
	for (const [node, empty] of surfacedEmptyForms(config)) {
		const innerTrivia = (self: TypeExpression): PropertySignature => ({ name: '$trivia', readonly: true, type: intersectionType(genericType('TriviaSetterOf', self), genericType('InnerTrivia', self)) });
		const bound = qualifiedIdentifier(node.typeName, 'Bound');
		if (groupSeatHints(node, nodeMap, kindEntries).length > 0) {
			lines.item({ kind: 'typeAlias', name: empty.typeName, exported: true, type: intersectionType(bound, objectType([innerTrivia(typeIdentifier(empty.typeName))])) });
		} else {
			const reads = leftOutReads(node, nodeMap, kindEntries).map(
				([accessor, read]): PropertySignature => ({ name: propertyName(accessor), readonly: true, type: intersectionType(lookupType(bound, literalType(accessor)), functionType(read)) })
			);
			lines.item({ kind: 'interface', name: empty.typeName, exported: true, extends: [bound], members: [innerTrivia(typeIdentifier('this')), ...reads] });
		}
		lines.item({
			kind: 'namespace',
			name: empty.typeName,
			exported: true,
			members: [{ kind: 'typeAlias', name: 'Parsed', exported: true, type: intersectionType(qualifiedIdentifier(node.typeName, 'Parsed'), objectType([innerTrivia(qualifiedIdentifier(empty.typeName, 'Parsed'))])) }]
		});
	}

	if (config.entryRows !== undefined) {
		internalLines.item({
			kind: 'interface',
			name: 'SubBuilderRowKind',
			exported: true,
			members: [...config.entryRows].map(([path, kind]) => ({ name: stringPropertyName(path), type: kindDiscriminantTypeOrLiteral(kind, nodeMap, kindEntries) }))
		});
	}

	const narrowingNames = emitFoldNarrowings(lines, internalLines, nodeMap, generatedTypes, kindEntries);
	const typeItems = lines.items();
	const used = referencesOf(typeItems);
	const internalNames = [...new Set([...emittedSupertypes.filter((st) => st.internal && used.names.has(st.typeName)).map((st) => st.typeName), ...narrowingNames])];
	const imports = usedImports(
		[
			{ kind: 'import', source: '@semmetree/types', typeOnly: true, specifiers: vocabularySpecifiers },
			{ kind: 'import', source: '@semmetree/common/utils', typeOnly: false, specifiers: [{ name: 'Delimiter' }] },
			{ kind: 'import', source: './kinds.js', typeOnly: false, specifiers: [{ name: 'TSKindId' }], reexport: true },
			...(internalNames.length > 0 ? [{ kind: 'import' as const, source: './types-internal.js', typeOnly: true, specifiers: internalNames.map((name) => ({ name })) as [ImportSpecifierInput, ...ImportSpecifierInput[]] }] : []),
			{ kind: 'namespaceImport', source: './types-internal.js', name: 'T', typeOnly: true },
			{ kind: 'import', source: '@semmetree/common/error-kind', typeOnly: true, specifiers: [{ name: 'ERROR_KIND_ID' }] },
			{ kind: 'import', source: './is.js', typeOnly: true, specifiers: [{ name: 'KindMembers' }] },
			{ kind: 'import', source: './ir.js', typeOnly: true, specifiers: [{ name: 'ir' }] },
			{ kind: 'namespaceImport', source: './factories/raw.js', name: 'F$', typeOnly: true }
		],
		used
	);
	const internalAliases = new Set(emittedSupertypes.filter((st) => st.internal).map((st) => st.typeName));
	return {
		types: { items: [...imports, ...typeItems] },
		internal: internalModule(internalLines.items(), [...generatedTypes].filter((name) => !internalAliases.has(name))),
		kinds: kindsEmitInput(namedKindEntries)
	};
}

function internalModule(items: readonly DeclaredItem[], publicTypeNames: readonly string[]): TypesEmitInput {
	const used = referencesOf(items);
	const imports = usedImports(
		[
			{ kind: 'import', source: '@semmetree/types', typeOnly: true, specifiers: vocabularySpecifiers },
			{ kind: 'import', source: './types.js', typeOnly: true, specifiers: [...publicTypeNames, 'BoundByKindId', 'LeafScalarMap', 'TSKindId'].map((name) => ({ name })) as [ImportSpecifierInput, ...ImportSpecifierInput[]] },
			{ kind: 'exportStar', source: './types.js' }
		],
		used
	);
	return { items: [...imports, ...items] };
}

const VOCABULARY_IMPORTS: readonly (string | ImportSpecifierInput)[] = [
	'NumberBeside',
	'AnyUntypedNode',
	'ConfigOf',
	'LooseConfigOf',
	'WidenSlots',
	'LooseValue',
	'ArrayArgs',
	'BareArray',
	'DirectValue',
	'BareNodesAt',
	'NodeNs',
	'KeywordNs',
	'LayoutNs',
	'LeafNs',
	'NameArgs',
	'Terminal',
	'TriviaFlanks',
	'NonEmptyArray',
	'TwoOrMoreArray',
	{ name: 'BooleanKeyword', local: 'BaseBooleanKeyword' },
	{ name: 'CountedKeyword', local: 'BaseCountedKeyword' },
	'KindEnum',
	'NodeOfNamespaces',
	'OmitEach',
	'FormItems',
	'OmitRegistered',
	'NoneOf',
	'GatedList',
	'WithoutGroup',
	'ArmRows',
	'CoOptionalRows',
	'BranchHint',
	'BranchShapesOf',
	'RenameKeys',
	'GrammarTypeMap',
	'NodeMethods',
	'HoldsTrivia',
	'WithEdits',
	'HoldsTree',
	'NodeMarker',
	'SavesFile',
	'TriviaSetter',
	'GrammarInnerTrivia',
	'SlotHint',
	'ListViewHint',
	'ListSlotHint',
	'DraftRead',
	'DraftWrite',
	'PlacedHint',
	'FlatHint',
	'FlatShapesOf',
	'BoundOf',
	'ParsedOf',
	'Admit',
	...LIST_ROW_TYPES,
	'SupertypeSurface',
	'WithNode',
	'BoundWithNode',
	'QueryFacet',
	'Snapshot',
	'Proven',
	'KeyRefusesEmpty',
	'StartingWith',
	'SetterRefusesEmpty'
];

const vocabularySpecifiers = VOCABULARY_IMPORTS.map((specifier): ImportSpecifierInput => (typeof specifier === 'string' ? { name: specifier } : specifier)) as [ImportSpecifierInput, ...ImportSpecifierInput[]];

function surfacedEmptyForms(config: EmitTypesConfig): readonly (readonly [node: AssembledNode, empty: EmptyForm])[] {
	return [...emptyForms(config)].flatMap(([kind, empty]) => {
		const node = config.nodeMap.nodes.get(kind)!;
		return surfaceNodeOf(node) === node ? [[node, empty] as const] : [];
	});
}

const GRAMMAR_BUILD = typeofType('ir');
const UPDATES = genericType('NodeMethods', GRAMMAR_BUILD);
const WITH_EDITS = genericType('WithEdits', GRAMMAR_BUILD, typeIdentifier('BoundByKindId'));
const grammarTrivia = ({ grammar }: { readonly grammar: string }): TypeExpression => lookupType(typeIdentifier(grammarTypeMapName(grammar)), literalType('trivia'));

function emitGrammarTypeMap(lines: TypesLines, config: EmitTypesConfig): void {
	const { grammar, nodeMap } = config;
	const triviaKinds = config.triviaKinds ?? [];
	const map = grammarTypeMapName(grammar);
	const trivia = grammarTrivia(config);
	const empties = surfacedEmptyForms(config).flatMap(([{ typeName }, empty]) =>
		[
			[typeIdentifier(typeName), typeIdentifier(empty.typeName)],
			[qualifiedIdentifier(typeName, 'Bound'), typeIdentifier(empty.typeName)],
			[qualifiedIdentifier(typeName, 'Parsed'), qualifiedIdentifier(empty.typeName, 'Parsed')]
		].map(([node, form]) =>
			objectType([
				{ name: 'node', readonly: true, type: node! },
				{ name: 'empty', readonly: true, type: form! }
			])
		)
	);
	lines.item({
		kind: 'interface',
		name: map,
		exported: true,
		extends: [typeIdentifier('GrammarTypeMap')],
		members: [
			{ name: 'namespaces', readonly: true, type: typeIdentifier('NamespaceMap') },
			{ name: 'empty', readonly: true, type: unionType(empties) },
			{ name: 'trivia', readonly: true, type: buildTriviaNodeType(resolveTriviaTypeNames(triviaKinds, nodeMap)) }
		]
	});
	const self = typeIdentifier('Self');
	const node = typeIdentifier('N');
	lines.item({ kind: 'typeAlias', name: 'NodeMethodsOf', exported: true, type: intersectionType(UPDATES, genericType('HoldsTrivia', trivia), WITH_EDITS) });
	lines.item({ kind: 'typeAlias', name: 'TriviaSetterOf', exported: true, typeParameters: [{ name: 'Self' }], type: genericType('TriviaSetter', self, trivia) });
	lines.item({ kind: 'typeAlias', name: 'InnerTrivia', exported: true, typeParameters: [{ name: 'N' }], type: genericType('GrammarInnerTrivia', node, trivia) });
}

function emitDraftSlots(lines: TypesLines, nodes: readonly StructuralNode[], { grammar, nodeMap }: EmitTypesConfig, kindEntries: readonly KindEnumEntry[]): void {
	const names = nodes.flatMap((node) => [
		...storageNodeOf(node).slots.map((slot) => slot.propertyName),
		...(builtTypeSurfaceOf(node, nodeMap, kindEntries)?.setters ?? []).map((setter) => setter.name),
		...groupSeatHints(node, nodeMap, kindEntries).flatMap((seat) => seat.keys.map((key) => key.name))
	]);
	const accessors = (name: string): TypeExpression => {
		const [read, write] = ['DraftRead', 'DraftWrite'].map((type) => genericType(type, typeIdentifier('N'), literalType(name)));
		return objectType([{ name: propertyName(name), type: read!, write: write! }]);
	};
	lines.item({
		kind: 'interface',
		name: 'DraftSlots',
		exported: true,
		typeParameters: [{ name: 'N' }],
		members: [
			{ name: '$trivia', readonly: true, type: lookupType(typeIdentifier(grammarTypeMapName(grammar)), literalType('trivia')) },
			{ name: '$kinds', readonly: true, type: typeIdentifier('NamespaceMap') },
			...[...new Set(names)].sort().map((name) => ({ name: propertyName(name), readonly: true, type: accessors(name) }))
		]
	});
}

interface NodeCategories {
	structNodes: StructuralNode[];
	leafKinds: string[];
	supertypes: { kind: string; subtypes: string[] }[];
	tokenTexts: Map<string, string>;
	leafValueMap: Map<string, string[]>;
}

function collectNodesByCategory(nodeMap: NodeMap): NodeCategories {
	const layout = nodeMap.layout;
	const structNodes: StructuralNode[] = [];
	const leafKinds: string[] = [];
	const supertypes: { kind: string; subtypes: string[] }[] = [];
	const tokenTexts = new Map<string, string>();
	const leafValueMap = new Map<string, string[]>();

	for (const [kind, node] of nodeMap.nodes) {
		if (node.foldedInto !== undefined) continue;
		const storage = storageNodeOf(node);
		switch (storage.modelType) {
			case 'envelope':
			case 'branch':
			case 'lexedPattern':
			case 'polymorph':
			case 'supertypeEnvelope':
			case 'list':
				structNodes.push(node as StructuralNode);
				break;
			case 'supertype':
				if (node.splitFrom === undefined) supertypes.push({ kind, subtypes: subtypesThroughCopies(storage.subtypeNames, nodeMap) });
				break;
			case 'pattern':
				leafKinds.push(kind);
				break;
			case 'keyword':
			case 'punctuation':
				if (!layout.has(kind)) tokenTexts.set(kind, storage.text);
				if (isWordOrBuilderTextLeaf(node) && !isNamelessCopy(node)) leafKinds.push(kind);
				break;
			case 'enum':
				leafKinds.push(kind);
				leafValueMap.set(kind, storage.values);
				break;
			default:
				assertNever(storage);
		}
	}
	return { structNodes, leafKinds, supertypes, tokenTexts, leafValueMap };
}

export function collectAllKinds(nodeMap: NodeMap): readonly string[] {
	const { structNodes, leafKinds } = collectNodesByCategory(nodeMap);
	return [...structNodes.map((n) => n.kind), ...leafKinds];
}

export function kindsEmitInput(entries: readonly KindEnumEntry[]): KindsEmitInput {
	return {
		members: entries.map(({ member, id }) => ({ member, id })),
		errorMember: errorKindEntry(entries, 'kinds.ts').member
	};
}

function emitKindIdEnumAndLookups(lines: TypesLines, entries: KindEnumEntry[], nodeMap: NodeMap): void {
	const aliasIds = aliasIdsOf(entries);
	lines.item({ kind: 'lookupTable', name: 'KIND_NAMES', entries: kindNamesById(entries) });

	lines.item({
		kind: 'lookupTable',
		name: 'KIND_DISPLAY_NAMES',
		doc: 'Parser display label of each kind id: the spelling of an anonymous token the reader sends without text, and the label validator bridging matches. Never use for wrapNode dispatch.',
		entries: entries.flatMap((entry) => {
			const aliasId = aliasIds.get(entry);
			return [[entry.id, treeNameOf(entry)] as const, ...(aliasId === undefined ? [] : [[aliasId, entry.parseName ?? treeNameOf(entry)] as const])];
		})
	});

	const literalTextById = new Map<number, string>();
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledList) || nodeStorage.separatorCandidateKindNames.length === 0) continue;
		for (const { name, text } of separatorCandidateTexts(nodeStorage, nodeMap)) {
			const entry = findKindEntry(entries, name);
			if (entry === undefined) continue;
			literalTextById.set(entry.id, text);
			const aliasId = aliasIds.get(entry);
			if (aliasId !== undefined) {
				literalTextById.set(aliasId, text);
			}
		}
	}
	lines.item({
		kind: 'lookupTable',
		name: 'KIND_LITERAL_TEXT',
		doc: "Reverse of a separatedList kind's own separator-candidate resolution (factories.ts's emitSeparatedListFactory): the exact string each candidate resolves to, keyed by its resolved id. NOT a general anonymous-token-to-text map: entry.symbolName (tree-sitter's raw parser production name) is unreliable for that, as it can be shared across many distinct catalog kinds aliased to one token-producing rule (e.g. rust's primitive_type family), so it is deliberately not used here. Built by walking every separatedList's separatorRule with the SAME resolver (findKindEntry) the forward direction (factories.ts) already uses, guaranteeing round-trip correctness by construction. Absent for kinds that never appear as a separator candidate.",
		entries: [...literalTextById]
	});

	const seenCases = new Set<string>();
	const cases: KindNameCaseItem[] = [];
	for (const entry of entries) {
		const kind = modelKindOfEntry(entry, entries);
		if (seenCases.has(kind)) continue;
		seenCases.add(kind);
		cases.push({ name: kind, ref: kindRefOf(entry) });
	}
	for (const entry of entries) {
		for (const parserTypeString of [entry.symbolName, entry.parseName]) {
			if (!parserTypeString) continue;
			if (seenCases.has(parserTypeString)) continue;
			seenCases.add(parserTypeString);
			cases.push({ name: parserTypeString, ref: kindRefOf(entry) });
		}
	}
	lines.item({ kind: 'kindNameReader', name: 'kindIdFromName', nameless: entries.flatMap((entry) => (entry.nameless === true ? [entry.id] : [])), cases });
}

function emitLeafTerminalAliases(
	lines: TypesLines,
	leafKinds: string[],
	nodeMap: NodeMap,
	generatedTypes: Set<string>,
	kindEntries: readonly KindEnumEntry[]
): void {
	const referenced = referencedKinds(nodeMap);
	const continuations = new Set(continuationTriviaKinds(nodeMap));
	lines.heading('Leaf node types');
	const alias = (name: string, type: TypeExpression): void => lines.item({ kind: 'typeAlias', name, exported: true, type });
	for (const kind of leafKinds) {
		const node = nodeMap.nodes.get(kind)!;
		if (generatedTypes.has(node.typeName)) continue;
		if (!node.rawFactoryName && !referenced.has(kind)) continue;
		generatedTypes.add(node.typeName);

		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledEnum) {
			alias(node.typeName, enumMemberDiscriminantType(nodeStorage, kindEntries));
			continue;
		}
		if (isKindIdStored(node)) {
			alias(node.typeName, kindDiscriminantTypeOrLiteral(kind, nodeMap, kindEntries));
			continue;
		}

		const terminal = genericType('Terminal', kindDiscriminantTypeOrLiteral(kind, nodeMap, kindEntries), leafTextTypeOf(node));
		alias(node.typeName, continuations.has(kind) ? intersectionType(terminal, typeIdentifier('TriviaFlanks')) : terminal);
	}
}

function leafTextTypeOf(node: AssembledNode): TypeExpression {
	const storage = storageNodeOf(node);
	return storage.modelType === 'enum' ? stringUnionType(storage.values) : predefinedType('string');
}

function leafConstructionType(node: AssembledNode): TypeExpression {
	const shape = leafNumberShape(node);
	return shape === undefined ? leafTextTypeOf(node) : unionType([predefinedType('string'), ...(shape.base === 'float' ? [predefinedType('number')] : [predefinedType('number'), predefinedType('bigint')])]);
}

interface EmittedSupertype {
	readonly kind: string;
	readonly typeName: string;
	readonly internal: boolean;
}

function nameArgsOf(node: AssembledNode, nodeMap: NodeMap): readonly TypeExpression[] {
	const names = namePartsAt(node, nodeMap);
	if (names === undefined) return [];
	const reserved = reservedWordTypeOf(node, nodeMap);
	const most = names.most === undefined ? predefinedType('number') : literalType(names.most);
	return [genericType('NameArgs', unionType([typeIdentifier(node.typeName), predefinedType('string')]), ...(reserved === undefined ? (names.most === undefined ? [] : [most]) : [most, qualifiedIdentifier('F$', reserved)]))];
}

function supertypeTypeName(kind: string, nodeMap: NodeMap): string {
	return nodeMap.nodes.get(kind)?.typeName ?? kindTypeName(kind);
}

function emitOptionsHints(
	lines: TypesLines,
	internalLines: TypesLines,
	kinds: readonly { readonly kind: string; readonly typeName: string | undefined; readonly internal?: boolean }[],
	generatedTypes: ReadonlySet<string>,
	hints: HintEmitter | undefined,
	nodeMap: NodeMap
): void {
	const kindRoots = new Map((hints?.roots ?? []).filter((root) => !root.label).map((root) => [root.name, root]));
	const homes = new Map<string, { kind: string; typeName: string; root: HintRoot; internal: boolean }[]>();
	for (const { kind, typeName, internal } of kinds) {
		if (nodeMap.nodes.get(kind)?.foldedInto !== undefined) continue;
		const root = kindRoots.get(displayNameOf(kind, nodeMap));
		if (root === undefined || typeName === undefined || !generatedTypes.has(typeName)) continue;
		const previous = homes.get(root.name) ?? [];
		const prior = previous[0];
		const family = nodeMap.displayUnions?.get(root.name);
		const declaredMember = (name: string): boolean =>
			family?.some((member) => !member.literal && member.storage === name) === true;
		if (
			prior !== undefined &&
			!ownsItsDisplay(prior.kind, nodeMap) &&
			!ownsItsDisplay(kind, nodeMap) &&
			[...previous.map((home) => home.kind), kind].every(declaredMember)
		) {
			previous.push({ kind, typeName, root, internal: internal === true });
			continue;
		}
		if (prior !== undefined && ownsItsDisplay(prior.kind, nodeMap) === ownsItsDisplay(kind, nodeMap)) {
			throw emitShapeFailure({ code: 'options-root-ambiguous', message: `types emitter: options root '${root.name}' names both '${prior.kind}' and '${kind}'` });
		}
		if (prior === undefined || ownsItsDisplay(kind, nodeMap))
			homes.set(root.name, [{ kind, typeName, root, internal: internal === true }]);
	}
	const homeless = [...kindRoots.keys()].filter((name) => !homes.has(name));
	if (homeless.length > 0) throw emitShapeFailure({ code: 'options-root-homeless', message: `types emitter: options roots with no declared type to carry their hint: ${homeless.join(', ')}` });
	lines.item({
		kind: 'interface',
		name: 'OptionsHintMap',
		exported: true,
		members: [...homes.values()].map((entries) => ({ name: propertyName(entries[0]!.root.key), type: unionType(entries.map(({ typeName }) => qualifiedIdentifier(typeName, 'Hints'))) }))
	});
	for (const { typeName, root, internal } of [...homes.values()].flat()) {
		(internal ? internalLines : lines).item({
			kind: 'namespace',
			name: typeName,
			exported: true,
			members: [{ kind: 'interface', name: 'Hints', exported: true, members: [{ name: '__optionsHint__', readonly: true, optional: true, type: hintType(root.body) }] }]
		});
	}
}

function emitSupertypeNamespaces(lines: TypesLines, internalLines: TypesLines, emitted: readonly EmittedSupertype[]): void {
	for (const st of emitted) {
		const surface = (byKindId: string): TypeExpression => genericType('SupertypeSurface', typeIdentifier(st.typeName), typeIdentifier(byKindId));
		const alias = (name: string, type: TypeExpression): TypeAliasItem => ({ kind: 'typeAlias', name, exported: true, type });
		(st.internal ? internalLines : lines).item({
			kind: 'namespace',
			name: st.typeName,
			exported: true,
			members: [alias('Kind', literalType(st.kind)), ...(st.internal ? [] : [alias('Bound', surface('BoundByKindId')), alias('Parsed', surface('ParsedByKindId'))])]
		});
	}
}

function emitSupertypeUnionDeclarations(
	lines: TypesLines,
	internalLines: TypesLines,
	supertypes: { kind: string; subtypes: string[] }[],
	nodeMap: NodeMap,
	generatedTypes: Set<string>,
	kindEntries: readonly KindEnumEntry[]
): EmittedSupertype[] {
	const narrowing = foldNarrowingsOf(nodeMap, kindEntries);
	const emitted: EmittedSupertype[] = [];
	if (supertypes.length === 0) return emitted;
	lines.heading('Supertype unions');
	const pending: { kind: string; subtypes: string[]; typeName: string }[] = [];
	for (const st of supertypes) {
		if (st.subtypes.length === 0) {
			throw new Error(
				`emitTypes: supertype '${st.kind}' has zero subtypes. ` +
					`Link's classifyHiddenRule promoted a non-symbol-choice as supertype — fix it there.`
			);
		}
		const typeName = supertypeTypeName(st.kind, nodeMap);
		if (generatedTypes.has(typeName)) continue;
		generatedTypes.add(typeName);
		pending.push({ ...st, typeName });
	}
	for (const st of pending) {
		const typeName = st.typeName;

		const resolvedSubs = st.subtypes.map((sub) => {
			const n = nodeMap.nodes.get(sub) ?? nodeMap.nodes.get(`_${sub}`);
			if (!n) {
				throw new Error(`types: supertype '${st.kind}' references subtype '${sub}' which is not in NodeMap.`);
			}
			return { sub, typeName: n.typeName, token: isBuilderlessPunctuationLeaf(n) };
		});
		const narrowed = foldPositionExpressions(supertypeRefsOf(nodeMap.nodes.get(st.kind)), narrowing, nodeMap, kindEntries, '');
		const members = uniqueTypes(resolvedSubs.filter((r) => r.token || generatedTypes.has(r.typeName)).flatMap((r) => narrowed.get(r.typeName) ?? [typeIdentifier(r.typeName)]));
		if (members.length === 0) {
			throw new Error(
				`types: supertype '${st.kind}' has no resolvable member types after filtering. ` +
					`This means every subtype declares a typeName not declared as an interface. Fix upstream.`
			);
		}
		const internal = !isDeclaredSupertype(nodeMap.nodes.get(st.kind));
		const out = internal ? internalLines : lines;
		out.item({ kind: 'typeAlias', name: typeName, exported: true, type: unionType(members) });
		emitted.push({ kind: st.kind, typeName, internal });
	}
	return emitted;
}

function collectAndEmitTokenTypeAliases(
	lines: TypesLines,
	nodeMap: NodeMap,
	generatedTypes: Set<string>,
	kindEntries: readonly KindEnumEntry[]
): void {
	const referenced = referencedKinds(nodeMap);
	const referencedTokenTypeNames = new Set<string>();
	for (const t of referenced) {
		const ref = nodeMap.nodes.get(t);
		if (ref !== undefined && isBuilderlessPunctuationLeaf(ref)) referencedTokenTypeNames.add(ref.typeName);
	}

	lines.heading('Token type aliases (only tokens referenced in field/child unions)');
	for (const [kind, node] of nodeMap.nodes) {
		if (!isBuilderlessPunctuationLeaf(node)) continue;
		if (!referencedTokenTypeNames.has(node.typeName)) continue;
		if (!/^[A-Za-z_$][\w$]*$/.test(node.typeName)) continue;
		if (generatedTypes.has(node.typeName)) continue;
		generatedTypes.add(node.typeName);
		lines.item({ kind: 'typeAlias', name: node.typeName, exported: true, type: kindDiscriminantTypeOrLiteral(kind, nodeMap, kindEntries) });
	}
}

function assertNoCamelCaseCollisions(nodeKinds: string[]): void {
	const camelNames = new Map<string, string>();
	for (const kind of nodeKinds) {
		const camel = snakeToCamel(kind);
		const prev = camelNames.get(camel);
		if (prev !== undefined && prev !== kind) {
			throw emitShapeFailure({ code: 'camelcase-collision', message: 
				`types emitter: camelCase collision — kinds '${prev}' and '${kind}' both camelCase to '${camel}'. ` +
					`Rename one before proceeding.`
			 });
		}
		camelNames.set(camel, kind);
	}
}

interface CoercerRowArgs {
	readonly bare: TypeExpression | undefined;
	readonly kind: TypeExpression;
	readonly held: TypeExpression | undefined;
}

function coercerRowArgs(
	kind: string,
	node: AssembledNode,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): CoercerRowArgs | undefined {
	if (classifyFromEmission(kind, node, { nodeMap, kindEntries }) !== 'emit') return undefined;
	const bare = (() => {
		switch (fromBareInput(node, nodeMap)) {
			case 'value':
				return literalType(bareValueSlot(node, nodeMap)!.storageName);
			case 'elements':
				return literalType(canonicalSeparatedListField(storageNodeOf(node) as AssembledList).storageName);
			case null:
				return undefined;
		}
	})();
	const takenAsItself = (storageNodeOf(node) instanceof AbstractAssembledCompound && storageNodeOf(node).foldsFixedWord) || isAffixedLeaf(node);
	const content = bare === undefined ? heldContentSlot(node, nodeMap) : undefined;
	return { bare, kind: kindIdOrNeverType(kind, nodeMap, kindEntries), held: takenAsItself ? undefined : content === undefined ? bare : literalType(content.storageName) };
}

function namespaceInterface(typeName: string, base: TypeExpression, members: readonly PropertySignature[]): InterfaceItem {
	return { kind: 'interface', name: `${typeName}Ns`, exported: true, extends: [base], members };
}

function emitNamespaceInterfaceLine(
	lines: TypesLines,
	typeName: string,
	surface: BuiltTypeSurface | undefined,
	coercer: CoercerRowArgs | undefined,
	emptyTypeName: string | undefined
): void {
	if (surface === undefined) {
		if (coercer !== undefined) {
			throw new Error(`types emitter: '${typeName}' has a coercer but no construction surface`);
		}
		lines.item(namespaceInterface(typeName, genericType('NodeNs', typeIdentifier(typeName), typeIdentifier('LeafScalarMap'), typeIdentifier('LeafStringMap'), typeIdentifier('NamespaceMap')), []));
		return;
	}
	const never = predefinedType('never');
	const empty = emptyTypeName === undefined ? never : typeIdentifier(emptyTypeName);
	lines.item(
		namespaceInterface(
			typeName,
			genericType(
				'NodeNs',
				typeIdentifier(typeName),
				typeIdentifier('LeafScalarMap'),
				typeIdentifier('LeafStringMap'),
				typeIdentifier('NamespaceMap'),
				qualifiedIdentifier(typeName, 'Bound'),
				coercer?.bare ?? never,
				coercer?.kind ?? never,
				qualifiedIdentifier(typeName, 'Parsed'),
				empty,
				...(coercer === undefined || coercer.held === coercer.bare ? [] : [coercer.held ?? never])
			),
			[
				{ name: 'BuildArgs', readonly: true, type: qualifiedIdentifier(typeName, 'BuildArgs') },
				{ name: 'LooseArgs', readonly: true, type: qualifiedIdentifier(typeName, 'LooseArgs') }
			]
		)
	);
}

function nodeSurfaceInterfaces(node: AssembledNode, ctx: InnerSideCtx & { readonly grammar: string }, surface: Pick<BuiltTypeSurface, 'mainType' | 'members'>, shapesOf?: 'FlatShapesOf' | 'BranchShapesOf'): NamespaceMember[] {
	const main = surface.mainType === undefined ? undefined : verbatimType(surface.mainType);
	const holdsTrivia = triviaPositionsOf(node.kind, ctx) !== undefined;
	const methods = main === undefined ? [UPDATES, ...(holdsTrivia ? [genericType('HoldsTrivia', grammarTrivia(ctx), literalType(true))] : [])] : holdsTrivia ? [typeIdentifier('NodeMethodsOf')] : [UPDATES, WITH_EDITS];
	const saves = node.grammarRoot ? [typeIdentifier('SavesFile')] : [];
	const byKindId = (name: 'Bound' | 'Parsed') => typeIdentifier(`${name}ByKindId`);
	const emit = (name: string, base: 'Bound' | 'Parsed', heritage: readonly TypeExpression[], withNode: boolean, self: TypeExpression, exported = true): InterfaceItem => {
		const members: PropertySignature[] = [];
		if (withNode && main !== undefined) {
			const typeOf = lookupType(main, literalType('$type'));
			members.push({ name: '$type', readonly: true, type: typeOf });
			const wither = base === 'Bound' ? 'BoundWithNode' : 'WithNode';
			members.push({ name: '$with', readonly: true, type: genericType(wither, self, byKindId('Bound'), ...(name === base ? [] : [typeIdentifier(name)])) });
			const queried = base === 'Bound' && emptyForms(ctx).has(node.kind) ? typeIdentifier(base) : self;
			members.push({
				name: '$query',
				readonly: true,
				type: functionType(genericType('QueryFacet', queried, byKindId(base), typeIdentifier('PortableReads'), typeIdentifier('KindMembers'), typeIdentifier('FixedTextKindId')))
			});
			if (base === 'Parsed') {
				members.push({ name: '$snapshot', readonly: true, type: functionType(genericType('Snapshot', typeOf)) });
			}
		}
		return { kind: 'interface', name, exported, extends: heritage, members, verbatimMembers: surface.members };
	};
	const held = (base: 'Bound' | 'Parsed') => (base === 'Bound' ? [typeIdentifier('NodeMarker')] : [typeIdentifier('NodeMarker'), typeIdentifier('HoldsTree')]);
	if (main === undefined) return [emit('Bound', 'Bound', [...methods, ...held('Bound'), ...saves], false, typeIdentifier('this')), emit('Parsed', 'Parsed', [...methods, ...held('Parsed'), ...saves], false, typeIdentifier('this'))];
	return (['Bound', 'Parsed'] as const).flatMap((base): NamespaceMember[] => {
		const heritage = [genericType(base === 'Bound' ? 'BoundOf' : 'ParsedOf', main, byKindId(base)), ...methods, ...held(base), ...saves];
		if (shapesOf === undefined) return [emit(base, base, heritage, true, typeIdentifier('this'))];
		const surfaceName = `${base}Surface`;
		return [
			emit(surfaceName, base, heritage, true, typeIdentifier(base), false),
			{ kind: 'typeAlias', name: base, exported: true, type: intersectionType(typeIdentifier(surfaceName), genericType(shapesOf, typeIdentifier(surfaceName), main, byKindId(base))) }
		];
	});
}

function aliasContentType(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression | undefined {
	const nodeStorage = storageNodeOf(node);
	if (node.modelType !== 'supertypeEnvelope' || node.slots.length !== 1) return undefined;
	const content = nodeStorage.slots[0]!;
	const storage = storageFieldType(content, nodeMap, fieldType(content, nodeMap), kindEntries);
	if (resolveFieldStorageInfo(content, nodeMap).kind !== 'kindEnum') return storage;
	return mixedEnumStorageType(content, nodeMap, kindEntries) ?? storage;
}

function hoistedReadType(
	chain: WrapperChain,
	slot: AssembledNonterminal,
	nodeMap: NodeMap,
	storageElementType: (slot: AssembledNonterminal) => TypeExpression,
	input: boolean
): TypeExpression {
	const last = chain.slots[chain.slots.length - 1]!;
	if (isListStorage(last, nodeMap)) {
		if (isMultiple(slot)) return slotListType(slot, () => storageElementType(last), 'readonly');
		const items = hoistedListType(input ? heldSlotsOf(chain.slots[chain.slots.length - 2] ?? slot, last, nodeMap) : [last], storageElementType, alwaysHeld(chain, slot));
		return !input || isRequired(slot) ? items : unionType([items, predefinedType('undefined')]);
	}
	const element = spelledReadTypeExpression(last) ?? storageElementType(last);
	if (isListStorage(slot, nodeMap)) return slotListType(slot, () => element, 'readonly');
	const list = chain.slots.find((link) => isListStorage(link, nodeMap));
	if (list !== undefined) return alwaysHeld(chain, slot) ? slotListType(list, () => element, 'readonly') : readonlyType(arrayType(element));
	const present = chainReadsAsList(nodeMap, chain, slot) ? unionType([element, readonlyType(arrayType(predefinedType('never')))]) : element;
	return !isRequired(slot) || chain.slots.some((s) => !isRequired(s)) ? unionType([present, predefinedType('undefined')]) : present;
}

class InternedUnions {
	readonly #unions = new Map<string, TypeAliasItem>();

	constructor(readonly prefix: string) {}

	nameOf(union: TypeExpression): TypeExpression {
		const text = printTypeExpression(union);
		const known = this.#unions.get(text) ?? { kind: 'typeAlias', name: `${this.prefix}${this.#unions.size}`, exported: false, type: union };
		this.#unions.set(text, known);
		return typeIdentifier(known.name);
	}

	aliases(): readonly TypeAliasItem[] {
		return [...this.#unions.values()];
	}
}

export function storedElementType(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], narrowing: FoldNarrowing = foldNarrowingsOf(nodeMap, kindEntries)): TypeExpression {
	const stored = storageFieldType(slot, nodeMap, fieldType(slot, nodeMap, narrowing, kindEntries), kindEntries, narrowing);
	return isListStorage(slot, nodeMap) ? holedType(slot, stored) : stored;
}

function emitInterface(
	lines: TypesLines,
	node: StructuralNode,
	ctx: InnerSideCtx,
	kindDiscriminant: TypeExpression,
	kindEntries: readonly KindEnumEntry[],
	wordUnions: InternedUnions,
	nodeUnions: InternedUnions
): void {
	const { nodeMap } = ctx;
	const slots = storageNodeOf(node).slots;
	const narrowing = foldNarrowingsOf(nodeMap, kindEntries);
	const storedType = (s: AssembledNonterminal): TypeExpression => storedElementType(s, nodeMap, kindEntries, narrowing);
	const members: PropertySignature[] = [{ name: '$type', readonly: true, type: kindDiscriminant }];

	if (slots.length > 0) {
		for (const f of slots) {
			const storageInfo = resolveFieldStorageInfo(f, nodeMap);
			const optional = !(isRequired(f) || storageInfo.kind === 'boolean' || isListStorage(f, nodeMap));
			members.push({ name: propertyName(f.storageKey), readonly: true, optional, type: isListStorage(f, nodeMap) ? slotListType(f, storedType, 'readonly') : storedType(f) });
		}
		if (storageNodeOf(node) instanceof AssembledList) members.push(...listOptionStorageSignatures(separatedListSurface(node as AssembledList | AssembledAlias<AssembledList>, nodeMap, kindEntries)));
		members.push({ name: '__slotNames__', readonly: true, optional: true, type: objectType(slots.map((f) => ({ name: propertyName(f.storageKey), readonly: true, type: literalType(f.propertyName) }))) });
		members.push(...fieldInputHintMembers(slots, node.kind, nodeMap, kindEntries, narrowing, storedType, wordUnions, nodeUnions));
		const hints = slotHintMembers(node, ctx, kindEntries, nodeUnions);
		members.push(...hints);
		if (hints.length > 0) members.push({ name: '__draftSlots__', readonly: true, optional: true, type: genericType('DraftSlots', typeIdentifier(node.typeName)) });
		if (aliasContentType(node, nodeMap, kindEntries) !== undefined) {
			members.push({ name: '__aliasContent__', readonly: true, optional: true, type: qualifiedIdentifier(node.typeName, 'Types') });
		}
		for (const f of slots) members.push({ name: propertyName(f.propertyName), readonly: true, type: functionType(readType(node, f, nodeMap, kindEntries, narrowing)) });
	}

	lines.item({ kind: 'interface', name: node.typeName, exported: true, members });
}

const readTypeOf = (...args: Parameters<typeof readType>): string => printTypeExpression(readType(...args));

function readType(
	node: StructuralNode,
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	narrowing: Pick<ReadonlySet<AssembledNode>, 'has'> | undefined,
	prefix = ''
): TypeExpression {
	const storageTypeOf = (s: AssembledNonterminal): TypeExpression => storageFieldType(s, nodeMap, fieldType(s, nodeMap, narrowing, kindEntries, prefix), kindEntries, narrowing, prefix);
	const storageElementType = (s: AssembledNonterminal): TypeExpression => holedType(s, storageTypeOf(s));
	const storageInfo = resolveFieldStorageInfo(f, nodeMap);
	const found = wrapperChainFor(nodeMap, node.kind, f.name);
	const chain = found === undefined ? undefined : chainHeldBy(nodeMap, found, f);
	if (chain !== undefined) return hoistedReadType(chain, f, nodeMap, storageElementType, false);
	if (isListStorage(f, nodeMap)) return slotListType(f, storageElementType, 'readonly');
	if (hasBlankArm(f)) return unionType([verbatimType(slotSetter(f, optionsTypeOf(node), nodeMap, kindEntries, undefined, narrowing).input), predefinedType('undefined')]);
	const spelled = spelledReadTypeExpression(f);
	const read = spelled ?? storageTypeOf(f);
	return isRequired(f) || storageInfo.kind === 'boolean' || storageInfo.kind === 'count' ? read : unionType([read, predefinedType('undefined')]);
}

export type FoldNarrowing = Pick<ReadonlySet<AssembledNode>, 'has'>;

const foldNarrowings = new WeakMap<NodeMap, ReadonlyMap<AssembledNode, readonly (readonly [accessor: string, read: TypeExpression])[]>>();
const settlingFoldNarrowings = new WeakSet<NodeMap>();

export const foldMemberNameOf = (member: AssembledNode, nameOf: (node: AssembledNode) => string): string =>
	isFoldedCopy(member) ? `${nameOf(member.foldedInto!)}$${member.kindId}` : nameOf(member);

export const foldNarrowingNameOf = (member: AssembledNode): string => foldMemberNameOf(member, (node) => node.typeName);

export function foldNarrowingsOf(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ReadonlyMap<AssembledNode, readonly (readonly [accessor: string, read: TypeExpression])[]> {
	const cached = foldNarrowings.get(nodeMap);
	if (cached !== undefined) return cached;
	if (settlingFoldNarrowings.has(nodeMap)) throw new Error('types: a slot type asked for the fold narrowings while they were being settled; pass the narrowing being settled through.');
	settlingFoldNarrowings.add(nodeMap);
	try {
		let narrowing: ReadonlySet<AssembledNode> = new Set([...nodeMap.nodes.values()].filter((node) => node.foldedInto !== undefined && node.foldsWhole !== true && isSlotBearingCompound(node) && isSlotBearingCompound(node.foldedInto)));
		for (;;) {
			const slots = new Map([...narrowing].map((member) => [member, narrowedSlotsOf(member, nodeMap, kindEntries, narrowing)] as const));
			const kept = new Set([...narrowing].filter((member) => slots.get(member)!.length > 0));
			if (kept.size === narrowing.size) {
				foldNarrowings.set(nodeMap, slots);
				return slots;
			}
			narrowing = kept;
		}
	} finally {
		settlingFoldNarrowings.delete(nodeMap);
	}
}

function leftOutRead(fold: StructuralNode, slot: AssembledNonterminal, nodeMap: NodeMap): TypeExpression {
	const chain = wrapperChainFor(nodeMap, fold.kind, slot.name);
	return (chain === undefined ? isListStorage(slot, nodeMap) : chainReadsAsList(nodeMap, chain, slot)) ? readonlyType(tupleType([])) : predefinedType('undefined');
}

function leftOutReads(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly (readonly [accessor: string, read: TypeExpression])[] {
	const storage = storageNodeOf(node);
	if (!isSlotBearingCompound(storage)) return [];
	const orUndefined = (read: TypeExpression): boolean => read.kind === 'unionType' && read.members.some((member) => printTypeExpression(member) === 'undefined');
	return storage.slots
		.filter((slot) => !isRequired(slot) && !['boolean', 'count'].includes(resolveFieldStorageInfo(slot, nodeMap).kind))
		.map((slot) => [slot.propertyName, orUndefined(readType(storage, slot, nodeMap, kindEntries, foldNarrowingsOf(nodeMap, kindEntries))) ? predefinedType('undefined') : readonlyType(tupleType([]))]);
}

function narrowedSlotsOf(member: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], narrowing: FoldNarrowing, prefix = ''): (readonly [accessor: string, read: TypeExpression])[] {
	const fold = member.foldedInto;
	if (fold === undefined) return [];
	const foldStorage = storageNodeOf(fold);
	const memberStorage = storageNodeOf(member);
	if (!isSlotBearingCompound(foldStorage) || !isSlotBearingCompound(memberStorage)) return [];
	return foldStorage.slots.flatMap((slot) => {
		const held = memberStorage.slots.find((each) => each.name === slot.name);
		const own = held === undefined || slotMinimum(slot) === 2 ? held : held.with({ values: withoutMinimum(held.values) });
		const read = own === undefined ? 'undefined' : readTypeOf(foldStorage, own, nodeMap, kindEntries, narrowing);
		if (read === readTypeOf(foldStorage, slot, nodeMap, kindEntries, narrowing)) return [];
		return [[slot.propertyName, own === undefined ? leftOutRead(foldStorage, slot, nodeMap) : readType(foldStorage, own, nodeMap, kindEntries, narrowing, prefix)] as const];
	});
}

function emitFoldNarrowings(lines: TypesLines, internalLines: TypesLines, nodeMap: NodeMap, generatedTypes: ReadonlySet<string>, kindEntries: readonly KindEnumEntry[]): string[] {
	const names: string[] = [];
	const narrowings = foldNarrowingsOf(nodeMap, kindEntries);
	const taken = new Set(lines.items().flatMap((item) => item.kind === 'namespace' ? item.members.map((member) => `${item.name}.${member.name}`) : []));
	for (const member of narrowings.keys()) {
		if (isFoldedCopy(member) || member.foldPlace === undefined) continue;
		const owner = member.foldedInto!.typeName;
		const name = member.foldPlace;
		const full = `${owner}.${name}`;
		if (name === owner) throw emitShapeFailure({ code: 'fold-name-collision', ownerKind: member.kind, message: `the narrowing '${full}' has the name of its own kind, which it would hide inside that namespace` });
		if (taken.has(full)) throw emitShapeFailure({ code: 'fold-name-collision', ownerKind: member.kind, message: `the narrowing '${full}' collides with another member of '${owner}'` });
		taken.add(full);
		if (generatedTypes.has(member.typeName)) throw new Error(`types: the narrowing of '${member.kind}' under its fold collides with the type '${member.typeName}'.`);
		const type = qualifiedIdentifier(owner, name);
		const slots = narrowedSlotsOf(member, nodeMap, kindEntries, narrowings, 'T.');
		const surface = (read: 'Bound' | 'Parsed'): TypeAliasItem => ({ kind: 'typeAlias', name: read, exported: true, type: genericType('SupertypeSurface', type, typeIdentifier(`${read}ByKindId`)) });
		lines.item({
			kind: 'namespace',
			name: owner,
			exported: true,
			members: [
				{ kind: 'interface', name, exported: true, members: narrowingMembers(member, slots, nodeMap, kindEntries, true) },
				{ kind: 'namespace', name, exported: true, members: [surface('Bound'), surface('Parsed')] }
			]
		});
		internalLines.item({ kind: 'typeAlias', name: member.typeName, exported: true, type });
		names.push(member.typeName);
	}
	return names;
}

export function foldPlaceDiagnostics(nodeMap: NodeMap, grammar: string, kindEntries: readonly KindEnumEntry[]): GrammarDiagnostic[] {
	const narrowings = foldNarrowingsOf(nodeMap, kindEntries);
	const failure = (member: AssembledNode, code: string, message: string): GrammarDiagnostic => ({
		scope: 'grammar',
		grammar,
		code,
		severity: 'fail',
		canProceed: false,
		ownerKind: member.kind,
		message,
		details: { kind: member.kind, fold: member.foldedInto!.kind }
	});
	return [...new Set(nodeMap.nodes.values())].flatMap((member) => {
		if (member.foldedInto === undefined || isFoldedCopy(member) || narrowings.has(member) === (member.foldPlace !== undefined)) return [];
		return member.foldPlace === undefined
			? [failure(member, 'fold-place-missing', `'${member.kind}' shows as '${member.foldedInto.kind}' and reads narrower, so its type needs a name of its own; append a PascalCase narrowing name to its claim`)]
			: [failure(member, 'fold-place-unused', `'${member.kind}' reads as '${member.foldedInto.kind}' does, so it has no type of its own; the name '${member.foldPlace}' on its claim names nothing`)];
	});
}

function emitFoldFacts(internalLines: TypesLines, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): void {
	const textKinds = new Set(rankedTextChecks(nodeMap, kindEntries).map(({ kind }) => kind));
	const folds = [...new Set(nodeMap.nodes.values())].flatMap((node) => {
		const slots = foldSlotsOf(node, nodeMap);
		return slots.length === 0 ? [] : [{ name: computedPropertyName(kindDiscriminantType(node.kind, nodeMap, kindEntries)), readonly: true, type: objectType(slots.map((slot) => ({ name: propertyName(slot.propertyName), readonly: true, type: foldSlotType(node, slot, textKinds, nodeMap, kindEntries) }))) }];
	});
	if (folds.length === 0) return;
	internalLines.item({
		kind: 'interface',
		name: 'FoldFacts',
		exported: true,
		members: [
			{ name: 'nodes', readonly: true, type: typeIdentifier('BoundByKindId') },
			{ name: 'scalars', readonly: true, type: typeIdentifier('LeafScalarMap') },
			{ name: 'slots', readonly: true, type: objectType(folds) }
		]
	});
}

function textIdsType(entries: readonly Pick<KindEnumTextEntry, 'text' | 'discriminant'>[], kindEntries: readonly KindEnumEntry[], others: readonly (readonly [text: string, type: TypeExpression])[] = []): TypeExpression {
	const idTypes = new Map(kindEntries.map((entry) => [kindIdRef(entry), kindIdType(entry)] as const));
	const types = new Map(others);
	for (const { text, discriminant } of entries) {
		const id = idTypes.get(discriminant);
		if (id !== undefined) types.set(text, id);
	}
	return objectType([...types].map(([text, type]) => ({ name: propertyName(text), readonly: true, type })));
}

function foldSlotType(fold: AssembledNode, slot: AssembledNonterminal, textKinds: ReadonlySet<string>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression {
	const chain = wrapperChainFor(nodeMap, fold.kind, slot.name);
	const read = chain?.slots.at(-1) ?? slot;
	const [wrapper] = chain?.storage ?? [];
	const [within] = chain?.slots ?? [];
	const { leaves, keywords, arm, leafArms } = slotTextKinds(read, textKinds, nodeMap);
	const nodes = leaves.flatMap((kind) => nodeMap.nodes.get(kind) ?? []);
	const texts = [...nodes.filter(isKindIdStored).flatMap((leaf) => storedLeafTextEntries(leaf, nodeMap, kindEntries)), ...kindEnumTextEntries(read, nodeMap, kindEntries)];
	const list = chain !== undefined && heldListItems(nodeMap, chain) !== undefined || isMultiple(slot) || isMultiple(read) ? undefined : bareArrayKindOf(read, nodeMap);
	return objectType([
		{ name: 'texts', readonly: true, type: textIdsType(texts, kindEntries, keywords.map(({ kind, text }) => [text, typeIdentifier(nodeMap.nodes.get(kind)!.typeName)])) },
		{ name: 'leaf', readonly: true, type: arm === undefined ? unionType([...nodes.filter((leaf) => !isKindIdStored(leaf)), ...leafArms.flatMap((kind) => nodeMap.nodes.get(kind) ?? [])].map((node) => typeIdentifier(node.typeName))) : predefinedType('never') },
		...(wrapper === undefined || within === undefined
			? []
			: [{ name: 'through', readonly: true, type: objectType([{ name: computedPropertyName(kindDiscriminantType(wrapper, nodeMap, kindEntries)), readonly: true, type: literalType(within.propertyName) }]) }]),
		...(list === undefined ? [] : [{ name: 'list', readonly: true, type: kindDiscriminantType(list.kind, nodeMap, kindEntries) }])
	]);
}

export function foldPositionsOf(values: readonly NodeOrTerminal[], narrowing: FoldNarrowing, ctx: NodesCtx): ReadonlyMap<AssembledNode, readonly AssembledNode[]> {
	const byFold = new Map<AssembledNode, AssembledNode[] | null>();
	for (const value of values) {
		if (!isNodeRef(value)) continue;
		const fold = nodeOfRef(value, ctx);
		if (fold?.foldedKinds === undefined) continue;
		const member = foldedKindOf(value, ctx);
		const held = byFold.get(fold);
		byFold.set(fold, member === undefined || !narrowing.has(member) || held === null ? null : [...(held ?? []), member]);
	}
	return new Map([...byFold].flatMap(([fold, members]) => (members === null ? [] : [[fold, members] as const])));
}

function foldPositionExpressions(values: readonly NodeOrTerminal[], narrowing: FoldNarrowing, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], prefix: string): ReadonlyMap<string, readonly TypeExpression[]> {
	return new Map([...foldPositionsOf(values, narrowing, nodeMap)].map(([fold, members]) => [`${prefix}${fold.typeName}`, members.map((member) => foldMemberType(member, nodeMap, kindEntries, narrowing, prefix))] as const));
}

export function foldPositionTypes(
	values: readonly NodeOrTerminal[],
	narrowing: FoldNarrowing,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	prefix: string
): ReadonlyMap<string, readonly string[]> {
	return new Map([...foldPositionExpressions(values, narrowing, nodeMap, kindEntries, prefix)].map(([fold, members]) => [fold, members.map(printTypeExpression)] as const));
}

export function foldMemberType(member: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], narrowing: FoldNarrowing, prefix: string): TypeExpression {
	return isFoldedCopy(member) ? objectType(narrowingMembers(member, narrowedSlotsOf(member, nodeMap, kindEntries, narrowing, prefix), nodeMap, kindEntries, prefix === '')) : namedMemberType(member, prefix);
}

export const foldMemberTypeText = (...args: Parameters<typeof foldMemberType>): string => printTypeExpression(foldMemberType(...args));

function narrowingMembers(member: AssembledNode, slots: readonly (readonly [accessor: string, read: TypeExpression])[], nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], hinted: boolean): PropertySignature[] {
	const fold = member.foldedInto!;
	const hints = ['__slotHints__', '__draftSlots__'].map((name): PropertySignature => ({ name, readonly: true, optional: true, type: lookupType(typeIdentifier(fold.typeName), literalType(name)) }));
	return [
		{ name: '$type', readonly: true, type: kindDiscriminantType(fold.kind, nodeMap, kindEntries) },
		...(hinted ? hints : []),
		...slots.map(([accessor, read]) => ({ name: propertyName(accessor), readonly: true, type: functionType(read) }))
	];
}

function listSlotHintType({ holder, kind, empty, alone, arrays }: ListSlotHintFacts, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression {
	const built =
		arrays === undefined
			? heldArgumentsType(holder, kind, 'BuildArgs', nodeMap, kindEntries)
			: genericType('ArrayArgs', heldArgumentsType(arrays.holder, arrays.kind, 'BuildArgs', nodeMap, kindEntries));
	const args = alone.length === 0 ? built : unionType([built, tupleType([readonlyType(tupleType([genericType('Admit', unionType(alone.map((node) => typeNamed('T.', node.typeName))))]))])]);
	if (empty === 'cleared') return genericType('ListSlotHint', args, literalType(true));
	return genericType('ListSlotHint', unionType([args, ...(empty === 'emptied' ? [tupleType([])] : []), ...(empty === 'refused' ? [] : [tupleType([readonlyType(tupleType([]))])])]));
}

function slotHintMembers(node: StructuralNode, ctx: InnerSideCtx, kindEntries: readonly KindEnumEntry[], idUnions: InternedUnions): PropertySignature[] {
	const { nodeMap } = ctx;
	const setters = builtTypeSurfaceOf(node, nodeMap, kindEntries)?.setters ?? [];
	const view = listViewHint(node, nodeMap, kindEntries);
	const listSlots = listSlotHints(node, ctx, kindEntries);
	const groupSeats = groupSeatHints(node, nodeMap, kindEntries);
	if (setters.length === 0 && view === undefined) return [];
	const entries: PropertySignature[] = [];
	const placed: PropertySignature[] = [];
	const elementConfigs = elementConfigsOf(node, nodeMap);
	const hoistedItems = hoistedItemRead(node, nodeMap);
	const storage = storageNodeOf(node);
	for (const setter of setters) {
		const slot = storage.slots.find((candidate) => candidate.propertyName === setter.name);
		const configs = [...elementConfigs.filter((fact) => fact.slot === setter.name).map((fact) => fact.config), ...(hoistedItems?.slot === setter.name ? [verbatimType(hoistedItems.type)] : [])];
		const config = configs.length === 0 ? undefined : unionType(configs);
		const flags =
			config !== undefined
				? [literalType(setter.optional), literalType(setter.rest), config]
				: setter.rest
					? [literalType(setter.optional), literalType(true)]
					: setter.optional
						? [literalType(true)]
						: [];
		entries.push({ name: propertyName(setter.name), readonly: true, type: genericType('SlotHint', verbatimType(setter.input), ...flags) });
		const ids = slot === undefined ? undefined : placedIdsAt(node, slot, nodeMap, kindEntries);
		if (ids !== undefined) {
			const given = lookupType(qualifiedIdentifier(`T.${node.typeName}`, 'LooseConfig'), literalType(setter.name));
			const [alone, items] = [ids.alone, ids.items].map((placedIds) => (placedIds.length === 0 ? predefinedType('never') : idUnions.nameOf(kindIdsType(placedIds, kindEntries))));
			placed.push({ name: propertyName(setter.name), readonly: true, type: genericType('PlacedHint', given, alone!, items!) });
		}
	}
	if (placed.length > 0) entries.push({ name: '$placed', readonly: true, type: objectType(placed) });
	if (view !== undefined) entries.push({ name: '$listView', readonly: true, type: genericType('ListViewHint', verbatimType(view.element), view.options) });
	if (groupSeats.length > 0) {
		const flat = groupSeats.map((seat) => {
			const keys = objectType(seat.keys.map((key) => ({ name: { kind: 'stringPropertyName', value: key.name }, readonly: true, type: literalType(key.field) })));
			return genericType('FlatHint', literalType(seat.slot), qualifiedIdentifier('T', seat.group), keys, literalType(seat.optional));
		});
		entries.push({ name: '$flat', readonly: true, type: unionType(flat) });
	}
	const branch = coOptionalBranchOfNode(node);
	if (branch !== undefined) {
		entries.push({ name: '$branch', readonly: true, type: genericType('BranchHint', stringUnionType([...branch.keys, ...branch.options]), stringUnionType(branch.required), stringUnionType(branch.needed)) });
	}
	const clears = armClearsOfNode(node);
	if (clears.size > 0) {
		entries.push({ name: '$clears', readonly: true, type: objectType([...clears].map(([slot, cleared]) => ({ name: propertyName(slot), readonly: true, type: stringUnionType(cleared) }))) });
	}
	const counted = storage.slots.flatMap((slot): PropertySignature[] => {
		const keyword = keywordPresenceKind(slot, nodeMap) === 'count' ? keywordPresenceStorage(slot, nodeMap) : undefined;
		const entry = keyword?.via === 'kindId' ? kindEntries.find(({ id }) => id === keyword.kindId) : undefined;
		return entry === undefined ? [] : [{ name: propertyName(slot.propertyName), readonly: true, type: kindIdType(entry) }];
	});
	if (counted.length > 0) entries.push({ name: '$counted', readonly: true, type: objectType(counted) });
	if (listSlots.length > 0) {
		entries.push({ name: '$listSlots', readonly: true, type: objectType(listSlots.map((hint) => ({ name: propertyName(hint.slot), readonly: true, type: listSlotHintType(hint, nodeMap, kindEntries) }))) });
	}
	return [{ name: '__slotHints__', readonly: true, optional: true, type: objectType(entries) }];
}

function _fieldTypeParts(field: AssembledNonterminal, nodeMap?: NodeMap): string[] {
	const litVals = slotLiteralValues(field);
	if (litVals.length > 0) return [];
	const kinds = slotKindNames(field);
	if (kinds.length === 0) return [];
	return kinds.map((t) => {
		const node = nodeMap?.nodes.get(t);
		if (!node) return asciiJson(t);
		const name = node.typeName;
		return /^[A-Za-z_$][\w$]*$/.test(name) ? name : asciiJson(t);
	});
}

function fieldType(
	field: AssembledNonterminal,
	nodeMap?: NodeMap,
	narrowing?: Pick<ReadonlySet<AssembledNode>, 'has'>,
	kindEntries?: readonly KindEnumEntry[],
	prefix = ''
): TypeExpression {
	const litVals = slotLiteralValues(field);
	const kinds = slotKindNames(field);

	if (kinds.length === 0 && litVals.length > 0) {
		return unionType([...new Set(litVals)].map((v) => literalType(v)));
	}
	if (kinds.length === 0) return predefinedType('string');
	if (!nodeMap) return predefinedType('string');

	return unionType(slotTypeParts(field, nodeMap, (comp) => literalType(comp.value), narrowing, kindEntries, prefix).parts);
}

type LiteralComponent = Extract<ReturnType<typeof fieldTypeComponents>[number], { readonly kind: 'literal' }>;

function slotTypeParts(
	field: AssembledNonterminal,
	nodeMap: NodeMap,
	literalPart: ((comp: LiteralComponent) => TypeExpression) | undefined,
	narrowing: FoldNarrowing | undefined,
	kindEntries: readonly KindEnumEntry[] | undefined,
	prefix: string,
	missing = true
): { readonly plain: readonly TypeExpression[]; readonly parts: readonly TypeExpression[] } {
	const parts: TypeExpression[] = [];
	for (const comp of fieldTypeComponents(field, nodeMap)) {
		if (comp.kind === 'literal') {
			if (literalPart !== undefined) parts.push(literalPart(comp));
		} else if (comp.kind === 'nodeKind') {
			parts.push(nodeType(comp.rawKind, comp.value, nodeMap, prefix, narrowing === undefined || kindEntries === undefined ? undefined : (member) => foldMemberType(member, nodeMap, kindEntries, narrowing, prefix)));
		} else if (missing) {
			missingKindTypes.set(comp.rawKind, comp.value);
			parts.push(typeNamed(prefix, comp.value));
		}
	}
	const plain = uniqueTypes(parts);
	return { plain, parts: narrowedParts(plain, field, narrowing, nodeMap, kindEntries, prefix) };
}

function narrowedParts(
	parts: readonly TypeExpression[],
	field: AssembledNonterminal,
	narrowing: Pick<ReadonlySet<AssembledNode>, 'has'> | undefined,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[] | undefined,
	prefix: string
): TypeExpression[] {
	if (narrowing !== undefined && kindEntries === undefined) throw new Error('types: a slot type narrowed at its fold positions needs the kind entries to write them.');
	const narrowed = narrowing === undefined ? undefined : foldPositionExpressions(field.values, narrowing, nodeMap, kindEntries!, prefix);
	return uniqueTypes(parts.flatMap((part) => narrowed?.get(printTypeExpression(part)) ?? [part]));
}

function supertypeRefsOf(node: AssembledNode | undefined): readonly NodeOrTerminal[] {
	const nodeStorage = storageNodeOf(node);
	return nodeStorage instanceof AssembledSupertype ? nodeStorage.subtypes : [];
}

function spelledTextsOf(storageInfo: ReturnType<typeof resolveFieldStorageInfo>): readonly string[] {
	return storageInfo.spelled ? storageInfo.texts : [];
}

function storedIdsType(f: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression {
	const byId = new Map(kindEntries.map((entry) => [entry.id, entry]));
	const ids = slotStoredIds(f, nodeMap, kindEntries);
	return ids.length === 0 ? predefinedType('number') : unionType(ids.map((id) => kindIdType(byId.get(id)!)));
}

function storageFieldType(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	type: TypeExpression,
	kindEntries: readonly KindEnumEntry[],
	narrowing?: Pick<ReadonlySet<AssembledNode>, 'has'>,
	prefix = ''
): TypeExpression {
	const storageInfo = resolveFieldStorageInfo(f, nodeMap);
	if (storageInfo.kind === 'boolean') {
		return predefinedType('boolean');
	}
	if (storageInfo.kind === 'count') {
		return predefinedType('number');
	}
	if (storageInfo.kind === 'kindEnum') {
		const ids = storedIdsType(f, nodeMap, kindEntries);
		return hasBlankArm(f) ? unionType([ids, literalType(BLANK_KIND_ID)]) : ids;
	}
	if (storageInfo.kind === 'mixedEnum') {
		return mixedEnumStorageType(f, nodeMap, kindEntries, narrowing, prefix) ?? type;
	}
	return type;
}

function mixedEnumStorageType(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	narrowing?: Pick<ReadonlySet<AssembledNode>, 'has'>,
	prefix = ''
): TypeExpression | undefined {
	const literalPart = (comp: LiteralComponent): TypeExpression => {
		const entry = catalogRowOfId(comp.resolvedKindId, kindEntries) ?? findKindEntryForLiteral(kindEntries, comp.value);
		return entry ? kindIdType(entry) : literalType(comp.value);
	};
	return unionType(slotTypeParts(f, nodeMap, literalPart, narrowing, kindEntries, prefix).parts);
}

function fieldInputHintType(
	f: AssembledNonterminal,
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	narrowing: FoldNarrowing | undefined
): TypeExpression | undefined {
	const owner = nodeMap.nodes.get(kind);
	const ownerStorage = owner === undefined ? undefined : storageNodeOf(owner);
	if (ownerStorage instanceof AssembledList && f === canonicalSeparatedListField(ownerStorage)) {
		const surface = separatedListSurface(ownerStorage, nodeMap, kindEntries);
		return surface.wrapper === undefined ? undefined : verbatimType(surface.elemType);
	}
	return storedInputHintType(f, kind, nodeMap, kindEntries, narrowing);
}

function storedInputHintType(
	f: AssembledNonterminal,
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	narrowing: FoldNarrowing | undefined
): TypeExpression | undefined {
	const storageInfo = resolveFieldStorageInfo(f, nodeMap);
	if (storageInfo.kind === 'boolean') {
		return genericType('BaseBooleanKeyword', stringUnionType(storageInfo.texts));
	}
	if (storageInfo.kind === 'count') {
		return genericType('BaseCountedKeyword', stringUnionType(storageInfo.texts));
	}
	if (storageInfo.kind === 'mixedEnum') {
		const nodeParts = slotTypeParts(f, nodeMap, undefined, narrowing, kindEntries, '', false).parts;
		return unionType([genericType('KindEnum', stringUnionType(spelledTextsOf(storageInfo)), storedIdsType(f, nodeMap, kindEntries)), ...nodeParts]);
	}
	if (storageInfo.kind === 'kindEnum') {
		return genericType('KindEnum', stringUnionType(spelledTextsOf(storageInfo)), storedIdsType(f, nodeMap, kindEntries));
	}
	return undefined;
}

function wrapChildrenListHint(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	narrowing: FoldNarrowing | undefined
): TypeExpression | undefined {
	const wrapped = soleWrappedKindOf(f, nodeMap, kindEntries);
	if (wrapped === undefined) return undefined;
	if (wrapped.list === undefined) {
		const arrays = wrapped.slots.slice(0, 1).flatMap((slot) => bareArrayArms(slot, nodeMap, kindEntries, narrowing));
		return arrays.length === 0 ? undefined : unionType(arrays);
	}
	return unionType(
		heldSlotsOf(wrapped.holder, wrapped.list, nodeMap).flatMap((elementSlot) => {
			const element = (slot: AssembledNonterminal): TypeExpression => unionType([holedType(slot, storedInputHintType(slot, wrapped.kind, nodeMap, kindEntries, narrowing) ?? fieldType(slot, nodeMap, narrowing, kindEntries)), ...bareArrayArms(slot, nodeMap, kindEntries, narrowing)]);
			return finalSeatOf(elementSlot) === undefined ? [slotListType(elementSlot, element, 'readonly')] : possiblyEmptyListTypes(elementSlot, element);
		})
	);
}

function hoistedItemsHint(
	field: AssembledNonterminal,
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	narrowing: FoldNarrowing | undefined,
	storageElementType: (slot: AssembledNonterminal) => TypeExpression
): TypeExpression | undefined {
	const chain = wrapperChainFor(nodeMap, kind, field.name);
	if (chain === undefined) return undefined;
	const items = hoistedItemsType(chain, field, nodeMap, kindEntries, narrowing);
	if (items !== undefined) return unionType([items, fieldType(chain.slots[chain.slots.length - 1]!, nodeMap, narrowing, kindEntries)]);
	const listKind = chain.storage.map((name) => nodeMap.nodes.get(name)).find((node) => node !== undefined && storageNodeOf(node) instanceof AssembledList);
	if (listKind === undefined) {
		const last = chain.slots[chain.slots.length - 1]!;
		return isListStorage(field, nodeMap) ? slotListType(field, (slot) => holedType(slot, unionType([storageElementType(last), storageElementType(slot)])), 'readonly') : undefined;
	}
	const loose = fieldLooseHintType(field, nodeMap, kindEntries, narrowing, storageElementType);
	return unionType([...(loose === undefined ? [] : [loose]), typeIdentifier(listKind.typeName)]);
}

function hoistedListType(itemSlots: readonly AssembledNonterminal[], element: (slot: AssembledNonterminal) => TypeExpression, present: boolean): TypeExpression {
	return unionType(
		itemSlots.flatMap((itemSlot) => (present ? [slotListType(itemSlot, element, 'readonly')] : possiblyEmptyListTypes(itemSlot, element)))
	);
}

function hoistedItemsType(
	chain: WrapperChain,
	field: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	narrowing: FoldNarrowing | undefined
): TypeExpression | undefined {
	const held = heldListItems(nodeMap, chain);
	if (held === undefined) return undefined;
	const element = (slot: AssembledNonterminal): TypeExpression =>
		unionType([holedType(slot, fieldInputHintType(slot, held.list.kind, nodeMap, kindEntries, narrowing) ?? fieldType(slot, nodeMap, narrowing, kindEntries)), ...bareArrayArms(slot, nodeMap, kindEntries, narrowing)]);
	return hoistedListType(heldSlotsOf(chain.slots[chain.slots.length - 1]!, held.itemSlot, nodeMap), element, alwaysHeld(chain, field));
}

function loneListAt(slot: AssembledNonterminal, nodeMap: NodeMap): AssembledNode | undefined {
	const kind = slotKindNames(slot).length < 2 ? undefined : arrayKindAt(slot, nodeMap);
	return kind === undefined || fromBareInput(kind, nodeMap) !== null ? undefined : kind;
}

const bareArrayKindOf = (slot: AssembledNonterminal, nodeMap: NodeMap): AssembledNode | undefined => defaultArrayKind(slot, nodeMap) ?? loneListAt(slot, nodeMap);

export function bareArrayType(holder: AssembledNonterminal, kind: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], narrowing: FoldNarrowing, prefix = ''): TypeExpression {
	const storage = storageNodeOf(kind);
	const slot = storage instanceof AssembledList ? canonicalSeparatedListField(storage) : soleSlotFacts(kind, nodeMap)!.slot;
	const within = isMultiple(slot) || slotResolverKinds(slot, nodeMap).branchKinds.length === 1 ? undefined : defaultArrayKind(slot, nodeMap);
	if (within !== undefined) return bareArrayType(slot, within, nodeMap, kindEntries, narrowing, prefix);
	const form = arrayFormAt(holder, nodeMap);
	const whole = typeNamed(prefix, kind.typeName);
	const items = form === undefined ? undefined : genericType('ReturnType', lookupType(foldMemberType(form, nodeMap, kindEntries, narrowing, prefix), literalType(slot.propertyName)));
	const held = items === undefined ? whole : intersectionType(genericType('Omit', whole, literalType(slot.storageKey)), objectType([{ name: propertyName(slot.storageKey), readonly: true, optional: false, type: items }]));
	return genericType('BareArray', held, literalType(slot.storageName));
}

function bareArrayArms(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], narrowing: FoldNarrowing = foldNarrowingsOf(nodeMap, kindEntries)): readonly TypeExpression[] {
	const kind = bareArrayKindOf(slot, nodeMap);
	return kind === undefined ? [] : [bareArrayType(slot, kind, nodeMap, kindEntries, narrowing), ...(isRequired(slot) || isMultiple(slot) ? [] : [readonlyType(tupleType([]))])];
}

function narrowedWrapperTypes(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], narrowing: FoldNarrowing | undefined): readonly TypeExpression[] {
	if (narrowing === undefined) return [];
	return [...foldPositionsOf(slot.values, narrowing, nodeMap)].flatMap(([fold, members]) =>
		members.flatMap((member) => {
			const content = bareContentSlot(member, nodeMap);
			return content === undefined || wrapperChainFor(nodeMap, fold.kind, content.name) === undefined ? [] : [fieldType(content, nodeMap, narrowing, kindEntries)];
		})
	);
}

function fieldLooseHintType(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	narrowing: FoldNarrowing | undefined,
	storageElementType: (slot: AssembledNonterminal) => TypeExpression
): TypeExpression | undefined {
	const arms: TypeExpression[] = [];
	if (f.values.length === 1 && slotKindNames(f).length === 1) {
		const texts = stringConstructibleTexts(slotKindNames(f)[0]!, nodeMap);
		if (texts.length > 0) arms.push(unionType([fieldType(f, nodeMap, narrowing, kindEntries), ...texts.map((text) => literalType(text))]));
	}
	const wrappers = narrowedWrapperTypes(f, nodeMap, kindEntries, narrowing);
	if (wrappers.length > 0) arms.push(unionType([fieldType(f, nodeMap, narrowing, kindEntries), ...wrappers]));
	const listHint = wrapChildrenListHint(f, nodeMap, kindEntries, narrowing);
	if (listHint !== undefined) arms.push(listHint);
	const names = nodePlacementsAt(f, nodeMap).flatMap(({ kind, renames }) => (renames === true ? [typeIdentifier(nodeMap.nodes.get(kind)!.typeName)] : []));
	const arrays = [...bareArrayArms(f, nodeMap, kindEntries, narrowing), ...names];
	if (arrays.length > 0 && isListStorage(f, nodeMap))
		arms.push(slotListType(f, (slot) => unionType([storageElementType(slot), ...arrays]), 'readonly'));
	else arms.push(...arrays);
	return arms.length > 0 ? unionType(arms) : undefined;
}

function fieldInputHintMembers(
	slots: readonly AssembledNonterminal[],
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	narrowing: FoldNarrowing,
	storageElementType: (slot: AssembledNonterminal) => TypeExpression,
	wordUnions: InternedUnions,
	nodeUnions: InternedUnions
): PropertySignature[] {
	const block = (name: string, entries: readonly PropertySignature[]): PropertySignature[] => (entries.length === 0 ? [] : [{ name, readonly: true, optional: true, type: objectType(entries) }]);
	const entry = (name: string, type: TypeExpression, optional: boolean): PropertySignature => ({ name: propertyName(name), readonly: true, optional, type });
	const inputHints = slots.flatMap((field) => {
		const chain = wrapperChainFor(nodeMap, kind, field.name);
		if (chain !== undefined) return [entry(field.name, hoistedReadType(chain, field, nodeMap, storageElementType, true), !isRequired(field))];
		const hintType = fieldInputHintType(field, kind, nodeMap, kindEntries, narrowing);
		if (!hintType) return [];
		if (isListStorage(field, nodeMap)) {
			const arrType = slotListType(field, (s) => holedType(s, fieldInputHintType(s, kind, nodeMap, kindEntries, narrowing)!), 'readonly');
			return [entry(field.name, arrType, !isRequired(field))];
		}
		return [entry(field.name, hintType, !isRequired(field))];
	});
	const wrapperHints = slots.filter((field) => wrapperChainFor(nodeMap, kind, field.name) !== undefined).map((field) => entry(field.name, storageElementType(field), false));
	const pins = new Set(defaultFormOf(nodeMap.nodes.get(kind)!, nodeMap)?.pins.map((pin) => pin.slot.name));
	const pinned = slots.filter((field) => pins.has(field.name));
	const looseHints = slots.flatMap((field) => {
		const omittable = field.registeredOption !== undefined || (pinned.length === 1 && pinned[0] === field);
		const hintType = hoistedItemsHint(field, kind, nodeMap, kindEntries, narrowing, storageElementType) ?? fieldLooseHintType(field, nodeMap, kindEntries, narrowing, storageElementType) ?? (omittable ? unionType([storageElementType(field), ...(hasBlankArm(field) ? [literalType(null)] : [])]) : undefined);
		return hintType ? [entry(field.name, hintType, omittable || !isRequired(field))] : [];
	});
	const refusedWords = slots.flatMap((field) => {
		const words = wordSiteOf(field, nodeMap, kindEntries);
		return words === undefined ? [] : [entry(field.propertyName, wordUnions.nameOf(stringUnionType([...words.keys()])), false)];
	});
	const foldKeywords = slots.flatMap((field) => {
		const entries = foldKeywordEntries(field, nodeMap, kindEntries);
		return entries.length === 0 ? [] : [entry(field.propertyName, textIdsType(entries, kindEntries), false)];
	});
	const holder = nodeMap.nodes.get(kind);
	const shadowedTexts = slots.flatMap((field) => {
		const texts = shadowedSlotTexts(kind, field, nodeMap, kindEntries);
		const starts = holder !== undefined && slots.length === 1 ? refusedStartsOf(holder)?.content : undefined;
		const refused = [...(texts.length === 0 ? [] : [wordUnions.nameOf(stringUnionType([...new Set(texts)]))]), ...(starts === undefined ? [] : [starts])];
		return refused.length === 0 ? [] : [entry(field.propertyName, unionType(refused), false)];
	});
	const bareNodes = slots.flatMap((field) => {
		const nodes = bareNodesType(kind, field, nodeMap, kindEntries);
		return nodes === undefined ? [] : [entry(field.name, nodes.kind === 'predefinedType' ? nodes : nodeUnions.nameOf(nodes), false)];
	});
	const placedIds = slots.flatMap((field) => {
		const { alone } = placedIdsAt({ kind }, field, nodeMap, kindEntries) ?? { alone: [] };
		return alone.length === 0 ? [] : [entry(field.name, nodeUnions.nameOf(kindIdsType(alone, kindEntries)), false)];
	});
	const defaultForm: PropertySignature[] =
		pinned.length < 2 ? [] : [{ name: '__defaultForm__', readonly: true, optional: true, type: unionType(pinned.map((field) => literalType(field.name))) }];
	return [...defaultForm, ...block('__inputHints__', inputHints), ...block('__wrapperHints__', wrapperHints), ...block('__looseHints__', looseHints), ...block('__bareNodes__', bareNodes), ...block('__placedIds__', placedIds), ...block('__refusedWords__', refusedWords), ...block('__foldKeywords__', foldKeywords), ...block('__shadowedTexts__', shadowedTexts)];
}

function namespaceSugarOf(
	kind: string,
	node: AssembledNode,
	nsKey: TypeExpression,
	ctx: InnerSideCtx & { readonly grammar: string },
	kindEntries: readonly KindEnumEntry[],
	wires: PolymorphWires
): NamespaceItem {
	const { nodeMap } = ctx;
	const alias = (name: string, type: TypeExpression, doc?: string): TypeAliasItem => ({ kind: 'typeAlias', name, exported: true, type, ...(doc === undefined ? {} : { doc }) });
	const storage = storageNodeOf(node);
	const members: NamespaceMember[] = [];
	const forms = declaredFormsOf(node, nodeMap);
	const declaredDefault = defaultFormOf(node, nodeMap);
	const fullConfig = widenSlotInputsType(omitRegisteredType(genericType('ConfigFor', nsKey), storage), node, nodeMap, kindEntries);
	if (forms.length > 0) {
		members.push(...formNamespaces(node, forms, nsKey, ctx, kindEntries));
		members.push(
			declaredDefault !== undefined
				? alias('Config', omittableWithDefaultType(fullConfig, pinnedPropertiesOf(declaredDefault)), `Default form: '${declaredDefault.name}' (declared).`)
				: alias('Config', fullConfig, 'No default form: every form field is required.')
		);
	} else {
		members.push(alias('Config', fullConfig));
	}
	const spelling = spellingTypeExpression(storage, nodeMap, kindEntries);
	if (spelling !== undefined) members.push(alias('Options', spelling));
	const aliasContent = aliasContentType(node, nodeMap, kindEntries);
	if (aliasContent !== undefined) members.push(alias('Types', genericType('Admit', aliasContent)));
	const surface = emitsPlainBuiltAlias(kind, node, { nodeMap, kindEntries }) ? builtTypeSurfaceOf(node, nodeMap, kindEntries) : undefined;
	if (surface !== undefined) members.push(...nodeSurfaceInterfaces(node, ctx, surface, groupSeatHints(node, nodeMap, kindEntries).length > 0 ? 'FlatShapesOf' : coOptionalBranchOfNode(node) === undefined ? undefined : 'BranchShapesOf'));
	else members.push(alias('Bound', genericType('BoundFor', nsKey)), alias('Parsed', genericType('BoundFor', nsKey)));
	const facet = delimiterPreferenceOf(storage)?.facet;
	const heldConfig = genericType('LooseConfigFor', nsKey);
	const looseConfig = facet === undefined ? heldConfig : intersectionType(heldConfig, typeIdentifier('Options'));
	const widenedLooseConfig = widenSlotInputsType(looseConfig, node, nodeMap, kindEntries);
	const bareShape = takesNumber(node) && lexedContentSlot(node) === bareTextSlot(node) ? kindNumberShape(kind, node) : undefined;
	const bareSlot = fromBareInput(node, nodeMap) === 'value' ? bareValueSlot(node, nodeMap) : undefined;
	const directSlot = directSlotOf(node, nodeMap);
	const bareEnvelope = bareSlot === undefined ? undefined : splicedEnvelopeTypeExpression(bareSlot, nodeMap, kindEntries);
	members.push(
		alias(
			'Loose',
			unionOf([
				genericType('LooseFor', nsKey),
				...(widenedLooseConfig === heldConfig ? [] : [widenedLooseConfig]),
				...(bareInteriorText(kind, node) !== undefined || (directSlot === undefined && nameTextOf(node, nodeMap) !== undefined) ? [predefinedType('string')] : []),
				...(bareShape === undefined ? [] : [numberInputTypeOf(bareShape)]),
				...(bareEnvelope === undefined ? [] : [bareEnvelope]),
				...(directSlot === undefined ? [] : [genericType('DirectValue', lookupType(typeIdentifier('LooseConfig'), literalType(directSlot.propertyName)))])
			])
		)
	);
	members.push(alias('LooseConfig', widenedLooseConfig));
	if (surface !== undefined) {
		const rows = seatedRowsOf(node, wires, surface) ?? surface;
		members.push(alias('BuildArgs', verbatimType(rows.buildArgs)), alias('LooseArgs', verbatimType(rows.looseArgs)));
	} else {
		members.push(alias('BuildArgs', genericType('BuildArgsFor', nsKey)), alias('LooseArgs', genericType('LooseArgsFor', nsKey)));
	}
	members.push(alias('Kind', kindIdOrNeverType(kind, nodeMap, kindEntries)));
	const proof = nonEmptyProof(node, nodeMap);
	if (proof !== undefined) members.push({ kind: 'typeAlias', name: 'NonEmptySlots', exported: false, type: proof });
	return { kind: 'namespace', name: node.typeName, exported: true, members };
}

const unionOf = (types: readonly TypeExpression[]): TypeExpression => unionType(types.flatMap((type) => (type.kind === 'unionType' ? type.members : [type])));

function nonEmptyProof(node: AssembledNode, nodeMap: NodeMap): TypeExpression | undefined {
	const checks = storageNodeOf(node).slots
		.filter((slot) => slot.registeredOption === undefined && needsNonEmptyHoist(slot, nodeMap))
		.flatMap((slot) => {
			const key = literalType(slot.propertyName);
			return [genericType('KeyRefusesEmpty', typeIdentifier('Config'), key), genericType('KeyRefusesEmpty', typeIdentifier('LooseConfig'), key), genericType('SetterRefusesEmpty', typeIdentifier('Bound'), key)];
		});
	return checks.length === 0 ? undefined : genericType('Proven', tupleType(checks));
}

function formNamespaces(node: AssembledNode, forms: readonly BuilderForm[], nsKey: TypeExpression, { nodeMap }: InnerSideCtx, kindEntries: readonly KindEnumEntry[]): NamespaceItem[] {
	return forms.map((form) => {
		const pinned = pinnedPropertiesOf(form);
		const configFor = genericType('ConfigFor', nsKey);
		const base = pinned.length > 0 ? genericType('Omit', configFor, unionType(pinned.map((property) => literalType(property)))) : configFor;
		const members: NamespaceMember[] = [{ kind: 'typeAlias', name: 'Config', exported: true, type: omitRegisteredType(base, storageNodeOf(node)) }];
		const formSpelling = spellingTypeExpression(storageNodeOf(node), nodeMap, kindEntries);
		if (formSpelling !== undefined) members.push({ kind: 'typeAlias', name: 'Options', exported: true, type: formSpelling });
		const reads = pinnedReads(form.pins, nodeMap, kindEntries).map(({ slot, entry }): PropertySignature => ({ name: propertyName(slot.propertyName), readonly: true, type: functionType(kindIdType(entry)) }));
		members.push({ kind: 'interface', name: 'Bound', exported: true, extends: [qualifiedIdentifier(`T.${node.typeName}`, 'Bound')], members: reads });
		return { kind: 'namespace', name: formTypeName(form), exported: true, members } satisfies NamespaceItem;
	});
}
