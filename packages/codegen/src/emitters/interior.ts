import { asciiJson } from '../util/generated-source.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import { genericType, literalType, objectType, predefinedType, printTypeExpression, stringPropertyName, typeIdentifier, unionType } from './type-expression.ts';
 // @rule-type-consts
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import {
	AssembledNonterminal,
	AssembledPattern,
	AssembledSupertype,
	isRequired,
	storageKindOfRef,
	storageNodeOf,
	type AssembledNode
} from '../compiler/model/node-map.ts';
import type { NodeMap } from '../compiler/types.ts';
import { coOptionalBranchOfNode } from '../compiler/model/factories.ts';
import type { LooseRefusal } from './shared.ts';
import { ownTextLeaf, resolveSingleFieldFactorySlot } from '../compiler/model/shared.ts';
import { anchoredLeafRegex, regexLiteral } from '../compiler/model/leaf-pattern.ts';
import { includesNonEmpty, patternDfa, patternsMeet } from '../compiler/model/pattern-automaton.ts';
import { integerSpelling } from '@semmetree/common/portable/utils';
import { bareNumberText, flattenNodes, interiorBody, interiorEnumArms, interiorNodesOf, interiorOf, leafGuard, numberShape, numberSlotsOf, numericSlotShape, slotNumberShape, wholeNumberShape, wholeTextShape, type InteriorEntry, type InteriorNode, type NodeInterior, type NumberShape } from '../compiler/model/interior.ts';

export function interiorSlotGuards(
	kind: string,
	node: AssembledNode
): readonly { readonly slot: string; readonly regex: RegExp; readonly literal: string; readonly constName: string; readonly values?: readonly string[] }[] {
	return (interiorOf(node)?.entries ?? []).flatMap((entry) => {
		const guarded = 'slot' in entry ? { slot: entry.slot, pattern: entry.pattern } : 'enum' in entry ? { slot: entry.enum, pattern: interiorEnumArms(entry.values), values: entry.values } : undefined;
		const regex = guarded === undefined ? undefined : anchoredLeafRegex(kind, guarded.pattern);
		return guarded === undefined || regex === undefined ? [] : [{ slot: guarded.slot, regex, literal: regexLiteral(regex), constName: `_slotRe_${node.rawFactoryName!}_${guarded.slot}`, ...('values' in guarded ? { values: guarded.values } : {}) }];
	});
}

export interface InteriorTextForm {
	readonly fixed: string;
	readonly pattern: string;
}

export function interiorTextForm(node: AssembledNode, slot: string): InteriorTextForm | undefined {
	const entries = interiorOf(node)?.entries;
	if (entries === undefined) return undefined;
	let pattern: string | undefined;
	for (const entry of entries) {
		if ('lit' in entry) continue;
		if ('flag' in entry || ('enum' in entry ? entry.enum : entry.slot) !== slot || pattern !== undefined) return undefined;
		pattern = 'enum' in entry ? interiorEnumArms(entry.values) : entry.pattern;
	}
	return pattern === undefined ? undefined : { fixed: entries.map((entry) => ('lit' in entry ? entry.lit : '\0')).join(''), pattern };
}

export function textFormsCollide(earlier: InteriorTextForm, later: InteriorTextForm): boolean {
	if (earlier.fixed === later.fixed) return false;
	const [a, b] = [patternDfa(earlier.pattern), patternDfa(later.pattern)];
	return a === undefined || b === undefined || patternsMeet(a, b);
}

export interface RoutedTextForm {
	readonly name: string;
	readonly form: InteriorTextForm;
	readonly part?: string;
}

export function collidesWithEarlier(forms: readonly (RoutedTextForm | undefined)[], at: number): boolean {
	const own = forms[at];
	return own !== undefined && forms.slice(0, at).some((earlier) => earlier?.name === own.name && earlier.part === own.part && textFormsCollide(earlier.form, own.form));
}

