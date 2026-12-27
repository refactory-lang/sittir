// Generated from bindings.scm and the vocabulary by `pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --write`. Do not edit.
/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import sittir from './grammar.sittir.ts';
import { alias, copy, edit, enrich, field, merge, wire } from '../codegen/src/dsl/dsl-authoring.ts';
export const hash = '35edc5c84089873effd16144404ac16bb4507038d9fcf7e19d367fa1ef4f65e2';

export const renames = {
	module: 'file',
	function_definition: 'function_declaration',
	class_definition: 'class_declaration',
	typed_parameter: 'parameter_declaration',
	type_param_type_var: 'type_parameter_declaration',
	type_param_type_var_tuple: 'variadic_type_parameter_declaration',
	type_param_param_spec: 'parameters_type_parameter_declaration',
	assignment_untyped: 'variable_declaration',
	type_alias_statement: 'type_alias_declaration',
	for_statement: 'for_each_loop_statement',
	while_statement: 'while_loop_statement',
	raise_statement: 'throw_statement',
	import_from_statement: 'from_import_statement',
	with_statement: 'resource_statement',
	pass_statement: 'empty_statement',
	except_clause: 'catch_clause',
	case_clause: 'match_case_clause',
	with_item: 'resource_element',
	for_in_clause: 'for_comprehension_clause',
	if_clause: 'if_comprehension_clause',
	relative_import: 'relative_import_clause',
	aliased_import: 'specifier_import_declaration',
	wildcard_import: 'wildcard_import_clause',
	keyword_argument: 'named_argument',
	pair: 'pair_element',
	list_splat: 'spread_element',
	dictionary_splat: 'map_spread_element',
	parenthesized_list_splat: 'parenthesized_spread_element',
	call: 'call_expression',
	binary_operator: 'binary_expression',
	boolean_operator: 'logical_binary_expression',
	unary_operator: 'unary_expression',
	not_operator: 'not_unary_expression',
	augmented_assignment: 'compound_assignment_expression',
	named_expression: 'assignment_expression',
	attribute: 'member_expression',
	subscript: 'subscript_expression',
	slice: 'slice_expression',
	await: 'await_expression',
	yield: 'yield_expression',
	interpolation: 'interpolation_expression',
	list_comprehension: 'list_comprehension_expression',
	set_comprehension: 'set_comprehension_expression',
	dictionary_comprehension: 'map_comprehension_expression',
	generator_expression: 'generator_comprehension_expression',
	list: 'list_expression',
	tuple: 'tuple_expression',
	expression_list: 'bare_tuple_expression',
	set: 'set_expression',
	dictionary: 'map_expression',
	ellipsis: 'ellipsis_literal',
	format_specifier: 'format_interpolation_expression',
	type_conversion: 'conversion_interpolation_expression',
	union_pattern: 'or_pattern',
	dict_pattern: 'map_pattern',
	class_pattern: 'construct_pattern',
	keyword_pattern: 'field_struct_pattern',
	complex_pattern: 'arithmetic_pattern',
	generic_type: 'instantiation_type_expression',
	union_type: 'or_type_expression',
	splat_type: 'rest_type',
	string: 'string_literal',
	escape_sequence: 'escape_string_literal',
	concatenated_string: 'concatenated_string_literal',
	integer_decimal_plain: 'integer_number_literal',
	integer_decimal_long: 'big_integer_number_literal',
	integer_decimal_imaginary: 'imaginary_integer_number_literal',
	integer_hex_plain: 'hex_integer_number_literal',
	integer_binary_plain: 'binary_integer_number_literal',
	integer_octal_plain: 'octal_integer_number_literal',
	integer_hex_long: 'hex_big_integer_number_literal',
	integer_binary_long: 'binary_big_integer_number_literal',
	integer_octal_long: 'octal_big_integer_number_literal',
	float_point: 'float_number_literal',
	float_leading_point: 'leading_point_float_number_literal',
	float_scientific: 'scientific_float_number_literal',
	simple_pattern_negative: 'negative_number_literal',
	true: 'true_boolean_literal',
	false: 'false_boolean_literal',
	none: 'null_literal',
	comment: 'line_comment'
};

