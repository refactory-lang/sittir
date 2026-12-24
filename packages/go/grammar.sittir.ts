/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.sittir/resolutions.json' with { type: 'json' };
import type { FieldRule, GrammarRule, SeqRule } from '@sittir/model/grammar-json';
import { sharedPunctuation } from '../codegen/src/dsl/shared-punctuation.ts';
import { arm, copy, edit, enrich, field, prec, preference, reauthored, replace, role, variant, wire } from '../codegen/src/dsl/dsl-authoring.ts';

const GENERIC_TYPE_MISREAD = [
	{ text: 'type C interface { ~pkg.List[int] }\n', form: ['~', { symbol: 'generic_type' }], kind: 'negated_type', read: 'generic_type' }
] as const;

const CONVERSION_MISREAD = [
	{ text: 'package p\nvar q = *(*[]byte)(b)\n', form: ['*', { symbol: '_type' }, '(', { symbol: '_expression' }, ')'], kind: 'unary_expression', nodeText: '*(*[]byte)(b)' },
	{ text: 'package p\nvar q = <-chan int(c)\n', form: ['<-', 'chan', { symbol: '_type' }, '(', { symbol: '_expression' }, ')'], kind: 'unary_expression', nodeText: '<-chan int(c)' }
] as const;

const LONGEST_TOKEN = 'Go spec, Tokens: the next token is the longest sequence of characters that form a valid token.';

const SPLIT_PREFIX_WITNESSES = [
	{ text: 'x := --y\n', counterpart: 'x := - -y\n', form: ['-', { symbol: 'unary_expression' }], kind: 'unary_expression', production: LONGEST_TOKEN }
] as const;

const SPLIT_OPERATOR_WITNESSES = [
	{ text: 'x := a--b\n', counterpart: 'x := a - -b\n', form: [{ symbol: 'identifier' }, '-', { symbol: 'unary_expression' }], kind: 'binary_expression', production: LONGEST_TOKEN },
	{ text: 'x := a<-b\n', counterpart: 'x := a < -b\n', form: [{ symbol: 'identifier' }, '<', { symbol: 'unary_expression' }], kind: 'binary_expression', production: LONGEST_TOKEN }
] as const;

