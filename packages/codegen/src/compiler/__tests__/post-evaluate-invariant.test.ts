/**
 * post-evaluate-invariant.test.ts — structural guard for spec 006 Phase 8.
 *
 * After `evaluate()` runs on each grammar's grammar.sittir.ts, the resulting
 * RawGrammar must contain ONLY tree-sitter-native rule constructs (in
 * sittir's UPPERCASE discriminant spelling — see debt PR-U — since
 * evaluate runs the sittir-injected grammarFn). Sittir-only metadata
 * that the DSL extensions produce
 * (FieldPlaceholder markers from one-arg `field()` calls, raw
 * `__sittirPlaceholder` objects, etc.) MUST NOT survive into the rule
 * tree — they are interim values that resolvePatch swaps out before
 * the result reaches the pipeline.
 *
 * The role accumulator's output IS allowed to ride along on
 * `RawGrammar.externalRoles` — that's the documented sidecar Link
 * consumes.
 *
 * This test is the regression guard for the architectural cleanup in
 * commits 59dcb21..99d77fb. If a future change starts leaking sittir
 * placeholders into the rule tree, this test fails before the broken
 * shapes reach Link.
 */

import { beforeAll, describe, it, expect } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { stableGrammars } from '../../grammars.ts';
import { expectCompleteCatalog, serializeCatalog } from '../../__tests__/helpers/rule-catalog.ts';
import { evaluatePackage } from '../../dsl/evaluate-package.ts';
import { grammarPackage } from '../../grammars.ts';

const KNOWN_RULE_TYPES = new Set([
	// Structural grouping
	'SEQ',
	'OPTIONAL',
	'CHOICE',
	'REPEAT',
	'REPEAT1',
	// Named patterns
	'FIELD',
	'ENUM',
	'SUPERTYPE',
	'TERMINAL',
	'POLYMORPH',
	// Terminals
	'STRING',
	'PATTERN',
	// Structural whitespace
	'INDENT',
	'DEDENT',
	'NEWLINE',
	// References (Link resolves these)
	'SYMBOL',
	'ALIAS',
	'TOKEN'
]);

const GRAMMARS = stableGrammars();

