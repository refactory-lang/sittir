import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn } from '@sittir/common/testing';
import rust from '../src/index.ts';

type Node = { readonly $type: number };

const runtime = await portableOn(await createEngine(rust, { api: 'strict' }));
const render = (node: unknown): string => String(runtime.engine.render(node as never));
const fn = { $path: 'declaration.function', name: 'f', parameters: [], statements: [] };
const parameter = (type: unknown) => ({ $path: 'declaration.parameter', name: 'x', type });

type Structure = Parameters<typeof runtime.build>[0];

describe('the portable build through the strict table', () => {
	it("reads a function's and a method's block as their statements and the expression they end with, and builds the block from them", () => {
		const firstOf = (source: string): Readonly<Record<string, unknown>> => (runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly Readonly<Record<string, unknown>>[] }).statements[0]!;
		const fn = firstOf('fn f() { a; 1 }');
		expect(fn).toEqual({ $path: 'declaration.function', name: 'f', typeParameters: [], parameters: [], statements: ['a'], trailingExpression: { $path: 'literal.number.integer', $value: 1 }, bounds: [] });
		expect(render(runtime.build(fn as never))).toBe('fn f() {\n    a;\n    1\n}');
		const method = (firstOf('impl S { fn m(&self) { a; } }').members as readonly Readonly<Record<string, unknown>>[])[0]!;
		expect(method).toMatchObject({ $path: 'declaration.member.method', name: 'm', statements: ['a'] });
		expect(method).not.toHaveProperty('body');
		expect(render(runtime.build(method as never))).toBe('fn m(&self) {\n    a;\n}');
	});
	it("reads an if's block as its statements and the expression they end with, its else as the block or the if it holds, and builds each back", () => {
		const ifOf = (source: string): unknown =>
			(runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly { readonly statements: readonly unknown[] }[] }).statements[0]!.statements[0];
		const valued = ifOf('fn f() { if c { a; 1 } else { b; 2 } }');
		const one = (value: number) => ({ $path: 'literal.number.integer', $value: value });
		expect(valued).toEqual({ $path: 'statement.if', condition: 'c', statements: ['a'], trailingExpression: one(1), alternative: [{ $path: 'statement.block', statements: ['b'], trailingExpression: one(2) }] });
		expect(render(runtime.build(valued as never))).toBe('if c {\n    a;\n    1\n} else {\n    b;\n    2\n}');
		const elseIf = ifOf('fn f() { if c {} else if d {} }');
		expect(elseIf).toMatchObject({ $path: 'statement.if', condition: 'c', alternative: [{ $path: 'statement.if', condition: 'd' }] });
		expect(render(runtime.build(elseIf as never))).toBe('if c {} else if d {}');
		const blockIf = ifOf('fn f() { if c {} else { if d {} } }');
		expect(blockIf).toMatchObject({ $path: 'statement.if', condition: 'c', alternative: [{ $path: 'statement.block', statements: [{ $path: 'statement.if', condition: 'd' }] }] });
		expect(render(runtime.build(blockIf as never))).toBe('if c {} else {\n    if d {}\n}');
	});

	it("reads a loop's block as its statements and the expression they end with, and builds the block from them", () => {
		const [loop] = (runtime.read(runtime.engine.parse('fn f() { loop { a; 1 } }')) as { readonly statements: readonly { readonly statements: readonly unknown[] }[] }).statements[0]!.statements;
		expect(loop).toEqual({ $path: 'statement.loop', statements: ['a'], trailingExpression: { $path: 'literal.number.integer', $value: 1 } });
		expect(render(runtime.build(loop as never))).toBe('loop {\n    a;\n    1\n}');
	});

	it('builds a function from its slots, an empty parameter list leaving out the optional list it would fill', () => {
		expect(render(runtime.build(fn))).toBe('fn f() {}');
	});

	it('sets a modifier through the intermediate kind that holds its token', () => {
		expect(render(runtime.build({ ...fn, $modifiers: ['async'] }))).toBe('async fn f() {}');
	});

	it('writes the literals a refinement pins', () => {
		expect(render(runtime.build({ ...fn, $path: 'declaration.function.public' }))).toBe('pub fn f() {}');
	});

	it("builds a visibility refinement through its holder's mount, a path's token or path through the path's", () => {
		expect(render(runtime.build({ ...fn, $path: 'declaration.function.private' }))).toBe('pub(self) fn f() {}');
		expect(render(runtime.build({ ...fn, $path: 'declaration.function.public.internal' }))).toBe('pub(crate) fn f() {}');
		expect(render(runtime.build({ $path: 'declaration.type.struct.public.restricted', name: 'S', path: 'a', fields: [] }))).toBe('pub(in a) struct S {}');
	});

	it('builds a block comment from its content text, through the one form its content seat holds', () => {
		expect(render(runtime.build({ $path: 'comment.block', $value: ' x ' }))).toBe('/* x */');
	});

	it('builds an expression in a statement list through the statement form its kind takes', () => {
		const loop = { $path: 'statement.loop', statements: [] };
		expect(render(runtime.build({ $path: 'file', statements: ['x', loop] }))).toBe('x;\nloop {}\n');
	});

	it("presets an arithmetic refinement's operator, and builds text slots through their grammar slot's leaf", () => {
		expect(render(runtime.build({ $path: 'expression.binary.arithmetic.add', left: 'a', right: 'b' }))).toBe('a + b');
	});

	it('builds a struct with fields as the brace form, and one without as the unit form', () => {
		expect((runtime.build({ $path: 'declaration.type.struct', name: 'S', fields: [] }) as Node).$type).toBe(rust.kinds.StructItemNamed);
		expect((runtime.build({ $path: 'declaration.type.struct', name: 'S' }) as Node).$type).toBe(rust.kinds.StructItemUnit);
	});

	it('places a parameter in the container its list holds, and hands a kind id to its slot as it is', () => {
		expect(render(runtime.build({ ...fn, parameters: [parameter('u8')] }))).toBe('fn f(x: u8) {}');
	});

	it('picks a qualified identifier by the slot that holds it, and refuses to build one with no holder', () => {
		const qualified = { $path: 'identifier.qualified', qualifier: 'a', name: 'B' };
		expect(render(runtime.build({ ...fn, parameters: [parameter(qualified)] }))).toBe('fn f(x: a::B) {}');
		expect(() => runtime.build(qualified)).toThrow('rust builds no identifier.qualified');
	});

	it("merges a range form's slots into its holder's through the form's mount, and builds a range without a start through the prefix form", () => {
		expect(render(runtime.build({ $path: 'pattern.expression.range.inclusive', start: 'a', end: 'b' }))).toBe('a..=b');
		expect(render(runtime.build({ $path: 'pattern.expression.range.exclusive', start: 'a', end: 'b' }))).toBe('a..b');
		expect(render(runtime.build({ $path: 'pattern.expression.range.exclusive', start: 'a' }))).toBe('a..');
		expect(render(runtime.build({ $path: 'pattern.expression.range.inclusive', end: 'b' }))).toBe('..=b');
	});

	it('builds a bare range with no operator to choose, and refuses one whose operator only a refinement presets', () => {
		expect(render(runtime.build({ $path: 'pattern.expression.range', start: 'a' }))).toBe('a..');
		expect(() => runtime.build({ $path: 'pattern.expression.range', start: 'a', end: 'b' })).toThrow('pattern.expression.range has no slot end');
	});

	it("builds a function type's trait form through the mount that seats the form's input at its holder's key", () => {
		expect(render(runtime.build({ $path: 'type.expression.function', trait: 'Fn', parameters: [] }))).toBe('Fn()');
	});

	it("builds a function type with no trait through the fn form, which its sibling arm presets", () => {
		expect(render(runtime.build({ $path: 'type.expression.function', parameters: [], returnType: 'u8' }))).toBe('fn() -> u8');
		expect(render(runtime.build({ $path: 'type.expression.function', $modifiers: ['unsafe'], parameters: [] }))).toBe('unsafe fn()');
		expect(() => runtime.build({ $path: 'type.expression.function', trait: 'Fn', $modifiers: ['unsafe'], parameters: [] })).toThrow('type.expression.function builds no modifier unsafe');
		expect(() => runtime.build({ $path: 'type.expression.function.extern', trait: 'Fn', parameters: [] })).toThrow('type.expression.function.extern has no slot trait');
	});

	it("writes a fn form's `fn` tight to its parameters whatever precedes it, and leaves a trait form's spacing as it was", () => {
		for (const type of ["for<'a> fn(&'a u8)", 'extern "C" fn(u8)', 'unsafe fn(u8) -> u8', 'fn()', 'impl Fn(u8)', "dyn for<'a> Fn(&'a u8) -> u8"]) {
			const source = `type T = ${type};`;
			expect(render(runtime.build(runtime.read(runtime.engine.parse(source)) as never)).trim()).toBe(source);
		}
	});

	it("builds a restricted level's `super` without `in`, and any other path through the path form", () => {
		const restricted = { ...fn, $path: 'declaration.function.public.restricted' };
		expect(render(runtime.build({ ...restricted, path: 'super' }))).toBe('pub(super) fn f() {}');
		expect(render(runtime.build({ ...restricted, path: { $path: 'identifier.simple', $value: 'super' } }))).toBe('pub(super) fn f() {}');
		expect(render(runtime.build({ ...restricted, path: 'a' }))).toBe('pub(in a) fn f() {}');
		expect(render(runtime.build({ ...restricted, path: { $path: 'identifier.qualified', qualifier: 'super', name: 'a' } }))).toBe('pub(in super::a) fn f() {}');
	});

	it.each(['crate', 'self'])('refuses %s as the path of a restricted level, since it reads as a level of its own', (path) => {
		expect(() => runtime.build({ ...fn, $path: 'declaration.function.public.restricted', path })).toThrow('the stated path does not read as declaration.function.public.restricted');
	});

	it("seats an attribute's group as its tokens, and refuses a token tree the slot does not hold", () => {
		expect(render(runtime.build({ $path: 'attribute', path: 'derive', tokens: { $path: 'macro.group.paren', tokens: [] } }))).toBe('derive()');
		expect(render(runtime.build({ $path: 'attribute', path: 'cfg', tokens: { $path: 'macro.group.bracket', tokens: [] } }))).toBe('cfg[]');
		expect(() => runtime.build({ $path: 'attribute', path: 'derive', tokens: { $path: 'macro.token_tree', tokens: [] } })).toThrow('attribute.tokens takes no macro.token_tree');
	});

	it('refuses text where no seat builds text, and a list where the slot holds one value', () => {
		expect(() => runtime.build({ ...fn, bounds: 'x' })).toThrow('declaration.function.bounds has no route that seats the text "x"');
		expect(() => runtime.build({ ...fn, name: ['f'] })).toThrow('declaration.function.name');
	});

	it('builds a number $value through the arm that takes its type, and literal.number through its nearest descendants', () => {
		expect(render(runtime.build({ $path: 'literal.number', $value: 42 }))).toBe('42');
		expect(render(runtime.build({ $path: 'literal.number', $value: 1.5 }))).toBe('1.5');
		expect(render(runtime.build({ $path: 'literal.number', $value: 2n ** 70n }))).toBe('1180591620717411303424');
		expect(render(runtime.build({ $path: 'literal.number.integer.hex', $value: 255 }))).toBe('0xff');
		expect(() => runtime.build({ $path: 'literal.number.integer', $value: 1.5 })).toThrow('text does not match pattern: 1.5');
		expect(() => runtime.build({ $path: 'literal.number', content: '1' })).toThrow('literal.number');
	});

	it('refuses NaN, the infinities and a negative number, since no rust literal spells them', () => {
		expect(() => runtime.build({ $path: 'literal.number', $value: Number.NaN })).toThrow('NaN has no literal spelling');
		expect(() => runtime.build({ $path: 'literal.number.float', $value: -Infinity })).toThrow('-Infinity');
		expect(() => runtime.build({ $path: 'literal.number', $value: -5 })).toThrow('-5');
		expect(() => runtime.build({ $path: 'literal.number.float', $value: -1.5 })).toThrow('-1.5');
	});

	it('builds a boolean by the value its binding declares, and a primitive type from its text', async () => {
		expect(runtime.build({ $path: 'literal.boolean', $value: true })).toBe(rust.kinds.TrueKeyword);
		expect(runtime.build({ $path: 'literal.boolean', $value: false })).toBe(rust.kinds.FalseKeyword);
		using portable = await createEngine(rust, { api: 'portable' });
		expect(portable.build.type.primitive('u8')).toBe(rust.kinds.U8Keyword);
		expect(() => portable.build.type.primitive('u9' as 'u8')).toThrow('type.primitive takes no text "u9"');
	});

	it('refuses a path the language does not build, naming the path and the language', () => {
		expect(() => runtime.build({ $path: 'declaration.type.class', name: 'C' })).toThrow('rust builds no declaration.type.class');
	});

	it("places a receiver at the key its holder takes flattened, and the parameters after it in the group the holder takes as arguments", () => {
		const receiver = { $path: 'declaration.parameter.receiver', $modifiers: ['reference'] };
		expect(render(runtime.build({ $path: 'declaration.member.method', name: 'f', receiver, parameters: [parameter('u8')], statements: fn.statements }))).toBe('fn f(&self, x: u8) {}');
	});

	it('puts a built node in place of the slot a refinement presets, and a list in the seat that seats every item', () => {
		const field = { $path: 'expression.member', object: 'a', property: 'b' };
		expect(render(runtime.build({ $path: 'expression.call.member', callee: field, arguments: [] }))).toBe('a.b()');
		const variant = { $path: 'declaration.member.enum_member.tuple', name: 'B', fields: [{ $path: 'declaration.member.field', type: 'T' }] };
		expect(render(runtime.build({ $path: 'declaration.type.enum', name: 'O', members: [variant] }))).toBe('enum O {\n    B(T),\n}');
	});

	it('builds a token group that names no brackets in parentheses, although a macro call that stands as a statement is read with braces alone', () => {
		expect(render(runtime.build({ $path: 'macro.group', tokens: ['a'] }))).toBe('(a)');
	});

	it('builds a macro call that ends in a semicolon by itself as its statement, and a file and a function take that node', () => {
		const file = runtime.read(runtime.engine.parse('a!();')) as { readonly statements: readonly Structure[] };
		const [call] = file.statements;
		const alone = runtime.build(call!);
		expect(render(alone)).toBe('a!();');
		expect(render(runtime.build({ $path: 'file', statements: [alone] } as never))).toBe(render(runtime.build(file as never)));
		const holding = (statement: unknown): string => render(runtime.build({ $path: 'declaration.function', name: 'f', parameters: [], statements: [statement] } as never));
		expect(holding(alone)).toBe(holding(call));
	});
});
