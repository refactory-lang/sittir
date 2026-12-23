/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.sittir/resolutions.json' with { type: 'json' };
import { baseRulesOf } from '../codegen/src/dsl/shared.ts';
import { replaceSymbols } from '../codegen/src/dsl/rule-patterns.ts';
import type { ReplacingFn } from '@sittir/model/transform';
import type { ChoiceRule, GrammarRule, StringRule, TokenRule } from '@sittir/model/grammar-json';
import type { RuntimeRule } from '@sittir/model/runtime-shapes';
import type { AuthoringRule } from '../codegen/src/grammar-shapes/authoring-rule.ts';
import type { WitnessFormItem } from '../codegen/src/dsl/primitives/rule-cause.ts';
import { alias, edit, enrich, field, prec, preference, reauthored, refine, variant, vocabulary, wire } from '../codegen/src/dsl/dsl-authoring.ts';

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

const RANK = { unary: 17, range: 16, relational: 10, patternNot: 9, assignment: 2 } as const;
const DECISIVE = 20;
const expressionSymbol = { symbol: 'expression' } as const;
const CONDITIONAL_ACCESS_MISREAD = [
	{ text: 'x = a == b?.c;\n', form: [expressionSymbol, '?', { symbol: 'member_binding_expression' }], kind: 'conditional_access_expression', nodeText: 'b?.c' },
	{ text: 'x = !a?.b;\n', form: [expressionSymbol, '?', { symbol: 'member_binding_expression' }], kind: 'conditional_access_expression', nodeText: 'a?.b' }
] as const;
const primaryOperand = (kind: string, rest: readonly WitnessFormItem[], text: string) =>
	[{ text, form: [{ symbol: 'switch_expression' }, ...rest], kind, production: `C# ${kind}: its operand is a primary_expression, and a switch expression is none` }] as const;
