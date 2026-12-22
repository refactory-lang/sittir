import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import scm from '../src/index.ts';

const base = {};

describe.each(['object', 'arena'] as const)('listElementQuantifier.quantifier, %s storage', (nodeStorage) => {
	const render = async (config: object): Promise<string> => {
		using engine = (await createEngine(scm, { nodeStorage } as never)) as any;
		return String(engine.render(engine.build.listElementQuantifier({ ...base, ...config } as never)));
	};

	it('builds the member given by its kind id', async () => {
		await expect(render({ quantifier: scm.kinds.Star })).resolves.toEqual(expect.any(String));
	});

	it('refuses the member given by its spelling, naming the slot', async () => {
		await expect(render({ quantifier: '*' })).rejects.toThrow(/ListElementQuantifier\.quantifier: an enum member is given by its kind id/);
	});
});
