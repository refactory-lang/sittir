import { CHOICE, FIELD, IMMEDIATE_TOKEN, OPTIONAL, REPEAT, REPEAT1, SEQ, TOKEN } from '@semmetree/model/rule-types'; // @rule-type-consts
import type { FieldRule, Rule } from '@semmetree/model/rule';
import { isPrecWrapper } from '../types/runtime-shapes.ts';
import { RuleWalker } from '../dsl/rule-walker.ts';
import { makeAnnotations } from '../dsl/annotations.ts';
import { optionalContentOf, withoutBlankMembers } from '../dsl/rule-patterns.ts';
import { grammarRootNames, pruneOrphanedRules } from '../util/reachable-rules.ts';
import { compileWordMatcher } from '../util/word-matcher.ts';
import { buildRuleCatalog, collectReferences } from './rule-catalog.ts';
import { emptyChoicesOf } from './diagnostics/empty-choice.ts';
import { flaggedPatternsOf } from './diagnostics/flagged-pattern.ts';
import type { EvaluatedGrammar, EvaluationStages, RawGrammar, StageEvaluation } from './types.ts';
import { predictedKindsOf, type PredictedKinds } from '../dsl/symbol-table.ts';

type EvalRule = Rule<'evaluate'>;

const WRAPPER_FACT_KEYS = ['annotations'] as const;

export function peelWrapper(wrapper: EvalRule): EvalRule {
	const bag = wrapper as unknown as { content?: EvalRule; members?: readonly EvalRule[] };
	let out = bag.content ?? bag.members![0]!;
	for (const key of WRAPPER_FACT_KEYS) {
		const outer = (wrapper as unknown as Record<string, Record<string, unknown> | undefined>)[key];
		if (outer === undefined) continue;
		const inner = (out as unknown as Record<string, Record<string, unknown> | undefined>)[key] ?? {};
		for (const [fact, value] of Object.entries(outer)) {
			if (fact in inner && JSON.stringify(inner[fact]) !== JSON.stringify(value)) {
				throw new Error(
					`peelWrapper: ${key}.${fact} conflicts between a ${wrapper.type} wrapper (${JSON.stringify(value)}) and its content (${JSON.stringify(inner[fact])})`
				);
			}
		}
		out = { ...out, [key]: { ...inner, ...outer } } as EvalRule;
	}
	const reserved = (wrapper as { reservedWordsets?: readonly string[] }).reservedWordsets;
	if (reserved === undefined) return out;
	const held = (out as { reservedWordsets?: readonly string[] }).reservedWordsets;
	if (held !== undefined && JSON.stringify(held) !== JSON.stringify(reserved)) {
		throw new Error(`peelWrapper: reservedWordsets conflicts between a ${wrapper.type} wrapper (${JSON.stringify(reserved)}) and its content (${JSON.stringify(held)})`);
	}
	return { ...out, reservedWordsets: reserved } as EvalRule;
}

function canonicalOptionalRule(rule: EvalRule & { type: typeof OPTIONAL }): EvalRule {
	const content = rule.content;
	if (content.type === OPTIONAL || content.type === REPEAT) return peelWrapper(rule);
	if (content.type === CHOICE && content.members.length === 0) return peelWrapper(rule);
	if (content.type === REPEAT1) return { ...peelWrapper(rule), type: REPEAT } as EvalRule;
	return rule;
}

function canonicalRepeatRule(rule: EvalRule & { type: typeof REPEAT }): EvalRule {
	const content = rule.content;
	if (content.type === REPEAT && !content.separator) return peelWrapper(rule);
	if (content.type === OPTIONAL) return { ...rule, content: peelWrapper(content) } as EvalRule;
	return rule;
}

function canonicalRepeat1Rule(rule: EvalRule & { type: typeof REPEAT1 }): EvalRule {
	const content = rule.content;
	return content.type === REPEAT1 && !content.separator ? peelWrapper(rule) : rule;
}

function canonicalChoiceRule(rule: EvalRule & { type: typeof CHOICE }): EvalRule {
	const optional = optionalContentOf(rule);
	if (optional !== undefined) {
		const { members, ...attributes } = rule;
		return canonicalOptionalRule({ ...attributes, type: OPTIONAL, content: members.includes(optional) ? optional : canonicalRule(optional) });
	}
	const arms = withoutBlankMembers(rule);
	if (arms.members.length === 0) return arms;
	const members = rule.members;
	if (members.length === 1) return peelWrapper(rule);
	if (members.length < 2 || !members.every((m) => m.type === FIELD)) return rule;
	const fields = members as readonly FieldRule<'evaluate'>[];
	const name = fields[0]!.name;
	if (fields.some((f) => f.content.type === 'ALIAS' || f.name !== name)) return rule;
	return peelWrapper({
		...rule,
		members: [
			{
				type: FIELD,
				name,
				content: { type: CHOICE, members: fields.map((f) => f.content) },
				annotations: makeAnnotations({ fieldSource: 'grammar' })
			}
		]
	} as EvalRule);
}

