import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('a presence slot reads and builds as true or false, in %s storage', (_, engine) => {
	it.each([
		['open module m {}', 'ModuleDeclaration', 'open', 'module m {}'],
		['import static a.B;', 'ImportDeclaration', 'static', 'import a.B;'],
		['class C { void f() { b = o instanceof final A a; } }', 'InstanceofExpression', 'final', 'o instanceof A a']
	])('%s reads its %s with %s true, and builds it with the keyword and without', async (source, kind, slot, without) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(source);
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>)[kind] as never)][0];
		const read = runtime.read(node as never) as Record<string, unknown>;
		expect(read[slot]).toBe(true);
		const built = (value: Record<string, unknown>) => withoutSpace(String(engine.render(runtime.build(value as never) as never)));
		expect(built(read)).toBe(withoutSpace(String(engine.render(node as never))));
		expect(built({ ...read, [slot]: false })).toBe(withoutSpace(without));
	});

	it('refuses a structure at a presence slot, in place of true or false', async () => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse('import a.B;');
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).ImportDeclaration as never)][0];
		const read = runtime.read(node as never) as Record<string, unknown>;
		expect(() => runtime.build({ ...read, asterisk: { $path: 'clause.import.wildcard', $value: false } } as never)).toThrow(
			'portable build: asterisk takes true or false, not clause.import.wildcard'
		);
	});
});

describe.each(Object.entries(engines))('a qualified super reads as a member access on its type name, as a qualified this does, in %s storage', (_, engine) => {
	it.each([
		['A.super.y', 'super'],
		['A.this.y', 'this']
	])('%s reads and builds back', async (expression, keyword) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`class C { void f() { x = ${expression}; } }`);
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).FieldAccess as never)][0];
		const read = runtime.read(node as never) as Record<string, unknown>;
		expect(read).toMatchObject({ $path: 'expression.member', object: { $path: 'expression.member', object: 'A', field: keyword }, field: 'y' });
		expect(withoutSpace(String(engine.render(runtime.build(read as never) as never)))).toBe(expression);
	});
});

describe.each(Object.entries(engines))('a final field reads with the readonly flag, in %s storage', (_, engine) => {
	it.each([
		['final int x = 1;', ['readonly'], 'int x = 1;'],
		['static final int x = 1;', ['static', 'readonly'], 'static int x = 1;']
	])('%s reads its flags and builds with and without readonly', async (member, flags, without) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`class C { ${member} }`);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).FieldDeclaration as never)][0];
		const read = runtime.read(node as never) as { $path: string; $flags?: readonly string[] };
		expect(read).toMatchObject({ $path: 'declaration.member.field', $flags: flags });
		const built = (value: object) => withoutSpace(String(engine.render(runtime.build(value as never) as never)));
		expect(built(read)).toBe(withoutSpace(member));
		expect(built({ ...read, $flags: read.$flags?.filter((flag) => flag !== 'readonly') })).toBe(withoutSpace(without));
	});
});

describe.each(Object.entries(engines))('a static import reads with the static flag, in %s storage', (_, engine) => {
	it.each([
		['import static a.B.c;', 'import a.B.c;'],
		['import static a.B.*;', 'import a.B.*;']
	])('%s reads its flag and builds with and without static', async (source, without) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(source);
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).ImportDeclaration as never)][0];
		const read = runtime.read(node as never) as { $path: string; $flags?: readonly string[] };
		expect(read).toMatchObject({ $path: 'statement.import', $flags: ['static'] });
		const built = (value: object) => withoutSpace(String(engine.render(runtime.build(value as never) as never)));
		expect(built(read)).toBe(withoutSpace(source));
		expect(built({ ...read, $flags: read.$flags?.filter((flag) => flag !== 'static') })).toBe(withoutSpace(without));
	});
});

describe.each(Object.entries(engines))('an open module reads with the reflective flag, in %s storage', (_, engine) => {
	it('open module a.b {} reads its flag and builds with and without reflective', async () => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse('open module a.b {}');
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).ModuleDeclaration as never)][0];
		const read = runtime.read(node as never) as { $path: string; $flags?: readonly string[] };
		expect(read).toMatchObject({ $path: 'declaration.module', $flags: ['reflective'] });
		expect(read).not.toHaveProperty('open');
		const built = (value: object) => withoutSpace(String(engine.render(runtime.build(value as never) as never)));
		expect(built(read)).toBe(withoutSpace('open module a.b {}'));
		expect(built({ ...read, $flags: read.$flags?.filter((flag) => flag !== 'reflective') })).toBe(withoutSpace('module a.b {}'));
	});
});

describe.each(Object.entries(engines))('an import on demand reads as a wildcard clause holding its path, in %s storage', (_, engine) => {
	it.each([
		['import a.b.*;', { $path: 'identifier.qualified', scope: 'a', name: 'b' }],
		['import a.*;', 'a']
	])('%s reads its path and builds back', async (source, path) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(source);
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).ImportDeclaration as never)][0];
		const read = runtime.read(node as never) as Record<string, unknown>;
		expect(read).toMatchObject({ $path: 'statement.import', argument: { $path: 'clause.import.wildcard', path } });
		expect(withoutSpace(String(engine.render(runtime.build(read as never) as never)))).toBe(withoutSpace(source));
	});
});
