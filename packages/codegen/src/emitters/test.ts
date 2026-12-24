import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import type { NodeTestBlock, NodeTestCase, NodeTestMatcher, NodeTestStatement, NodeTestsEmitInput } from './inputs/tests.ts';
import type { ObjectValueMember, ValueExpression } from './inputs/value-expression.ts';
import {
	arrayValue,
	arrowValue,
	assertedValue,
	booleanValue,
	callValue,
	memberValue,
	nameValue,
	nonNullValue,
	nullishValue,
	numberValue,
	objectValue,
	printValueExpression,
	spreadValue,
	stringValue,
	valueOfKindType
} from './value-expression.ts';
import type { AssembledAlias, AssembledKeyword, AssembledPunctuation, AuthoredCompound } from '../compiler/model/node-map.ts';
import type { NodeMap } from '../compiler/types.ts';
import { compileAnchoredPattern, samplePattern } from '../types/runtime-shapes.ts';
import { CHOICE, SEQ } from '@sittir/model/rule-types'; // @rule-type-consts
import type { Multiplicity } from '@sittir/model/multiplicity';
import type { RenderRule } from '@sittir/model/rule';
import { guaranteesOne } from '@sittir/model/multiplicity';
import { isSeamChoice } from '../compiler/model/render-rules.ts';
import { wrapperChainOfSlot } from '../compiler/model/wrapper-chain.ts';
import { isDelimiterToken, isFixedTextLeaf, isPatternValue, storageNodeOf } from '../compiler/model/node-map.ts';
import { isBuilderTextLeaf, layoutNodeOf, slotWrittenAt, type OwnedSlotsCtx } from '../compiler/model/node-map.ts';
import { renderBodyOf } from './templates.ts';
import type { AssembledNode, AssembledNonterminal, TextValueStorage } from '../compiler/model/node-map.ts';
import {
	AbstractAssembledCompound,
	AssembledList,
	AssembledPattern,
	AssembledSupertype,
	isNodeRef,
	storageKindOfRef
} from '../compiler/model/node-map.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import { declaresWhitespace, layoutSymbolsOf } from '../compiler/model/layout-kinds.ts';
import { kindDiscriminantType, kindIdType } from './kind-discriminant.ts';
import { collectKindEntries, hasCatalogEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { canonicalSeparatedListField, testConstructsWithChildren, isRequired, isMultiple, slotMinimum, kindEnumTextIdPairs } from './shared.ts';
import { soleSlotFacts, type SoleSlotFacts } from '../compiler/model/shared.ts';
import { resolveDirectFactorySlot } from '../compiler/model/shared.ts';
import { refersTo, writesText } from './render-body.ts';
import { type Body } from '@sittir/model/render-body';
import { builtFromText } from './built-from-text.ts';
import { valueStorageValue, kindEnumTextValue } from './factories.ts';
import { exclusiveArmsOfNode } from '../compiler/model/factories.ts';
import { leadingOptionsOf } from './shared.ts';
import { registeredSlots } from '../compiler/model/shared.ts';
import { classifyFactoryEmission, configFactoryShape, isListStorage } from '../compiler/model/shared.ts';
import { seatsConfigChild, subFactoriesOf, type SubFactory } from '../compiler/model/sub-factories.ts';
import { collectPolymorphWires, emittedArmPath, type PolymorphWires } from '../compiler/model/polymorphs.ts';
import { isValidIdent } from '../util/identifier-shape.ts';
import { slotKindNames } from '../compiler/model/slot-kinds.ts';
import { keywordPresenceKind, resolveFieldStorageInfo, isTextEnum } from '../compiler/model/field-storage.ts';
import { exportedIrKeyOf } from '../compiler/model/surface.ts';

export interface EmitTestsConfig {
	grammar: string;
	nodeMap: NodeMap;
	generatedIdTables: GeneratedIdTables;
	expectTestFailures?: Readonly<Record<string, string>>;
	renderBodies?: ReadonlyMap<string, Body>;
}

function rendersText(
	kind: string,
	nodeMap: NodeMap,
	bodies: ReadonlyMap<string, Body>,
	layout: ReadonlySet<string>,
	seen: ReadonlySet<string>
): boolean {
	if (seen.has(kind) || layout.has(kind)) return false;
	const within = new Set([...seen, kind]);
	const node = nodeMap.nodes.get(kind);
	const storage = node === undefined ? undefined : layoutNodeOf(node);
	if (storage instanceof AssembledSupertype) {
		const members = storage.subtypes.filter(isNodeRef).map((v) => storageKindOfRef(v.node));
		return members.length > 0 && members.every((member) => rendersText(member, nodeMap, bodies, layout, within));
	}
	const body = renderBodyOf(bodies, nodeMap, kind);
	if (body === undefined) return true;
	if (writesText(body)) return true;
	if (!(storage instanceof AbstractAssembledCompound)) return false;
	const minimal = minimalSlots({ kind, slots: storage.slots }, { nodeMap });
	return storage.slots.some(
		(slot) =>
			minimal.has(slot) &&
			refersTo(body, slot.name) &&
			slot.values.length > 0 &&
			slot.values.every((value) => !isNodeRef(value) || rendersText(storageKindOfRef(value.node), nodeMap, bodies, layout, within))
	);
}

function kindValue(kind: string, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap): ValueExpression {
	return valueOfKindType(kindDiscriminantType(kind, nodeMap, kindEntries));
}

function testTypeDiscriminant(kind: string, kindEntries: readonly KindEnumEntry[], nodeMap: NodeMap): ValueExpression {
	return hasCatalogEntry(kindEntries, kind) ? kindValue(kind, kindEntries, nodeMap) : stringValue(kind);
}

class Unbuildable extends Error {
	constructor(readonly kind: string) {
		super(`no builder call builds a node of kind ${kind}`);
	}
}

interface DummyAt {
	readonly depth: number;
	readonly visiting: ReadonlySet<string>;
}

const TOP: DummyAt = { depth: 0, visiting: new Set() };

function callArgsOf(arg: ValueExpression | undefined, registeredOptionsArg: ValueExpression | undefined): ValueExpression[] {
	if (registeredOptionsArg !== undefined) return [arg ?? nameValue('undefined'), registeredOptionsArg];
	return arg === undefined ? [] : [arg];
}

const NODE = nameValue('node');

const irValue = (...paths: readonly string[]): ValueExpression => membersValue(nameValue('ir'), ...paths);

const membersValue = (base: ValueExpression, ...paths: readonly string[]): ValueExpression => paths.flatMap((path) => path.split('.')).reduce(memberValue, base);

const rendered = (): ValueExpression => callValue(nonNullValue(memberValue(NODE, '$render')));

const bound = (name: string, value: ValueExpression): NodeTestStatement => ({ kind: 'boundValue', name, value });

const expectation = (actual: ValueExpression, matcher: NodeTestMatcher): NodeTestStatement => ({ kind: 'expectation', actual, matcher });

const toBe = (actual: ValueExpression, value: ValueExpression): NodeTestStatement => expectation(actual, { kind: 'toBe', value });

const defined = (actual: ValueExpression): NodeTestStatement => expectation(actual, { kind: 'toBeDefined' });

const nonEmpty = (actual: ValueExpression): NodeTestStatement => expectation(actual, { kind: 'toBeGreaterThanZero' });

const builtNodeCheck: NodeTestStatement = { kind: 'builtNodeCheck', node: 'node' };

const skipped = (knownFailure: string | undefined): { readonly knownFailure?: string } => (knownFailure === undefined ? {} : { knownFailure });

function buildable<T>(into: T[], unbuilt: string[], label: string, build: () => readonly T[]): void {
	try {
		into.push(...build());
	} catch (error) {
		if (!(error instanceof Unbuildable)) throw error;
		unbuilt.push(`${label} (${error.kind})`);
	}
}

export function nodeTestsEmitInput(config: EmitTestsConfig): NodeTestsEmitInput {
	const { nodeMap } = config;
	const kindEntries = collectKindEntries(nodeMap, config.generatedIdTables);
	const polymorphWires = collectPolymorphWires(nodeMap, { silent: true });
	const { renderBodies } = config;
	const layout = new Set(declaresWhitespace(nodeMap) ? layoutSymbolsOf(nodeMap).values() : []);
	const writesTextOf = (kind: string): boolean => renderBodies === undefined || rendersText(kind, nodeMap, renderBodies, layout, new Set());

	const blocks: NodeTestBlock[] = [];
	const unbuilt: string[] = [];
	for (const [kind, node] of nodeMap.nodes) {
		if (node.surfaceHidden) continue;
		if (!node.factoryName) continue;
		if (!hasCatalogEntry(kindEntries, kind)) continue;
		const key = exportedIrKeyOf(node);
		if (!key) continue;
		if (!isValidIdent(key)) continue;

		const knownFailure = config.expectTestFailures?.[kind];
		const target: NodeTestBlock[] = [];
		const emit = (build: () => readonly NodeTestBlock[]): void => buildable(target, unbuilt, kind, build);

		const branchTest = (compound: AuthoredCompound | AssembledAlias<AuthoredCompound>): void => {
			emit(() => branchBlocks(compound, kind, key, nodeMap, kindEntries, writesTextOf));
			target.push(...subFactoryBlocks(unbuilt, compound, kind, subFactoryBase(compound, key, polymorphWires), nodeMap, kindEntries, polymorphWires, config.expectTestFailures, writesTextOf));
		};
		const listTest = (list: AssembledList | AssembledAlias<AssembledList>): void => emit(() => separatedListBlocks(list, kind, key, kindEntries, nodeMap));
		const patternTest = (leaf: AssembledPattern | AssembledAlias<AssembledPattern>): void => {
			if (!leaf.tokenForm) target.push(...leafBlocks(leaf, kind, key, kindEntries, nodeMap));
		};
		const textTest = (leaf: AssembledKeyword | AssembledPunctuation | AssembledAlias<AssembledKeyword | AssembledPunctuation>): void => {
			if (isBuilderTextLeaf(leaf) && !leaf.tokenForm) target.push(...keywordBlocks(leaf, kind, key, kindEntries, nodeMap));
		};
		switch (node.modelType) {
			case 'alias':
				switch (node.storageNode.modelType) {
					case 'branch':
					case 'lexedPattern':
					case 'envelope':
					case 'polymorph':
						branchTest(node as AssembledAlias<AuthoredCompound>);
						break;
					case 'list':
						listTest(node as AssembledAlias<AssembledList>);
						break;
					case 'pattern':
						patternTest(node as AssembledAlias<AssembledPattern>);
						break;
					case 'keyword':
					case 'punctuation':
						textTest(node as AssembledAlias<AssembledKeyword | AssembledPunctuation>);
						break;
					default:
						break;
				}
				break;
			case 'branch':
			case 'lexedPattern':
			case 'envelope':
			case 'polymorph':
				branchTest(node);
				break;
			case 'supertypeEnvelope':
			case 'supertype':
				break;
			case 'list':
				listTest(node);
				break;
			case 'pattern':
				patternTest(node);
				break;
			case 'keyword':
			case 'punctuation':
				textTest(node);
				break;
			case 'enum':
				break;
		}

		blocks.push(...target.map((block) => ({ ...block, ...skipped(knownFailure) })));
	}

	return { blocks, untested: [...new Set(unbuilt)] };
}

export function emitTests(config: EmitTestsConfig): string {
	return nodeTestsText(nodeTestsEmitInput(config));
}

function matcherText(matcher: NodeTestMatcher): string {
	switch (matcher.kind) {
		case 'toBe':
			return `.toBe(${printValueExpression(matcher.value)})`;
		case 'toBeDefined':
			return '.toBeDefined()';
		case 'toBeGreaterThanZero':
			return '.toBeGreaterThan(0)';
		case 'toContain':
			return `.toContain(${asciiJson(matcher.text)})`;
		case 'notToThrow':
			return '.not.toThrow()';
	}
}

function statementText(statement: NodeTestStatement): string {
	switch (statement.kind) {
		case 'boundValue':
			return `    const ${statement.name} = ${printValueExpression(statement.value)};`;
		case 'expectation':
			return `    expect(${printValueExpression(statement.actual)})${matcherText(statement.matcher)};`;
		case 'builtNodeCheck':
			return `    expectBuiltNode(${statement.node});`;
	}
}

const titleText = (title: string): string => printValueExpression(stringValue(title));

function blockLines(block: NodeTestBlock): string[] {
	const cases = block.cases.flatMap((each) => [
		...(each.knownFailure === undefined ? [] : [`  // known-failing: ${each.knownFailure}`]),
		`  it${each.knownFailure === undefined ? '' : '.skip'}(${titleText(each.title)}, () => {`,
		...each.statements.map(statementText),
		'  });'
	]);
	const head = block.knownFailure === undefined ? [`describe(${titleText(block.title)}, () => {`] : [`// known-failing: ${block.knownFailure}`, `describe.skip(${titleText(block.title)}, () => {`];
	return [...head, ...cases, '});', ''];
}

function nodeTestsText(input: NodeTestsEmitInput): string {
	return [
		GENERATED_HEADER,
		"import { describe, it, expect } from 'vitest';",
		"import { createEngine } from '@sittir/common';",
		"import { sharedEngine } from '@sittir/common/testing';",
		"import { isNode, Source, sourceOf } from '@sittir/common/utils';",
		"import language from '../src/index.ts';",
		'',
		"const engines = { record: await sharedEngine(() => createEngine(language)), object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' })) };",
		'const TSKindId = engines.record.kinds;',
		'',
		'function expectBuiltNode(node: object): void {',
		'  expect(sourceOf(node)).toBe(Source.Factory);',
		"  expect('$source' in node).toBe(false);",
		'  expect(isNode(node)).toBe(true);',
		'  expect(isNode(Object.fromEntries(Object.entries(node)))).toBe(false);',
		'}',
		'',
		...(input.untested.length === 0 ? [] : ['// Untested: no builder call builds the child each needs', ...input.untested.map((entry) => `//   ${entry}`), '']),
		"describe.each(Object.entries(engines))('%s construction', (_, { build: ir }) => {",
		...input.blocks.flatMap(blockLines),
		'});'
	].join('\n');
}

function branchBlocks(
	node: AssembledNode,
	kind: string,
	key: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	writesTextOf: (kind: string) => boolean
): NodeTestBlock[] {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound) || nodeStorage instanceof AssembledList || !node.ownSurface) return [];
	if (testConstructsWithChildren(node, nodeMap)) return childrenBlocks(node, kind, key, kindEntries, nodeMap, writesTextOf(kind));

	const { typeConfigArg, renderConfigArg, registeredOptionsArg } = factoryCallArgs(node as AuthoredCompound | AssembledAlias<AuthoredCompound>, nodeMap, kindEntries);
	const renderArgs = callArgsOf(renderConfigArg, registeredOptionsArg);
	return [
		{
			title: kind,
			cases: [
				typeCase(irValue(key), callArgsOf(typeConfigArg, registeredOptionsArg), kind, kindEntries, nodeMap),
				renderCase(key, renderArgs, registeredOptionsArg !== undefined, writesTextOf(kind))
			]
		}
	];
}

