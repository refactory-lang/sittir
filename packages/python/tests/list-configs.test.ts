import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { Delimiter } from '@semmetree/common/delimiter';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(python, { nodeStorage })) })));

describe.each(engines)('a list given as a config ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;
	const { ExpressionList, BareTuplePattern, List } = kinds;

	it('builds the list its items build, where a slot takes the list', () => {
		expect(String(build.returnStatement({ $type: ExpressionList, elements: ['a', 'b'] }))).toBe('return a, b');
		expect(String(build.returnStatement({ $type: ExpressionList, elements: 'a' }))).toBe(String(build.returnStatement(build.expressionList('a'))));
	});

	it("builds the list, given to the list's own builder with or without its tag", () => {
		expect(String(build.expressionList({ elements: ['a', 'b'] }))).toBe('a, b');
		expect(String(build.expressionList({ $type: ExpressionList, elements: ['a', 'b'] }))).toBe('a, b');
		expect(String(build.bareTuplePattern({ $type: BareTuplePattern, elements: ['a', 'b'] }))).toBe('a, b');
	});

	it('takes the list options in the config, or before it, and not in both', () => {
		const delimiter = Delimiter.Trailing;
		const trailing = String(build.expressionList({ delimiter }, 'a', 'b'));
		expect(trailing).toBe('a, b,');
		expect(String(build.expressionList({ elements: ['a', 'b'], delimiter }))).toBe(trailing);
		expect(String(build.expressionList({ delimiter }, { elements: ['a', 'b'] }))).toBe(trailing);
		expect(() => build.expressionList({ delimiter }, { elements: ['a'], delimiter } as never)).toThrow('delimiter given twice, in the options and in the config');
	});

	it('keeps a config of another kind as an item, though it holds the same key', () => {
		expect(String(build.expressionList({ $type: List, elements: ['a', 'b'] }))).toBe(String(build.expressionList(build.list('a', 'b'))));
		expect(String(build.returnStatement({ $type: ExpressionList, elements: [{ $type: List, elements: ['a'] }, 'b'] }))).toBe('return [a], b');
	});
});
