import { textlessLeafKinds } from '../../emitters/built-from-text.ts';
import { collectKindEntries } from '../../emitters/kind-discriminant.ts';
import { writeFileSync } from 'node:fs';

import { assemble, AssembleCtx, type AssembledNodeMap } from '../assemble.ts';
import { collapseRenamedRules, link } from '../link.ts';
import { normalizeGrammar, NormalizeCtx } from '../normalize.ts';
import { DiagnosticSink, EmitHaltedError } from '../../types/diagnostics.ts';
import { emitShapeFailure, type EmitShapeFailure } from './emit-diagnostics.ts';
import { buildInlinableKinds } from '../inline-sets.ts';
import type { ParseKindCollisionDiagnostic } from '../../types/parsekind-collisions.ts';
import { storageNodeOf, isTerminalNode, optionalFlankSlots, type AssembleWarning, type NamingEvent } from '../model/node-map.ts';
import { undeclaredSeparatorSites, type SitePreferencesConfig } from '../model/site-preferences.ts';
import { makeSlotGroupingCollector } from '../simplify.ts';
import { diagnoseRepeatedSeqGrouping, type SlotGroupingDiagnostic } from './slot-grouping.ts';
import { isLiteralOnlyRule } from '../../dsl/rule-transforms.ts';
import { boundNameOf } from '../../dsl/bind.ts';
import type { RawGrammar, LinkedGrammar, NormalizedGrammar, DesugarDivergenceEvent, ReservedWordsets, RuleCatalog } from '../types.ts';
import {
	collectGeneratedKindEntries,
	predictedEntriesOf,
	predictedIdTablesOf,
	renameAwareSymbolSource,
	reservedWordset,
	type GeneratedIdTables,
	type KindEntryLike
} from '../../dsl/symbol-table.ts';
import type { CompilerDiagnostic, Diagnostic, GrammarDiagnostic } from '../../types/diagnostics.ts';
import { diagnoseDistributedAliases, diagnoseInlineTokenAliases, diagnoseMixedDisplayUnions } from './alias-distributed.ts';
import { emptyChoiceRecords } from './empty-choice.ts';
import { flaggedPatternRecords } from './flagged-pattern.ts';
import { isParserHiddenName, isTerminalRootRule, ruleListParts, symbolFactsOf } from '../../dsl/rule-patterns.ts';
import { ALIAS, SYMBOL } from '../../types/rule-types.ts';
import { eofPlacements } from '../../dsl/eof-placement.ts';
import { rootRuleName } from '../../util/reachable-rules.ts';
import type { Rule } from '../../types/rule.ts';
import { lineTerminated, triviaKinds } from '../model/trivia.ts';
import { indentChars, indentProblemOf } from '../model/layout-kinds.ts';
import { unresolvedEnumTextsOf } from '../../emitters/shared.ts';
import { displayedKinds } from '../model/display-name.ts';
import type { PickDiagnosticCode } from '../../emitters/overlays/portable/build.ts';
import { readOptionsBlock } from '../../dsl/wire/options-block.ts';
import type { NodeMap } from '../types.ts';
import { ENRICH_SHAPES } from '../../dsl/enrich-shapes.ts';
import { SITE_EDITS_KEY } from '../../dsl/wire/wire.ts';
import { externalsReadAs } from '../../dsl/wire/render-as-visibility.ts';

export type { GrammarDiagnostic };

export class GrammarDiagnosticError extends Error {
	readonly codes: readonly string[];

	constructor(
		readonly diagnostics: readonly GrammarDiagnostic[],
		readonly records: readonly GrammarDiagnostic[] = diagnostics
	) {
		super(diagnostics.map((diagnostic) => `${diagnostic.code}: ${diagnostic.message}`).join('\n'));
		this.name = 'GrammarDiagnosticError';
		this.codes = diagnostics.map((diagnostic) => diagnostic.code);
	}
}

export type DiagnosticFloors = Readonly<Record<string, readonly string[]>> | undefined;

export function blockedRecords(
	records: readonly GrammarDiagnostic[],
	floors: DiagnosticFloors,
	allow: ReadonlySet<string> = new Set()
): GrammarDiagnostic[] {
	return records.filter(
		(record) =>
			record.canProceed === false && !allow.has(record.code) && !isExpectedDiagnostic(floors, record.code, record.ownerKind)
	);
}

export function assertGatePasses(
	records: readonly GrammarDiagnostic[],
	floors: DiagnosticFloors,
	allow: ReadonlySet<string> = new Set()
): void {
	const blocked = blockedRecords(records, floors, allow);
	if (blocked.length > 0) throw new GrammarDiagnosticError(blocked, records);
}

export function fromParseKindCollision(grammar: string, diagnostic: ParseKindCollisionDiagnostic): GrammarDiagnostic {
	return {
		scope: 'grammar',
		code: diagnostic.code,
		severity: diagnostic.severity,
		grammar,
		ownerKind: diagnostic.ownerKind,
		slotName: diagnostic.slotName,
		message: diagnostic.message,
		proposal: diagnostic.proposal,
		canProceed: diagnostic.canProceed,
		details: {
			parseKind: diagnostic.parseKind,
			storageKinds: diagnostic.storageKinds
		}
	};
}

