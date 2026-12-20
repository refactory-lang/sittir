import { describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const UNION = 'element.union';

async function unionBuild() {
	const raw = await evaluateTempGrammar(
		{
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat($.union)',
				"union: ($) => choice(seq(field('item', $.word), repeat1(seq('|', field('item', $.word)))), seq('|', field('item', $.word), repeat(seq('|', field('item', $.word)))))",
				'word: () => /[a-z]+/'
			].join(', ')
		},
		"edits: { union: { 0: variant('list', { default: true }), 1: variant('prefix') } }",
		{ bindings: "edits: { union_list: { '.': merge('or_union', ['union_list', 'union_prefix']) } }" }
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
	const claims = ['union_list', 'union_prefix'].flatMap((form) => [`(${form}) @${UNION}`, `(${form} item: (_) @items)`]);
	const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	const { emit, pickDiagnostics } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
	return { path: emit.table.paths[UNION]!, undecided: pickDiagnostics.filter(({ code, path }) => code === 'portable-pick-undecided' && path === UNION) };
}

describe('a fold whose forms differ by a leading token', () => {
	it("builds at the root through the fold's one builder, with one arm and no undecided pick", async () => {
		const { path, undecided } = await unionBuild();
		expect(path.root).toBe(true);
		expect(path.arms).toHaveLength(1);
		expect(path.arms[0]!.holders).toBeUndefined();
		expect(undecided).toEqual([]);
	});
});
