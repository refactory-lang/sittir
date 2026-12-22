import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { wire } from '../wire/wire.ts';
import { field } from '../primitives/field.ts';
import { evaluateWired, installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';
import { baseOf } from '../../__tests__/helpers/empty-base.ts';

const RULES = "src: ($) => seq('(', $.word, ')'), owner: ($) => seq('a', $.word), other: ($) => seq('b', $.word)";

type Rules = Record<string, unknown>;

const run = (bindings: string, rules = RULES) => evaluateTempGrammar({ extras: '', rules }, '', { bindings });

// The rule name a `field('k', ...)` site in `rule` references.
const siteName = (rules: Rules, rule: string): string => {
	const seq = rules[rule] as { members: { type: string; name: string; content: { name: string } }[] };
	const field = seq.members.find((m) => m.type === 'FIELD' && m.name === 'k');
	return field!.content.name;
};

describe('a field text mints a hidden keyword rule; the rule name follows how many texts the field minted', () => {
	it('a: one text under a field takes the bare name, shared by every site', async () => {
		const raw = await run("rules: { k1: ($) => seq(field('k', 'get'), $.word), k2: ($) => seq(field('k', 'get'), $.word) }");
		const rules = raw.rules as Rules;
		expect(siteName(rules, 'k1')).toBe('_kw_k');
		expect(siteName(rules, 'k2')).toBe('_kw_k');
		expect(rules._kw_k).toMatchObject({ type: 'STRING', value: 'get' });
	}, 60_000);

	it('b: two texts under a field spell both names, with no bare rule, independent of key order', async () => {
		const forward = (await run("rules: { k1: ($) => seq(field('k', 'get'), $.word), k2: ($) => seq(field('k', 'set'), $.word) }")).rules as Rules;
		const reversed = (await run("rules: { k2: ($) => seq(field('k', 'set'), $.word), k1: ($) => seq(field('k', 'get'), $.word) }")).rules as Rules;
		for (const rules of [forward, reversed]) {
			expect(rules).not.toHaveProperty('_kw_k');
			expect(siteName(rules, 'k1')).toBe('_kw_k_get');
			expect(siteName(rules, 'k2')).toBe('_kw_k_set');
			expect(rules._kw_k_get).toMatchObject({ type: 'STRING', value: 'get' });
			expect(rules._kw_k_set).toMatchObject({ type: 'STRING', value: 'set' });
		}
	}, 60_000);

	it('c: punctuation is spelled out in the name when the field minted more than one text', async () => {
		const raw = await run("rules: { k1: ($) => seq(field('k', '*'), $.word), k2: ($) => seq(field('k', 'get'), $.word) }");
		const rules = raw.rules as Rules;
		expect(siteName(rules, 'k1')).toBe('_kw_k_star');
		expect(siteName(rules, 'k2')).toBe('_kw_k_get');
		expect(rules._kw_k_star).toMatchObject({ type: 'STRING', value: '*' });
	}, 60_000);

	it('e: a layer text does not take a base keyword rule that already holds a body; it spells its own name', async () => {
		const raw = await run("rules: { k1: ($) => seq(field('k', 'y'), $.word) }", "src: ($) => seq('(', $.word, ')'), owner: ($) => seq($._kw_k, $.word), _kw_k: ($) => 'x'");
		const rules = raw.rules as Rules;
		expect(siteName(rules, 'k1')).toBe('_kw_k_y');
		expect(rules._kw_k).toMatchObject({ type: 'STRING', value: 'x' });
	}, 60_000);

	it('e: a blank base keyword rule is free, so one layer text takes the bare name', async () => {
		const raw = await run("rules: { k1: ($) => seq(field('k', 'get'), $.word) }", `${RULES}, _kw_k: ($) => blank()`);
		const rules = raw.rules as Rules;
		expect(siteName(rules, 'k1')).toBe('_kw_k');
		expect(rules._kw_k).toMatchObject({ type: 'STRING', value: 'get' });
	}, 60_000);

	it('f: two texts whose spellings collide are rule-name-taken, and the first text keeps the rule', async () => {
		const raw = await run("rules: { k1: ($) => seq(field('k', '-x'), $.word), k2: ($) => seq(field('k', 'dashx'), $.word) }");
		expect(taken(raw)).toEqual([expect.objectContaining({ ownerKind: 'k2', details: expect.objectContaining({ rule: '_kw_k_dashx', field: 'k', text: 'dashx' }) })]);
	}, 60_000);
});

const taken = (raw: Awaited<ReturnType<typeof run>>) => (raw.layerDiagnostics ?? []).filter((diagnostic) => diagnostic.code === 'rule-name-taken');

describe('a field text whose keyword rule the grammar already names', () => {
	const BASE = "k1: ($) => seq('get', $.word), use: ($) => seq('u', $.word)";
	const ENTRY = "edits: { k1: { 0: field('k') } }";
	const INLINE = "k1: ($) => seq(field('k', 'get'), $.word)";
	const USE = 'use: ($) => seq($._kw_k_get, $.word)';
	const own = (rules: string, edits = '') => evaluateTempGrammar({ extras: '', rules: BASE }, `rules: { ${rules}, ${USE} }${edits === '' ? '' : `, ${edits}`}`);
	const refusal = (details: Record<string, unknown> = {}) => expect.objectContaining({ ownerKind: 'k1', details: expect.objectContaining({ rule: '_kw_k_get', field: 'k', text: 'get', ...details }) });

	it.each([
		['an entry', () => own("_kw_k_get: ($) => 'other'", ENTRY), { path: '0' }],
		['an inline field, the authored rule first', () => own(`_kw_k_get: ($) => 'other', ${INLINE}`), {}],
		['an inline field, the authored rule last', () => own(`${INLINE}, _kw_k_get: ($) => 'other'`), {}]
	])('is rule-name-taken from %s where the layer authors another body, which stays', async (_case, evaluated, details) => {
		const raw = await evaluated();
		const rules = raw.rules as Rules;
		expect(taken(raw)).toEqual([refusal(details)]);
		expect(rules._kw_k_get).toMatchObject({ type: 'STRING', value: 'other' });
		expect(JSON.stringify(rules.k1)).toContain('"get"');
		expect(JSON.stringify(rules.k1)).not.toContain('_kw_k');
	}, 60_000);

	it.each([
		['another text', "'other'"],
		['a blank', 'blank()']
	])('is rule-name-taken where the base holds %s', async (_case, body) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `k1: ($) => seq('get', $.word), use: ($) => seq('u', optional($._kw_k_get)), _kw_k_get: ($) => ${body}` }, ENTRY);
		expect(taken(raw)).toEqual([refusal({ path: '0' })]);
		expect(JSON.stringify((raw.rules as Rules).k1)).toContain('"get"');
	}, 60_000);

	it.each([
		['an entry', () => own("_kw_k_get: ($) => 'get'", ENTRY)],
		['an inline field', () => own(`_kw_k_get: ($) => 'get', ${INLINE}`)]
	])('shares the rule from %s where the layer authors the same text', async (_case, evaluated) => {
		const raw = await evaluated();
		const rules = raw.rules as Rules;
		expect(taken(raw)).toEqual([]);
		expect(rules[siteName(rules, 'k1')]).toMatchObject({ type: 'STRING', value: 'get' });
	}, 60_000);
});

