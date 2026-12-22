import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';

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
