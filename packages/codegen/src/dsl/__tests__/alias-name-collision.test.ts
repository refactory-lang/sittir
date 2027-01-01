import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { withWireContext, wireDepositTextToken, wireRegisterMintedRule } from '../wire/wire.ts';
import { emptyChoicesAt, emptyChoicesWithin } from '../annotations.ts';
import type { RuntimeRule } from '@semmetree/model/runtime-shapes';
import { emptyChoiceRecords } from '../../compiler/diagnostics/empty-choice.ts';

type Rule = { readonly type?: string; readonly name?: string; readonly value?: string; readonly content?: Rule; readonly members?: readonly Rule[] };

const LEAVES = "a: () => 'a', b: () => 'b', c: () => 'c'";

const leavesOf = (rule: Rule | undefined): string[] =>
	rule === undefined ? [] : rule.type === 'SYMBOL' || rule.type === 'STRING' ? [rule.name ?? rule.value ?? ''] : [...(rule.members ?? []).flatMap(leavesOf), ...leavesOf(rule.content)];

async function aliasedTwice(src: string, src2: string, path: string) {
	const raw = await evaluateTempGrammar({ extras: '', rules: `src: ($) => ${src}, src2: ($) => ${src2}, ${LEAVES}` }, `edits: { src: { '${path}': alias('shared') }, src2: { '${path}': alias('shared') } }`);
	return { rules: raw.rules as Readonly<Record<string, Rule>>, diagnostics: raw.layerDiagnostics ?? [] };
}

describe("two alias() entries that mint one rule '_<name>'", () => {
	it('share it when the bodies are equal', async () => {
		const { rules, diagnostics } = await aliasedTwice("choice(seq($.a, ',', $.b), $.b)", "choice(seq($.a, ',', $.b), $.c)", '0');
		expect(diagnostics).toEqual([]);
		expect(leavesOf(rules._shared)).toEqual(['a', ',', 'b']);
	});

	it.each([
		['nested first', "seq('[', choice(seq(seq('(', ':'), $.a), $.b), ']')", "seq('[', choice(seq('(', ':', $.a), $.c), ']')"],
		['flat first', "seq('[', choice(seq('(', ':', $.a), $.b), ']')", "seq('[', choice(seq(seq('(', ':'), $.a), $.c), ']')"]
	])('share it when the bodies differ only by a bare nested sequence (%s)', async (_order, src, src2) => {
		const { rules, diagnostics } = await aliasedTwice(src, src2, '1/0');
		expect(diagnostics).toEqual([]);
		expect(leavesOf(rules._shared)).toEqual(['(', ':', 'a']);
	});

	it('refuse the second over a lifted arm with a different body, naming both sites', async () => {
		const { rules, diagnostics } = await aliasedTwice("choice(seq($.a, ',', $.b), $.b)", "choice(seq($.a, ',', $.c), $.c)", '0');
		expect(diagnostics).toEqual([
			expect.objectContaining({ code: 'edit-site-conflict', ownerKind: 'src2', details: expect.objectContaining({ rule: '_shared', sites: [{ kind: 'src', path: '0' }, { kind: 'src2', path: '0' }] }) })
		]);
		expect(leavesOf(rules._shared)).toEqual(['a', ',', 'b']);
	});

	it('refuse the second over a member that is no lift with a different body, naming both sites', async () => {
		const { rules, diagnostics } = await aliasedTwice("seq('[', choice(seq(',', $.a), $.b), ']')", "seq('[', choice(seq(';', $.a), $.c), ']')", '1/0');
		expect(diagnostics).toEqual([
			expect.objectContaining({ code: 'edit-site-conflict', ownerKind: 'src2', details: expect.objectContaining({ rule: '_shared', sites: [{ kind: 'src', path: '1/0' }, { kind: 'src2', path: '1/0' }] }) })
		]);
		expect(leavesOf(rules._shared)).toEqual([',', 'a']);
	});
});

