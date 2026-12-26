import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn, sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path?: string; readonly [slot: string]: unknown };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

const readsAt = (value: unknown, path: string, found: Read[] = []): Read[] => {
	if (Array.isArray(value)) for (const item of value) readsAt(item, path, found);
	else if (value !== null && typeof value === 'object' && !('$type' in value)) {
		if ((value as Read).$path === path) found.push(value as Read);
		for (const member of Object.values(value)) readsAt(member, path, found);
	}
	return found;
};
const nodesIn = (value: unknown): unknown[] => {
	if (Array.isArray(value)) return value.flatMap(nodesIn);
	if (value === null || typeof value !== 'object') return [];
	return '$type' in value ? [value] : Object.values(value).flatMap(nodesIn);
};

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const inFile = (declaration: string): string => `package p\n\n${declaration}\n`;
const inFunction = (statement: string): string => inFile(`func f() {\n\t${statement}\n}`);
const asValue = (expression: string): string => inFile(`var o = ${expression}`);
const asType = (type: string): string => inFile(`var o ${type}`);
const integer = ($value: number) => ({ $path: 'literal.number.integer', $value });
const string = (text: string) => ({ $path: 'literal.string', elements: [text] });
const call = (callee: string, ...args: readonly unknown[]) => ({ $path: 'expression.call', callee, arguments: args });
const parameter = (type: unknown, ...names: readonly string[]) => ({ $path: 'declaration.parameter', names, type });

