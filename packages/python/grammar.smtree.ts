/**
 * grammar.smtree.ts — Grammar extension for python
 *
 * Converted from overrides.json. Each entry wraps an unnamed child
 * at a positional index with a named field.
 *
 * @generated from overrides.json — review before committing
 */

/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.smtree/resolutions.json' with { type: 'json' };
import upstreamGrammar from 'tree-sitter-python/src/grammar.json' with { type: 'json' };
import type { GrammarRule } from '@semmetree/model/grammar-json';
import {
	role,
	field,
	alias,
	variant,
	arm,
	preference,
	rule,
	prec,
	token,
	spellings,
	reauthored,
	replace,
	vocabulary,
	enrich,
	wire,
	copy,
	edit,
	narrow,
	match,
	reserved,
	tupleElements
} from '../codegen/src/dsl/dsl-authoring.ts';

const ANY_CASE_EITHER_ORDER = { case: true, order: true } as const;

const INTERPOLATING = { ...ANY_CASE_EITHER_ORDER, interpolating: true } as const;

const STRING_PREFIXES = {
	r: ANY_CASE_EITHER_ORDER,
	b: ANY_CASE_EITHER_ORDER,
	f: INTERPOLATING,
	t: INTERPOLATING,
	u: ANY_CASE_EITHER_ORDER,
	rb: ANY_CASE_EITHER_ORDER,
	rf: INTERPOLATING,
	rt: INTERPOLATING,
	ur: { case: true, readOnly: true }
} as const;

const STRING_QUOTES = { '"': { singleLine: true }, "'": { singleLine: true }, '"""': {}, "'''": {}, '`': { readOnly: true } } as const;

const STRING_ESCAPE = { escape: '\\' } as const;

const comprehensionClauses = rule('comprehension_clauses', ($) =>
	seq(field('content', $.for_in_clause), repeat(field('content', choice($.for_in_clause, $.if_clause))))
);

const MATCH_BLOCK_WITNESSES = [
	{
		text: 'match x:\n',
		form: ['match', { symbol: 'expression' }, ':', { symbol: '_newline' }],
		kind: 'match_statement',
		production: 'CPython match_stmt: "match" subject_expr \':\' NEWLINE INDENT case_block+ DEDENT'
	}
] as const;

const EXEC_PRODUCTION = 'Python 2 exec_stmt: `exec` expr [`in` test [`,` test]]: an exec takes at most a globals and a locals mapping';
const EXEC_WITNESSES = [
	{ text: 'exec code in a, b, c\n', form: ['exec', { symbol: 'identifier' }, 'in', { symbol: 'expression' }, ',', { symbol: 'expression' }, ',', { symbol: 'expression' }], kind: 'exec_statement', production: EXEC_PRODUCTION }
] as const;

const SPLAT_PRODUCTION =
	'Python match statement (PEP 634): a star pattern `*name` is only an element of a sequence pattern, and a double-star pattern `**name` only the last entry of a mapping pattern (CPython: invalid syntax)';
const SPLAT_OUTSIDE_SEQUENCE_WITNESSES = [
	{ text: 'match x:\n    case C(*a):\n        pass\n', form: [{ symbol: 'splat_pattern' }], kind: 'case_pattern', production: SPLAT_PRODUCTION },
	{ text: 'match x:\n    case [**a]:\n        pass\n', form: [{ symbol: 'splat_pattern' }], kind: 'case_pattern', production: SPLAT_PRODUCTION },
	{ text: 'match x:\n    case *a:\n        pass\n', form: [{ symbol: 'splat_pattern' }], kind: 'case_pattern', production: SPLAT_PRODUCTION },
	{ text: 'match x:\n    case {"k": *a}:\n        pass\n', form: [{ symbol: 'splat_pattern' }], kind: 'case_pattern', production: SPLAT_PRODUCTION },
	{ text: 'match x:\n    case *a | b:\n        pass\n', form: [{ symbol: 'splat_pattern' }], kind: 'case_pattern', production: SPLAT_PRODUCTION }
] as const;
const expressionOrNamed = ($: any) => choice($.expression, $.named_expression);
const WITH_PARENTHESES = ($: any, member: any) => choice(member, $.parenthesized_pattern);
const caseTupleElements = ($: any) => tupleElements(field('item', choice($.case_pattern, $.splat_pattern_list)));
const PARENTHESIZED_PATTERN_GAP = [
	{ text: '(x) = y\n', form: ['(', { symbol: 'pattern' }, ')'], kind: 'tuple_pattern', meaning: 'Binds the entire value, rather than unpacking a one-element tuple.' },
	{
		text: 'match x:\n    case (a):\n        pass\n',
		form: ['(', { symbol: 'pattern' }, ')'],
		kind: 'tuple_pattern',
		meaning: 'Matches what the pattern inside it matches, rather than a one-element sequence, which takes its comma.'
	}
] as const;
const KEYWORD_UNDERSCORE_WITNESSES = [
	{ text: 'match x:\n    case C(_=y): pass\n', form: ['_', '=', { symbol: '_simple_pattern' }], kind: 'keyword_pattern' }
] as const;
const DOUBLE_STAR_WILDCARD_WITNESSES = [
	{ text: 'match x:\n    case {**_}: pass\n', form: ['**', '_'], kind: 'splat_pattern', production: 'Python match statement (PEP 634): a double-star pattern takes a capture target, a name and never the wildcard `_` (CPython: invalid syntax)' }
] as const;
const SPLAT_IN_MAPPING_WITNESSES = [
	{ text: 'match x:\n    case {*a}: pass\n', form: ['{', { symbol: 'splat_pattern' }, '}'], kind: 'dict_pattern', production: SPLAT_PRODUCTION },
	{ text: 'match x:\n    case {**a, "k": v}: pass\n', form: ['{', { symbol: 'splat_pattern' }, ',', { symbol: '_key_value_pattern' }, '}'], kind: 'dict_pattern', production: SPLAT_PRODUCTION },
	{ text: 'match x:\n    case {**a, **b}: pass\n', form: ['{', { symbol: 'splat_pattern' }, ',', { symbol: 'splat_pattern' }, '}'], kind: 'dict_pattern', production: SPLAT_PRODUCTION }
] as const;

const ASSERT_PRODUCTION = 'Python assert_stmt: `assert` expression [`,` expression]: an assert takes its condition and at most one message';
const ASSERT_WITNESSES = [
	{ text: 'assert a, b, c\n', form: ['assert', { symbol: 'expression' }, ',', { symbol: 'expression' }, ',', { symbol: 'expression' }], kind: 'assert_statement', production: ASSERT_PRODUCTION }
] as const;

const ASSIGNMENT_PRODUCTION =
	'CPython assignment: (star_targets "=")+ (yield_expr | star_expressions) | single_target augassign ~ (yield_expr | star_expressions) | single_target ":" expression ["=" annotated_rhs]; annotated_rhs: yield_expr | star_expressions';

