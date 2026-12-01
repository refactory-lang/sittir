import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

type Build = Record<string, (...args: unknown[]) => { $render(): string }>;

describe.each(['object', 'arena'] as const)('runtime structure check refuses unknown keys, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage, verifyStructure: 'runtime' });
	afterAll(async () => {
		(await engine).dispose();
	});
	const statement = (ts: Awaited<typeof engine>) => ts.build.expressionStatement(ts.build.identifier('a'));

	it('refuses an unknown key of a config-first kind', async () => {
		const ts = await engine;
		expect(() => (ts.build as unknown as Build)['tryStatement']!({ body: ts.build.statementBlock(), bogus: 1 })).toThrow(
			"try_statement: undeclared config key 'bogus'"
		);
	});

	it('refuses an unknown key of a nested config-first child', async () => {
		const ts = await engine;
		expect(() =>
			(ts.build as unknown as Build)['tryStatement']!({ body: ts.build.statementBlock(), handlers: { body: ts.build.statementBlock(), bogus: 1 } })
		).toThrow("catch_clause: undeclared config key 'bogus'");
	});

	it('refuses an unknown key of a nested spread child config', async () => {
		const ts = await engine;
		expect(() =>
			(ts.build as unknown as Build)['tryStatement']!({
				body: ts.build.statementBlock(),
				finalizer: { body: { statements: [statement(ts)], bogus: 1 } }
			})
		).toThrow("statement_block: undeclared config key 'bogus'");
		expect(() =>
			(ts.build as unknown as Build)['classStaticBlock']!({ body: { statements: [statement(ts)], bogus: 1 } })
		).toThrow("statement_block: undeclared config key 'bogus'");
	});

	it('refuses an unknown key beside a nested spread child config option', async () => {
		const ts = await engine;
		expect(() =>
			(ts.build as unknown as Build)['classStaticBlock']!({
				body: { statements: [statement(ts)], $options: { terminator: ts.kinds.AutomaticSemicolon }, bogus: 1 }
			})
		).toThrow("statement_block: undeclared config key 'bogus'");
	});

	it('refuses an unknown key in an options bag', async () => {
		const ts = await engine;
		expect(() =>
			(ts.build as unknown as Build)['statementBlock']!({ terminator: ts.kinds.AutomaticSemicolon, bogus: 1 }, [statement(ts)])
		).toThrow("statement_block: undeclared option 'bogus'");
	});

	it('keeps a refined builder to its own declared keys', async () => {
		const ts = await engine;
		const declarator = (ts.build as unknown as Record<string, Record<string, (...args: unknown[]) => unknown>>)['variableDeclarator']!['plain']!({ name: ts.build.identifier('a') });
		const plain = (ts.build as unknown as Record<string, Record<string, (...args: unknown[]) => unknown>>)['usingDeclaration']!['plain']!;
		expect(() => plain({ variableDeclarators: [declarator], automaticSemicolon: ts.kinds.AutomaticSemicolon })).toThrow(
			"undeclared config key 'automaticSemicolon'"
		);
	});

	it('refuses an unknown key of a tagged keyed config', async () => {
		const ts = await engine;
		expect(() =>
			(ts.build as unknown as Build)['statementBlock']!({ $type: ts.kinds.StatementBlock, statements: [statement(ts)], bogus: 1 })
		).toThrow("statement_block: undeclared config key 'bogus'");
	});

	it('refuses an unknown key beside a wrapper config body, naming the wrapper', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		expect(() => build['tryStatement']!({ body: ts.build.statementBlock(), finalizer: { body: ts.build.statementBlock(), bogus: 1 } })).toThrow(
			"finally_clause: undeclared config key 'bogus'"
		);
	});

	it('refuses a direct-shape kind unknown key, naming the kind', async () => {
		const ts = await engine;
		expect(() => (ts.build as unknown as Build)['classStaticBlock']!({ body: ts.build.statementBlock(), bogus: 1 })).toThrow(
			"class_static_block: undeclared config key 'bogus'"
		);
	});

	it('names the child kind when a wrapper position holds a config that is the child own', async () => {
		const ts = await engine;
		expect(() => (ts.build as unknown as Build)['tryStatement']!({ body: ts.build.statementBlock(), finalizer: { bogus: 1 } })).toThrow(
			/statement_block.*bogus|bogus.*statement_block/
		);
	});

	it('checks each hop of a chain against its own row', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		expect(() =>
			build['tryStatement']!({ body: ts.build.statementBlock(), finalizer: { body: { statements: [statement(ts)], bogus: 1 } } })
		).toThrow("statement_block: undeclared config key 'bogus'");
		expect(() =>
			build['tryStatement']!({ body: ts.build.statementBlock(), finalizer: { body: { statements: [statement(ts)] }, bogus: 1 } })
		).toThrow("finally_clause: undeclared config key 'bogus'");
	});

	it('builds a keyed wrapper config like the bare form, leaving membership to the coercion', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		const type = ts.build.identifier('T');
		expect(build['typeArguments']!({ types: [type] }).$render()).toBe(build['typeArguments']!(type).$render());
	});

	it('admits a valid options bag, a keyed config and its options together', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		expect(build['statementBlock']!({ terminator: ts.kinds.AutomaticSemicolon }, [statement(ts)]).$render()).toBe('{\n  a;\n}\n');
		expect(
			build['classStaticBlock']!({ body: { statements: [statement(ts)], $options: { terminator: ts.kinds.AutomaticSemicolon } } }).$render()
		).toContain('a;');
	});

	it('names the unknown key when a lone bag fails to resolve', async () => {
		const ts = await engine;
		expect(() => (ts.build as unknown as Build)['statementBlock']!({ bogus: 1 }, [statement(ts)])).toThrow(/bogus.*neither slots nor options|neither slots nor options.*bogus/);
	});

	it('reads a lone object whose keys are not all options as a loose child, and names its stray key', async () => {
		const ts = await engine;
		expect(() => (ts.build as unknown as Build)['statementBlock']!({ terminatr: ts.kinds.AutomaticSemicolon })).toThrow(
			/neither slots nor options of these kinds: terminatr/
		);
	});
});

