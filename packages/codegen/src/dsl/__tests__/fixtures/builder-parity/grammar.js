export default grammar({
	name: 'builder_parity',
	word: ($) => $.identifier,
	reserved: { global: () => ['if', 'else'] },
	rules: {
		source_file: ($) =>
			repeat(
				choice(
					$.sequence,
					$.optional_member,
					$.nested_optional,
					$.blank_arm,
					$.blank_arms,
					$.repeated,
					$.repeated1,
					$.fielded,
					$.named_alias,
					$.string_alias,
					$.tokenized,
					$.immediate,
					$.ranked,
					$.ranked_left,
					$.ranked_right,
					$.ranked_dynamic,
					$.reserved_name,
					$.patterned,
					$.keywords
				)
			),
		identifier: () => /[a-z]+/,
		number: () => /\d+/,
		sequence: ($) => seq('(', $.identifier, ')'),
		optional_member: ($) => seq('?', optional($.identifier)),
		nested_optional: ($) => seq('~', optional(optional($.identifier))),
		blank_arm: ($) => seq('!', choice($.identifier, blank())),
		blank_arms: ($) => seq('&', choice($.identifier, $.number, blank())),
		repeated: ($) => seq('[', repeat($.identifier), ']'),
		repeated1: ($) => seq('{', repeat1($.identifier), '}'),
		fielded: ($) => seq('=', field('name', $.identifier)),
		named_alias: ($) => seq('@', alias($.identifier, $.label)),
		string_alias: ($) => seq('#', alias($.identifier, 'word')),
		tokenized: () => token(seq('"', /[^"]*/, '"')),
		immediate: () => seq('.', token.immediate(/[0-9]+/)),
		ranked: ($) => prec(1, seq('+', $.identifier)),
		ranked_left: ($) => prec.left(2, seq('-', $.identifier)),
		ranked_right: ($) => prec.right(seq('^', $.identifier)),
		ranked_dynamic: ($) => prec.dynamic(3, seq('%', $.identifier)),
		reserved_name: ($) => seq(':', reserved('global', $.identifier)),
		patterned: () => /a+b/i,
		keywords: ($) => seq('if', $.identifier, 'else')
	}
});