function entryName(entry: InteriorEntry): string | undefined {
	if ('lit' in entry) return undefined;
	if ('flag' in entry) return entry.flag;
	return 'enum' in entry ? entry.enum : entry.slot;
}

function groupsOf(nodes: readonly InteriorNode[]): string[][] {
	return nodes.flatMap((node) =>
		'group' in node
			? [flattenNodes(node.group).flatMap((entry) => entryName(entry) ?? []), ...groupsOf(node.group)]
			: []
	);
}

export function wholeTextPattern(node: AssembledNode): string | undefined {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledPattern) return nodeStorage.textPattern;
	const tree = interiorNodesOf(node);
	return tree === undefined ? undefined : interiorBody(tree);
}

export interface AffixedInterior {
	readonly open: string;
	readonly close: string;
}

export function affixedInterior(node: AssembledNode): AffixedInterior | undefined {
	const own = ownTextLeaf(node);
	const tree = own === undefined ? undefined : interiorNodesOf(node);
	if (own === undefined || tree === undefined) return undefined;
	const expected: readonly InteriorNode[] = [
		...(own.open === '' ? [] : [{ lit: own.open }]),
		{ slot: own.slot.name, pattern: '' },
		...(own.close === '' ? [] : [{ lit: own.close }])
	];
	const joined = tree.reduce<InteriorNode[]>((out, entry) => {
		const last = out.at(-1);
		if (last !== undefined && 'lit' in last && 'lit' in entry) out[out.length - 1] = { lit: last.lit + entry.lit };
		else out.push(entry);
		return out;
	}, []);
	const fits =
		joined.length === expected.length &&
		joined.every((entry, i) => {
			const want = expected[i]!;
			if ('lit' in want) return 'lit' in entry && entry.lit === want.lit;
			return 'slot' in want && 'slot' in entry && entry.slot === want.slot && entry.optional !== true;
		});
	if (!fits) {
		throw emitShapeFailure({
			code: 'own-text-interior-not-affixed',
			ownerKind: node.kind,
			message: `token interior: '${node.kind}' is an own-text leaf spelled ${JSON.stringify(own.open)}…${JSON.stringify(own.close)}, but its interior is not those affixes around its one required slot, so the slot cannot be read by them`,
			details: { open: own.open, close: own.close }
		});
	}
	return { open: own.open, close: own.close };
}

export function optionalGroupPeers(node: AssembledNode, slotName: string): readonly string[] | undefined {
	const tree = interiorNodesOf(node);
	const group = tree === undefined ? undefined : groupsOf(tree).find((members) => members.includes(slotName));
	return group?.filter((name) => name !== slotName);
}

export function groupedTextGuard(node: AssembledNode): { readonly constName: string; readonly regex: RegExp } | undefined {
	if (coOptionalBranchOfNode(node) === undefined || interiorOf(node) === undefined) return undefined;
	const regex = leafGuard(node.kind, node);
	return regex === undefined ? undefined : { constName: `_leafRe_${node.rawFactoryName!}`, regex };
}

