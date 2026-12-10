import { asciiJson } from '../util/generated-source.ts';
import { CHOICE, PATTERN, SEQ, STRING } from '../types/rule-types.ts'; // @rule-type-consts
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import type { RenderRule } from '../types/rule.ts';
import { escapeRegexLiteral } from '../util/word-matcher.ts';
import {
	AbstractAssembledCompound, AssembledLexedPattern,
	AssembledNonterminal,
	AssembledPattern,
	isPatternValue,
	AssembledSupertype,
	isRequired,
	storageKindOfRef,
	storageNodeOf,
	type AssembledNode
} from '../compiler/model/node-map.ts';
import type { NodeMap } from '../compiler/types.ts';
import { isTextLeaf, lexedContentSlot, ownTextLeaf, resolveSingleFieldFactorySlot, slotLiteralValues, type LooseRefusal } from './shared.ts';
import { anchoredLeafRegex, regexLiteral } from '../compiler/model/leaf-pattern.ts';
import { includesNonEmpty, patternDfa, patternsMeet } from '../compiler/model/pattern-automaton.ts';
import { integerSpelling } from '@sittir/common/portable/utils';
import type { PortableDecimalParts } from '@sittir/types';
import { asLexed, withoutCaptures } from '../util/pattern-pieces.ts';

export type InteriorEntry =
	| { readonly lit: string }
	| { readonly flag: string; readonly text: string }
	| { readonly enum: string; readonly values: readonly string[]; readonly optional: boolean }
	| { readonly slot: string; readonly pattern: string; readonly optional?: true };

type InteriorNode = InteriorEntry | { readonly group: readonly InteriorNode[] };

export interface NodeInterior {
	readonly entries: readonly InteriorEntry[];
	readonly regex: string;
	readonly slots: readonly { readonly name: string; readonly propertyName: string; readonly flag?: true }[];
}

export function interiorEnumArms(values: readonly string[]): string {
	return [...values].sort((a, b) => b.length - a.length).map(escapeRegexLiteral).join('|');
}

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
}

export function collidesWithEarlier(forms: readonly (RoutedTextForm | undefined)[], at: number): boolean {
	const own = forms[at];
	return own !== undefined && forms.slice(0, at).some((earlier) => earlier?.name === own.name && textFormsCollide(earlier.form, own.form));
}

export function interiorEntryPattern(entry: InteriorEntry): string {
	if ('lit' in entry) return escapeRegexLiteral(entry.lit);
	if ('flag' in entry) return `(?<${entry.flag}>${escapeRegexLiteral(entry.text)})?`;
	if ('enum' in entry) {
		return `(?<${entry.enum}>${interiorEnumArms(entry.values)})${entry.optional ? '?' : ''}`;
	}
	return `(?<${entry.slot}>${withoutCaptures(asLexed(entry.pattern))})${entry.optional === true ? '?' : ''}`;
}