const RIGHT_HAND_SIDE_WITNESSES = [
	{ text: 'x += y = 1\n', form: [{ symbol: '_left_hand_side' }, '+=', { symbol: 'assignment' }], kind: 'augmented_assignment', production: ASSIGNMENT_PRODUCTION },
	{ text: 'x += y += 1\n', form: [{ symbol: '_left_hand_side' }, '+=', { symbol: 'augmented_assignment' }], kind: 'augmented_assignment', production: ASSIGNMENT_PRODUCTION },
	{ text: 'x: int = y = 1\n', form: [{ symbol: '_left_hand_side' }, ':', { symbol: 'type' }, '=', { symbol: 'assignment' }], kind: 'assignment', production: ASSIGNMENT_PRODUCTION }
] as const;

const VALUE_LIST_MISREAD = [{ text: 'x = *a, b\n', form: [{ symbol: 'list_splat' }, ',', { symbol: 'expression' }], kind: 'expression_list', nodeText: '*a, b' }] as const;
const FORMAT_VALUE_LIST_MISREAD = [{ text: 'x = f"{*a, b}"\n', form: [{ symbol: 'list_splat' }, ',', { symbol: 'expression' }], kind: 'expression_list', nodeText: '*a, b' }] as const;

const ASSIGNMENT_WITNESSES = [
	{ text: 'x = y: int = 1\n', form: [{ symbol: '_left_hand_side' }, '=', { symbol: 'assignment' }], kind: 'assignment', production: ASSIGNMENT_PRODUCTION },
	{ text: 'x = y += 1\n', form: [{ symbol: '_left_hand_side' }, '=', { symbol: 'augmented_assignment' }], kind: 'assignment', production: ASSIGNMENT_PRODUCTION }
] as const;

const TYPE_PARAM_PRODUCTION =
	'CPython type_params: "[" ",".type_param+ [","] "]"; type_param: NAME [type_param_bound] [type_param_default] | "*" NAME [type_param_starred_default] | "**" NAME [type_param_default]';

const FUNCTION_TYPE_PARAMS_WITNESSES = [
	{
		text: 'def f[1](): pass\n',
		form: ['def', { symbol: 'identifier' }, { symbol: 'type_parameter' }, { symbol: 'parameters' }, ':', { symbol: '_suite' }],
		kind: 'function_definition',
		production: TYPE_PARAM_PRODUCTION
	},
	{
		text: 'def f[int[str]](): pass\n',
		form: ['def', { symbol: 'identifier' }, { symbol: 'type_parameter' }, { symbol: 'parameters' }, ':', { symbol: '_suite' }],
		kind: 'function_definition',
		production: TYPE_PARAM_PRODUCTION
	}
] as const;

const FUNCTION_TYPE_FORM = ['def', { symbol: 'identifier' }, { symbol: 'type_parameter' }, { symbol: 'parameters' }, ':', { symbol: '_suite' }] as const;
const FUNCTION_TYPE_DEFAULT_WITNESSES = [
	{ text: 'def f[T = int](): pass\n', form: FUNCTION_TYPE_FORM, kind: 'function_definition' },
	{ text: 'def f[**P = [int, str]](): pass\n', form: FUNCTION_TYPE_FORM, kind: 'function_definition' }
] as const;
const CLASS_TYPE_DEFAULT_WITNESSES = [
	{ text: 'class C[*Ts = *tuple[int]]: pass\n', form: ['class', { symbol: 'identifier' }, { symbol: 'type_parameter' }, ':', { symbol: '_suite' }], kind: 'class_definition' }
] as const;

const CLASS_TYPE_PARAMS_WITNESSES = [
	{
		text: 'class C[a.b]: pass\n',
		form: ['class', { symbol: 'identifier' }, { symbol: 'type_parameter' }, ':', { symbol: '_suite' }],
		kind: 'class_definition',
		production: TYPE_PARAM_PRODUCTION
	}
] as const;

const UNION_TYPE_MEANING =
	'CPython evaluates `|` between types to one types.UnionType, whose `__args__` hold every member in order (`int | list[str] | None` holds three), whichever of them is a name, a subscription or None; tree-sitter reads the operator as a binary expression wherever a name or None comes first, and nests binary union_types to the left';
const ANNOTATION_UNION_GAP = [{ text: 'x: int | None\n', form: [{ symbol: 'expression' }], kind: 'type', meaning: UNION_TYPE_MEANING }] as const;
const UNION_TYPES_GAP = [
	{ text: 'x: list[str] | dict[str, int] | None\n', form: [{ symbol: 'type' }, '|', { symbol: 'type' }], kind: 'union_type', meaning: UNION_TYPE_MEANING }
] as const;
const UPSTREAM_BITWISE_OR = 14;
const UPSTREAM_BITWISE_AND = 15;
const UPSTREAM_XOR = 16;
const UPSTREAM_CALL = 22;
const BITWISE_RANKS: Readonly<Record<number, number>> = { [UPSTREAM_BITWISE_AND]: UPSTREAM_XOR, [UPSTREAM_XOR]: UPSTREAM_BITWISE_AND };

const BITWISE_ORDER_MISREAD = [
	{ text: 'a ^ b & c\n', form: [{ symbol: 'identifier' }, '&', { symbol: 'identifier' }], kind: 'binary_operator', nodeText: 'b & c' },
	{ text: 'a & b ^ c\n', form: [{ symbol: 'identifier' }, '&', { symbol: 'identifier' }], kind: 'binary_operator', nodeText: 'a & b' }
] as const;
const AWAIT_OPERAND_MISREAD = [{ text: 'async def f():\n    await a ** b\n', form: ['await', { symbol: 'identifier' }], kind: 'binary_operator', read: 'await' }] as const;
const STAR_OPERAND_MISREAD = [
	{ text: 'y = *a.b, z\n', form: ['*', { symbol: 'attribute' }], kind: 'list_splat', read: 'attribute' },
	{ text: 'y = *a | b, z\n', form: ['*', { symbol: 'binary_operator' }], kind: 'list_splat', read: 'binary_operator' },
	{ text: 'B[*a | c]\n', form: ['*', { symbol: 'binary_operator' }], kind: 'list_splat', read: 'binary_operator' }
] as const;
const WITH_TUPLE_MISREAD = [
	{ text: 'with (x := a, b):\n    pass\n', form: [{ symbol: 'named_expression' }, ',', { symbol: 'expression' }], kind: 'tuple', nodeText: '(x := a, b)' }
] as const;
const MATCH_SUBJECT_WITNESSES = [{ text: 'match *[a], b:\n    case c:\n        pass\n', form: ['*', { symbol: 'list' }], kind: 'list_splat' }] as const;

const MAPPING_KEY_PRODUCTION =
	'CPython key_value_pattern: (literal_expr | attr) ":" pattern; attr: name_or_attr "." NAME: a key is a literal or a dotted name, never a capture, the wildcard or another pattern (CPython: invalid syntax)';
const mappingKeyWitness = (key: string, form: string | { readonly symbol: string }) =>
	({ text: `match x:\n    case {${key}: v}:\n        pass\n`, form: ['{', form, ':', { symbol: 'case_pattern' }, '}'], kind: 'dict_pattern', production: MAPPING_KEY_PRODUCTION }) as const;
const MAPPING_KEY_WITNESSES = [
	mappingKeyWitness('_', '_'),
	mappingKeyWitness('[1]', { symbol: '_list_pattern' }),
	mappingKeyWitness('(1, 2)', { symbol: '_tuple_pattern' }),
	mappingKeyWitness('1 | 2', { symbol: 'union_pattern' }),
	mappingKeyWitness('C()', { symbol: 'class_pattern' }),
	mappingKeyWitness('{}', { symbol: 'dict_pattern' })
] as const;

