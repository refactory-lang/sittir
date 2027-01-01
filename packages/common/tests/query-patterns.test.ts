import { afterAll, describe, expect, it } from 'vitest';
import type { Cond, QueryPlan } from '@semmetree/types';
import rust from '@semmetree/rust';
import { createEngine } from '../src/create-engine.ts';
import { routeReadOf } from '../src/record-view.ts';
import { nodeAddressOf, treeOf } from '../src/utils.ts';
import { hooks } from '../../rust/src/api.ts';
import { slotSubjects } from './support/slot-subjects.ts';

type Literal = { readonly $type: number };
type Where = (c: { stringContent: { match(pattern: RegExp): Cond } }) => Cond;
type Walked = { $query(): { readonly $descendants: { ofType(kind: number): Iterable<Literal> & { where(condition: Where): Iterable<Literal> } } } };

const engine = await createEngine(rust);
afterAll(() => engine.dispose());

const CONTENT = slotSubjects(hooks.querySlots)(engine.kinds.RawStringLiteral, 'stringContent');

const literalsOf = (texts: readonly string[]) => {
	const source = `fn f() {\n${texts.map((text) => `    r#"${text}"#;\n`).join('')}}\n`;
	return (engine.parse(source) as unknown as Walked).$query().$descendants.ofType(engine.kinds.RawStringLiteral);
};

/** What the native evaluator answers for a leaf on each text, one raw string literal a text. */
const nativeOn = (texts: readonly string[]) => {
	const nodes = [...literalsOf(texts)];
	expect(nodes).toHaveLength(texts.length);
	const addresses = nodes.map((node) => nodeAddressOf(node as never)!);
	const query = treeOf(nodes[0]!)!.query!;
	return (leaf: { op: 'match'; pattern: string } | { op: 'eq'; text: string }): readonly boolean[] => query.planHolds(addresses, { ...leaf, ...CONTENT } as QueryPlan, routeReadOf(nodes[0]!));
};

const NAMES = ['café', 'x٣', 'plain', 'naïve_ünïcode'];

const TEXTS = [
	...NAMES, 'a', 'b', 'é', '_', '7', '-', ' ', '\t', '\n', '\r', '\u2028', '\u2029', '\u0085', '\uFEFF', '\u00A0', '\u000B',
	'🎉', 'a🎉b', 'é🎉', 'ab', 'aab', 'a b', 'éa', 'aé', 'a\nb', 'a\r\nb', 'a-b', '[a]', 'a.b', '\\d', '{2}', '\u017F', '\u212A', 'k', 'K', 's', '\uFFFD', '\u{10FFFF}', '\0'
];

/**
 * What JavaScript answers for a pattern, at the positions between whole characters, which are all the standard tries. V8
 * also tries the middle of a surrogate pair, where `\B` holds: `/\B/u` matches `a🎉b` in Node, and in no other evaluator.
 */
const inJavaScript = (pattern: string): RegExp => new RegExp(`^[^]*?(?:${pattern})`, 'u');