describe('a keyword rule keeps the name the grammar gives it', () => {
	const BASE = "k1: ($) => $.word, use: ($) => seq('u', $.word)";
	const own = (rules: string, bindings?: string) => evaluateTempGrammar({ extras: '', rules: BASE }, `rules: { k1: ($) => seq(field('k', 'get'), $.word), ${rules} }`, bindings === undefined ? {} : { bindings });

	it('under its spelled name, which a layer above can still address', async () => {
		const raw = await own("_kw_k_get: () => 'get', use: ($) => seq('u', $._kw_k_get)", "edits: { _kw_k_get: { '.': 'post' } }");
		const rules = raw.rules as Rules;
		expect((raw.layerDiagnostics ?? []).filter((diagnostic) => diagnostic.code === 'edit-site-missing')).toEqual([]);
		expect(rules).not.toHaveProperty('_kw_k');
		expect(rules._kw_k_get).toMatchObject({ type: 'STRING', value: 'post' });
	}, 60_000);

	it('under the bare name, where a copy holds it, though it copies the same text', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: `${BASE}, _seed: () => 'get'` }, "rules: { k1: ($) => seq(field('k', 'get'), $.word), _kw_k: () => copy('_seed', { name: '_kw_k' }), use: ($) => seq('u', $._kw_k) }", { bindings: "edits: { _kw_k: { '.': 'post' } }" });
		const rules = raw.rules as Rules;
		expect(siteName(rules, 'k1')).toBe('_kw_k_get');
		expect(rules._kw_k_get).toMatchObject({ type: 'STRING', value: 'get' });
		expect(rules._kw_k).toMatchObject({ type: 'STRING', value: 'post' });
	}, 60_000);

	it('under the bare name, where the layer authors a blank there', async () => {
		const rules = (await own("_kw_k: () => blank(), use: ($) => seq('u', optional($._kw_k))")).rules as Rules;
		expect(siteName(rules, 'k1')).toBe('_kw_k_get');
		expect(rules._kw_k_get).toMatchObject({ type: 'STRING', value: 'get' });
		expect(rules._kw_k).not.toMatchObject({ value: 'get' });
	}, 60_000);
});

describe('a one-argument field in an edits entry over a STRING inside prec keeps the PREC on its rule', () => {
	beforeAll(() => {
		installFakeDsl();
	});
	afterAll(() => {
		restoreFakeDsl();
	});

	it('d: the keyword body is the bare STRING, and the parent rule keeps its PREC around the site', () => {
		const base = { r: { type: 'PREC', value: 2, content: { type: 'STRING', value: 'async' } } };
		const wired = wire({ name: 'test', edits: { r: { '.': field('k') } } } as never, baseOf(base as never));
		const out = evaluateWired(wired) as Record<string, unknown>;
		expect(out._kw_k).toEqual({ type: 'STRING', value: 'async' });
		expect(out.r).toEqual({ type: 'PREC', value: 2, content: { type: 'FIELD', name: 'k', content: { type: 'SYMBOL', name: '_kw_k' }, annotations: { fieldSource: 'override' } } });
	});
});
