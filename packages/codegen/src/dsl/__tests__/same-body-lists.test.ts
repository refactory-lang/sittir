import { describe, expect, it } from 'vitest';
import { evaluatePackage } from '../evaluate-package.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { grammarPackage } from '../../grammars.ts';

const LIST = "seq(field('item', $.word), ',', field('item', $.word))";

function fieldNamesOf(rule: unknown): readonly string[] {
	if (Array.isArray(rule)) return [...new Set(rule.flatMap(fieldNamesOf))];
	if (typeof rule !== 'object' || rule === null) return [];
	const { type, name, members, content } = rule as { type?: string; name?: string; members?: unknown; content?: unknown };
	return type === 'FIELD' ? [name!] : [...new Set([...fieldNamesOf(members), ...fieldNamesOf(content)])];
}

describe('two lists written with the same body', () => {
	it('keep their own field names when a later layer renames the fields of one', async () => {
		const raw = await evaluateTempGrammar(
			{ extras: '', rules: "bare: ($) => seq('a', $.word), paren: ($) => seq('(', $.word, ')')" },
			`rules: { bare_list: ($) => ${LIST}, paren_list: ($) => ${LIST} }, edits: { bare: { '1': ($) => field('bare_list', $.bare_list) }, paren: { '1': ($) => field('paren_list', $.paren_list) } }`,
			{ bindings: "edits: { bare_list: { '0': field('elements'), '2': field('elements') } }" }
		);
		expect(raw.layerDiagnostics ?? []).toEqual([]);
		expect(fieldNamesOf(raw.rules.bare_list)).toEqual(['elements']);
		expect(fieldNamesOf(raw.rules.paren_list)).toEqual(['item']);
	}, 60_000);

	it("keeps python's bare and parenthesized case tuples apart", async () => {
		const { rules } = await evaluatePackage(grammarPackage('python'));
		expect(fieldNamesOf(rules.case_pattern_list)).toEqual(['elements']);
		expect(fieldNamesOf(rules.case_tuple_pattern_elements)).toEqual(['item']);
	}, 60_000);
});
