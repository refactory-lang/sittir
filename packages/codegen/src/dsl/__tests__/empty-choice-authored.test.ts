import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateSittirGrammar, type FixtureLayers } from '../../__tests__/helpers/sittir-grammar.ts';

async function emptyChoices(rules: string, layers: FixtureLayers = {}): Promise<[string, string][]> {
	const dir = mkdtempSync(resolve(tmpdir(), 'sittir-empty-choice-'));
	const base = resolve(dir, 'base.js');
	writeFileSync(base, `module.exports = grammar({ name: "probe", extras: () => [], rules: { ${rules} } });\n`, 'utf8');
	try {
		const raw = await evaluateSittirGrammar(base, 'probe', '', undefined, layers);
		return (raw.emptyChoices ?? []).map(({ ownerKind, path }): [string, string] => [ownerKind, path]);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

describe('an empty choice is refused where the grammar writes it, whatever a layer pass makes of it', () => {
	it.each([
		[
			'inside a choice arm the shared-optional factoring reads as an optional',
			"source: ($) => seq('(', choice(choice($.a, choice()), optional($.b)), ')'), a: () => /[a-z]+/, b: () => /[0-9]+/",
			{},
			[['source', 'members.1/members.0/members.1']]
		],
		[
			'as the sibling of arms an edit names as variants',
			"source: ($) => seq('(', choice($.a, $.b, choice()), ')'), a: () => 'a', b: () => 'b'",
			{ bindings: "edits: { source: { '1/0': variant('a'), '1/1': variant('b'), '1/2': variant('none') } }" },
			[['source', 'members.1/members.2']]
		],
		[
			'as an arm of a token choice the token-form hoist splits',
			"source: ($) => repeat($.text), text: () => token(seq('[', choice('x', seq('y', 'z'), choice()), ']'))",
			{},
			[['text', 'content/members.1/members.2']]
		],
		[
			'inside the arms of a token choice that factoring reads as optionals',
			"source: ($) => repeat($.text), text: () => token(seq('[', choice(choice('x', choice()), choice(seq('y', 'z'), choice())), ']'))",
			{},
			[
				['text', 'content/members.1/members.0/members.1'],
				['text', 'content/members.1/members.1/members.1']
			]
		],
		[
			'inside an inline token whose owner shares its name with a rule spelling the same token another way',
			"source: ($) => seq($.a, $._a), a: () => seq('(', token(seq('[', choice(choice('x', choice()), choice(seq('y', 'z'), choice())), ']')), ')'), _a: () => seq('{', token(seq('[', optional(optional(choice('x', seq('y', 'z')))), ']')), '}')",
			{},
			[
				['a', 'members.1/content/members.1/members.0/members.1'],
				['a', 'members.1/content/members.1/members.1/members.1']
			]
		],
		[
			'in a rule the start rule does not reach',
			"source: ($) => repeat($.id), root: ($) => choice(seq('a', choice($.id, choice())), seq('b', $.id)), id: () => /[a-z]+/",
			{},
			[['root', 'members.0/members.1/members.1']]
		]
	])('%s', async (_label, rules, layers, expected) => {
		expect(await emptyChoices(rules, layers)).toEqual(expected);
	});

	it.each([
		['as a whole rule body', "source: ($) => seq('(', optional($.e), ')'), e: () => choice()", [['e', '']]],
		['beside a keyword', "source: ($) => seq(choice('pub', choice()), $.id), id: () => /[a-z]+/", [['source', 'members.0/members.1']]],
		[
			'under a field',
			"source: ($) => seq('(', field('x', choice($.a, $.b, choice())), ')'), a: () => 'a', b: () => 'b'",
			[['source', 'members.1/content/members.2']]
		]
	])('is refused once when it survives every pass, %s', async (_label, rules, expected) => {
		expect(await emptyChoices(rules)).toEqual(expected);
	});
});
