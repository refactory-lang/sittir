// @ts-nocheck — evaluated with the DSL globals evaluate() installs
import { enrich, field, reauthored, rule, wire } from '../../dsl/dsl-authoring.ts';

const base = grammar({
	name: 'minted_rule_renames',
	rules: {
		source: ($) => repeat(field('hosts', $.host)),
		host: ($) => seq(field('left', choice($.a, $.b)), ':'),
		a: (_$) => 'a',
		b: (_$) => 'b'
	}
});

const authored = grammar(
	enrich(base),
	wire({
		rules: {
			host: reauthored('alias-shape', ($, original) => seq(original.members[0], '!'))
		},
		edits: {
			host: [{ 0: rule('host_part', ($) => field('left', $.a)) }, { 0: field('part') }]
		}
	})
);

export default grammar(enrich(authored), wire({ edits: { host_part: { '.': field('bounded') } } }));
