import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { scopeBuilders } from '@semmetree/common/engine';
import csharp from '../src/index.ts';
import { ir } from '../src/ir.ts';

describe.each(['object', 'arena'] as const)('a csharp builder given more arguments than it takes, in %s storage', (nodeStorage) => {
	let checked: any;
	let strict: any;

	beforeAll(async () => {
		[checked, strict] = await Promise.all([
			createEngine(csharp, { nodeStorage, verifyStructure: 'runtime' }),
			createEngine(csharp, { api: 'strict', nodeStorage, verifyStructure: 'runtime' })
		]);
	});
	afterAll(() => {
		checked[Symbol.dispose]();
		strict[Symbol.dispose]();
	});

	it('is named by the kind and the route its caller took', () => {
		for (const engine of [checked, strict]) {
			expect(() => engine.build.globalStatement.return(undefined, 'x')).toThrow(/^global_statement\.return: takes 1 argument, not 2$/);
			expect(() => engine.build.returnStatement(undefined, 'x')).toThrow(/^return_statement: takes 1 argument, not 2$/);
			expect(() => engine.build.integerLiteral('5', 'x')).toThrow(/^integer_literal: takes 1 argument, not 2$/);
			expect(() => engine.build.integerLiteral.decimal('5', 'x')).toThrow(/^integer_literal\.decimal: takes 1 argument, not 2$/);
			expect(() => engine.build.realLiteral.point('1.2', {}, 'x')).toThrow(/^real_literal\.point: takes 2 arguments, not 3$/);
			expect(() => engine.build.memberAccessExpression.base.dot(undefined, undefined, undefined, undefined, 'x')).toThrow(/^member_access_expression\.base\.dot: takes /);
		}
	});

	it('keeps its family when the family alone is scoped', () => {
		const family = scopeBuilders(checked, ir.attributeList) as any;
		expect(() => family.targeted(undefined, undefined, 'x')).toThrow(/^attribute_list\.targeted: takes /);
	});

	it('is named by its own path when another path holds the same builder', () => {
		for (const engine of [checked, strict]) {
			const takes = (build: () => unknown): string => {
				try {
					build();
				} catch (error) {
					return (error as Error).message;
				}
				return 'accepted';
			};
			const extra = Array.from({ length: 6 }, () => undefined).concat('x' as never);
			expect(takes(() => engine.build.listAttribute(...extra))).toMatch(/^list_attribute: takes /);
			expect(takes(() => engine.build.attributeList.targeted(...extra))).toMatch(/^attribute_list\.targeted: takes /);
			expect(takes(() => engine.build.listAttribute(...extra))).toMatch(/^list_attribute: takes /);
		}
	});

	it('gives a path the same builder each time it is read, and its own where another path holds the same one', () => {
		for (const engine of [checked, strict]) {
			expect(engine.build.attributeList.targeted).toBe(engine.build.attributeList.targeted);
			expect(engine.build.listAttribute).toBe(engine.build.listAttribute);
			expect(engine.build.attributeList.targeted).not.toBe(engine.build.listAttribute);
		}
	});
});