export default grammar(
	enrich(sittir),
	wire({
		generated: true,
		edits: {
			_simple_statements: { '0': field('statements') },
			_type_param_optional1: { '1': field('bounds') },
			aliased_import: { '0': field('export'), '2': field('name') },
			assignment_typed: { '0': field('name'), '1/3': field('value') },
			assignment_uninitialized: { '0': field('name') },
			assignment_untyped: { '0': field('name'), '1/1': field('value') },
			attribute: { '2': field('property') },
			call: { '0': field('callee') },
			case_pattern_list: { '0/0': field('elements'), '1/0/0': field('elements'), '2/0': field('elements') },
			class_definition: [
				{ '3': field('bases') },
				{
					'body:/(suite_block as suite_block_class_declaration)/(block as block_class_declaration)/(function_definition)':
						($, member) =>
							choice(
								alias(member, $.method_declaration),
								alias(
									edit(copy('function_definition'), { 'name:': alias('__init__', $.identifier) }),
									$.constructor_declaration
								)
							),
					'body:/(suite_block as suite_block_class_declaration)/(block as block_class_declaration)/(decorated_definition as decorated_definition_class_declaration)/definition:/(function_definition)':
						($, member) =>
							choice(
								alias(member, $.method_declaration),
								alias(
									edit(copy('function_definition'), { 'name:': alias('__init__', $.identifier) }),
									$.constructor_declaration
								)
							)
				}
			],
			class_pattern: { '0': field('type') },
			conditional_expression: { '0': field('consequence') },
			default_parameter: { '2': field('default') },
			dictionary_splat_pattern: [
				{ '1': field('pattern') },
				{
					'.': merge('map_spread_pattern', ['dictionary_splat_pattern', 'splat_pattern_dictionary'], {
						splat_pattern_dictionary: 'Case'
					})
				}
			],
			expression_list: { '0': field('elements'), '1/1/0/0/1': field('elements') },
			expression_statement_tuple: { '0': field('elements'), '1/0/1': field('elements') },
			for_in_clause: { '2': field('target'), '4': field('iterables') },
			for_statement: { '2': field('target'), '4': field('iterable') },
			generic_type: { '0': field('type') },
			import_from_statement: { '1': field('module') },
			interpolation: { '3/0': field('conversion'), '4/0': field('format_spec') },
			keyword_argument: { '0': field('parameter') },
			keyword_pattern: { '0': field('member'), '2': field('pattern') },
			list: { '1/0': field('elements') },
			list_pattern: { '1/0': field('elements') },
			list_splat_pattern: [
				{ '1': field('pattern') },
				{
					'.': merge('spread_pattern', ['list_splat_pattern', 'splat_pattern_list'], {
						list_splat_pattern: 'Assignable',
						splat_pattern_list: 'Case'
					})
				}
			],
			member_type: { '0': field('qualifier') },
			named_expression: { '0': field('left'), '2': field('right') },
			parenthesized_list_splat: { '1': field('expression') },
			pattern_list: [
				{ '0': field('elements'), '1/1/0/0/1': field('elements') },
				{
					'.': merge('bare_tuple_pattern', ['pattern_list', 'case_pattern_list'], {
						pattern_list: 'PatternElements',
						case_pattern_list: 'CaseElements'
					})
				}
			],
			print_statement_chevron: { '2/0': field('arguments') },
			print_statement_plain: { '1': field('arguments') },
			relative_import: { '1/0': field('module') },
			set: { '1': field('elements') },
			splat_pattern_dictionary: { '1': field('pattern') },
			splat_pattern_list: { '1': field('pattern') },
			subscript: { '0': field('object'), '2': field('index'), '2/0': field('elements'), '2/1/0/1': field('elements') },
			try_statement: { '3': field('handlers') },
			typed_default_parameter: { '4': field('default') },
			union_pattern: { '0': field('patterns'), '1/0/1': field('patterns') },
			union_type: { '0': field('types'), '1/0/1': field('types') },
			with_statement: { '2': field('resources') },
			lambda_within_for_in_clause: {
				'.': merge('lambda_expression', ['lambda_within_for_in_clause', 'lambda'], { lambda: 'ExpressionBody' })
			}
		}
	})
);
