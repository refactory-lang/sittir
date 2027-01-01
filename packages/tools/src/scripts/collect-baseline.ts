/**
 * collect-baseline.ts — feature 016, US1.
 *
 * Produces the per-backend `BackendBaseline` JSON committed under
 * `packages/tools/baselines/native.json`. Reads
 * `SMTREE_BACKEND` from the environment to select between TS-mode (the
 * default Nunjucks pipeline) and native-mode (the napi engine). Inside
 * the corpus validators, `buildReadHandle()` already does the dispatch
 * — this script just wires up the validators + parity-fixture render
 * comparison and shapes the output to the contract in
 * `specs/016-parity-regressions/contracts/baseline-json.md`.
 *
 * Determinism contract:
 *   - 4-space indent, `\n` line endings, trailing newline.
 *   - Sorted keys at every level (writer rebuilds the object with
 *     sorted keys before JSON.stringify).
 *   - Sorted `failingKinds` arrays, sorted `failingByKind` keys
 *     (failure-id values stay in fixture-file declaration order).
 *   - Empty collections explicit: `[]` / `{}` not omitted.
 *   - No timestamps. The only mutable header field is `commit`
 *     (content-derived from `git rev-parse --short=7 HEAD`).
 *
 * Used as both an importable module (the test in
 * `__tests__/collect-baseline.test.ts` calls `collectBaseline` /
 * `serialiseBaseline` directly) and a CLI entry — the bottom of this
 * file detects whether it was invoked as a script and prints to stdout
 * if so.
 */

import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AnyUntypedNode } from '@semmetree/types';

import { validateFactoryStorage } from '../validate/factory-storage.ts';
import { combineBuiltRender } from '../validate/built-render.ts';
import { validateFrom } from '../validate/from.ts';
import { validateReadRenderParse } from '../validate/read-render-parse.ts';
import { validateTemplateCoverage } from '../validate/template-coverage.ts';
import { fixtureReplayOf, type FixtureReplay } from '../validate/common.ts';
import { KindCases, type CasesByKind } from '../validate/kind-cases.ts';
import { deriveRuleKinds } from '../validate/render-bodies.ts';
import { load } from '../codegen-surface.ts';
import { measureBuilt } from '../built.ts';
import { REPO_ROOT, stableGrammars } from '@semmetree/codegen/grammars';
import type { GrammarName } from '@semmetree/model/grammars';

const { renderModuleFixturesPath, renderModuleLeftOutPath } = await load('renderModulePaths');

// ---------------------------------------------------------------------------
// Schema types — see contracts/baseline-json.md
// ---------------------------------------------------------------------------

export type Backend = 'native';

export interface ValidatorResult {
	pass: number;
	total: number;
	/** Template-shape failures: AST diverges between source and rendered output. */
	failingKinds: string[];
	/**
	 * Format-only failures: AST shapes match but bytes differ (whitespace,
	 * quote style, numeric literal style, optional tokens, comment placement,
	 * or any other variation the grammar treats as semantically equivalent).
	 * Deferred to feature 017-format-inference. See contracts/baseline-json.md
	 * for the triage rules.
	 */
	formatDeferredKinds: string[];
	casesByKind?: CasesByKind;
}

export interface RoundtripResult extends ValidatorResult {
	astMatchPass: number;
}

export interface ParityFixtures {
	pass: number;
	total: number;
	/** Template-shape failures by kind → fixture id list. */
	failingByKind: { readonly [kind: string]: readonly string[] };
	/** Format-only failures by kind → fixture id list. Deferred to 017. */
	formatDeferredByKind: { readonly [kind: string]: readonly string[] };
	/** Render fixtures the regen left out as not reproducible without the
	 *  tree, by kind. A kind's count may only shrink. */
	leftOutByKind?: { readonly [kind: string]: number };
	casesByKind?: CasesByKind;
}

export interface GrammarEntry {
	validators: {
		from: ValidatorResult;
		coverage: ValidatorResult;
		roundtrip: RoundtripResult;
		factoryStorage: RoundtripResult;
		builtRenderParse: RoundtripResult;
	};
	parityFixtures: ParityFixtures;
	kinds?: readonly string[];
}

export interface CounterPair {
	total: number;
	pass: number;
}

export interface CaseCountChange {
	from: number;
	to: number;
}

export interface DeclaredCounters extends CounterPair {
	astMatchPass?: number;
}

export interface DeclaredRowChange {
	from: DeclaredCounters;
	to: DeclaredCounters;
	cases?: Readonly<Record<string, CaseCountChange>>;
}

