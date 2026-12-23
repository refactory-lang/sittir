import { describe, expect, it } from 'vitest';
import { emitBuilderNamespace } from '../../__tests__/helpers/emit-tables.ts';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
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
