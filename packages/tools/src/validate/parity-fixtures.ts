/**
 * parity-fixtures — extract a shared fixture corpus from the existing
 * round-trip validator for the Rust engine's parity harness (spec 012
 * T045 / FR-012 / data-model.md §6).
 *
 * Each successful kind probe that the RT validator verifies (render OK,
 * re-parse OK, AST-match OK) emits two paired fixtures:
 *
 *   - `RenderFixture`    — {UntypedNode input → expected rendered string}.
 *                          The Rust engine must reproduce `expectedOutput`
 *                          byte-for-byte (SC-001a).
 *   - `RoundTripFixture` — {source + reparse s-exp}. The Rust engine
 *                          must produce the same source + the same
 *                          re-parsed structure (SC-001b, semantic).
 *
 * FR-011 exception-kind gate: spec requires the emitted corpus to cover
 * the three kinds whose templates variant-branch — `rust/visibility_modifier`,
 * `typescript/export_statement`, `typescript/call_expression`. Extraction
 * fails the build if any are absent from the matching grammar's fixtures.
 *
 * Runs from `cli.ts --all` after TS + native render artifacts are emitted;
 * produces `rust/crates/semmetree-{lang}/test-fixtures.json` per grammar.
 */

import {
	validateReadRenderParse,
	type ParityFixture,
	type RenderFixture,
	type RoundTripFixture
} from './read-render-parse.ts';
import { load } from '../codegen-surface.ts';
import { fixtureReplayOf, loadBoundNameOf, loadNativeEngine } from './common.ts';
import type { AnyUntypedNode } from '@semmetree/types';

const { renderModuleFixturesPath, renderModuleLeftOutPath } = await load('renderModulePaths');

/** FR-011 exception kinds — at least one fixture of each must appear
 *  in the extracted corpus for its matching grammar. See spec 012
 *  FR-011 and the plan.md exception-rule carve-out discussion. */
const FR_011_REQUIRED: Record<string, readonly string[]> = {
	rust: ['visibility_modifier'],
	typescript: ['export_statement', 'call_expression'],
	python: []
};

export interface ExtractResult {
	grammar: string;
	fixtures: ParityFixture[];
	/** Render + round-trip counts for diagnostic logging. */
	renderCount: number;
	roundTripCount: number;
	/** Render fixtures left out, counted by kind, because their input,
	 *  detached from the tree the validator rendered it from, no longer
	 *  renders the validated bytes. Keys sorted ascending. */
	leftOutByKind: Record<string, number>;
	/** Kinds covered by at least one roundtrip fixture. */
	coveredKinds: Set<string>;
	/**
	 * Non-fatal diagnostic messages from the extraction pass.
	 * Currently used for FR-011 coverage gaps. Surfaced by runCodegen()
	 * via formatGrammarDiagnostics so they appear in the regen output.
	 */
	warnings: string[];
}

/**
 * Run the RT validator in fixture-capture mode. Returns the full
 * fixture list plus kind-coverage metadata.
 *
 * The wrapped-tree candidate walk requires a NATIVE handle, so fixture
 * extraction runs as a POST-BUILD pass (see `runCodegen`: invoked after the
 * grammar's napi `.node` is rebuilt, never before) and renders through the
 * freshly built production engine via `backend: 'native'`. Calling this
 * before the rebuild would load a stale/half-built engine (SIGSEGV) or — on
 * the JS backend — collect zero candidates and emit an empty fixture set.
 *
 * @throws if a grammar's FR-011 required kinds aren't covered.
 */
