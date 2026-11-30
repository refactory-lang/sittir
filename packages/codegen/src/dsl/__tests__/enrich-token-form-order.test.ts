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
