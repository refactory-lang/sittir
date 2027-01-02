import { asciiJson } from '../../util/generated-source.ts';
import { CHOICE, PATTERN, STRING } from '@semmetree/model/rule-types'; // @rule-type-consts
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import { escapeRegexLiteral } from '../../util/word-matcher.ts';
import { AbstractAssembledCompound, AssembledLexedPattern, AssembledNonterminal, AssembledPattern, isPatternValue, isRequired, storageNodeOf, type AssembledNode, type InteriorMember } from './node-map.ts';
import { isTextLeaf, lexedContentSlot, registeredSlots, slotLiteralValues } from './shared.ts';
import { anchoredLeafRegex } from './leaf-pattern.ts';
import type { PortableDecimalParts } from '@semmetree/types';
import { asLexed, withoutCaptures } from '../../util/pattern-pieces.ts';

export type InteriorEntry =
	| { readonly lit: string }
	| { readonly flag: string; readonly text: string }
	| { readonly enum: string; readonly values: readonly string[]; readonly optional: boolean }
	| { readonly slot: string; readonly pattern: string; readonly optional?: true };

export type InteriorNode = InteriorEntry | { readonly group: readonly InteriorNode[] };

export interface NodeInterior {
	readonly entries: readonly InteriorEntry[];
	readonly regex: string;
	readonly slots: readonly { readonly name: string; readonly propertyName: string; readonly flag?: true }[];
}

export function interiorEnumArms(values: readonly string[]): string {
	return [...values].sort((a, b) => b.length - a.length).map(escapeRegexLiteral).join('|');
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

export function flattenNodes(nodes: readonly InteriorNode[]): InteriorEntry[] {
	return nodes.flatMap((node) => ('group' in node ? flattenNodes(node.group) : [node]));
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

function walkInterior(node: AbstractAssembledCompound, members: readonly InteriorMember[]): InteriorNode[] {
	const out: InteriorNode[] = [];
	for (const member of members) {
		if ('lit' in member) {
			out.push({ lit: member.lit });
			continue;
		}
		if ('group' in member) {
			out.push({ group: walkInterior(node, member.group) });
			continue;
		}
		if (!('field' in member)) unsupported(node.kind, `member of type ${member.type} is neither template text nor a slot`);
		const { field, value, coOptional } = member;
		const slot = node.slots.find((s) => s.name === field);
		if (slot === undefined) unsupported(node.kind, `member '${field}' names no slot of the kind`);
		const absent = coOptional === undefined ? !isRequired(slot) : !coOptional.required;
		if (member.type === PATTERN && value !== undefined) out.push({ slot: slot.name, pattern: value, ...(absent ? { optional: true as const } : {}) });
		else if (member.type === STRING && value !== undefined) out.push({ flag: slot.name, text: value });
		else if (member.type === CHOICE && slot.values.length > 0 && slot.values.every(isPatternValue)) {
			out.push({ slot: slot.name, pattern: slot.values[0]!.pattern, ...(coOptional?.required === true ? {} : { optional: true as const }) });
		} else if (member.type === CHOICE) {
			out.push({ enum: slot.name, values: [...new Set(slotLiteralValues(slot))], optional: absent });
		} else unsupported(node.kind, `member '${field}' of type ${member.type} is not a pattern, a literal or an enum of literals`);
	}
	return out;
}

export function interiorNodesOf(node: AssembledNode): InteriorNode[] | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledLexedPattern)) return undefined;
	const tree = nodeStorage.interiorTree;
	if ('rootType' in tree) unsupported(node.kind, `its render rule is a ${tree.rootType}, not a sequence of literals and slots`);
	return walkInterior(nodeStorage, tree);
}

export function isOwnText(node: AssembledNode): boolean {
	return isTextLeaf(node) || interiorOf(node) !== undefined;
}

export function interiorOf(node: AssembledNode): NodeInterior | undefined {
	const tree = interiorNodesOf(node);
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

export const interiorBody = (tree: readonly InteriorNode[]): string => tree.map(interiorNodePattern).join('');

export type NumberShape = ({ readonly base: 2 | 8 | 10 | 16; readonly prefix: string } | { readonly base: 'float'; readonly whole: string } | { readonly base: 'float'; readonly prefix: '0x' }) & {
	readonly complete: boolean;
	readonly signed: boolean;
};

const FLOAT_PROBES = ['1.5', '.5', '1e5', '1.5e5'] as const;

const FLOAT_WHOLE_SPELLINGS = ['.0', '.', 'e0'] as const;

const FLOAT_EVERY_PART = '1.5e5';

const HEX_FLOAT_PROBES = ['0x1.8p-3', '0x1p3'] as const;

const INTEGER_BASES: readonly { readonly base: 2 | 8 | 10 | 16; readonly accepts: string; readonly rejects: string; readonly prefixes: readonly string[] }[] = [
	{ base: 16, accepts: 'ff', rejects: 'g', prefixes: ['0x', '0X', ''] },
	{ base: 10, accepts: '89', rejects: 'a', prefixes: [''] },
	{ base: 8, accepts: '77', rejects: '8', prefixes: ['0o', '0O', '', '0'] },
	{ base: 2, accepts: '11', rejects: '2', prefixes: ['0b', '0B', ''] }
];

const SIGN_PROBES = [...INTEGER_BASES.flatMap(({ accepts, prefixes }) => prefixes.map((prefix) => `${prefix}${accepts}`)), ...FLOAT_PROBES, ...HEX_FLOAT_PROBES];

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
	if (pattern.test('a')) return undefined;
	if (!FLOAT_PROBES.some((text) => pattern.test(text))) {
		return HEX_FLOAT_PROBES.some((text) => pattern.test(text)) ? { base: 'float', prefix: '0x', complete: pattern.test(HEX_FLOAT_PROBES[0]), signed: spellsSign(pattern) } : undefined;
	}
	return {
		base: 'float',
		whole: FLOAT_WHOLE_SPELLINGS.find((spelling) => pattern.test(`1${spelling}`)) ?? '',
		complete: pattern.test(FLOAT_EVERY_PART),
		signed: spellsSign(pattern)
	};
}

