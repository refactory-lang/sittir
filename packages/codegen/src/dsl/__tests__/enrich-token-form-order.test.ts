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

const T = "token(choice('x', seq('y', 'z')))";
const withoutIds = (raw: { rules: object; supertypes?: unknown }): string =>
	JSON.stringify({ rules: raw.rules, supertypes: raw.supertypes }, (key, value: unknown) => (key === 'id' ? undefined : value));

describe('an inline token the hoist splits reads as the same token authored as a named rule right after its owner', () => {
	it.each([
		['no edit', `source: ($) => choice($.root, $.other), root: ($) => seq('(', ${T}, ')'), other: () => 'z'`, `source: ($) => choice($.root, $.other), root: ($) => seq('(', $.root_text, ')'), root_text: () => ${T}, other: () => 'z'`, ''],
		['an edit on one owner of a shared token', `source: ($) => choice($.a, $.b), a: () => repeat1(${T}), b: () => seq('(', ${T}, ')')`, `source: ($) => choice($.a, $.b), a: ($) => repeat1($.a_text), a_text: () => ${T}, b: ($) => seq('(', $.a_text, ')')`, "edits: { a: { 0: () => token('NEW') } }"],
		['an edit on its only owner', `source: ($) => choice($.root, $.other), root: ($) => seq('(', ${T}, ')'), other: () => 'z'`, `source: ($) => choice($.root, $.other), root: ($) => seq('(', $.root_text, ')'), root_text: () => ${T}, other: () => 'z'`, "edits: { root: { 1: () => token('NEW') } }"],
		['a field-named group over it', `source: ($) => choice($.root, $.other), root: ($) => field('text', optional(seq('(', ${T}, ')'))), other: () => 'z'`, `source: ($) => choice($.root, $.other), root: ($) => field('text', optional(seq('(', $.root_text, ')'))), root_text: () => ${T}, other: () => 'z'`, ''],
		['an owner that also holds an unsplit text token', `source: ($) => choice($.root, $.other), root: ($) => seq(${T}, /[a-z]+/), other: () => 'z'`, `source: ($) => choice($.root, $.other), root: ($) => seq($.root_text1, /[a-z]+/), root_text1: () => ${T}, other: () => 'z'`, ''],
		['an edit on one owner after the clause hoist moved the other', `source: ($) => choice($.root, $.other), root: ($) => seq(${T}, field('tail', optional(seq(${T}, $.word)))), other: () => 'z'`, `source: ($) => choice($.root, $.other), root: ($) => seq($.root_text, field('tail', optional(seq($.root_text, $.word)))), root_text: () => ${T}, other: () => 'z'`, "edits: { root: { 0: () => token('NEW') } }"]
	])('%s', async (_, inline, named, config) => {
		const inlined = await evaluateTempGrammar({ extras: '', rules: inline }, config, {});
		const authored = await evaluateTempGrammar({ extras: '', rules: named }, config, {});
		expect((inlined.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
		expect(withoutIds(inlined)).toEqual(withoutIds(authored));
	}, 60_000);
});

describe('another body that would take the split token\'s name is refused, as for a named rule', () => {
	it.each([
		['inline', `source: ($) => seq($.a, $._a), a: () => repeat1(${T}), _a: () => seq('(', /[a-z]+/, ')')`],
		['named', `source: ($) => seq($.a, $._a), a: ($) => repeat1($.a_text), _a: () => seq('(', /[a-z]+/, ')'), a_text: () => ${T}`]
	])('%s', async (_, rules) => {
		await expect(evaluateTempGrammar({ extras: '', rules }, '', {})).rejects.toThrow("mintInlineTextTokens: '_a' mints 'a_text', which the grammar already names");
	}, 60_000);
});

describe('an unsplit text token that would take the split token\'s name is refused, as for a named rule', () => {
	it.each([
		['inline', `source: ($) => seq(${T}, /[a-z]+/, /[0-9]+/)`],
		['named', `source: ($) => seq($.source_text1, /[a-z]+/, /[0-9]+/), source_text1: () => ${T}`]
	])('%s', async (_, rules) => {
		await expect(evaluateTempGrammar({ extras: '', rules }, '', {})).rejects.toThrow("mintInlineTextTokens: 'source' mints 'source_text1', which the grammar already names");
	}, 60_000);
});

describe('two different split tokens that would share one minted name are refused', () => {
	it('different languages', async () => {
		await expect(
			evaluateTempGrammar({ extras: '', rules: `source: ($) => seq($.a, $._a), a: () => seq('(', ${T}, ')'), _a: () => seq('[', token(choice('a', seq('b', 'c'))), ']')` }, '', {})
		).rejects.toThrow("mintInlineTextTokens: '_a' and 'a' mint 'a_text' for different tokens");
	}, 60_000);
});

describe('two spellings of one token under one minted name are one token', () => {
	it.each([
		['unsplit', "/[a-z]+/", "token(/[a-z]+/)"],
		['split', "token(seq('[', choice(optional('x'), optional(seq('y', 'z'))), ']'))", "token(seq('[', optional(choice('x', seq('y', 'z'))), ']'))"],
		['split, one optional doubled', "token(seq('[', optional(choice('x', seq('y', 'z'))), ']'))", "token(seq('[', optional(optional(choice('x', seq('y', 'z')))), ']'))"]
	])('%s', async (_, first, second) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `source: ($) => seq($.a, $._a), a: () => seq('(', ${first}, ')'), _a: () => seq('[', ${second}, ']')` }, '', {});
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
		expect(JSON.stringify(raw.rules._a)).toContain('"name":"a_text"');
	}, 60_000);
});

