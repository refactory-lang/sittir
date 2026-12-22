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
		['the base holds', BASE_RULE("seq('~', $.b)"), GROUP],
		['an alias() entry mints', `${SITE}, src2: ($) => seq('<', choice(seq('~', $.b), $.a), '>')`, `${GROUP}, edits: { src2: { '1/0': alias('paren_x') } }`]
	])('is rule-name-taken once, and the rule stays, where %s another body', async (_case, rules, config) => {
		const { rules: out, taken } = await evaluated(rules, config);
		expect(taken).toEqual([expect.objectContaining({ ownerKind: 'paren_x', details: expect.objectContaining({ rule: '_paren_x', to: 'paren_x' }) })]);
		expect(out._paren_x).toMatchObject({ type: 'SEQ', members: [{ value: '~' }, { name: 'b' }] });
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
