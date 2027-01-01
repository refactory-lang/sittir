import {
	ALIAS,
	CHOICE,
	DEDENT,
	EOF,
	FIELD,
	INDENT,
	NEWLINE,
	OPTIONAL,
	PATTERN,
	REPEAT,
	REPEAT1,
	SEQ,
	STRING,
	SUPERTYPE,
	SYMBOL,
	TOKEN
} from '@semmetree/model/rule-types'; // @rule-type-consts
import { RuleWalker } from '../dsl/rule-walker.ts';
import type { Rule, RuleBase, SeqRule } from '@semmetree/model/rule';
import { isChoice } from '@semmetree/model/rule';
import { isRepeatedMultiplicity } from '@semmetree/model/multiplicity';
import {
	deriveComplexAliasTargetHidden,
	isEnumChoiceRule,
	isHiddenRule,
	separatorFactsEqual,
	withoutBlankMembers
} from '../dsl/rule-patterns.ts';
import type { LinkedGrammar, NormalizedGrammar, SimplifiedGrammar } from './types.ts';
import { computeSimplifiedRules, SimplifyCtx } from './simplify.ts';
import { DedupedCollector } from './model/node-map.ts';
import type { SlotGroupingDiagnostic } from './diagnostics/slot-grouping.ts';
import { attributeBuilder } from '../dsl/builders.ts';
import {
	type CycleRole,
	isHeldCycleMember,
	type InlineRefsCtx,
	resolveGroupOrMultiInlineTarget,
	combineMultiplicity,
	type LeafMultiplicity
} from '../dsl/rule-transforms.ts';
import { flattenRules } from './flatten.ts';
import { runToFixpoint } from './fixpoint.ts';
import { absorbAlignedIds, absorbIds, armsCanFactor, factoredSeqOf, nonPositionFactsOf, sharedSeqFacts, withAttrsFrom, withKindFacts, factoredAtRoot, rebaseRuleIds } from '../dsl/rule-attrs.ts';
import { BaseCtx, type BaseCtxInit } from './ctx.ts';
import { DiagnosticSink } from '../types/diagnostics.ts';
import { collectGeneratedKindEntries } from '../dsl/symbol-table.ts';
import { holdListsOfShownCopies, aliasEnvelopeStorages, copyFoldBodies, foldStorages, withAliasEnvelopeEntries } from './alias-envelopes.ts';

export class NormalizeCtx extends BaseCtx<'link'> {
	readonly inlineKinds: ReadonlySet<string>;
	readonly slotGroupingCollector?: DedupedCollector<SlotGroupingDiagnostic>;
	constructor(
		init: BaseCtxInit<'link'> & {
			inlineKinds?: ReadonlySet<string>;
			slotGroupingCollector?: DedupedCollector<SlotGroupingDiagnostic>;
		}
	) {
		super(init);
		this.inlineKinds = init.inlineKinds ?? new Set();
		this.slotGroupingCollector = init.slotGroupingCollector;
	}

	get rules(): Record<string, Rule<'link'>> {
		return this.grammar.rules;
	}
}

export function computeKeepRef(rules: Readonly<Record<string, Rule<'link'>>>): Set<string> {
	const refcount = new Map<string, number>();
	const twinned = new Set<string>();
	const supertypeNamed = new Set<string>();

	const isHidden = (name: string): boolean => isHiddenRule(name, rules);

	const walk = (rule: Rule<'link'>, ownerTwinTarget: string | undefined): void => {
		if (rule.type === SYMBOL) {
			const name = rule.name;
			if (isHidden(name)) {
				refcount.set(name, (refcount.get(name) ?? 0) + 1);
				if (ownerTwinTarget !== undefined && name === ownerTwinTarget) twinned.add(name);
			}
			return;
		}
		if (rule.type === SUPERTYPE) {
			for (const subRef of rule.subtypes) {
				const sub = subRef.name;
				if (isHidden(sub)) supertypeNamed.add(sub);
			}
			return;
		}
		const xs = rule as { members?: readonly Rule<'link'>[]; content?: Rule<'link'> };
		for (const m of xs.members ?? []) walk(m, ownerTwinTarget);
		if (xs.content) walk(xs.content, ownerTwinTarget);
	};

	for (const [name, rule] of Object.entries(rules)) {
		const ownerTwinTarget = isHidden(name) ? undefined : `_${name}`;
		walk(rule, ownerTwinTarget);
	}

	const keep = new Set<string>(supertypeNamed);
	for (const [name, count] of refcount) {
		if (count > 1 || twinned.has(name)) keep.add(name);
	}
	return keep;
}