export function fromAssembleWarning(grammar: string, warning: AssembleWarning): GrammarDiagnostic {
	const blocking = BLOCKING_SHAPE_CODES.has(warning.code);
	return {
		scope: 'grammar',
		code: warning.code,
		severity: blocking ? 'error' : 'warning',
		grammar,
		ownerKind: warning.ownerKind,
		message: warning.message,
		canProceed: !blocking,
		details: warning.details
	};
}

export function fromSlotGrouping(grammar: string, diagnostic: SlotGroupingDiagnostic): GrammarDiagnostic {
	return {
		scope: 'grammar',
		code: diagnostic.code,
		severity: diagnostic.severity,
		grammar,
		ownerKind: diagnostic.ownerKind,
		message: diagnostic.message,
		proposal: diagnostic.proposal,
		canProceed: diagnostic.canProceed,
		details: { slotCount: diagnostic.slotCount }
	};
}

export interface MisplacedToken {
	readonly token: string;
	readonly side: 'after' | 'before';
	readonly slot: string;
	readonly undecided?: { readonly budget: number; readonly tested: number };
}

export interface DroppedTokens {
	readonly kind: string;
	readonly tokens: readonly string[];
	readonly misplaced?: readonly MisplacedToken[];
}

export function fromStaleParser(grammar: string, wasmPath: string, reason: string): GrammarDiagnostic {
	return {
		scope: 'grammar',
		code: 'stale-parser',
		severity: 'error',
		grammar,
		message: `the parser at ${wasmPath} cannot be read: ${reason}. Run \`sittir gen --grammar ${grammar} --compile-parser\` (or a full \`gen --all\` without --skip-ts-chain) to build it from the grammar`,
		canProceed: false,
		details: { wasmPath, reason }
	};
}

export function fromStaleJoinSeams(grammar: string, path: string, moved: readonly string[]): GrammarDiagnostic {
	return {
		scope: 'grammar',
		code: 'join-seams-stale',
		severity: 'error',
		grammar,
		message: `the join seams at ${path} were derived for other ${moved.join(', ')}. Run \`sittir gen --grammar ${grammar} --all\` to re-derive them`,
		canProceed: false,
		details: { path, moved }
	};
}

export function fromMissingParserTables(grammar: string, parserCPath: string): GrammarDiagnostic {
	return {
		scope: 'grammar',
		code: 'missing-parser-tables',
		severity: 'error',
		grammar,
		message: `no parser at ${parserCPath} to read the kind-id and field-id tables from. Run \`sittir gen --grammar ${grammar} --ts-generate\` (or a full \`gen --all\` without --skip-ts-chain) to write it`,
		canProceed: false,
		details: { parserCPath }
	};
}

export function fromDroppedTokens(grammar: string, dropped: DroppedTokens): GrammarDiagnostic {
	return {
		scope: 'grammar',
		code: 'dropped-token',
		severity: 'error',
		grammar,
		ownerKind: dropped.kind,
		message: [
			dropped.tokens.length === 0
				? undefined
				: `kind '${dropped.kind}': ${dropped.tokens.map((t) => JSON.stringify(t)).join(', ')} is neither template text nor a slot, so a parse of it renders without it. Give the token a named wrapper in ${SITE_EDITS_KEY} so it becomes a slot`,
			(dropped.misplaced ?? []).length === 0
				? undefined
				: (dropped.misplaced ?? [])
						.map((m) =>
							m.undecided === undefined
								? `kind '${dropped.kind}': ${JSON.stringify(m.token)} ${m.side} slot ${m.slot} sits beside that slot in the rule but the template does not write it there, so a build or an edit of the node renders without it`
								: `kind '${dropped.kind}': ${JSON.stringify(m.token)} ${m.side} slot ${m.slot}: placement not decided within the budget of ${m.undecided.budget} cases; the template tests ${m.undecided.tested} slots`
						)
						.join('; ')
		]
			.filter((part): part is string => part !== undefined)
			.join('; '),
		canProceed: false,
		details: { tokens: dropped.tokens, misplaced: dropped.misplaced ?? [] }
	};
}

export interface HelperSlotRead {
	readonly kind: string;
	readonly slot: string;
	readonly helper: string;
}

export function fromHelperSlotRead(grammar: string, read: HelperSlotRead): GrammarDiagnostic {
	return {
		scope: 'grammar',
		code: 'slot-through-hidden-helper',
		severity: 'error',
		grammar,
		ownerKind: read.kind,
		slotName: read.slot,
		message: `kind '${read.kind}': its template names slot '${read.slot}', which only a field of its hidden helper '${read.helper}' holds, so a render body over the kind's own fields cannot reach it. Name '${read.slot}' as a field of '${read.kind}' itself`,
		canProceed: false,
		details: { helper: read.helper }
	};
}

