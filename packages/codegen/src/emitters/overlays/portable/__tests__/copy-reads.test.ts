import { describe, expect, it } from 'vitest';
import { assembleUnsurfaced } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { declaredVocabulary } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { deriveSurface } from '../../../../compiler/model/surface.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const PATH = 'expression.lambda';
const VOCABULARY = declaredVocabulary({ [PATH]: { parameters: { arity: 'either' }, body: false }, 'expression.call': { arguments: { arity: 'list' } } });

const directReads = async (claims: readonly string[]) => {
	const raw = await evaluateTempGrammar(
		{
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat(choice($.call, $.lambda))',
				"call: ($) => seq('call', field('arguments', $.list))",
				"lambda: ($) => seq(field('parameters', choice($.word, $.list)), '->', field('body', $.word))",
				"list: ($) => seq('(', repeat(field('item', choice($.word, $.num))), ')')",
				'word: () => /[a-z]+/',
				'num: () => /[0-9]+/'
			].join(', ')
		},
		'',
		{ bindings: "edits: { lambda: { 'parameters:/1': ($) => edit(copy('list', { name: '_list_of_words' }), { 'item:': $.word }) } }" }
	);
	const assembled = assembleUnsurfaced(raw);
	hydrateSlotRefs(assembled.nodeMap);
	deriveSurface(assembled);
	const { nodeMap, generatedIdTables } = assembled;
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const input = {
		grammar: 'g',
		bindings: await readBindings(['(call) @expression.call', '(call arguments: (list item: (_)* @arguments))', `(lambda) @${PATH}`, ...claims, '(lambda body: (_) @body)'].join('\n')),
		model: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw),
		textTokens: new Set<string>(),
		layoutSlots: [],
		vocabulary: VOCABULARY
	};
	const copies = [...nodeMap.nodes.values()].filter((node) => node.foldedInto?.kind === 'list').map((node) => node.kindId!);
	expect(copies.length).toBeGreaterThan(0);
	const id = (kind: string) => nodeMap.nodes.get(kind)!.kindId!;
	const { slots } = emitPortable(input, nodeMap, kindEntries, new Map()).emit.table.paths[PATH]!.arms[0]!;
	return { id, copies, reads: slots.find((route) => route.name === 'parameters' && route.steps.length === 1)!.reads };
};

describe('a slot that holds a word or, by a narrowed copy, a list whose items another route reads', () => {
	it("reads only the word itself, not the list under the name the copy is shown by, so an empty list is no item", async () => {
		const { id, reads } = await directReads(['(lambda parameters: (word) @parameters)', '(lambda parameters: (list item: (_)* @parameters))']);
		expect(reads).toEqual([id('word')]);
	});
});
