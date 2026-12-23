import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';
import type * as T from '../src/types.ts';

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

	it("takes the statements of a line through the body's own builder", () => {
		const line = engine.parse('a; b\n').statements()[0];
		if (line === undefined || !python.is.simpleStatements(line)) throw new Error('the line did not parse as simple statements');
		// @ts-expect-error a body holds a line, and is not one
		void (() => build.whileStatement({ condition: 'x', body: line }));
		expect(String(build.whileStatement({ condition: 'x', body: build.suiteInline(line) }))).toBe('while x: a; b\n');
	});

	it('takes no list in place of an array of its items', () => {
		const pair = build.expressionList('a', 'b');
		// @ts-expect-error an expression list is no argument, and no array of arguments
		void (() => build.call({ callee: 'f', arguments: pair }));
		expect(String(build.call({ callee: 'f', arguments: pair.elements() }))).toBe('f(a, b)');
	});
});
