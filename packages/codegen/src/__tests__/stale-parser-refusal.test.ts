import { describe, expect, it, vi } from 'vitest';

const generatedFromCurrentGrammar = vi.hoisted(() => vi.fn(() => false));
vi.mock('../transpile/compile-parser.ts', async (original) => ({ ...(await original<typeof import('../transpile/compile-parser.ts')>()), generatedFromCurrentGrammar }));

const steps = vi.hoisted(() => [] as string[]);
vi.mock('../transpile/transpile-overrides.ts', async (original) => ({
	...(await original<typeof import('../transpile/transpile-overrides.ts')>()),
	transpileOverrides: () => (steps.push('transpile'), { outputPath: '' })
}));
vi.mock('../transpile/conflict-driver.ts', async (original) => ({
	...(await original<typeof import('../transpile/conflict-driver.ts')>()),
	generateWithDerivedConflicts: async () => void steps.push('generate')
}));

import { runFullRegen, runStandaloneSteps } from '../run-codegen.ts';

describe('a run that leaves the parser as it is', () => {
	it.each([
		['--skip-ts-chain', { skipTsChain: true }],
		['--transpile', { transpile: true }],
		['--skip-ts-chain --transpile', { skipTsChain: true, transpile: true }]
	])('stops with stale-parser under %s when the parser is of another grammar', async (_flags, options) => {
		generatedFromCurrentGrammar.mockClear();
		await expect(runFullRegen({ grammar: 'regex', all: true, ...options } as Parameters<typeof runFullRegen>[0])).rejects.toThrow(/stale-parser/);
		expect(generatedFromCurrentGrammar).toHaveBeenCalledOnce();
	});
});

describe('generating the parser as a step of its own', () => {
	it.each([
		['--ts-generate', { tsGenerate: true }, ['transpile', 'generate']],
		['--ts-generate --transpile', { tsGenerate: true, transpile: true }, ['transpile', 'generate']],
		['--transpile', { transpile: true }, ['transpile']]
	])('%s takes the entry and the scanner as they are now', async (_flags, options, expected) => {
		steps.length = 0;
		await runStandaloneSteps({ grammar: 'regex', ...options } as Parameters<typeof runStandaloneSteps>[0]);
		expect(steps).toEqual(expected);
	});
});