const INVOCATION_OPERAND = primaryOperand('invocation_expression', [{ symbol: 'argument_list' }], 'x = a switch { 1 => 2 }();\n');
const ELEMENT_ACCESS_OPERAND = primaryOperand('element_access_expression', [{ symbol: 'bracketed_argument_list' }], 'x = a switch { 1 => 2 }[0];\n');
const MEMBER_ACCESS_OPERAND = primaryOperand('member_access_expression', ['.', { symbol: 'identifier' }], 'x = a switch { 1 => 2 }.b;\n');
const POSTFIX_OPERAND = primaryOperand('postfix_unary_expression', ['!'], 'x = a switch { 1 => 2 }!;\n');
const MEMBER_SHIFT_MISREAD = [{ text: 'x = a.f < b >> c;\n', form: [expressionSymbol, '>>', expressionSymbol], kind: 'binary_expression', nodeText: 'b >> c' }] as const;
const BINDING_SHIFT_MISREAD = [{ text: 'x = a?.f < b >> c;\n', form: [expressionSymbol, '>>', expressionSymbol], kind: 'binary_expression', nodeText: 'b >> c' }] as const;
const GENERIC_NAME_MISREAD = [
	{ text: 'x = i < n >> 1;\n', form: [expressionSymbol, '>>', expressionSymbol], kind: 'binary_expression', nodeText: 'n >> 1' },
	{ text: 'x = i < n >= m;\n', form: [expressionSymbol, '<', expressionSymbol], kind: 'binary_expression', nodeText: 'i < n' }
] as const;
const RANGE_ORDER_MISREAD = [{ text: 'x = a..b..c;\n', form: [expressionSymbol, '..', expressionSymbol], kind: 'range_expression', nodeText: 'a..b' }] as const;
const DEREFERENCE_OPERAND = [
	{ text: 'x = *(int*)p;\n', form: ['*', { symbol: 'cast_expression' }], kind: 'prefix_unary_expression' },
	{ text: 'x = *-a;\n', form: ['*', { symbol: 'prefix_unary_expression' }], kind: 'prefix_unary_expression' }
] as const;
const ASSIGNMENT_TARGET = [
	{ text: '*(int*)p = 5;\n', form: [expressionSymbol, '=', expressionSymbol], kind: 'assignment_expression' },
	{ text: 'a?.b = c;\n', form: [expressionSymbol, '=', expressionSymbol], kind: 'assignment_expression' }
] as const;
const LIST_PATTERN_WITNESSES = [
	{ text: 'y = x is [.., 1];\n', form: ['[', '..', ',', { symbol: 'pattern' }, ']'], kind: 'list_pattern' },
	{ text: 'y = x is [1, .. var z];\n', form: ['[', { symbol: 'pattern' }, ',', '..', { symbol: 'pattern' }, ']'], kind: 'list_pattern' },
	{ text: 'y = x switch { [1] when z => 1 };\n', form: ['[', { symbol: 'pattern' }, ']'], kind: 'list_pattern' }
] as const;
const CONSTANT_PATTERN_MISREAD = [
	{ text: 'y = x is Foo && z;\n', form: [expressionSymbol, 'is', { symbol: 'pattern' }], kind: 'is_pattern_expression', nodeText: 'x is Foo' },
	{ text: 'y = x is not null || z;\n', form: [expressionSymbol, 'is', { symbol: 'pattern' }], kind: 'is_pattern_expression', nodeText: 'x is not null' }
] as const;
const RELATIONAL_PATTERN_MISREAD = [{ text: 'y = x is > 5 && z;\n', form: [expressionSymbol, 'is', { symbol: 'pattern' }], kind: 'is_pattern_expression', nodeText: 'x is > 5' }] as const;
const IS_TYPE_MISREAD = [{ text: 'y = x is A switch { 1 => 2 };\n', form: [expressionSymbol, 'switch', { symbol: '_switch_expression_body' }], kind: 'switch_expression', nodeText: 'A switch { 1 => 2 }' }] as const;
const TYPE_PATTERN_MISREAD = [{ text: 'y = x is not A switch { 1 => 2 };\n', form: [expressionSymbol, 'switch', { symbol: '_switch_expression_body' }], kind: 'switch_expression', nodeText: 'A switch { 1 => 2 }' }] as const;
const PATTERN_NOT_MISREAD = [{ text: 'y = x is not null and Foo;\n', form: ['not', { symbol: 'pattern' }], kind: 'negated_pattern', nodeText: 'not null' }] as const;
const ARGUMENT_MISREAD = [
	{ text: 'f(a * b);\n', form: [expressionSymbol, '*', expressionSymbol], kind: 'binary_expression', nodeText: 'a * b' },
	{ text: 'f(a < b, c > d);\n', form: [expressionSymbol, '<', expressionSymbol], kind: 'binary_expression', nodeText: 'a < b' }
] as const;
const TUPLE_TYPE_MISREAD = [
	{ text: 'switch (x) { case List<(int a, string b)> y: break; }\n', form: [expressionSymbol, '<', expressionSymbol], kind: 'declaration_pattern', nodeText: 'List<(int a, string b)> y' }
] as const;
const TUPLE_ITEM_MISREAD = [{ text: 'x = (a * b, c);\n', form: [expressionSymbol, '*', expressionSymbol], kind: 'binary_expression', nodeText: 'a * b' }] as const;
const CAST_MISREAD = [
	{ text: 'x = (a) - b;\n', form: [expressionSymbol, '-', expressionSymbol], kind: 'binary_expression', nodeText: '(a) - b' },
	{ text: 'x = (a) && b;\n', form: [expressionSymbol, '&&', expressionSymbol], kind: 'binary_expression', nodeText: '(a) && b' }
] as const;
const PATTERN_OPERAND_MISREAD = [{ text: 'y = x is A<B> && z;\n', form: [expressionSymbol, '&&', expressionSymbol], kind: 'is_expression', nodeText: 'x is A<B>' }] as const;
const COLLECTION_MISREAD = [{ text: 'x = (a)[b];\n', form: [expressionSymbol, { symbol: 'bracketed_argument_list' }], kind: 'element_access_expression', nodeText: '(a)[b]' }] as const;

const identifierOrContextualKeyword: ReplacingFn = (_$, member) => replaceSymbols(member, (name) => (name === 'identifier' ? '_identifier' : name)) as RuntimeRule;

const realExponent = () => seq(field('marker', choice('e', 'E')), field('exponent_sign', optional(choice('-', '+'))), field('exponent', /[0-9][0-9_]*/));

