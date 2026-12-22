// @ts-nocheck — evaluated with the DSL globals evaluate() installs
import { enrich, field, wire } from '../../dsl/dsl-authoring.ts';

const base = grammar({
	name: 'field_rename_sites',
	rules: {
		source: ($) => repeat(choice($.replaced, $.wrapped, $.chained, $.picked)),
		replaced: ($) => seq(field('left', $.a), ';'),
		wrapped: ($) => seq(optional(field('a', $.a)), ','),
		chained: ($) => seq(field('left', choice($.a, $.b)), '.'),
		picked: ($) => seq(choice(field('left', $.a), field('second', $.c)), '?'),
		a: (_$) => 'a',
		b: (_$) => 'b',
		c: (_$) => 'c'
	}
});

export default grammar(
	enrich(base),
	wire({
		edits: {
			replaced: { 0: ($) => field('right', $.c) },
			wrapped: { 0: field('bounded') },
			chained: [{ 0: field('intermediate') }, { 0: field('bounded') }],
			picked: { 0: field('bounded') }
		}
	})
);