function typeCase(
	target: ValueExpression,
	args: readonly ValueExpression[],
	kind: string,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap,
	more: readonly NodeTestStatement[] = []
): NodeTestCase {
	return {
		title: 'factory produces correct type',
		statements: [bound('node', callValue(target, ...args)), toBe(memberValue(NODE, '$type'), testTypeDiscriminant(kind, kindEntries, nodeMap)), builtNodeCheck, ...more]
	};
}

function renderCase(
	key: string,
	args: readonly ValueExpression[],
	hasRegisteredOptions: boolean,
	writesText: boolean,
	texts: readonly string[] = []
): NodeTestCase {
	const [first] = args;
	const hasRenderContent = hasRegisteredOptions || args.length > 1 || (first !== undefined && !(first.kind === 'objectValue' && first.members.length === 0));
	const node = bound('node', callValue(irValue(key), ...args));
	if (!(hasRenderContent && writesText)) {
		return { title: 'render does not throw on minimal config', statements: [node, expectation(arrowValue([], rendered()), { kind: 'notToThrow' })] };
	}
	return {
		title: 'render produces non-empty string',
		statements: [
			node,
			bound('rendered', rendered()),
			nonEmpty(memberValue(nameValue('rendered'), 'length')),
			...[...new Set(texts)].map((text) => expectation(nameValue('rendered'), { kind: 'toContain', text }))
		]
	};
}

