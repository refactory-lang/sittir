import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn } from '@sittir/common/testing';
import { Delimiter } from '@sittir/common/utils';
import python from '../src/index.ts';

type Read = { readonly $path: string; readonly [slot: string]: unknown };

const runtime = await portableOn(await createEngine(python, { api: 'strict' }));
const read = (source: string): Read => runtime.read(runtime.engine.parse(source)) as Read;
const roundTrip = (source: string): string => String(runtime.engine.render(runtime.build(read(source)) as never));
const firstOf = (source: string): unknown => (read(source).statements as readonly Read[])[0];

describe('the portable read', () => {
	it.each(['True', 'None', 'a'])('reads the expression statement node of %j on its own as the file read reads it, a unit literal included', (source) => {
		const line = runtime.engine.parse(`${source}\n`).statements()[0]! as unknown as { statements(): { items(): readonly unknown[] } };
		expect(runtime.read(line.statements().items()[0] as never)).toEqual(firstOf(`${source}\n`));
	});

	it('reads the wildcard case pattern as the wildcard pattern, by its text', () => {
		const source = 'match x:\n    case _:\n        pass\n';
		expect(firstOf(source)).toMatchObject({ arms: [{ $path: 'clause.case.match', pattern: '_' }] });
		expect(roundTrip(source)).toBe(source);
		expect(python.is.portable.pattern.wildcard('_')).toBe(true);
	});

	it('tells str, int, float and bool as the members of a union too', () => {
		const source = 'def f(a: int | None, b: list[int] | str | A) -> float | bool:\n    pass\n';
		expect(roundTrip(source)).toBe(source);
		const { string, integral, floating, boolean } = python.is.portable.type.primitive;
		const told = (given: Parameters<typeof string>[0]): string | undefined => (string(given) ? 'string' : integral(given) ? 'integral' : floating(given) ? 'floating' : boolean(given) ? 'boolean' : undefined);
		const types = [...runtime.engine.parse(source).$query().$descendants.ofType(python.kinds.Type)];
		expect(types.flatMap((type) => (told(type) === undefined ? [] : [[String(type), told(type)]]))).toEqual([
			['int', 'integral'],
			['int', 'integral'],
			['str', 'string'],
			['float', 'floating'],
			['bool', 'boolean']
		]);
	});

	it('reads str, int, float and bool in an annotation as their text, tells them from another name there, and builds them back', () => {
		const source = 'def f(a: str, b: list[int], c: Any) -> bool:\n    x: float = str(1)\n';
		const { returnType, parameters, statements } = firstOf(source) as { returnType: unknown; parameters: readonly Read[]; statements: readonly Read[] };
		expect([returnType, statements[0]!.type, ...parameters.map(({ type }) => type)]).toEqual(['bool', 'float', 'str', { $path: 'type.expression.instantiation', type: 'list', typeArguments: ['int'] }, 'Any']);
		expect(roundTrip(source)).toBe(source);
		const { string, integral, floating, boolean } = python.is.portable.type.primitive;
		const told = (given: Parameters<typeof string>[0]): readonly boolean[] => [string(given), integral(given), floating.float64(given), boolean(given)];
		const types = [...runtime.engine.parse(source).$query().$descendants.ofType(python.kinds.Type)];
		expect(types.map((type) => [String(type), told(type)])).toEqual([
			['str', [true, false, false, false]],
			['list[int]', [false, false, false, false]],
			['int', [false, true, false, false]],
			['Any', [false, false, false, false]],
			['bool', [false, false, false, true]],
			['float', [false, false, true, false]]
		]);
		expect([told('str'), told('Any')]).toEqual([told(types[0]!), told(types[3]!)]);
	});

	it('reads True, None and the ellipsis as their path and value, `pass` as its text, and builds them back', () => {
		const value = (source: string) => (firstOf(source) as Read).value;
		expect(value('x = True')).toEqual({ $path: 'literal.boolean.true', $value: true });
		expect(value('x = None')).toEqual({ $path: 'literal.null' });
		expect(value('x = ...')).toEqual({ $path: 'literal.ellipsis' });
		expect(firstOf('pass')).toBe('pass');
		for (const source of ['x = True', 'x = None', 'x = ...', 'pass']) expect(roundTrip(source)).toBe(`${source}\n`);
		// @ts-expect-error a value token reads as its path and value, so its guard takes no text
		expect(python.is.portable.literal.boolean('True')).toBe(false);
	});

	it.each([
		['r"\\\\"', 'literal.string.raw', '\\\\'],
		['r"a\\\\"', 'literal.string.raw', 'a\\\\'],
		['rb"\\\\"', 'literal.string.bytes.raw', '\\\\']
	])('reads the escape pairs a raw string\'s closer holds as its text, and builds %s back', (string, path, text) => {
		const source = `x = ${string}`;
		expect((firstOf(source) as Read).value).toEqual({ $path: path, $value: text });
		expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it.each(['f"""a"{b}c"""', 't"""\nwith {v}\n"""', 'b"""a\nb"""', 'rf"""{x}"""'])('builds the multiline string %s back multiline, by its claim\'s quote', (string) => {
		const source = `x = ${string}`;
		expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('reads a non-raw string\'s escape pair as its escape, not as text', () => {
		const source = 'x = "\\\\"';
		expect((firstOf(source) as Read).value).toEqual({ $path: 'literal.string', elements: [{ $path: 'literal.string.escape', $value: '\\' }] });
		expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it.each([
		['"\\x41"', 'x41'],
		['"\\101"', '101'],
		['"\\u0041"', 'u0041'],
		['"\\U00000041"', 'U00000041'],
		['"\\N{DASH}"', 'N{DASH}'],
		['"\\n"', 'n'],
		['f"{{"', '{{']
	])('reads the escape in %s as its text after the backslash, and builds it back in the form that text spells', (string, text) => {
		const source = `x = ${string}`;
		expect(((firstOf(source) as Read).value as Read).elements).toEqual([{ $path: 'literal.string.escape', $value: text }]);
		expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('reads a string\'s text and escapes by their paths, a format spec by its text, and builds them back', () => {
		const source = 'x = f"a{{b\\n{c:>3}"';
		expect((firstOf(source) as Read).value).toEqual({
			$path: 'literal.string.interpolated',
			elements: [
				{ $path: 'literal.string.text', $value: 'a' },
				{ $path: 'literal.string.escape', $value: '{{' },
				{ $path: 'literal.string.text', $value: 'b' },
				{ $path: 'literal.string.escape', $value: 'n' },
				{ $path: 'expression.interpolation', expression: 'c', formatSpec: { $path: 'expression.interpolation.format', elements: ['>3'] } }
			]
		});
		expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('reads a slot through its deepest route that seats a value, as the build places it', () => {
		const resource = { $path: 'element.resource', value: 'a', target: 'b' };
		expect(firstOf('with a as b: pass')).toMatchObject({ $path: 'statement.resource', resources: [resource] });
		expect(roundTrip('with a as b:\n    pass\n')).toBe('with a as b:\n    pass\n');
		expect(roundTrip('with a:\n    pass\n')).toBe('with a:\n    pass\n');
	});

	it('reads the legacy not-equal under its meaning, so `<>` builds back as `<>` and `!=` as `!=`', () => {
		expect(firstOf('a <> b')).toMatchObject({ $path: 'expression.binary.comparison.not_equal.legacy' });
		for (const source of ['a <> b', 'a != b', 'a < b <> c']) expect(roundTrip(source)).toBe(`${source}\n`);
	});

	it('reads one comparison operand as one value, though its route walks a list, and builds it back', () => {
		expect(firstOf('a not in b')).toMatchObject({ $path: 'expression.binary.membership.not_in', left: 'a', right: 'b' });
		expect(roundTrip('a not in b')).toBe('a not in b\n');
		expect(roundTrip('a < b <= c')).toBe('a < b <= c\n');
	});

	it('reads a literal its seat would not build back from a bare value as its path and value, and reads digit separators and exponent spellings by value', () => {
		expect(firstOf('x = 1j')).toMatchObject({ value: { $path: 'literal.number.integer.imaginary', $value: 1 } });
		expect(roundTrip('x = 1j')).toBe('x = 1j\n');
		expect(roundTrip('x = 0B1_1')).toBe('x = 0b11\n');
		expect(roundTrip('x = 1e-3')).toBe('x = 1e-3\n');
	});

	it('reads a literal inside a pattern whose slot holds only containers as its path and value, and builds it back', () => {
		const source = 'match x:\n    case 3j as b1:\n        pass\n';
		expect(firstOf(source)).toMatchObject({ arms: [{ pattern: { $path: 'pattern.declaration.variable', pattern: { $path: 'literal.number.integer.imaginary', $value: 3 }, name: 'b1' } }] });
		expect(roundTrip(source)).toBe(source);
	});

	it('reads a bare tuple\'s trailing comma as its flag where it holds two items or more, and builds it back from the flag', () => {
		const tuple = (source: string) => (firstOf(source) as Read).value;
		expect(tuple('x = 1, 2,')).toMatchObject({ $path: 'expression.collection.tuple.bare', $modifiers: ['trailingComma'] });
		expect(tuple('x = 1, 2')).not.toHaveProperty('$modifiers');
		expect(tuple('x = 1,')).not.toHaveProperty('$modifiers');
		expect((firstOf('a, b, = c') as Read).name).toMatchObject({ $path: 'pattern.expression.collection.tuple.bare', $modifiers: ['trailingComma'] });
		for (const source of ['x = 1, 2,\n', 'x = 1, 2\n', 'x = 1,\n', 'a, b, = c\n', 'for a, b, in c:\n    pass\n', 'match x:\n    case a, b,:\n        pass\n']) expect(roundTrip(source)).toBe(source);
		const built = (flags: readonly string[]) =>
			String(
				runtime.engine.render(
					runtime.build({ $path: 'declaration.variable', name: 'x', value: { $path: 'expression.collection.tuple.bare', $modifiers: flags, elements: ['a', 'b'] } } as never) as never
				)
			);
		expect(built(['trailingComma'])).toBe('x = a, b,');
		expect(built([])).toBe('x = a, b');
	});

	it.each(['x = a,\n', 'c[1,]\n', 'c[1]\n', 'c[1, 2,]\n', 'match x:\n    case a,:\n        pass\n', 'match a,:\n    case b:\n        pass\n', 'match a:\n    case b:\n        pass\n'])(
		'reads a one-item tuple back from its build without rendering, and a subscript or subject without its comma as its one value: %j',
		(source) => {
			const parsed = read(source);
			const built = runtime.build(parsed);
			expect(runtime.read(built as never)).toEqual(parsed);
			expect(String(runtime.engine.render(built as never))).toBe(source);
		}
	);

	it.each(['def f():\n    yield from x\n', 'match x:\n    case -1:\n        pass\n', 'match x:\n    case C(x=-1):\n        pass\n', 'a,\n', 'a, b\n', '1, 2, 3,\n', 'a, b,\n'])(
		'reads a kind its holder mounts as its own path, carrying nothing, and builds it back through the mount: %j',
		(source) => {
			const parsed = read(source);
			expect(JSON.stringify(parsed, (_key, value: unknown) => (typeof value === 'bigint' ? String(value) : value))).not.toContain('"$type"');
			const built = runtime.build(parsed);
			expect(runtime.read(built as never)).toEqual(parsed);
			expect(String(runtime.engine.render(built as never))).toBe(source);
		}
	);

	it('reads a delegating yield at its holder, a negative pattern number in its seat and a statement tuple as their paths', () => {
		const negative = { $path: 'literal.number.negative', value: { $path: 'literal.number.integer', $value: 1 } };
		expect(firstOf('def f():\n    yield from x\n')).toMatchObject({ statements: [{ $path: 'expression.yield.delegate', expression: 'x' }] });
		expect(firstOf('match x:\n    case -1:\n        pass\n')).toMatchObject({ arms: [{ pattern: negative }] });
		expect(firstOf('match x:\n    case C(x=-1):\n        pass\n')).toMatchObject({ arms: [{ pattern: { fields: [{ $path: 'pattern.element.struct.field', pattern: negative }] } }] });
		expect(firstOf('a, b,\n')).toEqual({ $path: 'expression.collection.tuple.bare', $modifiers: ['trailingComma'], elements: ['a', 'b'] });
		expect(() => runtime.build(negative as never)).toThrow('python builds no literal.number.negative');
	});

	it('reads a subscript or match subject list as the bare tuple by its comma, and builds its one item with the comma', () => {
		const expression = (source: string) => firstOf(source) as Read;
		const one = { $path: 'literal.number.integer', $value: 1 };
		expect(expression('c[1]\n')).toMatchObject({ $path: 'expression.subscript', index: one });
		expect(expression('c[1,]\n').index).toEqual({ $path: 'expression.collection.tuple.bare', elements: [one] });
		expect(expression('c[1, 2,]\n').index).toMatchObject({ $modifiers: ['trailingComma'] });
		expect((firstOf('match a:\n    case b:\n        pass\n') as Read).subject).toBe('a');
		expect((firstOf('match a,:\n    case b:\n        pass\n') as Read).subject).toEqual({ $path: 'expression.collection.tuple.bare', elements: ['a'] });
		const subscript = { $path: 'expression.subscript', object: 'c', index: { $path: 'expression.collection.tuple.bare', elements: ['b'] } };
		expect(String(runtime.engine.render(runtime.build(subscript as never) as never))).toBe('c[b,]');
		expect(runtime.read(runtime.build(subscript as never) as never)).toEqual(subscript);
	});

	it('reads a one-line body as all its statements, and builds it in the default block form', () => {
		expect(firstOf('def f(): pass')).toMatchObject({ statements: ['pass'] });
		for (const [source, block] of [
			['def f(): return 1\n', 'def f():\n    return 1\n'],
			['class A: x = 1\n', 'class A:\n    x = 1\n'],
			['if x: a; b\n', 'if x:\n    a\n    b\n']
		] as const) {
			expect(roundTrip(source)).toBe(block);
			expect(roundTrip(block)).toBe(block);
		}
	});

	it('reads a slice step whose group holds no expression as absent', () => {
		expect(roundTrip('c[::]')).toBe('c[:]\n');
	});

	it('reads the decorators of a decorated definition onto the definition, and builds them back around it', () => {
		const attributes = [{ $path: 'attribute', path: 'd' }];
		expect(firstOf('@d\ndef f():\n    pass\n')).toMatchObject({ $path: 'declaration.function', name: 'f', attributes });
		expect(firstOf('@d\nclass C:\n    pass\n')).toMatchObject({ $path: 'declaration.type.class', name: 'C', attributes });
		for (const source of ['@d\ndef f():\n    pass\n', '@d\nclass C:\n    pass\n', 'class C:\n    @staticmethod\n    def m():\n        pass\n']) expect(roundTrip(source)).toBe(source);
	});

	it.each(['except* A:', 'except* A as e:', 'except* (A, B):'])('builds an exception group handler %j back in its spelling', (handler) => {
		const source = `try:\n    pass\n${handler}\n    pass\n`;
		expect(roundTrip(source)).toBe(source);
	});

	it.each(['print a', 'print a,', 'print a, b,', 'print >> f', 'print >> f, a,'])('reads %j as one print statement and builds it back', (source) => {
		const statement = firstOf(source) as Read;
		expect(statement.$path).toBe('statement.print');
		expect(roundTrip(source)).toBe(`${source}\n`);
		expect(read(`${source}\n`).statements).toEqual([statement]);
	});

	it('reads Optional[X] as a nullable type of X, spells Optional back, and keeps another generic a generic', () => {
		const typeOf = (source: string) => (firstOf(source) as Read).type;
		expect(typeOf('x: Optional[int] = 1')).toEqual({ $path: 'type.expression.instantiation.nullable', type: 'int' });
		expect(roundTrip('x: Optional[int] = 1')).toBe('x: Optional[int] = 1\n');
		expect(String(runtime.engine.render(runtime.build({ $path: 'type.expression.instantiation.nullable', type: 'int' }) as never))).toBe('Optional[int]');
		expect(typeOf('x: List[int] = 1')).toEqual({ $path: 'type.expression.instantiation', type: 'List', typeArguments: ['int'] });
	});

	it('reads an unpacked generic type argument as the rest type of the generic, and an unpacked name as the rest type of the name', () => {
		const typeOf = (source: string) => (firstOf(source) as Read).type;
		const unpacked = (type: unknown) => ({ $path: 'type.element.spread', type });
		expect(typeOf('x: tuple[int, *tuple[str, ...]]')).toEqual({
			$path: 'type.expression.instantiation',
			type: 'tuple',
			typeArguments: ['int', unpacked({ $path: 'type.expression.instantiation', type: 'tuple', typeArguments: ['str', { $path: 'literal.ellipsis' }] })]
		});
		expect(typeOf('x: tuple[str, *Ts]')).toEqual({ $path: 'type.expression.instantiation', type: 'tuple', typeArguments: ['str', unpacked('Ts')] });
		const parameter = (((firstOf('def f(*args: *tuple[int, ...]):\n    pass\n') as Read).parameters as readonly Read[])[0] as Read).type;
		expect(parameter).toEqual(unpacked({ $path: 'type.expression.instantiation', type: 'tuple', typeArguments: ['int', { $path: 'literal.ellipsis' }] }));
		for (const source of ['x: tuple[int, *tuple[str, ...]]\n', 'x: tuple[str, *Ts]\n', 'def f(*args: *tuple[int, ...]):\n    pass\n', 'def f(*args: *Ts):\n    pass\n'])
			expect(roundTrip(source)).toBe(source);
	});

	it.each([
		['__x', 'x'],
		['__x_', 'x_'],
		['___x', '_x']
	])('reads the mangled name %s as privateName with its stem as the name, and spells __ back', (name, stem) => {
		const method = `class C:\n    def ${name}(self):\n        pass\n`;
		const member = `self.${name}\n`;
		expect(((firstOf(method) as Read).members as readonly Read[])[0]).toMatchObject({ $path: 'declaration.member.method', $modifiers: ['privateName'], name: stem });
		expect(firstOf(member)).toEqual({ $path: 'expression.member', $modifiers: ['privateName'], object: 'self', property: stem });
		for (const source of [method, member]) expect(roundTrip(source)).toBe(source);
		expect(String(runtime.engine.render(runtime.build({ $path: 'expression.member', $modifiers: ['privateName'], object: 'self', property: stem }) as never))).toBe(`self.${name}`);
	});

	it.each(['__eq__', '__'])('reads %s as no private name', (name) => {
		const statement = (read(`self.${name}\n`).statements as readonly Read[])[0]!;
		expect(statement).toEqual({ $path: 'expression.member', object: 'self', property: name });
	});

	it('refuses a private name whose stem spells no mangled name, and a plain name that reads as private', () => {
		expect(() => runtime.build({ $path: 'expression.member', $modifiers: ['privateName'], object: 'self', property: 'x__' })).toThrow(/does not match/);
		expect(() => runtime.build({ $path: 'expression.member', object: 'self', property: '__x' })).toThrow(/reads as privateName/);
	});

	it('carries a node whose read passes through a parse error, so the error text survives the round trip', () => {
		const source = 'x: tuple[int, **P]\n';
		const carried: unknown[] = [];
		runtime.read(runtime.engine.parse(source), (_, carry) => carried.push(carry));
		expect(carried).toEqual([{ reason: 'error' }]);
		expect(roundTrip(source)).toBe(source);
	});

	it('carries the node a parser-inserted token sits in, so its rebuild writes no token the source lacks', () => {
		const source = 'def f(:\n    pass\n';
		const carried: unknown[] = [];
		runtime.read(runtime.engine.parse(source), (_, carry) => carried.push(carry));
		expect(carried).toEqual([{ reason: 'error' }]);
		expect(roundTrip(source)).toBe(source);
	});

	it('reads a print statement\'s destination and arguments, and its trailing comma as a flag', () => {
		expect(firstOf('print a, b,')).toEqual({ $path: 'statement.print', arguments: ['a', 'b'], $modifiers: ['suppressNewline'] });
		expect(firstOf('print >> f')).toEqual({ $path: 'statement.print', destination: 'f', arguments: [] });
		expect(firstOf('print >> f, a,')).toEqual({ $path: 'statement.print', destination: 'f', arguments: ['a'], $modifiers: ['suppressNewline'] });
	});

	it('refuses a print statement\'s trailing comma after no arguments', () => {
		expect(() => runtime.build({ $path: 'statement.print', destination: 'f', arguments: [], $modifiers: ['suppressNewline'] } as never)).toThrow(
			'suppressNewline is the trailing separator of arguments, which holds nothing'
		);
	});

	it('refuses a print statement with no destination and no arguments, naming the list', () => {
		expect(() => runtime.build({ $path: 'statement.print', arguments: [] } as never)).toThrow('statement.print.arguments requires at least one element');
	});

	it('renders a print statement\'s trailing comma by its flag, whatever the render options say', () => {
		const render = (flags: readonly string[], options?: object): string =>
			String(runtime.engine.render(runtime.build({ $path: 'statement.print', arguments: ['a'], $modifiers: flags } as never) as never, options as never));
		expect(render([])).toBe('print a');
		expect(render(['suppressNewline'])).toBe('print a,');
		expect(render(['suppressNewline'], { printArguments: { item: { delimiter: Delimiter.None } } })).toBe('print a,');
	});
});
