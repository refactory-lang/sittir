/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.sittir/resolutions.json' with { type: 'json' };
import { baseRulesOf } from '../codegen/src/dsl/shared.ts';
import { replaceSymbols } from '../codegen/src/dsl/rule-patterns.ts';
import type { ReplacingFn } from '@sittir/model/transform';
import type { ChoiceRule, GrammarRule, StringRule, TokenRule } from '@sittir/model/grammar-json';
import type { RuntimeRule } from '@sittir/model/runtime-shapes';
import { sharedPunctuation } from '../codegen/src/dsl/shared-punctuation.ts';
import { alias, arm, enrich, field, prec, preference, reauthored, refine, role, variant, vocabulary, wire } from '../codegen/src/dsl/dsl-authoring.ts';

const flag = (word: string) => optional(field(word, word));
const staticAsync = () => choice(seq(flag('static'), flag('async')), seq(flag('async'), flag('static')));

const isStringRule = (rule: GrammarRule): rule is StringRule => rule.type === 'STRING';
const isChoiceOfStrings = (rule: GrammarRule | undefined): rule is ChoiceRule<readonly StringRule[]> => rule?.type === 'CHOICE' && rule.members.every(isStringRule);
const isTokenRule = (rule: GrammarRule | undefined): rule is TokenRule => rule?.type === 'TOKEN';

const upstreamRules = baseRulesOf<GrammarRule>(base);
const identifierToken = upstreamRules?._identifier_token;
if (!isTokenRule(identifierToken)) throw new Error("C#'s upstream _identifier_token is no longer a token");
const reservedIdentifier = upstreamRules?._reserved_identifier;
if (!isChoiceOfStrings(reservedIdentifier)) throw new Error("C#'s upstream _reserved_identifier is no longer a choice of keywords");
const CONTEXTUAL_KEYWORDS = reservedIdentifier.members.map((member) => member.value);
const RESERVED_KEYWORDS = ['abstract', 'as', 'base', 'bool', 'break', 'byte', 'case', 'catch', 'char', 'checked', 'class', 'const', 'continue', 'decimal', 'default', 'delegate', 'do', 'double', 'else', 'enum', 'event', 'explicit', 'extern', 'false', 'finally', 'fixed', 'float', 'for', 'foreach', 'goto', 'if', 'implicit', 'in', 'int', 'interface', 'internal', 'is', 'lock', 'long', 'namespace', 'new', 'null', 'object', 'operator', 'out', 'override', 'params', 'private', 'protected', 'public', 'readonly', 'ref', 'return', 'sbyte', 'sealed', 'short', 'sizeof', 'stackalloc', 'static', 'string', 'struct', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'uint', 'ulong', 'unchecked', 'unsafe', 'ushort', 'using', 'virtual', 'void', 'volatile', 'while'];

const IDENTIFIER_PRODUCTION = 'C# Identifiers: an available_identifier is an identifier_or_keyword that is not a keyword, and only a verbatim `@` prefix makes a keyword a name';

const RESERVED_KEYWORD_WITNESSES = [
	{ text: 'class C { void F() { int class = 1; } }\n', form: ['class'], kind: 'identifier', production: IDENTIFIER_PRODUCTION }
] as const;

const OPTIONAL_SEMICOLON = "C# record_body: '{' class_member_declaration* '}' ';'?, and the same optional `;` after the body of a class, struct, interface, enum and namespace; white space may stand before it as before any token";

const TYPE_SEMICOLON_WITNESSES = [
	{ text: 'namespace N { class C { } ; }\n', form: [{ symbol: '_class_declaration_initializer' }, { symbol: 'declaration_list' }, ';'], kind: 'class_declaration', production: OPTIONAL_SEMICOLON },
	{ text: 'namespace N { interface I { }\n; }\n', form: [{ symbol: '_interface_declaration_initializer' }, { symbol: 'declaration_list' }, ';'], kind: 'interface_declaration', production: OPTIONAL_SEMICOLON }
] as const;

const ENUM_SEMICOLON_WITNESSES = [
	{ text: 'namespace N { enum E { A } ; }\n', form: [{ symbol: '_enum_declaration_initializer' }, { symbol: 'enum_member_declaration_list' }, ';'], kind: 'enum_declaration', production: OPTIONAL_SEMICOLON }
] as const;