/** What each construct of a pattern means on the texts above: JavaScript's own answer is the expected one. */
const PATTERNS = [
	'', 'a', '^a', 'a$', '^$', '^', '$', '.', '^.$', '^..$', '[^]', '[]', '^[^]$', 'a|b', '|a', 'a|', '(a)(b)', '(?:a|b)+', '(?<name>a)b', '(?<x>a)|(?<x>b)',
	'\\d', '\\D', '^\\D$', '\\w', '\\W', '^\\w+$', '^\\W$', '\\s', '\\S', '^\\s$', '^\\S$', '[\\d\\s]', '[^\\d\\s]', '[\\w-]', '[-\\w]', '[^\\W]', '[\\W\\d]', '[\\S]',
	'\\b', '\\B', '^\\B', '\\B$', '\\ba', 'a\\b', '\\bé', 'é\\B', '\\B.\\B', '^\\B.\\B$', '[\\b]', '(?:\\b)+', '(?:\\B)*x',
	'\\p{L}', '\\P{L}', '\\p{Nd}', '\\p{Lu}', '\\p{Script=Latin}', '\\p{sc=Arabic}', '\\p{White_Space}', '\\p{ASCII}', '\\p{Any}', '[\\p{L}\\p{N}_]', '^[\\p{L}\\p{N}_]+$', '[^\\P{L}]', '[^\\p{L}\\s]',
	'\\t', '\\n', '\\v', '\\f', '\\r', '\\0', '\\cJ', '\\cj', '\\x61', '\\u0061', '\\u00e9', '\\u{1F389}', '\\uD83C\\uDF89', '^\\uD83C\\uDF89$', '[\\uD83C\\uDF89]', '^[\\uD83C\\uDF89]$', '\\uD83C', '\\uDF89', '[\\uD83C]', '[^\\uD83C]', '\\u{D83C}\\u{DF89}', '[\\uD800-\\uDFFF]', '[\\uD000-\\uE000]', '[^\\uD000-\\uE000]',
	'[a-c]', '[^a-c]', '[a\\-c]', '[\\]]', '[[]', '[\\^a]', '[a^]', '[&&]', '[a&&b]', '[ --]', '[a~~b]', '[ -~]', '[🎉]', '[^🎉]', '[é-🎉]', '^[^a]$',
	'a*', 'a+?', 'a??b', '^a{2}', '^a{1,}$', '^a{1,2}$', '^a{0}$', '^.{2}$', '(?:a{2}){0,1}b', '(?:(?:a?a){2})+b', '(?:(?:a?)*)*?z', 'a{2,3}?',
	'\\.', '\\/', '\\\\', '\\[a\\]', '\\{2\\}', '\\$', '\\^', '#', ' ', 'a b', '\\*', '\\+', '\\?', '\\(', '\\)', '\\|'
];

describe('a pattern of a condition means what it means in JavaScript under `u`', () => {
	const native = nativeOn(TEXTS);

	it('each text is held as written', () => {
		for (const [i, text] of TEXTS.entries()) expect([text, native({ op: 'eq', text })[i]]).toEqual([text, true]);
	});

	it.each(PATTERNS)('/%s/u', (pattern) => {
		const re = inJavaScript(pattern);
		const selected = (held: readonly boolean[]) => TEXTS.filter((_, i) => held[i]);
		expect(selected(native({ op: 'match', pattern }))).toEqual(selected(TEXTS.map((text) => re.test(text))));
	});

	it('selects names by letters and digits only where the pattern asks for them', () => {
		const of = (pattern: string) => nativeOn(NAMES)({ op: 'match', pattern }).flatMap((held, i) => (held ? [NAMES[i]] : []));
		expect(of('^\\w+$')).toEqual(['plain']);
		expect(of('\\d')).toEqual([]);
		expect(of('^[\\p{L}\\p{N}_]+$')).toEqual(NAMES);
		expect(of('\\p{Nd}')).toEqual(['x٣']);
	});
});

/** Repeatable numbers in `[0, n)`, so a failing pattern is found again. */
const numbers = (seed: number) => (n: number): number => {
	seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
	return Math.floor((seed / 2 ** 32) * n);
};

/**
 * Patterns of nested groups, alternatives and repeats over the constructs that read differently in the two languages.
 * JavaScript backtracks on some for longer than a test may take, unless the text is short.
 */
function generated(count: number): string[] {
	const below = numbers(11);
	const pick = <T,>(of: readonly T[]): T => of[below(of.length)]!;
	const REPEATS = ['', '', '*', '+', '?', '{2}', '{1,2}', '{2,3}', '{0,2}', '*?', '+?', '??', '{2,}?'];
	const TESTS = ['^', '$', '\\b', '\\B'];
	const TEXT = ['a', 'b', 'é', '🎉', '.', '\\w', '\\W', '\\d', '\\s', '\\S', '[ab]', '[^a]', '[^\\w]', '[é-🎉]', '\\p{L}', '\\P{L}', '-', '\\n'];
	const part = (depth: number): string => {
		if (depth > 0 && below(2) === 0) return `(?:${sequence(depth - 1)}${below(4) === 0 ? `|${sequence(depth - 1)}` : ''})${pick(REPEATS)}`;
		return below(4) === 0 ? pick(TESTS) : pick(TEXT) + pick(REPEATS);
	};
	const sequence = (depth: number): string => Array.from({ length: 1 + below(3) }, () => part(depth)).join('');
	return [...new Set(Array.from({ length: count }, () => sequence(2)))];
}

