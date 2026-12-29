import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn, sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path?: string; readonly [slot: string]: unknown };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

type TypeList = { types(): readonly unknown[]; readonly $with: { types(...types: readonly unknown[]): { $render(): unknown } } };
type Queried = { $query(): { readonly $descendants: { ofType(kind: number): Iterable<TypeList> } } };

const readsAt = (value: unknown, path: string, found: Read[] = []): Read[] => {
	if (Array.isArray(value)) for (const item of value) readsAt(item, path, found);
	else if (value !== null && typeof value === 'object' && !('$type' in value)) {
		if ((value as Read).$path === path) found.push(value as Read);
		for (const member of Object.values(value)) readsAt(member, path, found);
	}
	return found;
};

const integer = { $path: 'literal.number.integer' };
const mappedK = { $path: 'type.declaration.type_parameter', name: 'K', bounds: { $path: 'type.expression.unary.keyof', type: 'T' } };

const rows: ReadonlyArray<readonly [row: string, source: string, path: string, read: Record<string, unknown>, gone: readonly string[]]> = [
	['N16', 'type A = T extends string ? 1 : 2;\n', 'type.expression.conditional', { checkType: 'T', extendsType: 'string' }, ['left', 'right']],
	['N17', 'class C {\n  declare x: number;\n}\n', 'declaration.member.field', { $modifiers: ['ambient'] }, ['$flags']],
	['N18', 'type A = T["a"];\n', 'type.expression.subscript', { objectType: 'T', indexType: { $path: 'literal.string' } }, ['type']],
	['N19', 'type A = keyof T;\n', 'type.expression.unary.keyof', { type: 'T' }, []],
	['N27', 'type A = readonly string[];\n', 'type.expression.unary.readonly', { type: { $path: 'type.expression.collection.list' } }, []],
	['N20', 'export { a as b };\n', 'statement.export', { names: [{ $path: 'declaration.export.specifier', local: 'a', name: 'b' }] }, ['exportClause', 'exportSpecifiers']],
	['N21', 'export * as ns from "m";\n', 'declaration.export.namespace', { name: 'ns' }, ['moduleExportName']],
	['N22', 'let [a = 1] = x;\n', 'pattern.expression.assignment', { name: 'a', default: integer }, ['left', 'right']],
	['N22', 'let { a = 1 } = x;\n', 'pattern.expression.assignment', { name: 'a', default: integer }, ['left', 'right']],
	['N24', 'import j from "a" assert { type: "json" };\n', 'clause.import.attributes.legacy', { elements: [{ $path: 'element.pair' }] }, ['attributeKind', 'operator']],
	['N24', 'import j from "a" with { type: "json" };\n', 'clause.import.attributes', { elements: [{ $path: 'element.pair' }] }, ['attributeKind', 'operator']],
	['N25', 'import j from "a" with { type: "json" };\n', 'statement.import', { attributes: { $path: 'clause.import.attributes' } }, ['importAttribute']],
	['N29', 'class C {\n  accessor x = 1;\n}\n', 'declaration.member.property', { name: 'x', value: integer }, ['accessor']],
	['N29', 'class C {\n  x = 1;\n}\n', 'declaration.member.field', { name: 'x', value: integer }, ['accessor']],
	['U1', 'type A = string[];\n', 'type.expression.collection.list', { element: 'string' }, ['type']],
	['U3', 'type A = [string, number];\n', 'type.expression.collection.tuple', { elements: ['string', 'number'] }, ['tupleTypeMembers']],
	['U5', 'class C {\n  x?: number;\n}\n', 'declaration.member.field.optional', { name: 'x', type: 'number' }, ['optionality', '$flags']],
	['U5', 'class C {\n  x!: number;\n}\n', 'declaration.member.field.definite', { name: 'x', type: 'number' }, ['optionality', '$flags']],
	['U5', 'class C {\n  private x?: number;\n}\n', 'declaration.member.field.optional.private', { name: 'x', type: 'number' }, ['optionality', '$modifiers']],
	['U5', 'class C {\n  protected x?: number;\n}\n', 'declaration.member.field.optional.protected', { name: 'x', type: 'number' }, ['optionality', '$modifiers']],
	['U5', 'class C {\n  public x?: number;\n}\n', 'declaration.member.field.optional.public', { name: 'x', type: 'number' }, ['optionality', '$modifiers']],
	['U5', 'class C {\n  private x!: number;\n}\n', 'declaration.member.field.definite.private', { name: 'x', type: 'number' }, ['optionality', '$modifiers']],
	['U5', 'class C {\n  protected x!: number;\n}\n', 'declaration.member.field.definite.protected', { name: 'x', type: 'number' }, ['optionality', '$modifiers']],
	['U5', 'class C {\n  public x!: number;\n}\n', 'declaration.member.field.definite.public', { name: 'x', type: 'number' }, ['optionality', '$modifiers']],
	['U5', 'class C {\n  accessor x!: number;\n}\n', 'declaration.member.property.definite', { name: 'x', type: 'number' }, ['operator', '$modifiers']],
	['U5', 'class C {\n  private accessor x!: number;\n}\n', 'declaration.member.property.definite.private', { name: 'x', type: 'number' }, ['operator', '$modifiers']],
	['U5', 'class C {\n  protected accessor x!: number;\n}\n', 'declaration.member.property.definite.protected', { name: 'x', type: 'number' }, ['operator', '$modifiers']],
	['U5', 'class C {\n  public accessor x!: number;\n}\n', 'declaration.member.property.definite.public', { name: 'x', type: 'number' }, ['operator', '$modifiers']],
	['C5', 'function f<T = {}>() {}\n', 'declaration.type_parameter', { name: 'T', default: { $path: 'type.expression.collection.object' } }, []],
	['H11', 'type T = [a: A, b?: B];\n', 'type.element.tuple.member.optional', { name: 'b', type: 'B' }, []],
	['H11', 'type T = [A, B?];\n', 'type.element.tuple.member.optional', { type: 'B' }, ['name']],
	['C6', 'type M = {\n  [K in keyof T]: T[K];\n};\n', 'type.expression.comprehension.map', { typeParameter: mappedK, type: { $path: 'type.expression.subscript' } }, ['mappedTypeClause', 'members', '$flags']],
	['C6', 'type M = {\n  -readonly [K in keyof T as N]-?: T[K];\n};\n', 'type.expression.comprehension.map.mutable.required', { typeParameter: mappedK, nameType: 'N', type: { $path: 'type.expression.subscript' } }, ['mappedTypeClause', 'sign', '$flags']],
	['C6', 'type M = {\n  readonly [P in B]: E;\n};\n', 'type.expression.comprehension.map.readonly', { typeParameter: { $path: 'type.declaration.type_parameter', name: 'P', bounds: 'B' }, type: 'E' }, []],
	['C6', 'type M = {\n  readonly [P in B | C]: E;\n};\n', 'type.expression.comprehension.map.readonly', { typeParameter: { $path: 'type.declaration.type_parameter', name: 'P', bounds: { $path: 'type.expression.binary.logical.or' } }, type: 'E' }, []],
	['C6', 'type M = {\n  readonly [P in "a" | "b"]: E;\n};\n', 'type.expression.comprehension.map.readonly', { typeParameter: { $path: 'type.declaration.type_parameter', name: 'P', bounds: { $path: 'type.expression.binary.logical.or' } }, type: 'E' }, []],
	['C6', 'type M = {\n  readonly [P in B[number]]: E;\n};\n', 'type.expression.comprehension.map.readonly', { typeParameter: { $path: 'type.declaration.type_parameter', name: 'P', bounds: { $path: 'type.expression.subscript' } }, type: 'E' }, []],
	['C6', 'type M = {\n  readonly [P in B<C>]: E;\n};\n', 'type.expression.comprehension.map.readonly', { typeParameter: { $path: 'type.declaration.type_parameter', name: 'P', bounds: { $path: 'type.expression.instantiation' } }, type: 'E' }, []],
	['C6', 'type M = {\n  readonly [P in B]?: E;\n};\n', 'type.expression.comprehension.map.readonly.optional', { typeParameter: { name: 'P', bounds: 'B' }, type: 'E' }, []],
	['C6', 'type M = {\n  readonly [P in B as F]: E;\n};\n', 'type.expression.comprehension.map.readonly', { typeParameter: { name: 'P', bounds: 'B' }, nameType: 'F', type: 'E' }, []],
	['C6', 'type M = {\n  readonly [K in keyof T]?: T[K];\n};\n', 'type.expression.comprehension.map.readonly.optional', { typeParameter: mappedK, type: { $path: 'type.expression.subscript' } }, ['mappedTypeClause', '$flags']],
	['C8', 'import "y";\n', 'statement.import', { module: { $path: 'literal.string' } }, ['moduleSpecifier', 'source']],
	['C9', 'import j from "a" with { type: "json" };\n', 'clause.import.attributes', { elements: [{ $path: 'element.pair', key: 'type' }] }, ['object']],
	['C12', 'function f(x): asserts x is string {}\n', 'type.predicate', { parameter: 'x', type: 'string', $modifiers: ['asserts'] }, ['content', '$flags', 'name']],
	['C12', 'function f(x): asserts x {}\n', 'type.predicate', { parameter: 'x', $modifiers: ['asserts'] }, ['content', 'type', '$flags', 'name']],
	['C12', 'function f(x): x is string {}\n', 'type.predicate', { parameter: 'x', type: 'string' }, ['$modifiers', '$flags', 'name']],
	['C13', 'declare function f(): void;\n', 'file', { statements: [{ $path: 'declaration.function.signature', name: 'f', $modifiers: ['ambient'] }] }, []],
	['Y27', 'let y = <A>x;\n', 'expression.cast.assertion.angle_bracket', { type: 'A', expression: 'x' }, ['typeArguments']],
	['Y24', 'export { a as enum };\n', 'declaration.export.specifier', { local: 'a', name: 'enum' }, ['alias']],
	['Y24', 'export { a as class };\n', 'declaration.export.specifier', { local: 'a', name: 'class' }, ['alias']],
	['Y24', 'export { enum } from "m";\n', 'declaration.export.specifier', { name: 'enum' }, []],
	['Y24', 'import { enum as a } from "m";\n', 'declaration.import.specifier', { export: 'enum', name: 'a' }, []],
	['Y24', 'import { class as a } from "m";\n', 'declaration.import.specifier', { export: 'class', name: 'a' }, []],
	['Y24', 'export * as class from "m";\n', 'declaration.export.namespace', { name: 'class' }, []],
	['Y24', 'x.enum = 1;\n', 'expression.member', { object: 'x', property: 'enum' }, []],
	['Y24', 'class C {\n  enum = 1;\n}\n', 'declaration.member.field', { name: 'enum', value: integer }, []],
	['Y15', 'type A = B | C | D;\n', 'type.expression.binary.logical.or', { types: ['B', 'C', 'D'] }, ['left', 'right']],
	['Y15', 'type A = B & C & D;\n', 'type.expression.binary.logical.and', { types: ['B', 'C', 'D'] }, ['left', 'right']],
	['Y15', 'type A = B & C | D;\n', 'type.expression.binary.logical.or', { types: [{ $path: 'type.expression.binary.logical.and', types: ['B', 'C'] }, 'D'] }, ['left', 'right']],
	['Y15', 'type A = | B;\n', 'type.expression.binary.logical.or', { types: ['B'] }, ['left', 'right']],
	['Y15', 'type A = & B;\n', 'type.expression.binary.logical.and', { types: ['B'] }, ['left', 'right']],
	['Y15', 'let a = x as B | C | D;\n', 'type.expression.binary.logical.or', { types: ['B', 'C', 'D'] }, []],
	['Y29', 'type A = readonly B[] | C;\n', 'type.expression.binary.logical.or', { types: [{ $path: 'type.expression.unary.readonly', type: { $path: 'type.expression.collection.list', element: 'B' } }, 'C'] }, []],
	['Y29', 'type A = readonly B[] & C;\n', 'type.expression.binary.logical.and', { types: [{ $path: 'type.expression.unary.readonly' }, 'C'] }, []],
	['Y29', 'type A = new () => B | C;\n', 'type.expression.function.constructor', { type: { $path: 'type.expression.binary.logical.or', types: ['B', 'C'] } }, []],
	['Y29', 'type A = new () => B extends C ? D : E;\n', 'type.expression.function.constructor', { type: { $path: 'type.expression.conditional' } }, []],
	['Y30', 'type A = keyof readonly B[];\n', 'type.expression.unary.keyof', { type: { $path: 'type.expression.unary.readonly' } }, []],
	['Y30', 'type A<T> = T extends keyof infer U ? U : never;\n', 'type.expression.unary.keyof', { type: { $path: 'type.declaration.type_parameter', name: 'U' } }, []],
	['Y12', 'let a: import("m").x;\n', 'type.expression.call.import', { module: { $path: 'literal.string', elements: ['m'] }, qualifier: 'x' }, ['$flags', 'source']],
	['Y12', 'let a: import("m").x.y;\n', 'type.expression.call.import', { module: { $path: 'literal.string', elements: ['m'] }, qualifier: { $path: 'identifier.qualified', qualifier: 'x', name: 'y' } }, ['source']],
	['Y12', 'let a: import("m").X<string>;\n', 'type.expression.call.import', { qualifier: 'X', typeArguments: ['string'] }, []],
	['Y12', 'let a: import("m").x[];\n', 'type.expression.collection.list', { element: { $path: 'type.expression.call.import', qualifier: 'x' } }, []],
	['Y12', 'let a: import("m").default;\n', 'type.expression.call.import', { qualifier: 'default' }, []],
	['Y12', 'let a: import("m", { with: { "resolution-mode": "import" } }).x;\n', 'type.expression.call.import', { attributes: { $path: 'clause.import.attributes', elements: [{ $path: 'element.pair', key: { $path: 'literal.string' } }] }, qualifier: 'x' }, []],
	['Y12', 'type T = typeof import("m").x;\n', 'type.expression.unary.typeof', { expression: { $path: 'type.expression.call.import', qualifier: 'x' } }, []],
	['Y12', 'type T = typeof import("m").f<string>;\n', 'type.expression.unary.typeof', { expression: { $path: 'type.expression.call.import', qualifier: 'f', typeArguments: ['string'] } }, []],
	['Y12', 'type T = typeof import("m").x["k"];\n', 'type.expression.subscript', { objectType: { $path: 'type.expression.unary.typeof', expression: { $path: 'type.expression.call.import', qualifier: 'x' } } }, []],
	['Y33', 'let a: A.default;\n', 'identifier.qualified', { qualifier: 'A', name: 'default' }, []],
	['Y33', 'let a: A.in.T;\n', 'identifier.qualified', { qualifier: { $path: 'identifier.qualified', qualifier: 'A', name: 'in' }, name: 'T' }, []],
	['Y33', 'let a: A.default<B>;\n', 'type.expression.instantiation', { type: { $path: 'identifier.qualified', qualifier: 'A', name: 'default' }, typeArguments: ['B'] }, ['name']],
	['Y33', 'let a: typeof b.default;\n', 'type.expression.unary.typeof', { expression: { $path: 'identifier.qualified', qualifier: 'b', name: 'default' } }, []],
	['Y33', 'namespace a.default {}\n', 'declaration.module', { name: { $path: 'identifier.qualified', qualifier: 'a', name: 'default' } }, []],
	['Y33', 'class C implements A.default {}\n', 'declaration.type.class', { implements: [{ $path: 'identifier.qualified', qualifier: 'A', name: 'default' }] }, []],
	['Y33', 'let a: import("m").x.default;\n', 'type.expression.call.import', { qualifier: { $path: 'identifier.qualified', qualifier: 'x', name: 'default' } }, []],
	['Y33', 'let a: import("m").get.X;\n', 'type.expression.call.import', { qualifier: { $path: 'identifier.qualified', qualifier: 'get', name: 'X' } }, []],
	['Y33', 'let a: import("m").class.X;\n', 'type.expression.call.import', { qualifier: { $path: 'identifier.qualified', qualifier: 'class', name: 'X' } }, []],
	['Y33', 'let a: import("m").default.x;\n', 'type.expression.call.import', { qualifier: { $path: 'identifier.qualified', qualifier: 'default', name: 'x' } }, []],
	['Y33', 'let a: import("m").get.set.X;\n', 'type.expression.call.import', { qualifier: { $path: 'identifier.qualified', qualifier: { $path: 'identifier.qualified', qualifier: 'get', name: 'set' }, name: 'X' } }, []],
	['Y33', 'let a: typeof import("m").get.X;\n', 'type.expression.call.import', { qualifier: { $path: 'identifier.qualified', qualifier: 'get', name: 'X' } }, []],
	['Y33', 'let a: import("m").get.X<string>;\n', 'type.expression.call.import', { qualifier: { $path: 'identifier.qualified', qualifier: 'get', name: 'X' }, typeArguments: ['string'] }, []],
	['C7', '@a\nclass C {}\n', 'attribute', { path: 'a' }, ['arguments', 'expression']],
	['C7', '@a.b\nclass C {}\n', 'attribute', { path: { $path: 'identifier.qualified', qualifier: 'a', name: 'b' } }, ['arguments', 'expression']],
	['Y33', '@a.default\nclass C {}\n', 'attribute', { path: { $path: 'identifier.qualified', qualifier: 'a', name: 'default' } }, []],
	['C7', '@f(x)\nclass C {}\n', 'attribute', { path: 'f', arguments: ['x'] }, ['expression']],
	['C7', '@f()\nclass C {}\n', 'attribute', { path: 'f', arguments: [] }, ['expression']],
	['C7', '@a.b<T>(x)\nclass C {}\n', 'attribute', { path: { $path: 'identifier.qualified', qualifier: 'a', name: 'b' }, typeArguments: ['T'], arguments: ['x'] }, ['expression']],
	['C7', '@(g)\nclass C {}\n', 'attribute', { expression: 'g' }, ['path', 'arguments']],
	['C7', '@(a[0])\nclass C {}\n', 'attribute', { expression: { $path: 'expression.subscript' } }, ['path']],
	['C7', '@(a ?? b)\nclass C {}\n', 'attribute', { expression: { left: 'a', right: 'b' } }, ['path']],
	['C7', '@a\nclass C {}\n', 'declaration.type.class', { attributes: [{ $path: 'attribute', path: 'a' }] }, ['decorators']],
	['C7', 'class C {\n  @a\n  m() {}\n}\n', 'declaration.member.method', { attributes: [{ $path: 'attribute', path: 'a' }] }, ['decorators']],
	['C7', 'class C {\n  @a\n  x;\n}\n', 'declaration.member.field', { attributes: [{ $path: 'attribute', path: 'a' }] }, ['decorators']],
	['C7', 'class C {\n  @a\n  accessor x;\n}\n', 'declaration.member.property', { attributes: [{ $path: 'attribute', path: 'a' }] }, ['decorators']],
	['C7', 'class C {\n  constructor(@a x) {}\n}\n', 'declaration.parameter', { attributes: [{ $path: 'attribute', path: 'a' }] }, ['decorators']],
	['C7', 'class C {\n  constructor(@a @b() x) {}\n}\n', 'declaration.parameter', { attributes: [{ path: 'a' }, { path: 'b' }] }, ['decorators']],
	['C7', 'x = @a\nclass {};\n', 'expression.class', { attributes: [{ $path: 'attribute', path: 'a' }] }, ['decorators']],
	['C7', '@a\nexport class C {}\n', 'statement.export', { attributes: [{ $path: 'attribute', path: 'a' }] }, ['decorators']],
	['D1', 'f(x);\n', 'expression.call', { callee: 'f', arguments: ['x'] }, ['function']],
	['D1', 'o.m(x);\n', 'expression.call.member', { callee: { $path: 'expression.member', object: 'o', property: 'm' } }, ['function']],
	['D1', 'new A(x);\n', 'expression.call.construct', { callee: 'A' }, ['function']],
	['D1', 'f`a`;\n', 'expression.call.template', { callee: 'f' }, ['function']],
	['D7', 'let m: Map<K, V>;\n', 'type.expression.instantiation', { type: 'Map', typeArguments: ['K', 'V'] }, ['name']],
	['D16', 'import { a } from "m";\n', 'statement.import', { module: { $path: 'literal.string' } }, ['source']],
	['D16', 'export { a } from "m";\n', 'statement.export', { module: { $path: 'literal.string' } }, ['source']],
	['D17', 'import x = A.B;\n', 'declaration.import.alias', { name: 'x', path: { $path: 'identifier.qualified' } }, ['value', 'module']],
	['D25', 'import x = require("y");\n', 'declaration.import.alias', { name: 'x', module: { $path: 'literal.string' } }, ['moduleSpecifier', 'value', 'source', 'path', 'importClause', 'attributes']],
	['D25', 'import type x = require("y");\n', 'declaration.import.alias', { $modifiers: ['typeOnly'], name: 'x', module: { $path: 'literal.string' } }, ['path']],
	['D25', 'export import x = require("y");\n', 'declaration.import.alias', { name: 'x', module: { $path: 'literal.string' } }, ['path']],
	['D25', 'export import type x = require("y");\n', 'declaration.import.alias', { $modifiers: ['typeOnly'], name: 'x', module: { $path: 'literal.string' } }, ['path']],
	['D25', 'import * as ns from "m";\n', 'declaration.import.namespace', { name: 'ns' }, ['module', 'export']],
	['D25', 'import * as ns from "m";\n', 'declaration.import.clause', { specifiers: [{ $path: 'declaration.import.namespace', name: 'ns' }] }, ['default', 'name']],
	['D26', 'import x from "m";\n', 'declaration.import.clause', { name: 'x' }, ['default']],
	['D14', 'import { a as b } from "m";\n', 'declaration.import.specifier', { export: 'a', name: 'b' }, ['alias', 'path']],
	['D14', 'import { a } from "m";\n', 'declaration.import.specifier', { name: 'a' }, ['alias', 'export']],
	['D14', 'import x, { a as b } from "m";\n', 'declaration.import.clause', { name: 'x', specifiers: [{ $path: 'declaration.import.specifier', export: 'a', name: 'b' }] }, ['default']]
];

