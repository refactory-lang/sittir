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

describe.each(['arena', 'object'] as const)('a comment inside a setter signature\'s empty parentheses, %s storage', (nodeStorage) => {
	const source = 'class C { set x(/* c */) {} }\n';

	it('is held by the parameters, so a rebuild of them refuses to drop it', async () => {
		using e = await createEngine(typescript, { nodeStorage });
		const [params] = [...e.query(e.parse(source)).$descendants.ofType(e.kinds.FormalParametersSetAccessorSignature)];
		if (!e.is.formalParametersSetAccessorSignature(params!)) throw new Error('expected setter parameters');
		expect(() => params.$with.elements(params.elements())).toThrow(/holds inner comments/);
	});

	it('stays in a render that rewrites the method around them', async () => {
		using e = await createEngine(typescript, { nodeStorage });
		const [method] = [...e.query(e.parse(source)).$descendants.ofType(e.kinds.MethodDefinitionSetter)];
		if (!e.is.methodDefinitionSetter(method!)) throw new Error('expected a setter');
		expect(String(e.render(method.$with.name(e.build.identifier('y') as never)))).toContain('y(/* c */)');
	});
});
