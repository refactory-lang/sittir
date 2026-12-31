import { describe, expect, it } from 'vitest';
import { emitFactories } from '../../__tests__/helpers/emit-factories.ts';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import { emitBuilderNamespace } from '../../__tests__/helpers/emit-tables.ts';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { hydrateSlotRefs } from '../../compiler/assemble.ts';

async function overlayOf(bindings?: string, wrapper = "choice($.negative, $.list, 'none')") {
	const raw = await evaluateTempGrammar(
		{
			extras: '/\\s/',
			rules: [
				'source: ($) => repeat(choice($.pair, $.use))',
				"use: ($) => seq('use', field('value', $.wrapper))",
				"pair: ($) => seq('{', field('key', $.wrapper), '}')",
				`wrapper: ($) => ${wrapper}`,
				"negative: ($) => seq('-', field('operand', $.word))",
				"list: ($) => seq('[', repeat($.word), ']')"
			].join(', ')
		},
		'',
		bindings === undefined ? {} : { bindings }
	);
	const { nodeMap } = assemblePredicted(raw);
	hydrateSlotRefs(nodeMap);
	return { nodeMap, ...emitBuilderNamespace(nodeMap) };
}

const rowOf = (routes: string, name: string): string => new RegExp(`readonly ${name.replace('$', '\\$')}: (.*);`).exec(routes)?.[1] ?? '';

describe('a sub-builder of a kind some slot holds by a copy that narrows it', () => {
	it("returns the kind narrowed to what the sub-builder builds, as the kind's own builder does for that value", async () => {
		const { nodeMap, combinators } = await overlayOf("edits: { pair: { 'key:': ($) => edit(copy('wrapper'), { '.': narrow.except($.list) }) } }");
		expect(nodeMap.nodes.get('wrapper')!.foldedKinds).toBeDefined();
		expect(rowOf(combinators, 'wrapper$negative')).toContain('FoldBuilt<{ readonly content: ReturnType<Builders["buildNegative"]> }, TSKindId.Wrapper, T.FoldFacts>');
		expect(rowOf(combinators, 'wrapper$none')).toMatch(/FoldBuilt<\{ readonly content: TSKindId\.\w+ \}, TSKindId\.Wrapper, T\.FoldFacts>/);
		expect(combinators).toContain('export const wrapper$negative = <PF extends (value: never) => unknown, CF extends (...args: never[]) => unknown, R = ReturnType<PF>>(parent: PF, child: CF) =>');
	});

	it('leaves a slot the sub-builder does not fill as wide as the kind reads it', async () => {
		const { nodeMap, combinators } = await overlayOf(
			"edits: { wrapper: { '0/0': variant('negative'), '0/1': variant('list') }, pair: { 'key:': ($) => edit(copy('wrapper'), { 'content:': narrow.except($.list) }) } }",
			"seq(field('content', choice($.negative, $.list)), field('label', $.word))"
		);
		expect(nodeMap.nodes.get('wrapper')!.foldedKinds).toBeDefined();
		expect(rowOf(combinators, 'wrapper$negative')).toMatch(/FoldBuilt<\{ readonly content: ReturnType<.+>; readonly label: \{\} \| undefined \}, TSKindId\.Wrapper, T\.FoldFacts>$/);
	});

	it('returns what the builder returns where no copy folds into the kind', async () => {
		const { combinators } = await overlayOf();
		expect(rowOf(combinators, 'wrapper$negative')).toContain('ReturnType<typeof F.buildWrapper>');
	});
});

describe('a builder that forwards its arguments to the list it holds, where some slot holds it by a copy that narrows the list', () => {
	const RULES = [
		'source: ($) => repeat(choice($.wide, $.narrow))',
		"wide: ($) => seq('w', field('held', $.held))",
		"narrow: ($) => seq('n', field('held', $.held))",
		"held: ($) => seq('(', optional($.items), ')')",
		"items: ($) => seq(field('item', $._each), repeat(seq(',', field('item', $._each))))",
		'_each: ($) => choice($.word, $.count)',
		'word: () => /[a-z]+/',
		'count: () => /[0-9]+/'
	].join(', ');

	it('returns the kind narrowed to the items or the list it is given, in both APIs', async () => {
		const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: RULES }, '', {
			bindings: "edits: { narrow: { 'held:': ($) => edit(copy('held'), { 'items:': edit(copy('items'), { 'item:': narrow.except($.count) }) }) } }"
		});
		const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
		hydrateSlotRefs(nodeMap);
		const returnsOf = (text: string, name: string): readonly string[] =>
			text
				.replace(/\s+/g, ' ')
				.split(/(?=export (?:default )?(?:async )?(?:function|const) )/)
				.filter((declared) => new RegExp(`^export function ${name}[<(]`).test(declared))
				.map((declared) => /\)\s*: ([^)]*?);? *$/.exec(declared)?.[1] ?? 'the implementation');
		const strict = returnsOf(emitFactories({ grammar: 'demo', nodeMap, generatedIdTables }), 'buildHeld');
		const loose = returnsOf(emitFrom({ grammar: 'demo', nodeMap, generatedIdTables }), 'coerceToHeld');
		const built = (given: string): string => `FoldBuilt<${given}, TSKindId.Held, T.FoldFacts>`;
		expect(strict.slice(0, -1)).toEqual(['T.EmptyHeld', built('{ readonly items: V }'), built('{ readonly items: A }'), built('{ readonly items: V }'), built('{ readonly items: A }'), built('{ readonly items: V }')]);
		expect(loose.slice(0, -1)).toEqual(['T.EmptyHeld', built("FoldItems<A, TSKindId.Held, \"items\", false, true>"), built("FoldGiven<I, TSKindId.Held, \"items\">")]);
	});

	it.each([
		{ rules: RULES, options: 'false' },
		{ rules: RULES.replace("repeat(seq(',', field('item', $._each)))", "repeat(seq(',', field('item', $._each))), optional(',')"), options: '"delimiter"' }
	])('keeps the narrowed return for group configs in both APIs with options $options', async ({ rules, options }) => {
		const seated = rules.replace('choice($.word, $.count)', 'choice($.word, $.count, $.pair)').concat(", pair: ($) => seq(field('left', $.word), ':', field('right', $.word))");
		const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: seated }, "edits: { pair: { '.': group() } }", {
			bindings: "edits: { narrow: { 'held:': ($) => edit(copy('held'), { 'items:': edit(copy('items'), { 'item:': narrow.except($.count) }) }) } }"
		});
		const { nodeMap } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
		hydrateSlotRefs(nodeMap);
		const { loose, strict } = emitBuilderNamespace(nodeMap);
		const returnOf = (text: string, name: string): string => new RegExp(`export const ${name}\\$seated: (.*?) = (?:K|withEmptyForm)`).exec(text.replace(/\s+/g, ' '))?.[1]?.split(') => ').at(-1) ?? 'no such builder';
		const built = (kind: string, keyed: boolean): string => `FoldBuilt<FoldItems<A, TSKindId.${kind}, "items", ${options}, ${keyed}>, TSKindId.${kind}, T.FoldFacts>`;
		expect(returnOf(strict, 'items')).toBe(built('Items', false));
		expect(returnOf(loose, 'items')).toBe(built('Items', true));
		expect(returnOf(strict, 'held')).toBe(`${built('Held', false)}>`);
		expect(returnOf(loose, 'held')).toBe(`${built('Held', true)}>`);
	});
});
