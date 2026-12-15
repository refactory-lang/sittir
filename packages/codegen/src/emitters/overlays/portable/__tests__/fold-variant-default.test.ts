import { describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../../../__tests__/helpers/temp-grammar.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { hydrateSlotRefs } from '../../../../compiler/assemble.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const TREE = 'element.tree';

async function treeBuild(merged: boolean) {
	const label = "{ 0: variant('round', { default: true }), 1: variant('square') }";
	const raw = await evaluateTempGrammar(
		{
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat(choice($.matcher, $.transcriber))',
				"matcher: ($) => seq('match', field('tree', $.matcher_tree))",
				"transcriber: ($) => seq('make', field('tree', $.transcriber_tree))",
				"matcher_tree: ($) => choice(seq('(', field('item', $.word), ')'), seq('[', field('item', $.word), ']'))",
				"transcriber_tree: ($) => choice(seq('(', field('item', $.num), ')'), seq('[', field('item', $.num), ']'))",
				'num: () => /[0-9]+/'
			].join(', ')
		},
		`edits: { matcher_tree: ${label}, transcriber_tree: ${label} }`,
		merged ? { bindings: `edits: { ${['round', 'square'].map((form) => `matcher_tree_${form}: { '.': merge('${form}_tree', ['matcher_tree_${form}', 'transcriber_tree_${form}']) }`).join(', ')} }` } : {}
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
	const claims = ['matcher', 'transcriber'].flatMap((of) => [
		`(${of}) @statement.${of}`,
		`(${of} tree: (_) @tree)`,
		`(${of}_tree) @${TREE}`,
		...['round', 'square'].flatMap((form) => [`(${of}_tree_${form}) @${TREE}.${form}`, `(${of}_tree_${form} item: (_) @item)`])
	]);
	const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	const { emit, pickDiagnostics } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
	const idOf = (kind: string): number => nodeMap.nodes.get(kind)!.kindId!;
	const defaultsTo = (kind: string): boolean => emit.table.paths[TREE]!.arms.find((arm) => arm.kind === idOf(kind))!.when!.some((test) => 'variant' in test && test.default === true);
	const defaultSubtypes = ['matcher_tree', 'transcriber_tree'].map((kind) => model.get(kind)!.defaultSubtype);
	return { defaultsTo, defaultSubtypes, undecided: pickDiagnostics.filter(({ code }) => code === 'portable-pick-undecided') };
}

describe("a path read from the variants of two supertypes, whose holders each take one supertype's", () => {
	it.each([
		['on their own', false],
		["each variant merged with the other supertype's", true]
	])("builds each holder's own default variant when none is named: %s", async (_, merged) => {
		const { defaultsTo, undecided } = await treeBuild(merged);
		expect(undecided).toEqual([]);
		expect(['matcher_tree_round', 'matcher_tree_square', 'transcriber_tree_round', 'transcriber_tree_square'].filter(defaultsTo)).toEqual(['matcher_tree_round', 'transcriber_tree_round']);
	});

	it("names a supertype's default in the model by the grammar kind it is, as it names the other variants", async () => {
		expect((await treeBuild(true)).defaultSubtypes).toEqual(['matcher_tree_round', 'transcriber_tree_round']);
	});
});