describe.each(['object', 'arena'] as const)('the default mode leaves key checking to the types, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('builds with an unknown key and ignores it', async () => {
		const ts = await engine;
		const stmt = ts.build.expressionStatement(ts.build.identifier('a'));
		const built = (ts.build as unknown as Build)['tryStatement']!({ body: ts.build.statementBlock(), bogus: 1 });
		expect(built.$render()).toBe('try {}');
		const nested = (ts.build as unknown as Build)['classStaticBlock']!({ body: { statements: [stmt], bogus: 1 } });
		expect(nested.$render()).toContain('a;');
	});

	it('names the unknown key when a lone bag fails to resolve', async () => {
		const ts = await engine;
		const stmt = ts.build.expressionStatement(ts.build.identifier('a'));
		expect(() => (ts.build as unknown as Build)['statementBlock']!({ bogus: 1 }, [stmt])).toThrow(/neither slots nor options of these kinds: bogus/);
	});
});

describe.each([undefined, 'runtime'] as const)('a keyed config passed directly honours its option keys, %s mode', (verifyStructure) => {
	describe.each(['object', 'arena'] as const)('%s storage', (nodeStorage) => {
		const engine = createEngine(typescript, { nodeStorage, ...(verifyStructure === undefined ? {} : { verifyStructure }) });
		afterAll(async () => {
			(await engine).dispose();
		});

		it('renders the option as the separate bag does', async () => {
			const ts = await engine;
			const build = ts.build as unknown as Build;
			const declarator = (ts.build as unknown as Record<string, Record<string, (...args: unknown[]) => unknown>>)['variableDeclarator']!['plain']!({
				name: ts.build.identifier('x')
			});
			const keyed = build['variableDeclaration']!({ declarators: [declarator], $options: { terminator: ts.kinds.AutomaticSemicolon } });
			const bag = build['variableDeclaration']!({ terminator: ts.kinds.AutomaticSemicolon }, [declarator]);
			expect(keyed.$render()).toBe(bag.$render());
			expect(keyed.$render()).not.toBe(build['variableDeclaration']!({ declarators: [declarator] }).$render());
		});
	});
});
