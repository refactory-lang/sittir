import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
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

const rows: ReadonlyArray<readonly [row: string, source: string, path: string, read: Record<string, unknown>, gone: readonly string[]]> = [
	['N2', 'f"{x!r:>10}"\n', 'expression.interpolation', { expression: 'x', conversion: '!r', formatSpec: { $path: 'expression.interpolation.format' } }, ['typeConversion', 'formatSpecifier']],
	['N3', 'exec code in g, l\n', 'statement.exec', { code: 'code', globals: 'g', locals: 'l' }, ['inClauses']],
	['N3', 'exec code in g\n', 'statement.exec', { code: 'code', globals: 'g' }, ['inClauses', 'locals']],
	['N4', 'print a, b,\n', 'statement.print', { arguments: ['a', 'b'], $modifiers: ['suppressNewline'] }, ['trailingComma', '$flags']],
	['N6', 'del a, b[1]\n', 'statement.delete', { targets: { $path: 'expression.collection.tuple.bare' } }, ['expressions']],
	['N8', 'match x:\n    case -1 + 2j:\n        pass\n', 'pattern.expression.binary.arithmetic.add', { $modifiers: ['negative'] }, ['$flags']],
	['N26', 'class C:\n    def __init__(self):\n        "doc"\n', 'declaration.member.constructor', { doc: { $path: 'literal.string' } }, ['name']],
	[
		'C14',
		'def f(a, b: int, c=1, d: int = 2):\n    pass\n',
		'declaration.function',
		{
			parameters: [
				'a',
				{ $path: 'declaration.parameter', name: 'b', type: 'int' },
				{ $path: 'declaration.parameter', name: 'c', default: { $path: 'literal.number.integer' } },
				{ $path: 'declaration.parameter', name: 'd', type: 'int', default: { $path: 'literal.number.integer' } }
			]
		},
		[]
	],
	['C16', 'try:\n    pass\nexcept* E:\n    pass\n', 'clause.catch', { type: 'E', $modifiers: ['group'] }, ['$flags']],
	['Y14', 'match x:\n    case A | B | C:\n        pass\n', 'pattern.expression.binary.logical.or', { patterns: [expect.objectContaining({ name: 'A' }), expect.objectContaining({ name: 'B' }), expect.objectContaining({ name: 'C' })] }, ['left', 'right']],
	['Y31', 'x: int | None\n', 'type.expression.binary.logical.or', { types: ['int', { $path: 'literal.null' }] }, ['left', 'right']],
	['Y31', 'x: None | list[str]\n', 'type.expression.binary.logical.or', { types: [{ $path: 'literal.null' }, { $path: 'type.expression.instantiation', type: 'list', typeArguments: ['str'] }] }, ['left', 'right']],
	['Y31', 'x: int | list[str] | None\n', 'type.expression.binary.logical.or', { types: ['int', { $path: 'type.expression.instantiation', type: 'list', typeArguments: ['str'] }, { $path: 'literal.null' }] }, ['left', 'right']],
	['Y31', 'def f(a: int | None = None) -> str | None:\n    pass\n', 'declaration.function', { returnType: { $path: 'type.expression.binary.logical.or', types: ['str', { $path: 'literal.null' }] } }, []],
	['Y31', 'type X = int | str\n', 'type.expression.binary.logical.or', { types: ['int', 'str'] }, []],
	['Y31', 'x: (A | B) | C\n', 'type.expression.binary.logical.or', { types: [{ $path: 'expression.parenthesized', expression: { $path: 'expression.binary.bitwise.or', left: 'A', right: 'B' } }, 'C'] }, []],
	['Y31', 'x: t.List[int | None]\n', 'expression.binary.bitwise.or', { left: 'int', right: { $path: 'literal.null' } }, []],
	['Y31', 'x: Callable[[int | None], str]\n', 'expression.binary.bitwise.or', { left: 'int', right: { $path: 'literal.null' } }, []],
	['Y31', 'X = int | str\n', 'expression.binary.bitwise.or', { left: 'int', right: 'str' }, []],
	['Y31', 'x: int | str if a else b\n', 'expression.conditional', { consequence: { $path: 'expression.binary.bitwise.or', left: 'int', right: 'str' }, condition: 'a', alternative: 'b' }, []],
	['Y31', 'def f(x: int | str if a else b):\n    pass\n', 'expression.conditional', { consequence: { $path: 'expression.binary.bitwise.or', left: 'int', right: 'str' }, condition: 'a', alternative: 'b' }, []],
	['Y31', 'def f() -> int | str if a else b:\n    pass\n', 'expression.conditional', { consequence: { $path: 'expression.binary.bitwise.or', left: 'int', right: 'str' }, condition: 'a', alternative: 'b' }, []],
	['Y31', 'x: int | str | y if a else b\n', 'expression.conditional', { consequence: { $path: 'expression.binary.bitwise.or', left: { $path: 'expression.binary.bitwise.or', left: 'int', right: 'str' }, right: 'y' }, condition: 'a', alternative: 'b' }, []],
	['Y31', 'x: list[int] | str if a else b\n', 'expression.conditional', { consequence: { $path: 'expression.binary.bitwise.or', left: { $path: 'expression.subscript', object: 'list', index: 'int' }, right: 'str' }, condition: 'a', alternative: 'b' }, []],
	['Y31', 'x: a if b else int | str\n', 'expression.conditional', { consequence: 'a', condition: 'b', alternative: { $path: 'expression.binary.bitwise.or', left: 'int', right: 'str' } }, []],
	['Y31', 'x: int | str or y\n', 'expression.binary.logical.or', { left: { $path: 'expression.binary.bitwise.or', left: 'int', right: 'str' }, right: 'y' }, []],
	['Y31', 'x: int | str and y\n', 'expression.binary.logical.and', { left: { $path: 'expression.binary.bitwise.or', left: 'int', right: 'str' }, right: 'y' }, []],
	['Y31', 'x: int | str == y\n', 'expression.binary.comparison.equal', { left: { $path: 'expression.binary.bitwise.or', left: 'int', right: 'str' }, right: 'y' }, []],
	['Y31', 'x: not int | str\n', 'expression.unary.not', {}, []],
	['Y31', 'x: lambda: int | str\n', 'expression.lambda', {}, []],
	['Y31', 'x: a ^ b | c\n', 'type.expression.binary.logical.or', { types: [{ $path: 'expression.binary.bitwise.xor', left: 'a', right: 'b' }, 'c'] }, []],
	['Y31', 'x: a | b ^ c | d\n', 'type.expression.binary.logical.or', { types: ['a', { $path: 'expression.binary.bitwise.xor', left: 'b', right: 'c' }, 'd'] }, []],
	['Y31', 'x: int | A[int].B\n', 'type.expression.binary.logical.or', { types: ['int', { $path: 'identifier.qualified', name: 'B' }] }, []],
	['Y31', 'x: A[int] | B[int].C\n', 'type.expression.binary.logical.or', { types: [{ $path: 'type.expression.instantiation', type: 'A', typeArguments: ['int'] }, { $path: 'identifier.qualified', name: 'C' }] }, []],
	['Y31', 'x: list[int] | str or y\n', 'expression.binary.logical.or', { right: 'y' }, []],
	['Y31', 'x: int | (a if b else c)\n', 'type.expression.binary.logical.or', { types: ['int', { $path: 'expression.parenthesized' }] }, []],
	['Y32', 'x: A[int]\n', 'type.expression.instantiation', { type: 'A', typeArguments: ['int'] }, ['name']],
	['Y32', 'x: A[int] | None\n', 'type.expression.binary.logical.or', { types: [{ $path: 'type.expression.instantiation', type: 'A', typeArguments: ['int'] }, { $path: 'literal.null' }] }, []],
	['Y32', 'x: A[int][str]\n', 'expression.subscript', { object: { $path: 'expression.subscript', object: 'A', index: 'int' }, index: 'str' }, []],
	['Y32', 'x: A[int](3)\n', 'expression.call', { callee: { $path: 'expression.subscript', object: 'A', index: 'int' }, arguments: [{ $path: 'literal.number.integer', $value: 3 }] }, []],
	['Y32', 'x: A[int] + B\n', 'expression.binary.arithmetic.add', { left: { $path: 'expression.subscript', object: 'A', index: 'int' }, right: 'B' }, []],
	['Y32', 'x: A[int].B[str]\n', 'expression.subscript', { object: { $path: 'expression.member', object: { $path: 'expression.subscript', object: 'A', index: 'int' }, property: 'B' }, index: 'str' }, []],
	['Y32', 'x: A[int] if B else C\n', 'expression.conditional', { consequence: { $path: 'expression.subscript', object: 'A', index: 'int' }, condition: 'B', alternative: 'C' }, []],
	['Y32', 'x: int | A[int][str]\n', 'type.expression.binary.logical.or', { types: ['int', { $path: 'expression.subscript', object: { $path: 'expression.subscript', object: 'A', index: 'int' }, index: 'str' }] }, []],
	['Y32', 'type X = A[int][str]\n', 'expression.subscript', { object: { $path: 'expression.subscript', object: 'A', index: 'int' }, index: 'str' }, []],
	['Y20', 'with a as b:\n    pass\n', 'element.resource', { value: 'a', target: 'b' }, []],
	['Y20', 'try:\n    pass\nexcept E as e:\n    pass\n', 'clause.catch', { type: 'E', name: 'e' }, []],
	[
		'Y21',
		'match x:\n    case {"k": v, **rest}:\n        pass\n',
		'pattern.expression.collection.map',
		{ elements: [{ $path: 'pattern.element.pair', key: { $path: 'literal.string' }, value: { name: 'v' } }, { $path: 'pattern.element.spread.map', pattern: 'rest' }] },
		[]
	],
	[
		'Y21',
		'match x:\n    case {1 + 2j: v, a.b: w, -1: z}:\n        pass\n',
		'pattern.expression.collection.map',
		{
			elements: [
				{ $path: 'pattern.element.pair', key: { $path: 'pattern.expression.binary.arithmetic.add' }, value: { name: 'v' } },
				{ $path: 'pattern.element.pair', key: { $path: 'identifier.qualified', name: 'b' }, value: { name: 'w' } },
				{ $path: 'pattern.element.pair', key: { $path: 'literal.number.negative' }, value: { name: 'z' } }
			]
		},
		[]
	],
	['D1', 'f(x)\n', 'expression.call', { callee: 'f', arguments: ['x'] }, ['function']],
	['D1', 'o.m(x)\n', 'expression.call.member', { callee: { $path: 'expression.member', object: 'o', property: 'm' } }, ['function']],
	['D4', 'f(key=1)\n', 'argument.named', { parameter: 'key' }, ['name']],
	['D9', 'match p:\n    case Point(x=px):\n        pass\n', 'pattern.element.struct.field', { member: 'x' }, ['name', 'field']],
	['D16', 'from a.b import c\n', 'statement.import.from', { module: { $path: 'identifier.qualified' } }, ['moduleName']],
	['D16', 'from .. import x\n', 'statement.import.from', { level: 2, names: [{ $path: 'identifier.qualified', name: 'x' }] }, ['name', 'module']],
	['D16', 'from .. m import x\n', 'statement.import.from', { level: 2, module: { $path: 'identifier.qualified', name: 'm' }, names: [{ $path: 'identifier.qualified', name: 'x' }] }, ['name', 'moduleName']],
	['D15', 'import a.b as c\n', 'declaration.import.namespace', { module: { $path: 'identifier.qualified' }, name: 'c' }, ['rename', 'alias', 'export']],
	['D15', 'import a, b as c\n', 'declaration.import.namespace', { module: { $path: 'identifier.qualified', name: 'b' }, name: 'c' }, ['rename', 'alias', 'export']],
	['D15', 'from m import x as y\n', 'declaration.import.specifier', { export: { $path: 'identifier.qualified', name: 'x' }, name: 'y' }, ['rename', 'alias', 'module']],
	['A5', 'class A:\n    @x.setter\n    def x(self, v):\n        pass\n', 'declaration.member.accessor.setter', { name: 'x', parameter: 'v', attributes: [] }, ['parameters']],
	['A5', 'class A:\n    @x.setter\n    def x(self, v, w):\n        pass\n', 'declaration.member.method', { name: 'x', parameters: ['v', 'w'], attributes: [{ $path: 'attribute', path: { $path: 'identifier.qualified', name: 'setter', qualifier: { $path: 'identifier.qualified', name: 'x' } } }] }, []],
	['R1', 'class A:\n    def m(self, a):\n        pass\n', 'declaration.member.method', { name: 'm', parameters: ['a'] }, []],
	['R1', 'class A:\n    def m(self):\n        pass\n', 'declaration.member.method', { name: 'm', parameters: [] }, []],
	['R1', 'class A:\n    def m(self, /, a):\n        pass\n', 'declaration.member.method', { name: 'm', parameters: ['/', 'a'] }, []],
	['R1', 'class A:\n    def __init__(self, x):\n        pass\n', 'declaration.member.constructor', { parameters: ['x'] }, ['name']],
	['R1', 'class A:\n    def __eq__(self, o):\n        pass\n', 'declaration.member.method.special', { name: '__eq__', parameters: ['o'] }, []],
	['R1', 'class A:\n    def __m(self, a):\n        pass\n', 'declaration.member.method.private_name', { name: 'm', parameters: ['a'] }, []],
	['R1', 'class A:\n    @override\n    def f(self, a):\n        pass\n', 'declaration.member.method', { $modifiers: ['override'], name: 'f', parameters: ['a'], attributes: [] }, []],
	['R2', 'class A:\n    def _make(op):\n        pass\n', 'declaration.function', { name: '_make', parameters: ['op'] }, []],
	['R2', 'class A:\n    def register(cls, sub):\n        pass\n', 'declaration.function', { name: 'register', parameters: ['cls', 'sub'] }, []],
	['R2', 'class A:\n    def m():\n        pass\n', 'declaration.function', { name: 'm', parameters: [] }, []],
	['R2', 'class A:\n    def m(*args):\n        pass\n', 'declaration.function', { name: 'm', parameters: [{ $path: expect.any(String) }] }, []],
	['R2', 'class A:\n    def m(self: Self):\n        pass\n', 'declaration.function', { name: 'm', parameters: [{ $path: 'declaration.parameter', name: 'self', type: 'Self' }] }, []],
	['R2', 'class A:\n    @classmethod\n    def f(mcls):\n        pass\n', 'declaration.function', { name: 'f', parameters: ['mcls'], attributes: [{ $path: 'attribute', path: 'classmethod' }] }, []],
	['R2', 'class A:\n    @property\n    def p(self, a):\n        pass\n', 'declaration.member.method', { name: 'p', parameters: ['a'] }, []],
	['R2', 'class A:\n    def __init__(cls, name):\n        pass\n', 'declaration.function', { name: '__init__', parameters: ['cls', 'name'] }, []],
	['R2', 'class A:\n    def __init__(me):\n        pass\n', 'declaration.function', { name: '__init__', parameters: ['me'] }, []],
	['R2', 'class A:\n    def __init__(*args):\n        pass\n', 'declaration.function', { name: '__init__', parameters: [{ $path: expect.any(String) }] }, []],
	['R2', 'class A:\n    def __init__():\n        pass\n', 'declaration.function', { name: '__init__', parameters: [] }, []],
	['R3', 'class A:\n    @staticmethod\n    def f(a):\n        pass\n', 'declaration.member.method.static', { name: 'f', parameters: ['a'], attributes: [] }, []],
	['R3', 'class A:\n    @classmethod\n    def f(cls, a):\n        pass\n', 'declaration.member.method.class', { name: 'f', parameters: ['a'], attributes: [] }, []],
	['R4', 'class A:\n    def __new__(cls, x):\n        pass\n', 'declaration.member.method.special', { name: '__new__', parameters: ['cls', 'x'] }, []],
	['R4', 'class A:\n    def __init_subclass__(cls, **kw):\n        pass\n', 'declaration.member.method.special', { name: '__init_subclass__', parameters: ['cls', { $path: expect.any(String) }] }, []],
	['R4', 'class A:\n    def __class_getitem__(cls, item):\n        pass\n', 'declaration.member.method.special', { name: '__class_getitem__', parameters: ['cls', 'item'] }, []],
	['R3', 'class A:\n    @staticmethod\n    @override\n    def f(a):\n        pass\n', 'declaration.member.method.static', { $modifiers: ['override'], name: 'f', parameters: ['a'], attributes: [] }, []],
	['R3', 'class A:\n    @typing.override\n    @classmethod\n    def f(cls, a):\n        pass\n', 'declaration.member.method.class', { $modifiers: ['override'], name: 'f', parameters: ['a'], attributes: [] }, []],
	['R4', 'class A:\n    @override\n    def __new__(cls):\n        pass\n', 'declaration.member.method.special', { $modifiers: ['override'], name: '__new__', parameters: ['cls'], attributes: [] }, []],
	['R2', 'class A:\n    @override\n    def f(x):\n        pass\n', 'declaration.function', { name: 'f', parameters: ['x'], attributes: [{ $path: 'attribute', path: 'override' }] }, ['$modifiers']],
	['R5', 'class A:\n    if c:\n        def m(self, a):\n            pass\n', 'declaration.function', { name: 'm', parameters: ['self', 'a'] }, []],
	['Y38', 'x = a ^ b & c\n', 'expression.binary.bitwise.xor', { left: 'a', right: { $path: 'expression.binary.bitwise.and', left: 'b', right: 'c' } }, []],
	['Y38', 'x = a & b ^ c\n', 'expression.binary.bitwise.xor', { left: { $path: 'expression.binary.bitwise.and', left: 'a', right: 'b' }, right: 'c' }, []],
	['Y38', 'x = a ^ b & c | d\n', 'expression.binary.bitwise.or', { left: { $path: 'expression.binary.bitwise.xor', left: 'a', right: { $path: 'expression.binary.bitwise.and', left: 'b', right: 'c' } }, right: 'd' }, []],
	['Y38', 'async def f():\n    await a ** b\n', 'expression.binary.arithmetic.exponent', { left: { $path: 'expression.await', expression: 'a' }, right: 'b' }, []],
	['Y38', 'async def f():\n    -await a.b\n', 'expression.await', { expression: { $path: 'expression.member', object: 'a', property: 'b' } }, []],
	['Y38', 'return *a, b\n', 'expression.collection.tuple.bare', { elements: [{ $path: 'element.spread', expression: 'a' }, 'b'] }, []],
	['Y38', 'return *a.b, z\n', 'element.spread', { expression: { $path: 'expression.member', object: 'a', property: 'b' } }, []],
	['Y38', 'y = *f(), z\n', 'element.spread', { expression: { $path: 'expression.call', callee: 'f' } }, []],
	['Y38', 'y = *a | b, z\n', 'element.spread', { expression: { $path: 'expression.binary.bitwise.or', left: 'a', right: 'b' } }, []],
	['Y38', 'y = *[a], z\n', 'element.spread', { expression: { $path: 'expression.collection.list', elements: ['a'] } }, []],
	['Y38', '*a, b\n', 'expression.collection.tuple.bare', { elements: [{ $path: 'element.spread', expression: 'a' }, 'b'] }, []],
	['Y38', 'B[*a | c]\n', 'element.spread', { expression: { $path: 'expression.binary.bitwise.or', left: 'a', right: 'c' } }, []],
	['Y38', 'B[*"s"]\n', 'element.spread', { expression: { $path: 'literal.string' } }, []],
	['Y38', 'for i in *(a), b:\n    pass\n', 'element.spread', { expression: { $path: 'expression.parenthesized', expression: 'a' } }, []],
	['Y38', 'f"{*[a], b}"\n', 'expression.interpolation', { expression: { $path: 'expression.collection.tuple.bare', elements: [{ $path: 'element.spread', expression: { $path: 'expression.collection.list' } }, 'b'] } }, []],
	['Y38', 'match *a, b:\n    case c:\n        pass\n', 'statement.match', { subject: { $path: 'expression.collection.tuple.bare', elements: [{ $path: 'element.spread', expression: 'a' }, 'b'] } }, []],
	['Y38', 'x = [*a for a in b]\n', 'expression.comprehension.list', { body: { $path: 'element.spread', expression: 'a' } }, []],
	['Y38', 'x = {*a for a in b}\n', 'expression.comprehension.set', { body: { $path: 'element.spread', expression: 'a' } }, []],
	['Y38', 'x = (*a for a in b)\n', 'expression.comprehension.generator', { body: { $path: 'element.spread', expression: 'a' } }, []],
	['Y38', 'x = (*a or b for a in c)\n', 'expression.comprehension.generator', { body: { $path: 'element.spread', expression: { $path: 'expression.binary.logical.or', left: 'a', right: 'b' } } }, []],
	['Y38', 'f(*a if b else c)\n', 'element.spread', { expression: { $path: 'expression.conditional', consequence: 'a', condition: 'b', alternative: 'c' } }, []],
	['Y38', 'x = {k: a if c else b}\n', 'element.pair', { value: { $path: 'expression.conditional', consequence: 'a', condition: 'c', alternative: 'b' } }, []],
	['Y38', 'q = {"k": a if b else c}\n', 'element.pair', { value: { $path: 'expression.conditional', consequence: 'a', condition: 'b', alternative: 'c' } }, []],
	['Y38', 'x = {**a for a in b}\n', 'expression.comprehension.map', { body: { $path: 'element.spread.map', expression: 'a' } }, []],
	['Y38', '*a, b = c\n', 'pattern.element.spread', { pattern: 'a' }, []],
	['Y38', 'with (x := a, b):\n    pass\n', 'statement.resource', { resources: [{ $path: 'element.resource', value: { $path: 'expression.collection.tuple', elements: [{ $path: 'expression.assignment', left: 'x', right: 'a' }, 'b'] } }] }, []],
	['Y38', 'with (b, x := a):\n    pass\n', 'statement.resource', { resources: [{ $path: 'element.resource', value: { $path: 'expression.collection.tuple', elements: ['b', { $path: 'expression.assignment', left: 'x', right: 'a' }] } }] }, []],
	['Y38', 'with (x := a,):\n    pass\n', 'statement.resource', { resources: [{ $path: 'element.resource', value: { $path: 'expression.collection.tuple', elements: [{ $path: 'expression.assignment', left: 'x', right: 'a' }] } }] }, []],
	['Y38', 'with (a, *b):\n    pass\n', 'statement.resource', { resources: [{ $path: 'element.resource', value: { $path: 'expression.collection.tuple', elements: ['a', { $path: 'element.spread', expression: 'b' }] } }] }, []],
	['Y38', 'with (a,) as c:\n    pass\n', 'statement.resource', { resources: [{ $path: 'element.resource', value: { $path: 'expression.collection.tuple', elements: ['a'] }, target: 'c' }] }, []],
	['Y38', 'def f():\n    with (yield a, b):\n        pass\n', 'statement.resource', { resources: [{ $path: 'element.resource', value: { $path: 'expression.parenthesized', expression: { $path: 'expression.yield' } } }] }, []],
	['Y38', 'with (a, b) as c:\n    pass\n', 'statement.resource', { resources: [{ $path: 'element.resource', value: { $path: 'expression.collection.tuple', elements: ['a', 'b'] }, target: 'c' }] }, []],
	['Y38', 'with (a, b)[0]:\n    pass\n', 'statement.resource', { resources: [{ $path: 'element.resource', value: { $path: 'expression.subscript', object: { $path: 'expression.collection.tuple', elements: ['a', 'b'] } } }] }, []],
	['Y38', 'with (b, x := a) as d:\n    pass\n', 'statement.resource', { resources: [{ $path: 'element.resource', value: { $path: 'expression.collection.tuple', elements: ['b', { $path: 'expression.assignment', left: 'x', right: 'a' }] }, target: 'd' }] }, []],
	['Y38', 'with (x := a):\n    pass\n', 'statement.resource', { resources: [{ $path: 'element.resource', value: { $path: 'expression.parenthesized', expression: { $path: 'expression.assignment', left: 'x', right: 'a' } } }] }, []],
	['Y38', 'def f(*args: *a.b):\n    pass\n', 'type.element.spread', { type: { $path: 'expression.member', object: 'a', property: 'b' } }, []]
];

