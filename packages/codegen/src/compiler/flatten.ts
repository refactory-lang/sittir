import {
	ALIAS,
	CHOICE,
	DEDENT,
	FIELD,
	INDENT,
	NEWLINE,
	OPTIONAL,
	REPEAT,
	REPEAT1,
	PATTERN,
	SEQ,
	STRING,
	SUPERTYPE,
	SYMBOL,
	TOKEN,
} from '@sittir/model/rule-types'; // @rule-type-consts
import type { ChoiceRule, RenderRule, Rule, RuleId, RuleSeparator, SeqRule } from '@sittir/model/rule';
import { isSingle } from '@sittir/model/multiplicity';
import { fuseHeadRepeatLists } from '../dsl/rule-transforms.ts';
import { selfReferentialFoldOf, collectFixedLiteral, isFixedToken } from '../dsl/rule-patterns.ts';
import { runToFixpoint } from './fixpoint.ts';
import { attributeBuilder, buildOptional, carryNodeFacts } from '../dsl/builders.ts';
import { withId, withKindFacts, withAttrsFrom, sharedArmAttrs, absorbIds, absorbAlignedIds, armsCanFactor, factoredSeqOf, nonPositionFactsOf, sharedSeqFacts, structuralKey, factoredAtRoot } from '../dsl/rule-attrs.ts';
import { RuleWalker } from '../dsl/rule-walker.ts';
import { withoutSelfVariant } from '../dsl/annotations.ts';
import { supertypeArmsOf } from '../dsl/symbol-table.ts';
import { memberRuleId } from './rule-catalog.ts';
import { LAYOUT_SUPERTYPE } from '../dsl/primitives/spacing.ts';

function applySelfReferentialFold(ownName: string, rule: Rule<'link'>): Rule<'link'> {
	if (rule.type !== CHOICE) return rule;
	const fold = selfReferentialFoldOf(ownName, rule);
	if (fold === undefined) return rule;
	const members = rule.members.map((m) => {
		if (m.type !== SEQ || m.members.length !== 3) return m;
		const ext = m.members[2]!;
		if (ext.type !== FIELD) return m;
		const rewrittenExt: Rule<'link'> = {
			...ext,
			content: { type: REPEAT, content: ext.content, separator: { value: fold.separator } }
		};
		return { ...m, members: [m.members[0]!, m.members[1]!, rewrittenExt] };
	});
	return { ...rule, members };
}

type Input = Rule<'link' | 'normalize'>;
type Output = Rule<'normalize'>;

const b = attributeBuilder;

function withSeparator(content: Output, separator: RuleSeparator<Input> | undefined): Output {
	return separator === undefined
		? content
		: { ...content, separator: { ...separator, value: rebuild(separator.value) } };
}

function construct(node: Input): Output {
	switch (node.type) {
		case SEQ: {
			const members = node.members.map(rebuild);
			const rebuilt: SeqRule<'normalize'> = { ...node, members };
			return carryNodeFacts(rebuilt, b.seq(...members));
		}
		case CHOICE: {
			const members = node.members.map(rebuild);
			const rebuilt: ChoiceRule<'normalize'> = { ...node, members };
			return carryNodeFacts(rebuilt, b.choice(...members));
		}
		case OPTIONAL:
			return buildOptional(rebuild(node.content));
		case REPEAT:
			return b.repeat(withSeparator(rebuild(node.content), node.separator));
		case REPEAT1: {
			const built = b.repeat1(withSeparator(rebuild(node.content), node.separator));
			return node.minimum === undefined ? built : { ...built, minimum: node.minimum };
		}
		case FIELD:
			return b.field(node.name, rebuild(node.content));
		case ALIAS: {
			const aliased = b.alias(rebuild(node.content), node.named ? { ...b.symbol(node.value), kindId: node.kindId } : node.value);
			return node.reservedWordsets === undefined ? aliased : { ...aliased, reservedWordsets: node.reservedWordsets };
		}
		case TOKEN:
			return node.immediate ? b.token.immediate(rebuild(node.content)) : b.token(rebuild(node.content));
		case STRING:
			return rebuiltLeaf(node, b.string(node.value));
		case INDENT:
			return rebuiltLeaf(node, b.indent());
		case DEDENT:
			return rebuiltLeaf(node, b.dedent());
		case NEWLINE:
			return rebuiltLeaf(node, b.newline());
		case SYMBOL:
			return rebuiltLeaf(node, b.symbol(node.name));
		case PATTERN:
			return rebuiltLeaf(node, b.pattern(node.value));
		case SUPERTYPE:
			return rebuiltLeaf(node, b.supertype(node.name, node.subtypes));
		default:
			return node;
	}
}

