import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

type Read = { readonly $path: string; readonly [slot: string]: unknown };

const runtime = await portableOn(await createEngine(rust, { api: 'strict' }));
const statementsOf = (source: string) => runtime.engine.parse(source).statements();
const readFirst = (source: string): Read => runtime.read(statementsOf(source)[0]!) as Read;
const roundTrip = (source: string): string => String(runtime.engine.render(runtime.build(runtime.read(runtime.engine.parse(source)) as Read) as never));

describe('the portable read', () => {
	it('reads the expressions a block holds as statements as themselves, an assignment and a binary included, and builds them back', () => {
		const source = 'fn f() {\n    a = 1;\n    a + b;\n}\n';
		const fn = ((runtime.read(runtime.engine.parse(source)) as Read).statements as readonly Read[])[0]!;
		expect((fn.statements as readonly Read[]).map(({ $path }) => $path)).toEqual(['expression.assignment', 'expression.binary.arithmetic.add']);
		expect(roundTrip(source)).toBe(source);
	});

	it.each(['true;', 'a;', '1;', 'a!();'])('reads the statement node of %j on its own as the file read reads it, a unit literal included', (source) => {
		expect(readFirst(`${source}\n`)).toEqual(((runtime.read(runtime.engine.parse(`${source}\n`)) as Read).statements as readonly Read[])[0]);
	});

	it.each([
		['a!();', ['terminated']],
		['b![];', ['terminated']],
		['c!{};', ['terminated']],
		['foo!{a}', undefined]
	] as const)('reads the macro call of %j with the flags %j, and builds it back as written, in a file and on its own', (source, flags) => {
		const call = readFirst(`${source}\n`);
		expect(call).toMatchObject({ $path: 'expression.call.macro' });
		expect(call.$modifiers).toEqual(flags);
		expect(roundTrip(`${source}\n`)).toBe(`${source}\n`);
		expect(String(runtime.engine.render(runtime.build({ $path: 'file', statements: [call] } as never) as never))).toBe(`${source}\n`);
		expect(String(runtime.engine.render(runtime.build(call as never) as never))).toBe(source);
	});

	it('reads a metavariable as its path with its name as the value, and builds the $ back', () => {
		const source = 'macro_rules! m {\n    ($t:ty) => {$t};\n}\n';
		expect(readFirst(source)).toMatchObject({ rules: [{ transcriber: { tokens: [{ $path: 'macro.identifier.metavariable', $value: 't' }] } }] });
		expect(runtime.build({ $path: 'macro.identifier.metavariable', $value: 'x' } as never)).toBeDefined();
		expect(String(runtime.engine.render(runtime.build({ $path: 'macro.identifier.metavariable', $value: 'x' } as never) as never))).toBe('$x');
		expect(roundTrip(source)).toBe(source);
	});

	const visibilities = [
		['pub(super)', 'public.restricted', 'super', 'pub(super)'],
		['pub(in super)', 'public.restricted', 'super', 'pub(super)'],
		['pub(in super::a)', 'public.restricted', { $path: 'identifier.qualified', qualifier: 'super', name: 'a' }, 'pub(in super::a)'],
		['pub(crate)', 'public.internal', undefined, 'pub(crate)'],
		['pub(in crate)', 'public.internal', undefined, 'pub(crate)'],
		['pub(self)', 'private', undefined, 'pub(self)'],
		['pub(in self)', 'private', undefined, 'pub(self)'],
		['pub', 'public', undefined, 'pub']
	] as const;
	const holders = [
		['declaration.function', (v: string) => `${v} fn f() {}`],
		['declaration.member.field', (v: string) => `struct S {\n    ${v} a: u8,\n}`],
		['statement.import', (v: string) => `${v} use a::b;`]
	] as const;
	it.each(holders.flatMap(([path, source]) => visibilities.map(([v, refinement, restriction, spelled]) => [source(v), `${path}.${refinement}`, restriction, source(spelled)] as const)))(
		'reads the visibility of %j as %s, and builds the standard spelling of it',
		(source, path, restriction, built) => {
			const read = (runtime.read(runtime.engine.parse(source)) as Read).statements as readonly Read[];
			const holder = path.startsWith('declaration.member.field') ? ((read[0]!.fields as readonly Read[])[0] as Read) : read[0]!;
			expect(holder.$path).toBe(path);
			expect(holder.path).toEqual(restriction);
			expect(roundTrip(source)).toBe(`${built}\n`);
		}
	);

	it('reads a function as its most specific path, the modifiers that hold, its name and one parameter structure', () => {
		const fn = readFirst('pub async fn f(a: u8) {}');
		expect(fn).toMatchObject({ $path: 'declaration.function.public', $modifiers: ['async'], name: 'f' });
		expect(fn.parameters).toEqual([{ $path: 'declaration.parameter', name: 'a', type: 'u8', attributes: [] }]);
	});

	it.each([
		['pub async fn f(a: u8) {}', 'pub async fn f(a: u8) {}\n'],
		['a + b;', 'a + b;\n'],
		['|a, mut b, _| a;', '|a, mut b, _| a;\n'],
		['struct S { x: u8 }', 'struct S {\n    x: u8,\n}\n']
	])('builds %j back from its read', (source, rendered) => {
		expect(roundTrip(source)).toBe(rendered);
	});


	it('reads a raw string as its path with its content, and builds it back with the shortest hash run its content fits', () => {
		expect(readFirst('r"x";')).toEqual({ $path: 'literal.string.raw', $value: 'x' });
		expect(roundTrip('r"x";')).toBe('r"x";\n');
		expect(roundTrip('r##"x"##;')).toBe('r"x";\n');
		expect(roundTrip('r#"a"b"#;')).toBe('r#"a"b"#;\n');
	});

	it('reads an empty list as an empty list, so its form builds back', () => {
		expect(readFirst('struct S {}')).toEqual({ $path: 'declaration.type.struct', name: 'S', fields: [], typeParameters: [], bounds: [] });
		expect(roundTrip('struct S {}')).toBe('struct S {}\n');
		expect(roundTrip('f();')).toBe('f();\n');
	});

	it.each([
		['struct P {\n    x: i32,\n    pub y: u8,\n}\n', { $path: 'declaration.type.struct', name: 'P', fields: [{ $path: 'declaration.member.field', name: 'x', type: 'i32', attributes: [] }, { $path: 'declaration.member.field.public', name: 'y', type: 'u8', attributes: [] }], typeParameters: [], bounds: [] }],
		['struct T(i32);\n', { $path: 'declaration.type.struct.tuple', name: 'T', fields: [{ $path: 'declaration.member.field', type: 'i32', attributes: [] }], typeParameters: [], bounds: [] }],
		['struct U;\n', { $path: 'declaration.type.struct.unit', name: 'U', typeParameters: [], bounds: [] }],
		['struct V<T> where T: Copy;\n', { $path: 'declaration.type.struct.unit', name: 'V', typeParameters: [{ $path: 'declaration.type_parameter', name: 'T', bounds: [], attributes: [] }], bounds: [{ $path: 'element.predicate', typeParameters: [], bounded: 'T', bounds: ['Copy'] }] }]
	] as const)('reads the struct %j with its fields in fields, and builds it back', (source, read) => {
		expect(readFirst(source)).toEqual(read);
		expect(roundTrip(source)).toBe(source);
	});

	it('reads an enum variant with fields as its struct or tuple form holding them, and a unit variant with none', () => {
		const source = 'enum E {\n    V {},\n    W(),\n    X,\n    Y {\n        a: i32,\n    },\n    Z(u8),\n}\n';
		expect((readFirst(source).members as readonly Read[]).map((member) => ({ ...member }))).toEqual([
			{ $path: 'declaration.member.enum_member.struct', name: 'V', fields: [], attributes: [] },
			{ $path: 'declaration.member.enum_member.tuple', name: 'W', fields: [], attributes: [] },
			{ $path: 'declaration.member.enum_member', name: 'X', attributes: [] },
			{ $path: 'declaration.member.enum_member.struct', name: 'Y', fields: [{ $path: 'declaration.member.field', name: 'a', type: 'i32', attributes: [] }], attributes: [] },
			{ $path: 'declaration.member.enum_member.tuple', name: 'Z', fields: [{ $path: 'declaration.member.field', type: 'u8', attributes: [] }], attributes: [] }
		]);
		expect(roundTrip(source)).toBe(source);
		expect(String(runtime.engine.render(runtime.build({ $path: 'declaration.member.enum_member.struct', name: 'V' } as never) as never))).toBe('V {}');
	});

	it('builds an enum variant or a field alone from what it read without attributes, and refuses attributes only their list can hold', () => {
		const variant = (readFirst('enum E { X }').members as readonly Read[])[0]!;
		expect(variant.attributes).toEqual([]);
		expect(String(runtime.engine.render(runtime.build(variant as never) as never))).toBe('X');
		const attributed = (readFirst('enum E { #[a] X }').members as readonly Read[])[0]!;
		expect(() => runtime.build(attributed as never)).toThrow('declaration.member.enum_member has no slot attributes');
		for (const malformed of ['', { length: 0, name: 'lost' }]) expect(() => runtime.build({ ...variant, attributes: malformed } as never)).toThrow('declaration.member.enum_member has no slot attributes');
	});

	it.each([['|x: u8| x;', '|x: u8| x;\n'], ['|x| x;', '|x| x;\n']])('reads the attributes of the parameter in %j as none, and builds it back', (source, rendered) => {
		const [held] = readFirst(source).parameters as readonly unknown[];
		if (typeof held === 'object') expect(held).toMatchObject({ $path: 'declaration.parameter', name: 'x', attributes: [] });
		expect(roundTrip(source)).toBe(rendered);
	});

	it('refuses attributes on a closure parameter, which nothing there can hold', () => {
		const attribute = ((readFirst('fn g(#[a] y: u8) {}').parameters as readonly Read[])[0]!.attributes as readonly unknown[])[0];
		const lambda = (attributes: unknown) => ({ $path: 'expression.lambda', parameters: [{ $path: 'declaration.parameter', name: 'x', attributes }], body: 'x' });
		expect(String(runtime.engine.render(runtime.build(lambda([]) as never) as never))).toBe('|x| x');
		expect(() => runtime.build(lambda([attribute]) as never)).toThrow('declaration.parameter has no slot attributes');
	});

	it('reads a list slot no route finds as an empty list, parsed and built alike', () => {
		expect(readFirst('fn f() {}')).toEqual({ $path: 'declaration.function', name: 'f', typeParameters: [], parameters: [], statements: [], bounds: [] });
		const built = runtime.build(readFirst('fn f() {}')) as { readonly $type: number };
		expect((runtime.read(built) as Read).parameters).toEqual([]);
		expect(roundTrip('fn f() {}')).toBe('fn f() {}\n');
		expect(readFirst('fn f(&self, a: u8) {}')).toMatchObject({ parameters: [{ $path: 'declaration.parameter', name: 'a' }], receiver: { $path: 'declaration.parameter.receiver' } });
	});

	it("reads a receiver and the parameters after it, and a restricted visibility's path through the containers its mount stands in for", () => {
		expect(roundTrip('impl S { fn f(&self, a: u8) {} }')).toBe('impl S {\n    fn f(&self, a: u8) {}\n}\n');
		expect(roundTrip('pub(in a::b) struct S {}')).toBe('pub(in a::b) struct S {}\n');
	});

	it('reads a `self` parameter with a type as the receiver with no name, and builds the `self` back', () => {
		const source = 'fn f(self: Box<Self>, x: u8) {}\n';
		const receiver = readFirst(source).receiver;
		expect(receiver).toMatchObject({ $path: 'declaration.parameter.receiver', type: { $path: 'type.expression.instantiation', type: 'Box' } });
		expect(receiver).not.toHaveProperty('name');
		expect(roundTrip(source)).toBe(source);
	});

	it('reads an integer through its digit separators wherever rust admits them, and its suffix beside its value', () => {
		const read = readFirst('let x = 1_000 + 1_000u32;');
		expect(read.value).toMatchObject({ left: { $path: 'literal.number.integer', $value: 1000 }, right: { $path: 'literal.number.integer', $value: 1000, suffix: 'u32' } });
		expect(roundTrip('let x = 1_000 + 1_000u32;')).toBe('let x = 1000 + 1000u32;\n');
		expect(readFirst('let x = 1_;').value).toEqual({ $path: 'literal.number.integer', $value: 1 });
		expect(readFirst('let x = 1__0;').value).toEqual({ $path: 'literal.number.integer', $value: 10 });
		expect(readFirst('let x = 0x_ff;').value).toEqual({ $path: 'literal.number.integer.hex', $value: 255 });
	});

	it('builds back a method call, and an enum whose variants take a tuple or a brace list', () => {
		expect(roundTrip('a.b(c);')).toBe('a.b(c);\n');
		expect(roundTrip('enum O { A, B(T), C { x: u8 } }')).toBe('enum O {\n    A,\n    B(T),\n    C {\n        x: u8,\n    },\n}\n');
	});

	it('builds a character in the form whose spelling admits it: an escape builds the escape form', () => {
		expect(readFirst("let c = '\\'';").value).toEqual({ $path: 'literal.character', content: { $path: 'literal.string.escape', $value: "'" } });
		for (const source of ["let c = 'a';", "let c = '\\'';", "let c = '\\n';", "let c = '\\x41';", "let c = '\\u{0}';"]) expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('reads the legacy inclusive range under its meaning, so `...` builds back as `...` and `..=` as `..=`', () => {
		const range = statementsOf('let r = a...b;')[0];
		if (range === undefined || !runtime.engine.is.letDeclaration(range)) throw new Error('expected a let declaration');
		const node = range.value();
		if (node === undefined) throw new Error('expected a let value');
		expect((runtime.read(range) as Read).value).toMatchObject({ $path: 'expression.range.inclusive.legacy' });
		expect(rust.is.portable.expression.range.inclusive(node)).toBe(true);
		expect(rust.is.portable.expression.range.inclusive.legacy(node)).toBe(true);
		for (const source of ['let r = a...b;', 'let r = a..=b;']) expect(roundTrip(source)).toBe(`${source}\n`);
		for (const operator of ['...', '..=']) expect(roundTrip(`match x { 1${operator}2 => {} }`)).toBe(`match x {\n    1${operator}2 => {}\n}\n`);
	});

	it('reads a byte literal as a character with the flag that makes it a byte, and builds it back', () => {
		expect(readFirst("let c = b'a';").value).toEqual({ $path: 'literal.character', $modifiers: ['byte'], content: 'a' });
		expect(roundTrip("let c = b'a';")).toBe("let c = b'a';\n");
	});

	it('reads the attributes of an enum variant and of a field onto the element, and builds them back on their own lines', () => {
		const attributes = [{ $path: 'attribute', path: 'a' }];
		const sources = ['enum E {\n    #[a]\n    V,\n}\n', 'struct S {\n    #[a]\n    f: u8,\n}\n', 'struct S(#[a] u8);\n'];
		expect(readFirst(sources[0]!)).toMatchObject({ members: [{ $path: 'declaration.member.enum_member', name: 'V', attributes }] });
		expect(readFirst(sources[1]!)).toMatchObject({ fields: [{ $path: 'declaration.member.field', name: 'f', attributes }] });
		expect(readFirst(sources[2]!)).toMatchObject({ fields: [{ $path: 'declaration.member.field', attributes }] });
		for (const source of sources) expect(roundTrip(source)).toBe(source);
	});

	it('reads a string literal at the path its opening quote pins, and builds each one back', () => {
		const valueOf = (source: string): unknown => readFirst(source).value;
		expect(valueOf('let s = "x";')).toMatchObject({ $path: 'literal.string', elements: ['x'] });
		expect(valueOf('let s = b"x";')).toMatchObject({ $path: 'literal.string.bytes' });
		expect(valueOf('let s = c"x";')).toMatchObject({ $path: 'literal.string.c' });
		for (const source of ['let s = "";', 'let s = "x\\n";', 'let s = b"x";', 'let s = c"x";']) expect(roundTrip(`fn f() {\n    ${source}\n}\n`)).toBe(`fn f() {\n    ${source}\n}\n`);
	});

	it('reads a call argument with attributes as an argument, one without as its expression, and builds both back', () => {
		const call = readFirst('f(#[cfg(x)] a, b);');
		expect(call.arguments).toEqual([
			{ $path: 'argument', attributes: [expect.objectContaining({ $path: 'attribute' })], value: 'a' },
			'b'
		]);
		expect(roundTrip('f(#[cfg(x)] a, b);')).toBe('f(#[cfg(x)] a, b);\n');
		expect(roundTrip('f(a, b);')).toBe('f(a, b);\n');
	});

	it('reads an array or tuple element with attributes as an attributed element, one without as its expression, and builds both back', () => {
		const attributed = { $path: 'element.attributed', attributes: [expect.objectContaining({ $path: 'attribute' })], value: expect.anything() };
		const cases = [
			['fn f() {\n    let a = [#[cfg(x)] 1, 2];\n}\n', 'expression.collection.list', [attributed, expect.anything()]],
			['fn f() {\n    let a = [1, #[cfg(x)] 2];\n}\n', 'expression.collection.list', [expect.anything(), attributed]],
			['fn f() {\n    let a = (#[cfg(x)] 1, 2);\n}\n', 'expression.collection.tuple', [attributed, expect.anything()]],
			['fn f() {\n    let a = (1, #[cfg(x)] 2);\n}\n', 'expression.collection.tuple', [expect.anything(), attributed]]
		] as const;
		for (const [source, path, elements] of cases) {
			const carries: unknown[] = [];
			const read = runtime.read(runtime.engine.parse(source), (_, carry) => carries.push(carry)) as Read;
			const fn = (read.statements as readonly Read[])[0]!;
			const value = (fn.statements as readonly Read[])[0]!.value as Read;
			expect(value).toEqual({ $path: path, elements });
			expect((value.elements as readonly unknown[]).filter((element) => (element as Read | undefined)?.$path === 'element.attributed')).toHaveLength(1);
			expect(carries).toEqual([]);
			expect(roundTrip(source)).toBe(source);
		}
		for (const source of ['fn f() {\n    let a = [1, 2];\n}\n', 'fn f() {\n    let a = (1, 2);\n}\n', 'fn f() {\n    let a = [1; 3];\n}\n'])
			expect(roundTrip(source)).toBe(source);
		for (const source of ['fn f() { let a = [#[a]]; }\n', 'fn f() { let a = [#[a] 1; 3]; }\n'])
			expect([...runtime.engine.parse(source).$errors].length).toBeGreaterThan(0);
	});

	it('reads extern in the path with its ABI in a slot and builds it back, refuses to build a list of ABIs, and carries a function stating two, which rustc refuses, as a parse error', () => {
		const fn = readFirst('extern "C" fn f() {}');
		expect(fn).toMatchObject({ $path: 'declaration.function.extern', abi: { $path: 'literal.string', elements: ['C'] } });
		expect(readFirst('pub(crate) extern fn f() {}')).toEqual({ $path: 'declaration.function.extern.public.internal', name: 'f', typeParameters: [], parameters: [], bounds: [], statements: [] });
		expect(roundTrip('extern "C" fn f() {}')).toBe('extern "C" fn f() {}\n');
		expect(roundTrip('type F = extern "C" fn();')).toBe('type F = extern "C" fn();\n');
		for (const abi of [[fn.abi, fn.abi], [fn.abi]]) expect(() => runtime.build({ ...fn, abi } as Read)).toThrow('declaration.function.extern.abi takes no list');
		const carries: unknown[] = [];
		runtime.read(runtime.engine.parse('extern "C" extern "C" fn f() {}'), (_, carry) => carries.push(carry));
		expect(carries).toEqual([{ reason: 'error' }]);
		expect(roundTrip('extern "C" extern "C" fn f() {}')).toBe('extern "C" extern "C" fn f() {}\n');
	});

	it.each([
		['fn f<T: A + B>() {}', 'typeParameters', ['A', 'B']],
		['fn f<T: A>() {}', 'typeParameters', ['A']],
		['fn f() where T: A + B {}', 'bounds', ['A', 'B']],
		['trait T: A + B {}', 'extends', ['A', 'B']],
		['trait T: A {}', 'extends', ['A']]
	])('reads the bounds of %j as a list, one bound or many, and builds them back', (source, slot, bounds) => {
		const read = readFirst(source);
		const listed = slot === 'extends' ? read.extends : slot === 'bounds' ? (read.bounds as readonly Read[])[0]!.bounds : (read.typeParameters as readonly Read[])[0]!.bounds;
		expect(listed).toEqual(bounds);
		expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it("reads an interpreter line as the file's shebang text, and builds it back", () => {
		const source = '#!/usr/bin/env run-cargo-script\nfn main() {}\n';
		expect(runtime.read(runtime.engine.parse(source))).toMatchObject({ $path: 'file', shebang: '/usr/bin/env run-cargo-script' });
		expect(roundTrip(source)).toBe(source);
	});

	it('reads a macro repetition\'s separator as its text, which the separator seat builds back', () => {
		const source = 'macro_rules! m { ($($x:expr),*) => {}; }';
		expect(readFirst(source)).toMatchObject({ rules: [{ matcher: { tokens: [{ $path: 'macro.repetition.zero_or_more', separator: ',' }] } }] });
		expect(roundTrip(source)).toContain('($($x:expr),*)');
	});

	it.each([
		['r#"abc"#', 'literal.string.raw', 'r"abc"'],
		['br#"abc"#', 'literal.string.bytes.raw', 'br"abc"'],
		['cr##"a"#b"##', 'literal.string.c.raw', 'cr##"a"#b"##']
	])('reads the raw string %s as %s and builds it back with the shortest hash run its content takes', (string, path, built) => {
		expect(readFirst(`const X: () = ${string};\n`)).toMatchObject({ value: { $path: path } });
		expect(roundTrip(`const X: () = ${string};\n`)).toBe(`const X: () = ${built};\n`);
	});

	it('builds a trait impl through the clause its implemented trait sits in', () => {
		expect(roundTrip('impl T for S {}')).toBe('impl T for S {}\n');
		expect(roundTrip('unsafe impl<T> Tr<T> for S<T> where T: Copy { fn f(&self) {} }')).toBe('unsafe impl<T> Tr<T> for S<T> where T: Copy {\n    fn f(&self) {}\n}\n');
		expect(roundTrip('fn g() { a.b.c(); }')).toBe('fn g() {\n    a.b.c();\n}\n');
	});
});

describe('a wildcard import', () => {
	it.each([
		['use a::b::*;\n', { $path: 'declaration.import.wildcard', path: { $path: 'identifier.qualified', qualifier: 'a', name: 'b' } }],
		['use *;\n', { $path: 'declaration.import.wildcard' }]
	] as const)('reads %j as a wildcard clause holding its path, and builds it back', (source, argument) => {
		expect(readFirst(source)).toMatchObject({ $path: 'statement.import', argument });
		expect(roundTrip(source)).toBe(source);
	});
});

describe.each(['arena', 'object'] as const)('a receiver slot builds the receiver path, in %s storage', (nodeStorage) => {
	it("refuses a parameter named self, and builds the receiver path", async () => {
		const runtime = await portableOn(await createEngine(rust, { api: 'strict', nodeStorage }));
		const source = 'fn f(self: Box<Self>, x: u8) {}';
		const fn = (runtime.read(runtime.engine.parse(`${source}\n`)) as { readonly statements: readonly Read[] }).statements[0]!;
		const type = (fn.receiver as Read).type;
		const built = (receiver: object): string => String(runtime.engine.render(runtime.build({ ...fn, receiver } as never) as never));
		expect(() => built({ $path: 'declaration.parameter', name: 'self', type })).toThrow('declaration.function.receiver takes no declaration.parameter');
		expect(built({ $path: 'declaration.parameter.receiver', type })).toBe(source);
	});

	it('refuses a parameter named self in the parameter list, naming the receiver slot it builds in', async () => {
		const runtime = await portableOn(await createEngine(rust, { api: 'strict', nodeStorage }));
		const fn = (runtime.read(runtime.engine.parse('fn f(x: u8) {}\n')) as { readonly statements: readonly Read[] }).statements[0]!;
		const parameters = [...(fn.parameters as readonly Read[]), { $path: 'declaration.parameter', name: 'self', type: 'u8' }];
		expect(() => runtime.build({ ...fn, parameters } as never)).toThrow(`portable build: declaration.parameter's name "self" builds only in its holder's receiver slot`);
	});
});

describe.each(['object', 'arena'] as const)('a function modifier is read as a modifier or a route beside the others, in %s storage', (nodeStorage) => {
	const engine = sharedEngine(() => createEngine(rust, { api: 'strict', nodeStorage }));
	const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

	it.each([
		['async unsafe fn f() {}\n', ['async', 'unsafe']],
		['const unsafe fn f() {}\n', ['const', 'unsafe']],
		['unsafe extern "C" fn f() {}\n', ['unsafe']]
	] as const)('%j reads its flags and builds back', async (source, flags) => {
		const runtime = await portableOn(await engine);
		const parsed = runtime.engine.parse(source);
		const read = runtime.read(parsed.statements()[0]!) as Read & { readonly $modifiers?: readonly string[] };
		expect([...(read.$modifiers ?? [])].sort()).toEqual([...flags].sort());
		expect(withoutSpace(String(runtime.engine.render(runtime.build(runtime.read(parsed) as Read) as never)))).toBe(withoutSpace(source));
	});
});