export function inlineHiddenSeqRefs(
	rules: Record<string, Rule<'link'>>,
	ctx: NormalizeCtx | undefined,
	keepRef: ReadonlySet<string>
): boolean {
	const ictx: InlineRefsCtx = { rules };
	const foldable = new Set<string>();
	for (const name of Object.keys(rules)) {
		if (!isHiddenRule(name, rules)) continue;
		if (keepRef.has(name)) continue;
		if (resolveGroupOrMultiInlineTarget({ name }, ictx) !== null) foldable.add(name);
	}
	if (foldable.size === 0) return false;

	let changed = false;
	for (const [parentName, parentRule] of Object.entries(rules)) {
		const spliced = spliceFoldableRefs(parentRule, foldable, ictx);
		if (spliced !== parentRule) {
			rules[parentName] = spliced;
			changed = true;
		}
	}
	return changed;
}

function spliceFoldableRefs(rule: Rule<'link'>, foldable: ReadonlySet<string>, ictx: InlineRefsCtx): Rule<'link'> {
	switch (rule.type) {
		case SYMBOL: {
			if (!foldable.has(rule.name)) return rule;
			if ((rule as { inline?: boolean }).inline !== true) return rule;
			const mult = (rule as { multiplicity?: LeafMultiplicity }).multiplicity;
			if (isRepeatedMultiplicity(mult)) return rule;
			if ((rule as { fieldName?: string }).fieldName !== undefined) return rule;
			const body = resolveGroupOrMultiInlineTarget(rule, ictx);
			if (!body) return rule;
			return materializeInlinedBody(rule, body as Rule<'link'>, rule.name);
		}
		case SEQ: {
			let touched = false;
			const members = rule.members.map((m) => {
				const r = spliceFoldableRefs(m, foldable, ictx);
				if (r !== m) touched = true;
				return r;
			});
			return touched ? { ...rule, members } : rule;
		}
		case CHOICE: {
			let touched = false;
			const members = rule.members.map((m) => {
				const r = spliceFoldableRefs(m, foldable, ictx);
				if (r !== m) touched = true;
				return r;
			});
			return touched ? { ...rule, members } : rule;
		}
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
		case TOKEN:
		case FIELD: {
			const inner = spliceFoldableRefs((rule as { content: Rule<'link'> }).content, foldable, ictx);
			return inner === (rule as { content: Rule<'link'> }).content
				? rule
				: ({ ...rule, content: inner } as Rule<'link'>);
		}
		default:
			return rule;
	}
}

function materializeInlinedBody(
	ref: Extract<Rule<'link'>, { type: 'SYMBOL' }>,
	body: Rule<'link'>,
	inlinedFrom: string
): Rule<'link'> {
	const r = ref as {
		multiplicity?: LeafMultiplicity;
		separator?: RuleBase<'normalize'>['separator'];
		fieldName?: string;
	};
	const carry: {
		multiplicity?: LeafMultiplicity;
		separator?: RuleBase<'normalize'>['separator'];
		fieldName?: string;
	} = {};
	if (r.multiplicity !== undefined) carry.multiplicity = r.multiplicity;
	if (r.separator !== undefined) carry.separator = r.separator;
	if (r.fieldName !== undefined) carry.fieldName = r.fieldName;

	const { hidden: _sourceKindHidden, ...spliced } = body;
	if (spliced.type === SEQ) {
		return absorbIds({ ...spliced, ...carry, inlinedFrom, splicedBody: true } as Rule<'link'>, ref);
	}
	return absorbIds(
		{
			type: SEQ,
			members: [spliced as Rule<'link'>],
			...carry,
			inlinedFrom,
			splicedBody: true
		} as Rule<'link'>,
		ref
	);
}

