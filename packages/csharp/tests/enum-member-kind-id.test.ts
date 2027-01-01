import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import csharp from '../src/index.ts';

const base = { name: { $type: csharp.kinds.Identifier, text: 'test' } as never, members: csharp.kinds.DeclarationListBodyWithoutBody as never };

describe.each(['object', 'arena'] as const)('classDeclaration.modifiers, %s storage', (nodeStorage) => {
	const render = async (config: object): Promise<string> => {
		using engine = (await createEngine(csharp, { nodeStorage } as never)) as any;
		return String(engine.render(engine.build.classDeclaration({ ...base, ...config } as never)));
	};

	it('builds the member given by its kind id', async () => {
		await expect(render({ modifiers: [csharp.kinds.StaticKeyword] })).resolves.toBe('static class test;');
	});

	it('builds the member given by its word, and refuses another word, naming the slot', async () => {
		await expect(render({ modifiers: ['static'] })).resolves.toBe('static class test;');
		await expect(render({ modifiers: ['class'] })).rejects.toThrow('Modifiers.elements');
	});
});
