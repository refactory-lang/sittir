/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.smtree/resolutions.json' with { type: 'json' };
import type { FieldRule, GrammarRule, SeqRule, SymbolRule } from '@semmetree/model/grammar-json';
import { blockCommentEnd, blockCommentText } from '../codegen/src/dsl/shared-comments.ts';
import { decimalExponent } from '../codegen/src/dsl/shared-numbers.ts';
import { sharedPunctuation } from '../codegen/src/dsl/shared-punctuation.ts';
import { alias, arm, copy, edit, enrich, field, match, narrow, prec, preference, reauthored, replace, role, token, variant, vocabulary, wire } from '../codegen/src/dsl/dsl-authoring.ts';

const PRIMITIVE_TYPES = ['bool', 'string', 'int', 'int8', 'int16', 'int32', 'int64', 'uint', 'uint8', 'uint16', 'uint32', 'uint64', 'uintptr', 'float32', 'float64', 'rune'] as const;

const UPSTREAM_PRIMARY = 7;

const PREDECLARED_NAMES = [...PRIMITIVE_TYPES, 'iota', 'nil', 'true', 'false', 'new', 'make'] as const;

const GENERIC_TYPE_MISREAD = [
	{ text: 'type C interface { ~pkg.List[int] }\n', form: ['~', { symbol: 'generic_type' }], kind: 'negated_type', read: 'generic_type' }
] as const;