async function aliasedInTwoLayers(src: string, src2: string, path: string) {
	const raw = await evaluateTempGrammar(
		{ extras: '', rules: `src: ($) => ${src}, src2: ($) => ${src2}, ${LEAVES}` },
		`edits: { src: { '${path}': alias('shared') } }`,
		{ bindings: `edits: { src2: { '${path}': alias('shared') } }` }
	);
	return { rules: raw.rules as Readonly<Record<string, Rule>>, diagnostics: raw.layerDiagnostics ?? [] };
}

describe("an alias() in a layer above the first whose rule '_<name>' the base already has", () => {
	it.each([
		['a different body over a lifted arm', "choice(seq($.a, ',', $.b), $.b)", "choice(seq($.a, ',', $.c), $.c)", '0', ['a', ',', 'b'], false],
		['an equal body over a lifted arm', "choice(seq($.a, ',', $.b), $.b)", "choice(seq($.a, ',', $.b), $.c)", '0', ['a', ',', 'b'], true],
		['a different body over a member that is no lift', "seq('[', choice(seq(',', $.a), $.b), ']')", "seq('[', choice(seq(';', $.a), $.c), ']')", '1/0', [',', 'a'], false]
	])('is alias-target-invalid for %s, and the base keeps its rule', async (_case, src, src2, path, kept, liftShared) => {
		const { rules, diagnostics } = await aliasedInTwoLayers(src, src2, path);
		expect(diagnostics.filter((diagnostic) => diagnostic.code === 'alias-target-invalid')).toEqual([
			expect.objectContaining({ ownerKind: 'src2', details: expect.objectContaining({ path, rule: '_shared', to: 'shared' }) })
		]);
		expect(leavesOf(rules._shared)).toEqual(kept);
		expect(JSON.stringify(rules.src)).toContain('"_shared"');
		expect(JSON.stringify(rules.src2).includes('"_shared"')).toBe(liftShared);
	});
});

async function evaluatedWith(rules: string, config: string, bindings?: string) {
	const raw = await evaluateTempGrammar({ extras: '', rules: `${rules}, ${LEAVES}` }, config, bindings === undefined ? {} : { bindings });
	const codes = (code: string) => (raw.layerDiagnostics ?? []).filter((diagnostic) => diagnostic.code === code);
	return { raw, rules: raw.rules as Readonly<Record<string, Rule>>, codes };
}

describe('an alias() mint that meets a rule it did not mint', () => {
	const TWO = "src: ($) => choice(seq($.a, ',', $.b), $.b), src2: ($) => choice(seq($.a, ',', $.c), $.c)";

	it('is alias-target-invalid above the first layer even where the layer authors the inherited rule', async () => {
		const { rules, codes } = await evaluatedWith(TWO, "edits: { src: { 0: alias('shared') } }", "rules: { _shared: ($, previous) => previous }, edits: { src2: { 0: alias('shared') } }");
		expect(codes('alias-target-invalid')).toEqual([expect.objectContaining({ ownerKind: 'src2', details: expect.objectContaining({ rule: '_shared', to: 'shared' }) })]);
		expect(leavesOf(rules._shared)).toEqual(['a', ',', 'b']);
		expect(JSON.stringify(rules.src2)).not.toContain('"_shared"');
	});

	const SEEDED = "src: ($) => seq('[', choice(seq(';', $.a), $.b), ']'), _seed: ($) => seq($.a, '+', $.b), host: ($) => seq('[', $.a, ']')";
	const COPY = "host: ($) => seq('[', copy('_seed', { name: '_shared' }), ']')";
	const ALIAS = "src: ($, previous) => edit(previous, { '1/0': alias('shared') })";

	it.each([
		['the copy first', `rules: { ${COPY}, ${ALIAS} }`, 'src', ['a', '+', 'b']],
		['the alias first', `rules: { ${ALIAS}, ${COPY} }`, 'host', [';', 'a']]
	])('is rule-name-taken against a copy of that name, whichever comes second, with %s', async (_order, config, refusedOwner, kept) => {
		const { rules, codes } = await evaluatedWith(SEEDED, config);
		expect(codes('rule-name-taken')).toEqual([expect.objectContaining({ ownerKind: refusedOwner })]);
		expect(leavesOf(rules._shared)).toEqual(kept);
	});
});

