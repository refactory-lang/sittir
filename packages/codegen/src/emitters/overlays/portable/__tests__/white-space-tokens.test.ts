import { expect, it } from 'vitest';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

it('lists the kinds whose token admits only white space, so that a reader need not tell one it reads nowhere', async () => {
	const raw = await evaluateTempGrammar(
		{
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat($.block)',
				"block: ($) => seq('<<', field('spaces', optional($.spaces)), field('text', $.word), '>>')",
				'spaces: () => token.immediate(/[ \\t]+/)',
				'word: () => /[a-z ]+/'
			].join(', ')
		},
		''
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const input = {
		grammar: 'g',
		bindings: await readBindings(['(block) @literal.string', '(block text: (_) @text)'].join('\n')),
		model: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw),
		textTokens: new Set<string>(),
		layoutSlots: [],
		vocabulary: declaredVocabulary({ 'literal.string': { text: false } })
	};
	const { table } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map()).emit;
	expect(table.admitsOnlyWhitespace).toContain(nodeMap.nodes.get('spaces')!.kindId);
	expect(table.admitsOnlyWhitespace).not.toContain(nodeMap.nodes.get('word')!.kindId);
});
