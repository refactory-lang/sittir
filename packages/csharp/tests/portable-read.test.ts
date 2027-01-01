import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

type Read = { readonly $path?: string } & Readonly<Record<string, unknown>>;

const integer = (value: number) => ({ $path: 'literal.number.integer', $value: value });
const list = 'expression.collection.list';

describe.each(Object.entries(engines))("C#'s portable reading, in %s storage", (_, engine) => {
	const readOf = async (source: string) => {
		const parsed = engine.parse(source);
		expect(parsed.$errors).toHaveLength(0);
		const runtime = await portableOn(engine);
		const file = runtime.read(parsed as never) as unknown as { readonly statements: readonly Read[] };
		return { statement: file.statements[0]!, rebuilt: runtime.rebuilt(file as never) };
	};
	const valueOf = async (expression: string) => {
		const { statement, rebuilt } = await readOf(`x = ${expression};`);
		expect(rebuilt).toBe(`x = ${expression};\n`);
		return statement.right as Read;
	};
	const memberOf = async (member: string) => {
		const { statement, rebuilt } = await readOf(`class C { ${member} }`);
		expect(rebuilt.replace(/\s+/g, ' ')).toContain(member);
		return (statement.members as readonly Read[])[0]!;
	};

	it('reads the brackets of an array from the outside in: the first are its own lengths, each later pair a dimension', async () => {
		const { statement } = await readOf('int[][,] x;');
		expect(statement.type).toMatchObject({ $path: 'type.expression.collection.list', element: 'int', lengths: [], dimensions: [{ $path: 'type.element.dimension', lengths: [null, null] }] });
		expect(await valueOf('new int[3][]')).toMatchObject({ $path: list, type: 'int', lengths: [integer(3)], dimensions: [{ lengths: [] }] });
		expect(await valueOf('new int[2, 3]')).toMatchObject({ $path: list, type: 'int', lengths: [integer(2), integer(3)], dimensions: [] });
	});

	it('reads the index of an initializer as an access, and brackets that stand alone as a list', async () => {
		const value = (await readOf('x = new T { ["a"] = 1 };')).statement.right as Read;
		expect(value.initializers).toMatchObject([{ $path: 'expression.assignment', left: { $path: 'expression.subscript.implicit', index: { $path: 'literal.string' } }, right: integer(1) }]);
		expect(await valueOf('[a]')).toMatchObject({ $path: list, elements: ['a'] });
	});

	it('joins patterns of one operator in one list, and `and` binds before `or`', async () => {
		const or = 'pattern.expression.binary.logical.or';
		const and = 'pattern.expression.binary.logical.and';
		expect((await valueOf('a is 1 or 2 or 3')).right).toMatchObject({ $path: or, patterns: [integer(1), integer(2), integer(3)] });
		expect((await valueOf('a is 1 and 2 or 3 and 4')).right).toMatchObject({
			$path: or,
			patterns: [
				{ $path: and, patterns: [integer(1), integer(2)] },
				{ $path: and, patterns: [integer(3), integer(4)] }
			]
		});
	});

	it.each([
		[String.raw`"\n"`, 'n'],
		[String.raw`"\\"`, '\\'],
		[String.raw`"\x41"`, 'x41'],
		[String.raw`"\u0041"`, 'u0041'],
		[String.raw`"\U00000041"`, 'U00000041'],
		[String.raw`$"\n"`, 'n']
	])('reads the escape of %s without its backslash, as a character does', async (source, escape) => {
		expect(await valueOf(source)).toMatchObject({ elements: [{ $path: 'literal.string.escape', $value: escape }] });
	});

	it('reads an interpolation the same with blanks inside its braces, which are layout', async () => {
		const { statement, rebuilt } = await readOf('x = $"{ a }{\n b\n}";');
		expect((statement.right as Read).elements).toEqual([{ $path: 'expression.interpolation', expression: 'a' }, { $path: 'expression.interpolation', expression: 'b' }]);
		expect(rebuilt).toBe('x = $"{a}{b}";\n');
	});

	it.each(['$"{f(new A { X = 1 })}"', '$"{f($"{a}")}"', '$"{f("}")}"', '$"{new A { X = 1 }}"', '$"""{f(new A { X = 1 })}"""', '$"{f(y)}"'])('builds one brace on each side of %s, whatever braces its expression holds', async (expression) => {
		const { statement, rebuilt } = await readOf(`x = ${expression};`);
		expect((statement.right as Read).elements).toMatchObject([{ $path: 'expression.interpolation' }]);
		expect(rebuilt.replaceAll(' }', '}')).toBe(`x = ${expression};\n`.replaceAll(' }', '}'));
	});

	it('keeps the quotes of each interpolated string', async () => {
		expect(await valueOf('$"a{b}"')).toMatchObject({ $path: 'literal.string.interpolated' });
		expect(await valueOf('$@"a{b}"')).toMatchObject({ $path: 'literal.string.interpolated.verbatim' });
		expect(await valueOf('$"""a{b}"""')).toMatchObject({ $path: 'literal.string.interpolated.raw' });
		expect(await valueOf('$"{a,3:N}"')).toMatchObject({ elements: [{ expression: 'a', alignment: integer(3), formatSpec: { $path: 'expression.interpolation.format', elements: ['N'] } }] });
	});

	it('tells an empty property pattern from one without braces', async () => {
		expect((await valueOf('a is { }')).right).toMatchObject({ $path: 'pattern.expression.call.construct', fields: [] });
		expect((await valueOf('a is P { B: 1 } c')).right).toMatchObject({ $path: 'pattern.expression.call.construct', type: 'P', name: 'c', fields: [{ member: 'B', pattern: integer(1) }] });
	});

	it('reads the open type arguments of a type as holes', async () => {
		expect(await valueOf('typeof(D<,>)')).toMatchObject({ type: { typeArguments: [null, null] } });
	});

	it('reads the level of a member by its path and the rest of its words as modifiers', async () => {
		expect(await memberOf('protected internal virtual void M();')).toMatchObject({ $path: 'declaration.member.method.signature.protected.internal', $modifiers: ['virtual'] });
		expect(await memberOf('public static unsafe void M();')).toMatchObject({ $path: 'declaration.member.method.signature.static.public', $modifiers: ['unsafe'] });
		expect(await memberOf('static extern unsafe C();')).toMatchObject({ $path: 'declaration.member.constructor.signature.extern', $modifiers: ['static', 'unsafe'] });
	});

	it('tells an anonymous method that leaves its parameters out from one that takes none', async () => {
		const parametersOf = async (source: string) => {
			const { statement, rebuilt } = await readOf(`x = ${source} { };`);
			expect(rebuilt.replace(/\s+/g, '')).toBe(`x=${source}{};`);
			return (statement.right as Read).parameters;
		};
		expect(await parametersOf('delegate')).toBeUndefined();
		expect(await parametersOf('delegate()')).toEqual([]);
	});

	it('leaves out the empty parameter list a destructor always has, and writes it back', async () => {
		const member = await memberOf('~C() {}');
		expect(member).toMatchObject({ $path: 'declaration.member.destructor', name: 'C', statements: [] });
		expect(member).not.toHaveProperty('parameters');
	});

	it('keeps the node of a declaration whose word no claim reads, and of a string whose quotes say more than its path', async () => {
		expect(await memberOf('static extern C() {}')).not.toHaveProperty('$path');
		expect(await valueOf('$$"""a{{b}}"""')).not.toHaveProperty('$path');
	});

	it('reads a list of attributes with a target as a kind of its own', async () => {
		const { statement, rebuilt } = await readOf('[method: A, B] int F() => 1;');
		expect(rebuilt).toBe('[method: A, B] int F() => 1;\n');
		expect(statement.attributes).toMatchObject([{ $path: 'attribute.list', target: 'method', attributes: [{ path: 'A' }, { path: 'B' }] }]);
	});
});
