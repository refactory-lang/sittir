import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compileForGeneration } from '../../generate.ts';
import { evaluate } from '../../dsl/evaluate.ts';
import { evaluatePackage } from '../../dsl/evaluate-package.ts';
import { grammarPackage, type GrammarPackage } from '../../grammars.ts';
import { StaleBindingsError, assertBindingsFresh } from '../hash.ts';

const reached = vi.hoisted(() => new Error('reached the evaluation'));

vi.mock('../hash.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../hash.ts')>();
	return {
		...actual,
		assertBindingsFresh: vi.fn((grammar: string) => {
			throw new actual.StaleBindingsError(`${grammar}: grammar.bindings.ts is stale`);
		})
	};
});
vi.mock('../../dsl/evaluate.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../../dsl/evaluate.ts')>();
	return {
		...actual,
		evaluate: vi.fn(async () => {
			throw reached;
		})
	};
});

const rust = grammarPackage('rust');

function packageWithoutGrammarEntry(): GrammarPackage {
	const dir = mkdtempSync(join(tmpdir(), 'package-without-grammar-entry-'));
	symlinkSync(join(rust.dir, 'node_modules'), join(dir, 'node_modules'));
	return { ...rust, dir };
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe('a package whose grammar bindings are stale', () => {
	it('is refused by the compile generation runs before it is evaluated', async () => {
		await expect(compileForGeneration({ package: rust })).rejects.toThrow(StaleBindingsError);
		expect(evaluate).not.toHaveBeenCalled();
	});

	it.each([{ unbound: true }, { base: true }])('is evaluated by a compile that reads no grammar bindings (%o)', async (evaluation) => {
		await expect(compileForGeneration({ package: rust, evaluation })).rejects.toBe(reached);
		expect(assertBindingsFresh).not.toHaveBeenCalled();
	});

	it('is evaluated by the compile of a package with no grammar.smtree.ts, which evaluates the upstream grammar alone', async () => {
		await expect(compileForGeneration({ package: packageWithoutGrammarEntry() })).rejects.toBe(reached);
		expect(assertBindingsFresh).not.toHaveBeenCalled();
	});

	it.each([
		['is refused where they claim the root, since its portable API is missing', '(source_file) @file', true],
		['is evaluated where they claim no root, since they only say what its kinds mean', '(identifier) @identifier.simple', false]
	])('or missing beside its bindings %s', async (_, claim, refused) => {
		const pkg = packageWithoutGrammarEntry();
		symlinkSync(join(rust.dir, 'grammar.smtree.ts'), join(pkg.dir, 'grammar.smtree.ts'));
		writeFileSync(join(pkg.dir, 'bindings.scm'), `${claim}\n`);
		if (refused) await expect(compileForGeneration({ package: pkg })).rejects.toThrow(StaleBindingsError);
		else await expect(compileForGeneration({ package: pkg })).rejects.toBe(reached);
	});

	it('is refused where it is left over beside bindings that claim no root', async () => {
		const pkg = packageWithoutGrammarEntry();
		symlinkSync(join(rust.dir, 'grammar.smtree.ts'), join(pkg.dir, 'grammar.smtree.ts'));
		symlinkSync(join(rust.dir, 'grammar.bindings.ts'), join(pkg.dir, 'grammar.bindings.ts'));
		writeFileSync(join(pkg.dir, 'bindings.scm'), '(identifier) @identifier.simple\n');
		await expect(compileForGeneration({ package: pkg })).rejects.toThrow('grammar.bindings.ts is left over');
	});

	it('is evaluated by a package evaluation, which the inventory and the stage tools read', async () => {
		await expect(evaluatePackage(rust)).rejects.toBe(reached);
		expect(assertBindingsFresh).not.toHaveBeenCalled();
	});
});
