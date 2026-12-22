// A bare `..` takes what follows it as its end wherever the text can start an
// expression, and stands alone otherwise. Each row gives the source text of
// every range expression the statement holds, outermost first. The readings
// under `it.fails` are rustc's, which this grammar doesn't give yet.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';

const rs = await sharedEngine(() => createEngine(rust));
const RANGES = new Set<number>([rs.kinds.RangeExpressionBounded, rs.kinds.RangeExpressionLowerBounded, rs.kinds.RangeExpressionUpperBounded, rs.kinds.RangeExpressionUnbounded]);

const readingOf = (statement: string): { readonly errors: boolean; readonly ranges: readonly string[] } => {
	const tree = rs.parse(`fn f() { ${statement} }`);
	const ranges = [...tree.$query().$descendants].flatMap((node) => (typeof node === 'object' && RANGES.has(node.$type) ? [node.$render()] : []));
	return { errors: tree.$errors.length > 0, ranges };
};

const BARE = [
	'let x = ..;', '..;', '..', 'g(..);', 'g(.., a);', 'a[..];', '&a[..];', '[.., b];', '(.., b);', 'match a { _ => .. };', 'return ..;', 'break ..;', 'x = ..;', 'x += ..;', 'a == ..;', '(..);', '(..).c();',
	'&..;', '*..;', '!..;', '-..;', '|| ..;', '|a| ..;', 'S { a: .. };', 'S { a: .., b };', '{ .. }', '{ ..; }', 'unsafe { .. }', 'loop { break .. }', 'const N: R = ..;', 'let x = [..; 3];', 'let y: [u8; ..] = z;',
	'async move { .. };', 'a[(..)];', 'yield ..;', 'let _ = .. else { return };'
];

const READINGS: readonly (readonly [statement: string, ranges: readonly string[]])[] = [
	...BARE.map((statement) => [statement, ['..']] as const),
	['..;..;', ['..', '..']],
	['x.y(..).z(..);', ['..', '..']],
	['a[..][..];', ['..', '..']],
	['a..;', ['a..']],
	['..a;', ['..a']],
	['a..b;', ['a..b']],
	['a..=b;', ['a..=b']],
	['(a..)..;', ['(a..)..', 'a..']],
	['.. .. ;', ['.. ..', '..']],
	['a[..n];', ['..n']],
	['a[..(n)];', ['..(n)']],
	['a[..(n + 1)];', ['..(n + 1)']],
	['a[..*n];', ['..*n']],
	['a[..-1];', ['..-1']],
	['a[..&n];', ['..&n']],
	['a[..!n];', ['..!n']],
	['a[..[1][0]];', ['..[1][0]']],
	['a[..{ n }];', ['..{ n }']],
	['a[..|x| x];', ['..|x| x']],
	['a[..<T>::n()];', ['..<T>::n()']],
	['a[..n.len()];', ['..n.len()']],
	['a[..n - 1];', ['..n - 1']],
	['a[..n as usize];', ['..n as usize']],
	['a[..n?];', ['..n?']],
	['let x = ..(n);', ['..(n)']],
	['let x = ..*n;', ['..*n']],
	['let x = ..-1;', ['..-1']],
	['g(..(n));', ['..(n)']],
	['g(..*n);', ['..*n']],
	['g(..-1);', ['..-1']],
	['match ..(n) { _ => 1 };', ['..(n)']],
	['for i in ..(n) {}', ['..(n)']],
	['if ..n == a {}', ['..n == a']],
	['.. * a;', ['.. * a']],
	['.. - a;', ['.. - a']],
	['.. & a;', ['.. & a']],
	['..\n(a);', ['..\n(a)']],
	['..\n*a = 1;', ['..\n*a']]
];

const OTHER_DOTS = ['S { ..b };', 'if let .. = a {}', 'vec![..];', 'm!(..);', 'let (a, ..) = b;', 'let [a, ..] = b;', 'let [.., a] = b;', 'let S { a, .. } = b;', 'match a { .. => 1 };'];

const RUSTC_REJECTS = ['.. | a;', '.. < a;'];

const RUSTC_REJECTS_READ_HERE = ['.. as T;', '..?;', '.. == a;', '.. + a;'];

const MISREAD: readonly (readonly [statement: string, ranges: readonly string[]])[] = [
	['match .. { _ => 1 };', ['..']],
	['for i in .. {}', ['..']],
	['while .. {}', ['..']],
	['if .. {}', ['..']],
	['if a == .. {}', ['..']],
	['for i in ..{ n } {}', ['..']],
	['..=a;', ['..=a']],
	['.. && a;', ['.. && a']],
	['.. || a;', ['.. || a']],
	['a[..||x];', ['..||x']]
];

describe('a range expression in rust', () => {
	it.each(READINGS)('%j holds the ranges %j', (statement, ranges) => {
		expect(readingOf(statement)).toEqual({ errors: false, ranges });
	});

	it.each(OTHER_DOTS)('%j holds none: its dots are a rest pattern, a struct base or macro tokens', (statement) => {
		expect(readingOf(statement)).toEqual({ errors: false, ranges: [] });
	});

	it.each(RUSTC_REJECTS)('%j is a parse error, as in rustc', (statement) => {
		expect(readingOf(statement).errors).toBe(true);
	});

	it.each(RUSTC_REJECTS_READ_HERE)('%j reads as an operator on a bare range, which rustc rejects', (statement) => {
		expect(readingOf(statement)).toEqual({ errors: false, ranges: ['..'] });
	});

	it.fails.each(MISREAD)('%j should hold the ranges %j', (statement, ranges) => {
		expect(readingOf(statement)).toEqual({ errors: false, ranges });
	});
});
