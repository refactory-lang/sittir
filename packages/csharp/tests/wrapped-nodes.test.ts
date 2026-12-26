import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import { snapshotOf } from '@sittir/common/utils';
import { structureOf } from '../../../examples/helpers.ts';
import csharp from '../src/index.ts';

const structure = (node: object): unknown => structureOf(snapshotOf(node));
const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(csharp, { nodeStorage })) })));

describe.each(engines)('a node given where its wrapper goes ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;

	it('takes the pattern a list item holds, alone or in an array', () => {
		const one = build.constantPattern('1');
		const alone = build.recursivePattern({ type: 'A', propertyPatternClause: one });
		expect(String(alone)).toBe(String(build.recursivePattern({ type: 'A', propertyPatternClause: [build.subpattern({ pattern: one })] })));
	});

	it('takes one member alone as the list of members', () => {
		const method = build.methodDeclaration({ returns: 'T', name: 'M', parameters: build.parameterList(), body: build.block() });
		const listed = String(build.classDeclaration({ name: 'C', declarationListBody: build.declarationList(method) }));
		expect(listed).toContain('T M');
		expect(String(build.classDeclaration({ name: 'C', declarationListBody: method }))).toBe(listed);
		expect(String(build.classDeclaration({ name: 'C', declarationListBody: [method] }))).toBe(listed);
	});

	it('puts an expression into a collection element, as a node and as a text', () => {
		const nodes = build.collectionExpression(build.identifier('a'), build.identifier('b'));
		expect(String(nodes).replace(/\s+/g, '')).toBe('[a,b]');
		expect(structure(build.collectionExpression('a', 'b'))).toEqual(structure(nodes));
	});

	it('makes a statement of a call, also at the top level, and of nothing that cannot be one', () => {
		const call = build.invocationExpression({ function: 'f', arguments: [] });
		const block = build.block(call);
		expect(String(block).replace(/\s+/g, '')).toBe('{f();}');
		expect(structure(block)).toEqual(structure(build.block(build.expressionStatement(call))));
		expect(String(build.compilationUnit({ topLevelItems: [call] })).replace(/\s+/g, '')).toBe('f();');
		// @ts-expect-error a name alone is no statement
		void (() => build.block(build.identifier('a')));
	});

	it('reads a name in a pattern as a constant, as the parser does', () => {
		const test = build.isPatternExpression({ expression: 'x', pattern: build.identifier('A') });
		expect(structure(test)).toEqual(structure(build.isPatternExpression({ expression: 'x', pattern: build.constantPattern('A') })));
		expect(structure(build.isPatternExpression({ expression: 'x', pattern: 1 }))).toEqual(structure(build.isPatternExpression({ expression: 'x', pattern: '1' })));
		expect(String(build.isPatternExpression({ expression: 'x', pattern: true }))).toBe('x is true');
	});

	it('gives the only kind a slot holds whatever its own slot takes', () => {
		const call = build.invocationExpression({ function: 'f', arguments: [] });
		const wrapped = build.positionalPatternClause(build.subpattern({ pattern: call }));
		expect(structure(build.positionalPatternClause(call))).toEqual(structure(wrapped));
		expect(structure(build.recursivePattern({ type: 'A', positionalPatternClause: [call] }))).toEqual(structure(build.recursivePattern({ type: 'A', positionalPatternClause: wrapped })));
	});
});
