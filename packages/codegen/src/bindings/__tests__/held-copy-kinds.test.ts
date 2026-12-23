import { expect, it } from 'vitest';
import { assembleUnsurfaced } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { hydrateSlotRefs } from '../../compiler/assemble.ts';
import { shapeOf } from '../../compiler/alias-envelopes.ts';
import { deriveSurface } from '../../compiler/model/surface.ts';
import { buildNodeModel } from '../../emitters/node-model.ts';
import { slotModelOf } from '../input.ts';

it('reads a list holding a narrowing copy as holding the copy, as the compile does, so the derivation proposes no fold the compile refuses', async () => {
	const forms = "choice(seq('a', field('item', $.pair), repeat1(seq('|', field('item', $.pair)))), seq('a', '|', field('item', $._narrow), repeat(seq('|', field('item', $._narrow)))))";
	const raw = await evaluateTempGrammar(
		{ extras: '/\\s/', rules: "source: ($) => repeat($.union), union: ($) => seq('a', field('item', $.pair)), pair: ($) => seq('(', field('left', choice($.word, $.digit)), ')'), word: () => /[a-z]+/, digit: () => /[0-9]+/" },
		`rules: { union: ($) => ${forms}, _narrow: ($) => replace(copy($.pair), 'left:', $.word) }, edits: { union: { 0: variant('list', { default: true }), 1: variant('prefix') } }`
	);
	const assembled = assembleUnsurfaced(raw);
	const { nodeMap, generatedIdTables } = assembled;
	const compiled = ['union_list', 'union_prefix'].map((kind) => shapeOf(nodeMap.nodes.get(kind) as Parameters<typeof shapeOf>[0], { nodes: nodeMap.nodes }).slotKinds);
	hydrateSlotRefs(nodeMap, { inline: new Set(raw.inline) });
	deriveSurface(assembled);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
	expect(compiled).toEqual([[['pair']], [['_pair_narrow']]]);
	expect(['union_list', 'union_prefix'].map((kind) => model.get(kind)!.slots.map((slot) => slot.kinds))).toEqual([[['pair']], [['_pair_narrow']]]);
});