function armSeats(rule: RenderRule, ctx: OwnedSlotsCtx): readonly AssembledNonterminal[] {
	const { multiplicity } = rule as { multiplicity?: Multiplicity };
	if (!guaranteesOne(multiplicity) || isSeamChoice(rule)) return [];
	if (rule.type === SEQ) return rule.members.flatMap((member) => armSeats(member as RenderRule, ctx));
	const slot = slotWrittenAt(rule, ctx);
	if (rule.type !== CHOICE) return slot === undefined ? [] : [slot];
	const arms = rule.members.map((member) => armSeats(member as RenderRule, ctx));
	if (arms.some((arm) => arm.every(isRequired))) return [];
	return slot === undefined ? arms[0]! : [slot];
}

interface MinimalSlotsCtx {
	readonly nodeMap: NodeMap;
}

function minimalArm(node: Pick<AbstractAssembledCompound, 'kind' | 'slots'>, ctx: MinimalSlotsCtx, holding?: string) {
	const held = ctx.nodeMap.nodes.get(node.kind);
	const exclusive = held === undefined ? undefined : exclusiveArmsOfNode(held);
	if (exclusive === undefined) return undefined;
	const required = new Set(node.slots.filter(isRequired).map((slot) => slot.propertyName));
	const arms = holding === undefined ? exclusive.arms : exclusive.arms.filter((arm) => arm.keys.includes(holding));
	const arm = arms.find((candidate) => candidate.needed.every((key) => key === holding || required.has(key))) ?? arms[0];
	return arm === undefined ? undefined : { keys: exclusive.keys, arm };
}

function minimalSlots(node: Pick<AbstractAssembledCompound, 'kind' | 'slots'>, ctx: MinimalSlotsCtx): ReadonlySet<AssembledNonterminal> {
	const rule = ctx.nodeMap.normalizedRules?.[node.kind];
	const inRule = rule === undefined ? [] : armSeats(rule, { owned: ctx.nodeMap.slotByRuleId.get(node.kind) });
	const chosen = minimalArm(node, ctx);
	const outsideArms = inRule.filter((slot) => chosen?.keys.includes(slot.propertyName) !== true);
	const inArm = node.slots.filter((slot) => chosen?.arm.needed.includes(slot.propertyName) === true);
	return new Set([...node.slots.filter(isRequired), ...outsideArms, ...inArm]);
}

