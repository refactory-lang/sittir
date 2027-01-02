import type { MergeEffect } from '../dsl/verbs/effects.ts';
import { isZeroWidthRole, needsSentinel, sentinelNamesOf, zeroWidthNamesOf } from '../dsl/primitives/role.ts';
import { emitShapeFailure } from './diagnostics/emit-diagnostics.ts';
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
import type {
	AliasRule,
	AnyRule,
	Rule,
	RuleId,
	SymbolRef,
	FieldRule,
	SupertypeRule,
	EnumRule,
	SeqRule,
	ChoiceRule,
	Repeat1Rule,
	SymbolRule,
	StringRule
} from '@semmetree/model/rule';
import { isPrecWrapper } from '../types/runtime-shapes.ts';
import { aliasTargetOf, storageNameOf } from '@semmetree/model/rule';
import { assertNever } from '../polymorph-variant.ts';
import {
	isSeq,
	isChoice,
	literalTextOf,
	sym,
	replaceAtPath,
	isSymbol,
	isRepeat1,
	isRepeat,
	isOptional,
	isField
} from '@semmetree/model/rule';
import { normalizeEnumMembers } from '../dsl/rule-patterns.ts';
import { isGroupBody, type CycleRole } from '../dsl/rule-transforms.ts';
import { simpleCycles, stronglyConnected, subsetsOfSize } from './loops.ts';
import { GLOBAL_WORDSET } from './model/reserved-wordsets.ts';
import { runToFixpoint } from './fixpoint.ts';
import { findEntryForPatternValue, isParserHiddenKind, isSurfaceHiddenKind, isAliasedHiddenStorage, isShownConcreteKind, type GeneratedIdTables, type GeneratedKindEntry } from '../dsl/symbol-table.ts';
import { findEntryForKindName, findEntryForLiteralText, modelKindOfEntry } from '@semmetree/model/symbol-table';
import type { RawGrammar, LinkedGrammar, ExternalRole, RefineForm, LinkedRefineForm, NarrowedField } from './types.ts';
import type { DisplayUnionMember, DisplayUnions } from '@semmetree/model/node-model-members';
import { buildRuleCatalog, collectReferences } from './rule-catalog.ts';
import { stampSpellings, structureTokenInterior } from './token-interior.ts';

import { isAsciiIdentifier } from '../util/identifier-shape.ts';
import { matchesWordShape } from '../util/word-matcher.ts';
import { dfaAccepts, includesNonEmpty, patternDfa } from './model/pattern-automaton.ts';
import { admittedLineEndings } from './model/line-endings.ts';
import { rootRuleName } from '../util/reachable-rules.ts';
import { mappedName } from '../dsl/bind.ts';
import { copyBaseOf, wordLabelled, type CopyBase } from '../dsl/automatic-variants.ts';
import { isAliasMintedRef } from './variant-structural.ts';
import { aliasedAnnotations, makeAnnotations, mergeAnnotations, mergeOwnAnnotations } from '../dsl/annotations.ts';
import {
	composeTokenText,
	deriveComplexAliasTargetHidden,
	nodelessExtrasRun,
	isBlank,
	isEnumChoiceRule,
	isImmediateToken,
	hiddenChoiceClass,
	isKindChoice,
	isNamedArmChoice,
	optionalContentOf,
	optionalReferenceOf,
	separatedListBodyInfo,
	separatorOf,
	inlinesAtReference,
	symbolFactsOf,
	type InlineAtReferenceCtx,
	type SymbolSource,
	ruleListParts,
	unwrapPrec,
	type RuleListEntry,
} from '../dsl/rule-patterns.ts';
import { assertPredictedKindEntries, catalogRenames, catalogSymbolSource, collectGeneratedKindEntries, predictedEntriesOf, stampCopies, stampVisibleExternals } from '../dsl/symbol-table.ts';
import { parsePath, type PathSegment } from '../dsl/transform/transform-path.ts';
import { DiagnosticSink } from '../types/diagnostics.ts';
import { BaseCtx, type BaseCtxInit } from './ctx.ts';
import { absorbAlignedIds, absorbDroppedIds, absorbIds, withId, rebaseRuleIds, withKindFacts } from '../dsl/rule-attrs.ts';
import { peelWrapper } from './canonical-rules.ts';
import { RuleWalker } from '../dsl/rule-walker.ts';
import { isAllTextShape } from './assemble.ts';
import { auxTokenKinds } from './diagnostics/catalog-coverage.ts';
import { createRuleId } from './rule-catalog.ts';
import { treeShapeOf } from '../engine-loader.ts';

export interface LinkOptions {
	readonly generatedIdTables: GeneratedIdTables;
	readonly diagnostics?: DiagnosticSink;
}

export class LinkCtx extends BaseCtx<'evaluate'> {
	readonly supertypes: ReadonlySet<string>;
	readonly externalRoles: Map<string, ExternalRole>;
	readonly inline?: readonly string[];
	readonly hiddenNamedArmChoices: ReadonlySet<string>;
	readonly kindEntries: readonly GeneratedKindEntry[];
	readonly renderAsStamps: RenderAsStamps;
	readonly root: string | undefined;
	readonly copyBase: CopyBase;

	constructor(
		init: BaseCtxInit<'evaluate'> & {
			supertypes: ReadonlySet<string>;
			externalRoles: Map<string, ExternalRole>;
			inline?: readonly string[];
			hiddenNamedArmChoices: ReadonlySet<string>;
			kindEntries: readonly GeneratedKindEntry[];
		}
	) {
		super(init);
		this.supertypes = init.supertypes;
		this.copyBase = copyBaseOf(init.grammar.splitFrom);
		this.externalRoles = init.externalRoles;
		this.inline = init.inline;
		this.hiddenNamedArmChoices = init.hiddenNamedArmChoices;
		this.kindEntries = init.kindEntries;
		this.renderAsStamps = renderAsStampsOf(init.grammar.renderAs ?? {}, init.grammar.visibleAs ?? {});
		this.root = rootRuleName(init.grammar.rules);
	}

	get rules(): Record<string, Rule<'evaluate'>> {
		return this.grammar.rules;
	}

	#sourceSymbols?: SymbolSource;

	get sourceSymbols(): SymbolSource {
		this.#sourceSymbols ??= catalogSymbolSource({
			...symbolFactsOf(this.grammar),
			kindEntries: predictedEntriesOf(this.grammar.predictedKinds)
		});
		return this.#sourceSymbols;
	}
}

export function link(evaluated: RawGrammar, ctx: LinkOptions): LinkedGrammar {
	const generatedIdTables = stampCopies(stampVisibleExternals(ctx.generatedIdTables, evaluated), evaluated);
	const kindEntries = collectGeneratedKindEntries(generatedIdTables);
	const catalogCtx: KindCatalogCtx = { kindEntries };
	const spliced = spliceTextLeaves(collapseRenamedRules(evaluated, catalogCtx), catalogCtx);
	const wordMatcherRegex = evaluated.wordMatcher;
	const visible = stampParserVisibility(spliced, catalogCtx, wordMatcherRegex);
	const externalRoles = buildExternalRolesMap(visible.externalRoles);
	const zeroWidth = zeroWidthNamesOf(externalRoles);
	const raw = withoutReferences(visible, zeroWidth, sentinelNamesOf(externalRoles));
	const supertypes = new Set(raw.supertypes);
	const factoryInline = new Set(raw.factoryInline);
	const references = [...raw.references];

	const hiddenNamedArmChoices = collectHiddenNamedArmChoices(raw.rules);

	const linkCtx = new LinkCtx({
		grammar: raw,
		diagnostics: ctx?.diagnostics ?? new DiagnosticSink(),
		wordMatcher: wordMatcherRegex,
		supertypes,
		externalRoles,
		inline: raw.inline,
		hiddenNamedArmChoices,
		kindEntries
	});
	assertPredictedKinds(linkCtx);
	const rules: Record<string, Rule<'link'>> = {};
	for (const [name, rule] of Object.entries(raw.rules)) {
		rules[name] = resolveRule(rule as Rule<'link'>, linkCtx, name);
	}
	pruneUnreachableRules(rules, linkCtx);
	const rawRules: Record<string, Rule<'evaluate'>> = Object.fromEntries(
		Object.entries(raw.rules).filter(([name]) => name in rules)
	);
	inlineReferences(rules, linkCtx);

	for (const name of Object.keys(rules)) {
		rules[name] = liftSeparators(rules[name]!, linkCtx);
	}

	stripResolvedRoleRules(rules);
	createSyntheticExternalRules(
		rules,
		ruleListParts(raw.externals).names.filter((name) => !zeroWidth.has(name))
	);
	const inlineListCycle = inlineListCycleNames(rules, linkCtx);
	if (inlineListCycle.length > 0) {
		linkCtx.diagnostics.fail({
			code: 'inline-list-cycle',
			message: `${inlineListCycle.length} inline: entry(ies) reach themselves through the inline: list; the parser cannot inline them`,
			details: { kinds: [...inlineListCycle].sort() }
		});
	}
	const visibleInlineNames = raw.inline.filter((name) => !isParserHiddenKind(name, kindEntries));
	if (visibleInlineNames.length > 0) {
		linkCtx.diagnostics.warn({
			code: 'inline-array-visible-name',
			message: `${visibleInlineNames.length} inline: entry(ies) name a visible kind; the parser inlines them, so they never surface as nodes`,
			canProceed: true,
			details: { kinds: [...visibleInlineNames].sort() }
		});
	}

	const stamped = stampStaticRenderAs(rules, linkCtx.renderAsStamps, kindEntries);
	for (const key of Object.keys(rules)) {
		if (!(key in stamped)) delete rules[key];
	}
	Object.assign(rules, stamped);

	structureTokenInterior(rules, linkCtx);
	stampSpellings(rules, raw.spellings);

	const groupsConfig = raw.groups ?? {};
	if (Object.keys(groupsConfig).length > 0) {
		const lifted = applyGroupOverrides({
			rules,
			groups: groupsConfig
		});
		for (const issue of lifted.issues) recordConfigIssue('groups-config-invalid', issue, linkCtx);
		for (const key of Object.keys(rules)) {
			if (!(key in lifted.rules)) delete rules[key];
		}
		Object.assign(rules, lifted.rules);
		for (const synthKind of lifted.synthesizedKinds) {
			const body = rules[synthKind];
			if (body) rules[synthKind] = liftSeparators(body, linkCtx);
		}
	}

	const { parentAliasedKinds, visibleAliasTargets } = collectAliasedByParents(rawRules, linkCtx);

	classifyHiddenRules(rules, linkCtx);

	const complexAliasTargetHidden = deriveComplexAliasTargetHidden(rawRules);
	const topLevelAliasBodies = collectTopLevelAliasBodies(
		rules,
		linkCtx,
		complexAliasTargetHidden.size > 0 ? complexAliasTargetHidden : undefined
	);
	const stampMisses: KindIdStampMisses = { symbols: new Set(), literals: new Set(), aliasTargets: new Set() };
	const aliasBodies = new Map<string, AliasRule<'link'>>();
	for (const [name, rule] of Object.entries(rules)) {
		if (rule.hidden !== true) continue;
		const body = topLevelAliasOf(rule);
		if (body !== undefined) aliasBodies.set(name, body);
	}
	const stampCtx: StampKindIdsCtx = { kindEntries, misses: stampMisses, aliasBodies };
	canonicalizeCatalogLiteralRefs(rules, stampCtx);
	const displayUnions = collectDisplayUnions(rules, stampCtx);
	const folds = foldsOf(raw.bindingEffects);
	mintDisplayUnionRules(rules, { ...stampCtx, displayUnions, folds });
	canonicalizeCatalogLiteralRefsInMap(topLevelAliasBodies, stampCtx);
	pruneInlinedAliasBodies(rules, { ...stampCtx, topLevelAliasBodies, reservedNames: reservedRuleNames(raw) });
	const aliasSites = literalAliasSites([rules, raw.rules as unknown as Record<string, Rule<'link'>>], stampCtx);
	const terminalAliasWireIds = collectTerminalAliasWireIds(aliasSites);
	const leafTextPatterns = collectLeafTextPatterns(rules);
	const displayLexemes = displayLexemesOf(leafTextPatterns, aliasSites);
	const rootName = linkCtx.root;
	const reachableFromRoot = rootName ? computeReachableFromRoot({ rules, rootName }) : new Set<string>();
	reportKindIdStampMisses(stampMisses, ctx.diagnostics, new Set(raw.inline), reachableFromRoot);
	reportAuxTokens(evaluated.rules, linkCtx);

	stampLinkMintedVisibility(rules, linkCtx);
	stampCopyRefs(rules, linkCtx.copyBase);
	const refineForms = new Map<string, readonly LinkedRefineForm[]>();
	const refineDefaults = new Map<string, string>();
	for (const [kind, forms] of raw.refineForms ?? []) {
		const rule = rules[kind];
		if (!rule) {
			recordConfigIssue(
				'refine-config-invalid',
				{
					ownerKind: kind,
					message: `refine(${kind}): no rule named '${kind}' found at link time — refine() target must be a top-level rule`
				},
				linkCtx
			);
			continue;
		}
		const validForms = forms.filter((form) => {
			const issue = refineFormIssue(kind, rule, form, rules);
			if (issue !== undefined) recordConfigIssue('refine-config-invalid', { ownerKind: kind, message: issue }, linkCtx);
			return issue === undefined;
		});
		if (validForms.length === 0) continue;
		const declaredDefault = raw.refineDefaults?.get(kind);
		if (declaredDefault !== undefined) {
			if (validForms.some((form) => form.name === declaredDefault)) refineDefaults.set(kind, declaredDefault);
			else
				recordConfigIssue(
					'refine-config-invalid',
					{
						ownerKind: kind,
						message: `refine(${kind}): default '${declaredDefault}' names no form (forms: ${validForms.map((form) => `'${form.name}'`).join(', ')})`
					},
					linkCtx
				);
		}
		refineForms.set(
			kind,
			validForms.map((form) => ({ ...form, narrowedFields: narrowedFieldLiteralsForForm(rule, form, rules) }))
		);
	}

	return {
		name: raw.name,
		root: linkCtx.root,
		rules,
		supertypes,
		factoryInline,
		externalRoles,
		externals: raw.externals,
		evaluateSynthesized: raw.evaluateSynthesized,
		extras: raw.extras,
		nodelessExtrasRun: nodelessExtrasRun(raw.extras, raw.rules),
		lineEndings: admittedLineEndings(raw, generatedIdTables.parser === null ? null : treeShapeOf(generatedIdTables.parser.language)),
		word: raw.word,
		wordMatcher: wordMatcherRegex,
		reserved: raw.reserved,
		fixedNameLiterals: raw.fixedNameLiterals,
		reparseHosts: raw.reparseHosts,
		fileTypes: raw.fileTypes,
		provenance: { renamedFrom: raw.renamedFrom, splitFrom: raw.splitFrom, clones: raw.clones, collapsedFrom: raw.collapsedFrom },
		references,
		displayUnions: new Map([...displayUnions].filter(([display]) => !folds.has(display))),
		folds: folds.size > 0 ? folds : undefined,
		foldPlaces: foldPlacesOf(raw.bindingEffects),
		topLevelAliasBodies,
		leafTextPatterns,
		displayLexemes: displayLexemes.size > 0 ? displayLexemes : undefined,
		terminalAliasWireIds: terminalAliasWireIds.size > 0 ? terminalAliasWireIds : undefined,
		refineForms: refineForms.size > 0 ? refineForms : undefined,
		refineDefaults: refineDefaults.size > 0 ? refineDefaults : undefined,
		parentAliasedKinds,
		visibleAliasTargets: visibleAliasTargets.size > 0 ? visibleAliasTargets : undefined,
		splicedNames: splicedRuleNames(rules),
		cycleSeats: new Map([...cycleSeatsOf(rules, linkCtx), ...inlineListCycle.map((name): [string, CycleRole] => [name, 'hold'])]),
		generatedIdTables
	};
}

