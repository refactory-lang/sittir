import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

describe.each(['arena', 'object'] as const)('a rust alias over a visible kind keeps its own identity, %s storage', (nodeStorage) => {
	const open = async (code: string) => {
		const e = await createEngine(rust, { nodeStorage });
		return { e, root: e.parse(code), [Symbol.dispose]: () => e[Symbol.dispose]() };
	};

	it('reads a method\'s visibility and parameters through their wrappers', async () => {
		using opened = await open('impl S {\n    pub(crate) fn m<T>(a: u8) {}\n}\n');
		const { e, root } = opened;
		const [m] = [...e.query(root).$descendants.ofType(e.kinds.MethodDeclaration)];
		if (!e.is.methodDeclaration(m!)) throw new Error('expected a method');
		expect(m.parameters()).toHaveLength(1);
		expect(m.typeParameters()).toHaveLength(1);
		const visibility = m.visibilityModifier()!;
		expect((visibility as { $type: number }).$type).not.toBe(e.kinds.VisibilityModifier);
		expect(String(e.render(visibility as never))).toBe('pub(crate)');
	});

	it('reads a trait method signature\'s parameters through their wrappers', async () => {
		using opened = await open('trait Q {\n    fn m<T>(a: u8, b: u8);\n}\n');
		const { e, root } = opened;
		const [m] = [...e.query(root).$descendants.ofType(e.kinds.SignatureMethodDeclaration)];
		if (!e.is.signatureMethodDeclaration(m!)) throw new Error('expected a method signature');
		expect(m.parameters()).toHaveLength(2);
		expect(m.typeParameters()).toHaveLength(1);
	});

	it('reads, builds and renders a method\'s named return type', async () => {
		using opened = await open('impl S {\n    fn f() -> Foo {}\n}\ntrait Q {\n    fn f() -> Foo;\n}\n');
		const { e, root } = opened;
		const [m] = [...e.query(root).$descendants.ofType(e.kinds.MethodDeclaration)];
		const [s] = [...e.query(root).$descendants.ofType(e.kinds.SignatureMethodDeclaration)];
		if (!e.is.methodDeclaration(m!) || !e.is.signatureMethodDeclaration(s!)) throw new Error('expected both');
		for (const read of [m.returnType()!, s.returnType()!]) {
			expect((read as { $type: number }).$type).toBe(e.kinds.Identifier);
			expect(String(e.render(read as never))).toBe('Foo');
		}
		for (const returnType of ['Foo', e.build.identifier('Foo')] as const) {
			const built = e.build.methodDeclaration({ name: 'f', parameters: [], returnType: returnType as never, body: e.build.block() });
			expect(String(e.render(built))).toBe('fn f() -> Foo {}');
			const signature = e.build.signatureMethodDeclaration({ name: 'f', parameters: [], returnType: returnType as never });
			expect(String(e.render(signature))).toBe('fn f() -> Foo;');
		}
	});
});
