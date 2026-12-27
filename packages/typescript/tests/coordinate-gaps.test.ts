// A list whose items each stand where one of its own did keeps the source's
// bytes between them. One with more items, fewer or in another order gives
// each gap its canonical spelling: the seat of the kind before it, or the
// render option.
import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@sittir/common';

const ts = await createEngine(typescript);
const tsStrict = await createEngine(typescript, { api: 'strict' });

describe('gaps between coordinates', () => {
	it('keeps the blank lines that set a parsed block\'s statements apart and seats a statement appended after them', () => {
		const source = 'function f() {\n  a();\n\n  b();\n\n  c();\n}\n';
		const fn = tsStrict.parse(source).statements()[0]!;
		if (!ts.is.functionDeclaration(fn)) throw new Error('expected a function declaration');
		const body = fn.body();
		const rebuilt = body.$with.statements(
			...body.statements(),
			tsStrict.build.expressionStatement(
				tsStrict.build.callExpression.call({ callee: tsStrict.build.identifier('d'), arguments: tsStrict.build.arguments() }),
				{ terminator: ts.kinds.Semi }
			)
		);
		expect(rebuilt.$render()).toBe('{\n  a();\n\n  b();\n\n  c();\n  d();\n}\n');
		expect(ts.render(rebuilt).toString()).toBe(rebuilt.$render());
	});

	it('keeps the source\'s gaps around a replaced argument, and spells those of a list with an item less in the options\' class', () => {
		const statement = ts.parse('f(a,b,c);\n').statements()[0]!;
		if (!ts.is.expressionStatement(statement)) throw new Error('expected an expression statement');
		const call = statement.expression();
		if (!ts.is.callExpression(call)) throw new Error('expected a call expression');
		const args = call.$query().$descendants.ofType(ts.kinds.Arguments).at(0);
		if (args === undefined || !ts.is.arguments(args)) throw new Error('expected arguments');
		const [a, b, c] = args.elements();
		const rebuilt = args.$with.elements(a!, ts.build.identifier('x'), c!);
		expect(rebuilt.$render()).toBe('(a,x,c)');
		expect(ts.render(rebuilt).toString()).toBe('(a,x,c)');
		expect(args.$with.elements(a!, b!, c!).$render()).toBe('(a,b,c)');
		expect(args.$with.elements(a!, c!).$render()).toBe('(a, c)');
	});

	it('keeps the source\'s gaps around an edited argument', () => {
		const statement = ts.parse('f(a.x,b.x,c.x);\n').statements()[0]!;
		if (!ts.is.expressionStatement(statement)) throw new Error('expected an expression statement');
		const call = statement.expression();
		if (!ts.is.callExpression(call)) throw new Error('expected a call expression');
		const args = call.$query().$descendants.ofType(ts.kinds.Arguments).at(0);
		if (args === undefined || !ts.is.arguments(args)) throw new Error('expected arguments');
		const [a, b, c] = args.elements();
		if (b == null || typeof b === 'number' || !ts.is.memberExpression(b)) throw new Error('expected a member expression');
		const edited = b.$with.object(ts.build.identifier('y'));
		expect(args.$with.elements(a!, edited, c!).$render()).toBe('(a.x,y.x,c.x)');
	});
});
