import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime, scopeBuilders } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';
import { portableBuild } from '../src/portable/build.ts';

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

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
		expect(read).toEqual({ $path: 'expression.member', object: { $path: 'expression.member', object: 'A', property: keyword }, property: 'y' });
		expect(withoutSpace(String(engine.render(runtime.build(read as never) as never)))).toBe(expression);
	});

	it("reads the super its form spells as a parsed super reads: the same text, the same leaf", async () => {
		const runtime = await portableRuntime(engine);
		const member = (expression: string) => {
			const parsed = engine.parse(`class C { void f() { x = ${expression}; } }`);
			return runtime.read([...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).FieldAccess as never)][0] as never) as Record<string, Record<string, unknown>>;
		};
		expect(member('A.super.y').object!.property).toStrictEqual(member('super.y').object);
	});

	it.each(['return A.super;', 'return foo().super;', 'x = A.super;'])('%s does not parse: a qualified super stands only before a member', (statement) => {
		expect(engine.parse(`class C { Object f() { ${statement} } }`).$errors.length).toBeGreaterThan(0);
	});

	it.each([
		['at the root', (member: object) => member, ['expression', 'member']],
		['in a slot that seats no qualified super', (member: object) => ({ $path: 'expression.parenthesized', expression: member }), ['expression', 'parenthesized']]
	] as const)('refuses a qualified super %s, in both builders, naming the holder slot it builds in', async (_, structureOf, [scope, name]) => {
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, portableBuild) as unknown as Record<string, Record<string, (input: unknown) => unknown>>;
		const structure = structureOf({ $path: 'expression.member', object: 'A', property: 'super' });
		const refusal = `portable build: expression.member's property "super" builds only in its holder's object slot`;
		expect(() => runtime.build(structure as never)).toThrow(refusal);
		expect(() => generated[scope]![name]!(structure)).toThrow(refusal);
	});
});

describe.each(Object.entries(engines))('a qualified super or this is qualified by a type name, in %s storage', (_, engine) => {
	const member = (object: unknown, property: string) => ({ $path: 'expression.member', object, property });
	const typeName = { $path: 'identifier.qualified', scope: 'A', name: 'B' };

	it.each(['r = foo().super::m;', 'r = (A).super::m;', 'r = foo().super.x;', 'foo().super.m();', 'r = foo().this;'])('%s does not parse: only a type name qualifies super or this', (statement) => {
		expect(engine.parse(`class C { void f() { ${statement} } }`).$errors.length).toBeGreaterThan(0);
	});

	it.each([
		['A.B.super::m', { $path: 'expression.member_reference', object: member(typeName, 'super'), typeArguments: [], method: 'm' }],
		['A.B.super.m()', { $path: 'expression.call.member', callee: member(member(typeName, 'super'), 'm'), typeArguments: [], arguments: [] }],
		['A.B.this.x', member(member(typeName, 'this'), 'x')],
		['A.this.m()', { $path: 'expression.call.member', callee: member(member('A', 'this'), 'm'), typeArguments: [], arguments: [] }],
		['this.x', member('this', 'x')],
		['this.m()', { $path: 'expression.call.member', callee: member('this', 'm'), typeArguments: [], arguments: [] }]
	])('%s reads its qualifier as a type name and builds back', async (expression, expected) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`class C { void f() { x = ${expression}; } }`);
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).AssignmentExpression as never)][0];
		const read = (runtime.read(node as never) as { readonly right: unknown }).right;
		expect(read).toEqual(expected);
		expect(withoutSpace(String(engine.render(runtime.build(read as never) as never)))).toBe(expression);
	});

	it('a qualified this stands as a primary of its own, and both builders build it where a primary goes', async () => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse('class C { Object f() { return A.this; } }');
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).ReturnStatement as never)][0];
		const read = runtime.read(node as never) as { readonly $path: string };
		expect(read).toEqual({ $path: 'statement.return', expression: member('A', 'this') });
		const generated = scopeBuilders(engine, portableBuild) as unknown as { readonly statement: { readonly return: (input: unknown) => unknown } };
		expect(withoutSpace(String(engine.render(runtime.build(read as never) as never)))).toBe('returnA.this;');
		expect(withoutSpace(String(engine.render(generated.statement.return(read) as never)))).toBe('returnA.this;');
	});
});