const rows: [source: string, path: string, read: Record<string, unknown>, gone?: string[]][] = [
	['package main\n\nimport "fmt"\n\nfunc main() {}\n', 'file', { package: 'main', statements: [{ $path: 'statement.import', names: [{ $path: 'declaration.import.namespace', module: string('fmt') }] }, { $path: 'declaration.function.private', name: 'main' }] }, ['elements']],
	[inFile('import (\n\t"a"\n\tb "c"\n\t. "d"\n)'), 'statement.import', { names: [{ $path: 'declaration.import.namespace', module: string('a') }, { $path: 'declaration.import.namespace', name: 'b' }, { $path: 'clause.import.wildcard' }] }, ['content']],

	[inFile('func F(a, b int, c string) {\n\tg(a)\n}'), 'declaration.function.public', { name: 'F', parameters: [parameter('int', 'a', 'b'), parameter('string', 'c')], results: [], statements: [call('g', 'a')] }, ['body', 'returnType']],
	[inFile('func f() int {\n\treturn 1\n}'), 'declaration.function.private', { results: [parameter('int')], statements: [{ $path: 'statement.return', values: [integer(1)] }] }],
	[inFile('func f() (n int, err error) {\n\treturn\n}'), 'declaration.function.private', { results: [parameter('int', 'n'), parameter('error', 'err')], statements: [{ $path: 'statement.return', values: [] }] }],
	[inFile('func f[K, V any](xs ...K) {}'), 'declaration.function.private', { typeParameters: [{ $path: 'declaration.type_parameter', names: ['K', 'V'], bounds: ['any'] }], parameters: [{ $path: 'declaration.parameter.variadic', name: 'xs', type: 'K' }], statements: [] }],
	[inFile('func Sqrt(x float64) float64'), 'declaration.function.signature.public', { name: 'Sqrt', results: [parameter('float64')] }],
	[inFile('func sqrt(x float64) float64'), 'declaration.function.signature.private', { name: 'sqrt' }],
	[inFile('func (r *T) M() {\n\tr.g()\n}'), 'declaration.member.method.public', { receiver: { $path: 'declaration.parameter', names: ['r'], type: { $path: 'type.expression.reference', type: 'T' } }, name: 'M', statements: [{ $path: 'expression.call.member', callee: { $path: 'expression.member', object: 'r', property: 'g' }, arguments: [] }] }],
	[asValue('func(a int) (string, error) {\n\treturn "", nil\n}'), 'expression.function', { parameters: [parameter('int', 'a')], results: [parameter('string'), parameter('error')], statements: [{ $path: 'statement.return', values: [{ $path: 'literal.string', elements: [] }, { $path: 'literal.null' }] }] }],

	[inFile('var a, b int = 1, 2'), 'declaration.variable.private', { names: ['a', 'b'], type: 'int', values: [integer(1), integer(2)] }, ['content']],
	[inFile('var a = 1'), 'declaration.variable', { declarators: [{ $path: 'declaration.variable.private', names: ['a'], values: [integer(1)] }] }],
	[inFile('var (\n\ta = 1\n\tB int\n)'), 'declaration.variable', { declarators: [{ $path: 'declaration.variable.private', names: ['a'], values: [integer(1)] }, { $path: 'declaration.variable.public', names: ['B'], type: 'int' }] }],
	[inFile('const (\n\tA int = iota\n\tB\n)'), 'declaration.constant', { declarators: [{ $path: 'declaration.constant.public', names: ['A'], type: 'int', values: ['iota'] }, { $path: 'declaration.constant.public', names: ['B'] }] }, ['constSpecGroup']],
	[inFunction('iota, x := 0, 1'), 'declaration.variable', { names: ['iota', 'x'], values: [integer(0), integer(1)] }],
	[inFunction('nil, true := a, b'), 'declaration.variable', { names: [{ $path: 'literal.null' }, { $path: 'literal.boolean.true', $value: true }], values: ['a', 'b'] }],
	[inFunction('a, b := 1, g()'), 'declaration.variable', { names: ['a', 'b'], values: [integer(1), call('g')] }, ['left', 'right']],

	[inFile('type A int'), 'declaration.type.list', { declarators: [{ $path: 'declaration.type.definition.public', name: 'A', value: 'int' }] }],
	[inFile('type (\n\tA int\n\tB = C\n)'), 'declaration.type.list', { declarators: [{ $path: 'declaration.type.definition.public', name: 'A', value: 'int' }, { $path: 'declaration.type.type_alias.public', name: 'B', value: 'C' }] }],
	[inFile('type L[T any] []T'), 'declaration.type.definition.public', { name: 'L', typeParameters: [{ names: ['T'], bounds: ['any'] }], value: { $path: 'type.expression.collection.list', element: 'T' } }],
	[inFile('type P struct {\n\tX, Y int `json:"x"`\n\t*T\n\tpkg.Q\n}'), 'declaration.type.struct.public', { name: 'P', fields: [{ $path: 'declaration.member.field.public', names: ['X', 'Y'], type: 'int', tag: { $path: 'literal.string.raw' } }, { $path: 'declaration.member.field', type: { $path: 'type.expression.reference', type: 'T' } }, { $path: 'declaration.member.field', type: { $path: 'identifier.qualified', qualifier: 'pkg', name: 'Q' } }] }, ['type', 'value']],
	[inFile('type d int'), 'declaration.type.definition.private', { name: 'd', value: 'int' }],
	[inFile('type i interface{}'), 'declaration.type.interface.private', { name: 'i', extends: [], members: [] }],
	[inFile('type e struct{}'), 'declaration.type.struct.private', { name: 'e', fields: [] }],
	[inFile('type I interface {\n\tio.Reader\n\t~int | string\n\tM(int) error\n}'), 'declaration.type.interface.public', { name: 'I', extends: [{ $path: 'identifier.qualified', qualifier: 'io', name: 'Reader' }, { $path: 'type.expression.binary.logical.or', types: [{ $path: 'type.expression.unary.underlying', type: 'int' }, 'string'] }], members: [{ $path: 'declaration.member.method.signature.public', name: 'M', parameters: [parameter('int')], results: [parameter('error')] }] }, ['type']],

	[inFunction('if v := g(); v > 0 {\n\th()\n} else if a {\n\ti()\n} else {\n\tj()\n}'), 'statement.if', { initializer: { $path: 'declaration.variable', names: ['v'], values: [call('g')] }, condition: { $path: 'expression.binary.comparison.greater' }, statements: [call('h')], alternative: [{ $path: 'statement.if', condition: 'a', statements: [call('i')], alternative: [call('j')] }] }, ['consequence']],
	[inFunction('for {\n\tg()\n}'), 'statement.loop', { statements: [call('g')] }, ['body']],
	[inFunction('for a {\n\tg()\n}'), 'statement.loop.while', { condition: 'a', statements: [call('g')] }],
	[inFunction('for i := 0; i < n; i++ {\n\tg()\n}'), 'statement.loop.counted', { initializer: { $path: 'declaration.variable', names: ['i'], values: [integer(0)] }, condition: { $path: 'expression.binary.comparison.less' }, increment: { $path: 'expression.update.increment', argument: 'i' }, statements: [call('g')] }],
	[inFunction('for k, v := range m {\n\tg()\n}'), 'statement.loop.for_each', { $modifiers: ['define'], key: 'k', value: 'v', iterable: 'm', statements: [call('g')] }],
	[inFunction('for k, v = range m {\n\tg()\n}'), 'statement.loop.for_each', { key: 'k', value: 'v', iterable: 'm' }, ['$modifiers']],
	[inFunction('for range ch {\n\tg()\n}'), 'statement.loop.for_each', { iterable: 'ch' }, ['key', 'value', '$modifiers']],
	[inFunction('switch v := g(); v {\ncase 1, 2:\n\th()\ndefault:\n\ti()\n}'), 'statement.switch', { initializer: { $path: 'declaration.variable' }, value: 'v', cases: [{ $path: 'clause.case.switch', labels: [integer(1), integer(2)], statements: [call('h')] }, { $path: 'clause.case.switch', labels: ['default'], statements: [call('i')] }] }],
	[inFunction('switch {\ncase a:\n\tfallthrough\ncase b:\n}'), 'statement.switch', { cases: [{ labels: ['a'], statements: ['fallthrough'] }, { labels: ['b'], statements: [] }] }, ['value']],
	[inFunction('switch v := x.(type) {\ncase int, string:\n\tg(v)\n}'), 'statement.switch.type', { name: 'v', value: 'x', cases: [{ $path: 'clause.case.switch', labels: ['int', 'string'], statements: [call('g', 'v')] }] }, ['alias']],
	[inFunction('switch nil := x.(type) {\ncase int:\n}'), 'statement.switch.type', { name: { $path: 'literal.null' }, value: 'x' }],
	[inFunction('select {\ncase iota, ok := <-c:\n}'), 'declaration.variable', { names: ['iota', 'ok'] }],
	[inFunction('select {\ncase v := <-c:\n\tg(v)\ncase d <- 1:\ncase <-e:\ndefault:\n\th()\n}'), 'statement.select', { cases: [{ $path: 'clause.case.select', communication: { $path: 'declaration.variable', names: ['v'], values: [{ $path: 'expression.unary.receive', argument: 'c' }] }, statements: [call('g', 'v')] }, { communication: { $path: 'statement.send', channel: 'd', value: integer(1) }, statements: [] }, { communication: { $path: 'expression.unary.receive', argument: 'e' } }, { statements: [call('h')] }] }],
	[inFunction('L:\n\tfor {\n\t\tbreak L\n\t\tcontinue L\n\t\tgoto L\n\t}'), 'statement.labeled', { label: 'L', body: { $path: 'statement.loop', statements: [{ $path: 'statement.break', label: 'L' }, { $path: 'statement.continue', label: 'L' }, { $path: 'statement.goto', label: 'L' }] } }],
	[inFunction('g()\nL:'), 'declaration.function.private', { statements: [call('g'), { $path: 'statement.labeled', label: 'L' }] }],
	[inFunction('go g(1)'), 'statement.go', { call: call('g', integer(1)) }],
	[inFunction('defer g()'), 'statement.defer', { call: call('g') }],
	[inFunction('{\n\t\tg()\n\t}'), 'statement.block', { statements: [call('g')] }],
	[inFunction('return a, b'), 'statement.return', { values: ['a', 'b'] }, ['expressionList']],

	[inFunction('a, b.c = b, a'), 'expression.assignment', { targets: ['a', { $path: 'expression.member', object: 'b', property: 'c' }], values: ['b', 'a'] }, ['left', 'right', 'operator']],
	[inFunction('a &^= 1'), 'expression.assignment.compound.bitwise_and_not', { left: 'a', right: integer(1) }],
	[inFunction('a[0] += 1'), 'expression.assignment.compound.add', { left: { $path: 'expression.subscript', object: 'a', index: integer(0) }, right: integer(1) }],
	[inFunction('i--'), 'expression.update.decrement', { argument: 'i' }],

	[asValue('g(1, xs...)'), 'expression.call', { callee: 'g', arguments: [integer(1), { $path: 'element.spread', expression: 'xs' }] }, ['function']],
	[asValue('make([]int, n, 2)'), 'expression.call', { callee: 'make', arguments: [{ $path: 'type.expression.collection.list', element: 'int' }, 'n', integer(2)] }],
	[asValue('new(T)'), 'expression.call', { callee: 'new', arguments: ['T'] }],
	[asValue('a.b.c'), 'expression.member', { object: { $path: 'expression.member', object: 'a', property: 'b' }, property: 'c' }, ['operand', 'field']],
	[asValue('a[1:2:3]'), 'expression.slice', { object: 'a', start: integer(1), stop: integer(2), capacity: integer(3) }, ['operand', 'end']],
	[asValue('x.(T)'), 'expression.cast.assertion', { expression: 'x', type: 'T' }, ['operand']],
	[asValue('[]byte(s)'), 'expression.cast.conversion', { type: { $path: 'type.expression.collection.list', element: 'byte' }, expression: 's' }, ['operand']],
	[asValue('a << 2'), 'expression.binary.shift.left', { operand: 'a', count: integer(2) }, ['left', 'right']],
	[asValue('a &^ b'), 'expression.binary.bitwise.and_not', { left: 'a', right: 'b' }],
	[asValue('-x'), 'expression.unary.negation', { argument: 'x' }, ['operand']],
	[asValue('&x'), 'expression.reference', { argument: 'x' }, ['operand']],
	[asValue('*x'), 'expression.unary.deref', { argument: 'x' }],
	[asValue('<-c'), 'expression.unary.receive', { argument: 'c' }],

	[asValue('[]int{1, 2}'), 'expression.collection.list', { type: { $path: 'type.expression.collection.list', element: 'int' }, elements: [integer(1), integer(2)] }, ['body']],
	[asValue('[2]int{1, 2}'), 'expression.collection.list', { type: { $path: 'type.expression.collection.list.sized', element: 'int', length: integer(2) } }],
	[asValue('map[string]int{"a": 1}'), 'expression.collection.map', { type: { $path: 'type.expression.collection.map', key: 'string', value: 'int' }, elements: [{ $path: 'element.pair', key: string('a'), value: integer(1) }] }, ['body']],
	[asValue('P{X: 1, Y: 2}'), 'expression.collection.struct', { type: 'P', fields: [{ $path: 'element.pair', key: 'X', value: integer(1) }, { $path: 'element.pair', key: 'Y', value: integer(2) }] }, ['body']],
	[asValue('[]P{{1, 2}, {}}'), 'expression.collection.list', { elements: [{ $path: 'expression.collection.elided', elements: [integer(1), integer(2)] }, { $path: 'expression.collection.elided', elements: [] }] }],

	[asType('map[K]V'), 'type.expression.collection.map', { key: 'K', value: 'V' }],
	[asType('chan T'), 'type.channel', { element: 'T' }],
	[asType('chan<- T'), 'type.channel.send_only', { element: 'T' }],
	[asType('<-chan T'), 'type.channel.receive_only', { element: 'T' }],
	[asType('func(int, ...T) (a, b int)'), 'type.expression.function', { parameters: [parameter('int'), { $path: 'declaration.parameter.variadic', type: 'T' }], results: [parameter('int', 'a', 'b')] }, ['result']],
	[asType('struct {\n\tX int\n}'), 'type.expression.collection.object', { members: [{ $path: 'declaration.member.field.public', names: ['X'], type: 'int' }] }],
	[asType('interface{}'), 'type.declaration.interface', { members: [], extends: [] }],
	[asType('List[int]'), 'type.expression.instantiation', { type: 'List', typeArguments: ['int'] }],
	[asType('pkg.T'), 'identifier.qualified', { qualifier: 'pkg', name: 'T' }, ['package']],

	[asValue('0o17'), 'literal.number.integer.octal', { $value: 15 }],
	[asValue('0'), 'literal.number.integer', { $value: 0 }],
	[asValue('3i'), 'literal.number.integer.imaginary', { $value: 3 }],
	[asValue('1.5i'), 'literal.number.float', { $value: 1.5, $modifiers: ['imaginary'] }],
	[asValue('.5'), 'literal.number.float.leading_point', { $value: 0.5 }, ['$modifiers']],
	[asValue('.25i'), 'literal.number.float.leading_point', { $value: 0.25, $modifiers: ['imaginary'] }],
	[asValue('1e-7i'), 'literal.number.float.scientific', { $value: 1e-7, $modifiers: ['imaginary'] }],
	[asValue('1e3'), 'literal.number.float.scientific', { $value: 1000 }],
	[asValue('0x1p4'), 'literal.number.float.hex', { $value: 16 }],
	[asValue('`a\nb`'), 'literal.string.raw', { $value: 'a\nb' }],
	[asValue('nil'), 'literal.null', {}]
];

