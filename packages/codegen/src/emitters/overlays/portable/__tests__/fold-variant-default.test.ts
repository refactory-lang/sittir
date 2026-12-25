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

const FORMS = ['round', 'square'] as const;

async function treeBuild(merged: boolean, first: (typeof FORMS)[number] = 'round') {
	const label = `{ ${FORMS.map((form, at) => `${at}: variant('${form}'${form === first ? ', { default: true }' : ''})`).join(', ')} }`;
	const raw = await evaluateTempGrammar(
		{
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat(choice($.matcher, $.nested, $.transcriber))',
				"matcher: ($) => seq('match', field('tree', $.matcher_tree))",
				"nested: ($) => seq('nest', field('tree', $.matcher_tree))",
				"transcriber: ($) => seq('make', field('tree', $.transcriber_tree))",
				"matcher_tree: ($) => choice(seq('(', field('item', $.word), ')'), seq('[', field('item', $.word), ']'))",
				"transcriber_tree: ($) => choice(seq('(', field('item', $.num), ')'), seq('[', field('item', $.num), ']'))",
				'num: () => /[0-9]+/'
			].join(', ')
		},
		`edits: { matcher_tree: ${label}, transcriber_tree: ${label} }`,
		merged ? { bindings: `edits: { ${FORMS.map((form) => `matcher_tree_${form}: { '.': merge('${form}_tree', ['matcher_tree_${form}', 'transcriber_tree_${form}']) }`).join(', ')} }` } : {}
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
	const claims = [
		...['matcher', 'nested', 'transcriber'].flatMap((holder) => [`(${holder}) @statement.${holder}`, `(${holder} tree: (_) @tree)`]),
		...['matcher', 'transcriber'].flatMap((of) => [
			`(${of}_tree) @${TREE}`,
			...FORMS.flatMap((form) => [`(${of}_tree_${form}) @${TREE}.${form}`, `(${of}_tree_${form} item: (_) @item)`])
		])
	];
	const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	const { emit, pickDiagnostics } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
	const idOf = (kind: string): number => nodeMap.nodes.get(kind)!.kindId!;
	const { arms } = emit.table.paths[TREE]!;
	const defaultsTo = (kind: string): boolean => arms.find((arm) => arm.kind === idOf(kind))!.when!.some((test) => 'variant' in test && test.default === true);
	const leadsAt = (holder: string): string | undefined => {
		const lead = arms.find((arm) => arm.holders!.some(([id]) => id === idOf(holder)))!.kind;
		return [...nodeMap.nodes.keys()].find((kind) => nodeMap.nodes.get(kind)!.kindId === lead);
	};
	const tests = arms.map((arm) => arm.when!.map((test) => JSON.stringify(test)));
	const defaultSubtypes = ['matcher_tree', 'transcriber_tree'].map((kind) => model.get(kind)!.defaultSubtype);
	return { defaultsTo, leadsAt, tests, defaultSubtypes, undecided: pickDiagnostics.filter(({ code }) => code === 'portable-pick-undecided') };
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

	it.each(FORMS)("tries each holder's default variant first, %s, and tests each arm once", async (first) => {
		const { leadsAt, tests } = await treeBuild(false, first);
		expect(['matcher', 'nested', 'transcriber'].map(leadsAt)).toEqual([`matcher_tree_${first}`, `matcher_tree_${first}`, `transcriber_tree_${first}`]);
		for (const each of tests) expect(each).toEqual([...new Set(each)]);
	});

	it("names a supertype's default in the model by the grammar kind it is, as it names the other variants", async () => {
		expect((await treeBuild(true)).defaultSubtypes).toEqual(['matcher_tree_round', 'transcriber_tree_round']);
	});
});

describe('a path whose default variant takes fewer kinds in a slot than the variant beside it', () => {
	const armsOf = async (round: string, square: string) => {
		const raw = await evaluateTempGrammar(
			{
				extras: '/\\s/',
				rules: ['source: ($) => repeat($.tree)', `tree: ($) => choice(seq('(', field('item', ${round}), ')'), seq('[', field('item', ${square}), ']'))`].join(', ')
			},
			"edits: { tree: { 0: variant('round', { default: true }), 1: variant('square') } }"
		);
		const { nodeMap, generatedIdTables } = assemblePredicted(raw);
		hydrateSlotRefs(nodeMap);
		const claims = [`(tree) @${TREE}`, ...FORMS.map((form) => `(tree_${form} item: (_) @item)`)];
		const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model: slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw), textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
		const { arms } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map()).emit.table.paths[TREE]!;
		const idOf = (kind: string): number => nodeMap.nodes.get(kind)!.kindId!;
		const kindTests = (form: string) => arms.find((arm) => arm.kind === idOf(`tree_${form}`))!.when.filter((test) => 'kinds' in test);
		return { first: arms[0]!.kind === idOf('tree_round'), round: kindTests('round'), square: kindTests('square'), word: idOf('word') };
	};

	it('picks the default where it takes what the slot is given, and leaves any other kind to the variant that takes it', async () => {
		const { first, round, square, word } = await armsOf('$.word', 'choice($.word, $.tree)');
		expect(first).toBe(true);
		expect(round).toEqual([{ slot: 'item', kinds: [word] }]);
		expect(square).toEqual([]);
	});

	it('tests no kind where the default takes every kind the other does', async () => {
		const { round, square } = await armsOf('choice($.word, $.tree)', '$.word');
		expect([round, square]).toEqual([[], []]);
	});
});
