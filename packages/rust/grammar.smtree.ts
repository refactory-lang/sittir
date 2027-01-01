/**
 * grammar.smtree.ts — Grammar extension for rust
 *
 * Converted from overrides.json. Each entry wraps an unnamed child
 * at a positional index with a named field.
 *
 * @generated from overrides.json — review before committing
 */
/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.smtree/resolutions.json' with { type: 'json' };
import type { SymbolRule } from '@semmetree/model/grammar-json';
import type { AuthoringRule } from '../codegen/src/grammar-shapes/authoring-rule.ts';

import { sharedPunctuation } from '../codegen/src/dsl/shared-punctuation.ts';
import {
	field,
	alias,
	variant,
	arm,
	flatten,
	group,
	regex,
	prec,
	token,
	spellings,
	preference,
	reauthored,
	refine,
	reserved,
	role,
	replace,
	edit,
	copy,
	narrow,
	match,
	vocabulary,
	tupleElements,
	enrich,
	wire
} from '../codegen/src/dsl/dsl-authoring.ts';

const ARRAY_PRODUCTION =
	'Rust reference ArrayExpression: `[` ArrayElements? `]`; ArrayElements: Expression ( `,` Expression )* `,`? | Expression `;` Expression. Outer attributes go only before an element of the comma form, never before the closing bracket or the repeated operand';

const ARRAY_ATTRIBUTE_WITNESSES = [
	{
		text: 'fn f() { let a = [#[a]]; }\n',
		form: ['[', { symbol: 'attribute_item' }, ']'],
		kind: 'array_expression',
		production: ARRAY_PRODUCTION
	},
	{
		text: 'fn f() { let a = [#[a] 1; 3]; }\n',
		form: ['[', { symbol: 'attribute_item' }, { symbol: '_expression' }, ';', { symbol: '_expression' }, ']'],
		kind: 'array_expression',
		production: ARRAY_PRODUCTION
	}
] as const;

const STRUCT_PATTERN_TURBOFISH_WITNESSES = [
	{
		text: 'fn f(b: S<i32>) { let S::<i32> { a } = b; }\n',
		form: [{ symbol: 'generic_type_with_turbofish' }, '{', { symbol: 'field_pattern' }, '}'],
		kind: 'struct_pattern'
	},
	{
		text: 'fn g(b: S<i32>) { let S::<i32> { .. } = b; }\n',
		form: [{ symbol: 'generic_type_with_turbofish' }, '{', { symbol: 'remaining_field_pattern' }, '}'],
		kind: 'struct_pattern'
	}
] as const;

const STRUCT_PATH_PRODUCTION =
	'Rust reference StructPattern: PathInExpression `{` StructPatternElements? `}`, and PathExprSegment: PathIdentSegment ( `::` GenericArgs )?. A segment takes its generic arguments after `::`, so rustc refuses `E<u8>::V { x }` ("generic args in patterns require the turbofish syntax")';

const STRUCT_PATTERN_GENERIC_PATH_WITNESSES = [
	{
		text: 'fn f(e: E<u8>) -> u8 { match e { E<u8>::V { x } => x } }\n',
		form: [{ symbol: 'scoped_type_identifier' }, '{', { symbol: 'field_pattern' }, '}'],
		kind: 'struct_pattern',
		production: STRUCT_PATH_PRODUCTION
	}
] as const;

const STRUCT_EXPRESSION_QUALIFIED_PATH_WITNESSES = [
	{
		text: 'fn f() -> S<u8> { <Q as Tr>::A { x: 1 } }\n',
		form: [{ symbol: 'scoped_type_identifier' }, { symbol: 'field_initializer_list' }],
		kind: 'struct_expression'
	}
] as const;

const TUPLE_ATTRIBUTE_WITNESSES = [
	{
		text: 'fn f() { let a = (1, #[a] 2); }\n',
		form: ['(', { symbol: '_expression' }, ',', { symbol: 'attribute_item' }, { symbol: '_expression' }, ')'],
		kind: 'tuple_expression'
	}
] as const;

const IDENTIFIER_PATTERN_PRODUCTION =
	'Rust reference IdentifierPattern: `ref`? `mut`? IDENTIFIER ( `@` PatternNoTopAlt )?. The pattern after `@` has no top-level or-pattern; rustc reads `|` there as no binding pattern';

const CAPTURED_TOP_ALT_WITNESSES = [
	{
		text: 'fn f(x: i32) { match x { y @ | a => 0 } }\n',
		form: [{ symbol: 'identifier' }, '@', { symbol: 'or_pattern' }],
		kind: 'captured_pattern',
		production: IDENTIFIER_PATTERN_PRODUCTION
	}
] as const;

const FUNCTION_PARAM_PRODUCTION =
	'Rust reference FunctionParamPattern: PatternNoTopAlt `:` ( Type | `...` ); ClosureParam: OuterAttribute* PatternNoTopAlt ( `:` Type )?. A typed parameter has no top-level or-pattern; rustc rejects it with "function parameters require top-level or-patterns in parentheses"';

const PARAMETER_TOP_ALT_WITNESSES = [
	{
		text: 'fn f(E::A(x) | E::B(x): E) {}\n',
		form: [{ symbol: 'or_pattern' }, ':', { symbol: '_type_identifier' }],
		kind: 'parameter',
		production: FUNCTION_PARAM_PRODUCTION
	}
] as const;

const VARIADIC_TOP_ALT_WITNESSES = [
	{
		text: 'unsafe extern "C" fn f(n: i32, a | a: ...) {}\n',
		form: [{ symbol: 'or_pattern' }, ':', '...'],
		kind: 'variadic_parameter',
		production: FUNCTION_PARAM_PRODUCTION
	}
] as const;

const BINDING_MODE_PRODUCTION =
	'Rust reference IdentifierPattern: `ref`? `mut`? IDENTIFIER ( `@` PatternNoTopAlt )?. `ref` and `mut` bind one identifier; rustc rejects `mut (a, b)` with "`mut` must be attached to each individual binding" and `ref (a, b)` with "expected identifier"';

const MUT_OPERAND_WITNESSES = [
	{ text: 'fn f() { match (1, 2) { mut (a, b) => 0 }; }\n', form: [{ symbol: 'mutable_specifier' }, { symbol: 'tuple_pattern' }], kind: 'mut_pattern', production: BINDING_MODE_PRODUCTION },
	{ text: 'fn f() { match &1 { mut &a => 0 }; }\n', form: [{ symbol: 'mutable_specifier' }, { symbol: 'reference_pattern' }], kind: 'mut_pattern', production: BINDING_MODE_PRODUCTION },
	{ text: 'fn f() { match Some(1) { mut Some(a) => 0, _ => 1 }; }\n', form: [{ symbol: 'mutable_specifier' }, { symbol: 'tuple_struct_pattern' }], kind: 'mut_pattern', production: BINDING_MODE_PRODUCTION }
] as const;

const REF_OPERAND_WITNESSES = [
	{ text: 'fn f() { match (1, 2) { ref (a, b) => 0 }; }\n', form: ['ref', { symbol: 'tuple_pattern' }], kind: 'ref_pattern', production: BINDING_MODE_PRODUCTION },
	{ text: 'fn f() { match Some(1) { ref Some(a) => 0, _ => 1 }; }\n', form: ['ref', { symbol: 'tuple_struct_pattern' }], kind: 'ref_pattern', production: BINDING_MODE_PRODUCTION }
] as const;

const BINDING_GAP_MEANING =
	"rustc reads a binding's modes, its name and its subpattern as one identifier pattern (PatKind::Binding; syn's PatIdent{by_ref, mutability, ident, subpat}), where upstream nests `ref`, `mut` and `@` as patterns that each hold the next";

const MUT_BINDING_GAP = [
	{ text: 'fn f() { match t { mut x @ Some(_) => 0, _ => 1 }; }\n', form: [{ symbol: 'mutable_specifier' }, { symbol: 'captured_pattern' }], kind: 'mut_pattern', meaning: BINDING_GAP_MEANING }
] as const;

const REF_BINDING_GAP = [
	{ text: 'fn f() { match t { ref mut x => 0 }; }\n', form: ['ref', { symbol: 'mut_pattern' }], kind: 'ref_pattern', meaning: BINDING_GAP_MEANING }
] as const;

const bindingName = ($: Readonly<Record<string, SymbolRule<string>>>) => seq(field('name', $.identifier), optional($._binding_subpattern));

const REFERENCE_PATTERN_PRODUCTION =
	'Rust reference ReferencePattern: ( `&` | `&&` ) `mut`? PatternWithoutRange. The pattern after `&` is neither an or-pattern nor a range pattern; rustc rejects `&1..=2` as a range pattern of ambiguous interpretation';

const REFERENCE_OPERAND_WITNESSES = [
	{ text: 'fn f(x: &i32) { match x { & | a => 0 } }\n', form: ['&', { symbol: 'or_pattern' }], kind: 'reference_pattern', production: REFERENCE_PATTERN_PRODUCTION },
	{ text: 'fn f(x: &i32) { match x { &1..=2 => 0, _ => 1 } }\n', form: ['&', { symbol: 'range_pattern' }], kind: 'reference_pattern', production: REFERENCE_PATTERN_PRODUCTION },
	{ text: 'fn f(x: &i32) { match x { &a..b => 0, _ => 1 } }\n', form: ['&', { symbol: 'range_pattern' }], kind: 'reference_pattern', production: REFERENCE_PATTERN_PRODUCTION },
	{ text: 'fn f(x: &i32) { match x { &..=2 => 0, _ => 1 } }\n', form: ['&', { symbol: 'range_pattern' }], kind: 'reference_pattern', production: REFERENCE_PATTERN_PRODUCTION }
] as const;

const BREAK_OPERAND_MISREAD = [
	{ text: 'fn f() { loop { break -1; } }\n', form: ['-', { symbol: 'integer_literal' }], kind: 'unary_expression', read: 'binary_expression' },
	{ text: 'fn f() { loop { break |x| x; } }\n', form: [{ symbol: 'closure_parameters' }, { symbol: 'identifier' }], kind: 'closure_expression', read: 'binary_expression' },
	{ text: 'fn f() { loop { break (1); } }\n', form: ['(', { symbol: 'integer_literal' }, ')'], kind: 'parenthesized_expression', read: 'call_expression' }
] as const;

const BREAK_CLOSURE_MISREAD = [
	{ text: 'fn f() { loop { break || b; } }\n', form: [{ symbol: 'closure_parameters' }, { symbol: 'identifier' }], kind: 'closure_expression', read: 'binary_expression' },
	{ text: "fn f() { 'a: loop { break 'a || b; } }\n", form: [{ symbol: 'closure_parameters' }, { symbol: 'identifier' }], kind: 'closure_expression', read: 'binary_expression' }
] as const;

const PARENTHESIZED_PATTERN_GAP = [
	{
		text: 'fn f() { let (a) = t; }\n',
		form: ['(', { symbol: '_pattern' }, ')'],
		kind: 'tuple_pattern',
		meaning:
			"rustc reads `(p)` as a parenthesized pattern (PatKind::Paren), which binds as `p` does, and only `(p,)` and `(..)` as one-element tuple patterns (PatKind::Tuple); upstream's tuple_pattern takes both, so `(p)` reads as a tuple and a one-element tuple pattern's comma is optional to the writer"
	}
] as const;

const TUPLE_PATTERN_ITEM_MISREAD = [
	{ text: 'fn f() { let (|x| x, 1) = t; }\n', form: ['|', { symbol: 'identifier' }, '|', { symbol: 'identifier' }], kind: 'or_pattern', read: 'closure_expression' }
] as const;

