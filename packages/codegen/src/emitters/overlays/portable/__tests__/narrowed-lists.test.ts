import { describe, expect, it } from 'vitest';
import type { PortableSlotRoute } from '@semmetree/model/portable-table';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const PATH = 'declaration.variable';
const RULES = ['source: ($) => repeat($.let)', "let: ($) => seq('let', field('left', $.held_list))", "held_list: ($) => seq(field('item', $._held), repeat(seq(',', field('item', $._held))))", '_held: ($) => choice($.word, $.count)', 'word: () => /[a-z]+/', 'count: () => /[0-9]+/'];

const routesOf = async (captures: string): Promise<readonly PortableSlotRoute[]> => {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: RULES.join(', ') }, '');
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
	const claims = [`(let) @${PATH}`, `(let left: (held_list ${captures}))`];
	const vocabulary = declaredVocabulary({ [PATH]: { names: { arity: 'list' } } });
	const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary };
	return emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map()).emit.table.paths[PATH]!.arms[0]!.slots;
};
const emptiness = (routes: readonly PortableSlotRoute[]) => routes.map((route) => [route.name, route.minimum, route.steps.at(-1)!.optional]);

describe('a route that takes only some kinds of a list that is never empty', () => {
	it('needs an item where it alone fills the list', async () => {
		expect(emptiness(await routesOf('item: (word) @names'))).toEqual([['names', 1, undefined]]);
	});
});
