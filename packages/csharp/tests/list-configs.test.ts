import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import csharp from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(csharp, { nodeStorage })) })));

describe.each(engines)('a config of a list that holds its own kind ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;

	it('is the list when given alone, and an item beside others', () => {
		expect(String(build.tuplePattern({ elements: ['a', 'b'] }))).toBe('(a, b)');
		expect(String(build.tuplePattern('x', { elements: ['a', 'b'] }))).toBe('(x, (a, b))');
		expect(String(build.parenthesizedVariableDesignation({ elements: ['a', 'b'] }))).toBe('(a, b)');
		expect(String(build.parenthesizedVariableDesignation('x', { elements: ['a', 'b'] }))).toBe('(x, (a, b))');
	});
});

describe.each(engines)("an item's own config where the list takes the item's text too ($nodeStorage storage)", ({ engine }) => {
	const { build } = engine;

	it('needs no tag', () => {
		expect(String(build.typeParameterList({ name: 'A' }))).toBe('<A>');
		expect(String(build.typeParameterList('A', { name: 'B' }))).toBe('<A, B>');
	});
});