const templateText = (text: string): string => text.replace(/[\\`]|\$\{/g, (found) => `\\${found}`);

export function storedTextExpression(node: AssembledNode): string {
	const { slots } = storageNodeOf(node);
	const parts = interiorOf(node)!.entries.map((entry) => {
		const name = entryName(entry);
		if (name === undefined) return templateText((entry as { readonly lit: string }).lit);
		const slot = slots.find((candidate) => candidate.name === name)!;
		if ('flag' in entry) return `\${${slot.storageKey} ? ${asciiJson(entry.text)} : ''}`;
		return isRequired(slot) ? `\${${slot.storageKey}}` : `\${${slot.storageKey} ?? ''}`;
	});
	return `\`${parts.join('')}\``;
}

export function collectInteriors(nodeMap: { readonly nodes: ReadonlyMap<string, AssembledNode> }): Map<string, NodeInterior> {
	const out = new Map<string, NodeInterior>();
	for (const [kind, node] of nodeMap.nodes) {
		const interior = interiorOf(node);
		if (interior !== undefined) out.set(kind, interior);
	}
	return out;
}
export type NumberSignature = 'decimal' | 'hex' | 'octal' | 'binary' | 'float' | 'hex-float';

const SIGNATURE_OF_BASE = { 2: 'binary', 8: 'octal', 10: 'decimal', 16: 'hex', float: 'float' } as const;

const isHexFloat = (shape: NumberShape): boolean => shape.base === 'float' && 'prefix' in shape;

const signatureOf = (shape: NumberShape): NumberSignature => (isHexFloat(shape) ? 'hex-float' : SIGNATURE_OF_BASE[shape.base]);

export function numberSignature(pattern: RegExp): NumberSignature | undefined {
	const shape = numberShape(pattern);
	return shape === undefined ? undefined : signatureOf(shape);
}

export function numberShapes(nodeMap: NodeMap): ReadonlyMap<string, NumberShape> {
	const out = new Map<string, NumberShape>();
	for (const [kind, node] of nodeMap.nodes) {
		const shape = wholeNumberShape(node);
		if (shape !== undefined) out.set(kind, shape);
	}
	return out;
}

export function numberSignatures(nodeMap: NodeMap): ReadonlyMap<string, NumberSignature> {
	return new Map([...numberShapes(nodeMap)].map(([kind, shape]) => [kind, signatureOf(shape)]));
}

export function numericLeafKinds(nodeMap: NodeMap): readonly string[] {
	const defaults = new Set<string>();
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype)) continue;
		const chosen = nodeStorage.defaultVariantSubtype;
		if (chosen !== undefined) defaults.add(storageKindOfRef(chosen.node));
	}
	const found = [...numberSignatures(nodeMap)].filter(([, signature]) => signature === 'decimal' || signature === 'float').map(([kind]) => kind);
	return [...found.filter((kind) => defaults.has(kind)), ...found.filter((kind) => !defaults.has(kind))];
}

export function numberSlotsSpellValue(node: AssembledNode, config: boolean): boolean {
	const slots = numberSlotsOf(node, config);
	const whole = wholeTextShape(node.kind, node);
	if (slots.length === 0) return whole?.base !== 'float' || isHexFloat(whole) || leafGuard(node.kind, node)!.test('0.5');
	if (slots.length !== 1) return true;
	const own = numericSlotShape(slots[0]!);
	return whole === undefined || own === undefined || whole.base === own.base;
}

export function readsEveryInteger(pattern: string | undefined, shape: NumberShape): boolean {
	if (pattern === undefined || shape.base === 'float') return false;
	const admitted = patternDfa(pattern);
	const read = patternDfa(integerSpelling(shape.base, shape.prefix));
	return admitted !== undefined && read !== undefined && includesNonEmpty(admitted, read);
}

export function numericSlotKeys(node: AssembledNode): readonly string[] {
	return storageNodeOf(node).slots.filter((slot) => slotNumberShape(slot) !== undefined).map((slot) => slot.propertyName);
}

export function numberTextArgs(shape: NumberShape): string {
	const [base, affix] = shape.base !== 'float' ? [shape.base, shape.prefix] : 'prefix' in shape ? ['hex-float', shape.prefix] : ['float', shape.whole];
	return `${asciiJson(base)}, ${asciiJson(affix)}`;
}

export const NUMBER_BESIDE_KINDS = genericType('NumberBeside', typeIdentifier('TSKindId'));

export function numberInputTypeOf(shape: NumberShape): TypeExpression {
	return shape.base === 'float' ? NUMBER_BESIDE_KINDS : unionType([NUMBER_BESIDE_KINDS, predefinedType('bigint')]);
}

export function numberInputType(shape: NumberShape): string {
	return printTypeExpression(numberInputTypeOf(shape));
}

