// Generated from bindings.scm and the vocabulary by `pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --write`. Do not edit.
/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import sittir from './grammar.sittir.ts';
import { alias, copy, edit, enrich, field, merge, lead, match, wire } from '../codegen/src/dsl/dsl-authoring.ts';
export const hash = '98aed9b089840e8f2da0ae6391ade0a6cd8d356af3d40f2585952595dc842266';

export const renames = {
	program: 'file',
	enum_assignment: 'enum_member_declaration',
	method_definition_plain: 'method_declaration',
	method_definition_getter: 'getter_declaration',
	method_definition_setter: 'setter_declaration',
	method_signature_plain: 'signature_method_declaration',
	method_signature_getter: 'signature_getter_declaration',
	method_signature_setter: 'signature_setter_declaration',
	abstract_method_signature_plain: 'abstract_signature_method_declaration',
	abstract_method_signature_getter: 'abstract_signature_getter_declaration',
	abstract_method_signature_setter: 'abstract_signature_setter_declaration',
	property_signature: 'signature_field_declaration',
	public_field_definition_plain: 'field_declaration',
	public_field_definition_accessor: 'property_declaration',
	public_field_definition_accessor_definite: 'definite_property_declaration',
	variable_declaration: 'function_scoped_reassignable_variable_declaration',
	required_parameter: 'parameter_declaration',
	type_parameter: 'type_parameter_declaration',
	ambient_declaration_global: 'global_module_declaration',
	internal_module: 'module_declaration',
	module: 'external_module_declaration',
	class_static_block: 'static_block_declaration',
	function_signature: 'signature_function_declaration',
	call_signature: 'call_signature_declaration',
	construct_signature: 'construct_signature_declaration',
	index_signature: 'index_signature_declaration',
	statement_block: 'block_statement',
	for_statement: 'counted_loop_statement',
	for_in_statement: 'for_each_loop_statement',
	while_statement: 'while_loop_statement',
	do_statement: 'do_while_loop_statement',
	with_statement: 'scope_statement',
	switch_case: 'switch_case_clause',
	extends_type_clause: 'type_extends_clause',
	import_clause: 'clause_import_declaration',
	namespace_import: 'namespace_import_declaration',
	import_specifier: 'specifier_import_declaration',
	import_alias: 'alias_import_declaration',
	namespace_export: 'namespace_export_clause',
	export_specifier: 'specifier_export_clause',
	pair: 'pair_element',
	tuple_parameter: 'member_tuple_element',
	optional_tuple_parameter: 'optional_member_tuple_element',
	template_type: 'substitution_template_element',
	call_expression_template_call: 'template_call_expression',
	new_expression: 'construct_call_expression',
	augmented_assignment_expression: 'compound_assignment_expression',
	ternary_expression: 'conditional_expression',
	arrow_function: 'lambda_expression',
	yield_expression_delegate: 'delegate_yield_expression',
	template_substitution: 'interpolation_expression',
	object: 'object_expression',
	array: 'list_expression',
	as_expression: 'assertion_cast_expression',
	satisfies_expression: 'satisfies_cast_expression',
	non_null_expression: 'non_null_cast_expression',
	type_assertion: 'angle_bracket_assertion_cast_expression',
	import: 'import_call_expression',
	meta_property: 'meta_expression',
	class: 'class_expression',
	array_pattern: 'list_pattern',
	rest_pattern: 'spread_pattern',
	predefined_type: 'primitive_type',
	generic_type: 'instantiation_type_expression',
	array_type: 'list_type_expression',
	tuple_type: 'tuple_type_expression',
	function_type: 'function_type_expression',
	constructor_type: 'constructor_function_type_expression',
	object_type: 'object_type_expression',
	lookup_type: 'subscript_type_expression',
	conditional_type: 'conditional_type_expression',
	type_query: 'typeof_unary_type_expression',
	import_type: 'import_type_expression',
	import_type_attributes: 'attributes_import_clause',
	type_predicate: 'predicate_type',
	readonly_type: 'readonly_unary_type_expression',
	parenthesized_type: 'parenthesized_type_expression',
	template_literal_type: 'template_type',
	index_type_query: 'keyof_unary_type_expression',
	string: 'string_literal',
	escape_sequence: 'escape_string_literal',
	template_string: 'interpolated_string_literal',
	regex: 'regex_literal',
	number: 'number_literal',
	literal_type_negative_number: 'negative_number_literal',
	number_decimal: 'integer_number_literal',
	number_hex: 'hex_integer_number_literal',
	number_binary: 'binary_integer_number_literal',
	number_octal: 'octal_integer_number_literal',
	number_bigint_decimal: 'big_integer_number_literal',
	number_bigint_hex: 'hex_big_integer_number_literal',
	number_bigint_binary: 'binary_big_integer_number_literal',
	number_bigint_octal: 'octal_big_integer_number_literal',
	number_float_point: 'float_number_literal',
	number_float_leading_point: 'leading_point_float_number_literal',
	number_float_scientific: 'scientific_float_number_literal',
	true: 'true_boolean_literal',
	false: 'false_boolean_literal',
	null: 'null_literal',
	undefined: 'undefined_null_literal',
	regex_pattern: 'pattern_regex_literal',
	regex_flags: 'flags_regex_literal',
	this: 'receiver_identifier',
	super: 'super_identifier',
	accessibility_modifier: 'visibility_modifier',
	decorator: 'attribute',
	comment_block: 'block_comment',
	comment_line: 'line_comment'
};