describe.each(Object.entries(engines))('a reserved word never reads as an identifier, in %s storage', (_, engine) => {
	it.each([
		'int f(Object o) { return switch (o) { case final void s -> 1; default -> 0; }; }',
		'int f(Object o) { return switch (o) { case @A void s -> 1; default -> 0; }; }',
		'boolean f(Object x) { return x instanceof void; }',
		'List<void> l;'
	])('%s does not parse', (member) => {
		expect(engine.parse(`class C { ${member} }`).$errors.length).toBeGreaterThan(0);
	});

	it.each(['void m() {}', 'Object m() { return void.class; }', 'int f(Object o) { return switch (o) { case Point(int x, int _) -> 1; default -> 0; }; }'])('%s parses', (member) => {
		expect(engine.parse(`class C { ${member} }`).$errors).toHaveLength(0);
	});
});

describe.each(Object.entries(engines))('a class literal reads as literal.class holding its type, in %s storage', (_, engine) => {
	const readOf = async (expression: string) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`class C { void f() { x = ${expression}; } }`);
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).AssignmentExpression as never)][0];
		const read = (runtime.read(node as never) as { readonly right: Record<string, unknown> }).right;
		const generated = scopeBuilders(engine, portableBuild) as unknown as Record<string, Record<string, (input: unknown) => unknown>>;
		const built = (value: unknown) => withoutSpace(String(engine.render(runtime.build(value as never) as never)));
		const generatedOf = (value: { readonly $path: string }) => {
			const [scope, ...rest] = value.$path.split('.');
			return withoutSpace(String(engine.render(generated[scope!]![rest.join('_')]!(value) as never)));
		};
		return { read, built, generatedOf };
	};
	const literal = (type: unknown) => ({ $path: 'literal.class', type });

	it.each([
		['void.class', literal('void')],
		['int.class', literal('int')],
		['String.class', literal('String')],
		['String.class::getName', { $path: 'expression.member_reference', object: literal('String'), typeArguments: [], method: 'getName' }]
	])('%s reads and builds back in both builders', async (expression, expected) => {
		const { read, built, generatedOf } = await readOf(expression);
		expect(read).toEqual(expected);
		expect(built(read)).toBe(expression);
		expect(generatedOf(read as { $path: string })).toBe(expression);
	});

	it('String[].class.getName() reads the array type as the literal\'s type, and builds back', async () => {
		const { read, built } = await readOf('String[].class.getName()');
		expect(read).toEqual({
			$path: 'expression.call.member',
			callee: { $path: 'expression.member', object: literal({ $path: 'type.expression.collection.list', element: 'String', dimensions: [] }), property: 'getName' },
			typeArguments: [],
			arguments: []
		});
		expect(built(read)).toBe('String[].class.getName()');
	});
});

describe.each(Object.entries(engines))("a call reads its callee, a member call's as a member access, in %s storage", (_, engine) => {
	const member = (object: unknown, property: string) => ({ $path: 'expression.member', object, property });
	it.each([
		['m()', { $path: 'expression.call', callee: 'm', arguments: [] }],
		['m(1)', { $path: 'expression.call', callee: 'm', arguments: [{ $path: 'literal.number.integer', $value: 1 }] }],
		['a.b.m()', { $path: 'expression.call.member', callee: member(member('a', 'b'), 'm'), typeArguments: [], arguments: [] }],
		['super.m()', { $path: 'expression.call.member', callee: member('super', 'm'), typeArguments: [], arguments: [] }],
		['A.super.m()', { $path: 'expression.call.member', callee: member(member('A', 'super'), 'm'), typeArguments: [], arguments: [] }],
		['B.super.m(1)', { $path: 'expression.call.member', callee: member(member('B', 'super'), 'm'), typeArguments: [], arguments: [{ $path: 'literal.number.integer', $value: 1 }] }],
		['this.<T>m()', { $path: 'expression.call.member', callee: member('this', 'm'), typeArguments: ['T'], arguments: [] }]
	])('%s reads and builds back', async (call, expected) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`class C { void f() { ${call}; } }`);
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).MethodInvocation as never)][0];
		const read = runtime.read(node as never) as Record<string, unknown>;
		expect(read).toEqual(expected);
		expect(withoutSpace(String(engine.render(runtime.build(read as never) as never)))).toBe(withoutSpace(call));
	});
});

