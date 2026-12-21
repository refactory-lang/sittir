// @ts-nocheck — evaluated with the DSL globals evaluate() installs
import { enrich, field, reauthored, variant, wire } from '../../dsl/dsl-authoring.ts';

const base = grammar({
	name: 'renamed_variant_fields',
	rules: {
		source: ($) => repeat($.host),
		host: ($) => seq(field('left', choice($.a, $.b)), ':', field('bounds', $.b)),
		a: (_$) => 'a',
		b: (_$) => 'b'
	}
});

export default grammar(
	enrich(base),
	wire({
		rules: {
			host: reauthored('alias-shape', ($, original) =>
				choice(seq(field('left', $.b), original.members[1]), seq(optional(seq('for', $.a)), field('left', $.a), ...original.members.slice(1)))
			)
		},
		edits: {
			host: { 0: variant('short'), 1: variant('long', { default: true }) },
			host_short: { 0: field('bounded') },
			host_long: { 1: field('bounded') }
		}
	})
);
