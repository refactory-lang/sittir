/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.sittir/resolutions.json' with { type: 'json' };
import { alias, enrich, field, preference, reauthored, variant, vocabulary, wire } from '../codegen/src/dsl/dsl-authoring.ts';

const TEXT_BLOCK_PRODUCTION = 'JLS TextBlock: `"""` {TextBlockWhiteSpace} LineTerminator {TextBlockCharacter} `"""`';

const TEXT_BLOCK_WITNESSES = [
	{
		text: 'class C { String s = """"""; }\n',
		form: ['"""', '"""'],
		kind: 'string_literal',
		production: TEXT_BLOCK_PRODUCTION
	},
	{
		text: 'class C { String s = """x"""; }\n',
		form: ['"""', { symbol: '_multiline_string_fragment' }, '"""'],
		kind: 'string_literal',
		production: TEXT_BLOCK_PRODUCTION
	}
] as const;

const QUALIFIED_SUPER_MEANING =
	'JLS 15.11.2 and 15.12.1: `TypeName.super` names the enclosing instance for TypeName viewed as its superclass (or TypeName\'s own superinterface), and the member is accessed through it, as `TypeName.this.x` accesses x through `TypeName.this`; upstream puts `super` in a group beside the object instead of nesting `TypeName.super` as the object.';

const QUALIFIED_SUPER_FIELD_WITNESSES = [
	{
		text: 'class C { void f() { x = A.super.y; } }\n',
		form: [{ symbol: 'primary_expression' }, '.', { symbol: 'super' }, '.', { symbol: 'identifier' }],
		kind: 'field_access',
		meaning: QUALIFIED_SUPER_MEANING
	}
] as const;

const WILDCARD_IMPORT_MEANING =
	'JLS 7.5.2 and 7.5.4: an import-on-demand declaration imports every accessible member of the package or type it names, so `a.b.*` is one clause, the name with its wildcard, as Rust reads `use a::b::*`; upstream splits the name from the `*`.';

const WILDCARD_IMPORT_WITNESSES = [
	{
		text: 'import a.b.*;\n',
		form: ['import', { symbol: '_name' }, '.', { symbol: 'asterisk' }, ';'],
		kind: 'import_declaration',
		meaning: WILDCARD_IMPORT_MEANING
	}
] as const;

const WILDCARD_WITNESSES = [
	{
		text: 'import a.b.*;\n',
		form: ['*'],
		kind: 'asterisk',
		meaning: WILDCARD_IMPORT_MEANING
	}
] as const;

export default grammar(enrich(base), wire({
	resolutions,
	options: { indent: preference('    ') },
	expectDiagnostics: {
		'token-interior-unstructurable': ['hex_floating_point_literal_arm1'],
		'unclassifiable-shape': ['_unqualified_object_creation_expression', 'cast_expression', 'object_creation_expression_arm'],
		'union-slot-mixed-row': ['cast_expression'],
		'union-slot-routed-repeated': ['annotation_argument_list', 'switch_label_arm']
	},
	reparseHosts: {
		hosts: {
			expression: 'class _H { Object _r = $r; }'
		}
	},
	edits: {
		assert_statement: { '0/1': field('condition'), '1/1': field('condition'), '1/3': field('message') },
		formal_parameters: { '1/0': variant('receiver'), '1/1': variant('list') },
		method_invocation_arm: { 2: blank() },
		method_reference: { 3: field('name') },
		scoped_type_identifier: { 0: field('qualifier'), 3: field('name') },
		string_literal: { 0: variant('line', { default: true }), 1: variant('text_block') },
		try_statement: { '2/0': variant('catches'), '2/1': variant('finally') },
		update_expression: [
			{ '0/1': field('operator'), '1/1': field('operator'), '2/0': field('operator'), '3/0': field('operator') },
			{ 0: variant('postfix', { default: true }), 1: variant('postfix'), 2: variant('prefix'), 3: variant('prefix') }
		]
	},
	rules: {
		import_declaration: reauthored('semantic-gap', WILDCARD_IMPORT_WITNESSES, ($, original) => {
			const [keyword, modifier, , , end] = original.members;
			return seq(keyword, modifier, field('argument', choice($._name, $.asterisk)), end);
		}),
		asterisk: reauthored('semantic-gap', WILDCARD_WITNESSES, ($) => seq(field('name', $._name), '.', '*')),
		field_access: reauthored('semantic-gap', QUALIFIED_SUPER_FIELD_WITNESSES, ($, original) => {
			const [object, , dot, member] = original.members;
			return seq(object, dot, field('field', choice(...member.content.members, $.super)));
		}),
		text_block_white_space: vocabulary(() => token.immediate(/[ \t\f]+/)),
		_line_terminator: vocabulary(() => token.immediate(/\r?\n|\r/)),
		_multiline_string_literal: reauthored('accepts-invalid-syntax', TEXT_BLOCK_WITNESSES, ($, original) =>
			seq(
				original.members[0],
				optional(field('white_space', $.text_block_white_space)),
				alias($._line_terminator, '\n'),
				original.members[1],
				original.members[2]
			)
		)
	}
}));