export function blanksDropped(rule: Rule<'link'>): Rule<'link'> {
	const visit = (node: Rule<'link'>): Rule<'link'> => {
		if (node.type === EOF) return { type: CHOICE, members: [], ...(node.id === undefined ? {} : { id: node.id }) } as Rule<'link'>;
		if (node.type === SEQ) return withoutBlankMembers(node);
		return node;
	};
	return visit(new RuleWalker<Rule<'link'>>().map(rule, visit));
}

function applyNormalizationPasses(
	linkRules: Record<string, Rule<'link'>>,
	ctx?: NormalizeCtx,
	preserveKinds?: ReadonlySet<string>
): Record<string, Rule<'link'>> {
	const rebuildEach = (
		current: Record<string, Rule<'link'>>,
		pass: (rule: Rule<'link'>) => Rule<'link'>
	): Record<string, Rule<'link'>> => {
		const out: Record<string, Rule<'link'>> = {};
		for (const [name, rule] of Object.entries(current)) out[name] = withKindFacts(pass(rule), rule);
		return out;
	};
	let rules = rebuildEach(linkRules, blanksDropped);
	rules = rebuildEach(rules, (rule) => collapseWrappers(rule, ctx));
	rules = rebuildEach(rules, (rule) => fanOutSeqChoices(rule, ctx));
	rules = Object.fromEntries(Object.entries(rules).map(([name, rule]) => [name, factoredAtRoot(rule, (bare) => factorChoiceBranches(bare, ctx))]));
	const before = rules;
	rules = inlineSingleUseHidden(rules, ctx, preserveKinds);
	for (const name of Object.keys(rules)) {
		const source = before[name];
		if (source !== undefined) rules[name] = withKindFacts(rules[name]!, source);
	}
	rules = rebuildEach(rules, (rule) => collapseWrappers(rule, ctx));
	return rules;
}

export function supertypeKindsOf(grammar: Pick<SimplifiedGrammar, 'rules'>): ReadonlySet<string> {
	return new Set(Object.keys(grammar.rules).filter((kind) => grammar.rules[kind]?.type === SUPERTYPE));
}

function heldCycleMembers(cycleSeats: ReadonlyMap<string, CycleRole>): string[] {
	return [...cycleSeats].flatMap(([name, role]) => (isHeldCycleMember(role) ? [name] : []));
}

