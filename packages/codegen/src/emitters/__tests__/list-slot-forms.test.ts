import { expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { emitFactories } from '../../__tests__/helpers/emit-factories.ts';

const UPSTREAM = {
	extras: '/\\s/',
	supertypes: '$._annotation',
	rules: [
		'source: ($) => repeat($.tried)',
		"tried: ($) => seq('try', field('value', $.holder))",
		'holder: ($) => choice($.exprs, $._annotation)',
		"exprs: ($) => seq($.word, repeat1(seq(',', $.word)))",
		'_annotation: ($) => choice($.splat, $.generic)',
		"splat: ($) => seq('*', $.word)",
		"generic: ($) => seq($.word, '<', $.word, '>')",
		'word: () => /[a-z]+/'
	].join(', ')
};

it('a list slot names the concrete members of a supertype form as whole values', async () => {
	const raw = await evaluateTempGrammar(UPSTREAM, '');
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	const text = emitFactories({ grammar: 'demo', nodeMap, generatedIdTables });
	const forms = [...text.matchAll(/forms: \[([^\]]*)\]/g)].map((found) => found[1]!);
	expect(forms).not.toEqual([]);
	for (const list of forms) {
		expect(list).toContain('Splat');
		expect(list).toContain('Generic');
		expect(list).not.toContain('Annotation');
	}
});

const ENUM_UPSTREAM = {
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.tried)',
		"tried: ($) => seq('try', field('value', $.holder))",
		'holder: ($) => choice($.exprs, $.primitive)',
		"exprs: ($) => seq($.word, repeat1(seq(',', $.word)))",
		"primitive: () => choice('u8', 'bool')",
		'word: () => /[a-z]+/'
	].join(', ')
};

async function emitDemo(upstream: Parameters<typeof evaluateTempGrammar>[0]): Promise<string> {
	const raw = await evaluateTempGrammar(upstream, '');
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	return emitFactories({ grammar: 'demo', nodeMap, generatedIdTables });
}

it('a list slot names the stored members of an enum form as whole numbers, though no node holds them', async () => {
	const text = await emitDemo(ENUM_UPSTREAM);
	const units = [...text.matchAll(/units: \[([^\]]*)\]/g)].map((found) => found[1]!);
	expect(units).not.toEqual([]);
	for (const list of units) expect(list.split(',').length).toBe(2);
});

it('a list slot names no whole numbers when every form is a node', async () => {
	expect(await emitDemo(UPSTREAM)).not.toContain('units: [');
});

const nestedIn = (statement: string) => ({
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.loop)',
		"loop: ($) => seq('loop', field('body', $.block))",
		`block: ($) => seq('{', repeat(${statement}), '}')`,
		'word: () => /[a-z]+/'
	].join(', ')
});

it('a list slot says when one of its own kind can stand among its items', async () => {
	const body = (text: string): string | undefined => /listSlotWith\(node, args, \{ slot: "body", ([^}]*)\}/.exec(text.replace(/\s+/g, ' '))?.[1];
	expect(body(await emitDemo(nestedIn('choice($.word, $.block)')))).toContain('nests: true');
	const flat = body(await emitDemo(nestedIn('$.word')));
	expect(flat).toContain('items: ');
	expect(flat).not.toContain('nests');
});

const inParentheses = (content: string) => ({
	extras: '/\\s/',
	rules: [
		'source: ($) => repeat($.tried)',
		"tried: ($) => seq('try', field('value', $.wrapped))",
		`wrapped: ($) => seq('(', choice(${content}), ')')`,
		"exprs: ($) => seq($.word, repeat1(seq(',', $.word)))",
		'word: () => /[a-z]+/'
	].join(', ')
});

it('a slot read through a wrapper that takes a list as well says when that wrapper can stand in itself', async () => {
	const setter = (text: string): string | undefined => /return hoistedWith\(node, "value", .*?TSKindId\.Wrapped(?:, undefined, (?:true|false))?\);/.exec(text.replace(/\s+/g, ' '))?.[0];
	const nested = setter(await emitDemo(inParentheses('$.word, $.wrapped, $.exprs')));
	expect(nested).toContain("make:");
	expect(nested).toMatch(/TSKindId\.Wrapped, undefined, true\);$/);
	const flat = setter(await emitDemo(inParentheses('$.word, $.exprs')));
	expect(flat).toContain("make:");
	expect(flat).toMatch(/TSKindId\.Wrapped\);$/);
});