function factoryCallArgs(
	node: AuthoredCompound | AssembledAlias<AuthoredCompound>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	strict = false,
	at: DummyAt = TOP,
	options?: DummyOptions
): { typeConfigArg: ValueExpression | undefined; renderConfigArg: ValueExpression | undefined; registeredOptionsArg: ValueExpression | undefined } {
	const registeredSet = new Set(registeredSlots(storageNodeOf(node)));
	const shape = { kind: node.kind, slots: storageNodeOf(node).slots };
	const minimal = minimalSlots(shape, { nodeMap });
	const arm = minimalArm(shape, { nodeMap })?.arm;
	const inArm = (f: AssembledNonterminal): boolean => arm === undefined || arm.keys.includes(f.propertyName);
	const seated = (f: AssembledNonterminal): boolean => minimal.has(f) || (options?.populateOptional === true && !isListStorage(f, nodeMap) && inArm(f));
	const inner: DummyOptions | undefined = options?.texts === undefined ? undefined : { texts: options.texts };
	const typeConfigParts: ObjectValueMember[] = [];
	for (const f of storageNodeOf(node).slots) {
		if (registeredSet.has(f)) continue;
		if (seated(f)) typeConfigParts.push(...fieldDummyParts(f, nodeMap, kindEntries, strict, at, inner));
	}
	const singleFieldSlot = resolveDirectFactorySlot(node, nodeMap);
	const singleFieldIsKindEnum =
		!strict && singleFieldSlot !== undefined && kindEnumTextIdPairs(singleFieldSlot, nodeMap, kindEntries).length > 0;

	let typeConfigArg: ValueExpression | undefined;
	let renderConfigArg: ValueExpression | undefined;
	if (singleFieldSlot && !singleFieldIsKindEnum) {
		const sole = singleFieldSlot;
		const dummy = dummyValue(sole, nodeMap, kindEntries, strict, at, inner);
		typeConfigArg = isRequired(sole) ? dummy : undefined;
		renderConfigArg = dummy;
	} else {
		typeConfigArg = objectFrom(typeConfigParts);
		renderConfigArg = typeConfigArg;
	}
	const registeredRequired = [...registeredSet].filter(isRequired);
	const registeredOptionsArg =
		registeredRequired.length === 0
			? undefined
			: objectFrom(registeredRequired.map((f) => ({ key: f.propertyName, value: strictOptionDummy(f, nodeMap, kindEntries, at) })));
	return { typeConfigArg, renderConfigArg, registeredOptionsArg };
}

function soleSlotDummyKind(
	node: AuthoredCompound,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	visiting: ReadonlySet<string>
): { facts: SoleSlotFacts; firstKindName: string | undefined } | null {
	const facts = soleSlotFacts(node, nodeMap);
	if (facts === null) return null;
	const candidateKindNames = facts.slot.values
		.map((v) => (isNodeRef(v) ? storageKindOfRef(v.node) : undefined) ?? v.parseKind?.name)
		.filter((n) => n !== undefined);
	const firstKindName =
		candidateKindNames.length > 0
			? resolveConcreteKind(candidateKindNames, nodeMap, kindEntries, new Set([...visiting, node.kind]))
			: undefined;
	return { facts, firstKindName };
}

function patternSlotDummy(slot: AssembledNonterminal): ValueExpression | undefined {
	const patternValue = slot.values.find(isPatternValue);
	if (patternValue === undefined) return undefined;
	const sample = pickSampleForPattern(patternValue.pattern);
	return sample === null ? assertedValue(stringValue('test'), 'any') : stringValue(sample);
}

function childrenCallArgs(
	node: AuthoredCompound | AssembledAlias<AuthoredCompound>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	at: DummyAt,
	options?: DummyOptions
): ValueExpression[] {
	const value = childrenCallValueArg(storageNodeOf(node), nodeMap, kindEntries, at, options);
	const registeredRequired = registeredSlots(storageNodeOf(node)).filter(isRequired);
	if (registeredRequired.length === 0) return callArgsOf(value, undefined);
	const registered = objectFrom(registeredRequired.map((f) => ({ key: f.propertyName, value: strictOptionDummy(f, nodeMap, kindEntries, at) })));
	if (leadingOptionsOf(node, nodeMap) !== undefined) return value === undefined ? [registered] : [registered, value];
	return callArgsOf(value, registered);
}

function childrenCallValueArg(
	node: AuthoredCompound,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	at: DummyAt,
	options?: DummyOptions
): ValueExpression | undefined {
	const patternDummy = node.soleSlot === undefined ? undefined : patternSlotDummy(node.soleSlot);
	if (patternDummy !== undefined) return patternDummy;
	const resolved = soleSlotDummyKind(node, nodeMap, kindEntries, at.visiting);
	if (resolved === null || resolved.firstKindName === undefined) return undefined;
	const { facts, firstKindName } = resolved;
	const requiredSingular = !facts.multiple && facts.required;
	return requiredSingular || facts.nonEmpty ? dummyChild(firstKindName, nodeMap, kindEntries, at.depth, at.visiting, options) : undefined;
}

function subFactoryChildrenArgs(
	node: AuthoredCompound,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): ValueExpression[] {
	const patternDummy = node.soleSlot === undefined ? undefined : patternSlotDummy(node.soleSlot);
	if (patternDummy !== undefined) return [patternDummy];
	const resolved = soleSlotDummyKind(node, nodeMap, kindEntries, TOP.visiting);
	if (resolved === null || resolved.firstKindName === undefined) return [];
	return [dummyChild(resolved.firstKindName, nodeMap, kindEntries, TOP.depth, TOP.visiting)];
}