const refused: ReadonlyArray<readonly [row: string, source: string]> = [
	['Y20', 'x = a as b\n'],
	['Y20', 'f(a as b)\n'],
	['Y21', 'match x:\n    case {**rest, "k": v}:\n        pass\n'],
	['Y21', 'match x:\n    case {**a, **b}:\n        pass\n'],
	['Y28', 'match x:\n    case {_: v}:\n        pass\n'],
	['Y28', 'match x:\n    case {[1]: v}:\n        pass\n'],
	['Y28', 'match x:\n    case {(1, 2): v}:\n        pass\n'],
	['Y28', 'match x:\n    case {1 | 2: v}:\n        pass\n'],
	['Y28', 'match x:\n    case {C(): v}:\n        pass\n'],
	['Y28', 'match x:\n    case {{}: v}:\n        pass\n'],
	['Y28', 'match x:\n    case {(1): v}:\n        pass\n'],
	['Y28', 'match x:\n    case {a: v}:\n        pass\n'],
	['Y31', 'x: int | not str\n'],
	['Y31', 'x: int | lambda: str\n'],
	['Y38', 'y = 1 + *a\n'],
	['Y38', 'y = -*a\n'],
	['Y38', 'if *a:\n    pass\n'],
	['Y38', 'y = *a\n'],
	['Y38', 'return *a\n'],
	['Y38', 'for i in *[a]:\n    pass\n'],
	['Y38', 'f"{*[a]}"\n'],
	['Y38', 'match *a:\n    case b:\n        pass\n'],
	['Y38', 'x = (*a)\n'],
	['Y38', 'x = [a if b]\n'],
	['Y38', 'with x := a:\n    pass\n'],
	['Y38', 'with (x := a, b as c):\n    pass\n'],
	['Y38', 'with (a as b, x := c):\n    pass\n']
];

