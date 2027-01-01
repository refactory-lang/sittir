import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

const base = { name: { $type: rust.kinds.Metavariable, name: 'test' } as never };

describe.each(['object', 'arena'] as const)('tokenBindingPattern.fragment, %s storage', (nodeStorage) => {
	const render = async (config: object): Promise<string> => {
		using engine = (await createEngine(rust, { nodeStorage } as never)) as any;
		return String(engine.render(engine.build.tokenBindingPattern({ ...base, ...config } as never)));
	};

	it('builds the member given by its kind id', async () => {
		await expect(render({ fragment: rust.kinds.ExprKeyword })).resolves.toBe('$test:expr');
	});

	it('refuses the member given by its spelling, naming the slot', async () => {
		await expect(render({ fragment: 'expr' })).rejects.toThrow(/^TokenBindingPattern\.fragment: takes one of kinds\..*, not "expr"$/);
	});
});
