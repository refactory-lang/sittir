import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';

type Rule = { readonly type?: string; readonly name?: string; readonly value?: unknown; readonly content?: Rule; readonly members?: readonly Rule[] };

const PART = "repeat(seq($.word, '=', $.word, optional(seq(':', $.a))))";
const UPSTREAM = {
	extras: '',
	rules: [
		'source: ($) => repeat(choice($.left, $.more, $.third))',
		`left: ($) => seq('<', ${PART}, '>')`,
		`more: ($) => seq('(', ${PART}, ')')`,
		`third: ($) => seq('[', ${PART}, ']')`,
		"a: () => 'a'",
		'word: () => /[a-z]+/'
	].join(', ')
};
const TAIL = '1/0/3/0/1';
const HEAD = '1/0/0';
const UNCHANGED = "word '=' word ':' a";

const isLift = (name: string): boolean => /^_?(left|more|third)_/.test(name);

function written(rules: Readonly<Record<string, Rule>>, rule: Rule | undefined): string {
	if (rule === undefined) return 'no rule';
	if (rule.type === 'SYMBOL') return isLift(rule.name!) ? written(rules, rules[rule.name!]) : rule.name!;
	if (rule.type === 'STRING') return `'${String(rule.value)}'`;
	if (rule.type === 'FIELD') return `${rule.name}:${written(rules, rule.content)}`;
	return rule.members === undefined ? written(rules, rule.content) : rule.members.map((member) => written(rules, member)).join(' ');
}

async function evaluated(edits: string) {
	const raw = await evaluateTempGrammar(UPSTREAM, `edits: { ${edits} }`);
	const rules = raw.rules as Readonly<Record<string, Rule>>;
	const part = (name: string): string => written(rules, rules[name]).slice(4, -4);
	return { left: part('left'), more: part('more'), third: part('third'), refusals: raw.layerDiagnostics ?? [], names: Object.keys(rules).filter(isLift), inline: raw.inline ?? [] };
}

const refused = (rule: string, ...editors: readonly string[]) => [expect.objectContaining({ code: 'edit-site-conflict', ownerKind: editors.at(-1), details: { rule, editors } })];

describe('an edit through one of the rules that share a lifted rule', () => {
	it.each([
		['the outer lifted rule', `left: { '${HEAD}': field('x') }`, "x:word '=' word ':' a"],
		['a lifted rule inside it', `left: { '${TAIL}': field('x') }`, "word '=' word ':' x:a"],
		['both', `left: { '${HEAD}': field('k'), '${TAIL}': field('x') }`, "k:word '=' word ':' x:a"]
	])('leaves the other rules as they were when it changes %s', async (_case, edits, left) => {
		expect(await evaluated(edits)).toMatchObject({ left, more: UNCHANGED, third: UNCHANGED, refusals: [] });
	});

	it('keeps a hidden lifted rule hidden and inlined in the rules that keep the unedited one', async () => {
		const { names, inline } = await evaluated(`left: { '${TAIL}': field('x') }`);
		const hidden = names.filter((name) => name.startsWith('_'));
		expect(hidden).toHaveLength(3);
		expect(inline).toEqual(expect.arrayContaining(hidden));
		expect(names.filter((name) => !name.startsWith('_'))).toHaveLength(3);
	});

	it('names the copy a hidden rule keeps as enrich names a part of that rule', async () => {
		const inner = "optional(seq($.item, repeat(seq(',', $.item))))";
		const grammar = (first: string, second: string) => ({ extras: '', rules: `source: ($) => repeat(choice($.left, $._more)), ${first}, ${second}, item: ($) => choice($.word, $.digits), word: () => /[a-z]+/, digits: () => /[0-9]+/` });
		const left = `left: ($) => seq('<', ${inner}, '>')`;
		const more = `_more: ($) => seq('(', ${inner}, ')')`;
		const partsOf = async (upstream: ReturnType<typeof grammar>, config: string) => Object.keys((await evaluateTempGrammar(upstream, config)).rules).filter((name) => name.endsWith('_optional1'));
		const own = await partsOf(grammar(more, left), '');
		expect(own).toEqual(['__more_optional1']);
		expect(await partsOf(grammar(left, more), "edits: { left: { '1/0/0': field('x') } }")).toEqual(['_left_optional1', ...own]);
	});

	it.each([
		['of the lifted rule', `_left_optional1: { 0: field('colon') }, left: { '${TAIL}': field('x') }`, "word '=' word colon:_kw_colon x:a", "word '=' word colon:_kw_colon a"],
		['of the lifted rule around it', `left_group: { '3/0/1': field('x') }, left: { '${HEAD}': field('k') }`, "k:word '=' word ':' x:a", "word '=' word ':' x:a"],
		['of both', `left_group: { 0: field('g') }, _left_optional1: { 0: field('colon') }, left: { '${TAIL}': field('x') }`, "g:word '=' word colon:_kw_colon x:a", "g:word '=' word colon:_kw_colon a"]
	])('leaves them the own edits %s', async (_case, edits, left, others) => {
		expect(await evaluated(edits)).toMatchObject({ left, more: others, third: others, refusals: [] });
	});

	it('goes on from the edits of the rule a variant was split from', async () => {
		const edits = `left: [{ '${TAIL}': field('x') }, { '1/0': variant('entry') }], left_entry: { 0: field('k') }`;
		expect(await evaluated(edits)).toMatchObject({ left: "k:word '=' word ':' x:a", more: UNCHANGED, third: UNCHANGED, refusals: [] });
	});
});

describe('edits through two rules that share a lifted rule', () => {
	it.each([
		['the same', `left: { '${TAIL}': field('x') }, more: { '${TAIL}': field('x') }`],
		['the same in another order', `left: [{ '${TAIL}': field('x') }, { '${HEAD}': field('k') }], more: [{ '${HEAD}': field('k') }, { '${TAIL}': field('x') }]`]
	])('are both kept when they are %s, and a third rule stays as it was', async (_case, edits) => {
		const { left, more, third, refusals } = await evaluated(edits);
		expect({ third, refusals }).toEqual({ third: UNCHANGED, refusals: [] });
		expect(more).toBe(left);
		expect(left).toContain('x:a');
	});

	it.each([
		['write one place differently', `left: { '${TAIL}': field('x') }, more: { '${TAIL}': field('y') }`, '_left_optional1', ['left', 'more']],
		['write one place differently, named the other way round', `more: { '${TAIL}': field('y') }, left: { '${TAIL}': field('x') }`, '_left_optional1', ['more', 'left']],
		['write two places of one lifted rule', `left: { '${HEAD}': field('k') }, more: { '1/0/2': field('v') }`, 'left_group', ['left', 'more']],
		['write a lifted rule and one inside it', `left: { '${TAIL}': field('x') }, more: { '${HEAD}': field('k') }`, 'left_group', ['left', 'more']],
		['agree in one place and only one writes the other', `left: { '${HEAD}': field('k'), '${TAIL}': field('x') }, more: { '${HEAD}': field('k') }`, '_left_optional1', ['left', 'more']]
	])('are refused when they %s', async (_case, edits, rule, editors) => {
		expect((await evaluated(edits)).refusals).toEqual(refused(rule, ...editors));
	});
});