function rebuiltLeaf<N extends Input, B extends Output>(node: N, built: B): N & B {
	return { ...node, ...built, ...(node.nonterminal === undefined ? {} : { nonterminal: node.nonterminal }) };
}

function rebuild(node: Input): Output {
	const built = withKindFacts(construct(node), node);
	return absorbIds(node.id === undefined ? built : withId(built, node.id), built, node);
}

export function flatten(rule: Input): Output {
	return rebuild(rule);
}

export function flattenRules(rules: Record<string, Rule<'link'>>, wordMatcher?: RegExp): Record<string, RenderRule> {
	const result: Record<string, RenderRule> = {};
	for (const [name, rule] of Object.entries(rules)) {
		const flat = fuseHeadRepeatLists(flatten(applySelfReferentialFold(name, rule)));
		result[name] = withKindFacts(flat, rule);
	}
	const factored = stampTerminality(factorChoiceArmsToFixpoint(result, wordMatcher), wordMatcher);
	return Object.fromEntries(Object.entries(factored).map(([name, rule]) => [name, rule.type === SEQ ? withoutSelfVariant(rule, name) : rule]));
}

function fixedReferencesOf(rules: Readonly<Record<string, RenderRule>>, wordMatcher: RegExp | undefined): (rule: RenderRule) => boolean {
	return (rule) => {
		if (rule.type !== SYMBOL || !isSingle(rule.multiplicity)) return false;
		if (rule.literal !== undefined) return true;
		const target = rules[rule.name];
		return target !== undefined && collectFixedLiteral(target, { tokenized: false, deterministic: false, wordMatcher }) !== undefined;
	};
}

function stampTerminality(rules: Record<string, RenderRule>, wordMatcher: RegExp | undefined): Record<string, RenderRule> {
	const isFixedReference = fixedReferencesOf(rules, wordMatcher);
	const stamp = (rule: RenderRule): RenderRule => {
		if (rule.nonterminal === true && isFixedReference(rule)) return { ...rule, nonterminal: false };
		if (rule.type === SEQ) {
			const nonterminal = rule.members.some((m) => m.nonterminal === true);
			return rule.nonterminal === nonterminal ? rule : { ...rule, nonterminal };
		}
		if (rule.type === CHOICE) {
			const labels = (field: string): number => rule.members.filter((m) => m.fieldName === field).length;
			const labelled = (m: RenderRule): boolean => m.type === SYMBOL && m.nonterminal === false && m.fieldName !== undefined && isSingle(m.multiplicity) && labels(m.fieldName) === 1;
			const seated = rule.members.some(labelled) ? { ...rule, members: rule.members.map((m) => (labelled(m) ? { ...m, nonterminal: true } : m)) } : rule;
			return isSingle(seated.multiplicity) && hasLiteralBesideTextArm(seated) ? { ...seated, literalArmIsText: true } : seated;
		}
		return rule;
	};
	const layoutMembers = supertypeArmsOf([LAYOUT_SUPERTYPE], rules);
	const isLayoutBody = (rule: RenderRule): boolean => rule.type === SYMBOL && layoutMembers.has(rule.name);
	const out: Record<string, RenderRule> = {};
	for (const [name, rule] of Object.entries(rules)) out[name] = isLayoutBody(rule) ? rule : stamp(ruleWalker.map(rule, stamp));
	return out;
}

function hasLiteralBesideTextArm(rule: ChoiceRule<'normalize'>): boolean {
	if (rule.fieldName !== undefined || rule.members.length !== 2) return false;
	const literal = rule.members.find((member) => member.type === STRING && isFixedToken(member));
	const arm = rule.members.find((member) => member !== literal);
	return literal !== undefined && arm?.type === SEQ && arm.members.some(isFixedToken) && arm.members.some((member) => member.nonterminal === true);
}

const ruleWalker = new RuleWalker<RenderRule>();