export default grammar(
	enrich(sittir),
	wire({
		generated: true,
		edits: {
			_call_signature_get_accessor_signature: { '2': field('type') },
			_for_header: { '1/0': field('target'), '1/1': field('target'), '3': field('iterable') },
			_for_header_arm1_for_declaration: { '1': field('declarators') },
			_for_header_arm2_for_declaration: { '1': field('declarators') },
			_for_header_arm3_for_declaration: {
				'0/0/0': field('async'),
				'0/1': field('disposable'),
				'1': field('declarators')
			},
			_import_alias_nested_identifier: { '0': field('qualifier'), '2': field('name') },
			_import_type_nested_identifier: { '0': field('qualifier'), '2': field('name') },
			_number: { '1': field('value') },
			_parameter_name: { '0/0': field('attributes'), '4': field('name') },
			_parameter_name_without_receiver: { '0/0': field('attributes'), '4': field('name') },
			_type_nested_identifier: { '0': field('qualifier'), '2': field('name') },
			abstract_class_declaration: { '0/0': field('attributes'), '1': field('abstract') },
			abstract_method_signature_plain: { '3/0': field('generator') },
			as_expression: { '2': field('type') },
			asserts: { '0': field('asserts') },
			assignment_pattern: { '0': field('name'), '2': field('default') },
			call_expression_call: { '0/0': field('callee') },
			call_expression_member: { '0': field('callee'), '1': field('optional_chain') },
			call_expression_template_call: { '0': field('callee') },
			class: { '0/0': field('attributes') },
			class_declaration: { '0/0': field('attributes') },
			conditional_type: { '0': field('check_type'), '2': field('extends_type') },
			export_specifier: { '0/0': field('type_only') },
			export_statement_assignment: { '2': field('value') },
			export_statement_default_declaration: { '0/0': field('attributes') },
			export_statement_default_from: { '1': field('type_only') },
			for_in_statement: { '1/0': field('async') },
			for_initializer_disposable: { '0/0': field('async'), '1': field('disposable') },
			generator_function: { '2': field('generator') },
			generator_function_declaration: { '2': field('generator') },
			generic_type: { '0': field('type') },
			import_alias_entity_name: { '3': field('path') },
			import_alias_external_module_reference: { '1/0': field('type_only'), '6': field('module') },
			import_specifier_name: { '0/0': field('type_only') },
			import_specifier_renamed: { '0/0': field('type_only'), '1/0': field('export'), '1/2': field('name') },
			import_statement: { '1': field('type_only'), '3/0': field('attributes') },
			infer_type: { '2/0/1': field('bounds') },
			instantiation_expression: { '0': field('function') },
			intersection_type_list: [
				{ '0': field('types'), '1/0/1': field('types') },
				{ '.': merge('and_type_expression', ['intersection_type_list', 'intersection_type_prefix']) }
			],
			intersection_type_prefix: { '1': field('types'), '2/0/1': field('types') },
			mapped_type_type_parameter: { '2': field('bounds') },
			method_definition_plain: { '5/0': field('generator') },
			method_signature_plain: { '5/0': field('generator') },
			nested_identifier: [
				{ '0': field('qualifier'), '2': field('name') },
				{ '.': merge('qualified_identifier', ['nested_identifier', 'nested_type_identifier']) }
			],
			nested_type_identifier: { '0': field('qualifier') },
			new_expression: { '1/0': field('callee') },
			object_assignment_pattern: [
				{ '0/left:': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] }) },
				{ '0': field('name'), '2': field('default') }
			],
			optional_parameter: { '1': field('optional') },
			program: { '0/0': field('shebang') },
			public_field_definition_accessor: { '0/0': field('attributes') },
			public_field_definition_accessor_definite: { '0/0': field('attributes') },
			public_field_definition_plain: {
				'0/0': field('attributes'),
				'1/0/0/0': field('ambient'),
				'1/0/1/1/0': field('ambient')
			},
			satisfies_expression: { '2': field('type') },
			switch_case: { '1': field('labels'), '3': field('statements') },
			switch_default: { '2': field('statements') },
			try_statement: { '2/0': field('handlers') },
			type_predicate: { '0': field('parameter') },
			union_type_list: [
				{ '0': field('types'), '1/0/1': field('types') },
				{ '.': merge('or_type_expression', ['union_type_list', 'union_type_prefix']) }
			],
			union_type_prefix: { '1': field('types'), '2/0/1': field('types') },
			using_declaration: { '0/0/0': field('async'), '0/1': field('disposable') },
			variable_declarator_definite: { '1': field('definite') },
			formal_parameters_elements: {
				'.': lead(
					'formal_parameter',
					'receiver',
					match('required_parameter', { pattern: [match('this')] }, 'receiver_parameter_declaration')
				)
			},
			class_body_member_method: {
				'(method_definition)/(method_definition_plain)': ($, member) =>
					choice(
						member,
						prec.dynamic(
							1,
							alias(
								edit(copy('method_definition_plain'), {
									'name:': alias('constructor', $.identifier),
									'static:': blank(),
									'override:': blank(),
									'readonly:': blank(),
									'async:': blank(),
									'generator:': blank(),
									'optional:': blank(),
									'(_call_signature)': edit(copy('_call_signature'), {
										'type_parameters:': blank(),
										'return_type:': blank()
									})
								}),
								$.constructor_declaration
							)
						)
					)
			},
			labeled_statement: {
				'0/label:': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] })
			},
			primary_expression: {
				'.': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] })
			},
			_lhs_expression: {
				'.': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] })
			},
			_augmented_assignment_lhs: {
				'.': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] })
			},
			_property_name: {
				'.': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] })
			},
			index_signature: {
				'2/0/name:': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] })
			},
			arrow_function_parameter: {
				'parameter:': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] })
			},
			_property_name_import_attribute_elements: {
				'.': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] })
			},
			object_properties: {
				'0/item:': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] }),
				'1/0/1/item:': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] })
			},
			object_pattern_properties: {
				'0/item:': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] }),
				'1/0/1/item:': ($, member) => ({ ...member, members: [...member.members, alias('constructor', $.identifier)] })
			}
		}
	})
);