export function numericLiteralSignature(fn: string, shape: NumberShape, param: string, returns: string): string {
	return `export function ${fn}<const N extends string | ${numberInputType(shape)}>(${param}: ${numericLiteralArgument(shape)}): ${returns};`;
}

export function numericLiteralArgument(shape: NumberShape): string {
	return `N & NumericLiteral<N, ${shape.base === 'float' ? 'false' : 'true'}, TSKindId>`;
}

export function numericConfigSlots(node: AssembledNode): TypeExpression | undefined {
	const slots = storageNodeOf(node).slots.flatMap((slot) => {
		const shape = slotNumberShape(slot);
		return shape === undefined ? [] : [{ name: stringPropertyName(slot.propertyName), type: literalType(shape.base !== 'float') }];
	});
	return slots.length === 0 ? undefined : objectType(slots);
}

export function bareNumberShape(node: AssembledNode, nodeMap: NodeMap): NumberShape | undefined {
	const sole = resolveSingleFieldFactorySlot(node, nodeMap);
	return bareNumberText(node) ?? (sole === undefined ? undefined : slotNumberShape(sole));
}

export type NumericArguments = readonly TypeExpression[];

function numericRefusalArguments(node: AssembledNode, bare: NumberShape | undefined): NumericArguments | undefined {
	const slots = numericConfigSlots(node);
	if (bare === undefined && slots === undefined) return undefined;
	const bareInteger = bare === undefined ? predefinedType('undefined') : literalType(bare.base !== 'float');
	return slots === undefined ? [bareInteger] : [bareInteger, slots];
}

export function numericInputRefusal(node: AssembledNode, bare: NumberShape | undefined): TypeExpression | undefined {
	const refusal = numericRefusalArguments(node, bare);
	return refusal === undefined ? undefined : genericType('NumericInput', typeIdentifier('I'), ...refusal);
}

export function numericSeatRefusal(node: AssembledNode, nodeMap: NodeMap, surface: 'strict' | 'loose'): NumericArguments | undefined {
	return numericRefusalArguments(node, surface === 'loose' ? bareNumberShape(node, nodeMap) : undefined);
}

export function numberInputTest(value: string): string {
	return `(typeof ${value} === 'number' || typeof ${value} === 'bigint')`;
}

export function numericSlotInputs(node: AssembledNode): readonly (readonly [slot: AssembledNonterminal, input: TypeExpression])[] {
	return storageNodeOf(node).slots.flatMap((slot) => {
		const shape = slotNumberShape(slot);
		return shape === undefined ? [] : [[slot, numberInputTypeOf(shape)] as const];
	});
}

const numericLeafShapesOf = new WeakMap<NodeMap, ReadonlyMap<string, NumberShape>>();

function numericLeafShapes(nodeMap: NodeMap): ReadonlyMap<string, NumberShape> {
	const cached = numericLeafShapesOf.get(nodeMap);
	if (cached !== undefined) return cached;
	const shapes = new Map(numericLeafKinds(nodeMap).map((kind) => [kind, numberShape(leafGuard(kind, nodeMap.nodes.get(kind)!)!)!]));
	numericLeafShapesOf.set(nodeMap, shapes);
	return shapes;
}

export function numericLeafFacts(nodeMap: NodeMap): readonly (readonly [kind: string, integer: boolean, signed: boolean])[] {
	return [...numericLeafShapes(nodeMap)].map(([kind, shape]) => [kind, shape.base !== 'float', shape.signed] as const);
}

export function looseRefusal(nodeMap: NodeMap): LooseRefusal {
	return { signed: [...numericLeafShapes(nodeMap).values()].some((shape) => shape.signed) };
}

export function numericLeaves(nodeMap: NodeMap): ReadonlyMap<string, boolean> {
	return new Map([...numericLeafShapes(nodeMap)].map(([kind, shape]) => [kind, shape.base !== 'float']));
}