const refused: ReadonlyArray<readonly [row: string, source: string]> = [
	['C9', 'import j from "a" with { type };\n'],
	['C9', 'import j from "a" with { ...x };\n'],
	['C9', 'import j from "a" with { m() {} };\n'],
	['C9', 'import j from "a" with { [k]: "json" };\n'],
	['C9', 'import j from "a" with { 1: "json" };\n'],
	['Y26', 'x = { a, , b };\n'],
	['Y26', '({ a, , b } = o);\n'],
	['Y26', 'const { a, , b } = o;\n'],
	['Y27', 'let y = <A, B>x;\n'],
	['Y27', 'let y = <A,>x;\n'],
	['Y24', 'let enum = 1;\n'],
	['Y24', 'let x = enum;\n'],
	['Y24', 'function enum() {}\n'],
	['Y12', 'let a: import.x;\n'],
	['Y12', 'let a: import("m").f("n").x;\n'],
	['Y12', 'let a: import(m);\n'],
	['Y12', 'let a: typeof import("m")?.x;\n'],
	['Y12', 'let a: import("m", { assert: { a: "b" } }).x;\n'],
	['C7', '@a[0] class C {}\n'],
	['C7', '@a()() class C {}\n'],
	['C7', 'class C extends B {\n  @super.d m() {}\n}\n'],
	['D25', 'import x = require("y") with { type: "json" };\n'],
	['D25', 'import typeof x = require("y");\n'],
	['D25', 'import type x = A.B;\n'],
	['Y33', 'import a = B.default;\n'],
	['Y33', 'import a = B.default.c;\n'],
	['Y33', 'let a: default.x;\n'],
	['type operands', 'type A = B & | C;\n'],
	['type operands', 'type A = B | | C;\n'],
	['type operands', 'type A = | | B;\n'],
	['type operands', 'type A = B & & C;\n'],
	['type operands', 'type A = & | B;\n'],
	['type operands', 'type A = readonly | B;\n'],
	['type operands', 'type A = B | () => C;\n'],
	['type operands', 'type A = B & new () => C;\n']
];

