/**
 * Global vitest setup — ensure every grammar has its override parser before
 * any test runs.
 *
 * `.smtree/parser.wasm` is committed, and every regen rebuilds it after its
 * own `tree-sitter generate`. Setup is a backstop for a parser that is missing
 * or that `.smtree/parser.json` does not record as built from the sources and
 * bytes it holds now: without it, validators that call `loadLanguageForGrammar`
 * would fall back to the base WASM, which lacks override fields. A fresh wasm
 * is never rebuilt here, so a grammar edit reaches tests through a regen.
 */

import { ensureParserWasm } from './packages/codegen/src/transpile/compile-parser.ts';
import { allGrammars, grammarPackageDir } from './packages/codegen/src/grammars.ts';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import type { TestProject } from 'vitest/node';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SHARED_GENERATED_ENV } from './packages/codegen/src/emitters/overlays/portable/__tests__/shared-generated.ts';

let sharedGenerated: string | undefined;

export async function setup(project: TestProject) {
	if (!project.vitest.config.watch) {
		sharedGenerated = mkdtempSync(join(tmpdir(), 'semmetree-shared-generated-'));
		process.env[SHARED_GENERATED_ENV] = sharedGenerated;
	}

	// Rebuild TS package dists so tests never run against stale compiled
	// output. tsc's incremental mode makes this a near-no-op when sources
	// haven't changed. Scoped to `packages/**` (`--filter`) — the napi/
	// cargo crates under `rust/crates/*` are ALSO pnpm workspace members
	// with their own `build` script, and an unscoped `pnpm -r run build`
	// pulls those in too: cargo's own incremental check still costs
	// 30-50s wall-clock even when nothing changed (verified locally),
	// versus ~2s for every TS package combined. Native binary staleness
	// is a separate, much rarer concern (requires actual Rust source
	// changes) already handled by the project's own SMTREE_NATIVE_DEBUG /
	// validate:native discipline — not something this global test setup
	// should pay for on every run. Tests resolve via tsconfig paths (tsx
	// runtime) in the common case anyway; only a handful of root-level
	// tests actually need dist/ fresh.
	//
	// Skipped in CI: the workflow's own "Build" step already ran this
	// exact command moments earlier — rebuilding here is pure redundancy.
	// (Historically the redundant rebuild also amplified a napi-rs
	// index.d.ts nondeterminism bug; that root cause is fixed at
	// `rust/crates/semmetree-core/build.rs` — see its doc comment.)
	// Local dev runs are unaffected and keep rebuilding here as before.
	if (!process.env.CI && process.env.SMTREE_SKIP_TS_BUILD === '1') {
		console.warn('[vitest-setup] SMTREE_SKIP_TS_BUILD set — not rebuilding packages/** dist');
	} else if (!process.env.CI) {
		const t0 = Date.now();
		try {
			execFileSync('pnpm', ['--filter', './packages/**', '-r', 'run', 'build'], {
				cwd: import.meta.dirname,
				stdio: 'pipe'
			});
		} catch (err) {
			const output = err instanceof Error && 'stdout' in err && 'stderr' in err ? `${err.stdout}${err.stderr}` : String(err);
			throw new Error(
				'[vitest-setup] pnpm --filter ./packages/** -r run build failed; tests would run against stale dist. ' +
					'Fix the build, or set SMTREE_SKIP_TS_BUILD=1 to run without rebuilding.\n' +
					output,
				{ cause: err }
			);
		}
		console.log(`[vitest-setup] pnpm --filter ./packages/** -r run build (${Date.now() - t0}ms)`);
	} else {
		console.log('[vitest-setup] CI detected — skipping redundant pnpm -r run build (workflow already built)');
	}

	for (const grammar of allGrammars()) {
		const t0 = Date.now();
		const { wasmPath, built } = ensureParserWasm(grammarPackageDir(grammar));
		if (built) console.log(`[vitest-setup] ${grammar}: built ${wasmPath} (${Date.now() - t0}ms)`);
	}
}

export function teardown() {
	if (sharedGenerated !== undefined) rmSync(sharedGenerated, { recursive: true, force: true });
}