export interface BaselineCounterChange {
	reason: string;
	grammars: Readonly<Record<string, Readonly<Record<string, DeclaredRowChange>>>>;
}

export interface BackendBaseline {
	backend: Backend;
	commit: string;
	baselineCounterChange?: BaselineCounterChange;
	grammars: Readonly<Record<GrammarName, GrammarEntry>>;
	totals: {
		pass: number;
		fail: number;
		total: number;
	};
}

// ---------------------------------------------------------------------------
// Repo-relative path helpers
// ---------------------------------------------------------------------------

function fixturesPathFor(grammar: GrammarName): string {
	return resolve(REPO_ROOT, renderModuleFixturesPath(grammar));
}

// ---------------------------------------------------------------------------
// Failing-kind extraction
// ---------------------------------------------------------------------------

/**
 * Extract the kind from a roundtrip-style error name. The validators
 * format roundtrip error names as `${entry.name} [${renderedKind}]`,
 * so the bracketed suffix carries the kind. Returns null when the name
 * doesn't carry a kind tag.
 */
function kindFromRoundtripName(name: string): string | null {
	const m = /\[([^\]]+)\]$/.exec(name);
	return m ? (m[1] ?? null) : null;
}

function uniqSorted(values: Iterable<string>): string[] {
	return [...new Set(values)].sort();
}

// ---------------------------------------------------------------------------
// Parity-fixture collection
// ---------------------------------------------------------------------------

interface RenderFixture {
	readonly kind: 'render';
	readonly grammar: string;
	readonly pattern: string;
	readonly input: { readonly $type: number; readonly [k: string]: unknown };
	readonly expectedOutput: string;
	readonly source: string;
}

interface ParityFixtureLike {
	readonly kind: string;
	readonly input?: { readonly $type?: number };
}

function loadRenderFixtures(grammar: GrammarName): RenderFixture[] {
	const raw = readFileSync(fixturesPathFor(grammar), 'utf-8');
	const all = JSON.parse(raw) as ParityFixtureLike[];
	return all.filter((f): f is RenderFixture => f.kind === 'render' && typeof f.input?.$type === 'number');
}

/** Resolves the render function a parity collection scores fixtures with; tests inject a stub. */
export type NativeRenderLoader = (grammar: GrammarName) => Promise<FixtureReplay>;

export async function collectParityFixtures(
	grammar: GrammarName,
	backend: Backend,
	loadRender: NativeRenderLoader = fixtureReplayOf
): Promise<ParityFixtures> {
	const fixtures = loadRenderFixtures(grammar);
	const render = await loadRender(grammar);

	let pass = 0;
	// Map insertion order matches fixture-file declaration order — keep
	// the failure-id values in that order, then re-key with sorted keys
	// when serialising. Phase D: $type is numeric; map on numeric keys.
	const failingByKind = new Map<number, string[]>();
	const cases = new KindCases();

	fixtures.forEach((fx, idx) => {
		cases.add(fx.pattern);
		let actual: string;
		try {
			actual = render(fx.input as AnyUntypedNode, fx.source);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			// The deprecated JS/Nunjucks backend (createRenderer) resolves a
			// node's template by NAME, via KIND_DISPLAY_NAMES — NOT
			// KIND_NAMES, which is reserved for wrapNode's canonical-key
			// dispatch (see emitKindIdEnumAndLookups in
			// emitters/types.ts). KIND_DISPLAY_NAMES carries the parser's
			// own display label, so grammar-aliased-at-a-reference-site
			// kinds like python's `_patterns` (aliased to `pattern_group`
			// via `alias($._patterns, $.pattern_group)` in grammar.smtree.ts)
			// resolve their template correctly. This tolerance branch
			// stays as a general safety net for the JS backend regardless —
			// any kind with NO emitted template at all (rather than a
			// name-resolution mismatch) still needs to fail gracefully
			// here rather than hard-crashing the whole collection. Native
			// rendering dispatches by numeric id, not name, and is
			// unaffected either way; any other exception (e.g. a genuine
			// native regression, or an infra failure like an engine that will not load) still throws.
			throw new Error(`[${grammar}][${backend}][render #${idx}] ${fx.input.$type}: ${message}`);
		}
		if (actual === fx.expectedOutput) {
			pass++;
			return;
		}
		const kind = fx.input.$type;
		const id = `render #${idx}`;
		const existing = failingByKind.get(kind) ?? [];
		existing.push(id);
		failingByKind.set(kind, existing);
	});

	// Re-key the map with sorted numeric kind IDs converted to strings.
	// Value arrays stay in insertion order (fixture-file declaration order).
	// Determinism rule: sorted numeric keys, fixture-order values.
	const sortedFailingByKind: Record<string, string[]> = {};
	for (const k of [...failingByKind.keys()].sort((a, b) => a - b)) {
		sortedFailingByKind[String(k)] = failingByKind.get(k)!;
	}

	return {
		pass,
		total: cases.total,
		casesByKind: cases.byKind(),
		failingByKind: sortedFailingByKind,
		// 016 captures every failure as template-shape by default.
		// Format-vs-template triage runs during cluster commits — when
		// a fixture is reclassified, it's MOVED from `failingByKind` to
		// `formatDeferredByKind`. At baseline (commit 6e06f93f / no
		// triage performed), this is always empty.
		formatDeferredByKind: {},
		leftOutByKind: loadLeftOutByKind(grammar)
	};
}

