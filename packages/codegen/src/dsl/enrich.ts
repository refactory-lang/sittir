import { inOnlyReachableArm, needsSentinel, sentinelNamesOf, zeroWidthNamesOf } from './primitives/role.ts';
import { layerRecordOf } from './layer-record.ts';
import type { ExternalRole } from '../types/ir.ts';
import {
	withContent,
	pluralizeFieldName,
	peelTransparentElementWrappers,
	collapseSingletonMintOrdinals,
	visibleGroupSynthName,
	elementSupertypeOrigin,
	listKindElementPlural,
	coveredByAuthoredGroup,
	hiddenSubsequenceName
} from './automatic-groups.ts';
import { withOwnAnnotations, withAnnotations, withHoistedAnnotation } from './annotations.ts';
import { EnrichCtx, enrichSymbolSource, isMintOrigin, recordMintOwner, withLiftCopies, type EnrichRuleOrigin, type LiftCopy } from './enrich-ctx.ts';
import { ENRICH_SHAPES_KEY } from './enrich-shapes.ts';
import { keywordRuleName } from './wire/keyword-names.ts';
import type { Rule, AnyRule } from '@semmetree/model/rule';
import {
	distributeInlineAliasChoices,
	unaliasWordDisplays,
	wordDisplaysOf,
	liftAliasedHiddenRuleBodies,
	mintInlineLiteralAliasStorage,
	mintInlineTextTokens,
	unaliasOverloadedDisplays,
	type DisplayFamilies
} from './rule-transforms.ts';
import { isLexedBoundary, RuleWalker, SyntacticRuleWalker } from './rule-walker.ts';
import {
	isSeqType,
	isStringType,
	isSymbolType,
	isFieldType,
	isOptionalType,
	isChoiceType,
	isRepeatType,
	isPrecWrapper,
	typeEq
} from '../types/runtime-shapes.ts';
import type { PrecWrapperLike } from '../types/runtime-shapes.ts';
import type { RuntimeRule } from '@semmetree/model/runtime-shapes';
import {
	ALIAS,
	CHOICE,
	DEDENT,
	EOF,
	FIELD,
	IMMEDIATE_TOKEN,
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
import { assertNever } from '../polymorph-variant.ts';
import { armTopologies, degenerateArmFieldName, dslArmStage, isTopologyMixed, partitionChoiceArms } from './choice-arm-partition.ts';

import {
	isArmChoice,
	isBlank,
	separatorOf,
	matchesEmpty,
	isInlineSafe,
	isMultiSlotRepeatElement,
	isSupertypeLike,
	isPermutationChoice,
	isEnumChoiceRule,
	exclusiveFieldChoiceBranches,
	normalizeMember,
	optionalSeqBodyOf,
	listSeparatorOfOptionalSeq,
	optionalStringLiteral,
	mapListElements,
	flattenedListBody,
	separatedListBodyInfo,
	choicesAreListPositions,
	separatedListElementName,
	armLeadingSymbolName,
	armStartsWithSymbol,
	armsDifferOnlyByLiteralChoice,
	selfReferentialFoldOf,
	type SeparatedListBodyInfo,
	isEnrichedField,
	throughEnrichedField,
	throughPrec,
	type SymbolSource,
	ruleKey,
	optionalContentOf,
	withOptionalContent,
	ruleListEntryOf,
	ruleListParts,
	type RuleListEntry,
	peelPrecs,
	unwrapPrec,
	mintAddsNodeLevel,
	isEmptyChoice,
	normalizeEnumMembers
} from './rule-patterns.ts';
import { baseRulesOf } from './shared.ts';
import { enrichWhitespace, type EnrichedWhitespace } from './whitespace.ts';
import { LAYOUT_SUPERTYPE } from './primitives/spacing.ts';
import { compileWordMatcher, matchesWordShape } from '../util/word-matcher.ts';
import { canonicalRuleText, distributeLeafEnum, distributeTokenForms, factorSharedOptional, splitsIntoForms, type AuthoredSitePaths, type SitePaths } from './transform/token-forms.ts';
import { ENRICH_AUTOMATIC_VARIANTS_KEY, isSupertypeOwner, seedAutomaticVariants, stampAutomaticVariants, type AutomaticVariants, type CopyBase } from './automatic-variants.ts';
import { predictedSymbolSourceOf } from './symbol-table.ts';
import { armNameOf, undisplayedKindAddress } from './arm-names.ts';

export interface GrammarResult {
	grammar: {
		name: string;
		rules: Record<string, Rule>;
		[other: string]: unknown;
	};
}

export declare const ENRICHED_SHAPE: unique symbol;

export interface WithEnrichedShape<E> {
	readonly [ENRICHED_SHAPE]: E;
}

export type EnrichedGrammar<B> = B extends WithEnrichedShape<infer E> ? E : B;

export interface AuthoredFieldSite {
	readonly path: readonly number[];
	readonly name: string;
}

export interface EnrichAuthoredConfig {
	readonly externalRoles?: ReadonlyMap<string, ExternalRole>;
	readonly groupBodies?: readonly RuntimeRule[];
	readonly extras?: (...args: never[]) => unknown;
	readonly fieldSites?: ReadonlyMap<string, readonly AuthoredFieldSite[]>;
	readonly variantSites?: ReadonlyMap<string, SitePaths>;
	readonly displayFamilies?: DisplayFamilies;
}

export function enrich<B = GrammarResult>(baseInput: B, authored: EnrichAuthoredConfig = {}): EnrichedGrammar<B> {
	const base = baseInput as unknown as GrammarResult;
	if (!base || typeof base !== 'object') {
		throw new Error('enrich(): expected a grammar object, got ' + typeof base);
	}
	const hasWrapper = 'grammar' in base;
	const baseRules = baseRulesOf<Rule>(base);
	if (!baseRules) return base as unknown as EnrichedGrammar<B>;
	const grammarMeta = (hasWrapper ? base.grammar : base) as
		| { word?: string | null | ((dollar: unknown) => unknown) }
		| undefined;
	const wordName = extractWordName(grammarMeta?.word);
	const externals = extractGrammarRuleList(base, hasWrapper, 'externals');
	const unhoistableNames = new Set([...ruleListParts(externals).names, ...(wordName === null ? [] : [wordName])]);
	const textTokenSymbol = nativeRuleFn<(name: string) => Rule>('sym');
	const factoredOwners = new Set<string>();
	const wordDisplays = wordDisplaysOf(baseRules, { word: wordName ?? undefined });
	const unaliasedBaseRules: Record<string, Rule> = Object.fromEntries(Object.entries(baseRules).map(([ruleName, rule]) => [ruleName, unaliasWordDisplays(rule, { word: wordName ?? undefined, displays: wordDisplays })]));
	const formTokens = mintInlineTextTokens(unaliasedBaseRules, {
		symbol: textTokenSymbol,
		unhoistable: unhoistableNames,
		selects: (site, owner) => {
			const body = factorSharedOptional(site as unknown as RuntimeRule);
			if (!splitsIntoForms(body)) return undefined;
			if (body !== (site as unknown as RuntimeRule)) factoredOwners.add(owner);
			return body as unknown as Rule;
		},
		sameForms: (name, first, other) =>
			authored.fieldSites?.has(name) !== true &&
			authored.variantSites?.has(name) !== true &&
			[first, other].every((body) => new RuleWalker<Rule>().find(body, isEmptyChoice) === undefined) &&
			canonicalRuleText(distributeTokenForms(first as unknown as RuntimeRule, name)) === canonicalRuleText(distributeTokenForms(other as unknown as RuntimeRule, name))
	});
	const rulesBag: Record<string, Rule> = { ...formTokens.rules };
	const supertypeNames = extractGrammarSymbolNames(base, hasWrapper, 'supertypes');
	const inlineNames = extractGrammarSymbolNames(base, hasWrapper, 'inline');
	const authoredExtras = authoredExtrasOf(base, hasWrapper, authored.extras);
	const externalRoles = authored.externalRoles ?? layerRecordOf(baseInput)?.records.externalRoles;
	const ctx = EnrichCtx.create({
		rulesBag,
		supertypeNames,
		externals,
		sentinels: sentinelNamesOf(externalRoles),
		zeroWidth: zeroWidthNamesOf(externalRoles),
		inline: inlineNames,
		extras: ruleListEntries(authoredExtras ?? grammarListOf(base, hasWrapper, 'extras'), 'extras'),
		word: wordName,
		wordMatcher: compileWordMatcher(wordName, rulesBag),
		authoredGroupBodies: authored.groupBodies ?? [],
		priorOrigins: getEnrichRuleOrigins(baseInput)
	});
	const { kwRules, clauseGroupRules, ruleOrigins } = ctx;
	for (const owner of factoredOwners) ctx.shapes.record('shared-optional-choice', owner);
	const priorLayout = ctx.priorOrigins.get(LAYOUT_SUPERTYPE)?.kind === 'whitespace' ? rulesBag[LAYOUT_SUPERTYPE] : undefined;
	if (priorLayout !== undefined) delete rulesBag[LAYOUT_SUPERTYPE];
	const enrichedRules: Record<string, Rule> = { ...rulesBag };
	const literalAliasStorage = mintInlineLiteralAliasStorage(enrichedRules);
	Object.assign(enrichedRules, literalAliasStorage.rules);
	for (const name of literalAliasStorage.storageNames) ruleOrigins.set(name, { kind: 'literal-alias-storage' });
	Object.assign(enrichedRules, liftAliasedHiddenRuleBodies(enrichedRules));
	for (const name of Object.keys(enrichedRules)) {
		const rule = enrichedRules[name];
		if (!rule) continue;
		enrichedRules[name] = ctx.shapes.noted(
			'alias-over-choice',
			name,
			rule,
			distributeInlineAliasChoices(rule, {
				inlineBodyOf: (target) => (inlineNames.has(target) ? (enrichedRules[target] ?? rulesBag[target]) : undefined)
			})
		);
	}
	for (const name of Object.keys(enrichedRules)) {
		const rule = enrichedRules[name];
		if (!rule) continue;
		const leafEnumed = distributeLeafEnum(rule as unknown as RuntimeRule);
		const factored = factorSharedOptional(leafEnumed) as unknown as Rule;
		if (leafEnumed !== (rule as unknown as RuntimeRule)) ctx.shapes.record('leaf-enum-token', name);
		if (factored !== rule) {
			if (factored !== (leafEnumed as unknown as Rule)) ctx.shapes.record('shared-optional-choice', name);
			enrichedRules[name] = factored;
		}
	}
	const tokenFormParents: string[] = [];
	const fieldPaths = new Map([...(authored.fieldSites ?? [])].map(([name, own]) => [name, own.map((site) => site.path)]));
	const fielded = tokenFormSites(enrichedRules, fieldPaths);
	const variants = tokenFormSites(enrichedRules, authored.variantSites ?? new Map());
	for (const name of Object.keys(enrichedRules)) {
		const rule = enrichedRules[name];
		if (!rule) continue;
		const counter: ClauseHoistCounter = { opt: 0, grp: 0, arm: 0, supertypeNames };
		const sites = { fielded: fielded.get(name) ?? [], variants: variants.get(name) ?? [] };
		const hoisted = hoistTokenForms(name, rule, ctx, counter, unhoistableNames, tokenFormParents, sites);
		if (hoisted !== rule) enrichedRules[name] = hoisted;
	}
	const formCtx = ctx.withSupertypes(tokenFormParents);
	for (const name of Object.keys(enrichedRules)) {
		const rule = enrichedRules[name];
		if (!rule) continue;
		enrichedRules[name] = flattenedListBody(applyFieldWrapPasses(name, rule, formCtx), ctx.sourceSymbols);
	}
	const enrichedSymbols = enrichSymbolSource(formCtx, { ...enrichedRules, ...ctx.kwRules, ...ctx.clauseGroupRules });
	const unaliased = unaliasOverloadedDisplays(enrichedRules, { symbols: enrichedSymbols, families: authored.displayFamilies ?? new Map() });
	for (const [name, rule] of Object.entries(unaliased)) enrichedRules[name] = applyFieldWrapPasses(name, rule, formCtx);
	for (const name of Object.keys(enrichedRules)) {
		const rule = enrichedRules[name];
		if (!rule) continue;
		enrichedRules[name] = distributeExclusiveFieldChoices(rule, enrichedRules);
	}
	const hoistCtx = formCtx.withHoist({
		separatedListNameCounts: collectSeparatedListNameProposals(enrichedRules, ctx.sourceSymbols),
		hiddenListPromotionNames: new Map(),
		ownerPrefixedListSlots: new Map()
	});
	const heldBeforeHoist = rulesHeldByFields(enrichedRules, ctx.sourceSymbols);
	for (const name of Object.keys(enrichedRules)) {
		const rule = enrichedRules[name];
		if (!rule) continue;
		enrichedRules[name] = applyClauseHoist(name, rule, heldBeforeHoist.has(name) ? hoistCtx.insideField() : hoistCtx, {
			opt: 0,
			grp: 0,
			arm: 0,
			supertypeNames: formCtx.supertypeNames,
			elementChoices: elementChoiceSlots(rule, authored.fieldSites?.get(name) ?? [], ruleOrigins),
			oneFieldArms: oneFieldArmsOf(rule, authored.fieldSites?.get(name) ?? [])
		});
	}
	for (const owners of [enrichedRules, clauseGroupRules]) {
		for (const name of Object.keys(owners)) {
			const rule = owners[name];
			if (!rule) continue;
			owners[name] = fieldOwnerPrefixedLists(name, rule, hoistCtx.hoist?.ownerPrefixedListSlots ?? new Map(), authored.fieldSites?.get(name) ?? []);
		}
	}
	for (const groupName of Object.keys(clauseGroupRules)) {
		const groupBody = clauseGroupRules[groupName];
		if (groupBody && !tokenFormParents.includes(groupName) && ruleOrigins.get(groupName)?.kind !== 'element-supertype') {
			clauseGroupRules[groupName] = withHoistedAnnotation(groupBody);
		}
	}
	for (const groupName of Object.keys(clauseGroupRules)) {
		const groupBody = clauseGroupRules[groupName];
		if (groupBody) clauseGroupRules[groupName] = applyFieldWrapPasses(groupName, groupBody, hoistCtx);
	}
	const mergedRules = { ...enrichedRules, ...kwRules, ...clauseGroupRules };
	collapseSingletonMintOrdinals(mergedRules, clauseGroupRules, ruleOrigins);
	for (const parent of tokenFormParents) annotateTokenFormArms(parent, mergedRules, isSupertypeOwner(parent, mergedRules, formCtx.supertypeNames, inlineNames));
	for (const name of Object.keys(mergedRules)) {
		const rule = mergedRules[name];
		if (rule) mergedRules[name] = applyNodeChoiceFieldWrap(name, rule, mergedRules, formCtx);
	}
	for (const [name, holders] of rulesHeldByFields(mergedRules, ctx.sourceSymbols)) mergedRules[name] = withoutOtherLabels(mergedRules[name]!, holders);
	synthesizeFieldEnumRules(mergedRules, ruleOrigins);
	const elementSupertypes = [...ruleOrigins].flatMap(([name, origin]) =>
		origin.kind === 'element-supertype' && name in mergedRules ? [name] : []
	);
	const automaticVariants = stampAutomaticVariants(
		mergedRules,
		new Set([...formCtx.supertypeNames, ...elementSupertypes]),
		inlineNames,
		new Set(elementSupertypes),
		ctx.sourceSymbols,
		ctx.sentinels,
		seedAutomaticVariants(baseInput)
	);
	const textTokens = mintInlineTextTokens(mergedRules, {
		symbol: textTokenSymbol,
		namingRules: formTokens.rules
	});
	for (const name of Object.keys(mergedRules)) delete mergedRules[name];
	Object.assign(mergedRules, textTokens.rules);
	for (const name of textTokens.mintedNames) ruleOrigins.set(name, { kind: 'text', owners: textTokens.owners[name]! });
	const priorWhitespaceExternals = new Set(getEnrichWhitespace(baseInput).addedExternals);
	const upstreamExternals = ctx.externals.filter((entry) => !ruleListParts([entry]).names.some((name) => priorWhitespaceExternals.has(name)));
	const whitespace = enrichWhitespace(upstreamExternals, ctx.extras, mergedRules);
	for (const { name } of whitespace.collisions) delete mergedRules[name];
	mergedRules[LAYOUT_SUPERTYPE] = priorLayout ?? whitespace.rule;
	ruleOrigins.set(LAYOUT_SUPERTYPE, { kind: 'whitespace' });
	const result: unknown = hasWrapper
		? { ...base, grammar: { ...base.grammar, rules: mergedRules } }
		: { ...(base as unknown as object), rules: mergedRules };
	const resultGrammar = (hasWrapper ? (result as { grammar: Record<string, unknown> }).grammar : result) as Record<string, unknown>;
	appendGrammarNames(resultGrammar, 'supertypes', [...tokenFormParents, LAYOUT_SUPERTYPE, ...elementSupertypes], (name) => name);
	appendGrammarNames(resultGrammar, 'externals', whitespace.addedExternals, (name) => ({ type: SYMBOL, name }));
	if (authoredExtras !== undefined) resultGrammar.extras = [...authoredExtras];
	replaceExtras(resultGrammar, tokenFormArms(mergedRules, tokenFormParents));
	Object.defineProperty(result, ENRICH_WHITESPACE_KEY, {
		value: { bodies: whitespace.bodies, collisions: whitespace.collisions, addedExternals: whitespace.addedExternals },
		enumerable: false,
		writable: false,
		configurable: true
	});
	Object.defineProperty(result, ENRICH_RULE_ORIGINS_KEY, {
		value: ruleOrigins,
		enumerable: false,
		writable: false,
		configurable: true
	});
	Object.defineProperty(result, ENRICH_AUTOMATIC_VARIANTS_KEY, {
		value: automaticVariants,
		enumerable: false,
		writable: false,
		configurable: true
	});
	Object.defineProperty(result, ENRICH_SHAPES_KEY, {
		value: ctx.shapes.shapes,
		enumerable: false,
		writable: false,
		configurable: true
	});
	Object.defineProperty(result, ENRICH_WORD_MATCHER_KEY, {
		value: ctx.wordMatcher,
		enumerable: false,
		writable: false,
		configurable: true
	});
	return result as unknown as EnrichedGrammar<B>;
}

export function stampWiredVariants(wired: unknown, base: unknown, automatic: AutomaticVariants, elementChoices: ReadonlySet<string>, sentinels: ReadonlySet<string>, baseOf: CopyBase): void {
	const rules = baseRulesOf<Rule>(wired);
	if (!rules) return;
	const baseRules = baseRulesOf<Rule>(base) ?? {};
	const hasWrapper = 'grammar' in (wired as object);
	const grammar = (hasWrapper ? (wired as { grammar: Record<string, unknown> }).grammar : wired) as Record<string, unknown>;
	const supertypeNames = extractGrammarSymbolNames(wired, hasWrapper, 'supertypes');
	const inlineNames = extractGrammarSymbolNames(wired, hasWrapper, 'inline');
	const symbols = predictedSymbolSourceOf({
		rules,
		externals: extractGrammarRuleList(wired, hasWrapper, 'externals'),
		extras: extractGrammarRuleList(wired, hasWrapper, 'extras'),
		supertypes: [...supertypeNames],
		inline: [...inlineNames],
		word: extractWordName(grammar.word)
	});
	const changed = new Set(Object.keys(rules).filter((name) => name !== LAYOUT_SUPERTYPE && JSON.stringify(rules[name]) !== JSON.stringify(baseRules[name])));
	stampAutomaticVariants(rules, supertypeNames, inlineNames, elementChoices, symbols, sentinels, automatic, changed, baseOf);
}

export const ENRICH_RULE_ORIGINS_KEY = '__enrichedRuleOrigins__' as const;

export const ENRICH_WORD_MATCHER_KEY = '__enrichedWordMatcher__' as const;

export function getEnrichWordMatcher(grammar: unknown): RegExp | undefined {
	if (!grammar || typeof grammar !== 'object') return undefined;
	return (grammar as Record<string, unknown>)[ENRICH_WORD_MATCHER_KEY] as RegExp | undefined;
}

export function getEnrichRuleOrigins(grammar: unknown): ReadonlyMap<string, EnrichRuleOrigin> {
	if (!grammar || typeof grammar !== 'object') return new Map();
	const origins = (grammar as Record<string, unknown>)[ENRICH_RULE_ORIGINS_KEY];
	if (origins instanceof Map) return origins as ReadonlyMap<string, EnrichRuleOrigin>;
	return new Map();
}

function enrichRuleNamesOf(grammar: unknown, keep: (origin: EnrichRuleOrigin) => boolean): ReadonlySet<string> {
	return new Set([...getEnrichRuleOrigins(grammar)].filter(([, origin]) => keep(origin)).map(([name]) => name));
}

export function getEnrichTextTokens(grammar: unknown): ReadonlyMap<string, readonly string[]> {
	return new Map(
		[...getEnrichRuleOrigins(grammar)].flatMap(([name, origin]) =>
			origin.kind === 'text' ? [[name, origin.owners] as const] : []
		)
	);
}

export function getEnrichMints(grammar: unknown): ReadonlySet<string> {
	return enrichRuleNamesOf(grammar, isMintOrigin);
}

export const ENRICH_WHITESPACE_KEY = '__enrichedWhitespace__' as const;

const ENRICH_SIDECAR_KEYS = [ENRICH_WHITESPACE_KEY, ENRICH_RULE_ORIGINS_KEY, ENRICH_AUTOMATIC_VARIANTS_KEY] as const;

export function withEnrichSidecarsOf<G extends object>(grammar: G, enriched: unknown, copies: ReadonlyMap<string, LiftCopy> = new Map()): G {
	const out = { ...grammar };
	for (const key of ENRICH_SIDECAR_KEYS) {
		const value = key === ENRICH_RULE_ORIGINS_KEY && copies.size > 0 ? withLiftCopies(getEnrichRuleOrigins(enriched), copies) : (enriched as Record<string, unknown>)[key];
		Object.defineProperty(out, key, { value, enumerable: false, writable: false, configurable: true });
	}
	return out;
}

export type EnrichWhitespaceSidecar = Pick<EnrichedWhitespace, 'bodies' | 'collisions' | 'addedExternals'>;

export function getEnrichWhitespace(grammar: unknown): EnrichWhitespaceSidecar {
	return (
		((grammar as Record<string, unknown> | null)?.[ENRICH_WHITESPACE_KEY] as EnrichWhitespaceSidecar | undefined) ?? {
			bodies: {},
			collisions: [],
			addedExternals: []
		}
	);
}

export function getEnrichHiddenSubsequences(grammar: unknown): ReadonlySet<string> {
	return enrichRuleNamesOf(grammar, (origin) => origin.kind === 'hidden-subsequence');
}

export function getEnrichElementSupertypes(grammar: unknown): ReadonlyMap<string, string> {
	return new Map(
		[...getEnrichRuleOrigins(grammar)].flatMap(([name, origin]) =>
			origin.kind === 'element-supertype' ? [[name, origin.slot] as const] : []
		)
	);
}

export function getEnrichFieldBackings(grammar: unknown): ReadonlySet<string> {
	return enrichRuleNamesOf(grammar, (origin) => origin.kind === 'keyword' || origin.kind === 'field-enum');
}

export function getEnrichVisibleSubsequenceSources(grammar: unknown): ReadonlySet<string> {
	return enrichRuleNamesOf(grammar, (origin) => origin.kind === 'visible-subsequence' || origin.kind === 'promoted-group');
}

function rulesHeldByFields(rules: Readonly<Record<string, Rule>>, symbols: SymbolSource): ReadonlyMap<string, ReadonlySet<string>> {
	const nodelessUnder = (node: Rule, reached: Map<string, Rule>): Map<string, Rule> => {
		if (isSymbolType(node.type)) {
			const { name } = node as unknown as { name: string };
			const body = rules[name];
			if (body === undefined || reached.has(name) || !(symbols.isHidden(name) || symbols.isInlined(name))) return reached;
			return nodelessUnder(body, reached.set(name, body));
		}
		return unaliasedWalker.childrenOf(node).reduce((into, child) => nodelessUnder(child, into), reached);
	};
	const hasAuthoredField = (node: Rule): boolean => syntacticWalker.find(node, (each) => isFieldType(each.type) && !isEnrichedField(each)) !== undefined;
	const holders = new Map<string, Set<string>>();
	for (const rule of Object.values(rules)) {
		unaliasedWalker.fold(rule, holders, (held, node) => {
			if (!isFieldType(node.type)) return held;
			const under = nodelessUnder(node, new Map());
			if (isEnrichedField(node) && [node, ...under.values()].some(hasAuthoredField)) return held;
			const { name: label } = node as unknown as { name: string };
			for (const name of under.keys()) held.set(name, (held.get(name) ?? new Set()).add(label));
			return held;
		});
	}
	return holders;
}

function withoutOtherLabels(rule: Rule, holders: ReadonlySet<string>): Rule {
	const unlabelled = (node: Rule): Rule => {
		if (!isEnrichedField(node)) return node;
		const { name: label, content } = node as unknown as { name: string; content: Rule & { name?: string } };
		const isKeyword = isSymbolType(content.type) && content.name === keywordRuleName(label);
		return isKeyword || [...holders].every((holder) => holder === label) ? node : content;
	};
	return unlabelled(syntacticWalker.map(rule, unlabelled));
}

function applyFieldWrapPasses(ruleName: string, rule: Rule, ctx: EnrichCtx): Rule {
	const wrappedArm = inOnlyReachableArm(rule, ctx.sentinels, (arm) => applyFieldWrapPasses(ruleName, arm, ctx));
	if (wrappedArm !== undefined) return wrappedArm;
	const MAX_ITERATIONS = 8;
	let r = rule;
	let converged = false;
	for (let i = 0; i < MAX_ITERATIONS; i++) {
		const before = r;
		r = applySymbolToField(ruleName, r, ctx);
		r = applyChoiceArmFieldWrap(ruleName, r, ctx);
		r = applyRepeatUnionFieldPromotion(ruleName, r, ctx);
		r = applyElidedListField(ruleName, r, ctx);
		r = applyOptionalKeyword(ruleName, r, ctx);
		if (r === before) {
			converged = true;
			break;
		}
	}
	if (!converged && !process.env.SMTREE_QUIET) {
		process.stderr.write(`enrich: fixed-point did not converge for '${ruleName}' after ${MAX_ITERATIONS} iterations\n`);
	}
	return r;
}

function hoistTokenForms(
	parentKind: string,
	rule: Rule,
	ctx: EnrichCtx,
	counter: ClauseHoistCounter,
	unhoistableNames: ReadonlySet<string>,
	parents: string[],
	sites: AuthoredSitePaths
): Rule {
	if (unhoistableNames.has(parentKind)) return rule;
	const distributed = distributeTokenForms(rule as unknown as RuntimeRule, parentKind, sites) as unknown as Rule;
	if (distributed === rule) return rule;
	parents.push(parentKind);
	const { precs: precStack, core } = peelPrecs(distributed);
	const arms = (core as unknown as { members: Rule[] }).members;
	const members = arms.map((arm, i) => {
		const minted = visibleGroupSynthName(
			withAnnotations(arm, { tokenForm: true }),
			parentKind,
			ctx,
			counter,
			undefined,
			undefined,
			'arm'
		);
		if (minted === null) throw new Error(`token forms: '${parentKind}' could not mint form ${i}`);
		const armBody = ctx.clauseGroupRules[minted]!;
		const armSitePaths = { fielded: armSites(sites.fielded, i), variants: armSites(sites.variants, i) };
		const nested = hoistTokenForms(minted, armBody, ctx, { ...counter, opt: 0, grp: 0, arm: 0 }, unhoistableNames, parents, armSitePaths);
		if (nested !== armBody) ctx.clauseGroupRules[minted] = withAnnotations(nested, { tokenForm: true });
		return makeGroupLiftSymbol(arm, minted);
	});
	let out = { ...core, members } as unknown as Rule;
	for (let i = precStack.length - 1; i >= 0; i--) out = { ...precStack[i]!, content: out } as unknown as Rule;
	return out;
}

function armSites(sites: SitePaths, arm: number): SitePaths {
	return sites.flatMap((site) => (site[0] === arm ? [site.slice(1)] : []));
}

function tokenFormSites(rules: Record<string, Rule>, authored: ReadonlyMap<string, SitePaths>): ReadonlyMap<string, SitePaths> {
	const sites = new Map<string, SitePaths>(authored);
	const queue = [...sites.keys()];
	for (let parent = queue.shift(); parent !== undefined; parent = queue.shift()) {
		const rule = rules[parent];
		if (rule === undefined) continue;
		const parentSites = sites.get(parent) ?? [];
		throughPrec(rule, (core) => {
			if (!isChoiceType(core.type) || !('members' in core)) return core;
			core.members.forEach((member, i) => {
				const { name, annotations } = member as { name?: string; annotations?: { variantOf?: string } };
				if (name === undefined || annotations?.variantOf !== parent || sites.has(name)) return;
				if ((rules[name] as { annotations?: { tokenForm?: boolean } } | undefined)?.annotations?.tokenForm !== true) return;
				sites.set(name, armSites(parentSites, i));
				queue.push(name);
			});
			return core;
		});
	}
	return sites;
}

function tokenFormArms(rules: Record<string, Rule>, parents: readonly string[]): ReadonlyMap<string, readonly string[]> {
	const arms = new Map<string, readonly string[]>();
	for (const parent of parents) {
		const core = unwrapPrec(rules[parent]);
		const members = (core as unknown as { members?: readonly { name?: string }[] } | undefined)?.members ?? [];
		arms.set(parent, members.flatMap((m) => (m.name === undefined ? [] : [m.name])));
	}
	return arms;
}

function replaceExtras(result: Record<string, unknown>, replacements: ReadonlyMap<string, readonly string[]>): void {
	if (replacements.size === 0) return;
	const current = result.extras;
	const replaced = (entries: readonly unknown[], dollar: Record<string, unknown> | undefined): unknown[] =>
		entries.flatMap((entry) => {
			const isSymbol = (entry as { type?: string } | undefined)?.type === 'SYMBOL';
			const named = typeof entry === 'string' ? entry : isSymbol ? (entry as { name: string }).name : undefined;
			const arms = named === undefined ? undefined : replacements.get(named);
			if (arms === undefined) return [entry];
			return arms.map((arm) =>
				typeof entry === 'string' ? arm : dollar === undefined ? { type: 'SYMBOL', name: arm } : dollar[arm]
			);
		});
	if (typeof current === 'function') {
		const fn = current as (dollar: Record<string, unknown>, previous?: unknown) => unknown[];
		result.extras = (dollar: Record<string, unknown>, previous?: unknown) => replaced(fn(dollar, previous), dollar);
		return;
	}
	if (Array.isArray(current)) result.extras = replaced(current, undefined);
}

function annotateTokenFormArms(parent: string, rules: Record<string, Rule>, parentIsSupertype: boolean): void {
	const rule = rules[parent];
	if (rule === undefined) return;
	rules[parent] = throughPrec(rule, (core) => {
		if (!('members' in core)) return core;
		const members: readonly Rule[] = core.members;
		const preferred = defaultTokenFormArm(members, rules);
		const annotated = members.map((member, i) => {
			const variant = armNameOf(parent, undisplayedKindAddress((member as { name?: string }).name ?? ''), parentIsSupertype);
			return withAnnotations(member, { variant, variantOf: parent, ...(i === preferred ? { default: true } : {}) });
		});
		return { ...core, members: annotated };
	});
}

function defaultTokenFormArm(members: readonly Rule[], rules: Record<string, Rule>): number {
	interface Measure {
		leaves: number;
		patterns: number;
		enums: number;
	}
	const measure = (rule: RuntimeRule | undefined): Measure => {
		if (rule === undefined) return { leaves: 0, patterns: 0, enums: 0 };
		const t = (rule as { type?: string }).type ?? '';
		if (t === 'PATTERN') return { leaves: 1, patterns: 1, enums: 0 };
		if (t === 'STRING') return { leaves: 1, patterns: 0, enums: 0 };
		const optional = optionalContentOf(rule);
		if (optional !== undefined) return measure(optional);
		const kids = (rule as unknown as { members?: RuntimeRule[] }).members ?? [(rule as unknown as { content?: RuntimeRule }).content];
		const own = t === 'CHOICE' && kids.every((kid) => (kid as { type?: string } | undefined)?.type === 'STRING') ? 1 : 0;
		return kids.reduce<Measure>(
			(acc, kid) => {
				const m = measure(kid);
				return { leaves: acc.leaves + m.leaves, patterns: acc.patterns + m.patterns, enums: acc.enums + m.enums };
			},
			{ leaves: 0, patterns: 0, enums: own }
		);
	};
	let best = -1;
	let bestScore: [number, number] = [Infinity, Infinity];
	members.forEach((member, i) => {
		const m = measure(rules[(member as { name?: string }).name ?? ''] as unknown as RuntimeRule);
		if (m.patterns === 0) return;
		if (m.enums < bestScore[0] || (m.enums === bestScore[0] && m.leaves < bestScore[1])) {
			best = i;
			bestScore = [m.enums, m.leaves];
		}
	});
	return best < 0 ? 0 : best;
}

function appendGrammarNames(
	result: Record<string, unknown>,
	key: 'supertypes' | 'externals',
	names: readonly string[],
	entryOf: (name: string) => unknown
): void {
	if (names.length === 0) return;
	const current = result[key];
	if (typeof current === 'function') {
		const fn = current as (dollar: Record<string, unknown>, previous?: unknown) => unknown[];
		result[key] = (dollar: Record<string, unknown>, previous?: unknown) => {
			const base = fn(dollar, previous);
			const listed = harvestSupertypeNames(base);
			return [...base, ...names.filter((n) => !listed.has(n)).map((n) => dollar[n])];
		};
		return;
	}
	const base = Array.isArray(current) ? current : [];
	const listed = harvestSupertypeNames(base);
	result[key] = [...base, ...names.filter((n) => !listed.has(n)).map(entryOf)];
}

function grammarListOf(
	base: unknown,
	hasWrapper: boolean,
	key: 'supertypes' | 'externals' | 'inline' | 'extras'
): readonly unknown[] {
	const root = hasWrapper ? (base as { grammar?: Record<string, unknown> }).grammar : (base as Record<string, unknown>);
	const list = root?.[key];
	if (Array.isArray(list)) return list;
	if (typeof list !== 'function') return [];
	const result = (list as (proxy: unknown) => unknown)(symbolDollar());
	return Array.isArray(result) ? result : [];
}

function symbolDollar(): unknown {
	return new Proxy(
		{},
		{
			get(_t, prop) {
				return typeof prop === 'string' ? { type: 'SYMBOL', name: prop } : undefined;
			}
		}
	);
}

function authoredExtrasOf(base: unknown, hasWrapper: boolean, authored: EnrichAuthoredConfig['extras']): readonly unknown[] | undefined {
	if (authored === undefined) return undefined;
	const result = (authored as (dollar: unknown, previous: readonly unknown[]) => unknown)(symbolDollar(), grammarListOf(base, hasWrapper, 'extras'));
	return Array.isArray(result) ? result : [];
}

function extractGrammarSymbolNames(base: unknown, hasWrapper: boolean, key: 'supertypes' | 'inline'): ReadonlySet<string> {
	return harvestSupertypeNames(grammarListOf(base, hasWrapper, key));
}

function extractGrammarRuleList(base: unknown, hasWrapper: boolean, key: 'externals' | 'extras'): RuleListEntry[] {
	return ruleListEntries(grammarListOf(base, hasWrapper, key), key);
}

function ruleListEntries(values: readonly unknown[], key: 'externals' | 'extras'): RuleListEntry[] {
	return values.map((value) => {
		const entry = ruleListEntryOf(value);
		if (entry === undefined) throw new Error(`enrich: an entry of ${key} is not a SYMBOL, STRING or PATTERN rule`);
		return entry;
	});
}

function isAnonymousLiteralShapedRule(name: string, rulesBag: Record<string, Rule>, seen: Set<string>): boolean {
	if (seen.has(name)) return false;
	seen.add(name);
	const rule = rulesBag[name];
	if (!rule) return true;
	return isAnonymousLiteralShapedContent(rule, rulesBag, seen);
}

function isAnonymousLiteralShapedContent(rule: Rule, rulesBag: Record<string, Rule>, seen: Set<string>): boolean {
	if (isStringType(rule.type) || rule.type === 'PATTERN') return true;
	if (isChoiceType(rule.type)) {
		const members = (rule as unknown as { members: Rule[] }).members;
		return members.every((m) => isAnonymousLiteralShapedContent(m, rulesBag, seen));
	}
	if (isSymbolType(rule.type) && typeof (rule as { name?: unknown }).name === 'string') {
		return isAnonymousLiteralShapedRule((rule as { name: string }).name, rulesBag, seen);
	}
	return false;
}

function applyChoiceArmFieldWrap(ruleName: string, rule: Rule, ctx: EnrichCtx): Rule {
	const { supertypeNames, rulesBag } = ctx;
	if (ruleName.startsWith('_')) return rule;
	const { precs: precStack, core: cursor } = peelPrecs(rule);
	if (!isArmChoice(cursor)) return rule;
	const armMembers = (cursor as unknown as { members: Rule[] }).members;
	let anyArmChanged = false;
	const newArms = armMembers.map((arm) => {
		const { precs: armPrecStack, core: armCursor } = peelPrecs(arm);
		if (!isSeqType(armCursor.type)) return arm;
		const seqMembers = (armCursor as unknown as { members: Rule[] }).members;
		const existing = collectFieldNamesRuntime(armCursor);
		let armChanged = false;
		const newSeqMembers = seqMembers.map((m, i) => {
			if (separatedListTail(seqMembers, i, ctx.sourceSymbols)) return m;
			const t = detectSymbolTarget(m, ctx.isTextToken);
			if (!t) return m;
			if (!isBareShapeTarget(m, t)) return m;
			let fieldName = t.name;
			if (t.name.startsWith('_')) {
				const eligible = supertypeNames.has(t.name) || isAnonymousLiteralShapedRule(t.name, rulesBag, new Set());
				if (!eligible) return m;
				fieldName = t.name.slice(1);
			}
			if (existing.has(fieldName)) {
				reportSkip('choice-arm-field', ruleName, `field '${fieldName}' already exists`);
				return m;
			}
			existing.add(fieldName);
			armChanged = true;
			const fieldNode = makeField(fieldName, t.symbolRule);
			return t.wrap(fieldNode);
		});
		if (!armChanged) return arm;
		anyArmChanged = true;
		let rebuiltArm: Rule = { ...armCursor, members: newSeqMembers } as Rule;
		for (let i = armPrecStack.length - 1; i >= 0; i--) {
			rebuiltArm = withContent(armPrecStack[i]!, rebuiltArm);
		}
		return rebuiltArm;
	});
	if (!anyArmChanged) return rule;
	let result: Rule = { ...cursor, members: newArms } as Rule;
	for (let i = precStack.length - 1; i >= 0; i--) {
		result = withContent(precStack[i]!, result);
	}
	return result;
}

const syntacticWalker = new SyntacticRuleWalker<Rule>();

class UnaliasedRuleWalker extends SyntacticRuleWalker<Rule> {
	protected override descends(rule: Rule): boolean {
		return !typeEq(rule.type, ALIAS) && super.descends(rule);
	}
}

const unaliasedWalker = new UnaliasedRuleWalker();

function collectAllFieldNamesDeep(rule: Rule, into: Set<string>): void {
	syntacticWalker.fold(rule, into, (names, r) => {
		const name = (r as { name?: unknown }).name;
		if (isFieldType(r.type) && typeof name === 'string') names.add(name);
		return names;
	});
}

function isAllArmsNodeShaped(choiceRule: Rule, isTextToken: TextTokenTest): boolean {
	const members = (choiceRule as unknown as { members: readonly Rule[] }).members;
	return members.every((arm) => {
		const cursor = unwrapPrec(arm);
		const t = (cursor as { type: string }).type;
		if (t === 'SYMBOL') return !isTextToken((cursor as unknown as { name: string }).name);
		return t === 'ALIAS';
	});
}

function isAllArmsNodeOrLiteralShaped(choiceRule: Rule): boolean {
	const members = (choiceRule as unknown as { members: readonly Rule[] }).members;
	return members.every((arm) => {
		const cursor = unwrapPrec(arm);
		const t = (cursor as { type: string }).type;
		return t === 'SYMBOL' || t === 'ALIAS' || isStringType(t) || t === 'PATTERN';
	});
}

const LITERAL_ARM_NAMES: Record<string, string> = {
	';': 'semi'
};

function literalArmNameHint(text: string): string {
	return LITERAL_ARM_NAMES[text] ?? text.replace(/[^\w]+/g, '');
}

function promoteLiteralChoiceArms(
	choiceRule: Rule,
	mergedRules: Record<string, Rule>,
	ruleOrigins: Map<string, EnrichRuleOrigin>,
	isTextToken: TextTokenTest
): Rule | null {
	const members = (choiceRule as unknown as { members: readonly Rule[] }).members;
	let changed = false;
	let declined = false;
	const newMembers = members.map((arm) => {
		const { precs: precStack, core: cursor } = peelPrecs(arm);
		const t = (cursor as { type: string }).type;
		if (t === 'SYMBOL' && isTextToken((cursor as unknown as { name: string }).name)) {
			declined = true;
			return arm;
		}
		if (!isStringType(t) && t !== 'PATTERN') return arm;
		const text = (cursor as unknown as { value: string }).value;
		const nameHint = literalArmNameHint(text);
		const symbol = nameHint ? registerKwRule(cursor, nameHint, mergedRules, mergedRules, ruleOrigins) : null;
		if (!symbol) {
			declined = true;
			return arm;
		}
		changed = true;
		let rebuilt: Rule = symbol;
		for (let i = precStack.length - 1; i >= 0; i--) {
			rebuilt = withContent(precStack[i] as object, rebuilt);
		}
		return rebuilt;
	});
	if (!changed || declined) return null;
	return { ...(choiceRule as object), members: newMembers } as Rule;
}

function isHiddenPureUnionRule(name: string, mergedRules: Record<string, Rule>, isTextToken: TextTokenTest): boolean {
	if (!name.startsWith('_')) return false;
	const target = mergedRules[name];
	if (!target) return false;
	const core = unwrapPrec(target);
	return isChoiceType((core as { type: string }).type) && isAllArmsNodeShaped(core, isTextToken);
}

function isEligibleFieldReferent(
	name: string,
	mergedRules: Record<string, Rule>,
	supertypeNames: ReadonlySet<string>,
	isTextToken: TextTokenTest
): boolean {
	return supertypeNames.has(name) || isHiddenPureUnionRule(name, mergedRules, isTextToken);
}

function sameElementShape(a: Rule, b: Rule): boolean {
	return ruleKey(a as unknown as RuntimeRule) === ruleKey(b as unknown as RuntimeRule);
}

function hasFieldedArm(rule: Rule): boolean {
	const cursor = peelTransparentElementWrappers(rule);
	const members = (cursor as unknown as { members?: Rule[] }).members;
	return (
		isArmChoice(cursor) && Array.isArray(members) && members.some((m) => isFieldType((m as { type: string }).type))
	);
}

function deriveElementFieldName(elementRule: Rule): string {
	const cursor = peelTransparentElementWrappers(elementRule);
	const t = (cursor as { type: string }).type;
	if (t === 'SYMBOL') {
		return (cursor as unknown as { name: string }).name.replace(/^_/, '');
	}
	if (t === 'ALIAS') {
		const value = (cursor as unknown as { value?: string }).value;
		if (typeof value === 'string') return value;
	}
	return 'element';
}

interface SeparatedListTail {
	readonly repeatCursor: Rule;
	readonly inner: RuntimeRule;
	readonly innerElement: Rule;
	readonly elementField: string | undefined;
	readonly outerPrecStack: readonly PrecWrapperLike[];
	readonly innerPrecStack: readonly PrecWrapperLike[];
}

function separatedListTail(members: readonly Rule[], i: number, symbols: SymbolSource): SeparatedListTail | null {
	const leading = members[i];
	const { precs: outerPrecStack, core: repeatCursor } = peelPrecs(members[i + 1]);
	if (leading === undefined || repeatCursor === undefined) return null;
	if (!isRepeatType((repeatCursor as { type: string }).type)) return null;
	const { precs: innerPrecStack, core: inner } = peelPrecs((repeatCursor as unknown as { content: RuntimeRule }).content);
	const detected = separatorOf(inner, symbols);
	if (!detected || detected.trailing) return null;
	const innerElement = detected.content as unknown as Rule;
	const labelled = !isFieldType((leading as { type: string }).type) && isFieldType((innerElement as { type: string }).type)
		? (innerElement as unknown as { name: string; content: Rule })
		: undefined;
	if (!sameElementShape(leading, labelled?.content ?? innerElement)) return null;
	if (hasFieldedArm(leading)) return null;
	if (matchesEmpty(leading as unknown as RuntimeRule)) return null;
	return { repeatCursor, inner, innerElement, elementField: labelled?.name, outerPrecStack, innerPrecStack };
}

function fieldListPositions(
	seqRule: Rule,
	info: SeparatedListBodyInfo,
	site: 'list' | 'separated',
	reserve: (base: string) => string,
	symbols: SymbolSource,
	ruleOrigins: ReadonlyMap<string, EnrichRuleOrigin>
): Rule | null {
	const sites: Rule[] = [];
	mapListElements(seqRule, symbols, (site) => (sites.push(site), site));
	const unfielded = sites.filter((site) => !isFieldType((site as { type: string }).type));
	if (unfielded.length === 0) return null;
	const fielded = sites.find((site) => isFieldType((site as { type: string }).type)) as { name?: string } | undefined;
	const fieldName = fielded?.name ?? reserve(elementSlotName(info.element, site, ruleOrigins));
	return mapListElements(seqRule, symbols, (site) =>
		unfielded.includes(site) ? makeField(fieldName, site) : site
	);
}

function fieldSeparatedListElements(
	seqRule: Rule,
	site: 'list' | 'separated',
	reserve: (base: string) => string,
	symbols: SymbolSource,
	ruleOrigins: ReadonlyMap<string, EnrichRuleOrigin>
): Rule | null {
	const members = (seqRule as unknown as { members?: Rule[] }).members;
	if (!Array.isArray(members)) return null;
	const info = separatedListBodyInfo(seqRule, symbols);
	if (info?.elementSites !== undefined) return fieldListPositions(seqRule, info, site, reserve, symbols, ruleOrigins);
	if (!isSeqType(seqRule.type)) return null;
	for (let i = 0; i < members.length - 1; i++) {
		const leading = members[i]!;
		if (isFieldType((leading as { type: string }).type)) continue;
		const tail = separatedListTail(members, i, symbols);
		if (!tail) continue;
		if (tail.elementField !== undefined) {
			const labelledMembers = members.slice();
			labelledMembers[i] = makeField(tail.elementField, leading);
			return { ...(seqRule as object), members: labelledMembers } as Rule;
		}
		const { repeatCursor, inner, innerElement, outerPrecStack, innerPrecStack } = tail;
		const fieldName = reserve(elementSlotName(leading, site, ruleOrigins));

		const innerMembers = (inner as unknown as { members: Rule[] }).members;
		const newInnerMembers = innerMembers.slice();
		const elementIdx = innerMembers.indexOf(innerElement as unknown as Rule);
		newInnerMembers[elementIdx] = makeField(fieldName, innerElement);
		let rebuiltInner: Rule = { ...(inner as unknown as object), members: newInnerMembers } as Rule;
		for (let j = innerPrecStack.length - 1; j >= 0; j--) {
			rebuiltInner = withContent(innerPrecStack[j] as object, rebuiltInner);
		}
		let rebuiltRepeat: Rule = withContent(repeatCursor as object, rebuiltInner);
		for (let j = outerPrecStack.length - 1; j >= 0; j--) {
			rebuiltRepeat = withContent(outerPrecStack[j] as object, rebuiltRepeat);
		}

		const newMembers = members.slice();
		newMembers[i] = makeField(fieldName, leading);
		newMembers[i + 1] = rebuiltRepeat;
		return { ...(seqRule as object), members: newMembers } as Rule;
	}
	return null;
}

function listKindBodySeqs(seqRule: Rule, symbols: SymbolSource): readonly Rule[] {
	if (separatedListBodyInfo(seqRule, symbols)?.flankCarrying !== true) return [];
	const members = (seqRule as unknown as { members: readonly Rule[] }).members;
	return [seqRule, ...members.filter((member) => isSeqType((member as { type: string }).type))];
}

function applyNodeChoiceFieldWrap(ruleName: string, rule: Rule, mergedRules: Record<string, Rule>, ctx: EnrichCtx): Rule {
	const { supertypeNames } = ctx;
	let changed = false;

	const namesDeepIn = (r: Rule): Set<string> => {
		const names = new Set<string>();
		collectAllFieldNamesDeep(r, names);
		return names;
	};

	const reserve = (base: string, scope: Set<string>): string => {
		if (!scope.has(base)) {
			scope.add(base);
			return base;
		}
		let n = 2;
		while (scope.has(`${base}_${n}`)) n++;
		const name = `${base}_${n}`;
		scope.add(name);
		return name;
	};

	const refCounts = new Map<string, number>();
	const countEligibleRefs = (r: Rule): void => {
		if (isFieldType((r as { type: string }).type) || isLexedBoundary(r)) return;
		if (isSymbolType((r as { type: string }).type)) {
			const name = (r as unknown as { name: string }).name;
			if (isEligibleFieldReferent(name, mergedRules, supertypeNames, ctx.isTextToken)) {
				refCounts.set(name, (refCounts.get(name) ?? 0) + 1);
			}
			return;
		}
		const bag = r as unknown as { members?: readonly Rule[]; content?: Rule };
		if (Array.isArray(bag.members)) {
			for (const m of bag.members) countEligibleRefs(m);
		} else if (bag.content && typeof bag.content === 'object') {
			countEligibleRefs(bag.content);
		}
	};
	countEligibleRefs(rule);

	const listBodySeqs = new Set<Rule>();

	const visit = (r: Rule, suppressed: boolean, scope: Set<string>): Rule => {
		if (isFieldType((r as { type: string }).type) || isLexedBoundary(r)) return r;

		if (!suppressed && isRepeatType((r as { type: string }).type)) {
			const content = (r as unknown as { content: Rule }).content;
			const { precs: precStack, core: inner } = peelPrecs(content);
			const rebuildRepeat = (newInner: Rule): Rule => {
				let rebuiltInner = newInner;
				for (let i = precStack.length - 1; i >= 0; i--) {
					rebuiltInner = withContent(precStack[i] as object, rebuiltInner);
				}
				return withContent(r as object, rebuiltInner);
			};
			const elementSupertype = elementSupertypeOrigin(inner, ctx.ruleOrigins);
			if (elementSupertype !== undefined) {
				if (elementSupertype.authoredSlot) return r;
				if (scope.has(elementSupertype.slot)) throw new Error(`enrich: '${ruleName}' already has a field '${elementSupertype.slot}', the slot of its element supertype`);
				changed = true;
				scope.add(elementSupertype.slot);
				return makeField(elementSupertype.slot, rebuildRepeat(inner));
			}
			if (isSymbolType((inner as { type: string }).type)) {
				const refName = (inner as unknown as { name: string }).name;
				if (isEligibleFieldReferent(refName, mergedRules, supertypeNames, ctx.isTextToken) && refCounts.get(refName) === 1) {
					changed = true;
					const fieldName = pluralizeFieldName(refName.replace(/^_/, ''));
					return makeField(reserve(fieldName, scope), rebuildRepeat(inner));
				}
			}
			let visitedInner = visit(inner, true, scope);
			if (
				isChoiceType((visitedInner as { type: string }).type) &&
				!isAllArmsNodeShaped(visitedInner, ctx.isTextToken) &&
				isAllArmsNodeOrLiteralShaped(visitedInner)
			) {
				const promoted = promoteLiteralChoiceArms(visitedInner, mergedRules, ctx.ruleOrigins, ctx.isTextToken);
				if (promoted) visitedInner = promoted;
			}
			if (isChoiceType((visitedInner as { type: string }).type) && isAllArmsNodeShaped(visitedInner, ctx.isTextToken)) {
				changed = true;
				return makeField(reserve(elementSlotName(visitedInner, 'repeat', ctx.ruleOrigins), scope), rebuildRepeat(visitedInner));
			}
			if (visitedInner === inner) return r;
			return rebuildRepeat(visitedInner);
		}

		if (isSeqType((r as { type: string }).type) || isChoiceType((r as { type: string }).type)) {
			for (const body of listKindBodySeqs(r, ctx.sourceSymbols)) listBodySeqs.add(body);
			const sepListRewrite = fieldSeparatedListElements(r, listBodySeqs.has(r) ? 'list' : 'separated', (base) => reserve(base, scope), ctx.sourceSymbols, ctx.ruleOrigins);
			if (sepListRewrite) {
				changed = true;
				r = sepListRewrite;
			}
		}

		const optional = optionalContentOf(r);
		if (optional !== undefined) {
			const visited = visit(optional, suppressed, scope);
			return visited === optional ? r : withOptionalContent(r, visited);
		}
		const bag = r as unknown as { members?: readonly Rule[]; content?: Rule };
		if (Array.isArray(bag.members)) {
			const isChoice = isChoiceType((r as { type: string }).type);
			let memberChanged = false;
			if (!isChoice) {
				const newMembers = bag.members.map((m) => {
					const nm = visit(m, false, scope);
					if (nm !== m) memberChanged = true;
					return nm;
				});
				return memberChanged ? ({ ...(r as object), members: newMembers } as Rule) : r;
			}
			const insideChoice = namesDeepIn(r);
			const outside = new Set([...scope].filter((n) => !insideChoice.has(n)));
			const minted = new Set<string>();
			const newMembers = bag.members.map((m) => {
				const armScope = new Set([...outside, ...namesDeepIn(m)]);
				const before = new Set(armScope);
				const nm = visit(m, true, armScope);
				if (nm !== m) memberChanged = true;
				for (const n of armScope) if (!before.has(n)) minted.add(n);
				return nm;
			});
			for (const n of minted) scope.add(n);
			return memberChanged ? ({ ...(r as object), members: newMembers } as Rule) : r;
		}
		if (bag.content && typeof bag.content === 'object') {
			const nc = visit(bag.content, suppressed, scope);
			return nc !== bag.content ? withContent(r as object, nc) : r;
		}
		return r;
	};

	const result = visit(rule, false, namesDeepIn(rule));
	return changed ? result : rule;
}

function extractWordName(word: unknown): string | null {
	if (typeof word === 'string') return word;
	if (typeof word !== 'function') return null;
	const dollar = new Proxy(
		{},
		{
			get(_t, prop) {
				if (typeof prop === 'string') return { type: 'SYMBOL', name: prop };
				return undefined;
			}
		}
	);
	try {
		const result = (word as (proxy: unknown) => unknown)(dollar);
		const name = (result as { name?: unknown } | undefined)?.name;
		return typeof name === 'string' ? name : null;
	} catch {
		return null;
	}
}

function harvestSupertypeNames(result: unknown): Set<string> {
	const names = new Set<string>();
	if (!Array.isArray(result)) return names;
	for (const r of result) {
		if (typeof r === 'string') {
			names.add(r);
			continue;
		}
		const n = (r as { name?: unknown })?.name;
		if (typeof n === 'string') names.add(n);
	}
	return names;
}

export function nativeRuleFn<F>(...names: string[]): F {
	const g = globalThis as Record<string, unknown>;
	for (const name of names) {
		if (typeof g[name] === 'function') return g[name] as F;
	}
	throw new Error(
		`no global ${names.join('()/')}() — a DSL function runs only inside a DSL runtime ` +
			`(semmetree evaluate.ts or tree-sitter CLI; tests inject via _test-helpers.ts)`
	);
}

function makeField(name: string, content: unknown): Rule {
	const field = nativeRuleFn<(n: string, c: unknown) => Rule>('field');
	return withOwnAnnotations(field(name, content), { fieldSource: 'enriched' });
}

function distributeExclusiveFieldChoices(rule: Rule, rulesBag: Record<string, Rule>): Rule {
	const seqFn = nativeRuleFn<(...args: unknown[]) => Rule>('seq');
	const choiceFn = nativeRuleFn<(...args: unknown[]) => Rule>('choice');

	const collapse = (alts: readonly Rule[]): Rule => (alts.length === 1 ? alts[0]! : (choiceFn(...alts) as Rule));

	const expand = (node: Rule): readonly Rule[] => {
		if (!node || typeof node !== 'object' || isLexedBoundary(node)) return [node];
		let out: Rule = node;
		const members = (node as unknown as { members?: Rule[] }).members;
		const content = (node as unknown as { content?: Rule }).content;
		if (Array.isArray(members)) {
			const next = isChoiceType((node as { type?: string }).type)
				? members.flatMap((m) => expand(m))
				: members.map((m) => collapse(expand(m)));
			if (next.length !== members.length || next.some((m, i) => m !== members[i]))
				out = { ...node, members: next } as Rule;
		} else if (content && typeof content === 'object') {
			const next = collapse(expand(content));
			if (next !== content) out = withContent(node, next);
		}

		if (!isSeqType((out as { type?: string }).type)) return [out];
		const seqMembers = (out as unknown as { members?: Rule[] }).members;
		if (!Array.isArray(seqMembers)) return [out];
		for (let i = 0; i < seqMembers.length; i += 1) {
			const branches = exclusiveFieldChoiceBranches(seqMembers[i]!, rulesBag);
			if (!branches) continue;
			return branches.flatMap((branch) => {
				const swapped = [...seqMembers];
				swapped[i] = branch;
				return expand(seqFn(...swapped));
			});
		}
		return [out];
	};

	return collapse(expand(rule));
}

function applyRepeatUnionFieldPromotion(ruleName: string, rule: Rule, ctx: EnrichCtx): Rule {
	const { rulesBag } = ctx;
	const preExistingFieldNames = syntacticWalker.fold(rule, new Set<string>(), (names, node) => {
		const n = node as unknown as { type: string; name?: unknown };
		if (isFieldType(n.type) && typeof n.name === 'string' && !isEnrichedField(node)) names.add(n.name);
		return names;
	});
	const mintedBySymbol = new Map<string, string>();
	const mintedNames = new Set<string>();

	const rebuild = (node: Rule): Rule => {
		const n = node as unknown as { type: string; content?: Rule; members?: Rule[] };
		if (isFieldType(n.type) || isLexedBoundary(n)) return node;
		if (isRepeatType(n.type) && n.content) {
			const inner = unwrapPrec(n.content);
			const sym = inner as unknown as { type: string; name?: unknown };
			if (sym.type === 'SYMBOL' && typeof sym.name === 'string' && sym.name.startsWith('_') && !ctx.isPriorMint(sym.name)) {
				const target = rulesBag[sym.name];
				if (target !== undefined && isChoiceType((target as { type: string }).type)) {
					const fieldName = mintedBySymbol.get(sym.name) ?? pluralizeFieldName(sym.name.replace(/^_+/, ''));
					const mintedForOther = mintedNames.has(fieldName) && mintedBySymbol.get(sym.name) !== fieldName;
					if (preExistingFieldNames.has(fieldName) || mintedForOther) {
						reportSkip('repeat-union-field', ruleName, `field '${fieldName}' already exists`);
						return node;
					}
					mintedBySymbol.set(sym.name, fieldName);
					mintedNames.add(fieldName);
					return makeField(fieldName, node);
				}
			}
			const content = rebuild(n.content);
			return content === n.content ? node : withContent(node, content);
		}
		if (n.members) {
			let changed = false;
			const members = n.members.map((m) => {
				const r = rebuild(m);
				if (r !== m) changed = true;
				return r;
			});
			return changed ? ({ ...node, members } as Rule) : node;
		}
		if (n.content) {
			const content = rebuild(n.content);
			return content === n.content ? node : withContent(node, content);
		}
		return node;
	};
	return rebuild(rule);
}

function applyElidedListField(ruleName: string, rule: Rule, ctx: EnrichCtx): Rule {
	const fieldNames = syntacticWalker.fold(rule, new Set<string>(), (names, node) => {
		const n = node as unknown as { type: string; name?: unknown };
		if (isFieldType(n.type) && typeof n.name === 'string') names.add(n.name);
		return names;
	});
	const elidedListFieldName = (seq: Rule): string | undefined => {
		const info = separatedListBodyInfo(seq, ctx.sourceSymbols);
		if (info === null || info.form !== 'head') return undefined;
		const repeatAt = info.flatMembers.findIndex((m) => isRepeatType((m as { type: string }).type));
		const element = repeatAt > 0 ? optionalContentOf(info.flatMembers[repeatAt - 1]!) : undefined;
		if (element === undefined) return undefined;
		const elementName = separatedListElementName(element);
		return elementName === null ? 'elements' : pluralizeFieldName(elementName);
	};
	const wrapList = (node: Rule, seq: Rule): Rule | null => {
		const name = elidedListFieldName(seq);
		if (name === undefined) return null;
		if (fieldNames.has(name)) {
			reportSkip('elided-list-field', ruleName, `field '${name}' already exists`);
			return null;
		}
		fieldNames.add(name);
		return makeField(name, node);
	};
	const rebuild = (node: Rule): Rule => {
		const n = node as unknown as { type: string; content?: Rule; members?: Rule[] };
		if (isFieldType(n.type) || isLexedBoundary(n)) return node;
		if (isSeqType(n.type)) {
			const wrapped = wrapList(node, node);
			if (wrapped !== null) return wrapped;
		}
		const inner = optionalContentOf(node);
		if (inner !== undefined && isSeqType((inner as { type: string }).type)) {
			const wrapped = wrapList(node, inner);
			if (wrapped !== null) return wrapped;
		}
		if (n.members) {
			let changed = false;
			const members = n.members.map((m) => {
				const r = rebuild(m);
				if (r !== m) changed = true;
				return r;
			});
			return changed ? ({ ...node, members } as Rule) : node;
		}
		if (n.content) {
			const content = rebuild(n.content);
			return content === n.content ? node : withContent(node, content);
		}
		return node;
	};
	return rebuild(rule);
}

function makeSymbol(name: string): Rule {
	const symFn = nativeRuleFn<(n: string) => Rule>('sym');
	return symFn(name);
}

function registerKwRule(
	stringLiteral: Rule,
	keyword: string,
	kwRules: Record<string, Rule>,
	rulesBag: Record<string, Rule>,
	ruleOrigins: Map<string, EnrichRuleOrigin>
): Rule | null {
	const hiddenName = keywordRuleName(keyword);
	if (hiddenName in kwRules) return makeSymbol(hiddenName);
	const existing = rulesBag[hiddenName];
	if (existing === undefined) {
		kwRules[hiddenName] = stringLiteral;
		ruleOrigins.set(hiddenName, { kind: 'keyword' });
		return makeSymbol(hiddenName);
	}
	if (ruleKey(existing as RuntimeRule) === ruleKey(stringLiteral as RuntimeRule)) {
		return makeSymbol(hiddenName);
	}
	return null;
}

function collectFieldNamesRuntime(rule: Rule): Set<string> {
	const names = new Set<string>();
	if (!isSeqType(rule.type)) return names;
	const members = (rule as unknown as { members: unknown[] }).members;
	for (const raw of members) {
		const m = normalizeMember(raw);
		if (isFieldType(m.type) && typeof m.name === 'string') {
			names.add(m.name);
			continue;
		}
		const inner = optionalContentOf(m as unknown as Rule);
		if (inner !== undefined) {
			const innerN = normalizeMember(inner);
			if (isFieldType(innerN.type) && typeof innerN.name === 'string') {
				names.add(innerN.name);
			}
		}
	}
	return names;
}

function reportSkip(pass: string, ruleName: string, reason: string): void {
	if (process.env.SMTREE_QUIET) return;
	process.stdout.write(`enrich: skipped ${pass} on ${ruleName} (${reason})\n`);
}

interface SymbolTarget {
	readonly name: string;
	readonly symbolRule: Rule;
	wrap(fieldNode: Rule): Rule;
}

type TextTokenTest = (name: string) => boolean;

function isBareShapeTarget(member: Rule, target: SymbolTarget): boolean {
	return target.symbolRule === member;
}

function isHoistedBody(rule: unknown): boolean {
	return (rule as { annotations?: { hoisted?: boolean } } | null | undefined)?.annotations?.hoisted === true;
}

function isOverrideField(rule: unknown): boolean {
	return (rule as { annotations?: { fieldSource?: string } } | null | undefined)?.annotations?.fieldSource === 'override';
}

function isGroupLiftRef(rule: unknown): boolean {
	return (rule as { annotations?: { symbolSource?: string } } | null | undefined)?.annotations?.symbolSource === 'group-lift';
}

function detectSymbolTarget(member: Rule, isTextToken: TextTokenTest): SymbolTarget | null {
	if (isGroupLiftRef(member)) return null;
	if (isSymbolType(member.type) && typeof (member as { name?: unknown }).name === 'string') {
		const name = (member as { name: string }).name;
		if (isTextToken(name)) return null;
		return {
			name,
			symbolRule: member,
			wrap: (fieldNode) => fieldNode
		};
	}
	const inner = optionalContentOf(member);
	if (inner === undefined) return null;
	const innerN = normalizeMember(inner);
	if (isGroupLiftRef(inner) || isGroupLiftRef(innerN)) return null;
	if (isSymbolType(innerN.type) && typeof innerN.name === 'string') {
		if (isTextToken(innerN.name)) return null;
		return {
			name: innerN.name,
			symbolRule: inner,
			wrap: (fieldNode) => withOptionalContent(member, fieldNode)
		};
	}
	if (!isSeqType(innerN.type)) return null;
	const seqMembers = (inner as unknown as { members: Rule[] }).members;
	let symIdx = -1;
	for (let i = 0; i < seqMembers.length; i++) {
		const sn = normalizeMember(seqMembers[i]!);
		if (isGroupLiftRef(seqMembers[i]) || isGroupLiftRef(sn)) return null;
		if (isSymbolType(sn.type) && typeof sn.name === 'string') {
			if (isTextToken(sn.name)) continue;
			if (symIdx !== -1) return null;
			symIdx = i;
		} else if (!isStringType(sn.type) && sn.type !== 'PATTERN' && !isBlank(sn)) {
			return null;
		}
	}
	if (symIdx === -1) return null;
	const symMember = seqMembers[symIdx]!;
	const sn = normalizeMember(symMember);
	if (!isSymbolType(sn.type) || typeof sn.name !== 'string') return null;
	const seqRule = inner;
	return {
		name: sn.name,
		symbolRule: symMember,
		wrap: (fieldNode) => {
			const newSeqMembers = seqMembers.map((mm, i) => (i === symIdx ? fieldNode : mm));
			const newSeq = { ...seqRule, members: newSeqMembers } as Rule;
			return withOptionalContent(member, newSeq);
		}
	};
}

function countSymbolsInRepeat(
	node: Rule | undefined | null,
	kindCounts: Map<string, number>,
	inRepeat: boolean = false
): void {
	if (!node) return;
	const t = (node as { type?: string }).type;
	if (!t) return;
	if (isFieldType(t)) {
		const content = throughEnrichedField(node);
		if (content !== node) countSymbolsInRepeat(content as Rule, kindCounts, inRepeat);
		return;
	}
	if (t === 'ALIAS') return;
	if (isSymbolType(t)) {
		if (!inRepeat) return;
		const name = (node as unknown as { name?: string }).name;
		if (typeof name === 'string') {
			kindCounts.set(name, (kindCounts.get(name) ?? 0) + 1);
		}
		return;
	}
	if (isRepeatType(t)) {
		const content = (node as unknown as { content?: Rule }).content;
		countSymbolsInRepeat(content, kindCounts, true);
		return;
	}
	if (isSeqType(t) || isChoiceType(t)) {
		const members = (node as unknown as { members?: Rule[] }).members;
		if (Array.isArray(members)) {
			for (const m of members) countSymbolsInRepeat(m, kindCounts, inRepeat);
		}
		return;
	}
	if (isOptionalType(t) || isPrecWrapper(node as { type: string })) {
		const content = (node as unknown as { content?: Rule }).content;
		countSymbolsInRepeat(content, kindCounts, inRepeat);
		return;
	}
}

function applySymbolToField(ruleName: string, rule: Rule, ctx: EnrichCtx): Rule {
	const { supertypeNames, sourceSymbols: symbols, isTextToken } = ctx;
	if (ruleName.startsWith('_')) return rule;
	const { precs: precStack, core: cursor } = peelPrecs(rule);
	if (isHoistedBody(rule) || isHoistedBody(cursor)) return rule;
	if (!isSeqType(cursor.type)) {
		return tryPromoteInRepeatSeq(ruleName, rule, cursor, precStack, supertypeNames, symbols, isTextToken);
	}
	const members = (cursor as unknown as { members: Rule[] }).members;
	const directKindCounts = new Map<string, number>();
	const targetByIdx: Array<SymbolTarget | null> = members.map((m) => {
		const t = detectSymbolTarget(m, isTextToken);
		if (!t) return null;
		if (t.name.startsWith('_') && !isBareShapeTarget(m, t)) return null;
		return t;
	});
	for (const t of targetByIdx) {
		if (t) directKindCounts.set(t.name, (directKindCounts.get(t.name) ?? 0) + 1);
	}
	const nestedRepeatCounts = new Map<string, number>();
	for (const m of members) {
		countSymbolsInRepeat(m, nestedRepeatCounts);
	}
	const existing = collectFieldNamesRuntime(cursor);
	const sequenceCounters = new Map<string, number>();
	let changed = false;
	const newMembers = members.map((m, i) => {
		const t = targetByIdx[i];
		if (!t) return m;
		if (separatedListTail(members, i, symbols)) return m;
		let baseFieldName = t.name;
		if (t.name.startsWith('_')) {
			if (!supertypeNames.has(t.name)) return m;
			baseFieldName = t.name.slice(1);
		}
		if ((nestedRepeatCounts.get(t.name) ?? 0) > 0) return m;
		const directCount = directKindCounts.get(t.name) ?? 0;
		let fieldName = baseFieldName;
		if (directCount > 1) {
			const seqIdx = (sequenceCounters.get(t.name) ?? 0) + 1;
			sequenceCounters.set(t.name, seqIdx);
			fieldName = `${baseFieldName}${seqIdx}`;
		}
		if (existing.has(fieldName)) {
			reportSkip('symbol-to-field', ruleName, `field '${fieldName}' already exists`);
			return m;
		}
		existing.add(fieldName);
		changed = true;
		const fieldNode = makeField(fieldName, t.symbolRule);
		return t.wrap(fieldNode);
	});
	const combinedKindCounts = new Map<string, number>(directKindCounts);
	for (const [k, v] of nestedRepeatCounts) {
		combinedKindCounts.set(k, (combinedKindCounts.get(k) ?? 0) + v);
	}
	const finalMembers = promoteInsideRepeatMembers(ruleName, newMembers, supertypeNames, symbols, isTextToken, existing, combinedKindCounts);
	if (finalMembers === newMembers && !changed) return rule;
	let result: Rule = { ...cursor, members: finalMembers } as Rule;
	for (let i = precStack.length - 1; i >= 0; i--) {
		result = withContent(precStack[i]!, result);
	}
	return result;
}

function promoteInsideRepeatMembers(
	ruleName: string,
	members: Rule[],
	supertypeNames: ReadonlySet<string>,
	symbols: SymbolSource,
	isTextToken: TextTokenTest,
	existing: Set<string>,
	outerKindCounts: Map<string, number>
): Rule[] {
	let anyRepeatChanged = false;
	const result = members.map((m) => {
		const rebuilt = tryPromoteInRepeatMember(ruleName, m, supertypeNames, symbols, isTextToken, existing, outerKindCounts);
		if (rebuilt === null) return m;
		anyRepeatChanged = true;
		return rebuilt;
	});
	if (!anyRepeatChanged) return members;
	return result;
}

function tryPromoteInRepeatMember(
	ruleName: string,
	member: Rule,
	supertypeNames: ReadonlySet<string>,
	symbols: SymbolSource,
	isTextToken: TextTokenTest,
	existing: Set<string>,
	outerKindCounts: Map<string, number>
): Rule | null {
	const { precs: memberPrecStack, core: cursor } = peelPrecs(member);
	if (!isRepeatType(cursor.type)) return null;

	const { precs: innerPrecStack, core: inner } = peelPrecs((cursor as unknown as { content: Rule }).content);
	if (!isSeqType(inner.type)) return null;

	const innerMembers = (inner as unknown as { members: Rule[] }).members;
	const innerTargets: Array<SymbolTarget | null> = innerMembers.map((m) => {
		const t = detectSymbolTarget(m, isTextToken);
		if (!t) return null;
		if (t.name.startsWith('_') && !isBareShapeTarget(m, t)) return null;
		return t;
	});

	const directKindCounts = new Map<string, number>();
	for (const t of innerTargets) {
		if (t) directKindCounts.set(t.name, (directKindCounts.get(t.name) ?? 0) + 1);
	}
	const nestedRepeatCounts = new Map<string, number>();
	for (const im of innerMembers) {
		countSymbolsInRepeat(im, nestedRepeatCounts);
	}

	const innerExisting = collectFieldNamesRuntime(inner);
	const sequenceCounters = new Map<string, number>();

	let innerChanged = false;
	const newInnerMembers = innerMembers.map((im, i) => {
		const t = innerTargets[i];
		if (!t) return im;
		if (separatedListTail(innerMembers, i, symbols)) return im;
		let baseFieldName = t.name;
		if (t.name.startsWith('_')) {
			if (!supertypeNames.has(t.name)) return im;
			baseFieldName = t.name.slice(1);
		}
		if ((nestedRepeatCounts.get(t.name) ?? 0) > 0) return im;
		if ((outerKindCounts.get(t.name) ?? 0) > 0) return im;
		const directCount = directKindCounts.get(t.name) ?? 0;
		let fieldName = baseFieldName;
		if (directCount > 1) {
			const seqIdx = (sequenceCounters.get(t.name) ?? 0) + 1;
			sequenceCounters.set(t.name, seqIdx);
			fieldName = `${baseFieldName}${seqIdx}`;
		}
		if (innerExisting.has(fieldName)) return im;
		if (existing.has(fieldName)) {
			reportSkip('symbol-to-field', ruleName, `field '${fieldName}' already exists (outer seq)`);
			return im;
		}
		innerExisting.add(fieldName);
		innerChanged = true;
		const fieldNode = makeField(fieldName, t.symbolRule);
		return t.wrap(fieldNode);
	});

	if (!innerChanged) return null;

	let rebuilt: Rule = { ...inner, members: newInnerMembers } as Rule;
	for (let i = innerPrecStack.length - 1; i >= 0; i--) {
		rebuilt = withContent(innerPrecStack[i]!, rebuilt);
	}
	rebuilt = withContent(cursor, rebuilt);
	for (let i = memberPrecStack.length - 1; i >= 0; i--) {
		rebuilt = withContent(memberPrecStack[i]!, rebuilt);
	}
	return rebuilt;
}

function tryPromoteInRepeatSeq(
	ruleName: string,
	rule: Rule,
	cursor: Rule,
	outerPrecStack: readonly PrecWrapperLike[],
	supertypeNames: ReadonlySet<string>,
	symbols: SymbolSource,
	isTextToken: TextTokenTest
): Rule {
	if (!isRepeatType(cursor.type)) return rule;
	const { precs: innerPrecStack, core: inner } = peelPrecs((cursor as unknown as { content: Rule }).content);
	if (!isSeqType(inner.type)) return rule;
	const members = (inner as unknown as { members: Rule[] }).members;
	const directKindCounts = new Map<string, number>();
	const targetByIdx: Array<SymbolTarget | null> = members.map((m) => {
		const t = detectSymbolTarget(m, isTextToken);
		if (!t) return null;
		if (t.name.startsWith('_') && !isBareShapeTarget(m, t)) return null;
		return t;
	});
	for (const t of targetByIdx) {
		if (t) directKindCounts.set(t.name, (directKindCounts.get(t.name) ?? 0) + 1);
	}
	const nestedRepeatCounts = new Map<string, number>();
	for (const m of members) {
		countSymbolsInRepeat(m, nestedRepeatCounts);
	}
	const existing = collectFieldNamesRuntime(inner);
	const sequenceCounters = new Map<string, number>();
	let changed = false;
	const newMembers = members.map((m, i) => {
		const t = targetByIdx[i];
		if (!t) return m;
		if (separatedListTail(members, i, symbols)) return m;
		let baseFieldName = t.name;
		if (t.name.startsWith('_')) {
			if (!supertypeNames.has(t.name)) return m;
			baseFieldName = t.name.slice(1);
		}
		if ((nestedRepeatCounts.get(t.name) ?? 0) > 0) return m;
		const directCount = directKindCounts.get(t.name) ?? 0;
		let fieldName = baseFieldName;
		if (directCount > 1) {
			const seqIdx = (sequenceCounters.get(t.name) ?? 0) + 1;
			sequenceCounters.set(t.name, seqIdx);
			fieldName = `${baseFieldName}${seqIdx}`;
		}
		if (existing.has(fieldName)) {
			reportSkip('symbol-to-field', ruleName, `field '${fieldName}' already exists`);
			return m;
		}
		existing.add(fieldName);
		changed = true;
		const fieldNode = makeField(fieldName, t.symbolRule);
		return t.wrap(fieldNode);
	});
	if (!changed) return rule;
	let result: Rule = { ...inner, members: newMembers } as Rule;
	for (let i = innerPrecStack.length - 1; i >= 0; i--) {
		result = withContent(innerPrecStack[i]!, result);
	}
	result = withContent(cursor, result);
	for (let i = outerPrecStack.length - 1; i >= 0; i--) {
		result = withContent(outerPrecStack[i]!, result);
	}
	return result;
}

function applyOptionalKeyword(ruleName: string, rule: Rule, ctx: EnrichCtx): Rule {
	const inner = unwrapPrec(rule);
	const claimed = isSeqType(inner.type) ? collectFieldNamesRuntime(inner) : new Set<string>();
	return walkOptionalKeyword(ruleName, rule, claimed, ctx) ?? rule;
}

function tryPromoteOptionalNode(
	ruleName: string,
	rule: Rule,
	claimedAtSeqLevel: Set<string>,
	ctx: EnrichCtx
): { matched: boolean; result: Rule | null } {
	const inner = optionalContentOf(rule);
	if (inner === undefined) return { matched: false, result: null };
	const replacement = tryPromoteInnerKeyword(ruleName, rule, inner, claimedAtSeqLevel, ctx);
	if (replacement !== null) return { matched: true, result: replacement };
	const innerRewritten = walkOptionalKeyword(ruleName, inner, claimedAtSeqLevel, ctx);
	if (innerRewritten !== null) {
		return { matched: true, result: withOptionalContent(rule, innerRewritten) };
	}
	return { matched: true, result: null };
}

function walkOptionalKeyword(
	ruleName: string,
	rule: Rule,
	claimedAtSeqLevel: Set<string>,
	ctx: EnrichCtx
): Rule | null {
	if (isSeqType(rule.type)) {
		const members = (rule as unknown as { members: Rule[] }).members;
		let changed = false;
		const newMembers = members.map((m) => {
			const out = walkOptionalKeyword(ruleName, m, claimedAtSeqLevel, ctx);
			if (out === null) return m;
			changed = true;
			return out;
		});
		return changed ? ({ ...rule, members: newMembers } as Rule) : null;
	}
	if (isChoiceType(rule.type)) {
		const promoted = tryPromoteOptionalNode(ruleName, rule, claimedAtSeqLevel, ctx);
		if (promoted.matched) return promoted.result;
		const members = (rule as unknown as { members: Rule[] }).members;
		let changed = false;
		const newMembers = members.map((m) => {
			const out = walkOptionalKeyword(ruleName, m, claimedAtSeqLevel, ctx);
			if (out === null) return m;
			changed = true;
			return out;
		});
		return changed ? ({ ...rule, members: newMembers } as Rule) : null;
	}
	const promoted = tryPromoteOptionalNode(ruleName, rule, claimedAtSeqLevel, ctx);
	if (promoted.matched) return promoted.result;
	if (isRepeatType(rule.type) || isFieldType(rule.type)) {
		const content = (rule as unknown as { content: Rule }).content;
		const out = walkOptionalKeyword(ruleName, content, claimedAtSeqLevel, ctx);
		if (out === null) return null;
		return withContent(rule, out);
	}
	if (isPrecWrapper(rule as { type: string })) {
		const content = (rule as unknown as { content: Rule }).content;
		const out = walkOptionalKeyword(ruleName, content, claimedAtSeqLevel, ctx);
		if (out === null) return null;
		return withContent(rule, out);
	}
	return null;
}

function tryPromoteInnerKeyword(
	ruleName: string,
	optionalRule: Rule,
	inner: Rule,
	claimed: Set<string>,
	ctx: EnrichCtx
): Rule | null {
	const innerNorm = normalizeMember(inner);
	if (!isStringType(innerNorm.type)) return null;
	const kw = innerNorm.value;
	if (typeof kw !== 'string' || !matchesWordShape(kw, ctx.wordMatcher)) return null;
	const fieldName = kw;
	if (claimed.has(fieldName)) {
		reportSkip('optional-keyword-prefix', ruleName, `field '${fieldName}' already exists`);
		return null;
	}
	claimed.add(fieldName);
	const symbolRef = registerKwRule(inner, fieldName, ctx.kwRules, ctx.rulesBag, ctx.ruleOrigins);
	if (symbolRef === null) {
		reportSkip(
			'optional-keyword-prefix',
			ruleName,
			`rule '${keywordRuleName(fieldName)}' already exists in base.grammar.rules with different content`
		);
		return null;
	}
	const fieldNode = makeField(fieldName, symbolRef);
	return withOptionalContent(optionalRule, fieldNode);
}

interface ElementSlot {
	readonly slot: string;
	readonly authoredSlot: boolean;
}

interface ClauseHoistCounter {
	opt: number;
	grp: number;
	arm: number;
	readonly supertypeNames?: ReadonlySet<string>;
	readonly elementChoices?: ReadonlyMap<string, ElementSlot>;
	readonly oneFieldArms?: ReadonlySet<string>;
}

function appendTrailingMemberToOptionalSeq(optSeqRule: Rule, trailingOptional: Rule): Rule {
	const seqBody = optionalSeqBodyOf(optSeqRule)!;
	const seqMembers = (seqBody as unknown as { members: Rule[] }).members;
	const newSeqBody = { ...seqBody, members: [...seqMembers, trailingOptional] } as Rule;
	return withOptionalContent(optSeqRule, newSeqBody);
}

interface InlineSeparatedListRun {
	info: SeparatedListBodyInfo;
	key: string;
	body: Rule;
	start: number;
	size: number;
}

function detectInlineSeparatedListRuns(members: Rule[], symbols: SymbolSource): InlineSeparatedListRun[] {
	const carriesRepeat = (m: Rule): boolean => {
		if (isRepeatType((m as { type?: string }).type)) return true;
		if (!isSeqType((m as { type?: string }).type)) return false;
		const inner = (m as unknown as { members?: Rule[] }).members;
		return Array.isArray(inner) && inner.some((im) => isRepeatType((im as { type?: string }).type));
	};
	const runs: InlineSeparatedListRun[] = [];
	let i = 0;
	while (i < members.length) {
		let consumed = 0;
		for (const size of [3, 2, 1]) {
			if (i + size > members.length || size === members.length) continue;
			const window = members.slice(i, i + size);
			if (!window.some(carriesRepeat)) continue;
			const synthetic =
				size === 1 && isSeqType((window[0] as { type?: string }).type)
					? window[0]!
					: ({ type: 'SEQ', members: window } as unknown as Rule);
			const info = separatedListBodyInfo(synthetic, symbols);
			if (info?.flankCarrying) {
				if (info.form === 'tail') {
					const repeatMember = window[0]!;
					const prev = i > 0 ? members[i - 1] : undefined;
					const prevIsPair =
						prev !== undefined &&
						ruleKey(prev as RuntimeRule) === ruleKey((repeatMember as { content?: RuntimeRule }).content!);
					if (typeEq((repeatMember as { type?: string }).type, 'REPEAT1') || prevIsPair) continue;
				}
				runs.push({ info, key: ruleKey(synthetic as RuntimeRule), body: synthetic, start: i, size });
				consumed = size;
				break;
			}
		}
		i += consumed || 1;
	}
	return runs;
}

function collectSeparatedListNameProposals(rules: Record<string, Rule>, symbols: SymbolSource): Map<string, number> {
	const keysByName = new Map<string, Set<string>>();
	const record = (info: SeparatedListBodyInfo, key: string) => {
		if (info.elementName === null) return;
		const plural = pluralizeFieldName(info.elementName);
		let keys = keysByName.get(plural);
		if (!keys) keysByName.set(plural, (keys = new Set()));
		keys.add(key);
	};
	const visit = (rule: Rule | undefined): void => {
		if (!rule || typeof rule !== 'object') return;
		const t = (rule as { type?: string }).type;
		if (typeof t !== 'string') return;
		if (isSeqType(t)) {
			const rawMembers = (rule as unknown as { members?: Rule[] }).members;
			if (Array.isArray(rawMembers)) {
				const members = absorbTrailingListSeparators(rawMembers, symbols) ?? rawMembers;
				const folded = members === rawMembers ? rule : ({ ...rule, members } as Rule);
				const whole = separatedListBodyInfo(folded, symbols);
				if (whole?.flankCarrying) {
					record(whole, ruleKey(folded as RuntimeRule));
				} else {
					for (const run of detectInlineSeparatedListRuns(members, symbols)) record(run.info, run.key);
				}
				for (const m of members) visit(m);
				return;
			}
		}
		const content = (rule as { content?: Rule }).content;
		if (content) visit(content);
		const members = (rule as { members?: Rule[] }).members;
		if (Array.isArray(members)) for (const m of members) visit(m);
	};
	for (const name of Object.keys(rules)) visit(rules[name]);
	return new Map([...keysByName].map(([name, keys]) => [name, keys.size]));
}

function promoteHiddenListRef(member: Rule, ctx: EnrichCtx): Rule {
	if (ctx.hoist === undefined) return member;
	const { rulesBag } = ctx;
	const { separatedListNameCounts, hiddenListPromotionNames } = ctx.hoist;
	if (!isSymbolType((member as { type?: string }).type)) return member;
	const name = (member as { name?: unknown }).name;
	if (typeof name !== 'string' || !name.startsWith('_')) return member;
	let visibleName = hiddenListPromotionNames.get(name);
	if (visibleName === undefined) {
		const body = rulesBag[name];
		if (!body || !isSeqType((body as { type?: string }).type)) return member;
		const info = separatedListBodyInfo(body, ctx.sourceSymbols);
		if (!info?.flankCarrying || info.form !== 'head') return member;
		const base = name.replace(/^_+/, '');
		const bare = listKindElementPlural(info, ctx.ruleOrigins);
		const candidates: string[] = [];
		if (bare !== null && separatedListNameCounts.get(bare) === 1) candidates.push(bare);
		if (bare !== null && base !== bare && !base.endsWith(`_${bare}`)) candidates.push(`${base}_${bare}`);
		candidates.push(base.endsWith('_elements') ? base : `${base}_elements`);
		visibleName = candidates.find((c) => !(c in rulesBag) && !(`_${c}` in rulesBag));
		if (visibleName === undefined) return member;
		hiddenListPromotionNames.set(name, visibleName);
	}
	return makeVisibleGroupAlias(member, visibleName);
}

function absorbTrailingListSeparators(members: Rule[], symbols: SymbolSource): Rule[] | null {
	let changed = false;
	const out: Rule[] = [];
	for (let i = 0; i < members.length; i++) {
		const cur = members[i]!;
		const next = members[i + 1];
		const sep = next ? listSeparatorOfOptionalSeq(cur, symbols) : null;
		if (sep !== null && optionalStringLiteral(next!) === sep) {
			out.push(appendTrailingMemberToOptionalSeq(cur, next!));
			i++;
			changed = true;
			continue;
		}
		out.push(cur);
	}
	return changed ? out : null;
}

function isLoneOptionalToken(optionalSeqBody: Rule): boolean {
	const body = unwrapPrec(optionalSeqBody);
	if (!isSeqType(body.type)) return false;
	const members = (body as unknown as { members: Rule[] }).members;
	if (members.length !== 2) return false;
	const [token, tail] = members as [Rule, Rule];
	if (!isStringType(token.type)) return false;
	const inner = optionalContentOf(tail);
	return inner !== undefined && isFieldType(unwrapPrec(inner).type);
}

function separatorFlanksIn(rule: Rule, members: Rule[], symbols: SymbolSource): ReadonlySet<Rule> {
	const whole = separatedListBodyInfo({ ...rule, members } as Rule, symbols);
	const lists = whole === null ? detectInlineSeparatedListRuns(members, symbols).map((run) => run.info) : [whole];
	return new Set(lists.flatMap((info) => info.flanks ?? []));
}

function applyClauseHoist(
	parentKind: string,
	rule: Rule,
	ctx: EnrichCtx,
	counter: ClauseHoistCounter,
	ambientPrecs: readonly Rule[] = [],
	enclosingFieldName?: string
): Rule {
	const { rulesBag } = ctx;
	const seqBody = optionalSeqBodyOf(rule);
	if (needsSentinel(seqBody ?? rule, ctx.zeroWidth)) return rule;
	const hoistedArm = inOnlyReachableArm(rule, ctx.sentinels, (arm) => applyClauseHoist(parentKind, arm, ctx, counter, ambientPrecs, enclosingFieldName));
	if (hoistedArm !== undefined) return hoistedArm;
	if (seqBody !== undefined) {
		const recursedSeqBody = applyClauseHoist(parentKind, seqBody, ctx, counter, ambientPrecs, enclosingFieldName);

		if (matchesEmpty(recursedSeqBody)) {
			counter.opt += 1;
			if (recursedSeqBody === seqBody) return rule;
			return withOptionalContent(rule, recursedSeqBody);
		} else if (isInlineSafe(recursedSeqBody, ctx.sourceSymbols)) {
			const name = clauseHoistSynthName(recursedSeqBody, parentKind, ctx, counter);
			if (name !== null) {
				ctx.shapes.record(isLoneOptionalToken(recursedSeqBody) ? 'lone-optional-token' : 'optional-sequence-inline', parentKind);
				const symbolRef = makeGroupLiftSymbol(rule, name);
				return withOptionalContent(rule, symbolRef);
			}
			return rule;
		} else {
			counter.opt += 1;
			const name = visibleGroupSynthName(recursedSeqBody, parentKind, ctx, counter, ambientPrecs, enclosingFieldName);
			if (name !== null) {
				ctx.shapes.record(isLoneOptionalToken(recursedSeqBody) ? 'lone-optional-token' : 'optional-sequence-visible', parentKind);
				const groupRef = makeGroupLiftSymbol(rule, name);
				return withOptionalContent(rule, groupRef);
			}
			if (recursedSeqBody === seqBody) return rule;
			return withOptionalContent(rule, recursedSeqBody);
		}
	}

	{
		const inner = optionalContentOf(rule);
		if (inner !== undefined) {
			const recursed = applyClauseHoist(parentKind, inner, ctx, counter, ambientPrecs, enclosingFieldName);
			const promoted = isLabelledSlotChoice(recursed) ? null : mintStructuredChoiceArm(
				recursed,
				parentKind,
				ctx,
				counter,
				new Set(),
				ambientPrecs,
				enclosingFieldName
			);
			if (promoted !== null) ctx.shapes.record('structured-choice-arm', parentKind);
			const final = promoted ?? recursed;
			if (final === inner) return rule;
			return withOptionalContent(rule, final);
		}
	}

	if (choicesAreListPositions(separatedListBodyInfo(rule, ctx.sourceSymbols))) return rule;

	if (isSeqType(rule.type)) {
		const rawMembers = (rule as unknown as { members?: Rule[] }).members;
		if (!Array.isArray(rawMembers)) return rule;
		const absorbed = absorbTrailingListSeparators(rawMembers, ctx.sourceSymbols);
		const members = absorbed ?? rawMembers;
		let changed = absorbed !== null;
		if (absorbed !== null) ctx.shapes.record('trailing-list-separator', parentKind);
		const flanks = separatorFlanksIn(rule, members, ctx.sourceSymbols);
		const newMembers = members.map((m) => {
			if (flanks.has(m)) return m;
			let out = applyClauseHoist(parentKind, m, ctx, counter, ambientPrecs);
			out = notedHiddenListRef(out, ctx, parentKind);
			if (out !== m) changed = true;
			return out;
		});
		if (ctx.hoist !== undefined && separatedListBodyInfo({ ...rule, members: newMembers } as Rule, ctx.sourceSymbols) === null) {
			const runs = detectInlineSeparatedListRuns(newMembers, ctx.sourceSymbols);
			for (let r = runs.length - 1; r >= 0; r--) {
				const run = runs[r]!;
				const isTail = run.info.form === 'tail';
				const seqFn = nativeRuleFn<(...m: unknown[]) => Rule>('seq');
				const repeatFn = nativeRuleFn<(r: unknown) => Rule>('repeat');
				const optionalFn = nativeRuleFn<(r: unknown) => Rule>('optional', 'opt');
				const body = isTail
					? seqFn(
							run.info.element,
							repeatFn(seqFn(run.info.separatorRule, run.info.element)),
							optionalFn(run.info.separatorRule)
						)
					: seqFn(...run.info.flatMembers);
				const name = visibleGroupSynthName(body, parentKind, ctx, counter, ambientPrecs);
				if (name === null) continue;
				ctx.shapes.record('inline-list-run', parentKind);
				const groupRef = makeGroupLiftSymbol(body, name);
				const replacement = isTail ? optionalFn(groupRef) : groupRef;
				newMembers.splice(run.start, run.size, replacement);
				changed = true;
			}
		}
		return changed ? ({ ...rule, members: newMembers } as Rule) : rule;
	}

	if (isChoiceType(rule.type)) {
		let choiceRule = rule;
		const permutationChoice = isPermutationChoice(rule, rulesBag, ctx.kwRules, ctx.wordMatcher);
		const selfFold = selfReferentialFoldOf(parentKind, rule) !== undefined;
		if (permutationChoice) {
			choiceRule = ctx.shapes.noted('permutation-arm-keyword', parentKind, rule, promotePermutationArmKeywords(rule, ctx));
		}
		const members = (choiceRule as unknown as { members?: Rule[] }).members;
		if (!Array.isArray(members)) return rule;
		const leadingNameCounts = new Map<string, number>();
		for (const m of members) {
			const name = armLeadingSymbolName(m, rulesBag);
			if (name !== undefined) leadingNameCounts.set(name, (leadingNameCounts.get(name) ?? 0) + 1);
		}
		const collidingLeadingNames = new Set<string>();
		for (const [name, count] of leadingNameCounts) {
			if (count >= 2) collidingLeadingNames.add(name);
		}
		let changed = false;
		const elementSlot = counter.elementChoices?.get(ruleKey(choiceRule as RuntimeRule));
		const supertypeName = elementSlot === undefined ? undefined : elementSupertypeName(parentKind, elementSlot.slot);
		const armParent = supertypeName ?? parentKind;
		const armCounter = supertypeName === undefined ? counter : { opt: 0, grp: 0, arm: 0, supertypeNames: counter.supertypeNames };
		const fieldRoutedArms = elementSlot === undefined ? [] : partitionChoiceArms<Rule>({ members }, dslArmStage).degenerateNamedArms;
		let lifted = false;
		const newMembers = members.map((m) => {
			const out = applyClauseHoist(parentKind, m, ctx, counter, ambientPrecs);
			const literalOnlySplit = members.some((sib) => sib !== m && armsDifferOnlyByLiteralChoice(out, sib, ctx.sourceSymbols, ctx.kwRules));
			const structured =
				permutationChoice || literalOnlySplit || selfFold || counter.oneFieldArms?.has(ruleKey(m as RuntimeRule)) === true
					? null
					: mintStructuredChoiceArm(out, armParent, ctx, armCounter, collidingLeadingNames, ambientPrecs);
			const routed = structured !== null || permutationChoice || literalOnlySplit || selfFold || !fieldRoutedArms.includes(m)
				? null
				: mintFieldRoutedArm(out, armParent, ctx, armCounter, ambientPrecs);
			if (structured !== null) ctx.shapes.record('structured-choice-arm', parentKind);
			if (routed !== null) ctx.shapes.record('field-routed-choice-arm', parentKind);
			const promoted = structured ?? routed;
			if (promoted !== null) lifted = true;
			const final = notedHiddenListRef(promoted ?? out, ctx, parentKind);
			if (final !== m) changed = true;
			return final;
		});
		const hoistedChoice = changed || choiceRule !== rule ? ({ ...choiceRule, members: newMembers } as Rule) : rule;
		if (elementSlot === undefined || supertypeName === undefined || !lifted) return hoistedChoice;
		ctx.shapes.record('element-choice-supertype', parentKind);
		return makeGroupLiftSymbol(rule, registerElementSupertype(hoistedChoice, supertypeName, elementSlot, ctx));
	}

	if (isRepeatType(rule.type) || isPrecWrapper(rule as { type: string })) {
		const content = (rule as unknown as { content?: Rule }).content;
		if (!content) return rule;
		const innerAmbientPrecs = isPrecWrapper(rule as { type: string }) ? [...ambientPrecs, rule] : ambientPrecs;
		const newContent = applyClauseHoist(parentKind, content, ctx, counter, innerAmbientPrecs, enclosingFieldName);
		if (isRepeatType(rule.type) && isMultiSlotRepeatElement(newContent, ctx.sourceSymbols)) {
			const name = visibleGroupSynthName(newContent, parentKind, ctx, counter, ambientPrecs, enclosingFieldName);
			if (name !== null) {
				ctx.shapes.record('multi-slot-repeat-element', parentKind);
				return withContent(rule, makeGroupLiftSymbol(newContent, name));
			}
		}
		if (newContent === content) return rule;
		return withContent(rule, newContent);
	}

	if (isFieldType(rule.type)) {
		const content = (rule as unknown as { content?: Rule }).content;
		if (!content || isOverrideField(rule)) return rule;
		const newContent = applyClauseHoist(
			parentKind,
			content,
			ctx.insideField(),
			counter,
			ambientPrecs,
			(rule as unknown as { name: string }).name
		);
		if (newContent === content) return rule;
		return withContent(rule, newContent);
	}

	return rule;
}

function notedHiddenListRef(member: Rule, ctx: EnrichCtx, parentKind: string): Rule {
	return ctx.shapes.noted('hidden-list-reference', parentKind, member, promoteHiddenListRef(member, ctx));
}

function clauseHoistSynthName(
	seqBody: Rule,
	parentKind: string,
	ctx: EnrichCtx,
	counter: ClauseHoistCounter
): string | null {
	const { clauseDedupeMap: dedupeMap, rulesBag, clauseGroupRules, ruleOrigins } = ctx;
	const key = ruleKey(seqBody as RuntimeRule);
	const existing = dedupeMap[key];
	if (existing !== undefined) {
		if (!(existing in clauseGroupRules)) clauseGroupRules[existing] = seqBody;
		recordMintOwner(ruleOrigins, existing, 'hidden-subsequence', parentKind);
		return existing;
	}
	counter.opt += 1;
	const name = hiddenSubsequenceName(parentKind, counter.opt);
	if (name in rulesBag) {
		process.stderr.write(
			`enrich: clause-hoist skipped for '${parentKind}' — rule '${name}' already exists in base.grammar.rules\n`
		);
		return null;
	}
	dedupeMap[key] = name;
	clauseGroupRules[name] = seqBody;
	recordMintOwner(ruleOrigins, name, 'hidden-subsequence', parentKind);
	return name;
}

function promoteExistingHiddenRuleName(
	existingHiddenName: string,
	parentKind: string,
	ctx: EnrichCtx,
	counter: ClauseHoistCounter,
	flavor: 'group' | 'arm' = 'group'
): { visibleName: string } | null {
	const { groupDedupeMap, rulesBag } = ctx;
	const existing = groupDedupeMap[existingHiddenName];
	if (existing !== undefined) return { visibleName: existing };
	const natural = existingHiddenName.replace(/^_+/, '');
	if (natural.length > 0 && !(natural in rulesBag)) {
		groupDedupeMap[existingHiddenName] = natural;
		return { visibleName: natural };
	}
	const ordinal = flavor === 'arm' ? ++counter.arm : ++counter.grp;
	const visibleName = `${parentKind.replace(/^_+/, '')}_${flavor}${ordinal}`;
	if (visibleName in rulesBag) {
		process.stderr.write(
			`enrich: visible-group promotion skipped for '${parentKind}' — rule '${visibleName}' already exists in base.grammar.rules\n`
		);
		return null;
	}
	groupDedupeMap[existingHiddenName] = visibleName;
	return { visibleName };
}

function promotePermutationArmKeywords(choiceRule: Rule, ctx: EnrichCtx): Rule {
	const members = (choiceRule as unknown as { members: Rule[] }).members;
	let changed = false;
	const newMembers = members.map((arm) => {
		if (!isSeqType((arm as { type?: string }).type as string)) return arm;
		const seqMembers = (arm as unknown as { members: Rule[] }).members;
		let armChanged = false;
		const newSeq = seqMembers.map((m) => {
			const norm = normalizeMember(m);
			if (!isStringType(norm.type) || typeof norm.value !== 'string') return m;
			if (!matchesWordShape(norm.value, ctx.wordMatcher)) return m;
			const fieldName = norm.value;
			const symbolRef = registerKwRule(m, fieldName, ctx.kwRules, ctx.rulesBag, ctx.ruleOrigins);
			if (symbolRef === null) return m;
			armChanged = true;
			return makeField(fieldName, symbolRef);
		});
		if (!armChanged) return arm;
		changed = true;
		return { ...arm, members: newSeq } as Rule;
	});
	return changed ? ({ ...choiceRule, members: newMembers } as Rule) : choiceRule;
}

function isLabelledSlotChoice(rule: Rule): boolean {
	const core = dslArmStage.unwrap(rule as AnyRule);
	if (core.type !== CHOICE) return false;
	const members = core.members;
	return !armTopologies(partitionChoiceArms<AnyRule>({ members }, dslArmStage)).has('structured') && members.some((m) => degenerateArmFieldName(m, dslArmStage) !== undefined);
}

function isBareWordReference(name: string, body: Rule, word: string | null): boolean {
	const shaped = body as { type?: string; name?: string };
	return word !== null && (name === word || (isSymbolType(shaped.type as string) && shaped.name === word));
}

function mintStructuredChoiceArm(
	arm: Rule,
	parentKind: string,
	ctx: EnrichCtx,
	counter: ClauseHoistCounter,
	collidingLeadingNames: ReadonlySet<string>,
	ambientPrecs: readonly Rule[] = [],
	enclosingFieldName?: string
): Rule | null {
	const { rulesBag, clauseGroupRules, ruleOrigins } = ctx;
	const t = (arm as { type?: string }).type;
	if (typeof t !== 'string' || needsSentinel(arm, ctx.zeroWidth)) return null;
	if (armStartsWithSymbol(arm, collidingLeadingNames, rulesBag)) return null;

	if (isPrecWrapper(arm as { type: string })) {
		const content = (arm as { content?: Rule }).content;
		if (!content) return null;
		const minted = mintStructuredChoiceArm(
			content,
			parentKind,
			ctx,
			counter,
			collidingLeadingNames,
			[...ambientPrecs, arm],
			enclosingFieldName
		);
		if (!minted) return null;
		return withContent(arm, minted);
	}

	if (isSymbolType(t)) {
		const name = (arm as { name?: string }).name;
		if (typeof name !== 'string' || !name.startsWith('_')) return null;
		if (Object.hasOwn(clauseGroupRules, name) || ctx.isPriorMint(name)) return null;
		const body = rulesBag[name];
		if (!body || matchesEmpty(body) || isInlineSafe(body, ctx.sourceSymbols) || isBareWordReference(name, body, ctx.word)) return null;
		if (mintAddsNodeLevel(body, counter.supertypeNames?.has(name) === true) || coveredByAuthoredGroup(body, ctx)) return null;
		const promoted = promoteExistingHiddenRuleName(name, parentKind, ctx, counter, 'arm');
		if (!promoted) return null;
		rulesBag[name] = withHoistedAnnotation(body);
		ruleOrigins.set(name, { kind: 'promoted-group', visibleName: promoted.visibleName });
		return makeVisibleGroupAlias(arm, promoted.visibleName);
	}

	if (isSeqType(t) || isChoiceType(t)) {
		if (matchesEmpty(arm) || isInlineSafe(arm, ctx.sourceSymbols)) return null;
		if (isSupertypeLike(arm)) return null;
		if (isPermutationChoice(arm, rulesBag, ctx.kwRules, ctx.wordMatcher)) return null;
		const minted = visibleGroupSynthName(arm, parentKind, ctx, counter, ambientPrecs, enclosingFieldName, 'arm');
		if (minted === null) return null;
		return makeGroupLiftSymbol(arm, minted);
	}

	return null;
}

function singularFieldName(name: string): string {
	if (name.endsWith('ies')) return `${name.slice(0, -3)}y`;
	return name.endsWith('s') ? name.slice(0, -1) : name;
}

function elementSupertypeName(parentKind: string, slot: string): string {
	return `_${parentKind.replace(/^_+/, '')}_${singularFieldName(slot)}`;
}

function elementSlotName(
	element: Rule,
	site: 'list' | 'separated' | 'repeat',
	ruleOrigins: ReadonlyMap<string, EnrichRuleOrigin>
): string {
	if (site === 'list') return 'item';
	return (
		elementSupertypeOrigin(element, ruleOrigins)?.slot ??
		(site === 'separated' ? deriveElementFieldName(element) : 'elements')
	);
}

function authoredFieldAt(authoredSites: readonly AuthoredFieldSite[], path: readonly number[]): string | undefined {
	return authoredSites.find((site) => site.path.length === path.length && site.path.every((step, i) => step === path[i]))?.name;
}

function oneFieldArmsOf(rule: Rule, authoredSites: readonly AuthoredFieldSite[]): ReadonlySet<string> {
	const held = new Set<string>();
	const declined = new Set<string>();
	const everyPositionFielded = (node: AnyRule, path: readonly number[]): boolean => {
		if (authoredFieldAt(authoredSites, path) !== undefined) return true;
		const core = unwrapPrec(node) as AnyRule;
		switch (core.type) {
			case FIELD:
				return true;
			case REPEAT:
			case REPEAT1:
			case OPTIONAL:
				return everyPositionFielded((core as { content: AnyRule }).content, [...path, 0]);
			case SEQ:
			case CHOICE: {
				const held = core.members.map((m, i) => ({ m, i })).filter(({ m }) => !isBlank(m));
				return held.length > 0 && held.every(({ m, i }) => everyPositionFielded(m, [...path, i]));
			}
			default:
				return false;
		}
	};
	const fieldNamesIn = (node: AnyRule, path: readonly number[], names: Set<string>): Set<string> => {
		const authored = authoredFieldAt(authoredSites, path);
		if (authored !== undefined) names.add(authored);
		const core = unwrapPrec(node) as AnyRule;
		switch (core.type) {
			case FIELD:
				names.add(core.name);
				return fieldNamesIn((core as { content: AnyRule }).content, [...path, 0], names);
			case REPEAT:
			case REPEAT1:
			case OPTIONAL:
				return fieldNamesIn((core as { content: AnyRule }).content, [...path, 0], names);
			case SEQ:
			case CHOICE:
				core.members.forEach((m, i) => fieldNamesIn(m, [...path, i], names));
				return names;
			default:
				return names;
		}
	};
	const armField = (arm: AnyRule, path: readonly number[]): string | undefined => {
		if (!everyPositionFielded(arm, path)) return undefined;
		const names = fieldNamesIn(arm, path, new Set());
		return names.size === 1 ? [...names][0] : undefined;
	};
	const walk = (node: AnyRule, path: readonly number[]): void => {
		if (isPrecWrapper(node)) {
			walk((node as { content: AnyRule }).content, path);
			return;
		}
		switch (node.type) {
			case CHOICE: {
				const arms = node.members.map((arm, i) => ({ arm, path: [...path, i] })).filter(({ arm }) => !isBlank(arm));
				const fields = new Set(arms.map(({ arm, path: at }) => armField(arm, at)));
				const oneList = fields.size === 1 && !fields.has(undefined);
				for (const { arm } of arms) {
					if ((unwrapPrec(arm) as AnyRule).type === SEQ) (oneList ? held : declined).add(ruleKey(arm as RuntimeRule));
				}
				node.members.forEach((m, i) => walk(m, [...path, i]));
				return;
			}
			case SEQ:
				node.members.forEach((m, i) => walk(m, [...path, i]));
				return;
			case REPEAT:
			case REPEAT1:
			case OPTIONAL:
			case FIELD:
				walk((node as { content: AnyRule }).content, [...path, 0]);
				return;
			default:
				return;
		}
	};
	walk(rule as AnyRule, []);
	for (const key of declined) held.delete(key);
	return held;
}

function elementChoiceSlots(
	rule: Rule,
	authoredSites: readonly AuthoredFieldSite[],
	ruleOrigins: ReadonlyMap<string, EnrichRuleOrigin>
): ReadonlyMap<string, ElementSlot> {
	const slots = new Map<string, ElementSlot>();
	const authoredAt = (path: readonly number[]): string | undefined => authoredFieldAt(authoredSites, path);
	const walk = (node: AnyRule, path: readonly number[], repeat: { readonly path: readonly number[]; readonly separated: boolean } | undefined): void => {
		if (isPrecWrapper(node)) {
			walk((node as { content: AnyRule }).content, path, repeat);
			return;
		}
		switch (node.type) {
			case CHOICE: {
				const optional = optionalContentOf(node);
				const dispatch = optional === undefined ? node : optional.type === CHOICE && !node.members.includes(optional) ? optional : undefined;
				if (dispatch !== undefined && repeat !== undefined && isTopologyMixed(partitionChoiceArms(dispatch, dslArmStage))) {
					const authored = authoredAt(repeat.path) ?? authoredAt([...repeat.path, 0]);
					const found: ElementSlot = { slot: authored ?? elementSlotName(dispatch as Rule, repeat.separated ? 'separated' : 'repeat', ruleOrigins), authoredSlot: authored !== undefined };
					const key = ruleKey(dispatch as RuntimeRule);
					const known = slots.get(key);
					if (known !== undefined && known.slot !== found.slot) {
						throw new Error(`enrich: one element choice sits in two slots, '${known.slot}' and '${found.slot}'`);
					}
					slots.set(key, found);
				}
				node.members.forEach((m, i) => walk(m, [...path, i], repeat));
				return;
			}
			case SEQ:
				node.members.forEach((m, i) => walk(m, [...path, i], repeat === undefined ? undefined : { path: repeat.path, separated: true }));
				return;
			case REPEAT:
			case REPEAT1:
				walk(node.content, [...path, 0], { path, separated: false });
				return;
			case OPTIONAL:
			case FIELD:
				walk((node as { content: AnyRule }).content, [...path, 0], repeat);
				return;
			default:
				return;
		}
	};
	walk(rule as AnyRule, [], undefined);
	return slots;
}

function registerElementSupertype(body: Rule, name: string, slot: ElementSlot, ctx: EnrichCtx): string {
	const { groupDedupeMap, rulesBag, clauseGroupRules, ruleOrigins } = ctx;
	const key = ruleKey(body as RuntimeRule);
	const shared = groupDedupeMap[key];
	if (shared !== undefined) {
		const origin = ruleOrigins.get(shared);
		if (origin?.kind !== 'element-supertype' || origin.slot !== slot.slot) {
			throw new Error(`enrich: the element choice of '${name}' is already minted as '${shared}' for another slot`);
		}
		return shared;
	}
	if (name in rulesBag || name in clauseGroupRules) throw new Error(`enrich: element supertype '${name}' collides with an existing rule`);
	groupDedupeMap[key] = name;
	clauseGroupRules[name] = body;
	ruleOrigins.set(name, { kind: 'element-supertype', ...slot });
	return name;
}

function mintFieldRoutedArm(
	arm: Rule,
	parentKind: string,
	ctx: EnrichCtx,
	counter: ClauseHoistCounter,
	ambientPrecs: readonly Rule[] = []
): Rule | null {
	if (isPrecWrapper(arm as { type: string })) {
		const content = (arm as { content?: Rule }).content;
		if (!content) return null;
		const minted = mintFieldRoutedArm(content, parentKind, ctx, counter, [...ambientPrecs, arm]);
		return minted && withContent(arm, minted);
	}
	const fieldName = dslArmStage.fieldName(arm as AnyRule);
	if (fieldName === undefined || matchesEmpty(arm)) return null;
	const minted = visibleGroupSynthName(arm, parentKind, ctx, counter, ambientPrecs, fieldName, 'arm');
	return minted === null ? null : makeGroupLiftSymbol(arm, minted);
}

type BlankRule = { readonly type: 'BLANK' };

function fieldOwnerPrefixedLists(
	owner: string,
	rule: Rule,
	slots: ReadonlyMap<string, string>,
	authoredSites: readonly AuthoredFieldSite[]
): Rule {
	if (slots.size === 0) return rule;
	const taken = new Set(authoredSites.map((site) => site.name));
	collectAllFieldNamesDeep(rule, taken);
	const authoredAbove = (path: readonly number[]): boolean =>
		authoredSites.some((site) => site.path.length <= path.length && site.path.every((step, i) => step === path[i]));
	const walk = (node: AnyRule | BlankRule, path: readonly number[]): AnyRule | BlankRule => {
		switch (node.type) {
			case 'PREC':
			case 'PREC_LEFT':
			case 'PREC_RIGHT':
			case 'PREC_DYNAMIC':
			case 'RESERVED': {
				const walked = walk(node.content, path);
				return walked === node.content ? node : (withContent(node as object, walked as Rule) as AnyRule);
			}
			case SYMBOL: {
				const slot = slots.get(node.name);
				if (slot === undefined || authoredAbove(path)) return node;
				if (taken.has(slot)) {
					reportSkip('list-slot-name', owner, `'${slot}' is already a slot of the owner; the reference to '${node.name}' keeps the name its kind gives it`);
					return node;
				}
				return makeField(slot, node as Rule) as AnyRule;
			}
			case CHOICE:
			case SEQ: {
				const members = node.members.map((member, i) => walk(member, [...path, i]));
				return members.every((member, i) => member === node.members[i]) ? node : ({ ...node, members } as AnyRule);
			}
			case REPEAT:
			case REPEAT1:
			case OPTIONAL: {
				const walked = walk(node.content, [...path, 0]);
				return walked === node.content ? node : (withContent(node as object, walked as Rule) as AnyRule);
			}
			case FIELD:
			case ALIAS:
			case TOKEN:
			case IMMEDIATE_TOKEN:
			case STRING:
			case PATTERN:
			case SUPERTYPE:
			case INDENT:
			case DEDENT:
			case NEWLINE:
			case EOF:
			case 'BLANK':
				return node;
			default:
				return assertNever(node);
		}
	};
	return walk(rule as AnyRule, []) as Rule;
}

function makeGroupLiftSymbol(_referenceRule: Rule, name: string): Rule {
	const symbol = nativeRuleFn<(n: string) => Rule>('symbol', 'sym');
	const base = symbol(name);
	return withOwnAnnotations(base, { symbolSource: 'group-lift' }) as unknown as Rule;
}

function makeVisibleGroupAlias(symbolRef: Rule, name: string): Rule {
	const aliasFn = nativeRuleFn<(r: unknown, v: unknown) => Rule>('alias');
	const symbol = nativeRuleFn<(n: string) => Rule>('symbol', 'sym');
	return withOwnAnnotations(aliasFn(symbolRef, symbol(name)), { aliasSource: 'visible-group' });
}

function synthesizeFieldEnumRules(rules: Record<string, Rule>, ruleOrigins: Map<string, EnrichRuleOrigin>): void {
	const fieldOccurrences = collectFieldEnumOccurrences(rules);
	const conflictingSites = collectConflictingFieldEnumSites(fieldOccurrences);
	const memberKeyToCanonicalName = buildCanonicalEnumNames(fieldOccurrences, rules);

	const rewrites = new Map<string, Rule>();
	const newRules = new Map<string, Rule>();
	const owners = new Map<string, string[]>();
	const sweep: FieldEnumSweepState = { rules, newRules, memberKeyToCanonicalName, conflictingSites, owners };
	for (const [parentKind, rule] of Object.entries(rules)) {
		const rewritten = rewriteFieldEnums(rule, parentKind, sweep);
		if (rewritten !== rule) rewrites.set(parentKind, rewritten);
	}

	for (const [kind, newRule] of rewrites) {
		rules[kind] = newRule;
	}
	for (const [kindName, enumRule] of newRules) {
		if (!rules[kindName]) {
			rules[kindName] = enumRule;
			for (const owner of owners.get(kindName) ?? []) recordMintOwner(ruleOrigins, kindName, 'field-enum', owner);
		}
	}
}

interface FieldEnumOccurrence {
	readonly parentKind: string;
	readonly fieldName: string;
	readonly memberKey: string;
	readonly members: StringRule[];
}

function collectFieldEnumOccurrences(rules: Record<string, Rule>): FieldEnumOccurrence[] {
	const occurrences: FieldEnumOccurrence[] = [];
	for (const [parentKind, rule] of Object.entries(rules)) {
		walkFieldEnums(rule, rules, parentKind, occurrences);
	}
	return occurrences;
}

function walkFieldEnums(rule: Rule, rules: Record<string, Rule>, parentKind: string, out: FieldEnumOccurrence[]): void {
	switch (rule.type as string) {
		case 'FIELD': {
			if (isOverrideField(rule)) return;
			const fieldRule = rule as unknown as { name: string; content: Rule };
			const enumContent = peelRepeatWrapper(fieldRule.content);
			const members = resolveToEnumMembers(enumContent, rules);
			if (members !== null && members.length > 0) {
				const memberKey = buildEnumMemberKey(members);
				out.push({ parentKind, fieldName: fieldRule.name, memberKey, members });
			}
			walkFieldEnums(fieldRule.content, rules, parentKind, out);
			return;
		}
		case 'SEQ':
		case 'CHOICE':
			for (const m of (rule as unknown as { members: Rule[] }).members) walkFieldEnums(m, rules, parentKind, out);
			return;
		case 'OPTIONAL':
		case 'REPEAT':
		case 'REPEAT1':
			walkFieldEnums((rule as unknown as { content: Rule }).content, rules, parentKind, out);
			return;
		default:
			return;
	}
}

function buildCanonicalEnumNames(occurrences: FieldEnumOccurrence[], rules: Record<string, Rule>): Map<string, string> {
	const byKey = new Map<string, FieldEnumOccurrence[]>();
	for (const occ of occurrences) {
		let group = byKey.get(occ.memberKey);
		if (!group) {
			group = [];
			byKey.set(occ.memberKey, group);
		}
		group.push(occ);
	}

	const existingNameCandidatesByMemberKey = new Map<string, string[]>();
	for (const [name, rule] of Object.entries(rules)) {
		const resolved = resolveToEnumMembersOneLevelDeep(rule);
		if (resolved === null) continue;
		const key = buildEnumMemberKey(resolved);
		let candidates = existingNameCandidatesByMemberKey.get(key);
		if (!candidates) {
			candidates = [];
			existingNameCandidatesByMemberKey.set(key, candidates);
		}
		candidates.push(name);
	}
	const existingRuleNameByMemberKey = new Map<string, string>();
	for (const [key, candidates] of existingNameCandidatesByMemberKey) {
		existingRuleNameByMemberKey.set(key, candidates.sort()[0]!);
	}

	const result = new Map<string, string>();
	const groups = Array.from(byKey.entries()).map(([memberKey, group], index) => {
		const first = group[0]!;
		const candidate = deriveCandidateName(group, existingRuleNameByMemberKey, first);
		return { memberKey, group, first, index, ...candidate };
	});

	groups.sort((a, b) => a.priority - b.priority || a.index - b.index);

	const claimedNames = new Set<string>();
	for (const group of groups) {
		const chosenName = claimUniqueEnumName(group.name, rules, group.memberKey, claimedNames);
		claimedNames.add(chosenName);
		result.set(group.memberKey, chosenName);
	}

	return result;
}

function fallbackName(occ: FieldEnumOccurrence): string {
	return `_${occ.parentKind}_${occ.fieldName}`;
}

function fieldEnumSiteKey(parentKind: string, fieldName: string): string {
	return `${parentKind} ${fieldName}`;
}

function collectConflictingFieldEnumSites(occurrences: readonly FieldEnumOccurrence[]): ReadonlySet<string> {
	const memberKeysBySite = new Map<string, Set<string>>();
	for (const occ of occurrences) {
		const siteKey = fieldEnumSiteKey(occ.parentKind, occ.fieldName);
		let keys = memberKeysBySite.get(siteKey);
		if (!keys) {
			keys = new Set<string>();
			memberKeysBySite.set(siteKey, keys);
		}
		keys.add(occ.memberKey);
	}
	const conflicting = new Set<string>();
	for (const [siteKey, keys] of memberKeysBySite) {
		if (keys.size > 1) conflicting.add(siteKey);
	}
	return conflicting;
}

function claimUniqueEnumName(
	baseName: string,
	rules: Record<string, Rule>,
	memberKey: string,
	claimedNames: ReadonlySet<string>
): string {
	if (!claimedNames.has(baseName) && canReuseExistingEnumName(baseName, rules, memberKey)) {
		return baseName;
	}
	const slug = enumMemberKeySlug(memberKey);
	let candidate = `${baseName}__${slug}`;
	let attempt = 2;
	while (
		claimedNames.has(candidate) ||
		(!canReuseExistingEnumName(candidate, rules, memberKey) && Object.prototype.hasOwnProperty.call(rules, candidate))
	) {
		candidate = `${baseName}__${slug}_${attempt}`;
		attempt++;
	}
	return candidate;
}

function canReuseExistingEnumName(name: string, rules: Record<string, Rule>, memberKey: string): boolean {
	const existing = rules[name];
	if (existing === undefined) return true;
	const members = resolveToEnumMembersOneLevelDeep(existing);
	if (members === null) return false;
	return buildEnumMemberKey(members) === memberKey;
}

function buildEnumMemberKey(members: readonly StringRule[]): string {
	return [...members]
		.map((m) => m.value)
		.sort()
		.join(',');
}

function enumMemberKeySlug(memberKey: string): string {
	return memberKey
		.split(',')
		.map((member) => {
			const encoded = Array.from(member)
				.map((ch) => (/[A-Za-z0-9]/.test(ch) ? ch.toLowerCase() : `x${ch.codePointAt(0)!.toString(16)}`))
				.join('');
			return encoded.length > 0 ? encoded : 'empty';
		})
		.join('__');
}

function deriveCandidateName(
	group: FieldEnumOccurrence[],
	existingRuleNameByMemberKey: ReadonlyMap<string, string>,
	first: FieldEnumOccurrence
): { name: string; priority: number } {
	const existingName = existingRuleNameByMemberKey.get(first.memberKey);
	if (existingName !== undefined) {
		if (existingName !== first.fieldName && !process.env.SMTREE_QUIET) {
			process.stdout.write(
				`enrich: field '${first.fieldName}' on '${first.parentKind}' reuses existing rule '${existingName}' (identical member set) instead of minting a new one\n`
			);
		}
		return { name: existingName, priority: 0 };
	}

	const allSameFieldName = group.every((o) => o.fieldName === first.fieldName);
	if (allSameFieldName) {
		const distinctParents = new Set(group.map((o) => o.parentKind)).size;
		if (distinctParents >= 2) {
			return { name: `_${first.fieldName}`, priority: 2 };
		}
	}

	return { name: fallbackName(first), priority: 3 };
}

interface FieldEnumSweepState {
	readonly rules: Record<string, Rule>;
	readonly newRules: Map<string, Rule>;
	readonly memberKeyToCanonicalName: Map<string, string>;
	readonly conflictingSites: ReadonlySet<string>;
	readonly owners: Map<string, string[]>;
}

function rewriteFieldEnums(rule: Rule, parentKind: string, sweep: FieldEnumSweepState): Rule {
	const { rules, newRules, memberKeyToCanonicalName, conflictingSites } = sweep;
	const recurse = (r: Rule): Rule => rewriteFieldEnums(r, parentKind, sweep);

	switch (rule.type as string) {
		case 'FIELD': {
			if (isOverrideField(rule)) return rule;
			const fieldRule = rule as unknown as { name: string; content: Rule; annotations?: unknown };
			const synthesized = conflictingSites.has(fieldEnumSiteKey(parentKind, fieldRule.name))
				? null
				: tryExtractFieldEnum(fieldRule.content, rules, memberKeyToCanonicalName);
			if (synthesized !== null) {
				const { enumKindName, synthesizedRule, replacementContent } = synthesized;
				if (!newRules.has(enumKindName)) {
					newRules.set(enumKindName, synthesizedRule);
				}
				const owners = sweep.owners.get(enumKindName) ?? [];
				if (!owners.includes(parentKind)) sweep.owners.set(enumKindName, [...owners, parentKind]);
				return {
					type: 'FIELD',
					name: fieldRule.name,
					content: replacementContent,
					...(fieldRule.annotations === undefined ? {} : { annotations: fieldRule.annotations })
				} as unknown as Rule;
			}
			const newContent = recurse(fieldRule.content);
			if (newContent === fieldRule.content) return rule;
			return { ...rule, content: newContent } as unknown as Rule;
		}
		case 'SEQ':
		case 'CHOICE': {
			const members = (rule as unknown as { members: Rule[] }).members;
			const newMembers = members.map(recurse);
			if (newMembers.every((m, i) => m === members[i])) return rule;
			return { ...rule, members: newMembers } as unknown as Rule;
		}
		case 'OPTIONAL':
		case 'REPEAT':
		case 'REPEAT1': {
			const content = (rule as unknown as { content: Rule }).content;
			const newContent = recurse(content);
			if (newContent === content) return rule;
			return { ...rule, content: newContent } as unknown as Rule;
		}
		default:
			return rule;
	}
}

function tryExtractFieldEnum(
	content: Rule,
	rules: Record<string, Rule>,
	memberKeyToCanonicalName: Map<string, string>
): { enumKindName: string; synthesizedRule: Rule; replacementContent: Rule } | null {
	const contentType = content.type as string;
	const repeatWrapperType = contentType === 'REPEAT' || contentType === 'REPEAT1' ? contentType : null;
	const innerContent = repeatWrapperType !== null ? (content as unknown as { content: Rule }).content : content;

	const members = resolveToEnumMembers(innerContent, rules);
	if (members === null || members.length === 0) return null;

	const memberKey = buildEnumMemberKey(members);
	const enumKindName = memberKeyToCanonicalName.get(memberKey);
	if (enumKindName === undefined) return null;

	const synthesizedRule = normalizeEnumMembers(members) as unknown as Rule;

	if (innerContent.type === 'SYMBOL' && (innerContent as unknown as { name: string }).name === enumKindName) {
		return null;
	}

	const symRule = makeSymbol(enumKindName);
	const replacementContent: Rule =
		repeatWrapperType === null ? symRule : ({ ...(content as object), content: symRule } as unknown as Rule);

	return { enumKindName, synthesizedRule, replacementContent };
}

function peelRepeatWrapper(rule: Rule): Rule {
	const ruleType = rule.type as string;
	if (ruleType === 'REPEAT' || ruleType === 'REPEAT1') return (rule as unknown as { content: Rule }).content;
	return rule;
}

function resolveToEnumMembers(rule: Rule, rules: Record<string, Rule>): StringRule[] | null {
	switch (rule.type as string) {
		case 'CHOICE': {
			return isEnumChoiceRule(rule as AnyRule)
				? ((rule as unknown as { members: Rule[] }).members as unknown as StringRule[])
				: null;
		}
		case 'SYMBOL': {
			const name = (rule as unknown as { name: string }).name;
			const target = rules[name];
			if (target === undefined) return null;
			return resolveToEnumMembersOneLevelDeep(target);
		}
		default:
			return null;
	}
}

function resolveToEnumMembersOneLevelDeep(target: Rule): StringRule[] | null {
	const unwrapped = isPrecWrapper(target as { type: string })
		? (target as unknown as { content: Rule }).content
		: target;
	switch (unwrapped.type as string) {
		case 'CHOICE':
			return isEnumChoiceRule(unwrapped as AnyRule)
				? ((unwrapped as unknown as { members: Rule[] }).members as unknown as StringRule[])
				: null;
		default:
			return null;
	}
}
