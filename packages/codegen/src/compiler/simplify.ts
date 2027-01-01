import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';
import { CHOICE, DEDENT, INDENT, NEWLINE, PATTERN, SEQ, STRING, SUPERTYPE, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import type { AnyRule, RenderRule, SimplifiedRule, ChoiceRule, SeqRule } from '@semmetree/model/rule';
import { isBlank, isSpliceableBareMember, collectFixedLiteral } from '../dsl/rule-patterns.ts';
import { DiagnosticSink } from '../types/diagnostics.ts';
import { flatten } from './flatten.ts';
import { runToFixpoint } from './fixpoint.ts';
import { DedupedCollector } from './model/node-map.ts';
import type { AttributeBuilder } from '../dsl/builders.ts';
import { withAttrsFrom, withKindFacts, sharedArmAttrs, absorbIds, structuralKey, withSpelledFields } from '../dsl/rule-attrs.ts';
import { diagnoseSlotGrouping, type SlotGroupingDiagnostic } from './diagnostics/slot-grouping.ts';
import { attributeBuilder, collapsedInto, isSlotPromotedLiteral, withWrapperMultiplicity } from '../dsl/builders.ts';
import { BaseCtx, type BaseCtxInit } from './ctx.ts';
import type { NormalizedGrammar } from './types.ts';

export class SimplifyCtx extends BaseCtx<'normalize'> {
	readonly builder: AttributeBuilder;
	readonly inlineKinds: ReadonlySet<string>;
	readonly slotGroupingCollector?: DedupedCollector<SlotGroupingDiagnostic>;
	constructor(
		init: BaseCtxInit<'normalize'> & {
			builder?: AttributeBuilder;
			inlineKinds?: ReadonlySet<string>;
			slotGroupingCollector?: DedupedCollector<SlotGroupingDiagnostic>;
		}
	) {
		super(init);
		this.builder = init.builder ?? attributeBuilder;
		this.inlineKinds = init.inlineKinds ?? new Set();
		this.slotGroupingCollector = init.slotGroupingCollector;
	}

	get rules(): Record<string, RenderRule> {
		return this.grammar.rules;
	}
}

export function makeNormalizedGrammar(rules: Record<string, RenderRule>): NormalizedGrammar {
	return {
		name: '',
		fileTypes: NO_FILE_TYPES,
		rules,
		references: [],
		linkedRules: {},
		word: null
	};
}
import { inlineRefs, fuseHeadRepeatLists, type InlineRefsCtx } from '../dsl/rule-transforms.ts';
import { RuleWalker } from '../dsl/rule-walker.ts';
import type { AssembledNode } from './model/node-map.ts';
import { codegenSwitch } from './codegen-switches.ts';

const seqOfLeavesWalker = new RuleWalker<RenderRule>();

function collapseSingleMemberSeq(recursed: RenderRule): RenderRule {
	return recursed.type === SEQ && recursed.members.length === 1 ? collapsedInto(recursed, recursed.members[0]!) : recursed;
}

export function canonicalizeSeqOfLeaves(rule: RenderRule): RenderRule {
	return collapseSingleMemberSeq(seqOfLeavesWalker.map(rule, collapseSingleMemberSeq));
}

function isLeaf(rule: RenderRule): boolean {
	switch (rule.type) {
		case SYMBOL:
		case STRING:
		case PATTERN:
		case INDENT:
		case DEDENT:
		case NEWLINE:
			return true;
		default:
			return false;
	}
}

function liftSharedArmAttrs(rule: ChoiceRule): ChoiceRule {
	const shared = sharedArmAttrs(rule);
	let result: ChoiceRule = rule;
	if (result.fieldName === undefined && shared.fieldName !== undefined)
		result = { ...result, fieldName: shared.fieldName };
	if (result.multiplicity === undefined && shared.multiplicity !== undefined)
		result = { ...result, multiplicity: shared.multiplicity };
	if (result.nonterminal === undefined && shared.nonterminal !== undefined)
		result = { ...result, nonterminal: shared.nonterminal };
	if (result.separator === undefined && shared.separator !== undefined)
		result = { ...result, separator: shared.separator };
	return result;
}

function positionsAreMergeable(position: readonly RenderRule[]): boolean {
	if (position.length === 0) return true;
	const first = position[0]!;
	if (first.type === SYMBOL) {
		return position.every((p) => p.type === SYMBOL && p.name === first.name);
	}
	if (first.type === SUPERTYPE) {
		return position.every((p) => p.type === SUPERTYPE && p.name === first.name);
	}
	if (first.type === STRING) {
		return position.every((p) => p.type === STRING && p.value === first.value);
	}
	const firstKey = structuralKey(first);
	return position.every((p) => structuralKey(p) === firstKey);
}

function dedupeByJson(rules: readonly RenderRule[]): RenderRule[] {
	const seen = new Set<string>();
	const out: RenderRule[] = [];
	for (const r of rules) {
		const key = structuralKey(r);
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(r);
	}
	return out;
}

export function rulesStructurallyEqual(a: AnyRule, b: AnyRule): boolean {
	return structuralKey(a) === structuralKey(b);
}

export function mergeBranchesForChoice(rule: ChoiceRule): RenderRule {
	if (rule.members.length === 0) return rule;
	const unwrapped = rule.members;
	if (!unwrapped.every((br): br is SeqRule => br.type === SEQ)) return liftSharedArmAttrs(rule);
	const len = unwrapped[0]!.members.length;
	if (!unwrapped.every((br) => br.members.length === len)) return liftSharedArmAttrs(rule);
	for (let i = 0; i < len; i++) {
		const position = unwrapped.map((br) => br.members[i]!);
		if (!positionsAreMergeable(position)) return liftSharedArmAttrs(rule);
	}
	let varyingPositions = 0;
	for (let i = 0; i < len; i++) {
		const position = unwrapped.map((br) => br.members[i]!);
		if (dedupeByJson(position).length > 1) {
			varyingPositions++;
			if (varyingPositions >= 2) return liftSharedArmAttrs(rule);
		}
	}
	const mergedMembers: RenderRule[] = [];
	for (let i = 0; i < len; i++) {
		const position = unwrapped.map((br) => br.members[i]!);
		mergedMembers.push(absorbIds(position[0]!, ...position.slice(1)));
	}
	if (mergedMembers.length === 0) return { type: SEQ, members: [] };
	if (mergedMembers.length === 1) return mergedMembers[0]!;
	return { type: SEQ, members: mergedMembers };
}

export interface UniversalShapeCtx {
	readonly simplifiedRules: Readonly<Record<string, SimplifiedRule>>;
}

export function assertUniversalShape(node: AssembledNode, ctx: UniversalShapeCtx): void {
	if (node.modelType === 'alias' || node.transparent) return;
	const body = ctx.simplifiedRules[node.kind];
	if (!body) return;
	if (body.type !== SEQ) {
		if (!isLeaf(body)) {
			throw new Error(
				`Universal-shape violation in kind '${node.kind}': body is not a seq of leaves; found ${body.type}`
			);
		}
		return;
	}
	for (const member of body.members) {
		if (!isLeaf(member)) {
			throw new Error(
				`Universal-shape violation in kind '${node.kind}': seq member is not a leaf; found ${member.type}`
			);
		}
	}
}

export function assertUniversalShapeRule(rule: SimplifiedRule, kind: string): void {
	if (rule.type !== SEQ) {
		if (!isLeaf(rule)) {
			throw new Error(`Universal-shape violation in kind '${kind}': body is not a seq of leaves; found ${rule.type}`);
		}
		return;
	}
	for (const member of rule.members) {
		if (!isLeaf(member)) {
			throw new Error(`Universal-shape violation in kind '${kind}': seq member is not a leaf; found ${member.type}`);
		}
	}
}

const slotGroupingKey = (rec: SlotGroupingDiagnostic): string => `${rec.ownerKind} ${rec.code}`;

export function makeSlotGroupingCollector(): DedupedCollector<SlotGroupingDiagnostic> {
	return new DedupedCollector<SlotGroupingDiagnostic>(slotGroupingKey);
}

export function makeDefaultCtx(): SimplifyCtx {
	return new SimplifyCtx({
		grammar: makeNormalizedGrammar({}),
		diagnostics: new DiagnosticSink(),
		builder: attributeBuilder
	});
}

export function simplifyRule(rule: RenderRule, ctx: SimplifyCtx = makeDefaultCtx()): RenderRule {
	const withSimplifiedChildren = ctx.walker.map(rule, (r) => simplifyDispatch(r, ctx));
	return simplifyDispatch(withSimplifiedChildren, ctx);
}

function simplifyDispatch(rule: RenderRule, ctx: SimplifyCtx): RenderRule {
	switch (rule.type) {
		case SEQ:
			return simplifySeqRule(rule, ctx);
		case CHOICE:
			return simplifyChoiceRule(rule, ctx);
		case SYMBOL:
		case STRING:
		case PATTERN:
		case SUPERTYPE:
		case INDENT:
		case DEDENT:
		case NEWLINE:
			return rule;
		default:
			throw new Error(
				`simplifyRule: unexpected rule type '${(rule as { type: string }).type}' — ` +
					`field/optional/repeat/repeat1 nodes must be converted to attributes ` +
					`by flattenRules before reaching simplify`
			);
	}
}

function simplifyChoiceRule(rule: ChoiceRule, ctx: SimplifyCtx = makeDefaultCtx()): RenderRule {
	const nested = rule.members.filter(isSplicedChoice);
	const host: ChoiceRule = nested.length > 0 ? absorbIds(rule, ...nested) : rule;
	const members = rule.members.flatMap((m) => (isSplicedChoice(m) ? m.members.map((arm) => withAttrsFrom(m, arm)) : [m]));
	if (members.length === 1) return withAttrsFrom(host, absorbIds(members[0]!, host));
	const built = ctx.builder.choice(...members);
	if (built.type !== CHOICE) return collapsedInto(host, built);
	if (built.members.length === members.length) return { ...host, ...mergeBranchesForChoice(built) };
	return withWrapperMultiplicity(host, built, { ...host, ...built });
}

function isSplicedChoice(rule: RenderRule): rule is ChoiceRule {
	return rule.type === CHOICE && !isBlank(rule);
}

export function simplifyRules(rules: Record<string, RenderRule>, ctx?: SimplifyCtx): Record<string, RenderRule> {
	const out: Record<string, RenderRule> = {};
	for (const [name, rule] of Object.entries(rules)) {
		out[name] = simplifyToFixpoint(rule, ctx, rules);
	}
	return out;
}

export function computeSimplifiedRules(ctx: SimplifyCtx): Record<string, SimplifiedRule> {
	const normalizedRules = ctx.rules;
	const simplified = simplifyRules(normalizedRules, ctx);
	const canonicalized: Record<string, SimplifiedRule> = {};
	for (const [kind, rule] of Object.entries(simplified)) {
		const source = normalizedRules[kind];
		const canonical = fuseHeadRepeatLists(flatten(canonicalizeSeqOfLeaves(rule)));
		canonicalized[kind] = source === undefined ? canonical : withKindFacts(canonical, source);
	}
	if (codegenSwitch('SMTREE_ASSERT_UNIVERSAL_SHAPE') === '1') {
		for (const [kind, rule] of Object.entries(canonicalized)) {
			assertUniversalShapeRule(rule, kind);
		}
	}

	const slotDiagnostics = diagnoseSlotGrouping(canonicalized);
	for (const rec of slotDiagnostics) {
		const isNew = ctx.slotGroupingCollector?.record(rec) ?? false;
		if (isNew && ctx?.diagnostics) {
			ctx.diagnostics.info({
				code: rec.code,
				message: rec.message,
				canProceed: true,
				proposal: rec.proposal
			});
		}
	}

	return canonicalized;
}

function simplifyToFixpoint(
	rule: RenderRule,
	ctx: SimplifyCtx | undefined,
	rules: Readonly<Record<string, RenderRule>>
): RenderRule {
	const ictx: InlineRefsCtx = { rules, inlineKinds: ctx?.inlineKinds, cycleSeats: ctx?.grammar.cycleSeats };
	let current = rule;
	runToFixpoint({
		name: 'simplify.simplifyToFixpoint',
		cap: 16,
		step: () => {
			const next = simplifyRule(inlineRefs(current, ictx), ctx);
			const changed = !rulesStructurallyEqual(current, next);
			current = next;
			return changed;
		}
	});
	return current;
}

function isAllTextRender(rule: RenderRule): boolean {
	if (isSlotPromotedLiteral(rule)) return false;
	switch (rule.type) {
		case STRING:
		case PATTERN:
			return true;
		case SEQ:
		case CHOICE:
			return rule.members.length > 0 && rule.members.every(isAllTextRender);
		default:
			return false;
	}
}

function simplifySeqRule(rule: SeqRule, ctx: SimplifyCtx = makeDefaultCtx()): RenderRule {
	if (rule.members.length > 0 && isAllTextRender(rule)) {
		const text = collectFixedLiteral(rule, { tokenized: false, deterministic: false, wordMatcher: ctx.grammar.wordMatcher });
		return text === undefined ? rule : withAttrsFrom(rule, { type: STRING, value: text });
	}
	const kept = (m: RenderRule): boolean => m.nonterminal !== false && !(m.type === SEQ && (m.members.length === 0 || isAllTextRender(m)));
	const filtered = rule.members.filter(kept);
	const stripped = rule.members.filter((m) => !kept(m));
	const spelled = withSpelledFields(
		rule,
		Object.fromEntries(stripped.flatMap((m) => (m.type === SYMBOL && m.fieldName !== undefined ? [[m.fieldName, m.name] as const] : [])))
	);
	const members = filtered.flatMap((m) => (isSpliceableBareMember(m) ? m.members : [m]));
	if (members.length === 0) return withAttrsFrom(spelled, { type: SEQ, members: [] });
	if (members.length === 1) return collapsedInto(spelled, members[0]!);
	return withAttrsFrom(spelled, { type: SEQ, members });
}
