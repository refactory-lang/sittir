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
const listOf = (item: string): string => `seq(field('item', ${item}), repeat1(seq('|', field('item', ${item}))))`;
const ITEMS = ["word: ($) => seq('w', $.name)", "digit: ($) => seq('d', $.number)", "upper: ($) => seq('u', $.capital)", 'name: () => /[a-z]+/', 'number: () => /[0-9]+/', 'capital: () => /[A-Z]+/'];
const ITEM_CLAIMS = ['(word) @element.word', '(word (name) @name)', '(digit) @element.digit', '(digit (number) @value)', '(upper) @element.upper', '(upper (capital) @value)'];

interface Around {
	readonly source: string;
	readonly rules: (union: string) => readonly string[];
	readonly claims: readonly string[];
}

async function unionBuild(forms: readonly (readonly [variant: string, body: string])[], items: readonly string[], itemClaims: readonly string[] = [], folded = forms.map(([variant]) => variant), around?: Around) {
	const kinds = forms.map(([variant]) => `union_${variant}`);
	const merged = folded.map((variant) => `union_${variant}`);
	const union = `choice(${kinds.map((kind) => `$.${kind}`).join(', ')})`;
	const raw = await evaluateTempGrammar(
		{ extras: '/\\s/', rules: [around?.source ?? `source: ($) => repeat(${union})`, ...forms.map(([variant, body]) => `union_${variant}: ($) => ${body}`), ...(around?.rules(union) ?? []), ...items].join(', ') },
		'',
		{ bindings: `edits: { ${merged[0]}: { '.': merge('or_union', [${merged.map((kind) => `'${kind}'`).join(', ')}]) } }` }
	);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), raw);
	const claims = [...kinds.flatMap((form) => [`(${form}) @${UNION}`, `(${form} item: (_) @items)`]), ...(around?.claims ?? []), ...itemClaims];
	const input = { grammar: 'g', bindings: await readBindings(claims.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	const { emit, pickDiagnostics } = emitPortable(input, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
	return { path: emit.table.paths[UNION]!, undecided: pickDiagnostics.filter(({ code, path }) => code === 'portable-pick-undecided' && path === UNION) };
}

describe('the arms of a fold', () => {
	it("build at the root through the fold's one builder, as one arm with no undecided pick, when the forms differ by a leading token", async () => {
		const { path, undecided } = await unionBuild(
			[
				['list', listOf('$.word')],
				['prefix', "seq('|', field('item', $.word), repeat(seq('|', field('item', $.word))))"]
			],
			['word: () => /[a-z]+/']
		);
		expect(path.root).toBe(true);
		expect(path.arms).toHaveLength(1);
		expect(path.arms[0]!.holders).toBeUndefined();
		expect(path.arms[0]!.slots.map(({ name, minimum }) => [name, minimum])).toEqual([['items', 1]]);
		expect(undecided).toEqual([]);
	});

	it('need the two items their fold needs when every form does', async () => {
		const { path } = await unionBuild(
			[
				['words', listOf('$.word')],
				['digits', listOf('$.digit')]
			],
			ITEMS,
			ITEM_CLAIMS
		);
		expect(path.arms.flatMap(({ slots }) => slots.map(({ minimum }) => minimum))).toEqual([2, 2]);
	});

	it('keep the two items a form needs when no other form takes its items alone', async () => {
		const { path } = await unionBuild(
			[
				['words', listOf('$.word')],
				['digits', "seq(field('item', $.digit), repeat(seq('|', field('item', $.digit))))"]
			],
			ITEMS,
			ITEM_CLAIMS
		);
		expect(path.arms.map(({ slots }) => slots.map(({ minimum }) => minimum))).toEqual([[2], [1]]);
	});

	it('keep the two items a form needs where the form that takes one builds at another holder', async () => {
		const { path } = await unionBuild(
			[
				['many', listOf('$.word')],
				['any', "seq(field('item', $.word), repeat(seq('|', field('item', $.word))))"]
			],
			ITEMS,
			ITEM_CLAIMS,
			['many', 'any'],
			{
				source: 'source: ($) => repeat(choice($.ha, $.hb))',
				rules: () => ["ha: ($) => seq('a', field('child', $.union_many))", "hb: ($) => seq('b', field('child', $.union_any))"],
				claims: []
			}
		);
		expect(path.arms.map(({ holders, slots }) => [holders?.length, slots.map(({ minimum }) => minimum)])).toEqual([
			[1, [2]],
			[1, [1]]
		]);
	});

	it('stay two at the root when the kinds their slots hold tell them apart', async () => {
		const { path, undecided } = await unionBuild(
			[
				['words', listOf('$.word')],
				['digits', listOf('$.digit')]
			],
			ITEMS,
			ITEM_CLAIMS
		);
		expect(path.root).toBe(true);
		expect(path.arms).toHaveLength(2);
		expect(path.arms.map((arm) => arm.holders)).toEqual([undefined, undefined]);
		expect(undecided).toEqual([]);
	});

	it('keep an arm no holder takes when no arm a holder takes builds every kind it takes, so no input loses its form', async () => {
		const { path } = await unionBuild(
			[
				['first', listOf('choice($.word, $.digit)')],
				['second', listOf('choice($.digit, $.upper)')],
				['third', listOf('$.upper')]
			],
			ITEMS,
			ITEM_CLAIMS
		);
		expect(path.arms).toHaveLength(3);
	});

	it('keep an arm no holder takes whose text kinds the arm a holder takes does not build', async () => {
		const { path } = await unionBuild(
			[
				['words', listOf('$.word')],
				['digits', listOf('$.digit')]
			],
			['word: () => /[a-z]+/', 'digit: () => /[0-9]+/']
		);
		expect(path.arms).toHaveLength(2);
	});

	it('drop an arm no holder takes whose text kinds the arm a holder takes builds beside a structure, and build at the root', async () => {
		const { path, undecided } = await unionBuild(
			[
				['mixed', listOf('choice($.word, $.wrapped)')],
				['words', listOf('$.word')]
			],
			['word: () => /[a-z]+/', "wrapped: ($) => seq('(', $.word, ')')"],
			['(wrapped) @element.wrapped', '(wrapped (word) @name)']
		);
		expect(path.arms).toHaveLength(1);
		expect(path.root).toBe(true);
		expect(undecided).toEqual([]);
	});

	it('keep an arm no holder takes whose text the arm a holder takes would seat no other way, though that arm takes its kinds', async () => {
		const { path } = await unionBuild(
			[
				['mixed', listOf('choice($.word, $.upper, $.wrapped)')],
				['words', listOf('$.word')]
			],
			['word: () => /[a-z]+/', 'upper: () => /[A-Z]+/', "wrapped: ($) => seq('(', $.word, ')')"],
			['(wrapped) @element.wrapped', '(wrapped (word) @name)']
		);
		expect(path.arms).toHaveLength(2);
	});

	it('keep the arm no holder takes when the arm that takes its inputs builds only at its holders, so the path still builds at the root', async () => {
		const { path } = await unionBuild(
			[
				['list', listOf('$.word')],
				['prefix', "seq('|', field('item', $.word), repeat(seq('|', field('item', $.word))))"]
			],
			ITEMS,
			ITEM_CLAIMS,
			['list', 'prefix'],
			{
				source: 'source: ($) => repeat(choice($.ha, $.hc))',
				rules: (union) => [`ha: ($) => seq('a', field('child', ${union}))`, "hc: ($) => seq('c', field('child', $.bracket))", `bracket: ($) => seq('[', ${listOf('$.digit')}, ']')`],
				claims: [`(bracket) @${UNION}`, '(bracket item: (_) @items)']
			}
		);
		expect(path.arms.some((arm) => arm.holders === undefined)).toBe(true);
	});

	it('stay apart when a test over the whole path tells them apart, though no test tells the two apart alone', async () => {
		const { path, undecided } = await unionBuild(
			[
				['bracket', "seq('[', field('item', $.word), ']')"],
				['first', listOf('choice($.word, $.digit)')],
				['second', listOf('choice($.digit, $.upper)')]
			],
			ITEMS,
			ITEM_CLAIMS,
			['first', 'second']
		);
		expect(path.arms).toHaveLength(3);
		expect(undecided).toEqual([]);
	});
});
