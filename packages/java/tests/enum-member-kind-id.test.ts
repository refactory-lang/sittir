import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import java from '../src/index.ts';

const base = { module: { $type: java.kinds.Identifier, text: 'test' } as never };

describe.each(['object', 'arena'] as const)('requiresModuleDirective.modifiers, %s storage', (nodeStorage) => {
	const render = async (config: object): Promise<string> => {
		using engine = (await createEngine(java, { nodeStorage } as never)) as any;
		return String(engine.render(engine.build.requiresModuleDirective({ ...base, ...config } as never)));
	};

	it('builds the member given by its kind id', async () => {
		await expect(render({ modifiers: [java.kinds.StaticKeyword] })).resolves.toEqual(expect.any(String));
	});

	it('refuses the member given by its spelling, naming the slot', async () => {
		await expect(render({ modifiers: ['static'] })).rejects.toThrow(/^RequiresModuleDirective\.modifiers: takes one of kinds\..*, not "static"$/);
	});
});