const refusedThoughValid: ReadonlyArray<readonly [row: string, source: string]> = [
	['member modifier words', 'let a: (accessor)[];\n']
];

const accepted: ReadonlyArray<readonly [row: string, source: string, path: string, read: Record<string, unknown>]> = [
	...(
		[
			'class A { static accessor(h: string): B; }\n',
			'class A { static accessor(h: string) {} }\n',
			'class A { static abstract(h: string) {} }\n',
			'class A { accessor() {} }\n',
			'class A { abstract() {} }\n',
			'class A { override accessor() {} }\n',
			'class A { private static accessor() {} }\n',
			'abstract class A { abstract accessor(h: string): B; }\n',
			'class A { static accessor: number; }\n',
			'class A { static accessor = 1; }\n',
			'class A { static accessor y: number; }\n',
			'abstract class A { abstract accessor x: number; }\n',
			'interface I { accessor(): void; abstract: 1 }\n',
			'const { name, accessor } = slot;\n',
			'x = { abstract, accessor };\n',
			'f = constructor => { constructor.prototype.x = 1 };\n',
			'f = accessor => { accessor.x = abstract };\n',
			'type T = (readonly [accessor: string, b: X])[];\n',
			'type T = (readonly [accessor?: string])[];\n',
			'f<accessor>();\n',
			'let a: (typeof accessor)[];\n',
			'let a: (typeof abstract)[];\n'
		] as const
	).map((source) => ['member modifier words', source, 'file', {}] as const),
	['Y25', 'c ? () => { return } : b;\n', 'expression.conditional', { condition: 'c', alternative: 'b' }],
	['Y25', 'c ? () => { let x } : b;\n', 'expression.conditional', { condition: 'c', alternative: 'b' }],
	['Y25', 'type X = A extends B\n  ? {\n    a: C\n  }\n  : D;\n', 'type.expression.conditional', { checkType: 'A', extendsType: 'B', alternative: 'D' }],
	['Y25', 'type X = A extends B ? { [K in T]: V } : C;\n', 'type.expression.conditional', { checkType: 'A', extendsType: 'B' }],
	['Y25', 'type F = ({a}: {a: number}) => number;\n', 'file', {}],
	...(
		[
			'type A = | B & C;\n',
			'type A = B & (| C);\n',
			'type A = B | (() => C);\n',
			'type A = readonly B[] | C;\n',
			'type A = B & C extends D ? E : F | G;\n',
			'type A = () => B | C;\n',
			'type A = `${B | C}`;\n',
			'type A = `${readonly B[]}`;\n',
			'type A = `${() => B}`;\n',
			'type A = keyof B | C;\n',
			'type A<T> = T extends infer U extends B | C ? U : D;\n',
			'function f(x: any): x is A | B {}\n'
		] as const
	).map((source) => ['type operands', source, 'file', {}] as const),
	['Y25', 'type T = A extends {a} ? {b}: C;\n', 'file', {}]
];

