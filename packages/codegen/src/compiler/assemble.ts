import { resolvedReparseHosts } from '../dsl/wire/reparse-hosts.ts';
import { emitShapeFailure, type EmitShapeFailure } from './diagnostics/emit-diagnostics.ts';
import { collapseRenamesOf, ownedVariants, variantChildrenOfGrammar, type VariantChild } from './model/variant-children.ts';
import { copyBaseOf, type CopyBase } from '../dsl/automatic-variants.ts';
import { storageNodeOf, AssembledAlias, isHiddenPunctuationLeaf, kindIdentityOf, ownedSlotsOf, unwrittenPassFacts } from './model/node-map.ts';
import { linkFolds, holdDifferingFoldKinds, type DroppedSubtype } from './alias-envelopes.ts';
import { irKeyOfTypeName, lowerCamelCase } from './model/casing.ts';

import {
	CHOICE,
	FIELD,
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
	Rule,
	AnyRule,
	RenderRule,
	SimplifiedRule,
	SymbolRule,
	ChoiceRule,
	StringRule,
	SupertypeRule
} from '@semmetree/model/rule';
import { isRepeatedMultiplicity, isSingle } from '@semmetree/model/multiplicity';
import { subtypeParseNamesOf } from '@semmetree/model/rule';
import { declaresWhitespace, layoutSymbolsOf } from './model/layout-kinds.ts';
import { delimitedLeafVerdicts, stampDelimited, type ModelTrees } from './model/delimited.ts';
import { stampDelimiterTokens } from './model/delimiter-facets.ts';
import { stampFullForms } from './model/full-form.ts';
import { stampTriviaInterior } from './model/trivia.ts';
import { LAYOUT_SUPERTYPE } from '../dsl/primitives/spacing.ts';
import { admitsWhitespaceMember } from '../dsl/whitespace.ts';
import { isEnumChoiceRule, isHiddenRule, ruleListParts } from '../dsl/rule-patterns.ts';
import { isNonterminalRuleType } from '../dsl/rule-patterns.ts';
import type { SimplifiedGrammar, NodeMap, SignaturePool } from './types.ts';
import { supertypeKindsOf } from './normalize.ts';
import type { RuleId } from '@semmetree/model/rule';
import { RuleWalker } from '../dsl/rule-walker.ts';
import { collectGeneratedKindEntries, type GeneratedIdTables, type GeneratedKindEntry, isSurfaceHiddenKind, parseKindIdOf, seatedOf, supertypeArmsOf } from '../dsl/symbol-table.ts';
import { findEntryForKindName, findEntryForLiteralText, findOwnKindEntry } from '@semmetree/model/symbol-table';
import type { AssembledNode, AssembledNonterminal, NodeOrTerminal, SubtypeRef } from './model/node-map.ts';
import type { UnresolvedRef } from '@semmetree/model/node-model-members';
import { armOf, registerOwnerRenames, separatorArmsOf, type EnumChoiceCtx } from './model/node-map.ts';
import { absentVariantOwner } from './diagnostics/variant-owner.ts';
import {
	AbstractAssembledCompound,
	AssembledPattern,
	AssembledKeyword,
	AssembledPunctuation,
	AssembledEnum,
	enumChoiceOf,
	enumValuesOf,
	AssembledSupertype,
	AssembledList,
	AssembleDiagnosticsCollector,
	nameNode,
	isNodeRef,
	surfaceHiddenOfRef,
	storageKindOfRef,
	isUnresolvedRef,
	buildParseKindRuleSignatures,
	type AssembleWarning,
	type NamingEvent,
	AssembledSupertypeEnvelope,
	AssembledLexedPattern,
	isLexedRule,
	branchClassFor,
	displayRefOf,
	compoundModelTypeFor,
	type ClassifyCompoundCtx,
	type CompoundModelTypeCtx,
	type KindFacts
} from './model/node-map.ts';
import { choicePartitionsOf, slotChoiceTextFailuresOf } from './model/choice-partition.ts';
import { simplifyRule } from './simplify.ts';
import { matchesWordShape } from '../util/word-matcher.ts';
import type { ParseKindCollisionDiagnostic } from '../types/parsekind-collisions.ts';
import { DiagnosticSink } from '../types/diagnostics.ts';
import { stampSupertypeClosures } from './supertype-closure.ts';
import { BaseCtx, type BaseCtxInit } from './ctx.ts';
import { computeFieldStorageInfo } from './model/field-storage.ts';
import { compareOrdinal } from '../util/ordinal.ts';
import { foldOf } from '../dsl/annotations.ts';
import { isZeroWidthRole } from '../dsl/primitives/role.ts';

export class AssembleCtx extends BaseCtx<'simplify'> {
	readonly kindEntries: readonly GeneratedKindEntry[];
	readonly generatedIdTables: GeneratedIdTables;
	readonly topLevelAliasBodies: ReadonlyMap<string, Rule<'link'>>;
	readonly leafTextPatterns: ReadonlyMap<string, string>;
	readonly assembleDiagnostics = new AssembleDiagnosticsCollector();
	private readonly _nodes: Map<string, AssembledNode>;

	constructor(
		init: BaseCtxInit<'simplify'> & {
			generatedIdTables: GeneratedIdTables;
			topLevelAliasBodies?: ReadonlyMap<string, Rule<'link'>>;
			leafTextPatterns?: ReadonlyMap<string, string>;
			nodes?: Map<string, AssembledNode>;
		}
	) {
		super(init);
		this.kindEntries = collectGeneratedKindEntries(init.generatedIdTables);
		this.generatedIdTables = init.generatedIdTables;
		this.topLevelAliasBodies = init.topLevelAliasBodies ?? new Map();
		this.leafTextPatterns = init.leafTextPatterns ?? new Map();
		this._nodes = init.nodes ?? new Map();
	}

	get rules(): Record<string, SimplifiedRule> {
		return this.grammar.rules;
	}

	get normalizedRules(): Record<string, RenderRule> {
		return this.grammar.normalizedRules;
	}

	get nodes(): Map<string, AssembledNode> {
		return this._nodes;
	}

	static from(normalized: SimplifiedGrammar, diagnostics: DiagnosticSink = new DiagnosticSink()): AssembleCtx {
		return new AssembleCtx({
			grammar: normalized,
			diagnostics,
			wordMatcher: normalized.wordMatcher,
			generatedIdTables: normalized.generatedIdTables,
			topLevelAliasBodies: normalized.topLevelAliasBodies ?? new Map(),
			leafTextPatterns: normalized.leafTextPatterns
		});
	}
}

export interface AssembledNodeMap extends NodeMap {
	readonly parseKindCollisions: readonly ParseKindCollisionDiagnostic[];
	readonly assembleWarnings: readonly AssembleWarning[];
	readonly namingEvents: readonly NamingEvent[];
	readonly droppedKinds: ReadonlySet<string>;
}