const SUBSCRIPTED_ANNOTATION_WITNESSES = [
	{ text: 'x: A[int][str]\n', form: [{ symbol: 'primary_expression' }, '[', { symbol: 'expression' }, ']'], kind: 'subscript' },
	{ text: 'x: A[int](3)\n', form: [{ symbol: 'primary_expression' }, { symbol: 'argument_list' }], kind: 'call' },
	{ text: 'x: A[int] + B\n', form: [{ symbol: 'primary_expression' }, '+', { symbol: 'primary_expression' }], kind: 'binary_operator' },
	{ text: 'x: A[int] if B else C\n', form: [{ symbol: 'expression' }, 'if', { symbol: 'expression' }, 'else', { symbol: 'expression' }], kind: 'conditional_expression' }
] as const;

const SPLAT_TYPE_PRODUCTION = 'CPython starred_expression: "*" expression; star_annotation: ":" star_expression; no type takes "**"';

const SPLAT_TYPE_WITNESSES = [
	{ text: 'x: tuple[int, **P]\n', form: ['**', { symbol: 'identifier' }], kind: 'splat_type', production: SPLAT_TYPE_PRODUCTION },
	{ text: 'def f(**kw: **P): pass\n', form: ['**', { symbol: 'identifier' }], kind: 'splat_type', production: SPLAT_TYPE_PRODUCTION },
	{ text: 'x: Callable[**P, int]\n', form: ['**', { symbol: 'identifier' }], kind: 'splat_type', production: SPLAT_TYPE_PRODUCTION }
] as const;

const MEMBER_TYPE_MISREAD = [{ text: 'x: A[int] | B[int].C\n', form: [{ symbol: 'type' }, '|', { symbol: 'type' }], kind: 'union_type', read: 'member_type' }] as const;
const SPLAT_TYPE_MISREAD = [
	{ text: 'x: tuple[int, *tuple[str, ...]]\n', form: ['*', { symbol: 'generic_type' }], kind: 'splat_type', read: 'subscript' },
	{ text: 'def f(*args: *tuple[int, ...]): pass\n', form: ['*', { symbol: 'generic_type' }], kind: 'splat_type', read: 'subscript' }
] as const;

const TYPE_ALIAS_WITNESSES = [
	{
		text: 'type a.b = int\n',
		form: ['type', { symbol: 'type' }, '=', { symbol: 'type' }],
		kind: 'type_alias_statement',
		production: 'CPython type_alias: "type" NAME [type_params] "=" expression'
	}
] as const;

const COMPREHENSION_FOR_PRODUCTION =
	"CPython for_if_clause: 'for' star_targets 'in' ~ disjunction ('if' disjunction)*: one iterable, which is a disjunction, with no comma after it";
const comprehensionForWitness = (iterable: string, ...form: readonly (string | { readonly symbol: string })[]) =>
	({ text: `[x for x in ${iterable}]\n`, form: ['for', { symbol: 'identifier' }, 'in', ...form], kind: 'for_in_clause', production: COMPREHENSION_FOR_PRODUCTION }) as const;
const COMPREHENSION_FOR_WITNESSES = [
	comprehensionForWitness('a, b', { symbol: 'identifier' }, ',', { symbol: 'identifier' }),
	comprehensionForWitness('a,', { symbol: 'identifier' }, ','),
	comprehensionForWitness('a, b,', { symbol: 'identifier' }, ',', { symbol: 'identifier' }, ','),
	comprehensionForWitness('lambda: 0', { symbol: 'lambda' }),
	comprehensionForWitness('y := z', { symbol: 'named_expression' })
] as const;
const ASYNC_AWAIT_PRODUCTION = "CPython keywords: 'async' and 'await' are reserved, so neither is a NAME";

const ASYNC_AWAIT_WITNESSES = [
	{ text: 'f(async=1)\n', form: ['async', '=', { symbol: 'expression' }], kind: 'keyword_argument', production: ASYNC_AWAIT_PRODUCTION },
	{ text: 'f(await=1)\n', form: ['await', '=', { symbol: 'expression' }], kind: 'keyword_argument', production: ASYNC_AWAIT_PRODUCTION },
	{ text: 'async = 4\n', form: ['async', '=', { symbol: '_right_hand_side' }], kind: 'assignment', production: ASYNC_AWAIT_PRODUCTION },
	{ text: 'await = 5\n', form: ['await', '=', { symbol: '_right_hand_side' }], kind: 'assignment', production: ASYNC_AWAIT_PRODUCTION }
] as const;

const LEGACY_OCTAL_WITNESSES = [
	{ text: 'x = 0377\n', form: ['0377'], kind: 'integer', meaning: 'Octal 255: Python 2 reads an integer with a leading zero as octal, where upstream lexes it as decimal 377.' },
	{ text: 'x = 0377L\n', form: ['0377', 'L'], kind: 'integer', meaning: 'A long octal 255 in Python 2, where upstream lexes it as a long decimal 377.' }
] as const;

const LEGACY_OCTAL_DIGITS = /0*[1-7][0-7]*/;

const OCTAL_ESCAPE_MISREAD = [
	{ text: 'x = "\\189"\n', form: ['\\', '189'], kind: 'escape_sequence', nodeText: '\\1' },
	{ text: 'x = "\\08"\n', form: ['\\', '08'], kind: 'escape_sequence', nodeText: '\\0' }
] as const;

const LINE_PRODUCTION =
	'Python language reference, Explicit and Implicit line joining: a line break inside parentheses, brackets or braces is white space, wherever the next line starts; any other one ends the statement or needs a backslash before it';
const LINE_BREAK_WITNESSES = [
	{ text: 'x = 1 +\n2\n', form: [{ symbol: 'primary_expression' }, '+', { symbol: 'primary_expression' }], kind: 'binary_operator', production: LINE_PRODUCTION, counterpart: 'x = 1 + 2\n' },
	{ text: 'x = a.\nb\n', form: [{ symbol: 'primary_expression' }, '.', { symbol: 'identifier' }], kind: 'attribute', production: LINE_PRODUCTION, counterpart: 'x = a.b\n' }
] as const;
const BRACKETED_LINE_BREAK_WITNESSES = [
	{ text: 'if c:\n    x = (a +\nb)\n', form: ['(', { symbol: 'expression' }, ')'], kind: 'parenthesized_expression' },
	{ text: 'if c:\n    x = f(lambda:\n1)\n', form: [{ symbol: 'primary_expression' }, { symbol: 'argument_list' }], kind: 'call' }
] as const;

const DECIMAL_INTEGER_PRODUCTION =
	'Python 3 decinteger: nonzerodigit (["_"] digit)* | "0"+ (["_"] "0")*; Python 2 decimalinteger: nonzerodigit digit* | "0": a decimal integer that starts with a zero holds only zeros, and an underscore stands between two digits';