describe('alias() mints of a name the layer authors in rules:', () => {
	const ARMS = "src: ($) => seq('[', choice(seq(';', $.a), $.b), ']'), src2: ($) => seq('[', choice(seq(';', $.a), $.c), ']')";
	const AUTHORED = "_shared: ($) => seq('~', $.a), use: ($) => seq('u', $._shared)";
	const SRC = "src: ($, previous) => edit(previous, { '1/0': alias('shared') })";
	const taken = (ownerKind: string, path = '1/0') => expect.objectContaining({ ownerKind, details: expect.objectContaining({ rule: '_shared', to: 'shared', path }) });

	it.each([
		['over a lifted arm', "src: ($) => choice(seq($.a, ';', $.b), $.b), src2: ($) => choice(seq($.a, ':', $.b), $.c)", '0'],
		['over a member that is no lift', "src: ($) => seq('[', choice(seq(';', $.a), $.b), ']'), src2: ($) => seq('[', choice(seq(':', $.a), $.c), ']')", '1/0']
	])('are each refused %s where the authored body is another one, which stays', async (_case, rules, path) => {
		const { rules: out, codes } = await evaluatedWith(rules, `rules: { ${AUTHORED} }, edits: { src: { '${path}': alias('shared') }, src2: { '${path}': alias('shared') } }`);
		expect(codes('rule-name-taken')).toEqual([taken('src', path), taken('src2', path)]);
		expect(codes('edit-site-conflict')).toEqual([]);
		expect(leavesOf(out._shared)).toEqual(['~', 'a']);
		expect(JSON.stringify([out.src, out.src2])).not.toContain('"_shared"');
	});

	it.each([
		['the authored rule first', `rules: { ${AUTHORED}, ${SRC} }`],
		['the alias first', `rules: { ${SRC}, ${AUTHORED} }`]
	])('are refused whichever the layer writes first, with %s', async (_order, config) => {
		const { rules, codes } = await evaluatedWith(ARMS, config);
		expect(codes('rule-name-taken')).toEqual([taken('src')]);
		expect(leavesOf(rules._shared)).toEqual(['~', 'a']);
	});

	it.each([
		['equal', "seq(';', $.a)"],
		['equal but for a bare nested sequence', "seq(seq(';'), $.a)"]
	])('share the authored rule where its body is %s', async (_case, body) => {
		const { rules, codes } = await evaluatedWith(ARMS, `rules: { _shared: ($) => ${body} }, edits: { src: { '1/0': alias('shared') }, src2: { '1/0': alias('shared') } }`);
		expect(codes('rule-name-taken')).toEqual([]);
		expect(codes('edit-site-conflict')).toEqual([]);
		expect(leavesOf(rules._shared)).toEqual([';', 'a']);
		for (const rule of [rules.src, rules.src2]) expect(JSON.stringify(rule)).toContain('"_shared"');
	});

	it.each([
		['another body', "seq($.a, '+', $.b)", ['a', '+', 'b']],
		['an equal body', "seq(';', $.a)", [';', 'a']]
	])('are refused where the authored rule is a copy under its own name, with %s', async (_case, seed, kept) => {
		const { rules, codes } = await evaluatedWith(
			`${ARMS}, _seed: ($) => ${seed}`,
			"rules: { _shared: ($) => copy('_seed', { name: '_shared' }), use: ($) => seq('u', $._shared), src: ($, previous) => edit(previous, { '1/0': alias('shared') }) }"
		);
		expect(codes('rule-name-taken')).toEqual([taken('src')]);
		expect(leavesOf(rules._shared)).toEqual(kept);
	});

	it('report nothing for the authored rule they evaluated early, which reports for itself when it runs', async () => {
		const ORIGIN = "_origin: ($) => edit(seq('[', choice(seq(';', $.a), $.b), ']'), { '1/0': alias('shared') })";
		const { raw, codes } = await evaluatedWith('src: ($) => $.a', `rules: { src: ($) => $._origin, ${ORIGIN}, _shared: () => seq('s', copy('_origin', { name: '_other' })) }`);
		expect(codes('rule-name-taken')).toEqual([taken('_origin')]);
		expect(codes('edit-site-missing')).toEqual([]);
		expect(Object.keys(raw.rules)).toContain('_origin');
	});

	it('leave one report of an entry the authored rule itself has refused', async () => {
		const { codes } = await evaluatedWith(ARMS, `rules: { ${SRC}, _shared: ($) => edit(seq('~', $.a), { 7: field('x') }), use: ($) => seq('u', $._shared) }`);
		expect(codes('rule-name-taken')).toEqual([taken('src')]);
		expect(codes('edit-site-missing')).toEqual([expect.objectContaining({ ownerKind: '_shared' })]);
	});

	const INHERITED = `${ARMS}, use: ($) => seq('u', $._shared), _shared: ($) => seq(';', $.a)`;

	it.each([
		['the edit first', "_shared: { 0: '~' }, src: { '1/0': alias('shared') }"],
		['the alias first', "src: { '1/0': alias('shared') }, _shared: { 0: '~' }"]
	])('are compared with an inherited rule as the layer edits it, with %s', async (_order, edits) => {
		const { rules, codes } = await evaluatedWith(INHERITED, `edits: { ${edits} }`);
		expect(codes('rule-name-taken')).toEqual([taken('src')]);
		expect(leavesOf(rules._shared)).toEqual(['~', 'a']);
		expect(leavesOf(rules.src)).toEqual(['[', ';', 'a', 'b', ']']);
	});

	it('share an inherited rule that the layer edits into an equal body', async () => {
		const { rules, codes } = await evaluatedWith(INHERITED.replace("_shared: ($) => seq(';', $.a)", "_shared: ($) => seq('~', $.a)"), "edits: { _shared: { 0: ';' }, src: { '1/0': alias('shared') } }");
		expect(codes('rule-name-taken')).toEqual([]);
		expect(leavesOf(rules._shared)).toEqual([';', 'a']);
		expect(JSON.stringify(rules.src)).toContain('"_shared"');
	});

	it('are refused inside the authored rule itself, whose body is not known yet', async () => {
		const { rules, codes } = await evaluatedWith(ARMS, "rules: { _shared: ($) => edit(seq('<', choice(seq(';', $.a), $.b), '>'), { '1/0': alias('shared') }), src: ($) => seq('[', $._shared, ']') }");
		expect(codes('rule-name-taken')).toEqual([taken('_shared')]);
		expect(leavesOf(rules._shared)).toEqual(['<', ';', 'a', 'b', '>']);
	});
});

