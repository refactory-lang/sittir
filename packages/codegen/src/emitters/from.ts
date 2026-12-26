import { referencesOf, usedImports } from './type-references.ts';
import type { DeclaredItem } from './type-items.ts';
import type { TypeParameter, ConstantItem, FunctionItem, ModuleImport, TextBlockItem, TypesEmitInput } from './inputs/types.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import type { ObjectValueMember, ValueExpression } from './inputs/value-expression.ts';
import { arrayValue, arrowValue, callValue, dottedValue, nullValue, subscriptValue, valueOfKindType, verbatimValue, nameValue, newValue, numberValue, objectValue, stringValue } from './value-expression.ts';
import { arrayType, functionType, genericType, intersectionType, parenthesizedType, predefinedType, printTypeExpression, indexedObjectType, literalType, lookupType, propertyName, qualifiedIdentifier, readonlyType, stringUnionType, tupleType, typeIdentifier, typeofType, unionType, verbatimType } from './type-expression.ts';
import { regexLiteral } from '../compiler/model/leaf-pattern.ts';
import { asciiJson } from '../util/generated-source.ts';
import type { AssembledAlias } from '../compiler/model/node-map.ts';
import { findOwnKindEntry, modelKindOfEntry } from '@sittir/model/symbol-table';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import type { AuthoredCompound } from '../compiler/model/node-map.ts';
import type { FullForm } from '@sittir/model/node-model-members';
import type { NodeMap } from '../compiler/types.ts';
import { builtFromText } from './built-from-text.ts';
import { hasOptionalElements, isBuilderTextLeaf, isFoldedCopy } from '../compiler/model/node-map.ts';
import { configKeysOf } from '../compiler/model/sub-factories.ts';
import { bareNumberShape, interiorSlotGuards, numberInputTest, numberInputType, numberTextArgs, looseRefusal, numericInputRefusal, numericLeafFacts } from './interior.ts';
import { bareInteriorText, kindNumberShape, numericLeafShape, numericSlotShape, type NumberShape } from '../compiler/model/interior.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import { kindIdRef, kindIdType, kindDiscriminantExpr, kindDiscriminantExprForId } from './kind-discriminant.ts';
import { collectKindEntries, hasCatalogEntry, findKindEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import type {
	AssembledNode,
	AssembledNonterminal,
	FieldStorageInfo
} from '../compiler/model/node-map.ts';

type BranchLikeForFrom = AuthoredCompound | AssembledAlias<AuthoredCompound>;
type FormChildForFrom = AuthoredCompound;

import { wrapperChainOfSlot } from '../compiler/model/wrapper-chain.ts';
import { storedIdsOf, emptyArrayIsAbsent, finalSeatOf, emptyOverloads, declaredOverload, functionText, signatureInput, type Parameter, refuseUndeclared, refusingParam, seatFunction, type FunctionDeclaration, type Signature, isRequired, isMultiple, fieldResolverName, needsNonEmptyHoist, fromEmitsChildrenCoercer, emptyDefaultOf, scalarLeafKinds, isWrapChildrenKind, canonicalSeparatedListField, resolvesLooseInput, looseElementType, forwardedOptionsTarget, leadingOptionsOf, fixedTextEntryOf, type LeadingOptions, coercerShadow, shadowedWordsAt, shadowedTextIdPairs, typeText, LIST_ROW_TYPES } from './shared.ts';
import { soleSlotFacts, type SoleSlotFacts } from '../compiler/model/shared.ts';
import { fromBareInput, transparentWrapperContentSlot } from '../compiler/model/shared.ts';
import { registeredSlots } from '../compiler/model/shared.ts';
import { classifyFactoryShape, resolveSingleFieldFactorySlot, lexedContentSlot, classifyFromEmission } from '../compiler/model/shared.ts';
import { admitStatement, fieldElementType, heldArgumentsType, heldNodeCast, childElementType, foldBuiltType, kindEnumMemberDiscriminants, keywordArmTextMapExpr, listHasOptions, separatedListSurface, spellingTypeOf, listOptionKeys, leadingOptionsSplit, spellingKeysOf, slotStorageCoercion, splicedEnvelopeKindExprs, storageCallExpr, wordMakerOf, wordSiteOf } from './factories.ts';
import { hoistedListKind, holdsOwnKind, nestsInArray } from '../compiler/model/held-lists.ts';
import { listSpreadTarget } from '../compiler/model/factories.ts';
import { bareTextTables, keywordAliasContent, rankedTextChecks } from '../compiler/model/bare-text.ts';
import { defaultFormOf, pinnedPropertiesOf } from '../compiler/model/refine-forms.ts';
import {
	AbstractAssembledCompound,
	AssembledList,
	AssembledSupertype,
	AssembledPattern,
	AssembledEnum,
	AssembledKeyword,
	AssembledPunctuation,
	isNodeRef,
	storageKindOfRef,
	storageNodeOf
} from '../compiler/model/node-map.ts';
import type { NodeOrTerminal } from '../compiler/model/node-map.ts';
import type { CodegenEmitter } from './emitter.ts';
import type { InnerSideCtx } from '../compiler/model/trivia.ts';
import { slotKindNames } from '../compiler/model/slot-kinds.ts';
import { keywordPresenceKind, resolveFieldStorageInfo } from '../compiler/model/field-storage.ts';
import { siblingLeads } from '../compiler/model/spelled-trivia.ts';
import type { TriviaSibling } from '../compiler/model/spelled-trivia.ts';
import { arrayKindAt, defaultArmKindOf, heldContentSlot, kindsGivingWay, kindsTakenAlone, kindsTakenAsItem, kindsTakenBare, kindsTakenByContent, kindsTakenByDefault, slotResolverKinds } from '../compiler/model/from.ts';
import { placerAt } from './place.ts';
import type { TextKindCheck } from '@sittir/model/from';

export interface EmitFromConfig extends InnerSideCtx {
	grammar: string;
	generatedIdTables: GeneratedIdTables;
}

function buildSupertypeByKey(nodeMap: NodeMap): Map<string, string> {
	const supertypeByKey = new Map<string, string>();
	for (const [kind, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype)) continue;
		if (nodeStorage.subtypeNames.length === 0) continue;
		const key = [...nodeStorage.subtypeNames].sort().join('\n');
		if (!supertypeByKey.has(key)) {
			const safe = kind.replace(/^_+/, '').replace(/[^\w]/g, '_');
			supertypeByKey.set(key, `_super_${safe}`);
		}
	}
	return supertypeByKey;
}

interface InternedKindTables {
	readonly index: Map<string, number>;
	readonly kinds: (readonly string[])[];
	readonly named: Map<string, readonly string[]>;
	readonly sites: (readonly (readonly [string, string])[])[];
	readonly siteKeys: string[];
	readonly members: string[];
}

function buildKindInterner(supertypeByKey: Map<string, string>, tables: InternedKindTables): KindInterner {
	const site = (refused: ReadonlyMap<string, string>): string => {
		const key = asciiJson([...refused]);
		const idx = tables.siteKeys.indexOf(key);
		if (idx !== -1) return `_S${idx}`;
		tables.sites.push([...refused]);
		return `_S${tables.siteKeys.push(key) - 1}`;
	};
	const members = (pairs: readonly (readonly [string, number])[]): string => {
		const key = asciiJson(pairs);
		const idx = tables.members.indexOf(key);
		return `_members${idx === -1 ? tables.members.push(key) - 1 : idx}`;
	};
	const kindsOf = (kinds: readonly string[]): string => {
		const superKey = [...kinds].sort().join('\n');
		const superName = supertypeByKey.get(superKey);
		if (superName !== undefined) {
			if (!tables.named.has(superName)) tables.named.set(superName, [...kinds]);
			return superName;
		}
		const key = asciiJson(kinds);
		let idx = tables.index.get(key);
		if (idx === undefined) {
			idx = tables.kinds.length;
			tables.index.set(key, idx);
			tables.kinds.push([...kinds]);
		}
		return `_K${idx}`;
	};
	return Object.assign(kindsOf, { site, members });
}

function ownOptionReads(owner: string, keys: readonly string[], config: string, options: string, indent = '  ', guard = `_isConfigBag(${config})`): string[] {
	if (keys.length === 0) return [];
	const key = (name: string): string => asciiJson(name);
	return [
		`${indent}if (${guard}) {`,
		...keys.flatMap((name, at) => [
			`${indent}  const _own${at} = (${config} as Record<string, unknown>)[${key(name)}];`,
			`${indent}  const _held${at} = (${options} as Record<string, unknown> | undefined)?.[${key(name)}];`,
			`${indent}  if (_own${at} !== undefined && _held${at} !== undefined) throw new TypeError(${asciiJson(`${owner}: ${name} given twice, in the options and in the config`)});`
		]),
		`${indent}  if (${keys.map((_, at) => `_own${at} !== undefined`).join(' || ')}) {`,
		`${indent}    const _merged: Record<string, unknown> = {};`,
		...(keys.length === 1
			? [`${indent}    _merged[${key(keys[0]!)}] = _own0;`]
			: keys.map((name, at) => `${indent}    if (_own${at} !== undefined) _merged[${key(name)}] = _own${at}; else if (_held${at} !== undefined) _merged[${key(name)}] = _held${at};`)),
		`${indent}    ${options} = _merged as typeof ${options};`,
		`${indent}  }`,
		`${indent}}`
	];
}

