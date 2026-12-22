// @ts-nocheck — evaluated with the DSL globals evaluate() installs
import { enrich, field, wire } from '../../dsl/dsl-authoring.ts';

const base = grammar({
	name: 'layered_rename',
	rules: {
		source: ($) => repeat($.host),
		host: ($) => seq(field('left', choice($.a, $.b)), ';'),
		a: (_$) => 'a',
		b: (_$) => 'b'
	}
});

const authored = grammar(enrich(base), wire({ edits: { host: { 0: field('middle') } } }));

export default grammar(enrich(authored), wire({ edits: { host: { 0: field('bounded') } } }));
