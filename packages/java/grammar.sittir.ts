/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.sittir/resolutions.json' with { type: 'json' };
import type { ReplacingFn } from '@sittir/model/transform';
import type { ChoiceRule, GrammarRule, SymbolRule } from '@sittir/model/grammar-json';
import { sharedPunctuation } from '../codegen/src/dsl/shared-punctuation.ts';
import { alias, arm, copy, edit, enrich, field, prec, preference, reauthored, variant, vocabulary, wire } from '../codegen/src/dsl/dsl-authoring.ts';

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

const QUALIFIED_THIS_MEANING =
	'JLS 15.8.4: `TypeName.this` names the enclosing instance of TypeName, a primary of its own qualified by a type name, as `TypeName.super` is; upstream reads it as a field access whose field is `this`, which also admits `foo().this`.';

const QUALIFIED_FIELD_WITNESSES = [
	{
		text: 'class C { void f() { x = A.super.y; } }\n',
		form: [{ symbol: 'primary_expression' }, '.', { symbol: 'super' }, '.', { symbol: 'identifier' }],
		kind: 'field_access',
		meaning: QUALIFIED_SUPER_MEANING
	},
	{
		text: 'class C { Object f() { return A.this; } }\n',
		form: [{ symbol: 'primary_expression' }, '.', { symbol: 'this' }],
		kind: 'field_access',
		meaning: QUALIFIED_THIS_MEANING
	}
] as const;

const VOID_PRODUCTION =
	'JLS 4.1, 8.4.5 and 15.8.2: `void` is no type. It stands only as a method\'s Result (UnannType | `void`) and in the class literal `void` `.` `class`';

const voidTypeWitness = (text: string) => ({ text, form: [{ symbol: 'void_type' }], kind: '_unannotated_type', production: VOID_PRODUCTION }) as const;

const VOID_TYPE_WITNESSES = [
	voidTypeWitness('class C { void x; }\n'),
	voidTypeWitness('class C { void f() { void x; } }\n'),
	voidTypeWitness('class C { void[] a; }\n'),
	voidTypeWitness('class C { int f(Object o) { return switch (o) { case void s -> 1; default -> 0; }; } }\n')
] as const;

const orVoid: ReplacingFn = ($, type) => choice(type, $.void_type);

const orQualifiedSuper = ($: Parameters<ReplacingFn>[0], objects: Parameters<ReplacingFn>[1]) => choice(...(objects as ChoiceRule).members, $.qualified_super);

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

const INSTANCEOF_MEANING =
	'JLS 15.20.2: `instanceof` tests its operand against a type, or against a pattern. A type pattern declares a local variable, which `final` makes constant, and a record pattern destructures. Upstream inlines its own copy of the type pattern beside the type, and puts `final` on the test instead of on the variable.';

const INSTANCEOF_WITNESSES = [
	{
		text: 'class C { boolean f(Object x) { return x instanceof Foo; } }\n',
		form: [{ symbol: 'expression' }, 'instanceof', { symbol: '_type' }],
		kind: 'instanceof_expression',
		meaning: INSTANCEOF_MEANING
	},
	{
		text: 'class C { boolean f(Object x) { return x instanceof Foo f; } }\n',
		form: [{ symbol: 'expression' }, 'instanceof', { symbol: '_type' }, { symbol: 'identifier' }],
		kind: 'instanceof_expression',
		meaning: INSTANCEOF_MEANING
	},
	{
		text: 'class C { boolean f(Object x) { return x instanceof final Foo f; } }\n',
		form: [{ symbol: 'expression' }, 'instanceof', 'final', { symbol: '_type' }, { symbol: 'identifier' }],
		kind: 'instanceof_expression',
		meaning: INSTANCEOF_MEANING
	},
	{
		text: 'class C { boolean f(Object x) { return x instanceof Point(int a, int b); } }\n',
		form: [{ symbol: 'expression' }, 'instanceof', { symbol: 'record_pattern' }],
		kind: 'instanceof_expression',
		meaning: INSTANCEOF_MEANING
	}
] as const;