function collectLeafTextPatterns(rules: Record<string, Rule<'link'>>): ReadonlyMap<string, string> {
	const out = new Map<string, string>();
	for (const [kind, rule] of Object.entries(rules)) {
		const pattern = composeTokenText(rule, (name) => rules[name]);
		if (pattern !== undefined) out.set(kind, pattern);
	}
	return out;
}

function buildExternalRolesMap(rawExternalRoles: Map<string, ExternalRole> | undefined): Map<string, ExternalRole> {
	return rawExternalRoles ? new Map<string, ExternalRole>(rawExternalRoles) : new Map<string, ExternalRole>();
}

function stripResolvedRoleRules(rules: Record<string, Rule<'link'>>): void {
	for (const name of Object.keys(rules)) {
		const r = rules[name]!;
		if (r.type === INDENT || r.type === DEDENT || r.type === NEWLINE) {
			delete rules[name];
		}
	}
}

function withoutReferences(raw: RawGrammar, zeroWidth: ReadonlySet<string>, sentinels: ReadonlySet<string>): RawGrammar {
	if (zeroWidth.size === 0) return raw;
	const pruned = (rule: Rule<'evaluate'>): Rule<'evaluate'> | undefined => {
		if (needsSentinel(rule, sentinels) || (rule.type === SYMBOL && zeroWidth.has(rule.name))) return undefined;
		const { content, members } = rule as { content?: Rule<'evaluate'>; members?: readonly Rule<'evaluate'>[] };
		if (content !== undefined) {
			const kept = pruned(content);
			if (kept === content) return rule;
			return kept === undefined ? undefined : ({ ...rule, content: kept } as Rule<'evaluate'>);
		}
		if (members === undefined) return rule;
		const held = rule.type === CHOICE ? members.flatMap((member) => (member.type === SYMBOL ? [member.name] : [])) : [];
		const kept = members.flatMap((member) => {
			const as = pruned(member);
			if (as === undefined) return [];
			const alone = as.type === SEQ && as.members.length === 1 ? as.members[0]! : as;
			const readBySupertype = as !== member && alone.type === SYMBOL && held.some((supertype) => supertypeHolds(alone.name, { raw, supertype, seen: new Set() }));
			return readBySupertype ? [] : [as];
		});
		if (kept.length === members.length && kept.every((member, i) => member === members[i])) return rule;
		if (kept.length === 0) return undefined;
		const pruning = { ...rule, members: kept } as Rule<'evaluate'>;
		const lostAnEmptyArm = rule.type === CHOICE && members.some((member) => pruned(member) === undefined && !needsSentinel(member, sentinels));
		return lostAnEmptyArm ? ({ type: OPTIONAL, content: pruning } as Rule<'evaluate'>) : pruning;
	};
	const rules = Object.fromEntries(
		Object.entries(raw.rules).map(([name, rule]) => {
			const kept = pruned(rule as Rule<'evaluate'>);
			if (kept === undefined) throw new Error(`link: rule '${name}' is only sentinel references, so it has nothing to model`);
			return [name, kept];
		})
	);
	return { ...raw, rules: rules as RawGrammar['rules'], references: collectReferences(rules, { ruleCatalog: raw.ruleCatalog }) };
}

interface SupertypeCtx {
	readonly raw: RawGrammar;
	readonly supertype: string;
	readonly seen: Set<string>;
}

function supertypeHolds(name: string, ctx: SupertypeCtx): boolean {
	const { raw, supertype, seen } = ctx;
	if (seen.has(supertype) || !raw.supertypes.includes(supertype)) return false;
	seen.add(supertype);
	const rule = raw.rules[supertype] as { readonly members?: readonly Rule<'evaluate'>[] } | undefined;
	return (rule?.members ?? []).some((member) => member.type === SYMBOL && (member.name === name || supertypeHolds(name, { ...ctx, supertype: member.name })));
}

function createSyntheticExternalRules(
	rules: Record<string, Rule<'link'>>,
	externals: readonly string[]
): void {
	for (const ext of externals) {
		if (rules[ext]) continue;
		rules[ext] = { type: TOKEN, content: { type: PATTERN, value: '' }, immediate: false };
	}
}

export interface KindIdStampMisses {
	readonly symbols: Set<string>;
	readonly literals: Set<string>;
	readonly aliasTargets: Set<string>;
}

export interface KindCatalogCtx {
	readonly kindEntries: readonly GeneratedKindEntry[];
}

export interface StampKindIdsCtx extends KindCatalogCtx {
	readonly misses: KindIdStampMisses;
	readonly aliasBodies?: ReadonlyMap<string, AliasRule<'link'>>;
	readonly topLevelAliasBodies?: ReadonlyMap<string, Rule<'link'>>;
}

function canonicalizeCatalogLiteralRefs(rules: Record<string, Rule<'link'>>, ctx: StampKindIdsCtx): void {
	for (const [name, rule] of Object.entries(rules)) {
		rules[name] = canonicalizeRuleLiterals(rule, ctx.kindEntries, false, ctx.misses, true, ctx.aliasBodies);
	}
}

function canonicalizeCatalogLiteralRefsInMap(rules: Map<string, Rule<'link'>>, ctx: StampKindIdsCtx): void {
	for (const [name, rule] of rules.entries()) {
		rules.set(name, canonicalizeRuleLiterals(rule, ctx.kindEntries, false, ctx.misses, true, ctx.aliasBodies));
	}
}

function isAliasRow(entry: { readonly parseName?: string } | undefined): boolean {
	return entry?.parseName !== undefined;
}

function storageKindIdOf(entry: { readonly id: number; readonly parseId?: number; readonly parseName?: string }): number {
	return isAliasRow(entry) ? (entry.parseId ?? entry.id) : entry.id;
}

function withMemberShownId<R extends object>(rule: R, entry: { readonly parseId?: number; readonly parseName?: string }): R {
	if (isAliasRow(entry) || entry.parseId === undefined || (rule as { readonly aliasedToId?: number }).aliasedToId !== undefined) return rule;
	return { ...rule, aliasedToId: entry.parseId };
}

function stampAliasTargetId<R extends { readonly aliasedTo?: string; readonly aliasedToId?: number }>(rule: R, ctx: StampKindIdsCtx): R {
	if (rule.aliasedTo === undefined || rule.aliasedToId !== undefined) return rule;
	const targetEntry = findEntryForKindName(ctx.kindEntries, rule.aliasedTo);
	if (targetEntry === undefined || targetEntry.anon === true) {
		ctx.misses.aliasTargets.add(rule.aliasedTo);
		return rule;
	}
	return { ...rule, aliasedToId: targetEntry.parseId ?? targetEntry.id };
}

function stampSymbolRefKindIds(rule: SymbolRule<'link'>, ctx: StampKindIdsCtx): SymbolRule<'link'> {
	const { kindEntries, misses } = ctx;
	const stamped = stampAliasTargetId(rule, ctx);
	if (stamped.kindId !== undefined) return stamped;
	if (stamped.literal !== undefined) {
		const entry = findEntryForLiteralText(kindEntries, stamped.literal);
		if (entry === undefined) {
			misses.literals.add(stamped.literal);
			return stamped;
		}
		return withMemberShownId({ ...stamped, kindId: storageKindIdOf(entry) }, entry);
	}
	const nameEntry = findEntryForKindName(kindEntries, stamped.name);
	if (nameEntry === undefined) {
		misses.symbols.add(stamped.name);
		return stamped;
	}
	return { ...stamped, kindId: nameEntry.id };
}

export function canonicalizeRuleLiterals(
	rule: Rule<'link'>,
	kindEntries: readonly GeneratedKindEntry[],
	allowLiteralRewrite: boolean,
	misses: KindIdStampMisses,
	syntactic = true,
	aliasBodies?: ReadonlyMap<string, AliasRule<'link'>>
): Rule<'link'> {
	switch (rule.type) {
		case SEQ:
			return {
				...rule,
				members: rule.members.map((member) =>
					canonicalizeRuleLiterals(member, kindEntries, false, misses, syntactic, aliasBodies)
				)
			};
		case CHOICE:
			return {
				...rule,
				members: rule.members.map((member) =>
					canonicalizeRuleLiterals(member, kindEntries, allowLiteralRewrite, misses, syntactic, aliasBodies)
				)
			};
		case OPTIONAL:
			return {
				...rule,
				content: canonicalizeRuleLiterals(rule.content, kindEntries, allowLiteralRewrite, misses, syntactic, aliasBodies)
			};
		case REPEAT:
		case REPEAT1:
			return {
				...rule,
				content: canonicalizeRuleLiterals(rule.content, kindEntries, allowLiteralRewrite, misses, syntactic, aliasBodies),
				...(rule.separator === undefined
					? {}
					: {
							separator: {
								...rule.separator,
								value: canonicalizeRuleLiterals(rule.separator.value, kindEntries, false, misses, syntactic, aliasBodies)
							}
						})
			};
		case TOKEN:
			return {
				...rule,
				content: canonicalizeRuleLiterals(rule.content, kindEntries, allowLiteralRewrite, misses, false, aliasBodies)
			};
		case FIELD:
			return {
				...rule,
				content: canonicalizeRuleLiterals(rule.content, kindEntries, syntactic, misses, syntactic, aliasBodies)
			};
		case ALIAS: {
			const content = canonicalizeRuleLiterals(
				rule.content,
				kindEntries,
				allowLiteralRewrite,
				misses,
				syntactic,
				aliasBodies
			);
			if (!syntactic || !rule.named || rule.kindId !== undefined) {
				return { ...rule, content };
			}
			const entry = findEntryForKindName(kindEntries, rule.value);
			if (entry === undefined || entry.anon === true) {
				misses.aliasTargets.add(rule.value);
				return { ...rule, content };
			}
			return { ...rule, content, kindId: entry.parseId ?? entry.id };
		}
		case SYMBOL:
			return !syntactic ? rule : stampSymbolRefKindIds(rule, { kindEntries, misses, aliasBodies });
		case SUPERTYPE:
			return !syntactic
				? rule
				: {
						...rule,
						subtypes: rule.subtypes.map((s) => stampSymbolRefKindIds(s, { kindEntries, misses, aliasBodies }))
					};
		case STRING: {
			const parsedAs = rule.resolvedKindId === undefined ? undefined : kindEntries.find((entry) => entry.id === rule.resolvedKindId);
			if (allowLiteralRewrite) {
				const entry = parsedAs ?? findEntryForLiteralText(kindEntries, rule.value);
				if (entry && (syntactic || entry.anon === true)) {
					const stamped = stampAliasTargetId(
						withId(
							{
								type: SYMBOL,
								name: entry.kind,
								literal: rule.value,
								inline: isParserHiddenKind(entry.kind, kindEntries),
								kindId: parsedAs?.id ?? storageKindIdOf(entry),
								annotations: mergeAnnotations(rule.annotations, { symbolSource: 'link' }),
								...(rule.aliasedTo === undefined ? {} : { aliasedTo: rule.aliasedTo })
							} satisfies SymbolRule<'link'>,
							rule.id
						),
						{ kindEntries, misses, aliasBodies }
					);
					return withMemberShownId(stamped, entry);
				}
			}
			const aliased = stampAliasTargetId(rule, { kindEntries, misses, aliasBodies });
			if (parsedAs !== undefined) return aliased;
			const literalEntry = findEntryForLiteralText(kindEntries, rule.value);
			if (literalEntry === undefined) {
				if (syntactic) misses.literals.add(rule.value);
				return aliased;
			}
			return { ...aliased, resolvedKindId: literalEntry.id };
		}
		case PATTERN: {
			if (!syntactic) return rule;
			const patternEntry = findEntryForPatternValue(kindEntries, rule.value);
			return patternEntry === undefined ? rule : { ...rule, resolvedKindId: patternEntry.id };
		}
		default:
			return rule;
	}
}

function reportAuxTokens(rules: Readonly<Record<string, Rule<'evaluate'>>>, ctx: LinkCtx): void {
	const kinds = auxTokenKinds(ctx.kindEntries, rules);
	if (kinds.length === 0) return;
	ctx.diagnostics.warn({
		code: 'aux-token-in-catalog',
		message: `${kinds.length} anonymous auxiliary token(s) in the parser catalog; the text-token mint should have named each one`,
		canProceed: true,
		details: { kinds }
	});
}

export function reportKindIdStampMisses(
	stampMisses: KindIdStampMisses,
	diagnostics: DiagnosticSink | undefined,
	inlineKinds: ReadonlySet<string>,
	reachableFromRoot: ReadonlySet<string>
): void {
	if (stampMisses.aliasTargets.size > 0) {
		throw new Error(
			`link: alias target(s) [${[...stampMisses.aliasTargets].sort().join(', ')}] resolved no named parser kindId; the parser never mints the aliased node`
		);
	}
	if (!diagnostics) return;
	if (stampMisses.symbols.size > 0) {
		diagnostics.warn({
			code: 'kindid-unstamped-symbols',
			message: `${stampMisses.symbols.size} referenced kind(s) resolved no parser kindId`,
			canProceed: true,
			details: { kinds: [...stampMisses.symbols].sort() }
		});
	}
	if (stampMisses.literals.size > 0) {
		diagnostics.warn({
			code: 'kindid-unstamped-literals',
			message: `${stampMisses.literals.size} literal(s) resolved no parser kindId`,
			canProceed: true,
			details: { texts: [...stampMisses.literals].sort() }
		});
	}
	reportVaporizedKinds(stampMisses, inlineKinds, reachableFromRoot, diagnostics);
}

function computeReachableFromRoot(input: {
	rules: Record<string, Rule<'link'>>;
	rootName: string;
}): ReadonlySet<string> {
	const { rules, rootName } = input;
	const reachable = new Set<string>();
	const visit = (name: string): void => {
		if (reachable.has(name)) return;
		reachable.add(name);
		const rule = rules[name];
		if (rule) for (const ref of walkRuleRefs(rule)) visit(ref);
	};
	visit(rootName);
	return reachable;
}

function walkRuleRefs(rule: Rule<'link'>): readonly string[] {
	switch (rule.type) {
		case SYMBOL:
			return [rule.name];
		case SUPERTYPE:
			return rule.subtypes.map((s) => s.name);
		case SEQ:
		case CHOICE:
			return rule.members.flatMap(walkRuleRefs);
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
		case FIELD:
		case TOKEN:
		case ALIAS:
			return walkRuleRefs(rule.content);
		default:
			return [];
	}
}