const normalized: ReadonlyArray<readonly [row: string, source: string, path: string, read: Record<string, unknown>, built: string, list: string]> = [
	['C9', 'import j from "a" with { "type": "json", };\n', 'clause.import.attributes', { elements: [{ $path: 'element.pair', key: { $path: 'literal.string' } }] }, 'import j from "a" with { "type": "json" };\n', 'elements'],
	['Y26', 'x = { a, };\n', 'expression.collection.object', { properties: ['a'] }, 'x = { a };\n', 'properties'],
	['Y26', 'const { a, } = o;\n', 'pattern.expression.collection.object', { properties: ['a'] }, 'const { a } = o;\n', 'properties'],
	['Y15', 'type A = | B | C;\n', 'type.expression.binary.logical.or', { types: ['B', 'C'] }, 'type A = B | C;\n', 'types'],
	['Y15', 'type A = & B & C;\n', 'type.expression.binary.logical.and', { types: ['B', 'C'] }, 'type A = B & C;\n', 'types']
];

describe.each(Object.entries(engines))('typescript reads take the compiler names, and build back, in %s storage', (_, engine) => {
	const runtime = portableOn(engine);

	it.each(rows)('%s: %j reads %s', async (_row, source, path, read, gone) => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		const { read: readOf, build } = await runtime;
		const [found] = readsAt(readOf(parsed as never), path);
		expect(found, path).toBeDefined();
		expect(found).toMatchObject(read);
		for (const member of gone) expect(found).not.toHaveProperty(member);
		expect(String(engine.render(build(readOf(engine.parse(source) as never) as never) as never))).toBe(source);
	});

	it.each(refused)('%s: %j is refused at parse, as tsc refuses it', (_row, source) => {
		expect((engine.parse(source) as { $errors: readonly unknown[] }).$errors.length).toBeGreaterThan(0);
	});

	it("a type parameter's default is its `default` slot on the direct surface too", () => {
		const [parameter] = engine.parse('type A<T = U> = T;\n').$query().$descendants.ofType(engine.kinds.TypeParameter) as unknown as Iterable<{ default(): { $render(): string } }>;
		expect(parameter!.default().$render()).toBe('U');
	});

	it.each(refusedThoughValid)('%s: %j is refused at parse, though tsc parses it', (_row, source) => {
		expect((engine.parse(source) as { $errors: readonly unknown[] }).$errors.length).toBeGreaterThan(0);
	});

	it.each(accepted)('%s: %j parses, as tsc parses it, and reads %s', async (_row, source, path, read) => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		const { read: readOf } = await runtime;
		const [found] = readsAt(readOf(parsed as never), path);
		expect(found, path).toBeDefined();
		expect(found).toMatchObject(read);
	});

	it.each(normalized)('%s: %j reads %s, and builds the preferred form', async (_row, source, path, read, built, list) => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		const { read: readOf, build } = await runtime;
		const [found] = readsAt(readOf(parsed as never), path);
		expect(found, path).toBeDefined();
		expect(found).toMatchObject(read);
		expect(found?.[list]).toHaveLength((read[list] as readonly unknown[]).length);
		expect(String(engine.render(build(readOf(engine.parse(source) as never) as never) as never))).toBe(built);
	});

	it.each([
		[{ $path: 'type.expression.binary.logical.or', types: ['B', 'C', 'D'] }, 'B | C | D'],
		[{ $path: 'type.expression.binary.logical.or', types: ['B'] }, '| B'],
		[{ $path: 'type.expression.binary.logical.and', types: ['B', 'C'] }, 'B & C'],
		[{ $path: 'type.expression.binary.logical.and', types: ['B'] }, '& B'],
		[{ $path: 'attribute', path: 'f' }, '@f'],
		[{ $path: 'attribute', path: 'f', arguments: [] }, '@f()'],
		[{ $path: 'attribute', path: { $path: 'identifier.qualified', qualifier: 'a', name: 'b' }, typeArguments: ['T'], arguments: ['x'] }, '@a.b<T>(x)'],
		[{ $path: 'attribute', expression: 'g' }, '@(g)'],
		[{ $path: 'type.expression.call.import', module: { $path: 'literal.string', elements: ['m'] } }, 'import("m")'],
		[{ $path: 'type.expression.call.import', module: { $path: 'literal.string', elements: ['m'] }, qualifier: 'x' }, 'import("m").x'],
		[{ $path: 'type.expression.call.import', module: { $path: 'literal.string', elements: ['m'] }, qualifier: { $path: 'identifier.qualified', qualifier: 'x', name: 'y' }, typeArguments: ['string'] }, 'import("m").x.y<string>']
	])('%j builds %s', async (structure, text) => {
		const { build } = await runtime;
		expect(String(engine.render(build(structure as never) as never))).toBe(text);
	});

	it.each([
		['type A = | B | C;\n', 'OrTypeExpression', '| C | B'],
		['type A = & B & C;\n', 'AndTypeExpression', '& C & B'],
		['type A = B | C;\n', 'OrTypeExpression', 'C | B'],
		['type A = B & C;\n', 'AndTypeExpression', 'C & B'],
		['type A = | B;\n', 'OrTypeExpression', '| B']
	] as const)('Y15: %j keeps its leading operator, or its absence, when its members change', (source, kind, text) => {
		const root = engine.parse(source) as unknown as Queried;
		const [list] = root.$query().$descendants.ofType(engine.kinds[kind]);
		expect(String(list!.$with.types(...[...list!.types()].reverse()).$render())).toBe(text);
	});

	it.each([
		['type A = B | C;\n', 'OrTypeExpression', '| B'],
		['type A = B & C;\n', 'AndTypeExpression', '& B']
	] as const)('Y15: %j takes the leading operator when one member is left', (source, kind, text) => {
		const root = engine.parse(source) as unknown as Queried;
		const [list] = root.$query().$descendants.ofType(engine.kinds[kind]);
		expect(String(list!.$with.types(list!.types()[0]!).$render())).toBe(text);
	});
});

it('N28: unique symbol is the unique type operator', async () => {
	using portable = await createEngine(language, { api: 'portable' });
	expect(portable.is.type.expression.unary.unique('unique symbol')).toBe(true);
});