const FINAL_RECORD_PATTERN_WITNESSES = [
	{
		text: 'class C { boolean f(Object x) { return x instanceof final Point(int a, int b); } }\n',
		form: [{ symbol: 'expression' }, 'instanceof', 'final', { symbol: 'record_pattern' }],
		kind: 'instanceof_expression',
		production:
			'JLS 14.30.1 and 15.20.2: InstanceofExpression: RelationalExpression `instanceof` (ReferenceType | Pattern); Pattern: TypePattern | RecordPattern; RecordPattern: ReferenceType `(` [ComponentPatternList] `)`. `final` is a VariableModifier, which only a TypePattern\'s LocalVariableDeclaration takes'
	}
] as const;

const TYPE_PATTERN_WITNESSES = [
	{
		text: 'class C { int f(Object o) { return switch (o) { case final Foo f -> 1; default -> 0; }; } }\n',
		form: ['final', { symbol: '_unannotated_type' }, { symbol: 'identifier' }],
		kind: 'type_pattern'
	},
	{
		text: 'class C { int f(Object o) { return switch (o) { case @A Foo f -> 1; default -> 0; }; } }\n',
		form: [{ symbol: 'annotated_type' }, { symbol: 'identifier' }],
		kind: 'type_pattern'
	}
] as const;

const CLASS_INSTANCE_CREATION_PRODUCTION =
	'JLS 15.9: UnqualifiedClassInstanceCreationExpression: `new` [TypeArguments] ClassOrInterfaceTypeToInstantiate `(` [ArgumentList] `)` [ClassBody]; ClassOrInterfaceTypeToInstantiate: {Annotation} Identifier {`.` {Annotation} Identifier} [TypeArgumentsOrDiamond]. The constructor\'s type arguments come before the annotations on the type, where upstream admits annotations on both sides of them';

const CLASS_INSTANCE_CREATION_WITNESSES = [
	{
		text: 'class A { A() { new @C <B> D(); } }\n',
		form: ['new', { symbol: '_annotation' }, { symbol: 'type_arguments' }, { symbol: '_simple_type' }, { symbol: 'argument_list' }],
		kind: 'object_creation_expression',
		production: CLASS_INSTANCE_CREATION_PRODUCTION
	},
	{
		text: 'class A { A() { new @C <B> @E D(); } }\n',
		form: ['new', { symbol: '_annotation' }, { symbol: 'type_arguments' }, { symbol: '_annotation' }, { symbol: '_simple_type' }, { symbol: 'argument_list' }],
		kind: 'object_creation_expression',
		production: CLASS_INSTANCE_CREATION_PRODUCTION
	},
	{
		text: 'class A { void m(A a) { a.new @C <B> Inner(); } }\n',
		form: [{ symbol: 'primary_expression' }, '.', 'new', { symbol: '_annotation' }, { symbol: 'type_arguments' }, { symbol: '_simple_type' }, { symbol: 'argument_list' }],
		kind: 'object_creation_expression',
		production: CLASS_INSTANCE_CREATION_PRODUCTION
	}
] as const;

const BINARY_EXPONENT_PRODUCTION =
	'JLS 3.10.2: HexadecimalFloatingPointLiteral: HexSignificand BinaryExponent [FloatTypeSuffix]; BinaryExponent: BinaryExponentIndicator SignedInteger. The binary exponent is required, where upstream makes it optional';

const BINARY_EXPONENT_WITNESSES = [
	{
		text: 'class C { double d = 0x5.4; }\n',
		form: ['0x', '5', '.', '4'],
		kind: 'hex_floating_point_literal',
		production: BINARY_EXPONENT_PRODUCTION
	},
	{
		text: 'class C { double d = 0x5.; }\n',
		form: ['0x', '5', '.'],
		kind: 'hex_floating_point_literal',
		production: BINARY_EXPONENT_PRODUCTION
	},
	{
		text: 'class C { double d = 0x.4; }\n',
		form: ['0x', '.', '4'],
		kind: 'hex_floating_point_literal',
		production: BINARY_EXPONENT_PRODUCTION
	}
] as const;