function emitStampMissDiagnostic(entry: {
	diagnostics: DiagnosticSink;
	severity: 'info' | 'warning';
	code: string;
	message: string;
	detailsKey: 'kinds' | 'texts';
	items: readonly string[];
}): void {
	if (entry.items.length === 0) return;
	entry.diagnostics.emit({
		code: entry.code,
		message: entry.message,
		canProceed: true,
		severity: entry.severity,
		details: { [entry.detailsKey]: entry.items }
	});
}

function reportVaporizedKinds(
	stampMisses: KindIdStampMisses,
	inlineKinds: ReadonlySet<string>,
	reachableFromRoot: ReadonlySet<string>,
	diagnostics: DiagnosticSink
): void {
	const inlineExcludedSymbols = [...stampMisses.symbols].filter((k) => inlineKinds.has(k)).sort();
	const inlineExcludedLiterals = [...stampMisses.literals].filter((k) => inlineKinds.has(k)).sort();
	emitStampMissDiagnostic({
		diagnostics,
		severity: 'info',
		code: 'kindid-inline-excluded-symbols',
		message: `${inlineExcludedSymbols.length} referenced kind(s) have no parser symbol because they are in the grammar's inline: array (model-only, accepted exclusion)`,
		detailsKey: 'kinds',
		items: inlineExcludedSymbols
	});
	emitStampMissDiagnostic({
		diagnostics,
		severity: 'info',
		code: 'kindid-inline-excluded-literals',
		message: `${inlineExcludedLiterals.length} literal(s) have no parser symbol because they are in the grammar's inline: array (model-only, accepted exclusion)`,
		detailsKey: 'texts',
		items: inlineExcludedLiterals
	});

	const notInlineSymbols = [...stampMisses.symbols].filter((k) => !inlineKinds.has(k));
	const vaporizedSymbols = notInlineSymbols.filter((k) => !reachableFromRoot.has(k)).sort();
	const unclassifiedSymbols = notInlineSymbols.filter((k) => reachableFromRoot.has(k)).sort();
	const vaporizedLiterals = [...stampMisses.literals].filter((k) => !inlineKinds.has(k)).sort();

	emitStampMissDiagnostic({
		diagnostics,
		severity: 'info',
		code: 'kindid-vaporized-symbols',
		message: `${vaporizedSymbols.length} referenced kind(s) have no parser symbol, are not in the grammar's inline: array, and are unreachable from the grammar root (dead surface, accepted exclusion)`,
		detailsKey: 'kinds',
		items: vaporizedSymbols
	});
	emitStampMissDiagnostic({
		diagnostics,
		severity: 'info',
		code: 'kindid-vaporized-literals',
		message: `${vaporizedLiterals.length} literal(s) have no parser symbol and are not in the grammar's inline: array (dead surface, accepted exclusion)`,
		detailsKey: 'texts',
		items: vaporizedLiterals
	});
	emitStampMissDiagnostic({
		diagnostics,
		severity: 'warning',
		code: 'kindid-unclassified-symbols',
		message: `${unclassifiedSymbols.length} referenced kind(s) resolved no parser kindId, are reachable from the grammar root, and are not in the inline: array — genuine gap, not an accepted exclusion`,
		detailsKey: 'kinds',
		items: unclassifiedSymbols
	});
}

function classifyHiddenRules(rules: Record<string, Rule<'link'>>, ctx: LinkCtx): void {
	const { inline, supertypes, kindEntries } = ctx;
	for (const [name, rule] of Object.entries(rules)) {
		if (isParserHiddenKind(name, kindEntries) || inline?.includes(name) === true || supertypes.has(name)) {
			const reclassified = classifyHiddenRule(rule, ctx, name, rules);
			rules[name] = reclassified === rule ? reclassified : withKindFacts(reclassified, rule);
		}
	}
	foldAliasLiteralsIntoEnumRules(rules);
}

const aliasLiteralWalker = new RuleWalker<Rule<'link'>>();

function foldAliasLiteralsIntoEnumRules(rules: Record<string, Rule<'link'>>): void {
	const extras = new Map<string, Set<string>>();
	const considerSymbol = (r: Rule<'link'>): void => {
		const aliased =
			r.type === ALIAS && r.named && r.content.type === STRING
				? { kind: r.value, literal: r.content.value }
				: r.type === SYMBOL && r.literal !== undefined
					? { kind: r.aliasedTo ?? r.name, literal: r.literal }
					: undefined;
		if (aliased === undefined) return;
		const sym = aliased;
		const target =
			rules[sym.kind] !== undefined ? sym.kind : rules[`_${sym.kind}`] !== undefined ? `_${sym.kind}` : undefined;
		if (target === undefined) return;
		const targetRule = rules[target]!;
		if (!isEnumChoiceRule(targetRule)) return;
		const known = new Set(
			(targetRule as ChoiceRule<'link'>).members
				.map((m) => literalTextOf(m))
				.filter((t): t is string => t !== undefined)
		);
		if (!known.has(sym.literal)) {
			const set = extras.get(target) ?? new Set<string>();
			set.add(sym.literal);
			extras.set(target, set);
		}
	};
	for (const rule of Object.values(rules)) {
		if (rule.type === SUPERTYPE) {
			for (const sub of (rule as SupertypeRule<'link'>).subtypes) considerSymbol(sub);
			continue;
		}
		aliasLiteralWalker.find(rule, (r) => {
			considerSymbol(r);
			return false;
		});
	}
	for (const [target, texts] of extras) {
		const targetRule = rules[target] as ChoiceRule<'link'>;
		rules[target] = {
			...targetRule,
			members: [...targetRule.members, ...[...texts].map((value) => ({ type: STRING, value }) as Rule<'link'>)]
		} as Rule<'link'>;
	}
}

function topLevelAliasOf(rule: Rule<'link'>): AliasRule<'link'> | undefined {
	if (rule.type === ALIAS && rule.named) return rule;
	if (rule.type === TOKEN) return topLevelAliasOf(rule.content);
	return undefined;
}

const renameWalker = new RuleWalker<Rule<'evaluate'>>({});

function collapseRenames(raw: RawGrammar, ctx: KindCatalogCtx): ReadonlyMap<string, string> {
	return catalogRenames([...Object.keys(raw.rules), ...ruleListParts(raw.externals).names], ctx.kindEntries);
}

function assertPredictedKinds(ctx: LinkCtx): void {
	const kinds = ctx.grammar.predictedKinds;
	if (kinds === undefined || 'entries' in kinds) return;
	throw new Error(
		`link: '${ctx.grammar.name}' has no predicted symbol table (${kinds.failure}); a grammar tree-sitter rejects is recorded before link and never linked`
	);
}

function refuseCopiesOfBareRepeats(raw: RawGrammar): void {
	const copyBase = copyBaseOf(raw.splitFrom);
	const shown = Object.values(raw.rules).flatMap((rule) =>
		renameWalker.fold<(readonly [name: string, display: string])[]>(rule as Rule<'evaluate'>, [], (found, each) =>
			each.type === ALIAS && each.named && each.content.type === SYMBOL ? [...found, [each.content.name, each.value]] : found
		)
	);
	for (const [copy, display] of shown) {
		const source = copyBase(copy);
		if (source === copy || raw.rules[source]?.type !== REPEAT1 || !shown.some(([name, as]) => name === source && as === display)) continue;
		throw emitShapeFailure({
			code: 'shown-copy-not-narrowing',
			ownerKind: copy,
			message: `${copy} is shown as ${display}, as its source ${source} is, but ${source} is one repeat and nothing else, so the parser keeps no kind the copy could fold into; give the copy a visible name of its own with alias(copy(…), $.<name>)`,
			details: { copy, source }
		});
	}
}

export function collapseRenamedRules(raw: RawGrammar, ctx: KindCatalogCtx): RawGrammar {
	refuseCopiesOfBareRepeats(raw);
	const renames = collapseRenames(raw, ctx);
	const collapsed = renameRules(raw, renames);
	if (raw.predictedKinds !== undefined && 'entries' in raw.predictedKinds) {
		assertPredictedKindEntries(raw.predictedKinds.entries, ctx.kindEntries);
	}
	return collapsed;
}

function renameRules(raw: RawGrammar, renames: ReadonlyMap<string, string>): RawGrammar {
	if (renames.size === 0) return raw;
	const targets = new Map<string, string>();
	for (const [from, to] of renames) {
		const taken =
			targets.get(to) ??
			((to in raw.rules || ruleListParts(raw.externals).names.includes(to)) && !renames.has(to) ? to : undefined);
		if (taken !== undefined) {
			throw emitShapeFailure({
				code: 'rule-rename-collision',
				ownerKind: from,
				message: `link: '${from}' collapses into its tree name '${to}', which '${taken}' already names`,
				details: { from, to, taken }
			});
		}
		targets.set(to, from);
	}
	const rename = (name: string): string => renames.get(name) ?? name;
	const renameRef = (ref: Rule<'evaluate'>): Rule<'evaluate'> => {
		const rule = ref;
		if (rule.type === SYMBOL) return renames.has(rule.name) ? { ...rule, name: rename(rule.name) } : rule;
		if (rule.type === ALIAS && rule.named && rule.content.type === SYMBOL) {
			const content = rule.content.name;
			if (targets.has(rename(content)) && rule.value === rename(content)) {
				const annotations = mergeOwnAnnotations(rule.content.annotations, rule.annotations);
				return { ...rule.content, name: rename(content), ...(annotations === undefined ? {} : { annotations }) };
			}
		}
		return rule;
	};
	const renameRule = (rule: Rule<'evaluate'>): Rule<'evaluate'> => renameRef(renameWalker.map(rule, renameRef));
	const renameRecord = <T>(record: Readonly<Record<string, T>> | undefined): Record<string, T> | undefined =>
		record === undefined ? undefined : Object.fromEntries(Object.entries(record).map(([key, v]) => [rename(key), v]));
	const renameRuleRecord = (
		record: Readonly<Record<string, Rule<'evaluate'>>> | undefined
	): Record<string, Rule<'evaluate'>> | undefined =>
		record === undefined
			? undefined
			: Object.fromEntries(Object.entries(record).map(([key, rule]) => [rename(key), renameRule(rule)]));
	const renameGroupArms = (arms: Readonly<Record<string, string>> | undefined): Record<string, string> | undefined =>
		arms === undefined
			? undefined
			: Object.fromEntries(Object.entries(arms).map(([key, arm]) => [rename(key), rename(arm)]));
	const renameMap = <T>(map: ReadonlyMap<string, T> | undefined): Map<string, T> | undefined =>
		map === undefined ? undefined : new Map([...map].map(([key, v]) => [rename(key), v]));

	const rules: Record<string, Rule<'evaluate'>> = {};
	for (const [name, rule] of Object.entries(raw.rules)) rules[rename(name)] = renameRule(rule);
	const supertypes = raw.supertypes.map(rename);
	const baseOf = (name: string): string => mappedName(raw.renamedFrom, name);
	const sourceKindOf = new Map([
		...Object.entries(raw.renamedFrom ?? {}).map(([to, from]): [string, string] => [rename(to), from]),
		...[...targets].map(([to, from]): [string, string] => [to, baseOf(from)])
	]);
	const identified = buildRuleCatalog(rules, { roots: supertypes, sourceKindOf });
	const renameEntry = (entry: RuleListEntry): RuleListEntry =>
		entry.type === SYMBOL ? { ...entry, name: rename(entry.name) } : entry;
	const references = collectReferences(identified.rules, { ruleCatalog: identified.ruleCatalog });
	return {
		...raw,
		rules: identified.rules,
		ruleCatalog: identified.ruleCatalog,
		evaluateSynthesized: new Set([...raw.evaluateSynthesized].map(rename)),
		renamedFrom:
			raw.renamedFrom === undefined
				? undefined
				: Object.fromEntries(Object.entries(raw.renamedFrom).map(([to, from]) => [rename(to), from])),
		collapsedFrom: Object.fromEntries(targets),
		splitFrom:
			raw.splitFrom === undefined
				? undefined
				: Object.fromEntries(Object.entries(raw.splitFrom).map(([to, from]) => [rename(to), rename(from)])),
		clones: raw.clones?.map(rename),
		references,
		extras: raw.extras.map(renameEntry),
		externals: raw.externals.map(renameEntry),
		supertypes,
		factoryInline: raw.factoryInline.map(rename),
		inline: raw.inline.map(rename),
		conflicts: raw.conflicts.map((group) => group.map(rename)),
		precedences: raw.precedences.map((group) => group.map((entry) => (entry.type === SYMBOL ? { ...entry, name: rename(entry.name) } : entry))),
		word: raw.word === null ? null : rename(raw.word),
		reserved:
			raw.reserved === undefined
				? undefined
				: Object.fromEntries(Object.entries(raw.reserved).map(([wordset, members]) => [wordset, members.map(renameRule)])),
		externalRoles: renameMap(raw.externalRoles),
		refineForms: renameMap(raw.refineForms),
		refineDefaults: renameMap(raw.refineDefaults),
	spellings: renameMap(raw.spellings),
		groups:
			raw.groups === undefined
				? undefined
				: Object.fromEntries(Object.entries(raw.groups).map(([key, arms]) => [rename(key), renameGroupArms(arms)])),
		renderAs: renameRuleRecord(raw.renderAs),
		visibleAs: renameGroupArms(raw.visibleAs),
		options: renameRecord(raw.options),
		expectDiagnostics: renameRecord(raw.expectDiagnostics),
		expectTestFailures: renameRecord(raw.expectTestFailures),
		orphanedSyntheticGroups: raw.orphanedSyntheticGroups?.map(rename),
		textTokens: raw.textTokens?.map(rename),
		bodyPatternZeroMatches: raw.bodyPatternZeroMatches?.map(rename),
		automaticVariants:
			raw.automaticVariants === undefined
				? undefined
				: {
						supertypeOwners: new Set([...raw.automaticVariants.supertypeOwners].map(rename))
					}
	};
}

const visibilityWalker = new RuleWalker<Rule<'evaluate'>>({});

function spliceTextLeaves(raw: RawGrammar, ctx: KindCatalogCtx): RawGrammar {
	const textTokens = new Set(raw.textTokens ?? []);
	const symbols = catalogSymbolSource({ ...symbolFactsOf(raw), kindEntries: ctx.kindEntries });
	const spliceable = (name: string): boolean =>
		raw.rules[name] !== undefined && (textTokens.has(name) || (symbols.isTerminal(name) && symbols.isHidden(name)));
	const splice = (rule: Rule<'evaluate'>): Rule<'evaluate'> =>
		rule.type === SYMBOL && spliceable(rule.name) ? absorbIds(raw.rules[rule.name]!, rule) : rule;
	const rules = { ...raw.rules };
	for (const [name, rule] of Object.entries(raw.rules)) {
		if (spliceable(name)) continue;
		const spliced = splice(visibilityWalker.map(rule, splice));
		if (spliced !== rule && isAllTextShape(spliced)) rules[name] = spliced;
	}
	return { ...raw, rules };
}