function childBareCallArgs(
	child: AssembledNode,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	withOptions = false
): ValueExpression[] | undefined {
	switch (child.modelType) {
		case 'alias':
			switch (child.storageNode.modelType) {
				case 'keyword':
				case 'punctuation':
					return isBuilderTextLeaf(child) ? [dummyChild(child.kind, nodeMap, kindEntries, TOP.depth, TOP.visiting)] : undefined;
				default:
					return childBareCallArgs(child.storageNode, nodeMap, kindEntries, withOptions);
			}
		case 'branch':
		case 'lexedPattern':
		case 'envelope':
		case 'polymorph':
		case 'supertypeEnvelope': {
			if (!(child instanceof AbstractAssembledCompound) || child instanceof AssembledList) return undefined;
			if (testConstructsWithChildren(child, nodeMap)) {
				return subFactoryChildrenArgs(child, nodeMap, kindEntries);
			}
			const { renderConfigArg, registeredOptionsArg } = factoryCallArgs(child, nodeMap, kindEntries);
			return callArgsOf(renderConfigArg, withOptions ? registeredOptionsArg : undefined);
		}
		case 'list':
			return [dummyValueForField(canonicalSeparatedListField(child), nodeMap, kindEntries, 0, new Set())];
		case 'pattern': {
			const sample = pickSampleForPattern(child.textPattern);
			return sample === null ? undefined : [stringValue(sample)];
		}
		case 'keyword':
		case 'punctuation':
			return isBuilderTextLeaf(child) ? [dummyChild(child.kind, nodeMap, kindEntries, TOP.depth, TOP.visiting)] : undefined;
		case 'enum': {
			const first = child.values[0];
			return first === undefined ? undefined : [stringValue(first)];
		}
		default:
			return undefined;
	}
}

function residualParts(parent: string, sub: { readonly slot: AssembledNonterminal; readonly residual: readonly AssembledNonterminal[] }, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ObjectValueMember[] {
	const needed = minimalArm({ kind: parent, slots: sub.residual }, { nodeMap }, sub.slot.propertyName)?.arm.needed ?? [];
	return sub.residual.filter((f) => isRequired(f) || needed.includes(f.propertyName)).flatMap((f) => fieldDummyParts(f, nodeMap, kindEntries));
}

function formCallArgs(parent: string, form: { readonly slot: AssembledNonterminal; readonly residual: readonly AssembledNonterminal[] }, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): ValueExpression[] {
	if (form.residual.length === 0) return [];
	const node = nodeMap.nodes.get(parent)!;
	if (configFactoryShape(node, form.residual, nodeMap) === 'config') return [objectFrom(residualParts(parent, form, nodeMap, kindEntries))];
	const sole = form.residual[0]!;
	return isRequired(sole) ? [dummyValue(sole, nodeMap, kindEntries)] : [];
}

function fieldDummyParts(f: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], strict = false, at: DummyAt = TOP, options?: DummyOptions): ObjectValueMember[] {
	const token = f.values.filter(isNodeRef).map((value) => nodeMap.nodes.get(storageKindOfRef(value.node))).find(isDelimiterToken);
	if (token === undefined) return [{ key: f.propertyName, value: dummyValue(f, nodeMap, kindEntries, strict, at, options) }];
	return token.configSlots.filter(isRequired).map((facet) => ({ key: facet.propertyName, value: dummyValue(facet, nodeMap, kindEntries, strict, at, options) }));
}

function objectFrom(members: readonly ObjectValueMember[]): ValueExpression {
	return objectValue(members, false);
}

function subFactoryCallArgs(
	parent: string,
	sub: SubFactory,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	isEmitted: (kind: string) => boolean,
	bundledKinds: ReadonlySet<string>,
	visiting: ReadonlySet<string> = new Set()
): ValueExpression[] | undefined {
	if (sub.arm.via === 'value') return formCallArgs(parent, sub, nodeMap, kindEntries);

	const { child, path } = sub.arm;
	let childArgs: ValueExpression[] | undefined;
	if (path.length === 0) {
		childArgs = childBareCallArgs(child, nodeMap, kindEntries, sub.residual.length === 0);
	} else {
		if (!bundledKinds.has(child.kind) || visiting.has(child.kind)) return undefined;
		const nested = subFactoriesOf(child, nodeMap, { isEmitted }).entries.find((e) => e.name === path[0]);
		if (nested === undefined) return undefined;
		const nextVisiting = new Set([...visiting, child.kind]);
		childArgs = subFactoryCallArgs(child.kind, nested, nodeMap, kindEntries, isEmitted, bundledKinds, nextVisiting);
	}
	if (childArgs === undefined) return undefined;
	if (sub.residual.length === 0) return childArgs;

	const residual = residualParts(parent, sub, nodeMap, kindEntries);
	const mergeShaped = path.length === 0 && sub.merges;
	if (mergeShaped) {
		const [only, ...more] = childArgs;
		if (only?.kind !== 'objectValue' || more.length > 0) return undefined;
		return [objectFrom([...residual, ...only.members])];
	}
	if (storageNodeOf(child).parameterless) return [objectFrom(residual)];
	const seated = seatsConfigChild(sub, nodeMap) ? (childArgs[0] ?? objectFrom([])) : arrayValue(childArgs);
	return [objectFrom([...residual, { key: sub.slot.propertyName, value: seated }])];
}

function subFactoryBase(node: AssembledNode, key: string, polymorphWires: PolymorphWires): string | undefined {
	if (polymorphWires.bundledKinds.has(node.kind)) return key;
	const route = node.builderPath;
	return route === undefined || route.length < 2 ? undefined : route.join('.');
}

function pinnedValueStatements(name: string, slot: AssembledNonterminal, storage: TextValueStorage, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): NodeTestStatement[] {
	const local = nameValue(name);
	const text: ValueExpression = { kind: 'callValue', callee: { kind: 'memberValue', object: local, property: '$text', optional: true }, arguments: [], optional: true };
	return [
		bound(name, callValue(memberValue(assertedValue(NODE, 'any'), slot.propertyName))),
		toBe(nullishValue(text, local), valueStorageValue(storage, resolveFieldStorageInfo(slot, nodeMap), kindEntries))
	];
}

function registeredChain(
	built: ValueExpression,
	slots: readonly AssembledNonterminal[],
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): ValueExpression {
	return slots.reduce((chain, f) => callValue(memberValue(memberValue(chain, '$with'), f.propertyName), strictOptionDummy(f, nodeMap, kindEntries)), built);
}

