import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import go from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(go, { nodeStorage })) })));

describe.each(engines)('a list given as a config ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('keeps every item it holds', () => {
		const field = build.fieldDeclaration({ names: ['i'], type: 'int' });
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
	const { build } = engine;

	it('builds what the group given as the argument builds', () => {
		const field = build.fieldDeclaration({ names: ['i'], type: 'int' });
		const group = { fieldDeclarations: [field] } as const;
		expect(String(build.fieldDeclarationList({ fieldDeclarationListGroup: group }))).toBe(String(build.fieldDeclarationList(group)));
		expect(String(build.structType({ fieldDeclarationListGroup: group }))).toBe('struct {\n\ti int\n}');
		const specs = { importSpecs: [{ module: build.rawStringLiteral('fmt') }] } as const;
		expect(String(build.importSpecList({ importSpecListGroup: specs }))).toBe(String(build.importSpecList(specs)));
	});
});

describe.each(engines)('an array where a declaration takes its specs ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('is the group in parentheses', () => {
		const a = build.constSpec({ names: ['a'] });
		const b = build.constSpec({ names: ['b'] });
		for (const given of [[], [a], [a, b]]) {
			const group = build.constDeclaration({ content: given });
			expect(group.content().$type).toBe(kinds.ConstDeclarationArm);
			expect(String(group)).toBe(String(build.constDeclaration({ content: build.constDeclarationArm(...given) })));
		}
		const x = build.varSpec.arm({ names: ['x'], type: 'T' });
		for (const given of [[], [x], [x, x]]) {
			const group = build.varDeclaration({ content: given });
			expect(group.content().$type).toBe(kinds.VarSpecList);
			expect(String(group)).toBe(String(build.varDeclaration({ content: build.varSpecList(...given) })));
		}
	});

	it('leaves one spec without them', () => {
		expect(String(build.constDeclaration({ content: build.constSpec({ names: ['a'] }) }))).toBe('const a');
		expect(String(build.varDeclaration({ content: build.varSpec.arm({ names: ['x'], type: 'T' }) }))).toBe('var x T');
	});
});

describe.each(engines)('an array where a function takes its results ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;
	const parameters = build.parameterList();
	const a = build.parameterDeclaration({ type: 'a' });
	const b = build.parameterDeclaration({ type: 'b' });

	it('is the list in parentheses', () => {
		for (const [given, results] of [
			[[], build.parameterList()],
			[[a], build.parameterList(a)],
			[[a, b], build.parameterList(a, b)]
		] as const) {
			const made = build.functionDeclaration({ name: 'f', parameters, returnType: given });
			expect(made.returnType()?.$type).toBe(kinds.ParameterList);
			expect(String(made)).toBe(String(build.functionDeclaration({ name: 'f', parameters, returnType: results })));
			expect(String(build.functionType({ parameters, result: given }))).toBe(String(build.functionType({ parameters, result: results })));
			expect(String(build.funcLiteral({ parameters, returnType: given, body: build.block() }))).toBe(String(build.funcLiteral({ parameters, returnType: results, body: build.block() })));
			expect(String(build.methodElem({ name: 'f', parameters, returnType: given }))).toBe(String(build.methodElem({ name: 'f', parameters, returnType: results })));
			const method = { receiver: parameters, name: 'f', parameters } as const;
			expect(String(build.methodDeclaration({ ...method, returnType: given }))).toBe(String(build.methodDeclaration({ ...method, returnType: results })));
		}
	});

	it('leaves one type without them', () => {
		expect(String(build.functionDeclaration({ name: 'f', parameters, returnType: 'int' }))).toBe('func f() int');
	});

	it('is refused with a field of a struct in it', () => {
		const field = build.fieldDeclaration({ names: ['i'], type: 'int' });
		// @ts-expect-error a field is no parameter
		expect(() => String(build.functionDeclaration({ name: 'f', parameters, returnType: [field] }))).toThrow(/unknown kind id \d+ \(field_declaration/);
	});
});
