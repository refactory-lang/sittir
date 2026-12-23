import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { applyWirePatternReplacement, evaluatedConfig, withWireContext, type DeclaredPattern, type WireContext } from '../wire/wire.ts';

type Fn = ($: unknown, previous?: unknown) => unknown;
const str = (value: string) => ({ type: 'STRING', value });
const sym = (name: string) => ({ type: 'SYMBOL', name });
const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
const parenX = () => seq(str('('), sym('x'), str(')'));

const wireContext = (): WireContext => withWireContext(null, (ctx) => ctx).ctx;
const pattern = (key: string): DeclaredPattern[] => [{ key, body: parenX() }];

describe('pattern injection', () => {
	it('an authored hidden rule replaces every structural match with a plain reference and keeps its own body', () => {
		const rules: Record<string, Fn> = { _paren_x: () => parenX(), a: () => seq(sym('k'), parenX()), b: () => seq(parenX(), sym('k')) };
		applyWirePatternReplacement(rules, new Set(['_paren_x']), [], wireContext());
		expect(Object.keys(rules).sort()).toEqual(['_paren_x', 'a', 'b']);
		const a = rules.a!({}) as { members: unknown[] };
		const b = rules.b!({}) as { members: unknown[] };
		expect(a.members[1]).toEqual({ type: 'SYMBOL', name: '_paren_x' });
		expect(b.members[0]).toEqual({ type: 'SYMBOL', name: '_paren_x' });
		expect(rules._paren_x!({})).toEqual(parenX());
	});

	it('a groups: entry mints its hidden rule and aliases every match to its key', () => {
		const rules: Record<string, Fn> = { a: () => seq(sym('k'), parenX()) };
		applyWirePatternReplacement(rules, new Set(), pattern('paren_x'), wireContext());
		expect(Object.keys(rules).sort()).toEqual(['_paren_x', 'a']);
		const a = rules.a!({}) as { members: { type: string; value?: string }[] };
		expect(a.members[1]).toMatchObject({ type: 'ALIAS', value: 'paren_x' });
	});

	it('a hidden key under groups: is refused, naming the rules: section a hidden pattern belongs in', () => {
		expect(() => evaluatedConfig({ groups: { _paren_x: () => parenX() } })).toThrow(/rules:/);
	});
});

describe("a groups: entry whose rule '_<key>' the grammar already names", () => {
	const SITE = "src: ($) => seq('[', seq('(', $.a, ')'), ']'), use: ($) => seq('u', $.b), a: () => 'a', b: () => 'b'";
	const GROUP = "groups: { paren_x: ($) => seq('(', $.a, ')') }";
	const USE = "use: ($) => seq('u', $._paren_x)";
	const evaluated = async (rules: string, config: string) => {
		const raw = await evaluateTempGrammar({ extras: '', rules }, config);
		return { rules: raw.rules as Record<string, unknown>, taken: (raw.layerDiagnostics ?? []).filter((diagnostic) => diagnostic.code === 'rule-name-taken') };
	};
	const BASE_RULE = (body: string) => `${SITE.replace("seq('u', $.b)", "seq('u', $._paren_x)")}, _paren_x: ($) => ${body}`;

	it.each([
		['the layer authors', SITE, `${GROUP}, rules: { _paren_x: ($) => seq('~', $.b), ${USE} }`],
		['the layer authors, written before groups:', SITE, `rules: { ${USE}, _paren_x: ($) => seq('~', $.b) }, ${GROUP}`],
		['the base holds', BASE_RULE("seq('~', $.b)"), GROUP]
	])('is rule-name-taken once, and neither replaces that rule nor matches a site, where %s another body', async (_case, rules, config) => {
		const { rules: out, taken } = await evaluated(rules, config);
		expect(taken).toEqual([expect.objectContaining({ ownerKind: 'paren_x', details: expect.objectContaining({ rule: '_paren_x', to: 'paren_x' }) })]);
		expect(out._paren_x).toMatchObject({ type: 'SEQ', members: [{ value: '~' }, { name: 'b' }] });
		expect(JSON.stringify(out.src)).not.toContain('paren_x');
	});

	it('leaves an authored rule that mints one of its own complete', async () => {
		const { rules, taken } = await evaluated(SITE, `groups: { g: ($) => seq('(', $.a, ')') }, rules: { _g: ($) => seq(field('k', 'get'), $.b), use: ($) => seq('u', $._g) }`);
		expect(taken).toEqual([expect.objectContaining({ ownerKind: 'g' })]);
		expect(JSON.stringify(rules._g)).toContain('"_kw_k"');
		expect(rules._kw_k).toMatchObject({ value: 'get' });
	});

	it.each([
		['the layer authors', SITE, `${GROUP}, rules: { _paren_x: ($) => seq('(', $.a, ')'), ${USE} }`],
		['the base holds', BASE_RULE("seq('(', $.a, ')')"), GROUP],
		['an alias() entry mints', `${SITE}, src2: ($) => seq('<', choice(seq('(', $.a, ')'), $.b), '>')`, `${GROUP}, edits: { src2: { '1/0': alias('paren_x') } }`]
	])('shares the rule where %s an equal body', async (_case, rules, config) => {
		const { rules: out, taken } = await evaluated(rules, config);
		expect(taken).toEqual([]);
		expect(out._paren_x).toMatchObject({ type: 'SEQ', members: [{ value: '(' }, { name: 'a' }, { value: ')' }] });
		expect(JSON.stringify(out.src)).toContain('"paren_x"');
	});
});

