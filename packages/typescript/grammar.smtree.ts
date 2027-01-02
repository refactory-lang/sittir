/**
 * grammar.smtree.ts — Grammar extension for typescript
 *
 * Converted from overrides.json. Each entry wraps an unnamed child
 * at a positional index with a named field.
 *
 * @generated from overrides.json — review before committing
 */

/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.smtree/resolutions.json' with { type: 'json' };
import type { AuthoringRule } from '../codegen/src/grammar-shapes/authoring-rule.ts';
import type { ChoiceRule, GrammarRule, SeqRule, SymbolRule } from '@semmetree/model/grammar-json';
import { blockCommentEnd, blockCommentText } from '../codegen/src/dsl/shared-comments.ts';
import { sharedPunctuation } from '../codegen/src/dsl/shared-punctuation.ts';
import type { PrecedenceEntry } from '../codegen/src/dsl/rule-patterns.ts';
import type { WitnessFormItem } from '../codegen/src/dsl/primitives/rule-cause.ts';
import {
	arm,
	field,
	alias,
	refine,
	variant,
	preference,
	regex,
	prec,
	reserved,
	token,
	reauthored,
	role,
	vocabulary,
	copy,
	edit,
	replace,
	narrow,
	match,
	enrich,
	wire
} from '../codegen/src/dsl/dsl-authoring.ts';


const AUTO_ACCESSOR_RULING = 'An auto-accessor takes no declare, readonly or ?: its arm admits an accessibility modifier, static, abstract and override, then accessor. With ! after its name it is declared assigned: it takes a type and no initializer, and is neither static nor abstract.';

const PUBLIC_FIELD_DEFINITION_ACCEPTED = [
	{ text: 'abstract class A extends B { abstract override x: number; }\n', form: ['abstract', 'override', { symbol: 'identifier' }, { symbol: 'type_annotation' }], kind: 'public_field_definition' },
	{ text: 'abstract class A extends B { abstract override readonly x: number; }\n', form: ['abstract', 'override', 'readonly', { symbol: 'identifier' }, { symbol: 'type_annotation' }], kind: 'public_field_definition' },
	{ text: 'export abstract class A { abstract accessor x: number; }\n', form: ['abstract', 'accessor', { symbol: 'identifier' }, { symbol: 'type_annotation' }], kind: 'public_field_definition' },
	{ text: 'export class A { static accessor y: number; }\n', form: ['static', 'accessor', { symbol: 'identifier' }, { symbol: 'type_annotation' }], kind: 'public_field_definition' }
] as const;

const PUBLIC_FIELD_DEFINITION_NARROWED = [
	{ text: 'export class A { declare accessor x: number; }\n', form: ['declare', 'accessor', { symbol: 'identifier' }, { symbol: 'type_annotation' }], kind: 'public_field_definition', ruling: AUTO_ACCESSOR_RULING },
	{ text: 'export class A { accessor x?: number; }\n', form: ['accessor', { symbol: 'identifier' }, '?', { symbol: 'type_annotation' }], kind: 'public_field_definition', ruling: AUTO_ACCESSOR_RULING }
] as const;

const ENUM_AS_IDENTIFIER_WITNESSES = [
	{ text: 'let enum = 1;\n', form: ['enum'], kind: 'identifier', production: 'ECMA-262 Identifier: an IdentifierName but not a ReservedWord, and `enum` is a ReservedWord in every context (tsc refuses it as a binding name)' }
] as const;

const CONTEXTUAL_KEYWORDS = ['abstract', 'accessor', 'bigint'] as const;
const withNames =
	(words: readonly string[]) =>
	($: any, names: any): any =>
		choice(...(names.type === 'CHOICE' ? names.members : [names]), ...words.map((word) => alias(word, $.identifier)));