export default grammar(enrich(base), wire({
	resolutions,
	externals: ($, previous) => previous.concat([role($._longest_token, 'sentinel')]),
	options: {
		indent: preference('\t'),
		body: { before: preference('indent'), after: preference('dedent') },
		_: {
			...sharedPunctuation,
			'":"/before': preference('tight')
		},
		pointer_type: { '"*"/after': preference('tight') },
		unary_expression: { 'operator:/after': preference('tight') },
		const_declaration_arm: { 'const_spec:/separator/kind': preference('source_file_text') },
		field_declarations: { 'item:/separator/kind': preference('source_file_text'), after: preference('tight') },
		import_spec: { '"."/after': preference('space') },
		import_specs: { 'item:/separator/kind': preference('source_file_text') },
		interface_elems: { 'item:/separator/kind': preference('source_file_text') },
		special_argument_list_group: { 'trailing_comma:': preference('blank'), 'expression:/start': preference('tight') },
		statements: { 'item:/separator/before': preference('tight'), 'item:/separator/kind': preference('source_file_text'), before: preference('indent'), after: preference('dedent') },
		type_conversion_expression: { 'trailing_comma:': preference('blank') },
		type_declaration_elements: { 'item:/separator/kind': preference('source_file_text') },
		var_spec_list: { 'var_spec:/separator/kind': preference('source_file_text') },
		index_expression: { '"["/before': preference('tight') },
		slice_expression: { '"["/before': preference('tight'), '":"/after': preference('tight') },
		map_type: { '"["/before': preference('tight'), '"]"/after': preference('tight') },
		slice_type: { '"]"/after': preference('tight') },
		array_type: { '"]"/after': preference('tight') },
		literal_value: { before: preference('tight'), '"{"/after': preference('tight'), '"}"/before': preference('tight') },
		func_literal: { '"func"/after': preference('tight') },
		inc_statement: { '"++"/before': preference('tight') },
		dec_statement: { '"--"/before': preference('tight') },
		expression_case: { '":"/after': preference('newline') },
		default_case: { '":"/after': preference('newline') },
		type_case: { '":"/after': preference('newline') },
		function_type: { '"func"/after': preference('tight') },
		expression_switch_statement: { '"{"/after': preference('newline'), '"}"/before': preference('newline') },
		type_switch_statement: { '"{"/after': preference('newline'), '"}"/before': preference('newline') },
		type_parameter_list: { before: preference('tight'), '"["/after': preference('tight'), '"]"/before': preference('tight') },
		binary_expression: { 'operator:/after': preference('space') },
		short_var_declaration: { '":="/after': preference('space') },
		assignment_statement: { 'operator:/after': preference('space') },
		var_spec: { '"="/after': preference('space') },
		keyed_element: { '":"/after': preference('space') },
		return_statement: { '"return"/after': preference('space') },
		type_arguments: { before: preference('tight') },
		negated_type: { '"~"/after': preference('tight') },
		variadic_parameter_declaration: { '"..."/after': preference('tight') },
		channel_type_send_only: { '"<-"/before': preference('tight') },
		select_statement: { '"{"/after': preference('newline'), '"}"/before': preference('newline') },
		communication_case: { '":"/after': preference('newline') },
		labeled_statement: { '":"/after': preference('newline') },
		parameter_list: { after: preference('space') },
		_labels: {
			'interface_type/"{"/after': 'body/before',
			'interface_type/"}"/before': 'body/after',
			'const_declaration_arm/"("/after': 'body/before',
			'const_declaration_arm/")"/before': 'body/after',
			'expression_case/":"/after': 'body/before',
			'default_case/":"/after': 'body/before',
			'type_case/":"/after': 'body/before',
			'import_spec_list/"("/after': 'body/before',
			'import_spec_list/")"/before': 'body/after',
			'field_declaration_list/"{"/after': 'body/before',
			'field_declaration_list/"}"/before': 'body/after'
		}
	},
	expectDiagnostics: {
		'token-interior-unstructurable': ['int_literal_arm1', 'int_literal_arm4', 'int_literal_arm5'],
		'unclassifiable-shape': ['field_declaration', 'slice_expression'],
		'union-slot-mixed-row': ['field_declaration'],
		'portable-kind-unclaimed': [
			'call_expression_arm1',
			'communication_case',
			'const_spec_group',
			'field_declaration_arm',
			'field_declaration_list_group',
			'for_clause',
			'import_spec_list_group',
			'interface_type_group',
			'literal_value',
			'map_type',
			'range_clause',
			'send_statement',
			'source_file_arm1',
			'source_file_arm2',
			'statement_list_arm',
			'type_declaration_group',
			'var_spec_arm'
		]
	},
	rules: {
		generic_type: reauthored('misreads-valid-syntax', GENERIC_TYPE_MISREAD, ($, original) =>
			replace(original, '0', field('type', choice($._type_identifier, $.qualified_type)))
		),
		type_conversion_expression: reauthored('misreads-valid-syntax', CONVERSION_MISREAD, ($, original) =>
			edit(original, {
				'type:': choice(
					prec.dynamic(-1, $._type_identifier),
					$.generic_type,
					$.qualified_type,
					$.struct_type,
					$.interface_type,
					$.array_type,
					$.slice_type,
					$.map_type,
					$.channel_type_bidirectional,
					$.channel_type_send_only,
					$.function_type,
					$.negated_type,
					$.parenthesized_type
				)
			})
		),
		unary_expression: reauthored('accepts-invalid-syntax', SPLIT_PREFIX_WITNESSES, ($, original) =>
			replace(original, '0', choice(original.content.members[0], seq(choice('++', '--', '&&', '&^'), $._longest_token)))
		),
		binary_expression: reauthored('accepts-invalid-syntax', SPLIT_OPERATOR_WITNESSES, ($, original) =>
			replace(original, '4/1', choice(field('operator', '||'), seq(choice('++', '--', '<-'), $._longest_token)))
		)
	},
	edits: {
		channel_type: { 0: variant('bidirectional'), 1: variant('send_only'), 2: variant('receive_only') },
		const_declaration: { '1/1': arm.default },
		field_declaration_arm: {
			'.': ($, arm) => {
				const type = (arm as unknown as SeqRule<readonly [GrammarRule, FieldRule]>).members[1];
				return field('type', choice(replace(copy($.pointer_type), 'type:', type.content), type.content));
			}
		},
		func_literal: { 'result:/(parameter_list)': arm.default },
		function_declaration: { 'result:/(parameter_list)': arm.default },
		function_type: { 'result:/(parameter_list)': arm.default },
		literal_element: { '(literal_value)': arm.default },
		method_declaration: { 'result:/(parameter_list)': arm.default },
		method_elem: { 'result:/(parameter_list)': arm.default },
		rune_literal: {
			0: variant('plain', { default: true }),
			1: variant('escaped'),
			'1/0': variant('hex_byte', { default: true }),
			'1/1': variant('octal_byte'),
			'1/2': variant('little_u'),
			'1/3': variant('big_u'),
			'1/4': variant('char'),
			'1/0/0/1/1': field('content', /x[0-9a-fA-F]{2}/),
			'1/1/0/1/1': field('content', /[0-7]{3}/),
			'1/2/0/1/1': field('content', /u[0-9a-fA-F]{4}/),
			'1/3/0/1/1': field('content', /U[0-9a-fA-F]{8}/)
		},
		source_file: { '0/0/0/0/1': field('terminator'), '0/0/0/1/1': field('terminator') },
		special_argument_list_group: { 0: field('type'), '1/0/1': field('expression'), '2/0': field('trailing_comma') },
		type_conversion_expression: { '3/0': field('trailing_comma') },
		var_declaration: { '1/1': arm.default },
		// The extras' `\s` also matches `\n`, so the lexer reads a whole run of
		// line breaks as this terminator; the rule says what the lexer reads.
		source_file_text: { '.': /\n+/ }
	}
}));