export function assemble(ctx: AssembleCtx): AssembledNodeMap {
	const normalized = ctx.grammar;
	const wordMatcherRegex = normalized.wordMatcher;
	const nodes = ctx.nodes;
	const kindEntries = ctx.kindEntries;
	const supertypeArms = supertypeArmsOf(supertypeKindsOf(normalized), normalized.normalizedRules);
	const copyBase = copyBaseOf(normalized.provenance?.splitFrom);
	registerOwnerRenames(normalized.rules, { renamedTo: collapseRenamesOf(normalized) });
	const variantChildrenByParent: ReadonlyMap<string, readonly VariantChild[]> = variantChildrenOfGrammar(normalized);
	const facts: KindFacts = { kindEntries, supertypeArms, provenance: { ...normalized.provenance, variantOf: ownedVariants(variantChildrenByParent, normalized.references, copyBase) }, cycleSeats: normalized.cycleSeats };
	const assembleDiagnostics = ctx.assembleDiagnostics;
	const droppedKinds = new Set<string>();
	const variantParents = new Set(variantChildrenByParent.keys());
	const nodeByKindId = new Map<number, AssembledNode>();
	const droppedSubtypes = new Map<string, readonly DroppedSubtype[]>();

	const parseKindCollisionContext = {
		ruleSignatures: buildParseKindRuleSignatures(normalized.normalizedRules)
	} as const;

	const renderOnly = new Set(ruleListParts(normalized.externals ?? []).names.filter((name) => normalized.evaluateSynthesized?.has(name) === true));
	for (const [kind, renderRule] of Object.entries(normalized.normalizedRules)) {
		const aliasStorage = normalized.aliasStorages.get(kind);
		if (aliasStorage !== undefined) {
			if (aliasStorage.kindId === undefined)
				throw emitShapeFailure({ code: 'alias-storage-missing', ownerKind: kind, message: `alias '${kind}': its storage '${aliasStorage.name}' has no kind id`, details: { alias: kind, storage: aliasStorage.name } });
			if (variantChildrenByParent.has(kind))
				throw emitShapeFailure({ code: 'alias-variant-parent', ownerKind: kind, message: `alias '${kind}': an alias has no rule of its own, so it has no variant arms, but '${kind}' has variant children`, details: { alias: kind } });
			nodes.set(kind, new AssembledAlias(kindIdentityOf(kind, { ...facts, annotations: renderRule.annotations }), aliasStorage.kindId, nodeByKindId));
			continue;
		}
		if (ctx.topLevelAliasBodies.has(kind)) continue;
		if (normalized.splicedNames.has(kind) && findOwnKindEntry(kindEntries, kind) === undefined) continue;
		const simplifiedRule = normalized.rules[kind]!;
		const seated = seatedOf(renderRule.annotations, findOwnKindEntry(kindEntries, kind), normalized.cycleSeats.get(kind));
		const modelType = classifyNode(kind, simplifiedRule, {
			renderRule,
			variantParents,
			parentAliasedKinds: normalized.parentAliasedKinds,
			wordMatcher: wordMatcherRegex,
			seated,
			simplifiedRules: normalized.rules,
			kindEntries,
			copyBase,
			folds: normalized.folds
		});
		const variantChildKinds = variantChildrenByParent.get(kind);
		const dropCtx: DroppedKindCtx = { assembleDiagnostics, droppedKinds };
		if (modelType === undefined) {
			recordDroppedKind(
				{
					code: 'unclassifiable-shape',
					ownerKind: kind,
					message: `[assemble] kind '${kind}' has no slots and no rule-type classification (rule type ${renderRule.type})`,
					details: { ruleType: renderRule.type }
				},
				dropCtx
			);
			continue;
		}

		switch (modelType) {
			case 'supertype': {
				if (renderRule.type !== SUPERTYPE && renderRule.type !== CHOICE) {
					recordDroppedKind(kindShapeMismatch(kind, 'a supertype or choice', renderRule.type), dropCtx);
					continue;
				}
				const dropped: DroppedSubtype[] = [];
				const subtypes = resolveSupertypeSubtypes(renderRule, ctx, kindEntries, dropped);
				droppedSubtypes.set(kind, dropped);
				nodes.set(
					kind,
					new AssembledSupertype(kind, renderRule, subtypes, facts)
				);
				break;
			}
			case 'branch':
			case 'lexedPattern':
			case 'envelope':
			case 'polymorph':
			case 'supertypeEnvelope': {
				const compoundCtx: ClassifyCompoundCtx = { simplifiedRules: normalized.rules, kindEntries, copyBase, variantParents, folds: normalized.folds };
				const CompoundClass = modelType === 'lexedPattern' ? AssembledLexedPattern : branchClassFor(kind, simplifiedRule, compoundCtx);
				const aliasEntry = CompoundClass === AssembledSupertypeEnvelope ? findEntryForKindName(kindEntries, kind) : undefined;
				const aliasTypeId = aliasEntry !== undefined ? (aliasEntry.parseId ?? aliasEntry.id) : undefined;
				nodes.set(
					kind,
					new CompoundClass(kind, simplifiedRule, renderRule, {
						...facts,
						variantChildKinds,
						parseKindCollisionContext,
						visibleAliasTargets: normalized.visibleAliasTargets,
						displayLexemes: normalized.displayLexemes,
						simplifiedRules: normalized.rules,
						assembleDiagnostics,
						aliasTypeId,
						renderOnly
					})
				);
				break;
			}
			case 'pattern': {
				nodes.set(kind, new AssembledPattern(kind, simplifiedRule, {
						...facts,
						wordMatcher: wordMatcherRegex,
						textPattern: normalized.leafTextPatterns?.get(kind)
					}));
				break;
			}
			case 'keyword':
			case 'punctuation': {
				if (simplifiedRule.type !== STRING) {
					recordDroppedKind(kindShapeMismatch(kind, 'a single literal', simplifiedRule.type), dropCtx);
					continue;
				}
				const named = !isSurfaceHiddenKind(kind, kindEntries) && findEntryForKindName(kindEntries, kind)?.anon !== true;
				nodes.set(
					kind,
					modelType === 'keyword'
						? new AssembledKeyword(kind, simplifiedRule, facts)
						: new AssembledPunctuation(kind, simplifiedRule, { ...facts, hidden: !named })
				);
				break;
			}
			case 'enum': {
				const enumChoice = enumChoiceOf(simplifiedRule, { renderRule });
				if (enumChoice === undefined) {
					recordDroppedKind(kindShapeMismatch(kind, 'a choice of literals', renderRule.type), dropCtx);
					continue;
				}
				const values = enumValuesOf(enumChoice);
				if (values.length < 2) {
					recordDroppedKind(
						{
							code: 'single-literal-choice',
							ownerKind: kind,
							message:
								`[assemble] kind '${kind}' is classified as a choice of literals but its arms yield ${values.length} ` +
								`literal value(s); give each arm its own kind with variant(...) in grammar.smtree.ts`,
							details: { values }
						},
						dropCtx
					);
					continue;
				}
				nodes.set(kind, new AssembledEnum(kind, enumChoice, facts));
				break;
			}
			case 'list': {
				const listRule = peelSeparatedListCore(simplifiedRule);
				if (listRule.type !== SYMBOL && listRule.type !== CHOICE) {
					recordDroppedKind(kindShapeMismatch(kind, 'a repeat of a symbol or a choice of symbols', listRule.type), dropCtx);
					continue;
				}
				const sep = listRule.separator;
				const separatorRule = sep && isNonterminalRuleType(sep.value) ? perInstanceSeparator({ kind, separator: sep.value }, dropCtx) : undefined;
				nodes.set(
					kind,
					new AssembledList(
						kind,
						listRule,
						{ kindEntries, diagnostics: assembleDiagnostics, simplifiedRules: normalized.rules },
						{
							...facts,
							separatorRule,
							simplifiedRule,
							renderRule,
							parseKindCollisionContext
						}
					)
				);
				break;
			}
		}
	}

	collectAnonymousNodes(normalized.normalizedRules, nodes, wordMatcherRegex, kindEntries, ctx.diagnostics);
	for (const node of nodes.values()) {
		if (node.kindId !== undefined) nodeByKindId.set(node.kindId, node);
	}
	for (const node of nodes.values()) if (node.modelType === 'alias') void node.storageNode;
	stampWhitespaceBuilders(nodes);
	const trees = { nodes, rules: normalized.normalizedRules };
	stampDelimiterTokens(trees);
	stampFullForms(trees, wordMatcherRegex);
	stampDelimited(trees, wordMatcherRegex, normalized.lineEndings.breaks.chars, new Set(ruleListParts(normalized.externals ?? []).names));
	recordUnguardedDelimiters(trees, ctx);
	resolveCollidingNames(nodes, ctx);
	resolveIrKeys(nodes);
	stampFactoryInline(nodes, ctx, stampSupertypeClosures(nodes));
	const aliasSourceKinds = new Set<string>();
	for (const n of nodes.values()) {
		for (const slot of storageNodeOf(n).slots) {
			for (const v of slot.values) {
				if (!isNodeRef(v)) continue;
				if (surfaceHiddenOfRef(v.node)) aliasSourceKinds.add(storageKindOfRef(v.node));
			}
		}
	}
	const variantChildKindsSet = new Set<string>([...variantChildrenByParent.values()].flat().map((c) => c.kind));
	for (const rule of Object.values(normalized.normalizedRules)) {
		if (rule.type !== SUPERTYPE || !rule.variantArms) continue;
		for (const arm of rule.variantArms) variantChildKindsSet.add(arm);
	}
	const userFacingCtx: _UserFacingCtx = {
		aliasSourceKinds,
		variantChildKinds: variantChildKindsSet
	};
	for (const node of nodes.values()) {
		markUserFacing(node, userFacingCtx);
	}
	linkFolds({
		nodes,
		rules: normalized.normalizedRules,
		derive: { kindEntries, simplifiedRules: normalized.rules, displayLexemes: normalized.displayLexemes },
		folds: new Map([...nodes.keys()].flatMap((kind) => { const fold = foldOf(normalized.normalizedRules[kind]); return fold === undefined ? [] : [[kind, fold] as const]; })),
		idFolds: normalized.generatedIdTables.folds,
		foldPlaces: normalized.foldPlaces
	});
	holdDifferingFoldKinds(nodes, droppedSubtypes);
	for (const node of nodes.values()) {
		if (node.foldedInto !== undefined && node.kindId !== undefined) nodeByKindId.set(node.kindId, node.foldedInto);
	}

	const nodeByRuleId = new Map<RuleId, AssembledNode>();
	const slotByRuleId = new Map<string, ReadonlyMap<RuleId, AssembledNonterminal>>();
	for (const [kind, rule] of Object.entries(normalized.normalizedRules)) {
		const node = nodes.get(kind);
		if (!node) continue;
		if (rule.id) nodeByRuleId.set(rule.id, node);
	}
	for (const [kind, node] of nodes) {
		slotByRuleId.set(kind, ownedSlotsOf(storageNodeOf(node).slots));
	}
	const choicePartitions = choicePartitionsOf({ nodes, rules: normalized.normalizedRules, slotByRuleId });
	for (const own of choicePartitions.values()) {
		for (const partition of own.values()) if (partition.form === 'refused') assembleDiagnostics.assembleWarnings.record(partition.failure);
	}

	const assembled: AssembledNodeMap = unwrittenPassFacts({
		name: normalized.name,
		root: normalized.root ?? null,
		nodes,
		nodeByRuleId,
		nodeByKindId,
		slotByRuleId,
		choicePartitions,
		slotChoiceTextFailures: slotChoiceTextFailuresOf({ nodes, rules: normalized.normalizedRules, slotByRuleId }),
		displayUnions: normalized.displayUnions ?? new Map(),
		terminalAliasWireIds: normalized.terminalAliasWireIds,
		signatures: computeSignatures(nodes),
		normalizedRules: normalized.normalizedRules,
		word: normalized.word,
		wordMatcher: normalized.wordMatcher,
		reserved: normalized.reserved,
		fixedNameLiterals: normalized.fixedNameLiterals ?? {},
		reparseHosts: resolvedReparseHosts(normalized.reparseHosts),
		fileTypes: normalized.fileTypes,
		provenance: normalized.provenance,
		externals: normalized.externals,
		extras: normalized.extras,
		nodelessExtrasRun: normalized.nodelessExtrasRun,
		lineEndings: normalized.lineEndings,
		refineForms: normalized.refineForms,
		refineDefaults: normalized.refineDefaults,
		parseKindCollisions: assembleDiagnostics.parseKindCollisions.all,
		assembleWarnings: assembleDiagnostics.assembleWarnings.all,
		namingEvents: assembleDiagnostics.namingEvents.all,
		droppedKinds
	});
	assertWhitespaceAdmitted(assembled);
	computeFieldStorageInfo(assembled);
	stampExternalRoles(assembled, ctx);
	stampFixedWordFolds(assembled);
	stampTriviaInterior(assembled);
	stampGrammarRoot(assembled);
	return assembled;
}

