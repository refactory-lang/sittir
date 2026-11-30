import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';

const SPLIT = "token(seq('[', choice(optional('x'), optional(seq('y', 'z'))), ']'))";

const codesOf = async (rules: string): Promise<string[]> => {
	const raw = await evaluateTempGrammar({ extras: '', rules: `source: ($) => $.root, ${rules}` }, '', {});
	return (raw.layerDiagnostics ?? []).map((d) => d.code);
};

describe('the passes before the token-form hoist read its parents as supertypes', () => {
	it('a hidden token that splits leaves the layer enrich fixpoint', async () => {
		expect(await codesOf(`root: ($) => repeat(seq('(', $._text, ')')), _text: () => ${SPLIT}`)).toEqual([]);
	}, 60_000);

	it('a visible token that splits, aliased in an overloaded display, leaves the layer enrich fixpoint', async () => {
		expect(await codesOf(`root: ($) => repeat(seq('(', choice(alias($.text, $.id), $.id), ')')), id: () => /[0-9]+/, text: () => ${SPLIT}`)).toEqual([]);
	}, 60_000);
});

describe('the token-form hoist sees what the alias passes expose', () => {
	it.each([
		['a hidden rule aliasing a token', "source: ($) => repeat($._text), _text: ($) => alias(token(choice(seq('a', 'b'), seq('c', 'd'))), $.text)"],
		['an inline alias of a token', "source: ($) => repeat(alias(token(choice(seq('a', 'b'), seq('c', 'd'))), $.text))"]
	])('%s leaves the layer enrich fixpoint', async (_, rules) => {
		const raw = await evaluateTempGrammar({ extras: '', rules }, '', {});
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
	}, 60_000);
});

describe('an authored field inside a doubled optional in a token stops the read-through', () => {
	it.each([
		['on the inner optional', "'0/1/0'"],
		['on the inner optional\'s choice', "'0/1/0/0'"]
	])('%s', async (_, path) => {
		const raw = await evaluateTempGrammar(
			{ extras: '', rules: "source: ($) => repeat($.text), text: () => token(seq('[', optional(optional(choice('x', seq('y', 'z')))), ']'))" },
			`edits: { text: { ${path}: field('v') } }`
		);
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
		expect(Object.keys(raw.rules).filter((name) => name.startsWith('text'))).toEqual(['text']);
	}, 60_000);
});

describe('a token mints the same forms whichever spelling writes its optional choice', () => {
	it.each([
		['choice(optional(x), optional(yz))', "choice(optional('x'), optional(seq('y', 'z')))"],
		['optional(choice(optional(x), optional(yz)))', "optional(choice(optional('x'), optional(seq('y', 'z'))))"],
		['choice(optional(x), optional(yz), blank())', "choice(optional('x'), optional(seq('y', 'z')), blank())"],
		['choice(optional(x), optional(yz), seq())', "choice(optional('x'), optional(seq('y', 'z')), seq())"],
		['choice(optional(x), optional(yz), optional(seq()))', "choice(optional('x'), optional(seq('y', 'z')), optional(seq()))"],
		['choice(optional(x), optional(yz), optional(blank()))', "choice(optional('x'), optional(seq('y', 'z')), optional(blank()))"]
	])('%s', async (_, spelling) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `source: ($) => $.root, root: ($) => repeat($.text), text: () => token(seq('[', ${spelling}, ']'))` }, '', {});
		expect(Object.keys(raw.rules).filter((name) => name.startsWith('text'))).toEqual(['text', 'text_arm1', 'text_arm2', 'text_arm3']);
	}, 60_000);
});

const FORM_CHOICES = [
	['choice(x, yz)', "choice('x', seq('y', 'z'))", ['_arm1', '_arm2']],
	['choice(optional(x), optional(yz))', "choice(optional('x'), optional(seq('y', 'z')))", ['_arm1', '_arm2', '_arm3']],
	['optional(optional(choice(x, yz)))', "optional(optional(choice('x', seq('y', 'z'))))", ['_arm1', '_arm2', '_arm3']]
] as const;

describe('an inline token over a form alternation splits in the first enrich', () => {
	it.each(FORM_CHOICES)('%s', async (_, choice, arms) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `source: ($) => repeat($.item), item: () => seq('(', token(seq('[', ${choice}, ']')), ')')` }, '', {});
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
		expect(Object.keys(raw.rules).filter((name) => name.startsWith('item'))).toEqual(['item', 'item_text', ...arms.map((arm) => `item_text${arm}`)]);
	}, 60_000);
});

describe('a field site under a prec wrapper keeps its token whole', () => {
	it.each(FORM_CHOICES.flatMap(([label, choice]) => [
		[`prec inside the token, ${label}`, `token(seq('[', prec(1, ${choice}), ']'))`],
		[`prec over the token, ${label}`, `prec(1, token(seq('[', ${choice}, ']')))`]
	]))('%s', async (_, body) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `source: ($) => repeat($.text), text: () => ${body}` }, "edits: { text: { '0/1': field('v') } }");
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
		expect(Object.keys(raw.rules).filter((name) => name.startsWith('text'))).toEqual(['text']);
		expect(JSON.stringify(raw.rules.text)).toContain('"FIELD"');
	}, 60_000);
});

describe('a text token minted before the hoist keeps the refusals the late mint gives', () => {
	it('a group mint that takes its name is refused', async () => {
		await expect(
			evaluateTempGrammar({ extras: '', rules: "source: ($) => field('text', optional(seq('(', token(choice('x', seq('y', 'z'))), ')')))" }, '', {})
		).rejects.toThrow("mintInlineTextTokens: 'source' mints 'source_text', which the grammar already names");
	}, 60_000);

	it('an edit through it sees every owner the clause hoist moved a reference into', async () => {
		await expect(
			evaluateTempGrammar(
				{ extras: '', rules: "source: ($) => seq(token(choice('x', seq('y', 'z'))), field('tail', optional(seq(token(choice('x', seq('y', 'z'))), $.word))))" },
				"edits: { source: { 0: () => token('NEW') } }",
				{}
			)
		).rejects.toThrow('would rewrite the text token source, _source_optional1 share');
	}, 60_000);
});
