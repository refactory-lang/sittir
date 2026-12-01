import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a forwarded child takes its registered option from its nested config, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('renders the nested trailing comma, the same as the bag form', async () => {
		const ts = await engine;
		const nested = ts.build.formalParametersSetAccessorSignature({
			elements: { item: { pattern: ts.kinds.This }, $options: { trailingComma: ts.kinds.Comma } }
		} as never);
		expect(nested.$render()).toBe('(this,)');
		expect(ts.build.formalParametersSetAccessorSignature({ pattern: ts.kinds.This }, { trailingComma: ts.kinds.Comma }).$render()).toBe('(this,)');
	});

	it('refuses the same option given in both the bag and the nested config', async () => {
		const ts = await engine;
		expect(() =>
			ts.build.formalParametersSetAccessorSignature(
				{ elements: { item: { pattern: ts.kinds.This }, $options: { trailingComma: ts.kinds.Comma } } } as never,
				{ trailingComma: ts.kinds.Comma }
			)
		).toThrow('given twice');
	});

	it('a class static block leaves its own terminator alone when the nested body config carries one', async () => {
		const ts = await engine;
		const stmt = () => ts.build.expressionStatement(ts.build.identifier('a'));
		const plain = ts.build.classStaticBlock({ body: { statements: [stmt()] } } as never) as unknown as { terminator(): unknown };
		const nested = ts.build.classStaticBlock({
			body: { statements: [stmt()], $options: { terminator: ts.kinds.AutomaticSemicolon } }
		} as never) as unknown as { terminator(): unknown; body(): { terminator(): unknown } };
		expect(nested.body().terminator()).toBe(ts.kinds.AutomaticSemicolon);
		expect(nested.terminator()).toBe(plain.terminator());
	});

	it('a class static block takes its own terminator from its bag and the body its own from the nested config, independently', async () => {
		const ts = await engine;
		const stmt = () => ts.build.expressionStatement(ts.build.identifier('a'));
		const both = ts.build.classStaticBlock(
			{ body: { statements: [stmt()], $options: { terminator: ts.kinds.AutomaticSemicolon } } } as never,
			{ terminator: ts.kinds.AutomaticSemicolon } as never
		) as unknown as { terminator(): unknown; body(): { terminator(): unknown } };
		const ownOnly = ts.build.classStaticBlock({ body: { statements: [stmt()] } } as never, {
			terminator: ts.kinds.AutomaticSemicolon
		} as never) as unknown as { terminator(): unknown; body(): { terminator(): unknown } };
		expect(both.terminator()).toBe(ts.kinds.AutomaticSemicolon);
		expect(both.body().terminator()).toBe(ts.kinds.AutomaticSemicolon);
		expect(ownOnly.terminator()).toBe(ts.kinds.AutomaticSemicolon);
		expect(ownOnly.body().terminator()).not.toBe(ts.kinds.AutomaticSemicolon);
	});
});