function stampExternalRoles(nodeMap: NodeMap, ctx: AssembleCtx): void {
	for (const [kind, { role }] of ctx.grammar.externalRoles ?? []) {
		if (isZeroWidthRole(role)) continue;
		const node = nodeMap.nodes.get(kind);
		if (node === undefined) {
			throw emitShapeFailure({
				code: 'external-role-without-node',
				ownerKind: kind,
				message: `assemble: external '${kind}' declares the ${role} role but has no node`,
				details: { kind, role }
			});
		}
		node.externalRole = role;
	}
}

const foldWalker = new RuleWalker<RenderRule>();

function stampFixedWordFolds(nodeMap: NodeMap): void {
	const layout = supertypeArmsOf([LAYOUT_SUPERTYPE], nodeMap.normalizedRules);
	const isFixedWord = (rule: RenderRule): boolean => rule.type === SYMBOL && rule.nonterminal === false && rule.fieldName !== undefined && !layout.has(rule.name);
	for (const node of nodeMap.nodes.values()) {
		if (node.modelType === 'alias') continue;
		if (node instanceof AbstractAssembledCompound) node.foldsFixedWord = foldWalker.fold(nodeMap.normalizedRules[node.kind]!, false, (found, rule) => found || isFixedWord(rule));
	}
}

interface DroppedKindCtx {
	readonly assembleDiagnostics: AssembleDiagnosticsCollector;
	readonly droppedKinds: Set<string>;
}