function subFactoryBlocks(
	unbuilt: string[],
	node: AssembledNode,
	kind: string,
	base: string | undefined,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	polymorphWires: PolymorphWires,
	expectTestFailures: Readonly<Record<string, string>> | undefined,
	writesTextOf: (kind: string) => boolean
): NodeTestBlock[] {
	if (base === undefined) return [];
	const { isEmitted } = polymorphWires;
	const bundledKinds = new Set(polymorphWires.keyByKind.keys());
	const wireSet = polymorphWires.byKind.get(kind);
	const entries = wireSet?.subs ?? [];
	const aliases = wireSet?.aliases ?? [];
	const forms = wireSet?.forms ?? [];
	if (entries.length === 0 && aliases.length === 0 && forms.length === 0) return [];

	const writes = (of: string): NodeTestStatement[] => (writesTextOf(of) ? [nonEmpty(memberValue(rendered(), 'length'))] : []);
	const target = (path: string, knownFailure: string | undefined): ValueExpression =>
		membersValue(knownFailure === undefined ? irValue(base) : assertedValue(irValue(base), 'any'), path);
	const cases: NodeTestCase[] = [];
	for (const form of forms) {
		buildable(cases, unbuilt, `${kind}.${form.name}`, () => [
			{
				title: `${form.name} builds the parent`,
				statements: [
					bound('node', callValue(irValue(base, form.name), ...formCallArgs(kind, { slot: form.pins[0]!.slot, residual: form.residual }, nodeMap, kindEntries))),
					toBe(memberValue(NODE, '$type'), testTypeDiscriminant(kind, kindEntries, nodeMap)),
					...form.pins.flatMap(({ slot, storage }) => pinnedValueStatements(slot.propertyName, slot, storage, nodeMap, kindEntries)),
					...writes(kind)
				]
			}
		]);
	}
	for (const sub of entries) {
		buildable(cases, unbuilt, `${kind}.${sub.name}`, () => {
			const args = subFactoryCallArgs(kind, sub, nodeMap, kindEntries, isEmitted, bundledKinds);
			if (args === undefined) return [];
			const spelling = emittedArmPath(kind, [sub.name], polymorphWires).join('.');
			const knownFailure = expectTestFailures?.[`${kind}.${spelling}`];
			const nodeStorage = storageNodeOf(node);
			const registered = nodeStorage instanceof AbstractAssembledCompound ? registeredSlots(nodeStorage).filter((f) => f !== sub.slot && isRequired(f)) : [];
			const seated = callValue(memberValue(assertedValue(NODE, 'any'), sub.slot.propertyName));
			const slotStorageInfo = resolveFieldStorageInfo(sub.slot, nodeMap);
			const slotIsKindEnum = slotStorageInfo.kind === 'kindEnum' || slotStorageInfo.kind === 'mixedEnum';
			const seatedEnumId = slotIsKindEnum && sub.arm.via !== 'value' ? slotStorageInfo.enumKindsById.get(sub.arm.child.kind) : undefined;
			const seatedStatements = (): NodeTestStatement[] => {
				if (sub.arm.via === 'value') return pinnedValueStatements('seated', sub.slot, sub.arm.storage, nodeMap, kindEntries);
				if (wrapperChainOfSlot(nodeMap, sub.slot) !== undefined) return [defined(seated)];
				if (!slotIsKindEnum) return [toBe({ kind: 'memberValue', object: seated, property: '$type', optional: true }, testTypeDiscriminant(sub.arm.child.kind, kindEntries, nodeMap))];
				if (seatedEnumId !== undefined) return [toBe(seated, kindIdValue(seatedEnumId, kindEntries))];
				return [defined(seated)];
			};
			return [
				{
					title: `${spelling} builds the parent`,
					...skipped(knownFailure),
					statements: [
						bound('node', registeredChain(callValue(target(spelling, knownFailure), ...args), registered, nodeMap, kindEntries)),
						toBe(memberValue(NODE, '$type'), testTypeDiscriminant(kind, kindEntries, nodeMap)),
						...seatedStatements(),
						...writes(kind)
					]
				}
			];
		});
	}
	for (const alias of aliases) {
		buildable(cases, unbuilt, `${kind}.${alias.name}`, () => {
			const child = alias.child;
			const args = childBareCallArgs(child, nodeMap, kindEntries);
			if (args === undefined) return [];
			const knownFailure = expectTestFailures?.[`${kind}.${alias.name}`];
			const childStorage = storageNodeOf(child);
			const registered = childStorage instanceof AbstractAssembledCompound ? registeredSlots(childStorage).filter(isRequired) : [];
			const callTarget = target(alias.name, knownFailure);
			const childType = testTypeDiscriminant(child.kind, kindEntries, nodeMap);
			const statements = childStorage.unit
				? [toBe(callTarget, childType)]
				: [
						bound('node', registeredChain(callValue(callTarget, ...args), registered, nodeMap, kindEntries)),
						toBe(memberValue(NODE, '$type'), childType),
						...writes(child.kind)
					];
			return [{ title: `${alias.name} builds the ${child.kind} form`, ...skipped(knownFailure), statements }];
		});
	}
	return cases.length === 0 ? [] : [{ title: `${kind} sub-factories`, cases }];
}

function kindIdValue(id: number, kindEntries: readonly KindEnumEntry[]): ValueExpression {
	const entry = kindEntries.find((candidate) => candidate.id === id);
	if (entry === undefined) throw new Error(`the kind catalog has no entry with id ${id}`);
	return valueOfKindType(kindIdType(entry));
}

function childrenBlocks(
	node: AssembledNode,
	kind: string,
	key: string,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap,
	writesText: boolean
): NodeTestBlock[] {
	const texts: string[] = [];
	const args = childrenCallArgs(node as AuthoredCompound | AssembledAlias<AuthoredCompound>, nodeMap, kindEntries, TOP, { texts, populateOptional: true });
	return [{ title: kind, cases: [typeCase(irValue(key), args, kind, kindEntries, nodeMap), renderCase(key, args, false, writesText, texts)] }];
}

function separatedListBlocks(
	node: AssembledNode,
	kind: string,
	key: string,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap
): NodeTestBlock[] {
	const storage = storageNodeOf(node);
	if (storage.modelType !== 'list') return [];

	const contentSlot = canonicalSeparatedListField(storage);
	const elements = repeatedDummy(dummyValueForField(contentSlot, nodeMap, kindEntries, 0, new Set()), storage.minimum);
	const args = [spreadValue(arrayValue(elements))];
	return [
		{
			title: kind,
			cases: [
				typeCase(irValue(key), args, kind, kindEntries, nodeMap),
				{ title: 'render produces non-empty string', statements: [bound('node', callValue(irValue(key), ...args)), nonEmpty(memberValue(rendered(), 'length'))] }
			]
		}
	];
}

