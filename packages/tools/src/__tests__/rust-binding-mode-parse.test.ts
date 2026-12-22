import { describe, expect, it } from 'vitest';
import { evaluateGrammar, type ParserLanguage } from '../codegen-surface.ts';
import { treeParser } from '../validate/common.ts';
import { namedSpans, ourLanguageOf } from './upstream-parse.ts';
import { upstreamLanguageOf } from '../validate/common.ts';

const inFunction = (statement: string): string => `fn f() { ${statement} }\n`;
const asItem = (item: string): string => `${item}\n`;

const MUT_BEFORE_CLOSE_PAREN = [
	'let g = |(mut a)| 0;', 'let g = |(mut a, b)| 0;', 'let g = |(a, mut b)| 0;',
	'let g = |(mut a): (i32)| 0;', 'let g = |(mut a,)| 0;', 'let (mut a) = 1;',
	'let (mut a, b) = (1, 2);', 'let (a, mut b): (i32, i32) = (1, 2);', 'let S(mut a) = s;',
	'let [mut a, b] = x;', 'match x { (mut a) => 0 }', 'match x { S(mut a) => 0 }',
	'match x { S(a, mut b) => 0 }', 'match x { (mut a, ref b) => 0 }', 'match x { &(mut a) => 0 }',
	'match x { (mut a @ 1..=2) => 0, _ => 1 }', 'match x { (ref mut a) => 0 }', 'match x { [mut a, ..] => 0 }',
	'if let Some(mut a) = x {}', 'while let (mut a, b) = x {}', 'for (mut a, b) in x {}',
	'let g: fn(i32) -> (i32) = f;', 'let g: (u8) = 1;', 'let g: (mut_t) = 1;',
	'let g = (mut_a);', 'let g: &(dyn T) = x;',
].map(inFunction).concat(
	[
	'fn f((mut a, b): (i32, i32)) {}', 'fn f((mut a): i32) {}', 'fn f(x: fn(i32) -> (i32)) {}',
	'fn f(x: (i32)) {}', 'fn f(x: (u8, (i32))) {}', 'fn f(S(mut a): S) {}',
	'fn f((a, mut b): (i32, i32)) {}', 'trait T { fn f(x: (i32)); }', 'type A = fn((i32)) -> (u8);',
	'struct S((i32));', 'fn f() -> (i32) {}', 'fn f<T: Fn() -> (i32)>() {}',
	'unsafe extern "C" fn f(n: i32, mut a: ...) {}',
	].map(asItem)
);

const KEYWORDS_AFTER_A_BINDING_MODE = [
	'let mut union = 1;', 'let ref default = 1;', 'let mut gen = 1;',
	'let ref mut raw = 1;', 'let mut u8 = 1;', 'let ref i32 = 1;',
	'match x { mut str => 0 }',
].map(inFunction).concat(['fn f(mut union: i32) {}'].map(asItem));

const WITNESSES = [
	'fn f(E::A(x) | E::B(x): E) {}\n',
	'unsafe extern "C" fn f(n: i32, a | a: ...) {}\n',
	'fn f() { match (1, 2) { mut (a, b) => 0 }; }\n',
	'fn f() { match &1 { mut &a => 0 }; }\n',
	'fn f() { match Some(1) { mut Some(a) => 0, _ => 1 }; }\n',
	'fn f() { match (1, 2) { ref (a, b) => 0 }; }\n',
	'fn f() { match Some(1) { ref Some(a) => 0, _ => 1 }; }\n'
];

async function parsers() {
	const ours = await ourLanguageOf('rust');
	return { upstream: treeParser(await upstreamLanguageOf('rust')), ours: treeParser(ours), removed: await removedByReauthoring(ours) };
}

async function removedByReauthoring({ language }: ParserLanguage): Promise<ReadonlySet<string>> {
	const { ruleCauses = {} } = await evaluateGrammar('rust');
	const causes = Object.values(ruleCauses).flatMap((declaration) => (declaration.kind === 'reauthored' ? declaration.causes : []));
	const symbolsOf = (form: readonly (string | { readonly symbol: string })[]): string[] => form.flatMap((item) => (typeof item === 'string' ? [] : [item.symbol]));
	const named = causes.flatMap(({ witnesses = [] }) => witnesses.flatMap(({ form }) => symbolsOf(form)));
	const regrouped = causes.flatMap(({ cause, witnesses = [] }) => (cause === 'semantic-gap' ? witnesses.flatMap(({ kind, form }) => symbolsOf(form).map((symbol) => `${kind}>${symbol}`)) : []));
	return new Set([...named.filter((kind) => language.idForNodeType(kind, true) === null), ...regrouped]);
}

describe('rust narrows a typed parameter and a binding mode to what rustc accepts, and reads every valid text as upstream does, but for the kinds its reauthored rules remove and the nesting its semantic gaps regroup', () => {
	it.each([...MUT_BEFORE_CLOSE_PAREN, ...KEYWORDS_AFTER_A_BINDING_MODE])('reads %j as upstream does', async (text) => {
		const { upstream, ours, removed } = await parsers();
		using theirs = upstream.parse(text);
		using mine = ours.parse(text);
		expect(mine.root.hasError).toBe(theirs.root.hasError);
		const spans = namedSpans(mine.root);
		expect([...namedSpans(theirs.root, removed)].filter((span) => !spans.has(span))).toEqual([]);
	});

	it.each(WITNESSES)('refuses %j, which upstream accepts and rustc rejects', async (text) => {
		const { upstream, ours } = await parsers();
		using theirs = upstream.parse(text);
		using mine = ours.parse(text);
		expect(theirs.root.hasError).toBe(false);
		expect(mine.root.hasError).toBe(true);
	});
});
