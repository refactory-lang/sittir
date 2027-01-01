import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

type Build = Record<string, (...args: unknown[]) => { $render(): string }>;

describe.each(['object', 'arena'] as const)('a config with no options builds as it always did, %s storage', (nodeStorage) => {
	const engine = createEngine(rust, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	const shapes = (rs: Awaited<typeof engine>): Record<string, [() => { $render(): string }, string]> => {
		const build = rs.build as unknown as Build;
		const kinds = rs.kinds as unknown as Record<string, number>;
		const name = build['identifier']!('x');
		const arm = { pattern: name, body: name };
		const node = build['lastMatchArm']!(arm);
		const matched = 'match x {\n    x => x\n}';
		return {
			'a plain config of a kind with options': [() => build['lastMatchArm']!(arm), 'x => x'],
			'a tagged config of a kind with options': [() => build['lastMatchArm']!({ $type: kinds['LastMatchArm'], ...arm }), 'x => x'],
			'a node of a kind with options': [() => build['matchBlock']!([node]), '{\n    x => x\n}'],
			'a list shorthand': [() => build['matchExpression']!({ subject: name, body: [node] }), matched],
			"a wrapper's hoisted child config": [() => build['matchExpression']!({ subject: name, body: { arms: [node] } }), matched],
			'a plain config of a list': [() => build['block']!({ statements: [build['expressionStatement']!(name)] }), '{\n    x;\n}'],
			'a tagged config of a list': [() => build['block']!({ $type: kinds['Block'], statements: [build['expressionStatement']!(name)] }), '{\n    x;\n}']
		};
	};

	it.each([
		'a plain config of a kind with options',
		'a tagged config of a kind with options',
		'a node of a kind with options',
		'a list shorthand',
		"a wrapper's hoisted child config",
		'a plain config of a list',
		'a tagged config of a list'
	])('%s', async (name) => {
		const [build, want] = shapes(await engine)[name]!;
		expect(build().$render()).toBe(want);
	});
});