function interiorNodePattern(node: InteriorNode): string {
	return 'group' in node ? `(?:${node.group.map(interiorNodePattern).join('')})?` : interiorEntryPattern(node);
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

function flattenNodes(nodes: readonly InteriorNode[]): InteriorEntry[] {
	return nodes.flatMap((node) => ('group' in node ? flattenNodes(node.group) : [node]));
}

function attrsOf(rule: RenderRule): { readonly fieldName?: string; readonly value?: string } {
	return rule as never;
}

function literalTexts(entry: InteriorEntry): readonly string[] {
	if ('lit' in entry) return [entry.lit];
	if ('flag' in entry) return [entry.text];
	if ('enum' in entry) return entry.values;
	return [];
}

function isOptionalLiteral(entry: InteriorEntry): boolean {
	return 'flag' in entry || ('enum' in entry && entry.optional);
}

function memberName(entry: InteriorEntry): string {
	if ('lit' in entry) return asciiJson(entry.lit);
	if ('flag' in entry) return entry.flag;
	return 'enum' in entry ? entry.enum : entry.slot;
}

export function assertUnambiguous(kind: string, entries: readonly InteriorEntry[]): void {
	entries.forEach((entry, i) => {
		const next = entries[i + 1];
		if (next === undefined || !isOptionalLiteral(entry)) return;
		for (const present of literalTexts(entry)) {
			for (const following of literalTexts(next)) {
				if (following.startsWith(present) || present.startsWith(following)) {
					throw emitShapeFailure({
						code: 'token-interior-ambiguous',
						ownerKind: kind,
						message: `token interior: '${kind}' is ambiguous — ${memberName(entry)} (${JSON.stringify(present)}) and ${memberName(next)} (${JSON.stringify(following)}) are not distinguishable at their first differing character`,
						details: { first: memberName(entry), second: memberName(next) }
					});
				}
			}
		}
	});
}

function unsupported(kind: string, why: string): never {
	throw emitShapeFailure({
		code: 'token-interior-unsupported',
		ownerKind: kind,
		message: `token interior: '${kind}' is a lexed kind but ${why}`,
		details: { why }
	});
}

type RenderMember = RenderRule & { readonly content?: RenderRule; readonly members?: readonly RenderRule[] };

function groupMembers(member: RenderMember): readonly RenderRule[] | undefined {
	return member.type === SEQ ? member.members : undefined;
}

function walkInterior(node: AbstractAssembledCompound, members: readonly RenderRule[]): InteriorNode[] {
	const out: InteriorNode[] = [];
	for (const member of members) {
		const { fieldName, value } = attrsOf(member);
		if (fieldName === undefined) {
			if (member.type === STRING && value !== undefined) {
				out.push({ lit: value });
				continue;
			}
			const inner = groupMembers(member as RenderMember);
			if (inner === undefined) unsupported(node.kind, `member of type ${member.type} is neither template text nor a slot`);
			out.push({ group: walkInterior(node, inner) });
			continue;
		}
		const slot = node.slots.find((s) => s.name === fieldName);
		if (slot === undefined) unsupported(node.kind, `member '${fieldName}' names no slot of the kind`);
		if (member.type === PATTERN && value !== undefined) out.push({ slot: slot.name, pattern: value, ...(isRequired(slot) ? {} : { optional: true as const }) });
		else if (member.type === STRING && value !== undefined) out.push({ flag: slot.name, text: value });
		else if (member.type === CHOICE && slot.values.length > 0 && slot.values.every(isPatternValue)) {
			out.push({ slot: slot.name, pattern: slot.values[0]!.pattern, optional: true });
		} else if (member.type === CHOICE) {
			out.push({ enum: slot.name, values: [...new Set(slotLiteralValues(slot))], optional: !isRequired(slot) });
		} else unsupported(node.kind, `member '${fieldName}' of type ${member.type} is not a pattern, a literal or an enum of literals`);
	}
	return out;
}

function interiorTreeOf(node: AssembledNode): InteriorNode[] | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledLexedPattern)) return undefined;
	const rule = nodeStorage.renderRule;
	if (rule.type !== SEQ) unsupported(node.kind, `its render rule is a ${rule.type}, not a sequence of literals and slots`);
	return walkInterior(nodeStorage, rule.members);
}

export function isOwnText(node: AssembledNode): boolean {
	return isTextLeaf(node) || interiorOf(node) !== undefined;
}

export function interiorOf(node: AssembledNode): NodeInterior | undefined {
	const tree = interiorTreeOf(node);
	const nodeStorage = storageNodeOf(node);
	if (tree === undefined || !(nodeStorage instanceof AbstractAssembledCompound)) return undefined;
	const entries = flattenNodes(tree);
	assertUnambiguous(node.kind, entries);
	const propertyNameOf = (name: string): string => nodeStorage.slots.find((s) => s.name === name)!.propertyName;
	const slots = entries.flatMap((entry) =>
		'lit' in entry
			? []
			: 'flag' in entry
				? [{ name: entry.flag, propertyName: propertyNameOf(entry.flag), flag: true as const }]
				: 'enum' in entry
					? [{ name: entry.enum, propertyName: propertyNameOf(entry.enum) }]
					: [{ name: entry.slot, propertyName: propertyNameOf(entry.slot) }]
	);
	return { entries, regex: `^${interiorBody(tree)}$`, slots };
}

const interiorBody = (tree: readonly InteriorNode[]): string => tree.map(interiorNodePattern).join('');

export function wholeTextPattern(node: AssembledNode): string | undefined {
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledPattern) return nodeStorage.textPattern;
	const tree = interiorTreeOf(node);
	return tree === undefined ? undefined : interiorBody(tree);
}

export interface AffixedInterior {
	readonly open: string;
	readonly close: string;
}