const DECIMAL_INTEGER_WITNESSES = [
	{ text: 'x = 08\n', form: ['08'], kind: 'integer', production: DECIMAL_INTEGER_PRODUCTION },
	{ text: 'x = 0389\n', form: ['0389'], kind: 'integer', production: DECIMAL_INTEGER_PRODUCTION },
	{ text: 'x = 08L\n', form: ['08', 'L'], kind: 'integer', production: DECIMAL_INTEGER_PRODUCTION },
	{ text: 'x = 0_7\n', form: ['0_', '7'], kind: 'integer', production: DECIMAL_INTEGER_PRODUCTION },
	{ text: 'x = 1_\n', form: ['1_'], kind: 'integer', production: DECIMAL_INTEGER_PRODUCTION }
] as const;
const DECIMAL_DIGITS = /[1-9](_?[0-9])*|0(_?0)*/;
const IMAGINARY_DIGITS = /[0-9](_?[0-9])*/;

const LAZY_IMPORT_WITNESSES = {
	import: [{ text: 'lazy import json\n', form: ['lazy', 'import', { symbol: '_import_list' }], kind: 'import_statement' }],
	from: [{ text: 'lazy from json import dumps\n', form: ['lazy', 'from', { symbol: 'dotted_name' }, 'import', { symbol: '_import_list' }], kind: 'import_from_statement' }]
} as const;

const AS_BINDING_PRODUCTION =
	'CPython grammar: `as` binds a target only in a with item (with_item: expression "as" star_target), an except clause (except_block: "except" expression "as" NAME), an import alias (dotted_as_name, import_from_as_name) and a case pattern (as_pattern: or_pattern "as" pattern_capture_target); no expression rule holds `as`, so CPython rejects `x = a as b` and `f(a as b)` with "invalid syntax"';

const NAMED_EXPRESSION_PRODUCTION =
	'CPython grammar: `:=` stands in a named_expression (named_expression: NAME ":=" expression | expression), which only an item between brackets, the condition of an if, elif, while and case, the subject of a match and a decorator take; every other rule takes an expression, which holds no `:=`, so CPython rejects `x = y := a` and `lambda: y := a` with "invalid syntax"';

const NAMED_EXPRESSION_WITNESSES = [
	{ text: 'x = y := a\n', form: [{ symbol: '_left_hand_side' }, '=', { symbol: 'named_expression' }], kind: 'assignment', production: NAMED_EXPRESSION_PRODUCTION },
	{ text: 'f(k=y := a)\n', form: [{ symbol: 'identifier' }, '=', { symbol: 'named_expression' }], kind: 'keyword_argument', production: NAMED_EXPRESSION_PRODUCTION }
] as const;

const AS_OUTSIDE_WITH_WITNESSES = [
	{ text: 'x = a as b\n', form: [{ symbol: '_left_hand_side' }, '=', { symbol: 'as_pattern' }], kind: 'assignment', production: AS_BINDING_PRODUCTION },
	{ text: 'f(a as b)\n', form: ['(', { symbol: 'as_pattern' }, ')'], kind: 'argument_list', production: AS_BINDING_PRODUCTION }
] as const;

const DECORATOR_NAME_WITNESSES = [
	{ text: '@a.b\ndef f(): pass\n', form: ['@', { symbol: 'dotted_name' }], kind: 'dotted_name', read: 'attribute' },
	{ text: '@a.b(x)\ndef f(): pass\n', form: ['@', { symbol: 'dotted_name' }, { symbol: 'argument_list' }], kind: 'dotted_name', read: 'attribute' }
] as const;

const decoratorQualifier = ($: any) => seq(choice(alias($._decorator_qualifier, $.dotted_name), alias($._decorator_keyword, $.dotted_name)), '.');
const decoratorName = (name: string, body: any) => replace(copy('dotted_name', { name }), '.', prec(0, body));

