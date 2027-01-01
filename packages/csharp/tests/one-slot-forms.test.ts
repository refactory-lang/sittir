import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import csharp from '../src/index.ts';

type Builder = ((...args: unknown[]) => object) & Record<string, (...args: unknown[]) => object>;

const engines = await Promise.all(
	(['object', 'arena'] as const).flatMap((nodeStorage) =>
		(['compileTimeOnly', 'runtime'] as const).map(async (verifyStructure) => ({
			nodeStorage,
			verifyStructure,
			loose: await sharedEngine(() => createEngine(csharp, { nodeStorage, verifyStructure })),
			strict: await sharedEngine(() => createEngine(csharp, { nodeStorage, verifyStructure, api: 'strict' }))
		}))
	)
);

const bangOf = (build: Record<string, Builder>): ((...args: unknown[]) => object) => (build.prefixUnaryExpression!.operator as unknown as Builder).bang!;

const text = (node: object): string => String(node).replace(/\s+/g, ' ').trim();

describe.each(engines)('a form that leaves one slot takes its value ($nodeStorage storage, $verifyStructure)', ({ loose, strict, verifyStructure }) => {
	const { build, kinds } = loose;
	const untyped = build as unknown as Record<string, Builder>;

	it('takes the operand of an operator form', () => {
		expect(text(build.prefixUnaryExpression.operator.bang('x'))).toBe('!x');
		expect(text(build.prefixUnaryExpression.operator.bang(build.identifier('x')))).toBe('!x');
		expect(text(build.postfixUnaryExpression.update.plusPlus('x'))).toBe('x++');
		expect(text(build.checkedExpression.checked('x'))).toBe('checked(x)');
		expect(text(strict.build.prefixUnaryExpression.operator.bang(strict.build.identifier('x')))).toBe('!x');
	});

	it('takes the operand of a declared form, as text too', () => {
		expect(text(build.ordering.ascending('x'))).toBe('x ascending');
		expect(text(build.ordering.descending(build.identifier('x')))).toBe('x descending');
		expect(text(strict.build.ordering.descending(strict.build.identifier('x')))).toBe('x descending');
	});

	it('still takes the config where the builders take loose input, as a kind with one slot does', () => {
		expect(text(build.prefixUnaryExpression.operator.bang({ argument: 'x' }))).toBe('!x');
		expect(text(build.ordering.ascending({ expression: 'x' }))).toBe('x ascending');
		expect(text(build.awaitExpression({ expression: 'x' }))).toBe('await x');
	});

	it('reads a tagged config as the value, of the form\'s own kind too', () => {
		expect(text(build.prefixUnaryExpression.operator.bang({ $type: kinds.PrefixUnaryExpressionOperator, operator: '-', argument: 'x' }))).toBe('!-x');
		expect(text(build.ordering.ascending({ $type: kinds.AwaitExpression, expression: 'x' }))).toBe('await x ascending');
	});

	it('leaves out an optional slot', () => {
		expect(text(build.block(build.gotoStatement.default))).toBe('{ goto default; }');
		expect(text(build.gotoStatement.case('x'))).toBe('goto case x;');
	});

	it('takes the items of a list slot, one array of them, or none', () => {
		const statement = kinds.BreakStatement;
		const plain = text(build.switchSection.default(statement, statement));
		expect(plain).toBe('default: break; break;');
		expect(text(build.switchSection.default([statement, statement]))).toBe(plain);
		expect(text(build.switchSection.default({ statements: [statement, statement] }))).toBe(plain);
		expect(text(build.switchSection.default())).toBe('default:');
	});

	it('takes what a kind with one slot takes when that slot holds one kind', () => {
		const statement = kinds.BreakStatement;
		const inputs: Record<string, () => readonly unknown[]> = {
			nothing: () => [],
			block: () => [build.block(statement)],
			items: () => [statement, statement],
			'one item': () => [statement],
			array: () => [[statement, statement]],
			config: () => [{ block: [statement] }],
			'block config': () => [{ statements: [statement] }],
			'tagged block config': () => [{ $type: kinds.Block, statements: [statement] }]
		};
		for (const [name, args] of Object.entries(inputs)) {
			const like = text(untyped.unsafeStatement!(...args()));
			expect(text(untyped.checkedStatement!.checked!(...args())), name).toBe(like.replace('unsafe', 'checked'));
			expect(text(untyped.checkedStatement!.unchecked!(...args())), name).toBe(like.replace('unsafe', 'unchecked'));
		}
		const node = strict.build.block(statement);
		expect(text(strict.build.checkedStatement.checked(node))).toBe('checked { break; }');
		expect(text(strict.build.checkedStatement.checked(statement, statement))).toBe('checked { break; break; }');
		expect(text(strict.build.checkedStatement.checked())).toBe('checked {}');
	});

	it('takes the arguments of a constructor initializer', () => {
		const [a, b] = [build.identifier('a'), build.identifier('b')];
		expect(text(build.constructorInitializer.base(a, b))).toBe(': base(a, b)');
		expect(text(build.constructorInitializer.this())).toBe(': this()');
	});

	it('takes the value through a parent that seats the form', () => {
		expect(text(build.constantPattern(build.prefixUnaryExpression.operator.dash('1')))).toBe('-1');
		expect(text(build.globalStatement.checked.checked(kinds.BreakStatement))).toBe('checked { break; }');
	});

	it('writes the form again through a setter', () => {
		expect(text(build.ordering.ascending('x').$with.expression(build.identifier('y')))).toBe('y ascending');
		expect(text(build.prefixUnaryExpression.operator.bang('x').$with.argument(build.identifier('y')))).toBe('!y');
	});

	it.runIf(verifyStructure === 'runtime')('refuses on a strict engine the config its types refuse, as a kind with one slot does', () => {
		const made = strict.build as unknown as Record<string, Builder>;
		const block = strict.build.block();
		const refusal = 'a strict factory takes a built node, not a object';
		expect(() => made.awaitExpression!({ expression: strict.build.identifier('x') })).toThrow(refusal);
		expect(() => bangOf(made)({ argument: strict.build.identifier('x') })).toThrow(refusal);
		expect(() => made.unsafeStatement!({ block })).toThrow(refusal);
		expect(() => made.checkedStatement!.checked!({ block })).toThrow(refusal);
		expect(() => made.switchSection!.default!({ statements: [] })).toThrow(refusal);
	});

	it.runIf(verifyStructure === 'runtime')('refuses a config that gives the slot the form sets', () => {
		expect(() => bangOf(untyped)({ argument: 'x', operator: '-' })).toThrow("prefix_unary_expression_operator: undeclared config key 'operator'");
		expect(() => untyped.memberAccessExpression!.dot!({ expression: 'x', name: 'y', operator: '->' })).toThrow("member_access_expression: undeclared config key 'operator'");
	});
});
