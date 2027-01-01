import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(java, { nodeStorage })) })));

describe.each(engines)('an array where a value goes ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it("is a variable's array initializer", () => {
		for (const [given, text] of [[[], 'x = { }'], [[1], 'x = { 1 }'], [[1, 'a'], 'x = { 1, a }']] as const) {
			const declarator = build.variableDeclarator({ name: 'x', value: [...given] });
			expect(declarator.value()).toMatchObject({ $type: kinds.ArrayInitializer });
			expect(String(declarator)).toBe(text);
		}
	});

	it('is a nested initializer inside one', () => {
		expect(String(build.arrayInitializer([1, 2], [3]))).toBe('{ { 1, 2 }, { 3 } }');
		expect(String(build.arrayInitializer([[1, 2]]))).toBe('{ { 1, 2 } }');
		expect(String(build.arrayInitializer([[]]))).toBe('{ { } }');
		expect(String(build.variableDeclarator({ name: 'x', value: [build.arrayInitializer(1, 2)] }))).toBe('x = { { 1, 2 } }');
	});

	it("is an annotation's array of values", () => {
		const pair = build.elementValuePair({ parameter: 'k', value: ['a', 1] });
		expect(pair.value()).toMatchObject({ $type: kinds.ElementValueArrayInitializer });
		expect(String(pair)).toBe('k = { a, 1 }');
		expect(String(build.annotationTypeElementDeclaration({ returnType: 'A', name: 'x', defaultValue: [1] }))).toBe('A x() default { 1 };');
	});

	it('leaves one value what it is', () => {
		expect(String(build.variableDeclarator({ name: 'x', value: 1 }))).toBe('x = 1');
		expect(String(build.elementValuePair({ parameter: 'k', value: 'a' }))).toBe('k = a');
	});
});
