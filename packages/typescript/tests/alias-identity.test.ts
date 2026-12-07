import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript, { type Engine } from '../src/index.ts';
import { nativeEngineOf } from '../../common/src/engine.ts';
import { getActiveBackend } from '../src/backend.ts';

type Build = Engine['build'];
type Kinds = Engine['kinds'];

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

const kindsIn = (root: { $query(): { $descendants: Iterable<unknown> } }): readonly number[] =>
	Array.from(root.$query().$descendants, (node) => (typeof node === 'number' ? node : (node as { readonly $type: number }).$type));

describe.each(['arena', 'object'] as const)('a name at a slot the word displays held, %s storage', (nodeStorage) => {
	it.each([
		['a keyword-spelled property', 'a.type;\n', 'type'],
		['a type name', 'let x: T;\n', 'T'],
		['a label', 'label: for (;;) {}\n', 'label']
	])('reads %s as an identifier and renders the parse back', async (_case, source, word) => {
		using e = await createEngine(typescript, { nodeStorage });
		const root = e.parse(source);
		const names = [...e.query(root).$descendants.ofType(e.kinds.Identifier)].map((node) => (node as unknown as { $text(): string }).$text());
		expect(names).toContain(word);
		expect(kindsIn(e.parse(String(e.render(root))))).toEqual(kindsIn(root));
	});

	it.each([
		['a member expression', 'a.type;\n', (f: Build) => f.expressionStatement(f.memberExpression({ object: 'a', operator: '.', property: 'type' } as never) as never)],
		['a type annotation', 'let x: T;\n', (f: Build) => f.lexicalDeclaration({ kind: 'let', declarators: [f.variableDeclarator.plain({ name: 'x', type: f.typeAnnotation('T') } as never)] } as never)],
		['a labeled statement', 'label: for (;;) {}\n', (f: Build, k: Kinds) => f.labeledStatement({ label: 'label', body: f.forStatement({ initializer: k.EmptyStatement, condition: k.EmptyStatement, body: f.statementBlock() } as never) } as never)]
	])('builds %s with the kinds its parse has', async (_case, source, build) => {
		using e = await createEngine(typescript, { nodeStorage });
		const rendered = String(e.render(build(e.build, e.kinds) as never));
		expect(kindsIn(e.parse(rendered))).toEqual(kindsIn(e.parse(source)));
	});

	it('reads this as a this type, builds it, and renders it back', async () => {
		using e = await createEngine(typescript, { nodeStorage });
		const source = 'class C { f(): this {} }\n';
		const root = e.parse(source);
		const [read] = [...e.query(root).$descendants.ofType(e.kinds.ThisType)];
		expect(String(e.render(read as never))).toBe('this');
		expect(e.build.thisType).toBe(e.kinds.ThisType);
		expect(String(e.render(e.build.thisType as never))).toBe('this');
		expect(kindsIn(e.parse(String(e.render(root))))).toEqual(kindsIn(root));
	});

	it('takes a reserved word where the grammar relaxes it and refuses it where the grammar reserves it', async () => {
		using e = await createEngine(typescript, { nodeStorage });
		using strict = await createEngine(typescript, { nodeStorage, api: 'strict' });
		const member = e.build.memberExpression({ object: 'a', operator: '.', property: 'class' } as never);
		expect(String(e.render(member))).toBe('a.class');
		const word = strict.build.identifier('class');
		expect(() => strict.build.variableDeclarator.plain({ name: word } as never)).toThrow("'class' is a reserved word");
		expect(String(e.render(e.build.identifier('class')))).toBe('class');
	});

	it('renders an interface body as the object type it shows over', async () => {
		using e = await createEngine(typescript, { nodeStorage });
		const [body] = [...e.query(e.parse('interface I { a: string; b: number }\n')).$descendants.ofType(e.kinds.InterfaceBody)];
		const [type] = [...e.query(e.parse('type T = { a: string; b: number };\n')).$descendants.ofType(e.kinds.ObjectType)];
		expect(String(e.render(body as never))).toBe(String(e.render(type as never)));
	});
});

describe('a fixed-text alias read by its descendant index', () => {
	it.each([
		['this written as a type', 'class C { f(): this {} }\n', 'ThisType']
	] as const)('reads %s as the kind its holder reads it', async (_case, source, kind) => {
		using e = await createEngine(typescript);
		const backend = getActiveBackend();
		if (backend.name !== 'native') throw new Error('expected the native backend');
		const engine = nativeEngineOf(backend.native);
		const { treeId } = JSON.parse(engine.parse(source)) as { treeId: number };
		const direct: unknown[] = [];
		for (let index = 0; ; index++) {
			try {
				direct.push(engine.read(treeId, index));
			} catch {
				break;
			}
		}
		expect(JSON.stringify(engine.read(treeId, 0, Infinity))).toMatch(new RegExp(`[:[,]${e.kinds[kind]}[,}\\]]`));
		expect(direct.filter((node) => node === e.kinds[kind])).toHaveLength(1);
	});
});
