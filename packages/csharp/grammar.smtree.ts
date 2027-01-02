/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.smtree/resolutions.json' with { type: 'json' };
import { baseRulesOf } from '../codegen/src/dsl/shared.ts';
import { replaceSymbols } from '../codegen/src/dsl/rule-patterns.ts';
import type { ReplacingFn } from '@semmetree/model/transform';
import type { ChoiceRule, GrammarRule, StringRule, SymbolRule, TokenRule } from '@semmetree/model/grammar-json';
import type { RuntimeRule } from '@semmetree/model/runtime-shapes';
import type { AuthoringRule } from '../codegen/src/grammar-shapes/authoring-rule.ts';
import type { WitnessFormItem } from '../codegen/src/dsl/primitives/rule-cause.ts';
import { blockCommentEnd, blockCommentText } from '../codegen/src/dsl/shared-comments.ts';
import { decimalExponent } from '../codegen/src/dsl/shared-numbers.ts';
import { sharedPunctuation } from '../codegen/src/dsl/shared-punctuation.ts';
import { alias, arm, copy, edit, enrich, field, match, narrow, prec, preference, reauthored, refine, replace, reserved, role, token, variant, vocabulary, wire } from '../codegen/src/dsl/dsl-authoring.ts';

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
const modifier = upstreamRules?.modifier;
if (modifier?.type !== 'PREC_RIGHT' || !isChoiceOfStrings(modifier.content)) throw new Error("C#'s upstream modifier is no longer a choice of keywords");
const WRITTEN_ORDER = ['public', 'private', 'protected', 'internal', 'file', 'static', 'extern', 'new', 'const', 'virtual', 'abstract', 'sealed', 'override', 'readonly', 'unsafe', 'fixed', 'required', 'volatile', 'async', 'partial'];
const MODIFIERS = modifier.content.members.map((member) => member.value).sort((a, b) => WRITTEN_ORDER.indexOf(a) - WRITTEN_ORDER.indexOf(b));
const CONTEXTUAL_KEYWORDS = reservedIdentifier.members.map((member) => member.value);
const RESERVED_KEYWORDS = ['abstract', 'as', 'base', 'bool', 'break', 'byte', 'case', 'catch', 'char', 'checked', 'class', 'const', 'continue', 'decimal', 'default', 'delegate', 'do', 'double', 'else', 'enum', 'event', 'explicit', 'extern', 'false', 'finally', 'fixed', 'float', 'for', 'foreach', 'goto', 'if', 'implicit', 'in', 'int', 'interface', 'internal', 'is', 'lock', 'long', 'namespace', 'new', 'null', 'object', 'operator', 'out', 'override', 'params', 'private', 'protected', 'public', 'readonly', 'ref', 'return', 'sbyte', 'sealed', 'short', 'sizeof', 'stackalloc', 'static', 'string', 'struct', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'uint', 'ulong', 'unchecked', 'unsafe', 'ushort', 'using', 'virtual', 'void', 'volatile', 'while'];

const IDENTIFIER_PRODUCTION = 'C# Identifiers: an available_identifier is an identifier_or_keyword that is not a keyword, and only a verbatim `@` prefix makes a keyword a name';

const RESERVED_KEYWORD_WITNESSES = [
	{ text: 'class C { void F() { int class = 1; } }\n', form: ['class'], kind: 'identifier', production: IDENTIFIER_PRODUCTION }
] as const;

const RANK = { unary: 17, range: 16, relational: 10, patternNot: 9, patternAnd: 8, patternOr: 6, assignment: 2, bareRange: -1 } as const;
const DECISIVE = 20;
const CLASS_TYPE = 19;
const expressionSymbol = { symbol: 'expression' } as const;
const CONDITIONAL_ACCESS_MISREAD = [
	{ text: 'x = a == b?.c;\n', form: [expressionSymbol, '?', { symbol: 'member_binding_expression' }], kind: 'conditional_access_expression', nodeText: 'b?.c' },
	{ text: 'x = !a?.b;\n', form: [expressionSymbol, '?', { symbol: 'member_binding_expression' }], kind: 'conditional_access_expression', nodeText: 'a?.b' },
	{ text: 'x = new T[]?[n];\n', form: [{ symbol: 'type' }, '?'], kind: 'nullable_type', nodeText: 'T[]?' }
] as const;
const primaryOperand = (kind: string, rest: readonly WitnessFormItem[], text: string) =>
	[{ text, form: [{ symbol: 'switch_expression' }, ...rest], kind, production: `C# ${kind}: its operand is a primary_expression, and a switch expression is none` }] as const;
