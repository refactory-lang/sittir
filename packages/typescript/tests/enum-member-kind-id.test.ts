import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const base = { name: { $type: typescript.kinds.LhsExpression, content: typescript.kinds.Undefined as never } as never };

describe.each(['object', 'arena'] as const)('requiredParameter.accessibilityModifier, %s storage', (nodeStorage) => {
	const render = async (config: object): Promise<string> => {
		using engine = (await createEngine(typescript, { nodeStorage } as never)) as any;
		return String(engine.render(engine.build.requiredParameter({ ...base, ...config } as never)));
	};

	it('builds the member given by its kind id', async () => {
		await expect(render({ accessibilityModifier: typescript.kinds.PublicKeyword })).resolves.toEqual(expect.any(String));
	});

	it('refuses the member given by its spelling, naming the slot', async () => {
		await expect(render({ accessibilityModifier: 'public' })).rejects.toThrow(/^RequiredParameter\.accessibilityModifier: takes one of kinds\..*, not "public"$/);
	});
});
