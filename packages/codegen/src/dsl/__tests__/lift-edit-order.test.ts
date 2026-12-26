import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';

type Rule = { readonly type?: string; readonly name?: string; readonly value?: unknown; readonly content?: Rule; readonly members?: readonly Rule[] };

const UPSTREAM = {
	extras: '',
	rules: [
		'source: ($) => repeat(choice($.left, $.other))',
		'other: ($) => $.b',
		"left: ($) => seq('<', repeat(seq($.word, '=', $.word, optional(seq(':', $.a)))), '>')",
		"a: () => 'a'",
		"b: () => 'b'",
		'word: () => /[a-z]+/'
	].join(', ')
};
const EDIT = "'1/0/3/0/1': field('x')";
const COPIES = "other: ($) => seq('[', copy('_left_optional1'), ']')";

const spelled = (rule: Rule | undefined): string => {
	if (rule === undefined) return 'no rule';
	if (rule.type === 'SYMBOL') return rule.name!;
	if (rule.type === 'STRING') return `'${String(rule.value)}'`;
	if (rule.type === 'FIELD') return `${rule.name}:${spelled(rule.content)}`;
	if (rule.type === 'ALIAS') return `${spelled(rule.content)} as ${String(rule.value)}`;
	return rule.members === undefined ? spelled(rule.content) : rule.members.map(spelled).join(' ');
};

async function evaluated(config: string, ...shown: readonly string[]) {
	const raw = await evaluateTempGrammar(UPSTREAM, config);
	const rules = raw.rules as Readonly<Record<string, Rule>>;
	return { bodies: shown.map((name) => spelled(rules[name])), refusals: (raw.layerDiagnostics ?? []).filter(({ code }) => code === 'edit-site-conflict' || code === 'rule-name-taken') };
}

