/**
 * Regression test for `validateFrom`'s module-load-failure sentinel: a
 * rejected dynamic import of the generated
 * `from.ts`/`factories.ts` module must surface as a
 * `(from-module-load)`/`(factory-module-load)` sentinel error and a failed
 * run — not a silently-passing false "0/0" result,
 * which is what `corpus-validation.test.ts` alone can't catch since it only
 * exercises successful generated-module loads.
 */
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { grammarModulePath } from '../src/grammar-internals.ts';
import { disposeNativeEngines } from '../src/validate/common.ts';

afterAll(disposeNativeEngines);
afterEach(async () => (await import('../src/validate/common.ts')).disposeNativeEngines());
const loadValidateFrom = async () => (await import('../src/validate/from.ts')).validateFrom;

describe('validateFrom — module load failure sentinel', () => {
	it('surfaces a rejected from.ts import as a (from-module-load) sentinel error, not a false 0/0 pass', async () => {
		const brokenFromModulePath = grammarModulePath('rust', 'factories/coerce.ts');
		if (brokenFromModulePath === undefined) throw new Error('Missing Rust coercion module');

		vi.doMock(brokenFromModulePath, () => {
			throw new Error('synthetic from-module load failure (test)');
		});
		vi.resetModules();

		const validateFrom = await loadValidateFrom();
		const result = await validateFrom('rust');

		expect(result.total).toBe(0);
		expect(result.pass).toBe(0);
		expect(result.fail).toBe(1);
		expect(result.skip).toBe(0);
		expect(result.errors).toHaveLength(1);
		expect(result.errors[0]).toMatchObject({ kind: '(from-module-load)', severity: 'error' });
		// The exact message text is Vitest's own module-mocking error
		// wrapper, not the thrown error verbatim — assert only that a
		// non-empty diagnostic made it through, not its literal content.
		expect(result.errors[0]!.message.length).toBeGreaterThan(0);
	}, 60000);
});

describe('validateFrom — a loose module without a builder the node model names', () => {
	it('reports the run failed, naming the missing export', async () => {
		const path = grammarModulePath('regex', 'factories/coerce.ts');
		if (path === undefined) throw new Error('regex has no factories/coerce.ts');
		vi.doMock(path, async (importOriginal) => {
			return { ...(await importOriginal<Record<string, unknown>>()), coerceToTerm: undefined };
		});
		vi.resetModules();
		try {
			const result = await (await loadValidateFrom())('regex');
			expect(result.fail).toBe(1);
			expect(result.errors[0]).toMatchObject({ kind: '(from-module-load)', severity: 'error' });
			expect(result.errors[0]!.message).toContain("no export 'coerceToTerm', the loose builder of 'term'");
		} finally {
			vi.doUnmock(path);
			vi.resetModules();
		}
	}, 60000);
});

describe('validateFrom — unresolved native coords diagnostic', () => {
	it('python: scalar-materialized text leaves compare via the string route — no unresolved rows remain', async () => {
		// The native read stores python's leaf kinds (identifier, literals,
		// keywords) scalarized, so there is no native node to locate; the
		// validator now routes text-shaped kinds through from(text) vs
		// factory(text) instead of refusing to compare. python's corpus has
		// no other from() failure mode, so the run passes fully.
		const validateFrom = await loadValidateFrom();
		const result = await validateFrom('python');

		expect(result.fail).toBe(0);
		expect(result.pass).toBe(result.total);
		expect(result.errors.some((e) => e.message.includes('native coords unresolved for alias target'))).toBe(false);
	}, 60000);

	it('rust: the unresolved-coords refusal never fires for a text-shaped kind', async () => {
		// The string route covers every text-shaped kind, so any surviving
		// unresolved-coords row must belong to a NON-text kind (e.g.
		// branch-shaped block_comment) — for those the guard is correct and
		// must keep refusing the unsound comparison. Which rows survive
		// depends on corpus content, so pin the contract, not the roster.
		const validateFrom = await loadValidateFrom();
		const result = await validateFrom('rust');
		const { loadNodeModel } = await import('../src/validate/common.ts');
		const model = await loadNodeModel('rust');

		const unresolved = result.errors.filter((e) => e.message.includes('native coords unresolved for alias target'));
		for (const e of unresolved) {
			expect(model.factoryShapes[e.kind]).not.toBe('text');
		}
	}, 60000);
});
