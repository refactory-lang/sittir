import { describe, expect, it } from 'vitest';
import { asLexed, closingParen, followedText, looksAround, patternLiteral, pieceAt, pieces, sameUpToGroups, withoutCaptures } from '../pattern-pieces.ts';

const shape = (source: string) => [...pieces(source)].map((piece) => [piece.kind, piece.at, piece.text, 'group' in piece ? piece.group : undefined]);

describe('pieces', () => {
	it('reads escapes, classes, group openings and single characters with their offsets', () => {
		expect(shape('a\\.[b\\]c](?<n>d)(?:e)(f)(?=g)')).toEqual([
			['char', 0, 'a', undefined],
			['escape', 1, '\\.', undefined],
			['class', 3, '[b\\]c]', undefined],
			['open', 9, '(?<n>', 'named'],
			['char', 14, 'd', undefined],
			['char', 15, ')', undefined],
			['open', 16, '(?:', 'plain'],
			['char', 19, 'e', undefined],
			['char', 20, ')', undefined],
			['open', 21, '(', 'capture'],
			['char', 22, 'f', undefined],
			['char', 23, ')', undefined],
			['open', 24, '(?', 'other'],
			['char', 26, '=', undefined],
			['char', 27, 'g', undefined],
			['char', 28, ')', undefined]
		]);
	});

	it('ends a class at its first unescaped bracket and runs an unclosed one to the end', () => {
		expect(shape('[]]')).toEqual([
			['class', 0, '[]', undefined],
			['char', 2, ']', undefined]
		]);
		expect(shape('[(a')).toEqual([['class', 0, '[(a', undefined]]);
	});

	it('reads a backslash that ends the source as an escape of nothing', () => {
		expect(shape('a\\')).toEqual([
			['char', 0, 'a', undefined],
			['escape', 1, '\\', undefined]
		]);
	});

	it('names a named group and leaves an opening whose name is not an identifier to the other groups', () => {
		expect(pieceAt('(?<slot_1>x)', 0)).toEqual({ kind: 'open', at: 0, text: '(?<slot_1>', group: 'named', name: 'slot_1' });
		expect(pieceAt('(?<=x)', 0)).toEqual({ kind: 'open', at: 0, text: '(?', group: 'other' });
		expect(pieceAt('(?<$x>y)', 0)).toEqual({ kind: 'open', at: 0, text: '(?', group: 'other' });
	});
});

describe('withoutCaptures', () => {
	it('turns every capturing and named group into a group that captures nothing', () => {
		expect(withoutCaptures('\\d(_?\\d)*')).toBe('\\d(?:_?\\d)*');
		expect(withoutCaptures('(?<x>a)(?:b)(c)')).toBe('(?:a)(?:b)(?:c)');
	});

	it('leaves escaped parentheses, parentheses in a class and lookarounds as they are', () => {
		for (const source of ['\\(a\\)', '[()]', '[\\]()]x', '(?=a)(?!b)(?<=c)(?<!d)', 'a\\', '[(a']) expect(withoutCaptures(source)).toBe(source);
	});

	it('reads named, capturing and non-capturing groups as one form', () => {
		const forms = ['(?<content>a|b)*', '(a|b)*', '(?:a|b)*'].map(withoutCaptures);
		expect(new Set(forms).size).toBe(1);
		expect(withoutCaptures('(a|b)+')).not.toBe(forms[0]);
	});
});

describe('closingParen', () => {
	it('finds the parenthesis that closes a group, past escaped ones, ones in a class and nested groups', () => {
		const source = '(a\\)[)](b(c))d)e';
		expect(closingParen(source, 1)).toBe(source.length - 2);
		expect(closingParen('(a', 1)).toBe(-1);
	});
});

describe('sameUpToGroups', () => {
	it('takes a pattern and the same pattern with a named group around part of it as the same', () => {
		expect(sameUpToGroups('#!.*', '#!(?<content>.*)')).toBe(true);
		expect(sameUpToGroups('\\$[a-zA-Z_]\\w*', '\\$(?<name>[a-zA-Z_]\\w*)')).toBe(true);
		expect(sameUpToGroups('#![\\r\\f\\t\\v ]*([^\\[\\n].*)?\\n', '#!(?<content>[\\r\\f\\t\\v ]*(?:[^\\[\\n].*)?)\\n')).toBe(true);
		expect(sameUpToGroups('a(b|c)', 'a(?<x>b|c)')).toBe(true);
	});

	it('keeps a group that holds an alternation or takes a quantifier', () => {
		expect(sameUpToGroups('a(b|c)', 'ab|c')).toBe(false);
		expect(sameUpToGroups('(ab)*', 'ab*')).toBe(false);
		expect(sameUpToGroups('(ab)?', '(?<x>ab)?')).toBe(true);
	});

	it('tells a rewritten pattern from the one it replaces', () => {
		expect(sameUpToGroups('[^*]*\\*+([^/*][^*]*\\*+)*', '([^*]|\\*+[^*\\/])*\\**')).toBe(false);
	});
});