const SIGNED_INTEGER_WITNESSES = [
	{
		text: 'class C { double d = 0x1p01; }\n',
		form: ['0x', '1', 'p', '01'],
		kind: 'hex_floating_point_literal'
	},
	{
		text: 'class C { double d = 0x1p1__0; }\n',
		form: ['0x', '1', 'p', '1', '__', '0'],
		kind: 'hex_floating_point_literal'
	}
] as const;

const RESERVED_WORDS = [
	'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'continue', 'default', 'do', 'double', 'else', 'enum', 'extends',
	'final', 'finally', 'float', 'for', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native', 'new', 'package', 'private',
	'protected', 'public', 'return', 'short', 'static', 'strictfp', 'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'try',
	'void', 'volatile', 'while', 'true', 'false', 'null'
] as const;

const IDENTIFIER_PRODUCTION = 'JLS 3.8 Identifier: IdentifierChars but not a ReservedKeyword, BooleanLiteral or NullLiteral';

const expressionSymbol = { symbol: 'expression' } as const;
const CAST_MISREAD = [
	{ text: 'class C { byte f(int a) { return (byte) a++; } }\n', form: ['(', { symbol: '_type' }, ')', { symbol: 'primary_expression' }], kind: 'cast_expression', nodeText: '(byte) a++' }
] as const;
const CAST_OPERAND_REJECTED = [
	{ text: 'class C { Object q = (A & B) (C) x; }\n', form: ['(', { symbol: '_type' }, '&', { symbol: '_type' }, ')', { symbol: 'cast_expression' }], kind: 'cast_expression' }
] as const;
const POSTFIX_OPERAND = [
	{
		text: 'class C { int x = switch (a) { default -> 1; }++; }\n',
		form: [{ symbol: 'switch_expression' }, '++'],
		kind: 'update_expression',
		production: 'JLS 15.14 PostfixExpression: Primary, ExpressionName, or either followed by `++` or `--`'
	}
] as const;
const POSTFIX_MISREAD = [{ text: 'class C { int f(int a) { return -a++; } }\n', form: [expressionSymbol, '++'], kind: 'unary_expression', nodeText: '-a++' }] as const;

const RESERVED_WORD_WITNESSES = [
	{ text: 'class C { void f() { int class = 1; } }\n', form: ['class'], kind: 'identifier', production: IDENTIFIER_PRODUCTION },
	{ text: 'class C { int null; }\n', form: ['null'], kind: 'identifier', production: IDENTIFIER_PRODUCTION }
] as const;

const typeArguments = ($: Readonly<Record<string, SymbolRule<string>>>) => field('type_arguments', alias($._non_empty_type_arguments, $.type_arguments));
const optionalTypeArguments = ($: Readonly<Record<string, SymbolRule<string>>>) => optional(alias($._non_empty_type_arguments, $.type_arguments));

