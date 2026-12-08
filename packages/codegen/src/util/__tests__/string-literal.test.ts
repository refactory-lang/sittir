import { describe, expect, it } from 'vitest';
import { rustStringLiteral, stringLiteral } from '../string-literal.ts';

describe('stringLiteral', () => {
	it('quotes text as a JSON string', () => {
		expect(stringLiteral('a"b\\c\n')).toBe('"a\\"b\\\\c\\n"');
	});
});

describe('rustStringLiteral', () => {
	it('escapes a backslash, a quote, a newline, a carriage return and a tab', () => {
		expect(rustStringLiteral('a\\b"c\nd\re\tf')).toBe('"a\\\\b\\"c\\nd\\re\\tf"');
	});

	it('escapes any other control character as a braced unicode escape, never as JSON does', () => {
		expect(rustStringLiteral('\b\f\u0000\u001f\u007f')).toBe('"\\u{8}\\u{c}\\u{0}\\u{1f}\\u{7f}"');
		expect(stringLiteral('\b\u0001')).toBe('"\\b\\u0001"');
	});

	it('keeps printable ASCII text as it is', () => {
		expect(rustStringLiteral('pub fn -> e')).toBe('"pub fn -> e"');
	});

	it('escapes a character past ASCII as a braced unicode escape, a character past the Basic Multilingual Plane whole', () => {
		expect(rustStringLiteral('pub fn \u2192 \u00e9 \u{1F600} \ufdd0')).toBe('"pub fn \\u{2192} \\u{e9} \\u{1f600} \\u{fdd0}"');
		expect(rustStringLiteral('a\u{FFFE}b')).toBe('"a\\u{fffe}b"');
		expect(rustStringLiteral('\u{FDD0}\n')).toBe('"\\u{fdd0}\\n"');
	});
});