describe('asLexed', () => {
	const lexes = (source: string, text: string) => new RegExp(`^(?:${asLexed(source)})$`, 'u').test(text);

	it('spells the digit, space and word classes as the sets tree-sitter lexes them as', () => {
		expect(asLexed('\\d(_?\\d)*')).toBe('[0-9](_?[0-9])*');
		expect(asLexed('\\$(?<name>[a-zA-Z_]\\w*)')).toBe('\\$(?<name>[a-zA-Z_][0-9A-Z_a-z]*)');
		expect(asLexed('\\s+\\S\\D\\W')).toBe('[\\x09-\\x0D\\x20]+[^\\x09-\\x0D\\x20][^0-9][^0-9A-Z_a-z]');
	});

	it('spells a class inside a class as its members, and a negated one as the members of its complement', () => {
		expect(asLexed('[a-fA-F\\d]{2}')).toBe('[a-fA-F0-9]{2}');
		expect(asLexed('[^\\x00-\\x1F\\s\\p{Zs}.]')).toBe('[^\\x00-\\x1F\\x09-\\x0D\\x20\\p{Zs}.]');
		expect(asLexed('[\\s\\S]')).toBe('[\\x09-\\x0D\\x20\\x00-\\x08\\x0E-\\x1F\\x21-\\u{10FFFF}]');
		expect(asLexed('[\\W]')).toBe('[\\x00-\\x2F\\x3A-\\x40\\x5B-\\x5E\\x60\\x7B-\\u{10FFFF}]');
	});

	it('leaves an escaped backslash and the letter after it, and every other piece, alone', () => {
		expect(asLexed('\\\\d[\\\\s]\\.ab')).toBe('\\\\d[\\\\s]\\.ab');
	});

	it('accepts what tree-sitter lexes where JavaScript would read the class otherwise', () => {
		expect(lexes('[^\\s]+', '\u0085\u00a0')).toBe(true);
		expect(lexes('[^\\s]+', 'a\u000bb')).toBe(false);
		expect(lexes('\\s', '\u00a0')).toBe(false);
		expect(lexes('[\\s\\S]', '\u{1F600}')).toBe(true);
	});

	it('spells an escaped punctuation character the u flag refuses to escape as itself, in a class and out of one', () => {
		expect(asLexed(`[^bfnrts'\\"\\\\]`)).toBe(`[^bfnrts'"\\\\]`);
		expect(asLexed('\\"\\#\\-\\.')).toBe('"#-\\.');
		expect(asLexed('[\\-\\]\\^\\/]')).toBe('[\\-\\]\\^\\/]');
		expect(lexes(`\\\\[^bfnrts'\\"\\\\]`, '\\q')).toBe(true);
		expect(lexes(`\\\\[^bfnrts'\\"\\\\]`, '\\"')).toBe(false);
	});

	it("spells a pattern's classes and its dot as tree-sitter lexes them, and only a dot outside a class", () => {
		expect(asLexed('#.*')).toBe('#[^\\x0A]*');
		expect(asLexed('\\d.[.]\\.')).toBe('[0-9][^\\x0A][.]\\.');
		expect(new RegExp(`^(?:${asLexed('a.b')})$`, 'u').test('a\rb')).toBe(true);
		expect(new RegExp(`^(?:${asLexed('a.b')})$`, 'su').test('a\nb')).toBe(false);
	});
});

describe('patternLiteral', () => {
	it('reads a pattern whose language is one string as that text', () => {
		expect(patternLiteral('\\n')).toBe('\n');
		expect(patternLiteral('\\/\\/')).toBe('//');
		expect(patternLiteral('ab')).toBe('ab');
	});

	it('reads no text from a pattern with a choice, a class, a quantifier, a class escape or a group', () => {
		for (const source of ['a|b', '[ab]', 'a+', '\\d', '(?<x>a)', '(a)', '.']) expect(patternLiteral(source), source).toBeUndefined();
	});
});

describe('followedText', () => {
	it('reads a fixed text with one lookahead at its end', () => {
		expect(followedText('\\*(?=[^*\\/])')).toEqual({ text: '*', followedBy: '[^*\\/]' });
		expect(followedText('ab(?=c|d)')).toEqual({ text: 'ab', followedBy: 'c|d' });
	});

	it.each([['a*'], ['\\*'], ['(?=a)b'], ['a(?!b)'], ['(?<=a)b'], ['[ab](?=c)'], ['a(?=b(?=c))']])('reads nothing else, as %s', (source) => {
		expect(followedText(source)).toBeUndefined();
	});

	it.each([['a(?=b)', true], ['a(?!b)', true], ['(?<=a)b', true], ['(?<!a)b', true], ['(?<name>a)', false], ['(?:a)[(?=]', false]])('%s looks around: %s', (source, looks) => {
		expect(looksAround(source)).toBe(looks);
	});
});