export default grammar(enrich(base), wire({
	resolutions,
	reserved: { global: reauthored('accepts-invalid-syntax', RESERVED_WORD_WITNESSES, () => [...RESERVED_WORDS]) },
	options: {
		indent: preference('    '),
		body: { before: preference('indent'), after: preference('dedent') },
		gap: { separator: preference('newline') },
		_: {
			...sharedPunctuation,
			'"@"/after': preference('tight'),
			'"::"/before': preference('tight'),
			'"::"/after': preference('tight')
		},
		unary_expression: { 'operator:/after': preference('tight') },
		update_expression_prefix: { 'operator:/after': preference('tight') },
		update_expression_postfix: { 'operator:/before': preference('tight') },
		type_arguments: { '"<"/after': preference('tight'), '">"/before': preference('tight'), before: preference('tight') },
		for_statement: { '"("/before': preference('space') },
		enhanced_for_statement: { '"("/before': preference('space') },
		catch_clause: { '"("/before': preference('space') },
		modifiers: { 'elements:/(marker_annotation)/after': preference('newline'), 'elements:/(annotation)/after': preference('newline') },
		enum_constants: { '_/separator/","/after': preference('newline') },
		switch_block_statement_group: { 'switch_label:/separator/":"/before': preference('tight'), 'switch_label:/separator/":"/after': preference('newline') },
		type_parameters: { '"<"/after': preference('tight'), '">"/before': preference('tight') },
		binary_expression: { 'operator:/after': preference('space') },
		variable_declarator: { '"="/after': preference('space') },
		assignment_expression: { 'operator:/after': preference('space') },
		lambda_expression: { '"->"/after': preference('space') },
		switch_rule: { '"->"/after': preference('space') },
		return_statement: { '"return"/after': preference('space') },
		cast_expression: { '")"/after': preference('space') },
		dimensions: { before: preference('tight') },
		dimensions_expr: { before: preference('tight') },
		array_access: { '"["/before': preference('tight') },
		spread_parameter: { '"..."/before': preference('tight') },
		labeled_statement: { '":"/before': preference('tight'), '":"/after': preference('newline') },
		enum_body_declarations: { '";"/after': preference('newline') },
		_labels: {
			'interface_body/elements:/separator': 'gap/separator',
			'annotation_type_body/elements:/separator': 'gap/separator',
			'enum_body_declarations/class_body_declarations:/separator': 'gap/separator',
			'interface_body/"{"/after': 'body/before',
			'interface_body/"}"/before': 'body/after',
			'annotation_type_body/"{"/after': 'body/before',
			'annotation_type_body/"}"/before': 'body/after',
			'constructor_body/"{"/after': 'body/before',
			'constructor_body/"}"/before': 'body/after',
			'enum_body/"{"/after': 'body/before',
			'enum_body/"}"/before': 'body/after',
			'constructor_body/statements:/separator': 'gap/separator',
			'switch_block/content:/separator': 'gap/separator',
			'switch_block_statement_group/statements:/separator': 'gap/separator',
			'block/"{"/after': 'body/before',
			'block/"}"/before': 'body/after',
			'class_body/"{"/after': 'body/before',
			'class_body/"}"/before': 'body/after',
			'switch_block/"{"/after': 'body/before',
			'switch_block/"}"/before': 'body/after',
			'block/statements:/separator': 'gap/separator',
			'program/toplevel_statements:/separator': 'gap/separator',
			'class_body/class_body_declarations:/separator': 'gap/separator'
		}
	},
	expectDiagnostics: {
		'token-interior-unstructurable': ['hex_floating_point_literal_arm1'],
		'union-slot-routed-repeated': ['annotation_argument_list', 'switch_label_arm'],
		'portable-kind-unclaimed': [
			'annotated_type',
			'annotation_type_declaration',
			'array_creation_expression_arm1',
			'array_creation_expression_arm2',
			'assert_statement_arm',
			'catch_formal_parameter',
			'constructor_body',
			'enum_body',
			'exports_module_directive',
			'formal_parameters_list',
			'object_creation_expression_arm',
			'opens_module_directive',
			'package_declaration',
			'provides_module_directive',
			'record_pattern_component_arm',
			'requires_module_directive',
			'resource_arm',
			'switch_label_arm',
			'synchronized_statement',
			'try_statement_catches',
			'uses_module_directive',
			'variable_declarator',
			'wildcard'
		]
	},
	reparseHosts: {
		hosts: {
			expression: 'class _H { Object _r = $r; }'
		}
	},
	edits: {
		_element_value: { '(element_value_array_initializer)': arm.default },
		_method_header: { '1/0': orVoid },
		_variable_initializer: { '(array_initializer)': arm.default },
		assert_statement: { '0/1': field('condition'), '1/1': field('condition'), '1/3': field('message') },
		class_literal: { 0: ($) => orVoid($, $._unannotated_type) },
		primary_expression: { 2: ($, original) => choice(original, $.qualified_this) },
		formal_parameters: { '1/0': variant('receiver'), '1/1': variant('list') },
		method_invocation_arm: { '0/0': orQualifiedSuper, 2: blank(), 'type_arguments:': optionalTypeArguments },
		method_reference: { 0: orQualifiedSuper, 2: ($) => optional(typeArguments($)), 3: field('name') },
		explicit_constructor_invocation_arm1: { 'type_arguments:': optionalTypeArguments },
		explicit_constructor_invocation_arm2: { 'type_arguments:': optionalTypeArguments },
		scoped_type_identifier: { 0: field('qualifier'), 3: field('name') },
		statement: { '(expression_statement)': arm.default },
		string_literal: { 0: variant('line', { default: true }), 1: variant('text_block') },
		switch_rule: { '2/(expression_statement)': arm.default },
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
		cast_expression: reauthored(
			[
				['misreads-valid-syntax', CAST_MISREAD],
				['rejects-valid-syntax', CAST_OPERAND_REJECTED]
			],
			($, original) =>
				prec(
					original.value,
					prec.dynamic(
						-1,
						edit(original.content.members[1], {
							'value:': choice($.primary_expression, $.unary_expression, $.update_expression, $.cast_expression, $.switch_expression, $.lambda_expression)
						})
					)
				)
		),
		update_expression: reauthored(
			[
				['misreads-valid-syntax', POSTFIX_MISREAD],
				['accepts-invalid-syntax', POSTFIX_OPERAND]
			],
			($, original) =>
				choice(
					...original.content.members.map((arm: GrammarRule, index: number) =>
						index < 2 ? prec.left(original.value + 1, edit(arm, { 'expression:': choice($.primary_expression, $.update_expression_postfix) })) : prec.left(original.value, arm)
					)
				)
		),
		asterisk: reauthored('semantic-gap', WILDCARD_WITNESSES, ($) => seq(field('path', $._name), '.', '*')),
		instanceof_expression: reauthored(
			[
				['semantic-gap', INSTANCEOF_WITNESSES],
				['accepts-invalid-syntax', FINAL_RECORD_PATTERN_WITNESSES]
			],
			($, original) => {
				const [left, keyword] = original.content.members;
				return prec(original.value, seq(left, keyword, field('right', choice($._type, $.type_pattern, $.record_pattern))));
			},
			{ fields: { '3/1': 'right' } }
		),
		type_pattern: reauthored('rejects-valid-syntax', TYPE_PATTERN_WITNESSES, ($, original) => {
			const [, name] = original.members;
			return seq(optional(field('final', 'final')), field('type', $._type), field('name', name));
		}),
		field_access: reauthored('semantic-gap', QUALIFIED_FIELD_WITNESSES, ($, original) => {
			const [object, , dot, member] = original.members;
			const fields = (member.content as ChoiceRule).members.filter((arm) => !(arm.type === 'SYMBOL' && arm.name === 'this'));
			return seq(field('object', orQualifiedSuper($, object.content)), dot, field(member.name, choice(...fields)));
		}),
		qualified_super: vocabulary(($) => prec.dynamic(1, seq(field('object', $._name), '.', field('field', $.super)))),
		qualified_this: vocabulary(($) => prec.dynamic(1, seq(field('object', $._name), '.', field('field', $.this)))),
		_unqualified_object_creation_expression: reauthored('accepts-invalid-syntax', CLASS_INSTANCE_CREATION_WITNESSES, ($, original) => {
			const [keyword, forms, type, args, body] = original.content.members;
			const [annotations] = forms.members[0].members;
			return prec.right(original.value, seq(keyword, optional(typeArguments($)), annotations, type, args, body));
		}),
		_non_empty_type_arguments: vocabulary(($) => edit(copy('type_arguments', { name: '_non_empty_type_arguments' }), { 1: $._type_arguments_optional1 })),
		_simple_type: reauthored('accepts-invalid-syntax', VOID_TYPE_WITNESSES, ($, original) => {
			const [, ...types] = original.members;
			return choice(...types);
		}),
		hex_floating_point_literal: reauthored(
			[
				['accepts-invalid-syntax', BINARY_EXPONENT_WITNESSES],
				['rejects-valid-syntax', SIGNED_INTEGER_WITNESSES]
			],
			($, original) => {
				const [prefix, significand, exponent] = original.content.members;
				const [indicator, sign, , suffix] = exponent.members[0].members;
				return token(seq(prefix, significand, seq(indicator, sign, token(seq(/[0-9]+/, repeat(seq(/_+/, /[0-9]+/)))), suffix)));
			}
		),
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
