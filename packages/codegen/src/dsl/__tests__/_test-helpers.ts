/**
 * _test-helpers.ts — shared setup for DSL unit tests.
 *
 * The DSL wrappers (`transform`, `field`, `alias`, `insert`,
 * `replace`, and the path-mode reconstruction helpers) delegate to
 * runtime-injected globals (`globalThis.seq`, `globalThis.choice`,
 * `globalThis.optional`, `globalThis.repeat`, `globalThis.repeat1`,
 * `globalThis.field`, `globalThis.prec`, `globalThis.alias`). In
 * production semmetree's `evaluate.ts` and tree-sitter's CLI both inject
 * these before any DSL call runs. Unit tests that import DSL
 * functions directly bypass that injection, so they have to install
 * fake globals themselves.
 *
 * Use `installFakeDsl()` in a `beforeAll` and `restoreFakeDsl()` in
 * the corresponding `afterAll`. The globals are semmetree's own builders
 * (`structuralBuilder`), which build what tree-sitter's DSL builds, so a
 * test reads the shapes both runtimes give the layer.
 */

import type { Rule, SymbolRule } from '@semmetree/model/rule';
import { structuralBuilder } from '../builders.ts';
import { isRecord } from '@semmetree/model/rule-patterns';
import type { RuntimeRule } from '@semmetree/model/runtime-shapes';
import { transform } from '../transform/transform.ts';
import { withWireContext } from '../wire/wire.ts';

type Globals = Record<string, unknown>;

const DSL_KEYS = ['seq', 'choice', 'optional', 'repeat', 'repeat1', 'field', 'alias', 'sym', 'prec', 'token'] as const;

let savedGlobals: Globals | null = null;

/**
 * Install minimal semmetree-shape DSL fakes on `globalThis`. Call this
 * in `beforeAll`. Safe to nest — the saved-globals snapshot stacks.
 * (This is unusual in practice; prefer `afterAll` cleanup per file.)
 */
export function installFakeDsl(overrides?: Partial<Globals>): void {
	const g = globalThis as Globals;
	const saved: Globals = {};
	for (const k of DSL_KEYS) saved[k] = g[k];
	savedGlobals = saved;

	g.seq = structuralBuilder.seq;
	g.choice = structuralBuilder.choice;
	g.optional = structuralBuilder.optional;
	g.repeat = structuralBuilder.repeat;
	g.repeat1 = structuralBuilder.repeat1;
	g.field = structuralBuilder.field;
	g.alias = (rule: Rule<'evaluate'>, given: unknown): Rule<'evaluate'> => {
		const value = given instanceof ReferenceError ? (given as ReferenceError & { readonly symbol?: unknown }).symbol : given;
		if (typeof value === 'string' || (isRecord(value) && value.type === 'SYMBOL')) return structuralBuilder.alias(rule, value as string | SymbolRule<'evaluate'>);
		throw new Error('fake alias: invalid value');
	};
	g.sym = structuralBuilder.symbol;
	g.prec = structuralBuilder.prec;
	g.token = structuralBuilder.token;

	if (overrides) {
		for (const [k, v] of Object.entries(overrides)) g[k] = v;
	}
}

/**
 * Restore the globals saved by the most recent `installFakeDsl()`
 * call. Call this in `afterAll`.
 */
export function restoreFakeDsl(): void {
	if (savedGlobals === null) return;
	const g = globalThis as Globals;
	for (const [k, v] of Object.entries(savedGlobals)) {
		if (v === undefined) delete g[k];
		else g[k] = v;
	}
	savedGlobals = null;
}

/**
 * Run `transform(original, patches)` as the patched parent `kind` inside a
 * fresh wire context, and return the result with the rules the patches
 * deposited.
 */
export function applyTransformForTest(
	kind: string,
	original: unknown,
	patches: Record<number | string, unknown>
): { result: unknown; deposits: ReadonlyMap<string, unknown> } {
	const { result, ctx } = withWireContext(kind, () => transform(original as RuntimeRule, patches as Parameters<typeof transform>[1]));
	return { result, deposits: ctx.deposits };
}

type WiredCallback = (this: unknown, $: unknown, previous?: unknown) => unknown;

const runtimeBuilder: Readonly<Record<string, unknown>> = new Proxy(
	{},
	{ get: (_target, name) => (typeof name === 'string' ? { type: 'SYMBOL', name } : undefined) }
);

export function enterWired(wired: { readonly externals?: unknown }, previous: readonly unknown[] = []): unknown {
	return (wired.externals as WiredCallback).call(runtimeBuilder, runtimeBuilder, previous);
}

export function evaluateWired(
	wired: { readonly externals?: unknown; readonly rules: Readonly<Record<string, unknown>> },
	previous: readonly unknown[] = []
): Record<string, unknown> {
	enterWired(wired, previous);
	return Object.fromEntries(
		Object.entries(wired.rules).map(([name, callback]) => [name, (callback as WiredCallback).call(runtimeBuilder, runtimeBuilder)])
	);
}