const BLOCKING_SHAPE_CODES: ReadonlySet<string> = new Set([
	'storagename-collision',
	'shared-slot-choice',
	'nonterminal-separator-unstamped',
	'unclassifiable-shape',
	'kind-shape-mismatch',
	'single-literal-choice',
	'union-slot-mixed-row',
	'union-slot-unaddressable',
	'union-slot-routed-repeated',
	'separator-pattern',
	'delimited-closer-unguarded'
]);

export function expectationsInEitherSpelling(
	raw: Pick<RawGrammar, 'expectDiagnostics' | 'renamedFrom'>
): Readonly<Record<string, readonly string[]>> | undefined {
	if (raw.expectDiagnostics === undefined || raw.renamedFrom === undefined) return raw.expectDiagnostics;
	const bound = boundNameOf(raw.renamedFrom);
	return Object.fromEntries(Object.entries(raw.expectDiagnostics).map(([code, kinds]) => [code, kinds.flatMap((kind) => [kind, bound(kind)])]));
}

export function isExpectedDiagnostic(
	expectDiagnostics: Readonly<Record<string, readonly string[]>> | undefined,
	code: string,
	ownerKind: string | undefined
): boolean {
	if (ownerKind === undefined) return false;
	return (expectDiagnostics?.[code] ?? []).includes(ownerKind);
}

export function fromBodyPatternZeroMatch(grammar: string, hiddenName: string): GrammarDiagnostic {
	return {
		scope: 'grammar',
		code: 'body-pattern-zero-match',
		severity: 'warning',
		grammar,
		ownerKind: hiddenName,
		message: `groups: body-pattern '${hiddenName}' matched no base-grammar position — the visible-group elevation it declares never fired, so its match sites keep their flat (un-elevated) shape.`,
		proposal: `The pattern body must remain STRUCTURALLY IDENTICAL to the base-grammar sub-tree it targets. If the base grammar changed (or the entry's body was edited), re-align the body — or delete the entry if the pattern is obsolete.`,
		canProceed: true
	};
}

const DESUGAR_DIVERGENCE_DESCRIPTIONS: Record<DesugarDivergenceEvent['site'], string> = {
	'body-pattern-group': "evaluateRulesAndInjectSynthetics's body-pattern-group fallback fired with no wire-side deposit"
};

export function fromDesugarDivergence(grammar: string, event: DesugarDivergenceEvent): GrammarDiagnostic {
	return {
		scope: 'grammar',
		code: `desugar-divergence-${event.site}`,
		severity: 'warning',
		grammar,
		ownerKind: event.name,
		message: `${DESUGAR_DIVERGENCE_DESCRIPTIONS[event.site]}: '${event.name}'. Tree-sitter's separate execution of this grammar never registers this rule, so it has no parser-issued kindId — a phantom kind by construction.`,
		proposal: `Route this synthesis through the DSL layer (enrich/wire) pre-generate, so both executions mint the same rule, instead of leaving it to this evaluate-only fallback.`,
		canProceed: true
	};
}

export interface HiddenTerminalSite {
	readonly ownerKind: string;
	readonly target: string;
}

const LAYOUT_ROLES: ReadonlySet<string> = new Set(['indent', 'dedent']);

export function hiddenTerminalNonliteralSites(grammar: Pick<RawGrammar, 'rules' | 'externals' | 'externalRoles'>): HiddenTerminalSite[] {
	const externals = new Set(ruleListParts(grammar.externals).names);
	const nonliteral = (name: string): boolean => {
		if (!isParserHiddenName(name)) return false;
		if (externals.has(name)) return !LAYOUT_ROLES.has(grammar.externalRoles?.get(name)?.role ?? '');
		const body = grammar.rules[name];
		return body !== undefined && isTerminalRootRule(body) && !isLiteralOnlyRule(body);
	};
	const sites: HiddenTerminalSite[] = [];
	const walk = (ownerKind: string, rule: Rule<'evaluate'>): void => {
		if (rule.type === SYMBOL) {
			if (nonliteral(rule.name)) sites.push({ ownerKind, target: rule.name });
			return;
		}
		if (rule.type === ALIAS) return;
		const { content, members } = rule as { content?: Rule<'evaluate'>; members?: readonly Rule<'evaluate'>[] };
		if (content !== undefined) walk(ownerKind, content);
		for (const member of members ?? []) walk(ownerKind, member);
	};
	for (const [ownerKind, rule] of Object.entries(grammar.rules)) {
		if (rule.type === SYMBOL || isTerminalRootRule(rule)) continue;
		walk(ownerKind, rule);
	}
	return sites;
}

export function unresolvedEnumTextDiagnostics(grammar: string, nodeMap: NodeMap): GrammarDiagnostic[] {
	return [...nodeMap.nodes].flatMap(([ownerKind, node]) =>
		storageNodeOf(node).slots.flatMap((slot): GrammarDiagnostic[] => {
			if (slot.name === undefined || slot.storageInfo?.kind !== 'verbatim') return [];
			const texts = unresolvedEnumTextsOf(slot, nodeMap, node);
			if (texts.length === 0) return [];
			return [
				{
					scope: 'grammar',
					code: 'unresolved-enum-text',
					severity: 'error',
					grammar,
					ownerKind,
					slotName: slot.name,
					message: `kind '${ownerKind}': ${slot.name} stores ${texts.map((text) => JSON.stringify(text)).join(', ')} as a kind id, but no single token carries that text.`,
					proposal: `An enum value is exactly one token. Give each alternative that spells several tokens its own kind with variant(...) in grammar.sittir.ts.`,
					canProceed: false,
					details: { texts }
				}
			];
		})
	);
}