function interiorGuard(interior: NodeInterior): RegExp {
	return new RegExp(interior.regex, 'su');
}

export function leafGuard(kind: string, node: AssembledNode): RegExp | undefined {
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

export function numberShapeOfPattern(label: string, pattern: string): NumberShape | undefined {
	const guard = anchoredLeafRegex(label, pattern);
	return guard === undefined ? undefined : numberShape(guard);
}

export function numericSlotShape(slot: AssembledNonterminal): NumberShape | undefined {
	const pattern = slotPattern(slot);
	return pattern === undefined ? undefined : numberShapeOfPattern(slot.name, pattern);
}

const under = (path: string, namespace: string): boolean => path === namespace || path.startsWith(`${namespace}.`);

const OCTAL_CHARACTERS = ['literal.string.escape', 'literal.character'] as const;

export function takesNumber(node: AssembledNode): boolean {
	return node.claims.some(({ path }) => (under(path, 'literal.number') && !under(path, 'literal.number.negative')) || OCTAL_CHARACTERS.some((namespace) => under(path, namespace)));
}

export const slotNumberShape = (slot: AssembledNonterminal): NumberShape | undefined => (slot.spellsNumber ? numericSlotShape(slot) : undefined);

export const leafNumberShape = (node: AssembledNode): NumberShape | undefined => (takesNumber(node) ? numericLeafShape(node.kind, node) : undefined);

export const bareNumberText = (node: AssembledNode): NumberShape | undefined => (takesNumber(node) ? bareInteriorText(node.kind, node)?.number : undefined);

export const wholeNumberShape = (node: AssembledNode): NumberShape | undefined => (takesNumber(node) ? wholeTextShape(node.kind, node) : undefined);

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
	if (first === undefined || 'flag' in first || !literalTexts(first).includes(whole.prefix)) return [];
	const { slots } = storageNodeOf(node);
	const digits = slots.filter((slot) => numericSlotShape(slot)?.base === whole.base);
	if (digits.length !== 1) return [];
	return 'lit' in first ? digits : slots.filter((slot) => slot === digits[0] || slot.name === memberName(first));
}

export function numberSlotsOf(node: AssembledNode, config: boolean): readonly AssembledNonterminal[] {
	if (spelledNumberShape(node.kind, node) === undefined) return [];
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

export function slotPattern(slot: AssembledNonterminal): string | undefined {
	const patterns = new Set(slot.values.flatMap((value) => (isPatternValue(value) ? [value.pattern] : [])));
	return patterns.size === 1 && slot.values.every(isPatternValue) ? [...patterns][0] : undefined;
}

export function numericLeafShape(kind: string, node: AssembledNode): NumberShape | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledPattern) || nodeStorage.textPattern === undefined) return undefined;
	return numberShapeOfPattern(kind, nodeStorage.textPattern);
}

export interface BareInteriorText {
	readonly number: NumberShape | undefined;
}

const holdsOnlyOptions = (node: AssembledNode): boolean => {
	const storage = storageNodeOf(node);
	return storage instanceof AbstractAssembledCompound && storage.slots.length > 0 && registeredSlots(storage).length === storage.slots.length;
};

export function bareInteriorText(kind: string, node: AssembledNode): BareInteriorText | undefined {
	if (lexedContentSlot(node) !== undefined) return undefined;
	const interior = interiorOf(node);
	if (interior === undefined || holdsOnlyOptions(node)) return undefined;
	return { number: numberShape(interiorGuard(interior)) };
}

export function kindNumberShape(kind: string, node: AssembledNode): NumberShape | undefined {
	const content = lexedContentSlot(node);
	return (content === undefined ? undefined : numericSlotShape(content)) ?? numericLeafShape(kind, node) ?? bareInteriorText(kind, node)?.number;
}

function numberShapeBeforeClose(node: AssembledNode): NumberShape | undefined {
	const tree = interiorNodesOf(node);
	const close = tree?.at(-1);
	return tree === undefined || close === undefined || !('lit' in close) ? undefined : numberShape(new RegExp(`^${interiorBody(tree.slice(0, -1))}$`, 'su'));
}

export function spelledNumberShape(kind: string, node: AssembledNode): NumberShape | undefined {
	return kindNumberShape(kind, node) ?? numberShapeBeforeClose(node);
}
