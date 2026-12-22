import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { withWireContext, wireRegisterMintedRule } from '../wire/wire.ts';
import { emptyChoicesAt, emptyChoicesWithin } from '../annotations.ts';
import type { RuntimeRule } from '@sittir/model/runtime-shapes';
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
	it.each([
		['over a lifted arm', "src: ($) => choice(seq($.a, ';', $.b), $.b), src2: ($) => choice(seq($.a, ':', $.b), $.c)", '0'],
		['over a member that is no lift', "src: ($) => seq('[', choice(seq(';', $.a), $.b), ']'), src2: ($) => seq('[', choice(seq(':', $.a), $.c), ']')", '1/0']
	])('refuse the second of two different bodies %s, and the authored body stays', async (_case, rules, path) => {
		const { rules: out, codes } = await evaluatedWith(rules, `rules: { _shared: ($) => seq('~', $.a) }, edits: { src: { '${path}': alias('shared') }, src2: { '${path}': alias('shared') } }`);
		expect(codes('edit-site-conflict')).toEqual([expect.objectContaining({ ownerKind: 'src2', details: expect.objectContaining({ rule: '_shared' }) })]);
		expect(leavesOf(out._shared)).toEqual(['~', 'a']);
	});

	it('share it for equal bodies, and the authored body stays', async () => {
		const { rules, codes } = await evaluatedWith(
			"src: ($) => seq('[', choice(seq(';', $.a), $.b), ']'), src2: ($) => seq('[', choice(seq(';', $.a), $.c), ']')",
			"rules: { _shared: ($) => seq('~', $.a) }, edits: { src: { '1/0': alias('shared') }, src2: { '1/0': alias('shared') } }"
		);
		expect(codes('edit-site-conflict')).toEqual([]);
		expect(leavesOf(rules._shared)).toEqual(['~', 'a']);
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
});