function leafBlocks(
	node: AssembledNode,
	kind: string,
	key: string,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap
): NodeTestBlock[] {
	const storage = storageNodeOf(node);
	const pattern = storage.modelType === 'pattern' ? storage.textPattern : undefined;
	const sample = pickSampleForPattern(pattern);
	if (sample === null) return [];
	const text = toBe(callValue(memberValue(NODE, '$text')), stringValue(sample));
	return [{ title: kind, cases: [typeCase(irValue(key), [stringValue(sample)], kind, kindEntries, nodeMap, [text])] }];
}

function pickSampleForPattern(pattern: string | undefined): string | null {
	if (!pattern) return 'test';
	const candidates = [
		'test',
		'a',
		'x',
		'1',
		'0',
		'_a',
		'$x',
		'#!/bin/sh',
		'/* */',
		'"hello"',
		"'h'",
		'0x1',
		'1.0',
		'1e0',
		'1u32',
		'1_0',
		'{{',
		'.',
		'!a',
		'// a',
		'# a',
		'#x',
		'\\n',
		'\\\n',
		'\n',
		' '
	];
	const compiled = compileAnchoredPattern(pattern);
	if (!('regex' in compiled)) return null;
	for (const c of candidates) {
		if (compiled.regex.test(c)) return c;
	}
	return samplePattern(pattern);
}

function keywordBlocks(
	node: AssembledNode,
	kind: string,
	key: string,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap
): NodeTestBlock[] {
	if (!isBuilderTextLeaf(node)) return [];
	return [{ title: kind, cases: [{ title: 'is the kind id', statements: [toBe(irValue(key), testTypeDiscriminant(kind, kindEntries, nodeMap))] }] }];
}

function resolveConcreteKind(
	candidates: readonly string[],
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	onPath: ReadonlySet<string>
): string {
	const seen = new Set<string>();
	const enumCandidates: string[] = [];
	const nonLeafCandidates: string[] = [];
	const queue = [...candidates];
	while (queue.length > 0) {
		const current = queue.shift()!;
		if (seen.has(current)) continue;
		seen.add(current);
		const node = nodeMap.nodes.get(current);
		if (!node) continue;
		const storage = storageNodeOf(node);
		if (storage instanceof AssembledSupertype) {
			queue.push(...storage.subtypeNames);
			continue;
		}
		if (!hasCatalogEntry(kindEntries, current)) continue;
		if (node.surfaceHidden && classifyFactoryEmission(current, node, { nodeMap, kindEntries }) !== 'emit') continue;
		if (storage.modelType === 'pattern' || isFixedTextLeaf(node)) return current;
		if (storage.modelType === 'enum') enumCandidates.push(current);
		else nonLeafCandidates.push(current);
	}
	const offPath = nonLeafCandidates.filter((k) => !onPath.has(k));
	const closing = offPath.find((k) => stubCloses(k, nodeMap, kindEntries, onPath, MAX_DUMMY_DEPTH));
	return closing ?? offPath[0] ?? enumCandidates[0] ?? nonLeafCandidates[0] ?? candidates[0] ?? '';
}

function stubCloses(
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	blocked: ReadonlySet<string>,
	budget: number
): boolean {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined) return false;
	const storage = storageNodeOf(node);
	if (storage instanceof AssembledSupertype)
		return storage.subtypeNames.some((subtype) => stubCloses(subtype, nodeMap, kindEntries, blocked, budget));
	if (!(storage instanceof AbstractAssembledCompound) && !(storage instanceof AssembledList)) return true;
	if (blocked.has(kind) || budget === 0) return false;
	const nextBlocked = new Set(blocked).add(kind);
	return storage.slots
		.filter(isRequired)
		.every((slot) => {
			const kinds = stubKindsOf(slot, nodeMap);
			return kinds.length === 0 || kinds.some((k) => stubCloses(k, nodeMap, kindEntries, nextBlocked, budget - 1));
		});
}

function stubKindsOf(field: AssembledNonterminal, nodeMap: NodeMap): readonly string[] {
	if (patternSlotDummy(field) !== undefined) return [];
	const storageInfo = resolveFieldStorageInfo(field, nodeMap);
	if (isTextEnum(storageInfo) || ['boolean', 'bitflag', 'kindEnum'].includes(storageInfo.kind)) return [];
	return slotKindNames(field);
}

const MAX_DUMMY_DEPTH = 6;

interface DummyOptions {
	/** Receives the text of every leaf the stub seats, so a test can assert the render carries it. */
	readonly texts?: string[];
	/** Also seats the optional single-valued slots of the top-level stub. */
	readonly populateOptional?: boolean;
}

function strictOptionDummy(
	field: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	at: DummyAt = TOP
): ValueExpression {
	const storageInfo = resolveFieldStorageInfo(field, nodeMap);
	if (storageInfo.kind === 'kindEnum' || storageInfo.kind === 'mixedEnum') {
		const enumKind = storageInfo.enumKinds[0];
		if (enumKind !== undefined && kindEntries && hasCatalogEntry(kindEntries, enumKind)) {
			return kindValue(enumKind, kindEntries, nodeMap);
		}
	}
	return dummyValue(field, nodeMap, kindEntries, true, at);
}

function dummyValueForField(
	field: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	depth: number,
	visiting: ReadonlySet<string>,
	options?: DummyOptions
): ValueExpression {
	const patternDummy = patternSlotDummy(field);
	if (patternDummy !== undefined) return patternDummy;
	const storageInfo = resolveFieldStorageInfo(field, nodeMap);
	if (isTextEnum(storageInfo)) {
		return stringValue(storageInfo.texts[0]!);
	}
	if (storageInfo.kind === 'boolean') return booleanValue(true);
	if (storageInfo.kind === 'count') return numberValue(1);
	if (storageInfo.kind === 'bitflag') return assertedValue(numberValue(0), 'never');
	if (storageInfo.kind === 'kindEnum') {
		const enumKind = depth === 0 ? undefined : storageInfo.enumKinds[0];
		if (enumKind !== undefined && hasCatalogEntry(kindEntries, enumKind)) return kindValue(enumKind, kindEntries, nodeMap);
		const text = storageInfo.texts[0];
		if (text !== undefined && !storageInfo.spelled) return kindEnumTextValue(text, kindEntries);
		if (text !== undefined) options?.texts?.push(text);
		return text !== undefined ? stringValue(text) : assertedValue(stringValue('test'), 'any');
	}

	const kinds = stubKindsOf(field, nodeMap);
	if (kinds.length === 0) return assertedValue(stringValue('test'), 'any');
	const concrete = resolveConcreteKind(kinds, nodeMap, kindEntries, visiting);
	return dummyChild(concrete, nodeMap, kindEntries, depth, visiting, options);
}