export function normalizeGrammar(linked: LinkedGrammar, ctx?: NormalizeCtx): SimplifiedGrammar {
	const inlineKinds: ReadonlySet<string> = ctx?.inlineKinds ?? new Set();

	const preserveKinds = new Set([...deriveComplexAliasTargetHidden(linked.rules), ...heldCycleMembers(linked.cycleSeats)]);
	const rules = applyNormalizationPasses(linked.rules, ctx, preserveKinds.size > 0 ? preserveKinds : undefined);
	const normalizedRules = flattenRules(rules, linked.wordMatcher);
	runToFixpoint({
		name: 'normalize.inlineHiddenSeqRefs',
		cap: 8,
		step: () => {
			const keepRef = new Set([...computeKeepRef(normalizedRules), ...heldCycleMembers(linked.cycleSeats)]);
			return inlineHiddenSeqRefs(normalizedRules, ctx, keepRef);
		}
	});

	holdListsOfShownCopies(normalizedRules, linked.folds);

	const normalizedGrammarView: NormalizedGrammar = {
		name: linked.name,
		root: linked.root,
		rules: normalizedRules,
		word: linked.word,
		wordMatcher: linked.wordMatcher,
		reserved: linked.reserved,
		fixedNameLiterals: linked.fixedNameLiterals,
		reparseHosts: linked.reparseHosts,
		fileTypes: linked.fileTypes,
		provenance: linked.provenance,
		references: linked.references,
		linkedRules: linked.rules,
		externals: linked.externals,
		extras: linked.extras,
		nodelessExtrasRun: linked.nodelessExtrasRun,
		lineEndings: linked.lineEndings,
		displayUnions: linked.displayUnions,
		folds: linked.folds,
		foldPlaces: linked.foldPlaces,
		topLevelAliasBodies: linked.topLevelAliasBodies,
		leafTextPatterns: linked.leafTextPatterns,
		externalRoles: linked.externalRoles,
		terminalAliasWireIds: linked.terminalAliasWireIds,
		parentAliasedKinds: linked.parentAliasedKinds,
		visibleAliasTargets: linked.visibleAliasTargets,
		displayLexemes: linked.displayLexemes,
		refineForms: linked.refineForms,
		refineDefaults: linked.refineDefaults,
		cycleSeats: linked.cycleSeats
	};
	const simplifiedRules = computeSimplifiedRules(
		new SimplifyCtx({
			grammar: normalizedGrammarView,
			diagnostics: ctx?.diagnostics ?? new DiagnosticSink(),
			wordMatcher: linked.wordMatcher,
			inlineKinds,
			builder: attributeBuilder,
			slotGroupingCollector: ctx?.slotGroupingCollector
		})
	);

	if (linked.topLevelAliasBodies) {
		const aliasBodiesRaw: Record<string, Rule<'link'>> = Object.fromEntries(linked.topLevelAliasBodies);
		const aliasBodiesNormalized = applyNormalizationPasses(
			aliasBodiesRaw,
			ctx,
			preserveKinds.size > 0 ? preserveKinds : undefined
		);
		const aliasBodiesRender = flattenRules(aliasBodiesNormalized, linked.wordMatcher);
		const aliasBodiesGrammarView: NormalizedGrammar = {
			...normalizedGrammarView,
			rules: aliasBodiesRender
		};
		const aliasBodiesSimplified = computeSimplifiedRules(
			new SimplifyCtx({
				grammar: aliasBodiesGrammarView,
				diagnostics: ctx?.diagnostics ?? new DiagnosticSink(),
				wordMatcher: linked.wordMatcher,
				inlineKinds,
				builder: attributeBuilder,
				slotGroupingCollector: ctx?.slotGroupingCollector
			})
		);
		for (const [kind, rule] of Object.entries(aliasBodiesRender)) {
			const own = normalizedRules[kind];
			normalizedRules[kind] = own === undefined ? rule : withKindFacts(rule, own);
		}
		for (const [kind, rule] of Object.entries(aliasBodiesSimplified)) {
			simplifiedRules[kind] = rule;
		}
	}

	const aliasStorages = aliasEnvelopeStorages(simplifiedRules, collectGeneratedKindEntries(linked.generatedIdTables), linked.word, linked.folds, linked.displayUnions);
	const folds = foldStorages(simplifiedRules, linked.folds);
	copyFoldBodies(simplifiedRules, folds);
	copyFoldBodies(normalizedRules, folds);

	return {
		name: linked.name,
		root: linked.root,
		normalizedRules,
		rules: simplifiedRules,
		factoryInline: linked.factoryInline,
		word: linked.word,
		wordMatcher: linked.wordMatcher,
		reserved: linked.reserved,
		fixedNameLiterals: linked.fixedNameLiterals,
		reparseHosts: linked.reparseHosts,
		fileTypes: linked.fileTypes,
		provenance: linked.provenance,
		references: linked.references,
		linkedRules: linked.rules,
		externals: linked.externals,
		evaluateSynthesized: linked.evaluateSynthesized,
		extras: linked.extras,
		nodelessExtrasRun: linked.nodelessExtrasRun,
		lineEndings: linked.lineEndings,
		displayUnions: linked.displayUnions,
		folds: linked.folds,
		foldPlaces: linked.foldPlaces,
		topLevelAliasBodies: linked.topLevelAliasBodies,
		aliasStorages,
		leafTextPatterns: withAliasEnvelopeEntries(linked.leafTextPatterns, aliasStorages),
		externalRoles: linked.externalRoles,
		terminalAliasWireIds: linked.terminalAliasWireIds,
		refineForms: withAliasEnvelopeEntries(linked.refineForms, aliasStorages),
		refineDefaults: withAliasEnvelopeEntries(linked.refineDefaults, aliasStorages),
		parentAliasedKinds: linked.parentAliasedKinds,
		visibleAliasTargets: linked.visibleAliasTargets,
		displayLexemes: linked.displayLexemes,
		splicedNames: linked.splicedNames,
		cycleSeats: linked.cycleSeats,
		generatedIdTables: linked.generatedIdTables
	};
}