describe('a variant() mint that meets a rule it did not mint', () => {
	const SEEDED = "src: ($) => choice(seq(';', $.a), $.b), _seed: ($) => seq($.a, '+', $.b), host: ($) => seq('[', $.a, ']')";
	const COPY = "host: ($) => seq('[', copy('_seed', { name: 'src_v' }), ']')";
	const VARIANT = "src: ($, previous) => edit(previous, { 0: variant('v') })";

	it.each([
		['the copy first', `rules: { ${COPY}, ${VARIANT} }`, 'src', ['a', '+', 'b']],
		['the variant first', `rules: { ${VARIANT}, ${COPY} }`, 'host', [';', 'a']]
	])('is rule-name-taken against a copy of that name, whichever comes second, with %s', async (_order, config, refusedOwner, kept) => {
		const { rules, codes } = await evaluatedWith(SEEDED, config);
		expect(codes('rule-name-taken')).toEqual([expect.objectContaining({ ownerKind: refusedOwner })]);
		expect(leavesOf(rules.src_v)).toEqual(kept);
	});

	it.each([
		['is rule-name-taken where the body differs', "seq('~', $.a)", 1, ['~', 'a'], false],
		['shares the rule where the body is equal', "seq(';', field('a', $.a))", 0, [';', 'a'], true]
	])('%s from the one the layer authors under that name', async (_case, body, refusals, kept, shared) => {
		const { rules, codes } = await evaluatedWith("src: ($) => choice(seq(';', $.a), $.b), host: ($) => $.src", `rules: { src_v: ($) => ${body} }, edits: { src: { 0: variant('v') } }`);
		expect(codes('rule-name-taken')).toEqual(refusals === 0 ? [] : [expect.objectContaining({ ownerKind: 'src', details: expect.objectContaining({ rule: 'src_v', path: '0' }) })]);
		expect(leavesOf(rules.src_v)).toEqual(kept);
		expect(leavesOf(rules.src).includes('src_v')).toBe(shared);
	});

	it('refuses a whole sibling hoist as a diagnostic, and rolls back the variants it had minted', async () => {
		const { rules, codes } = await evaluatedWith(
			"src: ($) => seq('[', choice(seq(';', $.a), seq(':', $.b)), ']'), _seed: ($) => seq($.a, '+', $.b), host: ($) => seq('[', $.a, ']')",
			"rules: { host: ($) => seq('[', copy('_seed', { name: 'src_w' }), ']'), src: ($, previous) => edit(previous, { '1/0': variant('v'), '1/1': variant('w') }) }"
		);
		expect(codes('rule-name-taken')).toEqual([expect.objectContaining({ ownerKind: 'src', details: expect.objectContaining({ rule: 'src_w' }) })]);
		expect(rules.src_v).toBeUndefined();
		expect(leavesOf(rules.src_w)).toEqual(['a', '+', 'b']);
		expect(leavesOf(rules.src)).toEqual(['[', ';', 'a', ':', 'b', ']']);
	});
});

