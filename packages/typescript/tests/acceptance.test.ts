import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const ts = await createEngine(typescript);

const errorsOf = (source: string): readonly unknown[] => ts.parse(source).$errors;

describe('accessor arity', () => {
	it.each([
		['getter with a parameter (class)', 'export class A { get x(a: number): number { return a; } }\n'],
		['setter with no parameter (class)', 'export class A { set y() {} }\n'],
		['setter with two parameters', 'export class A { set y(a: number, b: number) {} }\n'],
		['setter with a rest parameter', 'export class A { set y(...a: number[]) {} }\n'],
		['setter with an optional parameter', 'export class A { set y(a?: number) {} }\n'],
		['setter parameter with an initializer', 'export class A { set y(a = 1) {} }\n'],
		['getter with a parameter (object literal)', 'export const o = { get x(a: number) { return a; } };\n'],
		['setter with no parameter (object literal)', 'export const o = { set y() {} };\n'],
		['getter with a parameter (interface)', 'export interface I { get x(a: number): number }\n'],
		['getter with type parameters', 'export class A { get x<T>(): number { return 1; } }\n'],
		['setter with a return type', 'export class A { set x(v: number): void {} }\n'],
		['async getter', 'export class A { async get x() { return 1; } }\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		['getter', 'export class A { get x() {} }\n'],
		['getter with a return type', 'export class A { get x(): number { return 1; } }\n'],
		['setter with a destructuring parameter', 'export class A { set x({ a }) {} }\n'],
		['setter with a typed parameter', 'export class A { set x(v: number) {} }\n'],
		['async generator method', 'export class A { async *m() {} }\n'],
		['method named get', 'export class A { get?() {} }\n'],
		['static getter', 'export class A { static get x() { return 1; } }\n'],
		['object literal accessors', 'export const o = { get x() { return 1; }, set x(v) {} };\n'],
		['interface accessors', 'export interface I { get x(): number; set x(v: number); }\n'],
		['abstract accessors', 'export abstract class A { abstract get x(): number; abstract set x(v: number); }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('class accessor modifiers', () => {
	it.each([
		['optional getter', 'export class A { get x?() {} }\n'],
		['readonly getter', 'export class A { readonly get x() {} }\n'],
		['declare accessor', 'export class A { declare accessor x: number }\n'],
		['readonly accessor', 'export class A { readonly accessor x: number }\n'],
		['optional accessor', 'export class A { accessor x?: number }\n'],
		['definite accessor with an initializer', 'export class A { accessor x!: number = 1 }\n'],
		['definite accessor without a type', 'export class A { accessor x! }\n'],
		['static definite accessor', 'export class A { static accessor x!: number }\n'],
		['abstract definite accessor', 'export abstract class A { abstract accessor x!: number }\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		['abstract accessor in an abstract class', 'export abstract class A { abstract accessor x: number }\n'],
		['static accessor with an initializer', 'export class A { static accessor y = 1 }\n'],
		['private override accessor', 'export class B {}\nexport class A extends B { private override accessor x = 1 }\n'],
		['accessor with a definite assignment assertion', 'export class A { accessor x!: number }\n'],
		['private accessor with a definite assignment assertion', 'export class A { private accessor x!: number }\n'],
		[
			'private override accessor with a definite assignment assertion',
			'export class B {}\nexport class A extends B { private override accessor x!: number }\n'
		],
		// TS1243 (`static` with `abstract`) is a checker error, not a parse error: the grammar is context-free and the builder exclusions refuse it.
		['static abstract accessor', 'export abstract class A { static abstract accessor x: number }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it("parses a setter's parameter as a setter_parameter", () => {
		const found = [
			...ts.parse('export class A { set x(v: number) {} }\n').$query().$descendants.ofType(ts.kinds.SetterParameter)
		];
		expect(found).toHaveLength(1);
	});
});

describe('using, import and export in a case clause', () => {
	it.each([
		['using declaration in a case clause', 'switch (x) { case 1: using d = f(); }\n'],
		['export in a case clause', 'switch (x) { case 1: export const y = 1; }\n'],
		['import in a case clause', "switch (x) { case 1: import y from 'z'; }\n"],
		['await using declaration in a default clause', 'switch (x) { default: await using d = f(); }\n'],
		['export in a default clause', 'switch (x) { default: export const y = 1; }\n'],
		['import in a default clause', "switch (x) { default: import y from 'z'; }\n"],
		['import alias in a case clause', 'switch (x) { case 1: import y = N.x; }\n'],
		['import alias in a default clause', 'switch (x) { default: import y = N.x; }\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		['using declaration in a block in a case clause', 'switch (x) { case 1: { using d = f(); } }\n'],
		['using declaration in an if body in a case clause', 'switch (x) { case 1: if (x) { using d = f(); } }\n'],
		['lexical declaration in a case clause', 'switch (x) { case 1: let y = 1; }\n'],
		['import alias at the top level', 'import y = N.x;\n'],
		['import alias in a namespace', 'namespace M { import y = N.x; }\n'],
		['exported import alias', 'export import y = N.x;\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('a declaration tsc refuses after declare', () => {
	it.each([["Flow's declaration of a module's exports", 'declare module.exports: number;\n']])(
		'rejects %s',
		(_, source) => {
			expect(errorsOf(source)).not.toEqual([]);
		}
	);

	it.each([
		['an ambient module', "declare module 'm' {}\n"],
		['an ambient global', 'declare global {}\n'],
		['an assignment to module.exports', 'module.exports = x;\n'],
		['an ambient constant named exports', 'declare const exports: { foo: string };\n'],
		['an ambient variable named module', 'declare var module: { exports: number };\n']
	])('accepts %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe("Flow's type cast", () => {
	it('rejects a type annotation in a parenthesized expression', () => {
		expect(errorsOf('(x: any);\n')).not.toEqual([]);
	});

	it.each([
		['a cast with as', '(x as any);\n'],
		['a sequence in parentheses', '(a, b);\n'],
		["an arrow function's typed parameter", '(x: any) => x;\n'],
		['a conditional whose consequence stands in parentheses', 'a ? (b) : c;\n']
	])('accepts %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('declarations in a one-statement body', () => {
	it.each([
		['const declaration as an if body', 'if (x) const y = 1;\n'],
		['using declaration as an if body', 'if (x) using d = f();\n'],
		['type alias as an if body', 'if (x) type T = number;\n'],
		['interface as an if body', 'if (x) interface I {}\n'],
		['namespace as an if body', 'if (x) namespace N {}\n'],
		['module as an if body', 'if (x) module M {}\n'],
		['ambient declaration as an if body', 'if (x) declare const y: number;\n'],
		['import alias as an if body', 'if (x) import A = B;\n'],
		['export as an if body', 'if (x) export const y = 1;\n'],
		['import as an if body', "if (x) import y from 'z';\n"],
		['empty statement as an if body', 'if (x);\n'],
		['empty statement as an if body before an else', 'if (x); else {}\n'],
		['empty statement as an else-if body', 'if (x) {} else if (x);\n'],
		['const declaration as an else body', 'if (x) {} else const y = 1;\n'],
		['const declaration as a for body', 'for (;;) const y = 1;\n'],
		['const declaration as a for-of body', 'for (const k of [1]) const y = 1;\n'],
		['const declaration as a for-in body', 'for (const k in o) const y = 1;\n'],
		['const declaration as a while body', 'while (x) const y = 1;\n'],
		['const declaration as a do body', 'do const y = 1; while (x);\n'],
		['const declaration as a with body', 'with (o) const y = 1;\n'],
		['using declaration after a label', 'L: using d = f();\n'],
		['var declaration after a label', 'L: var y = 1;\n'],
		['exported using declaration', 'export using d = f();\n'],
		['exported await using declaration', 'export await using d = f();\n'],
		['default-exported using declaration', 'export default using d = f();\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	const labelledStatement = (source: string) => {
		const [label] = [...ts.parse(source).$query().$descendants.ofType(ts.kinds.LabeledStatement)];
		return [...label!.$query().$children.ofType(ts.kinds.ExpressionStatement)][0]!;
	};

	it('reads a labelled function as an expression statement holding a function expression, since the grammar has no expression statement lookahead', () => {
		expect(errorsOf('L: function g() {}\n')).toEqual([]);
		expect([
			...labelledStatement('L: function g() {}\n').$query().$children.ofType(ts.kinds.FunctionExpression)
		]).toHaveLength(1);
	});

	it('reads a labelled class as an expression statement holding a class expression, since the grammar has no expression statement lookahead', () => {
		expect(errorsOf('L: class C {}\n')).toEqual([]);
		expect([...labelledStatement('L: class C {}\n').$query().$children.ofType(ts.kinds.Class)]).toHaveLength(1);
	});

	it.each([
		['var declaration as an if body', 'if (x) var y = 1;\n'],
		['function declaration as an if body', 'if (x) function g() {}\n'],
		['class declaration as an if body', 'if (x) class C {}\n'],
		['enum as an if body', 'if (x) enum E { A }\n'],
		['block holding a const declaration as an if body', 'if (x) { const y = 1; }\n'],
		['labelled statement as an if body', 'if (x) L: f();\n'],
		['labelled block holding a const declaration', 'L: { const y = 1; }\n'],
		['exported const declaration', 'export const y = 1;\n'],
		['default-exported class', 'export default class {}\n'],
		['exported import alias', 'export import A = B;\n'],
		['exported const declaration in a namespace', 'namespace N { export const y = 1; }\n'],
		['empty block as an if body', 'if (x) {}\n'],
		['empty statement as an else body', 'if (x) {} else;\n'],
		['empty statement as a for body', 'for (;;);\n'],
		['empty statement as a while body', 'while (x);\n'],
		['empty statement as a do body', 'do; while (x);\n'],
		['empty statement after a label', 'L: ;\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('members of an object type and an interface body', () => {
	it.each([
		['export statement in an interface body', 'interface I { export const x = 1 }\n'],
		['export statement in an object type', 'type T = { export * from "m"; };\n'],
		['exported default in an object type', 'type T = { export default 1; };\n'],
		["Flow's exact object type", 'type A = {| a: 1 |};\n'],
		["Flow's exact interface body", 'interface I {| a: 1 |}\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		['member named export', 'interface I { export: number; export(): void }\n'],
		['accessor named export', 'type T = { get export(): number };\n'],
		['union of object types', 'type A = { a: 1 }|{ b: 2 };\n'],
		['exported interface', 'export interface I { x: number }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('members on their own lines', () => {
	it.each([
		['type arguments after a line break in a member', 'type T = {\n  x: Array\n  <number>\n};\n'],
		['type arguments after a line break in a type alias', 'type A = Array\n<number>;\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		['generic call signatures', 'interface I {\n  <T>(x: T): T\n  <U>(y: U): U\n}\n'],
		['generic call signature after a property', 'type T = {\n  x: number\n  <B>(y: B): B\n};\n'],
		['generic call signature after a construct signature', 'type T = {\n  new (): Date\n  <B>(y: B): B\n};\n'],
		['method whose parameters start a line', 'class C {\n  m\n  (x: number) {}\n}\n'],
		['comparison across lines', 'x = a\n<b;\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('bigint', () => {
	it.each([['type arguments on bigint', 'type T = bigint<string>;\n']])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		[
			'bigint as every name',
			'function f(bigint: bigint): bigint { return bigint; }\nlet y = { bigint: 1n };\ntype T = [bigint: string, bigint?: bigint];\n'
		],
		['namespace named bigint', 'namespace bigint { export type A = 1 }\nlet x: bigint.A;\n'],
		['interface that extends bigint', 'interface I extends bigint {}\n'],
		['assertion before a comparison', 'x = y as bigint < 1;\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('names spelled type, as and from', () => {
	it.each([['type-only default import and a missing name', 'import type T, from "m";\n']])(
		'rejects the %s',
		(_, source) => {
			expect(errorsOf(source)).not.toEqual([]);
		}
	);

	it.each([
		['exported type', 'export { type } from "m";\n'],
		['exported type under another name', 'export { type as x } from "m";\n'],
		['exported type as as', 'export { type as as } from "m";\n'],
		['type-only export of as', 'export { type as as as } from "m";\n'],
		['type among other names', 'export { type, x } from "m";\n'],
		['type-only import of as', 'import { type as } from "m";\n'],
		['type-only import of as under a name', 'import { type as as x } from "m";\n'],
		['type-only default import of from', 'import type from from "m";\n'],
		['import alias named type', 'import type = N.x;\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('variance of a type parameter', () => {
	it.each([
		['out before in', 'interface I<out in T> {}\n'],
		['in twice', 'interface I<in in T> {}\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		['in, out and both', 'interface I<in T, out U, in out V> {}\n'],
		[
			'variance with const, a constraint and a default',
			'class C<const in T extends A, out U = B> {}\nclass D<in const T, const out U> {}\n'
		],
		['type parameter named out', 'interface I<out, T = out> {}\n'],
		['type parameter named out that is out', 'interface I<in out out> {}\n'],
		['mapped type', 'type M<T> = { [K in keyof T]: T[K] };\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it('is part of the parameter it stands on', () => {
		const query = ts.parse('interface I<in T, out U, in out V, out /* a name follows */ W, out element> {}\n').$query();
		const parameters = [...query.$descendants.ofType(ts.kinds.TypeParameter)].map((parameter) => String(parameter));
		expect(parameters).toEqual(['in T', 'out U', 'in out V', 'out /* a name follows */ W', 'out element']);
	});
});

describe('global in a declared module', () => {
	it.each([
		['global at the top level', 'global { let x: number; }\n'],
		['global in a namespace', 'namespace N { global { let x: number; } }\n'],
		['global in a function', 'function f() { global { let x: number; } }\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		['global in a declared module', 'declare module "m" { global { let x: number; } }\n'],
		[
			'global beside an import and an export',
			'declare module "m" {\n  import a from "b";\n  global {\n    interface A {}\n  }\n  export { a };\n}\n'
		],
		['members named global', 'declare module "m" { let global: number; interface A { global: number } }\n'],
		['declare global', 'declare global { let x: number; }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('type arguments before an operator', () => {
	it.each([
		['greater than', 'a<T> > b;\n'],
		['at least', 'a<T> >= b;\n'],
		['shift', 'a<T> >> b;\n'],
		['unsigned shift', 'a<T> >>> b;\n'],
		['less than', 'a<T> < b;\n'],
		['greater than after new', 'new A<T> > b;\n'],
		['greater than on the next line', 'a<T>\n> b;\n'],
		['greater than after a member', 'a.b<T> > c;\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		['equality', 'a<T> == b;\n'],
		['logical and', 'a<T> && b;\n'],
		['addition', 'a<T> + b;\n'],
		['at most', 'a<T> <= b;\n'],
		['left shift', 'a<T> << b;\n'],
		['call', 'a<T>(b);\n'],
		['end of the statement', 'x = a<T>;\n'],
		['parentheses', '(a<T>) > b;\n'],
		['arguments', 'new A<T>() > b;\n'],
		['comparison with a shift', 'a<T>> b;\nnew A<T>>> b;\n'],
		['nested type arguments', 'x = a<b<c>>;\n'],
		['loop bound', 'for (let i = 0; i < n >> 1; i++) {}\n'],
		['two comparisons as arguments', 'f(a < b, c > d);\n'],
		['assertion', 'x as B<T> > c;\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('this as a parameter', () => {
	it.each([
		['arrow function', 'let f = (this: string) => 1;\n'],
		['async arrow function', 'let f = async (this: string, b: number) => 1;\n'],
		['generic arrow function', 'let f = <T>(this: T) => 1;\n'],
		['construct signature', 'interface I { new (this: string): I }\n'],
		['constructor type', 'type F = new (this: string) => string;\n'],
		['optional parameter', 'function f(this?: string) {}\n'],
		['optional parameter of a function type', 'type F = (this?: string) => void;\n'],
		['constructor', 'class C { constructor(this: C) {} }\n'],
		['constructor signature', 'declare class C { constructor(this: C); }\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		['function', 'function f(this: string) {}\nlet g = function (this: string) {};\n'],
		['method', 'class C { m(this: C) {} }\nlet o = { m(this: string) {}, constructor(this: string) {} };\n'],
		['function type', 'type F = (this: string) => void;\n'],
		['call and method signatures', 'interface I { (this: string): void; m(this: string): void }\n'],
		['this in the body of an arrow function', 'let f = (a: number) => this;\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('the constructor of a class', () => {
	it.each([
		['field named constructor', 'class C { constructor: Function }\n'],
		['field named constructor with a value', 'class C { constructor = 1 }\n'],
		['optional constructor', 'class C { constructor?() {} }\n'],
		['type parameters', 'class C { constructor<T>() {} }\n'],
		['return type', 'class C { constructor(): void {} }\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		['parameter properties', 'class C { constructor(private a: string, readonly b?: number) {} }\n'],
		['overloads', 'class C { constructor(a: string); constructor(a?: string) {} }\n'],
		['ambient constructor', 'declare class C { private constructor(); }\n'],
		['parameters on the next line', 'class C {\n  constructor\n  () {}\n}\n'],
		[
			'other members named constructor',
			'interface I { constructor: Function }\nlet o = { constructor: 1 };\nx.constructor = 1;\n'
		]
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('a line break before a word that starts with `in`', () => {
	it.each([
		['members of a type', 'interface I {\n  a: string\n  in_x: number\n  in1: number\n  instanceof_x: number\n}\n'],
		['type members named `in` and `instanceof`', 'interface I {\n  a: string\n  in: number\n  instanceof: number\n}\n'],
		['class members', 'class C {\n  a = 1\n  in_x = 2\n  b: number\n  in = 3\n  m(): void\n  instanceof() {}\n}\n'],
		['statements', 'a\nin_x = 1\nb\ninstanceof1()\n'],
		['operators', 'x = a\nin b\ny = a\ninstanceof b\n'],
		['headers of loops', 'for (let x\nin y) {}\nfor (var x\nin y) {}\nfor (x\nin y) {}\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([['field named `in` after a value', 'class C {\n  a = 1\n  in = 2\n}\n']])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});

describe('a line break where none may be', () => {
	it.each([
		['before the arrow of a list', 'const f = (a)\n=> a;\n'],
		['before the arrow of an empty list', 'const f = ()\n=> a;\n'],
		['before the arrow of a name', 'const f = a\n=> a;\n'],
		['before the arrow of an async function', 'const f = async (a)\n=> a;\n'],
		['before the arrow after a return type', 'const f = (a): T\n=> a;\n'],
		['in a comment before the arrow', 'const f = (a) /*\n*/ => a;\n'],
		['after a comment before the arrow', 'const f = (a) // b\n=> a;\n'],
		['after `throw`', 'throw\nx;\n'],
		['after `throw`, before a parenthesis', 'throw\n(x);\n'],
		['after `throw`, before a template', 'throw\n`x`;\n']
	])('rejects the one %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});

	it.each([
		['after an arrow', 'const f = (a) =>\n  a;\n'],
		['before a return type', 'const f = (a)\n: T => a;\n'],
		[
			'before the arrow of a function type',
			'type F = (a: A)\n=> T;\ntype G = (a)\n=> T;\nlet x: ()\n=> T;\ntype H = new (a)\n=> T;\n'
		],
		['inside a thrown value', 'throw a\n  .b(\n    c\n  );\n'],
		['after `return`', 'function f() {\n  return\n  +x;\n  return\n  `x`;\n  return\n  /x/;\n}\n']
	])('accepts the one %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});
});

describe('`export` and `new`, which name nothing', () => {
	it.each([
		['exports whose rest is on the next line', 'export\nfunction f() {}\nexport\n{ a };\nexport\ndefault 1;\n'],
		['constructions whose name is on the next line', 'x = new\nA();\nnew\nA();\n'],
		[
			'properties with these names',
			'x.export.new;\ny = { export: 1, new: 2 };\nclass A {\n  export() {}\n  new() {}\n}\n'
		]
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([
		['value `export`', 'x = export;\n'],
		['value `new`', 'x = new;\n'],
		['label `new`', 'new: x;\n'],
		['label `export`', 'export: x;\n'],
		['target `export`', '[export] = y;\n'],
		['updated target `new`', 'new += 1;\n'],
		['parameter `export`', 'x = export => 1;\n'],
		['loop variable `new`', 'for (new of x) {}\n'],
		['index parameter `export`', 'type T = { [export: string]: A };\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});