export function affixedInterior(node: AssembledNode): AffixedInterior | undefined {
	const own = ownTextLeaf(node);
	const tree = own === undefined ? undefined : interiorTreeOf(node);
	if (own === undefined || tree === undefined) return undefined;
	const expected: readonly InteriorNode[] = [
		...(own.open === '' ? [] : [{ lit: own.open }]),
		{ slot: own.slot.name, pattern: '' },
		...(own.close === '' ? [] : [{ lit: own.close }])
	];
	const fits =
		tree.length === expected.length &&
		tree.every((entry, i) => {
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
	const tree = interiorTreeOf(node);
	const group = tree === undefined ? undefined : groupsOf(tree).find((members) => members.includes(slotName));
	return group?.filter((name) => name !== slotName);
}

export function collectInteriors(nodeMap: { readonly nodes: ReadonlyMap<string, AssembledNode> }): Map<string, NodeInterior> {
	const out = new Map<string, NodeInterior>();
	for (const [kind, node] of nodeMap.nodes) {
		const interior = interiorOf(node);
		if (interior !== undefined) out.set(kind, interior);
	}
	return out;
}

export type NumberShape = ({ readonly base: 2 | 8 | 10 | 16; readonly prefix: string } | { readonly base: 'float'; readonly whole: string }) & { readonly complete: boolean; readonly signed: boolean };
export type NumberSignature = 'decimal' | 'hex' | 'octal' | 'binary' | 'float';

const FLOAT_PROBES = ['1.5', '.5', '1e5', '1.5e5'] as const;

const FLOAT_WHOLE_SPELLINGS = ['.0', '.', 'e0'] as const;

const FLOAT_EVERY_PART = '1.5e5';

const INTEGER_BASES: readonly { readonly base: 2 | 8 | 10 | 16; readonly accepts: string; readonly rejects: string; readonly prefixes: readonly string[] }[] = [
	{ base: 16, accepts: 'ff', rejects: 'g', prefixes: ['0x', '0X', ''] },
	{ base: 10, accepts: '89', rejects: 'a', prefixes: [''] },
	{ base: 8, accepts: '77', rejects: '8', prefixes: ['0o', '0O', '', '0'] },
	{ base: 2, accepts: '11', rejects: '2', prefixes: ['0b', '0B', ''] }
];

const SIGN_PROBES = [...INTEGER_BASES.flatMap(({ accepts, prefixes }) => prefixes.map((prefix) => `${prefix}${accepts}`)), ...FLOAT_PROBES];

function spellsSign(pattern: RegExp): boolean {
	return SIGN_PROBES.some((text) => pattern.test(text) && pattern.test(`-${text}`));
}

export function numberShape(pattern: RegExp): NumberShape | undefined {
	if (pattern.test('')) return undefined;
	for (const { base, accepts, rejects, prefixes } of INTEGER_BASES) {
		for (const prefix of prefixes) {
			if (pattern.test(`${prefix}${accepts}`) && !pattern.test(`${prefix}${rejects}`)) {
				return { base, prefix: prefix.toLowerCase(), complete: pattern.test(`${prefix}0`), signed: spellsSign(pattern) };
			}
		}
	}
	const accepted = pattern.test('a') ? undefined : FLOAT_PROBES.find((text) => pattern.test(text));
	if (accepted === undefined) return undefined;
	return {
		base: 'float',
		whole: FLOAT_WHOLE_SPELLINGS.find((spelling) => pattern.test(`1${spelling}`)) ?? '',
		complete: pattern.test(FLOAT_EVERY_PART),
		signed: spellsSign(pattern)
	};
}

const SIGNATURE_OF_BASE = { 2: 'binary', 8: 'octal', 10: 'decimal', 16: 'hex', float: 'float' } as const;

export function numberSignature(pattern: RegExp): NumberSignature | undefined {
	const shape = numberShape(pattern);
	return shape === undefined ? undefined : SIGNATURE_OF_BASE[shape.base];
}

function interiorGuard(interior: NodeInterior): RegExp {
	return new RegExp(interior.regex, 'su');
}

function leafGuard(kind: string, node: AssembledNode): RegExp | undefined {
	if (!node.rawFactoryName || node.surfaceHidden) return undefined;
	const interior = interiorOf(node);
	if (interior !== undefined) return interiorGuard(interior);
	const nodeStorage = storageNodeOf(node);
	return nodeStorage instanceof AssembledPattern ? anchoredLeafRegex(kind, nodeStorage.textPattern) : undefined;
}

export function wholeTextShape(kind: string, node: AssembledNode): NumberShape | undefined {
	const guard = leafGuard(kind, node);
	return guard === undefined ? undefined : numberShape(guard);
}

export function numberShapes(nodeMap: NodeMap): ReadonlyMap<string, NumberShape> {
	const out = new Map<string, NumberShape>();
	for (const [kind, node] of nodeMap.nodes) {
		const shape = wholeTextShape(kind, node);
		if (shape !== undefined) out.set(kind, shape);
	}
	return out;
}

export function numberSignatures(nodeMap: NodeMap): ReadonlyMap<string, NumberSignature> {
	return new Map([...numberShapes(nodeMap)].map(([kind, shape]) => [kind, SIGNATURE_OF_BASE[shape.base]]));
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

export function numberShapeOfPattern(label: string, pattern: string): NumberShape | undefined {
	const guard = anchoredLeafRegex(label, pattern);
	return guard === undefined ? undefined : numberShape(guard);
}

export function numericSlotShape(slot: AssembledNonterminal): NumberShape | undefined {
	const pattern = slotPattern(slot);
	return pattern === undefined ? undefined : numberShapeOfPattern(slot.name, pattern);
}

export function spellsItsBase(shape: NumberShape): boolean {
	return shape.base === 'float' || shape.base === 10 || shape.prefix !== '';
}

export interface NumberSpelling {
	readonly slots: readonly AssembledNonterminal[];
	readonly shape: NumberShape;
	readonly pattern: string;
}

export function numberSpelling(node: AssembledNode, content: AssembledNonterminal): NumberSpelling | undefined {
	const pattern = slotPattern(content);
	const shape = numericSlotShape(content);
	if (pattern === undefined || shape === undefined) return undefined;
	if (spellsItsBase(shape)) return { slots: [content], shape, pattern };
	const nodeStorage = storageNodeOf(node);
	const open = nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.fullForm?.open : undefined;
	if (open === undefined) return undefined;
	const prefix = open.slot === undefined ? undefined : nodeStorage.slots.find((slot) => slot.name === open.slot);
	if (open.slot !== undefined && prefix === undefined) return undefined;
	const joined = `(?:${open.texts.map(escapeRegexLiteral).join('|')})(?:${pattern})`;
	const spelled = numberShapeOfPattern(content.name, joined);
	if (spelled === undefined || !spellsItsBase(spelled)) return undefined;
	return prefix === undefined ? { slots: [content], shape, pattern } : { slots: [prefix, content], shape: spelled, pattern: joined };
}

export const DECIMAL_PARTS = ['integer', 'fraction', 'exponent', 'marker', 'exponentSign'] as const satisfies readonly (keyof PortableDecimalParts)[];

function prefixedDigits(node: AssembledNode): readonly AssembledNonterminal[] {
	const whole = wholeTextShape(node.kind, node);
	if (whole === undefined || whole.base === 'float' || whole.prefix === '') return [];
	const first = interiorOf(node)?.entries[0];
	if (first === undefined || !('enum' in first) || !first.values.includes(whole.prefix)) return [];
	const nodeStorage = storageNodeOf(node);
	const prefix = nodeStorage.slots.find((slot) => slot.name === first.enum);
	const digits = nodeStorage.slots.filter((slot) => numericSlotShape(slot)?.base === whole.base);
	return prefix === undefined || digits.length !== 1 ? [] : [prefix, digits[0]!];
}

export function numberSlotsOf(node: AssembledNode, config: boolean): readonly AssembledNonterminal[] {
	if (kindNumberShape(node.kind, node) === undefined) return [];
	const spelled = (): readonly AssembledNonterminal[] => {
		const content = lexedContentSlot(node);
		return (content === undefined ? undefined : numberSpelling(node, content)?.slots) ?? [];
	};
	if (!config) return spelled();
	const nodeStorage = storageNodeOf(node);
	const alone = nodeStorage.slots.filter((slot) => {
		const shape = numericSlotShape(slot);
		return shape !== undefined && spellsItsBase(shape);
	});
	if (alone.length === 0) {
		const single = spelled();
		return single.length > 0 ? single : prefixedDigits(node);
	}
	if (alone.length === 1) return alone;
	const partless = alone.filter((slot) => !DECIMAL_PARTS.some((part) => part === slot.propertyName)).map((slot) => slot.propertyName);
	if (partless.length > 0) throw emitShapeFailure({ code: 'portable-vocabulary-mismatch', message: `${node.kind}'s numeric slots ${partless.join(', ')} are no part of a decimal spelling` });
	return DECIMAL_PARTS.flatMap((part) => nodeStorage.slots.find((slot) => slot.propertyName === part) ?? []);
}

export function numberSlotsSpellValue(node: AssembledNode, config: boolean): boolean {
	const slots = numberSlotsOf(node, config);
	const whole = wholeTextShape(node.kind, node);
	if (slots.length === 0) return whole?.base !== 'float' || leafGuard(node.kind, node)!.test('0.5');
	if (slots.length !== 1) return true;
	const own = numericSlotShape(slots[0]!);
	return whole === undefined || own === undefined || whole.base === own.base;
}

export function slotPattern(slot: AssembledNonterminal): string | undefined {
	const patterns = new Set(slot.values.flatMap((value) => (isPatternValue(value) ? [value.pattern] : [])));
	return patterns.size === 1 && slot.values.every(isPatternValue) ? [...patterns][0] : undefined;
}

export function readsEveryInteger(pattern: string | undefined, shape: NumberShape): boolean {
	if (pattern === undefined || shape.base === 'float') return false;
	const admitted = patternDfa(pattern);
	const read = patternDfa(integerSpelling(shape.base, shape.prefix));
	return admitted !== undefined && read !== undefined && includesNonEmpty(admitted, read);
}

export function numericSlotKeys(node: AssembledNode): readonly string[] {
	return storageNodeOf(node).slots.filter((slot) => numericSlotShape(slot) !== undefined).map((slot) => slot.propertyName);
}

export function numericLeafShape(kind: string, node: AssembledNode): NumberShape | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledPattern) || nodeStorage.textPattern === undefined) return undefined;
	return numberShapeOfPattern(kind, nodeStorage.textPattern);
}