function emptyOptionalListTest(value: string): string {
	return `Array.isArray(${value}) && ${value}.length === 0`;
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
const TYPES_IMPORT_OPTIONAL = ['Admit', 'BareArray', 'BareNodesAt', 'LooseValue', ...LIST_ROW_TYPES, 'RefusedWordsAt', 'ShadowedTextsAt', 'NonEmptyArray', 'NumericInput', 'PlainBuilders', 'RefuseUndeclared', 'RefusingInput', 'WidenSlots', 'SiblingLeadRefusal', 'CoercedSpelling', 'WithSpelling', 'SupertypeSurface', 'FoldItems', 'FoldGiven', 'FoldBuilt'] as const;

const RAW_BINDING = 'const F = RawBuilders as PlainBuilders<typeof RawBuilders>;';

function importsOf(source: string, typeOnly: boolean, names: readonly [string, ...string[]]): ModuleImport {
	const [first, ...rest] = names;
	return { kind: 'import', source, typeOnly, specifiers: [{ name: first }, ...rest.map((name) => ({ name }))] };
}

const IMPORT_CANDIDATES: readonly ModuleImport[] = [
	{ kind: 'namespaceImport', source: './raw.js', name: 'RawBuilders', typeOnly: false },
	importsOf('../consts.js', false, ['TOKEN_INTERIORS']),
	importsOf('@sittir/common/utils', false, ['lexedConfig', 'interiorPattern', 'numberText', 'spelledForm', 'spelledInterior', 'refuseSiblingLead']),
	{ kind: 'namespaceImport', source: '../types-internal.js', name: 'T', typeOnly: true },
	importsOf('../kinds.js', false, ['TSKindId']),
	importsOf('../types.js', false, ['KIND_NAMES']),
	importsOf('@sittir/common/utils', false, ['Delimiter']),
	importsOf('@sittir/types', true, [TYPES_IMPORT_ALWAYS, ...TYPES_IMPORT_OPTIONAL]),
	importsOf('@sittir/common/utils', false, [
		'coerceKindEnumStorage',
		'coerceMixedEnumStorage',
		'configArguments',
		'configFieldOr',
		'currentHandle',
		'describeValue',
		'isItemConfig',
		'isNodeOfKind',
		'isNodeValue',
		'isWrapperConfig',
		'listStorage',
		'memberStorage',
		'numberRefusal',
		'restItems',
		'taggedContent',
		'withOptions'
	])
];

function emitFromFieldInputType(lines: string[]): void {
	lines.push('/** Runtime-narrowed field input bag for generated from() helpers. */');
	lines.push('type _LooseFieldInput = unknown;');
	lines.push('');
	lines.push(ARGS_HELPER);
	lines.push('');
}

function emitFromMapDeclaration(
	lines: string[],
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	marks: TableMarks
): void {
	const rows = [...nodeMap.nodes].flatMap(([kind, node]) =>
		classifyFromEmission(kind, node, { nodeMap, kindEntries }) === 'emit' && node.fromFunctionName && hasCatalogEntry(kindEntries, kind)
			? [[kind, node.fromFunctionName] as const]
			: []
	);
	const names = rows.map(([kind, fn]) => ({ kind, fn }));
	lines.push(
		marks.mark([
			{ kind: 'interface', name: '_FromMap', exported: true, members: names.map(({ kind, fn }) => ({ name: propertyName(kind), readonly: true, type: typeofType(fn) })) },
			{ kind: 'constant', name: '_fromMap', exported: true, type: typeIdentifier('_FromMap'), value: objectValue(names.map(({ kind, fn }) => ({ key: kind, value: nameValue(fn) })), false) }
		])
	);
	lines.push('');
	const optioned = rows.flatMap(([kind, fn]) => {
		const form = coercerOptionsForm(kind, nodeMap, kindEntries);
		return form === undefined ? [] : [[kind, fn, form] as const];
	});
	const coercerKinds = new Set(rows.map(([kind]) => kind));
	const builtOptioned = [...nodeMap.nodes].flatMap(([kind, node]) => {
		const factory = node.rawFactoryName;
		const nodeStorage = storageNodeOf(node);
		if (coercerKinds.has(kind) || factory === undefined || !hasCatalogEntry(kindEntries, kind) || !('slots' in nodeStorage)) return [];
		const registered = new Set(registeredSlots(nodeStorage));
		if (registered.size === 0) return [];
		const valueSlots = nodeStorage.slots.filter((slot) => !registered.has(slot));
		const takesConfig = valueSlots.length > 1 || classifyFactoryShape(node, nodeMap) === 'config';
		return [[kind, `F.${factory}`, takesConfig ? ('config' as const) : valueSlots[0]?.propertyName, spellingKeysOf(nodeStorage)] as const];
	});
	const optionedRows: ObjectValueMember[] = [
		...optioned.map(([kind, fn, form]) => ({
			key: kind,
			value: verbatimValue(
				form === 'leading'
					? `(rest, options) => ${fn}(options as never, ...((Object.keys(rest as object).length === 0 ? [] : [rest]) as never[]))`
					: `(rest, options) => ${fn}(rest as never, options as never)`
			)
		})),
		...builtOptioned.map(([kind, factory, valueKey, keys]) => {
			const value =
				valueKey === 'config'
					? "(typeof rest === 'object' && rest !== null ? rest : {}) as never"
					: valueKey === undefined
						? 'undefined as never'
						: `(typeof rest === 'object' && rest !== null ? (rest as Record<string, unknown>)[${asciiJson(valueKey)}] : rest) as never`;
			const body = ['let _options: object | undefined = options;', ...ownOptionReads(kind, keys, 'rest', '_options', '  '), `return ${factory}(${value}, _options as never);`];
			return { key: kind, value: verbatimValue(`(rest, options) => {\n${body.join('\n')}\n}`) };
		})
	];
	const bare = (value: ValueExpression) => callValue(dottedValue('Object', 'assign'), callValue(dottedValue('Object', 'create'), nullValue), value);
	const slotKeys = [...rows.map(([kind]) => kind), ...builtOptioned.map(([kind]) => kind)].flatMap((kind) => {
		const node = nodeMap.nodes.get(kind)!;
		const keys = [...new Set([...configKeysOf(node), ...spellingKeysOf(storageNodeOf(node) as never)])];
		return keys.length === 0 ? [] : [{ key: kind, value: stringList(keys) }];
	});
	const restFunction = functionType(predefinedType('unknown'), [{ name: 'rest', type: predefinedType('unknown') }, { name: 'options', type: predefinedType('object') }]);
	const optionedType = indexedObjectType({ name: 'kind', indexType: predefinedType('string'), type: restFunction, readonly: true });
	lines.push(
		marks.mark([
			{ kind: 'constant', name: '_fromOptionedRows', exported: false, type: optionedType, value: objectValue(optionedRows, false) },
			{
				kind: 'constant',
				name: '_fromOptioned',
				exported: true,
				type: indexedType(unionType([parenthesizedType(restFunction), predefinedType('undefined')])),
				value: bare(nameValue('_fromOptionedRows'))
			},
			{
				kind: 'constant',
				name: '_slotKeys',
				exported: true,
				type: indexedType(unionType([KIND_LIST_TYPE, predefinedType('undefined')])),
				value: bare(objectValue(slotKeys, false))
			}
		])
	);
	lines.push('');
}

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

const KIND_LIST_TYPE = readonlyType(arrayType(predefinedType('string')));

const SITE_MAP_TYPE = genericType('ReadonlyMap', predefinedType('string'), predefinedType('string'));

const stringList = (texts: readonly string[]) => arrayValue(texts.map(stringValue));

const KIND_SET_TYPE = genericType('ReadonlySet', predefinedType('string'));

const stringSet = (texts: readonly string[]) => newValue(nameValue('Set'), stringList(texts));

const indexedType = (value: TypeExpression) => indexedObjectType({ name: 'kind', indexType: predefinedType('string'), type: value, readonly: true });

const recordType = (keyType: 'string' | 'number', valueType: TypeExpression) => genericType('Record', predefinedType(keyType), unionType([valueType, predefinedType('undefined')]));

const constantTable = (name: string, type: TypeExpression, value: ValueExpression, comment?: readonly string[]): ConstantItem => ({
	kind: 'constant',
	name,
	exported: false,
	type,
	value,
	...(comment === undefined ? {} : { comment })
});

class TableMarks {
	readonly #groups: (readonly (DeclaredItem | TextBlockItem)[])[] = [];

	mark(group: readonly (DeclaredItem | TextBlockItem)[]): string {
		return `\u0000${this.#groups.push(group) - 1}`;
	}

	items(lines: readonly string[]): (DeclaredItem | TextBlockItem)[] {
		const items: (DeclaredItem | TextBlockItem)[] = [];
		let text: string[] = [];
		const flush = () => {
			if (text.some((line) => line !== '')) items.push({ kind: 'text', site: 'coercer text', text: text.join('\n') });
			text = [];
		};
		for (const line of lines) {
			if (!line.startsWith('\u0000')) {
				text.push(line);
				continue;
			}
			flush();
			items.push(...this.#groups[Number(line.slice(1))]!);
		}
		flush();
		return items;
	}
}

function internedKindTables(tables: InternedKindTables): (ConstantItem | TextBlockItem)[] {
	const all = [
		...[...tables.named].map(([name, kinds]) => constantTable(name, KIND_LIST_TYPE, stringList(kinds))),
		...tables.kinds.map((kinds, i) => constantTable(`_K${i}`, KIND_LIST_TYPE, stringList(kinds))),
		...tables.sites.map((pairs, i) => constantTable(`_S${i}`, SITE_MAP_TYPE, newValue(nameValue('Map'), arrayValue(pairs.map((pair) => stringList(pair))))))
	];
	const heading = 'Interned resolver kind lists (dedup)';
	const [first, ...rest] = all;
	const constants = first === undefined ? [] : [{ ...first, comment: [heading] }, ...rest];
	const members = tables.members.map((literal, i) => `function _members${i}(): readonly (readonly [string, number])[] {\n  return ${literal};\n}`);
	if (members.length === 0) return constants;
	const text = [...(first === undefined ? [`// ${heading}`] : []), ...members].join('\n');
	return [...constants, { kind: 'text', site: 'coercer text', text }];
}

type CoercerBlock = string | FunctionItem;

function functionItem(writer: string, { name, overloads, implementation, body }: FunctionDeclaration): FunctionItem {
	return { kind: 'function', name, writer, overloads: overloads.map(signatureInput), implementation: signatureInput(implementation), body };
}

export namespace from {
	export function leaf(
		output: CoercerBlock[],
		node: AssembledNode,
		ctx: InnerSideCtx,
		kindEntries: readonly KindEnumEntry[]
	): void {
		if (!node.rawFactoryName || !node.fromFunctionName) return;
		const form = leafFromForm(node);
		if (form === 'string') output.push(emitStringLikeFrom(node, numericLeafShape(node.kind, node), ctx, kindEntries));
		else if (form === 'keyword') output.push(emitKeywordFrom(node));
	}

	export function branch(
		output: CoercerBlock[],
		node: BranchLikeForFrom,
		ctx: InnerSideCtx,
		intern: KindInterner,
		kindEntries: readonly KindEnumEntry[]
	): void {
		output.push(...emitBranchFrom(node, ctx, intern, kindEntries));
	}

	export function separatedList(
		output: CoercerBlock[],
		node: AssembledList | AssembledAlias<AssembledList>,
		ctx: InnerSideCtx,
		intern: KindInterner,
		kindEntries: readonly KindEnumEntry[]
	): void {
		output.push(...emitSeparatedListFrom(node, kindEntries, ctx, intern));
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

function refuseSiblingLeadExpr(interior: string, siblings: readonly TriviaSibling[]): string {
	if (siblings.length === 0) return interior;
	const leads = siblings.map(
		(sibling) => `[${regexLiteral(sibling.lead)}, ${asciiJson(sibling.builder)}]`
	);
	return `refuseSiblingLead(${interior}, [${leads.join(', ')}])`;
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
		(sibling.texts ?? []).map((text) => tupleType([literalType(text), literalType(sibling.builder)]))
	);
	if (leads.length === 0) return undefined;
	const [open] = fullForm.open.texts;
	const [close] = fullForm.close.texts;
	return genericType('SiblingLeadRefusal', typeIdentifier('I'), literalType(open!), literalType(close!), tupleType(leads));
}

function hoistedSlotDefault(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | null {
	return wrapperChainOfSlot(nodeMap, slot) === undefined ? emptyDefaultOf(slot, nodeMap, kindEntries, 'F.') : null;
}

function givenWhereOnlyTheListStands({ wrappers, holder, kind, forms }: NonNullable<ReturnType<typeof hoistedListKind>>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	if (forms?.length !== 0 || wrappers.length !== 1) return 'value';
	const [own, list] = [wrappers[0]!, kind].map((node) => kindDiscriminantCheck(node.kind, kindEntries, nodeMap));
	return `taggedContent(value, ${asciiJson(holder.propertyName)}, ${own}, ${list})`;
}

function emitBranchFrom(
	node: FormChildForFrom | AssembledAlias<FormChildForFrom>,
	ctx: InnerSideCtx,
	intern: KindInterner,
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
			intern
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
	const resolvers: FunctionItem[] = [];
	const returnType = factoryReturnTypeExpr(factory);
	const soleField = resolveSingleFieldFactorySlot(node, nodeMap);
	const canDirectFactoryCall = soleField && fromBareInput(node, nodeMap) === 'value';
	const { inputType, inputOptional } = buildBranchSignatureParts(node, factory, opt);
	const resolverSlots = slots;
	for (const f of resolverSlots) {
		const hoisted = wrapperChainOfSlot(nodeMap, f) !== undefined;
		const listed = hoisted ? hoistedListKind(node, f, nodeMap) : undefined;
		const given = listed === undefined ? 'value' : givenWhereOnlyTheListStands(listed, nodeMap, kindEntries);
		const body = resolveFieldCall(given, f, isMultiple(f), ctx, intern, true, undefined, kindEntries, typeName);
		const configType = (name: 'LooseConfig' | 'Config'): TypeExpression => lookupType(qualifiedIdentifier(`T.${typeName}`, name), literalType(f.propertyName));
		// `input` being optional (argumentOptional) only ever leaves ONE
		// required field forwarding to an empty-constructible target — the
		// call site passes it as `input?.<key>`, so its own resolver has to
		// accept the `undefined` that reaches it too, even though the field
		// itself is required within a config that IS provided.
		const valueType = inputOptional && isRequired(f) ? unionType([configType('LooseConfig'), predefinedType('undefined')]) : configType('LooseConfig');
		const resolver = (result: TypeExpression, statement: string): FunctionItem =>
			functionItem('field resolver', {
				name: fieldResolverName(typeName, f),
				overloads: [],
				implementation: { typeParams: [], params: [{ label: 'value', type: valueType }], returnType: result },
				body: [`  return ${statement};`]
			});
		if (hoisted) {
			const list = listed?.kind.fromFunctionName;
			const givenWhole = listed !== undefined && nestsInArray(listed.kind, nodeMap) && !holdsOwnKind(listed.kind, nodeMap);
			const itemsGiven = givenWhole ? `value as unknown as Parameters<typeof ${list}>[0]` : `...(value as unknown as Parameters<typeof ${list}>)`;
			const items = listed?.wrappers.reduceRight((inner, wrapper) => `F.${wrapper.rawFactoryName}(${inner})`, `${list}(${itemsGiven})`);
			const config = configType('Config');
			resolvers.push(resolver(config, `${items === undefined ? body : `(Array.isArray(value) && value.length > 0 ? ${items} : ${body})`} as unknown as ${typeText(config)}`));
			continue;
		}
		const admitted = genericType('Admit', lookupType(qualifiedIdentifier('T', typeName), literalType(f.storageKey)));
		if (needsNonEmptyHoist(f, nodeMap)) {
			resolvers.push(resolver(admitted, `${body} as ${typeText(admitted)}`));
		} else {
			const shape = numericSlotShape(f);
			resolvers.push(resolver(admitted, shape === undefined ? body : `${numberInputTest('value')} ? numberText(${numberTextArgs(shape)}, value) : ${body}`));
		}
	}
	const resolverFor = new Set(resolverSlots.map((f) => f.propertyName));
	const fieldValue = (f: AssembledNonterminal, valueExpr: string): string =>
		resolverFor.has(f.propertyName)
			? `${fieldResolverName(typeName, f)}(${valueExpr})`
			: resolveFieldCall(valueExpr, f, isMultiple(f), ctx, intern, true, undefined, kindEntries, typeName);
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
	const foldBuilt = spelledType === undefined ? foldBuiltType(node, { shape: canDirectFactoryCall ? 'value' : 'config', param: 'I' }, nodeMap, kindEntries) : undefined;
	const spreadTarget = canDirectFactoryCall ? listSpreadTarget(node, nodeMap, kindEntries) : null;
	const bound = printTypeExpression(qualifiedIdentifier(`T.${typeName}`, 'Bound'));
	const asBound = foldBuilt === undefined || spreadTarget === null ? '' : ` as unknown as ${bound}`;
	const spreadShadow = spreadTarget === null ? undefined : coercerShadow(nodeMap.nodes.get(spreadTarget)!, nodeMap, kindEntries, false);
	const shadowed = coercerShadow(node, nodeMap, kindEntries, true);
	const shadowOnly = coercerShadow(node, nodeMap, kindEntries, false);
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
		const declaration = { name: fn, overloads: [...leading, ...publicOverloads], implementation, body };
		return foldBuilt === undefined
			? functionItem('branch', declaration)
			: functionText({ ...declaration, implementation: { ...implementation, returnType: qualifiedIdentifier(`T.${typeName}`, 'Bound') } });
	};
	let declare = (body: readonly string[]): CoercerBlock =>
		config === undefined
			? declareWith(emptyOverloads(ctx, node.kind), signature, body)
			: functionItem('branch', seatFunction(ctx, node.kind, fn, [config], { params: [{ label: 'input', optional: opt === '?', type: looseType(node.typeName) }], returnType: widest, body }));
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
		const spreadStorage = storageNodeOf(spreadNode);
		const spreadBuilt = foldBuiltType(node, { shape: 'items', param: 'A', options: spreadStorage instanceof AssembledList && listHasOptions(spreadStorage), keyed: true }, nodeMap, kindEntries);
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
	const body: string[] = [];
	const ownKeys = spellingKeysOf(nodeStorage);
	const ownKeysArg = ownKeys.length === 0 ? '' : `, ${intern(ownKeys)}`;
	if (spellingType !== undefined) {
		const ownGuard = canDirectFactoryCall
			? `_isConfigBag(input) && isWrapperConfig(input, ${asciiJson(soleField.propertyName)}, ${kindDiscriminantCheck(node.kind, kindEntries, nodeMap)}${ownKeysArg})`
			: '_isConfigBag(input)';
		body.push(...ownOptionReads(node.kind, ownKeys, 'input', 'options', '  ', ownGuard));
	}
	const bareContent = canDirectFactoryCall ? undefined : lexedContentSlot(node);
	const bareInterior = canDirectFactoryCall || slots.length === 0 ? undefined : bareInteriorText(node.kind, node);
	const cfg = bareContent === undefined && bareInterior === undefined ? 'input' : '_cfg';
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
		} else {
			const bareKind =
				bareInterior !== undefined
					? (bareInterior.number ?? 'text')
					: bareContent === undefined
						? false
						: (numericSlotShape(bareContent) ?? 'text');
			emitBranchUntypedNodePassthrough(body, inputOptional, typeName, returnOwnNode(node, returnType, kindEntries, nodeMap), bareKind);
			body.push(...admitStatement(node.kind, nodeMap, kindEntries, '[input]', 'config'));
		}
		if (bareInterior !== undefined) {
			const shape = bareInterior.number;
			const text = shape === undefined ? 'input' : `numberText(${numberTextArgs(shape)}, input)`;
			body.push(
				`  const _cfg = (typeof input === 'string'${shape === undefined ? '' : ` || ${numberInputTest('input')}`} ? lexedConfig(${text}, TOKEN_INTERIORS[${asciiJson(node.kind)}], ${asciiJson(node.kind)}) : input) as T.${typeName}.LooseConfig;`
			);
		}
		if (bareContent !== undefined) {
			const bareShape = numericSlotShape(bareContent);
			body.push(
				`  const _cfg = (typeof input === 'string'${bareShape === undefined ? '' : ` || ${numberInputTest('input')}`} ? { ${bareContent.propertyName}: input } : input) as T.${typeName}.LooseConfig;`
			);
		}
		if (canDirectFactoryCall) {
			const soleGuard = interiorSlotGuards(node.kind, node).find((guard) => guard.slot === soleField.name);
			if (fullForm !== undefined && spelled.length > 0) {
				const alternatives = (texts: readonly string[]) =>
					`[${texts.map((text) => asciiJson(text)).join(', ')}] as const`;
				body.push(
					`  const _spelled = typeof input === 'string' ? spelledForm(input, ${alternatives(fullForm.open.texts)}, ${alternatives(fullForm.close.texts)}) : undefined;`
				);
			}
			const bare =
				fullForm === undefined
					? 'input'
					: spelled.length > 0
						? `(_spelled === undefined ? input : ${isRequired(soleField) ? '_spelled.interior' : "_spelled.interior === '' ? undefined : _spelled.interior"})`
						: `(typeof input === 'string' ? ${refuseSiblingLeadExpr(`spelledInterior(input, ${asciiJson(fullForm.open.texts[0])}, ${asciiJson(fullForm.close.texts[0])}${soleGuard === undefined ? '' : `, F.${soleGuard.constName}`})`, siblings)} : input)`;
			const callOptions =
				spelled.length === 0
					? optionsArg
					: `, _spelled === undefined ? options : { ...options, ${spelled.map(([side, slot]) => `${slot.propertyName}: options?.${slot.propertyName} ?? _spelled.${side}`).join(', ')} }`;
			const wrapperGuard = `isWrapperConfig(input, ${asciiJson(soleField.propertyName)}, ${kindDiscriminantCheck(node.kind, kindEntries, nodeMap)}${ownKeysArg})`;
			body.push(...admitStatement(node.kind, nodeMap, kindEntries, '[input]', 'wrapper').map((line) => `  if (currentHandle()?.admit !== undefined && ${wrapperGuard}) ${line.trimStart()}`));
			const inputExpr = `configFieldOr(input, ${asciiJson(soleField.propertyName)}, () => ${bare}, ${kindDiscriminantCheck(node.kind, kindEntries, nodeMap)}${ownKeysArg})`;
			const soleShape = numericSlotShape(soleField);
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
			const forwardedChild =
				forwardedTarget === undefined
					? ''
					: registeredSlots(storageNodeOf(forwardedTarget)).length === 0
						? `coerceTo${forwardedTarget.typeName}((_child) as T.${forwardedTarget.typeName}.Loose, ...options)`
						: `(_resolveByKind(${asciiJson(forwardedTarget.kind)}, _child as _LooseFieldInput, options[0]) as ReturnType<_FromMap[${asciiJson(forwardedTarget.kind)}]>)`;
			const resolved =
				forwardedTarget === undefined
					? resolveFieldCall(numeric ? '_value' : inputExpr, soleField, isMultiple(soleField), ctx, intern, true, undefined, kindEntries, typeName)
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
				const call = fieldValue(f, access);
				const emptyDefault = hoistedSlotDefault(f, nodeMap, kindEntries);
				return `${f.propertyName}: ${emptyDefault ? `${call} ?? ${emptyDefault}` : call}`;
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
			classifyFactoryShape(node, nodeMap) === 'nullary'
				? `  return ${factory}();`
				: `  return ${factory}(input as Parameters<typeof ${factory}>[0]${optionsArg});`
		);
	}
	const coercer = declare(body);
	return [...resolvers, coercer];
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

function assertItemConfigApart(kind: string, slot: AssembledNonterminal, optionKeys: readonly string[], nodeMap: NodeMap): void {
	const { branchKinds } = slotResolverKinds(slot, nodeMap);
	const item = branchKinds.length === 1 ? nodeMap.nodes.get(branchKinds[0]!) : undefined;
	const itemStorage = item === undefined ? undefined : storageNodeOf(item);
	if (item === undefined || !(itemStorage instanceof AbstractAssembledCompound) || holdsOwnKind(nodeMap.nodes.get(kind), nodeMap)) return;
	const shared = itemStorage.slots.map((held) => held.propertyName).find((key) => key === slot.propertyName || optionKeys.includes(key));
	if (shared === undefined) return;
	throw emitShapeFailure({
		code: 'list-item-shares-key',
		ownerKind: kind,
		slotName: slot.propertyName,
		message: `${kind}: the one item kind with a config, '${item.kind}', has a key '${shared}', which is the list's own; a config with that key could be the list or one item`,
		proposal: `name the slot '${shared}' of '${item.kind}' otherwise`
	});
}

function emitRestParamFromResolver(
	fn: string,
	factory: string,
	tName: string,
	elementType: string,
	kind: string,
	kindEntries: readonly KindEnumEntry[],
	ctx: InnerSideCtx,
	listKey: string,
	itemSlot: AssembledNonterminal | undefined,
	buildCallExpr: (varExpr: string) => string,
	leadingOptions?: LeadingOptions
): CoercerBlock {
	const { nodeMap } = ctx;
	const typeCheck = kindDiscriminantCheck(kind, kindEntries, nodeMap);
	const source = leadingOptions === undefined ? 'input' : '_rest';
	const split = leadingOptions === undefined ? [] : leadingOptionsSplit(leadingOptions, source, 'readonly unknown[]', 'input');
	const hasNumericDiscriminant = findOwnKindEntry(kindEntries, kind) !== undefined;
	const optionKeys = leadingOptions === undefined ? '' : `, ${asciiJson(leadingOptions.keys)}`;
	const listKeyArg = asciiJson(listKey);
	const admit = admitStatement(kind, nodeMap, kindEntries, 'input', 'config');
	const looseArgs = qualifiedIdentifier(tName, 'LooseArgs');
	const node = nodeMap.nodes.get(kind);
	const listStorage = node === undefined ? undefined : storageNodeOf(node);
	const canonical = listStorage instanceof AssembledList && listStorage.slots.length === 1 ? canonicalSeparatedListField(listStorage) : undefined;
	const foldBuilt =
		node === undefined || canonical === undefined
			? undefined
			: foldBuiltType(node, { shape: 'items', param: 'A', options: leadingOptions !== undefined, keyed: true }, nodeMap, kindEntries);
	const bound = qualifiedIdentifier(tName, 'Bound');
	const returnType = foldBuilt === undefined ? factoryReturnTypeExpr(factory) : printTypeExpression(bound);
	const built = foldBuilt === undefined ? buildCallExpr('_elems') : `${buildCallExpr('_elems')} as unknown as ${returnType}`;
	const items = [
		`  if (${source}.length === 1 && isWrapperConfig(${source}[0], ${listKeyArg}, ${typeCheck}${optionKeys})) return (${fn} as (...args: readonly unknown[]) => ${returnType})(...configArguments(${source}[0], ${listKeyArg}${optionKeys}${leadingOptions === undefined ? '' : ', options'}));`,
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
	const sameKind = leadingOptions === undefined ? `${source}[0]` : `withOptions(${source}[0], options)`;
	return seat([
		...admit,
		...split,
		`  if (${source}.length === 1 && isNodeOfKind(${source}[0], ${typeCheck})) return ${sameKind} as unknown as ${returnType};`,
		...items,
		`  return ${built};`
	]);
}

function emitRepeatedChildrenFrom(
	fn: string,
	factory: string,
	tName: string,
	elementType: string,
	slot: AssembledNonterminal,
	kind: string,
	kindEntries: readonly KindEnumEntry[],
	ctx: InnerSideCtx,
	intern: KindInterner,
	leadingOptions?: LeadingOptions
): CoercerBlock {
	const { nodeMap } = ctx;
	const resolvable = resolvesLooseInput(slot, nodeMap);
	const call = (spread: string): string =>
		leadingOptions === undefined
			? `${factory}(...(${spread} as unknown as Parameters<typeof ${factory}>))`
			: `(${factory} as (...args: unknown[]) => ${factoryReturnTypeExpr(factory)})(options, ...(${spread} as readonly unknown[]))`;
	assertItemConfigApart(kind, slot, leadingOptions?.keys ?? [], nodeMap);
	return emitRestParamFromResolver(
		fn,
		factory,
		tName,
		resolvable ? looseElementType(elementType, slot, nodeMap) : elementType,
		kind,
		kindEntries,
		ctx,
		slot.propertyName,
		slot,
		(varExpr) => call(resolvable ? resolveFieldCall(varExpr, slot, true, ctx, intern, false, elementType, kindEntries, nodeMap.nodes.get(kind)!.typeName) : varExpr),
		leadingOptions
	);
}

function emitSingularChildrenFrom(
	fn: string,
	factory: string,
	tName: string,
	elementType: string,
	slot: AssembledNonterminal,
	intern: KindInterner,
	kind: string,
	kindEntries: readonly KindEnumEntry[],
	ctx: InnerSideCtx,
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
		`  return ${factory}(${
			resolvesLooseInput(slot, nodeMap)
				? resolveFieldCall('input', slot, false, ctx, intern, false, elementType, kindEntries, nodeMap.nodes.get(kind)!.typeName)
				: `input as Parameters<typeof ${factory}>[0]`
		});`
	], { slot, kindEntries });
}

function optionalConfigCoercer(ctx: InnerSideCtx, kind: string, fn: string, input: string, returnType: TypeExpression, body: readonly string[], slot?: { readonly slot: AssembledNonterminal; readonly kindEntries: readonly KindEnumEntry[] }): CoercerBlock {
	const { nodeMap } = ctx;
	const node = nodeMap.nodes.get(kind);
	const words = node === undefined ? undefined : shadowedWordsAt(node, slot?.slot, nodeMap, slot?.kindEntries ?? [], false);
	return functionItem('optional config', seatFunction(ctx, kind, fn, [refusingParam('input', input, { optional: true, loose: looseRefusal(nodeMap), ...(words === undefined ? {} : { words }) })], {
		params: [{ label: 'input', optional: true, type: input }],
		returnType,
		body
	}));
}

function emitChildrenFrom(
	node: ChildrenFromNode,
	kindEntries: readonly KindEnumEntry[],
	ctx: InnerSideCtx,
	intern: KindInterner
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
			elementType,
			facts.slot,
			node.kind,
			kindEntries,
			ctx,
			intern,
			node.leadingOptions
		);
	}
	return emitSingularChildrenFrom(
		fn,
		factory,
		tName,
		elementType,
		facts.slot,
		intern,
		node.kind,
		kindEntries,
		ctx,
		inputWiden
	);
}