describe('variant() hoists within the arms of a choice', () => {
	const ARMS = "src: ($) => choice(seq('[', choice(seq(';', $.a), seq(':', $.b)), ']'), seq('(', choice(seq(';', $.b), seq(':', $.c)), ')'))";
	const ENTRIES = "{ '0/1/0': variant('v'), '0/1/1': variant('w'), '1/1/0': variant('x'), '1/1/1': variant('y') }";

	it('refuse only the arm whose hoist meets the refusal, and hoist the others', async () => {
		const { rules, codes } = await evaluatedWith(
			`${ARMS}, _seed: ($) => seq($.a, '+', $.b), host: ($) => seq('[', $.a, ']')`,
			`rules: { host: ($) => seq('[', copy('_seed', { name: 'src_w' }), ']'), src: ($, previous) => edit(previous, ${ENTRIES}) }`
		);
		expect(codes('rule-name-taken')).toEqual([expect.objectContaining({ ownerKind: 'src', details: expect.objectContaining({ rule: 'src_w', path: '0/1/0, 0/1/1' }) })]);
		expect(rules.src_v).toBeUndefined();
		expect(leavesOf(rules.src_x)).toEqual(['(', ';', 'b', ')']);
		expect(leavesOf(rules.src_y)).toEqual(['(', ':', 'c', ')']);
	});

	it('apply an entry left over in a later arm to that arm, though an earlier arm hoisted into several', async () => {
		const { rules, codes } = await evaluatedWith(
			"src: ($) => choice(seq('[', choice(seq(';', $.a), seq(':', $.b)), ']'), seq('(', choice(seq(';', $.b), $.a), ')'), seq('{', choice(seq(';', $.c), $.b), '}')), source: ($) => repeat($.src)",
			"edits: { src: { '0/1/0': variant('v'), '0/1/1': variant('w'), '2/1/0': variant('z', { default: true }) } }"
		);
		expect(codes('edit-site-missing')).toEqual([]);
		expect(leavesOf(rules.src_z)).toEqual([';', 'c']);
		expect(Object.values(rules).filter((rule) => JSON.stringify(rule).includes('"name":"src_z"')).map(leavesOf)).toEqual([['{', 'src_z', 'b', '}']]);
	});

	it('name the authored path of each site in a conflict', async () => {
		const { codes } = await evaluatedWith(
			"_s1: ($) => choice(seq('[', choice(seq(';', $.a), seq(':', $.b)), ']'), $.c), _s2: ($) => choice(seq('[', choice(seq(';', $.a), seq(':', $.c)), ']'), $.b), host: ($) => seq($.a, $.b)",
			"rules: { host: ($) => seq(edit(copy('_s1', { name: '_one' }), { '0/1/0': variant('v'), '0/1/1': variant('w') }), edit(copy('_s2', { name: '_two' }), { '0/1/0': variant('v'), '0/1/1': variant('w') })) }"
		);
		expect(codes('edit-site-conflict')).toEqual([
			expect.objectContaining({ details: expect.objectContaining({ rule: 'host_w', sites: [{ kind: 'host', path: '0/1/1' }, { kind: 'host', path: '0/1/1' }] }) })
		]);
	});
});