export default grammar(enrich(base), wire({
	resolutions,
	name: 'python',
	reserved: {
		global: ($, previous) => previous ?? [],
		pattern_capture_target: reauthored('accepts-invalid-syntax', DOUBLE_STAR_WILDCARD_WITNESSES, () => [...upstreamGrammar.reserved.global.map(({ value }) => value), '_'])
	},
	supertypes: ($, previous) => [...(previous ?? []), $._statement!],
	externals: ($, prev) => {
		role($._indent, 'indent');
		role($._dedent, 'dedent');
		role($._newline, 'newline');
		return [...(prev ?? []), '(', '[', '{', role($._line_start, 'sentinel'), role($._refused, 'sentinel')];
	},

	// See docs/python-grammar-semmetree-glossary.md::renderAs
	renderAs: ($) => ({
		string_start: token(seq(field('prefix', optional(spellings(STRING_PREFIXES))), field('quote', spellings(STRING_QUOTES, STRING_ESCAPE)))),
		_string_content: alias(token.immediate(/[\s\S]+/), $.string_fragment),
		escape_interpolation: token.immediate(/\{\{|\}\}/),
		string_end: token.immediate(seq(field('content', /(?:\\[\s\S]\r?\n?)*/), field('quote', spellings(STRING_QUOTES, STRING_ESCAPE)))),
		_indent: indent(),
		_dedent: dedent()
	}),
	reparseHosts: {
		hosts: {
			expression: '_ = ($r)',
			type: '_: $r = None',
			pattern: 'for $r in _: pass',
			_simple_statement: '$r',
			_compound_statement: '$r',
			expression_statement: '$r',
			assignment: '$r',
			function_definition: '$r',
			parameters: 'def _f$r:\n    pass',
			parameters_elements: 'def _f($r):\n    pass',
			argument_list: '_f$r',
			dotted_name: 'import $r',
			list_splat: '_f($r)',
			list_splat_pattern: 'a, $r = (1,)',
			attribute: '[$r]',
			subscript: '[$r]',
			parenthesized_expression: 'f($r)'
		}
	},
	groups: {
		comparison_operator_comparator: ($) =>
			seq(
				field(
					'operators',
					choice(
						'<',
						'<=',
						'==',
						'!=',
						'>=',
						'>',
						'<>',
						'in',
						alias($._not_in, 'not in'),
						'is',
						alias($._is_not, 'is not')
					)
				),
				$.primary_expression
			),
		yield_from_clause: ($) => seq('from', $.expression)
	},
	options: {
		decorator_plain: { '"@"/after': preference('tight') },
		decorator_call: { '"@"/after': preference('tight') },
		decorator_expression: { '"@"/after': preference('tight') },
		indent: preference('    '),
		gap: { separator: preference('tight') },
		string_start: { 'quote:': preference('"') },
		integer_hex_long: { 'radix_prefix:': preference('0x'), 'marker:': preference('L') },
		integer_hex_plain: { 'radix_prefix:': preference('0x') },
		integer_octal_long: { 'radix_prefix:': preference('0o'), 'marker:': preference('L') },
		integer_octal_plain: { 'radix_prefix:': preference('0o') },
		integer_binary_long: { 'radix_prefix:': preference('0b'), 'marker:': preference('L') },
		integer_binary_plain: { 'radix_prefix:': preference('0b') },
		integer_legacy_octal_long: { 'marker:': preference('L') },
		integer_decimal_long: { 'marker:': preference('L') },
		integer_decimal_imaginary: { 'marker:': preference('j') },
		float_point: { 'marker:': preference('e') },
		float_leading_point: { 'marker:': preference('e') },
		float_scientific: { 'marker:': preference('e') },
		module: {
			'statements:/separator': preference('tight'),
			'statements:/(function_definition)/after': preference('double_blankline'),
			'statements:/(class_definition)/after': preference('double_blankline'),
			'statements:/(decorated_definition)/after': preference('double_blankline')
		},

		_: {
			'"("/before': preference('tight'),
			'"("/after': preference('tight'),
			'")"/before': preference('tight'),
			'"["/before': preference('tight'),
			'"["/after': preference('tight'),
			'"]"/before': preference('tight'),
			'"{"/after': preference('tight'),
			'"}"/before': preference('tight'),
			'"."/before': preference('tight'),
			'"."/after': preference('tight'),
			'","/before': preference('tight'),
			'_/separator/","/before': preference('tight'),
			'_/separator/";"/before': preference('tight'),
			'":"/before': preference('tight'),
			'":"/after': preference('space'),
			'"->"/before': preference('space'),
			'"->"/after': preference('space'),
			'"="/before': preference('space'),
			'"="/after': preference('space'),
			'":="/before': preference('space'),
			'":="/after': preference('space'),
			'operator:/before': preference('space'),
			'operator:/after': preference('space'),
			'operators:/after': preference('space')
		},
		keyword_argument: { '"="/before': preference('tight'), '"="/after': preference('tight') },
		default_parameter: { '"="/before': preference('tight'), '"="/after': preference('tight') },
		keyword_pattern: { '"="/before': preference('tight'), '"="/after': preference('tight') },
		slice: { '":"/before': preference('tight'), '":"/after': preference('tight') },
		except_clause: { 'group:/before': preference('tight'), 'group:/after': preference('space') },
		spread_pattern: { '"*"/after': preference('tight') },
		map_spread_pattern: { '"**"/after': preference('tight') },
		list_splat: { '"*"/after': preference('tight') },
		dictionary_splat: { '"**"/after': preference('tight') },
		splat_type: { '"*"/after': preference('tight') },
		type_param_type_var_tuple: { '"*"/after': preference('tight') },
		type_param_param_spec: { '"**"/after': preference('tight') },
		unary_operator: { 'operator:/after': preference('tight') },
		interpolation: {
			'debug:/before': preference('tight'),
			'debug:/after': preference('tight')
		},
		comprehension_clauses: { 'content:/separator': preference('space') },
		comparison_operator: { 'comparators:/separator': preference('space') },
		concatenated_string: { 'string:/separator': preference('space') },
		union_pattern: { 'simple_pattern:/separator': preference('space') },
		union_type: { 'type:/separator': preference('space') },
		simple_pattern_negative: { '"-"/after': preference('tight') },
		complex_pattern: { 'negative:/after': preference('tight') },
		chevron: { '">>"/after': preference('space'), after: preference('tight') },

		_labels: {
			'block/statements:/separator': 'gap/separator',
			'decorated_definition/decorators:/separator': 'gap/separator',
			'match_block/alternative:/separator': 'gap/separator',
			'try_statement/except_clauses:/separator': 'gap/separator'
		}
	},

	edits: {
		parenthesized_list_splat: [{ 1: field('content') }, { 'content:/(list_splat)': arm.default }],
		list_splat_pattern: { 1: field('target') },
		dictionary_splat_pattern: { 1: field('target') },
		typed_parameter: { 0: field('name') },
		parenthesized_expression: { 1: ($) => field('expression', choice(expressionOrNamed($), $.yield)) },
		// See docs/python-grammar-semmetree-glossary.md::case_pattern
		case_pattern: { 0: alias('case_as_pattern') },
		// See docs/python-grammar-semmetree-glossary.md::comprehension_clauses
		list_comprehension: [{ 1: ($) => field('body', choice(expressionOrNamed($), $.list_splat)), 2: comprehensionClauses }, { 2: field('clauses') }],
		dictionary_comprehension: [{ 1: ($) => field('body', choice($.pair, $.dictionary_splat)), 2: comprehensionClauses }, { 2: field('clauses') }],
		set_comprehension: [{ 1: ($) => field('body', choice(expressionOrNamed($), $.list_splat)), 2: comprehensionClauses }, { 2: field('clauses') }],
		generator_expression: [{ 1: ($) => field('body', choice(expressionOrNamed($), $.list_splat)), 2: comprehensionClauses }, { 2: field('clauses') }],
		integer: {
			'0/0/0/0': field('radix_prefix'),
			'0/1/0/0': field('radix_prefix'),
			'1/0/0/0': field('radix_prefix'),
			'1/1/0/0': field('radix_prefix'),
			'2/0/0/0': field('radix_prefix'),
			'2/1/0/0': field('radix_prefix'),
			'0/0/0/2': field('marker', choice('L', 'l')),
			'1/0/0/2': field('marker', choice('L', 'l')),
			'2/0/0/2': field('marker', choice('L', 'l')),
			'3/0/0/2': field('marker', choice('L', 'l')),
			'4/0/0/0/1': field('marker', choice('L', 'l')),
			'4/1/0/0/1': field('marker', choice('j', 'J')),
			0: variant('hex'),
			'0/0': variant('long'),
			'0/1': variant('plain', { default: true }),
			1: variant('octal'),
			'1/0': variant('long'),
			'1/1': variant('plain', { default: true }),
			2: variant('binary'),
			'2/0': variant('long'),
			'2/1': variant('plain', { default: true }),
			3: variant('legacy_octal'),
			'3/0': variant('long'),
			'3/1': variant('plain', { default: true }),
			4: variant('decimal', { default: true }),
			'4/0': variant('long'),
			'4/1': variant('imaginary'),
			'4/2': variant('plain', { default: true })
		},
		float: {
			'0/0/0/0': field('integer'),
			'0/0/0/2': field('fraction'),
			'0/0/0/3/0/0': seq(field('marker', choice('e', 'E')), field('exponent_sign', optional(choice('-', '+')))),
			'0/0/0/3/0/1': field('exponent'),
			'0/0/1': field('imaginary', optional(choice('j', 'J'))),
			'1/0/0/0': field('integer'),
			'1/0/0/2': field('fraction'),
			'1/0/0/3/0/0': seq(field('marker', choice('e', 'E')), field('exponent_sign', optional(choice('-', '+')))),
			'1/0/0/3/0/1': field('exponent'),
			'1/0/1': field('imaginary', optional(choice('j', 'J'))),
			'2/0/0/0': field('integer'),
			'2/0/0/1/0': seq(field('marker', choice('e', 'E')), field('exponent_sign', optional(choice('-', '+')))),
			'2/0/0/1/1': field('exponent'),
			'2/0/1': field('imaginary', optional(choice('j', 'J'))),
			0: variant('point', { default: true }),
			1: variant('leading_point'),
			2: variant('scientific')
		},
		escape_sequence: {
			0: variant('unicode_fixed'),
			1: variant('unicode_wide'),
			2: variant('hex'),
			3: variant('octal'),
			4: variant('line_break'),
			5: variant('simple', { default: true }),
			6: variant('named')
		},
		line_continuation: {
			0: variant('newline', { default: true }),
			1: variant('nul')
		},
		// See docs/python-grammar-semmetree-glossary.md::parameters
		parameters: [{ '1/0': alias('parameters_elements') }, { '1/0': field('elements') }],
		lambda_parameters: {
			'.': alias('parameters_elements')
		},
		set: {
			1: alias('collection_elements')
		},

		argument_list: {
			1: field('arguments')
		},
		call: { 'arguments:/(argument_list)': arm.default },

		class_pattern: {
			0: field('name'),
			2: ($) => field('arguments', optional($.class_pattern_arguments))
		},

		list_pattern_case_patterns: { 'item:': ($) => choice($.case_pattern, $.splat_pattern_list) },

		comparison_operator: {
			0: field('left'),
			1: field('comparators')
		},

		complex_pattern: {
			0: field('negative'),
			1: field('left'),
			2: field('operator'),
			3: field('right')
		},

		conditional_expression: {
			0: field('body'),
			2: field('condition'),
			4: field('alternative')
		},

		pattern: { '.': WITH_PARENTHESES },

		// See docs/python-grammar-semmetree-glossary.md::_simple_pattern
		_simple_pattern: [
			{ '10': ($) => choice($.integer, $.float, seq('-', field('value', choice($.integer, $.float)))) },
			{ '10/2': variant('negative') }
		],

		constrained_type: {
			0: field('base_type'),
			2: field('constraint')
		},

		decorated_definition: { 0: field('decorators') },

		dictionary: {
			1: field('elements')
		},

		except_clause: [
			{ '1/0': field('group') },
			{ '2/0/0': variant('named'), '2/0/1': variant('list') },
			{ '2/0': variant('exception') },
			{ 2: field('exception'), 4: field('body') }
		],

		finally_clause: {
			2: field('body')
		},

		generic_type: {
			0: field('name')
		},

		import_statement: {
			'(names)/name:/(aliased_import)': ($) => alias(copy('aliased_import'), $.namespace_import_declaration)
		},
		_aliased_import_import_statement: { 0: field('module'), 2: field('name') },
		// See docs/python-grammar-semmetree-glossary.md::import_from_statement
		import_from_statement: [
			{ '4/2': alias('parenthesized_import_list') }
		],
		future_import_statement: { '3/1': alias('parenthesized_import_list') },
		// See docs/python-grammar-semmetree-glossary.md::_parenthesized_import_list
		_parenthesized_import_list: { 1: alias('import_list') },

		interpolation: {
			'2/0': field('debug')
		},

		keyword_pattern: { 2: field('value') },

		slice: {
			0: field('start'),
			2: field('stop'),
			3: field('step')
		},

		splat_pattern: { 0: variant('list'), 1: variant('dictionary') },

		string: {
			1: field('content')
		},
		format_specifier: [{ '1/0/0': token.immediate(prec(1, /[^{}]+/)) }, { '1/0': field('elements') }],

		try_statement: {
			3: field('except_clauses')
		},

		relative_import: { 0: field('level'), '1/0': field('name') },
		global_statement: { 1: field('names') },
		nonlocal_statement: { 1: field('names') },
		dotted_name: {
			0: ($) => field('qualifier', optional(seq($.dotted_name, '.'))),
			1: ($) => field('name', $.identifier)
		},
		if_statement: [
			{ 1: ($) => field('condition', expressionOrNamed($)), 4: ($) => optional(field('alternative', choice($.elif_clause, $.else_clause))), 5: blank() },
			{ '4/0/0/1': arm.default }
		],
		elif_clause: [
			{ 1: ($) => field('condition', expressionOrNamed($)), 3: ($) => seq(field('consequence', $._suite), optional(field('alternative', choice($.elif_clause, $.else_clause)))) },
			{ '3/1/0/0/1': arm.default }
		],
		if_clause: { 1: ($) => field('condition', expressionOrNamed($)) },
		while_statement: { 1: ($) => field('condition', expressionOrNamed($)) },
		argument_list_elements: { 'item:': ($, item) => choice(item, $.named_expression) },
		_collection_elements: { 'item:': ($, item) => choice(item, $.named_expression) },
		print_statement: { '(print_statement_plain)': arm.default },

		assignment: { '1/0': variant('untyped'), '1/1': variant('uninitialized'), '1/2': variant('typed') },

		expression_statement: {
			1: variant('tuple')
		},
		expression_statement_tuple: { 'item:': ($) => choice($.expression, $.list_splat) },
		expression_list: { 'item:': ($) => choice(expressionOrNamed($), $.list_splat) },
		_expressions: { '(expression_list)': ($) => alias($._expression_list_without_named, $.expression_list) },
		subscripts: { 'subscript:': ($) => choice(expressionOrNamed($), $.slice, $.list_splat) },

		with_clause: [
			{ '1/0': () => prec.dynamic(1, '(') },
			{
				0: variant('bare', { default: true }),
				1: variant('parenthesized')
			}
		],

		// See docs/python-grammar-semmetree-glossary.md::_suite
		_suite: { 0: variant('inline'), 1: variant('block', { default: true }), 2: variant('empty') }
	},
	expectDiagnostics: {
		'patch-without-cause': [
			'dictionary_comprehension',
			'generator_expression',
			'list_comprehension',
			'set_comprehension'
		],
		'rule-reauthored-without-cause': [
			'_simple_pattern',
			'print_statement'
		]
	},
	rules: {
		integer: reauthored(
			[
				['semantic-gap', LEGACY_OCTAL_WITNESSES],
				['accepts-invalid-syntax', DECIMAL_INTEGER_WITNESSES]
			],
			($, original) => {
				const [hex, octal, binary] = original.content.members;
				return token(
					choice(
						hex,
						octal,
						binary,
						seq('0', LEGACY_OCTAL_DIGITS, optional(/[Ll]/)),
						seq(choice(seq(DECIMAL_DIGITS, /[Ll]/), seq(IMAGINARY_DIGITS, /[jJ]/), DECIMAL_DIGITS))
					)
				);
			}
		),
		escape_sequence: reauthored('misreads-valid-syntax', OCTAL_ESCAPE_MISREAD, (_$, original) => edit(original, { '0/1/3': /[0-7]{1,3}/ })),
		// See docs/python-grammar-semmetree-glossary.md::decorated_definition
		decorated_definition: reauthored(
			[
				['accepts-invalid-syntax', LINE_BREAK_WITNESSES],
				['rejects-valid-syntax', BRACKETED_LINE_BREAK_WITNESSES]
			],
			($, original) => edit(original, { '0/0': ($$, decorator) => choice(decorator as GrammarRule, seq($$._line_start, $$._refused)) })
		),
		_exec_statement_optional1: reauthored('accepts-invalid-syntax', EXEC_WITNESSES, ($) => seq('in', field('globals', $.expression), optional($.__exec_statement_optional1_optional1))),
		__exec_statement_optional1_optional1: vocabulary(($) => seq(',', field('locals', $.expression))),
		assert_statement: reauthored('accepts-invalid-syntax', ASSERT_WITNESSES, ($) =>
			seq('assert', field('condition', $.expression), optional($._assert_statement_optional1))
		),
		_assert_statement_optional1: vocabulary(($) => seq(',', field('message', $.expression))),
		keyword_identifier: reauthored('accepts-invalid-syntax', ASYNC_AWAIT_WITNESSES, ($) =>
			choice(prec(-3, choice(alias('print', $.identifier), alias('exec', $.identifier))), alias('type', $.identifier), alias('match', $.identifier), alias('lazy', $.identifier))
		),
		decorator: reauthored('misreads-valid-syntax', DECORATOR_NAME_WITNESSES, ($, original) => {
			const [at, , newline] = original.members;
			const path = field('path', choice($.identifier, $.keyword_identifier, alias($._decorator_dotted_name, $.dotted_name)));
			const end = field('newline', alias(newline, $.newline));
			return choice(
				prec.dynamic(1, variant('plain', seq(at, path, end), { default: true })),
				prec.dynamic(1, variant('call', seq(at, path, field('arguments', $.argument_list), end))),
				variant('expression', seq(at, field('expression', expressionOrNamed($)), end))
			);
		}),
		_decorator_dotted_name: vocabulary(($) => decoratorName('_decorator_dotted_name', seq(field('qualifier', decoratorQualifier($)), field('name', $.identifier)))),
		_decorator_qualifier: vocabulary(($) =>
			decoratorName('_decorator_qualifier', seq(field('qualifier', optional(decoratorQualifier($))), field('name', $.identifier)))
		),
		_decorator_keyword: vocabulary(($) => decoratorName('_decorator_keyword', field('name', $.keyword_identifier))),
		import_statement: reauthored('rejects-valid-syntax', LAZY_IMPORT_WITNESSES.import, ($, original) => seq(field('lazy', optional('lazy')), ...original.members)),
		import_from_statement: reauthored('rejects-valid-syntax', LAZY_IMPORT_WITNESSES.from, ($, original) => seq(field('lazy', optional('lazy')), ...original.members)),
		_disjunction: vocabulary(() =>
			edit(
				copy('expression', { name: '_disjunction' }),
				{ '.': narrow.except(match('conditional_expression'), match('lambda'), match('named_expression'), match('as_pattern')) },
				{ '.': (_$, disjunction) => prec(1, disjunction) }
			)
		),
		for_in_clause: reauthored('accepts-invalid-syntax', COMPREHENSION_FOR_WITNESSES, ($, original) => edit(original, { 4: field('right', $._disjunction), 5: blank() })),
		match_statement: reauthored('rejects-valid-syntax', MATCH_SUBJECT_WITNESSES, ($, original) => edit(original, { 1: field('subject', choice(expressionOrNamed($), $.expression_list)) })),
		_expression_list_without_named: vocabulary(() => edit(copy('expression_list', { name: '_expression_list_without_named' }), { 'item:': ($) => choice($.expression, $.list_splat) })),
		with_item: reauthored('misreads-valid-syntax', WITH_TUPLE_MISREAD, ($, original) =>
			edit(original, { 0: field('value', edit(copy('expression', { name: '_expression_without_named' }), { '.': narrow.except(match('named_expression')) })) })
		),
		_match_block: reauthored('accepts-invalid-syntax', MATCH_BLOCK_WITNESSES, ($, original) => original.members[0]),
		expression: reauthored('accepts-invalid-syntax', [...AS_OUTSIDE_WITH_WITNESSES, ...NAMED_EXPRESSION_WITNESSES], ($, original) => edit(original, { '.': narrow.except(match('as_pattern'), match('named_expression')) })),
		primary_expression: reauthored('misreads-valid-syntax', STAR_OPERAND_MISREAD, ($, original) => edit(original, { '.': narrow.except(match('list_splat_pattern')) })),
		binary_operator: reauthored('misreads-valid-syntax', BITWISE_ORDER_MISREAD, ($, original) =>
			choice(...original.members.map((arm: any) => (arm.value in BITWISE_RANKS ? prec.left(BITWISE_RANKS[arm.value]!, arm.content) : arm)))
		),
		await: reauthored('misreads-valid-syntax', AWAIT_OPERAND_MISREAD, ($) => prec.right(UPSTREAM_CALL, seq('await', field('expression', $.primary_expression)))),
		_right_hand_side: reauthored(
			[
				['accepts-invalid-syntax', RIGHT_HAND_SIDE_WITNESSES],
				['misreads-valid-syntax', VALUE_LIST_MISREAD]
			],
			($) => choice($.expression, alias($._expression_list_without_named, $.expression_list), $.yield)
		),
		_f_expression: reauthored('misreads-valid-syntax', FORMAT_VALUE_LIST_MISREAD, ($) => choice($.expression, alias($._expression_list_without_named, $.expression_list), $.yield)),
		assignment: reauthored('accepts-invalid-syntax', ASSIGNMENT_WITNESSES, ($, original) =>
			edit(original, { '1/0/1': field('right', choice($._right_hand_side, $.assignment_untyped)) })
		),
		function_definition: reauthored(
			[
				['accepts-invalid-syntax', FUNCTION_TYPE_PARAMS_WITNESSES],
				['rejects-valid-syntax', FUNCTION_TYPE_DEFAULT_WITNESSES]
			],
			($, original) => edit(original, { 3: field('type_parameters', optional($.type_params)) })
		),
		class_definition: reauthored(
			[
				['accepts-invalid-syntax', CLASS_TYPE_PARAMS_WITNESSES],
				['rejects-valid-syntax', CLASS_TYPE_DEFAULT_WITNESSES]
			],
			($, original) => edit(original, { 2: field('type_parameters', optional($.type_params)) })
		),
		type_param: vocabulary(($) =>
			choice(
				variant('type_var', seq(field('name', $.identifier), optional($._type_param_optional1), optional($._type_param_default))),
				variant('type_var_tuple', seq('*', field('name', $.identifier), optional($._type_param_default))),
				variant('param_spec', seq('**', field('name', $.identifier), optional($._type_param_default)))
			)
		),
		_type_param_optional1: vocabulary(($) => seq(':', field('bound', $.type))),
		_type_param_default: vocabulary(($) => seq('=', field('default', $.type))),
		type_params: vocabulary(($) => seq('[', field('items', $.type_params_items), ']')),
		type_params_items: vocabulary(($) =>
			seq(field('item', $.type_param), repeat(seq(',', field('item', $.type_param))), optional(','))
		),
		type: reauthored('semantic-gap', ANNOTATION_UNION_GAP, ($, original) =>
			choice(prec(1, edit(copy('expression', { name: '_annotation_expression' }), { '.': narrow.except(match('as_pattern'), match('named_expression')) })), ...original.members.slice(1))
		),
		union_type: reauthored('semantic-gap', UNION_TYPES_GAP, ($) => {
			const type = field('type', alias($._union_member, $.type));
			return prec.right(seq(type, repeat1(prec.dynamic(1, prec.left(UPSTREAM_BITWISE_OR, seq('|', type))))));
		}),
		_union_member: vocabulary(($) =>
			replace(copy('type', { name: '_union_member' }), '.', choice(prec(UPSTREAM_BITWISE_OR, $.primary_expression), $.generic_type, $.member_type))
		),
		member_type: reauthored('misreads-valid-syntax', MEMBER_TYPE_MISREAD, ($, original) => edit(original, { 0: field('base_type', choice($.generic_type, $.member_type)), 2: field('name') })),
		splat_type: reauthored(
			[
				['accepts-invalid-syntax', SPLAT_TYPE_WITNESSES],
				['misreads-valid-syntax', SPLAT_TYPE_MISREAD]
			],
			($) => prec(1, seq('*', field('type', choice($.primary_expression, $.generic_type, $.member_type))))),
		type_alias_statement: reauthored('accepts-invalid-syntax', TYPE_ALIAS_WITNESSES, ($) =>
			prec.dynamic(1, seq('type', field('name', $.identifier), optional(field('type_parameters', $.type_params)), '=', field('value', $.type)))
		),
		generic_type: reauthored('rejects-valid-syntax', SUBSCRIPTED_ANNOTATION_WITNESSES, ($, original) => prec.dynamic(1, original.content)),
		_tuple_pattern_elements: vocabulary(($) => tupleElements(field('item', $.pattern))),
		tuple_pattern: reauthored(
			'semantic-gap',
			PARENTHESIZED_PATTERN_GAP,
			($, original) => edit(original, { 1: field('elements', optional(alias($._tuple_pattern_elements, $.tuple_pattern_elements))) })
		),
		_pattern_without_splat: vocabulary({ serves: 'tuple_pattern' }, () =>
			edit(copy.base('pattern', { name: '_pattern_without_splat' }), { '.': narrow.except(match('list_splat_pattern')) }, { '.': WITH_PARENTHESES })
		),
		parenthesized_pattern: vocabulary({ serves: 'tuple_pattern' }, ($) => edit(copy.base('tuple_pattern', { name: 'parenthesized_pattern' }), { 1: field('pattern', $._pattern_without_splat) })),
		case_pattern_list: vocabulary(($) => caseTupleElements($)),
		case_clause: reauthored(
			'semantic-gap',
			[
				{
					text: 'match x:\n    case a,:\n        pass\n',
					form: ['case', { symbol: 'case_pattern' }, ',', ':', { symbol: '_suite' }],
					kind: 'case_clause',
					meaning: 'Matches a one-element sequence, rather than capturing the whole value as the case without the comma does.'
				}
			],
			($) =>
				seq(
					'case',
					field('pattern', choice($.case_pattern, $.case_pattern_list)),
					optional(field('guard', $.if_clause)),
					':',
					field('body', $._suite)
				)
		),
		// See docs/python-grammar-semmetree-glossary.md::tuple
		_tuple_elements: vocabulary(($) => tupleElements(field('item', choice(expressionOrNamed($), $.yield, $.list_splat, $.parenthesized_list_splat)))),
		tuple: reauthored(
			'accepts-other-kind',
			[{ text: '(a)', form: ['(', { symbol: 'expression' }, ')'], kind: 'parenthesized_expression' }],
			($) => seq('(', optional(field('elements', alias($._tuple_elements, $.tuple_elements))), ')')
		),

		// See docs/python-grammar-semmetree-glossary.md::string_content
		string_content: reauthored('alias-shape', ($) =>
			prec.right(
				field(
					'elements',
					repeat1(
						choice(
							$.escape_interpolation,
							$.escape_sequence,
							alias($._not_escape_sequence, $.not_escape_sequence),
							$._string_content
						)
					)
				)
			)
		),

		// See docs/python-grammar-semmetree-glossary.md::format_specifier
		// See docs/python-grammar-semmetree-glossary.md::case_tuple_pattern
		case_tuple_pattern_elements: vocabulary(($) => caseTupleElements($)),

		_print_arguments: vocabulary(($) =>
			seq(field('item', $.expression), repeat(seq(',', field('item', $.expression))), optional(','))
		),
		_print_chevron_arguments: vocabulary(($) =>
			seq(repeat1(seq(',', field('item', $.expression))), optional(','))
		),
		print_statement_chevron: vocabulary(($) =>
			prec(1, seq('print', field('chevron', $.chevron), optional(alias($._print_chevron_arguments, $.print_chevron_arguments))))
		),
		print_statement_plain: vocabulary(($) => prec(-3, prec.dynamic(-1, seq('print', alias($._print_arguments, $.print_arguments))))),
		// See docs/python-grammar-semmetree-glossary.md::print_statement
		print_statement: reauthored('alias-shape', ($) => choice($.print_statement_chevron, $.print_statement_plain)),
		// See docs/python-grammar-semmetree-glossary.md::_simple_pattern
		_simple_pattern: reauthored([['alias-shape'], ['accepts-invalid-syntax', SPLAT_OUTSIDE_SEQUENCE_WITNESSES]], ($) =>
			prec(
				1,
				choice(
					$.class_pattern,
					$.union_pattern,
					alias(edit(copy('_list_pattern', { name: 'case_list_pattern' }), { 1: ($$) => optional(field('elements', $$.list_pattern_case_patterns)) }), $.case_list_pattern),
					alias(edit(copy('_tuple_pattern', { name: 'case_tuple_pattern' }), { 1: ($$) => optional(field('elements', $$.case_tuple_pattern_elements)) }), $.case_tuple_pattern),
					$.dict_pattern,
					$.string,
					$.concatenated_string,
					$.true,
					$.false,
					$.none,
					seq(optional('-'), choice($.integer, $.float)),
					$.complex_pattern,
					$.dotted_name,
					alias($._wildcard_pattern, $.wildcard_pattern),
					alias(edit(copy('_tuple_pattern', { name: 'case_parenthesized_pattern' }), { 1: ($$) => field('pattern', $$.case_pattern) }), $.case_parenthesized_pattern)
				)
			)
		),

		_wildcard_pattern: vocabulary(($) => '_'),

		// See docs/python-grammar-semmetree-glossary.md::keyword_pattern
		keyword_pattern: reauthored('rejects-valid-syntax', KEYWORD_UNDERSCORE_WITNESSES, ($, original) => edit(original, { 0: field('name', choice($.identifier, alias('_', $.identifier))) })),
		class_pattern_arguments: vocabulary(($) => seq(field('item', $.case_pattern), repeat(seq(',', field('item', $.case_pattern))), optional(','))),
		dict_pattern: reauthored('accepts-invalid-syntax', SPLAT_IN_MAPPING_WITNESSES, ($, original) => {
			const pair = alias($._key_value_pattern, $.key_value_pattern);
			return edit(original, { 'elements:/0': repeat(seq(field('item', pair), ',')), 'elements:/1': field('item', choice(pair, $.splat_pattern_dictionary)) });
		}),
		_key_value_pattern: reauthored('accepts-invalid-syntax', MAPPING_KEY_WITNESSES, ($, original) =>
			edit(original, {
				'key:': edit(copy('_simple_pattern'), {
					12: edit(copy('dotted_name'), { 0: ($$) => field('qualifier', seq($$.dotted_name, '.')) }),
					'.': narrow.except(
						match('class_pattern'),
						match('union_pattern'),
						match('case_list_pattern'),
						match('case_tuple_pattern'),
						match('case_parenthesized_pattern'),
						match('dict_pattern'),
						match('wildcard_pattern')
					)
				})
			})
		),
		splat_pattern: reauthored('accepts-invalid-syntax', DOUBLE_STAR_WILDCARD_WITNESSES, ($) =>
			choice(seq('*', field('name', choice($.identifier, '_'))), seq('**', field('name', reserved('pattern_capture_target', $.identifier))))
		)
	}
}));