describe('groups: entries beside authored rules that mint each other', () => {
	const PAREN = "($) => seq('(', $.a, ')')";
	const BASE = "src: ($) => $.a, _seed: ($) => seq('~', $.b), source: ($) => repeat($.src), a: () => 'a', b: () => 'b'";
	const HOLDER = "_g: ($) => edit(seq('<', choice(seq('(', $.a, ')'), $.b), '>'), { '1/0': alias('h') }), src: ($) => $._g";
	const run = async (groups: string, rules: string, bindings?: string) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: BASE }, `groups: { ${groups} }, rules: { ${rules} }`, bindings === undefined ? {} : { bindings });
		return { raw, rules: raw.rules as Record<string, unknown>, all: raw.layerDiagnostics ?? [] };
	};
	const G = "g: ($) => seq('[', $.b, ']')";
	const H = `h: ${PAREN}`;

	it.each([
		['g first', `${G}, ${H}`],
		['h first', `${H}, ${G}`]
	])('compare a mint with the authored rule, whichever entry is settled first, with %s', async (_order, groups) => {
		const { rules, all } = await run(groups, `${HOLDER}, _h: ($) => seq('~', $.b), use: ($) => $._h`);
		expect(all.filter((diagnostic) => diagnostic.code === 'rule-name-taken').map((diagnostic) => diagnostic.ownerKind).sort()).toEqual(['_g', 'g', 'h']);
		expect(JSON.stringify(rules._g)).not.toContain('"_h"');
	});

	it.each([
		['g first', `${G}, ${H}`],
		['h first', `${H}, ${G}`]
	])('leave an authored copy under its own name whole, whichever entry is settled first, with %s', async (_order, groups) => {
		const { rules, all } = await run(groups, `${HOLDER}, _h: () => copy('_seed', { name: '_h' }), use: ($) => seq('u', $._h)`);
		expect(all.filter((diagnostic) => diagnostic.details !== undefined && 'copy' in diagnostic.details)).toEqual([]);
		expect(rules._h).toMatchObject({ type: 'SEQ', members: [{ value: '~' }, { name: 'b' }] });
	});

	it('are reported as matching nothing only where they were not refused', async () => {
		const { raw, all } = await run(`${G}, ${H}`, "_g: ($) => seq('+', $.b), _wrap: ($) => seq('{', $._g, '}'), src: ($) => $._wrap");
		expect(all.filter((diagnostic) => diagnostic.code === 'rule-name-taken').map((diagnostic) => diagnostic.ownerKind)).toEqual(['g']);
		expect(raw.bodyPatternZeroMatches).toEqual(['_h']);
	});

	it('keep the structure of an authored rule they share, for the layer above to address', async () => {
		const { rules, all } = await run(H, "_h: ($) => seq(seq('(', $.a), ')'), src: ($) => seq('[', seq('(', $.a, ')'), $._h, ']')", "edits: { _h: { '0/0': '{' } }");
		expect(all.filter((diagnostic) => ['edit-site-missing', 'rule-name-taken'].includes(diagnostic.code))).toEqual([]);
		expect(JSON.stringify(rules._h)).toContain('"{"');
		expect(JSON.stringify(rules.src)).toContain('"value":"h"');
	});
});

describe("a mint of a name '_<key>' that a groups: entry declares", () => {
	const SITE = "src: ($) => seq('[', seq('(', $.a, ')'), ']'), src2: ($) => seq('<', choice(seq('~', $.b), $.a), '>'), _seed: ($) => seq('~', $.b), a: () => 'a', b: () => 'b'";
	const PAREN = "($) => seq('(', $.a, ')')";

	it.each([
		['an alias() entry', `groups: { paren_x: ${PAREN} }, edits: { src2: { '1/0': alias('paren_x') } }`, '_paren_x', { path: '1/0', rule: '_paren_x', to: 'paren_x' }],
		['a field text', `groups: { kw_k_get: ${PAREN} }, rules: { src2: ($) => seq(field('k', 'get'), $.b) }`, '_kw_k_get', { rule: '_kw_k_get', field: 'k', text: 'get' }],
		['a copy', `groups: { paren_x: ${PAREN} }, rules: { src2: ($) => seq('<', copy('_seed', { name: '_paren_x' }), '>') }`, '_paren_x', { copy: '_paren_x' }]
	])('is rule-name-taken at its own site from %s with another body, and the group keeps its rule', async (_case, config, name, details) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: SITE }, config);
		const rules = raw.rules as Record<string, unknown>;
		expect((raw.layerDiagnostics ?? []).filter((diagnostic) => diagnostic.code === 'rule-name-taken')).toEqual([expect.objectContaining({ ownerKind: 'src2', details: expect.objectContaining(details) })]);
		expect(rules[name]).toMatchObject({ type: 'SEQ', members: [{ value: '(' }, { name: 'a' }, { value: ')' }] });
		expect(JSON.stringify(rules.src2)).not.toContain(name);
	});
});
