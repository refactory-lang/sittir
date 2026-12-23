import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a bare array as an item of a loose list, %s storage', (nodeStorage) => {
	it('builds the one list kind a use list holds, and it reads back', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		const built = rs.build.useList('a', ['b', 'c']);
		const text = built.$render().toString();
		expect(text.replace(/\s+/g, '')).toBe('{a,{b,c}}');
		const read = rs.parse(`use x::${text};`);
		expect(read.$errors).toEqual([]);
		const lists = [...read.$query().$descendants.ofType(rs.kinds.UseList)];
		expect(lists.map((list) => list.$render().toString().replace(/\s+/g, ''))).toEqual(['{a,{b,c}}', '{b,c}']);
	});

	it('is refused where the list holds no list kind', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		expect(() => rs.build.typeParameters(rs.build.typeParameter({ name: 'T' }), ['U'] as never)).toThrow('cannot resolve value');
	});

	it('stays one item when it is the only one', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		expect(String(rs.build.useList([['b', 'c']]))).toBe('{{b, c}}');
		expect(String(rs.build.useList(['b', 'c']))).toBe('{b, c}');
		expect(() => rs.build.arguments([['a', 'b']] as never)).toThrow('cannot resolve value');
	});

	it('leaves the list out when it is empty and an item is needed', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		expect(String(rs.build.parameters([]))).toBe('()');
		expect(String(rs.build.parameters([]))).toBe(String(rs.build.parameters()));
		expect(String(rs.build.enumVariant({ name: 'V', body: [] }))).toBe('V {}');
	});

	it('is refused, not cut short, where the item is a kind of one child', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		expect(() => rs.build.forLifetimes(['a', 'b'] as never, ['c'] as never)).toThrow('cannot resolve value');
		expect(() => rs.build.forLifetimes([['a', 'b']] as never)).toThrow('cannot resolve value');
	});
});