function canonicalTokenRule(rule: EvalRule): EvalRule {
	const content = (rule as unknown as { content: EvalRule }).content;
	if (rule.type === IMMEDIATE_TOKEN) return { ...rule, type: TOKEN, content, immediate: true } as EvalRule;
	return (rule as { immediate?: boolean }).immediate === undefined ? ({ ...rule, immediate: false } as EvalRule) : rule;
}

function canonicalRule(rule: EvalRule): EvalRule {
	if (rule.type === 'RESERVED') {
		return canonicalRule(peelWrapper({ ...rule, reservedWordsets: [rule.context_name] } as unknown as EvalRule));
	}
	if (isPrecWrapper(rule)) return canonicalRule(peelWrapper(rule));
	switch (rule.type) {
		case OPTIONAL:
			return canonicalOptionalRule(rule);
		case REPEAT:
			return canonicalRepeatRule(rule);
		case REPEAT1:
			return canonicalRepeat1Rule(rule);
		case CHOICE:
			return canonicalChoiceRule(rule);
		case SEQ: {
			const seq = withoutBlankMembers(rule);
			return seq.members.length === 1 ? peelWrapper(seq) : seq;
		}
		case 'BLANK':
			return { type: CHOICE, members: [] };
		case TOKEN:
		case IMMEDIATE_TOKEN:
			return canonicalTokenRule(rule);
		default:
			return rule;
	}
}

export function canonicalRuleTree(
	rule: EvalRule,
	settle: (from: EvalRule, to: EvalRule) => EvalRule = (_, to) => to
): EvalRule {
	const visit = (node: EvalRule): EvalRule => settle(node, canonicalRule(node));
	return visit(new RuleWalker<EvalRule>({}).map(rule, visit));
}

function canonicalRuleBodies(bodies: Readonly<Record<string, EvalRule>>): Record<string, EvalRule> {
	return Object.fromEntries(Object.entries(bodies).map(([name, body]) => [name, canonicalRuleTree(body)]));
}

function canonicalStage(stage: StageEvaluation<EvaluatedGrammar>, fileTypes: readonly string[]): StageEvaluation {
	return { ...stage, grammar: canonicalGrammar(stage.grammar, fileTypes) };
}

function canonicalStages(
	stages: EvaluationStages<EvaluatedGrammar> | undefined,
	fileTypes: readonly string[]
): EvaluationStages | undefined {
	if (stages === undefined) return stages;
	return { raw: canonicalStage(stages.raw, fileTypes), enriched: canonicalStage(stages.enriched, fileTypes) };
}

export function canonicalGrammar(evaluated: EvaluatedGrammar, fileTypes: readonly string[]): RawGrammar {
	const { protectedRuleNames, stages, renderAs, ...rest } = evaluated;
	const emptyChoices = emptyChoicesOf(evaluated.rules);
	const flaggedPatterns = flaggedPatternsOf(evaluated);
	const canonical ={ rules: canonicalRuleBodies(evaluated.rules), inline: rest.inline, conflicts: rest.conflicts };
	const roots = [...grammarRootNames(evaluated), ...evaluated.supertypes, ...(protectedRuleNames ?? [])];
	const { rules, inline, conflicts } = protectedRuleNames === undefined ? canonical : pruneOrphanedRules(canonical, new Set(roots));
	const identified = buildRuleCatalog(rules, { roots, sourceKindOf: new Map(Object.entries(evaluated.renamedFrom ?? {})) });
	return {
		...rest,
		inline,
		conflicts,
		rules: identified.rules,
		wordMatcher: compileWordMatcher(rest.word, identified.rules),
		ruleCatalog: identified.ruleCatalog,
		references: collectReferences(identified.rules, { ruleCatalog: identified.ruleCatalog }),
		renderAs: renderAs && canonicalRuleBodies(renderAs),
		fileTypes,
		stages: canonicalStages(stages, fileTypes),
		predictedKinds: predictKinds(evaluated),
		...(emptyChoices.length === 0 ? {} : { emptyChoices }),
		...(flaggedPatterns.length === 0 ? {} : { flaggedPatterns })
	};
}

export function parserRulesOf(evaluated: Pick<EvaluatedGrammar, 'rules' | 'evaluateSynthesized'>): EvaluatedGrammar['rules'] {
	return Object.fromEntries(Object.entries(evaluated.rules).filter(([name]) => !evaluated.evaluateSynthesized.has(name)));
}

function predictKinds(evaluated: EvaluatedGrammar): PredictedKinds {
	return predictedKindsOf({ ...evaluated, rules: parserRulesOf(evaluated) });
}