function loadLeftOutByKind(grammar: GrammarName): { readonly [kind: string]: number } {
	const path = resolve(REPO_ROOT, renderModuleLeftOutPath(grammar));
	if (!existsSync(path)) return {};
	const parsed = JSON.parse(readFileSync(path, 'utf-8')) as Record<string, number>;
	const sorted: Record<string, number> = {};
	for (const kind of Object.keys(parsed).sort()) sorted[kind] = parsed[kind]!;
	return sorted;
}

// ---------------------------------------------------------------------------
// Validator collection
// ---------------------------------------------------------------------------

async function collectValidatorsForGrammar(grammar: GrammarName, backend: Backend): Promise<GrammarEntry['validators']> {
	// Pass backend explicitly so each validator uses the correct engine
	// without touching process.env — avoids cross-contamination when
	// collectBaseline() is called concurrently.
	const backendArg: 'native' = backend;
	const [from, cov, rt, fac, ir] = await Promise.all([
		validateFrom(grammar),
		Promise.resolve(validateTemplateCoverage(grammar)),
		validateReadRenderParse(grammar, { backend: backendArg }),
		validateFactoryStorage(grammar, backendArg),
		validateFactoryStorage(grammar, backendArg, { surface: 'ir' })
	]);
	const built = combineBuiltRender({ factory: fac.render, ir: ir.render });

	// Format-deferred kinds default to []. Triage runs during cluster
	// commits — see contracts/baseline-json.md verdict rules. When a
	// template-shape fix surfaces an underlying format-only failure,
	// the cluster commit MOVES the kind from `failingKinds` into
	// `formatDeferredKinds` (preserving the regression-checker's
	// `failingKinds + formatDeferredKinds` non-growth invariant within
	// 016). At baseline, no triage has happened — every entry is [].
	const empty: string[] = [];
	return {
		from: {
			pass: from.pass,
			total: from.total,
			casesByKind: from.casesByKind,
			failingKinds: uniqSorted(from.errors.map((e) => e.kind)),
			formatDeferredKinds: empty
		},
		coverage: {
			pass: cov.pass,
			total: cov.total,
			casesByKind: cov.casesByKind,
			failingKinds: uniqSorted(cov.issues.map((i) => i.kind)),
			formatDeferredKinds: empty
		},
		roundtrip: {
			pass: rt.pass,
			total: rt.total,
			astMatchPass: rt.astMatchPass,
			failingKinds: uniqSorted(
				[...rt.errors.map((e) => kindFromRoundtripName(e.name)), ...rt.astMismatches.map((e) => e.kind)].filter(
					(k): k is string => k !== null
				)
			),
			formatDeferredKinds: empty
		},
		factoryStorage: {
			pass: fac.pass,
			total: fac.total,
			casesByKind: fac.casesByKind,
			astMatchPass: fac.astMatchPass,
			failingKinds: uniqSorted([...fac.errors, ...fac.astMismatches].map((e) => e.kind)),
			formatDeferredKinds: empty
		},
		builtRenderParse: {
			pass: built.pass,
			total: built.total,
			casesByKind: built.casesByKind,
			astMatchPass: built.astMatchPass,
			failingKinds: uniqSorted([...built.errors, ...built.astMismatches].map((e) => e.kind)),
			formatDeferredKinds: empty
		}
	};
}

// ---------------------------------------------------------------------------
// Top-level assembly
// ---------------------------------------------------------------------------