const NAMESPACE_SEMICOLON_WITNESSES = [
	{ text: 'namespace N { namespace M { } ; }\n', form: ['namespace', { symbol: '_name' }, { symbol: 'declaration_list' }, ';'], kind: 'namespace_declaration', production: OPTIONAL_SEMICOLON }
] as const;

const withOptionalSemicolon = (declaration: GrammarRule) => prec.right(seq(declaration, optional(field('terminator', ';'))));

const identifierOrContextualKeyword: ReplacingFn = (_$, member) => replaceSymbols(member, (name) => (name === 'identifier' ? '_identifier' : name)) as RuntimeRule;

const realExponent = () => seq(field('marker', choice('e', 'E')), field('exponent_sign', optional(choice('-', '+'))), field('exponent', /[0-9][0-9_]*/));

export default grammar(enrich(base), wire({
	resolutions,
	word: ($) => $.identifier,
	externals: ($, previous) => {
		role($._optional_semi, 'sentinel');
		return previous;
	},
	reserved: { global: reauthored('accepts-invalid-syntax', RESERVED_KEYWORD_WITNESSES, () => RESERVED_KEYWORDS) },
	options: {
		indent: preference('    '),
		body: { before: preference('indent'), after: preference('dedent') },
		gap: { separator: preference('newline') },
		_: {
			...sharedPunctuation,
		},
		prefix_unary_expression: { '"!"/after': preference('tight'), '"&"/after': preference('tight'), '"+"/after': preference('tight'), '"++"/after': preference('tight'), '"-"/after': preference('tight'), '"--"/after': preference('tight'), '"^"/after': preference('tight'), '"~"/after': preference('tight'),  },
		postfix_unary_expression: { '"!"/before': preference('tight'), '"++"/before': preference('tight'), '"--"/before': preference('tight') },
		type_argument_list: { before: preference('tight'), '"<"/after': preference('tight'), '">"/before': preference('tight') },
		block: { before: preference('newline') },
		declaration_list: { before: preference('newline') },
		for_statement: { '"("/before': preference('space') },
		if_statement: { '"("/before': preference('space'), '"else"/before': preference('newline') },
		foreach_statement: { '"("/before': preference('space') },
		while_statement: { '"("/before': preference('space') },
		do_statement: { '"("/before': preference('space') },
		switch_statement: { '"("/before': preference('space') },
		lock_statement: { '"("/before': preference('space') },
		using_statement: { '"("/before': preference('space') },
		fixed_statement: { '"("/before': preference('space') },
		implicit_object_creation_expression: { '"new"/after': preference('tight') },
		array_rank_specifier: { before: preference('tight') },
		bracketed_argument_list: { before: preference('tight') },
		nullable_type: { '"?"/before': preference('tight') },
		argument: { '":"/before': preference('tight') },
		class_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		struct_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		interface_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		record_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		enum_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		method_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		constructor_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		property_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		field_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		event_field_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		indexer_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		operator_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		delegate_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		implicit_array_creation_expression: { '"new"/after': preference('tight') },
		preproc_define: { before: preference('newline') },
		preproc_elif: { before: preference('newline') },
		preproc_elif_in_attribute_list: { before: preference('newline') },
		preproc_elif_in_enum_member_declaration: { before: preference('newline') },
		preproc_elif_in_expression: { before: preference('newline') },
		preproc_elif_in_top_level: { before: preference('newline') },
		preproc_else: { before: preference('newline'), '"#else"/after': preference('newline') },
		preproc_else_in_attribute_list: { before: preference('newline'), '"#else"/after': preference('newline') },
		preproc_else_in_enum_member_declaration: { before: preference('newline'), '"#else"/after': preference('newline') },
		preproc_else_in_expression: { before: preference('newline'), '"#else"/after': preference('newline') },
		preproc_else_in_top_level: { before: preference('newline'), '"#else"/after': preference('newline') },
		preproc_endregion: { before: preference('newline') },
		preproc_error: { before: preference('newline') },
		preproc_if: { before: preference('newline'), '"#endif"/before': preference('newline'), after: preference('newline') },
		preproc_if_in_attribute_list: { before: preference('newline'), '"#endif"/before': preference('newline'), after: preference('newline') },
		preproc_if_in_enum_member_declaration: { before: preference('newline'), '"#endif"/before': preference('newline'), after: preference('newline') },
		preproc_if_in_expression: { before: preference('newline'), '"#endif"/before': preference('newline'), after: preference('newline') },
		preproc_if_in_top_level: { before: preference('newline'), '"#endif"/before': preference('newline'), after: preference('newline') },
		preproc_line: { before: preference('newline') },
		preproc_nullable: { before: preference('newline') },
		preproc_pragma: { before: preference('newline') },
		preproc_region: { before: preference('newline') },
		preproc_undef: { before: preference('newline') },
		preproc_warning: { before: preference('newline') },
		record_base_primary_constructor: { 'name:/start': preference('tight') },
		type_parameter_list: { before: preference('tight'), '"<"/after': preference('tight'), '">"/before': preference('tight') },
		binary_expression: { 'operator:/after': preference('space') },
		assignment_expression: { 'operator:/after': preference('space') },
		variable_declarator: { '"="/after': preference('space') },
		lambda_expression: { '"=>"/after': preference('space') },
		switch_expression_arm: { '"=>"/after': preference('space') },
		arrow_expression_clause: { '"=>"/after': preference('space') },
		conditional_expression: { '"?"/after': preference('space'), '":"/after': preference('space') },
		return_statement: { '"return"/after': preference('space') },
		cast_expression: { '")"/after': preference('tight') },
		bracketed_parameter_list: { before: preference('tight') },
		destructor_declaration: { '"~"/after': preference('tight') },
		catch_clause: { before: preference('newline') },
		finally_clause: { before: preference('newline') },
		catch_filter_clause: { '"("/before': preference('space') },
		switch_body: { before: preference('newline') },
		switch_section: { '":"/before': preference('tight'), '":"/after': preference('newline') },
		conditional_access_expression: { '"?"/before': preference('tight') },
		range_expression: { '".."/before': preference('tight'), '".."/after': preference('tight') },
		labeled_statement: { '":"/before': preference('tight'), '":"/after': preference('newline') },
		enum_member_declaration_list: { before: preference('newline') },
		enum_member_declaration_list_elements: { '_/separator/","/after': preference('newline') },
		constructor_initializer: { '"base"/after': preference('tight'), '"this"/after': preference('tight') },
		declaration_list_body_with_body: { 'terminator:': preference('blank') },
		enum_declaration_with_body: { 'terminator:': preference('blank') },
		namespace_declaration: { 'terminator:': preference('blank') },
		_labels: {
			'switch_body/switch_section:/separator': 'gap/separator',
			'switch_section/statements:/separator': 'gap/separator',
			'enum_member_declaration_list/"{"/after': 'body/before',
			'enum_member_declaration_list/"}"/before': 'body/after',
			'block/"{"/after': 'body/before',
			'block/"}"/before': 'body/after',
			'declaration_list/"{"/after': 'body/before',
			'declaration_list/"}"/before': 'body/after',
			'switch_body/"{"/after': 'body/before',
			'switch_body/"}"/before': 'body/after',
			'block/statements:/separator': 'gap/separator',
			'compilation_unit/top_level_items:/separator': 'gap/separator',
			'declaration_list/declarations:/separator': 'gap/separator'
		}
	},
	expectDiagnostics: {
		'token-interior-unstructurable': ['identifier'],
		'unclassifiable-shape': ['interpolated_string_expression', 'lambda_expression', 'parameter', 'recursive_pattern'],
		'union-slot-routed-repeated': ['for_statement_conditions_initializer']
	},
	renderAs: (_$) => ({
		interpolation_regular_start: /\$+/,
		interpolation_verbatim_start: /@\$+|\$+@/,
		interpolation_raw_start: /\$+/,
		interpolation_start_quote: /"+/,
		interpolation_end_quote: /"+/,
		interpolation_open_brace: /\{+/,
		interpolation_close_brace: /\s*\}+/,
		interpolation_string_content: /[\s\S]+/,
		raw_string_start: /"{3,}/,
		raw_string_end: /"{3,}/,
		raw_string_content: /[\s\S]+/
	}),
	edits: {
		base_list: {
			'.': ($) => {
				const base = () => field('type', choice($.type, $.primary_constructor_base_type));
				return seq(':', base(), repeat(seq(',', base())));
			}
		},
		_bracketed_parameter_list_optional1: { '0/0/1': alias('parameter_array'), '1/0/1/0/1': alias('parameter_array') },
		pattern: { '(constant_pattern)': arm.default },
		statement: { '(expression_statement)': arm.default },
		switch_statement: { '1/0': variant('parenthesized'), '1/1': variant('tuple') },
		type_parameter_constraint: { 0: variant('class'), 1: variant('struct'), 2: variant('notnull'), 3: variant('unmanaged'), '*': variant('', { default: true }) },
		real_literal: {
			'0/0/0': field('integer'),
			'0/0/2': field('fraction'),
			'0/0/3/0': realExponent(),
			'1/0/1': field('fraction'),
			'1/0/2/0': realExponent(),
			'2/0/0': field('integer'),
			'2/0/1': realExponent(),
			'3/0/0': field('integer')
		},
		argument: { '0/0/0/0': identifierOrContextualKeyword, 1: field('modifier') },
		character_literal: { 2: token.immediate("'") },
		preproc_nullable: { 1: field('setting'), 2: field('target') },
		preproc_line: { '1/3/1': field('start_line'), '1/3/3': field('start_character'), '1/3/7': field('end_line'), '1/3/9': field('end_character'), '1/3/11/0': field('character_offset') },
		preproc_pragma: { '1/0/2/0/0/0': identifierOrContextualKeyword, '1/0/2/0/1/0/1/0': identifierOrContextualKeyword, '1/1/1': field('file_name'), '1/1/2': field('guid'), '1/1/3': field('checksum') },
		enum_declaration: { '1/0': variant('with_body'), '1/1': variant('without_body') },
		_declaration_list_body: { 0: variant('with_body'), 1: variant('without_body') },
		class_declaration: { 1: field('declaration_list_body') },
		interface_declaration: { 1: field('declaration_list_body') },
		record_declaration: { 1: field('declaration_list_body') },
		struct_declaration: { 1: field('declaration_list_body') },
		type_argument_list: { '1/0': variant('unbound'), '1/1': variant('bound') },
		record_base: { 0: variant('names'), 1: variant('primary_constructor') },
		_join_header: [{ 1: identifierOrContextualKeyword }, { 1: field('name'), 3: field('source') }],
		_join_body: { 1: field('left'), 3: field('right') },
		_anonymous_object_member_declarator: [{ '0/0': identifierOrContextualKeyword }, { '0/0': field('name'), '0/2': field('value') }],
		_parenthesized_pattern_with_designation: { 1: field('pattern') },
		using_directive: [
			{ 1: () => seq('using', flag('static'), flag('unsafe')), '2/0': ($) => seq(field('name', $._identifier), '=', $.type), '2/1': ($) => $._name },
			{ '2/0': variant('alias') }
		],
		_lambda_expression_init: { '.': ($) => seq(field('attribute_lists', repeat($._attribute_list)), staticAsync(), optional(field('type', $.type)), field('parameters', $._lambda_parameters)) },
		recursive_pattern: {
			'.': ($) => {
				const positional = () => field('positional_pattern_clause', $.positional_pattern_clause);
				const property = () => field('property_pattern_clause', $.property_pattern_clause);
				const designation = () => $._variable_designation;
				return choice(
					seq(field('type', prec.dynamic(1, $._name)), positional(), optional(property()), designation()),
					seq(field('type', prec.dynamic(-1, $._name)), positional(), optional(property())),
					seq(field('positional_pattern_clause', prec.dynamic(1, $.positional_pattern_clause)), designation()),
					positional(),
					seq(field('type', $.type), positional(), optional(property()), designation()),
					seq(field('type', $.type), positional(), optional(property())),
					seq(field('type', $.type), property(), designation()),
					seq(field('type', $.type), property()),
					seq(positional(), property(), designation()),
					seq(positional(), property()),
					seq(property(), designation()),
					property()
				);
			}
		},
		order_by_clause: { '.': ($) => seq('orderby', field('orderings', seq($.ordering, repeat(seq(',', $.ordering))))) },
		anonymous_method_expression: { '.': ($) => seq(staticAsync(), 'delegate', optional(field('parameters', $.parameter_list)), field('block', $.block)) },
		parameter: {
			'2/0': identifierOrContextualKeyword,
			1: ($) => {
				const mode = () => optional(field('mode', prec.dynamic(2, choice('ref', $.ref_readonly, 'out', 'in'))));
				return seq(choice(seq(flag('this'), optional(field('scoped', prec.dynamic(1, 'scoped'))), mode()), seq(mode(), flag('this'))), optional(field('type', $.type)));
			}
		},
		switch_section: { '0/0/1/1/0': ($) => prec.dynamic(1, $.pattern) },
		extern_alias_directive: { '2/0': identifierOrContextualKeyword },
		attribute_argument: { '0/0/0/0': identifierOrContextualKeyword },
		_class_declaration_initializer: { '3/0': identifierOrContextualKeyword },
		_struct_declaration_initializer: { '4/0': identifierOrContextualKeyword },
		_enum_declaration_initializer: { '3/0': identifierOrContextualKeyword },
		enum_member_declaration: { '1/0': identifierOrContextualKeyword },
		_interface_declaration_initializer: { '3/0': identifierOrContextualKeyword },
		_delegate_declaration_initializer: { '4/0': identifierOrContextualKeyword },
		_record_declaration_initializer: { '4/0': identifierOrContextualKeyword },
		type_parameter: { '2/0': identifierOrContextualKeyword },
		type_parameter_constraints_clause: { 1: identifierOrContextualKeyword },
		_constructor_declaration_initializer: { '2/0': identifierOrContextualKeyword },
		destructor_declaration: { '3/0': identifierOrContextualKeyword },
		method_declaration: { '4/0': identifierOrContextualKeyword },
		event_declaration: { '5/0': identifierOrContextualKeyword },
		accessor_declaration: { '2/0/5': identifierOrContextualKeyword },
		property_declaration: { '4/0': identifierOrContextualKeyword },
		_parameter_array: { '3/0': identifierOrContextualKeyword },
		tuple_pattern: { '1/0/0/0': ($) => $._identifier },
		variable_declarator: { '0/0/0': identifierOrContextualKeyword },
		using_variable_declarator: { '0/0': identifierOrContextualKeyword },
		qualified_identifier: { 0: identifierOrContextualKeyword, '1/0/1': identifierOrContextualKeyword },
		alias_qualified_name: { '0/0': identifierOrContextualKeyword },
		_simple_name: { 0: identifierOrContextualKeyword },
		generic_name: { 0: identifierOrContextualKeyword },
		calling_convention: { '1/1/0/1/0': identifierOrContextualKeyword, '1/1/0/1/1/0/1': identifierOrContextualKeyword },
		tuple_element: { '1/0/0': identifierOrContextualKeyword },
		catch_declaration: { '2/0/0': identifierOrContextualKeyword },
		_foreach_statement_initializer: { '3/0/1/0/0': identifierOrContextualKeyword },
		labeled_statement: { 0: identifierOrContextualKeyword },
		_local_function_declaration: { '3/0': identifierOrContextualKeyword },
		subpattern: { '0/0/1/0': identifierOrContextualKeyword },
		_variable_designation: { '2/0': identifierOrContextualKeyword },
		from_clause: { '2/0': identifierOrContextualKeyword },
		_query_body: { '1/0/0/1': identifierOrContextualKeyword },
		join_into_clause: { 1: identifierOrContextualKeyword },
		let_clause: { 1: identifierOrContextualKeyword },
		_lambda_parameters: { 1: ($) => $._identifier },
		declaration_expression: { '1/0': identifierOrContextualKeyword },
		with_initializer: { 0: identifierOrContextualKeyword },
		_preproc_expression: { 0: identifierOrContextualKeyword },
		// The extras' `\s` also matches `\n`, so the lexer reads a whole run of
		// line breaks as this directive end; the rule says what the lexer reads.
		preproc_if_text2: { '.': /\n+/ }
	},
	rules: {
		_identifier: vocabulary(($) => choice($.identifier, ...CONTEXTUAL_KEYWORDS.map((keyword) => alias(keyword, $.identifier)))),
		identifier: reauthored('alias-shape', () => identifierToken),
		_declaration_list_body: reauthored('rejects-valid-syntax', TYPE_SEMICOLON_WITNESSES, ($) => choice(withOptionalSemicolon(field('body', $.declaration_list)), ';')),
		enum_declaration: reauthored('rejects-valid-syntax', ENUM_SEMICOLON_WITNESSES, ($) =>
			seq($._enum_declaration_initializer, choice(withOptionalSemicolon(field('body', $.enum_member_declaration_list)), ';'))
		),
		namespace_declaration: reauthored('rejects-valid-syntax', NAMESPACE_SEMICOLON_WITNESSES, ($) =>
			withOptionalSemicolon(seq('namespace', field('name', $._name), field('body', $.declaration_list)))
		),
		ref_readonly: vocabulary(() => seq('ref', 'readonly')),
		ordering: vocabulary(($) =>
			refine(seq(field('expression', $.expression), optional(field('direction', choice('ascending', 'descending')))), {
				ascending: { 'direction:': 'ascending' },
				descending: { 'direction:': 'descending' }
			})
		)
	}
}));