describe('an inline token whose name the hoist leaves alone is not minted early', () => {
	it('a name an external declares', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '', externals: '$.a_text', rules: `source: ($) => seq($.a, $._a), a: () => seq('(', ${T}, ')'), _a: () => seq('[', token(choice('p', seq('q', 'r'))), ']')` },
			'',
			{}
		);
		expect((raw.layerDiagnostics ?? []).map((d) => d.code)).toEqual([]);
	}, 60_000);
});

describe('a later layer that writes a token\'s shape keeps its shape diagnostic', () => {
	it.each([
		['inline in its owner', "source: ($) => repeat($.item), item: () => seq('(', 'q', ')')", "edits: { item: { 1: token(seq('[', choice(optional('x'), optional(seq('y', 'z'))), ']')) } }", 'item'],
		['as a named rule', "source: ($) => repeat($.item), item: ($) => seq('(', $.t, ')'), t: () => token(seq('[', 'q', ']'))", "edits: { t: { 0: seq('[', choice(optional('x'), optional(seq('y', 'z'))), ']') } }", 't']
	])('%s', async (_, rules, config, owner) => {
		const raw = await evaluateTempGrammar({ extras: '', rules }, config);
		expect((raw.layerDiagnostics ?? []).map((d) => [d.code, d.ownerKind ?? null])).toEqual([
			['shared-optional-choice', owner],
			['layer-not-enrich-fixpoint', null]
		]);
	}, 60_000);
});

describe('two spellings of one split token are not shared under a name an edit addresses', () => {
	const C = "choice('x', seq('y', 'z'))";
	const a = `a: () => seq('(', token(seq('[', optional(${C}), ']')), ')')`;
	const _a = `_a: () => seq('{', token(seq('[', optional(optional(${C})), ']')), '}')`;
	it.each([
		['a declared first', `${a}, ${_a}`],
		['_a declared first', `${_a}, ${a}`]
	])('%s', async (_, owners) => {
		await expect(
			evaluateTempGrammar({ extras: '', rules: `source: ($) => seq($.a, $._a), ${owners}` }, "edits: { a_text: { '0/1/0': field('v') } }")
		).rejects.toThrow(/mint 'a_text' for different tokens/);
	}, 60_000);
});

describe('a spelling that holds an empty choice is not shared with one that does not', () => {
	const C = "choice('x', seq('y', 'z'))";
	const a = `a: () => seq('(', token(seq('[', choice(choice(), ${C}), ']')), ')')`;
	const _a = `_a: () => seq('{', token(seq('[', optional(${C}), ']')), '}')`;
	it.each([
		['a declared first', `${a}, ${_a}`],
		['_a declared first', `${_a}, ${a}`]
	])('%s', async (_, owners) => {
		await expect(evaluateTempGrammar({ extras: '', rules: `source: ($) => seq($.a, $._a), ${owners}` }, '')).rejects.toThrow(/mint 'a_text' for different tokens/);
	}, 60_000);
});
