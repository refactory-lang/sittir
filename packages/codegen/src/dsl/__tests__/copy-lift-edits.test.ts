import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';

type Rule = { readonly type?: string; readonly name?: string; readonly value?: unknown; readonly content?: Rule; readonly members?: readonly Rule[] };
type Rules = Readonly<Record<string, Rule>>;

const LEAVES = "host: ($) => seq('[', $.a, ']'), a: () => 'a', b: () => 'b'";

const shapeOf = (rule: Rule | undefined, named: (name: string) => string = (name) => name): unknown => {
	if (rule === undefined || typeof rule !== 'object') return rule;
	if (rule.type === 'ALIAS' && rule.content?.type === 'SYMBOL' && named(rule.content.name ?? '') === rule.value) return shapeOf(rule.content, named);
	const { id: _id, annotations: _annotations, ...kept } = rule as Rule & { id?: unknown; annotations?: unknown };
	return {
		...kept,
		...(rule.type === 'SYMBOL' && rule.name !== undefined ? { name: named(rule.name) } : {}),
		...(rule.content === undefined ? {} : { content: shapeOf(rule.content, named) }),
		...(rule.members === undefined ? {} : { members: rule.members.map((member) => shapeOf(member, named)) })
	};
};

const fieldNames = (rule: Rule | undefined, out = new Set<string>()): Set<string> => {
	if (rule === undefined) return out;
	if (rule.type === 'FIELD' && rule.name !== undefined) out.add(rule.name);
	rule.members?.forEach((member) => fieldNames(member, out));
	return rule.content === undefined ? out : fieldNames(rule.content, out);
};

async function evaluatedThreeWays(src: string, edits: string) {
	const upstream = { extras: '', rules: `src: ($) => ${src}, ${LEAVES}` };
	const [none, plain, copied] = await Promise.all([
		evaluateTempGrammar(upstream, ''),
		evaluateTempGrammar(upstream, `edits: { src: ${edits} }`),
		evaluateTempGrammar(upstream, `rules: { host: reauthored('alias-shape', ($) => seq('[', edit(copy('src', { name: '_mint' }), ${edits}), ']')) }`)
	]);
	return { none: none.rules as Rules, plain: plain.rules as Rules, copied: copied.rules as Rules, sites: copied.patchSites ?? [] };
}

function expectSourceUntouched(none: Rules, copied: Rules): void {
	for (const name of Object.keys(none).filter((name) => name !== 'host')) expect(shapeOf(copied[name]), name).toEqual(shapeOf(none[name]));
}

function expectCopyShapedAsPlainEdit(plain: Rules, copied: Rules, minted: Readonly<Record<string, string>>, shown: Readonly<Record<string, string>> = {}): void {
	const named = (name: string): string => minted[name] ?? shown[name] ?? name;
	expect(shapeOf(copied._mint, named)).toEqual(shapeOf(plain.src));
	for (const [name, plainName] of Object.entries(minted)) expect(shapeOf(copied[name], named), name).toEqual(shapeOf(plain[plainName]));
}

describe('an edit inside a copy writes only the copy', () => {
	it("relabels a uniform field set in the copy's own lift", async () => {
		const { none, copied, sites } = await evaluatedThreeWays("seq('(', optional(seq(field('left', $.a), repeat(seq(',', field('left', $.a))))), ')')", "{ 1: field('bounded') }");
		expectSourceUntouched(none, copied);
		const lift = copied._mint?.members?.[1]?.content?.content?.name ?? copied._mint?.members?.[1]?.content?.name;
		expect([...fieldNames(copied[lift!])]).toEqual(['bounded']);
		expect(sites.map((site) => site.lifts)).toEqual([undefined]);
		expect(sites.map((site) => site.renames)).toEqual([['left']]);
	});

	it('hoists variants over every arm of a lifted choice without renaming the source arm', async () => {
		const { none, plain, copied, sites } = await evaluatedThreeWays("seq('(', choice(seq($.a, ',', $.b), $.b), ')')", "{ '1/0': variant('pair'), '1/1': variant('single') }");
		expectSourceUntouched(none, copied);
		expectCopyShapedAsPlainEdit(plain, copied, { host_pair: 'src_pair', host_single: 'src_single' });
		expect(sites.map((site) => site.lifts)).toEqual([undefined, undefined]);
	});

	it('hoists a variant beside an unnamed lifted arm without rewriting the source arm', async () => {
		const { none, plain, copied, sites } = await evaluatedThreeWays("seq('(', choice(seq($.a, ',', $.b), $.b), ')')", "{ '1/1': variant('single') }");
		expectSourceUntouched(none, copied);
		expectCopyShapedAsPlainEdit(plain, copied, { host_single: 'src_single' }, { _src_arm_host: 'src_arm' });
		const symbol = (name: string): Rule => ({ type: 'SYMBOL', name });
		const text = (value: string): Rule => ({ type: 'STRING', value });
		expect(shapeOf(copied._src_arm_host)).toEqual(shapeOf({ type: 'SEQ', members: [text('('), { type: 'SEQ', members: [symbol('a'), text(','), symbol('b')] }, text(')')] }));
		expect(sites.map((site) => site.lifts)).toEqual([undefined]);
	});

	it('hoists variants out of a lifted arm without blanking the source arm', async () => {
		const { none, plain, copied, sites } = await evaluatedThreeWays("choice(seq($.a, choice(seq($.a, ',', $.b), $.b)), $.b)", "{ '0/1/0': variant('pair'), '0/1/1': variant('single') }");
		expectSourceUntouched(none, copied);
		expectCopyShapedAsPlainEdit(plain, copied, { host_pair: 'src_pair', host_single: 'src_single' });
		expect(sites.map((site) => site.lifts)).toEqual([undefined, undefined]);
	});

	it('names a lifted arm by variant() without the source following the name', async () => {
		const { none, plain, copied, sites } = await evaluatedThreeWays("choice(seq($.a, ',', $.b), $.b)", "{ 0: variant('pair') }");
		expectSourceUntouched(none, copied);
		expectCopyShapedAsPlainEdit(plain, copied, { host_pair: 'src_pair' });
		expect(sites.map((site) => site.lifts)).toEqual([undefined]);
	});

	it('names a lifted arm by alias() without the source following the name', async () => {
		const { none, plain, copied, sites } = await evaluatedThreeWays("choice(seq($.a, ',', $.b), $.b)", "{ 0: alias('pair') }");
		expectSourceUntouched(none, copied);
		expectCopyShapedAsPlainEdit(plain, copied, { _pair: '_pair' });
		expect(sites.map((site) => site.lifts)).toEqual([undefined]);
	});
});

describe('a path edit through a lifted arm a variant() renamed', () => {
	it('is edit-site-missing rather than an edit of the pruned lift body', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '', rules: `src: ($) => choice(seq($.a, ',', $.b), $.b), ${LEAVES}, c: () => 'c'` },
			"edits: { src: [{ 0: variant('pair') }, { '0/2': ($) => $.c }] }"
		);
		expect(raw.layerDiagnostics).toEqual([expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '0/2' }) })]);
		expect(raw.patchSites?.find((site) => site.path === '0/2')?.lifts).toBeUndefined();
	});
});