export function indentDiagnostics(grammar: string, config: Pick<SitePreferencesConfig, 'options'> & { readonly nodeMap: NodeMap }): GrammarDiagnostic[] {
	const declared = config.options === undefined ? undefined : readOptionsBlock(config.options, displayedKinds(config.nodeMap)).indent;
	const admitted = indentChars(config.nodeMap);
	const problem = indentProblemOf(admitted, declared, grammar);
	if (problem === undefined) return [];
	return [
		{
			scope: 'grammar',
			code: problem.code,
			severity: 'error',
			grammar,
			message: problem.message,
			proposal: problem.proposal,
			canProceed: false,
			details: { declared, admitted }
		}
	];
}

export function hiddenTerminalNonliteralDiagnostics(grammar: RawGrammar): GrammarDiagnostic[] {
	const externals = new Set(ruleListParts(grammar.externals).names);
	return hiddenTerminalNonliteralSites(grammar).map(({ ownerKind, target }) => ({
		scope: 'grammar' as const,
		code: 'hidden-terminal-nonliteral',
		severity: 'error' as const,
		grammar: grammar.name,
		ownerKind,
		message: `kind '${ownerKind}' references the hidden terminal '${target}' bare; its text has no kind the parse tree reports.`,
		proposal: externals.has(target)
			? `Give the scanner token '${target}' its text under renderAs in grammar.sittir.ts: renderAs: (_$) => ({ ${target}: string(…) }).`
			: `Give the text a visible rule of its own with a rule() patch.`,
		canProceed: false,
		details: { target }
	}));
}

export function optionalFlankFieldDiagnostics(grammar: string, nodeMap: AssembledNodeMap): GrammarDiagnostic[] {
	return [...nodeMap.nodes].flatMap(([kind, node]) =>
		optionalFlankSlots(node).map((slot) => {
			const flanks = [
				...(slot.leadingDelimiter === 'optional' ? ['leading'] : []),
				...(slot.trailingDelimiter === 'optional' ? ['trailing'] : [])
			];
			return {
				scope: 'grammar' as const,
				code: 'field-optional-delimiter',
				severity: 'error' as const,
				grammar,
				ownerKind: kind,
				slotName: slot.name,
				message: `kind '${kind}': field '${slot.name}' carries an optional ${flanks.join(' and ')} delimiter, which a field factory cannot control; only a list kind models an optional delimiter.`,
				proposal: `Make the delimited list its own kind with a groups: entry or a rule() patch.`,
				canProceed: false,
				details: { field: slot.name, flanks }
			};
		})
	);
}

export function undeclaredSeparatorDiagnostics(grammar: string, config: SitePreferencesConfig): GrammarDiagnostic[] {
	return undeclaredSeparatorSites(config).map((site) => {
		const arms = site.arms.map((arm) => arm.value);
		return {
			scope: 'grammar' as const,
			code: 'separator-default-undeclared',
			severity: 'error' as const,
			grammar,
			ownerKind: site.kind,
			slotName: site.slot,
			message: `kind '${site.kind}': ${site.slot} chooses its separator per instance (${arms.join(', ')}) and declares no default.`,
			proposal: `Declare the default separator kind under options: (${site.address}).`,
			canProceed: false,
			details: { arms }
		};
	});
}

export function reservedMemberDiagnostics(
	grammar: string,
	reserved: ReservedWordsets | undefined,
	entries: readonly KindEntryLike[]
): GrammarDiagnostic[] {
	return Object.keys(reserved ?? {}).flatMap((wordset) =>
		reservedWordset(reserved, wordset, entries).nonLiteral.map((member) => ({
			scope: 'grammar' as const,
			code: 'reserved-member-not-literal',
			severity: 'warning' as const,
			grammar,
			ownerKind: member,
			message: `reserved wordset '${wordset}' member '${member}' has no literal text, so the word builder cannot reject it.`,
			proposal: `List the word as a string, or as a symbol whose rule is a single literal.`,
			canProceed: true
		}))
	);
}

export function triviaLineEndDiagnostics(grammar: string, nodeMap: NodeMap): GrammarDiagnostic[] {
	return [...triviaKinds(nodeMap)]
		.filter((kind) => lineTerminated(nodeMap, kind) === undefined)
		.map((kind) => ({
			scope: 'grammar' as const,
			code: 'trivia-line-end-undetermined',
			severity: 'error' as const,
			grammar,
			ownerKind: kind,
			message: `trivia kind '${kind}' ends in an external token with no render rule, so whether it ends its line cannot be read from the grammar.`,
			proposal: `Author a render-only rule for the external token in grammar.sittir.ts, giving the text it scans.`,
			canProceed: false
		}));
}

