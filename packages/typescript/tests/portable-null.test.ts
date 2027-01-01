import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(typescript, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(typescript, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('a null in a portable build, in %s storage', (_, engine) => {
	it("is a hole in an array and in an array pattern, at the front and inside", async () => {
		const runtime = await portableOn(engine);
		const array = (elements: readonly unknown[]): string => runtime.rebuilt({ $path: 'expression.collection.list', elements });
		expect([array(['a', null, 'b']), array([null, 'a'])].map((text) => text.replaceAll(' ', ''))).toEqual(['[a,,b]', '[,a]']);
		expect(runtime.rebuilt({ $path: 'pattern.expression.collection.list', elements: ['a', null, 'b'] }).replaceAll(' ', '')).toBe('[a,,b]');
	});

	it.each([
		['a slot', { $path: 'statement.return', expression: null }, 'statement.return.expression'],
		['a list without holes', { $path: 'declaration.function', name: 'f', parameters: [null], statements: [] }, 'declaration.function.parameters'],
		['a slot of an item', { $path: 'expression.collection.list', elements: ['a', { $path: 'expression.member', object: null, property: 'b' }] }, 'expression.member.object']
	])('is refused in %s, naming it and the null literal', async (_where, structure, at) => {
		const runtime = await portableOn(engine);
		expect(runtime.rebuilt(structure)).toBe(`${at} takes no null. A null is a hole, which only a list that has holes takes; the null literal is { $path: 'literal.null' }`);
	});

	it('is no null literal, which has a path', async () => {
		const runtime = await portableOn(engine);
		expect(runtime.rebuilt({ $path: 'statement.return', expression: { $path: 'literal.null' } })).toBe('return null;');
	});
});
