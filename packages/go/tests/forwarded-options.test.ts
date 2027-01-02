// special_argument_list forwards its options to the special_argument_list_group it
// holds, which takes the trailing comma as an option: the coercer reads the option
// from its bag or from the group's nested config, refuses it in both, and refuses it
// beside a group that is already built.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { scopeBuilders } from '@semmetree/common/engine';
import go from '../src/index.ts';
import * as coercers from '../src/factories/coerce.ts';

describe.each(['object', 'arena'] as const)('a forwarded child takes its registered option, %s storage', (nodeStorage) => {
	const open = async () => {
		const engine = await createEngine(go, { nodeStorage });
		const group = () => ({ type: { $type: engine.kinds.Identifier, text: 'int' }, sizes: [{ $type: engine.kinds.Identifier, text: 'n' }] });
		const rendered = (node: object) => String(engine.render(node as never));
		const { coerceToSpecialArgumentList, coerceToSpecialArgumentListGroup } = scopeBuilders(engine, { ...coercers });
		const forward = coerceToSpecialArgumentList as (...args: unknown[]) => object;
		return { engine, group, rendered, forward, coerceToSpecialArgumentListGroup, comma: engine.kinds.Comma };
	};

	it('renders the nested trailing comma, the same as the bag form', async () => {
		const { engine, group, rendered, comma, forward } = await open();
		await using _ = engine;
		expect(rendered(forward({ specialArgumentListGroup: { ...group(), trailingComma: comma } }))).toBe('(int, n,)');
		expect(rendered(forward(group(), { trailingComma: comma }))).toBe('(int, n,)');
		expect(rendered(forward(group()))).toBe('(int, n)');
	});

	it('refuses the same option given in both the bag and the nested config', async () => {
		const { engine, group, comma, forward } = await open();
		await using _ = engine;
		expect(() => forward({ specialArgumentListGroup: { ...group(), trailingComma: comma } }, { trailingComma: comma })).toThrow('given twice');
	});

	it('keeps a nested option when the options bag names it as undefined', async () => {
		const { engine, group, rendered, comma, forward } = await open();
		await using _ = engine;
		expect(rendered(forward({ specialArgumentListGroup: { ...group(), trailingComma: comma } }, { trailingComma: undefined }))).toBe('(int, n,)');
	});

	it.each([
		['a class getter', (comma: unknown) =>
			new (class {
				get trailingComma() {
					return comma;
				}
			})()],
		['an inherited value', (comma: unknown) => Object.create({ trailingComma: comma }) as object]
	] as const)('reads a bag option held as %s', async (_label, makeBag) => {
		const { engine, group, rendered, comma, forward } = await open();
		await using _ = engine;
		expect(rendered(forward(group(), makeBag(comma)))).toBe('(int, n,)');
	});

	it('refuses options beside a built group, passed directly or inside a config, and builds from the config without them', async () => {
		const { engine, group, forward, coerceToSpecialArgumentListGroup } = await open();
		await using _ = engine;
		const built = coerceToSpecialArgumentListGroup(group() as never);
		expect(() => forward(built, {})).toThrow('carries its own options');
		expect(() => forward({ specialArgumentListGroup: built }, {})).toThrow('carries its own options');
		expect(forward({ specialArgumentListGroup: built })).toBeDefined();
	});
});