export function terminalRootDiagnostics(grammar: string, nodeMap: NodeMap): GrammarDiagnostic[] {
	return [...nodeMap.nodes.values()]
		.filter((node) => node.grammarRoot === true && isTerminalNode(node))
		.map((node) => ({
			scope: 'grammar' as const,
			code: 'grammar-root-terminal',
			severity: 'error' as const,
			grammar,
			ownerKind: node.kind,
			message: `the grammar root '${node.kind}' is a terminal (${node.modelType}); the root owns the edges around its items, so it must be a non-terminal with children.`,
			proposal: `Make the first rule a non-terminal whose body references '${node.kind}''s content as a child rule.`,
			canProceed: false
		}));
}

export function collectGrammarDiagnostics(input: {
	grammar: string;
	parseKindCollisions: readonly ParseKindCollisionDiagnostic[];
	assembleWarnings?: readonly AssembleWarning[];
	slotGroupingDiagnostics?: readonly SlotGroupingDiagnostic[];
}): { diagnostics: readonly GrammarDiagnostic[] } {
	const parseKindMapped = input.parseKindCollisions.map((diagnostic) => ({
		...fromParseKindCollision(input.grammar, diagnostic),
		canProceed: false
	}));
	const assembleWarningMapped = (input.assembleWarnings ?? []).map((warning) => fromAssembleWarning(input.grammar, warning));
	const slotGroupingMapped = (input.slotGroupingDiagnostics ?? []).map((diagnostic) =>
		fromSlotGrouping(input.grammar, diagnostic)
	);
	return { diagnostics: [...parseKindMapped, ...assembleWarningMapped, ...slotGroupingMapped] };
}

function externalsReadAsOf(raw: RawGrammar): (kind: string) => readonly string[] {
	const externals = new Set(ruleListParts(raw.externals ?? []).names);
	const sites = raw.upstreamAliasSites ?? [];
	const visibleAs = raw.visibleAs ?? {};
	return (kind) => externalsReadAs(kind, { externals, sites, visibleAs });
}

export const SURFACED_COMPILER_CODES: ReadonlySet<string> = new Set(['groups-config-invalid', 'refine-config-invalid', 'token-interior-unstructurable']);

export const REFUSED_PORTABLE_CODES: ReadonlySet<PickDiagnosticCode> = new Set(['portable-presence-unflagged', 'portable-preset-stepless']);

const UNEXPECTABLE_CODES: ReadonlySet<string> = new Set([
	'shared-slot-choice',
	'slot-choice-text-lost',
	'dangling-internal-ref',
	'unpredictable-symbol-table',
	'kind-key-collision',
	'groups-config-invalid',
	'refine-config-invalid',
	'rule-cause-missing',
	'rule-cause-mismatch',
	'render-only-not-external',
	'vocabulary-replaces-upstream',
	'vocabulary-disagreement',
	'vocabulary-serves-unwitnessed',
	'vocabulary-serves-unrelated',
	'whitespace-mint-collision',
	'external-alias-outside-render-as',
	'render-as-alias-invalid',
	'alias-inline-token',
	'conflict-authored',
	'conflict-unresolvable',
	'conflict-resolutions-stale',
	'conflict-dynamic-precedence-lost',
	'lead-refused',
	'literal-split-not-keyword',
	'placed-claim-on-word',
	'eof-not-last',
	'eof-in-token',
	'empty-choice',
	'flagged-pattern',
	'compile-phase-failed',
	'expect-diagnostics-stale',
	'storagename-collision',
	...REFUSED_PORTABLE_CODES,
	...Object.keys(ENRICH_SHAPES)
]);

export function unexpectableExpectEntries(
	grammar: string,
	expectDiagnostics: Readonly<Record<string, readonly string[]>> | undefined
): GrammarDiagnostic[] {
	return Object.keys(expectDiagnostics ?? {})
		.filter((code) => UNEXPECTABLE_CODES.has(code))
		.map((code) => ({
			scope: 'grammar',
			code: 'expect-diagnostics-invalid',
			severity: 'error',
			grammar,
			message: `expectDiagnostics: '${code}' cannot be expected; it reports a grammar or config the compiler rejects, so fix its cause instead`,
			canProceed: false,
			details: { code }
		}));
}

export function staleExpectEntries(
	raw: Pick<RawGrammar, 'name' | 'expectDiagnostics' | 'renamedFrom'>,
	raised: readonly GrammarDiagnostic[]
): GrammarDiagnostic[] {
	const seen = new Set(raised.map((record) => `${record.code}\0${record.ownerKind}`));
	const spellings = (kind: string): readonly string[] => (raw.renamedFrom === undefined ? [kind] : [kind, boundNameOf(raw.renamedFrom)(kind)]);
	return Object.entries(raw.expectDiagnostics ?? {}).flatMap(([code, kinds]) =>
		kinds
			.filter((kind) => !spellings(kind).some((spelling) => seen.has(`${code}\0${spelling}`)))
			.map((kind) => ({
				scope: 'grammar' as const,
				code: 'expect-diagnostics-stale',
				severity: 'error' as const,
				grammar: raw.name,
				ownerKind: kind,
				message: `expectDiagnostics: '${code}' is expected for '${kind}', but the compiler raises no '${code}' for it, so the entry floors nothing and would hide the diagnostic if it came back`,
				proposal: `Remove '${kind}' from expectDiagnostics['${code}'].`,
				canProceed: false,
				details: { code }
			}))
	);
}

