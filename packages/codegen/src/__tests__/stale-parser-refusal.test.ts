import { describe, expect, it, vi } from 'vitest';

const generatedFromCurrentGrammar = vi.hoisted(() => vi.fn(() => false));
vi.mock('../transpile/compile-parser.ts', async (original) => ({ ...(await original<typeof import('../transpile/compile-parser.ts')>()), generatedFromCurrentGrammar }));

import { runFullRegen } from '../run-codegen.ts';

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