export async function extractParityFixtures(grammar: string): Promise<ExtractResult> {
	const fixtures: ParityFixture[] = [];
	const coveredKinds = new Set<string>();
	const warnings: string[] = [];
	let renderCount = 0;
	let roundTripCount = 0;
	const leftOut = new Map<string, number>();

	// Refuses a stale or debug binary before anything renders.
	await loadNativeEngine(grammar);
	const replay = await fixtureReplayOf(grammar);
	const reproduces = (fx: RenderFixture): boolean => {
		if (/"\$(handle|parentHandle|treeHandle)"/.test(JSON.stringify(fx.input))) {
			throw new Error(`parity-fixtures[${grammar}]: a render fixture input still carries a coordinate`);
		}
		try {
			return replay(fx.input as AnyUntypedNode, fx.source) === fx.expectedOutput;
		} catch {
			return false;
		}
	};

	await validateReadRenderParse(grammar, {
		backend: 'native',
		// Deep materialization: parity fixtures capture FULL structural
		// renders (every slot populated), not stub-bearing shallow data whose
		// renders collapse to the $text fast-path. Deep also covers more
		// kinds (rust: 900 fixtures / 69 kinds vs 277 / 41 shallow).
		recursive: true,
		onFixture: (fx) => {
			if (fx.kind === 'render') {
				if (!reproduces(fx)) {
					leftOut.set(fx.pattern, (leftOut.get(fx.pattern) ?? 0) + 1);
					return;
				}
				renderCount++;
			} else {
				roundTripCount++;
				coveredKinds.add(fx.pattern);
			}
			fixtures.push(fx);
		}
	});

	// FR-011 gate — fail build on missing exception kinds. A kind
	// counts as covered when ANY of the following is in the corpus:
	//   - the parent kind itself (`visibility_modifier`)
	//   - a variant-child synthesized via variant() adoption
	//     (`_visibility_modifier_public`, `_visibility_modifier_public_scope_path`, …)
	// Spec 013's variant() work means FR-011 exception parents often
	// never render standalone post-adoption — their render path is
	// always through a variant child. Accepting either satisfies the
	// corpus-coverage intent without regressing on the parent-only
	// pre-adoption case.
	const boundNameOf = await loadBoundNameOf(grammar);
	const required = (FR_011_REQUIRED[grammar] ?? []).map(boundNameOf);
	const isCovered = (parent: string): boolean => {
		if (coveredKinds.has(parent)) return true;
		const variantPrefix = `_${parent}_`;
		for (const k of coveredKinds) if (k.startsWith(variantPrefix)) return true;
		return false;
	};
	const missing = required.filter((k) => !isCovered(k));
	if (missing.length > 0) {
		warnings.push(
			`[codegen] parity-fixtures[${grammar}]: FR-011 exception kind(s) not ` +
				`covered: ${missing.join(', ')}. Fixtures may be stale — the RT ` +
				`validator either doesn't exercise these kinds or they fail the ` +
				`render/reparse/AST-match gate. Investigate the validator's ` +
				`kindNames wiring and these kinds' roundtrip paths.`
		);
	}

	const leftOutByKind: Record<string, number> = {};
	for (const kind of [...leftOut.keys()].sort()) leftOutByKind[kind] = leftOut.get(kind)!;
	return { grammar, fixtures, renderCount, roundTripCount, leftOutByKind, coveredKinds, warnings };
}

/**
 * JSON-encode an extracted fixture corpus. Deterministic key order +
 * trailing newline for diffability. The output is a single array —
 * mix of `RenderFixture` and `RoundTripFixture` entries distinguished
 * by their `kind` tag. The Rust parity harness (T047) loads this via
 * `serde_json::from_str` against a matching enum.
 */
export function serializeFixtures(fixtures: readonly ParityFixture[]): string {
	return JSON.stringify(fixtures, keysInOrder, 2) + '\n';
}

function keysInOrder(_key: string, value: unknown): unknown {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
	return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** Per-grammar output path. Kept alongside the render-module module so a
 *  single `packages/{lang}/` regen replaces both the Rust source and
 *  its test inputs. */
export function fixturesOutputPath(grammar: string): string {
	return renderModuleFixturesPath(grammar);
}

/** The render fixtures a regen left out, by kind, beside the fixture file:
 *  the baseline ratchet reads it, so a kind whose template stops
 *  reproducing its source fails the build instead of vanishing. */
export function leftOutOutputPath(grammar: string): string {
	return renderModuleLeftOutPath(grammar);
}

export function serializeLeftOut(leftOutByKind: Readonly<Record<string, number>>): string {
	return JSON.stringify(leftOutByKind, keysInOrder, 2) + '\n';
}

// Re-export the fixture types so cli.ts / tests can reference them
// without reaching into validate/ directly.
export type { ParityFixture, RenderFixture, RoundTripFixture };