const OR_PATTERN_CASES_GAP = [
	{
		text: 'fn f() { match x { A | B | C => {} } }\n',
		form: [{ symbol: '_pattern' }, '|', { symbol: '_pattern' }],
		kind: 'or_pattern',
		meaning:
			'rustc holds an or-pattern as one list of cases (PatKind::Or), as syn does (PatOr.cases), and a leading `|` changes nothing (`| A | B` is `A | B`, `| A` is `A`); tree-sitter nests binary or_patterns to the left and reads a leading `|` as an or_pattern of its own'
	}
] as const;

const QUALIFIED_SELF_GAP = [
	{
		text: 'fn f() { <T as Tr>::f(); }\n',
		form: ['<', { symbol: 'qualified_type' }, '>'],
		kind: 'bracketed_type',
		meaning:
			'syn holds a qualified self as one node, its trait optional (QSelf: `<T>::f` and `<T as Tr>::f`), as rustc does (QSelf { ty, position }); tree-sitter splits `<T as Tr>` across bracketed_type and a qualified_type inside it'
	}
] as const;

const TRAIT_OBJECT_BOUNDS_MEANING =
	'rustc holds a trait object as one list of bounds after an optional `dyn` (TyKind::TraitObject(bounds, syntax)), an impl type as one list after `impl` (TyKind::ImplTrait(bounds)), and a `?Trait` alone in a type position as a trait object of that one bound; tree-sitter nests `+` to the left, binds `dyn` and `impl` to the first bound, and holds a lone `?Trait` as the bound itself';

const TRAIT_OBJECT_BOUNDS_GAP = {
	bare: [{ text: 'type A = B + C + ?Sized;\n', form: [{ symbol: '_type' }, '+', { symbol: '_type' }], kind: 'bounded_type', meaning: TRAIT_OBJECT_BOUNDS_MEANING }],
	dynamic: [{ text: 'type A = Box<dyn B + C>;\n', form: ['dyn', { symbol: 'generic_type' }], kind: 'dynamic_type', meaning: TRAIT_OBJECT_BOUNDS_MEANING }],
	abstract: [{ text: 'fn f() -> impl B + C {}\n', form: ['impl', { symbol: 'bounded_type' }], kind: 'abstract_type', meaning: TRAIT_OBJECT_BOUNDS_MEANING }],
	relaxed: [{ text: 'type A = &?Sized;\n', form: [{ symbol: 'removed_trait_bound' }], kind: '_type', meaning: TRAIT_OBJECT_BOUNDS_MEANING }]
} as const;

const PARENTHESIZED_TYPE_MEANING =
	"rustc reads `(T)` as a parenthesized type (TyKind::Paren), as syn does (Type::Paren), and only `(T,)` as a one-element tuple (TyKind::Tup); upstream's tuple_type takes both, so `(T)` reads as a tuple and a one-element tuple's comma is optional to the writer";

const PARENTHESIZED_TYPE_GAP = [{ text: 'type A = (B);\n', form: ['(', { symbol: '_type' }, ')'], kind: 'tuple_type', meaning: PARENTHESIZED_TYPE_MEANING }] as const;

const ARRAY_TYPE_MEANING =
	"rustc reads `[T]` as a slice type (TyKind::Slice) and `[T; N]` as an array type (TyKind::Array), as syn does (Type::Slice, Type::Array); upstream's array_type takes both, its length optional";

const ARRAY_TYPE_GAP = [{ text: 'type A = [u8];\n', form: ['[', { symbol: '_type' }, ']'], kind: 'array_type', meaning: ARRAY_TYPE_MEANING }] as const;

const PARENTHESIZED_BOUND_PRODUCTION =
	'Rust reference TraitBound: `?`? ForLifetimes? TypePath, or the same in parentheses, so a parenthesized bound holds one trait path; rustc refuses `dyn (&B)` ("expected a trait, found type"), `dyn (\'a)` ("lifetime bounds may not be parenthesized") and a tuple before `+` (E0178 "expected a path on the left-hand side of `+`")';

const PARENTHESIZED_BOUND_WITNESSES = {
	dynamic: [{ text: 'type A = Box<dyn (&B) + C>;\n', form: ['dyn', { symbol: 'tuple_type' }], kind: 'dynamic_type', production: PARENTHESIZED_BOUND_PRODUCTION }],
	bare: [{ text: 'type A = (B, C) + D;\n', form: [{ symbol: 'tuple_type' }, '+', { symbol: '_type' }], kind: 'bounded_type', production: PARENTHESIZED_BOUND_PRODUCTION }]
} as const;

const TRAIT_BOUND_PRODUCTION =
	"Rust reference TraitBound: `?`? ForLifetimes? TypePath, or the same in parentheses. `?` and `for<...>` each take one trait path, so a `+` after either starts the next bound, and rustc refuses `??Sized` (\"expected a trait, found type\") and `for<'a> ?Sized` (\"`for<...>` binder not allowed with `?` trait polarity modifier\")";

const QUALIFIED_SELF_TRAIT_PRODUCTION =
	'Rust reference QualifiedPathType: `<` Type ( `as` TypePath )? `>`. The trait after `as` is a path, so rustc refuses `<B as ?Sized>` ("expected identifier, found `?`")';

const TRAIT_BOUND_WITNESSES = {
	relaxed: [{ text: 'fn f<T: ??Sized>() {}\n', form: ['?', { symbol: 'removed_trait_bound' }], kind: 'removed_trait_bound', production: TRAIT_BOUND_PRODUCTION }],
	higherRanked: [
		{ text: "fn f<T>() where T: for<'a> ?Sized {}\n", form: ['for', { symbol: 'type_parameters' }, { symbol: 'removed_trait_bound' }], kind: 'higher_ranked_trait_bound', production: TRAIT_BOUND_PRODUCTION },
		{ text: "type A = Box<dyn for<'a> &'a u8>;\n", form: ['for', { symbol: 'type_parameters' }, { symbol: 'reference_type' }], kind: 'higher_ranked_trait_bound', production: TRAIT_BOUND_PRODUCTION }
	],
	qualifiedSelf: [{ text: 'type A = <B as ?Sized>::X;\n', form: ['<', { symbol: 'qualified_type' }, '>'], kind: 'bracketed_type', production: QUALIFIED_SELF_TRAIT_PRODUCTION }]
} as const;

const BOUND_LIST_GAP = [
	{
		text: 'fn f<T: ?Sized + Send>() {}\n',
		form: [':', { symbol: '_type' }, '+', { symbol: '_type' }],
		kind: 'trait_bounds',
		meaning:
			'rustc holds a bound list as GenericBounds, each `?Trait` in it a bound (GenericBound::Trait with polarity Maybe), never a trait object; tree-sitter reaches a `?Trait` in a bound list through its type choice'
	}
] as const;

const BOUND_FN_POINTER_WITNESSES = [
	{
		text: 'fn f<T: fn(u8)>() {}\n',
		form: [':', { symbol: 'function_type' }],
		kind: 'trait_bounds',
		production:
			'Rust reference TypeParamBound: Lifetime | TraitBound | UseBound, a TraitBound naming a TypePath (`Fn(u8)` is one); a fn pointer type is no path, and rustc refuses it as a bound ("expected identifier, found keyword `fn`")'
	}
] as const;

const BARE_HIGHER_RANKED_WITNESSES = [
	{ text: "type A = for<'a> Tr<'a>;\n", form: [{ symbol: 'higher_ranked_trait_bound' }], kind: 'bounded_type' },
	{ text: "type A = for<'a> Tr<'a> + Send;\n", form: [{ symbol: 'higher_ranked_trait_bound' }, '+', { symbol: '_type_identifier' }], kind: 'bounded_type' }
] as const;

const FUNCTION_TYPE_BINDER_WITNESSES = [
	{ text: 'type F = for<T> fn(T);\n', form: ['for', { symbol: 'type_parameters' }, 'fn', { symbol: 'parameters' }], kind: 'function_type' },
	{ text: "type F = for<'a: 'b> fn(&'a u8);\n", form: ['for', { symbol: 'type_parameters' }, 'fn', { symbol: 'parameters' }], kind: 'function_type' }
] as const;

const BINDERS_MEANING =
	"rustc reads two binders: a bound's `for<...>` binds over one trait path (PolyTraitRef), so `for<'a> Fn(&'a u8)` in a type position is a trait object of that one higher-ranked bound (TyKind::TraitObject), while a fn pointer's `for<...>` is the pointer's own generic parameters (BareFnTy.generic_params) and a where predicate's is the predicate's, over any type (WhereBoundPredicate.bound_generic_params; syn's PredicateType.lifetimes). tree-sitter holds the trait form's binder as a fn pointer's, and a where predicate's as a higher-ranked trait bound";

const FUNCTION_TYPE_BINDER_GAP = [
	{ text: "type F = for<'a> Fn(&'a u8);\n", form: [{ symbol: 'for_lifetimes' }, { symbol: '_type_identifier' }, { symbol: 'parameters' }], kind: 'function_type', meaning: BINDERS_MEANING }
] as const;

const WHERE_BINDER_GAP = [
	{ text: "fn f() where for<'a> F: Fn(&'a u8) {}\n", form: [{ symbol: 'higher_ranked_trait_bound' }, { symbol: 'trait_bounds' }], kind: 'where_predicate', meaning: BINDERS_MEANING }
] as const;

const WHERE_ANY_TYPE_WITNESSES = [
	{ text: 'fn f() where fn(u8): Copy {}\n', form: [{ symbol: 'function_type' }, { symbol: 'trait_bounds' }], kind: 'where_predicate' },
	{ text: 'fn f<T>() where dyn A: Copy {}\n', form: [{ symbol: 'dynamic_type' }, { symbol: 'trait_bounds' }], kind: 'where_predicate' }
] as const;

const PRIMITIVE_TYPE_NAME_MISREAD = [
	{ text: '#[self(i32)]\nfn f() {}\n', form: ['i32'], kind: 'identifier', read: 'primitive_type' }
] as const;

const EXTERN_CRATE_SELF_MISREAD = [
	{ text: 'extern crate self as x;\n', form: ['extern', { symbol: 'crate' }, { symbol: 'self' }, 'as', { symbol: 'identifier' }, ';'], kind: 'self', read: 'identifier' }
] as const;

const KEYWORD_AS_IDENTIFIER =
	"Rust reference Identifiers: an identifier is IDENTIFIER_OR_KEYWORD except a strict or reserved keyword, and a label's or lifetime's name is one too, `'static` aside (rustc: expected identifier, found keyword; labels and lifetimes cannot use keyword names)";

const RESERVED_KEYWORD_WITNESSES = [
	{ text: 'let fn = 1;\n', form: ['fn'], kind: 'identifier', production: KEYWORD_AS_IDENTIFIER },
	{ text: "'fn: loop {}\n", form: ['fn'], kind: 'identifier', production: KEYWORD_AS_IDENTIFIER },
	{ text: "fn f<'fn>() {}\n", form: ['fn'], kind: 'identifier', production: KEYWORD_AS_IDENTIFIER }
] as const;