function factorChoiceArms(rule: RenderRule, isFixedReference: (rule: RenderRule) => boolean): RenderRule {
	if (rule.type !== CHOICE) return rule;
	const seqArms = rule.members.filter((arm): arm is SeqRule<'normalize'> => arm.type === SEQ);
	if (seqArms.length < 2) return rule;
	const len = seqArms[0]!.members.length;
	if (len === 0 || !seqArms.every((arm) => arm.members.length === len)) return rule;
	const differing: number[] = [];
	for (let i = 0; i < len; i++) {
		const first = structuralKey(seqArms[0]!.members[i]!);
		if (seqArms.some((arm) => structuralKey(arm.members[i]!) !== first)) differing.push(i);
	}
	const holdsOneField = (at: number): boolean => {
		const { fieldName } = seqArms[0]!.members[at]!;
		return fieldName !== undefined && seqArms.every((arm) => arm.members[at]!.fieldName === fieldName);
	};
	const holdsToken = (at: number): boolean => seqArms.some((arm) => isFixedToken(arm.members[at]!) || isFixedReference(arm.members[at]!));
	const factors = differing.length === 1 || (differing.some(holdsToken) && differing.every(holdsOneField));
	if (!factors || !armsCanFactor(rule, seqArms)) return rule;
	const whole = seqArms.length === rule.members.length;
	const narrowed = whole && differing.length === 1;
	const seqId = narrowed || rule.id === undefined ? undefined : memberRuleId(rule.id, seqArms.map((arm) => rule.members.indexOf(arm)));
	const choiceAt = (at: number): RenderRule => {
		const variants = new Map<string, RenderRule>();
		for (const arm of seqArms) {
			const member = arm.members[at]!;
			const key = structuralKey(member);
			const seen = variants.get(key);
			variants.set(key, seen === undefined ? member : absorbAlignedIds(seen, member));
		}
		return factoredChoiceOf([...variants.values()], narrowed ? rule : seqId === undefined ? undefined : { id: memberRuleId(seqId, [at]) });
	};
	const others = seqArms.slice(1);
	const members = seqArms[0]!.members.map((m, i) => (differing.includes(i) ? choiceAt(i) : absorbAlignedIds(m, ...others.map((arm) => arm.members[i]!))));
	const factored = seqId === undefined ? factoredSeqOf([members, seqArms]) : absorbIds({ type: SEQ, id: seqId, ...sharedSeqFacts(seqArms), members }, ...(whole ? [rule] : []), ...seqArms);
	if (whole) return withAttrsFrom(withoutIdentity(rule), factored);
	let placed = false;
	const rebuilt: RenderRule[] = [];
	for (const arm of rule.members) {
		if (arm.type !== SEQ) rebuilt.push(arm);
		else if (!placed) {
			rebuilt.push(factored);
			placed = true;
		}
	}
	return { ...rule, members: rebuilt };
}

function factorSharedLiterals(rule: RenderRule): RenderRule {
	if (rule.type !== CHOICE || rule.members.length < 2) return rule;
	const seqArms = rule.members.filter((arm): arm is SeqRule<'normalize'> => arm.type === SEQ);
	if (seqArms.length !== rule.members.length || !armsCanFactor(rule, seqArms)) return rule;
	const isLiteral = (m: RenderRule): boolean => m.type === STRING && m.nonterminal === false;
	const shortest = Math.min(...seqArms.map((arm) => arm.members.length));
	const sharedAt = (from: (arm: SeqRule<'normalize'>, offset: number) => RenderRule, offset: number): boolean => {
		const first = from(seqArms[0]!, offset);
		return isLiteral(first) && seqArms.every((arm) => structuralKey(from(arm, offset)) === structuralKey(first));
	};
	let prefix = 0;
	while (prefix < shortest - 1 && sharedAt((arm, i) => arm.members[i]!, prefix)) prefix++;
	let suffix = 0;
	while (prefix + suffix < shortest - 1 && sharedAt((arm, i) => arm.members[arm.members.length - 1 - i]!, suffix)) suffix++;
	if (prefix + suffix === 0) return rule;
	const middle = (arm: SeqRule<'normalize'>): RenderRule => {
		const members = arm.members.slice(prefix, arm.members.length - suffix);
		return members.length === 1 ? members[0]! : { type: SEQ, members };
	};
	const first = seqArms[0]!;
	const others = seqArms.slice(1);
	const inner = factoredChoiceOf(seqArms.map(middle), rule);
	const sharedMembers = (from: (arm: SeqRule<'normalize'>, offset: number) => RenderRule, count: number): RenderRule[] =>
		Array.from({ length: count }, (_, offset) => absorbAlignedIds(from(first, offset), ...others.map((arm) => from(arm, offset))));
	const head = sharedMembers((arm, i) => arm.members[i]!, prefix);
	const tail = sharedMembers((arm, i) => arm.members[arm.members.length - 1 - i]!, suffix).reverse();
	return withAttrsFrom(withoutIdentity(rule), factoredSeqOf([[...head, inner, ...tail], seqArms]));
}

