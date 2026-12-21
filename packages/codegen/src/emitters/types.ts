import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import { seatedRowsOf } from './overlays/polymorphs.ts';
import { collectPolymorphWires, type PolymorphWires } from '../compiler/model/polymorphs.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { findOwnKindEntry, modelKindOfEntry, treeNameOf } from '@sittir/model/symbol-table';
import type { AssembledAlias, SlotBearingCompound } from '../compiler/model/node-map.ts';
import type { NodeMap } from '../compiler/types.ts';
import { AssembledSupertype, foldedKindOf, isBuilderlessPunctuationLeaf, isDeclaredSupertype, isFoldedCopy, isNamelessCopy, isNodeRef, isSupertypeCopy, isWordOrBuilderTextLeaf, nodeOfRef, surfaceNodeOf, type NodeOrTerminal, type NodesCtx } from '../compiler/model/node-map.ts';
import { AbstractAssembledCompound, isFixedTextLeaf, isKindIdStored, separatorCandidateTexts, storageNodeOf } from '../compiler/model/node-map.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import { assertNever } from '../polymorph-variant.ts';
import { numberInputType, numericLeafInputTypes } from './interior.ts';
import { bareInteriorText, kindNumberShape, numericLeafShape } from '../compiler/model/interior.ts';
import { kindDiscriminantExpr, kindDiscriminantType, kindRefOf, errorKindEntry, findKindEntryForLiteral, fixedTextKinds, hasKindId, kindIdRef, kindIdType } from './kind-discriminant.ts';
import { collectKindEntries, findKindEntry, isUncarriedCopyEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { kindTypeName } from '../compiler/model/casing.ts';
import { grammarNodeTypeName } from '../grammars.ts';
import { grammarTypeMapName } from './engine.ts';
import type { KindsEmitInput } from './inputs/kinds.ts';
import type { TypesEmitInput } from './inputs/types.ts';
import { TypesLines, printItem } from './type-items.ts';
import type { PropertyName, PropertySignature, TypeExpression } from './inputs/type-expression.ts';
import type { EnumMemberItem, KindNameCaseItem, TypeAliasItem } from './inputs/types.ts';
import { arrayType, computedPropertyName, functionType, genericType, lookupType, readonlyType, tupleType, intersectionType, literalType, objectType, predefinedType, printTypeExpression, propertyName, qualifiedIdentifier, stringUnionType, typeIdentifier, unionType, uniqueTypes, verbatimType } from './type-expression.ts';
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

function kindIdOrNever(kind: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	return hasKindId(kind, kindEntries) ? kindDiscriminantExpr(kind, nodeMap, kindEntries) : 'never';
}

function kindDiscriminantTypeOrLiteral(kind: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression {
	const hasEntry = findOwnKindEntry(kindEntries, kind) !== undefined;
	if (!hasEntry) return literalType(kind);
	return kindDiscriminantType(kind, nodeMap, kindEntries);
}

function kindDiscriminantOrLiteral(kind: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	return printTypeExpression(kindDiscriminantTypeOrLiteral(kind, nodeMap, kindEntries));
}
import type { AssembledNode, AssembledNonterminal } from '../compiler/model/node-map.ts';
import { triviaPositionsOf } from './node-members.ts';
import {
	AssembledList,
	AssembledEnum,
	fixedTextOfKind,
	snakeToCamel
} from '../compiler/model/node-map.ts';
import { DELIMITER_IMPORT, shadowedSlotTexts, isRequired, isMultiple, isNonEmpty, slotListType, slotListTypeOf, finalSeatOf, referencedKinds, fieldTypeComponents, nodeType, nodeTypeText, typeNamed, subtypesThroughCopies, emitsBuildArgsAlias, emitsPlainBuiltAlias, isWrapChildrenKind, scalarLeafKinds, canonicalSeparatedListField, enumMemberDiscriminantType, pruneUnusedImports, importLocalName, needsNonEmptyHoist, quoteKey, spelledReadType, parenthesizeUnion } from './shared.ts';
import { fromBareInput, bareValueSlot } from '../compiler/model/shared.ts';
import { isAffixedLeaf, stringConstructibleTexts } from '../compiler/model/bare-text.ts';
import { slotLiteralValues, isSlotBearingCompound, isListStorage, classifyFromEmission } from '../compiler/model/shared.ts';
import { wrapperChainFor, type WrapperChain } from '../compiler/model/wrapper-chain.ts';
import { armClearsOfNode, builtTypeSurfaceOf, listViewHint, elementConfigsOf, listSlotHints, groupSeatHints, omitRegistered, spellingTypeOf, widenSlotInputs, splicedEnvelopeType, refineFormBuiltTypeSurfaceOf, separatedListSurface, listOptionStorageSignatures, slotSetter, withHoles, holedType, type BuiltTypeSurface, wordSiteOf } from './factories.ts';
import { coOptionalBranchOfNode, constructorTargetKind } from '../compiler/model/factories.ts';
import { hasBlankArm } from '../compiler/model/site-preferences.ts';
import { BLANK_KIND_ID } from '@sittir/model/blank-arm';
import { resolveBitflagConstName } from './consts.ts';
import { refineFormTypeName, collectRefineKindInfos, refineDefaultOf, omittableWithDefault } from './refine-emit.ts';
import type { RefineKindInfo } from './refine-emit.ts';
import { layoutKindAliasesOf, hintEmitterOf, hintText, type AddressTables, type HintEmitter, type HintRoot } from './options.ts';
import type { SitePreference } from '../compiler/model/site-preferences.ts';
import { displayNameOf, displayedKinds, ownsItsDisplay } from '../compiler/model/display-name.ts';
import { continuationTriviaKinds, emptyForms, type EmptyForm, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { slotKindNames } from '../compiler/model/slot-kinds.ts';
import { resolveFieldStorageInfo } from '../compiler/model/field-storage.ts';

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
const referencedBitflagConsts = new Set<string>();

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
	referencedBitflagConsts.clear();
	const { grammar, nodeMap } = config;
	const { generatedIdTables } = config;
	const { structNodes, leafKinds, supertypes, tokenTexts, leafValueMap } = collectNodesByCategory(nodeMap);

	const nodeKinds = structNodes.map((n) => n.kind);
	const allKinds = [...nodeKinds, ...leafKinds];
	const generatedTypes = new Set<string>();
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const namedKindEntries = kindEntries.filter((entry) => entry.nameless !== true);

	const lines = new TypesLines();
	const importLines: string[] = ['__SITTIR_TYPES_IMPORT__'];

	const leafMapKey = (kind: string): PropertyName => computedPropertyName(kindDiscriminantTypeOrLiteral(kind, nodeMap, kindEntries));
	const scalars = scalarLeafKinds(nodeMap);
	const scalarEntries = new Map<string, TypeExpression>();
	if (scalars.boolean !== undefined) {
		scalarEntries.set(scalars.boolean.trueKind, literalType(true));
		scalarEntries.set(scalars.boolean.falseKind, literalType(false));
	}
	for (const [kind, input] of numericLeafInputTypes(nodeMap)) scalarEntries.set(kind, input);
	for (const kind of leafKinds) {
		const node = nodeMap.nodes.get(kind);
		const storage = node === undefined ? undefined : storageNodeOf(node);
		if (storage?.modelType === 'enum' && storage.values.every((v) => /^\d+$/.test(v))) scalarEntries.set(kind, predefinedType('number'));
	}
	lines.item({ kind: 'typeAlias', name: 'LeafScalarMap', exported: true, type: objectType([...scalarEntries].map(([kind, type]) => ({ name: leafMapKey(kind), type }))) });

	lines.item({
		kind: 'typeAlias',
		name: 'LeafStringMap',
		exported: true,
		type: objectType([
			...[...tokenTexts].map(([kind, text]) => ({ name: leafMapKey(kind), type: literalType(text) })),
			...[...leafValueMap].filter(([, values]) => values.length > 0).map(([kind, values]) => ({ name: leafMapKey(kind), type: stringUnionType(values) }))
		])
	});

	emitKindIdEnumAndLookups(lines, kindEntries.filter((entry) => !isUncarriedCopyEntry(entry, nodeMap)), nodeMap);
	const aliases = config.sites === undefined ? undefined : layoutKindAliasesOf(nodeMap, kindEntries, config.sites);
	if (aliases !== undefined) {
		lines.push(`export type WhitespaceKindId = ${aliases.whitespaceType};`);
		lines.push(`export type LayoutKindId = ${aliases.layoutType};`);
		lines.push('');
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

	const lookupUnion: LookupUnion = makeInliningLookupUnion();
	const wordUnions: string[] = [];
	const wordUnionOf = (words: ReadonlyMap<string, string>): string => {
		const union = stringUnion([...words.keys()]);
		const index = wordUnions.indexOf(union);
		return `_W${index === -1 ? wordUnions.push(union) - 1 : index}`;
	};

	for (const node of structNodes) {
		generatedTypes.add(node.typeName);

		emitInterface(
			lines,
			node,
			nodeMap,
			lookupUnion,
			stampedDiscriminantType(node.kind, nodeMap, kindEntries),
			kindEntries,
			wordUnionOf
		);
	}
	for (const [index, union] of wordUnions.entries()) lines.push(`type _W${index} = ${union};`);
	lines.push('');

	emitLeafTerminalAliases(lines, leafKinds, nodeMap, generatedTypes, kindEntries);

	for (const [kind, name] of missingKindTypes) {
		if (generatedTypes.has(name)) continue;
		generatedTypes.add(name);
		lines.item({ kind: 'typeAlias', name, exported: true, type: genericType('Terminal', kindDiscriminantTypeOrLiteral(kind, nodeMap, kindEntries), predefinedType('string')) });
	}
	if (missingKindTypes.size > 0) lines.push('');

	const refineInfos = collectRefineKindInfos(nodeMap);

	const internalLines = new TypesLines();
	const emittedSupertypes = emitSupertypeUnionDeclarations(lines, internalLines, supertypes, nodeMap, generatedTypes, kindEntries);
	emitSupertypeNamespaces(lines, internalLines, emittedSupertypes);
	const narrowingNames = emitFoldNarrowings(internalLines, nodeMap, generatedTypes, kindEntries);

	collectAndEmitTokenTypeAliases(lines, nodeMap, generatedTypes, kindEntries);

	lines.item({ kind: 'typeAlias', name: grammarNodeTypeName(grammar), exported: true, type: genericType('NodeOfNamespaces', typeIdentifier('NamespaceMap')) });
	lines.push('');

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
		const id = kindDiscriminantExpr(kind, nodeMap, kindEntries);
		lines.push(
			layoutKinds.has(kind)
				? `export interface ${node.typeName}Ns extends LayoutNs<${id}, ${id}> {}`
				: `export interface ${node.typeName}Ns extends KeywordNs<${id}, ${asciiJson(fixedTextOfKind(node))}, ${id}> {}`
		);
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
		lines.push(
			`export interface ${node.typeName}Ns extends LeafNs<${node.typeName}, ${leafConstructionTextType(node)}, ${node.typeName}.Bound, ${kindIdOrNever(kind, nodeMap, kindEntries)}> {}`
		);
	}
	lines.push('');

	const namespaceMapKinds = [
		...namespaceKinds,
		...keywordNamespaceKinds,
		...leafNamespaceKinds.filter((kind) => hasKindId(kind, kindEntries))
	];
	lines.push('export interface NamespaceMap {');
	for (const kind of namespaceMapKinds) {
		const node = nodeMap.nodes.get(kind)!;
		lines.push(`  [${kindDiscriminantOrLiteral(kind, nodeMap, kindEntries)}]: ${node.typeName}Ns;`);
	}
	lines.push('}');
	lines.push('');
	const surfaceKinds = [...namespaceKinds, ...leafNamespaceKinds.filter((kind) => hasKindId(kind, kindEntries))];
	for (const surfaceName of ['Bound', 'Parsed']) {
		lines.push(`export interface ${surfaceName}ByKindId {`);
		for (const kind of surfaceKinds) {
			const node = nodeMap.nodes.get(kind)!;
			lines.push(`  [${kindDiscriminantOrLiteral(kind, nodeMap, kindEntries)}]: ${node.typeName}.${surfaceName};`);
		}
		lines.push('}');
		lines.push('');
	}
	lines.push('export interface PortableReads {}', '');

	const fixedTextKindIds = new Set(fixedTextKinds(nodeMap, kindEntries).map(([kind]) => kindDiscriminantExpr(kind, nodeMap, kindEntries)));
	lines.push(`export type FixedTextKindId = ${fixedTextKindIds.size > 0 ? [...fixedTextKindIds].join(' | ') : 'never'};`);
	lines.push('');

	lines.push('export interface TypeKeyOf {');
	for (const kind of namespaceMapKinds) {
		const node = nodeMap.nodes.get(kind)!;
		if (node.typeKey === undefined || !hasKindId(kind, kindEntries)) continue;
		lines.push(`  [${kindDiscriminantOrLiteral(kind, nodeMap, kindEntries)}]: ${asciiJson(node.typeKey)};`);
	}
	lines.push('}');
	lines.push('');

	lines.push("export type ConfigFor<K extends keyof NamespaceMap> = NamespaceMap[K]['Config'];");
	lines.push("export type BoundFor<K extends keyof NamespaceMap> = NamespaceMap[K]['Bound'];");
	lines.push("export type LooseFor<K extends keyof NamespaceMap> = NamespaceMap[K]['Loose'];");
	lines.push("export type LooseConfigFor<K extends keyof NamespaceMap> = NamespaceMap[K]['LooseConfig'];");
	lines.push("export type BuildArgsFor<K extends keyof NamespaceMap> = NamespaceMap[K]['BuildArgs'];");
	lines.push("export type LooseArgsFor<K extends keyof NamespaceMap> = NamespaceMap[K]['LooseArgs'];");
	lines.push('');

	lines.heading('Namespace sugar: merges with each data interface so consumers can write');
	lines.heading('<TypeName>.Config / .Bound / .Parsed / .Loose alongside using <TypeName> as a type.');
	const refineInfoByKind = new Map<string, RefineKindInfo>();
	for (const info of refineInfos ?? []) refineInfoByKind.set(info.kind, info);
	const wires = config.wires ?? collectPolymorphWires(nodeMap, { silent: true });
	for (const kind of namespaceKinds) {
		const node = nodeMap.nodes.get(kind)!;
		emitNamespaceSugarBlock(
			lines,
			kind,
			node,
			refineInfoByKind.get(kind),
			kindDiscriminantOrLiteral(kind, nodeMap, kindEntries),
			config,
			kindEntries,
			wires
		);
	}
	for (const kind of [...keywordNamespaceKinds, ...leafNamespaceKinds]) {
		const node = nodeMap.nodes.get(kind)!;
		const ns = `${node.typeName}Ns`;
		const surface = isKindIdStored(node) ? undefined : builtTypeSurfaceOf(node, nodeMap, kindEntries);
		lines.push(`export namespace ${node.typeName} {`);
		for (const member of ['Config', 'Bound', 'Parsed', 'Loose', 'LooseConfig', 'BuildArgs', 'LooseArgs']) {
			if (member === 'Bound' && surface !== undefined) emitNodeSurfaceInterfaces(lines, node, config, surface, '  ');
			else if (member === 'Parsed' && surface !== undefined) continue;
			else if (member === 'Parsed') lines.push(`  export type Parsed = ${ns}['Bound'];`);
			else lines.push(`  export type ${member} = ${ns}['${member}'];`);
		}
		lines.push(`  export type Kind = ${kindIdOrNever(kind, nodeMap, kindEntries)};`);
		lines.push('}');
	}
	lines.push('');

	lines.push(...emitGrammarTypeMap(config));
	for (const [node, empty] of surfacedEmptyForms(config)) {
		const innerTrivia = (self: string): string => `readonly $trivia: TriviaSetterOf<${self}> & InnerTrivia<${self}>;`;
		lines.push(
			...(groupSeatHints(node, nodeMap, kindEntries).length > 0
				? [`export type ${empty.typeName} = ${node.typeName}.Bound & {`, `  ${innerTrivia(empty.typeName)}`, '};']
				: [`export interface ${empty.typeName} extends ${node.typeName}.Bound {`, `  ${innerTrivia('this')}`, '}']),
			`export namespace ${empty.typeName} {`,
			`  export type Parsed = ${node.typeName}.Parsed & { ${innerTrivia(`${empty.typeName}.Parsed`)} };`,
			'}'
		);
	}
	lines.push('');

	const afterPlaceholder = (): string => [...importLines.slice(1), '', lines.text()].join('\n');
	if (referencedBitflagConsts.size > 0) {
		const sortedNames = [...referencedBitflagConsts].sort();
		importLines.splice(1, 0, `import { ${sortedNames.join(', ')} } from './consts.js';`);
	}

	const body = afterPlaceholder();
	if (/\bF\$\./.test(body)) {
		importLines.splice(1, 0, `import type * as F$ from './factories/raw.js';`);
	}
	if (/\bPortableQueryIds\b/.test(body)) {
		importLines.splice(1, 0, `import type { PortableQueryIds } from '@sittir/common/portable';`);
	}
	if (/\bKindMembers\b/.test(body)) {
		importLines.splice(1, 0, `import type { KindMembers } from './is.js';`);
	}
	if (/\bERROR_KIND_ID\b/.test(body)) {
		importLines.splice(1, 0, `import type { ERROR_KIND_ID } from '@sittir/common/error-kind';`);
	}
	if (/\bT\.[A-Za-z_]/.test(body)) {
		importLines.splice(1, 0, `import type * as T from './types-internal.js';`);
	}
	const bodyText = afterPlaceholder();
	const internalNames = [...new Set([...emittedSupertypes.filter((st) => st.internal).map((st) => st.typeName), ...narrowingNames])].filter((name) =>
		new RegExp(`(?<![.\\w])${name}\\b(?!\\s*=\\s*\\d)`).test(bodyText)
	);
	if (internalNames.length > 0) {
		importLines.splice(1, 0, `import type { ${internalNames.join(', ')} } from './types-internal.js';`);
	}
	importLines.splice(1, 0, "import { TSKindId } from './kinds.js';", "export { TSKindId } from './kinds.js';");
	importLines[0] = `import type { ${VOCABULARY_IMPORTS.join(', ')} } from '@sittir/types';`;
	importLines.splice(1, 0, DELIMITER_IMPORT);

	if (config.entryRows !== undefined) {
		internalLines.push('export interface SubBuilderRowKind {');
		for (const [path, kind] of config.entryRows) {
			internalLines.push(`  ${asciiJson(path)}: ${kindDiscriminantOrLiteral(kind, nodeMap, kindEntries)};`);
		}
		internalLines.push('}', '');
	}

	const imports = pruneUnusedImports([...importLines, lines.text()], ['Delimiter', ...VOCABULARY_IMPORTS.map(importLocalName)]).slice(0, -1);
	const internalAliases = new Set(emittedSupertypes.filter((st) => st.internal).map((st) => st.typeName));
	return {
		types: { items: [{ kind: 'verbatim', text: [GENERATED_HEADER, '', ...imports, ''].join('\n') }, ...lines.items()] },
		internal: internalModule(internalLines, [...generatedTypes].filter((name) => !internalAliases.has(name))),
		kinds: kindsEmitInput(namedKindEntries)
	};
}

function internalModule(internalLines: TypesLines, publicTypeNames: readonly string[]): TypesEmitInput {
	const body = internalLines.text();
	const used = [...publicTypeNames, 'TSKindId'].filter((name) => new RegExp(`(?<![.\\w])${name}\\b(?!\\s*=)`).test(body));
	const vocabulary = VOCABULARY_IMPORTS.filter((name) => new RegExp(`(?<![.\\w])${importLocalName(name)}\\b`).test(body));
	const head = [
		GENERATED_HEADER,
		'',
		...(vocabulary.length > 0 ? [`import type { ${vocabulary.join(', ')} } from '@sittir/types';`] : []),
		...(used.length > 0 ? [`import type { ${used.join(', ')} } from './types.js';`] : []),
		"export type * from './types.js';",
		''
	];
	return { items: [{ kind: 'verbatim', text: head.join('\n') }, ...internalLines.items()] };
}

const VOCABULARY_IMPORTS = [
	'AnyUntypedNode',
	'ConfigOf',
	'LooseConfigOf',
	'WidenSlots',
	'LooseValue',
	'NodeNs',
	'KeywordNs',
	'LayoutNs',
	'LeafNs',
	'Terminal',
	'TriviaFlanks',
	'NonEmptyArray',
	'TwoOrMoreArray',
	'BooleanKeyword as BaseBooleanKeyword',
	'CountedKeyword as BaseCountedKeyword',
	'Bitflag',
	'KindEnum',
	'NodeOfNamespaces',
	'OmitEach',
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
	'HoldsTree',
	'HoldsSource',
	'SavesFile',
	'TriviaSetter',
	'GrammarInnerTrivia',
	'SlotHint',
	'ListViewHint',
	'ListSlotHint',
	'FlatHint',
	'FlatShapesOf',
	'BoundOf',
	'ParsedOf',
	'Admit',
	'ListOptions',
	'ListItems',
	'NonEmptyArgs',
	'TwoOrMoreArgs',
	'SupertypeSurface',
	'WithNode',
	'BoundWithNode',
	'QueryFacet',
	'Snapshot',
	'Proven',
	'KeyRefusesEmpty',
	'SetterRefusesEmpty'
];

function surfacedEmptyForms(config: EmitTypesConfig): readonly (readonly [node: AssembledNode, empty: EmptyForm])[] {
	return [...emptyForms(config)].flatMap(([kind, empty]) => {
		const node = config.nodeMap.nodes.get(kind)!;
		return surfaceNodeOf(node) === node ? [[node, empty] as const] : [];
	});
}

function emitGrammarTypeMap(config: EmitTypesConfig): string[] {
	const { grammar, nodeMap } = config;
	const triviaKinds = config.triviaKinds ?? [];
	const map = grammarTypeMapName(grammar);
	const trivia = `${map}['trivia']`;
	const empties = surfacedEmptyForms(config).flatMap(([{ typeName }, empty]) => [
		`{ readonly node: ${typeName}; readonly empty: ${empty.typeName} }`,
		`{ readonly node: ${typeName}.Bound; readonly empty: ${empty.typeName} }`,
		`{ readonly node: ${typeName}.Parsed; readonly empty: ${empty.typeName}.Parsed }`
	]);
	return [
		`export interface ${map} extends GrammarTypeMap {`,
		'  readonly namespaces: NamespaceMap;',
		`  readonly empty: ${empties.length > 0 ? empties.join(' | ') : 'never'};`,
		`  readonly trivia: ${buildTriviaNodeType(resolveTriviaTypeNames(triviaKinds, nodeMap))};`,
		'}',
		'',
		`export type NodeMethodsOf = NodeMethods & HoldsTrivia<${trivia}>;`,
		`export type TriviaSetterOf<Self> = TriviaSetter<Self, ${trivia}>;`,
		`export type InnerTrivia<N> = GrammarInnerTrivia<N, ${trivia}>;`,
		''
	];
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
				if (!isSupertypeCopy(node)) supertypes.push({ kind, subtypes: subtypesThroughCopies(storage.subtypeNames, nodeMap) });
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
	const ownIds = new Set(entries.map((entry) => entry.id));
	const aliasIdOf = (entry: KindEnumEntry): number | undefined =>
		entry.parseId === undefined || ownIds.has(entry.parseId) ? undefined : entry.parseId;
	const withAliases = (textOf: (entry: KindEnumEntry) => string, aliasTextOf: (entry: KindEnumEntry) => string): (readonly [number, string])[] =>
		entries.flatMap((entry) => {
			const aliasId = aliasIdOf(entry);
			return [[entry.id, textOf(entry)] as const, ...(aliasId === undefined ? [] : [[aliasId, aliasTextOf(entry)] as const])];
		});
	lines.item({ kind: 'lookupTable', name: 'KIND_NAMES', entries: withAliases((entry) => modelKindOfEntry(entry, entries), (entry) => modelKindOfEntry(entry, entries)) });

	lines.item({
		kind: 'lookupTable',
		name: 'KIND_DISPLAY_NAMES',
		doc: 'Parser display label of each kind id: the spelling of an anonymous token the reader sends without text, and the label validator bridging matches. Never use for wrapNode dispatch.',
		entries: withAliases(treeNameOf, (entry) => entry.parseName ?? treeNameOf(entry))
	});

	const literalTextById = new Map<number, string>();
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledList) || nodeStorage.separatorCandidateKindNames.length === 0) continue;
		for (const { name, text } of separatorCandidateTexts(nodeStorage, nodeMap)) {
			const entry = findKindEntry(entries, name);
			if (entry === undefined) continue;
			literalTextById.set(entry.id, text);
			const aliasId = aliasIdOf(entry);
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

function makeInliningLookupUnion(): LookupUnion {
	return () => undefined;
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

function leafTextType(node: AssembledNode): string {
	return printTypeExpression(leafTextTypeOf(node));
}

function leafConstructionTextType(node: AssembledNode): string {
	const shape = numericLeafShape(node.kind, node);
	return shape === undefined ? leafTextType(node) : `string | ${numberInputType(shape)}`;
}

interface EmittedSupertype {
	readonly kind: string;
	readonly typeName: string;
	readonly internal: boolean;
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
	lines.push('export interface OptionsHintMap {');
	for (const entries of homes.values())
		lines.push(`  ${entries[0]!.root.key}: ${entries.map(({ typeName }) => `${typeName}.Hints`).join(' | ')};`);
	lines.push('}');
	lines.push('');
	for (const { typeName, root, internal } of [...homes.values()].flat()) {
		(internal ? internalLines : lines).push(
			`export namespace ${typeName} {`,
			'  export interface Hints {',
			`    readonly __optionsHint__?: ${hintText(root.body)};`,
			'  }',
			'}',
			''
		);
	}
}

function emitSupertypeNamespaces(lines: TypesLines, internalLines: TypesLines, emitted: readonly EmittedSupertype[]): void {
	for (const st of emitted) {
		const surface = (byKindId: string): TypeExpression => genericType('SupertypeSurface', typeIdentifier(st.typeName), typeIdentifier(byKindId));
		const alias = (name: string, type: TypeExpression): TypeAliasItem => ({ kind: 'typeAlias', name, exported: true, type });
		(st.internal ? internalLines : lines).item({
			kind: 'namespace',
			name: st.typeName,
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
		const narrowed = foldPositionTypes(supertypeRefsOf(nodeMap.nodes.get(st.kind)), narrowing, nodeMap, kindEntries, '');
		const members = [...new Set(resolvedSubs.filter((r) => r.token || generatedTypes.has(r.typeName)).flatMap((r) => narrowed.get(r.typeName) ?? [r.typeName]))];
		if (members.length === 0) {
			throw new Error(
				`types: supertype '${st.kind}' has no resolvable member types after filtering. ` +
					`This means every subtype declares a typeName not declared as an interface. Fix upstream.`
			);
		}
		const internal = !isDeclaredSupertype(nodeMap.nodes.get(st.kind));
		const out = internal ? internalLines : lines;
		out.push(`export type ${typeName} =`);
		for (const m of members) out.push(`  | ${m}`);
		out.push(';');
		out.push('');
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
	readonly bare: string | undefined;
	readonly kind: string;
	readonly heldBare: boolean;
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
				return asciiJson(bareValueSlot(node, nodeMap)!.storageName);
			case 'elements':
				return asciiJson(canonicalSeparatedListField(storageNodeOf(node) as AssembledList).storageName);
			case null:
				return undefined;
		}
	})();
	const heldBare = !(storageNodeOf(node) instanceof AbstractAssembledCompound && storageNodeOf(node).foldsFixedWord) && !isAffixedLeaf(node);
	return { bare, kind: kindIdOrNever(kind, nodeMap, kindEntries), heldBare };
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
		lines.push(
			`export interface ${typeName}Ns extends NodeNs<${typeName}, LeafScalarMap, LeafStringMap, NamespaceMap> {}`
		);
		return;
	}
	lines.push(
		`export interface ${typeName}Ns extends NodeNs<`,
		`  ${typeName},`,
		'  LeafScalarMap,',
		'  LeafStringMap,',
		'  NamespaceMap,',
		`  ${typeName}.Bound,`,
		`  ${coercer?.bare ?? 'never'},`,
		`  ${coercer?.kind ?? 'never'},`,
		`  ${typeName}.Parsed,`,
		...(coercer?.bare !== undefined && !coercer.heldBare ? [`  ${emptyTypeName ?? 'never'},`, '  never'] : [`  ${emptyTypeName ?? 'never'}`]),
		'> {',
		`  readonly BuildArgs: ${typeName}.BuildArgs;`,
		`  readonly LooseArgs: ${typeName}.LooseArgs;`,
		'}'
	);
}

function emitNodeSurfaceInterfaces(lines: TypesLines, node: AssembledNode, ctx: InnerSideCtx, surface: BuiltTypeSurface, indent: string, shapesOf?: 'FlatShapesOf' | 'BranchShapesOf'): void {
	const methods = triviaPositionsOf(node.kind, ctx) === undefined ? 'NodeMethods' : 'NodeMethodsOf';
	const saves = node.grammarRoot ? ', SavesFile' : '';
	const emit = (name: string, extendsList: string, withNode: boolean, self = 'this', exported = true): void => {
		lines.push(`${indent}${exported ? 'export ' : ''}interface ${name} extends ${extendsList} {`);
		if (withNode) lines.push(`${indent}  readonly $type: ${surface.mainType}['$type'];`);
		if (withNode)
			lines.push(
				`${indent}  readonly $with: ${name.startsWith('Bound') ? 'BoundWithNode' : 'WithNode'}<${self}, BoundByKindId${self === 'this' ? '' : `, ${name}`}>;`
			);
		if (withNode && name.startsWith('Parsed')) {
			lines.push(`${indent}  readonly $query: () => QueryFacet<${self}, ParsedByKindId, PortableQueryIds<PortableReads>, KindMembers, FixedTextKindId>;`);
			lines.push(`${indent}  readonly $snapshot: () => Snapshot<${surface.mainType}['$type']>;`);
		}
		for (const member of surface.members) lines.push(`${indent}${member}`);
		lines.push(`${indent}}`);
	};
	if (surface.mainType === undefined) {
		emit('Bound', `${methods}, HoldsSource${saves}`, false);
		emit('Parsed', `${methods}, HoldsSource, HoldsTree${saves}`, false);
		return;
	}
	for (const [name, of, byKindId, held] of [
		['Bound', 'BoundOf', 'BoundByKindId', ', HoldsSource'],
		['Parsed', 'ParsedOf', 'ParsedByKindId', ', HoldsSource, HoldsTree']
	] as const) {
		if (shapesOf === undefined) {
			emit(name, `${of}<${surface.mainType}, ${byKindId}>, ${methods}${held}${saves}`, true);
			continue;
		}
		emit(`${name}Surface`, `${of}<${surface.mainType}, ${byKindId}>, ${methods}${held}${saves}`, true, name, false);
		lines.push(
			`${indent}export type ${name} = ${name}Surface & ${shapesOf}<${name}Surface, ${surface.mainType}, ${byKindId}>;`
		);
	}
}

type LookupUnion = (parts: readonly string[]) => string | undefined;

function aliasContentTypeExpr(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | undefined {
	const nodeStorage = storageNodeOf(node);
	if (node.modelType !== 'supertypeEnvelope' || node.slots.length !== 1) return undefined;
	const content = nodeStorage.slots[0]!;
	const storage = storageFieldType(content, nodeMap, fieldType(content, nodeMap), kindEntries);
	if (resolveFieldStorageInfo(content, nodeMap).kind !== 'kindEnum') return printTypeExpression(storage);
	return printTypeExpression(mixedEnumStorageType(content, nodeMap, kindEntries) ?? storage);
}

function hoistedReadType(
	chain: WrapperChain,
	slot: AssembledNonterminal,
	nodeMap: NodeMap,
	storageElementOf: (slot: AssembledNonterminal) => string,
	input: boolean
): string {
	const last = chain.slots[chain.slots.length - 1]!;
	if (isListStorage(last, nodeMap)) {
		if (isMultiple(slot)) return slotListTypeOf(slot, () => storageElementOf(last), 'readonly');
		const items = hoistedListType(last, storageElementOf, hoistedListPresent(chain, slot, input));
		return isRequired(slot) ? items : `${items} | undefined`;
	}
	const element = spelledReadType(last) ?? storageElementOf(last);
	if (isListStorage(slot, nodeMap)) return slotListTypeOf(slot, () => element, 'readonly');
	if (chain.slots.some((link) => isListStorage(link, nodeMap))) return `readonly ${parenthesizeUnion(element)}[]`;
	const isListKind = (kind: string): boolean => {
		const node = nodeMap.nodes.get(kind);
		return node !== undefined && storageNodeOf(node) instanceof AssembledList;
	};
	const emptyList = chain.storage.some(isListKind) || slotKindNames(last).some(isListKind);
	const present = emptyList ? `${element} | readonly never[]` : element;
	return !isRequired(slot) || chain.slots.some((s) => !isRequired(s)) ? `${present} | undefined` : present;
}

function emitInterface(
	lines: TypesLines,
	node: StructuralNode,
	nodeMap: NodeMap,
	lookupUnion: LookupUnion | undefined,
	kindDiscriminant: TypeExpression,
	kindEntries: readonly KindEnumEntry[],
	wordUnionOf: (words: ReadonlyMap<string, string>) => string
): void {
	const slots = storageNodeOf(node).slots;
	const narrowing = foldNarrowingsOf(nodeMap, kindEntries);
	const storageTypeOf = (s: AssembledNonterminal): TypeExpression => storageFieldType(s, nodeMap, fieldType(s, nodeMap, lookupUnion, narrowing, kindEntries), kindEntries, narrowing);
	const storageElementType = (s: AssembledNonterminal): TypeExpression => holedType(s, storageTypeOf(s));
	const storageElementOf = (s: AssembledNonterminal): string => printTypeExpression(storageElementType(s));
	const members: PropertySignature[] = [{ name: '$type', readonly: true, type: kindDiscriminant }];

	if (slots.length > 0) {
		for (const f of slots) {
			const storageInfo = resolveFieldStorageInfo(f, nodeMap);
			const optional = !(isRequired(f) || storageInfo.kind === 'boolean' || isListStorage(f, nodeMap));
			members.push({ name: propertyName(f.storageKey), readonly: true, optional, type: isListStorage(f, nodeMap) ? slotListType(f, storageElementType, 'readonly') : storageTypeOf(f) });
		}
		if (storageNodeOf(node) instanceof AssembledList) members.push(...listOptionStorageSignatures(separatedListSurface(node as AssembledList | AssembledAlias<AssembledList>, nodeMap, kindEntries)));
		members.push({ name: '__slotNames__', readonly: true, optional: true, type: objectType(slots.map((f) => ({ name: propertyName(f.storageKey), readonly: true, type: literalType(f.propertyName) }))) });
		members.push(...fieldInputHintMembers(slots, node.kind, nodeMap, kindEntries, lookupUnion, narrowing, storageElementOf, wordUnionOf));
		members.push(...slotHintMembers(node, nodeMap, kindEntries));
		if (aliasContentTypeExpr(node, nodeMap, kindEntries) !== undefined) {
			members.push({ name: '__aliasContent__', readonly: true, optional: true, type: qualifiedIdentifier(node.typeName, 'Types') });
		}
		for (const f of slots) members.push({ name: propertyName(f.propertyName), readonly: true, type: functionType(readType(node, f, nodeMap, lookupUnion, kindEntries, narrowing)) });
	}

	lines.item({ kind: 'interface', name: node.typeName, members });
	lines.push('');
}

const readTypeOf = (...args: Parameters<typeof readType>): string => printTypeExpression(readType(...args));

function readType(
	node: StructuralNode,
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	lookupUnion: LookupUnion | undefined,
	kindEntries: readonly KindEnumEntry[],
	narrowing: Pick<ReadonlySet<AssembledNode>, 'has'> | undefined,
	prefix = ''
): TypeExpression {
	const storageTypeOf = (s: AssembledNonterminal): TypeExpression => storageFieldType(s, nodeMap, fieldType(s, nodeMap, lookupUnion, narrowing, kindEntries, prefix), kindEntries, narrowing, prefix);
	const storageElementType = (s: AssembledNonterminal): TypeExpression => holedType(s, storageTypeOf(s));
	const storageElementOf = (s: AssembledNonterminal): string => printTypeExpression(storageElementType(s));
	const storageInfo = resolveFieldStorageInfo(f, nodeMap);
	const chain = wrapperChainFor(nodeMap, node.kind, f.name);
	if (chain !== undefined) return verbatimType(hoistedReadItemsType(chain, f, nodeMap, lookupUnion, kindEntries, narrowing, prefix) ?? hoistedReadType(chain, f, nodeMap, storageElementOf, false));
	if (isListStorage(f, nodeMap)) return slotListType(f, storageElementType, 'readonly');
	if (hasBlankArm(f)) return unionType([verbatimType(slotSetter(f, `T.${surfaceNodeOf(node).typeName}.Options`, nodeMap, kindEntries, undefined, narrowing).input), predefinedType('undefined')]);
	const spelled = spelledReadType(f);
	const read = spelled === undefined ? storageTypeOf(f) : verbatimType(spelled);
	return isRequired(f) || storageInfo.kind === 'boolean' || storageInfo.kind === 'count' ? read : unionType([read, predefinedType('undefined')]);
}

export type FoldNarrowing = Pick<ReadonlySet<AssembledNode>, 'has'>;

const foldNarrowings = new WeakMap<NodeMap, ReadonlyMap<AssembledNode, readonly (readonly [accessor: string, read: TypeExpression])[]>>();
const settlingFoldNarrowings = new WeakSet<NodeMap>();

export function foldNarrowingsOf(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ReadonlyMap<AssembledNode, readonly (readonly [accessor: string, read: TypeExpression])[]> {
	const cached = foldNarrowings.get(nodeMap);
	if (cached !== undefined) return cached;
	if (settlingFoldNarrowings.has(nodeMap)) throw new Error('types: a slot type asked for the fold narrowings while they were being settled; pass the narrowing being settled through.');
	settlingFoldNarrowings.add(nodeMap);
	try {
		let narrowing: ReadonlySet<AssembledNode> = new Set([...nodeMap.nodes.values()].filter((node) => node.foldedInto !== undefined && isSlotBearingCompound(node) && isSlotBearingCompound(node.foldedInto)));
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

function narrowedSlotsOf(member: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], narrowing: FoldNarrowing, prefix = ''): (readonly [accessor: string, read: TypeExpression])[] {
	const fold = member.foldedInto;
	if (fold === undefined) return [];
	const foldStorage = storageNodeOf(fold);
	const memberStorage = storageNodeOf(member);
	if (!isSlotBearingCompound(foldStorage) || !isSlotBearingCompound(memberStorage)) return [];
	return foldStorage.slots.flatMap((slot) => {
		const own = memberStorage.slots.find((held) => held.name === slot.name);
		const read = own === undefined ? 'undefined' : readTypeOf(foldStorage, own, nodeMap, undefined, kindEntries, narrowing);
		if (read === readTypeOf(foldStorage, slot, nodeMap, undefined, kindEntries, narrowing)) return [];
		return [[slot.propertyName, own === undefined ? predefinedType('undefined') : readType(foldStorage, own, nodeMap, undefined, kindEntries, narrowing, prefix)] as const];
	});
}

function emitFoldNarrowings(internalLines: TypesLines, nodeMap: NodeMap, generatedTypes: ReadonlySet<string>, kindEntries: readonly KindEnumEntry[]): string[] {
	const names: string[] = [];
	for (const [member, slots] of foldNarrowingsOf(nodeMap, kindEntries)) {
		if (isFoldedCopy(member)) continue;
		if (generatedTypes.has(member.typeName)) throw new Error(`types: the narrowing of '${member.kind}' under its fold collides with the type '${member.typeName}'.`);
		internalLines.push(`export type ${member.typeName} = ${printTypeExpression(narrowingType(member, slots, nodeMap, kindEntries))};`, '');
		names.push(member.typeName);
	}
	return names;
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
	return isFoldedCopy(member) ? narrowingType(member, narrowedSlotsOf(member, nodeMap, kindEntries, narrowing, prefix), nodeMap, kindEntries) : typeNamed(prefix, member.typeName);
}

export const foldMemberTypeText = (...args: Parameters<typeof foldMemberType>): string => printTypeExpression(foldMemberType(...args));

function narrowingType(member: AssembledNode, slots: readonly (readonly [accessor: string, read: TypeExpression])[], nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression {
	return objectType([
		{ name: '$type', readonly: true, type: kindDiscriminantType(member.foldedInto!.kind, nodeMap, kindEntries) },
		...slots.map(([accessor, read]) => ({ name: propertyName(accessor), readonly: true, type: functionType(read) }))
	]);
}

function slotHintMembers(node: StructuralNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): PropertySignature[] {
	const setters = builtTypeSurfaceOf(node, nodeMap, kindEntries)?.setters ?? [];
	const view = listViewHint(node, nodeMap, kindEntries);
	const listSlots = listSlotHints(node, nodeMap);
	const groupSeats = groupSeatHints(node, nodeMap, kindEntries);
	if (setters.length === 0 && view === undefined) return [];
	const entries: PropertySignature[] = [];
	const elementConfigs = elementConfigsOf(node, nodeMap);
	const storage = storageNodeOf(node);
	for (const setter of setters) {
		const slot = storage.slots.find((candidate) => candidate.propertyName === setter.name);
		const chain = slot === undefined || setter.rest ? undefined : wrapperChainFor(nodeMap, node.kind, slot.name);
		const input = chain !== undefined && hoistedReadNarrowsInput(chain, slot!, nodeMap)
			? unionType([
					genericType('Exclude', verbatimType(setter.input), readonlyType(arrayType(predefinedType('unknown')))),
					genericType('ReturnType', lookupType(qualifiedIdentifier('T', node.typeName), literalType(setter.name)))
				])
			: verbatimType(setter.input);
		const configs = elementConfigs.filter((fact) => fact.slot === setter.name).map((fact) => fact.config);
		const config = configs.length === 0 ? undefined : unionType(configs.map(verbatimType));
		const flags =
			config !== undefined
				? [literalType(setter.optional), literalType(setter.rest), config]
				: setter.rest
					? [literalType(setter.optional), literalType(true)]
					: setter.optional
						? [literalType(true)]
						: [];
		entries.push({ name: propertyName(setter.name), readonly: true, type: genericType('SlotHint', input, ...flags) });
	}
	if (view !== undefined) entries.push({ name: '$listView', readonly: true, type: genericType('ListViewHint', verbatimType(view.element), verbatimType(view.options)) });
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
	if (listSlots.length > 0) {
		entries.push({ name: '$listSlots', readonly: true, type: objectType(listSlots.map((hint) => ({ name: propertyName(hint.slot), readonly: true, type: genericType('ListSlotHint', unionType([qualifiedIdentifier(`T.${hint.kind.typeName}`, 'BuildArgs'), ...(hint.empty ? [tupleType([])] : [])])) }))) });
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

const fieldTypeExpr = (...args: Parameters<typeof fieldType>): string => printTypeExpression(fieldType(...args));

function fieldType(
	field: AssembledNonterminal,
	nodeMap?: NodeMap,
	lookupUnion?: LookupUnion,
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

	const { plain, parts: deduped } = slotTypeParts(field, nodeMap, (comp) => literalType(comp.value), narrowing, kindEntries, prefix);
	const texts = deduped.map(printTypeExpression);
	const alias = texts.length === plain.length && texts.every((text, i) => text === printTypeExpression(plain[i]!)) ? lookupUnion?.(texts) : undefined;
	if (alias) return verbatimType(alias);
	return unionType(deduped);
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


function stringUnion(values: readonly string[]): string {
	return values.length === 0 ? 'never' : values.map((value) => asciiJson(value)).join(' | ');
}

function enumStorageDiscriminantType(
	storageInfo: ReturnType<typeof resolveFieldStorageInfo>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): TypeExpression {
	const members = new Map<string, TypeExpression>();
	const add = (entry: KindEnumEntry): void => void members.set(kindIdRef(entry), kindIdType(entry));
	for (const enumKind of storageInfo.enumKinds) {
		const entry = findKindEntry(kindEntries, enumKind);
		if (entry) add(entry);
		const node = nodeMap.nodes.get(enumKind);
		const nodeStorage = node === undefined ? undefined : storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledEnum)) continue;
		for (const value of nodeStorage.values) {
			const rec = nodeStorage.resolvedByText.get(value);
			const valueEntry =
				rec !== undefined ? findKindEntry(kindEntries, rec.kind) : findKindEntryForLiteral(kindEntries, value);
			if (valueEntry) add(valueEntry);
		}
	}
	for (const text of storageInfo.texts) {
		const entry = findKindEntryForLiteral(kindEntries, text);
		if (entry) add(entry);
	}
	return members.size === 0 ? predefinedType('number') : unionType([...members.values()]);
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
	if (storageInfo.kind === 'bitflag' || storageInfo.kind === 'count') {
		return predefinedType('number');
	}
	if (storageInfo.kind === 'kindEnum') {
		const ids = enumStorageDiscriminantType(storageInfo, nodeMap, kindEntries);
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
		const entry = (comp.resolvedKindId !== undefined ? kindEntries.find((e) => e.id === comp.resolvedKindId) : undefined) ?? findKindEntryForLiteral(kindEntries, comp.value);
		return entry ? kindIdType(entry) : literalType(comp.value);
	};
	return unionType(slotTypeParts(f, nodeMap, literalPart, narrowing, kindEntries, prefix).parts);
}

function fieldInputHintTypeExpr(...args: Parameters<typeof fieldInputHintType>): string | undefined {
	const type = fieldInputHintType(...args);
	return type === undefined ? undefined : printTypeExpression(type);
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
	const storageInfo = resolveFieldStorageInfo(f, nodeMap);
	if (storageInfo.kind === 'boolean') {
		return genericType('BaseBooleanKeyword', stringUnionType(storageInfo.texts));
	}
	if (storageInfo.kind === 'count') {
		return genericType('BaseCountedKeyword', stringUnionType(storageInfo.texts));
	}
	if (storageInfo.kind === 'bitflag') {
		const constName = resolveBitflagConstName(kind, f, nodeMap) ?? 'number';
		if (constName !== 'number') referencedBitflagConsts.add(constName);
		return genericType('Bitflag', typeIdentifier(constName), predefinedType('number'));
	}
	if (storageInfo.kind === 'mixedEnum') {
		const nodeParts = slotTypeParts(f, nodeMap, undefined, narrowing, kindEntries, '', false).parts;
		return unionType([genericType('KindEnum', stringUnionType(storageInfo.texts), enumStorageDiscriminantType(storageInfo, nodeMap, kindEntries)), ...nodeParts]);
	}
	if (storageInfo.kind === 'kindEnum') {
		return genericType('KindEnum', stringUnionType(storageInfo.texts), enumStorageDiscriminantType(storageInfo, nodeMap, kindEntries));
	}
	return undefined;
}

function wrapChildrenListHint(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	lookupUnion: LookupUnion | undefined,
	narrowing: FoldNarrowing | undefined
): string | undefined {
	if (isMultiple(f)) return undefined;
	const kinds = slotKindNames(f);
	if (kinds.length !== 1) return undefined;
	const kind = kinds[0]!;
	const node = nodeMap.nodes.get(kind);
	if (node === undefined || !isWrapChildrenKind(kind, node, nodeMap, kindEntries)) return undefined;
	const target = nodeMap.nodes.get(constructorTargetKind(kind, nodeMap));
	if (target === undefined) return undefined;
	const targetStorage = storageNodeOf(target);
	if (!isSlotBearingCompound(targetStorage)) {
		return undefined;
	}
	const elementSlot = targetStorage.slots.find((slot) => isMultiple(slot)) ?? targetStorage.slots[0];
	if (elementSlot === undefined) return undefined;
	const list = slotListTypeOf(elementSlot, (slot) => fieldTypeExpr(slot, nodeMap, lookupUnion, narrowing, kindEntries), 'readonly');
	return finalSeatOf(elementSlot) === undefined ? list : `${list} | readonly []`;
}

function hoistedItemsHint(
	field: AssembledNonterminal,
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	lookupUnion: LookupUnion | undefined,
	narrowing: FoldNarrowing | undefined
): string | undefined {
	const chain = wrapperChainFor(nodeMap, kind, field.name);
	if (chain === undefined) return undefined;
	const items = hoistedItemsType(chain, field, nodeMap, lookupUnion, kindEntries, narrowing, true);
	if (items !== undefined) return `${items} | ${fieldTypeExpr(chain.slots[chain.slots.length - 1]!, nodeMap, lookupUnion, narrowing, kindEntries)}`;
	const listKind = chain.storage.map((name) => nodeMap.nodes.get(name)).find((node) => node !== undefined && storageNodeOf(node) instanceof AssembledList);
	const loose = fieldLooseHintTypeExpr(field, nodeMap, kindEntries, lookupUnion, narrowing);
	return listKind === undefined ? undefined : `${loose ?? ''}${loose === undefined ? '' : ' | '}${listKind.typeName}`;
}

function hoistedReadItemsType(
	chain: WrapperChain,
	field: AssembledNonterminal,
	nodeMap: NodeMap,
	lookupUnion: LookupUnion | undefined,
	kindEntries: readonly KindEnumEntry[],
	narrowing: FoldNarrowing | undefined,
	prefix = ''
): string | undefined {
	const items = hoistedItemsType(chain, field, nodeMap, lookupUnion, kindEntries, narrowing, false, prefix);
	return items === undefined || isRequired(field) ? items : `${items} | undefined`;
}

function hoistedListType(itemSlot: AssembledNonterminal, element: (slot: AssembledNonterminal) => string, present: boolean): string {
	if (present) return slotListTypeOf(itemSlot, element, 'readonly');
	return finalSeatOf(itemSlot) === undefined ? `readonly (${element(itemSlot)})[]` : `${slotListTypeOf(itemSlot, element, 'readonly')} | readonly []`;
}

function hoistedItemsType(
	chain: WrapperChain,
	field: AssembledNonterminal,
	nodeMap: NodeMap,
	lookupUnion: LookupUnion | undefined,
	kindEntries: readonly KindEnumEntry[],
	narrowing: FoldNarrowing | undefined,
	input: boolean,
	prefix = ''
): string | undefined {
	const held = heldListItems(chain, nodeMap);
	if (held === undefined) return undefined;
	const element = (slot: AssembledNonterminal): string =>
		(input ? fieldInputHintTypeExpr(slot, held.list.kind, nodeMap, kindEntries, narrowing) : undefined) ?? fieldTypeExpr(slot, nodeMap, lookupUnion, narrowing, kindEntries, prefix);
	return hoistedListType(held.itemSlot, element, hoistedListPresent(chain, field, input));
}

function heldListItems(chain: WrapperChain, nodeMap: NodeMap): { readonly list: AssembledNode; readonly itemSlot: AssembledNonterminal } | undefined {
	const last = chain.slots[chain.slots.length - 1];
	if (last === undefined || isMultiple(last) || slotKindNames(last).length !== 1) return undefined;
	const list = nodeMap.nodes.get(slotKindNames(last)[0] ?? '');
	const listStorage = list === undefined ? undefined : storageNodeOf(list);
	const itemSlot = listStorage instanceof AssembledList ? listStorage.slots.find((slot) => isMultiple(slot)) : undefined;
	return itemSlot === undefined ? undefined : { list: list!, itemSlot };
}

function hoistedListPresent(chain: WrapperChain, field: AssembledNonterminal, input: boolean): boolean {
	return (!input || isRequired(field)) && chain.slots.every(isRequired);
}

function hoistedReadNarrowsInput(chain: WrapperChain, field: AssembledNonterminal, nodeMap: NodeMap): boolean {
	if (hoistedListPresent(chain, field, true) || !hoistedListPresent(chain, field, false)) return false;
	const last = chain.slots[chain.slots.length - 1]!;
	const itemSlot = heldListItems(chain, nodeMap)?.itemSlot ?? (isListStorage(last, nodeMap) && !isMultiple(field) ? last : undefined);
	return itemSlot !== undefined && (isNonEmpty(itemSlot) || finalSeatOf(itemSlot) !== undefined);
}

function fieldLooseHintTypeExpr(
	f: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	lookupUnion: LookupUnion | undefined,
	narrowing: FoldNarrowing | undefined
): string | undefined {
	const arms: string[] = [];
	if (f.values.length === 1 && slotKindNames(f).length === 1) {
		const texts = stringConstructibleTexts(slotKindNames(f)[0]!, nodeMap);
		if (texts.length > 0) arms.push(`${fieldTypeExpr(f, nodeMap, undefined, narrowing, kindEntries)} | ${stringUnion(texts)}`);
	}
	const listHint = wrapChildrenListHint(f, nodeMap, kindEntries, lookupUnion, narrowing);
	if (listHint !== undefined) arms.push(listHint);
	return arms.length > 0 ? arms.join(' | ') : undefined;
}

function fieldInputHintMembers(
	slots: readonly AssembledNonterminal[],
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	lookupUnion: LookupUnion | undefined,
	narrowing: FoldNarrowing,
	storageElementOf: (slot: AssembledNonterminal) => string,
	wordUnionOf: (words: ReadonlyMap<string, string>) => string
): PropertySignature[] {
	const block = (name: string, entries: readonly PropertySignature[]): PropertySignature[] => (entries.length === 0 ? [] : [{ name, readonly: true, optional: true, type: objectType(entries) }]);
	const entry = (name: string, type: TypeExpression, optional: boolean): PropertySignature => ({ name: propertyName(name), readonly: true, optional, type });
	const inputHints = slots.flatMap((field) => {
		const chain = wrapperChainFor(nodeMap, kind, field.name);
		if (chain !== undefined) return [entry(field.name, verbatimType(hoistedReadType(chain, field, nodeMap, storageElementOf, true)), !isRequired(field))];
		const hintType = fieldInputHintType(field, kind, nodeMap, kindEntries, narrowing);
		if (!hintType) return [];
		if (isListStorage(field, nodeMap)) {
			const arrType = slotListType(field, (s) => fieldInputHintType(s, kind, nodeMap, kindEntries, narrowing)!, 'readonly');
			return [entry(field.name, arrType, !isRequired(field))];
		}
		return [entry(field.name, hintType, !isRequired(field))];
	});
	const wrapperHints = slots.filter((field) => wrapperChainFor(nodeMap, kind, field.name) !== undefined).map((field) => entry(field.name, verbatimType(storageElementOf(field)), false));
	const looseHints = slots.flatMap((field) => {
		const hintType = hoistedItemsHint(field, kind, nodeMap, kindEntries, lookupUnion, narrowing) ?? fieldLooseHintTypeExpr(field, nodeMap, kindEntries, lookupUnion, narrowing);
		return hintType ? [entry(field.name, verbatimType(hintType), !isRequired(field))] : [];
	});
	const refusedWords = slots.flatMap((field) => {
		const words = wordSiteOf(field, nodeMap, kindEntries);
		return words === undefined ? [] : [entry(field.propertyName, verbatimType(wordUnionOf(words)), false)];
	});
	const shadowedTexts = slots.flatMap((field) => {
		const texts = shadowedSlotTexts(kind, field, nodeMap, kindEntries);
		return texts.length === 0 ? [] : [entry(field.propertyName, verbatimType(wordUnionOf(new Map(texts.map((text) => [text, text])))), false)];
	});
	return [...block('__inputHints__', inputHints), ...block('__wrapperHints__', wrapperHints), ...block('__looseHints__', looseHints), ...block('__refusedWords__', refusedWords), ...block('__shadowedTexts__', shadowedTexts)];
}

function emitNamespaceSugarBlock(
	lines: TypesLines,
	kind: string,
	node: AssembledNode,
	refineInfo: RefineKindInfo | undefined,
	nsKey: string,
	ctx: InnerSideCtx,
	kindEntries: readonly KindEnumEntry[],
	wires: PolymorphWires
): void {
	const { nodeMap } = ctx;
	lines.push(`export namespace ${node.typeName} {`);
	const declaredDefault = refineDefaultOf(nodeMap, kind);
	const fullConfig = widenSlotInputs(omitRegistered(`ConfigFor<${nsKey}>`, storageNodeOf(node)), node, nodeMap, kindEntries);
	if (refineInfo && refineInfo.forms.length > 0) {
		emitRefineFormSubNamespaces(lines, node, refineInfo, nsKey, ctx, kindEntries);
		if (declaredDefault !== undefined) {
			lines.push(`  /** Default form: '${declaredDefault.form.name}' (declared). */`);
			lines.push(`  export type Config = ${omittableWithDefault(fullConfig, declaredDefault.pinnedProperties)};`);
		} else {
			lines.push('  /** No default form: every form field is required. */');
			lines.push(`  export type Config = ${fullConfig};`);
		}
	} else {
		lines.push(`  export type Config = ${fullConfig};`);
	}
	const spelling = spellingTypeOf(storageNodeOf(node), nodeMap, kindEntries);
	if (spelling !== undefined) lines.push(`  export type Options = ${spelling};`);
	const aliasContent = aliasContentTypeExpr(node, nodeMap, kindEntries);
	if (aliasContent !== undefined) lines.push(`  export type Types = SupertypeSurface<${aliasContent}, BoundByKindId>;`);
	const surface = emitsPlainBuiltAlias(kind, node, { nodeMap, kindEntries })
		? builtTypeSurfaceOf(node, nodeMap, kindEntries)
		: undefined;
	if (surface !== undefined) emitNodeSurfaceInterfaces(lines, node, ctx, surface, '  ', groupSeatHints(node, nodeMap, kindEntries).length > 0 ? 'FlatShapesOf' : coOptionalBranchOfNode(node) === undefined ? undefined : 'BranchShapesOf');
	else {
		lines.push(`  export type Bound = BoundFor<${nsKey}>;`);
		lines.push(`  export type Parsed = BoundFor<${nsKey}>;`);
	}
	const looseConfig = omitRegistered(`LooseConfigFor<${nsKey}>`, storageNodeOf(node));
	const widenedLooseConfig = widenSlotInputs(looseConfig, node, nodeMap, kindEntries);
	const looseWidened = widenedLooseConfig === looseConfig ? '' : ` | ${widenedLooseConfig}`;
	const bareInterior = bareInteriorText(kind, node);
	const bareText = bareInterior === undefined ? '' : ' | string';
	const bareShape = kindNumberShape(kind, node);
	const bareSlot = fromBareInput(node, nodeMap) === 'value' ? bareValueSlot(node, nodeMap) : undefined;
	const bareEnvelope = bareSlot === undefined ? undefined : splicedEnvelopeType(bareSlot, nodeMap, kindEntries);
	const looseFull = omitRegistered(`LooseFor<${nsKey}>`, storageNodeOf(node));
	const looseHead =
		declaredDefault === undefined
			? looseFull
			: omittableWithDefault(looseFull, declaredDefault.pinnedProperties);
	const withOptions = (config: string): string => (spelling === undefined ? config : `(${config}) & Options`);
	lines.push(
		`  export type Loose = ${looseHead}${looseWidened}${spelling === undefined ? '' : ' | LooseConfig'}${bareText}${bareShape === undefined ? '' : ` | ${numberInputType(bareShape)}`}${bareEnvelope === undefined ? '' : ` | ${bareEnvelope}`};`
	);
	lines.push(
		`  export type LooseConfig = ${withOptions(declaredDefault === undefined ? widenedLooseConfig : omittableWithDefault(widenedLooseConfig, declaredDefault.pinnedProperties))};`
	);
	if (surface !== undefined) {
		const rows = seatedRowsOf(node, wires, surface) ?? surface;
		lines.push(`  export type BuildArgs = ${rows.buildArgs};`);
		lines.push(`  export type LooseArgs = ${rows.looseArgs};`);
	} else {
		lines.push(`  export type BuildArgs = BuildArgsFor<${nsKey}>;`);
		lines.push(`  export type LooseArgs = LooseArgsFor<${nsKey}>;`);
	}
	lines.push(`  export type Kind = ${kindIdOrNever(kind, nodeMap, kindEntries)};`);
	lines.push(...nonEmptyProofLines(node, nodeMap));
	lines.push('}');
}

function nonEmptyProofLines(node: AssembledNode, nodeMap: NodeMap): string[] {
	const checks = storageNodeOf(node).slots
		.filter((slot) => slot.registeredOption === undefined && needsNonEmptyHoist(slot, nodeMap))
		.flatMap((slot) => {
			const key = asciiJson(slot.propertyName);
			return [`KeyRefusesEmpty<Config, ${key}>`, `KeyRefusesEmpty<LooseConfig, ${key}>`, `SetterRefusesEmpty<Bound, ${asciiJson(slot.propertyName)}>`];
		});
	return checks.length === 0 ? [] : [`  type NonEmptySlots = Proven<[${checks.join(', ')}]>;`];
}

function emitRefineFormSubNamespaces(
	lines: TypesLines,
	node: AssembledNode,
	refineInfo: RefineKindInfo,
	nsKey: string,
	ctx: InnerSideCtx,
	kindEntries: readonly KindEnumEntry[]
): void {
	const { nodeMap } = ctx;
	const parentTypeName = node.typeName;
	for (const form of refineInfo.forms) {
		const formType = refineFormTypeName(parentTypeName, form.name);
		const shortName = formType.slice(parentTypeName.length);
		lines.push(`  export namespace ${shortName} {`);
		const narrowed = form.narrowedFields;
		const base =
			narrowed.length > 0
				? `Omit<ConfigFor<${nsKey}>, ${narrowed.map((n) => asciiJson(storageNodeOf(node).slots.find((slot) => slot.name === n.fieldName)!.propertyName)).join(' | ')}>`
				: `ConfigFor<${nsKey}>`;
		lines.push(`    export type Config = ${omitRegistered(base, storageNodeOf(node))};`);
		const formSpelling = spellingTypeOf(storageNodeOf(node), nodeMap, kindEntries);
		if (formSpelling !== undefined) lines.push(`    export type Options = ${formSpelling};`);
		const surface = refineFormBuiltTypeSurfaceOf(node, form, refineInfo, nodeMap, kindEntries);
		if (surface !== undefined) {
			emitNodeSurfaceInterfaces(lines, node, ctx, surface, '    ');
			lines.push(`    export type BuildArgs = ${surface.buildArgs};`);
			lines.push(`    export type LooseArgs = ${surface.looseArgs};`);
		}
		lines.push('  }');
	}
}