function recordDroppedKind(warning: AssembleWarning & { readonly ownerKind: string }, ctx: DroppedKindCtx): void {
	ctx.assembleDiagnostics.assembleWarnings.record(warning);
	ctx.droppedKinds.add(warning.ownerKind);
}

function kindShapeMismatch(kind: string, expected: string, found: string): AssembleWarning & { readonly ownerKind: string } {
	return {
		code: 'kind-shape-mismatch',
		ownerKind: kind,
		message: `[assemble] kind '${kind}' must be ${expected}; found ${found}`,
		details: { kind, expected, found }
	};
}

function parseFactsOf(rule: SymbolRule | SupertypeRule['subtypes'][number]): Pick<SubtypeRef, 'parseKindId' | 'copyOf'> {
	const parseKindId = parseKindIdOf(rule);
	return { ...(parseKindId === undefined ? {} : { parseKindId }), ...(rule.copyOf === undefined ? {} : { copyOf: rule.copyOf }) };
}

function relaxedFactsOf(rule: { readonly relaxedKeywords?: readonly string[] }): Pick<SubtypeRef, 'relaxedKeywords'> {
	return rule.relaxedKeywords === undefined ? {} : { relaxedKeywords: rule.relaxedKeywords };
}

function resolveSupertypeSubtypes(
	rule: SupertypeRule | ChoiceRule,
	ctx: AssembleCtx,
	kindEntries: readonly GeneratedKindEntry[],
	dropped: DroppedSubtype[]
): SubtypeRef[] {
	const compoundCtx: CompoundModelTypeCtx = { simplifiedRules: ctx.rules, kindEntries, folds: ctx.grammar.folds };
	const refOf = (s: SymbolRule | SupertypeRule['subtypes'][number]): SubtypeRef => {
		const display = displayRefOf(s, compoundCtx);
		const armFacts = armOf(s.literal === undefined ? s : { ...s, resolvedKind: s.name }, compoundCtx);
		return display !== undefined
			? { ...display, ...armFacts }
			: { name: s.name, storageKindId: s.kindId, ...parseFactsOf(s), ...relaxedFactsOf(s), ...armFacts };
	};
	const subtypes: SubtypeRef[] =
		rule.type === SUPERTYPE
			? rule.subtypes.map(refOf)
			: rule.members.filter((m): m is SymbolRule => m.type === SYMBOL).map(refOf);
	return resolveHiddenSubtypes(
		subtypes,
		ctx,
		kindEntries,
		dropped,
		rule.type === SUPERTYPE ? rule.name : undefined,
		rule.type === SUPERTYPE ? subtypeParseNamesOf(rule) : undefined
	);
}

function stampFactoryInline(
	nodes: Map<string, AssembledNode>,
	ctx: AssembleCtx,
	supertypeClosures: ReadonlyMap<string, ReadonlySet<string>>
): void {
	const declared = ctx.grammar.factoryInline;
	if (declared.size === 0) return;

	const parentsByKind = new Map<string, Set<string>>();
	const supertypesByMember = new Map<string, string[]>();
	for (const node of nodes.values()) {
		for (const slot of storageNodeOf(node).slots) {
			for (const value of slot.values) {
				if (!isNodeRef(value)) continue;
				const referenced = storageKindOfRef(value.node);
				const referrers = parentsByKind.get(referenced);
				if (referrers) referrers.add(node.kind);
				else parentsByKind.set(referenced, new Set([node.kind]));
			}
		}
	}
	for (const [supertype, members] of supertypeClosures) {
		for (const member of members) {
			const carriers = supertypesByMember.get(member);
			if (carriers) carriers.push(supertype);
			else supertypesByMember.set(member, [supertype]);
		}
	}

	const rootKind = ctx.grammar.root;
	for (const kind of declared) {
		const node = nodes.get(kind);
		if (!node) {
			throw new FactoryInlineUnnestableError(kind, 'no kind by that name exists in the grammar');
			continue;
		}
		node.factoryInline = true;
		if (kind === rootKind) {
			throw new FactoryInlineUnnestableError(kind, 'it is the grammar root, so no slot can carry its config');
			continue;
		}
		const parents = parentsByKind.get(kind);
		if (parents === undefined || parents.size === 0) {
			throw new FactoryInlineUnnestableError(kind, 'no slot references it');
			continue;
		}
		const escaped = (supertypesByMember.get(kind) ?? []).filter((supertype) =>
			[...(parentsByKind.get(supertype) ?? [])].some((referrer) => !parents.has(referrer))
		);
		if (escaped.length > 0) {
			throw new FactoryInlineUnnestableError(kind, `it is a member of supertype ${escaped.join(', ')}, referenced from a slot outside its own parents (${[...parents].sort().join(', ')})`
			);
		}
	}
}

export class FactoryInlineUnnestableError extends Error {
	readonly failure: EmitShapeFailure;

	constructor(kind: string, reason: string) {
		super(`assemble: factoryInline kind '${kind}' has nowhere to nest: ${reason}.`);
		this.name = 'FactoryInlineUnnestableError';
		this.failure = { code: 'factory-inline-unnestable', ownerKind: kind, message: this.message, details: { kind, reason } };
	}
}

export function resolveIrKeys(nodes: Map<string, AssembledNode>): void {
	const claimed = new Set<string>();
	preclaimSupertypeIrKeys(nodes, claimed);
	const { phase1, phase2 } = partitionNodesIntoIrKeyPhases(nodes);
	for (const node of phase1) assignIrKeyWithFallback(node, claimed);
	for (const node of phase2) assignIrKeyWithFallback(node, claimed);
	for (const node of nodes.values()) node.typeKey = node.irKey;
}