describe.each(Object.entries(engines))("the generated build of a member call builds its callee's member through the call, as the interpreter does, in %s storage", (_, engine) => {
	it.each(['this.<T>m()', 'a.b.m(1)', 'super.m()'])('%s builds from its read', async (call) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`class C { void f() { ${call}; } }`);
		const read = runtime.read([...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).MethodInvocation as never)][0] as never);
		const generated = scopeBuilders(engine, portableBuild) as unknown as { readonly expression: { readonly call: { readonly member: (input: unknown) => unknown } } };
		const built = withoutSpace(String(engine.render(generated.expression.call.member(read) as never)));
		expect(built).toBe(withoutSpace(call));
		expect(built).toBe(withoutSpace(String(engine.render(runtime.build(read as never) as never))));
	});

	it.each(['A::m', 'A.super::m', 'A::<T>m', 'A::new'])('the generated build of the member reference %s builds from its read', async (reference) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`class C { void f() { x = ${reference}; } }`);
		const read = runtime.read([...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).MethodReference as never)][0] as never);
		const generated = scopeBuilders(engine, portableBuild) as unknown as { readonly expression: { readonly member_reference: (input: unknown) => unknown } };
		const built = withoutSpace(String(engine.render(generated.expression.member_reference(read) as never)));
		expect(built).toBe(withoutSpace(reference));
		expect(built).toBe(withoutSpace(String(engine.render(runtime.build(read as never) as never))));
	});

	it.each([
		['callee first', (callee: unknown) => ({ $path: 'expression.call.member', callee: callee, typeArguments: ['T'], arguments: [] }), 'expression.call.member: typeArguments has no route beside the other slots'],
		['type arguments first', (callee: unknown) => ({ $path: 'expression.call.member', typeArguments: ['T'], callee: callee, arguments: [] }), 'expression.call.member sets content beside the slots merged through methodInvocation.arm']
	])('refuses a built callee beside type arguments that build through its mount, as the generated build does (%s)', async (_, structureOf, refusal) => {
		const runtime = await portableRuntime(engine);
		const callee = [...engine.parse('class C { void f() { a.b(); } }').$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).MethodInvocationArm as never)][0];
		const generated = scopeBuilders(engine, portableBuild) as unknown as { readonly expression: { readonly call: { readonly member: (input: unknown) => unknown } } };
		const alone = { $path: 'expression.call.member', callee: callee, arguments: [] };
		for (const none of [alone, { ...alone, typeArguments: [] }]) {
			expect(withoutSpace(String(engine.render(runtime.build(none as never) as never)))).toBe('a.b()');
			expect(withoutSpace(String(engine.render(generated.expression.call.member(none) as never)))).toBe('a.b()');
		}
		expect(() => runtime.build(structureOf(callee) as never)).toThrow(refusal);
		expect(() => generated.expression.call.member(structureOf(callee))).toThrow('no java form of expression.call.member builds this structure');
	});
});

