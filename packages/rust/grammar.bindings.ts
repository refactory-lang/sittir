// Generated from bindings.scm and the vocabulary by `pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --write`. Do not edit.
/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import sittir from './grammar.sittir.ts';
import { alias, enrich, field, merge, lead, match, wire } from '../codegen/src/dsl/dsl-authoring.ts';
export const hash = '52ad38c958e23e8b3743acf3b8639ce1cdaee764e55f1d677265dd779412ba29';

export const renames = {
	source_file: 'file',
	function_item: 'function_declaration',
	function_signature_item: 'signature_function_declaration',
	impl_item: 'extension_declaration',
	trait_item: 'trait_interface_declaration',
	struct_item: 'struct_declaration',
	struct_item_tuple: 'tuple_struct_declaration',
	struct_item_unit: 'unit_struct_declaration',
	enum_item: 'enum_declaration',
	enum_variant: 'enum_member_declaration',
	union_item: 'union_declaration',
	type_item: 'type_alias_declaration',
	associated_type: 'associated_type_alias_declaration',
	mod_item: 'module_declaration',
	foreign_mod_item: 'foreign_module_declaration',
	const_item: 'constant_declaration',
	let_declaration: 'variable_declaration',
	macro_definition: 'macro_declaration',
	macro_definition_paren: 'paren_macro_declaration',
	macro_definition_bracket: 'bracket_macro_declaration',
	macro_definition_brace: 'brace_macro_declaration',
	parameter: 'parameter_declaration',
	self_parameter: 'receiver_parameter_declaration',
	variadic_parameter: 'variadic_parameter_declaration',
	type_parameter: 'type_parameter_declaration',
	const_parameter: 'value_type_parameter_declaration',
	lifetime_parameter: 'lifetime_type_parameter_declaration',
	extern_crate_declaration: 'package_import_declaration',
	block: 'block_statement',
	if_expression: 'if_statement',
	loop_expression: 'loop_statement',
	while_expression: 'while_loop_statement',
	for_expression: 'for_each_loop_statement',
	return_expression: 'return_statement',
	match_expression: 'match_statement',
	use_declaration: 'import_statement',
	break_expression: 'break_statement',
	continue_expression: 'continue_statement',
	where_predicate_type_bound: 'predicate_element',
	where_predicate_lifetime: 'lifetime_predicate_element',
	let_condition: 'let_clause',
	match_arm: 'match_case_clause',
	use_as_clause: 'specifier_import_declaration',
	use_list: 'list_import_clause',
	scoped_use_list: 'scoped_list_import_clause',
	use_wildcard: 'wildcard_import_clause',
	macro_rule: 'match_macro',
	higher_ranked_trait_bound: 'higher_ranked_bounds_clause',
	removed_trait_bound: 'removed_bounds_clause',
	use_bounds: 'use_bounds_clause',
	field_initializer: 'field_struct_element',
	base_field_initializer: 'base_struct_element',
	type_binding: 'type_binding_element',
	delim_token_tree: 'group_macro',
	delim_token_tree_paren: 'paren_group_macro',
	delim_token_tree_bracket: 'bracket_group_macro',
	delim_token_tree_brace: 'brace_group_macro',
	macro_invocation: 'macro_call_expression',
	try_expression: 'propagate_expression',
	compound_assignment_expr: 'compound_assignment_expression',
	field_expression: 'member_expression',
	index_expression: 'subscript_expression',
	closure_expression: 'lambda_expression',
	type_cast_expression: 'conversion_cast_expression',
	array_expression: 'list_expression',
	array_expression_repeat: 'repeat_list_expression',
	unsafe_block: 'unsafe_block_statement',
	async_block: 'async_block_statement',
	const_block: 'const_block_statement',
	try_block: 'try_block_statement',
	gen_block: 'generator_block_statement',
	generic_function: 'instantiation_expression',
	struct_pattern: 'construct_pattern',
	field_pattern: 'field_struct_pattern',
	remaining_field_pattern: 'base_struct_pattern',
	slice_pattern: 'list_pattern',
	ref_pattern: 'variable_pattern',
	generic_pattern: 'instantiation_pattern',
	generic_type: 'instantiation_type_expression',
	generic_type_with_turbofish: 'turbofish_instantiation_type_expression',
	reference_type: 'reference_type_expression',
	pointer_type: 'raw_reference_type_expression',
	array_type: 'sized_list_type_expression',
	slice_type: 'list_type_expression',
	tuple_type: 'tuple_type_expression',
	parenthesized_type: 'parenthesized_type_expression',
	unit_type: 'unit_type_expression',
	never_type: 'never_primitive_type',
	function_type_trait: 'function_type_expression',
	bounded_type: 'bare_dynamic_type',
	bracketed_type: 'member_type_expression',
	char_literal: 'character_literal',
	escape_sequence: 'escape_string_literal',
	string_content: 'text_string_literal',
	integer_literal_decimal: 'integer_number_literal',
	integer_literal_hex: 'hex_integer_number_literal',
	integer_literal_binary: 'binary_integer_number_literal',
	integer_literal_octal: 'octal_integer_number_literal',
	float_literal: 'float_number_literal',
	negative_literal: 'negative_number_literal',
	metavariable: 'metavariable_macro',
	lifetime: 'lifetime_identifier',
	label: 'label_identifier',
	self: 'receiver_identifier',
	visibility_modifier_public: 'public_visibility_modifier',
	line_comment_regular: 'text_comment'
};

