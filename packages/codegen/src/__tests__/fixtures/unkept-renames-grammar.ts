// @ts-nocheck — evaluated with the DSL globals evaluate() installs
import { enrich, field, reauthored, variant, wire } from '../../dsl/dsl-authoring.ts';

const base = grammar({
	name: 'unkept_renames',
	rules: {
		source: ($) => repeat(choice($.host, $.other, $.swap)),
		host: ($) => seq(field('left', choice($.a, $.b)), ':'),
		other: ($) => choice(seq(field('left', $.a), ';'), seq(field('left', $.b), '!')),
		swap: ($) => seq(field('left', choice($.a, $.b)), ','),
		a: (_$) => 'a',
		b: (_$) => 'b',
		c: (_$) => 'c'
	}
});

export default grammar(
	enrich(base),
	wire({
		rules: {
			host: reauthored('alias-shape', ($) => seq(field('other_short', $.other_short), ':')),
			swap: reauthored('alias-shape', ($, original) => choice(seq(field('left', $.b), original.members[1]), seq('for', field('left', $.a), original.members[1])))
		},
		edits: {
			other: { 0: variant('short'), 1: variant('long', { default: true }) },
			other_short: { 0: field('bounded') },
			swap: { 0: variant('short'), 1: variant('long', { default: true }) },
			swap_short: { 0: ($) => field('bounded', $.c) },
			swap_long: { 1: ($) => field('bounded', $.c) }
		}
	})
);
