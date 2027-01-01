import { completeNodeMap } from '../compile.ts';
import { describe, expect, it } from 'vitest';
import { diagnosePredicted } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { renderAsEntryRecords } from '../../emitters/surface/diagnostics.ts';

const UPSTREAM = {
	extras: '/\\s/',
	externals: '$._here',
	rules: "source: ($) => repeat(choice($.word, $.pair)), pair: ($) => seq('(', optional($._here), $.word, ')')"
};

describe('the zero-width externals: a sentinel the scanner never emits, and a lookahead it does', () => {
	it('leaves no kind, reference or diagnostic in the model', async () => {
		const raw = await evaluateTempGrammar(UPSTREAM, "externals: ($, previous) => { role($._here, 'sentinel'); return previous; }");
		const collected = diagnosePredicted(raw);
		completeNodeMap(collected, raw.name);
		const found = [...collected.diagnostics, ...renderAsEntryRecords(collected.nodeMap, collected.linked, raw)];

		expect(raw.externalRoles?.get('_here')).toEqual({ role: 'sentinel' });
		expect(found.filter((d) => d.code === 'hidden-terminal-nonliteral' || d.code === 'render-as-entry-missing')).toEqual([]);
		expect(collected.linked.rules['_here']).toBeUndefined();
		expect(collected.nodeMap.nodes.has('_here')).toBe(false);
		expect(JSON.stringify(collected.linked.rules['pair'])).not.toContain('_here');
	}, 60_000);

	it('models nothing of content no parse reaches, and leaves it as written for enrich', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '/\\s/', externals: '$._never', rules: "source: ($) => repeat(choice($.word, $.operation)), operation: ($) => seq('!', $.word)" },
			"externals: ($, previous) => { role($._never, 'sentinel'); return previous; }, rules: { operation: ($) => seq(choice('!', seq(choice('++', '&&'), $._never)), optional(seq('?', $._never)), field('word', $.word)) }"
		);
		const collected = diagnosePredicted(raw);
		completeNodeMap(collected, raw.name);
		const linked = JSON.stringify(collected.linked.rules);

		expect([...(raw.layerDiagnostics ?? []), ...collected.diagnostics].map((d) => d.code).filter((code) => code === 'structured-choice-arm' || code === 'layer-not-enrich-fixpoint')).toEqual([]);
		expect(Object.keys(collected.linked.rules).filter((name) => name.includes('operation'))).toEqual(['operation']);
		expect(linked).not.toContain('++');
		expect(linked).not.toContain('&&');
		expect(linked).not.toContain('"?"');
		expect(linked).toContain('"!"');
	}, 60_000);

	it.each([
		['bare', (rule: string) => rule],
		['under a precedence', (rule: string) => `prec.right(${rule})`]
	])('models a rule beside an arm that ends in a sentinel as the rule alone, %s', async (_, wrapped) => {
		const mark = "seq(field('a', 'a'), optional(field('b', 'b')), choice($.word, $.other))";
		const modelOf = async (rule: string): Promise<{ codes: string[]; rules: Record<string, string> }> => {
			const raw = await evaluateTempGrammar(
				{ extras: '/\\s/', externals: '$._never', rules: "source: ($) => repeat(choice($.word, $.other, $.mark)), other: ($) => seq('(', $.word, ')'), mark: ($) => seq('!', $.word)" },
				`externals: ($, previous) => { role($._never, 'sentinel'); return previous; }, rules: { mark: ($) => ${rule} }`
			);
			const collected = diagnosePredicted(raw);
			completeNodeMap(collected, raw.name);
			return {
				codes: [...(raw.layerDiagnostics ?? []), ...collected.diagnostics].map((d) => d.code).filter((code) => code === 'structured-choice-arm' || code === 'optional-sequence-visible' || code === 'layer-not-enrich-fixpoint'),
				rules: Object.fromEntries(Object.entries(collected.linked.rules).map(([name, body]) => [name, JSON.stringify(body, (key, value: unknown) => (key === 'id' ? undefined : value))]))
			};
		};
		const marked = await modelOf(wrapped(`choice(${mark}, seq('a', $._never))`));
		const alone = await modelOf(wrapped(mark));
		expect(marked).toEqual({ ...alone, rules: { ...alone.rules, mark: expect.stringContaining(alone.rules.mark!.slice(alone.rules.mark!.indexOf('"members"'), alone.rules.mark!.lastIndexOf(']'))) as string } });
		expect(marked.codes).toEqual([]);
		expect(marked.rules.mark).toContain('"variantOf":"mark"');
	}, 60_000);

	it('counts an arm that needs a lookahead among the variants, and none where the other arms need a sentinel', async () => {
		const ownersWith = async (role: string): Promise<(string | undefined)[]> => {
			const raw = await evaluateTempGrammar(
				{ extras: '/\\s/', externals: '$._mark', rules: "source: ($) => repeat($.group), other: ($) => seq('<', $.word, '>'), group: ($) => seq('(', $.word, ')')" },
				`externals: ($, previous) => { role($._mark, '${role}'); return previous; }, rules: { group: ($) => choice(seq($.other, $._mark), $.word) }`
			);
			const group = raw.rules['group'] as { members: { annotations?: { variantOf?: string } }[] };
			return group.members.map(({ annotations }) => annotations?.variantOf);
		};

		expect(await ownersWith('lookahead')).toEqual(['group', 'group']);
		expect(await ownersWith('sentinel')).toEqual([undefined, undefined]);
	}, 60_000);

	it('counts no reference to a kind from an arm no parse reaches', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '/\\s/', externals: '$._never', rules: "source: ($) => repeat($.mark), mark: ($) => seq('!', $.word)" },
			"externals: ($, previous) => { role($._never, 'sentinel'); return previous; }, rules: { mark: ($) => choice(seq('!', $.word), seq($.word, $._never)) }"
		);
		const references = diagnosePredicted(raw).linked.references;

		expect(references.filter(({ from }) => from === 'mark').map(({ to }) => to)).toEqual(['word']);
	}, 60_000);

	it('models what holds a lookahead, an external the scanner does emit, without the token', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '/\\s/', externals: '$._ahead', rules: "source: ($) => repeat(choice($.word, $.group)), group: ($) => seq('(', $.word, ')')" },
			"externals: ($, previous) => { role($._ahead, 'lookahead'); return previous; }, rules: { source: ($) => repeat(choice($.word, seq($.group, $._ahead))) }"
		);
		const collected = diagnosePredicted(raw);
		completeNodeMap(collected, raw.name);

		expect(JSON.stringify(collected.linked.rules['source'])).toContain('"group"');
		expect(JSON.stringify(collected.linked.rules)).not.toContain('_ahead');
		expect(collected.nodeMap.nodes.has('_ahead')).toBe(false);
	}, 60_000);

	it('keeps the empty match of a repetition that can repeat nothing', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '/\\s/', externals: '$._never', rules: "source: ($) => repeat(choice($.word, $.group)), group: ($) => seq('(', choice(repeat(seq('+', $._never)), '-'), ')')" },
			"externals: ($, previous) => { role($._never, 'sentinel'); return previous; }"
		);
		const linked = JSON.stringify(diagnosePredicted(raw).linked.rules['group']);

		expect(linked).not.toContain('"+"');
		expect(linked).toContain('"OPTIONAL"');
	}, 60_000);

	it('keeps the empty match of a choice arm that is a lookahead alone, which the scanner emits over no text, and none for a sentinel arm, which no parse takes', async () => {
		const groupWith = async (role: string): Promise<string> => {
			const raw = await evaluateTempGrammar(
				{ extras: '/\\s/', externals: '$._mark', rules: "source: ($) => repeat(choice($.word, $.group)), group: ($) => seq('(', $.word, ')')" },
				`externals: ($, previous) => { role($._mark, '${role}'); return previous; }, rules: { group: ($) => seq('(', choice($._mark, $.word), ')') }`
			);
			return JSON.stringify(diagnosePredicted(raw).linked.rules['group']);
		};
		const [ahead, never] = [await groupWith('lookahead'), await groupWith('sentinel')];

		expect([ahead.includes('_mark'), ahead.includes('"OPTIONAL"')]).toEqual([false, true]);
		expect([never.includes('_mark'), never.includes('"OPTIONAL"')]).toEqual([false, false]);
	}, 60_000);

	it('drops a choice arm that differs from a kind its supertype arm holds only by a lookahead, since the supertype arm reads it', async () => {
		const raw = await evaluateTempGrammar(
			{
				extras: '/\\s/',
				externals: '$._ahead',
				supertypes: '$.either',
				rules: "source: ($) => repeat($.either), either: ($) => choice($.group, $.other), group: ($) => seq('(', $.word, ')'), other: ($) => seq('o', $.word)"
			},
			"externals: ($, previous) => { role($._ahead, 'lookahead'); return previous; }, rules: { source: ($) => repeat(choice($.either, seq($.group, $._ahead), seq($.word, $._ahead))) }"
		);
		const linked = JSON.stringify(diagnosePredicted(raw).linked.rules['source']);

		expect([linked.includes('"either"'), linked.includes('"group"'), linked.includes('"word"'), linked.includes('_ahead')]).toEqual([true, false, true, false]);
	}, 60_000);
});