describe("an edit that reaches a lifted rule through the rule that holds it", () => {
	it.each([
		['no other rule reads it', `edits: { left: { ${EDIT} } }`],
		['another rule copies it first', `rules: { ${COPIES} }, edits: { left: { ${EDIT} } }`],
		['a variant of the holder makes the edit', `rules: { ${COPIES} }, edits: { left: { '1/0': variant('entry') }, left_entry: { '3/0/1': field('x') } }`]
	])('is kept when %s', async (_case, config) => {
		expect(await evaluated(config, '_left_optional1')).toEqual({ bodies: ["':' x:a"], refusals: [] });
	});

	it('is in a copy of the lifted rule, whichever rule the layer names first', async () => {
		const LEFT = `left: ($, previous) => edit(previous, { ${EDIT} })`;
		for (const rules of [`${COPIES}, ${LEFT}`, `${LEFT}, ${COPIES}`]) expect((await evaluated(`rules: { ${rules} }`, '_left_optional1', '_left_optional1_other')).bodies).toEqual(["':' x:a", "':' x:a"]);
	});

	it.each([
		['first', `other: { '1/0': alias('left_optional1') }, left: { ${EDIT} }`],
		['last', `left: { ${EDIT} }, other: { '1/0': alias('left_optional1') }`]
	])("decides whether an alias shares the lifted rule, with the alias named %s", async (_order, edits) => {
		const other = (arm: string): string => `rules: { other: ($) => seq('[', choice(${arm}, $.b), ']') }, edits: { ${edits} }`;
		expect(await evaluated(other("seq(':', field('x', $.a))"), '_left_optional1', 'other')).toEqual({ bodies: ["':' x:a", "'[' _left_optional1 as left_optional1 b ']'"], refusals: [] });
		const { bodies, refusals } = await evaluated(other("seq(':', $.a)"), '_left_optional1');
		expect(bodies).toEqual(["':' x:a"]);
		expect(refusals).toEqual([expect.objectContaining({ code: 'rule-name-taken', ownerKind: 'other' })]);
	});

	it.each([
		['its own entry', `edits: { left: { ${EDIT} }, _left_optional1: { 0: field('colon') } }`, 'colon:_kw_colon x:a'],
		['its own entry, named first', `edits: { _left_optional1: { 0: field('colon') }, left: { ${EDIT} } }`, 'colon:_kw_colon x:a'],
		['a rule of the layer', `rules: { _left_optional1: ($) => seq(':', $.b) }, edits: { left: { ${EDIT} } }`, "':' x:b"]
	])('applies after %s, which the lifted rule has too', async (_case, config, body) => {
		expect(await evaluated(config, '_left_optional1')).toEqual({ bodies: [body], refusals: [] });
	});

	it('is refused after its own rule copied the lifted rule, and kept before', async () => {
		const copy = "0: () => copy('_left_optional1')";
		expect(await evaluated(`edits: { left: [{ ${EDIT} }, { ${copy} }] }`, '_left_optional1', '_left_optional1_left')).toEqual({ bodies: ["':' x:a", "':' x:a"], refusals: [] });
		const { refusals } = await evaluated(`edits: { left: [{ ${copy} }, { ${EDIT} }] }`);
		expect(refusals).toEqual([expect.objectContaining({ code: 'edit-site-conflict', ownerKind: 'left', details: expect.objectContaining({ rule: '_left_optional1', reader: 'left' }) })]);
	});

	it('is refused, or the copy is, when the holder copies a rule that copies the lifted rule', async () => {
		const left = `left: ($, previous) => seq(copy('other'), edit(previous, { ${EDIT} }))`;
		expect((await evaluated(`rules: { ${left}, ${COPIES} }`)).refusals).toEqual([
			expect.objectContaining({ code: 'edit-site-conflict', ownerKind: 'left', details: expect.objectContaining({ rule: '_left_optional1', reader: 'other' }) })
		]);
		expect((await evaluated(`rules: { ${COPIES}, ${left} }`)).refusals).toEqual([
			expect.objectContaining({ code: 'edit-site-conflict', ownerKind: 'left', details: { kind: 'left', source: 'other', needs: 'left' } })
		]);
	});

	it('is refused, or the copy is, when the lifted rule copies its holder', async () => {
		const rules = "_left_optional1: ($) => seq(':', copy('left'))";
		expect((await evaluated(`rules: { ${rules} }, edits: { left: { ${EDIT} } }`)).refusals).toEqual([
			expect.objectContaining({ code: 'edit-site-conflict', ownerKind: '_left_optional1', details: { kind: '_left_optional1', source: 'left', needs: '_left_optional1' } })
		]);
		expect((await evaluated(`rules: { _first: ($) => seq('[', $._left_optional1, ']'), ${rules} }, edits: { _first: { 1: variant('held') }, left: { ${EDIT} } }`)).refusals).toEqual([
			expect.objectContaining({ code: 'edit-site-conflict', ownerKind: 'left', details: expect.objectContaining({ rule: '_left_optional1', reader: '_left_optional1' }) })
		]);
	});

	it('is refused when what it writes makes the same rule change the lifted rule', async () => {
		const { refusals } = await evaluated("rules: { left: ($, previous) => edit(previous, { '1/0/3/0/1': () => { edit(previous, { '1/0/3/0/0': field('colon') }); return $.b; } }) }");
		expect(refusals).toEqual([expect.objectContaining({ code: 'edit-site-conflict', ownerKind: 'left', details: expect.objectContaining({ rule: '_left_optional1', editors: ['left'] }) })]);
	});

	it('is refused when what it writes changes the lifted rule from another holder', async () => {
		const held = "seq($.word, '=', $.word, optional(seq(':', $.a)))";
		const raw = await evaluateTempGrammar(
			{ ...UPSTREAM, rules: UPSTREAM.rules.replace('other: ($) => $.b', `other: ($) => seq('(', repeat(${held}), ')')`) },
			"edits: { left: { '1/0/3/0/1': () => copy('other') }, other: { '1/0/3/0/0': field('colon') } }"
		);
		expect(raw.layerDiagnostics).toEqual([expect.objectContaining({ code: 'edit-site-conflict', ownerKind: 'left', details: { rule: '_other_optional1', editors: ['other', 'left'] } })]);
	});
});