const CHARACTER_ESCAPES = [/[abefnrtv'"\\?0]/, /x[0-9a-fA-F]{1,4}/, /u[0-9a-fA-F]{4}/, /U[0-9a-fA-F]{8}/];

const INVOCATION_OPERAND = primaryOperand('invocation_expression', [{ symbol: 'argument_list' }], 'x = a switch { 1 => 2 }();\n');
const UNBOUND_CALLEE = ['x = f<>(1);\n', 'x = f<,>(1);\n'].map((text) => ({
	text,
	form: [{ symbol: 'generic_name' }, { symbol: 'argument_list' }],
	kind: 'invocation_expression',
	production: 'C# type_argument_list: a call names its type arguments; an unbound generic name stands in typeof and nameof alone'
}));
const ELEMENT_ACCESS_OPERAND = primaryOperand('element_access_expression', [{ symbol: 'bracketed_argument_list' }], 'x = a switch { 1 => 2 }[0];\n');
const MEMBER_ACCESS_OPERAND = primaryOperand('member_access_expression', ['.', { symbol: 'identifier' }], 'x = a switch { 1 => 2 }.b;\n');
const POSTFIX_OPERAND = primaryOperand('postfix_unary_expression', ['!'], 'x = a switch { 1 => 2 }!;\n');
const MEMBER_SHIFT_MISREAD = [{ text: 'x = a.f < b >> c;\n', form: [expressionSymbol, '>>', expressionSymbol], kind: 'binary_expression', nodeText: 'b >> c' }] as const;
const BINDING_SHIFT_MISREAD = [{ text: 'x = a?.f < b >> c;\n', form: [expressionSymbol, '>>', expressionSymbol], kind: 'binary_expression', nodeText: 'b >> c' }] as const;
const GENERIC_NAME_MISREAD = [
	{ text: 'x = i < n >> 1;\n', form: [expressionSymbol, '>>', expressionSymbol], kind: 'binary_expression', nodeText: 'n >> 1' },
	{ text: 'x = i < n >= m;\n', form: [expressionSymbol, '<', expressionSymbol], kind: 'binary_expression', nodeText: 'i < n' }
] as const;
const RANGE_MISREADS = [
	{ text: 'x = a..b..c;\n', form: [expressionSymbol, '..', expressionSymbol], kind: 'range_expression', nodeText: 'a..b' },
	{ text: 'x = [.. a ?? b];\n', form: ['..', expressionSymbol], kind: 'spread_element', nodeText: '.. a ?? b' },
	{ text: 'x = [.. c ? a : b];\n', form: ['..', expressionSymbol], kind: 'spread_element', nodeText: '.. c ? a : b' }
] as const;
const SPREAD_MISREADS = [
	{ text: 'y = x is [.. a + b];\n', form: ['..', { symbol: 'pattern' }], kind: 'binary_expression', nodeText: 'a + b' },
	{ text: 'x = (a)[..b, ..c];\n', form: [expressionSymbol, { symbol: 'bracketed_argument_list' }], kind: 'element_access_expression', nodeText: '(a)[..b, ..c]' }
] as const;
const DEREFERENCE_OPERAND = [
	{ text: 'x = *(int*)p;\n', form: ['*', { symbol: 'cast_expression' }], kind: 'cast_expression' },
	{ text: 'x = *-a;\n', form: ['*', { symbol: 'prefix_unary_expression' }], kind: 'prefix_unary_expression' }
] as const;
const ASSIGNMENT_TARGET = [
	{ text: '*(int*)p = 5;\n', form: [expressionSymbol, '=', expressionSymbol], kind: 'assignment_expression' },
	{ text: 'a?.b = c;\n', form: [expressionSymbol, '=', expressionSymbol], kind: 'assignment_expression' }
] as const;
const LIST_PATTERN_WITNESSES = [
	{ text: 'y = x is [.. var z];\n', form: ['[', '..', { symbol: 'pattern' }, ']'], kind: 'list_pattern' },
	{ text: 'y = x is [.. A or B];\n', form: ['..', { symbol: 'pattern' }], kind: 'or_pattern', nodeText: 'A or B' },
	{ text: 'y = x switch { [1] when z => 1 };\n', form: [{ symbol: 'list_pattern' }, { symbol: 'when_clause' }, '=>', expressionSymbol], kind: 'switch_expression_arm' }
] as const;
const CONSTANT_PATTERN_MISREAD = [
	{ text: 'y = x is Foo && z;\n', form: [expressionSymbol, 'is', { symbol: 'pattern' }], kind: 'is_expression', nodeText: 'x is Foo' },
	{ text: 'y = x is not null || z;\n', form: [expressionSymbol, 'is', { symbol: 'pattern' }], kind: 'is_expression', nodeText: 'x is not null' }
] as const;
const RELATIONAL_PATTERN_MISREAD = [{ text: 'y = x is > 5 && z;\n', form: [expressionSymbol, 'is', { symbol: 'pattern' }], kind: 'is_expression', nodeText: 'x is > 5' }] as const;
const IS_TYPE_MISREAD = [{ text: 'y = x is A switch { 1 => 2 };\n', form: [expressionSymbol, 'switch', { symbol: '_switch_expression_body' }], kind: 'switch_expression', nodeText: 'A switch { 1 => 2 }' }] as const;
const TYPE_PATTERN_MISREAD = [{ text: 'y = x is not A switch { 1 => 2 };\n', form: [expressionSymbol, 'switch', { symbol: '_switch_expression_body' }], kind: 'switch_expression', nodeText: 'A switch { 1 => 2 }' }] as const;
const DECLARATION_PATTERN_MISREAD = [{ text: 'y = x is A.B<C> z;\n', form: [{ symbol: 'type' }, { symbol: '_variable_designation' }], kind: 'declaration_pattern', nodeText: 'A.B<C> z' }] as const;
const RECURSIVE_PATTERN_MISREAD = [{ text: 'y = x is A.B(1, 2);\n', form: [{ symbol: 'type' }, { symbol: 'positional_pattern_clause' }], kind: 'recursive_pattern', nodeText: 'A.B(1, 2)' }] as const;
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

const CLASS_BASE = 'C# class_base: a class_type, a class_type with arguments, or interface_types; a class_type is a type name, `object`, `string` or `dynamic`';
const BASE_LIST_WITNESSES = [
	{ text: 'class A : int* { }\n', form: [':', { symbol: 'type' }], kind: 'base_list', production: CLASS_BASE },
	{ text: 'class A : int { }\n', form: [':', { symbol: 'type' }], kind: 'base_list', production: CLASS_BASE }
] as const;
const STATEMENT_EXPRESSION = 'C# statement_expression: an invocation, an object creation, an assignment, `++` or `--`, or `await`';
const refusedStatement = (text: string, symbol: string) => ({ text, form: [{ symbol }, ';'], kind: 'expression_statement', production: STATEMENT_EXPRESSION }) as const;
const STATEMENT_EXPRESSION_WITNESSES = [
	refusedStatement('(f());\n', 'parenthesized_expression'),
	refusedStatement('-a;\n', 'prefix_unary_expression'),
	refusedStatement('!b;\n', 'prefix_unary_expression'),
	refusedStatement('~a;\n', 'prefix_unary_expression'),
	refusedStatement('&a;\n', 'prefix_unary_expression'),
	refusedStatement('a!;\n', 'postfix_unary_expression')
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

const REAL_EXPONENT_DIGITS = /[0-9][0-9_]*/;
const integerSuffix = () => field('suffix', optional(choice('u', 'U', 'l', 'L', 'ul', 'uL', 'Ul', 'UL', 'lu', 'lU', 'Lu', 'LU')));
const REAL_SUFFIXES = ['f', 'F', 'd', 'D', 'm', 'M'] as const;
const utf8Suffix = () => choice('u8', 'U8');
const verbatimText = () => seq('@"', field('content', repeat(choice(/[^"]/, '""'))), '"');
const realSuffix = () => field('suffix', choice(...REAL_SUFFIXES));
const optionalRealSuffix = () => field('suffix', optional(choice(...REAL_SUFFIXES)));

const attributeItems = ($: Parameters<ReplacingFn>[0]) => field('attributes', seq($.attribute, repeat(seq(',', $.attribute))));
const unlikelyDeclaration = ($: Parameters<ReplacingFn>[0]) => prec(-1, prec.dynamic(-2 * DECISIVE, $.declaration_expression));
const joinedPatterns = (word: string, rank: number): ReplacingFn => ($) => field('patterns', seq(prec.left(rank, $.pattern), prec.right(0, repeat1(prec.left(rank, seq(word, $.pattern))))));
const INTERFACE_IDENTIFIER = new RegExp(String.raw`I\p{Lu}([\p{Ll}\p{Lt}\p{Nl}\p{Mn}\p{Mc}\p{Nd}\p{Pc}](\p{XID_Continue}|\\u[0-9A-Fa-f]{4}|\\U[0-9A-Fa-f]{8})*)?`);
const interfaceIdentifier = ($: Record<string, SymbolRule>) => alias($._interface_identifier!, $.identifier!);
const classCopy = (source: string, name: string, body: GrammarRule) => replace(copy(source, { name }), '.', prec(CLASS_TYPE, body));
const contextualNames = ($: Record<string, SymbolRule>) => [...CONTEXTUAL_KEYWORDS, 'nameof'].map((keyword) => (keyword === 'var' ? prec.dynamic(-DECISIVE - 2, alias(keyword, $.identifier!)) : alias(keyword, $.identifier!)));
const classSimpleName = ($: Record<string, SymbolRule>) => choice($._class_identifier!, alias($._class_generic_name!, $.generic_name!));

const optionalModifiers = ($: Parameters<ReplacingFn>[0]) => optional(field('modifiers', $.modifiers));

// What an operator that binds tightest can stand on, with the name it takes.
const primaryExpression = ($: Record<string, SymbolRule>, name: GrammarRule) =>
	choice(
		'base',
		'this',
		name,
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
		prec.dynamic(-1, $.array_creation_expression),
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
	);

export default grammar(enrich(base), wire({
	resolutions,
	word: ($) => $.identifier,
	supertypes: ($, previous) => [...(previous ?? []), $.argument, $.attribute_argument, $.character_literal_escaped],
	externals: ($, previous) => {
		role($._optional_semi, 'sentinel');
		return previous;
	},
	reserved: {
		global: reauthored('accepts-invalid-syntax', RESERVED_KEYWORD_WITNESSES, () => RESERVED_KEYWORDS),
		// What the name of a class a class extends can't be: a keyword, or a name that reads as an interface's.
		class_name: ($) => [...RESERVED_KEYWORDS, $._interface_identifier]
	},
	options: {
		indent: preference('    '),
		body: { before: preference('indent'), after: preference('dedent') },
		gap: { separator: preference('newline') },
		_: {
			...sharedPunctuation,
			'"->"/before': preference('tight'),
			'"->"/after': preference('tight'),
		},
		prefix_unary_expression_operator: { 'operator:/after': preference('tight') },
		prefix_unary_expression_update: { 'operator:/after': preference('tight') },
		prefix_unary_expression_reference: { '"&"/after': preference('tight') },
		postfix_unary_expression_update: { 'operator:/before': preference('tight') },
		postfix_unary_expression_non_null: { '"!"/before': preference('tight') },
		type_argument_list: { before: preference('tight'), '"<"/after': preference('tight'), '">"/before': preference('tight') },
		block: { before: preference('newline') },
		declaration_list: { before: preference('newline') },
		parenthesized_variable_designation: { before: preference('space') },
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
		integer_literal_hex: { 'radix_prefix:': preference('0x') },
		integer_literal_binary: { 'radix_prefix:': preference('0b') },
		real_literal_point: { 'marker:': preference('e') },
		real_literal_leading_point: { 'marker:': preference('e') },
		real_literal_scientific: { 'marker:': preference('e') },
		interpolation_verbatim_start: { 'mark:': preference('$@') },
		string_literal_encoding: { 'suffix:': preference('u8') },
		raw_string_literal_text: { 'suffix:': preference('u8') },
		verbatim_string_literal_bytes: { 'encoding:': preference('u8') },
		bracketed_argument_list: { before: preference('tight') },
		nullable_type: { '"?"/before': preference('tight') },
		named_argument: { '":"/before': preference('tight') },
		positional_attribute_argument: { '":"/before': preference('tight') },
		subpattern: { '":"/before': preference('tight') },
		list_attribute: { '":"/before': preference('tight') },
		pointer_type: { '"*"/before': preference('tight') },
		function_pointer_type: { '"*"/before': preference('tight'), '"<"/before': preference('tight'), '"<"/after': preference('tight'), '">"/before': preference('tight') },
		calling_convention: { '"["/before': preference('tight') },
		interpolation_alignment_clause: { '","/after': preference('tight'), after: preference('tight') },
		pointer_indirection_expression: { '"*"/after': preference('tight') },
		tuple_pattern: { before: preference('space') },
		class_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		struct_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		interface_declaration: { 'attribute_lists:/(_)/after': preference('newline') },
		record_declaration_class: { 'attribute_lists:/(_)/after': preference('newline') },
		record_declaration_struct: { 'attribute_lists:/(_)/after': preference('newline') },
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
		switch_section_case: { '":"/before': preference('tight'), '":"/after': preference('newline') },
		switch_section_default: { '":"/before': preference('tight'), '":"/after': preference('newline') },
		conditional_access_expression: { '"?"/before': preference('tight') },
		range_expression: { '".."/before': preference('tight'), '".."/after': preference('tight') },
		alias_qualified_name: { '"::"/before': preference('tight'), '"::"/after': preference('tight') },
		labeled_statement: { '":"/before': preference('tight'), '":"/after': preference('newline') },
		enum_member_declaration_list: { before: preference('newline') },
		enum_member_declaration_list_elements: { '_/separator/","/after': preference('newline') },
		base_list_class: { 'implements:/start': preference('tight') },
		constructor_initializer: { '"base"/after': preference('tight'), '"this"/after': preference('tight') },
		declaration_list_body_with_body: { 'terminator:': preference('blank') },
		enum_declaration_with_body: { 'terminator:': preference('blank') },
		attribute_list_plain: { 'trailing_comma:': preference('blank') },
		namespace_declaration: { 'terminator:': preference('blank') },
		_labels: {
			'switch_body/cases:/separator': 'gap/separator',
			'switch_section_case/statements:/separator': 'gap/separator',
			'switch_section_default/statements:/separator': 'gap/separator',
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
		'portable-kind-unclaimed': ['preproc_if', 'preproc_if_in_attribute_list', 'preproc_if_in_enum_member_declaration', 'preproc_if_in_expression', 'preproc_if_in_top_level'],
		'token-interior-unstructurable': ['identifier'],
		'unclassifiable-shape': ['lambda_expression', 'parameter', 'recursive_pattern']
	},
	renderAs: (_$) => ({
		interpolation_regular_start: '$',
		interpolation_verbatim_start: token(field('mark', choice('$@', '@$'))),
		interpolation_raw_start: token(seq('$', field('dollars', optional(/\$+/)))),
		interpolation_start_quote: token.immediate(seq('"""', field('quotes', /"*/))),
		interpolation_end_quote: token.immediate(seq('"""', field('quotes', /"*/))),
		interpolation_open_brace: token.immediate(seq('{', field('braces', /\{*/))),
		interpolation_close_brace: token(seq(field('whitespace', /\s*/), '}', field('braces', /\}*/))),
		interpolation_string_content: /[\s\S]+/,
		raw_string_start: token(seq('"""', field('quotes', /"*/))),
		raw_string_end: token.immediate(seq('"""', field('quotes', /"*/))),
		raw_string_content: /[\s\S]+/
	}),
	reparseHosts: {
		hosts: {
			expression: 'class _H { object _r = $r; }'
		}
	},
	edits: {
		comment: { '1/0/1': blockCommentText, '1/0/2': blockCommentEnd },
		operator_declaration: { 1: optionalModifiers },
		field_declaration: { 1: optionalModifiers },
		event_field_declaration: { 1: optionalModifiers },
		indexer_declaration: { 1: optionalModifiers },
		local_declaration_statement: { 2: () => optional(field('const', 'const')) },
		_bracketed_parameter_list_optional1: { '0/0/1': alias('parameter_array'), '1/0/1/0/1': alias('parameter_array') },
		pattern: { '(constant_pattern)': arm.default },
		statement: { '(expression_statement)': arm.default },
		_function_body: { '1/0/0': arm.default },
		_select_or_group_clause: { '(select_clause)': arm.default },
		switch_statement: { '1/0': variant('parenthesized'), '1/1': variant('tuple') },
		type_parameter_constraint: [{ '0/1/0': field('nullable') }, { 0: variant('class'), 1: variant('struct'), 2: variant('notnull'), 3: variant('unmanaged'), '*': variant('', { default: true }) }],
		integer_literal: [
			{
				'0/0/1': integerSuffix,
				'1/0/0': () => seq(field('radix_prefix', choice('0x', '0X')), /[0-9a-fA-F_]*[0-9a-fA-F]/),
				'1/0/1': integerSuffix,
				'2/0/0': () => seq(field('radix_prefix', choice('0b', '0B')), /[01_]*[01]/),
				'2/0/1': integerSuffix
			},
			{ 0: variant('decimal', { default: true }), 1: variant('hex'), 2: variant('binary') }
		],
		real_literal: [
			{
				'0/0/0': field('integer'),
				'0/0/2': field('fraction'),
				'0/0/3/0': decimalExponent(REAL_EXPONENT_DIGITS),
				'0/0/4': optionalRealSuffix,
				'1/0/1': field('fraction'),
				'1/0/2/0': decimalExponent(REAL_EXPONENT_DIGITS),
				'1/0/3': optionalRealSuffix,
				'2/0/0': field('integer'),
				'2/0/1': decimalExponent(REAL_EXPONENT_DIGITS),
				'2/0/2': optionalRealSuffix,
				'3/0/1': realSuffix
			},
			{ 0: variant('point', { default: true }), 1: variant('leading_point'), 2: variant('scientific'), 3: variant('suffixed') }
		],
		interpolated_string_expression: { 0: variant('regular', { default: true }), 1: variant('verbatim'), 2: variant('raw') },
		base_list: { 0: variant('class'), 1: variant('interfaces') },
		postfix_unary_expression: { 0: variant('update'), 1: variant('non_null') },
		prefix_unary_expression: { 0: variant('operator', { default: true }), 1: variant('update'), 2: variant('reference') },
		prefix_unary_expression_operator: { '.': refine({ plus: { 'operator:': '+' }, dash: { 'operator:': '-' }, bang: { 'operator:': '!' }, tilde: { 'operator:': '~' }, caret: { 'operator:': '^' } }) },
		prefix_unary_expression_update: { '.': refine({ plusPlus: { 'operator:': '++' }, dashDash: { 'operator:': '--' } }) },
		postfix_unary_expression_update: { '.': refine({ plusPlus: { 'operator:': '++' }, dashDash: { 'operator:': '--' } }) },
		using_statement: { 3: field('resources') },
		attribute_argument: { '.': ($) => choice($.named_attribute_argument, $.positional_attribute_argument, $.expression) },
		attribute_list: [
			{
				'.': ($) =>
					choice(
						seq('[', attributeItems($), optional(field('trailing_comma', ',')), ']'),
						seq('[', field('target', choice('field', 'event', 'method', 'param', 'property', 'return', 'type', 'typevar')), ':', attributeItems($), optional(field('trailing_comma', ',')), ']')
					)
			},
			{ 0: variant('plain', { default: true }), 1: variant('targeted') }
		],
		global_attribute: { '.': ($) => seq('[', field('target', choice('assembly', 'module')), ':', attributeItems($), optional(field('trailing_comma', ',')), ']') },
		_for_statement_conditions: { 1: ($) => field('initializers', optional(choice($.variable_declaration, $.statement_expression_list))), 5: ($) => field('update', optional($.statement_expression_list)) },
		yield_statement: { '1/0': variant('return'), '1/1': variant('break') },
		object_creation_expression: { 'type:': narrow.except(match('array_type')), 'arguments:': ($) => optional(prec.dynamic(DECISIVE, $.argument_list)) },
		character_literal: [
			{ '.': () => choice(token(seq("'", /[^'\\]/, "'")), choice(...CHARACTER_ESCAPES.map((escape) => token(seq("'", '\\', field('content', escape), "'"))))) },
			{ 0: variant('plain', { default: true }), 1: variant('escaped'), '1/0': variant('simple', { default: true }), '1/1': variant('hex'), '1/2': variant('unicode_fixed'), '1/3': variant('unicode_wide') }
		],
		escape_sequence: [
			{ '.': () => choice(...CHARACTER_ESCAPES.map((escape) => token(seq('\\', escape)))) },
			{ 0: variant('simple', { default: true }), 1: variant('hex'), 2: variant('unicode_fixed'), 3: variant('unicode_wide') }
		],
		string_literal_encoding: { '.': token.immediate(field('suffix', utf8Suffix())) },
		raw_string_literal_text: { '.': token(field('suffix', utf8Suffix())) },
		verbatim_string_literal: [
			{ '.': choice(token(verbatimText()), token(seq(verbatimText(), field('encoding', utf8Suffix())))) },
			{ 0: variant('text', { default: true }), 1: variant('bytes') }
		],
		preproc_nullable: { 1: field('setting'), 2: field('target') },
		preproc_line: { '1/3/1': field('start_line'), '1/3/3': field('start_character'), '1/3/7': field('end_line'), '1/3/9': field('end_character'), '1/3/11/0': field('character_offset') },
		preproc_pragma: { '1/0/2/0/0/0': identifierOrContextualKeyword, '1/0/2/0/1/0/1/0': identifierOrContextualKeyword, '1/1/1': field('file_name'), '1/1/2': field('guid'), '1/1/3': field('checksum') },
		enum_declaration: { '1/0': variant('with_body'), '1/1': variant('without_body') },
		_declaration_list_body: { 0: variant('with_body'), 1: variant('without_body') },
		_array_base_type: { '.': narrow.except(match('array_type')) },
		array_type: { '.': ($) => seq(field('element', $._array_base_type), field('rank', $.array_rank_specifier), field('dimensions', repeat($.array_rank_specifier))) },
		class_declaration: { 1: field('declaration_list_body') },
		interface_declaration: { 1: field('declaration_list_body') },
		record_declaration: [
			{
				'.': ($) =>
					choice(
						seq($._record_declaration_initializer, field('declaration_list_body', $._declaration_list_body)),
						seq($._record_struct_declaration_initializer, field('declaration_list_body', $._declaration_list_body))
					)
			},
			{ 0: variant('class', { default: true }), 1: variant('struct') }
		],
		struct_declaration: { 1: field('declaration_list_body') },
		type_argument_list: { '.': ($) => seq('<', field('types', optional(seq(optional($.type), repeat(seq(',', optional($.type)))))), '>') },
		conditional_access_expression: { '2/0': variant('member'), '2/1': variant('subscript') },
		implicit_array_creation_expression: { '.': ($) => seq('new', field('rank', $.array_rank_specifier), field('initializer_expression', $.initializer_expression)) },
		_join_header: [{ 1: identifierOrContextualKeyword }, { 1: field('name'), 3: field('source') }],
		_join_body: { 1: field('left'), 3: field('right') },
		_anonymous_object_member_declarator: [{ '0/0': identifierOrContextualKeyword }, { '0/0': field('name'), '0/2': field('value') }],
		_parenthesized_pattern_with_designation: { 1: field('pattern') },
		list_pattern_elements: { 'item:': ($) => choice($.pattern, $.slice_pattern, '..') },
		using_directive: { 1: () => seq('using', flag('static'), flag('unsafe')), 2: ($) => field('argument', choice($.using_directive_alias, $.using_directive_namespace)) },
		non_lvalue_expression: [
			{ '.': narrow.except(match('is_pattern_expression')) },
			{ '(_expression_statement_expression)': ($) => choice($.assignment_expression, $.invocation_expression, $.postfix_unary_expression, $.prefix_unary_expression, $.await_expression, $.object_creation_expression, $.parenthesized_expression) }
		],
		and_pattern: { '.': joinedPatterns('and', RANK.patternAnd) },
		or_pattern: { '.': joinedPatterns('or', RANK.patternOr) },
		_lambda_expression_init: { '.': ($) => seq(field('attribute_lists', repeat($._attribute_list)), staticAsync(), optional(field('type', $.type)), field('parameters', $._lambda_parameters)) },
		positional_pattern_clause: { '.': ($) => prec(1, seq('(', optional(seq($.subpattern, repeat(seq(',', prec.dynamic(3, $.subpattern))))), ')')) },
		interpolation_format_clause: { 1: field('elements') },
		order_by_clause: { '.': ($) => seq('orderby', field('orderings', seq($.ordering, repeat(seq(',', $.ordering))))) },
		anonymous_method_expression: { '.': ($) => seq(staticAsync(), 'delegate', optional(field('parameters', $.parameter_list)), field('block', $.block)) },
		parameter: {
			'2/0': identifierOrContextualKeyword,
			1: ($) => {
				const mode = () => optional(field('mode', prec.dynamic(2, choice('ref', $.ref_readonly, 'out', 'in'))));
				return seq(choice(seq(flag('this'), optional(field('scoped', prec.dynamic(1, 'scoped'))), mode()), seq(mode(), flag('this'))), optional(field('type', $.type)));
			}
		},
		switch_body: { 1: field('cases') },
		switch_section: [{ '0/0/1': ($) => seq($.pattern, optional($.when_clause)) }, { '0/1': ($) => field('label', $.default_switch_label) }, { '0/0': variant('case'), '0/1': variant('default') }],
		extern_alias_directive: { '2/0': identifierOrContextualKeyword },
		_class_declaration_initializer: { 1: optionalModifiers, '3/0': identifierOrContextualKeyword, 4: ($) => seq(optional(field('type_parameters', $.type_parameter_list)), optional(field('parameters', $.parameter_list)), optional(field('base_list', $.base_list))) },
		_struct_declaration_initializer: { 1: optionalModifiers, '4/0': identifierOrContextualKeyword, 5: ($) => seq(optional(field('type_parameters', $.type_parameter_list)), optional(field('parameters', $.parameter_list)), optional(field('interface_base', $.interface_base))) },
		_enum_declaration_initializer: { 1: optionalModifiers, '3/0': identifierOrContextualKeyword, 4: ($) => optional(field('enum_base', $.enum_base)) },
		enum_member_declaration: { '1/0': identifierOrContextualKeyword },
		_interface_declaration_initializer: { 1: optionalModifiers, '3/0': identifierOrContextualKeyword, 5: ($) => optional(field('interface_base', $.interface_base)) },
		_delegate_declaration_initializer: { 1: optionalModifiers, '4/0': identifierOrContextualKeyword },
		_record_declaration_initializer: { 1: optionalModifiers, 3: () => flag('class'), '4/0': identifierOrContextualKeyword, 5: ($) => seq(optional(field('type_parameters', $.type_parameter_list)), optional(field('parameters', $.parameter_list))), 6: ($) => optional(field('base_list', $.base_list)) },
		type_parameter: { '2/0': identifierOrContextualKeyword },
		type_parameter_constraints_clause: { 1: identifierOrContextualKeyword },
		_constructor_declaration_initializer: { 1: optionalModifiers, '2/0': identifierOrContextualKeyword },
		destructor_declaration: { '3/0': identifierOrContextualKeyword },
		method_declaration: { 1: optionalModifiers, '4/0': identifierOrContextualKeyword },
		event_declaration: { 1: optionalModifiers, '5/0': identifierOrContextualKeyword, 6: ($) => field('accessors', $.accessor_list) },
		accessor_declaration: { 1: optionalModifiers, 2: () => field('name', choice('get', 'set', 'init', 'add', 'remove')) },
		conversion_operator_declaration: { 1: optionalModifiers, 3: ($) => seq(optional(field('explicit_interface_specifier', $.explicit_interface_specifier)), 'operator', optional(field('checked', 'checked'))) },
		catch_clause: { 1: ($) => seq(optional(field('declaration', $.catch_declaration)), optional(field('filter', $.catch_filter_clause))) },
		goto_statement: [
			{ '.': ($) => seq('goto', choice(field('label', $._identifier), seq('case', field('value', $.expression)), 'default'), ';') },
			{ '1/0': variant('label', { default: true }), '1/1': variant('case'), '1/2': variant('default') }
		],
		property_declaration: { 1: optionalModifiers, '4/0': identifierOrContextualKeyword, '5/1/0/0': arm.default },
		_parameter_array: { '3/0': identifierOrContextualKeyword },
		tuple_pattern: { 1: ($) => field('elements', seq($._tuple_pattern_element, repeat(seq(',', $._tuple_pattern_element)))) },
		_tuple_pattern_element: { '.': ($) => choice($._identifier, $.discard, $.tuple_pattern) },
		variable_declarator: { '0/0/0': identifierOrContextualKeyword, '0/1': (_$, original) => prec.dynamic(-2, original as AuthoringRule) },
		using_variable_declarator: { '0/0': identifierOrContextualKeyword },
		qualified_identifier: { 0: identifierOrContextualKeyword, '1/0/1': identifierOrContextualKeyword },
		alias_qualified_name: { 0: ($) => field('qualifier', $._identifier) },
		_simple_name: { 0: identifierOrContextualKeyword },
		generic_name: { 0: ($) => field('type', choice(interfaceIdentifier($), $._class_identifier)) },
		calling_convention: [{ '1/1/0/1/0': identifierOrContextualKeyword, '1/1/0/1/1/0/1': identifierOrContextualKeyword }, { '.': (_$, original) => field('convention', original as AuthoringRule) }],
		tuple_element: { '1/0/0': identifierOrContextualKeyword },
		catch_declaration: { '2/0/0': identifierOrContextualKeyword },
		_foreach_statement_initializer: [{ '3/0': ($) => $.foreach_variable_declaration, '3/1': ($) => prec.dynamic(-DECISIVE, $.expression) }, { 3: field('target') }],
		labeled_statement: { 0: identifierOrContextualKeyword },
		_local_function_declaration: { 1: optionalModifiers, '3/0': identifierOrContextualKeyword },
		subpattern: { '0': ($) => optional($._subpattern_optional1) },
		_variable_designation: { 2: ($) => $._identifier },
		from_clause: { '2/0': identifierOrContextualKeyword },
		query_expression: {
			'.': ($) =>
				prec.right(
					seq(
						field('clauses', $.from_clause),
						field('clauses', repeat($._query_clause)),
						field('body', $._select_or_group_clause),
						field('continuations', repeat($.query_continuation))
					)
				)
		},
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
		// A class lists the one class it extends and its interfaces together, and
		// nothing says which is which. A first name is the class, unless it starts
		// with exactly two capitals, the first an `I`, as an interface's does. Where
		// both readings fit, the precedence takes the class.
		_interface_identifier: vocabulary(() => token(prec(1, INTERFACE_IDENTIFIER))),
		_class_generic_name: vocabulary(($) => classCopy('generic_name', '_class_generic_name', seq(field('type', $._class_identifier), field('type_argument_list', $.type_argument_list)))),
		_class_qualified_name: vocabulary(($) => classCopy('qualified_name', '_class_qualified_name', seq(field('qualifier', $._name), '.', field('name', classSimpleName($))))),
		_class_alias_qualified_name: vocabulary(($) => classCopy('alias_qualified_name', '_class_alias_qualified_name', seq(field('qualifier', $._identifier), '::', field('name', classSimpleName($))))),
		_class_type: vocabulary(($) => prec(CLASS_TYPE, choice(reserved('class_name', $.identifier), ...contextualNames($), alias($._class_generic_name, $.generic_name), alias($._class_qualified_name, $.qualified_name), alias($._class_alias_qualified_name, $.alias_qualified_name)))),
		_expression_statement_expression: reauthored('accepts-invalid-syntax', STATEMENT_EXPRESSION_WITNESSES, ($) =>
			choice($.assignment_expression, $.invocation_expression, $.postfix_unary_expression_update, $.prefix_unary_expression_update, $.await_expression, $.object_creation_expression)
		),
		statement_expression_list: vocabulary(($) => seq(field('item', $._expression_statement_expression), repeat(seq(',', field('item', $._expression_statement_expression))))),
		base_list: reauthored('accepts-invalid-syntax', BASE_LIST_WITNESSES, ($) =>
			choice(
				seq(':', field('extends', choice($._class_type, alias('object', $.predefined_type), alias('string', $.predefined_type), $.primary_constructor_base_type)), repeat(seq(',', field('implements', $._name)))),
				seq(':', field('implements', seq($._name, repeat(seq(',', $._name)))))
			)
		),
		interface_base: vocabulary(($) => seq(':', field('types', seq($._name, repeat(seq(',', $._name)))))),
		enum_base: vocabulary(($) => seq(':', field('type', choice($.predefined_type, $._name)))),
		_record_struct_declaration_initializer: vocabulary(($) =>
			seq(
				field('attribute_lists', repeat($._attribute_list)),
				optionalModifiers($),
				'record',
				'struct',
				field('name', $._identifier),
				optional(field('type_parameters', $.type_parameter_list)),
				optional(field('parameters', $.parameter_list)),
				optional(field('interface_base', $.interface_base)),
				field('type_parameter_constraints_clause', repeat($.type_parameter_constraints_clause))
			)
		),
		_subpattern_optional1: vocabulary(($) => seq(field('member', choice($.expression, $._identifier)), ':')),
		default_switch_label: vocabulary(() => 'default'),
		_simple_name_expression: vocabulary(($) => choice($._identifier, prec.dynamic(-1, $.generic_name))),
		_primary_expression: vocabulary({ serves: 'conditional_access_expression' }, ($) => primaryExpression($, $._simple_name_expression)),
		_unary_operand: vocabulary(($) =>
			choice($._primary_expression, $.prefix_unary_expression, $.cast_expression, $.await_expression, alias($._pointer_indirection_expression, $.pointer_indirection_expression))
		),
		conditional_access_expression: reauthored('misreads-valid-syntax', CONDITIONAL_ACCESS_MISREAD, ($, original) =>
			edit(original.content, { 'condition:': $._primary_expression })
		),
		_bound_type_argument_list: vocabulary(($) => edit(copy('type_argument_list', { name: '_bound_type_argument_list' }), { 'types:': seq($.type, repeat(seq(',', $.type))) })),
		_bound_generic_name: vocabulary(($) =>
			edit(copy('generic_name', { name: '_bound_generic_name' }), { 'type_argument_list:': field('type_argument_list', alias($._bound_type_argument_list, $.type_argument_list)) })
		),
		_called_expression: vocabulary({ serves: 'invocation_expression' }, ($) => primaryExpression($, $._identifier)),
		// `f<>(x)` is no call: the brackets are empty in `typeof(G<>)` and
		// `nameof(G<>)` alone.
		invocation_expression: reauthored('accepts-invalid-syntax', [...INVOCATION_OPERAND, ...UNBOUND_CALLEE], ($, original) =>
			edit(original.content, {
				'function:': choice(
					$._called_expression,
					prec.dynamic(DECISIVE, choice(alias($._bound_generic_name, $.generic_name), $.member_access_expression, $.conditional_access_expression)),
					prec.dynamic(2 * DECISIVE, alias('nameof', $.identifier))
				)
			})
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
				edit(original.content, { 'expression:': choice($._primary_expression, $.predefined_type, $.alias_qualified_name), 'name:': $._simple_name_expression })
		),
		member_binding_expression: reauthored('misreads-valid-syntax', BINDING_SHIFT_MISREAD, ($, original) =>
			edit(original, { 'name:': $._simple_name_expression })
		),
		postfix_unary_expression: reauthored('accepts-invalid-syntax', POSTFIX_OPERAND, ($) => {
			const operand = () => field('expression', $._primary_expression);
			return choice(seq(operand(), field('operator', choice('++', '--'))), seq(operand(), '!'));
		}),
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
		range_expression: reauthored('misreads-valid-syntax', RANGE_MISREADS, ($, original) => {
			const [start, dots, end] = edit(original.content, { 'expression2:': $._unary_operand }).members;
			return prec(RANK.range, seq(start, prec.right(RANK.bareRange, seq(dots, optional(prec.left(RANK.range, end.members[0]))))));
		}),
		spread_element: reauthored('misreads-valid-syntax', SPREAD_MISREADS, (_$, original) => original.content.content),
		_pointer_indirection_expression: reauthored('rejects-valid-syntax', DEREFERENCE_OPERAND, ($) => prec.right(RANK.unary, seq('*', field('expression', $._unary_operand)))),
		assignment_expression: reauthored('rejects-valid-syntax', ASSIGNMENT_TARGET, ($, original) =>
			prec.right(RANK.assignment, edit(original, { 'left:': choice($.expression, prec.dynamic(-DECISIVE, $.binary_expression), alias($.bracketed_argument_list, $.element_binding_expression)) }))
		),
		list_pattern: reauthored('rejects-valid-syntax', LIST_PATTERN_WITNESSES, (_$, original) => original.content),
		slice_pattern: vocabulary(($) => prec.dynamic(1, seq('..', field('pattern', $.pattern)))),
		constant_pattern: reauthored('misreads-valid-syntax', CONSTANT_PATTERN_MISREAD, ($) => prec.left(RANK.relational, field('expression', $.expression))),
		recursive_pattern: reauthored('misreads-valid-syntax', RECURSIVE_PATTERN_MISREAD, ($) => {
			const name = () => field('type', prec.dynamic(DECISIVE + 1, $._name));
			const type = () => field('type', $._pattern_type);
			const positional = () => field('positional_pattern_clause', $.positional_pattern_clause);
			const positionalFirst = () => field('positional_pattern_clause', prec.dynamic(DECISIVE + 1, $.positional_pattern_clause));
			const property = () => field('property_pattern_clause', $.property_pattern_clause);
			const designation = () => $._variable_designation;
			return choice(
				seq(name(), positional(), optional(property()), designation()),
				seq(name(), positional(), optional(property())),
				seq(positionalFirst(), designation()),
				positional(),
				seq(type(), positional(), optional(property()), designation()),
				seq(type(), positional(), optional(property())),
				seq(type(), property(), designation()),
				seq(type(), property()),
				seq(positionalFirst(), property(), designation()),
				seq(positionalFirst(), property()),
				seq(property(), designation()),
				property()
			);
		}),
		declaration_pattern: reauthored('misreads-valid-syntax', DECLARATION_PATTERN_MISREAD, ($, original) =>
			edit(original, { 'type:': $._pattern_type })
		),
		_pattern_type: vocabulary(($) => choice(prec.dynamic(DECISIVE + 1, choice($.implicit_type, $.array_type, $._name, $.predefined_type, $.tuple_type)), $.nullable_type)),
		relational_pattern: reauthored('misreads-valid-syntax', RELATIONAL_PATTERN_MISREAD, (_$, original) => prec.left(RANK.relational, original)),
		is_expression: reauthored('misreads-valid-syntax', IS_TYPE_MISREAD, ($, original) => prec(RANK.relational, edit(original.content, { 'right:': choice(prec.dynamic(-1, $.type), $.pattern) }))),
		type_pattern: reauthored('misreads-valid-syntax', TYPE_PATTERN_MISREAD, (_$, original) => prec.dynamic(-2, original.content)),
		negated_pattern: reauthored('misreads-valid-syntax', PATTERN_NOT_MISREAD, (_$, original) => prec(RANK.patternNot, original)),
		argument: reauthored('misreads-valid-syntax', ARGUMENT_MISREAD, ($) => prec(1, choice($.named_argument, $.reference_argument, $.expression, unlikelyDeclaration($)))),
		_argument_name: vocabulary(($) => seq(field('name', $._identifier), ':')),
		named_argument: vocabulary(($) => prec(1, seq($._argument_name, field('value', choice($.reference_argument, $.expression, unlikelyDeclaration($)))))),
		reference_argument: vocabulary(($) => prec(1, seq(field('mode', choice('ref', prec.dynamic(3 * DECISIVE, 'out'), 'in')), field('value', choice($.expression, unlikelyDeclaration($)))))),
		named_attribute_argument: vocabulary(($) => prec(1, seq(field('name', $._identifier), '=', field('value', $.expression)))),
		positional_attribute_argument: vocabulary(($) => prec(1, seq(field('name', $._identifier), ':', field('value', $.expression)))),
		declaration_expression: reauthored('misreads-valid-syntax', TUPLE_ITEM_MISREAD, (_$, original) => prec.dynamic(DECISIVE, original.content)),
		pointer_type: reauthored('misreads-valid-syntax', TUPLE_ITEM_MISREAD, (_$, original) => prec.dynamic(-2, original)),
		tuple_element: reauthored('misreads-valid-syntax', TUPLE_TYPE_MISREAD, ($, original) => edit(original, { 'name:': optional(prec.dynamic(2, $._identifier)) })),
		tuple_expression: reauthored('misreads-valid-syntax', TUPLE_ITEM_MISREAD, ($) => {
			const item = field('elements', choice($.argument, prec.dynamic(1 - DECISIVE, $.declaration_expression)));
			return seq('(', item, repeat1(seq(',', item)), ')');
		}),
		prefix_unary_expression: reauthored('misreads-valid-syntax', PATTERN_OPERAND_MISREAD, ($, original) => {
			const operand = () => field('expression', $.expression);
			return prec(
				original.value,
				choice(
					seq(field('operator', choice('+', '-', '!', '~', prec.dynamic(-DECISIVE, '^'))), operand()),
					seq(field('operator', choice('++', '--')), operand()),
					seq(prec.dynamic(-DECISIVE, '&'), operand())
				)
			);
		}),
		cast_expression: reauthored('misreads-valid-syntax', CAST_MISREAD, ($, original) =>
			edit(original, {
				'value:': choice($.expression, prec.dynamic(-2, choice($.prefix_unary_expression, alias($._pointer_indirection_expression, $.pointer_indirection_expression), $.range_expression)))
			})
		),
		collection_expression: reauthored('misreads-valid-syntax', COLLECTION_MISREAD, (_$, original) => prec.dynamic(-2, original)),
		_class_identifier: vocabulary(($) => choice($.identifier, ...contextualNames($))),
		_identifier: vocabulary(($) => choice($._class_identifier, interfaceIdentifier($))),
		identifier: reauthored('alias-shape', () => identifierToken),
		_declaration_list_body: reauthored('rejects-valid-syntax', TYPE_SEMICOLON_WITNESSES, ($) => choice(withOptionalSemicolon(field('body', $.declaration_list)), ';')),
		enum_declaration: reauthored('rejects-valid-syntax', ENUM_SEMICOLON_WITNESSES, ($) =>
			seq($._enum_declaration_initializer, choice(withOptionalSemicolon(field('body', $.enum_member_declaration_list)), ';'))
		),
		namespace_declaration: reauthored('rejects-valid-syntax', NAMESPACE_SEMICOLON_WITNESSES, ($) =>
			withOptionalSemicolon(seq('namespace', field('name', $._name), field('body', $.declaration_list)))
		),
		modifiers: vocabulary(() => prec.right(field('elements', repeat1(choice(...MODIFIERS))))),
		query_continuation: vocabulary(($) => prec.right(seq('into', field('name', $._identifier), field('clauses', repeat($._query_clause)), field('body', $._select_or_group_clause)))),
		foreach_variable_declaration: vocabulary(($) => seq(field('type', $.type), field('name', choice($._identifier, $.tuple_pattern)))),
		using_directive_alias: vocabulary(($) => seq(field('name', $._identifier), '=', field('type', $.type))),
		using_directive_namespace: vocabulary(($) => field('name', $._name)),
		ref_readonly: vocabulary(() => seq('ref', 'readonly')),
		ordering: vocabulary(($) =>
			refine(seq(field('expression', $.expression), optional(field('direction', choice('ascending', 'descending')))), {
				ascending: { 'direction:': 'ascending' },
				descending: { 'direction:': 'descending' }
			})
		)
	}
}));