function dummyChild(
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	depth: number,
	visiting: ReadonlySet<string>,
	options?: DummyOptions
): ValueExpression {
	return assertedValue(childInput(kind, nodeMap, kindEntries, depth, visiting, options), 'never');
}

function childInput(
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	depth: number,
	visiting: ReadonlySet<string>,
	options?: DummyOptions
): ValueExpression {
	const node = nodeMap.nodes.get(kind) ?? nodeMap.nodes.get(`_${kind}`);
	if (node === undefined) throw new Unbuildable(kind);
	const storage = storageNodeOf(node);
	if (storage.modelType === 'enum') {
		const value = storage.values[0];
		if (value === undefined) throw new Unbuildable(kind);
		options?.texts?.push(value);
		return stringValue(value);
	}
	const type = testTypeDiscriminant(kind, kindEntries, nodeMap);
	const nodeStorage = storageNodeOf(node);
	if (isFixedTextLeaf(nodeStorage)) {
		options?.texts?.push(nodeStorage.text);
		return type;
	}
	const text = textSampleOf(node.kind, nodeMap, kindEntries);
	if (text !== undefined) {
		options?.texts?.push(text);
		return objectFrom([{ key: '$type', value: type }, { key: 'text', value: stringValue(text) }]);
	}
	if (!(storage instanceof AbstractAssembledCompound) && !(storage instanceof AssembledList)) throw new Unbuildable(kind);
	if (depth >= MAX_DUMMY_DEPTH || visiting.has(node.kind)) throw new Unbuildable(kind);
	const at: DummyAt = { depth: depth + 1, visiting: new Set(visiting).add(node.kind) };
	const inner: DummyOptions | undefined = options?.texts === undefined ? undefined : { texts: options.texts };
	if (storage instanceof AssembledList) {
		const item = dummyValueForField(canonicalSeparatedListField(storage), nodeMap, kindEntries, at.depth, at.visiting, inner);
		const path = node.builderPath;
		return path?.length === 1 ? callValue(irValue(path[0]!), item) : arrayValue([item]);
	}
	const populateOptional = depth === 0 && options?.populateOptional === true;
	const minimal = minimalSlots({ kind: node.kind, slots: storage.slots }, { nodeMap });
	const parts = storage.slots.flatMap((f) => {
		if (minimal.has(f) || (populateOptional && !isListStorage(f, nodeMap))) return fieldDummyParts(f, nodeMap, kindEntries, false, at, inner);
		return isListStorage(f, nodeMap) ? [{ key: f.propertyName, value: arrayValue([]) }] : [];
	});
	return objectFrom([{ key: '$type', value: type }, ...parts]);
}

const textSamples = new WeakMap<NodeMap, ReadonlyMap<string, string | null>>();

function textSampleOf(kind: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string | undefined {
	let samples = textSamples.get(nodeMap);
	if (samples === undefined) {
		samples = new Map(
			builtFromText(nodeMap, kindEntries).flatMap((entry): [string, string | null][] => {
				switch (entry.form) {
					case 'stored':
						return [[entry.kind, delimiterSample(entry.kind, nodeMap) ?? pickSampleForPattern(storageNodeOf(entry.node).textPattern)]];
					case 'interior':
						return [[entry.kind, pickSampleForPattern(entry.interior.regex)]];
					case 'fixed':
					case 'affixed':
						return [];
				}
			})
		);
		textSamples.set(nodeMap, samples);
	}
	const sample = samples.get(kind);
	if (sample === null) throw new Unbuildable(kind);
	return sample;
}

function dummyValue(
	field: AssembledNonterminal,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	strict = false,
	at: DummyAt = TOP,
	options?: DummyOptions
): ValueExpression {
	const chain = wrapperChainOfSlot(nodeMap, field);
	if (chain !== undefined) {
		const last = chain.slots[chain.slots.length - 1]!;
		const inner = dummyValue(last, nodeMap, kindEntries, strict, at, options);
		const listMinima = chain.storage.flatMap((kind) => {
			const node = nodeMap.nodes.get(kind);
			const storage = node === undefined ? undefined : storageNodeOf(node);
			return storage instanceof AssembledList ? [storage.minimum] : [];
		});
		const listed = isMultiple(field) || chain.slots.some((slot) => isMultiple(slot)) || listMinima.length > 0;
		return listed && !isMultiple(last) ? arrayValue(repeatedDummy(inner, Math.max(0, ...listMinima) as 0 | 1 | 2)) : inner;
	}
	const kw = keywordPresenceKind(field, nodeMap);
	if (kw === 'boolean') return booleanValue(true);
	if (kw === 'count') return numberValue(1);
	if (kw === 'bitflag') return assertedValue(numberValue(0), 'never');
	if (strict) {
		const storageInfo = resolveFieldStorageInfo(field, nodeMap);
		const text = storageInfo.texts[0];
		if (storageInfo.kind === 'kindEnum' && text !== undefined) return kindEnumTextValue(text, kindEntries);
	}
	const value = dummyValueForField(field, nodeMap, kindEntries, at.depth, at.visiting, options);
	return isMultiple(field) ? arrayValue(repeatedDummy(value, slotMinimum(field))) : value;
}

function repeatedDummy(value: ValueExpression, minimum: 0 | 1 | 2): ValueExpression[] {
	return minimum === 2 ? [value, value] : [value];
}

function delimiterSamples(nodeMap: NodeMap): ReadonlyMap<string, string> {
	return new Map(
		[...nodeMap.nodes.values()].flatMap((node) => {
			const storage = storageNodeOf(node);
			return storage instanceof AbstractAssembledCompound ? [...(storage.delimiterSamples ?? [])] : [];
		})
	);
}

const delimiterSampleCache = new WeakMap<NodeMap, ReadonlyMap<string, string>>();

function delimiterSample(kind: string, nodeMap: NodeMap): string | undefined {
	if (!delimiterSampleCache.has(nodeMap)) delimiterSampleCache.set(nodeMap, delimiterSamples(nodeMap));
	return delimiterSampleCache.get(nodeMap)!.get(kind);
}
