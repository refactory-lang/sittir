import { describe, expect, it } from 'vitest';
import { loadLanguageForGrammar, treeParser } from '../validate/common.ts';

const go = await loadLanguageForGrammar('go');

function hasError(text: string): boolean {
	using parser = treeParser(go);
	using tree = parser.parse(text);
	return tree.root.hasError;
}

const inFunction = (body: string): string => `package p\nfunc f() { ${body} }\n`;

describe('a line break after a token that ends its line is a terminator, also where no statement can end', () => {
	it.each([
		['an argument', inFunction('f(a|)')],
		['a condition', inFunction('if a| {}')],
		['a subject', inFunction('switch a| {}')],
		['a type switch', inFunction('switch x.(type)| {}')],
		['an update', inFunction('for ; ; i++| {}')],
		['a target', inFunction('a, b| = 1, 2')],
		['type arguments', inFunction('f(g[int]|(x))')],
		['the parameters of a function literal', inFunction('x = func()| {}')],
		['its results', inFunction('x = func() (int)| {}')],
		['the brackets of a slice type', 'package p\nvar x []|int\n'],
		['those of an array type', 'package p\nvar x [2]|int\n'],
		['those of an array type without a length', 'package p\nvar x = [...]|int{1}\n'],
		['those of a map type', 'package p\nvar x map[string]|int\n'],
		['the names of a variable', 'package p\nvar x, y| int\n'],
		['the name of a type', 'package p\ntype T| int\n'],
		['the name of an import', 'package p\nimport a| "x"\n'],
		['the names of a field', 'package p\ntype T struct { a, b| int }\n'],
		['the name of a parameter', 'package p\nfunc f(a, b| int) {}\n'],
		['the name of a variadic parameter', 'package p\nfunc f(a| ...int) {}\n'],
		['the name of a type parameter', 'package p\nfunc f[T, U| any]() {}\n'],
		['the name of a function', 'package p\nfunc f|() {}\n'],
		['the type parameters of a function', 'package p\nfunc f[T any]|() {}\n'],
		['a receiver', 'package p\nfunc (r T)| m() {}\n'],
		['the name of a method', 'package p\nfunc (r T) m|() {}\n'],
		['the last element', 'package p\nvar x = []T{a|}\n'],
		['the last element, a literal value', 'package p\nvar x = []T{{1}|}\n']
	])('after %s', (_, marked) => {
		const withBreak = (text: string): string => marked.replace('|', text);
		expect([withBreak(''), withBreak('\n'), withBreak(' // c\n'), withBreak(' /* c\n */ ')].map(hasError)).toEqual([false, true, true, true]);
		expect(hasError(withBreak(' /* c */ '))).toBe(false);
	});
});

it.each([inFunction('a|:= 1'), inFunction('a|= 1'), inFunction('a|++')])('a line break in %j ends the statement it stands in', (marked) => {
	expect(['', '\n', ' // c\n'].map((text) => hasError(marked.replace('|', text)))).toEqual([false, true, true]);
});

describe('a line break is white space after any other token, and a terminator where one can stand', () => {
	it.each([
		inFunction('f(\na,\nb,\n)'),
		inFunction('x = a +\nb'),
		inFunction('x =\na'),
		inFunction('x := a.\nb'),
		inFunction('a,\nb = 1, 2'),
		inFunction('var x = c\n'),
		inFunction('return\n'),
		inFunction('i++\nx.y\n'),
		'package p\nvar x = []T{\na,\n{1},\n}\n',
		'package p\ntype T struct {\nint\na int\n}\n',
		'package p\nfunc f(\na int,\n) {}\n',
		'package p\nfunc f()\nvar x int\n',
		'package p\nvar (\nx int\ny = 1\n)\n'
	])('%j', (text) => {
		expect(hasError(text)).toBe(false);
	});
});

it('gives the last line of a file its line break after a selector', () => {
	using parser = treeParser(go);
	using tree = parser.parse('package p\nconst c = C.a\n');
	expect(tree.root.toString()).toContain('(source_file_text)');
	expect(tree.root.hasError).toBe(false);
});
