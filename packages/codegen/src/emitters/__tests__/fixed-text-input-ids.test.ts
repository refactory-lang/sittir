import { describe, expect, it } from 'vitest';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { emitTypesModules, printTypesInput } from '../types.ts';

const GRAMMAR = {
	extras: '/\\s/',
	supertypes: '$.statement',
	rules: [
		'source: ($) => repeat(choice($.loop, $.members))',
		"loop: ($) => seq('while', field('body', $.statement))",
		"members: ($) => seq('{', field('items', repeat(choice($.word, $.empty))), '}')",
		'statement: ($) => choice($.call, $.empty)',
		"call: ($) => seq(field('callee', $.word), ';')",
		"empty: () => ';'"
	].join(', ')
};

describe('the kind ids a slot takes for a fixed text', () => {
	const hintOf = async (slot: string): Promise<string | undefined> => {
		const raw = await evaluateTempGrammar(GRAMMAR, '');
		const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
		const text = printTypesInput(emitTypesModules({ grammar: 'demo', nodeMap, generatedIdTables }).types);
		return text.match(new RegExp(`readonly ${slot}\\??: [^\\n]*?(KindEnum<[^>]*>)`))?.[1];
	};

	it("are those of the kind that has the text, not of another kind's token that is spelled the same", async () => {
		expect(await hintOf('items')).toBe('KindEnum<";", TSKindId.Empty>');
	});

	it('are the same where the slot holds that kind through a supertype', async () => {
		expect(await hintOf('body')).toBe('KindEnum<";", TSKindId.Empty>');
	});
});
