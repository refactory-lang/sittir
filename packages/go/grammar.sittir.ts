/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.sittir/resolutions.json' with { type: 'json' };
import type { FieldRule, GrammarRule, SeqRule } from '@sittir/model/grammar-json';
import { copy, edit, enrich, field, prec, preference, reauthored, replace, variant, wire } from '../codegen/src/dsl/dsl-authoring.ts';

const GENERIC_TYPE_MISREAD = [
	{ text: 'type C interface { ~pkg.List[int] }\n', form: ['~', { symbol: 'generic_type' }], kind: 'negated_type', read: 'generic_type' }
] as const;

const CONVERSION_MISREAD = [
	{ text: 'package p\nvar q = *(*[]byte)(b)\n', form: ['*', { symbol: '_type' }, '(', { symbol: '_expression' }, ')'], kind: 'unary_expression', nodeText: '*(*[]byte)(b)' },
	{ text: 'package p\nvar q = <-chan int(c)\n', form: ['<-', 'chan', { symbol: '_type' }, '(', { symbol: '_expression' }, ')'], kind: 'unary_expression', nodeText: '<-chan int(c)' }
] as const;

export default grammar(enrich(base), wire({
	resolutions,
	options: {
		indent: preference('    '),
		const_declaration_arm: { 'const_spec:/separator/kind': preference('source_file_text') },
		field_declarations: { 'item:/separator/kind': preference('source_file_text') },
		import_specs: { 'item:/separator/kind': preference('source_file_text') },
		interface_elems: { 'item:/separator/kind': preference('source_file_text') },
		special_argument_list_group: { 'trailing_comma:': preference('blank') },
		statements: { 'item:/separator/kind': preference('source_file_text') },
		type_conversion_expression: { 'trailing_comma:': preference('blank') },
		type_declaration_elements: { 'item:/separator/kind': preference('source_file_text') },
		var_spec_list: { 'var_spec:/separator/kind': preference('source_file_text') }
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
		)
	},
	edits: {
		channel_type: { 0: variant('bidirectional'), 1: variant('send_only'), 2: variant('receive_only') },
		field_declaration_arm: {
			'.': ($, arm) => {
				const type = (arm as unknown as SeqRule<readonly [GrammarRule, FieldRule]>).members[1];
				return field('type', choice(replace(copy($.pointer_type), 'type:', type.content), type.content));
			}
		},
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
		// The extras' `\s` also matches `\n`, so the lexer reads a whole run of
		// line breaks as this terminator; the rule says what the lexer reads.
		source_file_text: { '.': /\n+/ }
	}
}));
