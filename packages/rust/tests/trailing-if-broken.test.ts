import { describe, expect, it } from 'vitest';
import { Delimiter } from '@semmetree/common/utils';
import rust from '../src/index.ts';

describe.each(['arena', 'object'] as const)('a list built with TrailingIfBroken, in %s storage', (nodeStorage) => {
	it('writes the separator after its last item where it breaks, and only there, whatever the engine writes for others', async () => {
		using engine = await rust.createEngine({ nodeStorage });
		const { build } = engine;
		const none = { argumentsElements: { item: { delimiter: Delimiter.None } } };
		const [first, second] = ['first', 'second'].map((name) => build.identifier(name));
		const list = build.arguments({ delimiter: Delimiter.TrailingIfBroken }, first!, second!);
		expect(String(engine.render(list, none))).toBe('(first, second)');
		expect(String(engine.render(list, { ...none, layout: { width: 8 } }))).toBe('(\n    first,\n    second,\n)');
		expect(String(engine.render(build.arguments(first!, second!), { ...none, layout: { width: 8 } }))).toBe('(\n    first,\n    second\n)');
	});
});
