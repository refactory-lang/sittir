import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import csharp from '@semmetree/csharp';
import java from '@semmetree/java';
import rust from '@semmetree/rust';
import typescript from '@semmetree/typescript';
import python from '../src/index.ts';

type Structure = { readonly $path?: string; readonly [slot: string]: unknown };
interface Portable {
	parse(source: string): Structure;
	render(node: unknown): { toString(): string };
	readonly build: { file(file: unknown): unknown };
}

const LANGUAGES = { python, typescript, rust, java, csharp } as const;
type Name = keyof typeof LANGUAGES;
const FRAMES: Readonly<Record<Name, (statement: string) => string>> = {
	python: (statement) => `def f():\n    ${statement}\n`,
	typescript: (statement) => `function f() {\n  ${statement}\n}\n`,
	rust: (statement) => `fn f() {\n    ${statement}\n}\n`,
	java: (statement) => `class C {\n    void f() {\n        ${statement}\n    }\n}\n`,
	csharp: (statement) => `class C\n{\n    void f()\n    {\n        ${statement}\n    }\n}\n`
};
const PLACEHOLDER: Readonly<Record<Name, string>> = { python: 'g()', typescript: 'g();', rust: 'g();', java: 'g();', csharp: 'g();' };

const isBody = (value: unknown): value is Structure => typeof value === 'object' && value !== null && /^declaration\.(function|member\.method)/.test((value as Structure).$path ?? '');
const withStatements = (value: unknown, statements: readonly unknown[]): unknown =>
	Array.isArray(value)
		? value.map((item) => withStatements(item, statements))
		: isBody(value)
			? { ...value, statements }
			: typeof value === 'object' && value !== null
				? Object.fromEntries(Object.entries(value).map(([key, held]) => [key, withStatements(held, statements)]))
				: value;
const bodyOf = (value: unknown): Structure | undefined =>
	isBody(value) ? value : typeof value === 'object' && value !== null ? Object.values(value).map(bodyOf).find((body) => body !== undefined) : undefined;

const ASSIGNMENT = { $path: 'expression.assignment', left: 'x', right: 'a' };

describe.each(['arena', 'object'] as const)("python's assignment, in %s storage", async (nodeStorage) => {
	const engines = Object.fromEntries(
		await Promise.all(Object.entries(LANGUAGES).map(async ([name, language]) => [name, await sharedEngine(() => createEngine(language as typeof python, { api: 'portable', nodeStorage }))]))
	) as unknown as Readonly<Record<Name, Portable>>;
	const direct = await sharedEngine(() => createEngine(python, { nodeStorage }));
	const read = (name: Name, statement: string): Structure => (bodyOf(engines[name].parse(FRAMES[name](statement)))!.statements as readonly Structure[])[0]!;
	const written = (name: Name, statement: unknown): string => {
		const text = String(engines[name].render(engines[name].build.file(withStatements(engines[name].parse(FRAMES[name](PLACEHOLDER[name])), [statement]))));
		const [before, after] = FRAMES[name]('\0').split('\0') as [string, string];
		expect(text.startsWith(before) && text.endsWith(after), text).toBe(true);
		return text.slice(before.length, text.length - after.length);
	};

	it.each([
		['typescript', 'x = a;', 'x = a'],
		['typescript', 'o.x = a;', 'o.x = a'],
		['typescript', 'o[i] = a;', 'o[i] = a'],
		['typescript', 'x = y = a;', 'x = y = a'],
		['typescript', 'f(x = a);', 'f(x := a)'],
		['rust', 'x = a;', 'x = a'],
		['rust', 'let x = a;', 'x = a'],
		['java', 'x = a;', 'x = a'],
		['csharp', 'x = a;', 'x = a']
	] as const)('from %s, `%s` is written `%s`', (from, source, text) => {
		expect(written('python', read(from, source))).toBe(text);
	});

	it.each([
		['x = a', ASSIGNMENT],
		['o.x = a', { $path: 'expression.assignment', left: { $path: 'expression.member', object: 'o', property: 'x' }, right: 'a' }],
		['x = y = a', { $path: 'expression.assignment', left: 'x', right: { $path: 'expression.assignment', left: 'y', right: 'a' } }]
	])('`%s` reads as an assignment, and is one in the other languages', (source, structure) => {
		const assignment = read('python', source);
		expect(assignment).toMatchObject(structure);
		for (const name of ['typescript', 'rust', 'java', 'csharp'] as const) expect(written(name, assignment), name).toBe(`${source};`);
	});

	it.each([
		['x: int = a', 'declaration.variable'],
		['x: int', 'declaration.variable'],
		['MAX = 1', 'declaration.constant'],
		['a[i] = b', 'expression.assignment'],
		['a, b = c, d', 'expression.assignment'],
		['x += a', 'expression.assignment.compound.add'],
		['f(x)', 'expression.call']
	])('`%s` reads as %s', (source, path) => {
		expect(read('python', source).$path).toBe(path);
	});

	it('is written as the statement where it is built on its own, and as `:=` inside an expression', () => {
		const build = (engines.python.build as unknown as { readonly expression: { readonly assignment: (slots: unknown) => unknown } }).expression.assignment;
		expect(String(engines.python.render(build({ left: 'x', right: 'a' })))).toBe('x = a');
		expect(written('python', { $path: 'expression.call', callee: 'f', arguments: [ASSIGNMENT] })).toBe('f(x := a)');
		expect(() => build({ left: 'MAX', right: 'a' })).toThrow();
	});

	it.each(['x := a', 'x = y := a', 'x, y := a, b', 'return x := a', 'lambda: x := a', 'f(k=x := a)', 'x[y := a:b]', '{k: x := a}', 'assert x := a', 'not x := a'])(
		'refuses `%s`, as CPython does',
		(source) => {
			expect(direct.parse(FRAMES.python(source)).$errors.length).toBeGreaterThan(0);
		}
	);

	it.each(['(x := a)', 'f(x := a)', 'f(b, x := a)', '[x := a, b]', '{x := a}', '(x := a, b)', 'b[x := a]', '[x := i for i in a]', '[i for i in a if (x := i)]', 'return (x := a)', 'lambda: (x := a)'])('reads `%s` and prints it back', (source) => {
		const tree = direct.parse(FRAMES.python(source));
		expect(tree.$errors).toEqual([]);
		expect(String(direct.render(tree))).toBe(FRAMES.python(source));
	});

	it.each(['if x := a:\n    b\n', 'if c:\n    b\nelif x := a:\n    b\n', 'while x := a:\n    b\n', 'match x := a:\n    case 1:\n        b\n', 'match x := a, b:\n    case 1:\n        b\n', 'match b:\n    case 1 if x := a:\n        b\n', '@x := a\ndef f():\n    b\n'])('reads the condition, the subject or the decorator of %j', (source) => {
		const tree = direct.parse(source);
		expect(tree.$errors).toEqual([]);
		expect(String(direct.render(tree))).toBe(source);
	});

	it('reads the values of a list after `=`, `+=` and in an f-string as values, not as a pattern', () => {
		for (const source of ['x = *a, (b, c)\n', 'x += *a, (b, c)\n', 'x = f"{*a, b}"\n', 'x = f"{a, b}"\n']) {
			const tree = direct.parse(source);
			expect(tree.$errors, source).toEqual([]);
			expect(Array.from(tree.$query().$descendants.ofType(direct.kinds.ExpressionList)).length, source).toBe(1);
		}
		expect(String(Array.from(direct.parse('f"{x:=10}"\n').$query().$descendants.ofType(direct.kinds.FormatSpecifier))[0])).toBe(':=10');
	});
});