export function fanOutSeqChoices(rule: Rule<'link'>, _ctx?: NormalizeCtx): Rule<'link'> {
	switch (rule.type) {
		case SEQ: {
			const members = rule.members.map((m) => fanOutSeqChoices(m));
			const choiceIdx = members.findIndex(isChoice);
			if (choiceIdx < 0) return { ...rule, members };
			if (members.filter(isChoice).length > 1) {
				return { ...rule, members };
			}
			const choice = members[choiceIdx]!;
			if (!isChoice(choice)) return { ...rule, members };
			const before = members.slice(0, choiceIdx);
			const after = members.slice(choiceIdx + 1);
			if (before.length === 0 && after.length === 0) return absorbIds(choice, rule);
			const branches: Rule<'link'>[] = choice.members.map((branch) => ({ ...rule, members: [...before, branch, ...after] }));
			return { ...choice, type: CHOICE, members: branches };
		}
		case CHOICE: {
			const members = rule.members.map((m) => fanOutSeqChoices(m));
			return { ...rule, members };
		}
		case OPTIONAL:
		case REPEAT:
		case TOKEN:
		case FIELD:
			return { ...rule, content: fanOutSeqChoices(rule.content) };
		default:
			return rule;
	}
}

function isAtomForFactoring(rule: Rule<'link'>): boolean {
	switch (rule.type) {
		case SYMBOL:
		case STRING:
		case PATTERN:
		case FIELD:
		case TOKEN:
			return true;
		default:
			return false;
	}
}

function extractFactoredChoiceBody(
	members: Rule<'link'>[],
	seqs: Rule<'link'>[][],
	prefixLen: number,
	suffixLen: number
): { prefix: Rule<'link'>[]; suffix: Rule<'link'>[]; nonEmpty: Rule<'link'>[]; hasEmpty: boolean } {
	const others = seqs.slice(1);
	const prefix = seqs[0]!.slice(0, prefixLen).map((m, k) => absorbAlignedIds(m, ...others.map((s) => s[k]!)));
	const suffix =
		prefixLen < seqs[0]!.length
			? seqs[0]!.slice(seqs[0]!.length - suffixLen).map((m, k) => absorbAlignedIds(m, ...others.map((s) => s[s.length - suffixLen + k]!)))
			: [];
	let hasEmpty = false;
	const nonEmpty: Rule<'link'>[] = [];
	for (let i = 0; i < members.length; i++) {
		const s = seqs[i]!;
		const body = s.slice(prefixLen, s.length - suffixLen);
		if (body.length === 0) {
			hasEmpty = true;
			continue;
		}
		nonEmpty.push(body.length === 1 ? body[0]! : { type: SEQ, members: body });
	}
	return { prefix, suffix, nonEmpty, hasEmpty };
}