function shortSha(): string {
	try {
		const out = execSync('git rev-parse --short=7 HEAD', {
			cwd: REPO_ROOT,
			encoding: 'utf-8',
			stdio: ['ignore', 'pipe', 'ignore']
		}).trim();
		if (/^[a-f0-9]{7}$/.test(out)) return out;
	} catch {
		// git missing or not a repo — fall through to placeholder
	}
	return '0000000';
}

export function computeTotals(grammars: BackendBaseline['grammars']): BackendBaseline['totals'] {
	let pass = 0;
	let total = 0;
	for (const entry of Object.values(grammars)) {
		// RoundtripResult extends ValidatorResult, so this iteration is
		// type-correct over the union of validator shapes.
		const validators: readonly ValidatorResult[] = Object.values(entry.validators);
		for (const v of validators) {
			pass += v.pass;
			total += v.total;
		}
		pass += entry.parityFixtures.pass;
		total += entry.parityFixtures.total;
	}
	return { pass, fail: total - pass, total };
}

async function collectGrammarEntry(grammar: GrammarName, backend: Backend): Promise<GrammarEntry> {
	const [validators, parityFixtures] = await Promise.all([
		collectValidatorsForGrammar(grammar, backend),
		collectParityFixtures(grammar, backend)
	]);
	return {
		validators,
		parityFixtures,
		kinds: [...deriveRuleKinds(grammar)].sort()
	};
}

export async function collectBaseline(): Promise<BackendBaseline> {
	const backend: Backend = 'native';
	const commit = shortSha();

	// Per-grammar sequential execution: each grammar pulls its own
	// tree-sitter language + corpus into memory, and the native-engine
	// module is cached per-grammar in `validate/common.ts`. Running
	// them sequentially keeps memory bounded and the order of
	// diagnostic logs (warnings from inferPolymorphVariant et al.)
	// stable across runs — material for the determinism guarantee.
	const tuples: [GrammarName, GrammarEntry][] = [];
	for (const g of stableGrammars()) {
		tuples.push([g, await collectGrammarEntry(g, backend)]);
	}
	const grammars: BackendBaseline['grammars'] = Object.fromEntries(tuples);

	return {
		backend,
		commit,
		grammars,
		totals: computeTotals(grammars)
	};
}

// ---------------------------------------------------------------------------
// Deterministic serialisation
// ---------------------------------------------------------------------------

/**
 * Recursively rebuild an object with keys in sorted order. Arrays
 * stay in their existing order — order in arrays is meaningful (e.g.
 * `failingByKind`'s value arrays are fixture-file declaration order).
 *
 * Objects identified as plain objects (Object.getPrototypeOf === null
 * or Object.prototype) get their keys sorted. Anything else (Date,
 * regexp, etc.) returns as-is. We don't expect non-plain objects in
 * the BackendBaseline tree.
 */
function sortKeysDeep(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(sortKeysDeep);
	if (value !== null && typeof value === 'object') {
		const proto = Object.getPrototypeOf(value);
		if (proto === Object.prototype || proto === null) {
			const out: Record<string, unknown> = {};
			for (const k of Object.keys(value as object).sort()) {
				out[k] = sortKeysDeep((value as Record<string, unknown>)[k]);
			}
			return out;
		}
	}
	return value;
}

export function serialiseBaseline(baseline: BackendBaseline): string {
	const sorted = sortKeysDeep(baseline);
	return `${JSON.stringify(sorted, null, 4)}\n`;
}

// ---------------------------------------------------------------------------
// CLI entry
// ---------------------------------------------------------------------------

const isCli = (() => {
	if (process.argv[1] == null) return false;
	try {
		const argvUrl = pathToFileURL(process.argv[1]).href;
		return argvUrl === import.meta.url;
	} catch {
		return false;
	}
})();

export async function run(_argv: string[]): Promise<number> {
	if (process.env['SMTREE_METRICS'] === '1') measureBuilt('collect-baseline', stableGrammars());
	const baseline = await collectBaseline();
	await new Promise<void>((resolve, reject) => {
		process.stdout.write(serialiseBaseline(baseline), (error) => (error ? reject(error) : resolve()));
	});

	// Emit metrics file when SMTREE_METRICS=1 is set. The import is
	// deferred so the hot path stays free of the `os` module load.
	if (process.env['SMTREE_METRICS'] === '1') {
		const { dumpMetrics } = await import('@semmetree/common');
		dumpMetrics('native');
	}
	return 0;
}

if (isCli) {
	run(process.argv.slice(2)).then(
		(code) => process.exit(code),
		(err) => {
			console.error(err);
			process.exit(1);
		}
	);
}
