import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadLanguageForGrammar, treeParser, upstreamLanguageOf, type ParserLanguage } from '../validate/common.ts';

function read(language: ParserLanguage, text: string): { hasError: boolean; tree: string } {
	using parser = treeParser(language);
	using tree = parser.parse(text);
	return { hasError: tree.root.hasError, tree: tree.root.toString() };
}

const upstream = await upstreamLanguageOf('typescript');
const ours = await loadLanguageForGrammar('typescript');

describe('a line break after `let` starts its binding, not an automatic semicolon', () => {
	it.each(['let\nx = 1;', 'let\n  [a] = b;', 'let\n  { a } = b;', 'let\n\u2118 = 1;'])('reads %j as a lexical declaration', (text) => {
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain('(lexical_declaration');
		expect(branch.tree).not.toContain('(expression_statement');
	});

	it.each(['let\nin y;', 'let\ninstanceof y;', 'let;\nx = 1;', 'let = 1;\n', 'let\n= 1;', 'let\n(a);', 'let\n.a;', 'x = let\n+ 1;'])('leaves %j as upstream reads it', (text) => {
		const before = read(upstream, text);
		const after = read(ours, text);
		expect(after.hasError).toBe(before.hasError);
		expect(after.tree.includes('(lexical_declaration')).toBe(before.tree.includes('(lexical_declaration'));
	});
});

describe("a `}` of an object pattern takes no automatic semicolon before a type's `:`", () => {
	const witness = 'type F = ({a\n}: Foo) => T;';

	it('is refused upstream and read as a function type here', () => {
		expect(read(upstream, witness).hasError).toBe(true);
		const branch = read(ours, witness);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain('function_type');
	});

	it.each([
		'x = c ? {a\n} : b;',
		'x = c ? () => {\n  return\n} : b;',
		'x = c ? () => {\n  break\n} : b;',
		'x = c ? () => {\n  debugger\n} : b;',
		'x = c ? function () {\n  y()\n} : b;',
		'switch (x) {\n  case y: {\n    z++\n  }\n}',
		'const {a\n}: Foo = b;',
		'function f({a}: Foo) {}'
	])('leaves %j read without an error, as upstream reads it', (text) => {
		expect(read(upstream, text).hasError).toBe(false);
		expect(read(ours, text).hasError).toBe(false);
	});
});

it("refuses the grammar's reserved words as a `let` binding, and no others", () => {
	const typescript = new URL('../../../typescript/', import.meta.url);
	const scanner = readFileSync(new URL('common/scanner.h', typescript), 'utf8');
	const list = /RESERVED_WORDS\[\] = \{([^}]*)\}/.exec(scanner)?.[1] ?? '';
	const grammar: { reserved: { global: { value: string }[] } } = JSON.parse(readFileSync(new URL('.smtree/src/grammar.json', typescript), 'utf8'));
	expect([...list.matchAll(/"(\w+)"/g)].map((match) => match[1]).sort()).toEqual(grammar.reserved.global.map((word) => word.value).sort());
});

describe('a NUL character is template text like any other', () => {
	it.each(['x = `a\0b`;', 'x = `\0`;', 'x = `${a}\0${b}\0`;', 'x = f`\0`;', 'type T = `a\0`;'])('reads %j, which upstream refuses', (text) => {
		expect(read(upstream, text).hasError).toBe(true);
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain('(string_fragment');
	});

	it.each(['x = `a', 'x = `a${b}', 'x = `\0'])('ends the template of %j at the end of the file', (text) => {
		expect(read(ours, text).hasError).toBe(true);
	});
});

describe('a line break in a type ends a member, except after its name', () => {
	it.each([
		['type T = {\n  <A>(x: A): A\n  <B>(y: B): B\n};', '(call_signature'],
		['type T = {\n  x: A\n  <B>(y: B): B\n};', '(property_signature'],
		['type T = {\n  x: A\n  (y: B): B\n};', '(property_signature']
	])('starts a member at the `<` or `(` of %j', (text, first) => {
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain(first);
		expect(branch.tree).toContain('(call_signature');
	});

	it.each(['type T = {\n  m\n  (x: A): B\n};', 'type T = {\n  m\n  <B>(x: B): B\n};', 'type T = {\n  m?\n  (x: A): B\n};'])('reads %j as one method signature', (text) => {
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain('(method_signature');
		expect(branch.tree).not.toContain('(call_signature');
	});

	it.each(['x = a\n<b;', 'x = a\n<b>(c);', 'x = a\n(b);'])('leaves the expression of %j as upstream reads it', (text) => {
		expect(read(upstream, text).hasError).toBe(false);
		expect(read(ours, text).hasError).toBe(false);
		expect(read(ours, text).tree.match(/\(expression_statement/g)).toHaveLength(1);
	});
});

describe('`out` is a variance modifier only before a name', () => {
	it.each(['interface I<out T> {}', 'interface I<in out T> {}', 'interface I<out out> {}', 'class C<const out T extends A> {}', 'interface I</* a */ out /* b */ T> {}'])('reads the modifier of %j', (text) => {
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain('(out_modifier');
	});

	it.each(['interface I<out> {}', 'interface I<out, T> {}', 'interface I<out = A> {}', 'type A<out> = out;', 'x = f<out>(a);', 'let out = 1;', 'x = <out extends A ? B : C>d;'])('reads the name of %j', (text) => {
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).not.toContain('(out_modifier');
	});
});