function resolveHiddenSubtypes(
	names: readonly SubtypeRef[],
	ctx: AssembleCtx,
	kindEntries: readonly GeneratedKindEntry[],
	dropped: DroppedSubtype[],
	ownerName?: string,
	subtypeParseNames?: Readonly<Record<string, string>>
): SubtypeRef[] {
	const { normalizedRules: rules, topLevelAliasBodies } = ctx;
	const out: SubtypeRef[] = [];
	const seen = new Map<string, SubtypeRef>();
	const admits = (ref: SubtypeRef): boolean => {
		const held = seen.get(ref.name);
		if (held === undefined) seen.set(ref.name, ref);
		else if (held.storageKindId !== ref.storageKindId) dropped.push({ held, dropped: ref });
		return held === undefined;
	};
	const add = (ref: SubtypeRef): void => {
		if (admits(ref)) out.push(ref);
	};
	const relaxed = new Map<string, Set<string>>();
	function noteRelaxed(ref: SubtypeRef): void {
		if (ref.relaxedKeywords === undefined) return;
		relaxed.set(ref.name, new Set([...(relaxed.get(ref.name) ?? []), ...ref.relaxedKeywords]));
	}
	const visit = (ref: SubtypeRef): void => {
		const name = ref.name;
		noteRelaxed(ref);
		if (!admits(ref)) return;
		if (!isHiddenRule(name, rules)) {
			out.push(ref);
			return;
		}
		const rule = rules[name]!;
		if (rule.type !== SUPERTYPE && subtypeParseNames && Object.prototype.hasOwnProperty.call(subtypeParseNames, name)) {
			out.push(ref);
			return;
		}
		if (rule.type === SUPERTYPE) {
			out.push(ref);
			const nestedParseNames = subtypeParseNamesOf(rule);
			const compoundCtx: CompoundModelTypeCtx = { simplifiedRules: ctx.rules, kindEntries, folds: ctx.grammar.folds };
			for (const subRef of rule.subtypes) {
				const display = displayRefOf(subRef, compoundCtx);
				if (display !== undefined) {
					add(display);
					continue;
				}
				const sub = subRef.name;
				const subStamp = subRef.kindId;
				noteRelaxed({ name: sub, ...relaxedFactsOf(subRef) });
				const parseName = nestedParseNames[sub];
				const subRule = isHiddenRule(sub, rules) ? rules[sub] : undefined;
				if (parseName !== undefined && subRule?.type === SUPERTYPE) {
					add({ name: parseName });
					continue;
				}
				if (isHiddenRule(sub, rules)) {
					visit({ name: sub, storageKindId: subStamp });
					continue;
				}
				add({ name: sub, storageKindId: subStamp, ...relaxedFactsOf(subRef) });
			}
			return;
		}
		if (topLevelAliasBodies.has(name)) out.push(ref);
		const resolved = resolveHiddenRuleContent(rule, new Set([name]), ctx, kindEntries);
		if (resolved.length === 0) {
			if (!out.some((o) => o.name === name)) out.push(ref);
			return;
		}
		for (const r of resolved) {
			noteRelaxed(r);
			if (isHiddenRule(r.name, rules)) {
				visit(r);
				continue;
			}
			add(r);
		}
	};
	for (const n of names) visit(n);
	const merged = out.map((ref) => {
		const texts = relaxed.get(ref.name);
		return texts === undefined ? ref : { ...ref, relaxedKeywords: [...texts] };
	});
	return includeAliasMemberKinds(merged, ctx, kindEntries, ownerName);
}

function includeAliasMemberKinds(
	subtypes: readonly SubtypeRef[],
	ctx: AssembleCtx,
	kindEntries: readonly GeneratedKindEntry[],
	ownerName?: string
): SubtypeRef[] {
	const { normalizedRules: rules } = ctx;
	const out = [...subtypes];
	const subtypeSet = new Set(subtypes.map((s) => s.name));
	let changed = true;
	while (changed) {
		changed = false;
		for (const name of Object.keys(rules)) {
			if (!isHiddenRule(name, rules)) continue;
			if (name === ownerName) continue;
			if (subtypeSet.has(name)) continue;
			if (!isAliasMemberKind(name, ctx, subtypeSet, kindEntries)) continue;
			out.push({ name, storageKindId: findEntryForKindName(kindEntries, name)?.id });
			subtypeSet.add(name);
			changed = true;
		}
	}
	return out;
}

function isAliasMemberKind(
	name: string,
	ctx: AssembleCtx,
	subtypeSet: ReadonlySet<string>,
	kindEntries: readonly GeneratedKindEntry[]
): boolean {
	const { normalizedRules: rules, topLevelAliasBodies } = ctx;
	if (!topLevelAliasBodies.has(name)) return false;
	const body = rules[name];
	if (!body) return false;
	const resolved = resolveHiddenRuleContent(body, new Set([name]), ctx, kindEntries);
	if (resolved.length === 0) return false;
	return resolved.every((member) => isCompatibleSubtypeMember(member.name, ctx, subtypeSet, new Set(), kindEntries));
}

function isCompatibleSubtypeMember(
	name: string,
	ctx: AssembleCtx,
	subtypeSet: ReadonlySet<string>,
	seen: Set<string>,
	kindEntries: readonly GeneratedKindEntry[]
): boolean {
	const { normalizedRules: rules } = ctx;
	if (subtypeSet.has(name)) return true;
	if (!isHiddenRule(name, rules)) return false;
	if (seen.has(name)) return false;
	const rule = rules[name]!;
	seen.add(name);
	const resolved = resolveHiddenRuleContent(rule, new Set([name]), ctx, kindEntries);
	if (resolved.length === 0) return false;
	return resolved.every((member) => isCompatibleSubtypeMember(member.name, ctx, subtypeSet, seen, kindEntries));
}

function resolveHiddenRuleContent(
	rule: RenderRule,
	seen: Set<string>,
	ctx: AssembleCtx,
	kindEntries: readonly GeneratedKindEntry[]
): SubtypeRef[] {
	const rules = ctx.normalizedRules;
	if (!isSingle(rule.multiplicity)) {
		return [];
	}
	if (rule.fieldName !== undefined) {
		return [];
	}
	if (isEnumChoiceRule(rule)) {
		return [];
	}
	switch (rule.type) {
		case SYMBOL: {
			const refName = rule.name;
			const refStamp = rule.kindId;
			if (rule.literal !== undefined || !isHiddenRule(refName, rules)) {
				return [{ name: refName, storageKindId: refStamp, ...relaxedFactsOf(rule) }];
			}
			if (seen.has(refName)) return [];
			seen.add(refName);
			return resolveHiddenRuleContent(rules[refName]!, seen, ctx, kindEntries);
		}
		case SUPERTYPE:
			return rule.subtypes.flatMap((symbolRef) => {
				const s = symbolRef.name;
				const sStamp = symbolRef.kindId;
				if (seen.has(s)) return [];
				seen.add(s);
				if (!isHiddenRule(s, rules)) return [{ name: s, storageKindId: sStamp, ...relaxedFactsOf(symbolRef) }];
				return resolveHiddenRuleContent(rules[s]!, seen, ctx, kindEntries);
			});
		case CHOICE:
			return rule.members.flatMap((m) => resolveHiddenRuleContent(m, seen, ctx, kindEntries));
		case STRING: {
			const isWordShape = ctx.isWordShaped(rule.value);
			if (isWordShape) return [];
			const entry = findEntryForLiteralText(kindEntries, rule.value);
			return [{ name: entry?.kind ?? rule.value, storageKindId: rule.resolvedKindId ?? entry?.id }];
		}
		case SEQ:
			return [];
		default:
			return [];
	}
}

export interface HydrateSlotRefsConfig {
	readonly inline?: ReadonlySet<string>;
	readonly spliced?: ReadonlySet<string>;
	readonly reportedAbsentNames?: ReadonlySet<string>;
	readonly grammar?: string;
}

export function hydrateSlotRefs(nodeMap: NodeMap, cfg: HydrateSlotRefsConfig = {}): void {
	const externals = new Set(ruleListParts(nodeMap.externals ?? []).names);
	const inline = cfg.inline ?? new Set<string>();
	for (const [kind, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AbstractAssembledCompound) {
			hydrateSlots(kind, nodeStorage.slots, nodeMap.nodes, externals, inline, cfg);
		}
		if (nodeStorage instanceof AssembledSupertype) {
			hydrateValues(nodeStorage.subtypes, {
				parentKind: kind,
				siteLabel: 'subtypes',
				nodes: nodeMap.nodes,
				externals,
				inline,
				spliced: cfg.spliced,
				reportedAbsentNames: cfg.reportedAbsentNames,
				grammar: cfg.grammar
			});
		}
	}
}