function withLastDeclaredWordsets(ref: Rule<'evaluate'>, arms: readonly Rule<'evaluate'>[], declared: readonly string[]): Rule<'evaluate'> {
	const indexOf = (arm: Rule<'evaluate'>): number => Math.max(...(arm.reservedWordsets ?? [GLOBAL_WORDSET]).map((name) => declared.indexOf(name)));
	if (arms.every((arm) => arm.reservedWordsets === undefined)) return ref;
	const winner = arms.reduce((best, arm) => (indexOf(arm) > indexOf(best) ? arm : best));
	return winner.reservedWordsets === undefined ? ref : { ...ref, reservedWordsets: winner.reservedWordsets };
}

function withRelaxedKeywords(ref: Rule<'evaluate'>, sources: readonly Rule<'evaluate'>[]): Rule<'evaluate'> {
	const union = (key: 'relaxedKeywords' | 'relaxedTokens'): readonly string[] => [...new Set(sources.flatMap((source) => (source.type === SYMBOL ? (source[key] ?? []) : [])))];
	const [texts, tokens] = [union('relaxedKeywords'), union('relaxedTokens')];
	return texts.length + tokens.length === 0 ? ref : ({ ...ref, ...(texts.length === 0 ? {} : { relaxedKeywords: texts }), ...(tokens.length === 0 ? {} : { relaxedTokens: tokens }) } as Rule<'evaluate'>);
}
function stampWordRefs(rules: Record<string, Rule<'evaluate'>>, word: string | null): Record<string, Rule<'evaluate'>> {
	if (word === null) return rules;
	const under = (rule: Rule<'evaluate'>, wordsets: readonly string[]): Rule<'evaluate'> =>
		rule.type === SYMBOL && rule.name === word && rule.literal === undefined && rule.reservedWordsets === undefined
			? { ...rule, reservedWordsets: wordsets }
			: rule;
	const within = (rule: Rule<'evaluate'>, wordsets: readonly string[]): Rule<'evaluate'> =>
		under(visibilityWalker.map(rule, (child) => under(child, wordsets)), wordsets);
	const enclosing = (rule: Rule<'evaluate'>): Rule<'evaluate'> => {
		const wordsets = rule.reservedWordsets;
		return wordsets === undefined ? rule : within(rule, wordsets);
	};
	return Object.fromEntries(
		Object.entries(rules).map(([name, rule]) => [name, within(enclosing(visibilityWalker.map(rule, enclosing)), [GLOBAL_WORDSET])])
	);
}
type ShownToken = SymbolRule<'evaluate'> & { readonly shownToken?: string };

const shownTokenOf = (rule: Rule<'evaluate'>): string | undefined => (rule.type === SYMBOL ? (rule as ShownToken).shownToken : undefined);

function withoutShownToken(rule: Rule<'evaluate'>): Rule<'evaluate'> {
	if (shownTokenOf(rule) === undefined) return rule;
	const { shownToken: _, ...word } = rule as ShownToken;
	return word;
}

function stampParserVisibility(raw: RawGrammar, ctx: KindCatalogCtx, wordMatcher: RegExp | undefined): RawGrammar {
	const inlineCtx: InlineAtReferenceCtx = {
		symbols: catalogSymbolSource({ ...symbolFactsOf(raw), kindEntries: ctx.kindEntries }),
		inlineNames: new Set(raw.inline),
		selfReferencing: new Map()
	};
	let relaxes = false;
	const fixedNameLiterals = new Map<string, Set<string>>();
	const fixedNames = fixedNamesOf(raw.rules);
	const patternOf = (name: string) => {
		const text = raw.rules[name] === undefined ? undefined : composeTokenText(raw.rules[name], (at) => raw.rules[at]);
		return text === undefined ? undefined : patternDfa(text);
	};
	const isWordToken = (name: string): boolean => {
		const [token, whole] = raw.word === null || name === raw.word ? [] : [patternOf(name), patternOf(raw.word)];
		return token !== undefined && whole !== undefined && includesNonEmpty(token, whole);
	};
	const relaxedWord = (rule: Rule<'evaluate'>): Rule<'evaluate'> | undefined => {
		if (rule.type !== ALIAS || !rule.named || raw.word === undefined || rule.value !== raw.word) return undefined;
		if (rule.content.type === SYMBOL && isWordToken(rule.content.name)) {
			relaxes = true;
			const { content: _, named: __, value: ___, ...facts } = rule;
			return { ...facts, type: SYMBOL, name: raw.word, inline: false, relaxedTokens: [rule.content.name], shownToken: rule.content.name } as ShownToken;
		}
		if (rule.content.type !== STRING) return undefined;
		const literal = rule.content.value;
		if (!matchesWordShape(literal, wordMatcher) || findEntryForLiteralText(ctx.kindEntries, literal) === undefined) return undefined;
		if (fixedNames.has(rule)) {
			fixedNameLiterals.set(rule.value, (fixedNameLiterals.get(rule.value) ?? new Set<string>()).add(literal));
			return undefined;
		}
		relaxes = true;
		const carried = mergeAnnotations(rule.content.annotations, rule.annotations);
		return { type: SYMBOL, name: raw.word, inline: false, relaxedKeywords: [literal], ...(rule.reservedWordsets === undefined ? {} : { reservedWordsets: rule.reservedWordsets }), ...(carried === undefined ? {} : { annotations: carried }) } as SymbolRule<'evaluate'>;
	};
	const dedupeWordArms = (rule: Rule<'evaluate'>): Rule<'evaluate'> => {
		if (rule.type !== CHOICE) return rule;
		const wordArmKey = (member: Rule<'evaluate'>): string | undefined => {
			if (member.type === SYMBOL && member.name === raw.word && member.literal === undefined) return raw.word;
			return undefined;
		};
		const armsByKey = new Map<string, Rule<'evaluate'>[]>();
		for (const member of rule.members) {
			const key = wordArmKey(member);
			if (key !== undefined) armsByKey.set(key, [...(armsByKey.get(key) ?? []), member]);
		}
		const kept = new Map<string, Rule<'evaluate'>>();
		for (const [key, arms] of armsByKey) {
			if (arms.every((arm) => shownTokenOf(arm) !== undefined)) continue;
			kept.set(key, arms.find((arm) => !(arm.type === SYMBOL && (arm.relaxedKeywords ?? arm.relaxedTokens) !== undefined)) ?? arms[0]!);
		}
		const members = rule.members.flatMap((member) => {
			const key = wordArmKey(member);
			if (key === undefined || !kept.has(key)) return [member];
			const arms = armsByKey.get(key)!;
			return kept.get(key) === member ? [withRelaxedKeywords(withLastDeclaredWordsets(wordLabelled(withoutShownToken(member), arms, raw.word!), arms, Object.keys(raw.reserved ?? {})), arms)] : [];
		});
		if (members.length === rule.members.length) return rule;
		return members.length === 1 ? peelWrapper({ ...rule, members }) : { ...rule, members };
	};
	const stampRef = (rule: Rule<'evaluate'>): Rule<'evaluate'> => {
		const relaxed = relaxedWord(rule);
		if (relaxed !== undefined) return relaxed;
		if (isPrecWrapper(rule) && 'content' in rule) {
			const inner = rule.content;
			if (inner.type === SYMBOL && inner.name === raw.word) return inner;
		}
		if (rule.type === CHOICE) return dedupeWordArms(rule);
		if (rule.type === ALIAS) {
			return rule.content.type === SYMBOL && rule.content.inline !== false
				? { ...rule, content: { ...rule.content, inline: false } }
				: rule;
		}
		if (rule.type !== SYMBOL) return rule;
		const inline = inlinesAtReference(rule.name, inlineCtx);
		return rule.inline === inline ? rule : { ...rule, inline };
	};
	const rules: Record<string, Rule<'evaluate'>> = {};
	for (const [name, rule] of Object.entries(raw.rules)) {
		rules[name] = {
			...stampRef(visibilityWalker.map(rule, stampRef)),
			hidden: isSurfaceHiddenKind(name, ctx.kindEntries)
		};
	}
	const fixed = fixedNameLiterals.size === 0 ? {} : { fixedNameLiterals: Object.fromEntries([...fixedNameLiterals].map(([display, literals]) => [display, [...literals]])) };
	if (!relaxes || raw.word === null) return { ...raw, ...fixed, rules: stampWordRefs(rules, raw.word) };
	const wordOnlyIn = (among: Readonly<Record<string, Rule<'evaluate'>>>): ReadonlySet<string> =>
		new Set(
			Object.entries(among).flatMap(([name, body]) =>
				name !== raw.word && (rules[name]?.hidden === true || raw.inline.includes(name)) && body.type === SYMBOL && body.name === raw.word ? [name] : []
			)
		);
	const dissolved = new Set<string>();
	const withoutWordOnly = (among: Record<string, Rule<'evaluate'>>): Record<string, Rule<'evaluate'>> => {
		const going = wordOnlyIn(among);
		if (going.size === 0) return among;
		for (const name of going) dissolved.add(name);
		const toWord = (rule: Rule<'evaluate'>): Rule<'evaluate'> => {
			if (rule.type !== SYMBOL || !going.has(rule.name)) return rule;
			const body = among[rule.name]!;
			const reservedWordsets = rule.reservedWordsets ?? body.reservedWordsets;
			const shownToken = shownTokenOf(body);
			return withRelaxedKeywords({ ...rule, name: raw.word!, inline: false, ...(reservedWordsets === undefined ? {} : { reservedWordsets }), ...(shownToken === undefined ? {} : { shownToken }) }, [rule, body]);
		};
		const kept = Object.entries(among).flatMap(([name, rule]) => (going.has(name) ? [] : [[name, dedupeWordArms(visibilityWalker.map(visibilityWalker.map(rule, toWord), dedupeWordArms))] as const]));
		return withoutWordOnly(Object.fromEntries(kept));
	};
	const asAlias = (rule: Rule<'evaluate'>): Rule<'evaluate'> => {
		const token = shownTokenOf(rule);
		if (token === undefined) return rule;
		const { name, inline: _, relaxedTokens: __, ...facts } = withoutShownToken(rule) as SymbolRule<'evaluate'>;
		return { ...facts, type: ALIAS, named: true, value: name, content: { type: SYMBOL, name: token, inline: false } } as Rule<'evaluate'>;
	};
	const merged = Object.fromEntries(Object.entries(withoutWordOnly(rules)).map(([name, rule]) => [name, asAlias(visibilityWalker.map(rule, asAlias))]));
	return {
		...raw,
		rules: stampWordRefs(merged, raw.word),
		inline: raw.inline.filter((name) => !dissolved.has(name)),
		...fixed
	};
}

const aliasedRefWalker = new RuleWalker<Rule<'link'>>();
const splicedNameWalker = new RuleWalker<Rule<'link'>>();
const copyRefWalker = new RuleWalker<Rule<'link'>>();

function stampCopyRefs(rules: Record<string, Rule<'link'>>, copyBase: CopyBase): void {
	const visit = (node: Rule<'link'>): Rule<'link'> => {
		if (node.type !== SYMBOL) return node;
		const base = copyBase(node.name);
		return base === node.name ? node : { ...node, copyOf: base };
	};
	for (const [name, rule] of Object.entries(rules)) {
		const mapped = visit(copyRefWalker.map(rule, visit));
		rules[name] = mapped.type === SUPERTYPE ? { ...mapped, subtypes: mapped.subtypes.map((subtype) => visit(subtype) as typeof subtype) } : mapped;
	}
}

function stampLinkMintedVisibility(rules: Record<string, Rule<'link'>>, ctx: LinkCtx): void {
	for (const [name, rule] of Object.entries(rules)) {
		if (!(name in ctx.rules) && rule.hidden === undefined)
			rules[name] = { ...rule, hidden: isSurfaceHiddenKind(name, ctx.kindEntries) };
	}
}

function reservedRuleNames({ reserved }: Pick<RawGrammar, 'reserved'>): readonly string[] {
	return Object.values(reserved ?? {}).flatMap((members) => members.flatMap((member) => (member.type === SYMBOL ? [member.name] : [])));
}

function pruneInlinedAliasBodies(rules: Record<string, Rule<'link'>>, ctx: StampKindIdsCtx & { readonly reservedNames: readonly string[] }): void {
	const referenced = new Set<string>(ctx.reservedNames);
	for (const rule of Object.values(rules)) {
		aliasedRefWalker.find(rule, (r) => {
			if (r.type === SYMBOL) referenced.add(r.name);
			if (r.type === SUPERTYPE) for (const s of r.subtypes) referenced.add(s.name);
			return false;
		});
	}
	for (const [name, rule] of Object.entries(rules)) {
		if (rule.hidden !== true || ctx.topLevelAliasBodies?.has(name) || referenced.has(name)) continue;
		if (rule.type === SUPERTYPE || isKindChoice(rule)) continue;
		delete rules[name];
	}
}

function pruneUnreachableRules(rules: Record<string, Rule<'link'>>, ctx: LinkCtx): void {
	const rootName = ctx.root;
	if (rootName === undefined) return;
	const reachable = new Set(computeReachableFromRoot({ rules, rootName }));
	const externals = ruleListParts(ctx.grammar.externals);
	for (const keep of [...externals.names, ...externals.literals, ...ruleListParts(ctx.grammar.extras).names, ...ctx.supertypes, ...reservedRuleNames(ctx.grammar)]) {
		for (const name of computeReachableFromRoot({ rules, rootName: keep })) reachable.add(name);
	}
	for (const name of Object.keys(rules)) {
		if (!reachable.has(name)) delete rules[name];
	}
}

function splicedRuleNames(rules: Readonly<Record<string, Rule<'link'>>>): ReadonlySet<string> {
	const out = new Set<string>();
	for (const rule of Object.values(rules)) {
		splicedNameWalker.fold(rule, undefined, (_, r) => {
			if (r.inlinedFrom !== undefined) out.add(r.inlinedFrom);
			return undefined;
		});
	}
	return out;
}

function inlineReferences(rules: Record<string, Rule<'link'>>, ctx: LinkCtx): void {
	const cyclic = new Set(inlineCycles(rules, new Set(ctx.inline)).flatMap((cycle) => cycle.members));
	const inlineOne = (r: Rule<'link'>): Rule<'link'> => {
		if (r.type !== SYMBOL || r.inline !== true || cyclic.has(r.name)) return r;
		const body = rules[r.name];
		if (body === undefined) return r;
		const { hidden: _sourceKindHidden, ...spliced } = body;
		const annotations =
			mergeOwnAnnotations(spliced.annotations, r.annotations);
		return rebaseRuleIds(
			{ ...spliced, inlinedFrom: r.name, ...(annotations === undefined ? {} : { annotations }) } as Rule<'link'>,
			r.id ?? body.id
		);
	};
	runToFixpoint({
		name: 'link.inlineReferences',
		cap: 64,
		step: () => {
			let changed = false;
			for (const [name, rule] of Object.entries(rules)) {
				const next = inlineOne(aliasedRefWalker.map(rule, inlineOne));
				if (next !== rule) {
					rules[name] = next;
					changed = true;
				}
			}
			return changed;
		}
	});
}