export function factorChoiceBranches(rule: Rule<'link'>, _ctx?: NormalizeCtx): Rule<'link'> {
	switch (rule.type) {
		case CHOICE: {
			const members = rule.members.map((m) => factorChoiceBranches(m));
			const unwrapped = members;
			const canFactor = unwrapped.length >= 2 && unwrapped.every((b) => b.type === SEQ || isAtomForFactoring(b)) && armsCanFactor(rule, unwrapped);
			if (!canFactor) return { ...rule, members };
			const seqs = unwrapped.map((b) => (b.type === SEQ ? (b as SeqRule<'link'>).members : [b]));
			const prefixLen = findCommonPrefix(seqs);
			const suffixLen = findCommonSuffix(seqs, prefixLen);
			if (prefixLen === 0 && suffixLen === 0) return { ...rule, members };
			const { prefix, suffix, nonEmpty, hasEmpty } = extractFactoredChoiceBody(members, seqs, prefixLen, suffixLen);
			const arms = members.filter((m): m is SeqRule<'link'> => m.type === SEQ);
			if (nonEmpty.length === 0) {
				return withAttrsFrom(rule, absorbIds(outerFromParts([prefix, suffix], sharedSeqFacts(arms)), ...arms));
			}
			const core: Rule<'link'> = nonEmpty.length === 1 ? nonEmpty[0]! : { ...rule, type: CHOICE, members: nonEmpty };
			const inner: Rule<'link'> = !hasEmpty
				? core
				: nonEmpty.length === 1
					? { ...nonPositionFactsOf(rule), type: OPTIONAL, content: core }
					: { type: OPTIONAL, content: core };
			const outerMembers: Rule<'link'>[] = [...prefix, inner, ...suffix];
			return outerMembers.length === 1
				? withAttrsFrom({ ...rule, id: undefined, absorbedIds: undefined }, outerMembers[0]!)
				: withAttrsFrom({ ...rule, id: undefined, absorbedIds: undefined }, factoredSeqOf([outerMembers, arms]));
		}
		case SEQ: {
			const members = rule.members.map((m) => factorChoiceBranches(m));
			return { ...rule, members };
		}
		case OPTIONAL:
		case REPEAT:
		case TOKEN:
		case FIELD:
			return { ...rule, content: factorChoiceBranches(rule.content) };
		default:
			return rule;
	}
}

function inlineSingleUseHidden(
	rules: Record<string, Rule<'link'>>,
	ctx?: NormalizeCtx,
	preserveKinds?: ReadonlySet<string>
): Record<string, Rule<'link'>> {
	const work: Record<string, Rule<'link'>> = { ...rules };
	iterateInliningToFixedPoint(work, ctx, preserveKinds);
	return work;
}

function iterateInliningToFixedPoint(
	work: Record<string, Rule<'link'>>,
	ctx?: NormalizeCtx,
	preserveKinds?: ReadonlySet<string>
): void {
	runToFixpoint({
		name: 'normalize.iterateInliningToFixedPoint',
		cap: 4,
		step: () => {
			const refCounts = countReferences(work);
			let changed = false;
			for (const [name, rule] of Object.entries(work)) {
				if (!isHiddenRule(name, work)) continue;
				if (isStructurallyMeaningfulHiddenRule(rule)) continue;
				if (preserveKinds?.has(name)) continue;
				const uses = refCounts.get(name) ?? 0;
				if (uses !== 1) continue;
				if (spliceHiddenRuleIntoSingleParent(work, name, rule)) {
					changed = true;
				}
			}
			return changed;
		}
	});
}

function isTerminalShape(rule: Rule<'link'>): boolean {
	switch (rule.type) {
		case SUPERTYPE:
			return false;

		case FIELD:
			return false;

		case SYMBOL:
		case 'supertype' as never:
			return false;

		case STRING:
		case PATTERN:
		case INDENT:
		case DEDENT:
		case NEWLINE:
			return false;

		case SEQ:
			return rule.members.every(isTerminalShape_allowBareTerm);
		case CHOICE:
			if (isEnumChoiceRule(rule)) return false;
			return rule.members.every(isTerminalShape_allowBareTerm);
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
			return isTerminalShape_allowBareTerm(rule.content);
		case ALIAS:
		case TOKEN:
			return isTerminalShape_allowBareTerm(rule.content);
	}
	return false;
}

function isTerminalShape_allowBareTerm(rule: Rule<'link'>): boolean {
	switch (rule.type) {
		case STRING:
		case PATTERN:
		case INDENT:
		case DEDENT:
		case NEWLINE:
			return true;
		case FIELD:
			return false;
		case SYMBOL:
			return false;
		case SUPERTYPE:
			return false;
		case SEQ:
		case CHOICE:
			return rule.members.every(isTerminalShape_allowBareTerm);
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
			return isTerminalShape_allowBareTerm(rule.content);
		case ALIAS:
		case TOKEN:
			return isTerminalShape_allowBareTerm(rule.content);
	}
	return false;
}