describe('alias() entries of one name over the same arm of two copies', () => {
	it.each([
		['refuse the second when that copy edited the arm', "edit(copy('src', { name: '_two' }), { '0/2': field('right') })", 1],
		['share one rule when neither copy edited it', "copy('src', { name: '_two' })", 0]
	])('%s, and leave the source its own arm', async (_case, second, conflicts) => {
		const { rules, codes } = await evaluatedWith(
			"src: ($) => choice(seq($.a, ',', $.b), $.b), host: ($) => seq($.a, $.c)",
			`rules: { host: ($) => seq(edit(copy('src', { name: '_one' }), { 0: alias('shared') }), edit(${second}, { 0: alias('shared') })) }`
		);
		expect(codes('edit-site-missing')).toEqual([]);
		expect(codes('edit-site-conflict')).toEqual(Array(conflicts).fill(expect.objectContaining({ ownerKind: 'host', details: expect.objectContaining({ rule: '_shared' }) })));
		expect(leavesOf(rules._shared)).toEqual(['a', ',', 'b']);
		expect(JSON.stringify(rules._shared)).not.toContain('"right"');
		expect(JSON.stringify(rules._one)).toContain('"_shared"');
		expect(JSON.stringify(rules._two).includes('"_shared"')).toBe(conflicts === 0);
		expect(JSON.stringify(rules.src)).not.toContain('"_shared"');
	});
});

describe('a mint of a name the base already has', () => {
	it("is rule-name-taken for a hoisted variant with a different body, and the arm does not take the base rule's", async () => {
		const { rules, codes } = await evaluatedWith(
			"src: ($) => seq('[', choice(seq(';', $.a), seq(':', $.b)), ']'), src_w: ($) => seq('~', $.b)",
			"edits: { src: { '1/0': variant('v'), '1/1': variant('w') } }"
		);
		expect(codes('rule-name-taken')).toEqual([expect.objectContaining({ ownerKind: 'src', details: expect.objectContaining({ rule: 'src_w' }) })]);
		expect(rules.src_v).toBeUndefined();
		expect(leavesOf(rules.src)).toEqual(['[', ';', 'a', ':', 'b', ']']);
		expect(leavesOf(rules.src_w)).toEqual(['~', 'b']);
	});

	it.each([
		['a different body', "seq('~', $.a)", 1, ['~', 'a']],
		['an equal body', "seq(';', $.a)", 0, [';', 'a']]
	])('is refused for an alias in the first layer only with a different body (%s)', async (_case, held, refusals, leaves) => {
		const { rules, codes } = await evaluatedWith(`src: ($) => seq('[', choice(seq(';', $.a), $.b), ']'), _shared: ($) => ${held}, host: ($) => $._shared`, "edits: { src: { '1/0': alias('shared') } }");
		expect(codes('rule-name-taken')).toHaveLength(refusals);
		expect(leavesOf(rules._shared)).toEqual(leaves);
		expect(JSON.stringify(rules.src).includes('"_shared"')).toBe(refusals === 0);
	});
});