const CYCLE_SEARCH_LIMIT = 20_000;

interface InlineCycle {
	readonly members: readonly string[];
	readonly inlineEdges: ReadonlyMap<string, ReadonlySet<string>>;
	readonly optionalEdges: ReadonlyMap<string, ReadonlySet<string>>;
}

function eachRuleNode(node: unknown, visit: (rule: Rule<'link'>) => void): void {
	if (Array.isArray(node)) {
		for (const item of node) eachRuleNode(item, visit);
		return;
	}
	if (node === null || typeof node !== 'object') return;
	if (typeof (node as { type?: unknown }).type === 'string') visit(node as Rule<'link'>);
	for (const value of Object.values(node)) eachRuleNode(value, visit);
}

function inlineReferencesOf(rule: unknown, listed: ReadonlySet<string>): { readonly refs: ReadonlySet<string>; readonly optional: ReadonlySet<string> } {
	const refs = new Set<string>();
	const optional = new Set<string>();
	const reached = (symbol: Rule<'link'> | undefined): symbol is SymbolRule<'link'> => symbol?.type === SYMBOL && (symbol.inline === true || listed.has(symbol.name));
	eachRuleNode(rule, (node) => {
		if (reached(node)) refs.add(node.name);
		const target = optionalReferenceOf(node);
		if (reached(target)) optional.add(target.name);
	});
	return { refs, optional };
}

function inlineListCycleNames(rules: Record<string, Rule<'link'>>, ctx: LinkCtx): readonly string[] {
	const listed = new Set(ctx.inline);
	const edges = new Map<string, ReadonlySet<string>>();
	for (const name of listed) {
		const body = ctx.grammar.rules[name];
		if (body === undefined || rules[name] === undefined) continue;
		const out = new Set<string>();
		eachRuleNode(body, (node) => {
			if (node.type === SYMBOL && listed.has(node.name)) out.add(node.name);
		});
		edges.set(name, out);
	}
	return stronglyConnected([...edges.keys()], edges).flatMap((group) => (group.length > 1 || edges.get(group[0]!)?.has(group[0]!) === true ? group : []));
}

function cycleSeatsOf(rules: Record<string, Rule<'link'>>, ctx: LinkCtx): ReadonlyMap<string, CycleRole> {
	const roles = new Map<string, CycleRole>();
	for (const { members, inlineEdges, optionalEdges } of inlineCycles(rules, new Set(ctx.inline))) {
		const holdAll = (reason: string): void => {
			for (const member of members) roles.set(member, 'hold');
			ctx.diagnostics.warn({ code: 'inline-cycle-search-limit', message: `an inline cycle of ${members.length} rules has more cycles than the search takes (${reason}); every member is held`, canProceed: true, details: { kinds: [...members] } });
		};
		const loops = simpleCycles(members, inlineEdges, CYCLE_SEARCH_LIMIT);
		if (loops === undefined) {
			holdAll('cycles');
			continue;
		}
		for (const loop of loops) for (const member of loop) roles.set(member, 'fold');
		const seatable = (loop: readonly string[]): string[] =>
			loop.filter((member) => loop.some((host) => optionalEdges.get(host)?.has(member) === true) && rules[member]!.type !== SUPERTYPE && isGroupBody(rules[member]!));
		const held = new Set(loops.filter((loop) => seatable(loop).length === 0).flat());
		for (const member of held) roles.set(member, 'hold');
		const open = loops.filter((loop) => !loop.some((member) => held.has(member)));
		const pool = members.filter((member) => open.some((loop) => seatable(loop).includes(member)));
		let tried = 0;
		search: for (let size = 1; open.length > 0 && size <= pool.length; size++) {
			for (const chosen of subsetsOfSize(pool, size)) {
				if (++tried > CYCLE_SEARCH_LIMIT) {
					holdAll('seat sets');
					break search;
				}
				if (!open.every((loop) => loop.some((member) => chosen.includes(member)))) continue;
				for (const member of chosen) roles.set(member, 'seat');
				break search;
			}
		}
	}
	return roles;
}

function inlineCycles(rules: Record<string, Rule<'link'>>, listed: ReadonlySet<string>): readonly InlineCycle[] {
	const names = Object.keys(rules);
	const found = new Map(names.map((name) => [name, inlineReferencesOf(rules[name], listed)]));
	const edges = new Map(names.map((name) => [name, found.get(name)!.refs]));
	return stronglyConnected(names, edges)
		.filter((group) => group.length > 1 || edges.get(group[0]!)?.has(group[0]!) === true)
		.map((group) => {
			const members = names.filter((name) => group.includes(name));
			const inGroup = new Set(members);
			const within = (targets: ReadonlySet<string>): Set<string> => new Set([...targets].filter((target) => inGroup.has(target)));
			return {
				members,
				inlineEdges: new Map(members.map((member) => [member, within(edges.get(member)!)])),
				optionalEdges: new Map(members.map((member) => [member, within(found.get(member)!.optional)]))
			};
		});
}

function collectDisplayUnions(rules: Record<string, Rule<'link'>>, ctx: StampKindIdsCtx): DisplayUnions {
	const { kindEntries } = ctx;
	const unions = new Map<string, DisplayUnionMember[]>();
	const add = (entry: { display: string } & DisplayUnionMember): void => {
		const members = unions.get(entry.display) ?? [];
		if (!members.some((m) => m.storage === entry.storage && m.literal === entry.literal)) {
			members.push({ storage: entry.storage, literal: entry.literal });
		}
		unions.set(entry.display, members);
	};
	const isDissolvedHiddenRef = (content: SymbolRule<'link'>): boolean =>
		rules[content.name]?.hidden === true && !isAliasRow(findEntryForKindName(kindEntries, content.name));
	const armsOf = (rule: Rule<'link'>): readonly Rule<'link'>[] => (rule.type === CHOICE ? rule.members : [rule]);
	const addStorage = (entry: { display: string; content: Rule<'link'> }): void => {
		const { display, content } = entry;
		if (content.type === SYMBOL && isDissolvedHiddenRef(content)) {
			for (const arm of armsOf(rules[content.name]!)) addStorage({ display, content: arm });
			return;
		}
		if (content.type === CHOICE) {
			for (const arm of content.members) addStorage({ display, content: arm });
			return;
		}
		if (content.type === OPTIONAL) {
			addStorage({ display, content: content.content });
			return;
		}
		if (content.type === SYMBOL) {
			add(
				content.literal === undefined
					? { display, storage: storageNameOf(content), literal: false }
					: { display, storage: content.literal, literal: true }
			);
		} else if (content.type === STRING) add({ display, storage: content.value, literal: true });
	};
	const fixed = fixedNamesOf(rules);
	const visit = (rule: Rule<'link'>): void => {
		if (fixed.has(rule)) return;
		if (rule.type === ALIAS && rule.named && rule.value) {
			addStorage({ display: rule.value, content: rule.content });
			visit(rule.content);
			return;
		}
		if (rule.type === SYMBOL) {
			const display = aliasTargetOf(rule);
			if (display !== undefined) addStorage({ display, content: rule });
			return;
		}
		if (rule.type === SUPERTYPE) rule.subtypes.forEach(visit);
		else if ('members' in rule) (rule as { members: readonly Rule<'link'>[] }).members.forEach(visit);
		else if ('content' in rule && rule.content !== undefined) visit((rule as { content: Rule<'link'> }).content);
	};
	for (const rule of Object.values(rules)) visit(rule);
	for (const display of unions.keys()) {
		if (rules[display] !== undefined) add({ display, storage: display, literal: false });
		for (const entry of kindEntries) {
			if (
				entry.alias !== true &&
				entry.anon !== true &&
				entry.hidden !== true &&
				entry.literalRule !== true &&
				entry.symbolName === display &&
				rules[entry.kind] !== undefined
			) {
				add({ display, storage: entry.kind, literal: false });
			}
		}
	}
	return unions;
}

function foldsOf(effects: readonly { readonly kind: string }[] | undefined): ReadonlyMap<string, readonly string[]> {
	return new Map(mergeEffectsOf(effects).map(({ name, kinds }) => [name, kinds]));
}

function foldPlacesOf(effects: readonly { readonly kind: string }[] | undefined): ReadonlyMap<string, string> | undefined {
	const places = new Map(mergeEffectsOf(effects).flatMap((merge) => Object.entries(merge.places ?? {})));
	return places.size > 0 ? places : undefined;
}

function mergeEffectsOf(effects: readonly { readonly kind: string }[] | undefined): readonly MergeEffect[] {
	return (effects ?? []).filter((effect): effect is MergeEffect => effect.kind === 'merge');
}

function mintDisplayUnionRules(
	rules: Record<string, Rule<'link'>>,
	ctx: StampKindIdsCtx & { displayUnions: DisplayUnions; folds: ReadonlyMap<string, readonly string[]> }
): void {
	const { kindEntries, displayUnions, folds } = ctx;
	const memberRef = (member: DisplayUnionMember): Rule<'link'> | undefined => {
		if (member.literal) {
			const literalEntry = findEntryForLiteralText(kindEntries, member.storage);
			if (literalEntry === undefined) return undefined;
			return withMemberShownId(
				{
					type: SYMBOL,
					name: literalEntry.kind,
					literal: member.storage,
					inline: isParserHiddenKind(literalEntry.kind, kindEntries),
					kindId: storageKindIdOf(literalEntry),
					annotations: { symbolSource: 'link' }
				} as SymbolRule<'link'>,
				literalEntry
			);
		}
		const nameEntry = findEntryForKindName(kindEntries, member.storage);
		if (nameEntry !== undefined) {
			return withMemberShownId(
				{ type: SYMBOL, name: modelKindOfEntry(nameEntry, kindEntries), kindId: storageKindIdOf(nameEntry) } as SymbolRule<'link'>,
				nameEntry
			);
		}
		return undefined;
	};
	for (const [display, members] of displayUnions) {
		if (isParserHiddenKind(display, kindEntries) || !isAsciiIdentifier(display) || rules[display] !== undefined)
			continue;
		const fold = folds.get(display);
		const refs = (fold === undefined ? [...members] : fold.map((storage) => ({ storage, literal: false })))
			.map(memberRef)
			.filter((r): r is Rule<'link'> => r !== undefined);
		if (refs.length === 0) continue;
		if (fold === undefined && !kindEntries.some((entry) => entry.alias === true && entry.symbolName === display)) continue;
		const content: Rule<'link'> =
			refs.length === 1
				? { ...refs[0]!, id: createRuleId(display, { path: [{ edge: 'content' }] }) }
				: ({
						type: CHOICE,
						id: createRuleId(display, { path: [{ edge: 'content' }] }),
						members: refs.map((ref, index) => ({
							...ref,
							id: createRuleId(display, { path: [{ edge: 'content' }, { edge: 'members', index }] })
						}))
					} as Rule<'link'>);
		rules[display] = {
			type: FIELD,
			name: 'content',
			id: createRuleId(display, { path: [] }),
			content
		} as Rule<'link'>;
	}
}

function collectHiddenNamedArmChoices(rawRules: Record<string, Rule<'evaluate'>>): ReadonlySet<string> {
	const out = new Set<string>();
	for (const [name, rule] of Object.entries(rawRules)) {
		if (rule.hidden === true && isNamedArmChoice(rule)) out.add(name);
	}
	return out;
}

function collectAliasedByParents(
	rawRules: Record<string, Rule<'evaluate'>>,
	ctx: Pick<LinkCtx, 'kindEntries' | 'copyBase'>
): {
	parentAliasedKinds: ReadonlySet<string>;
	visibleAliasTargets: ReadonlyMap<string, readonly string[]>;
} {
	const parentAliasedKinds = new Set<string>();
	const visibleAliasTargets = new Map<string, string[]>();
	function walk(rule: Rule<'link'>): void {
		if (rule.type === ALIAS) {
			if (rule.named && rule.content.type === SYMBOL) {
				const source = rule.content.name;
				if (isParserHiddenKind(source, ctx.kindEntries)) {
					parentAliasedKinds.add(source);
				} else if (typeof rule.value === 'string' && ctx.copyBase(source) !== rule.value && !isParserHiddenKind(rule.value, ctx.kindEntries)) {
					const arr = visibleAliasTargets.get(rule.value);
					if (arr) {
						if (!arr.includes(source)) arr.push(source);
					} else {
						visibleAliasTargets.set(rule.value, [source]);
					}
				}
			}
			walk(rule.content);
			return;
		}
		if ('members' in rule && Array.isArray((rule as ChoiceRule<'link'> | SeqRule<'link'>).members)) {
			for (const m of (rule as ChoiceRule<'link'> | SeqRule<'link'>).members) walk(m);
		}
		if ('content' in rule && (rule as { content?: Rule<'link'> }).content) {
			walk((rule as { content: Rule<'link'> }).content);
		}
	}
	for (const rule of Object.values(rawRules)) walk(rule as Rule<'link'>);
	return { parentAliasedKinds, visibleAliasTargets };
}

function collectTopLevelAliasBodies(
	resolvedRules: Record<string, Rule<'link'>>,
	ctx: LinkCtx,
	complexAliasTargetHidden?: ReadonlySet<string>
): Map<string, Rule<'link'>> {
	const rawRules = ctx.rules;
	const out = new Map<string, Rule<'link'>>();
	for (const [name, rule] of Object.entries(rawRules)) {
		if (!(name in resolvedRules)) continue;
		if (rule.hidden !== true) continue;
		const content = extractTopLevelNamedAliasContent(rule as Rule<'link'>);
		if (!content) continue;
		if (complexAliasTargetHidden && content.type === SYMBOL && complexAliasTargetHidden.has(content.name)) {
			continue;
		}
		const resolvedContent = resolveRule(content, ctx, name);
		out.set(name, dereferenceTopLevelAliasBody(resolvedContent, ctx, resolvedRules, new Set()));
	}
	return out;
}

interface LiteralAliasSite {
	readonly display: string;
	readonly text: string;
	readonly id: number;
}

function literalAliasSites(ruleBags: readonly Record<string, Rule<'link'>>[], ctx: StampKindIdsCtx): LiteralAliasSite[] {
	const { kindEntries } = ctx;
	const out: LiteralAliasSite[] = [];
	const terminalTexts = (rule: Rule<'link'>): string[] | undefined => {
		if (rule.type === STRING) return [rule.value];
		if (rule.type === CHOICE) {
			const texts: string[] = [];
			for (const m of (rule as { members: Rule<'link'>[] }).members) {
				const inner = terminalTexts(m);
				if (inner === undefined) return undefined;
				texts.push(...inner);
			}
			return texts;
		}
		const content = (rule as { content?: Rule<'link'> }).content;
		if (content !== undefined) return terminalTexts(content);
		return undefined;
	};
	const visit = (rule: Rule<'link'>): void => {
		if (fixed.has(rule)) return;
		if (rule.type === SYMBOL) {
			if (rule.literal !== undefined && rule.kindId !== undefined && rule.aliasedTo !== undefined) {
				out.push({ display: rule.aliasedTo, text: rule.literal, id: rule.kindId });
			}
			return;
		}
		if (rule.type === ALIAS && rule.named) {
			const texts = terminalTexts(rule.content);
			if (texts !== undefined) {
				for (const text of texts) {
					const entry = findEntryForLiteralText(kindEntries, text);
					if (entry !== undefined) out.push({ display: rule.value, text, id: storageKindIdOf(entry) });
				}
				return;
			}
		}
		const members = (rule as { members?: Rule<'link'>[] }).members;
		if (Array.isArray(members)) for (const m of members) visit(m);
		const content = (rule as { content?: Rule<'link'> }).content;
		if (content !== undefined) visit(content);
	};
	const fixed = new Set(ruleBags.flatMap((bag) => [...fixedNamesOf(bag)]));
	for (const bag of ruleBags) for (const rule of Object.values(bag)) visit(rule);
	return out;
}