const normalized: ReadonlyArray<readonly [row: string, source: string, path: string, read: Record<string, unknown>, built: string]> = [
	['Y20', 'with (a as b, c as d):\n    pass\n', 'statement.resource', { resources: [{ value: 'a', target: 'b' }, { value: 'c', target: 'd' }] }, 'with a as b, c as d:\n    pass\n'],
	['Y38', 'with (open(p)):\n    pass\n', 'statement.resource', { resources: [{ value: { $path: 'expression.call', callee: 'open' } }] }, 'with open(p):\n    pass\n'],
	['Y38', 'with (\n    a if b else c\n):\n    pass\n', 'statement.resource', { resources: [{ value: { $path: 'expression.conditional' } }] }, 'with a if b else c:\n    pass\n'],
	['Y38', 'with (a,):\n    pass\n', 'statement.resource', { resources: [{ value: 'a' }] }, 'with a:\n    pass\n'],
	['D15', 'from m import (x as y, z)\n', 'declaration.import.specifier', { export: { $path: 'identifier.qualified', name: 'x' }, name: 'y' }, 'from m import x as y, z\n']
];

describe.each(Object.entries(engines))('python reads take the compiler names, and build back, in %s storage', (_, engine) => {
	const runtime = portableOn(engine);

	it('D16: a relative import reads its module, and builds it after the dots with a space, which no option reaches yet', async () => {
		const { read: readOf, build } = await runtime;
		const [relative] = readsAt(readOf(engine.parse('from .m import x\n') as never), 'statement.import.from');
		expect(relative).toMatchObject({ level: 1, module: { $path: 'identifier.qualified', name: 'm' } });
		expect(relative).not.toHaveProperty('name');
		expect(String(engine.render(build(readOf(engine.parse('from .m import x\n') as never) as never) as never))).toBe('from . m import x\n');
	});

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

	it.each(refused)('%s: %j is refused at parse, as CPython refuses it', (_row, source) => {
		expect((engine.parse(source) as { $errors: readonly unknown[] }).$errors.length).toBeGreaterThan(0);
	});

	it.each(normalized)('%s: %j reads %s, and builds the preferred form', async (_row, source, path, read, built) => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		const { read: readOf, build } = await runtime;
		const [found] = readsAt(readOf(parsed as never), path);
		expect(found, path).toBeDefined();
		expect(found).toMatchObject(read);
		expect(String(engine.render(build(readOf(engine.parse(source) as never) as never) as never))).toBe(built);
	});
});
