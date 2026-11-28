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
			elements: { item: { pattern: ts.kinds.This }, trailingComma: ts.kinds.Comma }
		} as never);
		expect(nested.$render()).toBe('(this,)');
		expect(ts.build.formalParametersSetAccessorSignature({ pattern: ts.kinds.This }, { trailingComma: ts.kinds.Comma }).$render()).toBe('(this,)');
	});

	it('refuses the same option given in both the bag and the nested config', async () => {
		const ts = await engine;
		expect(() =>
			ts.build.formalParametersSetAccessorSignature(
				{ elements: { item: { pattern: ts.kinds.This }, trailingComma: ts.kinds.Comma } } as never,
				{ trailingComma: ts.kinds.Comma }
			)
		).toThrow('given twice');
	});

	it('a class static block takes its terminator from the nested body config, the same as the bag form', async () => {
		const ts = await engine;
		const stmt = () => ts.build.expressionStatement(ts.build.identifier('a'));
		const nested = ts.build.classStaticBlock({
			body: { statements: [stmt()], terminator: ts.kinds.AutomaticSemicolon }
		} as never) as unknown as { terminator(): unknown; $render(): string };
		expect(nested.terminator()).toBe(ts.kinds.AutomaticSemicolon);
		const bag = ts.build.classStaticBlock(ts.build.statementBlock({ statements: [stmt()] }), {
			terminator: ts.kinds.AutomaticSemicolon
		} as never);
		expect(nested.$render()).toBe(bag.$render());
	});

	it('refuses a class static block terminator given in both the bag and the nested body config', async () => {
		const ts = await engine;
		const stmt = () => ts.build.expressionStatement(ts.build.identifier('a'));
		expect(() =>
			ts.build.classStaticBlock(
				{ body: { statements: [stmt()], terminator: ts.kinds.AutomaticSemicolon } } as never,
				{ terminator: ts.kinds.AutomaticSemicolon } as never
			)
		).toThrow('given twice');
	});
});
