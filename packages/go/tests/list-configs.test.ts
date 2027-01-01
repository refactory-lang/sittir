import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(go, { nodeStorage })) })));

describe.each(engines)('a list given as a config ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('keeps every item it holds', () => {
		const field = build.fieldDeclaration({ names: ['i'], type: kinds.IntKeyword });
		const list = build.fieldDeclarations(field);
		expect(String(list)).toContain('i int');
		expect(String(build.fieldDeclarationList({ fieldDeclarations: { $type: kinds.FieldDeclarations, items: [field] } }))).toBe('{\n\ti int\n}');
	});
});

describe.each(engines)("one item's tagged config where a slot holds a list ($nodeStorage storage)", ({ engine }) => {
	const { build, kinds } = engine;

	it('builds what the item given as a node builds', () => {
		expect(String(build.returnStatement({ $type: kinds.BinaryExpression, left: 'a', operator: '+', right: 'b' }))).toBe('return a + b');
		expect(String(build.returnStatement(build.binaryExpression({ left: 'a', operator: '+', right: 'b' })))).toBe('return a + b');
	});

	it('is refused when the list does not hold its kind', () => {
		// @ts-expect-error a return holds no statement
		expect(() => build.returnStatement({ $type: kinds.IncStatement, expression: 'a' })).toThrow('ExpressionList.expressions: takes _expression, not inc_statement');
	});
});

describe.each(engines)("a group given under its own key, without a tag ($nodeStorage storage)", ({ engine }) => {
	const { build, kinds } = engine;

	it('builds what the group given as the argument builds', () => {
		const field = build.fieldDeclaration({ names: ['i'], type: kinds.IntKeyword });
		const group = { fieldDeclarations: [field] } as const;
		expect(String(build.fieldDeclarationList({ fieldDeclarations: group.fieldDeclarations }))).toBe(String(build.fieldDeclarationList(group)));
		expect(String(build.structType({ members: group }))).toBe('struct {\n\ti int\n}');
		const specs = { importSpecs: [{ module: build.rawStringLiteral('fmt') }] } as const;
		expect(String(build.importSpecList({ importSpecs: specs.importSpecs }))).toBe(String(build.importSpecList(specs)));
	});
});

describe.each(engines)('an array where a declaration takes its specs ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('is the group in parentheses', () => {
		const a = build.constSpec.implicit({ names: ['a'] });
		const b = build.constSpec.implicit({ names: ['b'] });
		for (const [given, list] of [
			[[], build.constSpecList()],
			[[a], build.constSpecList(a)],
			[[a, b], build.constSpecList(a, b)]
		] as const) {
			const group = build.constDeclaration({ declarators: given });
			expect(group.declarators().$type).toBe(kinds.ConstSpecList);
			expect(String(group)).toBe(String(build.constDeclaration({ declarators: list })));
		}
		const x = build.varSpec({ names: ['x'], type: 'T' });
		for (const [given, list] of [
			[[], build.varSpecList()],
			[[x], build.varSpecList(x)],
			[[x, x], build.varSpecList(x, x)]
		] as const) {
			const group = build.varDeclaration({ declarators: given });
			expect(group.declarators().$type).toBe(kinds.VarSpecList);
			expect(String(group)).toBe(String(build.varDeclaration({ declarators: list })));
		}
	});

	it('leaves one spec without them', () => {
		expect(String(build.constDeclaration({ declarators: build.constSpec.implicit({ names: ['a'] }) }))).toBe('const a');
		expect(String(build.varDeclaration({ declarators: build.varSpec({ names: ['x'], type: 'T' }) }))).toBe('var x T');
	});
});

describe.each(engines)('an array where a function takes its results ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;
	const parameters = build.parameterList();
	const a = build.parameterDeclaration({ type: 'a' });
	const b = build.parameterDeclaration({ type: 'b' });

	it('is the list in parentheses', () => {
		for (const [given, text] of [
			[[], '()'],
			[[a], '(a)'],
			[[a, b], '(a, b)']
		] as const) {
			const made = build.functionDeclaration({ name: 'f', parameters, results: given });
			expect(made.results()?.$type).toBe(kinds.ParameterList);
			expect(String(made)).toBe(`func f() ${text}`);
			expect(String(build.functionType({ parameters, results: given }))).toBe(`func() ${text}`);
			expect(String(build.funcLiteral({ parameters, results: given, body: build.block() }))).toContain(`func() ${text} {`);
			expect(String(build.methodElem({ name: 'f', parameters, results: given }))).toBe(`f() ${text}`);
			expect(String(build.methodDeclaration({ receiver: [a], name: 'f', parameters, results: given }))).toBe(`func (a) f() ${text}`);
		}
	});

	it('leaves one type without them', () => {
		expect(String(build.functionDeclaration({ name: 'f', parameters, results: kinds.IntKeyword }))).toBe('func f() int');
	});

	it('is refused with a field of a struct in it', () => {
		const field = build.fieldDeclaration({ names: ['i'], type: kinds.IntKeyword });
		// @ts-expect-error a field is no parameter
		expect(() => String(build.functionDeclaration({ name: 'f', parameters, results: [field] }))).toThrow(/unknown kind id \d+ \(field_declaration/);
	});
});

describe.each(engines)('what an assignment writes to and takes ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;
	const received = build.unaryExpression({ operator: kinds.LtDash, argument: 'c' });

	it('is a list on both sides, or the one value a receive gives', () => {
		expect(String(build.assignmentStatement.plain({ targets: ['a', 'b'], values: ['b', 'a'] }))).toBe('a, b = b, a');
		expect(String(build.shortVarDeclaration({ names: ['a', 'b'], values: ['b', 'a'] }))).toBe('a, b := b, a');
		expect(String(build.receiveStatement.assign({ targets: ['v', 'ok'], values: received }))).toBe('v, ok = <-c');
		expect(String(build.receiveStatement.define({ names: ['v', 'ok'], values: received }))).toBe('v, ok := <-c');
	});
});
