import { afterEach, describe, expect, it, vi } from 'vitest';
import { CODEGEN_SWITCHES } from '../../compiler/codegen-switches.ts';

vi.mock('../../transpile/tree-sitter-cli.ts', async (importOriginal) => {
	const real = await importOriginal<typeof import('../../transpile/tree-sitter-cli.ts')>();
	return { ...real, treeSitterToolchainIdentity: () => 'toolchain' };
});

const { checkoutSource, computeSourceHash } = await import('../generated-manifest.ts');
const { REPO_ROOT } = await import('../../grammars.ts');

const saved = Object.fromEntries(CODEGEN_SWITCHES.map((name) => [name, process.env[name]]));
afterEach(() => {
	for (const name of CODEGEN_SWITCHES) {
		if (saved[name] === undefined) delete process.env[name];
		else process.env[name] = saved[name];
	}
});

describe('the source hash covers the switches codegen reads', () => {
	const unset = () => {
		for (const name of CODEGEN_SWITCHES) delete process.env[name];
	};

	it('keeps the hash of an unset environment, and returns to it once a switch is unset', () => {
		unset();
		const src = checkoutSource(REPO_ROOT);
		const base = computeSourceHash('python', src);
		process.env['SITTIR_SLOT_PRESERVATION'] = '0';
		expect(computeSourceHash('python', src)).not.toBe(base);
		unset();
		expect(computeSourceHash('python', src)).toBe(base);
	}, 60_000);

	it.each(CODEGEN_SWITCHES)('changes the hash when %s is set, and by its value', (name) => {
		unset();
		const src = checkoutSource(REPO_ROOT);
		const base = computeSourceHash('python', src);
		process.env[name] = '0';
		const zero = computeSourceHash('python', src);
		process.env[name] = '1';
		const one = computeSourceHash('python', src);
		expect(new Set([base, zero, one]).size).toBe(3);
	}, 60_000);
});
