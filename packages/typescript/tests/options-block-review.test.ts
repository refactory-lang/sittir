import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

type Build = Record<string, (...args: unknown[]) => { $render(): string }>;

describe.each(['object', 'arena'] as const)('a config of a kind whose fields are all options, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage, verifyStructure: 'runtime' });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('refuses a key beside nothing', async () => {
		const ts = await engine;
		expect(() => (ts.build as unknown as Build)['debuggerStatement']!({ bogus: 1 })).toThrow(/undeclared config key 'bogus'/);
	});

	it('refuses an undeclared key in $options', async () => {
		const ts = await engine;
		expect(() => (ts.build as unknown as Build)['debuggerStatement']!({ $options: { bogus: 1 } })).toThrow(/undeclared option 'bogus'/);
	});

	it('admits a declared key in $options', async () => {
		const ts = await engine;
		expect(() => (ts.build as unknown as Build)['debuggerStatement']!({ $options: { terminator: ts.kinds.AutomaticSemicolon } })).not.toThrow();
	});

	it('does not mistake a list item carrying $options for the list config', async () => {
		const ts = await engine;
		expect(() =>
			(ts.build as unknown as Build)['arguments']!([{ $type: ts.kinds.NumberHex, content: 'ff', $options: { radixPrefix: '0X' } }])
		).not.toThrow();
	});
});

describe.each(['object', 'arena'] as const)('a config tagged with its own kind and holding only $options, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('is an empty list config', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		const options = { terminator: ts.kinds.AutomaticSemicolon };
		expect(build['statementBlock']!({ $type: ts.kinds.StatementBlock, $options: options }).$render()).toBe(build['statementBlock']!({ $options: options }).$render());
	});

	it('is an empty wrapper config', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		const options = { terminator: ts.kinds.AutomaticSemicolon };
		expect(build['returnStatement']!({ $type: ts.kinds.ReturnStatement, $options: options }).$render()).toBe(build['returnStatement']!({ $options: options }).$render());
	});

	it('a wrapper without options hands $options to its child', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		const options = { terminator: ts.kinds.AutomaticSemicolon };
		expect(build['finallyClause']!({ $options: options }).$render()).toBe(build['finallyClause']!({ body: { $options: options } }).$render());
	});
});

describe.each(['object', 'arena'] as const)('a $options block on a nested config, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('a wrapper without options hands a shorthand child its $options', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		const options = { terminator: ts.kinds.AutomaticSemicolon };
		const body = { statements: [] };
		expect(build['tryStatement']!({ body, finalizer: { ...body, $options: options } }).$render()).toBe(
			build['tryStatement']!({ body, finalizer: { body: { ...body, $options: options } } }).$render()
		);
	});

	it('a wrapper without options refuses a $options block beside its own slot', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		expect(() => build['tryStatement']!({ body: { statements: [] }, finalizer: { body: { statements: [] }, $options: { terminator: ts.kinds.AutomaticSemicolon } } })).toThrow(/takes no options/);
	});

	it('a leaf that takes no options still refuses a $options block', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		expect(() => build['arguments']!([{ $type: ts.kinds.Identifier, $options: { bogus: 1 } }])).toThrow(/takes no options|undeclared/);
	});

	it('a tagged text config of a kind with options refuses an undeclared $options key', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		expect(() => build['arguments']!([{ $type: ts.kinds.NumberHex, text: '0xff', $options: { bogus: 1 } }])).toThrow(/undeclared option 'bogus'/);
	});

	it('a tagged text config of a kind with options refuses a declared $options key, the text spells it', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		expect(() => build['arguments']!([{ $type: ts.kinds.NumberHex, text: '0xff', $options: { radixPrefix: '0X' } }])).toThrow(/given twice, in the text and in \$options/);
	});

	it('a tagged text config of a kind with options and an empty $options builds', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		expect(build['arguments']!([{ $type: ts.kinds.NumberHex, text: '0xff', $options: {} }]).$render()).toBe('(0xff)');
	});
});
