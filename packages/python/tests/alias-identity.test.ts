import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

describe.each(['arena', 'object'] as const)('a python alias over a visible kind keeps its own identity, %s storage', (nodeStorage) => {
	const open = async (code: string) => {
		const e = await createEngine(python, { nodeStorage });
		return { e, root: e.parse(code), [Symbol.dispose]: () => e[Symbol.dispose]() };
	};
	const method = 'class C:\n    def m(self, a) -> int:\n        pass\n';

	it('reads a method\'s parameters and return type through their wrappers', async () => {
		using opened = await open(method);
		const { e, root } = opened;
		const [m] = [...e.query(root).$descendants.ofType(e.kinds.MethodDeclaration)];
		if (!e.is.methodDeclaration(m!)) throw new Error('expected a method');
		expect(m.parameters().map((parameter) => String(e.render(parameter)))).toEqual(['self', 'a']);
		expect((m.parameters() as { $type?: number }).$type).toBeUndefined();
		expect((m.returnType() as { $type: number }).$type).toBe(e.kinds.Identifier);
	});

	it('sets a method\'s name and stays a method', async () => {
		using opened = await open(method);
		const { e, root } = opened;
		const [m] = [...e.query(root).$descendants.ofType(e.kinds.MethodDeclaration)];
		if (!e.is.methodDeclaration(m!)) throw new Error('expected a method');
		const edited = m.$with.name(e.build.identifier('n'));
		expect(edited.$type).toBe(e.kinds.MethodDeclaration);
		expect(String(e.render(edited))).toContain('def n(self, a) -> int:');
	});

	it('sets the names of an import list and stays one', async () => {
		using opened = await open('import a, b\n');
		const { e, root } = opened;
		const [names] = [...e.query(root).$descendants.ofType(e.kinds.Names)];
		if (!e.is.names(names!)) throw new Error('expected import names');
		const edited = names.$with.names(e.build.dottedName({ name: 'c' }));
		expect(edited.$type).toBe(e.kinds.Names);
		expect(String(e.render(edited))).toBe('c');
	});

	it('sets the expression of a nested format expression and stays one', async () => {
		using opened = await open('f"{x:{y}}"\n');
		const { e, root } = opened;
		const [nested] = [...e.query(root).$descendants.ofType(e.kinds.FormatExpression)];
		if (!e.is.formatExpression(nested!)) throw new Error('expected a format expression');
		const edited = nested.$with.expression(e.build.identifier('z'));
		expect(edited.$type).toBe(e.kinds.FormatExpression);
		expect(String(e.render(edited))).toBe('{z}');
	});
});