const withContextualKeywords = withNames(CONTEXTUAL_KEYWORDS);
const withBuiltInTypeNames = withNames(['bigint']);
const BIGINT_TYPE_WITNESSES = [{ text: 'let x: bigint;\n', form: ['bigint'], kind: 'predefined_type', read: 'type_identifier' }] as const;
const MEMBER_NAMED_AS_MODIFIER_WITNESSES = [
	{ text: 'class A { accessor() {} }\n', form: [{ symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition' },
	{ text: 'class A { abstract() {} }\n', form: [{ symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition' }
] as const;

const MODULE_EXPORT_NAME_WITNESSES = [
	{ text: 'export { a as class };\n', form: [{ symbol: 'identifier' }, 'as', { symbol: 'identifier' }], kind: 'export_specifier' },
	{ text: 'import { class as b } from "m";\n', form: [{ symbol: 'identifier' }, 'as', { symbol: 'identifier' }], kind: 'import_specifier' },
	{ text: 'export * as class from "m";\n', form: ['*', 'as', { symbol: 'identifier' }], kind: 'namespace_export' },
	{ text: 'export { type };\n', form: [{ symbol: 'identifier' }], kind: 'export_specifier' },
	{ text: 'export { type as x };\n', form: [{ symbol: 'identifier' }, 'as', { symbol: 'identifier' }], kind: 'export_specifier' },
	{ text: 'export { type as as };\n', form: [{ symbol: 'identifier' }, 'as', { symbol: 'identifier' }], kind: 'export_specifier' },
	{ text: 'export type { type };\n', form: [{ symbol: 'identifier' }], kind: 'export_specifier' },
	{ text: 'import { type as as x } from "m";\n', form: ['type', { symbol: 'identifier' }, 'as', { symbol: 'identifier' }], kind: 'import_specifier' }
] as const;

const specifier = (referenced: any, declared: any) => seq(optional(field('type_keyword', 'type')), optional(referenced), field('name', declared));

const IMPORTED_NAME_WITNESSES = [
	{ text: 'import { type as } from "m";\n', form: ['type', { symbol: 'identifier' }], kind: 'import_specifier' },
	{ text: 'import { type as as as } from "m";\n', form: ['type', { symbol: 'identifier' }, 'as', { symbol: 'identifier' }], kind: 'import_specifier' },
	{ text: 'import type from from "m";\n', form: ['import', 'type', { symbol: 'import_clause' }, { symbol: '_from_clause' }, { symbol: '_semicolon' }], kind: 'import_statement' },
	{ text: 'import type = N.x;\n', form: ['import', { symbol: 'identifier' }, '=', { symbol: 'nested_identifier' }, { symbol: '_semicolon' }], kind: 'import_alias' }
] as const;

const METHOD_DEFINITION_WITNESSES = [
	{ text: 'export class A { get x(a: number): number { return a; } }\n', form: ['get', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'type_annotation' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'ECMAScript 15.4 MethodDefinition: get ClassElementName ( )' },
	{ text: 'export class A { set y() {} }\n', form: ['set', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'ECMAScript 15.4 MethodDefinition: set ClassElementName ( PropertySetParameterList ), one FormalParameter' },
	{ text: 'export class A { set y(a: number, b: number) {} }\n', form: ['set', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'ECMAScript 15.4 PropertySetParameterList: FormalParameter' },
	{ text: 'export class A { set y(...a: number[]) {} }\n', form: ['set', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'ECMAScript 15.4 PropertySetParameterList: FormalParameter, not FunctionRestParameter' },
	{ text: 'export class A { set y(a?: number) {} }\n', form: ['set', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'TypeScript 1.8 spec 4.5 SetAccessor: set PropertyName ( BindingIdentifierOrPattern TypeAnnotation? )' },
	{ text: 'export class A { set y(a = 1) {} }\n', form: ['set', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'TypeScript 1.8 spec 4.5 SetAccessor has no Initializer (ECMAScript allows one)' },
	{ text: 'export const o = { get x(a: number) { return a; } };\n', form: ['get', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'ECMAScript 15.4 MethodDefinition: get ClassElementName ( )' },
	{ text: 'export const o = { set y() {} };\n', form: ['set', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'ECMAScript 15.4 PropertySetParameterList: FormalParameter' },
	{ text: 'export class A { get x<T>(): number { return 1; } }\n', form: ['get', { symbol: 'identifier' }, { symbol: 'type_parameters' }, { symbol: 'formal_parameters' }, { symbol: 'type_annotation' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'TypeScript 1.8 spec 4.5 GetAccessor: get PropertyName ( ) TypeAnnotation?' },
	{ text: 'export class A { set x(v: number): void {} }\n', form: ['set', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'type_annotation' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'TypeScript 1.8 spec 4.5 SetAccessor has no TypeAnnotation after the parameters' },
	{ text: 'export class A { async get x() { return 1; } }\n', form: ['async', 'get', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'ECMAScript 15.4 and 15.8 AsyncMethod: no production joins async and get' },
	{ text: 'export class A { get x?() { return 1; } }\n', form: ['get', { symbol: 'identifier' }, '?', { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'TypeScript 1.8 spec 4.5 GetAccessor: get PropertyName ( ), no ? after the name' },
	{ text: 'export class A { readonly get x() { return 1; } }\n', form: ['readonly', 'get', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'TypeScript 1.8 spec 8.4.3 MemberAccessorDeclaration: AccessibilityModifier? static? GetAccessor' },
	{ text: 'export class A { set x?(v) {} }\n', form: ['set', { symbol: 'identifier' }, '?', { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition', production: 'TypeScript 1.8 spec 4.5 SetAccessor: set PropertyName ( ... ), no ? after the name' }
] as const;
const METHOD_SIGNATURE_WITNESSES = [
	{ text: 'export interface I { get x(a: number): number }\n', form: ['get', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'type_annotation' }], kind: 'method_signature', production: "the class form's production (ECMAScript 15.4) in a signature" },
	{ text: 'export interface I { set x(...a: number[]); }\n', form: ['set', { symbol: 'identifier' }, { symbol: 'formal_parameters' }], kind: 'method_signature', production: 'ECMAScript 15.4 PropertySetParameterList: FormalParameter, not FunctionRestParameter, in a signature' }
] as const;
const ABSTRACT_PRIVATE_NAME = 'TypeScript modifiers: `abstract` never stands with a private identifier (tsc TS18019)';
const ABSTRACT_METHOD_SIGNATURE_WITNESSES = [
	{ text: 'export abstract class A { abstract set x(a, b); }\n', form: ['abstract', 'set', { symbol: 'identifier' }, { symbol: 'formal_parameters' }], kind: 'abstract_method_signature', production: 'ECMAScript 15.4 PropertySetParameterList: FormalParameter, in an abstract signature' },
	{ text: 'export abstract class A { abstract #m(): void; }\n', form: ['abstract', { symbol: 'private_property_identifier' }, { symbol: 'formal_parameters' }, { symbol: 'type_annotation' }], kind: 'abstract_method_signature', production: ABSTRACT_PRIVATE_NAME },
	{ text: 'export abstract class A { abstract get #x(): number; }\n', form: ['abstract', 'get', { symbol: 'private_property_identifier' }, { symbol: 'formal_parameters' }, { symbol: 'type_annotation' }], kind: 'abstract_method_signature', production: ABSTRACT_PRIVATE_NAME },
	{ text: 'export abstract class A { abstract set #x(a); }\n', form: ['abstract', 'set', { symbol: 'private_property_identifier' }, { symbol: 'formal_parameters' }], kind: 'abstract_method_signature', production: ABSTRACT_PRIVATE_NAME }
] as const;
const USING_IDENTIFIER_WITNESSES = [
	{ text: 'x = using / b;\n', form: ['using'], kind: 'primary_expression' },
	{ text: 'x = using;\n', form: ['using'], kind: 'primary_expression' },
	{ text: 'f(using);\n', form: ['using'], kind: 'primary_expression' },
	{ text: 'x = using.y;\n', form: ['using'], kind: 'primary_expression' }
] as const;
const TEMPLATE_LITERAL_TYPE_ESCAPE_WITNESSES = [
	{ text: 'type A = `\\\\${string}`;\n', form: ['`', { symbol: 'escape_sequence' }, { symbol: 'template_type' }, '`'], kind: 'template_literal_type' },
	{ text: 'type A = `\\${string}`;\n', form: ['`', { symbol: 'escape_sequence' }, { symbol: 'template_type' }, '`'], kind: 'template_literal_type' },
	{ text: 'type A = `${string}\\n${number}`;\n', form: ['`', { symbol: 'template_type' }, { symbol: 'escape_sequence' }, { symbol: 'template_type' }, '`'], kind: 'template_literal_type' }
] as const;
const RESERVED_SHORTHAND = 'ECMAScript 13.2.5 PropertyDefinition: the shorthand is an IdentifierReference, which excludes every ReservedWord';
const RESERVED_BINDING = 'ECMAScript 14.3.3 BindingProperty: the shorthand is a SingleNameBinding, whose BindingIdentifier excludes every ReservedWord';
const OBJECT_SHORTHAND_WITNESSES = [
	{ text: 'x({ export });\n', form: ['{', 'export', '}'], kind: 'object', production: RESERVED_SHORTHAND },
	{ text: 'x({ new });\n', form: ['{', 'new', '}'], kind: 'object', production: RESERVED_SHORTHAND },
	{ text: 'x = { export, a };\n', form: ['{', 'export', ',', { symbol: 'identifier' }, '}'], kind: 'object', production: RESERVED_SHORTHAND },
	{ text: 'x = { new, a };\n', form: ['{', 'new', ',', { symbol: 'identifier' }, '}'], kind: 'object', production: RESERVED_SHORTHAND },
] as const;
const OBJECT_PATTERN_SHORTHAND_WITNESSES = [
	{ text: 'const { export } = o;\n', form: ['{', 'export', '}'], kind: 'object_pattern', production: RESERVED_BINDING },
	{ text: '({ export } = o);\n', form: ['{', 'export', '}'], kind: 'object_pattern', production: RESERVED_BINDING },
	{ text: 'const { new } = o;\n', form: ['{', 'new', '}'], kind: 'object_pattern', production: RESERVED_BINDING },
	{ text: '({ new } = o);\n', form: ['{', 'new', '}'], kind: 'object_pattern', production: RESERVED_BINDING },
] as const;
const OBJECT_ASSIGNMENT_PATTERN_WITNESSES = [
	{ text: '({ export = 1 } = o);\n', form: ['export', '=', { symbol: 'number' }], kind: 'object_assignment_pattern', production: RESERVED_BINDING },
	{ text: 'function f({ export = 1 }) {}\n', form: ['export', '=', { symbol: 'number' }], kind: 'object_assignment_pattern', production: RESERVED_BINDING },
	{ text: '({ new = 1 } = o);\n', form: ['new', '=', { symbol: 'number' }], kind: 'object_assignment_pattern', production: RESERVED_BINDING },
	{ text: 'function f({ new = 1 }) {}\n', form: ['new', '=', { symbol: 'number' }], kind: 'object_assignment_pattern', production: RESERVED_BINDING },
] as const;

const withoutExportAndNewArms = (rule: any): any => {
	if (Array.isArray(rule.members)) return { ...rule, members: rule.members.filter((arm: any) => !(arm.type === 'ALIAS' && (arm.content.value === 'export' || arm.content.value === 'new'))).map(withoutExportAndNewArms) };
	return rule.content === undefined ? rule : { ...rule, content: withoutExportAndNewArms(rule.content) };
};

const RESERVED_WORDS = ['break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with'] as const;
const IDENTIFIER_NAME_WORDS = [...RESERVED_WORDS, 'get', 'set', 'async', 'await', 'static', 'let'] as const;

const reservedShorthand = ($: unknown, member: any): any => reserved('global', member);
const PROPERTY_LIST = '1/elements:/0';
const withoutHoles = ($: unknown, list: any): GrammarRule => {
	const property = () => field('item', reservedShorthand($, withContextualKeywords($, withoutExportAndNewArms(list.members[0].members[0]))));
	return seq(property(), repeat(seq(',', property())), optional(','));
};
const PROPERTY_HOLE = 'ECMAScript ObjectLiteral and ObjectBindingPattern: a comma separates two properties or ends the list, so none stands where a property is missing (tsc TS1136, TS1180)';
const OBJECT_HOLE_WITNESSES = [
	{ text: 'x = { a, , b };\n', form: ['{', { symbol: 'identifier' }, ',', ',', { symbol: 'identifier' }, '}'], kind: 'object', production: PROPERTY_HOLE }
] as const;
const OBJECT_PATTERN_HOLE_WITNESSES = [
	{ text: '({ a, , b } = o);\n', form: ['{', { symbol: 'identifier' }, ',', ',', { symbol: 'identifier' }, '}'], kind: 'object_pattern', production: PROPERTY_HOLE },
	{ text: 'const { a, , b } = o;\n', form: ['{', { symbol: 'identifier' }, ',', ',', { symbol: 'identifier' }, '}'], kind: 'object_pattern', production: PROPERTY_HOLE }
] as const;

const TYPE_ASSERTION = 'TypeScript TypeAssertion: `<` holds one Type before `>`, with no list and no trailing comma (tsc TS1005)';
const TYPE_ASSERTION_WITNESSES = [
	{ text: 'let y = <A, B>x;\n', form: [{ symbol: 'type_arguments' }, { symbol: 'identifier' }], kind: 'type_assertion', production: TYPE_ASSERTION },
	{ text: 'let y = <A,>x;\n', form: [{ symbol: 'type_arguments' }, { symbol: 'identifier' }], kind: 'type_assertion', production: TYPE_ASSERTION }
] as const;

const USING_ASSIGNMENT = 'TypeScript using declaration: `using` opens a declaration statement, never an assignment target or an expression prefix (tsc TS1123)';
const USING_ASSIGNMENT_WITNESSES = [
	{ text: 'x = using y = 1;\n', form: ['using', { symbol: '_lhs_expression' }, '=', { symbol: 'expression' }], kind: 'assignment_expression', production: USING_ASSIGNMENT }
] as const;
const USING_IN_CASE = 'ECMAScript CaseClause and DefaultClause: the clause\'s own StatementList holds no `using` or `await using` declaration (ContainsUsing, an early error), while a block inside the clause may hold one (tsc TS1547, TS1548)';
const MODULE_ITEM_IN_CASE = 'ECMAScript CaseClause and DefaultClause: the clause\'s StatementList holds StatementListItems, and an import or an export is a ModuleItem, never one (tsc TS1184, TS1232)';
const IMPORT_ALIAS_IN_CASE = 'TypeScript ImportEqualsDeclaration: an import alias stands only at the top level of a module or namespace, never in a case or default clause (tsc TS1232)';
const SWITCH_CASE_WITNESSES = [
	{ text: 'switch (x) { case 1: using d = f(); }\n', form: ['case', { symbol: '_expressions' }, ':', { symbol: 'using_declaration' }], kind: 'switch_case', production: USING_IN_CASE },
	{ text: 'switch (x) { case 1: export const y = 1; }\n', form: ['case', { symbol: '_expressions' }, ':', { symbol: 'export_statement' }], kind: 'switch_case', production: MODULE_ITEM_IN_CASE },
	{ text: "switch (x) { case 1: import y from 'z'; }\n", form: ['case', { symbol: '_expressions' }, ':', { symbol: 'import_statement' }], kind: 'switch_case', production: MODULE_ITEM_IN_CASE },
	{ text: 'switch (x) { case 1: import y = N.x; }\n', form: ['case', { symbol: '_expressions' }, ':', { symbol: 'import_alias' }], kind: 'switch_case', production: IMPORT_ALIAS_IN_CASE }
] as const;
const SWITCH_DEFAULT_WITNESSES = [
	{ text: 'switch (x) { default: await using d = f(); }\n', form: ['default', ':', { symbol: 'using_declaration' }], kind: 'switch_default', production: USING_IN_CASE },
	{ text: 'switch (x) { default: export const y = 1; }\n', form: ['default', ':', { symbol: 'export_statement' }], kind: 'switch_default', production: MODULE_ITEM_IN_CASE },
	{ text: "switch (x) { default: import y from 'z'; }\n", form: ['default', ':', { symbol: 'import_statement' }], kind: 'switch_default', production: MODULE_ITEM_IN_CASE },
	{ text: 'switch (x) { default: import y = N.x; }\n', form: ['default', ':', { symbol: 'import_alias' }], kind: 'switch_default', production: IMPORT_ALIAS_IN_CASE }
] as const;
const decoratorSpacing = (separator: 'tight' | 'space', after: 'newline' | 'space') => ({
	'decorator:/separator': preference(separator),
	'decorator:/(_)/after': preference(after),
	'decorator:/end': preference(after)
});
const decoratorsOnLines = () => decoratorSpacing('tight', 'newline');
const decoratorsInLine = () => decoratorSpacing('space', 'space');

const moduleItems = () => [match('export_statement'), match('import_statement')];
const SINGLE_STATEMENT_BODY = 'ECMAScript IfStatement and IterationStatement: the body is a Statement, never a lexical or `using` declaration, an import or an export; TypeScript also allows no type alias, interface, namespace, ambient or import-alias declaration there (tsc TS1156, TS1235, TS1184, TS1232)';
const WITH_BODY = 'ECMAScript WithStatement: the body is a Statement, as an if or loop body is; tsc refuses every `with` (TS1101 in strict code, TS2410)';
const LABELLED_ITEM = 'ECMAScript LabelledItem: a label takes a Statement, or outside strict code a function declaration; TypeScript takes no declaration after a label, `var` and functions included (tsc TS1344)';
const EXPORTED_USING = 'TypeScript ExportDeclaration: neither `export` nor `export default` takes a `using` or `await using` declaration (tsc TS1491, TS1495, TS1005)';
const EXPORTED_DEFAULT_DECLARATION = 'ECMAScript ExportDeclaration: `export default` takes a hoistable or class declaration, or an expression; TypeScript adds an interface, and takes no variable, enum, type alias, namespace, module, import-alias or ambient declaration there (tsc TS1109, TS1005)';
const DOUBLED_DECLARE = 'TypeScript modifiers: a declaration takes `declare` once (tsc TS1030)';
const EMPTY_IF_BODY = 'TypeScript IfStatement: the consequence is never the empty statement, which ECMA-262 accepts there (tsc TS1313)';
const ifBody = (text: string, declared: string, production = SINGLE_STATEMENT_BODY) => ({ text, form: ['if', { symbol: 'parenthesized_expression' }, { symbol: declared }], kind: 'if_statement', production });
const labelled = (text: string, declared: string) => ({ text, form: [{ symbol: 'identifier' }, ':', { symbol: declared }], kind: 'labeled_statement', production: LABELLED_ITEM });
const IF_BODY_WITNESSES = [
	ifBody('if (x) const y = 1;\n', 'lexical_declaration'),
	ifBody('if (x) using d = f();\n', 'using_declaration'),
	ifBody('if (x) type T = number;\n', 'type_alias_declaration'),
	ifBody('if (x) interface I {}\n', 'interface_declaration'),
	ifBody('if (x) namespace N {}\n', 'internal_module'),
	ifBody('if (x) module M {}\n', 'module'),
	ifBody('if (x) declare const y: number;\n', 'ambient_declaration'),
	ifBody('if (x) import A = B;\n', 'import_alias'),
	ifBody('if (x) export const y = 1;\n', 'export_statement'),
	ifBody("if (x) import y from 'z';\n", 'import_statement'),
	ifBody('if (x);\n', 'empty_statement', EMPTY_IF_BODY),
	{ text: 'if (x); else {}\n', form: ['if', { symbol: 'parenthesized_expression' }, { symbol: 'empty_statement' }, { symbol: 'else_clause' }], kind: 'if_statement', production: EMPTY_IF_BODY }
] as const;
const ELSE_BODY_WITNESSES = [{ text: 'if (x) {} else const y = 1;\n', form: ['else', { symbol: 'lexical_declaration' }], kind: 'else_clause', production: SINGLE_STATEMENT_BODY }] as const;
const FOR_BODY_WITNESSES = [{ text: 'for (;;) const y = 1;\n', form: ['for', '(', { symbol: 'empty_statement' }, { symbol: 'empty_statement' }, ')', { symbol: 'lexical_declaration' }], kind: 'for_statement', production: SINGLE_STATEMENT_BODY }] as const;
const FOR_IN_BODY_WITNESSES = [{ text: 'for (const k of [1]) const y = 1;\n', form: ['for', { symbol: '_for_header' }, { symbol: 'lexical_declaration' }], kind: 'for_in_statement', production: SINGLE_STATEMENT_BODY }] as const;
const WHILE_BODY_WITNESSES = [{ text: 'while (x) const y = 1;\n', form: ['while', { symbol: 'parenthesized_expression' }, { symbol: 'lexical_declaration' }], kind: 'while_statement', production: SINGLE_STATEMENT_BODY }] as const;
const DO_BODY_WITNESSES = [{ text: 'do const y = 1; while (x);\n', form: ['do', { symbol: 'lexical_declaration' }, 'while', { symbol: 'parenthesized_expression' }], kind: 'do_statement', production: SINGLE_STATEMENT_BODY }] as const;
const WITH_BODY_WITNESSES = [{ text: 'with (o) const y = 1;\n', form: ['with', { symbol: 'parenthesized_expression' }, { symbol: 'lexical_declaration' }], kind: 'with_statement', production: WITH_BODY }] as const;
const LABELLED_WITNESSES = [
	labelled('L: using d = f();\n', 'using_declaration'),
	labelled('L: var y = 1;\n', 'variable_declaration')
] as const;
const EXPORTED_USING_WITNESSES = [
	{ text: 'export using d = f();\n', form: ['export', { symbol: 'using_declaration' }], kind: 'export_statement', production: EXPORTED_USING },
	{ text: 'export await using d = f();\n', form: ['export', { symbol: 'using_declaration' }], kind: 'export_statement', production: EXPORTED_USING },
	{ text: 'export default using d = f();\n', form: ['export', 'default', { symbol: 'using_declaration' }], kind: 'export_statement', production: EXPORTED_USING }
] as const;
const DOUBLED_DECLARE_WITNESSES = [{ text: 'declare declare const x: number;\n', form: ['declare', { symbol: 'ambient_declaration' }], kind: 'ambient_declaration', production: DOUBLED_DECLARE }] as const;
const GLOBAL_AUGMENTATION_WITNESSES = [
	{ text: 'declare module "m" { global { let x: number; } }\n', form: ['module', { symbol: 'string' }, { symbol: 'module_block' }], kind: 'module' },
	{ text: 'declare module "m" {\n  import a from "b";\n  global {\n    interface A {}\n  }\n  export { a };\n}\n', form: ['module', { symbol: 'string' }, { symbol: 'module_block' }], kind: 'module' }
] as const;
const ARROW_RECEIVER = "TypeScript checkParameter: an arrow function takes no `this` parameter, since its `this` is the enclosing function's (tsc TS2730)";
const CONSTRUCTOR_RECEIVER = 'TypeScript checkParameter: a constructor, a construct signature and a constructor type take no `this` parameter (tsc TS2681)';
const OPTIONAL_RECEIVER_WITNESSES = [
	{ text: 'function f(this?: A) {}\n', form: [{ symbol: '_parameter_name' }, '?', { symbol: 'type_annotation' }], kind: 'optional_parameter', production: 'TypeScript parseParameterWorker: a `this` parameter is `this` with an optional type, and no `?` follows it (tsc TS1005)' }
] as const;
const ARROW_RECEIVER_WITNESSES = [
	{ text: 'x = (this: A) => 1;\n', form: [{ symbol: 'formal_parameters' }, '=>', { symbol: 'expression' }], kind: 'arrow_function', production: ARROW_RECEIVER },
	{ text: 'x = async (this: A, b) => 1;\n', form: ['async', { symbol: 'formal_parameters' }, '=>', { symbol: 'expression' }], kind: 'arrow_function', production: ARROW_RECEIVER }
] as const;
const CONSTRUCT_RECEIVER_WITNESSES = [
	{ text: 'type T = { new (this: A): B };\n', form: ['new', { symbol: 'formal_parameters' }, { symbol: 'type_annotation' }], kind: 'construct_signature', production: CONSTRUCTOR_RECEIVER }
] as const;
const CONSTRUCTOR_TYPE_RECEIVER_WITNESSES = [
	{ text: 'type T = new (this: A) => B;\n', form: ['new', { symbol: 'formal_parameters' }, '=>', { symbol: 'type' }], kind: 'constructor_type', production: CONSTRUCTOR_RECEIVER }
] as const;
const CLASS_CONSTRUCTOR_WITNESSES = [
	{ text: 'class C {\n  constructor\n  () {}\n}\n', form: ['{', { symbol: 'constructor_declaration' }, '}'], kind: 'class_body' }
] as const;
const DECLARE_USING = "TypeScript modifiers: a using declaration takes no `declare` (tsc TS1491)";
const DECLARE_USING_WITNESSES = [{ text: 'declare using y = f();\n', form: ['declare', { symbol: 'using_declaration' }], kind: 'ambient_declaration', production: DECLARE_USING }] as const;
const FLOW_MODULE_EXPORTS = "Flow's `declare module.exports: T`, a form TypeScript's grammar doesn't have (tsc TS1005)";
const FLOW_MODULE_EXPORTS_WITNESSES = [
	{ text: 'declare module.exports: number;\n', form: ['declare', 'module', '.', { symbol: 'identifier' }, ':', { symbol: 'predefined_type' }, { symbol: '_semicolon' }], kind: 'ambient_declaration', production: FLOW_MODULE_EXPORTS }
] as const;
const exportedDefault = (text: string, declared: string) => ({ text, form: ['export', 'default', { symbol: declared }], kind: 'export_statement', production: EXPORTED_DEFAULT_DECLARATION });
const EXPORTED_DEFAULT_DECLARATION_WITNESSES = [
	exportedDefault('export default const x = 1;\n', 'lexical_declaration'),
	exportedDefault('export default var x = 1;\n', 'variable_declaration'),
	exportedDefault('export default enum E {}\n', 'enum_declaration'),
	exportedDefault('export default type T = number;\n', 'type_alias_declaration'),
	exportedDefault('export default namespace N {}\n', 'internal_module'),
	exportedDefault("export default module 'm' {}\n", 'module'),
	exportedDefault('export default import A = B;\n', 'import_alias'),
	exportedDefault('export default declare const y: number;\n', 'ambient_declaration')
] as const;
const typeAfterMemberName = ($: Readonly<Record<string, SymbolRule<string>>>) => ({ 'type:': optional($._member_type_annotation) });

const singleStatement = ($: Readonly<Record<string, SymbolRule<string>>>, name: string, ...refused: ReturnType<typeof match>[]) =>
	edit(copy('statement', { name }), { 4: $._single_statement_declaration, '.': narrow.except(...moduleItems(), ...refused) });
const LET_LINE_BREAK_WITNESSES = [{ text: 'let\nx = 1;\n', form: ['let', { symbol: 'variable_declarator' }], kind: 'lexical_declaration', read: 'expression_statement' }] as const;
const PATTERN_LINE_BREAK_WITNESSES = [{ text: 'type F = ({a\n}: Foo) => T;\n', form: ['{', { symbol: 'shorthand_property_identifier_pattern' }, '\n', '}'], kind: 'object_pattern' }] as const;
const FOR_INITIALIZER_SEMICOLON = 'ECMAScript ForStatement: the two semicolons of a for header are never inserted automatically, so a declaration initializer is followed by the loop\'s own `;`';
const FOR_INITIALIZER_WITNESSES = [
	{ text: 'for (let i = 0\ni < 3;) {}\n', form: ['for', '(', { symbol: 'lexical_declaration' }, { symbol: '_expressions' }, ';', ')', { symbol: 'statement' }], kind: 'for_statement', production: FOR_INITIALIZER_SEMICOLON },
	{ text: 'for (var i = 0\ni < 3;) {}\n', form: ['for', '(', { symbol: 'variable_declaration' }, { symbol: '_expressions' }, ';', ')', { symbol: 'statement' }], kind: 'for_statement', production: FOR_INITIALIZER_SEMICOLON }
] as const;
const FOR_IN_BINDING = 'ECMAScript ForInOfStatement: `for ( var` ForBinding `in` Expression `)` binds without an initializer; the initialized head is Annex B legacy syntax, which TypeScript rejects (tsc TS1189)';
const FOR_OF_BINDING = 'ECMAScript ForInOfStatement: `for ( var` ForBinding `of` AssignmentExpression `)` binds without an initializer (tsc TS1190)';
const FOR_BINDING_INITIALIZER_WITNESSES = [
	{ text: '{ for (var x = 1 in y) {} }\n', form: ['for', '(', 'var', { symbol: 'identifier' }, '=', { symbol: 'expression' }, 'in', { symbol: '_expressions' }, ')', { symbol: 'statement' }], kind: 'for_in_statement', production: FOR_IN_BINDING },
	{ text: '{ for (var x = 1 of y) f(); }\n', form: ['for', '(', 'var', { symbol: 'identifier' }, '=', { symbol: 'expression' }, 'of', { symbol: '_expressions' }, ')', { symbol: 'statement' }], kind: 'for_in_statement', production: FOR_OF_BINDING }
] as const;
const NAMESPACE_EXPRESSION = 'TypeScript NamespaceDeclaration: `namespace` IdentifierPath `{` NamespaceBody `}` is a declaration, never an expression; in an expression `namespace` is an identifier (tsc TS1005)';
const NAMESPACE_EXPRESSION_WITNESSES = [
	{ text: 'x = namespace Foo {};\n', form: [{ symbol: 'internal_module' }], kind: 'expression', production: NAMESPACE_EXPRESSION }
] as const;
const TYPE_QUERY_CALL = 'TypeScript TypeQuery: `typeof` takes an entity name or an import call, never another call (tsc TS1005)';
const TYPE_QUERY_CALL_WITNESSES = [
	{ text: 'export type A = typeof f();\n', form: ['typeof', { symbol: 'identifier' }, { symbol: 'arguments' }], kind: 'type_query', production: TYPE_QUERY_CALL },
	{ text: 'export type A = typeof a.b();\n', form: ['typeof', { symbol: '_type_query_member_expression' }, { symbol: 'arguments' }], kind: 'type_query', production: TYPE_QUERY_CALL },
	{ text: 'export type A = typeof f().g;\n', form: ['typeof', { symbol: 'identifier' }, { symbol: 'arguments' }, '.', { symbol: 'identifier' }], kind: 'type_query', production: TYPE_QUERY_CALL },
	{ text: 'export type A = typeof f()["a"];\n', form: ['typeof', { symbol: 'identifier' }, { symbol: 'arguments' }], kind: 'type_query', production: TYPE_QUERY_CALL },
	{ text: 'export let y: typeof f()\nexport let z = 1;\n', form: ['typeof', { symbol: 'identifier' }, { symbol: 'arguments' }], kind: 'type_query', production: TYPE_QUERY_CALL }
] as const;

const FLOW_TYPEOF_MODIFIER = "TypeScript ImportDeclaration, ImportSpecifier and ExportSpecifier: the only modifier before an import clause or a specifier is `type`; `typeof` there is Flow's (tsc TS1005, TS1003)";
const FLOW_TYPEOF_IMPORT_WITNESSES = [
	{ text: "import typeof X from 'y';\n", form: ['import', 'typeof', { symbol: 'import_clause' }, { symbol: '_from_clause' }, { symbol: '_semicolon' }], kind: 'import_statement', production: FLOW_TYPEOF_MODIFIER }
] as const;
const IMPORT_EQUALS = 'TypeScript ImportEqualsDeclaration: `import x = require("m")` is the declaration `import x = A.B` is, with an ExternalModuleReference for the EntityName; it may be exported and may be type-only, and no ImportAttributes follow it (tsc TS1005)';
const IMPORT_REQUIRE_ATTRIBUTES_WITNESSES = [
	{ text: 'import x = require("m") with { type: "json" };\n', form: ['import', { symbol: 'import_require_clause' }, { symbol: 'import_attribute' }, { symbol: '_semicolon' }], kind: 'import_statement', production: IMPORT_EQUALS }
] as const;
const EXPORTED_IMPORT_REQUIRE_WITNESSES = [
	{ text: 'export import x = require("m");\n', form: ['import', { symbol: 'identifier' }, '=', 'require', '(', { symbol: 'string' }, ')', { symbol: '_semicolon' }], kind: 'import_alias', production: IMPORT_EQUALS },
	{ text: 'export import type x = require("m");\n', form: ['import', 'type', { symbol: 'identifier' }, '=', 'require', '(', { symbol: 'string' }, ')', { symbol: '_semicolon' }], kind: 'import_alias', production: IMPORT_EQUALS }
] as const;
const REEXPORT_ATTRIBUTES_WITNESSES = [
	{ text: 'export { a } from "m" with { type: "json" };\n', form: ['export', { symbol: 'export_clause' }, { symbol: '_from_clause' }, { symbol: 'import_attribute' }, { symbol: '_semicolon' }], kind: 'export_statement' },
	{ text: 'export * as ns from "m" with { type: "json" };\n', form: ['export', { symbol: 'namespace_export' }, { symbol: '_from_clause' }, { symbol: 'import_attribute' }, { symbol: '_semicolon' }], kind: 'export_statement' },
	{ text: 'export * from "m" with { type: "json" };\n', form: ['export', '*', { symbol: '_from_clause' }, { symbol: 'import_attribute' }, { symbol: '_semicolon' }], kind: 'export_statement' }
] as const;
const FLOW_TYPEOF_IMPORT_SPECIFIER_WITNESSES = [
	{ text: "import { typeof X } from 'y';\n", form: ['typeof', { symbol: '_import_identifier' }], kind: 'import_specifier', production: FLOW_TYPEOF_MODIFIER }
] as const;
const FLOW_TYPEOF_EXPORT_SPECIFIER_WITNESSES = [
	{ text: 'export { typeof X };\n', form: ['typeof', { symbol: '_module_export_name' }], kind: 'export_specifier', production: FLOW_TYPEOF_MODIFIER }
] as const;
const DECLARED_NAME = 'A specifier declares its `name`, in the file or among the exports (tsc ImportSpecifier.name, ExportSpecifier.name); what stands before `as` names the other side, where upstream calls it the name and the declared one an alias.';
const RENAMED_EXPORT_WITNESSES = [{ text: 'export { a as b };\n', form: [{ symbol: 'identifier' }, 'as', { symbol: 'identifier' }], kind: 'export_specifier', meaning: DECLARED_NAME }] as const;
const RENAMED_IMPORT_WITNESSES = [{ text: 'import { a as b } from "m";\n', form: [{ symbol: 'identifier' }, 'as', { symbol: 'identifier' }], kind: 'import_specifier', meaning: DECLARED_NAME }] as const;
const IMPORT_ATTRIBUTE = 'TypeScript ImportAttributes (parseImportAttribute): each element is an ImportAttribute, a name, `:` and a string; tsc refuses a shorthand, a spread, a method, a computed or numeric name and another value ("\':\' expected", TS1005; "Identifier or string literal expected", TS1478; "Import attribute values must be string literal expressions", TS2858), as ECMAScript does';
const IMPORT_ATTRIBUTE_WITNESSES = [
	{ text: 'import j from "a" with { type };\n', form: ['with', { symbol: 'object' }], kind: 'import_attribute', production: IMPORT_ATTRIBUTE },
	{ text: 'import j from "a" with { ...x };\n', form: ['with', { symbol: 'object' }], kind: 'import_attribute', production: IMPORT_ATTRIBUTE },
	{ text: 'import j from "a" with { m() {} };\n', form: ['with', { symbol: 'object' }], kind: 'import_attribute', production: IMPORT_ATTRIBUTE },
	{ text: 'import j from "a" with { [k]: "json" };\n', form: ['with', { symbol: 'object' }], kind: 'import_attribute', production: IMPORT_ATTRIBUTE },
	{ text: 'import j from "a" with { 1: "json" };\n', form: ['with', { symbol: 'object' }], kind: 'import_attribute', production: IMPORT_ATTRIBUTE },
	{ text: 'import j from "a" with { type: 1 };\n', form: ['with', { symbol: 'object' }], kind: 'import_attribute', production: IMPORT_ATTRIBUTE },
	{ text: 'import j from "a" with { type: `json` };\n', form: ['with', { symbol: 'object' }], kind: 'import_attribute', production: IMPORT_ATTRIBUTE }
] as const;
const FLOW_EXISTENTIAL_TYPE = "TypeScript Type: no type is `*`; Flow's existential type `*` reads in tsc as a JSDoc type, which only documentation comments take (tsc TS8020)";
const FLOW_MAYBE_TYPE = "TypeScript Type: no type begins with `?`; Flow's maybe type `?T` is refused (tsc TS17020)";
const FLOW_TYPE_WITNESSES = [
	{ text: 'let x: Array<*>;\n', form: [{ symbol: 'existential_type' }], kind: 'primary_type', production: FLOW_EXISTENTIAL_TYPE },
	{ text: 'let x: ?number;\n', form: [{ symbol: 'flow_maybe_type' }], kind: 'primary_type', production: FLOW_MAYBE_TYPE }
] as const;
const TYPE_MEMBER = 'TypeScript TypeMember: the body of an interface or an object type holds property, call, construct, index and method signatures, and no statement (tsc TS1131, TS1128, TS1005)';
const EXPORT_MEMBER_WITNESSES = [
	{ text: 'type T = { export const x = 1 };\n', form: ['{', { symbol: 'export_statement' }, '}'], kind: 'object_type', production: TYPE_MEMBER },
	{ text: 'type T = { export * from "m"; };\n', form: ['{', { symbol: 'export_statement' }, '}'], kind: 'object_type', production: TYPE_MEMBER },
	{ text: 'type T = { export default 1; };\n', form: ['{', { symbol: 'export_statement' }, '}'], kind: 'object_type', production: TYPE_MEMBER }
] as const;
const MEMBER_LINE_BREAK_WITNESSES = [
	{ text: 'type T = {\n  <A>(x: A): A\n  <B>(y: B): B\n};\n', form: ['{', { symbol: 'call_signature' }, '\n', { symbol: 'call_signature' }, '}'], kind: 'object_type' },
	{ text: 'type T = {\n  x: A\n  <B>(y: B): B\n};\n', form: ['{', { symbol: 'property_signature' }, '\n', { symbol: 'call_signature' }, '}'], kind: 'object_type' }
] as const;
const SIGNATURE_LINE_BREAK_WITNESSES = [
	{ text: 'type T = {\n  m\n  (x: A): B\n};\n', form: [{ symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'type_annotation' }], kind: 'method_signature', read: 'property_signature' },
	{ text: 'type T = {\n  new\n  (x: A): B\n};\n', form: ['new', { symbol: 'formal_parameters' }, { symbol: 'type_annotation' }], kind: 'construct_signature', read: 'property_signature' }
] as const;
const METHOD_LINE_BREAK_WITNESSES = [
	{ text: 'class C {\n  m\n  (x) {}\n}\n', form: [{ symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'statement_block' }], kind: 'method_definition' }
] as const;
const FLOW_EXACT_OBJECT_TYPE = "TypeScript ObjectType: an object type and an interface body stand between `{` and `}`; `{| … |}` is Flow's exact object type (tsc TS1131)";
const FLOW_EXACT_OBJECT_TYPE_WITNESSES = [
	{ text: 'type A = {| a: 1 |};\n', form: ['{|', { symbol: 'property_signature' }, '|}'], kind: 'object_type', production: FLOW_EXACT_OBJECT_TYPE },
	{ text: 'let x: {| a: 1 |};\n', form: ['{|', { symbol: 'property_signature' }, '|}'], kind: 'object_type', production: FLOW_EXACT_OBJECT_TYPE }
] as const;
const VARIANCE_WITNESSES = [
	{ text: 'interface I<in T> {}\n', form: ['in', { symbol: '_type_identifier' }], kind: 'type_parameter' },
	{ text: 'class C<out T> {}\n', form: ['out', { symbol: '_type_identifier' }], kind: 'type_parameter' },
	{ text: 'type A<in out T> = { f: (x: T) => T };\n', form: ['in', 'out', { symbol: '_type_identifier' }], kind: 'type_parameter' },
	{ text: 'class C<const in T extends A, out U = B> {}\n', form: ['const', 'in', { symbol: '_type_identifier' }, { symbol: 'constraint' }], kind: 'type_parameter' }
] as const;
const MAPPED_KEY_AS_MEMBER = 'TypeScript MappedType: `[K in T]` opens a mapped type only first in a type literal\'s braces; after another member, or in an interface body, `[` opens a computed property name, and `K in keyof T` is no expression (tsc TS1005)';
const INDEX_SIGNATURE_SIGN = 'TypeScript IndexSignature: an index signature takes the `readonly` modifier alone, never a `+` or `-` sign before it (tsc TS1131)';
const INDEX_SIGNATURE_OPTIONALITY = 'TypeScript IndexSignature: an index signature\'s annotation is `:` Type; `?:`, `+?:` and `-?:` belong to a mapped type (tsc TS1005)';
const INDEX_SIGNATURE_WITNESSES = [
	{ text: 'type M = { a: string; [K in keyof T]: T[K] };\n', form: ['[', { symbol: 'mapped_type_clause' }, ']', { symbol: 'type_annotation' }], kind: 'index_signature', production: MAPPED_KEY_AS_MEMBER },
	{ text: 'interface I { [K in keyof T]: T[K] }\n', form: ['[', { symbol: 'mapped_type_clause' }, ']', { symbol: 'type_annotation' }], kind: 'index_signature', production: MAPPED_KEY_AS_MEMBER },
	{ text: 'interface I { -readonly [k: string]: number }\n', form: ['-', 'readonly', '[', { symbol: 'identifier' }, ':', { symbol: 'type' }, ']', { symbol: 'type_annotation' }], kind: 'index_signature', production: INDEX_SIGNATURE_SIGN },
	{ text: 'interface I { +readonly [k: string]: number }\n', form: ['+', 'readonly', '[', { symbol: 'identifier' }, ':', { symbol: 'type' }, ']', { symbol: 'type_annotation' }], kind: 'index_signature', production: INDEX_SIGNATURE_SIGN },
	{ text: 'interface I { [k: string]?: number }\n', form: ['[', { symbol: 'identifier' }, ':', { symbol: 'type' }, ']', { symbol: 'opting_type_annotation' }], kind: 'index_signature', production: INDEX_SIGNATURE_OPTIONALITY },
	{ text: 'interface I { [k: string]-?: number }\n', form: ['[', { symbol: 'identifier' }, ':', { symbol: 'type' }, ']', { symbol: 'omitting_type_annotation' }], kind: 'index_signature', production: INDEX_SIGNATURE_OPTIONALITY },
	{ text: 'interface I { [k: string]+?: number }\n', form: ['[', { symbol: 'identifier' }, ':', { symbol: 'type' }, ']', { symbol: 'adding_type_annotation' }], kind: 'index_signature', production: INDEX_SIGNATURE_OPTIONALITY }
] as const;
const MAPPED_SEPARATOR = 'TypeScript MappedType: a semicolon, or a line break before it, ends the mapped member; a comma there is refused (tsc TS1005)';
const MAPPED_SEPARATOR_WITNESSES = [
	{ text: 'type M = { [K in keyof T]: T[K], }\n', form: ['[', { symbol: 'mapped_type_clause' }, ']', { symbol: 'type_annotation' }], kind: 'index_signature', production: MAPPED_SEPARATOR },
	{ text: 'type M = { [K in keyof T]: T[K], a: string };\n', form: ['[', { symbol: 'mapped_type_clause' }, ']', { symbol: 'type_annotation' }], kind: 'index_signature', production: MAPPED_SEPARATOR }
] as const;
const MAPPED_OBJECT_WITNESSES = [
	{
		text: 'type M = { [K in keyof T]: T[K] };\n',
		form: [{ symbol: 'object_type' }],
		kind: 'primary_type',
		meaning: 'A mapped type: braces whose first member is `[K in T]` map each key of T to a member (tsc MappedTypeNode), where upstream reads a type literal holding an index signature.'
	}
] as const;
const MAPPED_TEMPLATE_WITNESSES = [
	{ text: 'type M = { [K in keyof T] };\n', form: ['{', '[', { symbol: 'mapped_type_type_parameter' }, ']', '}'], kind: 'primary_type' },
	{ text: 'type M = { [K in keyof T]? };\n', form: ['{', '[', { symbol: 'mapped_type_type_parameter' }, ']', { symbol: 'mapped_type_question_token' }, '}'], kind: 'primary_type' }
] as const;
const LEGACY_OCTAL_WITNESSES = [
	{
		text: 'let x = 0377;\n',
		form: ['0377'],
		kind: 'number',
		meaning: 'Octal 255: ECMAScript Annex B reads a leading zero followed by octal digits as a legacy octal literal, where upstream lexes it as decimal 377.'
	}
] as const;

const IMPORT_TYPE = 'TypeScript ImportType (parseImportType): `import` `(` a string literal, then optional ImportAttributes, `)`, an optional `.` EntityName and optional TypeArguments; no other argument, call or optional chain (tsc TS1005, TS1141)';
const IMPORT_TYPE_REFUSED = [
	{ text: 'export let a: import.x;\n', form: [':', { symbol: 'import' }, '.', { symbol: 'identifier' }], kind: 'type_annotation', production: IMPORT_TYPE },
	{ text: 'export let a: import(m);\n', form: [':', { symbol: 'import' }, { symbol: 'arguments' }], kind: 'type_annotation', production: IMPORT_TYPE },
	{ text: 'export let a: import("m").f("n").x;\n', form: [':', { symbol: 'import' }, { symbol: 'arguments' }, '.', { symbol: 'identifier' }, { symbol: 'arguments' }, '.', { symbol: 'identifier' }], kind: 'type_annotation', production: IMPORT_TYPE }
] as const;
const IMPORT_TYPE_ACCEPTED = [
	{ text: 'let a: import("m").X<string>;\n', form: [{ symbol: 'import' }, { symbol: 'arguments' }, '.', { symbol: 'identifier' }, { symbol: 'type_arguments' }], kind: 'primary_type' },
	{ text: 'let a: import("m").default;\n', form: [{ symbol: 'import' }, { symbol: 'arguments' }, '.', 'default'], kind: 'primary_type' },
	{ text: 'let a: import("m").x[];\n', form: [{ symbol: 'import' }, { symbol: 'arguments' }, '.', { symbol: 'identifier' }, '[', ']'], kind: 'array_type' }
] as const;
const TYPE_QUERY_IMPORT_MEMBER_WITNESSES = [
	{ text: 'export let a: typeof import("m")?.x;\n', form: ['typeof', { symbol: '_type_query_call_expression' }, '?.', { symbol: 'identifier' }], kind: 'type_query', production: IMPORT_TYPE }
] as const;
const TYPE_QUERY_IMPORT_SUBSCRIPT_WITNESSES = [
	{ text: 'export let a: typeof import("m")?.["x"];\n', form: ['typeof', { symbol: '_type_query_call_expression' }, '?.', '[', { symbol: 'string' }, ']'], kind: 'type_query', production: IMPORT_TYPE }
] as const;
const TYPE_QUERY_IMPORT_INSTANTIATION_WITNESSES = [
	{ text: 'export let a: typeof import<string>;\n', form: ['typeof', { symbol: 'import' }, { symbol: 'type_arguments' }], kind: 'type_query', production: IMPORT_TYPE }
] as const;
const DOTTED_NAME_WITNESSES = [{ text: 'namespace a.default {}\n', form: [{ symbol: 'identifier' }, '.', 'default'], kind: 'nested_identifier' }] as const;
const DOTTED_TYPE_NAME_WITNESSES = [{ text: 'let a: A.default;\n', form: [{ symbol: 'identifier' }, '.', 'default'], kind: 'nested_type_identifier' }] as const;
const TYPE_QUERY_MEMBER_NAME_WITNESSES = [{ text: 'let a: typeof b.default;\n', form: ['typeof', { symbol: 'identifier' }, '.', 'default'], kind: 'type_query' }] as const;
const DECORATOR_NAME_WITNESSES = [
	{ text: '@a.b class C {}\n', form: ['@', { symbol: 'nested_identifier' }], kind: 'nested_identifier', read: 'member_expression' }
] as const;
const DECORATOR_CALL_NAME_WITNESSES = [
	{ text: '@a.b(x) class C {}\n', form: [{ symbol: 'nested_identifier' }, { symbol: 'arguments' }], kind: 'nested_identifier', read: 'member_expression' }
] as const;
const DECORATOR_PARENTHESIZED_WITNESSES = [
	{ text: '@(a[0]) class C {}\n', form: ['@', { symbol: 'parenthesized_expression' }], kind: 'decorator' },
	{ text: '@(a ?? b) class C {}\n', form: ['@', { symbol: 'parenthesized_expression' }], kind: 'decorator' },
	{ text: 'class C extends B {\n  @(super.decorate) m() {}\n}\n', form: ['@', { symbol: 'parenthesized_expression' }], kind: 'decorator' }
] as const;
const FLOW_CAST_WITNESSES = [
	{
		text: '(x: any);\n',
		form: ['(', { symbol: 'expression' }, { symbol: 'type_annotation' }, ')'],
		kind: 'parenthesized_expression',
		production: "TypeScript ParenthesizedExpression: `(x: T)` is Flow's cast, which TypeScript writes `x as T` (tsc TS1005)"
	}
] as const;
const KEYOF_OPERAND_WITNESSES = [
	{ text: 'type A = keyof readonly B[];\n', form: ['keyof', { symbol: 'readonly_type' }], kind: 'index_type_query' },
	{ text: 'type A<T> = T extends keyof infer U ? U : never;\n', form: ['keyof', { symbol: 'infer_type' }], kind: 'index_type_query' }
] as const;
const TYPE_OPERANDS =
	'TypeScript Type: an intersection member and a `keyof` or `readonly` operand is a type operator or higher (parseTypeOperatorOrHigher), and a union member an intersection or higher (parseIntersectionTypeOrHigher), so a union or an intersection inside one takes parentheses; a leading `|` or `&` there is refused (tsc TS1110)';
const TYPE_OPERAND_WITNESSES = [
	{ text: 'type A = B & | C;\n', form: [{ symbol: 'union_type' }], kind: 'primary_type', production: TYPE_OPERANDS },
	{ text: 'type A = B & & C;\n', form: [{ symbol: 'intersection_type' }], kind: 'primary_type', production: TYPE_OPERANDS }
] as const;
const READONLY_OPERAND_WITNESSES = [
	{ text: 'type A = readonly | B;\n', form: ['readonly', { symbol: 'union_type' }], kind: 'readonly_type', production: TYPE_OPERANDS },
	{ text: 'type A = readonly () => B;\n', form: ['readonly', { symbol: 'function_type' }], kind: 'readonly_type', production: TYPE_OPERANDS }
] as const;
const TEMPLATE_TYPE_WITNESSES = [
	{ text: 'type A = `${readonly B[]}`;\n', form: ['${', { symbol: 'readonly_type' }, '}'], kind: 'template_type' },
	{ text: 'type A = `${() => B}`;\n', form: ['${', { symbol: 'function_type' }, '}'], kind: 'template_type' }
] as const;
const UNION_TYPES_GAP = [
	{
		text: 'type A = B | C | D;\n',
		form: [{ symbol: 'type' }, '|', { symbol: 'type' }],
		kind: 'union_type',
		meaning:
			'tsc holds a union as one list of its member types (UnionType.types); a leading `|` changes nothing before two or more (`| B | C` is `B | C`), and before one it makes a union of that one (`| B`); tree-sitter nests binary union_types to the left and reads a leading `|` as a union_type of its own'
	}
] as const;
const INTERSECTION_TYPES_GAP = [
	{
		text: 'type A = B & C & D;\n',
		form: [{ symbol: 'type' }, '&', { symbol: 'type' }],
		kind: 'intersection_type',
		meaning:
			'tsc holds an intersection as one list of its member types (IntersectionType.types); a leading `&` changes nothing before two or more (`& B & C` is `B & C`), and before one it makes an intersection of that one (`& B`); tree-sitter nests binary intersection_types to the left and reads a leading `&` as an intersection_type of its own'
	}
] as const;

type TypeListLevel = 'union' | 'intersection';

function typeList(member: SymbolRule<string>, operator: string, level: TypeListLevel) {
	const type = field('type', member);
	const next = prec.left(level, seq(operator, type));
	return choice(prec.right(level, seq(type, repeat1(next))), prec.right(level, seq(operator, type, repeat(next))));
}

const typeQueryObject = ($: Readonly<Record<string, SymbolRule<string>>>) =>
	choice(
		$.identifier,
		$.this,
		alias($._type_query_subscript_expression, $.type_query_subscript_expression),
		alias($._type_query_member_expression, $.type_query_member_expression)
	);

const operand = { symbol: 'expression' } as const;
const typeArguments = { symbol: 'type_arguments' } as const;

const ASSERTION_MISREADS = {
	as: [
		{ text: 'x = a ?? b as T;\n', form: [operand, 'as', { symbol: 'type' }], kind: 'as_expression', nodeText: 'b as T' },
		{ text: 'async () => { x = await a as T; };\n', form: [operand, 'as', { symbol: 'type' }], kind: 'await_expression', nodeText: 'await a' }
	],
	satisfies: [{ text: 'x = a ?? b satisfies T;\n', form: [operand, 'satisfies', { symbol: 'type' }], kind: 'satisfies_expression', nodeText: 'b satisfies T' }]
} as const;

const NON_NULL_MISREAD = [{ text: 'x = a - b!;\n', form: [operand, '!'], kind: 'non_null_expression', nodeText: 'b!' }] as const;
const GENERIC_CALL_MISREAD = [{ text: 'x = !f<T>();\n', form: [operand, typeArguments, { symbol: 'arguments' }], kind: 'unary_expression', nodeText: '!f<T>()' }] as const;
const extended = { symbol: '_extends_clause_single' } as const;
const EXTENDS_WITNESSES = [
	{ text: 'class C extends A, B {}\n', form: ['extends', extended, ',', extended], kind: 'extends_clause', production: 'TypeScript ClassHeritage: `extends` takes one class (tsc: TS1174, classes can only extend a single class)' },
	{ text: 'class C extends A + B {}\n', form: ['extends', extended], kind: 'extends_clause', production: 'TypeScript ExpressionWithTypeArguments: what a class extends is a LeftHandSideExpression (tsc: TS1005, \',\' expected)' }
] as const;

const INSTANTIATION_MISREAD = [{ text: 'x = !f<T>;\n', form: [operand, typeArguments], kind: 'instantiation_expression', nodeText: 'f<T>' }] as const;
const ARROW_LINE_BREAK = 'ECMAScript ArrowFunction: ArrowParameters [no LineTerminator here] `=>` ConciseBody (tsc TS1200)';
const ARROW_LINE_BREAK_WITNESSES = [
	{ text: 'x = (a)\n=> a;\n', form: [{ symbol: 'formal_parameters' }, '=>', { symbol: 'expression' }], kind: 'arrow_function', production: ARROW_LINE_BREAK, counterpart: 'x = (a) =>\n a;\n' },
	{ text: 'x = a\n=> a;\n', form: [{ symbol: 'identifier' }, '=>', { symbol: 'expression' }], kind: 'arrow_function', production: ARROW_LINE_BREAK, counterpart: 'x = a =>\n a;\n' }
] as const;
const THROW_LINE_BREAK_WITNESSES = [
	{ text: 'throw\nx;\n', form: ['throw', { symbol: '_expressions' }, ';'], kind: 'throw_statement', production: 'ECMAScript ThrowStatement: `throw` [no LineTerminator here] Expression (tsc TS1142)', counterpart: 'throw x\n;\n' }
] as const;
const RETURN_LINE_BREAK_WITNESSES = [
	{ text: 'function f() {\n  return\n  +x;\n}\n', form: ['return'], kind: 'return_statement', nodeText: 'return' }
] as const;
const NAME_ON_THE_LINE = 'TypeScript isDeclaration: the name of a type alias, an interface, a namespace or a module stands on the line of the word before it (tsc TS1109, TS1128, TS1005)';
const DECLARED_NAME_LINE_BREAK_WITNESSES = [
	{ text: 'export type\nT = U;\n', form: ['type', { symbol: '_type_identifier' }, '=', { symbol: 'type' }, ';'], kind: 'type_alias_declaration', production: NAME_ON_THE_LINE, counterpart: 'export type T\n= U;\n' },
	{ text: 'export interface\nI {}\n', form: ['interface', { symbol: '_type_identifier' }, { symbol: 'object_type' }], kind: 'interface_declaration', production: NAME_ON_THE_LINE, counterpart: 'export interface I\n{}\n' },
	{ text: 'export namespace\nN {}\n', form: ['namespace', { symbol: '_module' }], kind: 'internal_module', production: NAME_ON_THE_LINE, counterpart: 'export namespace N\n{}\n' }
] as const;
const MODIFIER_ON_THE_LINE = 'TypeScript nextTokenIsOnSameLineAndCanFollowModifier: a modifier stands on the line of what it modifies (tsc TS1005, TS1109)';
const ASSERTS_LINE_BREAK_WITNESSES = [
	{ text: 'function f(x): asserts\nx {}\n', form: ['asserts', { symbol: 'identifier' }], kind: 'asserts', production: 'TypeScript nextTokenIsIdentifierOrThisKeywordOnSameLine: `asserts` stands on the line of the name it asserts (tsc TS1005)', counterpart: 'function f(x): asserts x\n{}\n' }
] as const;
const PARAMETER_MODIFIER_LINE_BREAK_WITNESSES = [
	{ text: 'class C { constructor(private\na) {} }\n', form: [{ symbol: '_parameter_name' }], kind: 'required_parameter', production: MODIFIER_ON_THE_LINE, counterpart: 'class C { constructor(private a\n) {} }\n' }
] as const;
const ABSTRACT_CLASS_LINE_BREAK_WITNESSES = [
	{ text: '@d\nabstract\nclass C {}\n', form: [{ symbol: 'decorator' }, 'abstract', 'class', { symbol: '_type_identifier' }, { symbol: 'class_body' }], kind: 'abstract_class_declaration', production: MODIFIER_ON_THE_LINE, counterpart: '@d\nabstract class C\n{}\n' }
] as const;
const ASYNC_SIGNATURE_LINE_BREAK_WITNESSES = [
	{ text: 'export async\nfunction f(): T;\n', form: ['async', 'function', { symbol: 'identifier' }, { symbol: '_call_signature' }, ';'], kind: 'function_signature', production: 'ECMAScript AsyncFunctionDeclaration: `async` [no LineTerminator here] `function` (tsc TS1128)', counterpart: 'export async function\nf(): T;\n' }
] as const;
const TYPE_SUFFIX_ON_LINE = 'TypeScript parsePostfixTypeOrHigher, parseTypeReference and parseType: no line break before the `[`, `<` or `extends` that goes on with a type (tsc TS1005, TS1109)';
const TYPE_SUFFIX_LINE_BREAK_WITNESSES = [
	{ text: 'function f(a: T\n[]) {}\n', form: [{ symbol: 'primary_type' }, '[', ']'], kind: 'array_type', production: TYPE_SUFFIX_ON_LINE, counterpart: 'function f(a: T[\n]) {}\n' },
	{ text: 'function f(a: T\n[0]) {}\n', form: [{ symbol: 'primary_type' }, '[', { symbol: 'type' }, ']'], kind: 'lookup_type', production: TYPE_SUFFIX_ON_LINE, counterpart: 'function f(a: T[\n0]) {}\n' },
	{ text: 'function f(a: T\n<U>) {}\n', form: [{ symbol: '_type_identifier' }, { symbol: 'type_arguments' }], kind: 'generic_type', production: TYPE_SUFFIX_ON_LINE, counterpart: 'function f(a: T<\nU>) {}\n' }
] as const;
const CONDITIONAL_TYPE_LINE_BREAK_WITNESSES = [
	{ text: 'function f(a: B\nextends C ? D : E) {}\n', form: [{ symbol: 'type' }, 'extends', { symbol: 'type' }, '?', { symbol: 'type' }, ':', { symbol: 'type' }], kind: 'conditional_type', production: TYPE_SUFFIX_ON_LINE, counterpart: 'function f(a: B extends\nC ? D : E) {}\n' }
] as const;
const RESERVED_NAMES = 'ECMAScript IdentifierReference, BindingIdentifier and LabelIdentifier: no ReservedWord, which `export` and `new` are (tsc TS1359, TS1109)';
const reservedName = (kind: string, text: string, ...form: readonly WitnessFormItem[]) => ({ text, form, kind, production: RESERVED_NAMES });
const TYPE_ARGUMENTS_COMPARED = 'TypeScript canFollowTypeArgumentsInExpression: no type arguments of an expression end before `<`, `>`, `+` or `-`, and `>=`, `>>` and `>>>` start with `>` (tsc TS1109, TS1005)';
const INSTANTIATION_COMPARED = [
	{ text: 'x = a<T> > b;\n', form: [operand, typeArguments], kind: 'instantiation_expression', production: TYPE_ARGUMENTS_COMPARED, counterpart: 'x = a<T>> b;\n' },
	{ text: 'x = a<T> >> b;\n', form: [operand, typeArguments], kind: 'instantiation_expression', production: TYPE_ARGUMENTS_COMPARED, counterpart: 'x = a<T>>> b;\n' }
] as const;
const NEW_BEFORE_COMPARISON_MISREAD = [
	{ text: 'x = new A < T >> b;\n', form: ['new', { symbol: 'primary_expression' }], kind: 'new_expression', nodeText: 'new A' },
	{ text: 'x = new A < T > +b;\n', form: ['new', { symbol: 'primary_expression' }], kind: 'new_expression', nodeText: 'new A' }
] as const;
const NEW_INSTANTIATION_COMPARED = [
	{ text: 'x = new A<T> > b;\n', form: ['new', { symbol: 'primary_expression' }, typeArguments], kind: 'new_expression', production: TYPE_ARGUMENTS_COMPARED, counterpart: 'x = new A<T>> b;\n' }
] as const;
const QUALIFIED_ASSERTION_MISREAD = [{ text: 'x = a as T.A.B;\n', form: [operand, '.', { symbol: 'property_identifier' }], kind: 'as_expression', nodeText: 'a as T.A.B' }] as const;
const INDEXED_ASSERTION_MISREAD = [{ text: 'x = a as const[0];\n', form: [operand, '[', operand, ']'], kind: 'as_expression', nodeText: 'a as const[0]' }] as const;
const ARROW_CONSTRUCTED = [
	{ text: 'x = new () => a;\n', form: ['new', { symbol: 'arrow_function' }], kind: 'new_expression', production: 'ECMAScript NewExpression: `new` NewExpression, and an arrow function is an AssignmentExpression' }
] as const;
const NEW_OF_NEW_MISREAD = [{ text: 'x = new new A()()();\n', form: ['new', { symbol: 'primary_expression' }], kind: 'new_expression', nodeText: 'new new A()()' }] as const;
const NEW_COMPARED = [{ text: 'x = new A < c && d;\n', form: [{ symbol: 'new_expression' }, '<', operand], kind: 'binary_expression' }] as const;
const AWAIT_CALL_MISREAD = [{ text: 'await (f)(x);\n', form: ['await', operand], kind: 'await_expression', nodeText: 'await (f)(x)' }] as const;
const ASSERTED_UPDATE_MISREAD = [{ text: 'x = <T>a++;\n', form: ['<', { symbol: 'type' }, '>', operand], kind: 'type_assertion', nodeText: '<T>a++' }] as const;
const LABEL_MISREAD = [{ text: 'x = () => { k: 1 };\n', form: [{ symbol: 'identifier' }, ':', { symbol: 'statement' }], kind: 'labeled_statement', nodeText: 'k: 1' }] as const;

// The end of an arm that no parse completes: it only makes the marker valid at
// its place. Error recovery inserts one missing token and never two, so the
// arm lacks two: the marker and `_refused`, or `_refused` twice where the
// scanner does give the marker.
const refusedAfter = ($: Readonly<Record<string, SymbolRule<string>>>, marker: GrammarRule) => seq(marker, $._refused);
const typeName = ($: Readonly<Record<string, SymbolRule<string>>>) => choice($._type_identifier, $.nested_type_identifier);
const parameterModifierOnLine = ($: Readonly<Record<string, SymbolRule<string>>>) =>
	seq(
		repeat(field('decorator', $.decorator)),
		choice($.accessibility_modifier, seq(optional($.accessibility_modifier), $.override_modifier), seq(optional($.accessibility_modifier), optional($.override_modifier), 'readonly')),
		refusedAfter($, $._name_on_line)
	);
const namedOnAnyLine = ($: Readonly<Record<string, SymbolRule<string>>>, original: any) =>
	choice(original, seq(original.members[0], optional(seq(original.members[1].members[0], original.members[1].members[1], ',')), typeName($), refusedAfter($, $._on_any_line)));

const uncomparedTypeArguments = ($: Readonly<Record<string, SymbolRule<string>>>) =>
	choice($.type_arguments, prec('type_arguments', seq($.type_arguments, choice('<', '>', '>=', '>>', '>>>', '+', '-'), $._refused)));

const isOther = (name: string) => (member: GrammarRule) => !(member.type === 'SYMBOL' && member.name === name);
const leftHandSide = ($: Readonly<Record<string, SymbolRule<string>>>, ...more: readonly SymbolRule<string>[]) => choice($.primary_expression, $.new_expression, ...more);

const levelName = (entry: PrecedenceEntry | string): string | undefined => (typeof entry === 'string' ? entry : entry.type === 'STRING' ? entry.value : undefined);
const withOrderedAssertions = (level: readonly (PrecedenceEntry | string)[]): (PrecedenceEntry | string)[] =>
	level.flatMap((entry) => (typeof entry !== 'string' && rankedRule(entry) === 'await_expression' ? [] : [levelName(entry) === 'binary' ? 'binary_relation' : entry]));

const rankedRule = (entry: PrecedenceEntry): string | undefined => (entry.type === 'SYMBOL' ? entry.name : undefined);

const IMPORT_CHAIN_RULES: ReadonlySet<string> = new Set([
	'_type_query_member_expression_in_type_annotation',
	'_type_query_call_expression_in_type_annotation',
	'_type_query_call_expression'
]);

const typeLayers = ($: Readonly<Record<string, SymbolRule<string>>>) => [$.type, $._union_type_member, $._intersection_type_member];

const typeLevels = ($: Readonly<Record<string, SymbolRule<string>>>, entry: PrecedenceEntry): (string | PrecedenceEntry)[] => {
	switch (rankedRule(entry)) {
		case 'intersection_type':
			return [$.readonly_type, 'intersection'];
		case 'union_type':
			return ['union'];
		case 'function_type':
			return [entry, $.constructor_type];
		case 'readonly_type':
			return [];
		default:
			return [entry];
	}
};

interface AccessorPositions {
	readonly override: number;
	readonly dropped: readonly number[];
	readonly kind: number;
	readonly optional: number;
	readonly signature: number;
}

function accessorArms($: Readonly<Record<string, SymbolRule<string>>>, original: GrammarRule, at: AccessorPositions) {
	const accessor = (kind: string, signature: AuthoringRule) =>
		edit(original, {
			[`${at.override}/0`]: field('override'),
			...Object.fromEntries(at.dropped.map((i) => [i, blank()])),
			[at.kind]: field('accessor_kind', kind),
			[at.optional]: blank(),
			[at.signature]: signature
		});
	return choice(
		variant('plain', edit(original, { [`${at.override}/0`]: field('override'), [`${at.kind}/0`]: field('accessor_kind', '*'), [`${at.optional}/0`]: field('optional') })),
		variant('getter', accessor('get', $._get_accessor_signature)),
		variant('setter', accessor('set', $._set_accessor_signature))
	);
}

export default grammar(enrich(base), wire({
	resolutions,
	name: 'typescript',
	layout: { newline: 'lists' },
	externals: ($, previous) => previous.concat([role($._after_let, 'sentinel'), $._type_member_automatic_semicolon, role($._after_member_name, 'sentinel'), $._out_modifier, role($._refused, 'sentinel'), role($._no_line_break, 'sentinel'), role($._line_break_before_arrow, 'sentinel'), role($._name_on_line, 'sentinel'), role($._type_suffix_on_line, 'sentinel'), role($._on_any_line, 'sentinel')]),
	options: {
		indent: preference('  '),
		body: { before: preference('indent'), after: preference('dedent') },
		case_body: { start: preference('indent'), end: preference('dedent') },
		gap: { separator: preference('newline') },
		or_type_expression: { 'types:/separator/"|"/before': preference('space'), 'types:/separator/"|"/after': preference('space') },
		and_type_expression: { 'types:/separator/"&"/before': preference('space'), 'types:/separator/"&"/after': preference('space') },
		number_hex: { 'radix_prefix:': preference('0x') },
		number_octal: { 'radix_prefix:': preference('0o') },
		number_binary: { 'radix_prefix:': preference('0b') },
		number_float_point: { 'marker:': preference('e') },
		number_float_leading_point: { 'marker:': preference('e') },
		number_float_scientific: { 'marker:': preference('e') },
		statements: { terminator: preference(';') },
		quotes: { style: preference('double') },
		enum_body_elements: {
			'item:/separator/","/after': preference('newline'),
			'item:/delimiter': preference('Delimiter.Trailing')
		},
		program: {
			'statements:/separator': preference('tight'),
			'statements:/(_)/after': preference('newline'),
			'statements:/(function_declaration)/after': preference('blankline'),
			'statements:/(class_declaration)/after': preference('blankline'),
			'statements:/(abstract_class_declaration)/after': preference('blankline'),
			'statements:/(interface_declaration)/after': preference('blankline'),
			'statements:/(enum_declaration)/after': preference('blankline'),
			'statements:/(exported_declaration)/after': preference('blankline')
		},
		property_signature: { 'optional:/before': preference('tight') },
		method_signature_plain: { 'optional:/before': preference('tight') },
		abstract_method_signature_plain: { 'optional:/before': preference('tight') },
		method_definition_plain: { 'optional:/before': preference('tight') },
		public_field_definition_plain: { ...decoratorsOnLines(), '"?"/before': preference('tight'), '"!"/before': preference('tight') },
		setter_parameters: { 'trailing_comma:': preference('blank') },
		import_type_attributes: {
			'trailing_comma:': preference('blank'),
			'"{"/after': preference('space'),
			'"}"/before': preference('space')
		},
		variable_declarator_definite: { '"!"/before': preference('tight') },
		optional_tuple_parameter: { '"?"/before': preference('tight') },
		optional_type: { '"?"/before': preference('tight') },
		non_null_expression: { '"!"/before': preference('tight') },

		_: {
			...sharedPunctuation,
			'decorator:/separator': preference('tight'),
			'decorator:/(_)/after': preference('newline'),
			'decorator:/end': preference('newline'),
			'"`"/before': preference('tight'),
			'"["/before': preference('tight'),
			'"{"/after': preference('tight'),
			'"}"/before': preference('tight'),
			'"${"/after': preference('tight'),
			'"<"/before': preference('tight'),
			'"<"/after': preference('tight'),
			'">"/before': preference('tight'),
			'"?."/before': preference('tight'),
			'"?."/after': preference('tight'),
			'"..."/after': preference('tight'),
			'":"/before': preference('tight'),
			'":"/after': preference('space'),
			'"="/before': preference('space'),
			'"="/after': preference('space'),
			'"=>"/before': preference('space'),
			'"=>"/after': preference('space'),
			'operator:/before': preference('space'),
			'operator:/after': preference('space')
		},

		literal_type_negative_number: { 'operator:/after': preference('tight') },
		unary_expression: { 'operator:/after': preference('tight') },
		update_expression_postfix: { 'operator:/before': preference('tight') },
		update_expression_prefix: { 'operator:/after': preference('tight') },

		object_type_content: {
			'item:/separator/before': preference('tight'),
			'item:/separator/after': preference('newline'),
			'item:/separator/kind': preference('semi'),
			'item:/delimiter': preference('Delimiter.Trailing')
		},

		statement_block: { before: preference('space'), 'terminator:': preference('blank') },
		module_block: { before: preference('space'), 'terminator:': preference('blank') },
		class_static_block: { 'terminator:': preference('blank') },
		abstract_class_declaration: decoratorsOnLines(),
		class: decoratorsOnLines(),
		class_declaration: { ...decoratorsOnLines(), 'terminator:': preference('blank') },
		exported_declaration_plain: decoratorsOnLines(),
		exported_declaration_default: decoratorsOnLines(),
		export_assignment_default: decoratorsOnLines(),
		public_field_definition_accessor: decoratorsOnLines(),
		public_field_definition_accessor_definite: { ...decoratorsOnLines(), '"!"/before': preference('tight') },
		function_declaration: { 'terminator:': preference('blank') },
		generator_function_declaration: { 'terminator:': preference('blank'), '"*"/before': preference('tight') },
		for_declaration_block_scoped: { 'terminator:': preference('blank') },
		for_declaration_disposable: { 'terminator:': preference('blank') },
		class_body_member_method: { ...decoratorsOnLines(), 'terminator:': preference('blank') },
		constructor_declaration: decoratorsOnLines(),
		class_body_member_method_sig: { 'terminator:': preference('function_signature_automatic_semicolon') },
		constructor_signature: { ...decoratorsOnLines(), 'terminator:': preference('function_signature_automatic_semicolon') },
		constraint: { 'operator:': preference('extends') },
		class_body:{ before: preference('space') },
		switch_body: { before: preference('space') },
		named_imports: { before: preference('space'), after: preference('space') },
		import_specifiers: { 'item:/start': preference('space'), 'item:/end': preference('space') },
		export_clause: { before: preference('space'), after: preference('space') },
		export_specifiers: { 'item:/start': preference('space'), 'item:/end': preference('space') },
		reexport_clause: { before: preference('space'), after: preference('space') },
		reexport_specifiers: { 'item:/start': preference('space'), 'item:/end': preference('space') },
		import_attribute: { 'operator:': preference('with') },
		import_attribute_elements: { 'item:/start': preference('space'), 'item:/end': preference('space') },
		object_properties: { 'item:/start': preference('space'), 'item:/end': preference('space') },
		object_pattern_properties: { 'item:/start': preference('space'), 'item:/end': preference('space') },
		ternary_expression: { '"?"/after': preference('space'), '":"/before': preference('space') },
		conditional_type: { '"?"/after': preference('space'), '":"/before': preference('space') },
		index_signature: { '"["/before': preference('space') },
		mapped_type: { '"["/before': preference('space'), '"]"/after': preference('tight') },
		type_assertion: { '">"/after': preference('tight') },
		mapped_type_readonly_token: { 'sign:/after': preference('tight') },
		mapped_type_question_token: { 'sign:/after': preference('tight') },
		for_statement: { '"("/before': preference('space'), '";"/after': preference('space'), '")"/after': preference('space') },
		for_in_statement: { '"("/before': preference('space') },
		formal_parameters_elements_receiver_group: { '","/after': preference('space') },
		yield_expression_delegate: { before: preference('tight'), '"*"/after': preference('space') },
		receiver_parameter_declaration: { 'name:/after': preference('tight') },
		decorator: { '"@"/after': preference('tight') },
		generator_function: { '"*"/before': preference('tight') },
		lexical_declaration: { after: preference('space') },
		variable_declaration: { after: preference('space') },
		required_parameter: decoratorsInLine(),
		setter_parameter: decoratorsInLine(),
		optional_parameter: {
			...decoratorsInLine(),
			'"?"/before': preference('tight')
		},

		_labels: {
			'_/terminator:': 'statements/terminator',
			'string/variant': 'quotes/style',
			'class_body/"{"/after': 'body/before',
			'class_body/"}"/before': 'body/after',
			'statement_block/"{"/after': 'body/before',
			'statement_block/"}"/before': 'body/after',
			'module_block/"{"/after': 'body/before',
			'module_block/"}"/before': 'body/after',
			'module_block/statements:/separator': 'gap/separator',
			'switch_body/"{"/after': 'body/before',
			'switch_body/"}"/before': 'body/after',
			'enum_body/"{"/after': 'body/before',
			'enum_body/"}"/before': 'body/after',
			'object_type/"{"/after': 'body/before',
			'object_type/"}"/before': 'body/after',
			'mapped_type/"{"/after': 'body/before',
			'mapped_type/"}"/before': 'body/after',
			'switch_case/body:/start': 'case_body/start',
			'switch_case/body:/end': 'case_body/end',
			'switch_default/body:/start': 'case_body/start',
			'switch_default/body:/end': 'case_body/end',
			'class_body/members:/separator': 'gap/separator',
			'statement_block/statements:/separator': 'gap/separator',
			'switch_body/cases:/separator': 'gap/separator',
			'switch_case/body:/separator': 'gap/separator',
			'switch_default/body:/separator': 'gap/separator'
		}
	},

	edits: {
		decorator: { 1: field('expression') },
		type_query: { 1: field('expression') },
		comment: {
			'1/0/1': blockCommentText,
			'1/0/2': blockCommentEnd,
			0: variant('line'),
			1: variant('block')
		},
		literal_type: { 0: variant('negative_number') },
		_call_signature: { 'return_type:/0/(type_annotation)': arm.default },
		_number: { '0/0': { type: 'STRING', value: '-' } },
		number: {
			'0/0/0': field('radix_prefix'),
			'6/0/0': field('radix_prefix'),
			'7/0/0': field('radix_prefix'),
			'1/0/0': field('integer'),
			'1/0/2': field('fraction'),
			'1/0/3/0/0': field('marker'),
			'1/0/3/0/1/0': field('exponent_sign'),
			'1/0/3/0/1/1': field('exponent'),
			'2/0/1': field('fraction'),
			'2/0/2/0/0': field('marker'),
			'2/0/2/0/1/0': field('exponent_sign'),
			'2/0/2/0/1/1': field('exponent'),
			'3/0/0': field('integer'),
			'3/0/1/0': field('marker'),
			'3/0/1/1/0': field('exponent_sign'),
			'3/0/1/1/1': field('exponent'),
			0: variant('hex'),
			1: variant('float_point'),
			2: variant('float_leading_point'),
			3: variant('float_scientific'),
			4: variant('legacy_octal'),
			5: variant('decimal', { default: true }),
			6: variant('binary'),
			7: variant('octal'),
			8: variant('bigint'),
			'8/0': variant('hex'),
			'8/1': variant('binary'),
			'8/2': variant('octal'),
			'8/3': variant('decimal', { default: true })
		},
		hash_bang_line: { '.': regex(/#!(?<content>.*)/) },
		binary_expression: {
			24: variant('in'),
			'*': variant('', { default: true })
		},
		object_assignment_pattern: [{ '0/0': withContextualKeywords }, { '0/0': reservedShorthand }],
		labeled_statement: { 'label:': withContextualKeywords },
		primary_expression: { 0: withContextualKeywords },
		_lhs_expression: { 0: withContextualKeywords },
		_augmented_assignment_lhs: { 0: withContextualKeywords },
		arrow_function_parameter: { 'parameter:': withContextualKeywords },
		tuple_parameter: { 'name:': withContextualKeywords },
		optional_tuple_parameter: { 'name:': withContextualKeywords },
		asserts: { '0/1': withBuiltInTypeNames },
		extends_type_clause: [{ 'type:': withBuiltInTypeNames }, { '.': namedOnAnyLine }],
		implements_clause: { '.': namedOnAnyLine },
		switch_body: {
			1: field('cases')
		},
		switch_default: [{ 0: alias('default_case_label') }, { 0: field('labels') }],
		object_type: {},
		enum_body: {},

		jsx_expression: {
			1: field('expression')
		},

		// Patch sets apply in order. The second fields the member repeat
		// AFTER the arm-level paths of the first resolve against the
		// un-fielded shape: with the stray `';'` arm minted as its own kind
		// `empty_member`, every element — members and stray semicolons
		// alike — keys into one ordered `_members` array. The third's
		// variant paths then traverse the `members` field the second added.
		class_body: [
			{
				'1/0/4': alias('empty_member'),
				'1/0/0/2': field('terminator'),
				'1/0/1/1': field('terminator'),
				'1/0/3/0': field('member'),
				'1/0/3/1': field('terminator')
			},
			{ 1: field('members') },
			{
				'1/members:/0/0': variant('method'),
				'1/members:/0/1': variant('method_sig'),
				'1/members:/0/3': variant('declaration')
			}
		],


		jsx_namespace_name: { 0: field('namespace'), 2: field('name') },

		as_expression: {
			2: field('type_annotation')
		},

		class_declaration: {
			'4/0': field('heritage'),
			6: field('terminator')
		},

		function_declaration: {
			5: field('terminator')
		},

		generator_function_declaration: {
			6: field('terminator')
		},

		import_statement: [
			{ '2/0': variant('clause') },
			{
				1: field('type_keyword'),
				2: field('module_specifier'),
				'3/0': field('attributes'),
				4: field('terminator')
			}
		],

		infer_type: [{
			// No field on position 2 (the optional `extends` clause group):
			// an outer field on an inlined hidden group makes tree-sitter tag
			// every spliced child with the OUTER name, while the slot model
			// names the slot from the inner field — the wire and the model
			// then disagree and the clause never renders. The enrich-supplied
			// inner field('type') is the single naming source.
			1: field('name')
		}, { '.': ($, original) => choice(original as GrammarRule, seq('infer', $._type_identifier, refusedAfter($, $._on_any_line))) }],

		lexical_declaration: {
			'0/1': field('declarators'),
			'0/2': field('terminator')
		},

		lookup_type: {
			0: field('object_type'),
			2: field('index_type')
		},

		member_expression: {
			1: field('operator'),
			'.': refine({ dot: { 'operator:': '.' }, optional: { 'operator:': '?.' } }, { default: 'dot' })
		},

		using_declaration: {
			0: () => seq(optional(field('await', 'await')), 'using'),
			1: field('declarators'),
			2: field('terminator')
		},

		property_signature: {
			'2/0': field('override'),
			'5/0': field('optional')
		},

		satisfies_expression: {
			2: field('type_annotation')
		},

		statement_block: {
			3: field('terminator')
		},

		class_static_block: {
			1: field('terminator')
		},

		variable_declaration: {
			1: field('declarators'),
			2: field('terminator')
		},

		yield_expression: [{ '1/0': variant('delegate') }, { 1: field('expression') }],
		_type_query_subscript_expression: [{ '1/0': alias('optional_chain_marker') }, { '1/0': field('optional_chain') }],

		statement: { '(expression_statement)': arm.default },

		expression_statement: {
			0: field('expression'),
			1: field('terminator')
		},

		type_alias_declaration: {
			'0/5': field('terminator')
		},

		// `_expressions` is one expression or a sequence_expression; the
		// slot holds one value, so it is named for that, not for the
		// hidden rule's plural.
		return_statement: {
			'0/1': field('expression'),
			'0/2': field('terminator')
		},

		throw_statement: {
			'0/1': field('expression'),
			'0/2': field('terminator')
		},

		break_statement: {
			2: field('terminator')
		},

		continue_statement: {
			2: field('terminator')
		},

		debugger_statement: {
			1: field('terminator')
		},

		do_statement: {
			4: field('terminator')
		},

		function_signature: {
			'0/4': field('terminator')
		},

		_parameter_name: { '2/0': field('override') },

		export_statement: { 3: variant('namespace_export') },

		call_expression: {
			0: variant('call'),
			1: variant('template_call'),
			2: variant('member')
		},

		string: [
			{ '0/2': token.immediate('"'), '1/2': token.immediate("'") },
			{ 0: variant('double'), 1: variant('single') }
		],
		template_substitution: { 1: field('expression') },

		update_expression: {
			0: variant('postfix', { default: true }),
			1: variant('prefix')
		},

		arrow_function: [
			{ '1/0': variant('parameter') },
			{
				'.': ($, original) =>
					choice(
						original as GrammarRule,
						seq(optional('async'), choice($.arrow_function_parameter, alias($._call_signature_without_receiver, $.call_signature)), refusedAfter($, seq($._line_break_before_arrow, $._refused)))
					)
			}
		],

		class_heritage: { '0': variant('extends_clause') },

		import_clause: [
			{ '1': arm.default, '2/1/0/1/1': arm.default },
			{ '2': variant('default_import') }
		],

		variable_declarator: { 0: variant('plain'), 1: variant('definite') },
		meta_property: { 0: variant('new_target'), 1: variant('import_meta') },

		namespace_import: { 2: field('name') },
		jsx_element: { 1: field('children') },
		class: { '4/0': field('heritage') },
		abstract_class_declaration: { '0/5/0': field('heritage') },
		array_type: { '0/0': field('element') },
		type_parameter: { '0/3': field('default') },
		export_statement_namespace_export: { 3: field('name'), 4: field('terminator') },


		for_declaration: { 0: variant('function_scoped'), 1: variant('block_scoped'), 2: variant('disposable') },

		_for_initializer: { 0: variant('block_scoped'), 1: variant('function_scoped'), 2: variant('disposable') },
		union_type: { 0: variant('list', { default: true }), 1: variant('prefix') },
		intersection_type: { 0: variant('list', { default: true }), 1: variant('prefix') }
	},
	precedences: ($, previous) => [
		...(previous ?? [])
			.filter((level) => !level.some((entry) => IMPORT_CHAIN_RULES.has(rankedRule(entry) ?? '')))
			.map((level) =>
				level.some((entry) => rankedRule(entry) === 'union_type')
					? [...level.flatMap((entry) => typeLevels($, entry)), ...typeLayers($)]
					: level.flatMap((entry) => (rankedRule(entry) === 'type' ? typeLayers($) : [entry]))
			)
			.map(withOrderedAssertions),
		['member', 'template_call', 'type_arguments', 'new_callee', 'instantiation'],
		[$.union_type_prefix, $.union_type_list],
		[$.intersection_type_prefix, $.intersection_type_list],
		[$.for_initializer_block_scoped, $.primary_expression]
	],
	extras: ($, previous) => [...(previous ?? [])],
	supertypes: ($, previous) => [...(previous ?? []), $.export_statement],
	reserved: {
		global: reauthored('accepts-invalid-syntax', ENUM_AS_IDENTIFIER_WITNESSES, ($, previous) => [...(previous ?? []), 'enum']),
		properties: ($, previous) => previous ?? []
	},
	expectDiagnostics: {
		'unclassifiable-shape': ['public_field_definition_plain'],
		'portable-kind-unclaimed': ['type_query_subscript_expression']
	},
	rules: {
		_abstract_property_name: vocabulary(() => edit(copy('_property_name', { name: '_abstract_property_name' }), { '.': narrow.except(match('private_property_identifier')) })),
		_get_accessor_signature: vocabulary(() => edit(copy('_call_signature'), { 0: blank(), 'parameters:': replace(copy('formal_parameters'), '1', blank()) })),
		_set_accessor_signature: vocabulary(($) =>
			field(
				'parameter',
				alias(
					replace(
						copy('formal_parameters'),
						'1',
						seq(
							field(
								'parameter',
								alias(edit(copy('required_parameter'), { 0: replace(copy('_parameter_name'), 'pattern:/0', copy('pattern', '0')), 2: blank() }), $.setter_parameter)
							),
							optional(field('trailing_comma', ','))
						)
					),
					$.setter_parameters
				)
			)
		),
		index_type_query: reauthored('rejects-valid-syntax', KEYOF_OPERAND_WITNESSES, ($) => seq('keyof', field('type', $._intersection_type_member))),
		readonly_type: reauthored('accepts-invalid-syntax', READONLY_OPERAND_WITNESSES, ($) => choice(seq('readonly', field('type', $._intersection_type_member)), seq('readonly', refusedAfter($, $._on_any_line)))),
		template_type: reauthored('rejects-valid-syntax', TEMPLATE_TYPE_WITNESSES, ($) => seq('${', field('type', $.type), '}')),
		union_type: reauthored('semantic-gap', UNION_TYPES_GAP, ($) => typeList($._union_type_member, '|', 'union')),
		intersection_type: reauthored('semantic-gap', INTERSECTION_TYPES_GAP, ($) => typeList($._intersection_type_member, '&', 'intersection')),
		method_definition: reauthored('accepts-invalid-syntax', METHOD_DEFINITION_WITNESSES, ($, original) =>
			accessorArms($, original, { override: 2, dropped: [3, 4], kind: 5, optional: 7, signature: 8 })
		),
		method_signature: reauthored('accepts-invalid-syntax', METHOD_SIGNATURE_WITNESSES, ($, original) =>
			accessorArms($, original, { override: 2, dropped: [3, 4], kind: 5, optional: 7, signature: 8 })
		),
		number: reauthored('semantic-gap', LEGACY_OCTAL_WITNESSES, ($, original) => {
			const [hex, decimal, ...radixes] = original.content.members;
			const [point, leadingPoint, scientific, digits] = decimal.members;
			return token(choice(hex, point, leadingPoint, scientific, seq('0', /0*[1-7][0-7]*/), digits, ...radixes));
		}),
		template_literal_type: reauthored('rejects-valid-syntax', TEMPLATE_LITERAL_TYPE_ESCAPE_WITNESSES, ($) =>
			seq('`', field('elements', repeat(choice(alias($._template_chars, $.string_fragment), $.escape_sequence, $.template_type))), '`')
		),
		primary_expression: reauthored(
			[
				['rejects-valid-syntax', USING_IDENTIFIER_WITNESSES],
				['accepts-invalid-syntax', [...ARROW_CONSTRUCTED, reservedName('assignment_expression', 'x = export;\n', { symbol: 'identifier' }, '=', 'export'), reservedName('assignment_expression', 'x = new;\n', { symbol: 'identifier' }, '=', 'new')]]
			],
			($, original) => {
				const [first, ...rest] = withoutExportAndNewArms(original).members;
				return choice(choice(...first.members.filter(isOther('arrow_function')), alias('using', $.identifier)), ...rest);
			}
		),
		_lhs_expression: reauthored(
			[
				['rejects-valid-syntax', USING_IDENTIFIER_WITNESSES],
				['accepts-invalid-syntax', [reservedName('array_pattern', '[export] = y;\n', '[', 'export', ']')]]
			],
			($, original) => {
				const [first, ...rest] = withoutExportAndNewArms(original).members;
				return choice(choice(...first.members, alias('using', $.identifier)), ...rest);
			}
		),
		_augmented_assignment_lhs: reauthored('accepts-invalid-syntax', [reservedName('augmented_assignment_expression', 'new += 1;\n', 'new', '+=', { symbol: 'expression' })], (_$, original) => withoutExportAndNewArms(original)),
		assignment_expression: reauthored('accepts-invalid-syntax', USING_ASSIGNMENT_WITNESSES, ($) =>
			prec.right('assign', seq(field('left', choice($.parenthesized_expression, alias($._lhs_expression, $.lhs_expression))), '=', field('right', $.expression)))
		),
		for_statement: reauthored('accepts-invalid-syntax', [...FOR_INITIALIZER_WITNESSES, ...FOR_BODY_WITNESSES], ($, original) =>
			edit(original, { '2/0': seq(field('initializer', $._for_initializer), ';'), '6/body:': $._single_statement })
		),
		switch_case: reauthored('accepts-invalid-syntax', SWITCH_CASE_WITNESSES, ($, original) => edit(original, { '3/body:/0': $._case_clause_statement })),
		switch_default: reauthored('accepts-invalid-syntax', SWITCH_DEFAULT_WITNESSES, ($, original) => edit(original, { '2/body:/0': $._case_clause_statement })),
		_case_clause_statement: vocabulary(($) => edit(copy('statement', { name: '_case_clause_statement' }), { 4: $._case_clause_declaration, '.': narrow.except(...moduleItems()) })),
		_case_clause_declaration: vocabulary(() =>
			edit(copy('declaration', { name: '_case_clause_declaration' }), { '.': narrow.except(match('using_declaration'), match('import_alias')) })
		),
		ambient_declaration: reauthored('accepts-invalid-syntax', [...DOUBLED_DECLARE_WITNESSES, ...DECLARE_USING_WITNESSES, ...FLOW_MODULE_EXPORTS_WITNESSES], ($, original) =>
			edit(original, { '1/0': $._declaration_after_declare, '1/1': $.global_module_declaration, 1: narrow.except(match('ambient_declaration_arm')) })
		),
		global_module_declaration: vocabulary(($) => seq('global', field('body', $.statement_block))),
		module: reauthored('rejects-valid-syntax', GLOBAL_AUGMENTATION_WITNESSES, ($, original) => edit(original, { 1: edit(copy('_module'), { 'body:/0': $.module_block }) })),
		module_block: vocabulary(($) => prec.right(seq('{', field('statements', repeat(choice($.statement, $.global_module_declaration))), '}', field('terminator', optional($._automatic_semicolon))))),
		_declaration_without_using: vocabulary(() => edit(copy('declaration', { name: '_declaration_without_using' }), { '.': narrow.except(match('using_declaration')) })),
		_declaration_after_declare: vocabulary(() => edit(copy('declaration', { name: '_declaration_after_declare' }), { '.': narrow.except(match('ambient_declaration'), match('using_declaration')) })),
		_declaration_after_default: vocabulary(() =>
			edit(copy('declaration', { name: '_declaration_after_default' }), {
				'.': narrow.except(match('lexical_declaration'), match('variable_declaration'), match('using_declaration'), match('enum_declaration'), match('type_alias_declaration'), match('internal_module'), match('module'), match('import_alias'), match('ambient_declaration'))
			})
		),
		if_statement: reauthored('accepts-invalid-syntax', IF_BODY_WITNESSES, ($, original) => edit(original, { '2/consequence:': $._if_consequence })),
		else_clause: reauthored('accepts-invalid-syntax', ELSE_BODY_WITNESSES, ($, original) => edit(original, { 1: field('body', $._single_statement) })),
		for_in_statement: reauthored('accepts-invalid-syntax', FOR_IN_BODY_WITNESSES, ($, original) => edit(original, { '3/body:': $._single_statement })),
		while_statement: reauthored('accepts-invalid-syntax', WHILE_BODY_WITNESSES, ($, original) => edit(original, { '2/body:': $._single_statement })),
		do_statement: reauthored('accepts-invalid-syntax', DO_BODY_WITNESSES, ($, original) => edit(original, { '1/body:': $._single_statement })),
		with_statement: reauthored('accepts-invalid-syntax', WITH_BODY_WITNESSES, ($, original) => edit(original, { '2/body:': $._single_statement })),
		labeled_statement: reauthored(
			[
				['accepts-invalid-syntax', [...LABELLED_WITNESSES, reservedName('labeled_statement', 'new: x;\n', 'new', ':', { symbol: 'statement' })]],
				['misreads-valid-syntax', LABEL_MISREAD]
			],
			($, original) => prec.dynamic(1, edit(withoutExportAndNewArms(original.content), { '2/body:': $._statement_without_declaration }))
		),
		as_expression: reauthored('misreads-valid-syntax', ASSERTION_MISREADS.as, (_$, original) => prec.left('binary_relation', original.content)),
		satisfies_expression: reauthored('misreads-valid-syntax', ASSERTION_MISREADS.satisfies, (_$, original) => prec.left('binary_relation', original.content)),
		await_expression: reauthored('misreads-valid-syntax', AWAIT_CALL_MISREAD, (_$, original) => prec.dynamic(1, original)),
		non_null_expression: reauthored('misreads-valid-syntax', NON_NULL_MISREAD, ($, original) =>
			prec.left('member', edit(original.content, { 'expression:': leftHandSide($, $.instantiation_expression) }))
		),
		extends_clause: reauthored('accepts-invalid-syntax', EXTENDS_WITNESSES, ($) => seq('extends', field('value', choice($.generic_type, prec('extends', choice(edit(copy('primary_expression'), { '.': narrow.except(match('arrow_function')) }), $.instantiation_expression, $.new_expression)))))),
		instantiation_expression: reauthored(
			[
				['misreads-valid-syntax', INSTANTIATION_MISREAD],
				['accepts-invalid-syntax', INSTANTIATION_COMPARED]
			],
			($, original) => prec('instantiation', prec.dynamic(-1, edit(original.content, { 'expression:': leftHandSide($), 'type_arguments:': uncomparedTypeArguments($) })))
		),
		call_expression: reauthored('misreads-valid-syntax', GENERIC_CALL_MISREAD, ($, original) =>
			choice(
				prec(
					'call',
					seq(
						prec('instantiation', seq(field('function', leftHandSide($, $.import)), field('type_arguments', optional(prec.dynamic(1, $.type_arguments))))),
						field('arguments', $.arguments)
					)
				),
				...original.members.slice(1)
			)
		),
		new_expression: reauthored(
			[
				['misreads-valid-syntax', [...NEW_OF_NEW_MISREAD, ...NEW_BEFORE_COMPARISON_MISREAD]],
				['rejects-valid-syntax', NEW_COMPARED],
				['accepts-invalid-syntax', NEW_INSTANTIATION_COMPARED]
			],
			($) =>
				prec.right(
					'new_callee',
					seq(
						'new',
						prec('type_arguments', seq(field('constructor', leftHandSide($)), field('type_arguments', optional(prec.dynamic(2, uncomparedTypeArguments($)))))),
						field('arguments', optional(prec('new', $.arguments)))
					)
				)
		),
		subscript_expression: reauthored('misreads-valid-syntax', INDEXED_ASSERTION_MISREAD, ($, original) => edit(original, { 'object:': leftHandSide($) })),
		_single_statement: vocabulary(($) => singleStatement($, '_single_statement')),
		_if_consequence: vocabulary(($) => singleStatement($, '_if_consequence', match('empty_statement'))),
		_single_statement_declaration: vocabulary(() =>
			edit(copy('declaration', { name: '_single_statement_declaration' }), {
				'.': narrow.except(match('lexical_declaration'), match('using_declaration'), match('type_alias_declaration'), match('interface_declaration'), match('module'), match('internal_module'), match('ambient_declaration'), match('import_alias'))
			})
		),
		_statement_without_declaration: vocabulary(() => edit(copy('statement', { name: '_statement_without_declaration' }), { '.': narrow.except(match('declaration'), ...moduleItems()) })),
		_for_initializer: vocabulary(($) => {
			const declarators = () => seq(field('declarators', $.variable_declarator), repeat(seq(',', field('declarators', $.variable_declarator))));
			return choice(
				seq(field('kind', $._kind), declarators()),
				seq('var', declarators()),
				seq(optional(field('await', 'await')), 'using', declarators())
			);
		}),
		expression: reauthored('accepts-invalid-syntax', NAMESPACE_EXPRESSION_WITNESSES, ($, original) =>
			choice(...original.members.filter(isOther('internal_module')), $.arrow_function)
		),
		import_statement: reauthored('accepts-invalid-syntax', [...FLOW_TYPEOF_IMPORT_WITNESSES, ...IMPORT_REQUIRE_ATTRIBUTES_WITNESSES], ($, original) =>
			edit(original, { '1/0': 'type', 'module_specifier:': narrow.except(match('import_require_clause')) })
		),
		_module_export_name: reauthored('rejects-valid-syntax', MODULE_EXPORT_NAME_WITNESSES, (_$, original) =>
			edit(original, {
				'.': ($, names: ChoiceRule) =>
					reserved('global', choice(...names.members, ...[...RESERVED_WORDS, 'enum', 'type', 'as', 'from'].filter((word) => word !== 'default').map((word) => alias(word, $.identifier))))
			})
		),

		_import_identifier: reauthored('rejects-valid-syntax', IMPORTED_NAME_WITNESSES, ($, original) => choice(...original.members, alias('as', $.identifier), alias('from', $.identifier))),
		import_alias: reauthored('rejects-valid-syntax', EXPORTED_IMPORT_REQUIRE_WITNESSES, ($, original) =>
			choice(
				variant('entity_name', edit(original, { 1: field('name', $._import_identifier), 3: field('value', choice($.identifier, alias($._import_alias_nested_identifier, $.nested_identifier))), 4: field('terminator') })),
				variant(
					'external_module_reference',
					seq('import', optional(field('type_keyword', 'type')), field('name', $._import_identifier), '=', 'require', '(', field('source', $.string), ')', field('terminator', $._semicolon))
				)
			)
		),
		_import_attribute_elements: vocabulary(($) => {
			const pair = () => field('item', edit(copy('pair'), { 'key:': edit(copy('_property_name'), { '.': narrow.except(match('private_property_identifier'), match('number'), match('computed_property_name')) }), 'value:': $.string }));
			return seq(pair(), repeat(seq(',', pair())), optional(','));
		}),
		import_attribute: reauthored('accepts-invalid-syntax', IMPORT_ATTRIBUTE_WITNESSES, ($, original) =>
			edit(original, { 1: seq('{', optional(field('elements', alias($._import_attribute_elements, $.import_attribute_elements))), '}') })
		),
		import_specifier: reauthored(
			[
				['accepts-invalid-syntax', FLOW_TYPEOF_IMPORT_SPECIFIER_WITNESSES],
				['semantic-gap', RENAMED_IMPORT_WITNESSES]
			],
			($) => specifier($._renamed_export, $._import_identifier)
		),
		export_specifier: reauthored(
			[
				['accepts-invalid-syntax', FLOW_TYPEOF_EXPORT_SPECIFIER_WITNESSES],
				['semantic-gap', RENAMED_EXPORT_WITNESSES]
			],
			($) => specifier($._renamed_local, $._module_export_name)
		),
		reexport_specifier: vocabulary(($) => specifier($._renamed_export, $._module_export_name)),
		_renamed_export: vocabulary(($) => seq(field('export', $._module_export_name), 'as')),
		_renamed_local: vocabulary(($) => seq(field('local', $._module_export_name), 'as')),
		reexport_specifiers: vocabulary(($) => seq(field('item', $.reexport_specifier), repeat(seq(',', field('item', $.reexport_specifier))), optional(','))),
		reexport_clause: vocabulary(($) => seq('{', optional(field('specifiers', $.reexport_specifiers)), '}')),
		primary_type: reauthored(
			[
				['accepts-invalid-syntax', [...FLOW_TYPE_WITNESSES, ...TYPE_OPERAND_WITNESSES]],
				['semantic-gap', MAPPED_OBJECT_WITNESSES],
				['rejects-valid-syntax', [...MAPPED_TEMPLATE_WITNESSES, ...IMPORT_TYPE_ACCEPTED]]
			],
			($, original) => choice(edit(original, { '.': narrow.except(match('existential_type'), match('flow_maybe_type'), match('union_type'), match('intersection_type'), match('conditional_type')) }), $.mapped_type, $.import_type)
		),
		type: reauthored('accepts-invalid-syntax', IMPORT_TYPE_REFUSED, ($) => choice($.union_type, $._union_type_member, $.conditional_type, $.function_type, $.constructor_type)),
		_union_type_member: vocabulary(($) => choice($.intersection_type, $._intersection_type_member)),
		_intersection_type_member: vocabulary(($) => choice($.primary_type, $.readonly_type, $.infer_type)),
		import_type_attributes: vocabulary(($) =>
			seq('{', 'with', ':', '{', optional(field('elements', alias($._import_attribute_elements, $.import_attribute_elements))), '}', optional(field('trailing_comma', ',')), '}')
		),
		_import_type_attributes_argument: vocabulary(($) => seq(',', field('attributes', $.import_type_attributes))),
		_import_type_nested_identifier: vocabulary(($) =>
			edit(copy('nested_identifier', { name: '_import_type_nested_identifier' }), { 'object:': choice($._identifier_name, alias($._import_type_nested_identifier, $.nested_identifier)) })
		),
		_import_type_qualifier: vocabulary(($) => seq('.', field('qualifier', choice($._identifier_name, alias($._import_type_nested_identifier, $.nested_identifier))))),
		import_type: vocabulary(($) =>
			prec.right(
				seq(
					'import',
					'(',
					field('source', $.string),
					optional($._import_type_attributes_argument),
					')',
					optional($._import_type_qualifier),
					optional(field('type_arguments', $.type_arguments))
				)
			)
		),
		index_signature: reauthored('accepts-invalid-syntax', [...INDEX_SIGNATURE_WITNESSES, ...MAPPED_SEPARATOR_WITNESSES, reservedName('index_signature', 'type T = { [export: string]: A };\n', '[', 'export', ':', { symbol: 'type' }, ']', { symbol: 'type_annotation' })], ($, original) =>
			edit(edit(original, { '2/0/name:': ($, name) => withContextualKeywords($, withoutExportAndNewArms(name)) }), { 0: optional(field('readonly', 'readonly')), 2: narrow.except(match('mapped_type_clause')), 4: field('type', $.type_annotation) })
		),
		mapped_type_type_parameter: vocabulary(($) => prec(1, seq(field('name', $._type_identifier), 'in', field('type', $.type)))),
		_mapped_type_name_type: vocabulary(($) => seq('as', field('name_type', $.type))),
		mapped_type_readonly_token: vocabulary(() => seq(optional(field('sign', choice('-', '+'))), field('readonly', 'readonly'))),
		mapped_type_question_token: vocabulary(() => seq(optional(field('sign', choice('-', '+'))), '?')),
		mapped_type: vocabulary(($) =>
			prec.dynamic(
				1,
				seq(
					'{',
					optional(field('readonly_token', $.mapped_type_readonly_token)),
					'[',
					field('type_parameter', $.mapped_type_type_parameter),
					optional($._mapped_type_name_type),
					']',
					optional(field('question_token', $.mapped_type_question_token)),
					optional(field('type', $.type_annotation)),
					field('terminator', $._semicolon),
					optional(field('members', $.object_type_content)),
					'}'
				)
			)
		),
		type_query: reauthored('accepts-invalid-syntax', TYPE_QUERY_CALL_WITNESSES, ($, original) => replace(original, '1/2', $.import_type)),
		_type_query_member_expression: reauthored(
			[
				['accepts-invalid-syntax', TYPE_QUERY_IMPORT_MEMBER_WITNESSES],
				['rejects-valid-syntax', TYPE_QUERY_MEMBER_NAME_WITNESSES]
			],
			($, original) => edit(original, { 'object:': typeQueryObject($), 'property:': choice($.private_property_identifier, $._identifier_name) })
		),
		_type_query_subscript_expression: reauthored('accepts-invalid-syntax', TYPE_QUERY_IMPORT_SUBSCRIPT_WITNESSES, ($, original) =>
			edit(original, { 'object:': typeQueryObject($) })
		),
		_type_query_instantiation_expression: reauthored('accepts-invalid-syntax', TYPE_QUERY_IMPORT_INSTANTIATION_WITNESSES, ($, original) =>
			edit(original, { 'function:': narrow.except(match('import')) })
		),
		abstract_method_signature: reauthored('accepts-invalid-syntax', ABSTRACT_METHOD_SIGNATURE_WITNESSES, ($, original) =>
			accessorArms($, edit(original, { 'name:': $._abstract_property_name }), { override: 2, dropped: [], kind: 3, optional: 5, signature: 6 })
		),
		public_field_definition: reauthored(
			[
				['rejects-valid-syntax', [...PUBLIC_FIELD_DEFINITION_ACCEPTED, ...METHOD_LINE_BREAK_WITNESSES]],
				['ruled-narrowing', PUBLIC_FIELD_DEFINITION_NARROWED]
			],
			($, original) =>
				choice(
					// Both spellings of the accessibility position (declare-first and
					// access-first) carry one field, so they merge into one slot.
					variant(
						'plain',
						edit(
							original,
							{ '1/0/0/1/0': field('accessibility_modifier'), '1/0/1/0': field('accessibility_modifier'), '2/0/1/0': field('override'), ...typeAfterMemberName($) },
							{
								2: (_$: unknown, member: ChoiceRule) => {
									const [staticArm, abstractArm, readonlyFirst] = member.members as [SeqRule, SeqRule, GrammarRule, ...GrammarRule[]];
									const bare = (rule: GrammarRule): GrammarRule => ('content' in rule ? (rule.content as GrammarRule) : (rule as ChoiceRule).members[0]!);
									return choice(
										seq(optional(choice(bare(staticArm.members[0]), bare(abstractArm.members[0]))), staticArm.members[1], staticArm.members[2]),
										readonlyFirst
									);
								}
							}
						)
					),
					// static and abstract are independent flags, as in the plain arm;
					// a builder type rejects the two together.
					variant(
						'accessor',
						edit(original, {
							1: optional(field('accessibility_modifier', $.accessibility_modifier)),
							2: seq(optional(field('static', 'static')), optional(field('abstract', 'abstract')), optional(field('override', $.override_modifier)), 'accessor'),
							4: blank()
						})
					),
					variant(
						'accessor_definite',
						edit(original, {
							1: optional(field('accessibility_modifier', $.accessibility_modifier)),
							2: seq(optional(field('override', $.override_modifier)), 'accessor'),
							4: '!',
							5: field('type', $.type_annotation),
							6: blank()
						})
					)
				)
		),
		class_body: reauthored('rejects-valid-syntax', CLASS_CONSTRUCTOR_WITNESSES, ($, original) =>
			edit(original, { '1/0/2': choice($.class_static_block, $.constructor_declaration, $.constructor_signature) })
		),
		constructor_declaration: vocabulary(($) => seq(repeat(field('decorator', $.decorator)), $._constructor_head, field('body', $.statement_block))),
		constructor_signature: vocabulary(($) => seq(repeat(field('decorator', $.decorator)), $._constructor_head, field('terminator', choice($._semicolon, $._function_signature_automatic_semicolon)))),
		_constructor_head: vocabulary(($) =>
			seq(
				optional(field('accessibility_modifier', $.accessibility_modifier)),
				field('name', alias('constructor', $.identifier)),
				field('parameters', alias($._formal_parameters_without_receiver, $.formal_parameters))
			)
		),
		_formal_parameters_without_receiver: vocabulary(($) =>
			edit(copy('formal_parameters', { name: '_formal_parameters_without_receiver' }), { '1/elements:': alias($._formal_parameters_elements_without_receiver, $.formal_parameters_elements) })
		),
		_formal_parameters_elements_without_receiver: vocabulary(($) =>
			edit(copy('formal_parameters_elements', { name: '_formal_parameters_elements_without_receiver' }), { 'item:': $._formal_parameter_without_receiver })
		),
		_formal_parameter_without_receiver: vocabulary(($) =>
			choice(alias($._required_parameter_without_receiver, $.required_parameter), $.optional_parameter, parameterModifierOnLine($))
		),
		_required_parameter_without_receiver: vocabulary(($) => edit(copy('required_parameter', { name: '_required_parameter_without_receiver' }), { 0: $._parameter_name_without_receiver })),
		optional_parameter: reauthored('accepts-invalid-syntax', OPTIONAL_RECEIVER_WITNESSES, ($, original) => edit(original, { 0: $._parameter_name_without_receiver })),
		_parameter_name_without_receiver: vocabulary(() => edit(copy('_parameter_name', { name: '_parameter_name_without_receiver' }), { 'pattern:': narrow.except(match('this')) })),
		_call_signature_without_receiver: vocabulary(($) =>
			edit(copy('call_signature', { name: '_call_signature_without_receiver' }), { '.': edit(copy('_call_signature'), { 'parameters:': alias($._formal_parameters_without_receiver, $.formal_parameters) }) })
		),
		construct_signature: reauthored('accepts-invalid-syntax', CONSTRUCT_RECEIVER_WITNESSES, ($, original) =>
			edit(original, { 'parameters:': alias($._formal_parameters_without_receiver, $.formal_parameters) })
		),
		constructor_type: reauthored('accepts-invalid-syntax', CONSTRUCTOR_TYPE_RECEIVER_WITNESSES, ($, original) =>
			edit(original, { 'parameters:': alias($._formal_parameters_without_receiver, $.formal_parameters) })
		),
		// The signature arm of an arrow function is upstream's hidden
		// `_call_signature`, whose fields inline into the parent. Upstream
		// typescript already declares that body as the visible kind
		// `call_signature`, so the arm is shown as that kind: it seats through
		// the existing factory, and no per-parent form kind is minted for a
		// body that has a name of its own. Positions are unchanged, so the
		// `parameter` polymorph path above stays valid.
		arrow_function: reauthored('accepts-invalid-syntax', [...ARROW_RECEIVER_WITNESSES, ...ARROW_LINE_BREAK_WITNESSES, reservedName('arrow_function', 'x = export => 1;\n', 'export', '=>', { symbol: 'expression' })], ($, original) =>
			edit(withoutExportAndNewArms(original), { '1/1': alias($._call_signature_without_receiver, $.call_signature) })
		),
		throw_statement: reauthored('accepts-invalid-syntax', THROW_LINE_BREAK_WITNESSES, ($, original) =>
			choice(original, seq('throw', refusedAfter($, choice($._no_line_break, seq($._automatic_semicolon, $._refused)))))
		),
		return_statement: reauthored('misreads-valid-syntax', RETURN_LINE_BREAK_WITNESSES, ($, original) => choice(original, seq('return', refusedAfter($, $._no_line_break)))),

		type_alias_declaration: reauthored('accepts-invalid-syntax', DECLARED_NAME_LINE_BREAK_WITNESSES, ($, original) => choice(original, seq(choice('type', 'interface', 'namespace', 'module'), refusedAfter($, $._name_on_line)))),
		asserts: reauthored('accepts-invalid-syntax', ASSERTS_LINE_BREAK_WITNESSES, ($, original) => choice(edit(original, { 0: field('asserts', 'asserts') }), seq('asserts', refusedAfter($, $._name_on_line)))),
		function_signature: reauthored('accepts-invalid-syntax', ASYNC_SIGNATURE_LINE_BREAK_WITNESSES, ($, original) => choice(original, seq('async', refusedAfter($, $._name_on_line)))),
		array_type: reauthored('accepts-invalid-syntax', TYPE_SUFFIX_LINE_BREAK_WITNESSES, ($, original) => choice(original, seq($.primary_type, refusedAfter($, $._type_suffix_on_line)))),
		conditional_type: reauthored('accepts-invalid-syntax', CONDITIONAL_TYPE_LINE_BREAK_WITNESSES, ($, original) => choice(original, seq($.type, refusedAfter($, $._type_suffix_on_line)))),
		abstract_class_declaration: reauthored('accepts-invalid-syntax', ABSTRACT_CLASS_LINE_BREAK_WITNESSES, ($, original) => choice(original, seq(repeat(field('decorator', $.decorator)), 'abstract', refusedAfter($, $._name_on_line)))),
		_formal_parameter: reauthored('accepts-invalid-syntax', PARAMETER_MODIFIER_LINE_BREAK_WITNESSES, ($, original) => choice(original, parameterModifierOnLine($))),
		type_parameter: reauthored('rejects-valid-syntax', VARIANCE_WITNESSES, ($, original) => {
			const contravariant = field('contravariant', 'in');
			const covariant = field('covariant', $._out_modifier);
			const constant = field('const', 'const');
			return choice(
				seq(
					choice(seq(original.members[0], optional(contravariant), optional(covariant)), seq(contravariant, constant, optional(covariant)), seq(optional(contravariant), covariant, constant)),
					...original.members.slice(1)
				),
				seq(
					choice(
						seq('const', optional('in'), optional($._out_modifier)),
						seq('in', optional(choice($._out_modifier, seq('const', optional($._out_modifier)), seq($._out_modifier, 'const')))),
						seq($._out_modifier, optional('const'))
					),
					refusedAfter($, $._name_on_line)
				),
				seq($._type_identifier, refusedAfter($, $._on_any_line))
			);
		}),
		_property_name: reauthored('rejects-valid-syntax', MEMBER_NAMED_AS_MODIFIER_WITNESSES, (_$, original) => edit(original, { '.': withContextualKeywords })),
		_identifier_name: vocabulary(($) => reserved('properties', choice($.identifier, ...IDENTIFIER_NAME_WORDS.map((word) => alias(word, $.identifier))))),
		nested_identifier: reauthored('rejects-valid-syntax', DOTTED_NAME_WITNESSES, ($, original) => edit(original, { 'property:': $._identifier_name })),
		nested_type_identifier: reauthored('rejects-valid-syntax', DOTTED_TYPE_NAME_WITNESSES, ($, original) =>
			edit(original, { 'module:': withBuiltInTypeNames($, choice($.identifier, alias($._type_nested_identifier, $.nested_identifier))), 'name:': $._identifier_name })
		),
		_type_nested_identifier: vocabulary(($) =>
			edit(copy('nested_identifier', { name: '_type_nested_identifier' }), {
				'object:': withBuiltInTypeNames($, choice($.identifier, alias($._type_nested_identifier, $.nested_identifier)))
			})
		),
		predefined_type: reauthored('misreads-valid-syntax', BIGINT_TYPE_WITNESSES, (_$, original) => choice(...original.members, 'bigint')),
		_import_alias_nested_identifier: vocabulary(($) =>
			edit(copy('nested_identifier', { name: '_import_alias_nested_identifier' }), {
				'object:': choice($.identifier, alias($._import_alias_nested_identifier, $.nested_identifier)),
				'property:': $.identifier
			})
		),
		member_expression: reauthored(
			[
				[
					'rejects-valid-syntax',
					[
						{
							text: 'a?.for;',
							form: [{ symbol: 'expression' }, { symbol: 'optional_chain' }, 'for'],
							kind: 'member_expression'
						}
					]
				],
				['misreads-valid-syntax', QUALIFIED_ASSERTION_MISREAD]
			],
			($, original) => edit(original, { 'object:': leftHandSide($, $.import), 'property:': choice($.private_property_identifier, $._identifier_name) })
		),

		decorator: reauthored(
			[
				['misreads-valid-syntax', DECORATOR_NAME_WITNESSES],
				['rejects-valid-syntax', DECORATOR_PARENTHESIZED_WITNESSES]
			],
			($) => seq('@', choice($.identifier, $.nested_identifier, $.decorator_call_expression, $.parenthesized_expression))
		),
		decorator_call_expression: reauthored('misreads-valid-syntax', DECORATOR_CALL_NAME_WITNESSES, ($, original) => edit(original, { 'function:': choice($.identifier, $.nested_identifier) })),
		parenthesized_expression: reauthored('accepts-invalid-syntax', FLOW_CAST_WITNESSES, ($) => seq('(', field('expression', $._expressions), ')')),

		lexical_declaration: reauthored('misreads-valid-syntax', LET_LINE_BREAK_WITNESSES, ($, original) => choice(original, seq($._kind, refusedAfter($, $._after_let)))),

		object_properties: vocabulary(() => edit(copy.base('object', { path: PROPERTY_LIST, name: 'object_properties' }), { '.': withoutHoles })),
		object: reauthored('accepts-invalid-syntax', [...OBJECT_SHORTHAND_WITNESSES, ...OBJECT_HOLE_WITNESSES], ($, original) => edit(original, { 1: optional(field('properties', $.object_properties)) })),
		object_pattern_properties: vocabulary(() => edit(copy.base('object_pattern', { path: PROPERTY_LIST, name: 'object_pattern_properties' }), { '.': withoutHoles })),
		object_pattern: reauthored(
			[
				['accepts-invalid-syntax', [...OBJECT_PATTERN_SHORTHAND_WITNESSES, ...OBJECT_PATTERN_HOLE_WITNESSES]],
				['rejects-valid-syntax', PATTERN_LINE_BREAK_WITNESSES]
			],
			($, original) => edit(original, { 1: optional(field('properties', $.object_pattern_properties)) })
		),
		object_assignment_pattern: reauthored('accepts-invalid-syntax', OBJECT_ASSIGNMENT_PATTERN_WITNESSES, (_$, original) => withoutExportAndNewArms(original)),
		type_assertion: reauthored(
			[
				['accepts-invalid-syntax', TYPE_ASSERTION_WITNESSES],
				['misreads-valid-syntax', ASSERTED_UPDATE_MISREAD]
			],
			($, original) => prec.left('unary_void', replace(original.content, '0', seq('<', field('type', $.type), '>')))
		),

		export_statement: reauthored(
			[
				[
					'rejects-valid-syntax',
					[
						{
							text: "export type * from './x.ts';",
							form: ['export', 'type', '*', 'from', { symbol: 'string' }, ';'],
							kind: 'export_statement'
						},
						...REEXPORT_ATTRIBUTES_WITNESSES
					]
				],
				['accepts-invalid-syntax', [...EXPORTED_USING_WITNESSES, ...EXPORTED_DEFAULT_DECLARATION_WITNESSES]]
			],
			($) => choice($.export_declaration, $.export_assignment, $.exported_declaration, seq('export', 'as', 'namespace', $.identifier, $._semicolon))
		),
		export_declaration: vocabulary(($) =>
			seq(
				'export',
				optional(field('type', 'type')),
				choice(
					variant('named', field('export_clause', $.export_clause)),
					variant('from', seq(field('export_clause', $.reexport_clause), $._from_clause, optional(field('attributes', $.import_attribute)))),
					variant('namespace', seq($.namespace_export, $._from_clause, optional(field('attributes', $.import_attribute)))),
					variant('all', seq('*', $._from_clause, optional(field('attributes', $.import_attribute))))
				),
				field('terminator', $._semicolon)
			)
		),
		export_assignment: vocabulary(($) =>
			choice(
				variant('default', seq(repeat(field('decorator', $.decorator)), 'export', 'default', field('value', $.expression), field('terminator', $._semicolon)), { default: true }),
				variant('equals', seq('export', '=', field('value', $.expression), field('terminator', $._semicolon)))
			)
		),
		exported_declaration: vocabulary(($) =>
			choice(
				variant('plain', seq(repeat(field('decorator', $.decorator)), 'export', field('declaration', $._declaration_without_using)), { default: true }),
				variant('default', seq(repeat(field('decorator', $.decorator)), 'export', 'default', field('declaration', $._declaration_after_default)))
			)
		),

		object_type: reauthored(
			[
				['accepts-invalid-syntax', [...EXPORT_MEMBER_WITNESSES, ...FLOW_EXACT_OBJECT_TYPE_WITNESSES]],
				['rejects-valid-syntax', MEMBER_LINE_BREAK_WITNESSES]
			],
			($) => seq('{', field('members', optional($.object_type_content)), '}')
		),
		property_signature: reauthored('misreads-valid-syntax', SIGNATURE_LINE_BREAK_WITNESSES, ($, original) => edit(original, typeAfterMemberName($))),
		_member_type_annotation: vocabulary(($) => choice($.type_annotation, $._after_member_name)),

		_for_header: reauthored('accepts-invalid-syntax', FOR_BINDING_INITIALIZER_WITNESSES, ($, original) =>
			edit(original, { 1: choice(original.members[1].members[0], field('left', $.for_declaration)) })
		),
		for_declaration: vocabulary(($) =>
			choice(
				edit(copy.base('for_header_arm1'), { 1: $.for_binding, 2: blank() }),
				edit(copy.base('for_header_arm2'), { 1: $.for_binding, 2: field('terminator') }, { '2/0/0': alias('automatic_semicolon') }),
				edit(copy.base('for_header_arm3'), { 0: () => seq(optional(field('await', 'await')), 'using'), 1: $.for_binding, 2: field('terminator') }, { '2/0/0': alias('automatic_semicolon') })
			)
		),
		for_binding: vocabulary(() => field('name', copy.base('for_header_arm2', { path: '1/0', name: '_for_binding_name' }))),

		object_type_content: vocabulary(($) => {
			const LEAD = () => choice(',', ';');
			const SEP = () => choice(',', ';', $._automatic_semicolon);
			const LAST = () => choice(',', ';', $._automatic_semicolon, $._type_member_automatic_semicolon);
			const member = choice(
				$.property_signature,
				$.call_signature,
				$.construct_signature,
				$.index_signature,
				$.method_signature
			);
			return seq(optional(LEAD()), field('item', member), repeat(seq(SEP(), field('item', member))), optional(LAST()));
		})
	},
	renderAs: ($) => ({
		html_comment: /(<!--|-->)[^\n\u2028\u2029]*/,
		jsx_text: /[^{}<>]+/,
		_template_chars: token.immediate(/(?:[^`\\$]|\$+[^`\\${])+\$*|\$+/),
		_automatic_semicolon: string('\n'),
		_out_modifier: alias(string('out'), $.out_modifier),
		_type_member_automatic_semicolon: alias(string('\n'), $.automatic_semicolon),
		_function_signature_automatic_semicolon: string('\n')
	}),
	reparseHosts: {
		hosts: {
			expression: 'let _ = $r;',
			type: 'type _X = $r;',
			pattern: 'let $r = null;',
			declaration: '$r',
			statement: '$r',
			formal_parameters: 'function _f$r {}',
			required_parameter: 'function _f($r) {}',
			arguments: '_f$r;',
			type_parameters: 'function _f$r() {}',
			variable_declarator: 'let $r;',
			type_annotation: 'let _$r;',
			class_body: 'class _C $r',
			property_signature: 'interface _I { $r }',
			index_signature: 'type _T = { $r }',
			interface_body: 'interface _I $r',
			decorator_call_expression: '@$r\nclass _W {}',
			rest_pattern: 'const [$r] = [];',
			lhs_expression: '($r = null);'
		}
	},
}));
