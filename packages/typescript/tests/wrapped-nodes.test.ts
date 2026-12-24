import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import { snapshotOf } from '@sittir/common/utils';
import { structureOf } from '../../../examples/helpers.ts';
import typescript from '../src/index.ts';
import type * as T from '../src/types.ts';

const structure = (node: object): unknown => structureOf(snapshotOf(node));
const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(typescript, { nodeStorage })) })));

describe.each(engines)('a node given where its wrapper goes ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;
	const parameter = engine.parse('function f(x: T) {}').$query().$descendants.find((node) => typeof node === 'object' && typescript.is.requiredParameter(node)) as T.RequiredParameter.Parsed;

	it("builds what the wrapper's own builder builds from it", () => {
		const signature = build.functionSignature({ name: 'f', parameters: parameter });
		expect(signature.parameters()).toMatchObject({ $type: kinds.FormalParametersElements });
		expect(String(signature)).toBe('function f(x: T);');
	});

	it('takes no node that only a kind deeper down could hold in several ways', () => {
		const negated = build.unaryExpression({ operator: '-', argument: 'a' });
		// @ts-expect-error `-a` is no assignment target
		void (() => build.assignmentExpression({ left: negated, right: 'b' }));
		expect(String(build.assignmentExpression({ left: build.identifier('a'), right: 'b' }))).toBe('a = b');
	});

	it('puts a pattern into the parameter kind that adds nothing to it', () => {
		const pattern = build.objectPattern('a');
		expect(String(build.requiredParameter({ name: pattern }))).toBe('{ a }');
		expect(String(build.arrowFunction({ content: build.formalParameters([build.requiredParameter({ name: pattern })]), body: 'x' }))).toBe('({ a }) => x');
		// @ts-expect-error an arrow function takes a pattern in parentheses only
		void (() => build.arrowFunction.parameter({ content: pattern, body: 'x' }));
	});

	it('puts a method into a class body', () => {
		const method = build.methodDefinition.plain({ name: 'm', parameters: [], body: build.statementBlock() });
		expect(String(build.classBody(method)).replace(/\s+/g, ' ')).toBe('{ m() {} }');
	});

	it('makes a statement of an expression, of a text, and of a number or boolean', () => {
		const call = build.callExpression.call({ callee: 'f', arguments: [] });
		const statement = build.expressionStatement(call);
		const condition = build.parenthesizedExpression.typed({ expression: 'c' });
		const branch = build.ifStatement({ condition, consequence: call });
		expect(String(branch)).toBe('if (c) f();');
		expect(structure(branch)).toEqual(structure(build.ifStatement({ condition, consequence: statement })));
		expect(structure(branch.$with.consequence(statement))).toEqual(structure(branch));
		// @ts-expect-error a setter takes a statement, as the strict builder does
		void (() => branch.$with.consequence(call));
		expect(structure(build.statementBlock(call))).toEqual(structure(build.statementBlock(statement)));
		expect(structure(build.statementBlock('x'))).toEqual(structure(build.statementBlock(build.expressionStatement('x'))));
		expect(structure(build.statementBlock(1, true))).toEqual(structure(build.statementBlock(build.expressionStatement(1), build.expressionStatement(true))));
		// @ts-expect-error a statement is no list, so an array is not one
		expect(() => build.ifStatement({ condition, consequence: [call] })).toThrow();
	});
});