export interface BareInteriorText {
	readonly number: NumberShape | undefined;
}

export function bareInteriorText(kind: string, node: AssembledNode): BareInteriorText | undefined {
	if (lexedContentSlot(node) !== undefined) return undefined;
	const interior = interiorOf(node);
	if (interior === undefined) return undefined;
	return { number: numberShape(interiorGuard(interior)) };
}

export function kindNumberShape(kind: string, node: AssembledNode): NumberShape | undefined {
	const content = lexedContentSlot(node);
	return (content === undefined ? undefined : numericSlotShape(content)) ?? numericLeafShape(kind, node) ?? bareInteriorText(kind, node)?.number;
}

export function numberTextArgs(shape: NumberShape): string {
	return `${asciiJson(shape.base)}, ${asciiJson(shape.base === 'float' ? shape.whole : shape.prefix)}`;
}

export function numberInputType(shape: NumberShape): string {
	return shape.base === 'float' ? 'number' : 'number | bigint';
}

export function numericLiteralSignature(fn: string, shape: NumberShape, param: string, returns: string): string {
	const float = shape.base === 'float';
	return `export function ${fn}<const N extends string | ${numberInputType(shape)}>(${param}: N & NumericLiteral<N, ${float ? 'false' : 'true'}>): ${returns};`;
}

