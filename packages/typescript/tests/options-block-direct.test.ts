import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

type Build = Record<string, (...args: unknown[]) => { $render(): string }>;

describe.each(['object', 'arena'] as const)('a direct loose factory reads $options, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('takes the options of the block alone', async () => {
		const ts = await engine;
		const built = (ts.build as unknown as Build)['numberHex']!({ content: 'ff', $options: { radixPrefix: '0X' } });
		expect(built.$render()).toBe('0Xff');
	});

	it('takes the options of the parameter alone', async () => {
		const ts = await engine;
		const built = (ts.build as unknown as Build)['numberHex']!({ content: 'ff' }, { radixPrefix: '0X' });
		expect(built.$render()).toBe('0Xff');
	});

	it('refuses a key given in both the parameter and the block: a key given twice throws', async () => {
		const ts = await engine;
		expect(() =>
			(ts.build as unknown as Build)['numberHex']!({ content: 'ff', $options: { radixPrefix: '0X' } }, { radixPrefix: '0x' })
		).toThrow(/radixPrefix given twice/);
	});

	it('gives a class static block the terminator of its block', async () => {
		const ts = await engine;
		const block = (ts.build as unknown as Build)['classStaticBlock']!({
			body: ts.build.statementBlock(),
			$options: { terminator: ts.kinds.AutomaticSemicolon }
		}) as unknown as { terminator(): unknown };
		expect(block.terminator()).toBe(ts.kinds.AutomaticSemicolon);
	});
});

describe.each(['object', 'arena'] as const)('a direct loose factory leaves the $options of a tagged child to the child, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('gives the terminator of the child block to the child, not to the parent', async () => {
		const ts = await engine;
		const statement = ts.build.expressionStatement(ts.build.identifier('a'));
		const build = ts.build as unknown as Build;
		const child = { $type: ts.kinds.StatementBlock, statements: [statement], $options: { terminator: ts.kinds.AutomaticSemicolon } };
		const block = build['classStaticBlock']!({ body: child }) as unknown as { terminator(): unknown; body(): { terminator(): unknown } };
		expect(block.body().terminator()).toBe(ts.kinds.AutomaticSemicolon);
		expect(block.terminator()).not.toBe(ts.kinds.AutomaticSemicolon);
	});

	it('takes the parent terminator from its parameter while the child keeps its own', async () => {
		const ts = await engine;
		const statement = ts.build.expressionStatement(ts.build.identifier('a'));
		const child = { $type: ts.kinds.StatementBlock, statements: [statement], $options: { terminator: ts.kinds.AutomaticSemicolon } };
		expect(() => (ts.build as unknown as Build)['classStaticBlock']!({ body: child }, { terminator: ts.kinds.AutomaticSemicolon })).not.toThrow();
	});

	it('takes a shorthand tagged child config as the whole input', async () => {
		const ts = await engine;
		const statement = ts.build.expressionStatement(ts.build.identifier('a'));
		const child = { $type: ts.kinds.StatementBlock, statements: [statement], $options: { terminator: ts.kinds.AutomaticSemicolon } };
		const block = (ts.build as unknown as Build)['classStaticBlock']!(child, { terminator: ts.kinds.AutomaticSemicolon }) as unknown as { body(): { terminator(): unknown } };
		expect(block.body().terminator()).toBe(ts.kinds.AutomaticSemicolon);
	});
});

describe.each(['object', 'arena'] as const)('a list with a leading options argument also honors a keyed config $options, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});
	const declarator = (ts: Awaited<typeof engine>) =>
		(ts.build as unknown as Build)['variableDeclaratorPlain']!({ name: ts.build.identifier('x'), value: ts.build.number('1') });

	it('takes the options from the keyed config block when the leading options argument is empty', async () => {
		const ts = await engine;
		const build = ts.build.variableDeclaration as unknown as (...args: unknown[]) => { $render(): string };
		expect(build({}, { declarators: [declarator(ts)], $options: { terminator: ts.kinds.AutomaticSemicolon } }).$render()).toBe('var x = 1\n');
	});

	it('refuses a key given in the leading options and in the keyed config block', async () => {
		const ts = await engine;
		const build = ts.build.variableDeclaration as unknown as (...args: unknown[]) => unknown;
		const item = declarator(ts);
		expect(() =>
			build({ terminator: ts.kinds.AutomaticSemicolon }, { declarators: [item], $options: { terminator: ts.kinds.AutomaticSemicolon } })
		).toThrow(/terminator given twice/);
	});
});

describe.each(['object', 'arena'] as const)('a config holding only $options is an empty config, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it.each(['returnStatement', 'breakStatement', 'continueStatement'])('%s takes the terminator of a block that is its whole config', async (name) => {
		const ts = await engine;
		const build = (ts.build as unknown as Build)[name]!;
		const built = build({ $options: { terminator: ts.kinds.AutomaticSemicolon } });
		const strict = build({}, { terminator: ts.kinds.AutomaticSemicolon });
		expect(built.$render()).toBe(strict.$render());
	});
});

describe.each(['object', 'arena'] as const)('a frozen options parameter merges with $options, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('takes an undefined key of a frozen parameter as absent', async () => {
		const ts = await engine;
		const build = ts.build.numberHex as unknown as (...args: unknown[]) => { $render(): string };
		expect(build({ content: 'ff', $options: { radixPrefix: '0X' } }, Object.freeze({ radixPrefix: undefined })).$render()).toBe('0Xff');
	});
});

describe.each(['object', 'arena'] as const)('a list config holding only $options is an empty list, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('takes the terminator of a statement block whose whole config is its block', async () => {
		const ts = await engine;
		const built = ts.build.statementBlock({ $options: { terminator: ts.kinds.AutomaticSemicolon } } as never);
		expect(built.$render()).toBe(ts.build.statementBlock({ terminator: ts.kinds.AutomaticSemicolon } as never).$render());
		expect((built as unknown as { terminator(): unknown }).terminator()).toBe(ts.kinds.AutomaticSemicolon);
	});

	it('still reads a config with its list key beside the block', async () => {
		const ts = await engine;
		const built = ts.build.statementBlock({ statements: [], $options: { terminator: ts.kinds.AutomaticSemicolon } } as never);
		expect((built as unknown as { terminator(): unknown }).terminator()).toBe(ts.kinds.AutomaticSemicolon);
	});
});