describe('two alias() mints of equal bodies that each hold an empty choice', () => {
	it("report it once, where the shared rule holds it, not at the shared rule's root", async () => {
		const { raw } = await evaluatedWith(
			"src: ($) => seq('[', choice(seq('(', repeat(choice()), $.a), $.b), ']'), src2: ($) => seq('[', choice(seq('(', repeat(choice()), $.a), $.c), ']')",
			"edits: { src: { '1/0': alias('shared') }, src2: { '1/0': alias('shared') } }"
		);
		const paths = emptyChoiceRecords(raw)
			.filter((record) => record.ownerKind === '_shared')
			.map((record) => (record.details as { path: string }).path);
		expect(paths).toHaveLength(1);
		expect(paths[0]).not.toBe('');
	});
});

describe('two alias() mints whose bodies differ only by an empty choice', () => {
	const EMPTY = "src: ($) => seq('[', choice(seq('(', $.a), $.b), ']'), src2: ($) => seq('[', choice(seq('(', choice(), $.a), $.c), ']')";

	it.each([
		['the plain body first', "edits: { src: { '1/0': alias('shared') }, src2: { '1/0': alias('shared') } }", 'src2', 0],
		['the empty choice first', "edits: { src2: { '1/0': alias('shared') }, src: { '1/0': alias('shared') } }", 'src', 1]
	])('refuse the second, since tree-sitter reads choice() as matching nothing, with %s', async (_order, config, refusedOwner, emptyChoicesUnderShared) => {
		const { raw, codes } = await evaluatedWith(EMPTY, config);
		expect(codes('edit-site-conflict')).toEqual([expect.objectContaining({ ownerKind: refusedOwner })]);
		expect(emptyChoiceRecords(raw).filter((record) => record.ownerKind === '_shared')).toHaveLength(emptyChoicesUnderShared);
	});
});

