import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

type Build = Record<string, (...args: unknown[]) => { $render(): string }>;

describe.each(['object', 'arena'] as const)('a config carries its options in $options, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('builds the same try statement as the strict builder given the options as its parameter', async () => {
		const ts = await engine;
		const statement = ts.build.expressionStatement(ts.build.identifier('a'));
		const strict = ts.build.tryStatement({
			body: ts.build.statementBlock(),
			finalizer: { body: ts.build.statementBlock({ terminator: ts.kinds.AutomaticSemicolon }, statement) }
		} as never) as unknown as { $render(): string; finalizer(): { terminator(): unknown } };
		const loose = ts.build.tryStatement({
			body: ts.build.statementBlock(),
			finalizer: { body: { statements: [statement], $options: { terminator: ts.kinds.AutomaticSemicolon } } }
		} as never) as unknown as { $render(): string; finalizer(): { terminator(): unknown } };
		expect(loose.finalizer().terminator()).toBe(ts.kinds.AutomaticSemicolon);
		expect(loose.$render()).toBe(strict.$render());
	});

	it('gives a tagged config its options', async () => {
		const ts = await engine;
		const ambient = ts.build.ambientDeclaration({
			content: {
				$type: ts.kinds.AmbientDeclarationModule,
				name: ts.kinds.PropertyIdentifier,
				type: ts.kinds.Type,
				$options: { terminator: ts.kinds.AutomaticSemicolon }
			}
		} as never) as unknown as { content(): { terminator(): unknown } };
		expect(ambient.content().terminator()).toBe(ts.kinds.AutomaticSemicolon);
	});

	it('gives a list its options through its keyed config', async () => {
		const ts = await engine;
		const config = { name: ts.kinds.PropertyIdentifier, body: ts.build.statementBlock(), parameters: { elements: { item: { pattern: ts.kinds.This }, $options: { trailingComma: ts.kinds.Comma } } } };
		const built = (ts.build as unknown as Build)['methodDefinitionSetter']!(config);
		expect(built.$render()).toContain('(this,)');
	});

	it('takes the options of a call and of $options when their keys are disjoint', async () => {
		const ts = await engine;
		const nested = { elements: { item: { pattern: ts.kinds.This }, $options: {} } } as never;
		expect(ts.build.formalParametersSetAccessorSignature(nested, { trailingComma: ts.kinds.Comma } as never).$render()).toBe('(this,)');
	});

	it('refuses a key given both in the options of a call and in $options', async () => {
		const ts = await engine;
		const nested = { elements: { item: { pattern: ts.kinds.This }, $options: { trailingComma: ts.kinds.Comma } } } as never;
		expect(() => ts.build.formalParametersSetAccessorSignature(nested, { trailingComma: ts.kinds.Comma } as never)).toThrow(/trailingComma given twice/);
	});
});

describe.each(['object', 'arena'] as const)('the runtime structure check names a stray option key, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage, verifyStructure: 'runtime' });
	afterAll(async () => {
		(await engine).dispose();
	});
	const statement = (ts: Awaited<typeof engine>) => ts.build.expressionStatement(ts.build.identifier('a'));

	it('refuses an option key beside the slots of a nested config', async () => {
		const ts = await engine;
		expect(() =>
			(ts.build as unknown as Build)['classStaticBlock']!({ body: { statements: [statement(ts)], terminator: ts.kinds.AutomaticSemicolon } })
		).toThrow("statement_block: option 'terminator' given beside the slots; put it in $options");
	});

	it('refuses an undeclared key inside $options', async () => {
		const ts = await engine;
		expect(() =>
			(ts.build as unknown as Build)['classStaticBlock']!({ body: { statements: [statement(ts)], $options: { bogus: 1 } } })
		).toThrow("statement_block: undeclared option 'bogus'");
	});

	it('admits $options with a declared key', async () => {
		const ts = await engine;
		expect(() =>
			(ts.build as unknown as Build)['classStaticBlock']!({ body: { statements: [statement(ts)], $options: { terminator: ts.kinds.AutomaticSemicolon } } })
		).not.toThrow();
	});
});

describe.each(['object', 'arena'] as const)('a nested config refuses an option beside its slots, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('refuses a terminator beside the slots of a try statement finalizer', async () => {
		const ts = await engine;
		const statement = ts.build.expressionStatement(ts.build.identifier('a'));
		expect(() =>
			ts.build.tryStatement({
				body: ts.build.statementBlock(),
				finalizer: { body: { statements: [statement], terminator: ts.kinds.AutomaticSemicolon } }
			} as never)
		).toThrow("statement_block: option 'terminator' given beside the slots; put it in $options");
	});

	it('refuses an option beside the slots of a tagged config', async () => {
		const ts = await engine;
		expect(() =>
			ts.build.ambientDeclaration({
				content: {
					$type: ts.kinds.AmbientDeclarationModule,
					name: ts.kinds.PropertyIdentifier,
					type: ts.kinds.Type,
					terminator: ts.kinds.AutomaticSemicolon
				}
			} as never)
		).toThrow(/given beside the slots; put it in \$options/);
	});

	it('refuses an undeclared key in a nested $options by name', async () => {
		const ts = await engine;
		const statement = ts.build.expressionStatement(ts.build.identifier('a'));
		expect(() =>
			(ts.build as unknown as Build)['classStaticBlock']!({ body: { statements: [statement], $options: { bogus: 1 } } })
		).toThrow("statement_block: undeclared option 'bogus'");
	});
});