function factoredChoiceOf(variants: RenderRule[], source: { readonly id?: RuleId } | undefined): RenderRule {
	const shared = sharedArmAttrs({ type: CHOICE, members: variants });
	return {
		...b.choice(...variants),
		...(source === undefined ? {} : nonPositionFactsOf(source)),
		...(shared.fieldName !== undefined ? { fieldName: shared.fieldName } : {}),
		...(shared.multiplicity !== undefined ? { multiplicity: shared.multiplicity } : {})
	};
}

function withoutIdentity(rule: RenderRule): RenderRule {
	const { id: _id, absorbedIds: _absorbedIds, ...attrs } = rule;
	return attrs;
}

function permutationKey(rule: RenderRule): string {
	return JSON.stringify(rule, (key, value: unknown) =>
		key === 'id' || key === 'absorbedIds' || key === 'multiplicity' ? undefined : value
	);
}

function foldPermutationArms(rule: RenderRule): RenderRule {
	if (rule.type !== CHOICE) return rule;
	const seqArms = rule.members.filter((arm): arm is SeqRule<'normalize'> => arm.type === SEQ);
	if (seqArms.length < 2 || seqArms.length !== rule.members.length || !armsCanFactor(rule, seqArms)) return rule;
	const len = seqArms[0]!.members.length;
	if (len < 2 || !seqArms.every((arm) => arm.members.length === len)) return rule;
	const isOptional = (m: RenderRule): boolean => m.multiplicity === 'optional';
	if (!seqArms.every((arm) => arm.members.every((m) => isSingle(m.multiplicity) || isOptional(m)))) return rule;
	const first = seqArms[0]!;
	const keys = first.members.map(permutationKey);
	if (new Set(keys).size !== len) return rule;
	const sortedKeys = [...keys].sort().join('\u0000');
	for (const arm of seqArms.slice(1)) {
		const armKeys = arm.members.map(permutationKey);
		if ([...armKeys].sort().join('\u0000') !== sortedKeys) return rule;
	}
	if (seqArms.every((arm) => arm.members.map(permutationKey).join('\u0000') === keys.join('\u0000'))) return rule;
	const members = first.members.map((m, i) => {
		const key = keys[i]!;
		const occurrences = seqArms.map((arm) => arm.members[arm.members.findIndex((x) => permutationKey(x) === key)]!);
		const requiredEverywhere = occurrences.every((occurrence) => isSingle(occurrence.multiplicity));
		const base = { ...m, multiplicity: undefined } as RenderRule;
		delete (base as { multiplicity?: unknown }).multiplicity;
		return requiredEverywhere ? base : b.optional(base);
	});
	const folded = withAttrsFrom(rule, absorbIds({ ...first, ...b.seq(...members) }, ...seqArms.slice(1)));
	if (folded.multiplicity === 'optional' && members.every(isOptional)) {
		const { multiplicity: _dropped, ...rest } = folded;
		return rest as RenderRule;
	}
	return folded;
}

function factorChoiceArmsToFixpoint(rules: Record<string, RenderRule>, wordMatcher: RegExp | undefined): Record<string, RenderRule> {
	const isFixedReference = fixedReferencesOf(rules, wordMatcher);
	const out: Record<string, RenderRule> = {};
	for (const [name, rule] of Object.entries(rules)) {
		let current = rule;
		runToFixpoint({
			name: 'flatten.factorChoiceArmsToFixpoint',
			cap: 16,
			step: () => {
				const step = (r: RenderRule): RenderRule => foldPermutationArms(factorSharedLiterals(factorChoiceArms(r, isFixedReference)));
				const next = factoredAtRoot(current, (bare) => step(ruleWalker.map(bare, step)));
				if (next === current) return false;
				current = next;
				return true;
			}
		});
		out[name] = current;
	}
	return out;
}