describe('post-evaluate invariant', () => {
	const evaluated: Record<string, Awaited<ReturnType<typeof evaluatePackage>>> = {};

	for (const grammar of GRAMMARS) {
		beforeAll(async () => {
			evaluated[grammar] = await evaluatePackage(grammarPackage(grammar));
		}, FULL_PIPELINE_TIMEOUT);

		it(`${grammar}: rule tree contains only known rule types`, () => {
			const raw = evaluated[grammar]!;

			const violations: string[] = [];
			for (const [ruleName, rule] of Object.entries(raw.rules)) {
				walkRule(rule, ruleName, [], (node, ruleName, path) => {
					if (!node || typeof node !== 'object') return;
					const t = (node as { type?: unknown }).type;
					if (typeof t !== 'string') {
						violations.push(`${ruleName}@${path.join('/')}: missing type field`);
						return;
					}
					if (!KNOWN_RULE_TYPES.has(t)) {
						violations.push(`${ruleName}@${path.join('/')}: unknown rule type '${t}'`);
					}
				});
			}
			expect(violations, violations.join('\n')).toEqual([]);
		});

		it(`${grammar}: rule tree contains no sittir placeholders`, () => {
			const raw = evaluated[grammar]!;

			const violations: string[] = [];
			for (const [ruleName, rule] of Object.entries(raw.rules)) {
				walkRule(rule, ruleName, [], (node, ruleName, path) => {
					if (!node || typeof node !== 'object') return;
					if ('__sittirPlaceholder' in node) {
						violations.push(`${ruleName}@${path.join('/')}: leaked __sittirPlaceholder`);
					}
					// _needsContent is a legacy sittir-only marker on
					// FieldRule placeholders — also must not survive.
					if ((node as { _needsContent?: unknown })._needsContent) {
						violations.push(`${ruleName}@${path.join('/')}: leaked _needsContent placeholder`);
					}
				});
			}
			expect(violations, violations.join('\n')).toEqual([]);
		});

		it(`${grammar}: no desugar divergences`, () => {
			// enrich() runs on the base grammar BEFORE this evaluate() call
			// (grammar.sittir.ts: `enrich(base)`), so it already pre-generate
			// hoists shapes like upstream tree-sitter-rust's
			// `alias(choice(...), $.primitive_type)` into a real named rule —
			// this stays 0 on the actual shipped pipeline even though the
			// SAME check against the raw, un-enriched base grammar (see
			// real-grammar.test.ts) is not representative of it.
			const raw = evaluated[grammar]!;
			expect(raw.desugarDivergences ?? []).toEqual([]);
		});

		it(`${grammar}: top-level RawGrammar shape is the documented sidecar set`, () => {
			const raw = evaluated[grammar]!;

			// Allowed top-level fields. Anything else is a leaked
			// sittir-only payload that the pipeline doesn't expect.
			const ALLOWED = new Set([
				'name',
				'rules',
				'extras',
				'externals',
				'supertypes',
				// Kinds with no top-level `ir.*` builder, declared by
				// `factoryInline:` — stamped onto the assembled node in assemble.
				'factoryInline',
				'inline',
				'conflicts',
				'precedences',
				'word',
				'wordMatcher',
				'reserved',
				// The grammar package's file types, passed to evaluate and stamped on the raw grammar.
				'fileTypes',
				'references',
				'ruleCatalog',
				// The rules evaluate itself added (render-only rules, visible
				// externals, wire deposits) — read by generate and kind prediction.
				'evaluateSynthesized',
				// Documented sidecar — populated by role() accumulator.
				'externalRoles',
				// Nested-alias polymorph metadata — populated by alias() in transform.
				'polymorphVariants',
				'splitFrom',
				'clones',
				'leadFrom',
				'bindingEffects',
				// refine() form metadata — populated per ADR-0010 phase 2.
				'refineForms',
				'refineDefaults',
				// wire() config sidecars — drained from __wireContext__ in evaluate.ts.
				'groups',
				'renderAs',
				// The spelling groups each spellings() choice declares, by kind and field — stamped onto the linked rules.
				'spellings',
				// The wire context's automatic-variant record; link reads definedBy from it.
				'automaticVariants',
				// The hidden externals renderAs makes visible, by the name each is aliased to.
				'visibleAs',
				'renderAsProblems',
				'externalAliases',
				'upstreamAliasSites',
				// The `options:` block, carried unread — resolved against the
				// site universe in seamRenderRules, which is the first place
				// the sites an address names exist.
				'options',
				// Per-kind diagnostic exceptions from grammar.sittir.ts `expectDiagnostics:` —
				// read by collectGrammarDiagnostics (grammar-diagnostics.ts).
				'expectDiagnostics',
				// Per-kind known-failing generated-test declarations from
				// `expectTestFailures:` — read by emitTests (emitters/test.ts)
				// for describe.skip emission.
				'expectTestFailures',
				// Parse-back host templates from `reparseHosts:` — emitted as data
				// for the validator and the delimiter check.
				'reparseHosts',
				// `rules:` entries' reauthored / vocabulary declarations and the
				// bare bodies — read by the rule-cause diagnostics.
				'ruleCauses',
				// The grammar's `layout` declaration — read by the render-module and
				// options emitters to admit the `width` option.
				'layout',
				'undeclaredRules',
				'reservedCauses',
				'undeclaredReserved',
				'whitespaceCollisions',
				// Every site edit by owner, path and placeholder form — read by the
				// patch-site labelling and the override census.
				'patchSites',
				// The base evaluated with no wire config, before and after enrich — read
				// by the stage diagnoses and the diagnostic records.
				'stages',
				// Enrich-synthesized clause-hoist names orphaned by an override
				// redeclaring their recorded owner — read by
				// collectGrammarDiagnosticsForGrammar to suppress phantom diagnostics.
				'orphanedSyntheticGroups',
				// The text-token rules mintInlineTextTokens named — read by link's
				// spliceTextLeaves.
				'textTokens',
				// The kind catalog predicted from the evaluated grammar (or why it could
				// not be) — link asserts it against the parser's catalog and reads it.
				'predictedKinds',
				// groups: body-pattern entries referenced nowhere after pattern
				// replacement (silently-dead elevation) — read by
				// collectGrammarDiagnosticsForGrammar for `body-pattern-zero-match`.
				'bodyPatternZeroMatches',
				// Evaluate-only mints with no wire-side deposit — read by
				// collectGrammarDiagnosticsForGrammar for `desugar-divergence-*`.
				'desugarDivergences',
				'derivationRecords',
				'layerDiagnostics',
				'firstLayerBase'
			]);
			const extra = Object.keys(raw as unknown as Record<string, unknown>).filter((k) => !ALLOWED.has(k));
			expect(extra, `unexpected RawGrammar fields: ${extra.join(', ')}`).toEqual([]);
		});

		it(`${grammar}: rule catalog covers every evaluated rule occurrence`, () => {
			const raw = evaluated[grammar]!;

			expectCompleteCatalog(raw.rules, raw.ruleCatalog);
		});

		it(`${grammar}: unchanged evaluation has deterministic catalog identity`, async () => {
			const first = evaluated[grammar]!;
			const second = await evaluatePackage(grammarPackage(grammar));

			expect(serializeCatalog(second.ruleCatalog)).toEqual(serializeCatalog(first.ruleCatalog));
		});
	}
});

/**
 * Recursively walk a rule tree, calling `visit` for every nested
 * rule object. Tracks the path (chain of field names / member indices)
 * for error reporting.
 */
function walkRule(
	node: unknown,
	ruleName: string,
	path: (string | number)[],
	visit: (node: unknown, ruleName: string, path: (string | number)[]) => void
): void {
	visit(node, ruleName, path);
	if (!node || typeof node !== 'object') return;
	const r = node as Record<string, unknown>;
	if (Array.isArray(r.members)) {
		for (let i = 0; i < r.members.length; i++) {
			walkRule(r.members[i], ruleName, [...path, i], visit);
		}
	}
	if (r.content && typeof r.content === 'object') {
		walkRule(r.content, ruleName, [...path, 'content'], visit);
	}
}
