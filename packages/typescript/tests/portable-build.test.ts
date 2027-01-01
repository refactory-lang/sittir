import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

const runtime = await portableOn(await createEngine(typescript, { api: 'strict' }));
const render = (node: unknown): string => String(runtime.engine.render(node as never));

const firstOf = (source: string): Readonly<Record<string, unknown>> => (runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly Readonly<Record<string, unknown>>[] }).statements[0]!;

type Structure = Parameters<typeof runtime.build>[0];

describe('the portable build through the strict table', () => {
	it("reads a function's, a method's, a constructor's and an accessor's block as their statements, and builds the block from them", () => {
		const fn = firstOf('function f() { x(); }');
		expect(fn).toMatchObject({ $path: 'declaration.function', statements: [{ $path: 'expression.call', callee: 'x' }] });
		expect(fn).not.toHaveProperty('body');
		expect(render(runtime.build(fn as never))).toBe('function f() {\n  x();\n}');
		expect(firstOf('function* g() { yield 1; }')).toMatchObject({ $path: 'declaration.function', statements: [{ $path: 'expression.yield' }] });
		const members = firstOf('class C { constructor() { a(); } m() { b(); } get p() { return 1; } set p(v) { c(); } }').members as readonly Readonly<Record<string, unknown>>[];
		expect(members.map((member) => [member.$path, (member.statements as readonly unknown[] | undefined)?.length, 'body' in member])).toEqual([
			['declaration.member.constructor', 1, false],
			['declaration.member.method', 1, false],
			['declaration.member.accessor.getter', 1, false],
			['declaration.member.accessor.setter', 1, false]
		]);
	});
	it.each(['arena', 'object'] as const)("reads a setter's one parameter as its parameter, its trailing comma or none alike, and builds the preference's form, in %s storage", async (nodeStorage) => {
		using engine = await createEngine(typescript, { api: 'strict', nodeStorage });
		const portable = await portableOn(engine);
		const readOf = (source: string): Readonly<Record<string, unknown>> => (portable.read(engine.parse(source)) as { readonly statements: readonly Readonly<Record<string, unknown>>[] }).statements[0]!;
		const read = readOf('class C {\n  set p(v,) {}\n}');
		const [setter] = read.members as readonly Readonly<Record<string, unknown>>[];
		expect(setter).toMatchObject({ $path: 'declaration.member.accessor.setter', parameter: { $path: 'declaration.parameter', name: 'v' } });
		expect(setter).not.toHaveProperty('parameters');
		expect(read).toEqual(readOf('class C {\n  set p(v) {}\n}'));
		expect(String(engine.render(portable.build(read as never) as never))).toBe('class C {\n  set p(v) {}\n}');
	});
	it("reads an if's and an else's bare statement and block alike as their statements, the else's in the if's alternative, an else's bare if included, and builds them in blocks, but for an else holding one if", () => {
		const ifOf = (source: string): unknown => (runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly unknown[] }).statements[0];
		const bare = ifOf('if (a) x(); else y();');
		expect(bare).toEqual(ifOf('if (a) { x(); } else { y(); }'));
		expect(bare).toMatchObject({
			$path: 'statement.if',
			statements: [{ $path: 'expression.call', callee: 'x' }],
			alternative: [{ $path: 'expression.call', callee: 'y' }]
		});
		expect(render(runtime.build(bare as never))).toBe('if (a) {\n  x();\n} else {\n  y();\n}');
		expect(ifOf('if (a) {} else if (b) {}')).toEqual(ifOf('if (a) {} else { if (b) {} }'));
		expect(render(runtime.build(ifOf('if (a) {} else { if (b) {} }') as never))).toBe('if (a) {} else if (b) {}');
	});

	it("reads a loop's bare statement and its block alike as its statements, and builds them in the block", () => {
		const loopOf = (source: string): unknown => (runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly unknown[] }).statements[0];
		const bare = loopOf('while (a) x();');
		expect(bare).toEqual(loopOf('while (a) { x(); }'));
		expect(bare).toMatchObject({ $path: 'statement.loop.while', statements: [{ $path: 'expression.call', callee: 'x' }] });
		expect(render(runtime.build(bare as never))).toBe('while (a) {\n  x();\n}');
		expect(render(runtime.build({ $path: 'statement.loop.do_while', condition: { $path: 'expression.parenthesized', expression: 'a' }, statements: [] }))).toBe('do {} while (a);');
	});

	it("builds an arrow function's single parameter through the mount that seats it at the function's key", () => {
		expect(render(runtime.build({ $path: 'expression.lambda', parameters: 'a', body: 'x' }))).toBe('a => x');
	});

	it('builds the bare construct refinement without parentheses, and the construct call with parentheses from its arguments, which it needs as a call does', () => {
		expect(render(runtime.build({ $path: 'expression.call.construct.bare', callee: 'X' }))).toBe('new X');
		expect(render(runtime.build({ $path: 'expression.call.construct', callee: 'X', arguments: [] }))).toBe('new X()');
		expect(() => runtime.build({ $path: 'expression.call.construct', callee: 'X' })).toThrow('no typescript form of expression.call.construct builds this structure (slots callee); it needs arguments');
		expect(() => runtime.build({ $path: 'expression.call', callee: 'f' })).toThrow('expression.call.arguments is required');
	});

	it("routes an in expression's operands through the form its operator preset mounts, not the holder's own operand slots", () => {
		expect(render(runtime.build({ $path: 'expression.binary.membership.in', left: 'a', right: 'b' }))).toBe('a in b');
	});

	it('takes the export form whose slot seats the names given: a namespace export through the namespace form, which holds nothing beside it', () => {
		const module = { $path: 'literal.string', elements: ['m'] };
		const namespace = { $path: 'declaration.export.namespace', name: 'ns' };
		expect(render(runtime.build({ $path: 'statement.export', names: [namespace], module }))).toBe('export * as ns from "m";');
		expect(() => runtime.build({ $path: 'statement.export', names: [namespace, { $path: 'declaration.export.specifier', name: 'a' }], module })).toThrow('no typescript form of statement.export builds this structure (slots names, module)');
	});

	it('builds an export from a module through the form that takes the names and the module together, in either order, and everything where the module stands alone', () => {
		const module = { $path: 'literal.string', elements: ['m'] };
		const names = [{ $path: 'declaration.export.specifier', name: 'a' }];
		for (const structure of [{ $path: 'statement.export', module, names }, { $path: 'statement.export', names, module }]) {
			const built = runtime.build(structure);
			expect(render(built)).toBe('export { a } from "m";');
			expect(runtime.read(built as never)).toEqual({ $path: 'statement.export', names, module, attributes: [] });
		}
		expect(render(runtime.build({ $path: 'statement.export', module }))).toBe('export * from "m";');
	});

	it('keeps an export of nothing apart from an export of everything: an empty list is given, and a missing one is asked for', () => {
		const module = { $path: 'literal.string', elements: ['m'] };
		expect(render(runtime.build({ $path: 'statement.export', names: [] }))).toBe('export {};');
		expect(render(runtime.build({ $path: 'statement.export', names: [], module }))).toBe('export {} from "m";');
		expect(() => runtime.build({ $path: 'statement.export' })).toThrow('no typescript form of statement.export builds this structure (no slots); it needs names, or name, or module, or declaration');
	});

	it.each([
		['class C { @d constructor() {} }', 'declaration.member.constructor', 'class C {\n  @d\n  constructor() {}\n}'],
		['class C { @d constructor(a: A); }', 'declaration.member.constructor.signature', 'class C {\n  @d\n  constructor(a: A)\n}']
	])('%j holds its decorator on the constructor, and builds back', (source, path, built) => {
		const member = (firstOf(source).members as readonly Readonly<Record<string, unknown>>[])[0]!;
		expect(member).toMatchObject({ $path: path, attributes: [{ $path: 'attribute', path: 'd' }] });
		expect(render(runtime.build(firstOf(source) as never))).toBe(built);
	});

	it('builds an exported declaration in the plain form at statement.export and through the default keyword at statement.export.default, each reading back as its path', () => {
		const declaration = { $path: 'declaration.type.class', name: 'C', members: [], attributes: [] };
		for (const [path, text] of [['statement.export', 'export class C {}'], ['statement.export.default', 'export default class C {}']] as const) {
			const built = runtime.build({ $path: path, declaration });
			expect(render(built)).toBe(text);
			expect(runtime.read(built as never)).toMatchObject({ $path: path, declaration });
		}
	});

	it("writes a member access's dot when the optional chain modifier is unset, and gives a modifier's preset builder the member's text", () => {
		const member = { $path: 'expression.member', object: 'a', property: 'b' };
		expect(render(runtime.build(member))).toBe('a.b');
		expect(render(runtime.build({ ...member, $modifiers: ['optionalChain'] }))).toBe('a?.b');
		expect(render(runtime.build({ ...member, $modifiers: ['privateName'] }))).toBe('a.#b');
	});

	it('spells a method\'s name by its path, and a computed key as a name of its own', () => {
		const method = { $path: 'declaration.member.method', name: 'x', parameters: [], statements: [] } as const;
		expect(render(runtime.build(method))).toBe('x() {}');
		expect(render(runtime.build({ ...method, $path: 'declaration.member.method.private_name' }))).toBe('#x() {}');
		const computed = { $path: 'identifier.computed', expression: 'x' } as const;
		expect(render(runtime.build({ ...method, name: computed }))).toBe('[x]() {}');
		expect(() => runtime.build({ ...method, $path: 'declaration.member.method.private_name', name: computed } as never)).toThrow('declaration.member.method.private_name.name takes no structure');
	});

	it('builds a number $value by its type at literal.number, a hex integer through its numeric slot, and a boolean by its declared value', () => {
		expect((runtime.build({ $path: 'literal.number', $value: 1.5 }) as { $type: number }).$type).toBe(typescript.kinds.NumberFloatPoint);
		expect(render(runtime.build({ $path: 'literal.number', $value: 1.5 }))).toBe('1.5');
		expect(render(runtime.build({ $path: 'literal.number.integer.hex', $value: 255 }))).toBe('0xff');
		expect(runtime.build({ $path: 'literal.boolean', $value: true })).toBe(typescript.kinds.True);
	});

	it('builds a scientific $value with an integer mantissa, its trailing zeros moved into the exponent, and rebuilds a read the same way', () => {
		for (const [value, text] of [[1000, '1e3'], [1500, '15e2'], [0.5, '5e-1'], [1, '1e0']] as const)
			expect(render(runtime.build({ $path: 'literal.number.float.scientific', $value: value }))).toBe(text);
		for (const [source, text] of [['1E3', '1e3'], ['1e+3', '1e3'], ['15e2', '15e2']])
			expect(render(runtime.build(runtime.read(runtime.engine.parse(`x = ${source};\n`)) as never))).toBe(`x = ${text};\n`);
	});

	it('builds a leading-point $value the point spelling cannot place with its digits after the point and its scale in the exponent', () => {
		for (const [value, text] of [[500, '.5e3'], [1, '.1e1'], [1.5e-7, '.15e-6'], [0.5, '.5'], [0.0005, '.0005']] as const)
			expect(render(runtime.build({ $path: 'literal.number.float.leading_point', $value: value }))).toBe(text);
		for (const source of ['.5e3', '.1e1', '.5', '.5e-3'])
			expect(render(runtime.build(runtime.read(runtime.engine.parse(`x = ${source};\n`)) as never))).toBe(`x = ${source === '.5e-3' ? '.0005' : source};\n`);
	});

	it('builds a default export of a value as an assignment, and of a declaration through the default form', () => {
		expect(render(runtime.build({ $path: 'statement.export.assignment', value: 'x' }))).toBe('export default x;');
		const declaration = { $path: 'declaration.function', name: 'f', parameters: [], statements: [] };
		expect(render(runtime.build({ $path: 'statement.export.default', declaration }))).toBe('export default function f() {}');
	});

	it("builds a catch parameter at the key its clause takes flattened, and an exported declaration without a default", () => {
		expect(render(runtime.build({ $path: 'clause.catch', name: 'e', statements: [] }))).toBe('catch (e) {}');
		const declaration = { $path: 'declaration.function', name: 'f', parameters: [], statements: [] };
		expect(render(runtime.build({ $path: 'statement.export', declaration }))).toBe('export function f() {}');
	});

	it.each([
		{ $path: 'attribute', path: 'bar', typeArguments: [], arguments: [] },
		{ $path: 'attribute', path: 'bar', arguments: [], typeArguments: [] },
		{ $path: 'attribute', typeArguments: [], arguments: [], path: 'bar' }
	])('builds a decorator call from an empty list of type arguments wherever the list is stated: %j', (structure) => {
		expect(render(runtime.build(structure as never))).toBe('@bar()');
	});

	it.each([
		['a labeled loop', 'a: while (x) {}'],
		['a labeled block', 'a: { b(); }'],
		['an ambient variable', 'declare const x: number;'],
		['an ambient function', 'declare function f(): void;']
	])('builds %s read from a file by itself in what wraps it, and the file takes that node', (_, source) => {
		const file = runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly Structure[] };
		const alone = runtime.build(file.statements[0]!);
		expect(render(runtime.build({ $path: 'file', statements: [alone] } as never))).toBe(render(runtime.build(file as never)));
	});

	it('builds a decorated method by itself with its decorator, and the class takes that node', () => {
		const file = runtime.read(runtime.engine.parse('class A { @d m() {} }')) as { readonly statements: readonly [{ readonly members: readonly Structure[] }] };
		const [holder] = file.statements;
		const alone = runtime.build(holder.members[0]!);
		expect(render(alone)).toContain('@d');
		expect(render(runtime.build({ ...holder, members: [alone] } as never))).toBe(render(runtime.build(holder as never)));
	});
});