function hydrateSlots(
	parentKind: string,
	slots: readonly AssembledNonterminal[],
	nodes: Map<string, AssembledNode>,
	externals: ReadonlySet<string>,
	inline: ReadonlySet<string>,
	cfg: HydrateSlotRefsConfig
): void {
	for (const slot of slots) {
		hydrateValues(slot.values, {
			parentKind,
			siteLabel: `slot '${slot.name}'`,
			nodes,
			externals,
			inline,
			spliced: cfg.spliced,
			reportedAbsentNames: cfg.reportedAbsentNames,
			grammar: cfg.grammar
		});
		slot.stampNames();
	}
}

interface HydrateValuesCtx {
	readonly parentKind: string;
	readonly siteLabel: string;
	readonly nodes: Map<string, AssembledNode>;
	readonly externals: ReadonlySet<string>;
	readonly inline: ReadonlySet<string>;
	readonly spliced?: ReadonlySet<string>;
	readonly reportedAbsentNames?: ReadonlySet<string>;
	readonly grammar?: string;
}

function hydrateValues(values: readonly NodeOrTerminal[], ctx: HydrateValuesCtx): void {
	const { parentKind, siteLabel, grammar } = ctx;
	for (const v of values) {
		const absent = absentVariantOwner(v, (owner) => ctx.nodes.has(owner) || isAbsentByDesign(owner, ctx));
		if (absent !== undefined) {
			throw new Error(
				`hydrateSlotRefs: kind '${parentKind}' ${siteLabel} labels variant '${absent.variant}' of '${absent.variantOf}', which is absent from ` +
					`the ${grammar ?? ''} node map, is not external, was not spliced, and is not in the grammar's inline: array`
			);
		}
		if (!isNodeRef(v)) continue;
		if (!isUnresolvedRef(v.node)) continue;
		const targetName = v.node.name;
		const target = ctx.nodes.get(targetName);
		if (target) {
			(v as { node: AssembledNode | UnresolvedRef }).node = target;
			continue;
		}
		if (isAbsentByDesign(targetName, ctx)) continue;
		throw new Error(
			`hydrateSlotRefs: kind '${parentKind}' ${siteLabel} references kind '${targetName}', which is absent from ` +
				`the ${grammar ?? ''} node map, is not external, and is not in the grammar's inline: array`
		);
	}
}

function isAbsentByDesign(name: string, ctx: HydrateValuesCtx): boolean {
	return ctx.externals.has(name) || ctx.inline.has(name) || ctx.spliced?.has(name) === true || ctx.reportedAbsentNames?.has(name) === true;
}

interface _UserFacingCtx {
	readonly aliasSourceKinds: ReadonlySet<string>;
	readonly variantChildKinds: ReadonlySet<string>;
}

function markUserFacing(node: AssembledNode, ctx: _UserFacingCtx): void {
	const { kind } = node;
	if (isHiddenPunctuationLeaf(node)) {
		node.userFacing = ctx.variantChildKinds.has(kind);
		return;
	}
	if (!node.surfaceHidden) {
		node.userFacing = true;
		return;
	}
	node.userFacing = ctx.aliasSourceKinds.has(kind) || ctx.variantChildKinds.has(kind);
}

function stampWhitespaceBuilders(nodes: Map<string, AssembledNode>): void {
	if (!declaresWhitespace({ nodes })) return;
	for (const kind of layoutSymbolsOf({ nodes }).values()) {
		const node = nodes.get(kind);
		if (node === undefined || !(storageNodeOf(node) instanceof AssembledPunctuation)) {
			throw emitShapeFailure({
				code: 'whitespace-arm-not-literal',
				ownerKind: kind,
				message: `assemble: whitespace arm '${kind}' is not a literal kind`,
				details: { kind }
			});
		}
		node.factoryName ??= nameNode(node.kind).factoryName;
	}
}

export function assertWhitespaceAdmitted(nodeMap: Pick<NodeMap, 'nodes' | 'nodelessExtrasRun'>): void {
	if (!declaresWhitespace(nodeMap)) return;
	for (const kind of layoutSymbolsOf(nodeMap).values()) {
		const punctuation = storageNodeOf(nodeMap.nodes.get(kind));
		if (punctuation instanceof AssembledPunctuation && !admitsWhitespaceMember(nodeMap.nodelessExtrasRun, kind, punctuation.text)) {
			throw new Error(
				`assemble: '${LAYOUT_SUPERTYPE}' lists '${kind}', but the grammar's extras do not admit its text; enrich's effective extras and the final grammar's extras disagree`
			);
		}
	}
}

function resolveCollidingNames(nodes: Map<string, AssembledNode>, ctx: AssembleCtx): void {
	const diagnostics = ctx.assembleDiagnostics;
	const byType = new Map<string, AssembledNode[]>();
	for (const node of nodes.values()) {
		const bucket = byType.get(node.typeName) ?? [];
		bucket.push(node);
		byType.set(node.typeName, bucket);
	}
	for (const [typeName, group] of byType) {
		if (group.length < 2) continue;
		const visible = group.filter((n) => !n.surfaceHidden);
		const hidden = group.filter((n) => n.surfaceHidden);
		if (visible.length >= 1 && hidden.length >= 1) {
			renameCollidingHiddenKinds(visible, hidden, typeName, diagnostics);
		} else if (visible.length >= 2) {
			renameCollidingVisibleKinds(visible, typeName, diagnostics);
		} else if (hidden.length >= 2) {
			renameCollidingHiddenOnlyKinds(hidden, typeName, diagnostics);
		}
	}
}

function renameCollidingHiddenKinds(
	visible: AssembledNode[],
	hidden: AssembledNode[],
	typeName: string,
	diagnostics: AssembleDiagnosticsCollector
): void {
	const hasNonTokenVisible = visible.some((n) => !isHiddenPunctuationLeaf(n));
	if (!hasNonTokenVisible) return;
	for (const h of hidden) {
		const newType = `_${typeName}`;
		diagnostics.namingEvents.record({
			kind: h.kind,
			from: typeName,
			to: newType,
			message: `visible sibling(s): ${visible.map((v) => `'${v.kind}'`).join(', ')}`
		});
		h.typeName = newType;
		h.irKey = irKeyOfTypeName(newType);
		if (h.factoryName !== undefined) {
			h.factoryName = `_${irKeyOfTypeName(typeName)}`;
		}
	}
}

function renameCollidingVisibleKinds(
	visible: AssembledNode[],
	typeName: string,
	diagnostics: AssembleDiagnosticsCollector
): void {
	const sorted = [...visible].sort((a, b) => compareOrdinal(a.kind, b.kind));
	for (let i = 1; i < sorted.length; i++) {
		const n = sorted[i]!;
		const newType = `${typeName}${i + 1}`;
		diagnostics.namingEvents.record({
			kind: n.kind,
			from: typeName,
			to: newType,
			message: `visible siblings: ${sorted
				.slice(0, i)
				.map((s) => `'${s.kind}'`)
				.join(', ')}`
		});
		n.typeName = newType;
		n.irKey = irKeyOfTypeName(newType);
		if (n.factoryName !== undefined) {
			n.factoryName = n.irKey;
		}
	}
}