export function numericConfigSlots(node: AssembledNode): string | undefined {
	const slots = storageNodeOf(node).slots.flatMap((slot) => {
		const shape = numericSlotShape(slot);
		return shape === undefined ? [] : [`${asciiJson(slot.propertyName)}: ${shape.base === 'float' ? 'false' : 'true'}`];
	});
	return slots.length === 0 ? undefined : `{ ${slots.join('; ')} }`;
}

export function bareNumberShape(node: AssembledNode, nodeMap: NodeMap): NumberShape | undefined {
	const sole = resolveSingleFieldFactorySlot(node, nodeMap);
	return bareInteriorText(node.kind, node)?.number ?? (sole === undefined ? undefined : numericSlotShape(sole));
}

function numericRefusalArguments(node: AssembledNode, bare: NumberShape | undefined): string | undefined {
	const slots = numericConfigSlots(node);
	if (bare === undefined && slots === undefined) return undefined;
	return `${bare === undefined ? 'undefined' : bare.base === 'float' ? 'false' : 'true'}${slots === undefined ? '' : `, ${slots}`}`;
}

export function numericInputRefusal(node: AssembledNode, bare: NumberShape | undefined): string | undefined {
	const refusal = numericRefusalArguments(node, bare);
	return refusal === undefined ? undefined : `NumericInput<I, ${refusal}>`;
}

export function numericSeatRefusal(node: AssembledNode, nodeMap: NodeMap, surface: 'strict' | 'loose'): string | undefined {
	return numericRefusalArguments(node, surface === 'loose' ? bareNumberShape(node, nodeMap) : undefined);
}

export function numberInputTest(shape: NumberShape, value: string): string {
	return shape.base === 'float' ? `(typeof ${value} === 'number')` : `(typeof ${value} === 'number' || typeof ${value} === 'bigint')`;
}

export function numericSlotInputs(node: AssembledNode): readonly (readonly [slot: AssembledNonterminal, input: string])[] {
	return storageNodeOf(node).slots.flatMap((slot) => {
		const shape = numericSlotShape(slot);
		return shape === undefined ? [] : [[slot, numberInputType(shape)] as const];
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

export function numericLeafInputTypes(nodeMap: NodeMap): ReadonlyMap<string, string> {
	return new Map([...numericLeafShapes(nodeMap)].map(([kind, shape]) => [kind, numberInputType(shape)]));
}
