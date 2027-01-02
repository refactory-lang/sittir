import { referencesOf, usedImports } from './type-references.ts';
import type { TypeParameter, FunctionItem, ModuleImport, TextBlockItem } from './inputs/types.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import { arrayType, genericType, intersectionType, predefinedType, printTypeExpression, literalType, lookupType, qualifiedIdentifier, stringUnionType, tupleType, typeIdentifier, typeofType, unionType, verbatimType, wordsOf } from './type-expression.ts';
import { spelledTriviaBuilders } from './engine.ts';
import { defaultTriviaForm } from '../compiler/model/spelled-trivia.ts';
import { asciiJson } from '../util/generated-source.ts';
import type { AssembledAlias } from '../compiler/model/node-map.ts';
import { findOwnKindEntry } from '@semmetree/model/symbol-table';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import type { AuthoredCompound } from '../compiler/model/node-map.ts';
import type { FullForm } from '@semmetree/model/node-model-members';
import type { NodeMap } from '../compiler/types.ts';
import { isNonEmpty, isBuilderTextLeaf } from '../compiler/model/node-map.ts';
import { bareNumberShape, interiorSlotGuards, numberInputTest, numberInputType, numberTextArgs, looseRefusal, numericInputRefusal } from './interior.ts';
import { bareInteriorText, bareNumberText, leafNumberShape, slotNumberShape, type NumberShape } from '../compiler/model/interior.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import { kindDiscriminantExpr } from './kind-discriminant.ts';
import { collectKindEntries, hasCatalogEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import type { AssembledNode, AssembledNonterminal } from '../compiler/model/node-map.ts';

type BranchLikeForFrom = AuthoredCompound | AssembledAlias<AuthoredCompound>;
type FormChildForFrom = AuthoredCompound;
type SlottedForFrom = BranchLikeForFrom | AssembledList | AssembledAlias<AssembledList>;

const isListForFrom = (node: SlottedForFrom): node is AssembledList | AssembledAlias<AssembledList> => storageNodeOf(node) instanceof AssembledList;

import { wrapperChainOfSlot } from '../compiler/model/wrapper-chain.ts';
import { arityOf, type BuilderStamp, emptyOverloads, declaredOverload, functionText, signatureInput, type Parameter, refuseUndeclared, refusingParam, seatFunction, type FunctionDeclaration, type Signature, isRequired, isMultiple, needsNonEmptyHoist, fromEmitsChildrenCoercer, emptyDefaultOf, canonicalSeparatedListField, resolvesLooseInput, looseElementType, forwardedOptionsTarget, leadingOptionsOf, type LeadingOptions, coercerShadow, shadowedWordsAt, typeText, LIST_ROW_TYPES } from './shared.ts';
import { soleSlotFacts, type SoleSlotFacts } from '../compiler/model/shared.ts';
import { fromBareInput, transparentWrapperContentSlot } from '../compiler/model/shared.ts';
import { registeredSlots } from '../compiler/model/shared.ts';
import { classifyFactoryShape, resolveSingleFieldFactorySlot, bareTextSlot, classifyFromEmission } from '../compiler/model/shared.ts';
import { admitStatement, heldArgumentsType, heldNodeCast, childElementType, foldBuiltType, foldItemsBuiltType, foldSlotsOf, separatedListSurface, spellingTypeOf, listOptionKeys, nameWordTypesOf, reservedWordTypeOf, spellingKeysOf, storedSlotType } from './factories.ts';
import { hoistedListKind, holdsOwnKind, nestsInArray } from '../compiler/model/held-lists.ts';
import { listSpreadTarget } from '../compiler/model/factories.ts';
import { configKeysOf, emittedElementsSeats } from '../compiler/model/sub-factories.ts';
import { defaultFormOf, pinnedPropertiesOf } from '../compiler/model/refine-forms.ts';
import { AbstractAssembledCompound, AssembledList, AssembledPattern, AssembledEnum, AssembledKeyword, AssembledPunctuation, storageNodeOf } from '../compiler/model/node-map.ts';
import type { CodegenEmitter } from './emitter.ts';
import type { InnerSideCtx } from '../compiler/model/trivia.ts';
import { slotKindNames } from '../compiler/model/slot-kinds.ts';
import { keywordPresenceKind } from '../compiler/model/field-storage.ts';
import { siblingLeads } from '../compiler/model/spelled-trivia.ts';
import type { TriviaSibling } from '../compiler/model/spelled-trivia.ts';
import { directSlotOf, slotResolverKinds } from '../compiler/model/from.ts';
import { namePartsAt, nameTextOf, namesHeldLeft, type NameParts, type NameText } from '../compiler/model/name-text.ts';
import { SlotFunctions, storedSlotOf, type Words } from './slot-functions.ts';
import { quoteKey } from '../util/identifier-shape.ts';
import type { CoerceEmitInput } from './inputs/coerce.ts';

export interface EmitFromConfig extends InnerSideCtx {
	grammar: string;
	generatedIdTables: GeneratedIdTables;
}

const givenTwice = (owner: string, name: string, own: string, held: string): string =>
	`if (${own} !== undefined && ${held} !== undefined) throw new TypeError(${asciiJson(`${owner}: ${name} given twice, in the options and in the config`)});`;

const ownOr = (at: number, held: string): string => `_own${at} === undefined ? ${held} : _own${at}`;

const heldOption = (name: string): string => (quoteKey(name) === name ? `options?.${name}` : `options?.[${asciiJson(name)}]`);

function mergedOptions(owner: string, keys: readonly string[], indent: string): string[] {
	const given = keys.map((_, at) => `_own${at} !== undefined`).join(' || ');
	return [
		...keys.map((name, at) => `${indent}${givenTwice(owner, name, `_own${at}`, heldOption(name))}`),
		`${indent}if (${given}) options = { ${keys.map((name, at) => `${quoteKey(name)}: ${ownOr(at, heldOption(name))}`).join(', ')} } as typeof options;`
	];
}

function ownOptionReads(owner: string, keys: readonly string[]): string[] {
	if (keys.length === 0) return [];
	return ['  const _config: unknown = input;', '  if (_isConfig(_config)) {', `    const { ${keys.map((name, at) => `${quoteKey(name)}: _own${at}`).join(', ')} } = _config;`, ...mergedOptions(owner, keys, '    '), '  }'];
}

const configReads = (config: string, own: string, key: string, value: string, options: readonly string[]): readonly [reads: string, wraps: string] => [
	`const { $type: _tag = ${own}, ${quoteKey(key)}: ${value}, ${options.map((name, at) => `${quoteKey(name)}: _own${at}`).join(', ')}, ..._strays } = ${config};`,
	`_tag === ${own} && (${asciiJson(key)} in ${config} || Object.keys(_strays).length === 0)`
];

function wrapperConfigReads(owner: string, key: string, keys: readonly string[], own: string): string[] {
	const [reads, wraps] = configReads('_config', own, key, '_value', keys);
	return ['  let _content: unknown;', '  let _wraps = false;', '  const _config: unknown = input;', '  if (_isConfig(_config)) {', `    ${reads}`, `    if (${wraps}) {`, '      _content = _value;', '      _wraps = true;', ...mergedOptions(owner, keys, '      '), `    } else if (_config.$type === ${own}) _refuseUndeclaredKey(_strays, ${asciiJson(key)}, ${own});`, '  }'];
}

function emptyOptionalListTest(value: string): string {
	return `Array.isArray(${value}) && ${value}.length === 0 && !isNodeValue(${value})`;
}

const ARGS_HELPER = [
	"/** A function's parameters, including the readonly-rest signatures",
	' *  `Parameters` cannot reflect. */',
	'type _Args<F> = F extends (...args: infer P) => unknown',
	'  ? P',
	'  : F extends (...args: readonly (infer E)[]) => unknown',
	'    ? E[]',
	'    : never;'
].join('\n');

const TYPES_IMPORT_ALWAYS = 'AnyUntypedNode';
const TYPES_IMPORT_OPTIONAL = ['Admit', 'BareArray', 'BareNodesAt', 'LooseValue', ...LIST_ROW_TYPES, 'RefusedWordsAt', 'ShadowedTextsAt', 'NonEmptyArray', 'NumberBeside', 'NumericInput', 'PlainBuilders', 'RefuseUndeclared', 'RefusingArgument', 'RefusingInput', 'WidenSlots', 'SiblingLeadRefusal', 'ShadowsTexts', 'StartingWith', 'CoercedSpelling', 'WithSpelling', 'SupertypeSurface', 'FoldItems', 'FoldGiven', 'FoldBuilt', 'NameTextHeld', 'NamesBuilt', 'NamesInParts', 'LeafLiteral', 'NamesFromText', 'NamedWords', 'NameWordsAt', 'NoMoreNames', 'RefuseNames', 'SeveralNames', 'SpreadNames'] as const;

export function importsOf(source: string, typeOnly: boolean, names: readonly [string, ...string[]]): ModuleImport {
	const [first, ...rest] = names;
	return { kind: 'import', source, typeOnly, specifiers: [{ name: first }, ...rest.map((name) => ({ name }))] };
}

const IMPORT_CANDIDATES: readonly ModuleImport[] = [
	{ kind: 'namespaceImport', source: './raw.js', name: 'F', typeOnly: false },
	importsOf('@semmetree/common/utils', false, ['numberText', 'spelledInterior']),
	{ kind: 'namespaceImport', source: '../types-internal.js', name: 'T', typeOnly: true },
	importsOf('../kinds.js', false, ['TSKindId']),
	importsOf('@semmetree/common/utils', false, ['Delimiter']),
	importsOf('@semmetree/types', true, [TYPES_IMPORT_ALWAYS, ...TYPES_IMPORT_OPTIONAL]),
	importsOf('@semmetree/common/utils', false, [
		'configArguments',
		'configFieldOr',
		'currentHandle',
		'describeValue',
		'isItemConfig',
		'isNodeOfKind',
		'isNodeValue',
		'isWrapperConfig',
		'listStorage',
		'nameOfParts',
		'numberRefusal',
		'restItems',
		'taggedContent',
		'withOptions'
	])
];

type CoercerOptionsForm = 'leading' | 'trailing';

function coercerOptionsForm(kind: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): CoercerOptionsForm | undefined {
	const node = nodeMap.nodes.get(kind);
	const nodeStorage = storageNodeOf(node);
	if (node === undefined || nodeStorage === undefined || !('slots' in nodeStorage)) return undefined;
	if (leadingOptionsOf(node, nodeMap) !== undefined) return 'leading';
	if (spellingTypeOf(nodeStorage, nodeMap, kindEntries) !== undefined || forwardedOptionsTarget(node, nodeMap) !== undefined) return 'trailing';
	if (registeredSlots(nodeStorage).length === 0) return undefined;
	throw emitShapeFailure({
		code: 'options-form-missing',
		ownerKind: kind,
		message: `'${kind}' has registered options but its coercer declares no options parameter (no leading, spelled or forwarded form)`
	});
}

type CoercerBlock = string | FunctionItem;

function functionItem(writer: string, { name, overloads, implementation, body }: FunctionDeclaration): FunctionItem {
	return { kind: 'function', name, writer, overloads: overloads.map(signatureInput), implementation: signatureInput(implementation), body };
}

type CoercerCtx = InnerSideCtx & { readonly kindEntries: readonly KindEnumEntry[]; readonly counted: Map<string, BuilderStamp> };

function countingCoercer(ctx: CoercerCtx, declaration: FunctionDeclaration, kind: string): FunctionDeclaration {
	const takes = arityOf([declaration.implementation]);
	if (takes !== undefined) countCoercer(ctx, declaration.name, kind, takes);
	return declaration;
}

function countCoercer(ctx: CoercerCtx, name: string, kind: string, takes: number): void {
	ctx.counted.set(name, { builds: kindDiscriminantExpr(kind, ctx.nodeMap, ctx.kindEntries), takes });
}

export namespace from {
	export function leaf(
		output: CoercerBlock[],
		node: AssembledNode,
		ctx: CoercerCtx,
		kindEntries: readonly KindEnumEntry[]
	): void {
		if (!node.rawFactoryName || !node.fromFunctionName) return;
		const form = leafFromForm(node);
		if (form === 'string') output.push(emitStringLikeFrom(node, leafNumberShape(node), ctx, kindEntries), ...[emitNamesFrom(node, ctx) ?? []].flat());
		else if (form === 'keyword') output.push(emitKeywordFrom(node, ctx));
	}

	export function branch(
		output: CoercerBlock[],
		node: BranchLikeForFrom,
		ctx: CoercerCtx,
		functions: SlotFunctions,
		kindEntries: readonly KindEnumEntry[]
	): void {
		output.push(...emitBranchFrom(node, ctx, functions, kindEntries));
	}

	export function separatedList(
		output: CoercerBlock[],
		node: AssembledList | AssembledAlias<AssembledList>,
		ctx: CoercerCtx,
		functions: SlotFunctions,
		kindEntries: readonly KindEnumEntry[]
	): void {
		output.push(...emitSeparatedListFrom(node, kindEntries, ctx, functions));
	}
}

interface BranchLikeNode {
	readonly kind: string;
	readonly typeName: string;
	readonly fromInputTypeName: string;
	readonly rawFactoryName?: string;
	readonly fromFunctionName?: string;
}

function buildBranchSignatureParts(
	node: BranchLikeNode,
	_factory: string,
	opt: string
): { inputType: string; inputOptional: boolean } {
	const inputType = printTypeExpression(looseType(node.typeName));
	const inputOptional = opt === '?';
	return { inputType, inputOptional };
}

const looseType = (typeName: string, name: 'Loose' | 'LooseArgs' = 'Loose'): TypeExpression => qualifiedIdentifier(`T.${typeName}`, name);

const factoryReturnType = (factory: string): TypeExpression => genericType('ReturnType', typeofType(factory));

function factoryReturnTypeExpr(factory: string): string {
	return printTypeExpression(factoryReturnType(factory));
}

function returnOwnNode(node: { readonly kind: string }, returnType: string, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap): string {
	const given = `return input as unknown as ${returnType};`;
	return hasCatalogEntry(kindEntries, node.kind) ? `{ currentHandle()?.admitOwn?.(${kindDiscriminantCheck(node.kind, kindEntries, nodeMap)}, input); ${given} }` : given;
}

function emitBranchUntypedNodePassthrough(
	lines: string[],
	inputOptional: boolean,
	typeName: string,
	own: string,
	bare: false | 'text' | NumberShape = false
): void {
	const configType = `T.${typeName}.LooseConfig${bare ? ' | string' : ''}${typeof bare === 'object' ? ` | ${numberInputType(bare)}` : ''}${inputOptional ? ' | undefined' : ''}`;
	lines.push(`  if (!_isLooseConfig<${configType}>(input)) ${own}`);
}

function spelledOptionSlots(
	node: FormChildForFrom | AssembledAlias<FormChildForFrom>,
	fullForm: FullForm
): readonly (readonly ['open' | 'close', AssembledNonterminal])[] {
	return (['open', 'close'] as const).flatMap((side) => {
		const field = fullForm[side].slot;
		if (field === undefined) return [];
		const slot = storageNodeOf(node).slots.find((candidate) => candidate.fieldName === field);
		if (slot?.registeredOption === undefined) {
			throw emitShapeFailure({
				code: 'full-form-slot-not-option',
				ownerKind: node.kind,
				slotName: field,
				message: `'${node.kind}' spells its full form in '${field}', which is not a registered option`
			});
		}
		if (fullForm[side].decided !== true) {
			throw emitShapeFailure({
				code: 'spelled-affix-undecided',
				ownerKind: node.kind,
				slotName: field,
				message: `'${node.kind}' spells '${field}' as ${printTypeExpression(stringUnionType(fullForm[side].texts))}, and its text cannot always tell which: one spelling ${side === 'open' ? 'begins' : 'ends'} another, or the content can ${side === 'open' ? 'begin' : 'end'} with one`
			});
		}
		return [[side, slot] as const];
	});
}


function spelledReturnType(
	returnType: TypeExpression,
	fullForm: FullForm,
	spelled: readonly (readonly ['open' | 'close', AssembledNonterminal])[],
	options: TypeExpression
): TypeExpression {
	return spelled.reduce((type, [side, slot]) => {
		const key = literalType(slot.propertyName);
		const side_ = side === 'close' ? [literalType(side)] : [];
		const spelling = genericType('CoercedSpelling', typeIdentifier('I'), options, key, stringUnionType(fullForm[side].texts), literalType(slot.optionDefaultArm!), ...side_);
		return genericType('WithSpelling', type, key, spelling);
	}, returnType);
}

function siblingLeadRefusalType(fullForm: FullForm, siblings: readonly TriviaSibling[]): TypeExpression | undefined {
	const textless = siblings.findIndex((sibling) => sibling.texts === undefined);
	const typed = textless === -1 ? siblings : siblings.slice(0, textless);
	const leads = typed.flatMap((sibling) =>
		(sibling.texts ?? []).map(({ text, unless }) => tupleType([literalType(text), literalType(sibling.builder), ...(unless === undefined ? [] : [stringUnionType(unless)])]))
	);
	if (leads.length === 0) return undefined;
	const [open] = fullForm.open.texts;
	const [close] = fullForm.close.texts;
	return genericType('SiblingLeadRefusal', typeIdentifier('I'), literalType(open!), literalType(close!), tupleType(leads));
}

function hoistedSlotDefault(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | null {
	return wrapperChainOfSlot(nodeMap, slot) === undefined ? emptyDefaultOf(slot, nodeMap, kindEntries, 'F.') : null;
}

function hoistedListAt(owner: FormChildForFrom | AssembledAlias<FormChildForFrom>, slot: AssembledNonterminal, nodeMap: NodeMap): ReturnType<typeof hoistedListKind> {
	return wrapperChainOfSlot(nodeMap, slot) === undefined ? undefined : hoistedListKind(owner, slot, nodeMap);
}

function namePartsType({ mark, alone }: NameText, longer: boolean): TypeExpression | undefined {
	const least = alone === 'the name' ? 1 : 2;
	return least === 1 && longer ? undefined : genericType('NamesInParts', literalType(mark), literalType(least), longer ? predefinedType('number') : literalType(2));
}

const nameSlotsType = ({ qualifier, name, alone }: NameText, id: string): string => `${asciiJson(qualifier.propertyName)}, ${asciiJson(name.propertyName)}, ${id}, T.FoldFacts${alone === 'the name' ? ', true' : ''}`;

function nameTextReads(node: AssembledNode, text: NameText, nodeMap: NodeMap): string[] {
	const { name, qualifier, mark, markSlot, alone } = text;
	const given = asciiJson(mark);
	const left = namesHeldLeft(text, node, nodeMap).reduceRight((otherwise, held) => `_left.includes(${asciiJson(held.mark)}) ? ${held.node.fromFunctionName!}(_left) : ${otherwise}`, '_left');
	const parts = [
		`${quoteKey(qualifier.propertyName)}: ${alone === 'behind the mark' ? `_at === 0 ? undefined : ${left}` : left}`,
		...(markSlot === undefined ? [] : [`${quoteKey(markSlot.propertyName)}: ${given}`]),
		`${quoteKey(name.propertyName)}: input.slice(_at + ${mark.length})`
	];
	const read = [`const _left = input.slice(0, _at);`, `input = { ${parts.join(', ')} } as never;`];
	return [
		"  if (typeof input === 'string') {",
		`    const _at = input.lastIndexOf(${given});`,
		...(alone === 'the name'
			? ['    if (_at !== -1) {', ...read.map((line) => `      ${line}`), '    }']
			: [`    if (_at === -1) return _refuse(input, ${asciiJson(node.typeName)}, ${asciiJson(`a name with '${mark}' in it`)});`, ...read.map((line) => `    ${line}`)]),
		'  }'
	];
}

function givenWhereOnlyTheListStands(value: string, listed: ReturnType<typeof hoistedListKind>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	if (listed === undefined || listed.forms?.length !== 0 || listed.wrappers.length !== 1) return value;
	const { wrappers, holder, kind } = listed;
	const [own, list] = [wrappers[0]!, kind].map((node) => kindDiscriminantCheck(node.kind, kindEntries, nodeMap));
	return `taggedContent(${value}, ${asciiJson(holder.propertyName)}, ${own}, ${list})`;
}

function emitBranchFrom(
	node: FormChildForFrom | AssembledAlias<FormChildForFrom>,
	ctx: CoercerCtx,
	functions: SlotFunctions,
	kindEntries: readonly KindEnumEntry[]
): CoercerBlock[] {
	const { nodeMap } = ctx;
	const nodeStorage = storageNodeOf(node);
	if (fromEmitsChildrenCoercer(node, nodeMap)) {
		return [emitChildrenFrom(
			{
				kind: node.kind,
				typeName: node.typeName,
				rawFactoryName: node.rawFactoryName,
				fromFunctionName: node.fromFunctionName,
				slots: nodeStorage.slots,
				childSlotFacts: soleSlotFacts(node, nodeMap),
				leadingOptions: leadingOptionsOf(node, nodeMap)
			},
			kindEntries,
			ctx,
			functions
		)];
	}

	const fn = node.fromFunctionName!;
	const factory = `F.${node.rawFactoryName!}`;
	const slots = nodeStorage.configSlots;
	const spellingType = spellingTypeOf(nodeStorage, nodeMap, kindEntries);
	const forwardedTarget = spellingType === undefined ? forwardedOptionsTarget(node, nodeMap) : undefined;
	const optionsOf = (typeName: string): Parameter => ({ label: 'options', optional: true, type: qualifiedIdentifier(`T.${typeName}`, 'Options') });
	const optionsParams: readonly Parameter[] =
		spellingType !== undefined
			? [optionsOf(node.typeName)]
			: forwardedTarget === undefined
				? []
				: [{ label: 'options', rest: true, type: [optionsOf(forwardedTarget.typeName)] }];
	const optionsArg = spellingType !== undefined ? ', options' : '';
	// Loose optionality mirrors the strict surface's own derivation
	// (`argumentOptional`, node-map.ts): a required field only blocks the
	// no-argument call when it has no default-empty construction of its own
	// (a blocking `repeat1`, or a target that itself requires an argument).
	const opt = nodeStorage.argumentOptional(nodeMap) ? '?' : '';
	const typeName = node.typeName;
	const returnType = factoryReturnTypeExpr(factory);
	const soleField = soleInputSlot(node, nodeMap);
	const canDirectFactoryCall = soleField !== undefined;
	const directSlot = directSlotOf(node, nodeMap);
	const nameText = nameTextOf(node, nodeMap);
	const { inputType, inputOptional } = buildBranchSignatureParts(node, factory, opt);
	const fullForm = canDirectFactoryCall ? nodeStorage.fullForm : undefined;
	const spelled = fullForm === undefined ? [] : spelledOptionSlots(node, fullForm);
	const siblings = fullForm === undefined ? [] : siblingLeads(nodeMap, node);
	const refusal = fullForm === undefined ? undefined : siblingLeadRefusalType(fullForm, siblings);
	if (spelled.length > 0 && refusal !== undefined) {
		throw emitShapeFailure({
			code: 'spelled-delimiter-with-sibling-leads',
			ownerKind: node.kind,
			message: `'${node.kind}' has both a spelled delimiter and sibling leads; no typed form covers both`
		});
	}
	const widest = factoryReturnType(factory);
	const spelledTypeWith = (options: TypeExpression): TypeExpression | undefined =>
		fullForm === undefined || spelled.length === 0 ? undefined : spelledReturnType(widest, fullForm, spelled, options);
	const supplied = typeIdentifier('O');
	const spelledType = spelledTypeWith(supplied);
	const bareShape = bareNumberShape(node, nodeMap);
	const numericRefusal = numericInputRefusal(node, bareShape);
	const loose = looseRefusal(nodeMap);
	const given = typeIdentifier('I');
	const refused = (...parts: readonly (TypeExpression | undefined)[]): TypeExpression => {
		const [first, ...rest] = parts.filter((part) => part !== undefined);
		return first === undefined ? given : intersectionType(given, first, ...rest);
	};
	const inputGeneric: TypeParameter = { name: 'I', const: true, constraint: looseType(node.typeName) };
	const optionsGeneric = (name: string, fallback: TypeExpression): TypeParameter => ({ name, const: true, constraint: unionType([qualifiedIdentifier(`T.${typeName}`, 'Options'), predefinedType('undefined')]), default: fallback });
	const suppliedGeneric = optionsGeneric('O', unionType([qualifiedIdentifier(`T.${typeName}`, 'Options'), predefinedType('undefined')]));
	const inputParam = (type: TypeExpression): Parameter => ({ label: 'input', ...(opt === '?' ? { optional: true } : {}), type });
	const signature: Signature =
		spelledType !== undefined
			? { typeParams: [inputGeneric, suppliedGeneric], params: [inputParam(refused(numericRefusal)), { label: 'options', optional: true, type: supplied }], returnType: spelledType }
			: refusal !== undefined
				? { typeParams: [inputGeneric], params: [inputParam(refused(refusal, numericRefusal)), ...optionsParams], returnType: widest }
				: { typeParams: [], params: [inputParam(looseType(node.typeName)), ...optionsParams], returnType: widest };
	const foldBuilt = spelledType === undefined ? foldBuiltType(node, canDirectFactoryCall ? { shape: 'value', param: 'I' } : { shape: 'config', param: nameText === undefined ? 'I' : `NameTextHeld<I, ${asciiJson(nameText.mark)}, ${nameSlotsType(nameText, kindDiscriminantExpr(node.kind, nodeMap, kindEntries))}>`, direct: directSlot }, nodeMap, kindEntries) : undefined;
	const spreadTarget = canDirectFactoryCall ? listSpreadTarget(node, nodeMap, kindEntries) : null;
	const bound = printTypeExpression(qualifiedIdentifier(`T.${typeName}`, 'Bound'));
	const asBound = foldBuilt === undefined || spreadTarget === null ? '' : ` as unknown as ${bound}`;
	const spreadShadow = spreadTarget === null ? undefined : coercerShadow(nodeMap.nodes.get(spreadTarget)!, nodeMap, kindEntries, false);
	const nameParts = nameText === undefined ? undefined : namePartsType(nameText, namesHeldLeft(nameText, node, nodeMap).length > 0);
	const withNameParts = (shadow: TypeExpression | undefined): TypeExpression | undefined =>
		nameParts === undefined ? shadow : shadow === undefined ? nameParts : unionType([shadow, nameParts]);
	const shadowed = withNameParts(coercerShadow(node, nodeMap, kindEntries, true));
	const shadowOnly = withNameParts(coercerShadow(node, nodeMap, kindEntries, false));
	const declaredInput = shadowOnly === undefined ? looseType(node.typeName) : unionType([looseType(node.typeName), shadowOnly]);
	const undeclared = refuseUndeclared('I', declaredInput, loose);
	const inputParams = (input: TypeExpression, options: readonly Parameter[]): readonly Parameter[] =>
		opt === '?'
			? [{ label: 'input', rest: true, type: [{ label: 'input', optional: true, type: input }, ...options], refusal: undeclared }]
			: [{ label: 'input', type: input, refusal: undeclared }, ...options];
	const spelledInput = refused(numericRefusal);
	const spelledOverload = (generic: TypeParameter, options: Parameter, required: boolean, returnType: TypeExpression): Signature => ({
		typeParams: [inputGeneric, generic],
		params:
			opt === '?' && required
				? [{ label: 'input', rest: true, type: [{ label: 'input', type: unionType([spelledInput, predefinedType('undefined')]) }, options], refusal: undeclared }]
				: inputParams(spelledInput, [options]),
		returnType
	});
	const omittedType = spelledTypeWith(predefinedType('undefined'));
	const possiblyOmittedType = spelledTypeWith(unionType([supplied, predefinedType('undefined')]));
	const publicOverloads: readonly Signature[] =
		spelledType !== undefined && omittedType !== undefined && possiblyOmittedType !== undefined
			? [
					spelledOverload(suppliedGeneric, { label: 'options', type: supplied }, true, spelledType),
					spelledOverload(optionsGeneric('_O', predefinedType('undefined')), { label: 'options', optional: true, type: predefinedType('undefined') }, false, omittedType),
					spelledOverload(suppliedGeneric, { label: 'options', optional: true, type: supplied }, false, possiblyOmittedType)
				]
			: [{ typeParams: [inputGeneric], params: inputParams(refused(refusal, numericRefusal), optionsParams), returnType: foldBuilt === undefined ? widest : verbatimType(foldBuilt) }];
	const config = foldBuilt === undefined && spelledType === undefined && refusal === undefined && numericRefusal === undefined && optionsParams.length === 0 ? refusingParam('input', looseType(node.typeName), { optional: opt === '?', loose, ...(shadowed === undefined ? {} : { words: shadowed }) }) : undefined;
	const declareWith = (leading: readonly Signature[], implementation: Signature, body: readonly string[]): CoercerBlock => {
		const declaration = countingCoercer(ctx, { name: fn, overloads: [...leading, ...publicOverloads], implementation, body }, node.kind);
		return foldBuilt === undefined
			? functionItem('branch', declaration)
			: functionText({ ...declaration, implementation: { ...implementation, returnType: qualifiedIdentifier(`T.${typeName}`, 'Bound') } });
	};
	let declare = (body: readonly string[]): CoercerBlock =>
		config === undefined
			? declareWith(emptyOverloads(ctx, node.kind), signature, body)
			: functionItem('branch', countingCoercer(ctx, seatFunction(ctx, node.kind, fn, [config], { params: [{ label: 'input', optional: opt === '?', type: looseType(node.typeName) }], returnType: widest, body }), node.kind));
	if (spreadTarget !== null) {
		if (spelledType !== undefined || refusal !== undefined) {
			throw emitShapeFailure({
				code: 'list-spread-with-spelled-input',
				ownerKind: node.kind,
				message: `'${node.kind}' forwards a list spread but its loose input is spelled or refuses sibling leads; no typed form covers both`
			});
		}
		const spreadNode = nodeMap.nodes.get(spreadTarget)!;
		const row = refusingParam('input', heldArgumentsType(nodeStorage.soleSlot!, spreadNode, 'LooseArgs', nodeMap, kindEntries), { rest: true, loose, ...(spreadShadow === undefined ? {} : { words: spreadShadow }) });
		const oneItem =
			fromBareInput(spreadNode, nodeMap) === null
				? ` || isItemConfig(args[0], ${[node.kind, spreadTarget].map((kind) => kindDiscriminantCheck(kind, kindEntries, nodeMap)).join(', ')})`
				: '';
		const prelude = [
			`  if (args.length > 1${oneItem}) return ${factory}(${spreadNode.fromFunctionName!}(...(args as Parameters<typeof ${spreadNode.fromFunctionName!}>))${heldNodeCast(nodeStorage.soleSlot!, spreadNode, nodeMap, kindEntries)})${asBound};`,
			`  const input = args[0] as ${inputType}${inputOptional ? ' | undefined' : ''};`
		];
		const spreadBuilt = foldItemsBuiltType(node, spreadNode, true, nodeMap, kindEntries);
		const spreadReturn = spreadBuilt === undefined ? widest : verbatimType(spreadBuilt);
		const spreadParams: readonly Parameter[] = [{ label: 'args', rest: true, type: arrayType(predefinedType('unknown')) }];
		declare =
			config === undefined
				? (body) => declareWith([...emptyOverloads(ctx, node.kind), ...declaredOverload(row, spreadReturn)], { typeParams: [], params: spreadParams, returnType: widest }, [...prelude, ...body])
				: (body) =>
						functionItem('branch', seatFunction(ctx, node.kind, fn, [row, config], {
							params: spreadParams,
							returnType: widest,
							body: [...prelude, ...body]
						}));
	}
	const body: string[] = nameText === undefined ? [] : nameTextReads(node, nameText, nodeMap);
	const ownKeys = spellingKeysOf(nodeStorage);
	const own = kindDiscriminantCheck(node.kind, kindEntries, nodeMap);
	const readsOwnKeys = canDirectFactoryCall && spellingType !== undefined && ownKeys.length > 0;
	if (readsOwnKeys) body.push(...wrapperConfigReads(node.kind, soleField.propertyName, ownKeys, own));
	else if (spellingType !== undefined) body.push(...ownOptionReads(node.kind, ownKeys));
	const bareContent = canDirectFactoryCall ? undefined : bareTextSlot(node);
	const bareInterior = canDirectFactoryCall || slots.length === 0 ? undefined : bareInteriorText(node.kind, node);
	const cfg = bareContent === undefined && bareInterior === undefined && directSlot === undefined ? 'input' : '_cfg';
	if (slots.length > 0) {
		if (canDirectFactoryCall) {
			const interiorSole = interiorSlotGuards(node.kind, node).some((guard) => guard.slot === soleField.name);
			const { leafKinds, branchKinds } = slotResolverKinds(soleField, nodeMap);
			const holdsNoNode = interiorSole || (branchKinds.length === 0 && leafKinds.length > 0 && leafKinds.every((kind) => isBuilderTextLeaf(nodeMap.nodes.get(kind)!)));
			const isNodeTest = holdsNoNode ? 'isNodeValue(input)' : `isNodeOfKind(input, ${kindDiscriminantCheck(node.kind, kindEntries, nodeMap)})`;
			if (!holdsOwnKind(node, nodeMap)) {
				const builtTest = `${inputOptional ? 'input !== undefined && ' : ''}${isNodeTest}`;
				if (optionsParams.length > 0 && !(spellingType !== undefined && interiorSole)) {
					const givenOptions = forwardedTarget !== undefined ? 'options[0] !== undefined' : 'options !== undefined';
					body.push(
						`  if (${builtTest} && ${givenOptions}) throw new TypeError('${typeName}: a built node carries its own options; pass them when the node is built');`
					);
				}
				const given = typeText(spelledType ?? widest);
				body.push(`  if (${builtTest}) ${holdsNoNode ? returnOwnNode(node, given, kindEntries, nodeMap) : `return input${asBound === '' ? ` as unknown as ${given}` : asBound};`}`);
			}
		} else if (directSlot !== undefined) {
			const configType = `T.${typeName}.LooseConfig${inputOptional ? ' | undefined' : ''}`;
			body.push(
				`  let _cfg = input as ${configType};`,
				`  if (${inputOptional ? 'input !== undefined && ' : ''}!_isConfig(input)) {`,
				`    if (isNodeOfKind(input, ${own})) return input as unknown as ${returnType};`,
				`    _cfg = { ${quoteKey(directSlot.propertyName)}: input } as ${configType};`,
				'  }'
			);
		} else {
			const bareKind =
				bareInterior !== undefined
					? (bareInterior.number ?? 'text')
					: bareContent === undefined
						? false
						: (slotNumberShape(bareContent) ?? 'text');
			emitBranchUntypedNodePassthrough(body, inputOptional, typeName, returnOwnNode(node, returnType, kindEntries, nodeMap), bareKind);
		}
		if (bareInterior !== undefined) {
			const shape = bareNumberText(node);
			const text = shape === undefined ? 'input' : `numberText(${numberTextArgs(shape)}, input)`;
			body.push(
				`  if (typeof input === 'string'${shape === undefined ? '' : ` || ${numberInputTest('input')}`}) return ${functions.lexed(node.kind)}(${text}${optionsArg}) ?? _refuse(input, ${asciiJson(typeName)}, 'the text of its kind');`,
				`  const _cfg = input as T.${typeName}.LooseConfig;`
			);
		}
		if (bareContent !== undefined) {
			const bareShape = slotNumberShape(bareContent);
			body.push(
				`  const _cfg = (typeof input === 'string'${bareShape === undefined ? '' : ` || ${numberInputTest('input')}`} ? { ${bareContent.propertyName}: input } : input) as T.${typeName}.LooseConfig;`
			);
		}
		if (!canDirectFactoryCall) body.push(...admitStatement(node.kind, nodeMap, kindEntries, `[${cfg}]`, 'config'));
		if (canDirectFactoryCall) {
			const soleGuard = interiorSlotGuards(node.kind, node).find((guard) => guard.slot === soleField.name);
			if (fullForm !== undefined && spelled.length > 0) body.push(`  const _spelled = typeof input === 'string' ? ${functions.spelling(node.kind, fullForm.open.texts, fullForm.close.texts)}.exec(input)?.groups : undefined;`);
			const bare =
				fullForm === undefined
					? 'input'
					: spelled.length > 0
						? `(_spelled === undefined ? input : _spelled.interior${isRequired(soleField) ? '' : ' || undefined'})`
						: `(typeof input === 'string' ? spelledInterior(input, ${asciiJson(fullForm.open.texts[0])}, ${asciiJson(fullForm.close.texts[0])}${soleGuard === undefined ? '' : `, F.${soleGuard.constName}`}) : input)`;
			const callOptions =
				spelled.length === 0
					? optionsArg
					: `, _spelled === undefined ? options : { ...options, ${spelled.map(([side, slot]) => `${slot.propertyName}: options?.${slot.propertyName} ?? _spelled.${side}`).join(', ')} } as typeof options`;
			const wrapperGuard = readsOwnKeys ? '_wraps' : `isWrapperConfig(input, ${asciiJson(soleField.propertyName)}, ${own})`;
			body.push(...admitStatement(node.kind, nodeMap, kindEntries, '[input]', 'wrapper').map((line) => `  if (currentHandle()?.admit !== undefined && ${wrapperGuard}) ${line.trimStart()}`));
			const inputExpr = readsOwnKeys ? `(_wraps ? _content : ${bare})` : `configFieldOr(input, ${asciiJson(soleField.propertyName)}, () => ${bare}, ${own})`;
			const soleShape = slotNumberShape(soleField);
			const numeric = soleShape !== undefined;
			if (numeric) body.push(`  const _value = ${inputExpr};`);
			if (forwardedTarget !== undefined) {
				if (isRequired(soleField)) {
					body.push(`  const _child = ${inputExpr};`);
				} else {
					body.push(`  const _rawChild = ${inputExpr};`, `  const _child = ${emptyOptionalListTest('_rawChild')} ? undefined : _rawChild;`);
				}
				if (!isRequired(soleField)) {
					body.push(`  if (_child === undefined && options[0] !== undefined) throw new TypeError('${typeName}: options were given with no ${soleField.propertyName}; they belong to the node that ${soleField.propertyName} builds');`);
				}
				body.push(`  if (_child !== undefined && isNodeOfKind(_child, ${kindDiscriminantCheck(forwardedTarget.kind, kindEntries, nodeMap)}) && options[0] !== undefined) throw new TypeError('${typeName}: a built node carries its own options; pass them when the node is built');`);
			}
			const forwardedChild = forwardedTarget === undefined ? '' : `(options[0] === undefined ? ${slotValue('_child', soleField, placeOf(node, soleField), functions)} : ${functions.withOptions(forwardedTarget.kind, '_child', 'options[0]')})`;
			const resolved =
				forwardedTarget === undefined
					? slotValue(numeric ? '_value' : givenWhereOnlyTheListStands(inputExpr, hoistedListAt(node, soleField, nodeMap), nodeMap, kindEntries), soleField, placeOf(node, soleField), functions)
					: isRequired(soleField)
						? forwardedChild
						: `(_child === undefined ? undefined : ${forwardedChild})`;
			const call = soleShape === undefined ? resolved : `(${numberInputTest('_value')} ? numberText(${numberTextArgs(soleShape)}, _value) : ${resolved})`;
			const directDefault = hoistedSlotDefault(soleField, nodeMap, kindEntries);
			const guardedCall = directDefault ? `${call} ?? ${directDefault}` : call;
			body.push(`  return ${factory}(${guardedCall}${callOptions})${spelledType === undefined ? asBound : ` as ${typeText(spelledType)}`};`);
		} else {
			const defaultForm = defaultFormOf(node, nodeMap);
			const pinnedByDefault = new Set(defaultForm === undefined ? [] : pinnedPropertiesOf(defaultForm));
			const entryOf = (f: AssembledNonterminal): string => {
				const access = `${cfg}${inputOptional ? '?' : ''}.${f.propertyName}`;
				return `${f.propertyName}: ${slotFromInput(node, f, access, kindEntries, functions)}`;
			};
			if (pinnedByDefault.size === 0) {
				body.push(`  return ${factory}({`);
				for (const f of slots) body.push(`    ${entryOf(f)},`);
				body.push(`  }${optionsArg});`);
			} else {
				const pinnedSlots = slots.filter((f) => pinnedByDefault.has(f.propertyName));
				body.push('  const _config = {');
				for (const f of slots) if (!pinnedByDefault.has(f.propertyName)) body.push(`    ${entryOf(f)},`);
				body.push('  };');
				const unpinned = pinnedSlots.map((f) => `${cfg}${inputOptional ? '?' : ''}.${f.propertyName} === undefined`).join(' && ');
				body.push(`  return ${unpinned}`);
				body.push(`    ? ${factory}(_config${optionsArg})`);
				body.push(`    : ${factory}({ ..._config, ${pinnedSlots.map(entryOf).join(', ')} }${optionsArg});`);
			}
		}
	} else {
		emitBranchUntypedNodePassthrough(body, inputOptional, typeName, returnOwnNode(node, returnType, kindEntries, nodeMap));
		body.push(
			...(classifyFactoryShape(node, nodeMap) === 'nullary'
				? [...admitStatement(node.kind, nodeMap, kindEntries, '[input]', 'config').map((line) => `  if (input !== undefined) ${line.trimStart()}`), `  return ${factory}();`]
				: [`  return ${factory}(input as Parameters<typeof ${factory}>[0]${optionsArg});`])
		);
	}
	const coercer = declare(body);
	return [coercer];
}

interface ChildrenFromNode {
	readonly kind: string;
	readonly typeName: string;
	readonly rawFactoryName?: string;
	readonly fromFunctionName?: string;
	readonly slots?: readonly AssembledNonterminal[];
	readonly childSlotFacts: SoleSlotFacts | null;
	readonly leadingOptions?: LeadingOptions;
}

function kindDiscriminantCheck(
	kind: string,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap
): string {
	if (!hasCatalogEntry(kindEntries, kind)) return `'${kind}'`;
	return kindDiscriminantExpr(kind, nodeMap, kindEntries);
}

function untaggedItemsOf(node: AssembledNode, slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly AssembledNode[] {
	const { branchKinds } = slotResolverKinds(slot, nodeMap);
	const only = branchKinds.length === 1 ? nodeMap.nodes.get(branchKinds[0]!) : undefined;
	const groups = emittedElementsSeats(node, nodeMap, kindEntries).filter((seat) => seat.slot.propertyName === slot.propertyName);
	return only === undefined || holdsOwnKind(node, nodeMap) ? groups.map((seat) => seat.group) : [only];
}

function assertItemConfigApart(kind: string, slot: AssembledNonterminal, optionKeys: readonly string[], nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): void {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined) return;
	for (const item of untaggedItemsOf(node, slot, nodeMap, kindEntries)) {
		const shared = configKeysOf(item).find((key) => key === slot.propertyName || optionKeys.includes(key));
		if (shared === undefined) continue;
		throw emitShapeFailure({
			code: 'list-item-shares-key',
			ownerKind: kind,
			slotName: slot.propertyName,
			message: `${kind}: an item may be given as a config of '${item.kind}' without a tag, and '${item.kind}' has a key '${shared}', which is the list's own; a config with that key could be the list or one item`,
			proposal: `name the slot '${shared}' of '${item.kind}' otherwise`
		});
	}
}

const memberOf = (name: string): string => (quoteKey(name) === name ? `.${name}` : `[${asciiJson(name)}]`);

const optionOf = (name: string): string => `options${memberOf(name)}`;

function leadingOptionReads({ type, keys }: LeadingOptions): string[] {
	return [
		`  let options = {} as ${type};`,
		'  let _rest: readonly unknown[] = input;',
		"  if (_isConfig(_rest[0]) && !('$type' in _rest[0])) {",
		`    const { ${keys.map((name, at) => `${quoteKey(name)}: _${at}`).join(', ')}, ..._strays } = _rest[0];`,
		'    if (Object.keys(_strays).length === 0) {',
		'      options = _rest[0] as typeof options;',
		'      _rest = _rest.slice(1);',
		'    }',
		'  }'
	];
}

function takesOtherConfig(kind: string, slot: AssembledNonterminal, nodeMap: NodeMap): boolean {
	const { branchKinds } = slotResolverKinds(slot, nodeMap);
	return branchKinds.length === 1 && branchKinds[0] !== kind;
}

function listConfigReads(owner: string, key: string, keys: readonly string[], own: string, again: string, ownConfigOnly: boolean): string[] {
	const [reads, wraps] = configReads('_rest[0]', own, key, '_items', keys);
	return [
		'  if (_rest.length === 1 && _isConfig(_rest[0])) {',
		`    ${reads}`,
		`    if (${wraps}) {`,
		...keys.map((name, at) => `      ${givenTwice(owner, name, `_own${at}`, optionOf(name))}`),
		`      return ${again}({ ${keys.map((name, at) => `${quoteKey(name)}: ${ownOr(at, optionOf(name))}`).join(', ')} }, _items === undefined ? [] : Array.isArray(_items) ? _items : [_items]);`,
		'    }',
		`    if (${ownConfigOnly ? '_tag' : '_rest[0].$type'} === ${own}) _refuseUndeclaredKey(_strays, ${asciiJson(key)}, ${own});`,
		'  }'
	];
}

function emitRestParamFromResolver(
	fn: string,
	factory: string,
	tName: string,
	kind: string,
	kindEntries: readonly KindEnumEntry[],
	ctx: CoercerCtx,
	listKey: string,
	itemSlot: AssembledNonterminal | undefined,
	ownConfigOnly: boolean,
	buildCallExpr: (varExpr: string) => string,
	leadingOptions?: LeadingOptions
): CoercerBlock {
	const { nodeMap } = ctx;
	const typeCheck = kindDiscriminantCheck(kind, kindEntries, nodeMap);
	const source = leadingOptions === undefined ? 'input' : '_rest';
	const split = leadingOptions === undefined ? [] : leadingOptionReads(leadingOptions);
	const hasNumericDiscriminant = findOwnKindEntry(kindEntries, kind) !== undefined;
	const listKeyArg = asciiJson(listKey);
	const admit = admitStatement(kind, nodeMap, kindEntries, 'input', 'config');
	const looseArgs = qualifiedIdentifier(tName, 'LooseArgs');
	const node = nodeMap.nodes.get(kind);
	const listStorage = node === undefined ? undefined : storageNodeOf(node);
	const canonical = listStorage instanceof AssembledList && listStorage.slots.length === 1 ? canonicalSeparatedListField(listStorage) : undefined;
	const foldBuilt =
		node === undefined || canonical === undefined
			? undefined
			: foldItemsBuiltType(node, node, true, nodeMap, kindEntries);
	const bound = qualifiedIdentifier(tName, 'Bound');
	const returnType = foldBuilt === undefined ? factoryReturnTypeExpr(factory) : printTypeExpression(bound);
	const built = foldBuilt === undefined ? buildCallExpr('_elems') : `${buildCallExpr('_elems')} as unknown as ${returnType}`;
	const again = `(${fn} as (...args: readonly unknown[]) => ${returnType})`;
	const items = [
		...(leadingOptions === undefined
			? [`  if (input.length === 1 && ${ownConfigOnly ? '_isOwnConfigOrRefuse' : '_isWrapperConfigOrRefuse'}(input[0], ${listKeyArg}, ${typeCheck})) return ${again}(...configArguments(input[0], ${listKeyArg}));`]
			: listConfigReads(kind, listKey, leadingOptions.keys, typeCheck, again, ownConfigOnly)),
		`  const _elems = restItems(${source});`
	];
	const listShadow = node === undefined ? undefined : shadowedWordsAt(node, itemSlot, nodeMap, kindEntries, false);
	const refusing = refusingParam('input', looseArgs, { rest: true, loose: looseRefusal(nodeMap), ...(listShadow === undefined ? {} : { words: listShadow }) });
	const seat = (body: readonly string[]): CoercerBlock =>
		foldBuilt === undefined
			? functionItem('rest param', seatFunction(ctx, kind, fn, [refusing], { params: [{ label: 'input', rest: true, type: looseArgs }], returnType: factoryReturnType(factory), body }))
			: functionText({
					name: fn,
					overloads: [
						...emptyOverloads(ctx, kind),
						{ typeParams: [{ name: 'A', const: true, constraint: looseArgs }], params: [{ label: 'input', rest: true, type: typeIdentifier('A'), refusal: refuseUndeclared('A', looseArgs, looseRefusal(nodeMap)) }], returnType: foldBuilt }
					],
					implementation: { typeParams: [], params: [{ label: 'input', rest: true, type: looseArgs }], returnType: bound },
					body
				});
	if (!hasNumericDiscriminant || holdsOwnKind(nodeMap.nodes.get(kind), nodeMap)) {
		return seat([...admit, ...split, ...items, `  return ${built};`]);
	}
	return seat([
		...admit,
		...split,
		...(leadingOptions === undefined
			? [`  if (input.length === 1 && isNodeOfKind(input[0], ${typeCheck})) return input[0] as unknown as ${returnType};`]
			: [
					`  if (_rest.length === 1 && isNodeOfKind(_rest[0], ${typeCheck})) return withOptions(_rest[0], options) as unknown as ${returnType};`
				]),
		...items,
		`  return ${built};`
	]);
}

function emitRepeatedChildrenFrom(
	fn: string,
	factory: string,
	tName: string,
	slot: AssembledNonterminal,
	kind: string,
	kindEntries: readonly KindEnumEntry[],
	ctx: CoercerCtx,
	functions: SlotFunctions,
	leadingOptions?: LeadingOptions
): CoercerBlock {
	const { nodeMap } = ctx;
	const items = (given: string): string => childFromInput(nodeMap.nodes.get(kind)!, { slot, multiple: true }, given, functions) ?? `(${given} as unknown as Parameters<typeof ${factory}>)`;
	assertItemConfigApart(kind, slot, leadingOptions?.keys ?? [], nodeMap, kindEntries);
	return emitRestParamFromResolver(
		fn,
		factory,
		tName,
		kind,
		kindEntries,
		ctx,
		slot.propertyName,
		slot,
		resolvesLooseInput(slot, nodeMap) && !takesOtherConfig(kind, slot, nodeMap),
		(varExpr) => `${factory}(${leadingOptions === undefined ? '' : 'options, '}...${items(varExpr)})`,
		leadingOptions
	);
}

function emitSingularChildrenFrom(
	fn: string,
	factory: string,
	tName: string,
	elementType: string,
	slot: AssembledNonterminal,
	functions: SlotFunctions,
	kind: string,
	kindEntries: readonly KindEnumEntry[],
	ctx: CoercerCtx,
	inputWiden?: string
): CoercerBlock {
	const { nodeMap } = ctx;
	const typeCheck = kindDiscriminantCheck(kind, kindEntries, nodeMap);
	const hasNumericDiscriminant = findOwnKindEntry(kindEntries, kind) !== undefined;
	if (!hasNumericDiscriminant) {
		return optionalConfigCoercer(ctx, kind, fn, `${elementType} | ${tName}`, factoryReturnType(factory), [
			`  return ${factory}(input as Parameters<typeof ${factory}>[0]);`
		], { slot, kindEntries });
	}
	const inputType = `${resolvesLooseInput(slot, nodeMap) ? looseElementType(elementType, slot, nodeMap) : elementType}${inputWiden !== undefined ? ` | ${inputWiden}` : ''} | ${tName}`;
	return optionalConfigCoercer(ctx, kind, fn, inputType, factoryReturnType(factory), [
		...(holdsOwnKind(nodeMap.nodes.get(kind), nodeMap)
			? []
			: [
					`  if (isNodeOfKind(input, ${typeCheck})) return input as unknown as ${factoryReturnTypeExpr(factory)};`
				]),
		`  return ${factory}(${childFromInput(nodeMap.nodes.get(kind)!, { slot, multiple: false }, 'input', functions) ?? `input as Parameters<typeof ${factory}>[0]`});`
	], { slot, kindEntries });
}

function optionalConfigCoercer(ctx: CoercerCtx, kind: string, fn: string, input: string, returnType: TypeExpression, body: readonly string[], slot?: { readonly slot: AssembledNonterminal; readonly kindEntries: readonly KindEnumEntry[] }): CoercerBlock {
	const { nodeMap } = ctx;
	const node = nodeMap.nodes.get(kind);
	const words = node === undefined ? undefined : shadowedWordsAt(node, slot?.slot, nodeMap, slot?.kindEntries ?? [], false);
	return functionItem('optional config', countingCoercer(ctx, seatFunction(ctx, kind, fn, [refusingParam('input', input, { optional: true, loose: looseRefusal(nodeMap), ...(words === undefined ? {} : { words }) })], {
		params: [{ label: 'input', optional: true, type: input }],
		returnType,
		body
	}), kind));
}

function emitChildrenFrom(
	node: ChildrenFromNode,
	kindEntries: readonly KindEnumEntry[],
	ctx: CoercerCtx,
	functions: SlotFunctions
): CoercerBlock {
	const { nodeMap } = ctx;
	const fn = node.fromFunctionName!;
	const factory = `F.${node.rawFactoryName!}`;
	const tName = `T.${node.typeName}`;
	const facts = node.childSlotFacts;
	const elementType = facts
		? childElementType({ children: node.slots ?? [] }, nodeMap, kindEntries)
		: `NonNullable<T.${node.typeName}['$other']> extends readonly [infer E] ? E : NonNullable<T.${node.typeName}['$other']>`;
	let inputWiden: string | undefined;
	if (facts && !facts.multiple) {
		const kinds = slotKindNames(facts.slot);
		const inner = kinds.length === 1 ? nodeMap.nodes.get(kinds[0]!) : undefined;
		const innerStorage = inner === undefined ? undefined : storageNodeOf(inner);
		if (innerStorage instanceof AssembledList) {
			inputWiden = separatedListSurface(innerStorage, nodeMap, kindEntries).elemType;
		}
	}
	if (facts === null) {
		return optionalConfigCoercer(ctx, node.kind, fn, `${elementType} | ${tName}`, factoryReturnType(factory), [
			`  return ${factory}(input as Parameters<typeof ${factory}>[0]);`
		]);
	}
	if (facts.multiple) {
		return emitRepeatedChildrenFrom(
			fn,
			factory,
			tName,
			facts.slot,
			node.kind,
			kindEntries,
			ctx,
			functions,
			node.leadingOptions
		);
	}
	return emitSingularChildrenFrom(
		fn,
		factory,
		tName,
		elementType,
		facts.slot,
		functions,
		node.kind,
		kindEntries,
		ctx,
		inputWiden
	);
}

function emitSeparatedListFrom(
	node: AssembledList | AssembledAlias<AssembledList>,
	kindEntries: readonly KindEnumEntry[],
	ctx: CoercerCtx,
	functions: SlotFunctions
): CoercerBlock[] {
	const { nodeMap } = ctx;
	const nodeStorage = storageNodeOf(node);
	if (!node.rawFactoryName || !node.fromFunctionName) return [];
	const fn = node.fromFunctionName;
	const factory = `F.${node.rawFactoryName}`;
	const tName = `T.${node.typeName}`;
	const contentSlot = canonicalSeparatedListField(nodeStorage);
	const surface = separatedListSurface(node, nodeMap, kindEntries);
	const elemType = surface.elemType;
	const elementsType = nodeStorage.nonEmpty ? `NonEmptyArray<Admit<${elemType}>>` : `Admit<${elemType}>[]`;
	const elements = (varExpr: string): string => `...${itemsFromInput(node, varExpr, kindEntries, functions) ?? `(${varExpr} as unknown as ${elementsType})`}`;

	const leadingOptions: LeadingOptions | undefined =
		surface.optionsType === undefined ? undefined : { type: surface.optionsType, keys: listOptionKeys(surface) };
	assertItemConfigApart(node.kind, contentSlot, leadingOptions?.keys ?? [], nodeMap, kindEntries);

	return [emitRestParamFromResolver(
		fn,
		factory,
		tName,
		node.kind,
		kindEntries,
		ctx,
		contentSlot.propertyName,
		nodeStorage instanceof AssembledList && nodeStorage.slots.length === 1 ? nodeStorage.slots[0] : undefined,
		resolvesLooseInput(listItemSlot(node, kindEntries, nodeMap).slot, nodeMap) && !takesOtherConfig(node.kind, contentSlot, nodeMap),
		(varExpr) => `${factory}(${leadingOptions === undefined ? '' : 'options, '}${elements(varExpr)})`,
		leadingOptions
	)];
}

interface LeafFromNode {
	readonly kind: string;
	readonly typeName: string;
	readonly rawFactoryName?: string;
	readonly fromFunctionName?: string;
}

function leafFromForm(node: AssembledNode): 'string' | 'keyword' | undefined {
	if (storageNodeOf(node) instanceof AssembledPattern) return 'string';
	if (isBuilderTextLeaf(node)) return 'keyword';
	return undefined;
}

export function keywordLeafArity(node: AssembledNode): number | undefined {
	return leafFromForm(node) === 'keyword' ? 1 : undefined;
}

function emitStringLikeFrom(node: LeafFromNode, shape: NumberShape | undefined, ctx: CoercerCtx, kindEntries: readonly KindEnumEntry[]): FunctionItem {
	const { nodeMap } = ctx;
	const factory = `F.${node.rawFactoryName!}`;
	const returnType = factoryReturnTypeExpr(factory);
	const input = looseType(node.typeName);
	return functionItem('leaf text', countingCoercer(ctx, seatFunction(ctx, node.kind, node.fromFunctionName!, [refusingParam('input', input, { loose: looseRefusal(nodeMap) })], {
		params: [{ label: 'input', type: input }],
		returnType: factoryReturnType(factory),
		body: [
			`  if (typeof input !== 'string'${shape === undefined ? '' : ` && !${numberInputTest('input')}`}) ${returnOwnNode(node, returnType, kindEntries, nodeMap)}`,
			`  return ${factory}(input as Parameters<typeof ${factory}>[0]);`
		]
	}), node.kind));
}

export const namesFunctionOf = (node: Pick<AssembledNode, 'typeName'>): string => `coerceNamesTo${node.typeName}`;

function emitNamesFrom(node: LeafFromNode, ctx: CoercerCtx): FunctionItem | undefined {
	const names = namePartsAt(node, ctx.nodeMap);
	if (names === undefined) return undefined;
	const name = namesFunctionOf(node);
	const factory = `F.${node.rawFactoryName!}`;
	const given = looseType(node.typeName);
	const built = qualifiedIdentifier(`T.${names.node.typeName}`, 'Bound');
	const alone = factoryReturnType(factory);
	const either = unionType([alone, built]);
	const namesType = (type: string): TypeExpression => genericType(type, given, ...(names.most === undefined ? [] : [literalType(names.most)]));
	const reserved = reservedWordTypeOf(node, ctx.nodeMap);
	const id = kindDiscriminantExpr(names.node.kind, ctx.nodeMap, ctx.kindEntries);
	const several = foldSlotsOf(names.node, ctx.nodeMap).length === 0 ? built : verbatimType(`NamesBuilt<A, ${printTypeExpression(built)}, ${nameSlotsType(names, id)}>`);
	const refusedWords = reserved === undefined ? undefined : qualifiedIdentifier('F', reserved);
	const [firstWords, laterWords] = nameWordTypesOf(names, (typeName) => qualifiedIdentifier('T', typeName));
	const refusal = (...alone: readonly TypeExpression[]): TypeExpression => genericType('RefuseNames', typeIdentifier('A'), firstWords, laterWords, ...alone);
	const aloneWords = refusedWords === undefined ? [] : [genericType('NamedWords', refusedWords)];
	countCoercer(ctx, name, node.kind, Infinity);
	return functionItem('leaf text', {
		name,
		overloads: [
			{ typeParams: [{ name: 'A', constraint: namesType('SeveralNames') }], params: [{ label: 'names', rest: true, type: typeIdentifier('A'), refusal: refusal() }], returnType: several },
			{ typeParams: [{ name: 'A', constraint: namesType('NamesFromText') }], params: [{ label: 'names', rest: true, type: typeIdentifier('A'), refusal: intersectionType(genericType('SpreadNames', typeIdentifier('A')), refusal(...aloneWords)) }], returnType: either },
			{
				typeParams: [{ name: 'W', const: true, constraint: predefinedType('string') }],
				params: [
					{ label: 'text', type: refusedWords === undefined ? typeIdentifier('W') : genericType('Exclude', typeIdentifier('W'), refusedWords) },
					{ label: 'none', rest: true, type: arrayType(genericType('NoMoreNames', refusedWords ?? predefinedType('never'), firstWords, laterWords)) }
				],
				returnType: genericType('LeafLiteral', lookupType(qualifiedIdentifier(`T.${node.typeName}`, 'Bound'), literalType('$type')), typeIdentifier('W'))
			}
		],
		implementation: { typeParams: [], params: [{ label: 'text', type: given }, { label: 'more', rest: true, type: arrayType(predefinedType('unknown')) }], returnType: either },
		body: [`  if (more.length > 0) return ${nameOfPartsCall(node, names, ctx)};`, `  return ${factory}(text as string);`]
	});
}

function nameOfPartsCall(node: LeafFromNode, { node: qualified, name, qualifier, markSlot, mark, plain, most }: NameParts, { nodeMap, kindEntries }: CoercerCtx): string {
	const parts = [`${quoteKey(qualifier.propertyName)}: qualifier`, ...(markSlot === undefined ? [] : [`${quoteKey(markSlot.propertyName)}: ${asciiJson(mark)}`]), `${quoteKey(name.propertyName)}: name`];
	const kinds = plain.map(({ kind }) => kindDiscriminantExpr(kind, nodeMap, kindEntries));
	return `nameOfParts(${[asciiJson(node.typeName), '[text, ...more]', `[${kinds.join(', ')}]`, `(qualifier, name) => ${qualified.fromFunctionName!}({ ${parts.join(', ')} } as never)`, ...(most === undefined ? [] : [String(most)])].join(', ')})`;
}

function emitKeywordFrom(node: LeafFromNode, ctx: CoercerCtx): FunctionItem {
	const factory = `F.${node.rawFactoryName!}`;
	countCoercer(ctx, node.fromFunctionName!, node.kind, 1);
	return {
		kind: 'function',
		name: node.fromFunctionName!,
		writer: 'keyword',
		overloads: [],
		implementation: { parameters: [{ name: '_input', optional: true, type: qualifiedIdentifier(`T.${node.typeName}`, 'Loose') }], returnType: typeofType(factory) },
		body: [`  return ${factory};`]
	};
}

interface ResolvedAs {
	readonly many?: boolean;
	readonly presence?: boolean;
	readonly wrapsLone?: boolean;
}

function eachOf(value: string, one: string, where: string, takesList: string | undefined): string {
	return `_each(${[value, one, where, ...(takesList === undefined ? [] : [takesList])].join(', ')})`;
}

interface SlotPlace {
	readonly owner: string;
	readonly where: string;
	readonly asserts: boolean;
}

const placeOf = (owner: { readonly typeName: string }, slot: AssembledNonterminal): SlotPlace => ({ owner: owner.typeName, where: asciiJson(`${owner.typeName}.${slot.propertyName}`), asserts: true });

function slotValue(value: string, slot: AssembledNonterminal, { owner, where, asserts }: SlotPlace, functions: SlotFunctions, { many = isMultiple(slot), presence = true, wrapsLone = false }: ResolvedAs = {}): string {
	const held = presence ? keywordPresenceKind(slot, functions.nodeMap) : null;
	if (held !== null) return held === 'boolean' ? `(typeof ${value} === 'string' ? true : ${value})` : value;
	const { name, absent } = functions.slot(slot, owner, wrapsLone);
	const stored = `Admit<${storedSlotType(slot, owner)}>`;
	const stated = !asserts || functions.states(name, slot);
	const asStored = (call: string, holds: boolean): string => (holds ? call : `(${call} as ${stored})`);
	if (!many) return asStored(`${name}(${value}, ${where})`, stated);
	const each = eachOf(value, name, where, functions.listTest(slot));
	if (absent !== 'undefined') return asStored(each, stated && !(asserts && isNonEmpty(slot)));
	return asserts ? `listStorage<${stored}>(${asStored(each, false)})` : `listStorage(${each})`;
}

function soleInputSlot(node: FormChildForFrom | AssembledAlias<FormChildForFrom>, nodeMap: NodeMap): AssembledNonterminal | undefined {
	return fromBareInput(node, nodeMap) === 'value' ? resolveSingleFieldFactorySlot(node, nodeMap) : undefined;
}

export function slotFromInput(owner: FormChildForFrom | AssembledAlias<FormChildForFrom>, slot: AssembledNonterminal, value: string, kindEntries: readonly KindEnumEntry[], functions: SlotFunctions, place = placeOf(owner, slot)): string {
	const { nodeMap } = functions;
	const { asserts } = place;
	const alone = slot === soleInputSlot(owner, nodeMap);
	const chain = alone ? undefined : wrapperChainOfSlot(nodeMap, slot);
	const listed = hoistedListAt(owner, slot, nodeMap);
	const body = slotValue(givenWhereOnlyTheListStands(value, listed, nodeMap, kindEntries), slot, place, functions, { wrapsLone: !alone && listed !== undefined });
	const emptyDefault = hoistedSlotDefault(slot, nodeMap, kindEntries);
	const orDefault = (built: string): string => (emptyDefault ? `${built} ?? ${emptyDefault}` : built);
	if (chain !== undefined) {
		if (listed === undefined) return orDefault(body);
		const list = listed.kind.fromFunctionName;
		const givenWhole = nestsInArray(listed.kind, nodeMap) && !holdsOwnKind(listed.kind, nodeMap);
		const given = givenWhole ? `${value} as unknown as Parameters<typeof ${list}>[0]` : `...(${value} as unknown as Parameters<typeof ${list}>)`;
		const items = listed.wrappers.reduceRight((inner, wrapper) => `F.${wrapper.rawFactoryName}(${inner})`, `${list}(${given})`);
		const stored = !asserts || functions.storedText(slot) === (listed.wrappers[0] ?? listed.kind).typeName ? items : `(${items} as Admit<${storedSlotType(slot, owner.typeName)}>)`;
		return orDefault(`(_hasItems(${value}) ? ${stored} : ${body})`);
	}
	const shape = needsNonEmptyHoist(slot, nodeMap) ? undefined : slotNumberShape(slot);
	return orDefault(shape === undefined ? body : `(${numberInputTest(value)} ? numberText(${numberTextArgs(shape)}, ${value}) : ${body})`);
}

function childFromInput(owner: { readonly typeName: string }, { slot, multiple }: Pick<SoleSlotFacts, 'slot' | 'multiple'>, value: string, functions: SlotFunctions, place = placeOf(owner, slot)): string | undefined {
	return resolvesLooseInput(slot, functions.nodeMap) ? slotValue(value, slot, place, functions, { many: multiple, presence: false }) : undefined;
}

function listItemSlot(owner: AssembledList | AssembledAlias<AssembledList>, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap): { readonly wrapper: string | undefined; readonly slot: AssembledNonterminal } {
	const held = canonicalSeparatedListField(storageNodeOf(owner));
	const wrapper = separatedListSurface(owner, nodeMap, kindEntries).wrapper === undefined ? undefined : slotKindNames(held)[0];
	return { wrapper, slot: (wrapper === undefined ? undefined : transparentWrapperContentSlot(wrapper, nodeMap)) ?? held };
}

function itemsFromInput(owner: AssembledList | AssembledAlias<AssembledList>, value: string, kindEntries: readonly KindEnumEntry[], functions: SlotFunctions, place = placeOf(owner, canonicalSeparatedListField(storageNodeOf(owner)))): string | undefined {
	const { nodeMap } = functions;
	const { wrapper, slot } = listItemSlot(owner, kindEntries, nodeMap);
	const held = canonicalSeparatedListField(storageNodeOf(owner));
	const element = functions.element(owner.kind, wrapper, slot, resolvesLooseInput(slot, nodeMap), storedSlotOf(held, owner.typeName));
	if (element === undefined) return undefined;
	const each = eachOf(value, element, place.where, functions.listTest(slot));
	return place.asserts && storageNodeOf(owner).nonEmpty ? `(${each} as Admit<${storedSlotType(held, owner.typeName)}>)` : each;
}

function slotsFromInput(node: SlottedForFrom, value: string, where: string, kindEntries: readonly KindEnumEntry[], functions: SlotFunctions): readonly (readonly [slot: string, built: string])[] {
	const { nodeMap } = functions;
	const place: SlotPlace = { owner: node.typeName, where, asserts: false };
	const answered = (slot: AssembledNonterminal, built: string | undefined): readonly (readonly [string, string])[] => (built === undefined ? [] : [[slot.propertyName, built]]);
	if (isListForFrom(node)) return answered(canonicalSeparatedListField(storageNodeOf(node)), itemsFromInput(node, value, kindEntries, functions, place));
	if (!fromEmitsChildrenCoercer(node, nodeMap)) return storageNodeOf(node).configSlots.flatMap((slot) => answered(slot, slotFromInput(node, slot, value, kindEntries, functions, place)));
	const child = soleSlotFacts(node, nodeMap);
	return child === null ? [] : answered(child.slot, childFromInput(node, child, value, functions, place));
}

const COMMENT_RESOLVER = 'resolveCommentSlot';

function slotResolver(nodes: readonly SlottedForFrom[], kindEntries: readonly KindEnumEntry[], functions: SlotFunctions, name = 'resolveSlot', rest = 'value'): FunctionItem {
	const cases = nodes.flatMap((node) => {
		const slots = findOwnKindEntry(kindEntries, node.kind) === undefined ? [] : slotsFromInput(node, 'value', 'where', kindEntries, functions);
		if (slots.length === 0) return [];
		const arms = [...Map.groupBy(slots, ([, built]) => built)].flatMap(([built, alike]) => [...alike.map(([slot]) => `        case ${asciiJson(slot)}:`), `          return ${built};`]);
		return [`    case ${kindDiscriminantExpr(node.kind, functions.nodeMap, kindEntries)}:`, `      where = ${asciiJson(`${node.typeName}.`)} + slot;`, '      switch (slot) {', ...arms, '      }', '      break;'];
	});
	return {
		kind: 'function',
		name,
		writer: 'slot resolver',
		overloads: [],
		implementation: signatureInput({ typeParams: [], params: [{ label: 'kind', type: predefinedType('number') }, { label: 'slot', type: predefinedType('string') }, { label: 'value', type: predefinedType('unknown') }], returnType: predefinedType('unknown') }),
		body: [...(cases.length === 0 ? [] : ['  let where: string;', '  switch (kind) {', ...cases, '  }']), `  return ${rest};`]
	};
}

function requireOptionsForm(kind: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): void {
	coercerOptionsForm(kind, nodeMap, kindEntries);
}

function optionedBuilder(kind: string, name: string, nodeMap: NodeMap): FunctionItem {
	const node = nodeMap.nodes.get(kind)!;
	const storage = storageNodeOf(node) as AuthoredCompound;
	const registered = new Set(registeredSlots(storage));
	const values = storage.slots.filter((slot) => !registered.has(slot));
	const takesConfig = values.length > 1 || classifyFactoryShape(node, nodeMap) === 'config';
	const value = takesConfig ? undefined : values[0];
	const keys = spellingKeysOf(storage);
	const options = `{ ${keys.map((key, at) => `${quoteKey(key)}: _own${at}`).join(', ')} }`;
	const build = (given: string, held: string): string => `F.${node.rawFactoryName!}(${given} as never, ${held} as never)`;
	return {
		kind: 'function',
		name,
		writer: 'optioned',
		exported: false,
		overloads: [],
		implementation: { parameters: [{ name: 'input', type: predefinedType('unknown') }], returnType: predefinedType('unknown') },
		body: [
			`  if (!_isConfig(input)) return ${build(takesConfig ? '{}' : value === undefined ? 'undefined' : 'input', '{}')};`,
			`  const { ${[...(value === undefined ? [] : [`${quoteKey(value.propertyName)}: _value`]), ...keys.map((key, at) => `${quoteKey(key)}: _own${at}`)].join(', ')} } = input;`,
			`  return ${build(takesConfig ? 'input' : value === undefined ? 'undefined' : '_value', options)};`
		]
	};
}

const LOOSE_CONFIG_GUARD = [
	'/** Narrows a coercer input to its config arm. A bare `isNodeValue` check',
	' *  cannot: the UntypedNode arm is not a strict subtype of the config arm, so',
	' *  negative narrowing leaves it in place. */',
	'function _isLooseConfig<C>(v: C | AnyUntypedNode): v is C {',
	'  return !isNodeValue(v);',
	'}'
].join('\n');

export interface CoerceEmitDraft {
	readonly items: CoerceEmitInput['items'];
	readonly words: readonly Words[];
	readonly comments?: CoerceEmitDraft;
}

function commentCoercerNames(nodeMap: NodeMap): readonly string[] {
	const comment = defaultTriviaForm(nodeMap)?.coercer;
	const spelled = spelledTriviaBuilders(nodeMap).flatMap(({ module, builder }) => (module === 'comments' ? [builder] : []));
	return [...new Set([...(comment === undefined ? [] : [comment]), ...spelled])];
}

function wordsIn(value: unknown): readonly string[] {
	if (typeof value === 'string') return wordsOf(value);
	return typeof value === 'object' && value !== null ? Object.values(value).flatMap(wordsIn) : [];
}

export class FromEmitter implements CodegenEmitter<CoerceEmitDraft> {
	readonly #config: EmitFromConfig;
	readonly #replays: (readonly [coercer: string | undefined, replay: (into: FromEmitter) => void])[] = [];
	readonly #ctx: EmitFromConfig & CoercerCtx;
	readonly #kindEntries: readonly KindEnumEntry[];
	readonly #functions: SlotFunctions;
	readonly #output: CoercerBlock[] = [];
	readonly #slotted: SlottedForFrom[] = [];

	constructor(config: EmitFromConfig) {
		this.#config = config;
		this.#kindEntries = collectKindEntries(config.nodeMap, config.generatedIdTables);
		this.#ctx = { ...config, kindEntries: this.#kindEntries, counted: new Map() };
		this.#functions = new SlotFunctions(config, this.#kindEntries);
	}

	emitLeaf(node: AssembledPattern | AssembledEnum | AssembledKeyword | AssembledPunctuation | AssembledAlias<AssembledPattern | AssembledEnum | AssembledKeyword | AssembledPunctuation>): void {
		this.#replayable(node, (into) => into.emitLeaf(node));
		from.leaf(this.#output, node, this.#ctx, this.#kindEntries);
	}

	emitBranch(node: BranchLikeForFrom): void {
		this.#replayable(node, (into) => into.emitBranch(node));
		this.#slotted.push(node);
		from.branch(this.#output, node, this.#ctx, this.#functions, this.#kindEntries);
	}

	emitSeparatedList(node: AssembledList | AssembledAlias<AssembledList>): void {
		this.#replayable(node, (into) => into.emitSeparatedList(node));
		this.#slotted.push(node);
		from.separatedList(this.#output, node, this.#ctx, this.#functions, this.#kindEntries);
	}

	dispatchNode(kind: string, node: AssembledNode): void {
		if (
			classifyFromEmission(kind, node, {
				nodeMap: this.#ctx.nodeMap,
				kindEntries: this.#kindEntries
			}) !== 'emit'
		) {
			return;
		}
		requireOptionsForm(kind, this.#ctx.nodeMap, this.#kindEntries);
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledList) {
			this.emitSeparatedList(node as Parameters<FromEmitter['emitSeparatedList']>[0]);
			return;
		}
		if (nodeStorage instanceof AbstractAssembledCompound) {
			this.emitBranch(node as Parameters<FromEmitter['emitBranch']>[0]);
			return;
		}
		if (nodeStorage instanceof AssembledPattern || nodeStorage instanceof AssembledEnum || isBuilderTextLeaf(node)) {
			this.emitLeaf(node as Parameters<FromEmitter['emitLeaf']>[0]);
		}
	}

	get counted(): ReadonlyMap<string, BuilderStamp> {
		return this.#ctx.counted;
	}

	#replayable({ fromFunctionName }: { readonly fromFunctionName?: string }, replay: (into: FromEmitter) => void): void {
		this.#replays.push([fromFunctionName, replay]);
	}

	#replayed(takes: (coercer: string | undefined) => boolean): FromEmitter {
		const part = new FromEmitter(this.#config);
		for (const [coercer, replay] of this.#replays) if (takes(coercer)) replay(part);
		return part;
	}

	#commentPart(): { readonly names: readonly [string, ...string[]]; readonly draft: CoerceEmitDraft } | undefined {
		const emitted = new Set(this.#replays.map(([coercer]) => coercer));
		let [first, ...rest] = commentCoercerNames(this.#ctx.nodeMap).filter((name) => emitted.has(name));
		if (first === undefined) return undefined;
		for (;;) {
			const names: readonly [string, ...string[]] = [first, ...rest];
			const part = this.#replayed((coercer) => coercer !== undefined && names.includes(coercer));
			const draft = part.#assembled(part.#output, [slotResolver(part.#slotted, part.#kindEntries, part.#functions, COMMENT_RESOLVER)]);
			const more = [...new Set(wordsIn(draft.items))].filter((word) => emitted.has(word) && !names.includes(word));
			if (more.length === 0) return { names, draft };
			rest = [...rest, ...more];
		}
	}

	finalize(): CoerceEmitDraft {
		const comments = this.#commentPart();
		if (comments === undefined) return this.#assembled(this.#output, [slotResolver(this.#slotted, this.#kindEntries, this.#functions)]);
		const own = this.#replayed((coercer) => coercer === undefined || !comments.names.includes(coercer));
		const resolver = slotResolver(own.#slotted, own.#kindEntries, own.#functions, 'resolveSlot', `${COMMENT_RESOLVER}(kind, slot, value)`);
		const [first, ...rest] = comments.names;
		const reexported: ModuleImport = { kind: 'exportFrom', source: './comments.js', specifiers: [{ name: first }, ...rest.map((name) => ({ name }))] };
		const imports = (named: ReadonlySet<string>): readonly ModuleImport[] => [importsOf('./comments.js', false, [COMMENT_RESOLVER, ...comments.names.filter((name) => named.has(name))]), reexported];
		return { ...own.#assembled(own.#output, [resolver], imports), comments: comments.draft };
	}

	#assembled(output: readonly CoercerBlock[], after: readonly FunctionItem[], imports: (named: ReadonlySet<string>) => readonly ModuleImport[] = () => []): CoerceEmitDraft {
		const functions = this.#functions.functions;
		const optioned = [...this.#functions.withoutCoercer].map(([kind, name]) => optionedBuilder(kind, name, this.#ctx.nodeMap));
		const textItem = (text: string): TextBlockItem => ({ kind: 'text', site: 'coercer text', text });
		const coercers = output.map((block) => (typeof block === 'string' ? textItem(block) : block));
		const written = [...optioned, ...coercers, ...after];
		const code = [...(referencesOf(written).names.has('_isLooseConfig') ? [textItem(LOOSE_CONFIG_GUARD)] : []), ...written];
		const args = referencesOf(code).names.has('_Args') ? [textItem(ARGS_HELPER)] : [];
		const helpers = this.#functions.helpers(referencesOf(code).names);
		const read = referencesOf([...args, ...code]);
		const used = { names: new Set([...read.names, ...helpers.references]), qualifiers: new Set([...read.qualifiers, ...helpers.references]) };
		const { words } = this.#functions;
		return { items: [...usedImports(IMPORT_CANDIDATES, used), ...imports(new Set(wordsIn([...args, ...functions, ...code]))), ...(words.length === 0 ? [] : [{ kind: 'refusedWordsImport' as const }]), ...args, ...helpers.items, ...functions, ...code], words };
	}
}