export default grammar(enrich(base), wire({
	resolutions,
	word: ($) => $.identifier,
	reserved: { global: reauthored('accepts-invalid-syntax', RESERVED_KEYWORD_WITNESSES, () => RESERVED_KEYWORDS) },
	options: { indent: preference('    ') },
	expectDiagnostics: {
		'token-interior-unstructurable': ['identifier'],
		'unclassifiable-shape': ['interpolated_string_expression', 'lambda_expression', 'parameter', 'recursive_pattern'],
		'union-slot-routed-repeated': ['for_statement_conditions_initializer']
	},
	renderAs: (_$) => ({
		_optional_semi: string(';'),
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
		_bracketed_parameter_list_optional1: { '0/0/1': alias('parameter_array'), '1/0/1/0/1': alias('parameter_array') },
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
		argument: { '0/0/0/0': identifierOrContextualKeyword },
		object_creation_expression: { 'arguments:': ($) => optional(prec.dynamic(DECISIVE, $.argument_list)), 'initializer:': ($) => optional(prec.dynamic(DECISIVE, $.initializer_expression)) },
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
		parenthesized_pattern: { '.': (_$, original) => prec.dynamic(1, original as AuthoringRule) },
		list_pattern_elements: { '.': (_$, original) => prec.right(RANK.unary + 1, original as AuthoringRule), 'item:': ($) => choice($.pattern, $.slice_pattern, '..') },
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
		variable_declarator: { '0/0/0': identifierOrContextualKeyword, '0/1': (_$, original) => prec.dynamic(-2, original as AuthoringRule) },
		implicit_type: { '.': () => prec.dynamic(3, 'var') },
		using_variable_declarator: { '0/0': identifierOrContextualKeyword },
		qualified_identifier: { 0: identifierOrContextualKeyword, '1/0/1': identifierOrContextualKeyword },
		alias_qualified_name: { '0/0': identifierOrContextualKeyword },
		_simple_name: { 0: identifierOrContextualKeyword },
		generic_name: { 0: identifierOrContextualKeyword },
		calling_convention: { '1/1/0/1/0': identifierOrContextualKeyword, '1/1/0/1/1/0/1': identifierOrContextualKeyword },
		tuple_element: { '1/0/0': identifierOrContextualKeyword },
		catch_declaration: { '2/0/0': identifierOrContextualKeyword },
		_foreach_statement_initializer: { '3/0/1/0/0': identifierOrContextualKeyword, '3/1': ($) => field('left', prec.dynamic(-DECISIVE, $.expression)) },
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
		_simple_name_expression: vocabulary(($) => choice($._identifier, prec.dynamic(-1, $.generic_name))),
		_primary_expression: vocabulary({ serves: 'conditional_access_expression' }, ($) =>
			choice(
				'base',
				'this',
				$._simple_name_expression,
				$.literal,
				$.interpolated_string_expression,
				$.parenthesized_expression,
				alias($._parenthesized_lvalue_expression, $.parenthesized_lvalue_expression),
				$.tuple_expression,
				$.member_access_expression,
				$.conditional_access_expression,
				$.invocation_expression,
				$.element_access_expression,
				$.postfix_unary_expression,
				$.object_creation_expression,
				$.implicit_object_creation_expression,
				$.anonymous_object_creation_expression,
				$.array_creation_expression,
				$.implicit_array_creation_expression,
				$.stackalloc_expression,
				$.implicit_stackalloc_expression,
				$.collection_expression,
				$.anonymous_method_expression,
				$.checked_expression,
				$.default_expression,
				$.sizeof_expression,
				$.typeof_expression,
				$.makeref_expression,
				$.reftype_expression,
				$.refvalue_expression
			)
		),
		conditional_access_expression: reauthored('misreads-valid-syntax', CONDITIONAL_ACCESS_MISREAD, ($, original) =>
			edit(original.content, { 'condition:': $._primary_expression })
		),
		invocation_expression: reauthored('accepts-invalid-syntax', INVOCATION_OPERAND, ($, original) =>
			edit(original.content, { 'function:': choice($._primary_expression, prec.dynamic(DECISIVE, choice($.generic_name, $.member_access_expression, $.conditional_access_expression))) })
		),
		element_access_expression: reauthored('accepts-invalid-syntax', ELEMENT_ACCESS_OPERAND, ($, original) =>
			edit(original.content, { 'expression:': choice($._primary_expression, prec.dynamic(DECISIVE, $.generic_name)) })
		),
		member_access_expression: reauthored(
			[
				['accepts-invalid-syntax', MEMBER_ACCESS_OPERAND],
				['misreads-valid-syntax', MEMBER_SHIFT_MISREAD]
			],
			($, original) =>
				edit(original.content, { 'expression:': choice($._primary_expression, $.predefined_type, $._name), 'name:': $._simple_name_expression })
		),
		member_binding_expression: reauthored('misreads-valid-syntax', BINDING_SHIFT_MISREAD, ($, original) =>
			edit(original, { 'name:': $._simple_name_expression })
		),
		postfix_unary_expression: reauthored('accepts-invalid-syntax', POSTFIX_OPERAND, ($, original) => edit(original.content, { 'expression:': $._primary_expression })),
		lvalue_expression: reauthored('misreads-valid-syntax', GENERIC_NAME_MISREAD, ($) =>
			choice(
				'this',
				$.member_access_expression,
				$.tuple_expression,
				$._simple_name_expression,
				$.element_access_expression,
				alias($._pointer_indirection_expression, $.pointer_indirection_expression),
				alias($._parenthesized_lvalue_expression, $.parenthesized_lvalue_expression)
			)
		),
		range_expression: reauthored('misreads-valid-syntax', RANGE_ORDER_MISREAD, ($, original) => {
			const [start, dots, end] = original.content.members;
			return prec(RANK.range, seq(start, prec.right(RANK.unary, seq(dots, end))));
		}),
		_pointer_indirection_expression: reauthored('rejects-valid-syntax', DEREFERENCE_OPERAND, ($) => prec.right(RANK.unary, seq('*', $.expression))),
		assignment_expression: reauthored('rejects-valid-syntax', ASSIGNMENT_TARGET, ($, original) =>
			prec.right(RANK.assignment, edit(original, { 'left:': choice($.expression, prec.dynamic(-DECISIVE, $.binary_expression), alias($.bracketed_argument_list, $.element_binding_expression)) }))
		),
		list_pattern: reauthored('rejects-valid-syntax', LIST_PATTERN_WITNESSES, (_$, original) => original.content),
		slice_pattern: vocabulary(($) => seq('..', field('pattern', $.pattern))),
		constant_pattern: reauthored('misreads-valid-syntax', CONSTANT_PATTERN_MISREAD, ($) => prec.left(RANK.relational, field('expression', $.expression))),
		relational_pattern: reauthored('misreads-valid-syntax', RELATIONAL_PATTERN_MISREAD, (_$, original) => prec.left(RANK.relational, original)),
		is_expression: reauthored('misreads-valid-syntax', IS_TYPE_MISREAD, (_$, original) => prec(RANK.relational, prec.dynamic(-1, original.content))),
		type_pattern: reauthored('misreads-valid-syntax', TYPE_PATTERN_MISREAD, (_$, original) => prec.dynamic(-1, original.content)),
		negated_pattern: reauthored('misreads-valid-syntax', PATTERN_NOT_MISREAD, (_$, original) => prec(RANK.patternNot, original)),
		argument: reauthored('misreads-valid-syntax', ARGUMENT_MISREAD, ($, original) => {
			const [name] = original.content.members;
			return prec(1, seq(name, optional(field('modifier', choice('ref', prec.dynamic(3 * DECISIVE, 'out'), 'in'))), choice($.expression, prec(-1, prec.dynamic(-2 * DECISIVE, $.declaration_expression)))));
		}),
		declaration_expression: reauthored('misreads-valid-syntax', TUPLE_ITEM_MISREAD, (_$, original) => prec.dynamic(DECISIVE, original.content)),
		pointer_type: reauthored('misreads-valid-syntax', TUPLE_ITEM_MISREAD, (_$, original) => prec.dynamic(-2, original)),
		tuple_element: reauthored('misreads-valid-syntax', TUPLE_TYPE_MISREAD, (_$, original) => prec.dynamic(2, original)),
		tuple_expression: reauthored('misreads-valid-syntax', TUPLE_ITEM_MISREAD, ($, original) =>
			edit(original, { 'argument:': choice($.argument, prec.dynamic(1 - DECISIVE, $.declaration_expression)) })
		),
		binary_expression: reauthored('misreads-valid-syntax', PATTERN_OPERAND_MISREAD, ($, original) =>
			choice(
				...original.members.map((arm: ChoiceRule['members'][number]) => {
					if (arm.type !== 'PREC_LEFT' || Number(arm.value) < RANK.relational) return arm;
					return edit(arm, { 'left:': choice($.expression, prec.dynamic(-DECISIVE, choice($.is_expression, $.is_pattern_expression))) });
				})
			)
		),
		cast_expression: reauthored('misreads-valid-syntax', CAST_MISREAD, ($, original) =>
			edit(original, {
				'value:': choice($.expression, prec.dynamic(-2, choice($.prefix_unary_expression, alias($._pointer_indirection_expression, $.pointer_indirection_expression), $.range_expression)))
			})
		),
		collection_expression: reauthored('misreads-valid-syntax', COLLECTION_MISREAD, (_$, original) => prec.dynamic(-2, original)),
		_identifier: vocabulary(($) => choice($.identifier, ...CONTEXTUAL_KEYWORDS.map((keyword) => alias(keyword, $.identifier)))),
		identifier: reauthored('alias-shape', () => identifierToken),
		ref_readonly: vocabulary(() => seq('ref', 'readonly')),
		ordering: vocabulary(($) =>
			refine(seq(field('expression', $.expression), optional(field('direction', choice('ascending', 'descending')))), {
				ascending: { 'direction:': 'ascending' },
				descending: { 'direction:': 'descending' }
			})
		)
	}
}));