export function renderAsEntryMissingDiagnostics(grammar: string, kinds: readonly string[], externalsOf: (kind: string) => readonly string[] = (kind) => [kind]): GrammarDiagnostic[] {
	return kinds.flatMap((kind) =>
		externalsOf(kind).map((external) => ({
			scope: 'grammar' as const,
			code: 'render-as-entry-missing',
			severity: 'error' as const,
			grammar,
			ownerKind: external,
			message:
				external === kind
					? `'${external}' is an external scanner token with a factory and no text shape`
					: `'${external}' is an external scanner token, read as '${kind}', with a factory and no text shape`,
			proposal: `Give '${external}' a renderAs: entry in grammar.sittir.ts: renderAs: ($) => ({ ${external}: <the text it renders and reads as> }).`,
			canProceed: false,
			details: { kind, external }
		}))
	);
}

export class CompilePhaseFailed extends Error {
	readonly records: readonly GrammarDiagnostic[];
	readonly carried: readonly GrammarDiagnostic[];

	constructor(records: readonly GrammarDiagnostic[], carried: readonly GrammarDiagnostic[] = []) {
		super(records.map((record) => record.message).join('; '));
		this.name = 'CompilePhaseFailed';
		this.records = records;
		this.carried = carried;
	}
}

type CompilePhase = 'link' | 'normalize' | 'assemble';

