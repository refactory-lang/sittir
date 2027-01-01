import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
import python from '../src/index.ts';

const runtime = await portableOn(await createEngine(python, { api: 'strict' }));
const render = (node: unknown): string => String(runtime.engine.render(node as never));

type Structure = Parameters<typeof runtime.build>[0];

describe('the portable build through the strict table', () => {
	it("reads a function's, a method's, a constructor's and an accessor's indented and inline suites alike as their statements, and builds each indented", () => {
		const firstOf = (source: string): Readonly<Record<string, unknown>> => (runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly Readonly<Record<string, unknown>>[] }).statements[0]!;
		const inline = firstOf('def f(): x\n');
		expect(inline).toEqual(firstOf('def f():\n    x\n'));
		expect(inline).toEqual({ $path: 'declaration.function', name: 'f', typeParameters: [], parameters: [], statements: ['x'], attributes: [] });
		expect(render(runtime.build(inline as never))).toBe('def f():\n    x\n');
		const source = ['class C:', '    def __init__(self):', '        a', '    def m(self):', '        b', '    @property', '    def p(self):', '        c', '    @p.setter', '    def p(self, v):', '        d', ''].join('\n');
		const members = firstOf(source).members as readonly Readonly<Record<string, unknown>>[];
		expect(members.map((member) => [member.$path, member.statements, 'body' in member])).toEqual([
			['declaration.member.constructor', ['a'], false],
			['declaration.member.method', ['b'], false],
			['declaration.member.accessor.getter', ['c'], false],
			['declaration.member.accessor.setter', ['d'], false]
		]);
	});
	it("reads an if's, an elif's and an else's indented and inline suites alike as their statements, and builds each as the indented block", () => {
		const ifOf = (source: string): unknown => (runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly unknown[] }).statements[0];
		const inline = ifOf('if a: x()\nelif b: y()\nelse: z()\n');
		expect(inline).toEqual(ifOf('if a:\n    x()\nelif b:\n    y()\nelse:\n    z()\n'));
		expect(inline).toMatchObject({
			$path: 'statement.if',
			statements: [{ callee: 'x' }],
			alternative: [{ $path: 'statement.if', statements: [{ callee: 'y' }], alternative: [{ callee: 'z' }] }]
		});
		expect(render(runtime.build(inline as never))).toBe('if a:\n    x()\nelif b:\n    y()\nelse:\n    z()\n');
	});

	it("reads a loop's indented and inline suites alike as its statements, and builds both as the indented block, the suite's default form", () => {
		const loopOf = (source: string): unknown => (runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly unknown[] }).statements[0];
		const inline = loopOf('for i in a: x(); y()\n');
		expect(inline).toEqual(loopOf('for i in a:\n    x()\n    y()\n'));
		expect(render(runtime.build(inline as never))).toBe('for i in a:\n    x()\n    y()\n');
		expect(render(runtime.build({ $path: 'statement.loop.while', condition: 'a', statements: ['pass'] }))).toBe('while a:\n    pass\n');
	});

	it("builds a function's statements in the block its suite holds, and a simple statement in the list that holds it", () => {
		expect(render(runtime.build({ $path: 'declaration.function', name: 'f', parameters: [], statements: ['pass'] }))).toBe('def f():\n    pass\n');
	});

	it("builds an except clause's exception through the mount that seats it at the clause's key, and a list of exceptions through the nested mount", () => {
		const statements = ['pass'];
		expect(render(runtime.build({ $path: 'clause.catch', type: 'E', statements }))).toBe('except E:\n    pass\n');
		expect(render(runtime.build({ $path: 'clause.catch', type: 'E', name: 'e', statements }))).toBe('except E as e:\n    pass\n');
		expect(render(runtime.build({ $path: 'clause.catch', type: ['E', 'F'], statements }))).toBe('except E, F:\n    pass\n');
	});

	it('builds an except clause with and without a name through the form that takes its slots, in any order, and refuses a name beside a list of exceptions', () => {
		const statements = ['pass'];
		expect(render(runtime.build({ $path: 'clause.catch', statements, type: 'E' }))).toBe('except E:\n    pass\n');
		for (const structure of [{ type: 'E', statements, name: 'e' }, { name: 'e', statements, type: 'E' }, { statements, name: 'e', type: 'E' }])
			expect(render(runtime.build({ $path: 'clause.catch', ...structure }))).toBe('except E as e:\n    pass\n');
		expect(() => runtime.build({ $path: 'clause.catch', type: ['E', 'F'], name: 'e', statements })).toThrow('no python form of clause.catch builds this structure (slots type, name, statements)');
	});

	it('builds a float $value split into its form\'s parts, and a boolean by its declared value', () => {
		expect(render(runtime.build({ $path: 'literal.number.float', $value: 2 }))).toBe('2.0');
		expect(render(runtime.build({ $path: 'literal.number.float', $value: 1.5 }))).toBe('1.5');
		expect(render(runtime.build({ $path: 'literal.number.float.scientific', $value: 1e21 }))).toBe('1e21');
		expect(render(runtime.build({ $path: 'literal.number.integer.hex', $value: 255 }))).toBe('0xff');
		expect(runtime.build({ $path: 'literal.boolean', $value: false })).toBe(python.kinds.False);
		expect(() => runtime.build({ $path: 'literal.number.float', $value: Number.NaN })).toThrow('literal.number.float cannot spell NaN');
	});

	it('builds a scientific $value with an integer mantissa, its trailing zeros moved into the exponent, and rebuilds a read the same way', () => {
		for (const [value, text] of [[1000, '1e3'], [1500, '15e2'], [0.5, '5e-1'], [1, '1e0'], [1.5e-7, '15e-8'], [0, '0e0']] as const)
			expect(render(runtime.build({ $path: 'literal.number.float.scientific', $value: value }))).toBe(text);
		for (const [source, text] of [['1E3', '1e3'], ['1e+3', '1e3'], ['15e2', '15e2']])
			expect(render(runtime.build(runtime.read(runtime.engine.parse(`x = ${source}\n`)) as never))).toBe(`x = ${text}\n`);
		expect(render(runtime.build({ $path: 'literal.number.float', $value: 1500 }))).toBe('1500.0');
	});

	it('refuses a bigint at a float form that takes its parts', () => {
		expect(() => runtime.build({ $path: 'literal.number.float', $value: 2n ** 60n + 1n })).toThrow('literal.number.float builds no bigint number');
	});

	it('refuses an option or a slot its value is written from, stated beside its $value or without it', () => {
		expect(() => runtime.build({ $path: 'literal.number.float', $value: 1.5, marker: 'e', exponent: '8' })).toThrow('literal.number.float has no slot marker');
		expect(() => runtime.build({ $path: 'literal.number.float', integer: '1', fraction: '5' })).toThrow('literal.number.float has no slot integer');
	});

	const NULL = "takes no null. A null is a hole, which only a list that has holes takes; the null literal is { $path: 'literal.null' }";

	it.each([
		['a slot', { $path: 'statement.return', expression: null }, 'statement.return.expression'],
		['a slot it needs', { $path: 'expression.call', callee: null, arguments: [] }, 'expression.call.callee'],
		['a whole list', { $path: 'expression.call', callee: 'f', arguments: null }, 'expression.call.arguments'],
		['the only item of a list', { $path: 'expression.call', callee: 'f', arguments: [null] }, 'expression.call.arguments'],
		['a later item of a list', { $path: 'declaration.function', name: 'f', parameters: ['a', null], statements: ['x'] }, 'declaration.function.parameters'],
		['a statement of a block', { $path: 'declaration.function', name: 'f', parameters: [], statements: ['x', null] }, 'declaration.function.statements'],
		['a slot of a structure inside', { $path: 'statement.return', expression: { $path: 'expression.call', callee: 'f', arguments: ['a', null] } }, 'expression.call.arguments'],
		['its $value', { $path: 'literal.number.integer', $value: null }, 'literal.number.integer.$value'],
		['its $modifiers', { $path: 'declaration.function', name: 'f', parameters: [], statements: ['x'], $modifiers: null }, 'declaration.function.$modifiers']
	])('refuses a null given for %s, naming where it stands', (_where, structure, at) => {
		expect(() => runtime.build(structure)).toThrow(`${at} ${NULL}`);
	});

	it.each([
		['a slot that takes any expression', { $path: 'argument.named', parameter: 'a' }, 'argument.named.value takes no undefined'],
		['a slot that takes a word', { $path: 'argument.named', value: 'a' }, 'argument.named.parameter takes no undefined'],
		['a slot of a structure inside', { $path: 'statement.return', expression: { $path: 'expression.member', object: 'a' } }, 'expression.member.property takes no undefined'],
		['a slot that decides the form', { $path: 'expression.lambda', parameters: ['a'] }, 'expression.lambda.body']
	])('names the slot that is left out: %s', (_where, structure, message) => {
		expect(() => runtime.build(structure)).toThrow(message);
	});

	it.each([
		['the only one', [undefined]],
		['the first one', [undefined, 'a']],
		['a later one', ['a', undefined]]
	])('refuses an item of a list that is undefined: %s', (_which, given) => {
		expect(() => runtime.build({ $path: 'expression.call', callee: 'f', arguments: given })).toThrow('expression.call.arguments takes no undefined');
		expect(render(runtime.build({ $path: 'expression.call', callee: 'f', arguments: [] }))).toBe('f()');
	});

	it('refuses a null in place of the structure', async () => {
		const build = (await (await python.load()).portableModules!.build()) as unknown as { readonly statement: { readonly return: (structure: null) => unknown } };
		expect(() => build.statement.return(null)).toThrow(`statement.return ${NULL}`);
	});

	it('writes a flag with the first spelling its slot takes', () => {
		expect(render(runtime.build({ $path: 'literal.number.float', $value: 1.5, $modifiers: ['imaginary'] }))).toBe('1.5j');
	});

	it('takes a route only beside the slots that complete the kind it enters', () => {
		expect(() => runtime.build({ $path: 'clause.catch', name: 'e', statements: ['pass'] })).toThrow('no python form of clause.catch builds this structure (slots name, statements)');
		expect(render(runtime.build({ $path: 'element.resource', value: 'a', target: 'b' }))).toBe('a as b');
		expect(render(runtime.build({ $path: 'element.resource', value: 'a' }))).toBe('a');
		expect(() => runtime.build({ $path: 'element.resource', target: 'b' })).toThrow('no python form of element.resource builds this structure (slots target)');
	});

	it("builds a catch's statements indented by the default form, and a slot of one value refuses a list or a text it has no seat for", () => {
		const empty = 'pass';
		expect(render(runtime.build({ $path: 'clause.catch', type: 'E', statements: [empty] }))).toBe('except E:\n    pass\n');
		expect(() => runtime.build({ $path: 'clause.catch', type: 'E', body: [empty] })).toThrow('clause.catch has no slot body');
		expect(() => runtime.build({ $path: 'statement.loop.while', condition: ['a', 'b'], statements: [empty] })).toThrow('statement.loop.while.condition');
		expect(() => runtime.build({ $path: 'declaration.function', name: 'f', parameters: [], statements: [empty], typeParameters: 'T' })).toThrow('declaration.function.typeParameters');
	});

	it("builds one comparison operand through the comparator list its route walks, and a float through the exponent spelling its form takes", () => {
		expect(render(runtime.build({ $path: 'expression.binary.membership.in', left: 'a', right: 'b' }))).toBe('a in b');
		expect(render(runtime.build({ $path: 'literal.number.float.scientific', $value: 0.001 }))).toBe('1e-3');
	});

	it('builds a function given its attributes by itself in the decorated definition that writes them', () => {
		const alone = runtime.build({ $path: 'declaration.function', name: 'f', parameters: [], statements: ['pass'], attributes: [{ $path: 'attribute', path: 'cache' }] } as never);
		expect(render(alone)).toBe('@cache\ndef f():\n    pass\n');
	});

	it('builds a decorated class as the definition a file holds, which another class refuses', () => {
		const alone = runtime.build({ $path: 'declaration.type.class', name: 'B', members: [], attributes: [{ $path: 'attribute', path: 'd' }] } as never);
		expect(render(runtime.build({ $path: 'file', statements: [alone] } as never))).toBe('@d\nclass B:\n');
		expect(() => runtime.build({ $path: 'declaration.type.class', name: 'A', members: [alone] } as never)).toThrow('declaration.type.class.members has no seat');
	});

	it('refuses a path from a feature the grammar does not compose', () => {
		expect(() => runtime.build({ $path: 'declaration.type.struct', name: 'S' })).toThrow('python builds no declaration.type.struct');
	});

	it.each([
		['a decorated function', '@d\ndef f():\n    pass\n'],
		['a decorated class', '@d\nclass A:\n    pass\n']
	])('builds %s read from a file by itself in its decorated definition, and the file takes that node', (_, source) => {
		const file = runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly Structure[] };
		const alone = runtime.build(file.statements[0]!);
		expect(render(alone)).toBe(source);
		expect(render(runtime.build({ $path: 'file', statements: [alone] } as never))).toBe(render(runtime.build(file as never)));
	});

	it.each([
		['a static method', '    @staticmethod\n    def f():\n        pass\n'],
		['a decorated method', '    @d\n    def f(self):\n        pass\n'],
		['a decorated constructor', '    @d\n    def __init__(self):\n        pass\n'],
		['a property', '    @property\n    def f(self):\n        pass\n']
	])('builds %s read from a class by itself, and the class takes that node', (_, member) => {
		const file = runtime.read(runtime.engine.parse(`class A:\n${member}`)) as { readonly statements: readonly [{ readonly members: readonly Structure[] }] };
		const [holder] = file.statements;
		const alone = runtime.build(holder.members[0]!);
		expect(render(runtime.build({ ...holder, members: [alone] } as never))).toBe(render(runtime.build(holder as never)));
		expect(() => runtime.build({ $path: 'file', statements: [holder.members[0]!] } as never)).toThrow('file.statements');
	});
});