function isStructurallyMeaningfulHiddenRule(rule: Rule<'link'>): boolean {
	return rule.type === SUPERTYPE || isEnumChoiceRule(rule) || isTerminalShape(rule);
}

function spliceHiddenRuleIntoSingleParent(
	work: Record<string, Rule<'link'>>,
	name: string,
	rule: Rule<'link'>
): boolean {
	for (const [parentName, parentRule] of Object.entries(work)) {
		if (parentName === name) continue;
		const replaced = replaceSymbolRef(parentRule, name, rule);
		if (replaced !== parentRule) {
			work[parentName] = replaced;
			delete work[name];
			return true;
		}
	}
	return false;
}

function countReferences(rules: Record<string, Rule<'link'>>): Map<string, number> {
	const counts = new Map<string, number>();
	for (const rule of Object.values(rules)) {
		walkSymbols(rule, (name) => {
			counts.set(name, (counts.get(name) ?? 0) + 1);
		});
	}
	return counts;
}

function walkSymbols(rule: Rule<'link'>, visit: (name: string) => void): void {
	switch (rule.type) {
		case SYMBOL:
			visit(rule.name);
			return;
		case SEQ:
		case CHOICE:
			for (const m of rule.members) walkSymbols(m, visit);
			return;
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
		case TOKEN:
		case FIELD:
			walkSymbols(rule.content, visit);
			return;
		case SUPERTYPE:
			for (const subRef of rule.subtypes) visit(subRef.name);
			return;
	}
}

function replaceSymbolRef(rule: Rule<'link'>, targetName: string, targetRule: Rule<'link'>): Rule<'link'> {
	switch (rule.type) {
		case SYMBOL:
			if (rule.name === targetName && rule.inline === true) {
				const { hidden: _sourceKindHidden, ...spliced } = targetRule;
				return rebaseRuleIds(spliced as Rule<'link'>, rule.id ?? targetRule.id);
			}
			return rule;
		case SEQ: {
			let changed = false;
			const members = rule.members.map((m) => {
				const r = replaceSymbolRef(m, targetName, targetRule);
				if (r !== m) changed = true;
				return r;
			});
			return changed ? { ...rule, members } : rule;
		}
		case CHOICE: {
			let changed = false;
			const members = rule.members.map((m) => {
				const r = replaceSymbolRef(m, targetName, targetRule);
				if (r !== m) changed = true;
				return r;
			});
			return changed ? { ...rule, members } : rule;
		}
		case OPTIONAL:
		case REPEAT:
		case TOKEN:
		case FIELD: {
			const inner = replaceSymbolRef(rule.content, targetName, targetRule);
			return inner === rule.content ? rule : { ...rule, content: inner };
		}
		default:
			return rule;
	}
}

export function collapseWrappers(rule: Rule<'link'>, _ctx?: NormalizeCtx): Rule<'link'> {
	switch (rule.type) {
		case OPTIONAL: {
			const inner = collapseWrappers(rule.content);
			if (inner.type === OPTIONAL) return absorbIds(inner, rule);
			if (inner.type === REPEAT) return absorbIds(inner, rule);
			return { ...rule, content: inner };
		}
		case REPEAT: {
			const inner = collapseWrappers(rule.content);
			if (inner.type === REPEAT && !rule.separator && !inner.separator) return absorbIds(inner, rule);
			if (inner.type === OPTIONAL) return absorbIds({ ...rule, content: inner.content }, inner);
			return { ...rule, content: inner };
		}
		case SEQ: {
			const members = rule.members.map((m) => collapseWrappers(m));
			if (members.length === 1) {
				const survivor = members[0]!;
				const carried = withAttrsFrom(rule, survivor);
				const outerMult = (rule as { multiplicity?: LeafMultiplicity }).multiplicity;
				if (outerMult !== undefined) {
					const combined = combineMultiplicity(
						outerMult,
						(survivor as { multiplicity?: LeafMultiplicity }).multiplicity
					);
					if (combined !== undefined) return { ...carried, multiplicity: combined } as unknown as Rule<'link'>;
				}
				return carried;
			}
			return { ...rule, members };
		}
		case CHOICE: {
			const members = rule.members.map((m) => collapseWrappers(m));
			if (members.length === 1) return withAttrsFrom(rule, members[0]!);
			return { ...rule, members };
		}
		case FIELD:
		case TOKEN:
			return { ...rule, content: collapseWrappers(rule.content) };
		default:
			return rule;
	}
}