function renameCollidingHiddenOnlyKinds(
	hidden: AssembledNode[],
	typeName: string,
	diagnostics: AssembleDiagnosticsCollector
): void {
	for (let i = 1; i < hidden.length; i++) {
		const h = hidden[i]!;
		const newType = `${typeName}${i + 1}`;
		diagnostics.namingEvents.record({ kind: h.kind, from: typeName, to: newType, message: 'hidden siblings' });
		h.typeName = newType;
		h.irKey = irKeyOfTypeName(newType);
		if (h.factoryName !== undefined) {
			h.factoryName = h.irKey;
		}
	}
}

function preclaimSupertypeIrKeys(nodes: Map<string, AssembledNode>, claimed: Set<string>): void {
	const ownedByKind = new Set<string>();
	for (const node of nodes.values()) {
		if (storageNodeOf(node) instanceof AssembledSupertype || !node.factoryName) continue;
		if (storageNodeOf(node) instanceof AbstractAssembledCompound && !node.ownSurface) continue;
		const short = shortenIrKey(node.kind);
		if (short === node.factoryName) ownedByKind.add(short);
	}
	for (const node of nodes.values()) {
		if (!(storageNodeOf(node) instanceof AssembledSupertype)) continue;
		const short = shortenIrKey(node.kind);
		if (!ownedByKind.has(short)) claimed.add(short);
	}
}

function partitionNodesIntoIrKeyPhases(nodes: Map<string, AssembledNode>): {
	phase1: AssembledNode[];
	phase2: AssembledNode[];
} {
	const phase1: AssembledNode[] = [];
	const phase2: AssembledNode[] = [];
	for (const node of nodes.values()) {
		if (!node.factoryName) continue;
		if (storageNodeOf(node) instanceof AbstractAssembledCompound && !node.ownSurface) continue;
		const short = shortenIrKey(node.kind);
		if (short === node.factoryName) phase1.push(node);
		else phase2.push(node);
	}
	const hiddenSort = (a: AssembledNode, b: AssembledNode) => {
		const aHidden = a.surfaceHidden ? 1 : 0;
		const bHidden = b.surfaceHidden ? 1 : 0;
		return aHidden - bHidden;
	};
	phase1.sort(hiddenSort);
	phase2.sort(hiddenSort);
	return { phase1, phase2 };
}

function assignIrKeyWithFallback(node: AssembledNode, claimed: Set<string>): void {
	const short = shortenIrKey(node.kind);
	if (!claimed.has(short)) {
		claimed.add(short);
		node.irKey = short;
		return;
	}
	let full = node.factoryName!;
	let candidate = full;
	let n = 2;
	while (claimed.has(candidate)) {
		candidate = `${full}${n++}`;
	}
	claimed.add(candidate);
	node.irKey = candidate;
}

function shortenIrKey(kind: string): string {
	return lowerCamelCase(kind) || nameNode(kind).irKey;
}

function collectAnonymousNodes(
	rules: Record<string, RenderRule>,
	nodes: Map<string, AssembledNode>,
	wordMatcher: RegExp | undefined,
	kindEntries: readonly GeneratedKindEntry[],
	diagnostics: DiagnosticSink
): void {
	const seen = new Set<string>();
	for (const rule of Object.values(rules)) {
		if (rule.tokenized === true && rule.type !== STRING && rule.type !== PATTERN) continue;
		walkForStrings(rule, seen);
	}

	for (const literalText of seen) {
		if (literalText === '' || /^\s+$/.test(literalText)) continue;
		const catalogEntry = findEntryForLiteralText(kindEntries, literalText);
		if (catalogEntry === undefined) {
			diagnostics.warn({
				code: 'kindid-unstamped-anon-literal',
				message: `[assemble] literal ${JSON.stringify(literalText)} has no anonymous parser symbol — not minted`,
				canProceed: true,
				details: { literalText }
			});
			continue;
		}
		if (nodes.has(catalogEntry.kind)) continue;

		const syntheticStringRule: StringRule = { type: STRING, value: literalText };
		if (matchesWordShape(literalText, wordMatcher)) {
			nodes.set(
				catalogEntry.kind,
				new AssembledKeyword(catalogEntry.kind, syntheticStringRule, { hidden: true, kindEntries })
			);
		} else {
			nodes.set(catalogEntry.kind, new AssembledPunctuation(catalogEntry.kind, syntheticStringRule, { kindEntries }));
		}
	}

	const literalRefNames = new Set<string>();
	const literalRefWalkCtx: LiteralRefWalkCtx = { out: literalRefNames };
	for (const rule of Object.values(rules)) {
		if (rule.tokenized === true && rule.type !== STRING && rule.type !== PATTERN) continue;
		walkForLiteralRefNames(rule, literalRefWalkCtx);
	}
	for (const name of literalRefNames) {
		if (nodes.has(name)) continue;
		const catalogEntry = findEntryForKindName(kindEntries, name);
		if (catalogEntry === undefined) continue;

		const syntheticStringRule: StringRule = { type: STRING, value: name };
		if (matchesWordShape(name, wordMatcher)) {
			nodes.set(catalogEntry.kind, new AssembledKeyword(catalogEntry.kind, syntheticStringRule, { hidden: true, kindEntries }));
		} else {
			nodes.set(catalogEntry.kind, new AssembledPunctuation(catalogEntry.kind, syntheticStringRule, { kindEntries }));
		}
	}
}

interface LiteralRefWalkCtx {
	readonly out: Set<string>;
}

function walkForLiteralRefNames(rule: RenderRule, ctx: LiteralRefWalkCtx): void {
	switch (rule.type) {
		case SYMBOL:
			if (rule.literal !== undefined && rule.literal === rule.name) ctx.out.add(rule.name);
			break;
		case SEQ:
			for (const m of rule.members) walkForLiteralRefNames(m, ctx);
			break;
		case CHOICE:
			for (const m of rule.members) walkForLiteralRefNames(m, ctx);
			break;
		case SUPERTYPE:
			for (const s of rule.subtypes) walkForLiteralRefNames(s, ctx);
			break;
	}
}

function walkForStrings(rule: RenderRule, out: Set<string>): void {
	switch (rule.type) {
		case STRING:
			out.add(rule.value);
			break;
		case SYMBOL:
			if (rule.literal !== undefined) out.add(rule.literal);
			break;
		case SEQ:
			for (const m of rule.members) walkForStrings(m, out);
			break;
		case CHOICE:
			for (const m of rule.members) walkForStrings(m, out);
			break;
	}
}

type ModelType = AssembledNode['modelType'];