describe('an equal mint of a name already minted', () => {
	const body = (records: readonly string[]): RuntimeRule =>
		({ type: 'SEQ', members: [{ type: 'STRING', value: '(' }, { type: 'SYMBOL', name: 'a' }], ...(records.length === 0 ? {} : { annotations: { emptyChoices: records } }) }) as unknown as RuntimeRule;

	it.each([
		['the first carries them', ['#0'], [], ['#0']],
		['the second carries them', [], ['#1'], ['#1']],
		['both carry them', ['#0'], ['#0', '#1'], ['#0', '#1']]
	])("keeps the shared rule's empty-choice records when %s", (_case, first, second, kept) => {
		const { ctx } = withWireContext('owner', () => {
			wireRegisterMintedRule('_shared', 'shared', body(first));
			wireRegisterMintedRule('_shared', 'shared', body(second));
		});
		expect(emptyChoicesAt(ctx.deposits.get('_shared'))).toEqual(kept);
	});

	const leaf = (records: readonly string[]): RuntimeRule =>
		({ type: 'SYMBOL', name: 'a', ...(records.length === 0 ? {} : { annotations: { emptyChoices: records } }) }) as unknown as RuntimeRule;
	const open = { type: 'STRING', value: '(' };

	it("puts the second body's records on the node that matches theirs, through bare nesting", () => {
		const { ctx } = withWireContext('owner', () => {
			wireRegisterMintedRule('_shared', 'shared', { type: 'SEQ', members: [open, leaf(['#0'])] } as unknown as RuntimeRule);
			wireRegisterMintedRule('_shared', 'shared', { type: 'SEQ', members: [{ type: 'SEQ', members: [open] }, leaf(['#1'])] } as unknown as RuntimeRule);
		});
		const kept = ctx.deposits.get('_shared') as unknown as { members: readonly RuntimeRule[] };
		expect(emptyChoicesAt(kept as unknown as RuntimeRule)).toEqual([]);
		expect(emptyChoicesAt(kept.members[1])).toEqual(['#0', '#1']);
	});

	it('adds nothing for an empty choice the kept rule holds at the same position', () => {
		const withEmpty = (): RuntimeRule => ({ type: 'SEQ', members: [open, { type: 'REPEAT', content: { type: 'CHOICE', members: [] } }] }) as unknown as RuntimeRule;
		const { ctx } = withWireContext('owner', () => {
			wireRegisterMintedRule('_shared', 'shared', withEmpty());
			wireRegisterMintedRule('_shared', 'shared', withEmpty());
		});
		const kept = ctx.deposits.get('_shared');
		expect(emptyChoicesAt(kept)).toEqual([]);
		expect(emptyChoicesWithin(kept)).toHaveLength(1);
	});

	const blank = { type: 'BLANK' };
	it.each([
		['a blank arm more', [leaf([]), blank], [blank, blank, leaf(['#1'])]],
		['the blank arm moved', [leaf([]), blank], [blank, leaf(['#1'])]]
	])("puts a record on the choice, not on a blank, where an optional's arms are spelled differently (%s)", (_case, first, second) => {
		const { ctx } = withWireContext('owner', () => {
			wireRegisterMintedRule('_shared', 'shared', { type: 'SEQ', members: [open, { type: 'CHOICE', members: first }] } as unknown as RuntimeRule);
			wireRegisterMintedRule('_shared', 'shared', { type: 'SEQ', members: [open, { type: 'CHOICE', members: second }] } as unknown as RuntimeRule);
		});
		const kept = ctx.deposits.get('_shared') as unknown as { members: readonly { members: readonly RuntimeRule[] }[] };
		expect(emptyChoicesAt(kept.members[1] as unknown as RuntimeRule)).toEqual(['#1']);
		expect(kept.members[1]!.members.flatMap((arm) => emptyChoicesAt(arm))).toEqual([]);
	});

	it('keeps every record that lands on one node', () => {
		const { ctx } = withWireContext('owner', () => {
			wireRegisterMintedRule('_shared', 'shared', { type: 'SEQ', members: [open, { type: 'CHOICE', members: [] }] } as unknown as RuntimeRule);
			wireRegisterMintedRule('_shared', 'shared', {
				type: 'SEQ',
				annotations: { emptyChoices: ['#1'] },
				members: [open, { type: 'SEQ', annotations: { emptyChoices: ['#2'] }, members: [{ type: 'CHOICE', members: [] }] }]
			} as unknown as RuntimeRule);
		});
		expect(emptyChoicesAt(ctx.deposits.get('_shared'))).toEqual(['#1', '#2']);
	});

	it('keeps a record whose position the kept deposit no longer has, on its nearest matching ancestor', () => {
		const { ctx } = withWireContext('owner', () => {
			wireRegisterMintedRule('_shared', 'shared', { type: 'SEQ', members: [open, leaf([])] } as unknown as RuntimeRule);
			wireDepositTextToken('_shared', () => open as unknown as RuntimeRule);
			wireRegisterMintedRule('_shared', 'shared', { type: 'SEQ', members: [open, leaf(['#1'])] } as unknown as RuntimeRule);
		});
		expect(emptyChoicesWithin(ctx.deposits.get('_shared'))).toEqual(['#1']);
	});
});