const CONVERSION_MISREAD = [
	{ text: 'package p\nvar q = errors.AsType[E](err)\n', form: [{ symbol: '_type' }, '(', { symbol: '_expression' }, ')'], kind: 'call_expression', read: 'type_conversion_expression' },
	{ text: 'package p\nvar q = *a[b](c)\n', form: ['*', { symbol: '_type' }, '(', { symbol: '_expression' }, ')'], kind: 'unary_expression', nodeText: '*a[b](c)' },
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

const SOURCE_FILE_GAP = [
	{
		text: 'x++\n',
		form: [{ symbol: '_statement' }, '\n'],
		kind: 'source_file',
		meaning:
			'Go spec, Source file organization: SourceFile = PackageClause ";" { ImportDecl ";" } { TopLevelDecl ";" }. The `;` separates the parts of one file (go/ast: File.Decls, one list). Upstream gives statements and declarations an arm each, with a terminator inside it, so a file reads as a list of pairs.'
	}
] as const;

const PACKAGE_WITNESSES = [
	{
		text: 'import "a"\npackage p\n',
		form: [{ symbol: 'import_declaration' }, '\n', { symbol: 'package_clause' }, '\n'],
		kind: 'source_file',
		production: 'Go spec, Source file organization: a file has one package clause, before everything else, where upstream reads one as a declaration anywhere in it'
	}
] as const;

const LIST_PRODUCTION = 'Go spec, Semicolons: to allow complex statements to occupy a single line, a semicolon may be omitted before a closing `)` or `}`';

const CONST_LIST_WITNESSES = [{ text: 'const (a = 1; b = 2)\n', form: ['const', '(', { symbol: 'const_spec' }, ';', { symbol: 'const_spec' }, ')'], kind: 'const_declaration' }] as const;

const VAR_LIST_WITNESSES = [{ text: 'var (a = 1; b = 2)\n', form: ['(', { symbol: 'var_spec' }, ';', { symbol: 'var_spec' }, ')'], kind: 'var_spec_list' }] as const;

const TYPE_LIST_GAP = [
	{
		text: 'type (A int; B = C)\n',
		form: ['type', '(', { symbol: 'type_spec' }, ';', { symbol: 'type_alias' }, ')'],
		kind: 'type_declaration',
		meaning:
			'Go spec, Type declarations: TypeDecl = "type" ( TypeSpec | "(" { TypeSpec ";" } ")" ), as ImportDecl and VarDecl are built (go/ast: GenDecl.Specs). Upstream has a kind for the parenthesized list of the last two and spells this one inside the declaration.'
	}
] as const;

const PARAMETER_PRODUCTION =
	'Go spec, Function types: the final incoming parameter in a function signature may have a type prefixed with `...`; a result and a receiver are no incoming parameters (cmd/compile: "can only use ... with final parameter in list")';

const VARIADIC_BEFORE_LAST_WITNESSES = [
	{
		text: 'func f(a ...int, b int) {}\n',
		form: ['(', { symbol: 'variadic_parameter_declaration' }, ',', { symbol: 'parameter_declaration' }, ')'],
		kind: 'parameter_list',
		production: PARAMETER_PRODUCTION
	}
] as const;

const RESULT_GAP_MEANING =
	'Go spec, Function types: Result = Parameters | Type. A type alone is one unnamed result, as `(int)` is (go/ast: FuncType.Results holds a Field with no Names for both). Upstream puts the bare type where the parameter list stands.';

const variadicResult = (text: string, form: readonly (string | { readonly symbol: string })[], kind: string) => ({ text, form, kind, production: PARAMETER_PRODUCTION }) as const;

const bareResult = (text: string, form: readonly (string | { readonly symbol: string })[], kind: string) => ({ text, form, kind, meaning: RESULT_GAP_MEANING }) as const;

const ASSIGNMENT_WITNESSES = [
	{
		text: 'func f() { a, b += 1, 2 }\n',
		form: [{ symbol: 'expression_list' }, '+=', { symbol: 'expression_list' }],
		kind: 'assignment_statement',
		production:
			'Go spec, Assignment statements: in an assignment operation x op= y, both the left- and right-hand expression lists must contain exactly one single-valued expression (cmd/compile: "syntax error: unexpected op=, expected := or = or comma")'
	}
] as const;

const RANGE_VARIABLES_WITNESSES = [
	{
		text: 'func f() { for a, b, c := range x {} }\n',
		form: [{ symbol: 'expression_list' }, ':=', 'range', { symbol: '_expression' }],
		kind: 'range_clause',
		production:
			'Go spec, For statements with range clause: the iteration variables are at most two for every range expression (cmd/compile: "range clause permits at most two iteration variables")'
	},
	{
		text: 'func f() { for a, b.c := range x {} }\n',
		form: [{ symbol: 'expression_list' }, ':=', 'range', { symbol: '_expression' }],
		kind: 'range_clause',
		production: 'Go spec, For statements with range clause: RangeClause = [ ExpressionList "=" | IdentifierList ":=" ] "range" Expression (cmd/compile: "cannot declare b.c")'
	}
] as const;

const DECLARED_NAMES_WITNESSES = [
	{
		text: 'func f() { a.b := 1 }\n',
		form: [{ symbol: 'expression_list' }, ':=', { symbol: 'expression_list' }],
		kind: 'short_var_declaration',
		production: 'Go spec, Short variable declarations: ShortVarDecl = IdentifierList ":=" ExpressionList (cmd/compile: "non-name a.b on left side of :=")'
	}
] as const;

const DECIMAL_INTEGER_GAP = [
	{
		text: 'x := 0\n',
		form: ['0'],
		kind: 'int_literal',
		meaning: 'Go spec, Integer literals: decimal_lit = "0" | ( "1" … "9" ) [ [ "_" ] decimal_digits ]. `0` is a decimal literal as `1` is; upstream spells it as an alternative of its own, so a decimal number has two forms.'
	}
] as const;

const HEX_FLOAT_GAP = [
	{
		text: 'x := 0x1p-2\n',
		form: ['0', 'x', '1', 'p', '-', '2'],
		kind: 'float_literal',
		meaning: 'Go spec, Floating-point literals: hex_float_lit = "0" ( "x" | "X" ) hex_mantissa hex_exponent, one notation. Upstream spells one alternative for each shape its mantissa takes.'
	}
] as const;

const IMAGINARY_GAP = [
	{
		text: 'x := 0123i\n',
		form: ['0', '1', '2', '3', 'i'],
		kind: 'imaginary_literal',
		meaning:
			'Go spec, Imaginary literals: imaginary_lit = (decimal_digits | int_lit | float_lit) "i"; for backward compatibility, an integer part of decimal digits alone is a decimal integer, even if it starts with a leading `0`, so `0123i` is `123i`. Upstream\'s alternatives also read it as octal.'
	}
] as const;

const METHOD_TYPE_PARAMETERS_WITNESSES = [
	{
		text: 'func (r T) m[A any]() {}\n',
		form: ['func', { symbol: 'parameter_list' }, { symbol: '_field_identifier' }, { symbol: 'type_parameter_list' }, { symbol: 'parameter_list' }, { symbol: 'block' }],
		kind: 'method_declaration'
	}
] as const;

const ALLOCATION_CALL_WITNESSES = [
	{ text: 'x := new(42)\n', form: ['new', { symbol: 'argument_list' }], kind: 'call_expression' },
	{ text: 'x := new(b, c...)\n', form: ['new', { symbol: 'argument_list' }], kind: 'call_expression' },
	{ text: 'x := make(5)\n', form: ['make', { symbol: 'argument_list' }], kind: 'call_expression' }
] as const;

const EMPTY_INITIALIZER_WITNESSES = [
	{ text: 'func f() { if ; x {} }\n', form: ['if', ';', { symbol: '_expression' }, { symbol: 'block' }], kind: 'if_statement' },
	{ text: 'func f() { switch ; x {} }\n', form: ['switch', ';', { symbol: '_expression' }, '{', '}'], kind: 'expression_switch_statement' },
	{ text: 'func f() { switch ; x.(type) {} }\n', form: ['switch', ';', { symbol: '_expression' }, '.', '(', 'type', ')', '{', '}'], kind: 'type_switch_statement' }
] as const;

const ESCAPE_PRODUCTION =
	'Go spec, Rune literals and String literals: escaped_char is `\\` with one of `a b f n r t v \\ "`, octal_byte_value takes exactly three octal digits and hex_byte_value exactly two hex digits; "all other sequences starting with a backslash are illegal"';

const ESCAPE_WITNESSES = [
	{ text: 'x := "\\q"\n', form: ['\\', 'q'], kind: 'escape_sequence', production: ESCAPE_PRODUCTION },
	{ text: 'x := "\\12"\n', form: ['\\', '12'], kind: 'escape_sequence', production: ESCAPE_PRODUCTION }
] as const;

const RUNE_ESCAPE_WITNESSES = [{ text: "x := '\\\"' + y\n", form: ["'", '\\', '"', "'"], kind: 'rune_literal', production: ESCAPE_PRODUCTION }] as const;

const SEMICOLONS = 'Go spec, Semicolons: a semicolon ends every line whose last token is a name, a literal, `break`, `continue`, `fallthrough`, `return`, `++`, `--`, `)`, `]` or `}`, also where no statement can end (cmd/compile: "unexpected newline")';
const TYPE_LINE_WITNESSES = [
	{ text: 'var x []\nint\n', form: ['[', ']', { symbol: '_type' }], kind: 'slice_type', production: SEMICOLONS, counterpart: 'var x []int\n' },
	{ text: 'var x [2]\nint\n', form: ['[', { symbol: '_expression' }, ']', { symbol: '_type' }], kind: 'array_type', production: SEMICOLONS, counterpart: 'var x [2]int\n' },
	{ text: 'var x map[K]\nV\n', form: ['map', '[', { symbol: '_type' }, ']', { symbol: '_type' }], kind: 'map_type', production: SEMICOLONS, counterpart: 'var x map[K]V\n' }
] as const;
const IMPLICIT_LENGTH_LINE_WITNESSES = [
	{ text: 'x := [...]\nint{1}\n', form: ['[', '...', ']', { symbol: '_type' }], kind: 'implicit_length_array_type', production: SEMICOLONS, counterpart: 'x := [...]int{1}\n' }
] as const;
const FUNCTION_LINE_WITNESSES = [
	{ text: 'func f\n() {}\n', form: ['func', { symbol: 'identifier' }, { symbol: 'parameter_list' }, { symbol: 'block' }], kind: 'function_declaration', production: SEMICOLONS, counterpart: 'func f() {}\n' }
] as const;
const METHOD_LINE_WITNESSES = [
	{ text: 'func (r T)\nm() {}\n', form: ['func', { symbol: 'parameter_list' }, { symbol: '_field_identifier' }, { symbol: 'parameter_list' }, { symbol: 'block' }], kind: 'method_declaration', production: SEMICOLONS, counterpart: 'func (r T) m() {}\n' }
] as const;
const FUNC_LITERAL_LINE_WITNESSES = [
	{ text: 'x := func()\n{}\n', form: ['func', { symbol: 'parameter_list' }, { symbol: 'block' }], kind: 'func_literal', production: SEMICOLONS, counterpart: 'x := func() {}\n' }
] as const;
const TYPE_ARGUMENTS_LINE_WITNESSES = [
	{ text: 'g(f[int]\n(y))\n', form: [{ symbol: '_expression' }, { symbol: 'type_arguments' }, { symbol: 'argument_list' }], kind: 'call_expression', production: SEMICOLONS, counterpart: 'g(f[int](y))\n' }
] as const;
const UPDATE_LINE_WITNESSES = [
	{ text: 'func f() { for ;; i++\n{}\n}\n', form: [{ symbol: '_expression' }, '++'], kind: 'inc_statement', production: SEMICOLONS, counterpart: 'func f() { for ;; i++ {}\n}\n' },
	{ text: 'func f() { for ;; i--\n{}\n}\n', form: [{ symbol: '_expression' }, '--'], kind: 'dec_statement', production: SEMICOLONS, counterpart: 'func f() { for ;; i-- {}\n}\n' }
] as const;
const TYPE_SWITCH_LINE_WITNESSES = [
	{ text: 'func f() { switch x.(type)\n{} }\n', form: ['switch', { symbol: '_type_switch_header' }, '{', '}'], kind: 'type_switch_statement', production: SEMICOLONS, counterpart: 'func f() { switch x.(type) {} }\n' }
] as const;
const TYPE_SPEC_LINE_WITNESSES = [
	{ text: 'type T\nint\n', form: [{ symbol: '_type_identifier' }, { symbol: '_type' }], kind: 'type_spec', production: SEMICOLONS, counterpart: 'type T int\n' }
] as const;
const IMPORT_LINE_WITNESSES = [
	{ text: 'import a\n"x"\n', form: [{ symbol: '_package_identifier' }, { symbol: '_string_literal' }], kind: 'import_spec', production: SEMICOLONS, counterpart: 'import a "x"\n' }
] as const;
const TYPE_PARAMETER_LINE_WITNESSES = [
	{ text: 'func f[T\nany]() {}\n', form: [{ symbol: 'identifier' }, { symbol: 'type_elem' }], kind: 'type_parameter_declaration', production: SEMICOLONS, counterpart: 'func f[T any]() {}\n' }
] as const;
const PARAMETER_LINE_WITNESSES = [
	{ text: 'func f(a\nint) {}\n', form: [{ symbol: 'identifier' }, { symbol: '_type' }], kind: 'parameter_declaration', production: SEMICOLONS, counterpart: 'func f(a int) {}\n' }
] as const;
const ELEMENT_LINE_WITNESSES = [
	{ text: 'x := []T{{1}\n}\n', form: ['{', { symbol: 'literal_element' }, '}'], kind: 'literal_value', production: SEMICOLONS, counterpart: 'x := []T{{1}}\n' }
] as const;

const DECIMAL_DIGITS = /[0-9](_?[0-9])*/;
const BINARY_DIGITS = /_?[01](_?[01])*/;
const OCTAL_DIGITS = /_?[0-7](_?[0-7])*/;
const HEX_DIGITS = /_?[0-9a-fA-F](_?[0-9a-fA-F])*/;
const HEX_FLOAT = /0[xX](_?[0-9a-fA-F](_?[0-9a-fA-F])*(\.([0-9a-fA-F](_?[0-9a-fA-F])*)?)?|\.[0-9a-fA-F](_?[0-9a-fA-F])*)[pP][+-]?[0-9](_?[0-9])*/;

const pointFloat = () => seq(field('integer', DECIMAL_DIGITS), '.', field('fraction', optional(DECIMAL_DIGITS)), optional(decimalExponent(DECIMAL_DIGITS)));

const leadingPointFloat = () => seq('.', field('fraction', DECIMAL_DIGITS), optional(decimalExponent(DECIMAL_DIGITS)));

const scientificFloat = () => seq(field('integer', DECIMAL_DIGITS), decimalExponent(DECIMAL_DIGITS));

type Symbols = Readonly<Record<string, SymbolRule<string>>>;

const stringForms = ($: Symbols) => choice($.interpreted_string_literal, $.raw_string_literal);

// The end of an arm that no parse completes: it only makes the marker valid
// after a token that ends its line. Error recovery inserts one missing token
// and never two, so the arm lacks two.
const endsLine = ($: Symbols) => seq($._ends_line, $._refused);

const terminator = ($: Symbols) => choice($.source_file_text, ';', '\0');

const terminatedSpecs = ($: Symbols, spec: GrammarRule) => seq(field('item', spec), repeat(seq(terminator($), field('item', spec))), optional(terminator($)));

const withoutVariadic = () =>
	edit(copy('parameter_list', { name: '_parameter_list_without_variadic' }), {
		'elements:': edit(copy('parameter_list_elements', { name: '_parameter_list_elements_without_variadic' }), { 'item:': narrow.except(match('variadic_parameter_declaration')) })
	});

const orPredeclared = ($: Symbols, original: unknown) => choice(original as GrammarRule, ...PRIMITIVE_TYPES.map((word) => alias(word, $.identifier)));

const optionalPart = (_$: Symbols, original: unknown) => optional(original as GrammarRule);

const declaredName = ($: Symbols) => choice($.identifier, ...PREDECLARED_NAMES.map((word) => alias(word, $.identifier)));

const unnamedResult = ($: Symbols) => edit(copy('parameter_declaration', { name: '_result_type_parameter' }), { '.': field('type', $._simple_type) });

const withTypeParameters = ($: Symbols, original: any): GrammarRule => {
	const [func, receiver, name, ...rest] = original.content.members;
	return prec.right(1, seq(func, receiver, name, field('type_parameters', optional($.type_parameter_list)), ...rest));
};

const withResults = ($: Symbols, holder: GrammarRule) =>
	edit(holder, { 'result:/(parameter_list)': withoutVariadic(), 'result:/(_simple_type)': unnamedResult($) }, { 'result:/(parameter_list)': arm.default });

export default grammar(enrich(base), wire({
	resolutions,
	externals: ($, previous) => [...previous, role($._longest_token, 'sentinel'), role($._ends_line, 'sentinel'), role($._refused, 'sentinel'), $.source_file_text, '==', ':=', '*='],
	layout: { lineMayEndAfter: [';', ','] },
	options: {
		indent: preference('\t'),
		body: { before: preference('indent'), after: preference('dedent') },
		terminator: { kind: preference('source_file_text'), before: preference('tight') },
		_: {
			...sharedPunctuation,
			'":"/before': preference('tight')
		},
		pointer_type: { '"*"/after': preference('tight') },
		unary_expression: { 'operator:/after': preference('tight') },
		import_spec: { '"."/after': preference('space') },
		field_declarations: { after: preference('tight') },
		package_clause: { 'terminator:': preference('line_break'), after: preference('blankline') },
		special_argument_list_group: { 'trailing_comma:': preference('blank'), 'sizes:/start': preference('tight') },
		statement_list: { before: preference('indent'), after: preference('dedent') },
		type_conversion_expression: { 'trailing_comma:': preference('blank') },
		int_literal_binary: { 'radix_prefix:': preference('0b') },
		int_literal_octal_prefixed: { 'radix_prefix:': preference('0o') },
		assignment_statement_plain: { '"="/after': preference('space') },
		int_literal_hex: { 'radix_prefix:': preference('0x') },
		imaginary_literal_binary: { 'radix_prefix:': preference('0b') },
		imaginary_literal_octal: { 'radix_prefix:': preference('0o') },
		imaginary_literal_hex: { 'radix_prefix:': preference('0x') },
		float_literal_point: { 'marker:': preference('e') },
		float_literal_leading_point: { 'marker:': preference('e') },
		float_literal_scientific: { 'marker:': preference('e') },
		imaginary_literal_float_point: { 'marker:': preference('e') },
		imaginary_literal_float_leading_point: { 'marker:': preference('e') },
		imaginary_literal_float_scientific: { 'marker:': preference('e') },
		index_expression: { '"["/before': preference('tight') },
		slice_expression: { '"["/before': preference('tight'), '":"/after': preference('tight') },
		map_type: { '"["/before': preference('tight'), '"]"/after': preference('tight') },
		slice_type: { '"]"/after': preference('tight') },
		array_type: { '"]"/after': preference('tight') },
		implicit_length_array_type: { '"]"/after': preference('tight') },
		block: { '"{"/after': preference('tight'), '"}"/before': preference('tight') },
		literal_value: { before: preference('tight'), '"{"/after': preference('tight'), '"}"/before': preference('tight') },
		elided_literal_value: { '"{"/after': preference('tight'), '"}"/before': preference('tight') },
		variadic_argument: { '"..."/before': preference('tight') },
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
		assignment_statement_compound: { 'operator:/after': preference('space') },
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
			'source_file_statements/item:/separator/kind': 'terminator/kind',
			'source_file_statements/item:/separator/before': 'terminator/before',
			'import_specs/item:/separator/kind': 'terminator/kind',
			'import_specs/item:/separator/before': 'terminator/before',
			'const_specs/item:/separator/kind': 'terminator/kind',
			'const_specs/item:/separator/before': 'terminator/before',
			'var_specs/item:/separator/kind': 'terminator/kind',
			'var_specs/item:/separator/before': 'terminator/before',
			'type_specs/item:/separator/kind': 'terminator/kind',
			'type_specs/item:/separator/before': 'terminator/before',
			'field_declarations/item:/separator/kind': 'terminator/kind',
			'field_declarations/item:/separator/before': 'terminator/before',
			'interface_elems/item:/separator/kind': 'terminator/kind',
			'interface_elems/item:/separator/before': 'terminator/before',
			'statement_list/item:/separator/kind': 'terminator/kind',
			'statement_list/item:/separator/before': 'terminator/before',
			'interface_type/"{"/after': 'body/before',
			'interface_type/"}"/before': 'body/after',
			'const_spec_list/"("/after': 'body/before',
			'const_spec_list/")"/before': 'body/after',
			'var_spec_list/"("/after': 'body/before',
			'var_spec_list/")"/before': 'body/after',
			'type_spec_list/"("/after': 'body/before',
			'type_spec_list/")"/before': 'body/after',
			'expression_case/":"/after': 'body/before',
			'default_case/":"/after': 'body/before',
			'type_case/":"/after': 'body/before',
			'import_spec_list/"("/after': 'body/before',
			'import_spec_list/")"/before': 'body/after',
			'field_declaration_list/"{"/after': 'body/before',
			'field_declaration_list/"}"/before': 'body/after'
		}
	},
	rules: {
		source_file: reauthored('semantic-gap', SOURCE_FILE_GAP, ($) =>
			seq(optional(field('package', $.package_clause)), optional(field('statements', $.source_file_statements)))
		),
		source_file_statements: vocabulary(($) => terminatedSpecs($, choice($._statement, $._top_level_declaration))),
		line_break: vocabulary(() => '\n'),
		_top_level_declaration: reauthored('accepts-invalid-syntax', PACKAGE_WITNESSES, ($, original) => edit(original, { '.': narrow.except(match('package_clause')) })),
		const_declaration: reauthored('rejects-valid-syntax', CONST_LIST_WITNESSES, ($) => seq('const', field('declarators', choice($.const_spec, $.const_spec_list)))),
		const_spec_list: vocabulary(($) => seq('(', optional(field('const_specs', $.const_specs)), ')')),
		const_specs: vocabulary(($) => terminatedSpecs($, $.const_spec)),
		var_spec_list: reauthored('rejects-valid-syntax', VAR_LIST_WITNESSES, ($) => seq('(', optional(field('var_specs', $.var_specs)), ')')),
		var_specs: vocabulary(($) => terminatedSpecs($, $.var_spec)),
		type_declaration: reauthored('semantic-gap', TYPE_LIST_GAP, ($) => seq('type', field('declarators', choice($.type_spec, $.type_alias, $.type_spec_list)))),
		type_spec_list: vocabulary(($) => seq('(', optional(field('type_specs', $.type_specs)), ')')),
		type_specs: vocabulary(($) => terminatedSpecs($, choice($.type_spec, $.type_alias))),
		parameter_list_elements: reauthored('accepts-invalid-syntax', VARIADIC_BEFORE_LAST_WITNESSES, ($) =>
			seq(
				repeat(seq(field('item', $.parameter_declaration), ',')),
				field('item', choice($.parameter_declaration, $.variadic_parameter_declaration)),
				optional(',')
			)
		),
		function_declaration: reauthored(
			[
				['accepts-invalid-syntax', [variadicResult('func h() (...int) {}\n', ['func', { symbol: 'identifier' }, { symbol: 'parameter_list' }, { symbol: 'parameter_list' }, { symbol: 'block' }], 'function_declaration'), ...FUNCTION_LINE_WITNESSES]],
				['semantic-gap', [bareResult('func h() int {}\n', ['func', { symbol: 'identifier' }, { symbol: 'parameter_list' }, { symbol: '_simple_type' }, { symbol: 'block' }], 'function_declaration')]]
			],
			($, original) => choice(withResults($, original), seq('func', $.identifier, optional($.type_parameter_list), endsLine($)))
		),
		method_declaration: reauthored(
			[
				[
					'accepts-invalid-syntax',
					[
						variadicResult('func (r T) m() (...int) {}\n', ['func', { symbol: 'parameter_list' }, { symbol: '_field_identifier' }, { symbol: 'parameter_list' }, { symbol: 'parameter_list' }, { symbol: 'block' }], 'method_declaration'),
						variadicResult('func (r ...T) m() {}\n', ['func', { symbol: 'parameter_list' }, { symbol: '_field_identifier' }, { symbol: 'parameter_list' }, { symbol: 'block' }], 'method_declaration'),
						...METHOD_LINE_WITNESSES
					]
				],
				['semantic-gap', [bareResult('func (r T) m() int {}\n', ['func', { symbol: 'parameter_list' }, { symbol: '_field_identifier' }, { symbol: 'parameter_list' }, { symbol: '_simple_type' }, { symbol: 'block' }], 'method_declaration')]],
				['rejects-valid-syntax', METHOD_TYPE_PARAMETERS_WITNESSES]
			],
			($, original) =>
				choice(
					edit(withResults($, withTypeParameters($, original)), { 'receiver:': withoutVariadic() }),
					seq('func', withoutVariadic(), optional(seq($._field_identifier, optional($.type_parameter_list))), endsLine($))
				)
		),
		method_elem: reauthored(
			[
				['accepts-invalid-syntax', [variadicResult('type I interface { m() (...int) }\n', [{ symbol: '_field_identifier' }, { symbol: 'parameter_list' }, { symbol: 'parameter_list' }], 'method_elem')]],
				['semantic-gap', [bareResult('type I interface { m() int }\n', [{ symbol: '_field_identifier' }, { symbol: 'parameter_list' }, { symbol: '_simple_type' }], 'method_elem')]]
			],
			($, original) => withResults($, original)
		),
		func_literal: reauthored(
			[
				['accepts-invalid-syntax', [variadicResult('x := func() (...int) {}\n', ['func', { symbol: 'parameter_list' }, { symbol: 'parameter_list' }, { symbol: 'block' }], 'func_literal'), ...FUNC_LITERAL_LINE_WITNESSES]],
				['semantic-gap', [bareResult('x := func() int {}\n', ['func', { symbol: 'parameter_list' }, { symbol: '_simple_type' }, { symbol: 'block' }], 'func_literal')]]
			],
			($, original) => choice(withResults($, original), seq('func', $.parameter_list, optional(withoutVariadic()), endsLine($)))
		),
		function_type: reauthored(
			[
				['accepts-invalid-syntax', [variadicResult('type F func() (...int)\n', ['func', { symbol: 'parameter_list' }, { symbol: 'parameter_list' }], 'function_type')]],
				['semantic-gap', [bareResult('type F func() int\n', ['func', { symbol: 'parameter_list' }, { symbol: '_simple_type' }], 'function_type')]]
			],
			($, original) => withResults($, original)
		),
		generic_type: reauthored('misreads-valid-syntax', GENERIC_TYPE_MISREAD, ($, original) =>
			replace(original, '0', field('type', choice($._type_identifier, $.qualified_type)))
		),
		_if_statement_optional1: reauthored('rejects-valid-syntax', EMPTY_INITIALIZER_WITNESSES, ($, original) => edit(original, { 'initializer:': optionalPart })),
		type_conversion_expression: reauthored('misreads-valid-syntax', CONVERSION_MISREAD, ($, original) =>
			edit(original, {
				'type:': choice(
					prec.dynamic(-1, $._type_identifier),
					prec.dynamic(-4, $.generic_type),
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
		call_expression: reauthored([['rejects-valid-syntax', ALLOCATION_CALL_WITNESSES], ['accepts-invalid-syntax', TYPE_ARGUMENTS_LINE_WITNESSES]], ($) =>
			choice(
				prec.dynamic(2, seq(field('function', choice(alias('new', $.identifier), alias('make', $.identifier))), field('arguments', $.special_argument_list))),
				prec(
					UPSTREAM_PRIMARY,
					choice(
						seq(field('function', $._expression), field('type_arguments', optional(prec.dynamic(1, $.type_arguments))), field('arguments', $.argument_list)),
						seq($._expression, $.type_arguments, endsLine($))
					)
				)
			)
		),
		unary_expression: reauthored('accepts-invalid-syntax', SPLIT_PREFIX_WITNESSES, ($, original) =>
			replace(original, '0', choice(original.content.members[0], seq(choice('++', '--', '&&', '&^'), $._longest_token)))
		),
		binary_expression: reauthored('accepts-invalid-syntax', SPLIT_OPERATOR_WITNESSES, ($, original) =>
			replace(original, '4/1', choice(field('operator', '||'), seq(choice('++', '--', '<-'), $._longest_token)))
		),
		assignment_statement: reauthored('accepts-invalid-syntax', ASSIGNMENT_WITNESSES, ($) =>
			choice(
				seq(field('targets', $.expression_list), '=', field('values', $.expression_list)),
				seq(field('left', $._expression), field('operator', choice('*=', '/=', '%=', '<<=', '>>=', '&=', '&^=', '+=', '-=', '|=', '^=')), field('right', $._expression))
			)
		),
		short_var_declaration: reauthored('accepts-invalid-syntax', DECLARED_NAMES_WITNESSES, ($, original) => edit(original, { 'left:': field('names', $.identifier_list) })),
		identifier_list: vocabulary(($) => seq(field('identifier', declaredName($)), repeat(seq(',', field('identifier', declaredName($)))))),
		range_clause: reauthored('accepts-invalid-syntax', RANGE_VARIABLES_WITNESSES, ($) =>
			choice(
				seq('range', field('iterable', $._expression)),
				seq(field('key', $._expression), optional($._range_clause_optional1), '=', 'range', field('iterable', $._expression)),
				seq(field('key', declaredName($)), optional($._range_clause_define_optional1), ':=', 'range', field('iterable', $._expression))
			)
		),
		_range_clause_optional1: vocabulary(($) => seq(',', field('value', $._expression))),
		_range_clause_define_optional1: vocabulary(($) => seq(',', field('value', declaredName($)))),
		int_literal: reauthored('semantic-gap', DECIMAL_INTEGER_GAP, () =>
			token(
				choice(
					/0|[1-9](_?[0-9])*/,
					seq(field('radix_prefix', choice('0b', '0B')), BINARY_DIGITS),
					choice(seq(field('radix_prefix', choice('0o', '0O')), OCTAL_DIGITS), seq('0', OCTAL_DIGITS)),
					seq(field('radix_prefix', choice('0x', '0X')), HEX_DIGITS)
				)
			)
		),
		float_literal: reauthored('semantic-gap', HEX_FLOAT_GAP, () => token(choice(pointFloat(), leadingPointFloat(), scientificFloat(), HEX_FLOAT))),
		imaginary_literal: reauthored('semantic-gap', IMAGINARY_GAP, () =>
			token(
				choice(
					seq(DECIMAL_DIGITS, 'i'),
					seq(field('radix_prefix', choice('0b', '0B')), BINARY_DIGITS, 'i'),
					seq(field('radix_prefix', choice('0o', '0O')), OCTAL_DIGITS, 'i'),
					seq(field('radix_prefix', choice('0x', '0X')), HEX_DIGITS, 'i'),
					seq(pointFloat(), 'i'),
					seq(leadingPointFloat(), 'i'),
					seq(scientificFloat(), 'i'),
					seq(HEX_FLOAT, 'i')
				)
			)
		),
		rune_literal: reauthored('accepts-invalid-syntax', RUNE_ESCAPE_WITNESSES, ($, original) => replace(original, '0/1/1/1/4/0', choice(...['a', 'b', 'f', 'n', 'r', 't', 'v', '\\', "'"]))),
		slice_type: reauthored('accepts-invalid-syntax', TYPE_LINE_WITNESSES, ($, original) => choice(original, seq(choice(seq('[', optional($._expression), ']'), seq('map', '[', $._type, ']'), $._type), endsLine($)))),
		implicit_length_array_type: reauthored('accepts-invalid-syntax', IMPLICIT_LENGTH_LINE_WITNESSES, ($, original) => choice(original, seq('[', '...', ']', endsLine($)))),
		inc_statement: reauthored('accepts-invalid-syntax', UPDATE_LINE_WITNESSES, ($, original) => choice(original, seq($._expression, choice('++', '--'), endsLine($)))),
		type_switch_statement: reauthored('accepts-invalid-syntax', TYPE_SWITCH_LINE_WITNESSES, ($, original) => choice(original, seq('switch', $._type_switch_header, endsLine($)))),
		type_spec: reauthored('accepts-invalid-syntax', TYPE_SPEC_LINE_WITNESSES, ($, original) => choice(original, seq($._type_identifier, optional($.type_parameter_list), endsLine($)))),
		import_spec: reauthored('accepts-invalid-syntax', IMPORT_LINE_WITNESSES, ($, original) => choice(original, seq(choice($.blank_identifier, $._package_identifier), endsLine($)))),
		type_parameter_declaration: reauthored('accepts-invalid-syntax', TYPE_PARAMETER_LINE_WITNESSES, ($, original) => choice(original, seq(original.members[0], endsLine($)))),
		parameter_declaration: reauthored('accepts-invalid-syntax', PARAMETER_LINE_WITNESSES, ($, original) => choice(original, seq(original.members[0].members[0], endsLine($)))),
		literal_element: reauthored('accepts-invalid-syntax', ELEMENT_LINE_WITNESSES, ($, original) => choice(...original.members, seq($.literal_value, endsLine($)))),
		primitive_type: vocabulary(() => choice(...PRIMITIVE_TYPES)),
		escape_sequence: reauthored('accepts-invalid-syntax', ESCAPE_WITNESSES, () =>
			token.immediate(
				seq('\\', choice(/[abfnrtv\\"]/, field('content', /[0-7]{3}/), field('content', /x[0-9a-fA-F]{2}/), field('content', /u[0-9a-fA-F]{4}/), field('content', /U[0-9a-fA-F]{8}/)))
			)
		)
	},
	edits: {
		_expression: { '.': ($, original) => choice(original as GrammarRule, ...PRIMITIVE_TYPES.map((word) => prec.dynamic(-3, alias(word, $.identifier)))) },
		_simple_type: { '.': ($, original) => choice(original as GrammarRule, prec.dynamic(-1, $.primitive_type)) },
		labeled_statement: { 'label:': orPredeclared },
		empty_labeled_statement: { 'label:': orPredeclared },
		method_elem: { 'name:': orPredeclared },
		qualified_type: { 'package:': orPredeclared },
		type_parameter_declaration: { 'name:': orPredeclared },
		variadic_parameter_declaration: { 'name:': orPredeclared },
		parameter_declaration: { 'name:': orPredeclared },
		assignment_statement: { 0: variant('plain', { default: true }), 1: variant('compound') },
		call_expression: { 0: variant('allocation'), 1: variant('call', { default: true }) },
		channel_type: [
			{ '0/1': field('element'), '1/2': field('element'), '2/2': field('element') },
			{ 0: variant('bidirectional', { default: true }), 1: variant('send_only'), 2: variant('receive_only') }
		],
		comment: { '1/0/1': blockCommentText, '1/0/2': blockCommentEnd, 0: variant('line', { default: true }), 1: variant('block') },
		const_declaration: { 'declarators:/(const_spec_list)': arm.default },
		const_spec: [{ 'value:': field('values') }, { '1/0': variant('explicit', { default: true }), 1: variant('implicit', { absent: true }) }],
		block: { 'statement_list:': field('statements') },
		communication_case: { 'statement_list:': field('statements') },
		default_case: [{ 0: alias('default_case_label') }, { 0: field('labels'), 'statement_list:': field('statements') }],
		escape_sequence: {
			0: variant('simple', { default: true }),
			1: variant('octal'),
			2: variant('hex'),
			3: variant('unicode_fixed'),
			4: variant('unicode_wide')
		},
		expression_case: { 'value:': field('labels'), 'statement_list:': field('statements') },
		field_declaration: { '0/0': variant('named', { default: true }), '0/1': variant('embedded') },
		field_declaration_named: [{ 'name:': orPredeclared, 'tag:/0': stringForms }, { 'tag:/0/(raw_string_literal)': arm.default }, { '.': ($, original) => choice(original as GrammarRule, seq((original as SeqRule<readonly SeqRule[]>).members[0]!.members[0]!, endsLine($))) }],
		field_declaration_embedded: [{
			'0/0': blank(),
			'0/1': ($, original) => {
				const type = (original as FieldRule).content;
				const held = choice(type, $.primitive_type);
				return field('type', choice(replace(copy($.pointer_type), 'type:', held), held));
			},
			'tag:/0': stringForms
		}, { 'tag:/0/(raw_string_literal)': arm.default }],
		float_literal: {
			0: variant('point', { default: true }),
			1: variant('leading_point'),
			2: variant('scientific'),
			3: variant('hex')
		},
		for_statement: [
			{ '1/0/0': field('condition'), '1/0/1': field('clause'), '1/0/2': field('clause') },
			{ '1/0/0': variant('condition'), '1/0/1': variant('clause'), '1/0/2': variant('range'), 1: variant('bare', { absent: true, default: true }) }
		],
		imaginary_literal: {
			0: variant('decimal', { default: true }),
			1: variant('binary'),
			2: variant('octal'),
			3: variant('hex'),
			4: variant('float_point'),
			5: variant('float_leading_point'),
			6: variant('float_scientific'),
			7: variant('float_hex')
		},
		import_declaration: [{ 1: field('names') }, { 'names:/(import_spec_list)': arm.default }],
		import_spec: [{ 'path:': stringForms }, { 'path:/(interpreted_string_literal)': arm.default }],
		int_literal: {
			0: variant('decimal', { default: true }),
			1: variant('binary'),
			2: variant('octal'),
			'2/0': variant('prefixed', { default: true }),
			'2/1': variant('legacy'),
			3: variant('hex')
		},
		literal_element: [
			{ '(literal_value)': ($) => alias(copy('literal_value'), $.elided_literal_value) },
			{ '(literal_value)': arm.default }
		],
		package_clause: { '.': ($) => prec.right(seq('package', field('name', $._package_identifier), field('terminator', optional(choice($.line_break, ';'))))) },
		return_statement: { 'expression_list:': field('values') },
		short_var_declaration: { 'right:': field('values') },
		type_case: { 'statement_list:': field('statements') },
		type_instantiation_expression: { 2: field('type_arguments') },
		type_spec: { 'type:': field('value') },
		_type_switch_header: { 'alias:': ($) => field('name', declaredName($)) },
		range_clause: { 0: variant('bare', { default: true }), 1: variant('assign'), 2: variant('define') },
		receive_statement: {
			'.': ($) =>
				choice(
					variant('bare', field('right', $._expression), { default: true }),
					variant('assign', seq(field('targets', $.expression_list), '=', field('values', $._expression))),
					variant('define', seq(field('names', $.identifier_list), ':=', field('values', $._expression)))
				)
		},
		rune_literal: {
			0: variant('plain', { default: true }),
			1: variant('escaped'),
			'1/0': variant('hex'),
			'1/1': variant('octal'),
			'1/2': variant('unicode_fixed'),
			'1/3': variant('unicode_wide'),
			'1/4': variant('simple', { default: true }),
			'1/0/0/1/1': field('content', /x[0-9a-fA-F]{2}/),
			'1/1/0/1/1': field('content', /[0-7]{3}/),
			'1/2/0/1/1': field('content', /u[0-9a-fA-F]{4}/),
			'1/3/0/1/1': field('content', /U[0-9a-fA-F]{8}/)
		},
		select_statement: { 'elements:/(default_case)': ($) => alias(edit(copy.base('default_case'), { 'statement_list:': field('statements') }), $.default_communication_case) },
		slice_expression: { '2/0': variant('simple', { default: true }), '2/1': variant('full') },
		special_argument_list_group: { 0: field('type'), '1/0/1': field('sizes'), '2/0': field('trailing_comma') },
		type_conversion_expression: { '3/0': field('trailing_comma') },
		type_declaration: { 'declarators:/(type_spec_list)': arm.default },
		type_elem: {
			'.': ($) =>
				choice(
					variant('term', field('type', $._type), { default: true }),
					variant('union', seq(field('type', $._type), repeat1(seq('|', field('type', $._type)))))
				)
		},
		var_declaration: [{ 1: field('declarators') }, { 'declarators:/(var_spec_list)': arm.default }],
		var_spec: [{ 'value:': field('values') }, { '1/0': variant('typed', { default: true }), '1/1': variant('inferred') }],
		var_spec_typed: { '.': ($, original) => choice(original as GrammarRule, seq((original as SeqRule).members[0]!, endsLine($))) },
		source_file_text: { '.': /\n+/ }
	}
}));