export function classifyNode(
	kind: string,
	rule: SimplifiedRule,
	opts: {
		variantParents?: ReadonlySet<string>;
		parentAliasedKinds?: ReadonlySet<string>;
		wordMatcher?: RegExp;
		renderRule?: RenderRule;
		seated?: boolean;
		simplifiedRules?: Readonly<Record<string, SimplifiedRule>>;
		kindEntries: readonly GeneratedKindEntry[];
		copyBase?: CopyBase;
		folds?: ReadonlyMap<string, readonly string[]>;
	}
): ModelType | undefined {
	const compoundCtx: ClassifyCompoundCtx = {
		simplifiedRules: opts.simplifiedRules ?? {},
		kindEntries: opts.kindEntries,
		copyBase: opts.copyBase ?? copyBaseOf(undefined),
		variantParents: opts.variantParents,
		folds: opts.folds
	};
	const compound = (): ModelType => (opts.renderRule !== undefined && isLexedRule(opts.renderRule) ? 'lexedPattern' : compoundModelTypeFor(kind, rule, compoundCtx));
	if (opts.seated && !isAllTextShape(rule)) {
		if (isSeparatedListShape(peelSeparatedListCore(rule))) return 'list';
		return compound();
	}
	if (rule.fieldName === undefined && rule.multiplicity === undefined) {
		if (enumChoiceOf(rule, opts) !== undefined) return 'enum';
		switch (rule.type) {
			case SUPERTYPE:
				return 'supertype';
			case PATTERN:
				return 'pattern';
			case STRING:
				return matchesWordShape(rule.value, opts.wordMatcher) ? 'keyword' : 'punctuation';
		}
	}
	if (isSeparatedListShape(rule)) return 'list';
	if (hasSlotBearingContent(rule)) return compound();
	if (opts.renderRule !== undefined && referencesKind(opts.renderRule)) return compound();
	return classifyTerminalFallback(rule, opts);
}

function referencesKind(rule: RenderRule): boolean {
	switch (rule.type) {
		case SYMBOL:
		case SUPERTYPE:
			return true;
		case SEQ:
		case CHOICE:
			return rule.members.some(referencesKind);
		default:
			return false;
	}
}

function peelSeparatedListCore(rule: SimplifiedRule): SimplifiedRule {
	let r: SimplifiedRule = rule;
	if (r.type === SEQ && r.members.length === 1) r = r.members[0]!;
	return r;
}

function isSeparatedListShape(rule: SimplifiedRule): boolean {
	if (!isRepeatedMultiplicity(rule.multiplicity)) return false;
	const sep = rule.separator;
	if (sep === undefined) return false;
	if (isNonterminalRuleType(sep.value)) return true;
	return sep.trailing === 'optional' || sep.leading === 'optional';
}

function isStampedTerminal(rule: AnyRule): boolean {
	const stamps = rule as { readonly nonterminal?: boolean; readonly aliasedTo?: string };
	return (rule.type === STRING || rule.type === PATTERN) && stamps.nonterminal === true && stamps.aliasedTo !== undefined;
}

function isCountedLiteral(rule: AnyRule): boolean {
	const multiplicity = (rule as { readonly multiplicity?: string }).multiplicity;
	return rule.type === STRING && !isLexedRule(rule) && isRepeatedMultiplicity(multiplicity);
}

function hasSlotBearingContent(rule: SimplifiedRule): boolean {
	if (rule.fieldName !== undefined || isStampedTerminal(rule) || isCountedLiteral(rule)) return true;
	switch (rule.type) {
		case SYMBOL:
		case SUPERTYPE:
			return true;
		case SEQ:
		case CHOICE:
			return rule.members.some(hasSlotBearingContent);
		default:
			return false;
	}
}

function classifyTerminalFallback(rule: RenderRule, ctx: EnumChoiceCtx): ModelType | undefined {
	if (enumChoiceOf(rule, ctx) !== undefined) return 'enum';
	if (isAllTextShape(rule)) return 'pattern';
	return undefined;
}

export function isAllTextShape(rule: AnyRule): boolean {
	return allTextShape(rule, { lexed: false });
}

interface TextShapeCtx {
	readonly lexed: boolean;
}

const LEXED: TextShapeCtx = { lexed: true };

function allTextShape(rule: AnyRule, ctx: TextShapeCtx): boolean {
	if (!ctx.lexed && isLexedRule(rule)) return allTextShape(rule, LEXED);
	switch (rule.type) {
		case STRING:
		case PATTERN:
			return !isStampedTerminal(rule) && (ctx.lexed || !isCountedLiteral(rule));
		case SYMBOL:
		case FIELD:
			return false;
		case SEQ:
		case CHOICE:
			return rule.members.length > 0 && rule.members.every((member) => allTextShape(member, ctx));
		case REPEAT:
		case REPEAT1:
			return (ctx.lexed || rule.content.type !== STRING) && allTextShape(rule.content, ctx);
		case OPTIONAL:
			return allTextShape(rule.content, ctx);
		case TOKEN:
			return allTextShape(rule.content, LEXED);
		default:
			return false;
	}
}

export { simplifyRule };

export { nameNode } from './model/node-map.ts';

function computeSignatures(_nodes: Map<string, AssembledNode>): SignaturePool {
	return { signatures: new Map() };
}

export function recordUnguardedDelimiters(
	trees: ModelTrees,
	ctx: {
		readonly grammar: Pick<AssembleCtx['grammar'], 'word' | 'reserved' | 'externals' | 'wordMatcher'>;
		readonly assembleDiagnostics: AssembleDiagnosticsCollector;
	}
): void {
	const grammar = ctx.grammar;
	const facts = { word: grammar.word, reserved: grammar.reserved, externals: new Set(ruleListParts(grammar.externals ?? []).names) };
	for (const verdict of delimitedLeafVerdicts(trees, grammar.wordMatcher, facts)) {
		if (verdict.safety !== 'unguarded') continue;
		ctx.assembleDiagnostics.assembleWarnings.record({
			code: 'delimited-closer-unguarded',
			ownerKind: verdict.kind,
			message:
				`[assemble] kind '${verdict.kind}': its text leaf '${verdict.leaf}' is an external token whose guard admits the closing ` +
				`delimiter ${verdict.closer === undefined ? '(a variable closing delimiter)' : JSON.stringify(verdict.closer)}, and the composite is not delimiter-checked. A built value can close the ` +
				`composite early. Give the leaf a guard that rejects the closer, or make it a regular token.`,
			details: { leaf: verdict.leaf, closer: verdict.closer }
		});
	}
}

function stampGrammarRoot(nodeMap: AssembledNodeMap): void {
	const root = nodeMap.root === null ? undefined : nodeMap.nodes.get(nodeMap.root);
	if (root !== undefined) root.grammarRoot = true;
}

function perInstanceSeparator(list: { readonly kind: string; readonly separator: RenderRule }, ctx: DroppedKindCtx): RenderRule | undefined {
	const { kind, separator } = list;
	const { tokens, others } = separatorArmsOf(separator);
	if (others.length === 0) return separator;
	ctx.assembleDiagnostics.assembleWarnings.record({
		code: 'separator-pattern',
		ownerKind: kind,
		message:
			`[assemble] kind '${kind}': its separator has ${others.length} arm(s) that are not tokens ` +
			`(${others.map(ruleLabel).join(', ')}); a separator arm must be a token or a choice of tokens. ` +
			`Resolve with a rule() patch that gives each pattern a kind of its own.`,
		details: { arms: others.map(ruleLabel) }
	});
	return tokens.some(isNonterminalRuleType) ? separator : undefined;
}

function ruleLabel(rule: Rule<'normalize'>): string {
	return rule.type === PATTERN ? `/${rule.value}/` : rule.type;
}
