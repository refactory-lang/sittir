import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const PREDEFINED = [
	['any', 'AnyKeyword'],
	['number', 'NumberKeyword'],
	['boolean', 'BooleanKeyword'],
	['string', 'StringKeyword'],
	['symbol', 'SymbolKeyword'],
	['void', 'VoidKeyword'],
	['unknown', 'UnknownKeyword'],
	['never', 'NeverKeyword'],
	['object', 'ObjectKeyword']
] as const;

const kindOf = (held: unknown): number => (typeof held === 'number' ? held : (held as { readonly $type: number }).$type);

describe.each(['arena', 'object'] as const)('a predefined type at a type slot, %s storage', (nodeStorage) => {
	it.each(PREDEFINED)('builds %s from its kind id as the keyword type its parse has', async (name, member) => {
		using e = await createEngine(typescript, { nodeStorage });
		const built = e.build.typeAnnotation(e.kinds[member]) as unknown as { type(): unknown };
		const [parsed] = [...e.query(e.parse(`let x: ${name};\n`)).$descendants.ofType(e.kinds.TypeAnnotation)];
		expect(kindOf(built.type())).toBe(kindOf((parsed as unknown as { type(): unknown }).type()));
		expect(kindOf(built.type())).toBe(e.kinds[member]);
		const declaration = e.build.lexicalDeclaration({ kind: 'let', declarators: [e.build.variableDeclarator.plain({ name: 'x', type: built } as never)] } as never);
		expect(String(e.render(declaration as never))).toBe(`let x: ${name};`);
	});

	it.each(PREDEFINED.filter(([name]) => name !== 'void'))('builds the text %s as an identifier type, as any other text', async (name) => {
		using e = await createEngine(typescript, { nodeStorage });
		const built = e.build.typeAnnotation(name as never) as unknown as { type(): unknown };
		expect(kindOf(built.type())).toBe(e.kinds.Identifier);
	});

	it('refuses the reserved word void as text, naming the member kind id', async () => {
		using e = await createEngine(typescript, { nodeStorage });
		expect(() => e.build.typeAnnotation('void' as never)).toThrow(`TypeAnnotation.type: 'void' is an enum member, given by its kind id: kinds.VoidKeyword`);
	});

	it('builds a name that only looks like a predefined type as an identifier type', async () => {
		using e = await createEngine(typescript, { nodeStorage });
		for (const name of ['strings', 'constructor']) expect(kindOf((e.build.typeAnnotation(name) as unknown as { type(): unknown }).type())).toBe(e.kinds.Identifier);
	});
});

describe.each(['arena', 'object'] as const)('a type annotation takes a type node, %s storage', (nodeStorage) => {
	it('takes a union, a function type, a generic type and a keyword kind id, and refuses the text of a union or a function type', async () => {
		using e = await createEngine(typescript, { nodeStorage });
		const b = e.build as never as {
			typeAnnotation(type: unknown): never;
			orTypeExpression(...types: unknown[]): never;
			functionType(config: unknown): never;
			genericType(config: unknown): never;
			formalParameters(): never;
			typeArguments(...types: unknown[]): never;
		};
		const rendered = (type: unknown): string => String(e.render(b.typeAnnotation(type))).trim();
		expect(rendered(b.orTypeExpression('a', 'b'))).toBe(': a | b');
		expect(rendered(b.functionType({ parameters: b.formalParameters(), returnType: 'a' }))).toBe(': () => a');
		expect(rendered(b.functionType({ parameters: b.formalParameters(), returnType: e.kinds.VoidKeyword }))).toBe(': () => void');
		expect(rendered(b.genericType({ type: 'A', typeArguments: b.typeArguments('b') }))).toBe(': A<b>');
		expect(rendered(e.kinds.StringKeyword)).toBe(': string');
		expect(() => b.typeAnnotation('a | b')).toThrow('TypeAnnotation.type: takes type, not "a | b"');
		expect(() => b.typeAnnotation('() => void')).toThrow('TypeAnnotation.type: takes type, not "() => void"');
	});
});