function outerFromParts([prefix, suffix]: readonly [Rule<'link'>[], Rule<'link'>[]], facts: ReturnType<typeof sharedSeqFacts>): Rule<'link'> {
	const members = [...prefix, ...suffix];
	if (members.length === 0) {
		throw new Error('outerFromParts: no prefix or suffix to wrap');
	}
	if (members.length === 1 && Object.keys(facts ?? {}).length === 0) return members[0]!;
	return { type: SEQ, ...facts, members };
}

export function rulesEqual(a: Rule<'link'>, b: Rule<'link'>): boolean {
	if (a.type !== b.type) return false;

	switch (a.type) {
		case STRING:
			return a.value === (b as typeof a).value;
		case PATTERN:
			return a.value === (b as typeof a).value;
		case SYMBOL:
			return a.name === (b as typeof a).name && a.aliasedTo === (b as typeof a).aliasedTo;
		case SEQ:
			return (
				a.members.length === (b as typeof a).members.length &&
				a.members.every((m, i) => rulesEqual(m, (b as typeof a).members[i]!))
			);
		case CHOICE:
			return (
				a.members.length === (b as typeof a).members.length &&
				a.members.every((m, i) => rulesEqual(m, (b as typeof a).members[i]!))
			);
		case OPTIONAL:
			return rulesEqual(a.content, (b as typeof a).content);
		case REPEAT:
			return (
				rulesEqual(a.content, (b as typeof a).content) && separatorFactsEqual(a.separator, (b as typeof a).separator)
			);
		case FIELD:
			return a.name === (b as typeof a).name && rulesEqual(a.content, (b as typeof a).content);
		case SUPERTYPE:
			return a.name === (b as typeof a).name;
		case INDENT:
		case DEDENT:
		case NEWLINE:
			return true;
		default:
			return JSON.stringify(a) === JSON.stringify(b);
	}
}

export function factorSeqChoice(branches: Rule<'link'>[]): Rule<'link'>[] {
	const seqs = branches.map((b) => (b.type === SEQ ? b.members : [b]));

	const prefixLen = findCommonPrefix(seqs);
	if (prefixLen === 0) return branches;

	const suffixLen = findCommonSuffix(seqs, prefixLen);

	return branches.map((b): Rule<'link'> => {
		if (b.type === SEQ) {
			const members = b.members.slice(prefixLen, b.members.length - suffixLen);
			return members.length === 1 ? members[0]! : { type: SEQ, members };
		}
		return b;
	});
}

function findCommonPrefix(seqs: Rule<'link'>[][]): number {
	if (seqs.length === 0) return 0;
	const first = seqs[0]!;
	let len = 0;
	for (let i = 0; i < first.length; i++) {
		if (seqs.every((s) => i < s.length && rulesEqual(s[i]!, first[i]!))) {
			len++;
		} else break;
	}
	return len;
}

function findCommonSuffix(seqs: Rule<'link'>[][], prefixLen: number): number {
	if (seqs.length === 0) return 0;
	const first = seqs[0]!;
	let len = 0;
	for (let i = 0; i < first.length - prefixLen; i++) {
		const fi = first.length - 1 - i;
		if (
			seqs.every((s) => {
				const si = s.length - 1 - i;
				return si >= prefixLen && rulesEqual(s[si]!, first[fi]!);
			})
		) {
			len++;
		} else break;
	}
	return len;
}

export { tokenToName } from './link.ts';