function collectTerminalAliasWireIds(sites: readonly LiteralAliasSite[]): Map<string, readonly number[]> {
	const out = new Map<string, number[]>();
	const add = (kind: string, id: number): void => {
		const ids = out.get(kind);
		if (ids === undefined) out.set(kind, [id]);
		else if (!ids.includes(id)) ids.push(id);
	};
	for (const { display, id } of sites) {
		add(display, id);
		add(display.startsWith('_') ? display.replace(/^_+/, '') : `_${display}`, id);
	}
	return out;
}

function displayLexemesOf(patterns: ReadonlyMap<string, string>, sites: readonly LiteralAliasSite[]): Map<string, readonly string[]> {
	const out = new Map<string, string[]>();
	for (const { display, text } of sites) {
		const pattern = patterns.get(display);
		const dfa = pattern === undefined ? undefined : patternDfa(pattern);
		if (dfa === undefined || !dfaAccepts(dfa, text)) continue;
		const texts = out.get(display) ?? [];
		if (!texts.includes(text)) texts.push(text);
		out.set(display, texts);
	}
	return out;
}

const fixedNameWalker = new RuleWalker<AnyRule>();

function isLiteralAlias(rule: AnyRule): boolean {
	if (rule.type === ALIAS) return rule.named && (rule.content.type === STRING || (rule.content.type === SYMBOL && rule.content.literal !== undefined));
	return rule.type === SYMBOL && rule.literal !== undefined && rule.aliasedTo !== undefined;
}

function fixedNamesOf<R extends AnyRule>(rules: Readonly<Record<string, R>>): ReadonlySet<R> {
	const out = new Set<R>();
	for (const rule of Object.values(rules)) {
		fixedNameWalker.find(rule, (node) => {
			if (node.type !== FIELD) return false;
			const content = unwrapPrec(node.content);
			if (isLiteralAlias(content)) out.add(content as R);
			return false;
		});
	}
	return out;
}

function extractTopLevelNamedAliasContent(rule: Rule<'link'>): Rule<'link'> | undefined {
	if (rule.type === ALIAS && rule.named) return rule.content;
	if (rule.type === TOKEN) {
		return extractTopLevelNamedAliasContent((rule as { content: Rule<'link'> }).content);
	}
	return undefined;
}

function dereferenceTopLevelAliasBody(
	rule: Rule<'link'>,
	ctx: LinkCtx,
	resolvedRules: Record<string, Rule<'link'>>,
	seen: Set<string>
): Rule<'link'> {
	const supertypes = ctx.supertypes;
	if (rule.type !== SYMBOL) return rule;
	const refName = rule.name;
	if (supertypes.has(refName)) return rule;
	if (seen.has(refName)) return rule;
	const target = resolvedRules[refName];
	if (!target) return rule;
	seen.add(refName);
	return { ...dereferenceTopLevelAliasBody(target, ctx, resolvedRules, seen), inlinedFrom: refName };
}

const TOKEN_NAMES: Record<string, string> = {
	';': 'semi',
	'{': 'brace',
	'}': 'close_brace',
	'(': 'paren',
	')': 'close_paren',
	'[': 'bracket',
	']': 'close_bracket',
	',': 'comma',
	':': 'colon',
	'.': 'dot',
	'::': 'path',
	'->': 'arrow',
	'=>': 'fat_arrow',
	'=': 'eq',
	'!': 'bang',
	'?': 'question',
	'<': 'lt',
	'>': 'gt',
	'+': 'plus',
	'-': 'minus',
	'*': 'star',
	'/': 'slash',
	'%': 'percent',
	'&': 'amp',
	'|': 'pipe',
	'^': 'caret',
	'~': 'tilde',
	'#': 'hash',
	'@': 'at',
	'==': 'eqeq',
	'!=': 'neq',
	'<=': 'le',
	'>=': 'ge',
	'&&': 'andand',
	'||': 'oror',
	'<<': 'shl',
	'>>': 'shr',
	'**': 'starstar',
	'...': 'ellipsis',
	'..': 'dotdot',
	'..=': 'dotdoteq',
	'+=': 'pluseq',
	'-=': 'minuseq',
	'*=': 'stareq',
	'/=': 'slasheq',
	'%=': 'percenteq',
	'&=': 'ampeq',
	'|=': 'pipeeq',
	'^=': 'careteq',
	'<<=': 'shleq',
	'>>=': 'shreq',
	'**=': 'starstareq',
	'//': 'slashslash',
	'//=': 'slashslasheq',
	'++': 'plusplus',
	'--': 'minusminus',
	':=': 'coloneq',
	'<>': 'ltgt',
	'@=': 'ateq',
	'0b': 'tok_0b',
	'0B': 'tok_0B',
	'0o': 'tok_0o',
	'0O': 'tok_0O',
	'0x': 'tok_0x',
	'0X': 'tok_0X'
};

function charFallback(token: string): string {
	const CHAR_NAMES: Record<string, string> = {
		'!': 'bang',
		'"': 'dq',
		'#': 'hash',
		$: 'dollar',
		'%': 'pct',
		'&': 'amp',
		"'": 'sq',
		'(': 'lp',
		')': 'rp',
		'*': 'star',
		'+': 'plus',
		',': 'comma',
		'-': 'minus',
		'.': 'dot',
		'/': 'slash',
		':': 'colon',
		';': 'semi',
		'<': 'lt',
		'=': 'eq',
		'>': 'gt',
		'?': 'q',
		'@': 'at',
		'[': 'lb',
		'\\': 'bs',
		']': 'rb',
		'^': 'caret',
		'`': 'bt',
		'{': 'lbr',
		'|': 'pipe',
		'}': 'rbr',
		'~': 'tilde',
		' ': 'sp',
		'\t': 'tab',
		'\n': 'nl',
		'\r': 'cr'
	};
	return 'tok_' + [...token].map((c) => CHAR_NAMES[c] ?? (/[\w]/.test(c) ? c : 'x')).join('_');
}

export function tokenToName(token: string): string {
	if (TOKEN_NAMES[token]) return TOKEN_NAMES[token];
	if (/^[\w_]+$/.test(token)) return token;
	return charFallback(token);
}

function resolveRule(rule: Rule<'link'>, ctx: LinkCtx, currentName: string): Rule<'link'> {
	switch (rule.type) {
		case SEQ:
			return {
				...rule,
				members: rule.members.map((m) => resolveRule(m, ctx, currentName))
			};

		case CHOICE: {
			return {
				...rule,
				members: rule.members.map((m) => resolveRule(m, ctx, currentName))
			};
		}

		case OPTIONAL: {
			const content = resolveRule(rule.content, ctx, currentName);
			return { ...rule, content };
		}

		case REPEAT:
			return {
				...rule,
				content: resolveRule(rule.content, ctx, currentName)
			};

		case REPEAT1:
			return resolveRepeat1PreservingNonEmpty(rule, ctx, currentName);

		case FIELD:
			return {
				...rule,
				content: resolveRule(rule.content, ctx, currentName)
			};

		case TOKEN:
			return {
				...rule,
				content: resolveRule(rule.content, ctx, currentName)
			};

		case ALIAS: {
			if (rule.named && rule.value && !isParserHiddenKind(rule.value, ctx.kindEntries)) {
				const content = resolveRule(rule.content, ctx, currentName);
				if (content.type === STRING || aliasedSymbolWithin(content) !== undefined) return { ...rule, content };
				if (ctx.rules[rule.value] === undefined) return { ...rule, content };
				return withId({ type: SYMBOL, name: rule.value, inline: false }, rule.id);
			}
			if (
				!rule.named &&
				typeof rule.value === 'string' &&
				rule.value.length > 0 &&
				!isParserHiddenKind(rule.value, ctx.kindEntries) &&
				!ctx.isWordShaped(rule.value)
			) {
				return literalReplacing({ type: STRING, value: rule.value }, aliasesImmediateToken(rule.content, ctx), rule.id, [rule, rule.content]);
			}
			return resolveRule(rule.content, ctx, currentName);
		}

		case SYMBOL:
			return rule.inline === true ? resolveSymbolRoleOrPass(rule, ctx) : rule;

		case STRING:
		case PATTERN:
		case SUPERTYPE:
		case INDENT:
		case DEDENT:
		case NEWLINE:
			return rule;

		default:
			return rule;
	}
}

function resolveRepeat1PreservingNonEmpty(rule: Repeat1Rule, ctx: LinkCtx, currentName: string): Rule<'link'> {
	return {
		...rule,
		content: resolveRule(rule.content, ctx, currentName)
	};
}

function aliasesImmediateToken(content: Rule<'link'>, ctx: LinkCtx): boolean {
	if (content.type !== SYMBOL) return isImmediateToken(content);
	const stamp = ctx.renderAsStamps.literals[content.name];
	if (stamp !== undefined) return stamp.immediate;
	const body = ctx.rules[content.name];
	return body !== undefined && isImmediateToken(body);
}

function aliasedSymbolWithin(content: Rule<'link'>): SymbolRule<'link'> | undefined {
	if (content.type === SYMBOL) return content;
	if (content.type === TOKEN) {
		return aliasedSymbolWithin(content.content);
	}
	return undefined;
}

const ROLE_TO_RULE_TYPE = {
	indent: INDENT,
	dedent: DEDENT,
	newline: NEWLINE
} as const;
const RULE_TYPE_TO_ROLE = {
	[INDENT]: 'indent',
	[DEDENT]: 'dedent',
	[NEWLINE]: 'newline'
} as const;

function resolveSymbolRoleOrPass(rule: SymbolRule<'link'>, ctx: LinkCtx): Rule<'link'> {
	const { rules: allRules, externalRoles } = ctx;
	const preBound = externalRoles.get(rule.name);
	if (preBound && !isZeroWidthRole(preBound.role)) {
		return { type: ROLE_TO_RULE_TYPE[preBound.role], inlinedFrom: rule.name } as Rule<'link'>;
	}
	const target = allRules[rule.name];
	if (target && (target.type === INDENT || target.type === DEDENT || target.type === NEWLINE)) {
		externalRoles.set(rule.name, { role: RULE_TYPE_TO_ROLE[target.type] });
		return { ...target, inlinedFrom: rule.name };
	}
	return rule;
}

function classifyHiddenRule(
	rule: Rule<'link'>,
	ctx: LinkCtx,
	name: string,
	rules: Record<string, Rule<'link'>>
): Rule<'link'> {
	if (isEnumChoiceRule(rule) || rule.type === SUPERTYPE) {
		return rule;
	}

	if (rule.type === CHOICE) {
		return classifyHiddenChoiceRule(rule, ctx, name, rules);
	}

	return rule;
}

function flattenNestedChoiceMembers(members: readonly Rule<'link'>[]): Rule<'link'>[] {
	const flat: Rule<'link'>[] = [];
	for (const m of members) {
		if (m.type === CHOICE) {
			flat.push(...flattenNestedChoiceMembers(m.members));
		} else {
			flat.push(m);
		}
	}
	return flat;
}

function classifyHiddenChoiceRule(
	rule: ChoiceRule<'link'>,
	ctx: LinkCtx,
	name: string,
	rules: Record<string, Rule<'link'>>
): Rule<'link'> {
	const { supertypes, hiddenNamedArmChoices } = ctx;
	const shape = hiddenChoiceClass(rule, (n) => rules[n], hiddenNamedArmChoices.has(name));
	const enumMembers = rule.members.map((m): StringRule<'link'> | SymbolRule<'link'> | undefined => {
		if (m.type === STRING) return m;
		if (m.type === SYMBOL) {
			const sym = m as SymbolRule<'link'>;
			if (sym.literal !== undefined) return sym;
		}
		if (m.type === ALIAS && m.named) {
			if (m.content.type === STRING) {
				return withId({ type: SYMBOL, name: m.value, literal: m.content.value, inline: false }, m.id);
			}
			if (m.content.type === SYMBOL) {
				const storageBody = rules[m.content.name];
				if (storageBody !== undefined && storageBody.type === STRING) {
					return withId({ type: SYMBOL, name: m.value, literal: storageBody.value, inline: false }, m.id);
				}
			}
		}
		return undefined;
	});
	if (
		!supertypes.has(name) &&
		shape === 'enum' &&
		enumMembers.every((m): m is StringRule<'link'> | SymbolRule<'link'> => m !== undefined)
	) {
		const allStrings = enumMembers.every((m): m is StringRule<'link'> => m.type === STRING);
		return allStrings
			? normalizeEnumMembers(enumMembers as StringRule<'link'>[])
			: ({ type: CHOICE, members: enumMembers } as ChoiceRule<'link'>);
	}

	if (
		!isShownConcreteKind(name, ctx.kindEntries) &&
		((shape === 'supertype' && !isAliasedHiddenStorage(ctx.copyBase(name), ctx.kindEntries)) || supertypes.has(name))
	) {
		const flatMembers = flattenNestedChoiceMembers(rule.members);
		const subtypes = collectSubtypeRefs(rule, ctx);
		if (subtypes.length > 0) {
			const variantArms = flatMembers
				.map((m): string | null => {
					const core = m;
					if (!isAliasMintedRef(core, rules)) return null;
					if (core.type === ALIAS) {
						return core.named && core.content.type === SYMBOL ? core.content.name : null;
					}
					if (core.type === SYMBOL) return core.name;
					return null;
				})
				.filter((n): n is string => n !== null);
			return {
				type: SUPERTYPE,
				name,
				subtypes,
				...(rule.id === undefined ? {} : { id: rule.id }),
				...(supertypes.has(name) ? { declared: true as const } : {}),
				...(variantArms.length > 0 ? { variantArms } : {})
			} satisfies SupertypeRule<'link'>;
		}
	}

	return rule;
}

