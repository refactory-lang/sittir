import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

type Read = { readonly $path: string; readonly [slot: string]: unknown };

const runtime = await portableOn(await createEngine(typescript, { api: 'strict', verifyStructure: 'runtime' }));
const read = (source: string): Read => runtime.read(runtime.engine.parse(source)) as Read;
const roundTrip = (source: string): string => String(runtime.engine.render(runtime.build(read(source)) as never));
const firstOf = (source: string): unknown => (read(source).statements as readonly Read[])[0];

describe('the portable read', () => {
	it.each(['true;', 'null;', 'a;'])('reads the statement node of %j on its own as the file read reads it, a unit literal included', (source) => {
		expect(runtime.read(runtime.engine.parse(`${source}\n`).statements()[0]!)).toEqual(firstOf(`${source}\n`));
	});

	it.each(['function* f() {\n  yield* x;\n}\n', 'type T = -1;\n'])('reads a kind its holder mounts as its own path, carrying nothing, and builds it back through the mount: %j', (source) => {
		const parsed = read(source);
		expect(JSON.stringify(parsed)).not.toContain('"$type"');
		const built = runtime.build(parsed);
		expect(runtime.read(built as never)).toEqual(parsed);
		expect(String(runtime.engine.render(built as never))).toBe(source);
	});

	it('reads a delegating yield at its holder and a negative literal type in its seat', () => {
		expect(firstOf('function* f() {\n  yield* x;\n}\n')).toMatchObject({ statements: [{ $path: 'expression.yield.delegate', expression: 'x' }] });
		expect(firstOf('type T = -1;\n')).toMatchObject({ value: { $path: 'literal.number.negative', value: { $path: 'literal.number.integer', $value: 1 } } });
	});

	it('reads the slots a binding captures from its grammar slot, and builds an import back', () => {
		const clause = { $path: 'declaration.import.clause', specifiers: [{ $path: 'declaration.import.specifier', name: 'a' }, { $path: 'declaration.import.specifier', export: 'b', name: 'c' }] };
		expect(firstOf('import {a, b as c} from "x";')).toMatchObject({ importClause: clause });
		expect(roundTrip('import {a, b as c} from "x";')).toBe('import { a, b as c } from "x";\n');
	});

	it('builds text through the seat whose leaf builds it back: a parameter name in its pattern, an object key as itself', () => {
		expect(roundTrip('function f(a: number) {}')).toBe('function f(a: number) {}\n');
		expect(roundTrip('const o = {a: 1};')).toBe('const o = { a: 1 };\n');
	});

	it.each([
		['export const y = 1;\n', 'statement.export', 'declaration.variable.constant'],
		['export default function g() {}\n', 'statement.export.default', 'declaration.function']
	])('reads the declaration an export holds in its declaration slot: %j', (source, path, declared) => {
		expect(firstOf(source)).toMatchObject({ $path: path, declaration: { $path: declared } });
	});

	it('builds an exported declaration, and a catch clause whose parameter the clause takes flattened', () => {
		expect(roundTrip('export function g() {}')).toBe('export function g() {}\n');
		expect(roundTrip('try {} catch (e: unknown) {}')).toBe('try {} catch (e: unknown) {}\n');
	});

	it('reads a static readonly field as a value with both modifiers, each set through the slot that holds its token, and builds it back', () => {
		const field = (firstOf('class C { static readonly x = 1; }') as { readonly members: readonly unknown[] }).members[0];
		expect(field).toEqual({ $path: 'declaration.member.field', $modifiers: ['static', 'readonly'], attributes: [], name: 'x', value: { $path: 'literal.number.integer', $value: 1 } });
		expect(roundTrip('class C { static readonly x = 1; }')).toBe('class C {\n  static readonly x = 1;\n}\n');
	});

	it.each([
		['let', 'declaration.variable.reassignable'],
		['const', 'declaration.variable.constant'],
		['var', 'declaration.variable.reassignable.function_scoped']
	])('builds a statement-level `%s` declaration read on its own, which the for header kinds sharing its path do not take from it', (keyword, path) => {
		const declaration = firstOf(`${keyword} i = 0;\n`) as Read;
		expect(declaration.$path).toBe(path);
		expect(String(runtime.engine.render(runtime.build(declaration) as never))).toBe(`${keyword} i = 0;`);
	});

	it.each([
		['let', 'declaration.variable.reassignable'],
		['const', 'declaration.variable.constant'],
		['var', 'declaration.variable.reassignable.function_scoped']
	])('reads a classic for header\'s `%s` declaration as the path a statement-level one reads as, and builds the loop back', (keyword, path) => {
		const source = `for (${keyword} i = 0; i < 3; i++) {}\n`;
		const loop = firstOf(source) as Read;
		expect(loop.initializer).toMatchObject({ $path: path });
		expect((firstOf(`${keyword} i = 0;\n`) as Read).$path).toBe(path);
		expect(roundTrip(source)).toBe(source);
	});

	it('reads a construct call without parentheses as the bare refinement with no arguments, and one with empty parentheses as the call with none, and builds each back', () => {
		expect(firstOf('new X;')).toEqual({ $path: 'expression.call.construct.bare', callee: 'X', typeArguments: [] });
		expect(firstOf('new X();')).toEqual({ $path: 'expression.call.construct', callee: 'X', arguments: [], typeArguments: [] });
		for (const source of ['new X;', 'new X();', 'new X(a);', 'new X<T>;', 'new X<T>();', 'new new X()();']) expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('builds a string in the quote form whose spelling admits its text, and in the default form when both do', () => {
		expect(roundTrip(`let s = 'say "hi"';`)).toBe(`let s = 'say "hi"';\n`);
		expect(roundTrip("let s = 'a';")).toBe('let s = "a";\n');
	});

	it('builds a class method signature with the terminator its grammar declares by default', () => {
		expect(roundTrip('declare class C { foo(): void; }')).toBe('declare class C {\n  foo(): void\n}\n');
	});

	it('builds a debugger statement, whose only slot is a token choice its grammar defaults', () => {
		expect(roundTrip('debugger;')).toBe('debugger;\n');
		expect(String(runtime.engine.render(runtime.engine.build.debuggerStatement()))).toBe('debugger;');
	});

	it('builds a type parameter constraint through its grammar default keyword, `extends`', () => {
		for (const source of ['function f<T extends U>() {}', 'type A<T extends string> = T;']) expect(roundTrip(source)).toBe(`${source}\n`);
		const bound = typescript.kinds.StringKeyword;
		expect(String(runtime.engine.render(runtime.engine.build.constraint(bound)))).toBe('extends string');
		expect(String(runtime.engine.render(runtime.engine.build.constraint(bound, { operator: typescript.kinds.Colon })))).toBe(': string');
	});

	it('leaves out a slot whose route needs a grammar slot the node does not have', () => {
		expect(firstOf('class C {}')).not.toHaveProperty('extends');
		expect(roundTrip('class C {}')).toBe('class C {}\n');
	});

	it('reads a method decorator onto the method, and builds it back', () => {
		const source = 'class C {\n  @d\n  m() {}\n}\n';
		expect(firstOf(source)).toMatchObject({ members: [{ $path: 'declaration.member.method', name: 'm', attributes: [{ $path: 'attribute', path: 'd' }] }] });
		expect(roundTrip(source)).toBe(source);
	});

	it('reads the implemented interfaces beside the extended class, and without one', () => {
		expect(firstOf('class C extends B implements I {}')).toMatchObject({ extends: 'B', implements: ['I'] });
		expect(firstOf('class C implements I, J {}')).toMatchObject({ implements: ['I', 'J'] });
		for (const source of ['class C extends B implements I {}', 'class C implements I, J {}']) expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('reads the one class a class extends: a name, a type with its arguments, or an expression', () => {
		const extended = (source: string) => (firstOf(source) as { readonly extends?: unknown }).extends;
		expect(extended('class C extends B<T> {}')).toMatchObject({ $path: 'type.expression.instantiation', type: 'B', typeArguments: ['T'] });
		expect(extended('class C extends ns.B<T, U[]> implements I<T> {}')).toMatchObject({ $path: 'type.expression.instantiation', typeArguments: ['T', { $path: 'type.expression.collection.list' }] });
		expect(extended('class C extends f<T>() {}')).toMatchObject({ $path: 'expression.call', callee: 'f' });
		expect(extended('class C extends f()<T> {}')).toMatchObject({ $path: 'expression.instantiation' });
		expect(extended('class C extends ns.B {}')).toMatchObject({ $path: 'expression.member' });
		expect(extended('class C {}')).toBeUndefined();
		for (const source of ['class C extends B<T> {}', 'class C extends ns.B<T, U[]> implements I<T> {}', 'class C extends f<T>() {}', 'class C extends f()<T> {}', 'class C extends ns.B {}', 'abstract class C extends (a as any)<T> {}']) expect(roundTrip(source)).toBe(`${source}\n`);
		expect(firstOf('x = class extends B<T> {};')).toMatchObject({ right: { $path: 'expression.class', extends: { $path: 'type.expression.instantiation', type: 'B' } } });
		expect(extended('interface I extends A, B<T> {}')).toMatchObject(['A', { $path: 'type.expression.instantiation', type: 'B' }]);
	});

	it("reads an interface body as its members, empty or not, and builds the braces back", () => {
		expect(firstOf('interface I {\n  a: string;\n  m(): void;\n}')).toMatchObject({
			$path: 'declaration.type.interface',
			members: [
				{ $path: 'declaration.member.field.signature', name: 'a', type: 'string' },
				{ $path: 'declaration.member.method.signature', name: 'm' }
			]
		});
		expect(firstOf('interface I {}')).toMatchObject({ $path: 'declaration.type.interface', members: [] });
		for (const source of ['interface I {\n  a: string;\n  m(): void;\n}', 'interface I {}', 'interface J extends I {\n  b: number;\n}']) {
			expect(roundTrip(source)).toBe(`${source}\n`);
		}
	});

	it('reads a list slot no route finds as an empty list, parsed and built alike', () => {
		expect(firstOf('function f() {}')).toMatchObject({ $path: 'declaration.function', parameters: [] });
		expect(firstOf('class C { m() {} }')).toMatchObject({ members: [{ $path: 'declaration.member.method', name: 'm', parameters: [] }] });
		const built = runtime.build(firstOf('function f() {}') as Read) as { readonly $type: number };
		expect((runtime.read(built) as Read).parameters).toEqual([]);
		for (const source of ['function f() {}', 'class C {\n  m() {}\n}']) expect(roundTrip(source)).toBe(`${source}\n`);
		expect(firstOf('function f(a) {}')).toMatchObject({ parameters: [{ $path: 'declaration.parameter', name: 'a' }] });
	});

	it('reads a word token as its text and a value token as its path and value, and builds both back', () => {
		const declarators = (source: string) => ((firstOf(source) as Read).declarators as readonly Read[])[0];
		expect(declarators('let a: any = null;')).toMatchObject({ type: 'any', value: { $path: 'literal.null' } });
		expect(declarators('let b = undefined;')).toMatchObject({ value: { $path: 'literal.null.undefined' } });
		expect(declarators('let c = true;')).toMatchObject({ value: { $path: 'literal.boolean.true', $value: true } });
		for (const source of ['let a: any = null;', 'let b = undefined;', 'let c = true;']) expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('tests a token by its text, and refuses the text of a value token', () => {
		const is = typescript.is.portable;
		expect(is.type.primitive.unchecked('any')).toBe(true);
		expect(is.type.primitive('number')).toBe(true);
		expect(is.type.primitive('u8')).toBe(false);
		// @ts-expect-error a value token reads as its path and value, so its guard takes no text
		expect(is.literal.null('null')).toBe(false);
	});

	it('reads a `this` parameter as the receiver with no name, and builds the `this` back', () => {
		const source = 'function f(this: T, x: number) {}\n';
		const receiver = (firstOf(source) as Read).receiver;
		expect(receiver).toMatchObject({ $path: 'declaration.parameter.receiver', type: 'T' });
		expect(receiver).not.toHaveProperty('name');
		expect(roundTrip(source)).toBe(source);
	});

	it('reads the `this` type as the receiver type, by its text', () => {
		const source = 'class C {\n  m(): this {\n    return this;\n  }\n}\n';
		expect(firstOf(source)).toMatchObject({ members: [{ $path: 'declaration.member.method', returnType: 'this' }] });
		expect(roundTrip(source)).toBe(source);
		expect(typescript.is.portable.type.receiver('this')).toBe(true);
	});

	it('reads the `default` keyword as an identifier where a specifier names it, and builds it back as the keyword', () => {
		const exported = (source: string) => (firstOf(source) as Read).names;
		expect(exported('export { x as default };')).toEqual([{ $path: 'declaration.export.specifier', local: 'x', name: 'default' }]);
		expect(exported('export { default } from "y";')).toEqual([{ $path: 'declaration.export.specifier', name: 'default' }]);
		expect(((firstOf('import { default as z } from "y";') as Read).importClause as Read).specifiers).toEqual([{ $path: 'declaration.import.specifier', export: 'default', name: 'z' }]);
		for (const source of ['export { x as default };', 'export { default } from "y";', 'import { default as z } from "y";']) expect(roundTrip(source)).toBe(`${source}\n`);
		expect(typescript.is.portable.identifier('default')).toBe(true);
	});

	it('reads an import type as one node that holds its source string, its attributes and the name after it, and builds each back', () => {
		const typeOf = (source: string) => ((firstOf(source) as Read).declarators as readonly Read[])[0]!.type;
		const imported = { $path: 'type.expression.call.import', module: { $path: 'literal.string', elements: ['./m'] }, attributes: [], typeArguments: [] };
		expect(typeOf('let a: import("./m");')).toEqual(imported);
		expect(typeOf('let b: import("./m").T;')).toEqual({ ...imported, qualifier: 'T' });
		expect(typeOf('let c: import("./m").A.B;')).toEqual({ ...imported, qualifier: { $path: 'identifier.qualified', qualifier: 'A', name: 'B' } });
		expect(typeOf('let d: typeof import("./m");')).toEqual({ $path: 'type.expression.unary.typeof', expression: imported });
		expect(typeOf('let e: typeof import("./m", { with: { type: "json" } });')).toMatchObject({ $path: 'type.expression.unary.typeof', expression: { ...imported, attributes: [{ $path: 'element.pair', key: 'type' }] } });
		for (const source of ['let a: import("./m");', 'let b: import("./m").T;', 'let c: import("./m").A.B;', 'let d: typeof import("./m");', 'let e: typeof import("./m", { with: { type: "json" } });']) expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('reads a typeof operand as the entity name it is, a qualified name over an identifier or this, or an import type, and builds each back', () => {
		const queried = (source: string) => (((firstOf(source) as Read).declarators as readonly Read[])[0]!.type as Read).expression;
		expect(queried('let a: typeof Person.P;')).toEqual({ $path: 'identifier.qualified', qualifier: 'Person', name: 'P' });
		expect(queried('let b: typeof this.colors;')).toEqual({ $path: 'identifier.qualified', qualifier: 'this', name: 'colors' });
		expect(queried('let c: typeof f<T>;')).toEqual({ $path: 'expression.instantiation', function: 'f', typeArguments: ['T'] });
		expect(queried('let d: typeof import("./m").T;')).toEqual({ $path: 'type.expression.call.import', module: { $path: 'literal.string', elements: ['./m'] }, qualifier: 'T', attributes: [], typeArguments: [] });
		for (const source of ['let a: typeof Person.P;', 'let b: typeof this.colors;', 'let c: typeof f<T>;', 'let d: typeof import("./m").T;', 'let e: A.B;', 'let f: import("./m").T;'])
			expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('carries a node a parse error sits beside, or a node whose read passes through one, so the error text survives the round trip', () => {
		for (const [source, rendered] of [
			['let x: 2 | +4;', 'let x: 2 | +4;\n'],
			['export class A { set y(a: number, b: number) {} }', 'export class A {\n  set y(a: number, b: number) {}\n}\n']
		] as const) {
			const carried: unknown[] = [];
			runtime.read(runtime.engine.parse(source), (_, carry) => carried.push(carry));
			expect(carried, source).toEqual([{ reason: 'error' }]);
			expect(roundTrip(source)).toBe(rendered);
		}
	});

	it.each([
		['abstract', 'declaration.member.property.signature.abstract'],
		['private abstract', 'declaration.member.property.signature.abstract.private'],
		['protected abstract', 'declaration.member.property.signature.abstract.protected'],
		['public abstract', 'declaration.member.property.signature.abstract.public']
	])('reads an auto-accessor marked `%s` with both words in its path, and builds it back', (words, path) => {
		const source = `abstract class A {\n  ${words} accessor x: number;\n}\n`;
		expect((firstOf(source) as { readonly members: readonly unknown[] }).members[0]).toEqual({ $path: path, attributes: [], name: 'x', type: 'number' });
		expect(roundTrip(source)).toBe(source);
	});

	it.each(['private #x', 'abstract #x', 'private accessor #x', 'abstract accessor #x', 'private abstract accessor #x'])('keeps every word of `%s`, which the parser takes and typescript refuses', (member) => {
		const source = `abstract class A {\n  ${member}: number;\n}\n`;
		expect(roundTrip(source)).toBe(source);
	});

	it('keeps a private name whole where no modifier of its holder writes its #, and reads it as the modifier where one does', () => {
		for (const source of ['class C {\n  #x = 1;\n  f(o) {\n    return #x in o;\n  }\n}\n', 'class C {\n  #x = 1;\n  f() {\n    let y: typeof this.#x;\n  }\n}\n']) {
			const carried: unknown[] = [];
			runtime.read(runtime.engine.parse(source), (_, carry) => carried.push(carry));
			expect(carried, source).toEqual([{ reason: 'unclaimed' }]);
			expect(roundTrip(source)).toBe(source);
		}
		expect(firstOf('let y = this.#x;')).toMatchObject({ declarators: [{ value: { $path: 'expression.member', $modifiers: ['privateName'], object: 'this', property: 'x' } }] });
		expect(roundTrip('let y = this.#x;')).toBe('let y = this.#x;\n');
	});

	it('carries the node a parser-inserted token sits in, so its rebuild writes no token the source lacks', () => {
		for (const [source, rendered] of [
			["let x: import('a').b();", "let x: import('a').b ();\n"],
			['export class A { set y() {} }\n', 'export class A {\n  set y() {}\n}\n'],
			['export class A { set y(a = 1) {} }\n', 'export class A {\n  set y(a = 1) {}\n}\n']
		] as const) {
			const carried: unknown[] = [];
			runtime.read(runtime.engine.parse(source), (_, carry) => carried.push(carry));
			expect(carried, source).toEqual([{ reason: 'error' }]);
			expect(roundTrip(source)).toBe(rendered);
		}
	});

	it('carries a typeof operand typescript does not accept: an optional chain no claim reads, a call the grammar rejects', () => {
		for (const [source, carry, rendered] of [
			['let h: typeof a?.b;', 'unclaimed', 'let h: typeof a?.b;\n'],
			['let g: typeof a.b();', 'error', 'let g: typeof a.b ();\n']
		] as const) {
			const carried: unknown[] = [];
			runtime.read(runtime.engine.parse(source), (_, held) => carried.push(held));
			expect(carried, source).toEqual([{ reason: carry }]);
			expect(roundTrip(source)).toBe(rendered);
		}
	});

	it('reads the return type of an arrow function, and builds it back', () => {
		const source = 'const f = (x): number => x;';
		expect(firstOf(source)).toMatchObject({ declarators: [{ value: { $path: 'expression.lambda', returnType: 'number' } }] });
		expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('reads the type parameters of an arrow function', () => {
		const source = 'const f = <T>(x: T) => x;';
		expect(firstOf(source)).toMatchObject({ declarators: [{ value: { $path: 'expression.lambda', typeParameters: [{ $path: 'declaration.type_parameter', name: 'T' }] } }] });
		expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it("reads a hash-bang line as the file's shebang text, and builds it back", () => {
		const source = '#!/usr/bin/env node\nlet x = 1;\n';
		expect(read(source)).toMatchObject({ $path: 'file', shebang: '/usr/bin/env node' });
		expect(roundTrip(source)).toBe(source);
	});

	it('reads an instantiation by its function, as rust does, in an expression and in a type query, and builds each back', () => {
		const instantiation = { $path: 'expression.instantiation', function: 'f', typeArguments: ['T'] };
		expect(firstOf('f<T>;')).toMatchObject(instantiation);
		expect(firstOf('type X = typeof f<T>;')).toMatchObject({ value: { $path: 'type.expression.unary.typeof', expression: instantiation } });
		expect(roundTrip('f<T>;')).toBe('f<T>;\n');
		expect(roundTrip('type X = typeof f<T>;')).toBe('type X = typeof f<T>;\n');
	});

	it.each(['private', 'protected', 'public'])('keeps a receiver whole that states %s, which no receiver slot holds, and builds it back as written', (modifier) => {
		const source = `class K { m(${modifier} this: K) {} }`;
		const carries: unknown[] = [];
		runtime.read(runtime.engine.parse(source), (_, carry) => carries.push(carry));
		expect(carries).toEqual([{ reason: 'unread', slot: 'accessibilityModifier' }]);
		expect(roundTrip(source)).toBe(`class K {\n  m(${modifier} this: K) {}\n}\n`);
	});

	it.each(['a + b;', '-a;', 'a.f(x);', 'a in b;', 'import type X from "m";', 'class K { m(this: K) {} }'])('carries nothing for %j, whose tokens its own entry reads or tests', (source) => {
		const carries: unknown[] = [];
		runtime.read(runtime.engine.parse(source), (_, carry) => carries.push(carry));
		expect(carries).toEqual([]);
	});

	it.each([
		['class C implements A, B {}', 'implements', ['A', 'B']],
		['class C implements A {}', 'implements', ['A']],
		['interface I extends A, B {}', 'extends', ['A', 'B']],
		['interface I extends A {}', 'extends', ['A']]
	])('reads the heritage of %j as a list, one type or many, and builds it back', (source, slot, types) => {
		expect((firstOf(source) as Read)[slot]).toEqual(types);
		expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('reads the implements of a class expression as a list', () => {
		expect(((firstOf('const c = class implements A, B {};') as Read).declarators as readonly Read[])[0]!.value).toMatchObject({ $path: 'expression.class', implements: ['A', 'B'] });
		expect(roundTrip('const c = class implements A, B {};')).toBe('const c = class implements A, B {};\n');
	});

	it('builds a destructuring declarator at the root as the declarator, which holds every slot a for binding holds', () => {
		const declarator = ((firstOf('let { a } = b;') as Read).declarators as readonly Read[])[0]!;
		expect(declarator.$path).toBe('declaration.variable.pattern');
		const { value: _value, ...bare } = declarator;
		for (const structure of [declarator, bare as Read]) expect(runtime.read(runtime.build(structure) as never)).toEqual(structure);
	});
});

describe.each(['arena', 'object'] as const)('a receiver slot builds the receiver path, in %s storage', (nodeStorage) => {
	it("refuses a parameter named this, and builds the receiver path", async () => {
		const runtime = await portableOn(await createEngine(typescript, { api: 'strict', verifyStructure: 'runtime', nodeStorage }));
		const source = 'function f(this: T, x: number) {}';
		const fn = (runtime.read(runtime.engine.parse(`${source}\n`)) as { readonly statements: readonly Read[] }).statements[0]!;
		const built = (receiver: object): string => String(runtime.engine.render(runtime.build({ ...fn, receiver } as never) as never));
		expect(() => built({ $path: 'declaration.parameter', name: 'this', type: 'T' })).toThrow('declaration.function.receiver takes no declaration.parameter');
		expect(built({ $path: 'declaration.parameter.receiver', type: 'T' })).toBe(source);
	});

	it('refuses a parameter named this in the parameter list, naming the receiver slot it builds in', async () => {
		const runtime = await portableOn(await createEngine(typescript, { api: 'strict', verifyStructure: 'runtime', nodeStorage }));
		const fn = (runtime.read(runtime.engine.parse('function f(x: number) {}\n')) as { readonly statements: readonly Read[] }).statements[0]!;
		const parameters = [...(fn.parameters as readonly Read[]), { $path: 'declaration.parameter', name: 'this', type: 'T' }];
		expect(() => runtime.build({ ...fn, parameters } as never)).toThrow(`portable build: declaration.parameter's name "this" builds only in its holder's receiver slot`);
	});
});
