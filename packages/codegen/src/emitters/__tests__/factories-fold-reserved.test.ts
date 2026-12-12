import { describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { emitFactories } from '../../__tests__/helpers/emit-factories.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { hydrateSlotRefs } from '../../compiler/assemble.ts';
import { stampReservedWordsets } from '../../compiler/model/reserved-wordsets.ts';
import { collectGeneratedKindEntries, orderKindEntries } from '../../dsl/symbol-table.ts';

const upstream = {
	extras: '/\\s/',
	word: 'word',
	rules: "source: ($) => repeat(choice($.holder, $.other, seq('[', $.pairs, ']'))), pairs: ($) => seq($.pair, repeat(seq(',', $.pair)), optional(',')), holder: ($) => seq('h', $.pair), pair: ($) => seq('(', field('left', choice($.word, $.num)), ')'), num: () => /[0-9]+/, other: ($) => seq('o', $.pair)"
};

const emittedWith = async (holder: string, pairs = ''): Promise<string> => {
	const config = `reserved: { global: () => ['if'], capture: () => ['if', 'or'] }, rules: { holder: ($) => ${holder}${pairs} }`;
	const { nodeMap, generatedIdTables } = assemblePredicted(await evaluateTempGrammar(upstream, config));
	hydrateSlotRefs(nodeMap);
	stampReservedWordsets(nodeMap, orderKindEntries([...collectGeneratedKindEntries(generatedIdTables)]));
	return emitFactories({ generatedIdTables, grammar: 'demo', nodeMap });
};

describe('a fold placed where its member reserves more words than the fold', () => {
	it("refuses, in the holder's builder, a fold node whose slot holds a word the member reserves", async () => {
		const emitted = await emittedWith("seq('h', field('pair', replace(copy($.pair), 'left:', reserved('capture', $.word))))");
		expect(emitted).toMatch(/rejectFoldedReservedText\([^;]*'Holder\.pair', \[TSKindId\.Pair, \d+\], "left", TSKindId\.Word, _reservedWordset_capture\)/);
	});

	it("refuses it in a list builder's elements", async () => {
		const emitted = await emittedWith("seq('h', field('pair', $.pair))", ", pairs: ($) => { const held = replace(copy($.pair), 'left:', reserved('capture', $.word)); return seq(held, repeat(seq(',', held)), optional(',')); }");
		expect(emitted).toMatch(/function _?buildPairs\([^]*?rejectFoldedReservedText\(rejectBareText\(elements, 'Pairs\.\w+', "a built Pair"\), 'Pairs\.\w+', \[TSKindId\.Pair, \d+\], "left", TSKindId\.Word, _reservedWordset_capture\)/);
	});

	it('leaves a holder that places the fold whole unchecked', async () => {
		expect(await emittedWith("seq('h', field('pair', $.pair))")).not.toContain('rejectFoldedReservedText');
	});
});