function collectSubtypeRefs(rule: Rule<'link'>, ctx: LinkCtx): SymbolRule<'link'>[] {
	const subtypes: SymbolRule<'link'>[] = [];
	const visit = (current: Rule<'link'>): void => {
		switch (current.type) {
			case SYMBOL:
				subtypes.push(current);
				return;
			case ALIAS:
				if (!current.named) return;
				if (current.content.type === SYMBOL) {
					const storageName = current.content.name;
					const parseName = typeof current.value === 'string' && current.value.length > 0 ? current.value : undefined;
					const annotations = aliasedAnnotations(current.annotations, current.content.annotations);
					subtypes.push({
						type: SYMBOL,
						name: storageName,
						...(parseName !== undefined && parseName !== storageName ? { aliasedTo: parseName } : {}),
						...(annotations === undefined ? {} : { annotations })
					});
				} else if (current.content.type === STRING) {
					const entry = findEntryForLiteralText(ctx.kindEntries, current.content.value);
					subtypes.push({
						type: SYMBOL,
						name: entry?.kind ?? current.content.value,
						literal: current.content.value,
						aliasedTo: current.value
					});
				} else {
					visit(current.content);
				}
				return;
			case STRING: {
				const entry = findEntryForLiteralText(ctx.kindEntries, current.value);
				subtypes.push({
					type: SYMBOL,
					name: entry?.kind ?? current.value,
					literal: current.value,
					...(current.annotations === undefined ? {} : { annotations: current.annotations })
				});
				return;
			}
			case CHOICE:
			case SEQ:
				for (const member of current.members) visit(member);
				return;
			case TOKEN:
			case OPTIONAL:
			case REPEAT:
			case REPEAT1:
				visit(current.content);
				return;
			default:
				return;
		}
	};
	visit(rule);
	return subtypes;
}

export function enrichPositions(rules: Record<string, Rule<'link'>>, refs: SymbolRef[]): void {
	for (const ref of refs) {
		const rule = rules[ref.from];
		if (!rule || rule.type !== SEQ) continue;
		const idx = rule.members.findIndex((m) => m.type === SYMBOL && m.name === ref.to);
		if (idx >= 0) ref.position = idx;
	}
}

export function computeParentSets(refs: SymbolRef[]): Map<string, SymbolRef[]> {
	const parents = new Map<string, SymbolRef[]>();
	for (const ref of refs) {
		const existing = parents.get(ref.to);
		if (existing) {
			existing.push(ref);
		} else {
			parents.set(ref.to, [ref]);
		}
	}
	return parents;
}

function liftTerminatedList(body: SeqRule<'link'> | ChoiceRule<'link'>, ctx: LinkCtx): Rule<'link'> | null {
	const info = separatedListBodyInfo(body, ctx.sourceSymbols);
	if (info?.form !== 'terminated') return null;
	const lone = info.singleElementNoTrailingKinds;
	const list = absorbDroppedIds<Repeat1Rule<'link'>>(
		{
			type: REPEAT1,
			content: liftSeparators(info.element, ctx),
			separator: { value: info.separatorRule, trailing: 'optional', terminated: true, ...(lone === undefined ? {} : { singleElementNoTrailingKinds: lone }) }
		},
		...body.members
	);
	return { ...body, type: SEQ, members: [list] } as SeqRule<'link'>;
}

function liftListBesideLoneElements(body: ChoiceRule<'link'>, ctx: LinkCtx): Rule<'link'> | null {
	if (separatedListBodyInfo(body, ctx.sourceSymbols) === null) return null;
	const { members, ...own } = body;
	const { list } = separatedListAt(members.find((arm) => arm.type === SEQ) as SeqRule<'link'>, 0, ctx)!;
	return absorbDroppedIds({ ...own, ...list } as Rule<'link'>, ...members);
}

function separatedListAt(seq: SeqRule<'link'>, start: number, ctx: LinkCtx): { list: Rule<'link'>; end: number; whole: boolean } | null {
	for (let end = seq.members.length; end >= start + 2; end--) {
		const info = separatedListBodyInfo({ type: SEQ, members: seq.members.slice(start, end) } as SeqRule<'link'>, ctx.sourceSymbols);
		if (info === null || info.form === 'terminated' || info.repeat === undefined) continue;
		const separator = { value: info.separatorRule, trailing: info.trailing, leading: info.leading, ...(info.finalKinds === undefined ? {} : { finalKinds: info.finalKinds }), ...(info.lastElementNoTrailingKinds === undefined ? {} : { lastElementNoTrailingKinds: info.lastElementNoTrailingKinds }) };
		const element = liftSeparators(info.final ?? info.element, ctx);
		const content = info.outerElement === undefined ? element : absorbAlignedIds(element, liftSeparators(info.outerElement, ctx));
		const whole = info.form === 'head' && start === 0 && end === seq.members.length;
		const list = absorbDroppedIds(
			{
				...(info.form !== 'head' ? info.repeat : info.carrier === undefined || whole ? {} : carrySeqAttrs(info.carrier as SeqRule<'link'>)),
				...(info.form === 'head' || info.final !== undefined ? { type: REPEAT1 } : {}),
				...(info.form === 'head' && (info.repeat as { type?: string }).type === REPEAT1 ? { minimum: 2 } : {}),
				content,
				separator
			} as Rule<'link'>,
			...seq.members.slice(start, end)
		);
		return { list, end, whole };
	}
	return null;
}

function liftSeq(seq: SeqRule<'link'>, ctx: LinkCtx): Rule<'link'> {
	const members: Rule<'link'>[] = [];
	for (let i = 0; i < seq.members.length; ) {
		const found = separatedListAt(seq, i, ctx);
		if (found === null) {
			members.push(liftSeparators(seq.members[i]!, ctx));
			i++;
			continue;
		}
		if (found.whole) return { ...carrySeqAttrs(seq), ...found.list };
		members.push(found.list);
		i = found.end;
	}
	return { ...seq, members };
}
function carrySeqAttrs(seq: SeqRule<'link'>): Partial<SeqRule<'link'>> {
	const { members: _members, ...rest } = seq;
	return rest;
}

export function liftSeparators(rule: Rule<'link'>, ctx: LinkCtx): Rule<'link'> {
	switch (rule.type) {
		case SEQ:
			return liftTerminatedList(rule, ctx) ?? liftSeq(rule, ctx);
		case CHOICE:
			return liftTerminatedList(rule, ctx) ?? liftListBesideLoneElements(rule, ctx) ?? { ...rule, members: rule.members.map((m) => liftSeparators(m, ctx)) };
		case REPEAT:
		case REPEAT1: {
			const content = liftSeparators(rule.content, ctx);
			const sep = separatorOf(content, ctx.sourceSymbols);
			if (sep) {
				return absorbDroppedIds(
					{
						...rule,
						content: sep.content,
						separator: {
							value: sep.separator,
							trailing: sep.trailing ? 'mandatory' : undefined,
							leading: sep.trailing ? undefined : 'mandatory'
						}
					},
					content
				);
			}
			return { ...rule, content };
		}
		case OPTIONAL:
		case FIELD:
		case ALIAS:
			return { ...rule, content: liftSeparators(rule.content, ctx) };
		case TOKEN:
			return rule;
		default:
			return rule;
	}
}

export function resolveGroupPath(rule: Rule<'link'>, path: string): Rule<'link'> {
	const segments = path.split('/').filter((s) => s.length > 0);
	let cur: Rule<'link'> = rule;
	for (let i = 0; i < segments.length; i++) {
		const seg = segments[i]!;
		const idx = parseInt(seg, 10);
		if (Number.isNaN(idx)) {
			throw new ConfigError(`group path '${path}' has non-numeric segment '${seg}' at position ${i}`);
		}
		cur = stepInto(cur, idx, path);
	}
	return cur;
}
function stepInto(rule: Rule<'link'>, idx: number, fullPath: string): Rule<'link'> {
	switch (rule.type) {
		case SEQ:
		case CHOICE: {
			const m = rule.members[idx];
			if (!m) {
				throw new ConfigError(
					`group path '${fullPath}' does not resolve: index ${idx} out of range in ${rule.type} of ${rule.members.length} members`
				);
			}
			return m;
		}
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
		case FIELD:
		case TOKEN:
		case ALIAS:
			if (idx !== 0) {
				throw new ConfigError(
					`group path '${fullPath}' does not resolve: index ${idx} invalid for wrapper '${rule.type}' (only 0 is content)`
				);
			}
			return (rule as { content: Rule<'link'> }).content;
		default:
			throw new ConfigError(`group path '${fullPath}' does not resolve: cannot descend into rule of type '${rule.type}'`);
	}
}

export interface DeriveSynthesizedNameArgs {
	parentKind: string;
	discriminator: string;
}

export class ConfigError extends Error {}

export interface ConfigIssue {
	readonly ownerKind: string;
	readonly message: string;
}

function recordConfigIssue(
	code: 'groups-config-invalid' | 'refine-config-invalid',
	issue: ConfigIssue,
	ctx: LinkCtx
): void {
	ctx.diagnostics.fail({
		code,
		scope: 'compiler',
		phase: 'link',
		message: issue.message,
		details: { grammar: ctx.grammar.name, kind: issue.ownerKind }
	});
}

export function deriveSynthesizedName(args: DeriveSynthesizedNameArgs): string {
	const { parentKind, discriminator } = args;
	const base = parentKind.startsWith('_') ? parentKind : '_' + parentKind;
	return [base, discriminator].join('_');
}

export interface ValidateGroupsArgs {
	groups: Record<string, Record<string, string> | undefined>;
	rules: Record<string, Rule<'link'>>;
	warn?: (msg: string) => void;
}

export interface ValidGroupsConfig {
	readonly groups: Record<string, Record<string, string>>;
	readonly issues: readonly ConfigIssue[];
}

export function validateGroupsConfig(args: ValidateGroupsArgs): ValidGroupsConfig {
	const { groups, rules, warn } = args;
	const emitWarn = warn ?? ((msg: string) => console.warn(`[groups] ${msg}`));
	const valid: Record<string, Record<string, string>> = {};
	const issues: ConfigIssue[] = [];

	for (const [kind, lifts] of Object.entries(groups)) {
		if (!lifts) continue;
		const root = rules[kind];
		if (!root) {
			issues.push({ ownerKind: kind, message: `groups['${kind}']: kind not in rule map` });
			continue;
		}
		const liftPaths = Object.keys(lifts);

		for (const path of liftPaths) {
			const issue = groupLiftIssue(kind, path, { lifts, liftPaths, root, rules, emitWarn });
			if (issue !== undefined) {
				issues.push({ ownerKind: kind, message: issue });
				continue;
			}
			valid[kind] = { ...valid[kind], [path]: lifts[path]! };
		}
	}
	return { groups: valid, issues };
}

interface GroupLiftCtx {
	readonly lifts: Record<string, string>;
	readonly liftPaths: readonly string[];
	readonly root: Rule<'link'>;
	readonly rules: Record<string, Rule<'link'>>;
	readonly emitWarn: (msg: string) => void;
}

function groupLiftIssue(kind: string, path: string, ctx: GroupLiftCtx): string | undefined {
	const discriminator = ctx.lifts[path]!;
	let target: Rule<'link'>;
	try {
		target = resolveGroupPath(ctx.root, path);
	} catch (e) {
		if (!(e instanceof ConfigError)) throw e;
		return `groups['${kind}']['${path}']: ${e.message}`;
	}
	if (discriminator.length === 0) return `groups['${kind}']['${path}']: discriminator must be a non-empty identifier`;
	if (!isAsciiIdentifier(discriminator)) {
		return `groups['${kind}']['${path}']: discriminator '${discriminator}' is not a valid identifier`;
	}
	for (const otherPath of ctx.liftPaths) {
		if (otherPath !== path && isAncestorPath(path, otherPath)) {
			return `groups['${kind}']['${path}'] contains another group lift at '${otherPath}'; nested group lifts are not supported`;
		}
	}
	const synthName = deriveSynthesizedName({ parentKind: kind, discriminator });
	if (synthName in ctx.rules) {
		return `groups['${kind}']['${path}'] would synthesize ${synthName}, but a rule with that name already exists; pick a different discriminator`;
	}
	if (!hasStructuralMember(target)) {
		ctx.emitWarn(`groups['${kind}']['${path}']: lifted body has no structural members (purely literal/punctuation content)`);
	}
	return undefined;
}
function isAncestorPath(ancestor: string, descendant: string): boolean {
	if (ancestor === descendant) return false;
	const a = ancestor.split('/');
	const d = descendant.split('/');
	if (a.length >= d.length) return false;
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== d[i]) return false;
	}
	return true;
}
function hasStructuralMember(rule: Rule<'link'>): boolean {
	switch (rule.type) {
		case FIELD:
		case SYMBOL:
		case SUPERTYPE:
			return true;
		case SEQ:
		case CHOICE:
			return rule.members.some(hasStructuralMember);
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
		case TOKEN:
		case ALIAS:
			return hasStructuralMember((rule as { content: Rule<'link'> }).content);
		default:
			return false;
	}
}

export interface ApplyGroupOverridesArgs {
	rules: Record<string, Rule<'link'>>;
	groups: Record<string, Record<string, string> | undefined>;
	warn?: (msg: string) => void;
}

export interface ApplyGroupOverridesResult {
	rules: Record<string, Rule<'link'>>;
	synthesizedKinds: readonly string[];
	issues: readonly ConfigIssue[];
}

export function applyGroupOverrides(args: ApplyGroupOverridesArgs): ApplyGroupOverridesResult {
	const { groups, issues } = validateGroupsConfig(args);

	const newRules: Record<string, Rule<'link'>> = { ...args.rules };
	const synthesizedKinds: string[] = [];

	for (const [kind, lifts] of Object.entries(groups)) {
		if (!lifts || Object.keys(lifts).length === 0) continue;
		const sortedPaths = Object.keys(lifts).sort((a, b) => b.length - a.length);
		let parentBody = clone(newRules[kind]!);

		for (const path of sortedPaths) {
			const discriminator = lifts[path]!;
			const synName = deriveSynthesizedName({ parentKind: kind, discriminator });
			const target = resolveGroupPath(parentBody, path);
			const aliasFace = namedAliasFaceOf(target);
			if (aliasFace !== undefined) {
				console.warn(
					`[codegen] group-lift ${kind}/${path} (${discriminator}) rides the visible alias '${aliasFace}' — no hidden kind minted`
				);
				continue;
			}
			const { liftedBody, replacement } = liftRule(target, synName, discriminator);

			parentBody = replaceAtPath(parentBody, path, replacement);
			newRules[synName] = { ...liftedBody, annotations: { ...liftedBody.annotations, hoisted: true } };
			synthesizedKinds.push(synName);
		}

		newRules[kind] = parentBody;
	}

	return { rules: newRules, synthesizedKinds, issues };
}
function namedAliasFaceOf(target: Rule<'link'>): string | undefined {
	switch (target.type) {
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
			return namedAliasFaceOf(target.content);
		case CHOICE: {
			const arms = target.members.filter((m) => !isBlank(m));
			return arms.length === 1 ? namedAliasFaceOf(arms[0]!) : undefined;
		}
		case ALIAS:
			return target.named === true ? target.value : undefined;
		case SEQ:
		case FIELD:
		case SUPERTYPE:
		case STRING:
		case PATTERN:
		case INDENT:
		case DEDENT:
		case NEWLINE:
		case EOF:
		case SYMBOL:
		case TOKEN:
			return undefined;
		default:
			return assertNever(target);
	}
}

