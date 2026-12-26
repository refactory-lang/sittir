import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import { snapshotOf } from '@sittir/common/utils';
import { structureOf } from '../../../examples/helpers.ts';
import python from '../src/index.ts';
import type * as T from '../src/types.ts';

const structure = (node: object): unknown => structureOf(snapshotOf(node));
const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(python, { nodeStorage })) })));

describe.each(engines)('a node given where its wrapper goes ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;
	const assertion = engine.parse('assert a\n').$query().$descendants.find((node) => typeof node === 'object' && python.is.assertStatement(node)) as T.AssertStatement.Parsed;

	it("builds what the wrapper's own builder builds from it", () => {
		const loop = build.whileStatement({ condition: 'x', body: [build.returnStatement('z')], alternative: assertion });
		expect(loop.alternative()).toMatchObject({ $type: kinds.SuiteInline });
		expect(String(loop)).toBe(`while x:\n    return z\n${String(build.elseClause(assertion))}`);
	});

	it("puts a line alone into the body's block, and beside the colon through the inline body's own builder", () => {
		const line = engine.parse('a; b\n').statements()[0];
		if (line === undefined || !python.is.simpleStatements(line)) throw new Error('the line did not parse as simple statements');
		const alone = build.whileStatement({ condition: 'x', body: line });
		expect(String(alone)).toBe('while x:\n    a; b');
		expect(structure(alone)).toEqual(structure(build.whileStatement({ condition: 'x', body: [line] })));
		expect(String(build.whileStatement({ condition: 'x', body: build.suiteInline(line) }))).toBe('while x: a; b\n');
	});

	it('takes no list in place of an array of its items', () => {
		const pair = build.expressionList('a', 'b');
		// @ts-expect-error an expression list is no argument, and no array of arguments
		void (() => build.call({ callee: 'f', arguments: pair }));
		expect(String(build.call({ callee: 'f', arguments: pair.elements() }))).toBe('f(a, b)');
	});

	it('puts a name into the dotted name around it, alone and in a list', () => {
		const name = build.identifier('x');
		const dotted = build.dottedName({ name: 'x' });
		expect(String(build.caseClause({ pattern: name, body: 'pass' }))).toBe('case x: pass\n');
		expect(structure(build.caseClause({ pattern: name, body: 'pass' }))).toEqual(structure(build.caseClause({ pattern: dotted, body: 'pass' })));
		expect(structure(build.importStatement({ names: [name] }))).toEqual(structure(build.importStatement({ names: [dotted] })));
		expect(structure(build.caseListPattern(name))).toEqual(structure(build.caseListPattern(dotted)));
		// @ts-expect-error the builder of a dotted name takes its config
		void (() => build.dottedName(name));
	});

	it('reads a text as its leaf, and puts it where a node of that leaf goes', () => {
		expect(String(build.functionDefinition({ name: 'f', parameters: [], body: 'x' }))).toBe('def f(): x\n');
		expect(structure(build.block('x'))).toEqual(structure(build.block(build.identifier('x'))));
		expect(structure(build.block('pass'))).toEqual(structure(build.block(build.passStatement)));
		expect(structure(build.unionPattern('x', '1'))).toEqual(structure(build.unionPattern(build.identifier('x'), '1')));
	});

	it('leaves the texts of a slot that holds a name to that name', () => {
		expect(build.bareTuplePattern('a').elements()).toMatchObject([{ $type: kinds.Identifier }]);
		expect(() => build.bareTuplePattern('1')).toThrow('BareTuplePattern.elements: takes pattern, case_pattern, spread_pattern, not "1"');
	});
});
