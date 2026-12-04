import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

describe.each(['arena', 'object'] as const)('a typescript alias over a visible kind keeps its own identity, %s storage', (nodeStorage) => {
	it('reads an interface body\'s members through their wrapper', async () => {
		using e = await createEngine(typescript, { nodeStorage });
		const root = e.parse('interface I { a: string; b: number }\n');
		const [body] = [...e.query(root).$descendants.ofType(e.kinds.InterfaceBody)];
		if (!e.is.interfaceBody(body!)) throw new Error('expected an interface body');
		expect((body.members() as unknown as { $type?: number }).$type).toBeUndefined();
		expect([...(body.members() as unknown as Iterable<never>)].map((member) => String(e.render(member)))).toEqual(['a: string', 'b: number']);
	});

	it('sets an interface body\'s members and stays an interface body', async () => {
		using e = await createEngine(typescript, { nodeStorage });
		const root = e.parse('interface I { a: string }\ninterface J { b: number }\n');
		const [first, second] = [...e.query(root).$descendants.ofType(e.kinds.InterfaceBody)];
		if (!e.is.interfaceBody(first!) || !e.is.interfaceBody(second!)) throw new Error('expected interface bodies');
		const edited = first.$with.members(...([...(second.members() as unknown as Iterable<never>)] as never[]));
		expect(edited.$type).toBe(e.kinds.InterfaceBody);
		expect(String(e.render(edited))).toContain('b: number');
		expect(String(e.render(edited))).not.toContain('a: string');
	});
});
