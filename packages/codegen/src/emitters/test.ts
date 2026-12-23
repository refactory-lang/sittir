import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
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
import { kindDiscriminantExpr, kindDiscriminantExprForId } from './kind-discriminant.ts';
import { collectKindEntries, hasCatalogEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { canonicalSeparatedListField, testConstructsWithChildren, isRequired, isMultiple, slotMinimum, kindEnumTextIdPairs, escForSource } from './shared.ts';
import { soleSlotFacts, type SoleSlotFacts } from '../compiler/model/shared.ts';
import { resolveDirectFactorySlot } from '../compiler/model/shared.ts';
import { refersTo, writesText } from './render-body.ts';
import { type Body } from '@sittir/model/render-body';
import { builtFromText } from './built-from-text.ts';
import { valueStorageExpr, kindEnumTextExpr } from './factories.ts';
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

function testTypeDiscriminant(
	kind: string,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap
): string {
	if (!hasCatalogEntry(kindEntries, kind)) return `'${kind}'`;
	return kindDiscriminantExpr(kind, nodeMap, kindEntries);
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

function callArgsOf(arg: string, registeredOptionsArg: string | undefined): string {
	return registeredOptionsArg === undefined ? arg : `${arg === '' ? 'undefined' : arg}, ${registeredOptionsArg}`;
}

function buildable(lines: string[], unbuilt: string[], label: string, emit: (target: string[]) => void): void {
	const target: string[] = [];
	try {
		emit(target);
	} catch (error) {
		if (!(error instanceof Unbuildable)) throw error;
		unbuilt.push(`${label} (${error.kind})`);
		return;
	}
	lines.push(...target);
}

export function emitTests(config: EmitTestsConfig): string {
	const { nodeMap } = config;
	const kindEntries = collectKindEntries(nodeMap, config.generatedIdTables);
	const polymorphWires = collectPolymorphWires(nodeMap, { silent: true });
	const { renderBodies } = config;
	const layout = new Set(declaresWhitespace(nodeMap) ? layoutSymbolsOf(nodeMap).values() : []);
	const writesTextOf = (kind: string): boolean => renderBodies === undefined || rendersText(kind, nodeMap, renderBodies, layout, new Set());

	const lines: string[] = [];
	const unbuilt: string[] = [];
	for (const [kind, node] of nodeMap.nodes) {
		if (node.surfaceHidden) continue;
		if (!node.factoryName) continue;
		if (!hasCatalogEntry(kindEntries, kind)) continue;
		const key = exportedIrKeyOf(node);
		if (!key) continue;
		if (!isValidIdent(key)) continue;

		const knownFailure = config.expectTestFailures?.[kind];
		const target: string[] = [];
		const emit = (each: (into: string[]) => void): void => buildable(target, unbuilt, kind, each);

		const branchTest = (compound: AuthoredCompound | AssembledAlias<AuthoredCompound>): void => {
			emit((into) => emitBranchTest(into, compound, kind, key, nodeMap, kindEntries, writesTextOf));
			emitSubFactoryTests(target, unbuilt, compound, kind, subFactoryBase(compound, key, polymorphWires), nodeMap, kindEntries, polymorphWires, config.expectTestFailures, writesTextOf);
		};
		const listTest = (list: AssembledList | AssembledAlias<AssembledList>): void => emit((into) => emitSeparatedListTest(into, list, kind, key, kindEntries, nodeMap));
		const patternTest = (leaf: AssembledPattern | AssembledAlias<AssembledPattern>): void => {
			if (!leaf.tokenForm) emitLeafTest(target, leaf, kind, key, kindEntries, nodeMap);
		};
		const textTest = (leaf: AssembledKeyword | AssembledPunctuation | AssembledAlias<AssembledKeyword | AssembledPunctuation>): void => {
			if (isBuilderTextLeaf(leaf) && !leaf.tokenForm) emitKeywordTest(target, leaf, kind, key, kindEntries, nodeMap);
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

		if (!knownFailure) lines.push(...target);
		else if (target.length > 0) {
			lines.push(`// known-failing: ${knownFailure}`);
			for (const line of target) {
				lines.push(line.startsWith('describe(') ? line.replace(/^describe\(/, 'describe.skip(') : line);
			}
		}
	}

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
		...(unbuilt.length === 0 ? [] : ['// Untested: no builder call builds the child each needs', ...[...new Set(unbuilt)].map((entry) => `//   ${entry}`), '']),
		"describe.each(Object.entries(engines))('%s construction', (_, { build: ir }) => {",
		...lines,
		'});'
	].join('\n');
}

function emitBranchTest(
	lines: string[],
	node: AssembledNode,
	kind: string,
	key: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	writesTextOf: (kind: string) => boolean
): void {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound) || nodeStorage instanceof AssembledList || !node.ownSurface) return;
	if (testConstructsWithChildren(node, nodeMap)) {
		emitChildrenTest(lines, node, kind, key, kindEntries, nodeMap, writesTextOf(kind));
		return;
	}

	const { typeConfigArg, renderConfigArg, registeredOptionsArg } = factoryCallArgs(node as AuthoredCompound | AssembledAlias<AuthoredCompound>, nodeMap, kindEntries);
	const typeCallArgs = callArgsOf(typeConfigArg, registeredOptionsArg);
	lines.push(`describe('${kind}', () => {`);
	lines.push(`  it('factory produces correct type', () => {`);
	lines.push(`    const node = ir.${key}(${typeCallArgs});`);
	lines.push(`    expect(node.$type).toBe(${testTypeDiscriminant(kind, kindEntries, nodeMap)});`);
	lines.push(`    expectBuiltNode(node);`);
	lines.push('  });');

	pushRenderTest(lines, key, renderConfigArg, writesTextOf(kind), registeredOptionsArg);

	lines.push('});');
	lines.push('');
}

function pushRenderTest(
	lines: string[],
	key: string,
	renderArg: string,
	writesText: boolean,
	registeredOptionsArg?: string,
	texts: readonly string[] = []
): void {
	const callArgs = callArgsOf(renderArg, registeredOptionsArg);
	const hasRenderContent = registeredOptionsArg !== undefined || (renderArg !== '{}' && renderArg !== '');
	if (hasRenderContent && writesText) {
		lines.push(`  it('render produces non-empty string', () => {`);
		lines.push(`    const node = ir.${key}(${callArgs});`);
		lines.push(`    const rendered = node.$render!();`);
		lines.push(`    expect(rendered.length).toBeGreaterThan(0);`);
		for (const text of new Set(texts)) lines.push(`    expect(rendered).toContain(${asciiJson(text)});`);
		lines.push('  });');
	} else {
		lines.push(`  it('render does not throw on minimal config', () => {`);
		lines.push(`    const node = ir.${key}(${callArgs});`);
		lines.push(`    expect(() => node.$render!()).not.toThrow();`);
		lines.push('  });');
	}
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
): { typeConfigArg: string; renderConfigArg: string; registeredOptionsArg: string | undefined } {
	const registeredSet = new Set(registeredSlots(storageNodeOf(node)));
	const shape = { kind: node.kind, slots: storageNodeOf(node).slots };
	const minimal = minimalSlots(shape, { nodeMap });
	const arm = minimalArm(shape, { nodeMap })?.arm;
	const inArm = (f: AssembledNonterminal): boolean => arm === undefined || arm.keys.includes(f.propertyName);
	const seated = (f: AssembledNonterminal): boolean => minimal.has(f) || (options?.populateOptional === true && !isListStorage(f, nodeMap) && inArm(f));
	const inner: DummyOptions | undefined = options?.texts === undefined ? undefined : { texts: options.texts };
	const typeConfigParts: string[] = [];
	for (const f of storageNodeOf(node).slots) {
		if (registeredSet.has(f)) continue;
		if (seated(f)) typeConfigParts.push(...fieldDummyParts(f, nodeMap, kindEntries, strict, at, inner));
	}
	const renderConfigParts = [...typeConfigParts];

	const singleFieldSlot = resolveDirectFactorySlot(node, nodeMap);
	const singleFieldIsKindEnum =
		!strict && singleFieldSlot !== undefined && kindEnumTextIdPairs(singleFieldSlot, nodeMap, kindEntries).length > 0;

	let typeConfigArg: string;
	let renderConfigArg: string;
	if (singleFieldSlot && !singleFieldIsKindEnum) {
		const sole = singleFieldSlot;
		const dummy = dummyValue(sole, nodeMap, kindEntries, strict, at, inner);
		typeConfigArg = isRequired(sole) ? dummy : '';
		renderConfigArg = dummy;
	} else {
		typeConfigArg = typeConfigParts.length > 0 ? `{ ${typeConfigParts.join(', ')} }` : '{}';
		renderConfigArg = renderConfigParts.length > 0 ? `{ ${renderConfigParts.join(', ')} }` : '{}';
	}
	const registeredRequired = [...registeredSet].filter(isRequired);
	const registeredOptionsArg =
		registeredRequired.length === 0
			? undefined
			: `{ ${registeredRequired.map((f) => `${f.propertyName}: ${strictOptionDummy(f, nodeMap, kindEntries, at)}`).join(', ')} }`;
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

function patternSlotDummy(slot: AssembledNonterminal): string | undefined {
	const patternValue = slot.values.find(isPatternValue);
	if (patternValue === undefined) return undefined;
	const sample = pickSampleForPattern(patternValue.pattern);
	return sample === null ? "'test' as any" : asciiJson(sample);
}

function childrenCallArgs(
	node: AuthoredCompound | AssembledAlias<AuthoredCompound>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	at: DummyAt,
	options?: DummyOptions
): string {
	const value = childrenCallValueArg(storageNodeOf(node), nodeMap, kindEntries, at, options);
	const registeredRequired = registeredSlots(storageNodeOf(node)).filter(isRequired);
	if (registeredRequired.length === 0) return value;
	const optionsParts = registeredRequired.map((f) => `${f.propertyName}: ${strictOptionDummy(f, nodeMap, kindEntries, at)}`);
	const registered = `{ ${optionsParts.join(', ')} }`;
	if (leadingOptionsOf(node, nodeMap) !== undefined) return value === '' ? registered : `${registered}, ${value}`;
	return callArgsOf(value, registered);
}

function childrenCallValueArg(
	node: AuthoredCompound,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	at: DummyAt,
	options?: DummyOptions
): string {
	const patternDummy = node.soleSlot === undefined ? undefined : patternSlotDummy(node.soleSlot);
	if (patternDummy !== undefined) return patternDummy;
	const resolved = soleSlotDummyKind(node, nodeMap, kindEntries, at.visiting);
	if (resolved === null || resolved.firstKindName === undefined) return '';
	const { facts, firstKindName } = resolved;
	const requiredSingular = !facts.multiple && facts.required;
	return requiredSingular || facts.nonEmpty ? dummyChild(firstKindName, nodeMap, kindEntries, at.depth, at.visiting, options) : '';
}

function subFactoryChildrenArgs(
	node: AuthoredCompound,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string {
	const patternDummy = node.soleSlot === undefined ? undefined : patternSlotDummy(node.soleSlot);
	if (patternDummy !== undefined) return patternDummy;
	const resolved = soleSlotDummyKind(node, nodeMap, kindEntries, TOP.visiting);
	if (resolved === null || resolved.firstKindName === undefined) return '';
	return dummyChild(resolved.firstKindName, nodeMap, kindEntries, TOP.depth, TOP.visiting);
}

function childBareCallArgs(
	child: AssembledNode,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	withOptions = false
): string | undefined {
	switch (child.modelType) {
		case 'alias':
			switch (child.storageNode.modelType) {
				case 'keyword':
				case 'punctuation':
					return isBuilderTextLeaf(child) ? dummyChild(child.kind, nodeMap, kindEntries, TOP.depth, TOP.visiting) : undefined;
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
			if (!withOptions || registeredOptionsArg === undefined) return renderConfigArg;
			return `${renderConfigArg === '' ? 'undefined' : renderConfigArg}, ${registeredOptionsArg}`;
		}
		case 'list':
			return dummyValueForField(canonicalSeparatedListField(child), nodeMap, kindEntries, 0, new Set());
		case 'pattern': {
			const sample = pickSampleForPattern(child.textPattern);
			return sample === null ? undefined : asciiJson(sample);
		}
		case 'keyword':
		case 'punctuation':
			return isBuilderTextLeaf(child) ? dummyChild(child.kind, nodeMap, kindEntries, TOP.depth, TOP.visiting) : undefined;
		case 'enum': {
			const first = child.values[0];
			return first === undefined ? undefined : `'${escForSource(first)}'`;
		}
		default:
			return undefined;
	}
}

function residualParts(parent: string, sub: { readonly slot: AssembledNonterminal; readonly residual: readonly AssembledNonterminal[] }, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string[] {
	const needed = minimalArm({ kind: parent, slots: sub.residual }, { nodeMap }, sub.slot.propertyName)?.arm.needed ?? [];
	return sub.residual.filter((f) => isRequired(f) || needed.includes(f.propertyName)).flatMap((f) => fieldDummyParts(f, nodeMap, kindEntries));
}

function formCallArgs(parent: string, form: { readonly slot: AssembledNonterminal; readonly residual: readonly AssembledNonterminal[] }, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	if (form.residual.length === 0) return '';
	const node = nodeMap.nodes.get(parent)!;
	if (configFactoryShape(node, form.residual, nodeMap) === 'config') return objectFrom(residualParts(parent, form, nodeMap, kindEntries));
	const sole = form.residual[0]!;
	return isRequired(sole) ? dummyValue(sole, nodeMap, kindEntries) : '';
}

function fieldDummyParts(f: AssembledNonterminal, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], strict = false, at: DummyAt = TOP, options?: DummyOptions): string[] {
	const token = f.values.filter(isNodeRef).map((value) => nodeMap.nodes.get(storageKindOfRef(value.node))).find(isDelimiterToken);
	if (token === undefined) return [`${f.propertyName}: ${dummyValue(f, nodeMap, kindEntries, strict, at, options)}`];
	return token.configSlots.filter(isRequired).map((facet) => `${facet.propertyName}: ${dummyValue(facet, nodeMap, kindEntries, strict, at, options)}`);
}

function objectLiteralInner(text: string): string | undefined {
	const trimmed = text.trim();
	if (trimmed === '{}') return '';
	if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return undefined;
	return trimmed.slice(1, -1).trim();
}

function objectFrom(parts: readonly string[]): string {
	return parts.length > 0 ? `{ ${parts.join(', ')} }` : '{}';
}

function subFactoryCallArgs(
	parent: string,
	sub: SubFactory,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	isEmitted: (kind: string) => boolean,
	bundledKinds: ReadonlySet<string>,
	visiting: ReadonlySet<string> = new Set()
): string | undefined {
	if (sub.arm.via === 'value') return formCallArgs(parent, sub, nodeMap, kindEntries);

	const { child, path } = sub.arm;
	let childArgs: string | undefined;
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
		const inner = objectLiteralInner(childArgs);
		if (inner === undefined) return undefined;
		const parts = inner.length > 0 ? [...residual, inner] : residual;
		return objectFrom(parts);
	}
	if (storageNodeOf(child).parameterless) return objectFrom(residual);
	if (seatsConfigChild(sub, nodeMap)) {
		return objectFrom([...residual, `${sub.slot.propertyName}: ${childArgs === '' ? '{}' : childArgs}`]);
	}
	const tuple = childArgs === '' ? '[]' : `[${childArgs}]`;
	return objectFrom([...residual, `${sub.slot.propertyName}: ${tuple}`]);
}

function subFactoryBase(node: AssembledNode, key: string, polymorphWires: PolymorphWires): string | undefined {
	if (polymorphWires.bundledKinds.has(node.kind)) return key;
	const route = node.builderPath;
	return route === undefined || route.length < 2 ? undefined : route.join('.');
}

function pinnedValueLines(local: string, slot: AssembledNonterminal, storage: TextValueStorage, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly string[] {
	return [
		`    const ${local} = (node as any).${slot.propertyName}();`,
		`    expect(${local}?.$text?.() ?? ${local}).toBe(${valueStorageExpr(storage, resolveFieldStorageInfo(slot, nodeMap), kindEntries)});`
	];
}

function emitSubFactoryTests(
	lines: string[],
	unbuilt: string[],
	node: AssembledNode,
	kind: string,
	base: string | undefined,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	polymorphWires: PolymorphWires,
	expectTestFailures: Readonly<Record<string, string>> | undefined,
	writesTextOf: (kind: string) => boolean
): void {
	if (base === undefined) return;
	const { isEmitted } = polymorphWires;
	const bundledKinds = new Set(polymorphWires.keyByKind.keys());
	const wireSet = polymorphWires.byKind.get(kind);
	const entries = wireSet?.subs ?? [];
	const aliases = wireSet?.aliases ?? [];
	const forms = wireSet?.forms ?? [];
	if (entries.length === 0 && aliases.length === 0 && forms.length === 0) return;

	const cases: string[] = [];
	for (const form of forms) {
		buildable(cases, unbuilt, `${kind}.${form.name}`, (into) => {
			into.push(`  it('${escForSource(form.name)} builds the parent', () => {`);
			into.push(`    const node = ir.${base}.${form.name}(${formCallArgs(kind, { slot: form.pins[0]!.slot, residual: form.residual }, nodeMap, kindEntries)});`);
			into.push(`    expect(node.$type).toBe(${testTypeDiscriminant(kind, kindEntries, nodeMap)});`);
			for (const { slot, storage } of form.pins) into.push(...pinnedValueLines(slot.propertyName, slot, storage, nodeMap, kindEntries));
			if (writesTextOf(kind)) into.push(`    expect(node.$render!().length).toBeGreaterThan(0);`);
			into.push('  });');
		});
	}
	for (const sub of entries) {
		buildable(cases, unbuilt, `${kind}.${sub.name}`, (into) => {
			const args = subFactoryCallArgs(kind, sub, nodeMap, kindEntries, isEmitted, bundledKinds);
			if (args === undefined) return;
			const spelling = emittedArmPath(kind, [sub.name], polymorphWires).join('.');
			const knownFailure = expectTestFailures?.[`${kind}.${spelling}`];
			if (knownFailure !== undefined) into.push(`  // known-failing: ${knownFailure}`);
			into.push(
				`  it${knownFailure !== undefined ? '.skip' : ''}('${escForSource(spelling)} builds the parent', () => {`
			);
			const callTarget = knownFailure !== undefined ? `(ir.${base} as any).${spelling}` : `ir.${base}.${spelling}`;
			const registeredChain = (() => {
				const nodeStorage = storageNodeOf(node);
				if (!(nodeStorage instanceof AbstractAssembledCompound)) return '';
				const required = registeredSlots(nodeStorage).filter((f) => f !== sub.slot && isRequired(f));
				return required.map((f) => `.$with.${f.propertyName}(${strictOptionDummy(f, nodeMap, kindEntries)})`).join('');
			})();
			into.push(`    const node = ${callTarget}(${args})${registeredChain};`);
			into.push(`    expect(node.$type).toBe(${testTypeDiscriminant(kind, kindEntries, nodeMap)});`);
			const slotProp = sub.slot.propertyName;
			const slotStorageInfo = resolveFieldStorageInfo(sub.slot, nodeMap);
			const slotIsKindEnum = slotStorageInfo.kind === 'kindEnum' || slotStorageInfo.kind === 'mixedEnum';
			const seatedEnumId =
				slotIsKindEnum && sub.arm.via !== 'value' ? slotStorageInfo.enumKindsById.get(sub.arm.child.kind) : undefined;
			if (sub.arm.via === 'value') {
				into.push(...pinnedValueLines('seated', sub.slot, sub.arm.storage, nodeMap, kindEntries));
			} else if (wrapperChainOfSlot(nodeMap, sub.slot) !== undefined) {
				into.push(`    expect((node as any).${slotProp}()).toBeDefined();`);
			} else if (!slotIsKindEnum) {
				into.push(
					`    expect((node as any).${slotProp}()?.$type).toBe(${testTypeDiscriminant(sub.arm.child.kind, kindEntries, nodeMap)});`
				);
			} else if (seatedEnumId !== undefined) {
				into.push(
					`    expect((node as any).${slotProp}()).toBe(${kindDiscriminantExprForId(seatedEnumId, kindEntries)});`
				);
			} else {
				into.push(`    expect((node as any).${slotProp}()).toBeDefined();`);
			}
			if (writesTextOf(kind)) into.push(`    expect(node.$render!().length).toBeGreaterThan(0);`);
			into.push('  });');
		});
	}
	for (const alias of aliases) {
		buildable(cases, unbuilt, `${kind}.${alias.name}`, (into) => {
			const child = alias.child;
			const args = childBareCallArgs(child, nodeMap, kindEntries);
			if (args === undefined) return;
			const knownFailure = expectTestFailures?.[`${kind}.${alias.name}`];
			if (knownFailure !== undefined) into.push(`  // known-failing: ${knownFailure}`);
			into.push(
				`  it${knownFailure !== undefined ? '.skip' : ''}('${escForSource(alias.name)} builds the ${escForSource(child.kind)} form', () => {`
			);
			const callTarget = knownFailure !== undefined ? `(ir.${base} as any).${alias.name}` : `ir.${base}.${alias.name}`;
			const aliasRegisteredChain = (() => {
				const childStorage = storageNodeOf(child);
				if (!(childStorage instanceof AbstractAssembledCompound)) return '';
				const required = registeredSlots(childStorage).filter(isRequired);
				return required.map((f) => `.$with.${f.propertyName}(${strictOptionDummy(f, nodeMap, kindEntries)})`).join('');
			})();
			if (storageNodeOf(child).unit) {
				into.push(`    expect(${callTarget}).toBe(${testTypeDiscriminant(child.kind, kindEntries, nodeMap)});`);
			} else {
				into.push(`    const node = ${callTarget}(${args})${aliasRegisteredChain};`);
				into.push(`    expect(node.$type).toBe(${testTypeDiscriminant(child.kind, kindEntries, nodeMap)});`);
				if (writesTextOf(child.kind)) into.push(`    expect(node.$render!().length).toBeGreaterThan(0);`);
			}
			into.push('  });');
		});
	}
	if (cases.length === 0) return;

	lines.push(`describe('${kind} sub-factories', () => {`);
	lines.push(...cases);
	lines.push('});');
	lines.push('');
}

function emitChildrenTest(
	lines: string[],
	node: AssembledNode,
	kind: string,
	key: string,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap,
	writesText: boolean
): void {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound) || nodeStorage instanceof AssembledList) return;
	if (!testConstructsWithChildren(node, nodeMap)) return;

	const texts: string[] = [];
	const placeholder = childrenCallArgs(node as AuthoredCompound | AssembledAlias<AuthoredCompound>, nodeMap, kindEntries, TOP, { texts, populateOptional: true });
	lines.push(`describe('${kind}', () => {`);
	lines.push(`  it('factory produces correct type', () => {`);
	lines.push(`    const node = ir.${key}(${placeholder});`);
	lines.push(`    expect(node.$type).toBe(${testTypeDiscriminant(kind, kindEntries, nodeMap)});`);
	lines.push(`    expectBuiltNode(node);`);
	lines.push('  });');
	pushRenderTest(lines, key, placeholder, writesText, undefined, texts);
	lines.push('});');
	lines.push('');
}

function emitSeparatedListTest(
	lines: string[],
	node: AssembledNode,
	kind: string,
	key: string,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap
): void {
	const storage = storageNodeOf(node);
	if (storage.modelType !== 'list') return;

	const contentSlot = canonicalSeparatedListField(storage);
	const elementsArg = `[${repeatedDummy(dummyValueForField(contentSlot, nodeMap, kindEntries, 0, new Set()), storage.minimum)}]`;
	const callArgs = `...${elementsArg}`;

	lines.push(`describe('${kind}', () => {`);
	lines.push(`  it('factory produces correct type', () => {`);
	lines.push(`    const node = ir.${key}(${callArgs});`);
	lines.push(`    expect(node.$type).toBe(${testTypeDiscriminant(kind, kindEntries, nodeMap)});`);
	lines.push(`    expectBuiltNode(node);`);
	lines.push('  });');
	lines.push(`  it('render produces non-empty string', () => {`);
	lines.push(`    const node = ir.${key}(${callArgs});`);
	lines.push(`    expect(node.$render!().length).toBeGreaterThan(0);`);
	lines.push('  });');
	lines.push('});');
	lines.push('');
}

function emitLeafTest(
	lines: string[],
	node: AssembledNode,
	kind: string,
	key: string,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap
): void {
	const storage = storageNodeOf(node);
	const pattern = storage.modelType === 'pattern' ? storage.textPattern : undefined;
	const sample = pickSampleForPattern(pattern);
	if (sample === null) {
		return;
	}
	lines.push(`describe('${kind}', () => {`);
	lines.push(`  it('factory produces correct type', () => {`);
	lines.push(`    const node = ir.${key}(${asciiJson(sample)});`);
	lines.push(`    expect(node.$type).toBe(${testTypeDiscriminant(kind, kindEntries, nodeMap)});`);
	lines.push(`    expectBuiltNode(node);`);
	lines.push(`    expect(node.$text()).toBe(${asciiJson(sample)});`);
	lines.push('  });');
	lines.push('});');
	lines.push('');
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

function emitKeywordTest(
	lines: string[],
	node: AssembledNode,
	kind: string,
	key: string,
	kindEntries: readonly KindEnumEntry[],
	nodeMap: NodeMap
): void {
	if (!isBuilderTextLeaf(node)) return;
	lines.push(`describe(${asciiJson(kind)}, () => {`);
	lines.push(`  it('is the kind id', () => {`);
	lines.push(`    expect(ir.${key}).toBe(${testTypeDiscriminant(kind, kindEntries, nodeMap)});`);
	lines.push('  });');
	lines.push('});');
	lines.push('');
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
): string {
	const storageInfo = resolveFieldStorageInfo(field, nodeMap);
	if (storageInfo.kind === 'kindEnum' || storageInfo.kind === 'mixedEnum') {
		const enumKind = storageInfo.enumKinds[0];
		if (enumKind !== undefined && kindEntries && hasCatalogEntry(kindEntries, enumKind)) {
			return kindDiscriminantExpr(enumKind, nodeMap, kindEntries);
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
): string {
	const patternDummy = patternSlotDummy(field);
	if (patternDummy !== undefined) return patternDummy;
	const storageInfo = resolveFieldStorageInfo(field, nodeMap);
	if (isTextEnum(storageInfo)) {
		return asciiJson(storageInfo.texts[0]);
	}
	if (storageInfo.kind === 'boolean') return 'true';
	if (storageInfo.kind === 'count') return '1';
	if (storageInfo.kind === 'bitflag') return '0 as never';
	if (storageInfo.kind === 'kindEnum') {
		const enumKind = depth === 0 ? undefined : storageInfo.enumKinds[0];
		if (enumKind !== undefined && hasCatalogEntry(kindEntries, enumKind)) return kindDiscriminantExpr(enumKind, nodeMap, kindEntries);
		const text = storageInfo.texts[0];
		if (text !== undefined && !storageInfo.spelled) return kindEnumTextExpr(text, kindEntries);
		if (text !== undefined) options?.texts?.push(text);
		return text !== undefined ? asciiJson(text) : "'test' as any";
	}

	const kinds = stubKindsOf(field, nodeMap);
	if (kinds.length === 0) return "'test' as any";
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
): string {
	return `${childInput(kind, nodeMap, kindEntries, depth, visiting, options)} as never`;
}

function childInput(
	kind: string,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	depth: number,
	visiting: ReadonlySet<string>,
	options?: DummyOptions
): string {
	const node = nodeMap.nodes.get(kind) ?? nodeMap.nodes.get(`_${kind}`);
	if (node === undefined) throw new Unbuildable(kind);
	const storage = storageNodeOf(node);
	if (storage.modelType === 'enum') {
		const value = storage.values[0];
		if (value === undefined) throw new Unbuildable(kind);
		options?.texts?.push(value);
		return asciiJson(value);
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
		return `{ $type: ${type}, text: ${asciiJson(text)} }`;
	}
	if (!(storage instanceof AbstractAssembledCompound) && !(storage instanceof AssembledList)) throw new Unbuildable(kind);
	if (depth >= MAX_DUMMY_DEPTH || visiting.has(node.kind)) throw new Unbuildable(kind);
	const at: DummyAt = { depth: depth + 1, visiting: new Set(visiting).add(node.kind) };
	const inner: DummyOptions | undefined = options?.texts === undefined ? undefined : { texts: options.texts };
	if (storage instanceof AssembledList) {
		const item = dummyValueForField(canonicalSeparatedListField(storage), nodeMap, kindEntries, at.depth, at.visiting, inner);
		const path = node.builderPath;
		return path?.length === 1 ? `ir.${path[0]}(${item})` : `[${item}]`;
	}
	const populateOptional = depth === 0 && options?.populateOptional === true;
	const minimal = minimalSlots({ kind: node.kind, slots: storage.slots }, { nodeMap });
	const parts = storage.slots.flatMap((f) => {
		if (minimal.has(f) || (populateOptional && !isListStorage(f, nodeMap))) return fieldDummyParts(f, nodeMap, kindEntries, false, at, inner);
		return isListStorage(f, nodeMap) ? [`${f.propertyName}: []`] : [];
	});
	return `{ ${[`$type: ${type}`, ...parts].join(', ')} }`;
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
): string {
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
		return listed && !isMultiple(last) ? `[${repeatedDummy(inner, Math.max(0, ...listMinima) as 0 | 1 | 2)}]` : inner;
	}
	const kw = keywordPresenceKind(field, nodeMap);
	if (kw === 'boolean') return 'true';
	if (kw === 'count') return '1';
	if (kw === 'bitflag') return '0 as never';
	if (strict) {
		const storageInfo = resolveFieldStorageInfo(field, nodeMap);
		const text = storageInfo.texts[0];
		if (storageInfo.kind === 'kindEnum' && text !== undefined) return kindEnumTextExpr(text, kindEntries);
	}
	const value = dummyValueForField(field, nodeMap, kindEntries, at.depth, at.visiting, options);
	return isMultiple(field) ? `[${repeatedDummy(value, slotMinimum(field))}]` : value;
}

function repeatedDummy(value: string, minimum: 0 | 1 | 2): string {
	return minimum === 2 ? `${value}, ${value}` : value;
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
