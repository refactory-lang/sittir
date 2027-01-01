import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

type Build = Record<string, (...args: unknown[]) => { $render(): string }>;

describe.each(['object', 'arena'] as const)('a config with no options builds as it always did, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	const shapes = (ts: Awaited<typeof engine>): Record<string, [() => { $render(): string }, string]> => {
		const build = ts.build as unknown as Build;
		const kinds = ts.kinds as unknown as Record<string, number>;
		const statement = build['debuggerStatement']!({});
		const block = '{\n  debugger;\n}';
		const finallyBlock = 'finally {\n  debugger;\n}';
		const both = 'try {\n  debugger;\n} finally {\n  debugger;\n}';
		return {
			'a list shorthand': [() => build['statementBlock']!([statement]), block],
			'a plain config': [() => build['statementBlock']!({ statements: [statement] }), block],
			'a tagged config': [() => build['statementBlock']!({ $type: kinds['StatementBlock'], statements: [statement] }), block],
			"a wrapper's hoisted child config": [() => build['finallyClause']!({ statements: [statement] }), finallyBlock],
			"a wrapper's hoisted child array": [() => build['finallyClause']!([statement]), finallyBlock],
			'a shorthand child config': [() => build['tryStatement']!({ body: { statements: [statement] }, finalizer: { statements: [statement] } }), both],
			'a shorthand child array': [() => build['tryStatement']!({ body: [statement], finalizer: [statement] }), both],
			'bare text': [() => build['arguments']!(['0xff']), '(0xff)'],
			'a tagged text config': [() => build['arguments']!([{ $type: kinds['NumberHex'], text: '0xff' }]), '(0xff)'],
			'a tagged slot config': [() => build['arguments']!([{ $type: kinds['NumberHex'], content: 'ff' }]), '(0xff)'],
			'a node': [() => build['arguments']!([build['identifier']!('a')]), '(a)'],
			'a plain config of a kind with options': [() => build['numberHex']!({ content: 'ff' }), '0xff']
		};
	};

	it.each([
		'a list shorthand',
		'a plain config',
		'a tagged config',
		"a wrapper's hoisted child config",
		"a wrapper's hoisted child array",
		'a shorthand child config',
		'a shorthand child array',
		'bare text',
		'a tagged text config',
		'a tagged slot config',
		'a node',
		'a plain config of a kind with options'
	])('%s', async (name) => {
		const [build, want] = shapes(await engine)[name]!;
		expect(build().$render()).toBe(want);
	});
});
