import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import java from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a bare array as an item of a loose list, %s storage', (nodeStorage) => {
	it('builds the one list kind an array initializer holds, and it reads back', async () => {
		using jv = await createEngine(java, { nodeStorage });
		const built = jv.build.arrayInitializer(['a', 'b'], 'c');
		const text = built.$render().toString();
		expect(text.replace(/\s+/g, '')).toBe('{{a,b},c}');
		const read = jv.parse(`class A { int[][] x = ${text}; }`);
		expect(read.$errors).toEqual([]);
		const arrays = [...read.$query().$descendants.ofType(jv.kinds.ArrayInitializer)];
		expect(arrays.map((array) => array.$render().toString().replace(/\s+/g, ''))).toEqual(['{{a,b},c}', '{a,b}']);
	});

	it('builds the one list kind an annotation array holds, and it reads back', async () => {
		using jv = await createEngine(java, { nodeStorage });
		const built = jv.build.elementValueArrayInitializer(['a', 'b'], 'c');
		const text = built.$render().toString();
		expect(text.replace(/\s+/g, '')).toBe('{{a,b},c}');
		const read = jv.parse(`@A(${text}) class B {}`);
		expect(read.$errors).toEqual([]);
		const arrays = [...read.$query().$descendants.ofType(jv.kinds.ElementValueArrayInitializer)];
		expect(arrays.map((array) => array.$render().toString().replace(/\s+/g, ''))).toEqual(['{{a,b},c}', '{a,b}']);
	});
});