function emitSeparatedListFrom(
	node: AssembledList | AssembledAlias<AssembledList>,
	kindEntries: readonly KindEnumEntry[],
	ctx: InnerSideCtx,
	intern: KindInterner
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
	const wrapperKind = surface.wrapper === undefined ? undefined : slotKindNames(contentSlot)[0];
	const elementSlot =
		(wrapperKind === undefined ? undefined : transparentWrapperContentSlot(wrapperKind, nodeMap)) ?? contentSlot;
	const wrapperKindExpr = wrapperKind === undefined ? 'undefined' : asciiJson(wrapperKind);
	const elementKinds = slotResolverKinds(elementSlot, nodeMap);
	const itemConfig = wrapperKind === undefined ? '' : `, ${asciiJson([wrapperKind, ...elementKinds.branchKinds])}, ${asciiJson(elementSlot.propertyName)}`;
	const tagKinds = [...new Set([...(wrapperKind === undefined ? [] : [wrapperKind]), ...elementKinds.leafKinds, ...elementKinds.branchKinds])];
	const resolvable = resolvesLooseInput(elementSlot, nodeMap);
	const resolvedElements = (varExpr: string): string =>
		resolvable ? resolveFieldCall(varExpr, elementSlot, true, ctx, intern, false, elemType, kindEntries, node.typeName) : varExpr;

	const elementsType = nodeStorage.nonEmpty ? `NonEmptyArray<Admit<${elemType}>>` : `Admit<${elemType}>[]`;
	const spreadElements = (varExpr: string): string => `...(${varExpr} as unknown as ${elementsType})`;

	const listElements = (varExpr: string): string =>
		`_listElements(${varExpr}, ${wrapperKindExpr}, (els) => ${resolvedElements('els')}, ${asciiJson(tagKinds)}${itemConfig})`;
	const leadingOptions: LeadingOptions | undefined =
		surface.optionsType === undefined ? undefined : { type: surface.optionsType, keys: listOptionKeys(surface) };
	assertItemConfigApart(node.kind, contentSlot, leadingOptions?.keys ?? [], nodeMap);

	return [emitRestParamFromResolver(
		fn,
		factory,
		tName,
		elemType,
		node.kind,
		kindEntries,
		ctx,
		contentSlot.propertyName,
		nodeStorage instanceof AssembledList && nodeStorage.slots.length === 1 ? nodeStorage.slots[0] : undefined,
		(varExpr) =>
			leadingOptions === undefined
				? `${factory}(${spreadElements(listElements(varExpr))})`
				: `(${factory} as (...args: unknown[]) => ${factoryReturnTypeExpr(factory)})(options, ${spreadElements(listElements(varExpr))})`,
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

function emitStringLikeFrom(node: LeafFromNode, shape: NumberShape | undefined, ctx: InnerSideCtx, kindEntries: readonly KindEnumEntry[]): FunctionItem {
	const { nodeMap } = ctx;
	const factory = `F.${node.rawFactoryName!}`;
	const returnType = factoryReturnTypeExpr(factory);
	const input = looseType(node.typeName);
	return functionItem('leaf text', seatFunction(ctx, node.kind, node.fromFunctionName!, [refusingParam('input', input, { loose: looseRefusal(nodeMap) })], {
		params: [{ label: 'input', type: input }],
		returnType: factoryReturnType(factory),
		body: [
			`  if (typeof input !== 'string'${shape === undefined ? '' : ` && !${numberInputTest('input')}`}) ${returnOwnNode(node, returnType, kindEntries, nodeMap)}`,
			`  return ${factory}(input as Parameters<typeof ${factory}>[0]);`
		]
	}));
}

function emitKeywordFrom(node: LeafFromNode): FunctionItem {
	const factory = `F.${node.rawFactoryName!}`;
	return {
		kind: 'function',
		name: node.fromFunctionName!,
		writer: 'keyword',
		overloads: [],
		implementation: { parameters: [{ name: '_input', optional: true, type: qualifiedIdentifier(`T.${node.typeName}`, 'Loose') }], returnType: typeofType(factory) },
		body: [`  return ${factory};`]
	};
}

interface KindInterner {
	(kinds: readonly string[]): string;
	readonly site: (refused: ReadonlyMap<string, string>) => string;
	readonly members: (pairs: readonly (readonly [string, number])[]) => string;
}

function buildSingleKindFastPath(
	prop: string,
	leafKinds: string[],
	branchKinds: string[],
	altKindExprs: readonly string[],
	fieldMultiple: boolean,
	elementType?: string,
	emptyIsAbsent = false,
	site?: string
): string | undefined {
	const total = leafKinds.length + branchKinds.length;
	if (total !== 1) return undefined;
	const kindName = leafKinds[0] ?? branchKinds[0]!;
	const isLeaf = leafKinds.length === 1;
	const specialized = fieldMultiple
		? isLeaf
			? '_resolveManyLeaf'
			: '_resolveManyBranch'
		: isLeaf
			? '_resolveOneLeaf'
			: '_resolveOneBranch';
	const tArg = elementType ? `<${elementType}>` : '';
	const altArg = !isLeaf && altKindExprs.length > 0 ? `, [${altKindExprs.join(', ')}]` : '';
	const optionalArg =
		specialized === '_resolveOneBranch' && emptyIsAbsent ? `${altArg === '' ? ', undefined' : ''}, true` : '';
	const siteArg = isLeaf && site !== undefined ? `, ${site}` : '';
	return `${specialized}${tArg}(${prop}, ${asciiJson(kindName)}${altArg}${optionalArg}${siteArg})`;
}

function altKindDiscriminants(
	tokenKinds: readonly string[],
	values: readonly NodeOrTerminal[],
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string[] {
	return tokenKinds.map((t) => {
		const stampedId = values.find(
			(v) => isNodeRef(v) && storageKindOfRef(v.node) === t && v.storageKindId !== undefined
		)?.storageKindId;
		const stamped =
			stampedId !== undefined
				? kindDiscriminantExprForId(stampedId, kindEntries)
				: undefined;
		return stamped ?? kindDiscriminantCheck(t, kindEntries, nodeMap);
	});
}

function buildInternedArrayResolverCall(
	prop: string,
	leafKinds: string[],
	branchKinds: string[],
	fieldMultiple: boolean,
	intern: KindInterner,
	elementType?: string,
	defaultArmKind?: string,
	site?: readonly string[],
	placer?: string,
	textList?: string
): string {
	const leafArr = intern(leafKinds);
	const branchArr = intern(branchKinds);
	const helper = fieldMultiple ? '_resolveMany' : '_resolveOne';
	const tArg = elementType ? `<${elementType}>` : '';
	const given = [defaultArmKind === undefined ? undefined : asciiJson(defaultArmKind), site?.[0], site?.[1], site?.[2], placer === undefined ? undefined : `RawBuilders.${placer}`, textList === undefined ? undefined : asciiJson(textList)];
	const args = given.slice(0, given.findLastIndex((arg) => arg !== undefined) + 1).map((arg) => arg ?? 'undefined');
	return `${helper}${tArg}(${[prop, leafArr, branchArr, ...args].join(', ')})`;
}

function resolveFieldCall(
	prop: string,
	field: { values: readonly NodeOrTerminal[] },
	fieldMultiple: boolean,
	ctx: InnerSideCtx,
	intern: KindInterner,
	applyKeywordPresence: boolean,
	elementTypeOverride: string | undefined,
	kindEntries: readonly KindEnumEntry[],
	owner: string
): string {
	const { nodeMap } = ctx;
	if (applyKeywordPresence) {
		const kwCall = keywordPresenceResolverCall(prop, field, nodeMap);
		if (kwCall !== undefined) return kwCall;
	}

	const storageInfo = 'name' in field ? resolveFieldStorageInfo(field as AssembledNonterminal, nodeMap) : undefined;
	const keywords =
		storageInfo?.kind === 'mixedEnum'
			? keywordArmTextMapExpr(field as AssembledNonterminal, nodeMap, kindEntries)
			: '[]';
	if (keywords === '[]')
		return storedFieldCall(prop, field, storageInfo, fieldMultiple, ctx, intern, elementTypeOverride, kindEntries, owner);
	if (!fieldMultiple) {
		const resolved = storedFieldCall(
			prop,
			field,
			storageInfo,
			false,
			ctx,
			intern,
			elementTypeOverride,
			kindEntries,
			owner
		);
		return `_keywordOr(${prop}, ${keywords}, () => ${resolved})`;
	}
	const element = storedFieldCall('_e', field, storageInfo, false, ctx, intern, elementTypeOverride, kindEntries, owner);
	return `listStorage(${prop} == null ? [] : Array.isArray(${prop}) ? ${prop} : [${prop}], (_e: _LooseFieldInput) => _keywordOf(_e, ${keywords}) ?? ${element})`;
}

function takesNumber(kinds: readonly string[], nodeMap: NodeMap): boolean {
	return kinds.some((kind) => {
		const node = nodeMap.nodes.get(kind);
		return node !== undefined && kindNumberShape(kind, node) !== undefined;
	});
}

function listOfTextAt(slot: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | undefined {
	const list = arrayKindAt(slot, nodeMap)?.kind;
	const items = list === undefined ? undefined : kindsTakenAsItem(list, nodeMap);
	return rankedTextChecks(nodeMap, kindEntries).some(({ kind }) => items?.has(kind)) ? list : undefined;
}

function storedFieldCall(
	prop: string,
	field: { values: readonly NodeOrTerminal[] },
	storageInfo: FieldStorageInfo | undefined,
	fieldMultiple: boolean,
	ctx: InnerSideCtx,
	intern: KindInterner,
	elementTypeOverride: string | undefined,
	kindEntries: readonly KindEnumEntry[],
	owner: string
): string {
	const { nodeMap } = ctx;
	const { leafKinds, branchKinds, tokenKinds } = slotResolverKinds(field, nodeMap);
	const slot = 'name' in field ? (field as AssembledNonterminal) : undefined;
	const refused = slot === undefined ? undefined : wordSiteOf(slot, nodeMap, kindEntries);
	const pairs = slot === undefined ? [] : shadowedTextIdPairs(slot, nodeMap, kindEntries);
	const site =
		refused === undefined && pairs.length === 0
			? undefined
			: [refused === undefined ? 'undefined' : intern.site(refused), asciiJson(`${owner}.${slot!.propertyName}`), ...(pairs.length === 0 ? [] : [intern.members(pairs)])];

	const elementType =
		elementTypeOverride ?? ('name' in field ? fieldElementType(field as AssembledNonterminal, nodeMap, kindEntries) : undefined);

	const emptyIsAbsent = slot !== undefined && emptyArrayIsAbsent(slot, ctx, kindEntries);
	const callFor = (value: string): string =>
		buildSingleKindFastPath(
			value,
			leafKinds,
			branchKinds,
			[
				...altKindDiscriminants(tokenKinds, field.values, nodeMap, kindEntries),
				...(storageInfo?.kind === 'kindEnum' || storageInfo?.kind === 'mixedEnum'
					? kindEnumMemberDiscriminants(field as AssembledNonterminal, nodeMap, kindEntries)
					: []),
				...('name' in field ? splicedEnvelopeKindExprs(field as AssembledNonterminal, nodeMap, kindEntries) : [])
			],
			fieldMultiple,
			elementType,
			emptyIsAbsent,
			site?.join(', ')
		) ??
		buildInternedArrayResolverCall(
			emptyIsAbsent ? `_filled(${value})` : value,
			leafKinds,
			branchKinds,
			fieldMultiple,
			intern,
			elementType,
			defaultArmKindOf(field, nodeMap),
			site,
			slot === undefined ? undefined : placerAt(slot, nodeMap),
			slot === undefined ? undefined : listOfTextAt(slot, nodeMap, kindEntries)
		);
	const baseCall = callFor(prop);
	if (storageInfo?.kind !== 'kindEnum' && storageInfo?.kind !== 'mixedEnum') return baseCall;
	const coercion =
		storageInfo.kind === 'kindEnum' && !storageInfo.spelled
			? { helper: 'memberStorage', args: `, ${asciiJson(`${owner}.${(field as AssembledNonterminal).propertyName}`)}`, typed: true }
			: slotStorageCoercion(field as AssembledNonterminal, nodeMap, kindEntries, true, storageInfo);
	const tokenIds = takesNumber([...leafKinds, ...branchKinds], nodeMap) ? [] : altKindDiscriminants(tokenKinds, field.values, nodeMap, kindEntries);
	const stored = `[${[...new Set([...kindEnumMemberDiscriminants(field as AssembledNonterminal, nodeMap, kindEntries), ...tokenIds])].join(', ')}]`;
	const resolved = fieldMultiple
		? `_resolveKindEnumItems(${prop}, ${stored}, (_v) => ${callFor('_v')})`
		: storageInfo.kind === 'kindEnum'
			? `_resolveKindEnumScalar(${prop}, () => ${baseCall})`
			: `_resolveKindEnum(${prop}, ${stored}, () => ${baseCall})`;
	const storedKind =
		storageInfo.kind === 'kindEnum' && !fieldMultiple ? kindEnumMemberDiscriminants(field as AssembledNonterminal, nodeMap, kindEntries).join(' | ') : undefined;
	return storageCallExpr(resolved, coercion, fieldMultiple, storedKind, fieldMultiple && hasOptionalElements(field));
}

function keywordPresenceResolverCall(
	prop: string,
	field: { values: readonly NodeOrTerminal[] },
	nodeMap: NodeMap
): string | undefined {
	const kw = keywordPresenceKind(field as AssembledNonterminal, nodeMap);
	if (kw === null) return undefined;
	if (kw === 'boolean') return `_resolveBooleanKeyword(${prop})`;
	if (kw === 'count') return prop;
	return `_resolveBitflag(${prop})`;
}

interface LeafRegistry {
	readonly entries: readonly ObjectValueMember[];
	readonly textChecks: readonly TextKindCheck[];
}

export function leafTextChecks(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly TextKindCheck[] {
	return buildLeafRegistryEntries(nodeMap, kindEntries).textChecks;
}

function buildLeafRegistryEntries(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): LeafRegistry {
	const registryEntries: ObjectValueMember[] = [];
	const row = (kind: string, members: readonly (readonly [string, ValueExpression])[]) => registryEntries.push({ key: kind, value: objectValue(members.map(([key, value]) => ({ key, value })), false) });
	for (const entry of builtFromText(nodeMap, kindEntries)) {
		const { kind, node } = entry;
		const factory = dottedValue('F', node.rawFactoryName!);
		switch (entry.form) {
			case 'fixed':
				row(kind, [['values', stringList([storageNodeOf(entry.node).text!])], ['factory', arrowValue([], factory)]]);
				break;
			case 'affixed':
				row(kind, [['factory', arrowValue([{ name: 'content', type: 'string' }], callValue(nameValue('_resolveByKind'), stringValue(kind), nameValue('content')))]]);
				break;
			case 'interior': {
				const shape = classifyFactoryShape(node, nodeMap);
				const config = `lexedConfig(text, TOKEN_INTERIORS[${asciiJson(kind)}], ${asciiJson(kind)})`;
				const registered = registeredSlots(storageNodeOf(node));
				const spelling = registered.length === 0 ? '' : `, { ${registered.map((slot) => `${slot.propertyName}: cfg[${asciiJson(slot.propertyName)}]`).join(', ')} } as never`;
				const configSlot = entry.interior.slots.find((slot) => !slot.flag && !registered.some((r) => r.propertyName === slot.propertyName));
				const arg = shape === 'direct' ? `cfg[${asciiJson(configSlot!.propertyName)}] as never` : 'cfg as never';
				row(kind, [
					['pattern', callValue(nameValue('interiorPattern'), subscriptValue(nameValue('TOKEN_INTERIORS'), stringValue(kind)))],
					['factory', verbatimValue(`(text: string) => { const cfg = ${config}; return F.${node.rawFactoryName}(${arg}${spelling}); }`)]
				]);
				break;
			}
			case 'stored': {
				const maker = wordMakerOf(node, nodeMap);
				row(kind, [['pattern', dottedValue('F', entry.guard.constName)], ['factory', factory], ...(maker === undefined ? [] : [['word', dottedValue('F', maker)] as const])]);
				break;
			}
		}
	}
	const textChecks = rankedTextChecks(nodeMap, kindEntries);
	for (const { kind } of textChecks) {
		if (findKindEntry(kindEntries, kind)?.lexicalRank === undefined) throw new Error(`from: text kind '${kind}' has no lexical rank in the catalog`);
	}
	return { entries: registryEntries, textChecks };
}

function emitResolveByKindHelper(lines: string[]): void {
	lines.push('function _isFromKind(k: string): k is keyof _FromMap {');
	lines.push('  return k in _fromMap;');
	lines.push('}');
	lines.push('');
	lines.push('const _buildsFrom = (kind: string): boolean => _isFromKind(kind) || kind in _fromOptioned;');
	lines.push('');
	lines.push('function _fromOfTag(tag: unknown, candidates: readonly string[]): string {');
	lines.push('  const name = typeof tag === "number" ? KIND_NAMES.get(tag) : undefined;');
	lines.push('  if (name !== undefined && _buildsFrom(name) && candidates.some((c) => c === name || _BARE_ACCEPTS[c]?.has(tag as number) || _takesAsItem(c, name) || (candidates.length === 1 ? _takesBare(c, name) : _takesAlone(c, name)))) return name;');
	lines.push('  throw new Error(`the $type tag ${JSON.stringify(tag)} is not a kind id of [${candidates.join(", ")}]`);');
	lines.push('}');
	lines.push('');
	lines.push('function _resolveByName(kind: string, rest: _LooseFieldInput, options?: object, refused?: ReadonlyMap<string, string>, where?: string): unknown {');
	lines.push('  if (_isFromKind(kind)) return _resolveByKind(kind, rest, options, refused, where);');
	lines.push('  return _buildWithOptions(kind, rest, options ?? {});');
	lines.push('}');
	lines.push('');
	lines.push('function _splitTag(v: unknown): { readonly tag: unknown; readonly rest: _LooseFieldInput } | undefined {');
	lines.push('  if (typeof v !== "object" || v === null || Array.isArray(v) || isNodeValue(v) || !("$type" in v)) return undefined;');
	lines.push('  return { tag: (v as Record<string, unknown>)["$type"], rest: v };');
	lines.push('}');
	lines.push('');
	lines.push('function _defined(options: object): Record<string, unknown> {');
	lines.push('  return Object.fromEntries(Object.entries(options).filter(([, v]) => v !== undefined));');
	lines.push('}');
	lines.push('');
	lines.push('function _strayKeys(value: object, kinds: readonly string[]): string[] {');
	lines.push('  const known = new Set(kinds.flatMap((kind) => _slotKeys[kind] ?? []));');
	lines.push('  return Object.keys(value).filter((key) => !key.startsWith("$") && !known.has(key));');
	lines.push('}');
	lines.push('');
	lines.push('function _isConfigBag(v: unknown): v is Record<string, unknown> {');
	lines.push('  return typeof v === "object" && v !== null && !Array.isArray(v) && !isNodeValue(v);');
	lines.push('}');
	lines.push('');
	lines.push('function _builderInput(kind: string, rest: _LooseFieldInput): _LooseFieldInput {');
	lines.push('  if (!_isConfigBag(rest)) return _asContent(kind, rest);');
	lines.push('  if (!("$type" in rest)) return rest;');
	lines.push('  const { $type: _tag, ...slots } = rest;');
	lines.push('  for (const key of _slotKeys[kind] ?? []) if (!Object.hasOwn(slots, key) && key in rest) slots[key] = rest[key];');
	lines.push('  return slots;');
	lines.push('}');
	lines.push('');
	lines.push('function _buildWithOptions(kind: string, rest: _LooseFieldInput, options: object): unknown {');
	lines.push('  const optioned = _fromOptioned[kind];');
	lines.push('  if (optioned === undefined) throw new TypeError(`${kind} takes no options: ${Object.keys(_defined(options)).join(", ")}`);');
	lines.push('  return optioned(_builderInput(kind, rest), options);');
	lines.push('}');
	lines.push('');
	lines.push('function _resolveByKind(');
	lines.push('  kind: keyof _FromMap,');
	lines.push('  rest: _LooseFieldInput,');
	lines.push('  options?: object,');
	lines.push('  refused?: ReadonlyMap<string, string>,');
	lines.push('  where?: string,');
	lines.push('): AnyUntypedNode | number {');
	lines.push('  const config = typeof rest === "object" && rest !== null && !Array.isArray(rest) && !isNodeValue(rest);');
	lines.push('  const text = kind in _leafRegistry && config ? (rest as { text?: unknown }).text : undefined;');
	lines.push('  if (typeof text === "string") return _buildGuardedText(text, kind, refused, where) as AnyUntypedNode | number;');
	lines.push('  if (options !== undefined && (kind in _fromOptioned || Object.keys(_defined(options)).length > 0)) return _buildWithOptions(kind, rest, options) as AnyUntypedNode | number;');
	lines.push('  const fn = _fromMap[kind] as (rest: _LooseFieldInput) => AnyUntypedNode | number;');
	lines.push('  if (!(kind in _leafRegistry) || !config) return fn(_builderInput(kind, rest));');
	lines.push('  if (_SLOTLESS_TEXT_KINDS.has(kind) || "text" in (rest as object)) throw new Error(`the ${kind} tag takes its text: { $type: <kind id>, text: "\\u2026" }`);');
	lines.push('  return fn(_builderInput(kind, rest));');
	lines.push('}');
	lines.push('');
}

interface ScalarResolution {
	readonly trueRef: string | undefined;
	readonly falseRef: string | undefined;
	readonly numeric: readonly (readonly [kind: string, integer: boolean, signed: boolean])[];
	readonly resolves: boolean;
}

function scalarResolutionOf(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ScalarResolution {
	const scalars = scalarLeafKinds(nodeMap);
	const numeric = numericLeafFacts(nodeMap);
	const booleanRef = (kind: string): string | undefined => {
		const entry = findKindEntry(kindEntries, kind);
		return entry === undefined ? undefined : kindIdRef(entry);
	};
	const trueRef = scalars.boolean === undefined ? undefined : booleanRef(scalars.boolean.trueKind);
	const falseRef = scalars.boolean === undefined ? undefined : booleanRef(scalars.boolean.falseKind);
	return {
		trueRef,
		falseRef,
		numeric,
		resolves: (trueRef !== undefined && falseRef !== undefined) || numeric.length > 0
	};
}

function bareRoutingTables(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ConstantItem[] {
	const idOf = (kind: string): number | undefined => findKindEntry(kindEntries, kind)?.id;
	const idStored: number[] = [];
	for (const [kind, node] of nodeMap.nodes) {
		const stored = storageNodeOf(node);
		if (stored.storage !== 'kindId' || stored instanceof AssembledEnum) continue;
		const id = idOf(kind);
		if (id !== undefined) idStored.push(id);
	}
	const enumsOfMember = new Map<number, string[]>();
	for (const [kind, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledEnum)) continue;
		for (const id of nodeStorage.resolvedKindIds) enumsOfMember.set(id, [...(enumsOfMember.get(id) ?? []), kind]);
	}
	const accepts: [string, number[]][] = [];
	for (const [kind, node] of nodeMap.nodes) {
		if (isFoldedCopy(node)) continue;
		const ids = storedIdsOf(kindsTakenBare(kind, nodeMap), nodeMap, kindEntries);
		if (ids.length > 0) accepts.push([kind, ids]);
	}
	const setOf = (ids: readonly number[]) => newValue(nameValue('Set'), arrayValue(ids.map(numberValue)));
	const idSet = genericType('ReadonlySet', predefinedType('number'));
	return [
		constantTable('_KIND_ID_STORED', idSet, setOf(idStored.sort((a, b) => a - b))),
		constantTable('_BARE_ACCEPTS', recordType('string', idSet), objectValue(accepts.map(([kind, ids]) => ({ key: kind, value: setOf(ids) })), false)),
		constantTable(
			'_ENUMS_OF_MEMBER',
			recordType('number', KIND_LIST_TYPE),
			objectValue([...enumsOfMember].sort((a, b) => a[0] - b[0]).map(([id, kinds]) => ({ key: String(id), value: stringList(kinds) })), false)
		)
	];
}

const UNRESOLVED_VALUE = 'typeof v === "object" || typeof v === "number" || typeof v === "bigint" || typeof v === "boolean"';

function emitScalarFallthrough(lines: string[]): void {
	lines.push('  if (typeof v === "boolean" || typeof v === "number" || typeof v === "bigint") {');
	lines.push('    const scalar = _resolveScalar(v);');
	lines.push('    if (scalar !== undefined) return scalar as Admit<T>;');
	lines.push('  }');
}

function storedNamesOf(kinds: ReadonlySet<string>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string[] {
	const ids = new Set(storedIdsOf(kinds, nodeMap, kindEntries));
	return [...new Set([...kinds, ...kindEntries.filter((entry) => ids.has(entry.id)).map((entry) => modelKindOfEntry(entry, kindEntries))])].sort();
}

function emitTakesHelper(lines: string[], name: string, takenBy: Iterable<readonly [holder: string, kinds: ReadonlySet<string>]>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], otherwise = 'false'): void {
	const holdersByKinds = new Map<string, string[]>();
	for (const [holder, kinds] of takenBy) {
		const node = nodeMap.nodes.get(holder);
		if (kinds.size === 0 || node?.fromFunctionName === undefined || isFoldedCopy(node)) continue;
		const cases = storedNamesOf(kinds, nodeMap, kindEntries).map((kind) => `        case ${asciiJson(kind)}:`).join('\n');
		holdersByKinds.set(cases, [...(holdersByKinds.get(cases) ?? []), holder]);
	}
	if (holdersByKinds.size === 0) {
		const unread = otherwise === 'false' ? '_' : '';
		lines.push(`function ${name}(${unread}holder: string, ${unread}kind: string | undefined): boolean {`, `  return ${otherwise};`, '}', '');
		return;
	}
	lines.push(`function ${name}(holder: string, kind: string | undefined): boolean {`, '  switch (holder) {');
	for (const [cases, holders] of holdersByKinds) {
		for (const holder of holders) lines.push(`    case ${asciiJson(holder)}:`);
		lines.push('      switch (kind) {', cases, '          return true;', '      }', `      return ${otherwise};`);
	}
	lines.push('    default:', `      return ${otherwise};`, '  }', '}', '');
}

function emitArmHelpers(lines: string[], nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): void {
	const slots = [...nodeMap.nodes.values()].flatMap((node) => storageNodeOf(node).slots);
	const defaults = new Set(slots.flatMap((slot) => defaultArmKindOf(slot, nodeMap) ?? []));
	const several = slots.filter((slot) => {
		const { leafKinds, branchKinds } = slotResolverKinds(slot, nodeMap);
		return leafKinds.length + branchKinds.length > 1;
	});
	const chosen = new Set(several.flatMap((slot) => slotResolverKinds(slot, nodeMap).branchKinds));
	const lists = new Set(several.flatMap((slot) => arrayKindAt(slot, nodeMap)?.kind ?? []));
	const asked = [...kindsTakenAlone(nodeMap)].filter(([kind]) => chosen.has(kind) || heldContentSlot(nodeMap.nodes.get(kind)!, nodeMap) !== undefined);
	emitTakesHelper(lines, '_takesAlone', asked, nodeMap, kindEntries);
	emitTakesHelper(lines, '_takesBare', [...nodeMap.nodes].map(([kind, node]) => [kind, kindsTakenByContent(node, nodeMap)] as const), nodeMap, kindEntries, '_takesAlone(holder, kind)');
	emitTakesHelper(lines, '_takesByDefault', [...defaults].map((kind) => [kind, kindsTakenByDefault(kind, nodeMap)] as const), nodeMap, kindEntries);
	emitTakesHelper(lines, '_givesWay', kindsGivingWay(nodeMap), nodeMap, kindEntries);
	emitTakesHelper(lines, '_takesAsItem', [...lists].map((kind) => [kind, kindsTakenAsItem(kind, nodeMap)] as const), nodeMap, kindEntries);
	lines.push('function _asContent(holder: string, v: _LooseFieldInput): _LooseFieldInput {');
	lines.push('  if (v === undefined || v === null || Array.isArray(v)) return v;');
	lines.push('  switch (holder) {');
	for (const [kind, node] of nodeMap.nodes) {
		const content = node.fromFunctionName === undefined || isFoldedCopy(node) ? undefined : heldContentSlot(node, nodeMap);
		if (content !== undefined) lines.push(`    case ${asciiJson(kind)}:`, `      return isNodeValue(v) && !_takesBare(holder, KIND_NAMES.get(v.$type)) ? v : { ${asciiJson(content.propertyName)}: v };`);
	}
	lines.push('    default:', '      return v;', '  }', '}', '');
	lines.push('function _armOfText(v: string, leafKinds: readonly string[], branchKinds: readonly string[], defaultArm: string | undefined, list: string | undefined): string | undefined {');
	if (nodeMap.word != null) lines.push(`  if (leafKinds.includes(${asciiJson(nodeMap.word)})) return undefined;`);
	lines.push('  for (const kind of _TEXT_KINDS_BY_RANK) {');
	lines.push('    const arms = branchKinds.filter((b) => _takesAlone(b, kind));');
	lines.push('    const byDefault = defaultArm !== undefined && _takesByDefault(defaultArm, kind);');
	lines.push('    const asItem = list !== undefined && _takesAsItem(list, kind);');
	lines.push('    if ((arms.length === 0 && !byDefault && !asItem) || !_isTextOf(_leafRegistry[kind]!, v)) continue;');
	lines.push('    return arms.length === 1 ? arms[0] : byDefault ? defaultArm : asItem ? list : undefined;');
	lines.push('  }');
	lines.push('  return undefined;');
	lines.push('}', '');
}

function emitPlaceKindHelper(lines: string[]): void {
	lines.push('function _placeKind(v: unknown, kindId: number, leafKinds: readonly string[], branchKinds: readonly string[], defaultArm?: string, place?: (value: unknown) => unknown): unknown {');
	lines.push('  const kindName = KIND_NAMES.get(kindId);');
	lines.push(
		'  if (kindName !== undefined && (leafKinds.includes(kindName) || branchKinds.includes(kindName) || (_ENUMS_OF_MEMBER[kindId] ?? []).some((e) => leafKinds.includes(e)))) return v;'
	);
	lines.push('  const placed = place === undefined ? v : place(v);');
	lines.push('  if (placed !== v) return placed;');
	lines.push('  if (isNodeValue(v)) return undefined;');
	lines.push('  const arms = branchKinds.filter((b) => _takesAlone(b, kindName) || _BARE_ACCEPTS[b]?.has(kindId) === true);');
	lines.push('  const arm = arms.length === 1 ? (defaultArm !== undefined && _givesWay(defaultArm, arms[0]) ? undefined : arms[0]) : arms.find((b) => _KEYWORD_BRANCH_BY_KIND_ID[kindId] === b);');
	lines.push('  if (arm !== undefined && _buildsFrom(arm)) return _resolveByName(arm, v as _LooseFieldInput);');
	lines.push('  if (arms.length > 1) {');
	lines.push(
		'    throw new Error(`_resolveOne: a bare ${kindName ?? kindId} fits more than one arm: [${arms.join(", ")}]; name the arm explicitly`);'
	);
	lines.push('  }');
	lines.push('  return undefined;');
	lines.push('}', '');
}

function emitResolveOneHelper(lines: string[], resolvesScalars: boolean): void {
	lines.push('function _listOf(kind: string, items: readonly unknown[]): unknown {');
	lines.push('  return kind in _wrapKindIds ? _wrapArray(kind, items) : _resolveByName(kind, items as _LooseFieldInput);');
	lines.push('}', '');
	emitPlaceKindHelper(lines);
	lines.push('function _resolveOne<T>(');
	lines.push('  v: _LooseFieldInput,');
	lines.push('  leafKinds: readonly string[],');
	lines.push('  branchKinds: readonly string[],');
	lines.push('  defaultArm?: string,');
	lines.push('  refused?: ReadonlyMap<string, string>,');
	lines.push('  where?: string,');
	lines.push('  members?: () => readonly (readonly [string, number])[],');
	lines.push('  place?: (value: unknown) => unknown,');
	lines.push('  textList?: string,');
	lines.push('): Admit<T> {');
	lines.push('  if (v === undefined || v === null) return v as Admit<T>;');
	lines.push(
		'  const kindId = isNodeValue(v) ? v.$type : typeof v === "number" && _KIND_ID_STORED.has(v) ? v : undefined;'
	);
	lines.push('  if (typeof kindId === "number") {');
	lines.push('    const placed = _placeKind(v, kindId, leafKinds, branchKinds, defaultArm, place);');
	lines.push('    if (placed !== undefined || isNodeValue(v)) return (placed ?? v) as Admit<T>;');
	lines.push('  }');
	if (resolvesScalars) {
		lines.push('  if (typeof v === "boolean" || typeof v === "number" || typeof v === "bigint") {');
		lines.push('    const scalar = _resolveScalar(v);');
		lines.push('    if (scalar !== undefined) return (_placeKind(scalar, isNodeValue(scalar) ? scalar.$type : scalar, leafKinds, branchKinds, defaultArm, place) ?? scalar) as Admit<T>;');
		lines.push('  }');
	}
	lines.push('  if (typeof v === "string") {');
	lines.push('    const leaf = _resolveBareText(v, [...leafKinds, ...branchKinds], refused, where, members);');
	lines.push('    if (leaf !== undefined) return leaf as Admit<T>;');
	lines.push(
		'    if (branchKinds.length === 0 && leafKinds.length === 1) return _resolveOneLeaf<T>(v, leafKinds[0]!, refused, where, members);'
	);
	lines.push(
		'    if (branchKinds.length === 0 && leafKinds.length > 1 && leafKinds.every((k) => _AFFIXED_KINDS.has(k))) {'
	);
	lines.push('      _refuseMember(v, members, where);');
	lines.push(
		"      throw new Error(`_resolveOne: a bare string never picks among affixed leaves [${leafKinds.join(', ')}]; build one with its own factory`);"
	);
	lines.push('    }');
	lines.push('  }');
	lines.push('  if (typeof v === "string") {');
	lines.push('    const bk = _KEYWORD_BRANCH_BY_TEXT[v];');
	lines.push('    if (bk !== undefined && branchKinds.includes(bk)) {');
	lines.push('      const build = _KEYWORD_BRANCH_BUILD[bk];');
	lines.push('      if (build !== undefined) return build() as Admit<T>;');
	lines.push('      if (_isFromKind(bk)) return _resolveByKind(bk, {}) as Admit<T>;');
	lines.push('    }');
	lines.push('  }');
	lines.push('  const tagged = _splitTag(v);');
	lines.push('  if (tagged !== undefined) {');
	lines.push('    const built = _resolveByName(_fromOfTag(tagged.tag, [...leafKinds, ...branchKinds]), tagged.rest, undefined, refused, where) as _LooseFieldInput;');
	lines.push(
		'    return (isNodeValue(built) ? _resolveOne<T>(built, leafKinds, branchKinds, defaultArm, undefined, undefined, undefined, place, textList) : built) as Admit<T>;'
	);
	lines.push('  }');
	lines.push('  if (branchKinds.length === 1 && typeof v === "object" && !Array.isArray(v)) {');
	lines.push('    const bk = branchKinds[0]!;');
	lines.push('    if (_isFromKind(bk)) return _resolveByKind(bk, v) as Admit<T>;');
	lines.push('  }');
	lines.push('  if (!(typeof v === "object" && !Array.isArray(v))) {');
	lines.push(
		'    const candidates = typeof v === "string" ? branchKinds.filter((b) => _STRING_CAPABLE_BRANCHES.has(b)) : branchKinds;'
	);
	lines.push(
		'    const target = candidates.length === 1 && branchKinds.length === 1 ? candidates[0] : defaultArm !== undefined && candidates.includes(defaultArm) ? defaultArm : typeof v === "string" ? _armOfText(v, leafKinds, branchKinds, defaultArm, textList) : undefined;'
	);
	lines.push('    if (target !== undefined && Array.isArray(v) && target in _wrapKindIds) return _listOf(target, v) as Admit<T>;');
	lines.push('    if (target !== undefined && !Array.isArray(v) && _buildsFrom(target)) return _resolveByName(target, v) as Admit<T>;');
	lines.push('    if (typeof v === "string" && candidates.length > 0) {');
	lines.push('      _refuseMember(v, members, where);');
	lines.push(
		'      throw new Error(`_resolveOne: a bare string picks no arm among [${branchKinds.join(", ")}]; declare the arm (arm.default) or name it explicitly`);'
	);
	lines.push('    }');
	lines.push('  }');
	lines.push(`  if (${UNRESOLVED_VALUE}) {`);
	lines.push(
		'    const strays = typeof v === "object" && !Array.isArray(v) && !isNodeValue(v) ? _strayKeys(v, [...leafKinds, ...branchKinds]) : [];',
		'    throw new Error(`_resolveOne: cannot resolve value to any of [${[...leafKinds, ...branchKinds].join(", ")}]: ${describeValue(v)}${strays.length === 0 ? "" : ` (keys that are neither slots nor options of these kinds: ${strays.join(", ")})`}`);'
	);
	lines.push('  }');
	lines.push('  if (typeof v === "string" && leafKinds.length + branchKinds.length > 0) {');
	lines.push('    const texts = _TEXT_KINDS_BY_RANK.filter((kind) => leafKinds.includes(kind) || branchKinds.includes(kind));');
	lines.push('    _refuseMember(v, members, where);');
	lines.push('    throw new Error(`_resolveOne: ${JSON.stringify(v)} matches none of [${(texts.length > 0 ? texts : [...leafKinds, ...branchKinds]).join(", ")}]`);');
	lines.push('  }');
	lines.push('  return v as Admit<T>;');
	lines.push('}');
	lines.push('');
}

function emitLooseConfigGuard(lines: string[]): void {
	lines.push('/** Narrows a coercer input to its config arm. A bare `isNodeValue` check');
	lines.push(' *  cannot: the UntypedNode arm is not a strict subtype of the config arm, so');
	lines.push(' *  negative narrowing leaves it in place. */');
	lines.push('function _isLooseConfig<C>(v: C | AnyUntypedNode): v is C {');
	lines.push('  return !isNodeValue(v);');
	lines.push('}');
}

interface WrapChildrenEntry {
	readonly kind: string;
	readonly factoryName: string;
	readonly fromFunctionName: string | undefined;
	readonly childSurface: 'direct' | 'spread' | 'array';
	readonly kindId: ValueExpression;
	readonly forwardsFinalSeat: boolean;
}

function soleElementKindOf(node: AssembledNode, nodeMap: NodeMap): string | undefined {
	const slot = soleSlotFacts(node, nodeMap)?.slot;
	if (slot === undefined) return undefined;
	const kinds = new Set<string>();
	for (const v of slot.values) {
		if (!isNodeRef(v)) continue;
		const kind = storageKindOfRef(v.node);
		const node = nodeMap.nodes.get(kind);
		if (node !== undefined && storageNodeOf(node).parameterless === true) continue;
		kinds.add(kind);
	}
	return kinds.size === 1 ? [...kinds][0] : undefined;
}

function holdsFinalSeat(kind: string | undefined, nodeMap: NodeMap): boolean {
	const node = kind === undefined ? undefined : nodeMap.nodes.get(kind);
	return node !== undefined && storageNodeOf(node).slots.some((slot) => finalSeatOf(slot) !== undefined);
}

function collectWrapChildrenEntries(
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): WrapChildrenEntry[] {
	const entries: WrapChildrenEntry[] = [];
	for (const [kind, node] of nodeMap.nodes) {
		if (!isWrapChildrenKind(kind, node, nodeMap, kindEntries)) continue;
		const factoryName = node.rawFactoryName;
		const entry = findKindEntry(kindEntries, kind);
		if (factoryName === undefined || entry === undefined) continue;
		const childSurface: 'direct' | 'spread' | 'array' =
			storageNodeOf(node) instanceof AssembledList ? 'array' : soleSlotFacts(node, nodeMap)?.multiple ? 'spread' : 'direct';
		entries.push({
			kind,
			factoryName,
			fromFunctionName: node.fromFunctionName,
			childSurface,
			kindId: valueOfKindType(kindIdType(entry)),
			forwardsFinalSeat: childSurface === 'direct' && holdsFinalSeat(soleElementKindOf(node, nodeMap), nodeMap)
		});
	}
	return entries;
}

function emitWrapWithChildrenTable(
	lines: string[],
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	marks: TableMarks
): void {
	const entries = collectWrapChildrenEntries(nodeMap, kindEntries);
	if (entries.length === 0) return;

	lines.push(marks.mark([constantTable('_wrapKindIds', indexedType(predefinedType('number')), objectValue(entries.map((e) => ({ key: e.kind, value: e.kindId })), false))]));
	lines.push('');
	const itemKinds = entries.flatMap(({ kind, childSurface }) => {
		const slot = childSurface === 'spread' ? soleSlotFacts(nodeMap.nodes.get(kind)!, nodeMap)?.slot : undefined;
		if (slot === undefined) return [];
		const { leafKinds, branchKinds } = slotResolverKinds(slot, nodeMap);
		return [{ key: kind, value: stringList([...leafKinds, ...branchKinds]) }];
	});
	lines.push(marks.mark([constantTable('_wrapItemKinds', indexedType(unionType([KIND_LIST_TYPE, predefinedType('undefined')])), objectValue(itemKinds, false))]));
	lines.push('');
	lines.push(marks.mark([constantTable('_wrapDirectKinds', KIND_SET_TYPE, stringSet(entries.filter((e) => e.childSurface === 'direct').map((e) => e.kind)))]));
	lines.push('');

	lines.push('function _wrapWithChildren(kind: string, children: readonly unknown[]): unknown {');
	lines.push('  const items = children.length === 1 && isNodeValue(children[0]) ? children : [children];');
	lines.push('  switch (kind) {');
	for (const e of entries) {
		if (e.childSurface !== 'direct' && e.fromFunctionName !== undefined) {
			lines.push(
				`    case ${asciiJson(e.kind)}: return (${e.fromFunctionName} as (...args: readonly unknown[]) => unknown)(...items);`
			);
		} else if (e.childSurface !== 'direct') {
			lines.push(
				`    case ${asciiJson(e.kind)}: return (F.${e.factoryName} as (...args: readonly unknown[]) => unknown)(...items);`
			);
		} else if (e.fromFunctionName !== undefined) {
			lines.push(`    case ${asciiJson(e.kind)}: return (${e.fromFunctionName} as (child: unknown) => unknown)(children[0]);`);
		} else if (e.forwardsFinalSeat) {
			lines.push(`    case ${asciiJson(e.kind)}: return (F.${e.factoryName} as (child: unknown) => unknown)(children[0]);`);
		} else {
			lines.push(
				`    case ${asciiJson(e.kind)}: return F.${e.factoryName}(children[0] as Parameters<typeof F.${e.factoryName}>[0]);`
			);
		}
	}
	lines.push('    default: return undefined;');
	lines.push('  }');
	lines.push('}');
	lines.push('');

	lines.push('function _filled(v: _LooseFieldInput): _LooseFieldInput {');
	lines.push('  return Array.isArray(v) && v.length === 0 ? undefined : v;');
	lines.push('}');
	lines.push('');
	lines.push('function _wrapArray<T>(kind: string, arr: readonly unknown[]): Admit<T> {');
	lines.push('  return (_wrapDirectKinds.has(kind) ? _resolveByKind(kind as keyof _FromMap, arr) : _wrapWithChildren(kind, arr)) as Admit<T>;');
	lines.push('}');
	lines.push('');
}

function emitResolverHelpers(
	lines: string[],
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	marks: TableMarks
): void {
	const { entries: registryEntries, textChecks } = buildLeafRegistryEntries(nodeMap, kindEntries);

	lines.push('// --- Loose-input resolver helpers (see C6-prereq) ---');
	lines.push('interface _LeafEntry {');
	lines.push('  readonly values?: readonly string[];');
	lines.push('  readonly pattern?: RegExp;');
	lines.push('  readonly factory: (text: string) => AnyUntypedNode | number;');
	lines.push('  readonly word?: (text: string) => AnyUntypedNode | number;');
	lines.push('}');
	lines.push(marks.mark([constantTable('_leafRegistry', indexedType(typeIdentifier('_LeafEntry')), objectValue(registryEntries, false))]));
	const textKinds = builtFromText(nodeMap, kindEntries);
	const affixed = textKinds.filter((entry) => entry.form === 'affixed').map(({ kind }) => kind);
	const slotless = textKinds.filter((entry) => entry.form === 'fixed' || entry.form === 'stored').map(({ kind }) => kind);
	lines.push(marks.mark([constantTable('_AFFIXED_KINDS', KIND_SET_TYPE, stringSet(affixed)), constantTable('_SLOTLESS_TEXT_KINDS', KIND_SET_TYPE, stringSet(slotless))]));
	lines.push('');

	lines.push('function _refuseMember(v: unknown, members: (() => readonly (readonly [string, number])[]) | undefined, where: string | undefined): void {');
	lines.push('  const member = members?.().find(([text]) => text === v);');
	lines.push('  if (member !== undefined) throw new Error(`${where}: \'${member[0]}\' is an enum member, given by its kind id: kinds.${TSKindId[member[1]]}`);');
	lines.push('}');
	lines.push('');
	lines.push('function _wordAt(v: string, word: (text: string) => AnyUntypedNode | number, refused: ReadonlyMap<string, string>, where: string | undefined, members?: () => readonly (readonly [string, number])[]): AnyUntypedNode | number {');
	lines.push('  const reason = refused.get(v);');
	lines.push('  if (reason !== undefined) {');
	lines.push('    _refuseMember(v, members, where);');
	lines.push("    throw new Error(`${where}: '${v}' ${reason}`);");
	lines.push('  }');
	lines.push('  return word(v);');
	lines.push('}');
	lines.push('');
	lines.push('function _buildGuardedText(v: string, kind: string, refused?: ReadonlyMap<string, string>, where?: string, members?: () => readonly (readonly [string, number])[]): AnyUntypedNode | number {');
	lines.push('  const entry = _leafRegistry[kind]!;');
	lines.push('  if (entry.values !== undefined && !entry.values.includes(v)) {');
	lines.push('    _refuseMember(v, members, where);');
	lines.push('    throw new Error(`${JSON.stringify(v)} is not the text of ${kind}: expected one of ${JSON.stringify(entry.values)}`);');
	lines.push('  }');
	lines.push('  return refused === undefined || entry.word === undefined ? entry.factory(v) : _wordAt(v, entry.word, refused, where, members);');
	lines.push('}');
	lines.push('');
	lines.push(marks.mark([constantTable('_TEXT_KINDS_BY_RANK', KIND_LIST_TYPE, stringList(textChecks.map((check) => check.kind)))]));
	lines.push('');
	const envelopeTextLeaves = [...nodeMap.nodes]
		.filter(([, node]) => !isFoldedCopy(node))
		.map(([kind, node]) => [kind, node.textLeavesThrough] as const)
		.filter(([, leaves]) => leaves.length > 0);
	lines.push(
		marks.mark([constantTable('_ENVELOPE_TEXT_LEAVES', recordType('string', KIND_LIST_TYPE), objectValue(envelopeTextLeaves.map(([kind, leaves]) => ({ key: kind, value: stringList(leaves) })), false))])
	);
	lines.push('');
	lines.push('const _isTextOf = (entry: _LeafEntry, v: string): boolean => (entry.values !== undefined ? entry.values.includes(v) : entry.pattern?.test(v) === true);');
	lines.push('');
	lines.push('function _resolveBareText(v: string, kinds: readonly string[], refused?: ReadonlyMap<string, string>, where?: string, members?: () => readonly (readonly [string, number])[]): AnyUntypedNode | number | undefined {');
	lines.push('  for (const kind of _TEXT_KINDS_BY_RANK) {');
	lines.push('    const direct = kinds.includes(kind);');
	lines.push('    const envelope = direct ? undefined : kinds.find((k) => _ENVELOPE_TEXT_LEAVES[k]?.includes(kind) === true && _isFromKind(k));');
	lines.push('    if (!direct && envelope === undefined) continue;');
	lines.push('    const entry = _leafRegistry[kind]!;');
	lines.push('    if (!_isTextOf(entry, v)) continue;');
	lines.push('    if (envelope !== undefined && _isFromKind(envelope)) return _resolveByKind(envelope, v);');
	lines.push('    return refused === undefined || entry.word === undefined ? entry.factory(v) : _wordAt(v, entry.word, refused, where, members);');
	lines.push('  }');
	lines.push('  return undefined;');
	lines.push('}');
	lines.push('');

	emitResolveByKindHelper(lines);

	lines.push(
		'function _keywordOf(v: _LooseFieldInput, keywords: readonly (readonly [string, number])[]): number | undefined {'
	);
	lines.push('  return typeof v === "string" ? keywords.find(([text]) => text === v)?.[1] : undefined;');
	lines.push('}');
	lines.push('');
	lines.push(
		'function _keywordOr<R>(v: _LooseFieldInput, keywords: readonly (readonly [string, number])[], orElse: () => R): number | R {'
	);
	lines.push('  return _keywordOf(v, keywords) ?? orElse();');
	lines.push('}');
	lines.push('');

	lines.push("/** A kind-enum slot's loose input. A stored kind id is already the slot's");
	lines.push(' *  own discriminant; any other number is a numeric value and resolves as a');
	lines.push(' *  leaf like every other shape. */');
	lines.push('function _resolveKindEnum<T>(v: _LooseFieldInput, stored: readonly number[], resolve: () => T): T {');
	lines.push('  return typeof v === "number" && stored.includes(v) ? (v as T) : resolve();');
	lines.push('}');
	lines.push('');
	lines.push('function _resolveKindEnumItems<T>(v: _LooseFieldInput, stored: readonly number[], resolve: (v: _LooseFieldInput) => readonly T[]): readonly T[] {');
	lines.push('  if (v === undefined || v === null) return resolve(v);');
	lines.push('  return (Array.isArray(v) ? v : [v]).flatMap((item: _LooseFieldInput) => (typeof item === "number" && stored.includes(item) ? [item as T] : resolve([item])));');
	lines.push('}');
	lines.push('');
	lines.push('function _resolveKindEnumScalar<T>(v: _LooseFieldInput, resolve: () => T): T {');
	lines.push('  return typeof v === "number" || typeof v === "string" ? (v as T) : resolve();');
	lines.push('}');
	lines.push('');

	const scalar = scalarResolutionOf(nodeMap, kindEntries);
	if (scalar.resolves) {
		lines.push(`function _resolveScalar(v: boolean | number | bigint): AnyUntypedNode | number | undefined {`);
		if (scalar.trueRef !== undefined && scalar.falseRef !== undefined) {
			lines.push(`  if (typeof v === "boolean") return v ? ${scalar.trueRef} : ${scalar.falseRef};`);
		}
		if (scalar.numeric.length > 0) {
			lines.push('  if (typeof v === "number" || typeof v === "bigint") {');
			lines.push('    const text = String(v);');
			lines.push(`    for (const [kind, integer, signed] of ${asciiJson(scalar.numeric)} as const) {`);
			lines.push('      const e = _leafRegistry[kind];');
			lines.push('      if (!e?.pattern?.test(text)) continue;');
			lines.push('      const refused = numberRefusal(v, integer, signed);');
			lines.push('      if (refused !== undefined) throw new RangeError(refused);');
			lines.push('      return e.factory(text);');
			lines.push('    }');
			lines.push('    const refused = numberRefusal(v, false, false);');
			lines.push('    if (refused !== undefined) throw new RangeError(refused);');
			lines.push('  }');
		}
		lines.push('  return undefined;');
		lines.push('}');
		lines.push('');
	}

	const tables = bareTextTables(nodeMap);
	const buildByKind: [string, ValueExpression][] = [];
	const byKeywordKindId: [ValueExpression, string][] = [];
	for (const { kind } of tables.keywordBranches) {
		const node = nodeMap.nodes.get(kind)!;
		const aliased = keywordAliasContent(node, nodeMap);
		const row = aliased === undefined ? undefined : fixedTextEntryOf(aliased.ref, nodeMap, kindEntries)?.row;
		if (aliased !== undefined && row === undefined) {
			throw new Error(`from: alias '${kind}' over keyword '${aliased.text}' has no kind catalog row to build it from`);
		}
		const discriminant = row === undefined ? undefined : valueOfKindType(kindIdType(row));
		buildByKind.push([kind, callValue(dottedValue('F', node.rawFactoryName!), ...(discriminant === undefined ? [] : [discriminant]))]);
		if (discriminant !== undefined) byKeywordKindId.push([discriminant, kind]);
	}
	const optional = (type: TypeExpression) => unionType([type, predefinedType('undefined')]);
	const thunkType = parenthesizedType(functionType(unionType([typeIdentifier('AnyUntypedNode'), predefinedType('number')])));
	lines.push(
		marks.mark([
			constantTable('_KEYWORD_BRANCH_BY_TEXT', recordType('string', predefinedType('string')), objectValue(tables.keywordBranches.map(({ kind, text }) => ({ key: text, value: stringValue(kind) })), false)),
			constantTable(
				'_KEYWORD_BRANCH_BUILD',
				genericType('Record', predefinedType('string'), optional(thunkType)),
				objectValue(buildByKind.map(([kind, call]) => ({ key: kind, value: arrowValue([], call) })), false)
			),
			constantTable('_KEYWORD_BRANCH_BY_KIND_ID', recordType('number', predefinedType('string')), objectValue(byKeywordKindId.map(([id, kind]) => ({ computed: id, value: stringValue(kind) })), false)),
			constantTable('_STRING_CAPABLE_BRANCHES', KIND_SET_TYPE, stringSet(tables.stringCapable.filter((kind) => !isFoldedCopy(nodeMap.nodes.get(kind)))))
		])
	);
	lines.push(marks.mark(bareRoutingTables(nodeMap, kindEntries)));
	lines.push('');

	emitArmHelpers(lines, nodeMap, kindEntries);
	emitResolveOneHelper(lines, scalar.resolves);

	lines.push('function _resolveMany<T>(');
	lines.push('  v: _LooseFieldInput,');
	lines.push('  leafKinds: readonly string[],');
	lines.push('  branchKinds: readonly string[],');
	lines.push('  defaultArm?: string,');
	lines.push('  refused?: ReadonlyMap<string, string>,');
	lines.push('  where?: string,');
	lines.push('  members?: () => readonly (readonly [string, number])[],');
	lines.push('  place?: (value: unknown) => unknown,');
	lines.push('  textList?: string,');
	lines.push('): readonly Admit<T>[] {');
	lines.push('  if (v === undefined || v === null) return [];');
	lines.push('  const arr: readonly _LooseFieldInput[] = Array.isArray(v) ? v : [v];');
	lines.push('  return arr.map(e => _resolveOne<T>(e, leafKinds, branchKinds, defaultArm, refused, where, members, place, textList));');
	lines.push('}');
	lines.push('');

	lines.push('function _listElements(');
	lines.push('  input: readonly unknown[],');
	lines.push('  wrapperKind: string | undefined,');
	lines.push('  resolve: (elements: readonly unknown[]) => readonly unknown[],');
	lines.push('  tagKinds: readonly string[],');
	lines.push('  bagKinds: readonly string[] = [],');
	lines.push('  itemKey = "",');
	lines.push('): readonly unknown[] {');
	lines.push('  const elements = input.map((e) => {');
	lines.push('    if (typeof e !== "object" || e === null || Array.isArray(e) || isNodeValue(e)) return e;');
	lines.push('    const tagged = _splitTag(e);');
	lines.push('    if (tagged !== undefined) return _resolveByName(_fromOfTag(tagged.tag, tagKinds), tagged.rest);');
	lines.push('    if (bagKinds.length === 0) return e;');
	lines.push('    if (bagKinds.length > 1 && !(itemKey in e)) throw new Error(`a bag in this list needs a $type tag naming one of [${bagKinds.join(", ")}]: ${describeValue(e)}`);');
	lines.push('    return _isFromKind(bagKinds[0]!) ? _resolveByKind(bagKinds[0]!, e) : e;');
	lines.push('  });');
	lines.push(
		'  const resolved = elements.map((e) => (wrapperKind !== undefined && isNodeValue(e) && typeof e.$type === "number" && KIND_NAMES.get(e.$type) === wrapperKind ? e : resolve([e])[0]));'
	);
	lines.push('  return resolved;');
	lines.push('}');
	lines.push('');

	lines.push('function _resolveOneLeaf<T>(v: _LooseFieldInput, kind: string, refused?: ReadonlyMap<string, string>, where?: string, members?: () => readonly (readonly [string, number])[]): Admit<T> {');
	lines.push('  if (v === undefined || v === null) return v as Admit<T>;');
	lines.push('  if (isNodeValue(v)) return v as Admit<T>;');
	if (scalar.resolves) emitScalarFallthrough(lines);
	lines.push('  if (typeof v === "string" && _leafRegistry[kind] !== undefined) return _buildGuardedText(v, kind, refused, where, members) as Admit<T>;');
	lines.push('  const tagged = _splitTag(v);');
	lines.push('  if (tagged !== undefined) return _resolveByName(_fromOfTag(tagged.tag, [kind]), tagged.rest, undefined, refused, where) as Admit<T>;');
	lines.push(`  if (${UNRESOLVED_VALUE}) {`);
	lines.push(
		"    throw new Error(`_resolveOneLeaf: cannot resolve value to leaf kind '${kind}': ${describeValue(v)}`);"
	);
	lines.push('  }');
	lines.push('  return v as Admit<T>;');
	lines.push('}');
	lines.push('');

	emitWrapWithChildrenTable(lines, nodeMap, kindEntries, marks);

	lines.push(
		'function _resolveOneBranch<T>(v: _LooseFieldInput, kind: string, altKinds?: readonly (string | number)[], emptyIsAbsent?: boolean, options?: object): Admit<T> {'
	);
	lines.push('  if (v === undefined || v === null) return v as Admit<T>;');
	lines.push(`  if (emptyIsAbsent === true && ${emptyOptionalListTest('v')}) return undefined as Admit<T>;`);
	// A `kind:` config naming a DIFFERENT concrete kind than this branch is
	// itself the value a wrap-children kind's sole slot admits (rule 5): build
	// it eagerly and run it through the SAME UntypedNode wrap-or-passthrough
	// check below, rather than duplicating that check against a reassigned
	// `v` (reassignment would widen every later narrowing of `v` in this
	// function back to its declared type).
	lines.push('  const tagged = _splitTag(v);');
	lines.push('  if (tagged !== undefined) {');
	lines.push('    const kn = _fromOfTag(tagged.tag, [kind, ...(_wrapItemKinds[kind] ?? [])]);');
	lines.push('    if (kn !== kind && (kind in _wrapKindIds || _takesBare(kind, kn))) return _resolveOneBranch<T>(_resolveByName(kn, tagged.rest, options) as _LooseFieldInput, kind, altKinds);');
	lines.push('  }');
	lines.push('  if (isNodeValue(v)) {');
	lines.push('    const wrapId = _wrapKindIds[kind];');
	lines.push('    if (wrapId !== undefined && v.$type !== wrapId) {');
	lines.push('      if (altKinds !== undefined && altKinds.some(k => k === v.$type)) return v as Admit<T>;');
	lines.push('      return _wrapWithChildren(kind, [v]) as Admit<T>;');
	lines.push('    }');
	lines.push('    if (wrapId === undefined && _buildsFrom(kind) && _takesBare(kind, KIND_NAMES.get(v.$type)) && altKinds?.some((k) => k === v.$type) !== true) return _resolveByName(kind, v, options) as Admit<T>;');
	lines.push('    return v as Admit<T>;');
	lines.push('  }');
	lines.push('  if (Array.isArray(v) && kind in _wrapKindIds) {');
	lines.push('    return _wrapArray(kind, v) as Admit<T>;');
	lines.push('  }');
	lines.push(
		'  if ((typeof v === "string" || typeof v === "number" || typeof v === "boolean") && _buildsFrom(kind)) {'
	);
	lines.push('    return _resolveByName(kind, v, options) as Admit<T>;');
	lines.push('  }');
	lines.push('  if (typeof v === "object" && !Array.isArray(v)) {');
	lines.push('    const tagged = _splitTag(v);');
	lines.push('    if (tagged !== undefined) return _resolveByName(_fromOfTag(tagged.tag, [kind]), tagged.rest, options) as Admit<T>;');
	lines.push('    if (_isFromKind(kind)) return _resolveByKind(kind, v, options) as Admit<T>;');
	lines.push('    if (_fromOptioned[kind] !== undefined) return _buildWithOptions(kind, v, options ?? {}) as Admit<T>;');
	lines.push('  }');
	lines.push(`  if (${UNRESOLVED_VALUE}) {`);
	lines.push(
		"    throw new Error(`_resolveOneBranch: cannot resolve value to branch kind '${kind}': ${describeValue(v)}`);"
	);
	lines.push('  }');
	lines.push('  return v as Admit<T>;');
	lines.push('}');
	lines.push('');

	lines.push('function _resolveManyLeaf<T>(v: _LooseFieldInput, kind: string, refused?: ReadonlyMap<string, string>, where?: string, members?: () => readonly (readonly [string, number])[]): readonly Admit<T>[] {');
	lines.push('  if (v === undefined || v === null) return [];');
	lines.push('  const arr: readonly _LooseFieldInput[] = Array.isArray(v) ? v : [v];');
	lines.push('  return arr.map(e => _resolveOneLeaf<T>(e, kind, refused, where, members));');
	lines.push('}');
	lines.push('');

	lines.push(
		'function _resolveManyBranch<T>(v: _LooseFieldInput, kind: string, altKinds?: readonly (string | number)[], options?: object): readonly Admit<T>[] {'
	);
	lines.push('  if (v === undefined || v === null) return [];');
	lines.push('  const arr: readonly _LooseFieldInput[] = Array.isArray(v) ? v : [v];');
	lines.push('  return arr.map(e => _resolveOneBranch<T>(e, kind, altKinds, undefined, options));');
	lines.push('}');
	lines.push('');

	lines.push('function _resolveBooleanKeyword<T>(v: _LooseFieldInput): T {');
	lines.push('  if (v === undefined || v === null) return v as T;');
	lines.push('  if (v === true || v === false) return v as T;');
	lines.push('  if (typeof v === "string") return true as T;');
	lines.push('  if (isNodeValue(v)) return v as T;');
	lines.push('  if (Array.isArray(v)) return v as T;');
	lines.push('  return v as T;');
	lines.push('}');
	lines.push('');
	lines.push('function _resolveBitflag<T>(v: _LooseFieldInput): T {');
	lines.push('  if (v === undefined || v === null) return v as T;');
	lines.push('  if (typeof v === "number") return v as T;');
	lines.push('  if (typeof v === "string") return v as T;');
	lines.push('  if (Array.isArray(v)) return v as T;');
	lines.push('  if (isNodeValue(v)) return v as T;');
	lines.push('  return v as T;');
	lines.push('}');
	lines.push('');

	emitLooseConfigGuard(lines);
}

export class FromEmitter implements CodegenEmitter<TypesEmitInput> {
	readonly #ctx: EmitFromConfig;
	readonly #kindEntries: readonly KindEnumEntry[];
	readonly #internKinds: KindInterner;
	readonly #kindTables: InternedKindTables;
	readonly #preambleLines: string[];
	readonly #output: CoercerBlock[] = [];

	constructor(config: EmitFromConfig) {
		const { nodeMap, generatedIdTables } = config;
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);

		const supertypeByKey = buildSupertypeByKey(nodeMap);
		const kindTables: InternedKindTables = { index: new Map(), kinds: [], named: new Map(), sites: [], siteKeys: [], members: [] };
		const internKinds = buildKindInterner(supertypeByKey, kindTables);

		const lines: string[] = [RAW_BINDING, ''];
		emitFromFieldInputType(lines);

		this.#ctx = config;
		this.#kindEntries = kindEntries;
		this.#internKinds = internKinds;
		this.#kindTables = kindTables;
		this.#preambleLines = lines;
	}

	emitLeaf(node: AssembledPattern | AssembledEnum | AssembledKeyword | AssembledPunctuation | AssembledAlias<AssembledPattern | AssembledEnum | AssembledKeyword | AssembledPunctuation>): void {
		from.leaf(this.#output, node, this.#ctx, this.#kindEntries);
	}

	emitBranch(node: BranchLikeForFrom): void {
		from.branch(this.#output, node, this.#ctx, this.#internKinds, this.#kindEntries);
	}

	emitSeparatedList(node: AssembledList | AssembledAlias<AssembledList>): void {
		from.separatedList(this.#output, node, this.#ctx, this.#internKinds, this.#kindEntries);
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

	finalize(): TypesEmitInput {
		const lines = [...this.#preambleLines];
		const tables = new TableMarks();
		emitResolverHelpers(lines, this.#ctx.nodeMap, this.#kindEntries, tables);
		lines.push('');
		const tail: string[] = [];
		for (const block of this.#output) {
			tail.push(typeof block === 'string' ? block : tables.mark([block]));
			tail.push('');
		}
		emitFromMapDeclaration(tail, this.#ctx.nodeMap, this.#kindEntries, tables);
		const usesArgs = referencesOf(tables.items([...lines.filter((l) => l !== ARGS_HELPER), ...tail])).names.has('_Args');
		const interned = tables.mark(internedKindTables(this.#kindTables));
		const items = tables.items([...(usesArgs ? lines : lines.filter((l) => l !== ARGS_HELPER)), interned, ...tail]);
		return { items: [...usedImports(IMPORT_CANDIDATES, referencesOf(items)), ...items] };
	}
}