describe.each(Object.entries(engines))('a method reference reads as a member reference: its qualifier as object, its member as method, in %s storage', (_, engine) => {
	const member = (object: unknown, property: string) => ({ $path: 'expression.member', object, property });
	it.each([
		['A::m', { $path: 'expression.member_reference', object: 'A', typeArguments: [], method: 'm' }],
		['A.super::m', { $path: 'expression.member_reference', object: member('A', 'super'), typeArguments: [], method: 'm' }],
		['A::<T>m', { $path: 'expression.member_reference', object: 'A', typeArguments: ['T'], method: 'm' }],
		['A::new', { $path: 'expression.member_reference', object: 'A', typeArguments: [], method: 'new' }]
	])('%s reads and builds back', async (reference, expected) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`class C { void f() { x = ${reference}; } }`);
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).MethodReference as never)][0];
		const read = runtime.read(node as never) as Record<string, unknown>;
		expect(read).toEqual(expected);
		expect(withoutSpace(String(engine.render(runtime.build(read as never) as never)))).toBe(withoutSpace(reference));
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
		const read = runtime.read(node as never) as { $path: string; $modifiers?: readonly string[] };
		expect(read).toMatchObject({ $path: 'declaration.member.field', $modifiers: flags });
		const built = (value: object) => withoutSpace(String(engine.render(runtime.build(value as never) as never)));
		expect(built(read)).toBe(withoutSpace(member));
		expect(built({ ...read, $modifiers: read.$modifiers?.filter((flag) => flag !== 'readonly') })).toBe(withoutSpace(without));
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
		const read = runtime.read(node as never) as { $path: string; $modifiers?: readonly string[] };
		expect(read).toMatchObject({ $path: 'statement.import', $modifiers: ['static'] });
		const built = (value: object) => withoutSpace(String(engine.render(runtime.build(value as never) as never)));
		expect(built(read)).toBe(withoutSpace(source));
		expect(built({ ...read, $modifiers: read.$modifiers?.filter((flag) => flag !== 'static') })).toBe(withoutSpace(without));
	});
});

describe.each(Object.entries(engines))('an open module reads with the reflective flag, in %s storage', (_, engine) => {
	it('open module a.b {} reads its modifier and builds with and without reflective', async () => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse('open module a.b {}');
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).ModuleDeclaration as never)][0];
		const read = runtime.read(node as never) as { $path: string; $modifiers?: readonly string[] };
		expect(read).toMatchObject({ $path: 'declaration.module', $modifiers: ['reflective'] });
		expect(read).not.toHaveProperty('open');
		const built = (value: object) => withoutSpace(String(engine.render(runtime.build(value as never) as never)));
		expect(built(read)).toBe(withoutSpace('open module a.b {}'));
		expect(built({ ...read, $modifiers: read.$modifiers?.filter((flag) => flag !== 'reflective') })).toBe(withoutSpace('module a.b {}'));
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

describe.each(Object.entries(engines))('an instanceof tests against a type or a pattern, and a type pattern reads as a variable declaration, in %s storage', (_, engine) => {
	const instanceofIn = async (expression: string) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`class C { boolean f(Object x) { return ${expression}; } }`);
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).InstanceofExpression as never)][0];
		const read = runtime.read(node as never) as { $path: string; right: Record<string, unknown> | string };
		const built = (value: object) => withoutSpace(String(engine.render(runtime.build(value as never) as never)));
		return { read, built };
	};

	it.each([
		['x instanceof Foo', 'Foo'],
		['x instanceof Foo f', { $path: 'declaration.variable', type: 'Foo', name: 'f' }],
		['x instanceof final Foo f', { $path: 'declaration.variable.constant', type: 'Foo', name: 'f' }],
		['x instanceof Point(int a, int b)', { $path: 'pattern.expression.call.construct', content: 'Point' }]
	])('%s reads its right operand and builds back', async (expression, right) => {
		const { read, built } = await instanceofIn(expression);
		expect(read).toMatchObject({ $path: 'expression.binary.membership.instanceof', left: 'x', right });
		expect(built(read)).toBe(withoutSpace(expression));
	});

	it('builds a constant type pattern as a variable without final', async () => {
		const { read, built } = await instanceofIn('x instanceof final Foo f');
		expect(built({ ...read, right: { ...(read.right as Record<string, unknown>), $path: 'declaration.variable' } })).toBe(withoutSpace('x instanceof Foo f'));
	});
});

