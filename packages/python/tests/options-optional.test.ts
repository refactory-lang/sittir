import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

type Build = Record<string, (...args: unknown[]) => { $render(): string }>;

describe.each(['object', 'arena'] as const)('a config with no options builds as it always did, %s storage', (nodeStorage) => {
	const engine = createEngine(python, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	const shapes = (py: Awaited<typeof engine>): Record<string, [() => { $render(): string }, string]> => {
		const build = py.build as unknown as Build;
		const kinds = py.kinds as unknown as Record<string, number>;
		const name = build['identifier']!('x');
		const hex = build['integerHexLong']!('0xffL');
		return {
			'bare text of a kind with options': [() => build['integerHexLong']!('0xffL'), '0xffL'],
			'a plain config of a kind with options': [() => build['integerHexLong']!({ content: 'ff' }), '0xffL'],
			'a tagged config of a kind with options': [() => build['integerHexLong']!({ $type: kinds['IntegerHexLong'], content: 'ff' }), '0xffL'],
			'a tagged text config of a kind with options': [() => build['list']!([{ $type: kinds['IntegerHexLong'], text: '0xffL' }]), '[0xffL]'],
			'a node of a kind with options': [() => build['list']!([hex, '1']), '[0xffL, 1]'],
			'a list shorthand': [() => build['module']!([build['expressionStatement']!(name)]), 'x\n'],
			'a plain config of a list': [() => build['module']!({ statements: [build['expressionStatement']!(name)] }), 'x\n'],
			"a wrapper's hoisted child": [() => build['expressionStatement']!(hex), '0xffL'],
			"a wrapper's tagged text child": [() => build['expressionStatement']!({ $type: kinds['IntegerHexLong'], text: '0xffL' }), '0xffL']
		};
	};

	it.each([
		'bare text of a kind with options',
		'a plain config of a kind with options',
		'a tagged config of a kind with options',
		'a tagged text config of a kind with options',
		'a node of a kind with options',
		'a list shorthand',
		'a plain config of a list',
		"a wrapper's hoisted child",
		"a wrapper's tagged text child"
	])('%s', async (name) => {
		const [build, want] = shapes(await engine)[name]!;
		expect(build().$render()).toBe(want);
	});
});
