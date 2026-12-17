// @ts-nocheck — evaluated with the DSL globals evaluate() installs
import { enrich, reauthored, wire } from '../../dsl/dsl-authoring.ts';

const base = grammar({
	name: 'reauthored_fields',
	rules: {
		source: ($) => repeat($.host),
		host: ($) => seq(field('first', $.a), choice(field('second', $.b), field('third', $.a))),
		a: (_$) => 'a',
		b: (_$) => 'b'
	}
});

export default grammar(
	enrich(base),
	wire({
		rules: {
			host: reauthored('alias-shape', ($) => seq(field('first', $.a), field('second', choice($.b, $.a))), { fields: { '1/1': 'second' } })
		}
	})
);