describe.each(Object.entries(engines))('a label reads in the label slot, in %s storage', (_, engine) => {
	it.each([
		['break l;', 'BreakStatement', 'statement.break'],
		['continue l;', 'ContinueStatement', 'statement.continue']
	])('%s reads its label as a label and builds back', async (statement, kind, path) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`class C { void f() { l: for (;;) { ${statement} } } }`);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>)[kind] as never)][0];
		const read = runtime.read(node as never) as Record<string, unknown>;
		expect(read).toMatchObject({ $path: path, label: 'l' });
		expect(withoutSpace(String(engine.render(runtime.build(read as never) as never)))).toBe(withoutSpace(statement));
	});
});

describe.each(Object.entries(engines))("a class's interfaces read on the class, in %s storage", (_, engine) => {
	const readOf = async (source: string, kind: string): Promise<Record<string, unknown>> => {
		const runtime = await portableRuntime(engine);
		const node = [...engine.parse(source).$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>)[kind] as never)][0];
		return runtime.read(node as never) as Record<string, unknown>;
	};

	it('a class reads each interface in implements and builds back', async () => {
		const read = await readOf('class C implements A, B { }', 'ClassDeclaration');
		expect(read).toMatchObject({ $path: 'declaration.type.class', implements: ['A', 'B'] });
		const runtime = await portableRuntime(engine);
		expect(withoutSpace(String(engine.render(runtime.build(read as never) as never)))).toBe('classCimplementsA,B{}');
	});

	it('a record reads each interface in implements', async () => {
		expect(await readOf('record R(int x) implements A { }', 'RecordDeclaration')).toMatchObject({ $path: 'declaration.type.class', implements: ['A'] });
	});
});

describe.each(Object.entries(engines))('a modifier beside a flag the read sets is read or keeps its holder whole, in %s storage', (_, engine) => {
	const kinds = engine.kinds as unknown as Record<string, number>;
	const rebuilt = async (value: unknown): Promise<string> => {
		const runtime = await portableRuntime(engine);
		return withoutSpace(String(engine.render(runtime.build(runtime.read(value as never) as never) as never)));
	};

	it.each(['public abstract class A {}', 'class C { @A public final void f() {} }', 'class C { final synchronized void f() {} }', 'class C { static final void f() {} }', 'class C { transient static int x; }'])(
		'%s builds back with every modifier',
		async (source) => {
			const parsed = engine.parse(source);
			expect(parsed.$errors).toHaveLength(0);
			expect(await rebuilt(parsed)).toBe(withoutSpace(source));
		}
	);

	it.each([
		['abstract class A {}', 'ClassDeclaration', 'abstract'],
		['class C { static int x; }', 'FieldDeclaration', 'static']
	])('%s still reads its only modifier as the flag', async (source, kind, flag) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(source);
		const node = [...parsed.$query().$descendants.ofType(kinds[kind] as never)][0];
		expect(runtime.read(node as never)).toMatchObject({ $modifiers: [flag] });
		expect(await rebuilt(parsed)).toBe(withoutSpace(source));
	});

	it.each([
		['class C { static void f() {} }', 'declaration.member.method.static'],
		['class C { final synchronized void f() {} }', 'declaration.member.method']
	])('%s reads a method that takes no receiver as static in its path, and its yes/no modifiers as modifiers', async (source, path) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(source);
		const node = [...parsed.$query().$descendants.ofType(kinds.MethodDeclaration as never)][0];
		const read = runtime.read(node as never) as { readonly $path: string; readonly $modifiers?: readonly string[] };
		expect(read.$path).toBe(path);
		expect(read.$modifiers ?? []).not.toContain('static');
		expect(await rebuilt(parsed)).toBe(withoutSpace(source));
	});
});