export default grammar(
	enrich(sittir),
	wire({
		generated: true,
		edits: {
			_function_type_parameter: { '0': field('attributes') },
			attributed_element: { '0': field('attributes') },
			attributed_parameter: { '0': field('attributes') },
			const_parameter: { '4/0/1': field('default') },
			delim_token_tree_brace: { '1': field('tokens') },
			delim_token_tree_bracket: { '1': field('tokens') },
			delim_token_tree_paren: { '1': field('tokens') },
			extern_crate_declaration: { '3': field('module'), '4/0/1': field('name') },
			field_expression: { '0': field('object'), '2': field('property') },
			field_initializer: { '0': field('attributes'), '1': field('name') },
			field_pattern_named: { '0': field('attributes'), '1/0': field('by_reference'), '3/0': field('member') },
			field_pattern_shorthand: { '0': field('attributes'), '1/0': field('by_reference'), '3': field('member') },
			for_expression: { '2': field('target'), '4': field('iterable') },
			foreign_mod_item: { '1': field('extern') },
			generic_pattern: { '0': field('type') },
			last_match_arm: { '3': field('body') },
			let_declaration: { '2': field('name') },
			macro_invocation: { '0': field('callee') },
			macro_rule: { '0': field('matcher'), '2': field('transcriber') },
			match_arm_block: { '3': field('body') },
			match_arm_expression: { '3/0': field('body') },
			match_expression: { '1': field('subject') },
			mut_pattern: { '0': field('mutable') },
			pointer_type_mutable: { '1': field('writable') },
			ref_pattern: { '0': field('by_reference'), '1/0/0': field('exclusive') },
			reference_expression_bare: { '1': field('argument') },
			reference_expression_mutable: { '1': field('exclusive'), '2': field('argument') },
			reference_expression_raw: { '1/0': field('raw'), '2': field('argument') },
			reference_expression_raw_mutable: { '1/0': field('raw'), '1/1': field('writable'), '2': field('argument') },
			reference_pattern: { '1/0': field('exclusive') },
			reference_type: { '2/0': field('exclusive') },
			scoped_identifier: [
				{ '0': field('qualifier') },
				{
					'.': merge(
						'qualified_identifier',
						['scoped_identifier', 'scoped_type_identifier', 'scoped_type_identifier_in_expression_position'],
						{
							scoped_identifier: 'Path',
							scoped_type_identifier: 'TypePath',
							scoped_type_identifier_in_expression_position: 'StructPath'
						}
					)
				}
			],
			scoped_type_identifier: { '0': field('qualifier') },
			scoped_type_identifier_in_expression_position: { '0': field('qualifier') },
			slice_pattern: { '1/0': field('elements') },
			static_item: { '2': field('static'), '3/0': field('by_reference') },
			struct_expression: { '0': field('type') },
			token_repetition_pattern: { '2': field('tokens') },
			token_tree_pattern_brace: { '1': field('tokens') },
			token_tree_pattern_bracket: { '1': field('tokens') },
			token_tree_pattern_paren: { '1': field('tokens') },
			try_expression: { '0': field('argument') },
			tuple_struct_pattern: { '2/0': field('arguments') },
			type_binding: { '0': field('associated_type') },
			type_cast_expression: { '0': field('expression') },
			type_item: { '6': field('value') },
			type_parameter: { '2/0/1': field('default') },
			unary_expression: { '1': field('argument') },
			use_as_clause: { '2': field('name') },
			where_predicate_lifetime: { '0': field('bounded') },
			where_predicate_type_bound: { '1': field('bounded') },
			token_tree_paren: {
				'.': merge('paren_token_tree_macro', ['token_tree_paren', 'token_tree_pattern_paren'], {
					token_tree_paren: 'Transcriber',
					token_tree_pattern_paren: 'Matcher'
				})
			},
			token_tree_bracket: {
				'.': merge('bracket_token_tree_macro', ['token_tree_bracket', 'token_tree_pattern_bracket'], {
					token_tree_bracket: 'Transcriber',
					token_tree_pattern_bracket: 'Matcher'
				})
			},
			token_tree_brace: {
				'.': merge('brace_token_tree_macro', ['token_tree_brace', 'token_tree_pattern_brace'], {
					token_tree_brace: 'Transcriber',
					token_tree_pattern_brace: 'Matcher'
				})
			},
			parameters_elements: {
				'.': lead(
					'attributed_parameter',
					'receiver',
					match('attributed_parameter', {
						content: [
							match('self_parameter'),
							match('parameter', { name: [match('self')] }, 'receiver_parameter_declaration')
						]
					})
				)
			},
			trait_item: {
				'body:/(declaration_list as trait_interface_declaration_body)/declarations:/(function_signature_item)':
					alias('signature_method_declaration'),
				'body:/(declaration_list as trait_interface_declaration_body)/declarations:/(function_item)':
					alias('method_declaration')
			},
			impl_item: {
				'body:/(declaration_list as extension_declaration_body)/declarations:/(function_item)':
					alias('method_declaration')
			}
		}
	})
);
