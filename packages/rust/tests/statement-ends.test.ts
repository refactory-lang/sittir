// A block that stands as a statement ends it, and so does a macro call in
// braces. What follows begins the next statement, also where it could be an
// operator. An `async` or a `gen` block is an operand instead.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const rs = await sharedEngine(() => createEngine(rust));

const textOf = (node: unknown): string => String(rs.render(node as Parameters<typeof rs.render>[0]));

const partsOf = (body: string): { readonly errors: boolean; readonly statements: readonly string[]; readonly trailing: string | undefined } => {
	const tree = rs.parse(`fn f() { ${body} }`);
	const fn = tree.statements()[0];
	if (fn === undefined || typeof fn === 'number' || !rs.is.functionItem(fn)) throw new Error('not a function');
	const block = fn.body();
	return { errors: tree.$errors.length > 0, statements: block.statements().map(textOf), trailing: block.trailingExpression() === undefined ? undefined : textOf(block.trailingExpression()) };
};

const LISTS: readonly (readonly [body: string, statements: readonly string[], trailing?: string])[] = [
	['{} || b;', ['{}', '|| b;']],
	['if a {} || b;', ['if a {}', '|| b;']],
	['unsafe { a } *c;', ['unsafe { a }', '*c;']],
	['{} && b;', ['{}', '&& b;']],
	['m! { a } *c;', ['m! { a }', '*c;']],
	['m! { a } - c;', ['m! { a }', '- c;']],
	['m! { a } || b', ['m! { a }'], '|| b'],
	['m! { a } (b)', ['m! { a }'], '(b)'],
	['m! { a } [b];', ['m! { a }', '[b];']],
	['m! { a }.b();', ['m! { a }.b();']],
	['m! { a }?;', ['m! { a }?;']],
	['m!(a) || b', [], 'm!(a) || b'],
	['m!(a) * c;', ['m!(a) * c;']],
	['m![a] - c;', ['m![a] - c;']],
	['async { a } * c;', ['async { a } * c;']],
	['async { a }.await;', ['async { a }.await;']],
	['x = {} || b;', ['x = {} || b;']]
];

describe('where a statement ends', () => {
	it.each(LISTS.map(([body, statements, trailing]) => ({ body, statements, trailing })))('$body', ({ body, statements, trailing }) => {
		expect(partsOf(body)).toEqual({ errors: false, statements, trailing });
	});

	it('needs a `;` or a `,` after an `async` block that is not the last', () => {
		expect(rs.parse('fn f() { async {} let x = 1; }').$errors.length).toBeGreaterThan(0);
		expect(rs.parse('fn f() { match x { A => async {} B => 1 } }').$errors.length).toBeGreaterThan(0);
		expect(rs.parse('fn f() { match x { A => async {}, B => 1 } }').$errors).toEqual([]);
	});
});

describe('a closure without parameters after a word that takes an operand', () => {
	it.each(['return || b;', 'yield || b;', 'break || b;', "break 'a || b;", 'return /* c */ || b;'])('%s', (statement) => {
		const tree = rs.parse(`fn f() { ${statement} }`);
		const kinds = [...tree.$query().$descendants].flatMap((node) => (typeof node === 'object' ? [node.$type] : []));
		expect(tree.$errors).toEqual([]);
		expect(kinds).toContain(rs.kinds.ClosureExpressionExpr);
		expect(kinds).not.toContain(rs.kinds.BinaryExpression);
	});

	it('leaves a word without an operand as it is', () => {
		for (const body of ['return;', 'return', 'break;', "break 'a;", "break 'a", "break 'c';"]) expect(rs.parse(`fn f() { ${body} }`).$errors, body).toEqual([]);
	});

	it('reads a parenthesized labelled loop after break as its value', () => {
		const tree = rs.parse("fn f() { break ('a: loop {}); }");
		const kinds = [...tree.$query().$descendants].flatMap((node) => (typeof node === 'object' ? [node.$type] : []));
		expect(tree.$errors).toEqual([]);
		expect(kinds).toContain(rs.kinds.ParenthesizedExpression);
	});
});

describe('a range that ends in a character or a labelled loop', () => {
	const ENDS: readonly (readonly [statement: string, end: string])[] = [
		["'a'..'z';", "'z'"],
		["0..'z';", "'z'"],
		["x..'b';", "'b'"],
		["x..='b';", "'b'"],
		["return 'a'..'z';", "'z'"],
		["return ..'z';", "'z'"],
		["break 'l 'a'..'z';", "'z'"],
		["break 'l ..'z';", "'z'"],
		["yield 'a'..'z';", "'z'"],
		["for c in 'a'..'z' {}", "'z'"],
		["0.. 'a: loop {}", "'a: loop {}"]
	];

	it.each(ENDS.map(([statement, end]) => ({ statement, end })))('$statement', ({ statement, end }) => {
		const tree = rs.parse(`fn f() { ${statement} }`);
		const ranges = [...tree.$query().$descendants].flatMap((node) =>
			typeof node === 'object' && (node.$type === rs.kinds.RangeExpressionBounded || node.$type === rs.kinds.RangeExpressionUpperBounded) ? [node as unknown as { end(): unknown }] : []
		);
		expect(tree.$errors).toEqual([]);
		expect(ranges.map((range) => textOf(range.end()))).toEqual([end]);
	});
});