const STRICT_KEYWORDS = ['as', 'break', 'const', 'continue', 'crate', 'else', 'enum', 'extern', 'false', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return', 'self', 'static', 'struct', 'super', 'trait', 'true', 'type', 'unsafe', 'use', 'where', 'while', 'yield'] as const;

const METAVARIABLE_OUTSIDE_MACRO =
	"Rust reference Macros By Example: a metavariable `$name` is a token of a macro matcher or transcriber, which only a macro's token trees hold; no Type, Expression, Path, function name or GenericParam begins with `$` (rustc: expected type, expression or identifier, found `$`)";

const TYPE_METAVARIABLE_WITNESSES = [
	{ text: 'type T = $x;\n', form: [{ symbol: 'metavariable' }], kind: '_type', production: METAVARIABLE_OUTSIDE_MACRO }
] as const;

const EXPRESSION_METAVARIABLE_WITNESSES = [
	{ text: 'fn f() { $f(); }\n', form: [{ symbol: 'metavariable' }, { symbol: 'arguments' }], kind: 'call_expression', production: METAVARIABLE_OUTSIDE_MACRO }
] as const;

const PATH_METAVARIABLE_WITNESSES = [
	{ text: 'use $p::a;\n', form: [{ symbol: 'metavariable' }, '::', { symbol: 'identifier' }], kind: 'scoped_identifier', production: METAVARIABLE_OUTSIDE_MACRO }
] as const;

const FUNCTION_NAME_METAVARIABLE_WITNESSES = [
	{ text: 'fn $f() {}\n', form: ['fn', { symbol: 'metavariable' }, { symbol: 'parameters' }, { symbol: 'block' }], kind: 'function_item', production: METAVARIABLE_OUTSIDE_MACRO }
] as const;

const SIGNATURE_NAME_METAVARIABLE_WITNESSES = [
	{ text: 'trait T { fn $f(); }\n', form: ['fn', { symbol: 'metavariable' }, { symbol: 'parameters' }, ';'], kind: 'function_signature_item', production: METAVARIABLE_OUTSIDE_MACRO }
] as const;

const TYPE_PARAMETER_METAVARIABLE_WITNESSES = [
	{ text: 'fn f<$t>() {}\n', form: ['<', { symbol: 'metavariable' }, '>'], kind: 'type_parameters', production: METAVARIABLE_OUTSIDE_MACRO }
] as const;

const RANGE_END_MISREAD = [
	{ text: 'fn f() { a[..*n]; }\n', form: ['*', { symbol: 'identifier' }], kind: 'unary_expression', read: 'binary_expression' },
	{ text: 'fn f() { a[..-1]; }\n', form: ['-', { symbol: 'integer_literal' }], kind: 'unary_expression', read: 'binary_expression' },
	{ text: 'fn f() { a[..&n]; }\n', form: ['&', { symbol: 'identifier' }], kind: 'reference_expression', read: 'binary_expression' },
	{ text: 'fn f() { a[0..*n]; }\n', form: ['*', { symbol: 'identifier' }], kind: 'unary_expression', read: 'binary_expression' },
	{ text: 'fn f() { a[0..-1]; }\n', form: ['-', { symbol: 'integer_literal' }], kind: 'unary_expression', read: 'binary_expression' },
	{ text: 'fn f() { a[..=n]; }\n', form: ['..=', { symbol: 'identifier' }], kind: 'range_expression', read: 'assignment_expression' }
] as const;

const FUNCTION_QUALIFIERS_PRODUCTION =
	'Rust reference FunctionQualifiers: `const`? `async`? ItemSafety? ( `extern` Abi? )?, after the `default` rustc takes on an item in an impl. Each qualifier is written once, in that order; rustc rejects `unsafe async fn` with "expected one of `extern` or `fn`, found keyword `async`", `extern "C" unsafe fn` with "expected `fn`, found keyword `unsafe`", and `async default fn` in an impl with "non-item in item list"';

const FUNCTION_ITEM_FORM = [{ symbol: 'function_modifiers' }, 'fn', { symbol: 'identifier' }, { symbol: 'parameters' }, { symbol: 'block' }] as const;

const FUNCTION_QUALIFIER_WITNESSES = [
	{ text: 'unsafe async fn f() {}\n', form: FUNCTION_ITEM_FORM, kind: 'function_item', production: FUNCTION_QUALIFIERS_PRODUCTION },
	{ text: 'unsafe const fn f() {}\n', form: FUNCTION_ITEM_FORM, kind: 'function_item', production: FUNCTION_QUALIFIERS_PRODUCTION },
	{ text: 'extern "C" unsafe fn f() {}\n', form: FUNCTION_ITEM_FORM, kind: 'function_item', production: FUNCTION_QUALIFIERS_PRODUCTION },
	{ text: 'impl T for S { async default fn f() {} }\n', form: FUNCTION_ITEM_FORM, kind: 'function_item', production: FUNCTION_QUALIFIERS_PRODUCTION }
] as const;

const FUNCTION_SIGNATURE_FORM = [{ symbol: 'function_modifiers' }, 'fn', { symbol: 'identifier' }, { symbol: 'parameters' }, ';'] as const;

const FUNCTION_SIGNATURE_QUALIFIER_WITNESSES = [
	{ text: 'trait T { unsafe async fn f(); }\n', form: FUNCTION_SIGNATURE_FORM, kind: 'function_signature_item', production: FUNCTION_QUALIFIERS_PRODUCTION },
	{ text: 'trait T { extern "C" unsafe fn f(); }\n', form: FUNCTION_SIGNATURE_FORM, kind: 'function_signature_item', production: FUNCTION_QUALIFIERS_PRODUCTION }
] as const;

const FUNCTION_TYPE_QUALIFIERS_PRODUCTION =
	'Rust reference FunctionTypeQualifiers: `unsafe`? ( `extern` Abi? )?. An `fn` pointer type takes only `unsafe`, then `extern`; rustc rejects `async fn()` and `const fn()` with "an `fn` pointer type cannot be `async`" and "... `const`", `default fn()` with "expected one of `!`, `(`, `+`, `::`, `;`, `<`, or `where`, found keyword `fn`", and `extern "C" unsafe fn()` with "expected `fn`, found keyword `unsafe`"';

const FUNCTION_TYPE_FORM = [{ symbol: 'function_modifiers' }, 'fn', { symbol: 'parameters' }] as const;

const FUNCTION_TYPE_QUALIFIER_WITNESSES = [
	{ text: 'type F = async fn();\n', form: FUNCTION_TYPE_FORM, kind: 'function_type', production: FUNCTION_TYPE_QUALIFIERS_PRODUCTION },
	{ text: 'type F = const fn();\n', form: FUNCTION_TYPE_FORM, kind: 'function_type', production: FUNCTION_TYPE_QUALIFIERS_PRODUCTION },
	{ text: 'type F = default fn();\n', form: FUNCTION_TYPE_FORM, kind: 'function_type', production: FUNCTION_TYPE_QUALIFIERS_PRODUCTION },
	{ text: 'type F = extern "C" unsafe fn();\n', form: FUNCTION_TYPE_FORM, kind: 'function_type', production: FUNCTION_TYPE_QUALIFIERS_PRODUCTION }
] as const;

const IMPLEMENTATION_PRODUCTION =
	'Rust reference Implementation: InherentImpl is `impl` GenericParams? Type WhereClause? `{` InnerAttribute* AssociatedItem* `}`, and TraitImpl is `unsafe`? `impl` GenericParams? `!`? TypePath `for` Type WhereClause? `{` InnerAttribute* AssociatedItem* `}`. An impl always has a body; rustc rejects `impl X;` with "expected `{}`, found `;`"';

const FOREIGN_MOD_BODY_WITNESSES = [
	{
		text: 'mod m { extern "C"; }\n',
		form: [{ symbol: 'extern_modifier' }, ';'],
		kind: 'foreign_mod_item',
		production: 'Rust Reference ExternBlock: `unsafe? extern Abi? { … }`, whose braces are required (rustc: expected `{}`, found `;`)'
	}
] as const;

const IMPL_BODY_WITNESSES = [
	{ text: 'impl X;\n', form: ['impl', { symbol: '_type' }, ';'], kind: 'impl_item', production: IMPLEMENTATION_PRODUCTION },
	{ text: 'impl Send for X;\n', form: ['impl', { symbol: '_type_identifier' }, 'for', { symbol: '_type' }, ';'], kind: 'impl_item', production: IMPLEMENTATION_PRODUCTION },
	{
		text: 'unsafe impl<T> !Send for X;\n',
		form: ['unsafe', 'impl', { symbol: 'type_parameters' }, '!', { symbol: '_type_identifier' }, 'for', { symbol: '_type' }, ';'],
		kind: 'impl_item',
		production: IMPLEMENTATION_PRODUCTION
	},
	{ text: 'impl<T> X where T: Copy;\n', form: ['impl', { symbol: 'type_parameters' }, { symbol: '_type' }, { symbol: 'where_clause' }, ';'], kind: 'impl_item', production: IMPLEMENTATION_PRODUCTION }
] as const;

const SAFE_FUNCTION_WITNESSES = [
	{ text: 'unsafe extern "C" { safe fn f(); }\n', form: ['safe', 'fn', { symbol: 'identifier' }, { symbol: 'parameters' }, ';'], kind: 'function_signature_item' },
	{ text: 'unsafe extern "C" { pub safe fn f(); }\n', form: [{ symbol: 'visibility_modifier' }, 'safe', 'fn', { symbol: 'identifier' }, { symbol: 'parameters' }, ';'], kind: 'function_signature_item' }
] as const;

const STATIC_SAFETY_WITNESSES = [
	{ text: 'unsafe extern "C" { safe static X: i32; }\n', form: ['safe', 'static', { symbol: 'identifier' }, ':', { symbol: '_type' }, ';'], kind: 'static_item' },
	{ text: 'unsafe extern "C" { unsafe static X: i32; }\n', form: ['unsafe', 'static', { symbol: 'identifier' }, ':', { symbol: '_type' }, ';'], kind: 'static_item' }
] as const;

const CLOSURE_TRAILING_COMMA_WITNESSES = [
	{ text: 'fn f() { let _ = |a: u8, b: u8,| a; }\n', form: ['|', { symbol: 'parameter' }, ',', { symbol: 'parameter' }, ',', '|'], kind: 'closure_parameters' },
	{ text: 'fn f() { let g = |a,| a; g(1); }\n', form: ['|', { symbol: 'identifier' }, ',', '|'], kind: 'closure_parameters' }
] as const;

const CLOSURE_BODY_BAR_MISREAD = [
	{ text: 'fn f(b: u8) { let _ = |a: u8, | b | 0; }\n', form: [{ symbol: 'identifier' }, '|', { symbol: 'integer_literal' }], kind: 'binary_expression', read: 'or_pattern' }
] as const;

const UNIT_STRUCT_WHERE_WITNESSES = [
	{ text: 'struct S<T> where T: Copy;\n', form: ['struct', { symbol: '_type_identifier' }, { symbol: 'type_parameters' }, { symbol: 'where_clause' }, ';'], kind: 'struct_item' },
	{ text: 'struct S where u8: Copy;\n', form: ['struct', { symbol: '_type_identifier' }, { symbol: 'where_clause' }, ';'], kind: 'struct_item' }
] as const;

const FIELD_PATTERN_ATTRIBUTE_WITNESSES = [
	{ text: 'fn f(s: S) { let S { #[a] x: y } = s; }\n', form: [{ symbol: 'attribute_item' }, { symbol: '_field_identifier' }, ':', { symbol: '_pattern' }], kind: 'field_pattern' },
	{ text: 'fn f(s: S) { let S { #[a] x } = s; }\n', form: [{ symbol: '_type_identifier' }, '{', { symbol: 'attribute_item' }, { symbol: 'identifier' }, '}'], kind: 'struct_pattern' }
] as const;

const EMPTY_TYPE_ARGUMENTS_WITNESSES = [
	{ text: 'fn f() { g::<>(); }\n', form: ['<', '>'], kind: 'type_arguments' },
	{ text: 'impl T<> for S<> {}\n', form: ['<', '>'], kind: 'type_arguments' }
] as const;

const BLOCK_EXPRESSION =
	'BlockExpression: `{` InnerAttribute* Statements? `}`, and BlockExpressionNoInnerAttributes: `{` Statements? `}`, take no label. A LoopLabel goes only before a loop or a block used as an expression (LoopExpression: LoopLabel? ( InfiniteLoopExpression | PredicateLoopExpression | IteratorLoopExpression | LabelBlockExpression )) and, as rustc accepts, before a const parameter default';

const labelledBody = (text: string, production: string) => ({ text, form: [{ symbol: 'label' }, ':', '{', '}'], kind: 'block', production: `${production}. ${BLOCK_EXPRESSION}` }) as const;

const BLOCK_LABEL_WITNESSES = [
	labelledBody("fn f() 'a: {}\n", 'Rust reference Function: FunctionQualifiers `fn` IDENTIFIER GenericParams? `(` FunctionParameters? `)` FunctionReturnType? WhereClause? ( BlockExpression | `;` )'),
	labelledBody("impl S { fn f() 'a: {} fn g() {} }\n", 'Rust reference AssociatedItem: Function, whose body is ( BlockExpression | `;` )'),
	labelledBody("fn f() { if x 'a: {} }\n", 'Rust reference IfExpression: `if` Conditions BlockExpressionNoInnerAttributes ( `else` ( BlockExpressionNoInnerAttributes | IfExpression ) )?'),
	labelledBody("fn f() { if x {} else 'a: {} }\n", 'Rust reference IfExpression: `if` Conditions BlockExpressionNoInnerAttributes ( `else` ( BlockExpressionNoInnerAttributes | IfExpression ) )?'),
	labelledBody("fn f() { while x 'a: {} }\n", 'Rust reference PredicateLoopExpression: `while` Conditions BlockExpression'),
	labelledBody("fn f() { loop 'a: {} }\n", 'Rust reference InfiniteLoopExpression: `loop` BlockExpression'),
	labelledBody("fn f() { let _ = const 'a: {}; }\n", 'Rust reference ConstBlockExpression: `const` BlockExpression'),
	labelledBody("fn f() { unsafe 'a: {} }\n", 'Rust reference UnsafeBlockExpression: `unsafe` BlockExpression'),
	labelledBody("fn f() { let _ = async 'a: {}; }\n", 'Rust reference AsyncBlockExpression: `async` `move`? BlockExpression'),
	labelledBody("fn f() { let _ = gen 'a: {}; }\n", 'rustc parses a gen block, unstable and outside the reference, as `gen` `move`? BlockExpression'),
	labelledBody("fn f() { let _ = try 'a: {}; }\n", 'rustc parses a try block, unstable and outside the reference, as `try` BlockExpression'),
	labelledBody("fn f() { let Some(x) = y else 'a: { return; }; }\n", 'Rust reference LetStatement: OuterAttribute* `let` PatternNoTopAlt ( `:` Type )? ( `=` Expression | `=` Expression `else` BlockExpressionNoInnerAttributes )? `;`')
] as const;

const PARAMETER_ATTRIBUTES_WITNESSES = [
	{ text: 'fn f(#[a] #[b] x: u8) {}\n', form: ['(', { symbol: 'attribute_item' }, { symbol: 'attribute_item' }, { symbol: 'parameter' }, ')'], kind: 'parameters' },
	{ text: 'impl S { fn f(#[a] #[b] &self) {} }\n', form: ['(', { symbol: 'attribute_item' }, { symbol: 'attribute_item' }, { symbol: 'self_parameter' }, ')'], kind: 'parameters' }
] as const;

const FUNCTION_TYPE_PARAMETERS_PRODUCTION =
	'Rust reference MaybeNamedParam: OuterAttribute* ( ( IDENTIFIER | `_` ) `:` )? Type, a parameter of a BareFunctionType, and GenericArgs: `(` TypeList? `)` ( `->` TypeNoBounds )?, the parameters of a trait written as a function. `self` is a receiver, which only an associated function takes; rustc refuses `fn(self)`, `fn(&self)` and `fn(self: X)` with "`self` parameter is only allowed in associated functions"';

const FUNCTION_TYPE_RECEIVER_WITNESSES = [
	{ text: 'type F = fn(self);\n', form: ['fn', { symbol: 'parameters' }], kind: 'function_type', production: FUNCTION_TYPE_PARAMETERS_PRODUCTION },
	{ text: 'type F = fn(&self);\n', form: ['fn', { symbol: 'parameters' }], kind: 'function_type', production: FUNCTION_TYPE_PARAMETERS_PRODUCTION },
	{ text: 'type F = fn(self: u8);\n', form: ['fn', { symbol: 'parameters' }], kind: 'function_type', production: FUNCTION_TYPE_PARAMETERS_PRODUCTION },
	{ text: 'type F = Box<dyn Fn(&self)>;\n', form: [{ symbol: '_type_identifier' }, { symbol: 'parameters' }], kind: 'function_type', production: FUNCTION_TYPE_PARAMETERS_PRODUCTION }
] as const;

const ASSIGNMENT_MISREAD = [
	{ text: 'fn f() { a = b = c; }\n', form: [{ symbol: 'identifier' }, '=', { symbol: 'identifier' }], kind: 'assignment_expression', nodeText: 'b = c' },
	{ text: 'fn f() { a += b = c; }\n', form: [{ symbol: 'identifier' }, '=', { symbol: 'identifier' }], kind: 'assignment_expression', nodeText: 'b = c' }
] as const;

const COMPOUND_ASSIGNMENT_MISREAD = [
	{ text: 'fn f() { a += b -= c; }\n', form: [{ symbol: 'identifier' }, '-=', { symbol: 'identifier' }], kind: 'compound_assignment_expr', nodeText: 'b -= c' },
	{ text: 'fn f() { a = b -= c; }\n', form: [{ symbol: 'identifier' }, '-=', { symbol: 'identifier' }], kind: 'compound_assignment_expr', nodeText: 'b -= c' }
] as const;

const RETURN_OPERAND_MISREAD = [
	{ text: 'fn f() { return a = b; }\n', form: [{ symbol: 'identifier' }, '=', { symbol: 'identifier' }], kind: 'assignment_expression', nodeText: 'a = b' },
	{ text: 'fn f() { return a += b; }\n', form: [{ symbol: 'identifier' }, '+=', { symbol: 'identifier' }], kind: 'compound_assignment_expr', nodeText: 'a += b' },
	{ text: 'fn f() { return || b; }\n', form: [{ symbol: 'closure_parameters' }, { symbol: 'identifier' }], kind: 'closure_expression', read: 'binary_expression' }
] as const;

const ASYNC_BLOCK_OPERAND_MISREAD = [
	{ text: 'fn f() { async { a } * c; }\n', form: [{ symbol: 'async_block' }, '*', { symbol: 'identifier' }], kind: 'binary_expression', read: 'unary_expression' },
	{ text: 'fn f() { gen { a } - c; }\n', form: [{ symbol: 'gen_block' }, '-', { symbol: 'identifier' }], kind: 'binary_expression', read: 'unary_expression' }
] as const;

const STATEMENT_END_MISREAD = [
	{ text: 'fn f() { {} || b; }\n', form: [{ symbol: 'closure_parameters' }, { symbol: 'identifier' }], kind: 'closure_expression', read: 'binary_expression' },
	{ text: 'fn f() { if a {} || b; }\n', form: [{ symbol: 'closure_parameters' }, { symbol: 'identifier' }], kind: 'closure_expression', read: 'binary_expression' },
	{ text: 'fn f() { m! { a } *c; }\n', form: ['*', { symbol: 'identifier' }], kind: 'unary_expression', read: 'binary_expression' },
	{ text: 'fn f() { m! { a } - c; }\n', form: ['-', { symbol: 'identifier' }], kind: 'unary_expression', read: 'binary_expression' }
] as const;

const YIELD_OPERAND_MISREAD = [
	{ text: 'fn f() { yield a = b; }\n', form: [{ symbol: 'identifier' }, '=', { symbol: 'identifier' }], kind: 'assignment_expression', nodeText: 'a = b' },
	{ text: 'fn f() { yield a += b; }\n', form: [{ symbol: 'identifier' }, '+=', { symbol: 'identifier' }], kind: 'compound_assignment_expr', nodeText: 'a += b' }
] as const;

const CAST_COMPARISON_WITNESSES = [{ text: 'fn f() { a as T <= b; }\n', form: [{ symbol: 'type_cast_expression' }, '<=', { symbol: 'identifier' }], kind: 'binary_expression' }] as const;

const atMost = () => token(prec(1, '<='));

const itemSafety = () => optional(choice(field('unsafe', 'unsafe'), field('safe', 'safe')));

const fnPointerQualifiers = ($: Readonly<Record<string, SymbolRule<string>>>, safety: AuthoringRule = optional(field('unsafe', 'unsafe'))) =>
	[safety, optional(field('extern', $.extern_modifier))] as const;

// What `return`, `yield` or `break` gives back begins right after it, also
// where the first token could be an operator.
const operand = ($: Record<string, SymbolRule>) => seq(optional($._before_operand), $._expression);

// A block that stands as a statement ends it, and so does a macro call in
// braces, unless a `.` or a `?` goes on with it: what follows begins the next
// statement, also where it could be an operator.
const listedStatement = ($: Record<string, SymbolRule>) =>
	choice(
		$._statement,
		seq($.expression_statement, $._before_operand),
		seq(alias(edit(copy('macro_invocation', { name: '_macro_statement' }), { 'arguments:': field('arguments', $.delim_token_tree_brace) }), $.macro_invocation), $._before_operand)
	);

const functionQualifiers = ($: Readonly<Record<string, SymbolRule<string>>>, safety?: AuthoringRule) =>
	[optional(field('defaultness', 'default')), optional(field('const', 'const')), optional(field('async', 'async')), ...fnPointerQualifiers($, safety)] as const;

const traitPaths = ($: Readonly<Record<string, SymbolRule<string>>>, sugar: (form: SymbolRule<string>) => any = (form) => form) =>
	[$._type_identifier, alias($.scoped_type_identifier, $.qualified_identifier), $.generic_type, sugar($.function_type_trait)] as const;

const orArm =
	(arm: ($: Readonly<Record<string, SymbolRule<string>>>) => AuthoringRule) =>
	($: Readonly<Record<string, SymbolRule<string>>>, member: any): any =>
		choice(...(member.type === 'CHOICE' ? member.members : [member]), arm($));

const orKeyword = (word: (typeof STRICT_KEYWORDS)[number] | 'safe') => orArm(($) => alias(word, $.identifier));

const WEAK_KEYWORDS = ['default', 'gen', 'raw', 'safe', 'union'] as const;
const orWeakKeyword = orArm(($) => choice(...WEAK_KEYWORDS.map((word) => alias(word, $.identifier))));

const traitObjectBounds = ($: Readonly<Record<string, SymbolRule<string>>>, more: (rule: AuthoringRule) => AuthoringRule = repeat) => {
	const item = field('item', $._trait_object_bound);
	return seq(item, more(seq('+', item)));
};

export default grammar(enrich(base), wire({
	resolutions,
	name: 'rust',
	reserved: {
		global: reauthored('accepts-invalid-syntax', RESERVED_KEYWORD_WITNESSES, () => [...STRICT_KEYWORDS]),
		tokens: () => []
	},
	supertypes: ($, previous) => [...(previous ?? []), $.comment, $._statement, $._pattern_no_top_alt],

	groups: {
		attributed_field_declaration: ($) => seq(repeat($.attribute_item), $.field_declaration),

		attributed_enum_variant: ($) => seq(repeat($.attribute_item), $.enum_variant),

		attributed_type_parameter: ($) =>
			seq(
				repeat($.attribute_item),
				choice($.metavariable, $.type_parameter, $.lifetime_parameter, $.const_parameter)
			),

		argument: ($) => seq(repeat($.attribute_item), $._expression),

		attributed_ordered_field: ($) =>
			seq(repeat($.attribute_item), optional($.visibility_modifier), field('type', $._type)),

		type_argument: ($) =>
			seq(choice($._type, $.type_binding, $.lifetime, $._literal, $.block), optional($.trait_bounds)),

		match_block_arms: ($) => seq(field('arms', repeat($.match_arm)), field('arms', $.last_match_arm))
	},
	layout: { newline: 'lists', lineMayEndAfter: [';', ',', ')', ']'] },
	externals: ($, previous) => previous.concat([role($._before_operand, 'lookahead')]),
	options: {
		indent: preference('    '),
		body: { before: preference('indent'), after: preference('dedent') },
		gap: { separator: preference('newline') },
		field_declaration_list_elements: {
			'item:/separator/","/after': preference('newline'),
			'item:/delimiter': preference('Delimiter.Trailing')
		},
		enum_variant_list_elements: {
			'item:/separator/","/after': preference('newline'),
			'item:/delimiter': preference('Delimiter.Trailing')
		},
		// One element is a parenthesized pattern, and a comma after it makes a
		// tuple.
		tuple_pattern_elements: { 'item:/delimiter': preference('Delimiter.None') },
		// rustfmt breaks a closure's parameters without a comma after the last.
		closure_parameters_elements: { 'item:/delimiter': preference('Delimiter.None') },
		// rustc refuses a comma after a struct literal's base and after a struct
		// pattern's rest, which are the last element of these lists.
		field_initializer_list_elements: { 'item:/delimiter': preference('Delimiter.None') },

		_: {
			...sharedPunctuation,
			'item:/delimiter': preference('Delimiter.TrailingIfBroken'),
			'_/separator/"+"/before': preference('space'),
			'_/separator/"+"/after': preference('space'),
			'"["/before': preference('tight'),
			'"{"/after': preference('tight'),
			'"}"/before': preference('tight'),
			'".."/before': preference('tight'),
			'".."/after': preference('tight'),
			'"..="/before': preference('tight'),
			'"..="/after': preference('tight'),
			'"..."/before': preference('tight'),
			'"..."/after': preference('tight'),
			'_/separator/";"/before': preference('tight'),
			'":"/before': preference('tight'),
			'":"/after': preference('space'),
			'"::"/before': preference('tight'),
			'"::"/after': preference('tight'),
			'"<"/before': preference('tight'),
			'"<"/after': preference('tight'),
			'">"/before': preference('tight'),
			'"!"/after': preference('tight'),
			'"&"/after': preference('tight'),
			'"#"/after': preference('tight'),
			'"$"/after': preference('tight'),
			'"\'"/before': preference('tight'),
			'"\'"/after': preference('tight'),
			'"->"/before': preference('space'),
			'"->"/after': preference('space'),
			'"="/before': preference('space'),
			'"="/after': preference('space'),
			'"=>"/before': preference('space'),
			'"=>"/after': preference('space'),
			'operator:/before': preference('space'),
			'operator:/after': preference('space')
		},

		struct_pattern: { '"{"/before': preference('space') },
		or_pattern_elements: { 'item:/separator/"|"/before': preference('space'), 'item:/separator/"|"/after': preference('space') },
		or_pattern_list: { 'leading_vert:': preference('blank'), '"|"/after': preference('space') },
		or_pattern_prefix: { '"|"/after': preference('space') },
		_let_chain: { '"&&"/after': preference('space') },
		array_expression_repeat: { '";"/after': preference('space') },
		captured_pattern: { '"@"/after': preference('space') },
		mut_pattern: { '"@"/after': preference('space') },
		ref_pattern: { '"@"/after': preference('space') },
		negative_literal: { '"-"/after': preference('tight') },
		parameters_elements_receiver_group: { '","/after': preference('space') },
		struct_pattern_elements: {
			'item:/start': preference('space'),
			'item:/end': preference('space'),
			'item:/delimiter': preference('Delimiter.None')
		},
		macro_invocation: { '"!"/before': preference('tight'), '"!"/after': preference('tight') },
		inner_attribute_item: { '"!"/before': preference('tight') },
		attributed_enum_variant: { 'attribute_item:/end': preference('newline') },
		attributed_field_declaration: { 'attribute_item:/end': preference('newline') },
		visibility_modifier_public_scope: { before: preference('tight') },
		self_parameter: { 'reference:/after': preference('tight') },
		variadic_parameter: { '"..."/before': preference('space') },
		closure_parameters: {
			'"|"/after': preference('tight'),
			'"|"/before': preference('tight'),
			after: preference('space')
		},

		source_file: {
			'statements:/separator': preference('tight'),
			'statements:/(_)/after': preference('newline'),
			'statements:/(function_item)/after': preference('blankline'),
			'statements:/(struct_item_named)/after': preference('blankline'),
			'statements:/(enum_item)/after': preference('blankline'),
			'statements:/(_)/run/after': preference('blank'),
			'statements:/(attribute_item)/run/after': preference('blank'),
			'statements:/(impl_item)/after': preference('blankline'),
			'statements:/(trait_item)/after': preference('blankline'),
			'statements:/(mod_item_inline)/after': preference('blankline'),
			'statements:/(attribute_item)/after': preference('newline')
		},
		declaration_list: { before: preference('space'), 'declarations:/end': preference('newline') },
		try_expression: { '"?"/before': preference('tight') },
		removed_trait_bound: { '"?"/after': preference('tight') },
		type_parameters: { before: preference('tight') },
		lifetime: { after: preference('space') },
		bounded_type_elements: { 'item:/separator/"+"/before': preference('space'), 'item:/separator/"+"/after': preference('space') },
		dynamic_type_elements: { 'item:/separator/"+"/before': preference('space'), 'item:/separator/"+"/after': preference('space') },
		abstract_type_elements: { 'item:/separator/"+"/before': preference('space'), 'item:/separator/"+"/after': preference('space') },
		trait_bounds: { before: preference('tight') },
		pointer_type_immutable: { '"*"/after': preference('tight') },
		pointer_type_mutable: { '"*"/after': preference('tight') },
		function_type_pointer: { '"fn"/after': preference('tight') },
		delim_token_tree_paren: { before: preference('tight') },
		paren_token_tree_macro: { before: preference('tight') },
		macro_rules: { 'item:/separator/";"/after': preference('newline') },
		token_binding_pattern: { '":"/after': preference('tight'), 'fragment:/before': preference('tight') },

		block: { before: preference('space'), 'statements:/end': preference('newline') },
		match_block: { before: preference('space') },
		field_declaration_list: { before: preference('space') },
		enum_variant_list: { before: preference('space') },
		field_initializer_list: {
			before: preference('space'),
			'"{"/after': preference('space'),
			'"}"/before': preference('space')
		},
		last_match_arm: { before: preference('newline'), 'trailing_comma:': preference('blank') },

		range_expression_bounded: { 'operator:/before': preference('tight'), 'operator:/after': preference('tight') },
		range_expression_upper_bounded: { '".."/before': preference('space'), '"..="/before': preference('space'), 'operator:/after': preference('tight') },
		range_expression_lower_bounded: { 'operator:/before': preference('tight') },
		range_pattern_upper_bounded: { '".."/before': preference('space'), '"..="/before': preference('space') },
		unary_expression: { 'operator:/after': preference('tight') },
		token_tree_punctuation: {
			'"!"/before': preference('tight'),
			'"?"/before': preference('tight'),
			'","/after': preference('space'),
			'"..."/before': preference('space'),
			'"..."/after': preference('space')
		},

		_labels: {
			'block/"{"/after': 'body/before',
			'block/"}"/before': 'body/after',
			'match_block/"{"/after': 'body/before',
			'match_block/"}"/before': 'body/after',
			'declaration_list/"{"/after': 'body/before',
			'declaration_list/"}"/before': 'body/after',
			'field_declaration_list/"{"/after': 'body/before',
			'field_declaration_list/"}"/before': 'body/after',
			'enum_variant_list/"{"/after': 'body/before',
			'enum_variant_list/"}"/before': 'body/after',
			'macro_rules/item:/start': 'body/before',
			'macro_rules/item:/end': 'body/after',
			'argument/attribute_item:/separator': 'gap/separator',
			'attributed_element/attribute_item:/separator': 'gap/separator',
			'attributed_enum_variant/attribute_item:/separator': 'gap/separator',
			'attributed_field_declaration/attribute_item:/separator': 'gap/separator',
			'attributed_ordered_field/attribute_item:/separator': 'gap/separator',
			'attributed_parameter/attribute_item:/separator': 'gap/separator',
			'attributed_type_parameter/attribute_item:/separator': 'gap/separator',
			'block/statements:/separator': 'gap/separator',
			'declaration_list/declarations:/separator': 'gap/separator',
			'field_initializer/attribute_item:/separator': 'gap/separator',
			'field_pattern_named/attribute_item:/separator': 'gap/separator',
			'field_pattern_shorthand/attribute_item:/separator': 'gap/separator',
			'last_match_arm/attributes:/separator': 'gap/separator',
			'match_arm/attributes:/separator': 'gap/separator',
			'match_block_arms/arms:/separator': 'gap/separator',
			'shorthand_field_initializer/attributes:/separator': 'gap/separator'
		}
	},

	edits: {
		comment: { 0: arm.default },
		else_clause: { 1: field('body') },
		attributed_parameter: { '.': group() },
		generic_pattern: [{ 0: orWeakKeyword }, { 0: field('name') }],
		integer_literal: {
			0: variant('decimal', { default: true }),
			1: variant('hex'),
			2: variant('binary'),
			3: variant('octal')
		},
		char_literal: {
			0: variant('escaped'),
			1: variant('plain', { default: true }),
			2: variant('empty'),
			'0/0': variant('simple', { default: true }),
			'0/1': variant('unicode_fixed'),
			'0/2': variant('unicode_braced'),
			'0/3': variant('hex'),
			'0/0/0/0': field('byte'),
			'0/1/0/0': field('byte'),
			'0/2/0/0': field('byte'),
			'0/3/0/0': field('byte'),
			'0/0/0/2/1': field('content'),
			'0/1/0/2/1': field('content'),
			'0/2/0/2/1': field('content'),
			'0/3/0/2/1': field('content'),
			'1/0/0': field('byte')
		},
		escape_sequence: {
			0: variant('simple', { default: true }),
			1: variant('unicode_fixed'),
			2: variant('unicode_braced'),
			3: variant('hex')
		},
		metavariable: { '.': regex(/\$(?<name>[a-zA-Z_]\w*)/) },

		shebang: { '.': regex(/#!(?<content>[\r\f\t\v ]*(?:[^\[\n].*)?)\n/) },

		_use_clause: { '(use_list)': arm.default },
		// See docs/rust-grammar-semmetree-glossary.md::use_wildcard
		use_wildcard: {
			'0/0/0': field('path')
		},

		parameter: {
			'0/0': field('mutable'),
			'1': field('name')
		},

		token_repetition: {
			4: field('separator'),
			5: field('kleene')
		},

		token_repetition_pattern: {
			4: field('separator'),
			5: field('kleene')
		},

		field_initializer_list: {
			1: field('initializers')
		},

		struct_pattern: {
			2: field('fields')
		},
		use_bounds: {
			2: field('bounds')
		},
		last_match_arm: [
			{
				'0': field('attributes'),
				'1': flatten(),
				'4/0': field('trailing_comma')
			},
			{ '1': field('match'), 'attributes:/0/(attribute_item)': arm.default }
		],

		match_block: {
			'1/0/0': field('arms'),
			'1/0/1': field('arms')
		},

		async_block: {
			2: field('body')
		},


		attribute: [{ 0: field('path') }, { 'path:': orKeyword('unsafe') }, { '1/0': variant('input') }, { 1: field('input') }],

		_expression_ending_with_block: { '.': orArm(($) => $.labeled_block) },

		const_parameter: { '4/0/1/0': orArm(($) => $.labeled_block) },

		_let_chain: {
			'0/0': field('left'),
			'0/2': field('right'),
			'1/0': field('left'),
			'1/2': field('right'),
			'2/0': field('left'),
			'2/2': field('right'),
			'3/0': field('left'),
			'3/2': field('right'),
			'4/0': field('left'),
			'4/2': field('right')
		},

		closure_expression: { '4/0': variant('block'), '4/1': variant('expr', { default: true }) },

		// A braced, named-field body (`{ x: i32 }`) is what a bare array of
		// field configs means; the parenthesized, ordered-tuple body stays
		// reachable by building it explicitly.
		enum_variant: { '2/0/0/0': arm.default },

		reference_expression: { '1/0/0': variant('raw'), '1/0/1': variant('raw_mutable'), '1/0/2': variant('mutable') },

		// Both trait-clause arms wrap the same `field('trait', <type>)`,
		// the negative one behind a leading `!`, so a bare type name fits
		// either. The positive clause is what a bare value means; the
		// negative arm stays reachable by tag or through its own
		// sub-factory.
		impl_item: [
			{ '3/0/0/0': variant('positive_clause'), '3/0/0/1': variant('negative_clause') },
			{ '3/0/0/0': arm.default }
		],

		visibility_modifier: [
			// `pub(self)` is `pub(in self)`: its `self` is a path root, the
			// current module, as at `_path`.
			{ '1/1/0/1/3/0': field('in'), '1/1/0/1/0': alias('self_module') },
			{ '1/1/0/1/3': variant('path') },
			{ '1/1/0': variant('scope') },
			{ '1': variant('public') },
			// A bare `crate` is a visibility modifier only at this arm; the
			// alias names that form, so a read decides it without its
			// parent. `pub(crate)`'s `crate` is another site and stays.
			{ '0': alias('crate_visibility_modifier') }
		],

		function_type: { 0: variant('trait'), 1: variant('pointer') },
		where_predicate: { 0: variant('lifetime'), 1: variant('type_bound', { default: true }) },

		gen_block: {
			2: field('body')
		},

		index_expression: {
			0: field('object'),
			2: field('index')
		},

		macro_invocation: {
			'macro:': orKeyword('safe'),
			2: field('arguments')
		},

		mod_item: { '3/0': variant('external'), '3/1': variant('inline') },

		negative_literal: {
			1: field('value')
		},

		token_binding_pattern: {
			2: field('fragment')
		},

		pointer_type: {
			'1/0': variant('immutable'),
			'1/1': variant('mutable')
		},

		// string_literal's opening token carries the b"/c" byte-/C-string
		// prefix. The base grammar's `alias(/[bc]?"/, '"')` is unnamed, so
		// the prefix would collapse to the display string '"'; alias() names
		// it `string_open`, so its real per-occurrence text (`c"`/`b"`/`"`)
		// survives as a captured slot.
		string_literal: [{ 0: alias('string_open') }, { 0: field('string_open') }],

		// raw_string_literal's delimiters are visible through renderAs; the field patch captures each occurrence's hash-run text as a slot.
		raw_string_literal: [
			{
				0: field('raw_string_literal_start'),
				1: field('string_content'),
				2: field('raw_string_literal_end')
			}
		],

		// range_expression is a flattened parent of four variant kinds. The
		// bare-'..' arm (RangeFull, e.g. `let x = ..;`) is a lone literal, so
		// the first set aliases it into a named node (`_range_expression_unbounded`),
		// which `variant('unbounded')` then hoists as its own kind
		// like the three sequence arms. The arm carries no field: a field on
		// it would be kept by the variant and route beside the union arms.
		range_expression: [
			{ '-1': alias('range_expression_unbounded') },
			{
				'0/0': field('start'),
				'0/1': field('operator'),
				'0/3': field('end'),
				'1/0': field('start'),
				'1/1': field('operator'),
				'2/0': field('operator'),
				'2/2': field('end')
			},
			{
				'0': variant('bounded'),
				'1': variant('lower_bounded'),
				'2': variant('upper_bounded'),
				'3': variant('unbounded')
			}
		],
		range_expression_bounded: { '.': refine({ exclusive: { 'operator:': '..' }, inclusive: { 'operator:': '..=' }, legacy: { 'operator:': '...' } }, { default: 'exclusive' }) },
		range_expression_upper_bounded: { '.': refine({ exclusive: { 'operator:': '..' }, inclusive: { 'operator:': '..=' } }, { default: 'exclusive' }) },

		self_parameter: {
			0: field('reference'),
			'2/0': field('mutable')
		},
		variadic_parameter: { '0/0': field('mutable') },
		static_item: { '4/0': field('mutable') },
		let_declaration: { '1/0': field('mutable') },
		reference_type: { '2/0': field('mutable') },
		reference_pattern: { '1/0': field('mutable') },

		shorthand_field_initializer: {
			0: field('attributes'),
			1: field('name')
		},

		try_expression: {
			0: field('value')
		},

		type_item: {
			4: field('where_clause'),
			7: field('trailing_where_clause')
		},

		unary_expression: {
			0: field('operator'),
			1: field('operand')
		},

		extern_modifier: { '1/0': field('abi') },
		lifetime: [{ 1: field('name') }, { 'name:': orKeyword('static') }],
		label: { 1: field('name') },
		captured_pattern: [{ 0: orWeakKeyword }, { 0: field('name') }],
		base_field_initializer: { 1: field('value') },
		unsafe_block: { 1: field('body') },
		try_block: { 1: field('body') },
		declaration_list: {
			1: field('declarations')
		},

		expression_statement: {
			0: variant('terminated', { default: true })
		},

		match_arm: [
			{ 0: field('attributes'), 1: flatten() },
			{ 1: field('match'), 'attributes:/0/(attribute_item)': arm.default },
			{ '3/0': variant('expression'), '3/1': variant('block') }
		],

		// `///` and `//!` reach this choice as separate arms: their
		// outer/inner marker fields are alternatives, which enrich
		// distributes over the doc sequence rather than fusing onto one
		// kind as two independent optional markers.
		line_comment: {
			'1/0': variant('extra_slashes'),
			'1/1': variant('doc_outer'),
			'1/2': variant('doc_inner'),
			'1/3': variant('regular', { default: true })
		},

		// `/**` and `/*!`, the block spelling of the same split; the
		// plain `/* … */` arm is the default.
		block_comment: {
			'1/0/0': variant('doc_outer'),
			'1/0/1': variant('doc_inner'),
			'1/0/2': variant('regular', { default: true })
		},

		// The token-tree repeats' element fields (`field('delim_tokens',
		// repeat($._delim_tokens))` and siblings) come from enrich's
		// repeat-union field promotion (dsl/enrich.ts) — no override
		// needed here; only the visible-variant splits remain.
		token_tree_pattern: { 0: variant('paren', { default: true }), 1: variant('bracket'), 2: variant('brace') },
		token_tree: { 0: variant('paren', { default: true }), 1: variant('bracket'), 2: variant('brace') },
		delim_token_tree: { 0: variant('paren', { default: true }), 1: variant('bracket'), 2: variant('brace') },

		field_pattern: { '2/0': field('mutable'), '3/0': variant('shorthand'), '3/1': variant('named') },

		macro_definition: { 'name:': orKeyword('safe'), '2/0': variant('paren', { default: true }), '2/1': variant('bracket'), '2/2': variant('brace') },

		range_pattern: [
			{
				'0/0': field('start'),
				'0/1/0/1': field('end'),
				'1/1': field('end')
			},
			{
				'0/1/0': variant('bounded'),
				'0/1/1': variant('lower_bounded'),
				'1': variant('upper_bounded')
			}
		],
		range_pattern_bounded: { '.': refine({ exclusive: { 1: '..' }, inclusive: { 1: '..=' }, legacy: { 1: '...' } }, { default: 'exclusive' }) },
		range_pattern_upper_bounded: { '.': refine({ exclusive: { 0: '..' }, inclusive: { 0: '..=' } }, { default: 'exclusive' }) },

		// `self` at a path's root names the current module; everywhere else
		// it is the receiver. The alias gives the module reading its own kind.
		_path: [{ '0': alias('self_module') }, { '.': orKeyword('safe') }],

		_type: { '(macro_invocation)': alias('macro_type') },

		// `default`, `gen`, `raw`, `safe` and `union` are words of their own
		// where a rule names them and names everywhere else: each place that
		// takes a path, a type or a pattern takes them as an identifier. Where
		// upstream lists the other four itself, only `safe` is added.
		_type_identifier: { '.': orWeakKeyword },
		_expression_except_range: { '.': orArm(($) => prec.left(alias('safe', $.identifier))) },
		generic_function: { 'function:': orWeakKeyword },
		tuple_struct_pattern: { 'type:': orWeakKeyword },
		scoped_identifier: { 'name:': orWeakKeyword },
		const_item: { 'name:': orWeakKeyword }
	},
	expectDiagnostics: {
		'unclassifiable-shape': ['_let_chain'],
		'rule-reauthored-without-cause': [
			'_non_special_token',
			'_pattern',
			'impl_item',
			'reference_expression'
		]
	},
	rules: {
		_pattern: reauthored('alias-shape', ($) => choice($._pattern_no_top_alt, $.or_pattern)),

		_or_pattern_elements: vocabulary(($) => {
			const item = field('item', $._pattern_no_top_alt);
			return prec.left(-2, seq(item, repeat1(seq('|', item))));
		}),
		or_pattern: reauthored('semantic-gap', OR_PATTERN_CASES_GAP, ($) =>
			prec.left(
				-2,
				choice(
					variant('list', seq(optional(field('leading_vert', '|')), field('elements', alias($._or_pattern_elements, $.or_pattern_elements)))),
					variant('prefix', seq('|', field('pattern', $._pattern_no_top_alt)))
				)
			)
		),

		_pattern_no_top_alt: vocabulary(($) => choice($._pattern_without_range, $.range_pattern)),

		_binding_subpattern: vocabulary(($) => seq('@', field('pattern', $._pattern_no_top_alt))),

		bracketed_type: reauthored(
			[
				['semantic-gap', QUALIFIED_SELF_GAP],
				['accepts-invalid-syntax', TRAIT_BOUND_WITNESSES.qualifiedSelf]
			],
			($) => seq('<', field('type', $._type), optional($._bracketed_type_optional1), '>')
		),
		_bracketed_type_optional1: vocabulary(($) => seq('as', field('trait', $._bound_type))),
		removed_trait_bound: reauthored('accepts-invalid-syntax', TRAIT_BOUND_WITNESSES.relaxed, ($, original) => edit(original, { 'type:': $._bound_type })),
		higher_ranked_trait_bound: reauthored('accepts-invalid-syntax', TRAIT_BOUND_WITNESSES.higherRanked, ($, original) => edit(original, { 'type:': choice(...traitPaths($)) })),

		// rustc reads a `+` after Fn-sugar's return as the next bound, never inside the return type.
		_trait_object_bound: vocabulary(($) =>
			prec(
				-1,
				choice(
					$.lifetime,
					$.use_bounds,
					$.higher_ranked_trait_bound,
					$.removed_trait_bound,
					...traitPaths($),
					prec.dynamic(-1, alias(edit(copy('parenthesized_type'), { 'type:': choice(...traitPaths($), $.bounded_type) }), $.parenthesized_trait_bound))
				)
			)
		),
		_dynamic_type_elements: vocabulary(($) => traitObjectBounds($)),
		_abstract_type_elements: vocabulary(($) => traitObjectBounds($)),
		_bounded_type_elements: vocabulary(($) =>
			prec.left(-1, choice(traitObjectBounds($, repeat1), field('item', $.removed_trait_bound), field('item', $.higher_ranked_trait_bound)))
		),
		bounded_type: reauthored(
			[
				['semantic-gap', TRAIT_OBJECT_BOUNDS_GAP.bare],
				['rejects-valid-syntax', BARE_HIGHER_RANKED_WITNESSES],
				['accepts-invalid-syntax', PARENTHESIZED_BOUND_WITNESSES.bare]
			],
			($) => prec.left(-1, field('elements', alias($._bounded_type_elements, $.bounded_type_elements)))
		),
		dynamic_type: reauthored(
			[
				['semantic-gap', TRAIT_OBJECT_BOUNDS_GAP.dynamic],
				['accepts-invalid-syntax', PARENTHESIZED_BOUND_WITNESSES.dynamic]
			],
			($) => seq('dyn', field('elements', alias($._dynamic_type_elements, $.dynamic_type_elements)))
		),
		parenthesized_type: vocabulary(($) => seq('(', field('type', $._type), ')')),
		_tuple_type_elements: vocabulary(($) => tupleElements(field('item', $._type))),
		array_type: reauthored('semantic-gap', ARRAY_TYPE_GAP, ($) => seq('[', field('element', $._type), ';', field('length', $._expression), ']')),
		slice_type: vocabulary(($) => seq('[', field('element', $._type), ']')),
		tuple_type: reauthored('semantic-gap', PARENTHESIZED_TYPE_GAP, ($) => seq('(', field('elements', alias($._tuple_type_elements, $.tuple_type_elements)), ')')),
		abstract_type: reauthored('semantic-gap', TRAIT_OBJECT_BOUNDS_GAP.abstract, ($) =>
			seq('impl', field('elements', alias($._abstract_type_elements, $.abstract_type_elements)))
		),
		_bound_type: vocabulary(() =>
			edit(copy('_type', { name: '_bound_type' }), {
				'.': narrow.except(match('bounded_type'), match('removed_trait_bound'), match('metavariable'), match('function_type_pointer'))
			})
		),
		trait_bounds: reauthored(
			[
				['semantic-gap', BOUND_LIST_GAP],
				['accepts-invalid-syntax', BOUND_FN_POINTER_WITNESSES]
			],
			($) => {
				const bound = field('bounds', choice($._bound_type, $.lifetime, $.higher_ranked_trait_bound, $.removed_trait_bound));
				return seq(':', bound, repeat(seq('+', bound)));
			}
		),

		_function_type_pointer_optional1: vocabulary(($) => seq('for', field('type_parameters', $.type_parameters))),

		// A `for<...>` that opens a predicate binds over the predicate, as
		// rustc reads it, so where a fn pointer's own binder could take it
		// (`where for<'a> fn(&'a u8): Copy`) the predicate's parse wins. A
		// lifetime's predicate (`'a: 'b`) takes no binder: rustc refuses
		// `for<'a> 'b: 'c`.
		where_predicate: reauthored(
			[
				['semantic-gap', WHERE_BINDER_GAP],
				['rejects-valid-syntax', WHERE_ANY_TYPE_WITNESSES]
			],
			($, original) =>
				choice(
					seq(field('left', $.lifetime), original.members[1]),
					seq(optional(prec.dynamic(1, seq('for', field('type_parameters', $.type_parameters)))), field('left', $._type), original.members[1])
				)
		),

		extern_crate_declaration: reauthored('misreads-valid-syntax', EXTERN_CRATE_SELF_MISREAD, ($, original) => edit(original, { 'name:': choice($.identifier, $.self) })),

		// The wildcard `_` is a bare literal alternative of the `_pattern`
		// supertype choice, so it is one of PatternWithoutRange's arms. At multi-valued list positions (`sepBy(',',
		// $._pattern)` in tuple_struct_pattern, tuple_pattern, slice_pattern,
		// closure parameters) tree-sitter surfaces `_` as an anonymous child
		// that the read's named-only capture drops. Aliasing it to the named
		// `wildcard_pattern` kind (alias() mints the `_wildcard_pattern` leaf)
		// gives it a real node, so every `_pattern` list position round-trips
		// without render-side heuristics.
		_pattern_without_range: vocabulary(() =>
			edit(
				copy.base('_pattern', { name: '_pattern_without_range' }),
				{
					'.': narrow.except(match('or_pattern'), match('range_pattern')),
					'-1': alias('wildcard_pattern'),
					'(macro_invocation)': alias('macro_pattern'),
					'(const_block)': alias('const_pattern')
				},
				{
					'.': ($, member) =>
						choice(member, alias('safe', $.identifier), alias(edit(copy.base('tuple_pattern', { name: 'parenthesized_pattern' }), { 1: ($$) => field('pattern', $$._pattern_without_rest) }), $.parenthesized_pattern))
				}
			)
		),

		_pattern_without_rest: vocabulary({ serves: 'tuple_pattern' }, ($) =>
			choice(edit(copy('_pattern_without_range', { name: '_pattern_without_range_or_rest' }), { '.': narrow.except(match('remaining_field_pattern')) }), $.range_pattern, $.or_pattern)
		),

		parameter: reauthored('accepts-invalid-syntax', PARAMETER_TOP_ALT_WITNESSES, ($, original) => replace(original, '1/0/0', $._pattern_no_top_alt)),

		mut_pattern: reauthored(
			[
				['accepts-invalid-syntax', MUT_OPERAND_WITNESSES],
				['semantic-gap', MUT_BINDING_GAP]
			],
			($, original) => replace(original, '1', bindingName($))
		),

		ref_pattern: reauthored(
			[
				['accepts-invalid-syntax', REF_OPERAND_WITNESSES],
				['semantic-gap', REF_BINDING_GAP]
			],
			($, original) => replace(original, '1', seq(optional($.mutable_specifier), bindingName($)))
		),

		variadic_parameter: reauthored('accepts-invalid-syntax', VARIADIC_TOP_ALT_WITNESSES, ($, original) => replace(original, '1/0/0/0', $._pattern_no_top_alt)),

		captured_pattern: reauthored('accepts-invalid-syntax', CAPTURED_TOP_ALT_WITNESSES, ($, original) => replace(original, '2', field('pattern', $._pattern_no_top_alt))),

		reference_pattern: reauthored('accepts-invalid-syntax', REFERENCE_OPERAND_WITNESSES, ($, original) => replace(original, '2', field('pattern', $._pattern_without_range))),

		tuple_pattern: reauthored(
			[
				['misreads-valid-syntax', TUPLE_PATTERN_ITEM_MISREAD],
				['semantic-gap', PARENTHESIZED_PATTERN_GAP]
			],
			($) =>
				seq(
					'(',
					optional(
						field(
							'elements',
							edit(
								copy('tuple_pattern_elements'),
								{
									0: ($$) => seq(field('item', $$._pattern), ','),
									'1/0': ($$) => seq(field('item', $$._pattern), ','),
									2: ($$) => optional(field('item', $$._pattern))
								},
								{ '.': ($$, list) => choice(list, field('item', $$.remaining_field_pattern)) }
							)
						)
					),
					')'
				)
		),

		function_type: reauthored(
			[
				['accepts-invalid-syntax', [...FUNCTION_TYPE_QUALIFIER_WITNESSES, ...FUNCTION_TYPE_RECEIVER_WITNESSES]],
				['rejects-valid-syntax', FUNCTION_TYPE_BINDER_WITNESSES],
				['semantic-gap', FUNCTION_TYPE_BINDER_GAP]
			],
			($) => {
				const parameters = edit(copy('parameters', { name: '_function_type_parameters' }), {
					'elements:': () =>
						edit(copy('parameters_elements', { name: '_function_type_parameters_elements' }), {
							'item:': () => edit(copy('attributed_parameter', { name: '_function_type_parameter' }), { 'content:': narrow.except(match('self_parameter')) })
						})
				});
				const signature = (head: AuthoringRule) => seq(prec(15, seq(head, field('parameters', parameters))), optional($._function_item_optional1));
				return choice(
					signature(field('trait', choice($._type_identifier, $.scoped_type_identifier))),
					seq(optional($._function_type_pointer_optional1), signature(prec(15, seq(...fnPointerQualifiers($), 'fn'))))
				);
			}
		),

		field_pattern: reauthored('rejects-valid-syntax', FIELD_PATTERN_ATTRIBUTE_WITNESSES, ($, original) => seq(repeat($.attribute_item), ...original.members)),

		struct_pattern: reauthored(
			[
				['rejects-valid-syntax', STRUCT_PATTERN_TURBOFISH_WITNESSES],
				['accepts-invalid-syntax', STRUCT_PATTERN_GENERIC_PATH_WITNESSES]
			],
			($, original) =>
				replace(original, '0', field('type', choice($._type_identifier, $.scoped_type_identifier_in_expression_position, $.generic_type_with_turbofish)))
		),

		scoped_type_identifier_in_expression_position: reauthored('rejects-valid-syntax', STRUCT_EXPRESSION_QUALIFIED_PATH_WITNESSES, ($, original) =>
			replace(original, '0', field('path', optional(choice($._path, $.generic_type_with_turbofish, $.bracketed_type))))
		),

		_token_tree_punctuation: vocabulary(($) =>
			choice(
				'+',
				'-',
				'*',
				'/',
				'%',
				'^',
				'!',
				'&',
				'|',
				'&&',
				'||',
				'<<',
				'>>',
				'+=',
				'-=',
				'*=',
				'/=',
				'%=',
				'^=',
				'&=',
				'|=',
				'<<=',
				'>>=',
				'=',
				'==',
				'!=',
				'>',
				'<',
				'>=',
				atMost(),
				'@',
				'_',
				'.',
				'..',
				'...',
				'..=',
				',',
				';',
				':',
				'::',
				'->',
				'=>',
				'#',
				'?',
				'~'
			)
		),

		// The first six base alternatives stay. The identifier takes any word,
		// since a token tree holds keywords as words, so the seventh, a primitive
		// type's name, needs no arm of its own; the punctuation choice becomes a
		// reference to the `_token_tree_punctuation` rule shown as
		// `token_tree_punctuation`, and the keyword literals become one
		// `_token_keywords` reference.
		_non_special_token: reauthored([['alias-shape'], ['misreads-valid-syntax', PRIMITIVE_TYPE_NAME_MISREAD]], ($, original) =>
			choice(
				original.members[0],
				reserved('tokens', original.members[1]),
				...original.members.slice(2, 6),
				prec.right(0, alias($._token_tree_punctuation, $.token_tree_punctuation)),
				$._token_keywords
			)
		),

		_token_keywords: vocabulary(($) =>
			choice(
				"'",
				'as',
				'async',
				'await',
				'break',
				'const',
				'continue',
				'default',
				'enum',
				'fn',
				'for',
				'gen',
				'if',
				'impl',
				'let',
				'loop',
				'match',
				'mod',
				'pub',
				'return',
				'static',
				'struct',
				'trait',
				'type',
				'union',
				'unsafe',
				'use',
				'where',
				'while'
			)
		),

		// A closure's untyped parameter is a pattern, which says nothing of its
		// role; the alias names it as a parameter where it stands. The typed
		// arm, `parameter`, is a parameter kind already.
		_closure_parameters_elements: vocabulary(($) => {
			const item = field('item', choice(alias($._pattern_no_top_alt, $.closure_parameter), $.parameter));
			return seq(item, repeat(seq(',', item)), optional(','));
		}),
		closure_parameters: reauthored(
			[
				['rejects-valid-syntax', CLOSURE_TRAILING_COMMA_WITNESSES],
				['misreads-valid-syntax', CLOSURE_BODY_BAR_MISREAD]
			],
			($) => seq('|', optional(field('parameters', alias($._closure_parameters_elements, $.closure_parameters_elements))), '|')
		),

		block: reauthored(
			[
				['accepts-invalid-syntax', BLOCK_LABEL_WITNESSES],
				['misreads-valid-syntax', STATEMENT_END_MISREAD]
			],
			($) => seq('{', field('statements', repeat(listedStatement($))), field('trailing_expression', optional($._expression)), '}')
		),
		labeled_block: vocabulary({ serves: 'block' }, ($) => seq($._while_expression_optional1, field('body', $.block))),

		// The `<` that opens type arguments outranks a longer token, so `<=`
		// after a type needs the same rank to be read whole.
		binary_expression: reauthored('rejects-valid-syntax', CAST_COMPARISON_WITNESSES, ($, original) => edit(original, { '5/operator:/3': atMost() })),
		// An assignment groups to the right, and what `return` and `yield` give
		// back takes one whole.
		assignment_expression: reauthored('misreads-valid-syntax', ASSIGNMENT_MISREAD, ($, original) => prec.right(original.content)),
		compound_assignment_expr: reauthored('misreads-valid-syntax', COMPOUND_ASSIGNMENT_MISREAD, ($, original) => prec.right(original.content)),
		return_expression: reauthored('misreads-valid-syntax', RETURN_OPERAND_MISREAD, ($) =>
			choice(prec.right(seq('return', field('expression', operand($)))), prec(-1, 'return'))
		),
		yield_expression: reauthored('misreads-valid-syntax', YIELD_OPERAND_MISREAD, ($) =>
			choice(prec.right(seq('yield', field('expression', operand($)))), prec(-1, 'yield'))
		),
		break_expression: reauthored('misreads-valid-syntax', [...BREAK_OPERAND_MISREAD, ...BREAK_CLOSURE_MISREAD], ($) =>
			prec.right(seq('break', optional(field('label', $.label)), optional(field('expression', operand($)))))
		),

		// The block of an `async` or a `gen` is an operand as any other: it does
		// not end the statement that begins with it.
		_expression_ending_with_block: reauthored('misreads-valid-syntax', ASYNC_BLOCK_OPERAND_MISREAD, ($, original) =>
			edit(original, { '.': narrow.except(match('async_block'), match('gen_block')) })
		),
		source_file: reauthored('misreads-valid-syntax', STATEMENT_END_MISREAD, ($, original) => seq(original.members[0], field('statements', repeat(listedStatement($))))),

		// What follows the dots is the range's end wherever it can begin an
		// expression. The scanner says so before an operand that starts like an
		// operator, and the arm that starts with the dots gives way before `{`,
		// so a bare `..` stands before a block.
		range_expression: reauthored('misreads-valid-syntax', RANGE_END_MISREAD, ($) => {
			const beforeOperand = optional($._before_operand);
			return choice(
				prec.left(1, seq($._expression, choice('..', '...', '..='), beforeOperand, $._expression)),
				prec.left(1, seq($._expression, '..')),
				prec(-1, seq(choice('..', '..='), beforeOperand, prec.left(1, $._expression))),
				'..'
			);
		}),

		attributed_element: vocabulary(($) => seq(repeat1($.attribute_item), field('expression', $._expression))),

		_array_expression_list_elements: vocabulary(($) => {
			const item = field('item', choice($.attributed_element, $._expression));
			return seq(item, repeat(seq(',', item)), optional(','));
		}),
		array_expression: reauthored('accepts-invalid-syntax', ARRAY_ATTRIBUTE_WITNESSES, ($) =>
			seq(
				'[',
				choice(
					variant('repeat', seq(field('element', $._expression), ';', field('length', $._expression))),
					variant('list', seq(optional(field('elements', alias($._array_expression_list_elements, $.array_expression_list_elements)))), { default: true })
				),
				']'
			)
		),

		_tuple_expression_elements: vocabulary(($) => {
			const item = field('item', choice($.attributed_element, $._expression));
			return seq(seq(item, ','), repeat(seq(item, ',')), optional(item));
		}),
		tuple_expression: reauthored('rejects-valid-syntax', TUPLE_ATTRIBUTE_WITNESSES, ($) =>
			seq('(', field('elements', alias($._tuple_expression_elements, $.tuple_expression_elements)), ')')
		),

		reference_expression: reauthored('alias-shape', ($) =>
			prec(
				12,
				seq(
					'&',
					optional(choice(seq('raw', 'const'), seq('raw', $.mutable_specifier), $.mutable_specifier)),
					field('value', $._expression)
				)
			)
		),

		_type: reauthored(
			[
				['accepts-invalid-syntax', TYPE_METAVARIABLE_WITNESSES],
				['semantic-gap', TRAIT_OBJECT_BOUNDS_GAP.relaxed]
			],
			($, original) => choice(...edit(original, { '.': narrow.except(match('metavariable'), match('removed_trait_bound')) }).members, $.slice_type, $.parenthesized_type)
		),
		_expression_except_range: reauthored('accepts-invalid-syntax', EXPRESSION_METAVARIABLE_WITNESSES, ($, original) =>
			choice(...edit(original, { '.': narrow.except(match('metavariable')) }).members, $.async_block, $.gen_block)
		),
		_path: reauthored('accepts-invalid-syntax', PATH_METAVARIABLE_WITNESSES, ($, original) => edit(original, { '.': narrow.except(match('metavariable')) })),
		_fn_signature: vocabulary(() =>
			edit(copy.base('function_signature_item', { name: '_fn_signature' }), { 0: blank(), 1: blank(), '-1': blank(), 'name:': narrow.except(match('metavariable')) })
		),
		function_item: reauthored('accepts-invalid-syntax', [...FUNCTION_QUALIFIER_WITNESSES, ...FUNCTION_NAME_METAVARIABLE_WITNESSES], ($, original) =>
			seq(original.members[0], ...functionQualifiers($), $._fn_signature, original.members.at(-1)!)
		),
		function_signature_item: reauthored(
			[
				['accepts-invalid-syntax', [...FUNCTION_SIGNATURE_QUALIFIER_WITNESSES, ...SIGNATURE_NAME_METAVARIABLE_WITNESSES]],
				['rejects-valid-syntax', SAFE_FUNCTION_WITNESSES]
			],
			($, original) => seq(original.members[0], ...functionQualifiers($, itemSafety()), $._fn_signature, ';')
		),
		static_item: reauthored('rejects-valid-syntax', STATIC_SAFETY_WITNESSES, ($, original) => seq(original.members[0], itemSafety(), ...original.members.slice(1))),
		struct_item: reauthored('rejects-valid-syntax', UNIT_STRUCT_WHERE_WITNESSES, ($, original) =>
			edit(original, { '4/2': ($$) => seq(optional($$.where_clause), ';') }, { '4/0': variant('named'), '4/1': variant('tuple'), '4/2': variant('unit') })
		),
		type_arguments: reauthored('rejects-valid-syntax', EMPTY_TYPE_ARGUMENTS_WITNESSES, ($, original) => edit(original, { 1: optional(original.members[1]) })),
		attributed_parameter: vocabulary(($) => seq(repeat($.attribute_item), field('content', choice($.parameter, $.self_parameter, $.variadic_parameter, '_', $._type)))),
		parameters: reauthored('rejects-valid-syntax', PARAMETER_ATTRIBUTES_WITNESSES, ($, original) => edit(original, { 'elements:/item:': $.attributed_parameter })),
		type_parameters: reauthored('accepts-invalid-syntax', TYPE_PARAMETER_METAVARIABLE_WITNESSES, ($, original) =>
			edit(original, { 'elements:/item:': narrow.except(match('attributed_type_parameter', [match('metavariable')])) })
		),

		_impl_item_unsafe_marker: vocabulary(($) => 'unsafe'),
		foreign_mod_item: reauthored('accepts-invalid-syntax', FOREIGN_MOD_BODY_WITNESSES, ($, original) => edit(original, { 2: field('body', $.declaration_list) })),
		impl_item: reauthored([['alias-shape'], ['accepts-invalid-syntax', IMPL_BODY_WITNESSES]], ($) =>
			seq(
				optional(field('unsafe', $._impl_item_unsafe_marker)),
				'impl',
				optional(field('type_parameters', $.type_parameters)),
				optional(
					field(
						'trait',
						choice(
							seq(field('trait', choice($._type_identifier, $.scoped_type_identifier, $.generic_type)), 'for'),
							seq('!', field('trait', choice($._type_identifier, $.scoped_type_identifier, $.generic_type)), 'for')
						)
					)
				),
				field('type', $._type),
				optional(field('where_clause', $.where_clause)),
				field('body', $.declaration_list)
			)
		)
	},
	renderAs: (_$) => ({
		float_literal: token(seq(field('content', /[0-9][0-9_]*(?:\.[0-9_]*(?:[eE][+-]?[0-9_]+)?|[eE][+-]?[0-9_]+)/), field('suffix', optional(/[uif][0-9]+/)))),
		string_content: token.immediate(/[^"\\]+/),
		string_close: token.immediate('"'),
		raw_string_literal_content: token.immediate(/[\s\S]*/),
		_outer_block_doc_comment_marker: token.immediate(/\*(?=[^*\/])/),
		_inner_block_doc_comment_marker: token.immediate('!'),
		_raw_string_literal_start: token(seq(field('prefix', spellings({ r: {}, br: {}, cr: {} })), field('hashes', /#{0,255}/), '"')),
		_raw_string_literal_end: token.immediate(seq('"', field('hashes', /#{0,255}/))),
		_line_doc_content: token.immediate(/.*\n?/),
		_block_comment_content: token.immediate(/[^]*/)
	}),
	reparseHosts: {
		hosts: {
			_expression: 'fn _f() { let _ = $r; }',
			_type: 'type _X = $r;',
			_pattern: 'fn _f() { let $r = (); }',
			_declaration_statement: '$r',
			_literal: 'fn _f() { let _ = $r; }',
			_literal_pattern: 'fn _f() { let $r = (); }',
			parameters: 'fn _f$r {}',
			parameter: 'fn _f($r) {}',
			arguments: 'f$r;',
			type_parameters: 'fn _f$r() {}',
			type_parameter: 'fn _f<$r>() {}',
			mut_pattern: 'fn _f(x: i32) { match x { $r => () } }',
			generic_type_with_turbofish: 'type _X = $r::Item;',
			scoped_type_identifier_in_expression_position: 'fn _f() { let _ = $r { val: 1 }; }',
			delim_token_tree: 'fn _f() { mac! $r }',
			token_tree: 'macro_rules! _m { () => $r }',
			visibility_modifier: '$r fn _f() {}'
		},
		gated: ['visibility_modifier']
	},
}));
