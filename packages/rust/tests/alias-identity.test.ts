import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust, { type Engine } from '../src/index.ts';
import { nativeEngineOf } from '../../common/src/engine.ts';
import { getActiveBackend } from '../src/backend.ts';

type Build = Engine['build'];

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

const kindsIn = (root: { $query(): { $descendants: Iterable<unknown> } }): readonly number[] =>
	Array.from(root.$query().$descendants, (node) => (typeof node === 'number' ? node : (node as { readonly $type: number }).$type));

describe.each(['arena', 'object'] as const)('a name at a slot the word displays held, %s storage', (nodeStorage) => {
	it.each([
		['a field access', 'fn f() { s.field; }\n', ['s', 'field']],
		['a struct expression with a shorthand field', 'fn f() { S { field }; }\n', ['S', 'field']]
	])('reads %s with identifiers and renders the parse back', async (_case, source, words) => {
		using e = await createEngine(rust, { nodeStorage });
		const root = e.parse(source);
		const names = [...e.query(root).$descendants.ofType(e.kinds.Identifier)].map((node) => (node as unknown as { $text(): string }).$text());
		expect(names).toEqual(['f', ...words]);
		expect(kindsIn(e.parse(String(e.render(root))))).toEqual(kindsIn(root));
	});

	it.each([
		['a field access', 'fn f() { s.field }\n', (f: Build) => f.fieldExpression({ object: 's', property: 'field' } as never)],
		['a struct expression with a shorthand field', 'fn f() { S { field } }\n', (f: Build) => f.structExpression({ type: 'S', body: f.fieldInitializerList(f.shorthandFieldInitializer({ name: 'field' } as never) as never) } as never)]
	])('builds %s with the kinds its parse has', async (_case, source, build) => {
		using e = await createEngine(rust, { nodeStorage });
		const rendered = `fn f() { ${String(e.render(build(e.build) as never))} }\n`;
		expect(kindsIn(e.parse(rendered))).toEqual(kindsIn(e.parse(source)));
	});

	it('reads a shorthand field pattern\'s name as an identifier and builds it back', async () => {
		using e = await createEngine(rust, { nodeStorage });
		const root = e.parse('fn f() { let S { field } = s; }\n');
		expect(root.$errors).toEqual([]);
		const [shorthand] = [...e.query(root).$descendants.ofType(e.kinds.FieldPatternShorthand)];
		expect(kindsIn(shorthand!)).toEqual([e.kinds.Identifier]);
		expect(kindsIn(e.parse(String(e.render(root))))).toEqual(kindsIn(root));
		const pattern = e.build.structPattern({ type: 'S', fields: e.build.fieldPatternShorthand({ member: 'field' } as never) } as never);
		const built = `fn f() { ${String(e.render(e.build.letDeclaration({ name: pattern, value: 's' } as never)))} }\n`;
		expect(kindsIn(e.parse(built))).toEqual(kindsIn(root));
	});

	it.each([
		['self as a module', 'use self::a;\n', 'SelfModule', 'self'],
		['a crate visibility modifier', 'crate fn f() {}\n', 'CrateVisibilityModifier', 'crate']
	] as const)('reads %s with its own kind, builds it, and renders it back', async (_case, source, kind, text) => {
		using e = await createEngine(rust, { nodeStorage });
		const root = e.parse(source);
		expect(root.$errors).toEqual([]);
		expect(kindsIn(root)).toContain(e.kinds[kind]);
		const [read] = [...e.query(root).$descendants.ofType(e.kinds[kind] as never)];
		expect(String(e.render(read as never))).toBe(text);
		const built = (e.build as unknown as Record<string, unknown>)[`${kind[0]!.toLowerCase()}${kind.slice(1)}`];
		expect(String(e.render(built as never))).toBe(text);
		expect(kindsIn(e.parse(String(e.render(root))))).toEqual(kindsIn(root));
	});

	it('renders a method as the function item it shows over', async () => {
		using e = await createEngine(rust, { nodeStorage });
		const [method] = [...e.query(e.parse('impl S {\n    pub fn m(a: u8) -> u8 { a }\n}\n')).$descendants.ofType(e.kinds.MethodDeclaration)];
		const [item] = [...e.query(e.parse('pub fn m(a: u8) -> u8 { a }\n')).$descendants.ofType(e.kinds.FunctionItem)];
		expect(String(e.render(method as never))).toBe(String(e.render(item as never)));
	});
});

describe('a fixed-text alias read by its descendant index', () => {
	it.each([
		['self as a module', 'use self::a;\n', 'SelfModule'],
		['a crate visibility modifier', 'crate fn f() {}\n', 'CrateVisibilityModifier']
	] as const)('reads %s as the kind its holder reads it', async (_case, source, kind) => {
		using e = await createEngine(rust);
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
