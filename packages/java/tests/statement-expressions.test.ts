import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(java, { nodeStorage })) })));

const spaceless = (text: unknown): string => String(text).replace(/\s+/g, '');
const kindOf = (value: number | { readonly $type: number }): number => (typeof value === 'number' ? value : value.$type);

describe.each(engines)('a switch that runs statements and a switch that gives a value ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;
	const parse = (text: string) => {
		const root = engine.parse(`class C { Object f() { ${text} } }`);
		expect(root.$errors).toHaveLength(0);
		return root.$query().$descendants;
	};

	it('reads as a statement where a statement stands, and as an expression where a value does', () => {
		const statement = parse('switch (a) { case 1 -> g(); default -> { } }');
		expect([...statement.ofType(kinds.SwitchStatement)].map((held) => held.body().map(kindOf))).toEqual([[kinds.SwitchStatementRule, kinds.SwitchStatementRule]]);
		expect([...statement.ofType(kinds.SwitchExpression)]).toHaveLength(0);
		const value = parse('return switch (a) { case 1 -> 2; default -> 3; };');
		expect([...value.ofType(kinds.SwitchExpression)].map((held) => held.body().map(kindOf))).toEqual([[kinds.SwitchExpressionRule, kinds.SwitchExpressionRule]]);
		expect([...value.ofType(kinds.SwitchStatement)]).toHaveLength(0);
	});

	it('holds a value itself in the arm of a switch that gives one', () => {
		const arms = [...parse('return switch (a) { case 1 -> x; case 2 -> throw e; default -> { yield 1; } };').ofType(kinds.SwitchExpressionRule)];
		expect(arms.map((arm) => kindOf(arm.body()))).toEqual([kinds.Identifier, kinds.ThrowStatement, kinds.Block]);
		expect(arms.map(spaceless)).toEqual(['case1->x;', 'case2->throwe;', 'default->{yield1;}']);
	});

	it('holds a statement in the arm of a switch that runs one', () => {
		const arms = [...parse('switch (a) { case 1 -> g(); case 2 -> throw e; default -> { } }').ofType(kinds.SwitchStatementRule)];
		expect(arms.map((arm) => arm.body().$type)).toEqual([kinds.ExpressionStatement, kinds.ThrowStatement, kinds.Block]);
		expect(arms.map(spaceless)).toEqual(['case1->g();', 'case2->throwe;', 'default->{}']);
	});

	it('writes the semicolon of an arm that holds a value, and none after a block or a throw', () => {
		const switchLabel = build.caseLabel({ labels: 1 });
		const block = build.block();
		const call = build.methodInvocation({ callee: 'g', arguments: [] });
		expect(spaceless(build.switchExpressionRule({ switchLabel, body: 'x' }))).toBe('case1->x;');
		expect(spaceless(build.switchExpressionRule({ switchLabel, body: block }))).toBe('case1->{}');
		expect(spaceless(build.switchStatementRule({ switchLabel, body: call }))).toBe('case1->g();');
		expect(spaceless(build.switchStatementRule({ switchLabel, body: block }))).toBe('case1->{}');
	});

	it('refuses a value in the arm of a switch that runs statements, and makes no throw of it', () => {
		const switchLabel = build.caseLabel({ labels: 1 });
		const sum = build.binaryExpression({ left: 'x', operator: '+', right: 1 });
		expect(() => String(build.switchStatementRule({ switchLabel, body: sum as never }))).toThrow('binary_expression');
		// @ts-expect-error a bare name is no statement
		expect(() => build.switchStatementRule({ switchLabel, body: 'x' })).toThrow('SwitchStatementRule.body: takes expression_statement, throw_statement, block, not "x"');
		expect(spaceless(build.switchStatementRule({ switchLabel, body: build.throwStatement(sum) }))).toBe('case1->throwx+1;');
	});
});

describe.each(engines)('an expression that is a statement ($nodeStorage storage)', ({ engine }) => {
	const errors = (statement: string): number => engine.parse(`class C { void f() { ${statement} } }`).$errors.length;

	it.each(['g();', 'a.g();', 'new T();', 'a.new B();', 'x = 1;', 'x += 1;', 'i++;', '--i;', 'for (i = 0, g(); ; i++, g()) ;', 'for (int i = 0, j; ; ) ;', 'for (; ; ) ;'])('%s parses', (statement) => {
		expect(errors(statement)).toBe(0);
	});

	it.each(['x;', '5;', '"a";', 'this;', '(i++);', '-i;', 'a + b;', 'new int[1];', '() -> x;', 'a ? g() : h();', 'switch (a) { case 1 -> x; }', 'for (x; ; ) ;', 'for (i = 0, x; ; ) ;', 'for (; ; x) ;'])('%s does not parse, as javac says it is no statement', (statement) => {
		expect(errors(statement)).toBeGreaterThan(0);
	});
});