function liftRule(
	target: Rule<'link'>,
	synName: string,
	_discriminator: string
): { liftedBody: Rule<'link'>; replacement: Rule<'link'> } {
	const synSym = { ...sym(synName), annotations: makeAnnotations({ symbolSource: 'group-lift' }) };
	switch (target.type) {
		case OPTIONAL:
			return {
				liftedBody: target.content,
				replacement: { type: OPTIONAL, content: synSym } as Rule<'link'>
			};
		case REPEAT:
			return {
				liftedBody: target.content,
				replacement: { type: REPEAT, content: synSym, separator: target.separator } as Rule<'link'>
			};
		case REPEAT1:
			return {
				liftedBody: target.content,
				replacement: { type: REPEAT1, content: synSym, separator: target.separator } as Rule<'link'>
			};
		default:
			return { liftedBody: target, replacement: synSym };
	}
}
function clone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

interface RenderAsLiteralStamp {
	readonly value: string;
	readonly immediate: boolean;
	readonly followedBy?: string;
}

export interface RenderAsStamps {
	readonly literals: Readonly<Record<string, RenderAsLiteralStamp>>;
	readonly blanks: ReadonlySet<string>;
}

export function renderAsStampsOf(renderAs: Readonly<Record<string, Rule<'evaluate'>>>, visibleAs: Readonly<Record<string, string>> = {}): RenderAsStamps {
	const literals: Record<string, RenderAsLiteralStamp> = {};
	const blanks = new Set<string>();
	for (const [sym, body] of Object.entries(renderAs)) {
		if (Object.hasOwn(visibleAs, sym)) continue;
		const text = body.type === TOKEN ? body.content : body;
		if (text.type === STRING) literals[sym] = { value: text.value, immediate: isImmediateToken(body), ...(text.followedBy === undefined ? {} : { followedBy: text.followedBy }) };
		else if (isBlank(body)) blanks.add(sym);
	}
	return { literals, blanks };
}

export function stampStaticRenderAs(
	rules: Record<string, Rule<'link'>>,
	stamps: RenderAsStamps,
	kindEntries: readonly GeneratedKindEntry[]
): Record<string, Rule<'link'>> {
	const { literals: renderStamps, blanks: blankStamps } = stamps;
	if (Object.keys(renderStamps).length === 0 && blankStamps.size === 0) return rules;

	const symToLit: Record<string, RenderAsLiteralStamp> = { ...renderStamps };
	for (const [sym, body] of Object.entries(rules)) {
		if (sym in symToLit) continue;
		if (body.type !== STRING) continue;
		for (const [renderKey, stamp] of Object.entries(renderStamps)) {
			if (sym.endsWith(renderKey) && body.value === stamp.value) {
				symToLit[sym] = stamp;
				break;
			}
		}
	}
	if (Object.keys(symToLit).length === 0 && blankStamps.size === 0) return rules;

	const out: Record<string, Rule<'link'>> = {};
	for (const [name, rule] of Object.entries(rules)) {
		if (blankStamps.has(name)) continue;
		out[name] = rewriteRuleForStamp(rule, { symToLit, blankStamps, kindEntries });
	}
	return out;
}
interface RenderAsStampCtx {
	readonly symToLit: Record<string, RenderAsLiteralStamp>;
	readonly blankStamps: ReadonlySet<string>;
	readonly kindEntries: readonly GeneratedKindEntry[];
}
function literalReplacing(
	literal: StringRule<'link'>,
	immediate: boolean,
	id: RuleId | undefined,
	replaced: readonly Rule<'link'>[]
): Rule<'link'> {
	const lowered: Rule<'link'> = immediate ? { type: TOKEN, content: literal, immediate: true } : literal;
	return absorbIds(withId(lowered, id), ...replaced);
}
function literalRuleForStamp(
	stamp: RenderAsLiteralStamp,
	symbol: string,
	id: RuleId | undefined,
	replaced: readonly Rule<'link'>[],
	ctx: RenderAsStampCtx
): Rule<'link'> {
	const parsedAs = findEntryForKindName(ctx.kindEntries, symbol);
	const literal: StringRule<'link'> = {
		type: STRING,
		value: stamp.value,
		...(stamp.followedBy === undefined ? {} : { followedBy: stamp.followedBy }),
		...(parsedAs === undefined ? {} : { resolvedKindId: parsedAs.id }),
		...(isParserHiddenKind(symbol, ctx.kindEntries) ? {} : { aliasedTo: symbol })
	};
	return literalReplacing(literal, stamp.immediate, id, replaced);
}
function followedByOf(rule: Rule<'link'> | undefined): string | undefined {
	const text = rule?.type === TOKEN ? rule.content : rule;
	return text?.type === STRING ? text.followedBy : undefined;
}
function requiredBehindText(members: readonly Rule<'link'>[]): Rule<'link'>[] {
	const last = members.at(-1);
	return last?.type === OPTIONAL && followedByOf(members.at(-2)) !== undefined ? [...members.slice(0, -1), last.content] : [...members];
}
function rewriteRuleForStamp(rule: Rule<'link'>, ctx: RenderAsStampCtx): Rule<'link'> {
	const { symToLit, blankStamps } = ctx;
	switch (rule.type) {
		case SYMBOL: {
			const stamp = symToLit[rule.name];
			if (stamp !== undefined) return literalRuleForStamp(stamp, rule.name, rule.id, [rule], ctx);
			if (blankStamps.has(rule.name)) return withId({ type: CHOICE, members: [] }, rule.id);
			return rule;
		}

		case FIELD: {
			const inner = unwrapAliasForCheck(rule.content);
			if (inner.type === SYMBOL) {
				const stamp = symToLit[inner.name];
				if (stamp !== undefined) return literalRuleForStamp(stamp, inner.name, rule.id ?? inner.id, [rule, rule.content, inner], ctx);
				if (blankStamps.has(inner.name)) return withId({ type: CHOICE, members: [] }, rule.id);
			}
			return { ...rule, content: rewriteRuleForStamp(rule.content, ctx) };
		}

		case ALIAS:
			return rule;

		case TOKEN:
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
			return { ...rule, content: rewriteRuleForStamp(rule.content, ctx) } as Rule<'link'>;

		case SEQ:
			return { ...rule, members: requiredBehindText(rule.members.map((m) => rewriteRuleForStamp(m, ctx))) };

		case CHOICE: {
			const stamped = { ...rule, members: rule.members.map((m) => rewriteRuleForStamp(m, ctx)) };
			if (!stamped.members.some(isBlank)) return stamped;
			const content = optionalContentOf(stamped);
			return withId(content === undefined ? { type: CHOICE, members: [] } : { type: OPTIONAL, content }, rule.id);
		}

		default:
			return rule;
	}
}
function unwrapAliasForCheck(rule: Rule<'link'>): Rule<'link'> {
	if (rule.type === TOKEN) return unwrapAliasForCheck(rule.content);
	return rule;
}

export interface RefinePathResolution {
	readonly fieldName: string | undefined;
	readonly ruleId: RuleId | undefined;
	readonly choice: ChoiceRule<'link'> | EnumRule<'link'>;
}

export function refineFormIssue(
	kind: string,
	rule: Rule<'link'>,
	form: RefineForm,
	rules?: Readonly<Record<string, Rule<'link'>>>
): string | undefined {
	try {
		for (const [pathStr, selection] of Object.entries(form.selections)) {
			const resolution = resolveRefinePath(kind, form.name, pathStr, rule, rules);
			validateSelection(kind, form.name, pathStr, resolution.choice, selection);
		}
		return undefined;
	} catch (e) {
		if (!(e instanceof ConfigError)) throw e;
		return e.message;
	}
}

export function resolveRefinePath(
	kind: string,
	formName: string,
	pathStr: string,
	rule: Rule<'link'>,
	rules?: Readonly<Record<string, Rule<'link'>>>
): RefinePathResolution {
	const segments = parsePath(pathStr);
	if (segments.length === 0) {
		throw new ConfigError(`refine(${kind}) form '${formName}': path '${pathStr}' is empty`);
	}
	let cur: Rule<'link'> = rule;
	let fieldName: string | undefined;
	for (let i = 0; i < segments.length; i++) {
		const seg = segments[i]!;
		const res = stepPath(cur, seg, kind, formName, pathStr);
		cur = res.next;
		if (seg.kind === 'fieldName') fieldName = seg.name;
	}
	const final = unwrapToChoice(cur, rules);
	if (!final) {
		throw new ConfigError(
			`refine(${kind}) form '${formName}': path '${pathStr}' does not resolve to a choice (got '${cur.type}')`
		);
	}
	return { fieldName, ...final };
}
function stepPath(
	rule: Rule<'link'>,
	seg: PathSegment,
	kind: string,
	formName: string,
	pathStr: string
): { next: Rule<'link'> } {
	switch (seg.kind) {
		case 'fieldName': {
			const target = findFieldByName(rule, seg.name);
			if (!target) {
				throw new ConfigError(
					`refine(${kind}) form '${formName}': path '${pathStr}' segment '${seg.name}:' does not match any field in rule (type '${rule.type}')`
				);
			}
			return { next: target.content };
		}
		case 'index': {
			const members = membersOf(rule);
			if (!members) {
				throw new ConfigError(
					`refine(${kind}) form '${formName}': path '${pathStr}' segment '${seg.value}' cannot descend into '${rule.type}'`
				);
			}
			const idx = seg.value < 0 ? members.length + seg.value : seg.value;
			if (idx < 0 || idx >= members.length) {
				throw new ConfigError(
					`refine(${kind}) form '${formName}': path '${pathStr}' segment '${seg.value}' out of bounds for ${rule.type} (length ${members.length})`
				);
			}
			return { next: members[idx]! };
		}
		case 'wildcard': {
			const members = membersOf(rule);
			if (members && members.length > 0) {
				return { next: members[0]! };
			}
			const content = singleContentOf(rule);
			if (content) return { next: content };
			throw new ConfigError(
				`refine(${kind}) form '${formName}': path '${pathStr}' wildcard cannot descend into '${rule.type}'`
			);
		}
		case 'kind-match':
			throw new ConfigError(
				`refine(${kind}) form '${formName}': path '${pathStr}' uses kind-match '(${seg.name})' — refine paths only support positional indices and 'name:' field traversal`
			);
		case 'literal':
			throw new ConfigError(
				`refine(${kind}) form '${formName}': path '${pathStr}' uses literal '"${seg.text}"' — refine paths only support positional indices and 'name:' field traversal`
			);
	}
}
function unwrapToChoice(
	rule: Rule<'link'>,
	rules?: Readonly<Record<string, Rule<'link'>>>
): Pick<RefinePathResolution, 'choice' | 'ruleId'> | undefined {
	let cur = rule;
	let reference: Rule<'link'> | undefined;
	const visitedSymbols = new Set<string>();
	for (;;) {
		if (isChoice(cur)) return { choice: cur, ruleId: (reference ?? cur).id };
		if (isOptional(cur) || isRepeat(cur) || isRepeat1(cur)) {
			cur = cur.content;
			continue;
		}
		if (isSymbol(cur) && rules !== undefined) {
			if (visitedSymbols.has(cur.name)) return undefined;
			visitedSymbols.add(cur.name);
			const target = rules[cur.name];
			if (target !== undefined) {
				reference ??= cur;
				cur = target;
				continue;
			}
		}
		return undefined;
	}
}
function findFieldByName(rule: Rule<'link'>, fieldName: string): FieldRule | undefined {
	if (isField(rule)) return rule.name === fieldName ? rule : undefined;
	if (isSeq(rule)) {
		for (const m of rule.members) {
			const hit = findFieldByName(m, fieldName);
			if (hit) return hit;
		}
		return undefined;
	}
	if (isOptional(rule) || isRepeat(rule) || isRepeat1(rule)) {
		return findFieldByName(rule.content, fieldName);
	}
	return undefined;
}
function validateSelection(
	kind: string,
	formName: string,
	pathStr: string,
	choice: ChoiceRule<'link'> | EnumRule<'link'>,
	selection: number | string
): void {
	const arms: readonly Rule<'link'>[] = choice.members;
	if (typeof selection === 'number') {
		if (selection < 0 || selection >= arms.length) {
			throw new ConfigError(
				`refine(${kind}) form '${formName}': path '${pathStr}' selection index ${selection} out of range (choice has ${arms.length} branches)`
			);
		}
		return;
	}
	const stringValues = arms.map(unwrapToStringValue).filter((v): v is string => v !== undefined);
	if (!stringValues.includes(selection) && !arms.some((arm) => nodeArmOf(arm) !== undefined)) {
		throw new ConfigError(
			`refine(${kind}) form '${formName}': path '${pathStr}' selection '${selection}' does not match any string branch of the choice (available: ${stringValues.map((v) => `'${v}'`).join(', ') || '<none>'})`
		);
	}
}
function nodeArmOf(rule: Rule<'link'>): SymbolRule<'link'> | undefined {
	if (isField(rule)) return nodeArmOf(rule.content);
	return isSymbol(rule) && unwrapToStringValue(rule) === undefined ? rule : undefined;
}
function unwrapToStringValue(rule: Rule<'link'>): string | undefined {
	return literalTextOf(rule);
}

export function narrowedFieldLiteralsForForm(
	rule: Rule<'link'>,
	form: RefineForm,
	rules?: Readonly<Record<string, Rule<'link'>>>
): NarrowedField[] {
	const out: NarrowedField[] = [];
	for (const [pathStr, selection] of Object.entries(form.selections)) {
		const resolution = resolveRefinePath('<emit>', form.name, pathStr, rule, rules);
		const { fieldName, ruleId, choice } = resolution;
		if (fieldName === undefined && ruleId === undefined) throw new Error(`refine form '${form.name}': the choice at '${pathStr}' has no rule id`);
		const at = fieldName === undefined ? { ruleId: ruleId! } : { fieldName };
		const literal = resolveSelectionLiteral(choice, selection);
		const nodeArms = choice.members.flatMap((member) => nodeArmOf(member) ?? []);
		if (typeof selection === 'string' && nodeArms.length > 0) {
			const stringTexts = choice.members.map(unwrapToStringValue).filter((v): v is string => v !== undefined);
			if (!stringTexts.includes(selection)) {
				out.push({
					...at,
					via: 'text',
					path: pathStr,
					text: selection,
					stringTexts,
					nodeArms: nodeArms.map((arm) => arm.name)
				});
				continue;
			}
		}
		if (literal !== undefined) {
			out.push({ ...at, via: 'literal', literal });
			continue;
		}
		const arm = typeof selection === 'number' ? nodeArmOf(choice.members[selection]!) : undefined;
		if (arm !== undefined) out.push({ ...at, via: 'arm', arm: arm.name });
	}
	return out;
}

export function resolveSelectionLiteral(
	choice: ChoiceRule<'link'> | EnumRule<'link'>,
	selection: number | string
): string | undefined {
	if (typeof selection === 'string') return selection;
	const arm = choice.members[selection];
	if (!arm) return undefined;
	return unwrapToStringValue(arm);
}
function membersOf(rule: Rule<'link'>): Rule<'link'>[] | undefined {
	if (rule.type === SEQ || rule.type === CHOICE) return rule.members;
	return undefined;
}
function singleContentOf(rule: Rule<'link'>): Rule<'link'> | undefined {
	switch (rule.type) {
		case OPTIONAL:
		case REPEAT:
		case REPEAT1:
		case FIELD:
			return rule.content;
		default:
			return undefined;
	}
}