it('agrees with JavaScript on generated patterns', () => {
	const short = TEXTS.filter((text) => text.length < 4);
	const native = nativeOn(short);
	const wrong = generated(2500).flatMap((pattern) => {
		const re = inJavaScript(pattern);
		const held = native({ op: 'match', pattern });
		return short.flatMap((text, i) => (held[i] === re.test(text) ? [] : [{ pattern, text, native: held[i] }]));
	});
	expect(wrong).toEqual([]);
});

/** The constructs neither evaluator takes, by how each is spelled and how a refusal names it. */
const REFUSED: readonly [pattern: string, construct: string][] = [
	['a(?=b)', 'the look-ahead (?='],
	['a(?!b)', 'the look-ahead (?!'],
	['(?<=a)b', 'the look-behind (?<='],
	['(?<!a)b', 'the look-behind (?<!'],
	['(a)\\1', 'the back-reference \\1'],
	['(a)(b)(c)(d)(e)(f)(g)(h)(i)(j)\\10', 'the back-reference \\10'],
	['(?<n>a)\\k<n>', 'the back-reference \\k<n>'],
	['(?i:a)', 'the inline flag (?i:'],
	['(?-s:.)', 'the inline flag (?-s:'],
	['(?ims:a)b', 'the inline flag (?ims:']
];

describe('a construct with no equal in both evaluators', () => {
	const where = (pattern: RegExp) => literalsOf(['a']) as unknown as { where(condition: Where): Iterable<Literal> } & typeof pattern;
	const record = (pattern: RegExp) => () => where(pattern).where((c) => c.stringContent.match(pattern));

	it.each(REFUSED)('%s is refused by the recorder, which names it', (pattern, construct) => {
		expect(record(new RegExp(pattern, 'u'))).toThrow(`raw_string_literal.stringContent.match: ${construct} has no native equivalent`);
	});

	it.each(REFUSED)('%s is refused natively too, for a plan no recorder made', (pattern, construct) => {
		expect(() => nativeOn(['a'])({ op: 'match', pattern })).toThrow(construct);
	});

	it.each(['i', 'm', 's', 'g', 'y', 'v', 'iu', 'gu'])('the flag %s is refused', (flags) => {
		expect(record(new RegExp('a', flags))).toThrow(/flags/);
	});

	it.each(['[(?=a)]', '\\(\\?=a', '[\\\\]\\(\\?!', '\\\\(?:1)', '[(?i:]', '(?:a)', '(?<n>a)'])('%s only looks like one, and is taken', (pattern) => {
		expect(record(new RegExp(pattern, 'u'))).not.toThrow();
		expect(() => nativeOn(['a'])({ op: 'match', pattern })).not.toThrow();
	});

	it.each(['\\-', 'a{', '\\u{110000}', '\\u12', ']'])('%s, which JavaScript takes only without `u`, is refused for the reason JavaScript gives', (pattern) => {
		const reason = (() => {
			try {
				return new RegExp(pattern, 'u').source;
			} catch (error) {
				return (error as SyntaxError).message;
			}
		})();
		expect(record(new RegExp(pattern))).toThrow(`raw_string_literal.stringContent.match: ${reason}`);
		expect(() => nativeOn(['a'])({ op: 'match', pattern })).toThrow('not a pattern JavaScript accepts');
	});
});

describe('a pattern the native evaluator cannot compile', () => {
	it.each([
		['\\p{L}{1,1000}', 'it grows too large to match natively'],
		['a\\p{Emoji_Keycap_Base}', "doesn't know the property \\p{Emoji_Keycap_Base}"],
		['(', 'unclosed group'],
		['\\', 'not a pattern'],
		['[a', 'not a pattern'],
		['\\u{', 'not a pattern'],
		['\\p{', 'not a pattern'],
		['a{2', 'not a pattern'],
		['(?', 'not a pattern'],
		['*', 'repetition operator missing expression'],
		['\\x6', 'not a pattern'],
		['[b-a]', 'not a pattern']
	])('%s is refused with a diagnostic that says why', (pattern, reason) => {
		expect(() => nativeOn(['a'])({ op: 'match', pattern })).toThrow(reason);
	});
});