function thrownAt(error: Error): string | undefined {
	return error.stack?.split('\n').find((line) => /\/compiler\//.test(line))?.replace(/^\s*at\s+/, '').replace(/\(?(?:file:\/\/)?.*\/(packages\/[^)]*)\)?$/, '$1');
}

function guardPhase<T>(phase: CompilePhase, grammar: string, carry: () => readonly GrammarDiagnostic[], run: () => T): T {
	try {
		return run();
	} catch (error) {
		if (error instanceof CompilePhaseFailed || !(error instanceof Error)) throw error;
		const named = 'failure' in error ? emitShapeFailure(error.failure as EmitShapeFailure) : error;
		if (named instanceof EmitHaltedError) {
			throw new CompilePhaseFailed(
				(named.blocking as readonly GrammarDiagnostic[]).map((record) => (record.grammar === '' ? { ...record, grammar } : record)),
				carry()
			);
		}
		const at = thrownAt(error);
		throw new CompilePhaseFailed([
			{
				scope: 'grammar',
				code: 'compile-phase-failed',
				severity: 'error',
				grammar,
				message: `${phase}: ${error.message}`,
				canProceed: false,
				details: { phase, error: error.name, ...(at === undefined ? {} : { at }) }
			}
		], carry());
	}
}

export function collectGrammarDiagnosticsForGrammar(input: {
	rawGrammar: RawGrammar;
	generatedIdTables: GeneratedIdTables;
}): {
	raw: RawGrammar;
	linked: LinkedGrammar;
	normalized: NormalizedGrammar;
	nodeMap: AssembledNodeMap;
	compilerDiagnostics: DiagnosticSink;
	slotGroupingDiagnostics: readonly SlotGroupingDiagnostic[];
	diagnostics: readonly GrammarDiagnostic[];
} {
	const compilerDiagnostics = new DiagnosticSink();
	const slotGroupingCollector = makeSlotGroupingCollector();
	const carried = (): readonly GrammarDiagnostic[] => [
		...collectGrammarDiagnostics({ grammar: input.rawGrammar.name, parseKindCollisions: [], slotGroupingDiagnostics: slotGroupingCollector.all }).diagnostics,
		...compilerDiagnostics
			.all()
			.filter((d) => SURFACED_COMPILER_CODES.has(d.code))
			.map((d) => ({ ...d, scope: 'grammar' as const, grammar: input.rawGrammar.name }))
	];
	const linked = guardPhase('link', input.rawGrammar.name, carried, () =>
		link(input.rawGrammar, {
			generatedIdTables: input.generatedIdTables,
			diagnostics: compilerDiagnostics
		})
	);
	const kindEntries = collectGeneratedKindEntries(linked.generatedIdTables);
	const rawGrammar = collapseRenamedRules(input.rawGrammar, { kindEntries });
	const inlineKinds = buildInlinableKinds(new Set(rawGrammar.inline), linked);
	for (const rec of diagnoseRepeatedSeqGrouping(linked.rules, inlineKinds)) slotGroupingCollector.record(rec);
	const normalized = guardPhase('normalize', rawGrammar.name, carried, () =>
		normalizeGrammar(
			linked,
			new NormalizeCtx({
				grammar: linked,
				inlineKinds,
				diagnostics: compilerDiagnostics,
				slotGroupingCollector
			})
		)
	);
	const nodeMap = guardPhase('assemble', rawGrammar.name, carried, () => assemble(AssembleCtx.from(normalized, compilerDiagnostics)));
	const slotGroupingDiagnostics = slotGroupingCollector.all;
	const contentAliasDiagnostics = diagnoseContentAliasInjectivity({
		grammar: rawGrammar.name,
		contentAliasedTo: linked.contentAliasedTo
	});
	const symbols = renameAwareSymbolSource({
		...symbolFactsOf(rawGrammar),
		kindEntries: predictedEntriesOf(rawGrammar.predictedKinds)
	});
	const surfacedCompilerDiagnostics: GrammarDiagnostic[] = compilerDiagnostics
		.all()
		.filter((d) => SURFACED_COMPILER_CODES.has(d.code))
		.map((d) => ({ ...d, scope: 'grammar' as const, grammar: rawGrammar.name }));
	return {
		raw: rawGrammar,
		linked,
		normalized,
		nodeMap,
		compilerDiagnostics,
		slotGroupingDiagnostics,
		diagnostics: withoutOrphanedGroups(rawGrammar, [
			...collectGrammarDiagnostics({
				grammar: rawGrammar.name,
				parseKindCollisions: nodeMap.parseKindCollisions,
				assembleWarnings: nodeMap.assembleWarnings,
				slotGroupingDiagnostics
			}).diagnostics,
			...contentAliasDiagnostics,
			...diagnoseDistributedAliases({ grammar: rawGrammar.name, symbols }),
			...diagnoseInlineTokenAliases({ grammar: rawGrammar.name, symbols }),
			...diagnoseMixedDisplayUnions({ grammar: rawGrammar.name, displayUnions: linked.displayUnions, symbols }),
			...reservedMemberDiagnostics(rawGrammar.name, nodeMap.reserved, kindEntries),
			...triviaLineEndDiagnostics(rawGrammar.name, nodeMap),
			...terminalRootDiagnostics(rawGrammar.name, nodeMap),
			...optionalFlankFieldDiagnostics(rawGrammar.name, nodeMap),
			...hiddenTerminalNonliteralDiagnostics(rawGrammar),
			...undeclaredSeparatorDiagnostics(rawGrammar.name, { nodeMap, kindEntries, options: rawGrammar.options }),
			...indentDiagnostics(rawGrammar.name, { nodeMap, options: rawGrammar.options }),
			...unresolvedEnumTextDiagnostics(rawGrammar.name, nodeMap),
			...renderAsEntryMissingDiagnostics(rawGrammar.name, textlessLeafKinds(nodeMap, collectKindEntries(nodeMap, linked.generatedIdTables)), externalsReadAsOf(input.rawGrammar)),
			...surfacedCompilerDiagnostics
		])
	};
}

export function predictionFailed(raw: Pick<RawGrammar, 'predictedKinds'>): boolean {
	return raw.predictedKinds !== undefined && 'failure' in raw.predictedKinds;
}

export function predictionRecords(raw: Pick<RawGrammar, 'name' | 'predictedKinds'>): GrammarDiagnostic[] {
	const kinds = raw.predictedKinds;
	if (kinds === undefined) return [];
	if ('entries' in kinds) {
		return kinds.keyCollisions.map(({ key, symbols: [kept, dropped] }) => ({
			scope: 'grammar',
			code: 'kind-key-collision',
			severity: 'error',
			grammar: raw.name,
			ownerKind: key,
			message: `the kind key '${key}' names both ${kept} and ${dropped}; the catalog keeps ${kept}, so ${dropped} has no kind`,
			canProceed: false,
			details: { key, symbols: [kept, dropped] }
		}));
	}
	if (kinds.undefinedNames.length === 0) {
		return [
			{
				scope: 'grammar',
				code: 'unpredictable-symbol-table',
				severity: 'error',
				grammar: raw.name,
				message: `the parser's symbol table cannot be predicted from the grammar: ${kinds.failure}`,
				canProceed: false,
				details: { message: kinds.failure }
			}
		];
	}
	return kinds.undefinedNames.map((targetName) => ({
		scope: 'grammar',
		code: 'dangling-internal-ref',
		severity: 'error',
		grammar: raw.name,
		message: `the grammar references '${targetName}', which names no rule and no external`,
		canProceed: false,
		details: { targetName }
	}));
}

export function eofDiagnostics(grammar: Pick<RawGrammar, 'name' | 'rules' | 'textTokens'>): GrammarDiagnostic[] {
	const start = rootRuleName(grammar.rules);
	return [...eofPlacements(grammar.rules, grammar.textTokens ?? [])].map(([ownerKind, placement]) => {
		const shared = { scope: 'grammar' as const, severity: 'fail' as const, grammar: grammar.name, ownerKind, canProceed: false, details: { kind: ownerKind, start, ...placement } };
		return placement.inToken
			? {
					...shared,
					code: 'eof-in-token',
					message: `kind '${ownerKind}' puts eof() inside a token; a lexical token cannot match the end of input.`,
					proposal: `Move eof() out of the token, to the end of the start rule '${start}'.`
				}
			: {
					...shared,
					code: 'eof-not-last',
					message: `eof() in '${ownerKind}' is not the last step of the start rule '${start}'; eof() is legal only there, outside any repetition.`,
					proposal: `Move eof() to the end of '${start}', or take it out of '${ownerKind}'.`
				};
	});
}

export function evaluateRecords(raw: RawGrammar): GrammarDiagnostic[] {
	return withoutOrphanedGroups(raw, [
		...predictionRecords(raw),
		...eofDiagnostics(raw),
		...unexpectableExpectEntries(raw.name, raw.expectDiagnostics),
		...(raw.bodyPatternZeroMatches ?? []).map((name) => fromBodyPatternZeroMatch(raw.name, name)),
		...(raw.desugarDivergences ?? []).map((event) => fromDesugarDivergence(raw.name, event)),
		...emptyChoiceRecords(raw),
		...flaggedPatternRecords(raw),
		...(raw.layerDiagnostics ?? [])
	]);
}

export function diagnoseStage(raw: RawGrammar): { diagnostics: GrammarDiagnostic[]; ruleCatalog?: RuleCatalog } {
	const records = evaluateRecords(raw);
	if (predictionFailed(raw)) return { diagnostics: records };
	try {
		const { diagnostics, raw: collapsed } = collectGrammarDiagnosticsForGrammar({ rawGrammar: raw, generatedIdTables: predictedIdTablesOf(raw) });
		return { diagnostics: [...records, ...diagnostics], ruleCatalog: collapsed.ruleCatalog };
	} catch (error) {
		if (error instanceof CompilePhaseFailed) return { diagnostics: [...records, ...error.carried, ...error.records] };
		throw error;
	}
}

function withoutOrphanedGroups(raw: Pick<RawGrammar, 'orphanedSyntheticGroups'>, records: GrammarDiagnostic[]): GrammarDiagnostic[] {
	const orphaned = new Set(raw.orphanedSyntheticGroups ?? []);
	return orphaned.size === 0 ? records : records.filter((d) => d.ownerKind === undefined || !orphaned.has(d.ownerKind));
}

export function formatGrammarDiagnostics(diagnostics: readonly GrammarDiagnostic[]): string {
	if (diagnostics.length === 0) return 'No grammar diagnostics.';
	return diagnostics
		.map(
			(d) =>
				`[${d.severity}] ${d.code}  ${d.ownerKind ?? '-'}.${d.slotName ?? '-'}\n  ${d.message}${d.proposal !== undefined ? `\n  Proposal: ${d.proposal}` : ''}`
		)
		.join('\n');
}

export function writeDiagnostics<D extends { readonly severity: string }>(diagnostics: readonly D[], format: (diagnostics: readonly D[]) => string): void {
	const info = diagnostics.filter((d) => d.severity === 'info');
	const rest = diagnostics.filter((d) => d.severity !== 'info');
	if (info.length > 0) process.stdout.write(format(info) + '\n');
	if (rest.length > 0) process.stderr.write(format(rest) + '\n');
}

export function formatNamingEvents(events: readonly NamingEvent[]): string {
	return events.map((e) => `[naming] ${e.kind}: type name '${e.from}' → '${e.to}' (${e.message})`).join('\n');
}

export function formatCompilerDiagnostics(diagnostics: readonly CompilerDiagnostic[]): string {
	if (diagnostics.length === 0) return 'No compiler diagnostics.';
	return diagnostics
		.map(
			(d) =>
				`[${d.severity}] ${d.code}  (${d.phase})\n  ${d.message}${d.proposal !== undefined ? `\n  Proposal: ${d.proposal}` : ''}`
		)
		.join('\n');
}

export function writeGrammarDiagnosticsJson(
	diagnostics: readonly Diagnostic[],
	outPath: string
): void {
	writeFileSync(outPath, JSON.stringify(diagnostics, null, 2));
}

export function diagnoseContentAliasInjectivity(input: {
	grammar: string;
	contentAliasedTo?: ReadonlyMap<string, readonly string[]>;
}): readonly GrammarDiagnostic[] {
	const { contentAliasedTo } = input;
	if (!contentAliasedTo || contentAliasedTo.size === 0) return [];

	const bodiesByTwin = new Map<string, Set<string>>();
	for (const [body, twins] of contentAliasedTo) {
		for (const twin of twins) {
			const set = bodiesByTwin.get(twin) ?? new Set<string>();
			set.add(body);
			bodiesByTwin.set(twin, set);
		}
	}

	const diagnostics: GrammarDiagnostic[] = [];
	for (const [twin, bodies] of bodiesByTwin) {
		if (bodies.size <= 1) continue;
		const bodyList = [...bodies].sort();
		diagnostics.push({
			scope: 'grammar',
			code: 'content-alias-noninjective',
			severity: 'error',
			grammar: input.grammar,
			ownerKind: twin,
			message: `Content-alias twin '${twin}' is minted from ${bodies.size} distinct hidden bodies (${bodyList.join(', ')}); the second mint is silently dropped, so the kind's shape depends on order.`,
			proposal: `Give each hidden body its own visible twin name, or merge the bodies into one shared kind.`,
			canProceed: true,
			details: { twin, bodies: bodyList }
		});
	}
	return diagnostics;
}
