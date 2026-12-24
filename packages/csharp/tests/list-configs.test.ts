import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import csharp from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(csharp, { nodeStorage })) })));

describe.each(engines)('a config of a list that holds its own kind ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;

	it('is the list when given alone, and an item beside others', () => {
		expect(String(build.tuplePattern({ elements: ['a', 'b'] }))).toBe('( a , b )');
		expect(String(build.tuplePattern('x', { elements: ['a', 'b'] }))).toBe('( x , ( a , b ) )');
		expect(String(build.parenthesizedVariableDesignation({ variableDesignations: ['a', 'b'] }))).toBe('( a , b )');
		expect(String(build.parenthesizedVariableDesignation('x', { variableDesignations: ['a', 'b'] }))).toBe('( x , ( a , b ) )');
	});
});

describe.each(engines)("an item's own config where the list takes the item's text too ($nodeStorage storage)", ({ engine }) => {
	const { build } = engine;

	it('needs no tag', () => {
		expect(String(build.bracketedArgumentList({ content: 'a' }))).toBe(String(build.bracketedArgumentList('a')));
		expect(String(build.bracketedArgumentList('a', { content: 'b' }))).toBe(String(build.bracketedArgumentList('a', 'b')));
		expect(String(build.elementBindingExpression({ content: 'a' }))).toBe(String(build.elementBindingExpression('a')));
	});
});