describe('a line break and the words `in` and `instanceof`', () => {
	it.each(['x = a\nin b;', 'x = a\ninstanceof b;', 'x = a as T\nin b;'])('reads %j as one statement', (text) => {
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree.match(/\(expression_statement/g)).toHaveLength(1);
	});

	it.each(['a\nin1;', 'a\nin_x;', 'a\ninstanceofx;', 'a\nin\u00e9;', 'a\nin$;'])('reads %j as two', (text) => {
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree.match(/\(expression_statement/g)).toHaveLength(2);
	});
});

describe('a line break after `return` ends the statement', () => {
	it.each(['+x;', '-x;', '`x`;', '/x/;', '.5;', '(x);', '[x];', '<T>x;'])('before %j', (next) => {
		const text = `function f() {\n  return\n  ${next}\n}`;
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain('(return_statement terminator: (automatic_semicolon)) statements: (expression_statement');
	});
});

describe('a line break after `export` or `new`', () => {
	it.each([
		['export\nfunction f() {}', '(exported_declaration_plain'],
		['export /*\n*/ const x = 1;', '(exported_declaration_plain'],
		['x = new\nA();', '(new_expression']
	])('leaves %j one statement', (text, read_as) => {
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain(read_as);
		expect(branch.tree).not.toContain('(automatic_semicolon) statements');
	});
});

describe('a `?` before a number that starts with its point', () => {
	it.each(['x = a?.5:b;', 'x = a ?.5 : b;', 'x = a? .5:b;', 'x = a\n?.5\n: b;'])('starts the conditional of %j', (text) => {
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain('(ternary_expression');
	});

	it.each(['x = a?.b;', 'x = a?.[0];', 'x = a?.(5);', 'x = a?.b ? c : d;', 'function f(a?, b?: c) {}'])('leaves %j as upstream reads it', (text) => {
		expect(read(upstream, text).hasError).toBe(false);
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree.includes('(ternary_expression')).toBe(read(upstream, text).tree.includes('(ternary_expression'));
	});
});

const BREAKS = ['\n', ' // c\n', ' /* a\nb */ '];
const broken = (places: readonly (readonly [string, string])[]): string[] => places.flatMap(([before, after]) => BREAKS.map((lineBreak) => `${before}${lineBreak}${after}`));

describe('a line break before a name that belongs to the word before it', () => {
	it.each(
		broken([
			['export type', 'T = U;'],
			['export interface', 'I {}'],
			['export namespace', 'N {}'],
			['export module', 'N {}'],
			['function f(x): asserts', 'x {}'],
			['class C { constructor(private', 'a) {} }'],
			['class C { constructor(override', 'a) {} }'],
			['class C { constructor(readonly', 'a) {} }'],
			['@d abstract', 'class C {}'],
			['export async', 'function f(): T;'],
			['interface I<in', 'T> {}'],
			['interface I<out', 'T> {}'],
			['class C<const', 'T> {}']
		])
	)('refuses %j, as tsc does', (text) => {
		expect(read(ours, text).hasError).toBe(true);
	});

	it.each(
		broken([
			['type', '= 1;'],
			['type', '(x);'],
			['module', '.exports = 1;'],
			['function f(readonly', ') {}'],
			['type A<out', '> = B;'],
			['export default interface', 'I {}'],
			['const', 'enum E {}'],
			['type T = (readonly', 'a[])[];']
		])
	)('takes %j', (text) => {
		expect(read(ours, text).hasError).toBe(false);
	});
});

describe('a line break before a token that goes on with a type or an expression', () => {
	it.each(
		broken([
			['function f(a: T', '[]) {}'],
			['function f(a: T', '[0]) {}'],
			['function f(a: T', '<U>) {}'],
			['type A = [T', '<U>];'],
			['type A = [B', 'extends C ? D : E];'],
			['function f(a: B', 'extends C ? D : E) {}'],
			['f(i', '++);'],
			['f(i', '--);'],
			['f(a', 'as T);'],
			['f(a', 'satisfies T);'],
			['f(a', '!);']
		])
	)('refuses %j, as tsc does', (text) => {
		expect(read(ours, text).hasError).toBe(true);
	});

	it.each(broken([['type A = [T', '?];']]))('still takes %j, which tsc refuses', (text) => {
		expect(read(ours, text).hasError).toBe(false);
	});

	it.each(
		broken([
			['type A = B extends C', '? D : E;'],
			['type A = [B extends C', '? D : E];'],
			['type A = B extends infer U', 'extends D ? E : F;'],
			['type T = [a: A, b', '?: B];'],
			['class C implements A', '<B> {}'],
			['interface I extends A', '<B> {}'],
			['class C<T', 'extends B> {}'],
			['function f(a: T', '| U) {}'],
			['f(a < b', '[0]);'],
			['f(a < b', '< c);'],
			['f(a', '!= b);'],
			['f(a', '- -b);'],
			['f(a', '? b : c);'],
			['x = (readonly', '? .5 : b);'],
			['f(a', ', assign);']
		])
	)('takes %j', (text) => {
		expect(read(ours, text).hasError).toBe(false);
	});
});

describe.each([
	['LF', '\n'],
	['CRLF', '\r\n'],
	['CR', '\r'],
	['a line separator', '\u2028'],
	['a paragraph separator', '\u2029']
])('%s is a line break', (_, end) => {
	it.each(['function f(a: number|[]) {}', 'const f = (a: number)|=> a;', 'export type |T = U;', 'f(i|++);'])('that %j refuses, in a comment too', (marked) => {
		expect(['', end, ` // c${end}`, `/* c${end} */`].map((text) => read(ours, marked.replace('|', text)).hasError)).toEqual([false, true, true, true]);
	});

	it('that ends a statement', () => {
		expect([`a${end}b`, `a // c${end}b`, `a /* c${end} */ b`].map((text) => read(ours, text).hasError)).toEqual([false, false, false]);
	});
});