describe.each(Object.entries(engines))('a go case clause built by itself, in %s storage', (_, engine) => {
	const runtime = portableOn(engine);
	const clause = (...labels: readonly unknown[]) => ({ $path: 'clause.case.switch', labels, statements: [call('g')] });

	it('is the default clause where its label says so, and is refused where only its switch tells a value from a type', async () => {
		const { build } = await runtime;
		expect(withoutSpace(String(build(clause('default'))))).toBe('default:g()');
		expect(() => build(clause(integer(3)))).toThrow('no go form of clause.case.switch builds this structure');
	});
});

describe.each(Object.entries(engines))('go reads take the compiler names, and the whole file builds back, in %s storage', (_, engine) => {
	const runtime = portableOn(engine);

	it.each(rows)('%j reads %s', async (source, path, read, gone = []) => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		const { read: readOf, rebuilt } = await runtime;
		const structure = readOf(parsed as never);
		expect(nodesIn(structure)).toEqual([]);
		const [found] = readsAt(structure, path);
		expect(found, path).toMatchObject(read);
		for (const member of gone) expect(found).not.toHaveProperty(member);
		expect(withoutSpace(rebuilt(structure))).toBe(withoutSpace(source));
	});

	it('a float without a fraction builds back with one', async () => {
		const { read, rebuilt } = await runtime;
		const structure = read(engine.parse(asValue('1.i')) as never);
		expect(readsAt(structure, 'literal.number.float')).toMatchObject([{ $value: 1, $modifiers: ['imaginary'] }]);
		expect(rebuilt(structure)).toContain('= 1.0i');
	});

	it('an octal literal without a prefix builds back with one', async () => {
		const { read, rebuilt } = await runtime;
		for (const [text, $value, built] of [['0600', 0o600, '0o600'], ['00', 0, '0o0']] as const) {
			const structure = read(engine.parse(asValue(text)) as never);
			expect(readsAt(structure, 'literal.number.integer.octal')).toMatchObject([{ $value }]);
			expect(rebuilt(structure)).toContain(`= ${built}\n`);
		}
	});

	it.each(['1e-400', '0x1p-1080', '100000000000000000000.5', '3.14159265358979323846264338327950288'])('the constant %s, which no number holds, stays a node', async (text) => {
		const { read, rebuilt } = await runtime;
		const structure = read(engine.parse(asValue(text)) as never);
		expect(nodesIn(structure).map(String)).toEqual([text]);
		expect(rebuilt(structure)).toContain(`= ${text}\n`);
	});

	it('a call of make takes no missing first argument, as no other list does', async () => {
		const { build } = await runtime;
		for (const callee of ['make', 'g']) expect(() => build({ $path: 'expression.call', callee, arguments: [undefined, integer(1)] })).toThrow('expression.call.arguments takes no undefined');
	});
});
