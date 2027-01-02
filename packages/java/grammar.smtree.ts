/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import base from './base.ts';
import resolutions from './.smtree/resolutions.json' with { type: 'json' };
import type { ReplacingFn } from '@semmetree/model/transform';
import type { ChoiceRule, FieldRule, GrammarRule, SymbolRule } from '@semmetree/model/grammar-json';
import { blockCommentEnd, blockCommentText } from '../codegen/src/dsl/shared-comments.ts';
import { decimalExponent } from '../codegen/src/dsl/shared-numbers.ts';
import { sharedPunctuation } from '../codegen/src/dsl/shared-punctuation.ts';
import { alias, arm, copy, edit, enrich, field, match, narrow, prec, preference, reauthored, token, variant, vocabulary, wire } from '../codegen/src/dsl/dsl-authoring.ts';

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

const orVoid = ($: Parameters<ReplacingFn>[0], type: Parameters<ReplacingFn>[1]) => choice(type, $.void_type);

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

const MODULE_IMPORT_WITNESSES = [
	{ text: 'import module java.base;\n', form: ['import', 'module', { symbol: '_name' }, ';'], kind: 'program' }
] as const;

const PARENTHESIZED_TARGET_WITNESSES = [
	{ text: 'class C { void f() { int x; (x) = 1; } }\n', form: [{ symbol: 'parenthesized_expression' }, '=', { symbol: 'expression' }], kind: 'assignment_expression' }
] as const;

const TRANSITIVE_MODULE_WITNESSES = [
	{ text: 'module m { requires transitive; }\n', form: ['requires', 'transitive', ';'], kind: 'requires_module_directive' }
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
		form: ['0x1p01'],
		kind: 'hex_floating_point_literal'
	},
	{
		text: 'class C { double d = 0x1p1__0; }\n',
		form: ['0x1p1__0'],
		kind: 'hex_floating_point_literal'
	},
	{
		text: 'class C { double d = 0x1__2p0; }\n',
		form: ['0x1__2p0'],
		kind: 'hex_floating_point_literal'
	}
] as const;

const digitsWitness = (text: string, kind: string) => ({ text: `class C { Object o = ${text}; }\n`, form: [text], kind }) as const;

const OCTAL_PREFIX_WITNESSES = [
	{
		text: 'class C { Object o = 0o17; }\n',
		form: ['0o', '17'],
		kind: 'octal_integer_literal',
		production: 'JLS 3.10.1 OctalNumeral: `0` [Underscores] OctalDigits. `0o` is no prefix in Java'
	}
] as const;

const DIGITS = /[0-9]+(_+[0-9]+)*/;

const integerSuffix = () => field('suffix', optional(choice('l', 'L')));

const floatSuffix = () => choice('f', 'F', 'd', 'D');

const ESCAPE_PRODUCTION =
	'JLS 3.10.7 EscapeSequence: `\\` with one of `b s t n f r " \' \\`, an OctalEscape or a LineTerminator; JLS 3.3 UnicodeEscape: `\\` u {u} and four hex digits. javac refuses every other character behind the backslash';

const SIMPLE_ESCAPE = /[bstnfr"'\\]/;
const OCTAL_ESCAPE = /[0-3][0-7]{0,2}|[4-7][0-7]?/;
const UNICODE_ESCAPE = /u+[0-9a-fA-F]{4}/;

const escapeWitness = (text: string, form: readonly string[]) => ({ text, form, kind: 'escape_sequence', production: ESCAPE_PRODUCTION }) as const;

const ESCAPE_WITNESSES = [
	escapeWitness('class C { String s = "\\q"; }\n', ['\\', 'q']),
	escapeWitness('class C { String s = "\\x41"; }\n', ['\\', 'x41']),
	escapeWitness('class C { String s = "\\u{41}"; }\n', ['\\', 'u{41}'])
] as const;

const UNICODE_ESCAPE_WITNESSES = [{ text: 'class C { String s = "\\uu0041"; }\n', form: ['\\', 'uu0041'], kind: 'escape_sequence' }] as const;

const LINE_BREAK_ESCAPE_WITNESSES = [
	{
		text: 'class C { String s = "a\\\nb"; }\n',
		form: ['"', { symbol: 'string_fragment' }, { symbol: 'escape_sequence' }, { symbol: 'string_fragment' }, '"'],
		kind: 'string_literal',
		production: 'JLS 3.10.7: an escaped line terminator stands only in a text block'
	}
] as const;

const TEXT_BLOCK_ESCAPE_WITNESSES = [
	{
		text: 'class C { String s = """\n \\q"""; }\n',
		form: ['"""', '\\', 'q', '"""'],
		kind: 'string_literal',
		production: ESCAPE_PRODUCTION
	}
] as const;

const CHARACTER_WITNESSES = [
	{
		text: "class C { char c = 'ab'; char d; }\n",
		form: ["'", 'a', 'b', "'"],
		kind: 'character_literal',
		production: "JLS 3.10.4 CharacterLiteral: `'` SingleCharacter `'` | `'` EscapeSequence `'`"
	}
] as const;

const ASSERT_GAP = [
	{
		text: 'class C { void f() { assert a : b; } }\n',
		form: ['assert', { symbol: 'expression' }, ':', { symbol: 'expression' }, ';'],
		kind: 'assert_statement',
		meaning:
			'JLS 14.10: the detail message is an optional part of one assert statement (javac: JCAssert.detail, null without it). Upstream writes the statement twice, once for each case.'
	}
] as const;

const STATEMENT_EXPRESSION_PRODUCTION =
	'JLS 14.8 ExpressionStatement: StatementExpression `;`; StatementExpression: Assignment | PreIncrementExpression | PreDecrementExpression | PostIncrementExpression | PostDecrementExpression | MethodInvocation | ClassInstanceCreationExpression';

const EXPRESSION_STATEMENT_WITNESSES = [
	{ text: 'class C { void f() { x; } }\n', form: [{ symbol: 'expression' }, ';'], kind: 'expression_statement', production: STATEMENT_EXPRESSION_PRODUCTION }
] as const;

const FOR_PRODUCTION =
	'JLS 14.14.1 BasicForStatement: `for` `(` [ForInit] `;` [Expression] `;` [ForUpdate] `)` Statement; ForInit: StatementExpressionList | LocalVariableDeclaration; ForUpdate: StatementExpressionList';

const FOR_INIT_WITNESSES = [
	{ text: 'class C { void f() { for (x; ; ) ; } }\n', form: ['for', '(', { symbol: 'expression' }, ';', ';', ')', { symbol: 'statement' }], kind: 'for_statement', production: FOR_PRODUCTION }
] as const;

const FOR_UPDATE_WITNESSES = [
	{ text: 'class C { void f() { for (; ; x) ; } }\n', form: ['for', '(', ';', ';', { symbol: 'expression' }, ')', { symbol: 'statement' }], kind: 'for_statement', production: FOR_PRODUCTION }
] as const;

const SWITCH_MEANING =
	'JLS 14.11 and 15.28: a switch statement runs the statements of its cases, and a switch expression gives a value. After an arrow the first holds a statement and the second the value itself, as javac holds them (SwitchTree, SwitchExpressionTree, and CaseTree.getBody). Upstream reads both as one switch whose arrows hold statements.';

const SWITCH_STATEMENT_WITNESSES = [
	{ text: 'class C { void f() { switch (x) { case 1 -> g(); } } }\n', form: [{ symbol: 'switch_expression' }], kind: 'statement', meaning: SWITCH_MEANING }
] as const;

const SWITCH_EXPRESSION_WITNESSES = [
	{
		text: 'class C { int f() { return switch (x) { case 1 -> 2; default -> 3; }; } }\n',
		form: ['switch', { symbol: 'parenthesized_expression' }, { symbol: 'switch_block' }],
		kind: 'switch_expression',
		meaning: SWITCH_MEANING
	}
] as const;

const EMPTY_STATEMENT_GAP = [
	{
		text: 'class C { void f() { ; } }\n',
		form: [';'],
		kind: 'statement',
		meaning: 'JLS 14.6 EmptyStatement: `;`. It is a statement of its own (javac: JCSkip), as in `for (;;) ;`. Upstream reads a bare token, which has no kind and so no builder.'
	}
] as const;

const CASE_LABEL_GAP = [
	{
		text: 'class C { void f() { switch (x) { case 1: case 2: g(); } } }\n',
		form: [{ symbol: 'switch_label' }, ':', { symbol: 'switch_label' }, ':', { symbol: 'statement' }],
		kind: 'switch_block_statement_group',
		meaning:
			'javac holds a CaseTree for each `case ... :`, so `case 1: case 2: g();` is two cases, the first with no statements. Upstream\'s rule gives one group several labels, while its parser ends the group at the first and reads two.'
	}
] as const;

const SWITCH_LABEL_WITNESSES = [
	{
		text: 'class C { int f(Object o) { return switch (o) { case A a, B b -> 1; default -> 2; }; } }\n',
		form: ['case', { symbol: 'pattern' }, ',', { symbol: 'pattern' }],
		kind: 'switch_label'
	}
] as const;

const DEFAULT_LABEL_MISREAD = [
	{
		text: 'class C { int f(Object o) { return switch (o) { case null, default -> 2; }; } }\n',
		form: ['default'],
		kind: 'switch_label',
		nodeText: 'default'
	}
] as const;

const PACKAGE_PRODUCTION =
	'JLS 7.3 CompilationUnit: [PackageDeclaration] {ImportDeclaration} {TopLevelClassOrInterfaceDeclaration}. A file has one package declaration at most, before everything else, where upstream reads one as a statement';

const PACKAGE_WITNESSES = [
	{ text: 'class C { void f() { package a; } }\n', form: [{ symbol: 'package_declaration' }], kind: 'declaration', production: PACKAGE_PRODUCTION },
	{ text: 'import x.Y;\nimport x.Z;\nclass D { void f() { g(); } }\npackage a;\n', form: [{ symbol: 'package_declaration' }], kind: 'declaration', production: PACKAGE_PRODUCTION }
] as const;

const WILDCARD_BOUND_GAP = [
	{
		text: 'class C { List<? super A> a; }\n',
		form: ['?', { symbol: 'super' }, { symbol: '_type' }],
		kind: 'wildcard',
		meaning:
			'JLS 4.5.1: `extends` gives a wildcard its upper bound and `super` its lower bound (javac: JCWildcard with its TypeBoundKind). Upstream holds the first as a bare type and the second as the expression `super` beside a type.'
	}
] as const;

const VARIADIC_PARAMETER_PRODUCTION =
	'JLS 8.4.1 VariableArityParameter: {VariableModifier} UnannType {Annotation} `...` Identifier. The annotations stand before the `...`, and nothing follows the name';

const VARIADIC_ANNOTATION_WITNESSES = [
	{ text: 'class C { void f(String @A ... xs) { } }\n', form: [{ symbol: '_unannotated_type' }, { symbol: '_annotation' }, '...', { symbol: 'identifier' }], kind: 'spread_parameter' }
] as const;

const VARIADIC_PARAMETER_WITNESSES = [
	{
		text: 'class C { void f(String... @A xs) { } }\n',
		form: [{ symbol: '_unannotated_type' }, '...', { symbol: '_annotation' }, { symbol: 'variable_declarator' }],
		kind: 'spread_parameter',
		production: VARIADIC_PARAMETER_PRODUCTION
	},
	{
		text: 'class C { void f(int... x = 3) { } }\n',
		form: [{ symbol: '_unannotated_type' }, '...', { symbol: 'variable_declarator' }],
		kind: 'spread_parameter',
		production: VARIADIC_PARAMETER_PRODUCTION
	}
] as const;

const RECORD_COMPONENT_WITNESSES = [
	{
		text: 'class C { int f(Object o) { return switch (o) { case P(final int a) -> a; default -> 0; }; } }\n',
		form: ['final', { symbol: '_unannotated_type' }, { symbol: 'identifier' }],
		kind: 'record_pattern_component'
	},
	{
		text: 'class C { int f(Object o) { return switch (o) { case P(@A int a) -> a; default -> 0; }; } }\n',
		form: [{ symbol: 'annotated_type' }, { symbol: 'identifier' }],
		kind: 'record_pattern_component'
	}
] as const;

const RECORD_COMPONENT_GAP = [
	{
		text: 'class C { int f(Object o) { return switch (o) { case P(int a) -> a; default -> 0; }; } }\n',
		form: [{ symbol: '_unannotated_type' }, { symbol: 'identifier' }],
		kind: 'record_pattern_component',
		meaning:
			'JLS 14.30.1: a record pattern holds patterns, so `int a` in it is the type pattern that it is after `case` (javac: JCRecordPattern.nested, a list of JCPattern). Upstream inlines its own copy of the type pattern there.'
	}
] as const;

const RECEIVER_GAP = [
	{
		text: 'class A { class B { class C { C(B A.B.this) { } } } }\n',
		form: [{ symbol: '_unannotated_type' }, { symbol: 'identifier' }, '.', { symbol: 'identifier' }, '.', { symbol: 'this' }],
		kind: 'receiver_parameter',
		meaning:
			'JLS 8.4: the receiver of an inner class\'s constructor is `this` qualified by the name of the class around it, as in the expression `A.B.this`. javac holds the qualifier as one name (JCVariableDecl.nameexpr), which upstream spells as identifiers and dots.'
	}
] as const;

const CONSTRUCTOR_PROLOGUE_WITNESSES = [
	{
		text: 'class C { C(int x) { int y = x; this(); } }\n',
		form: ['{', { symbol: 'statement' }, { symbol: 'explicit_constructor_invocation' }, '}'],
		kind: 'constructor_body'
	}
] as const;

const QUALIFIED_CONSTRUCTOR_GAP = [
	{
		text: 'class A { class B { } class C extends B { C(A a) { a.super(); } } }\n',
		form: [{ symbol: 'primary_expression' }, '.', { symbol: 'super' }, { symbol: 'argument_list' }, ';'],
		kind: 'explicit_constructor_invocation',
		meaning:
			'JLS 8.8.7.1: `a.super(…)` calls the constructor that is reached through the enclosing instance `a` (javac: a JCMethodInvocation whose method is the JCFieldAccess `a.super`), as `a.f(…)` calls the method reached through `a`. Upstream puts the instance beside the arguments.'
	}
] as const;

const RECEIVER_LIST_WITNESSES = [
	{
		text: 'class C { void f(C this,) { } }\n',
		form: ['(', { symbol: 'receiver_parameter' }, ',', ')'],
		kind: 'formal_parameters',
		production: 'JLS 8.4 MethodDeclarator: a comma after the receiver stands before the first parameter, and javac refuses one with nothing behind it'
	}
] as const;

const RECEIVER_OWNER_PRODUCTION =
	'JLS 8.4 and 8.8: a receiver stands only in the header of a method or a constructor. RecordHeader (8.10) and LambdaParameters (15.27.1) have none, and javac refuses it there';

const RECORD_RECEIVER_WITNESSES = [
	{
		text: 'record R(R this) { }\n',
		form: ['record', { symbol: 'identifier' }, { symbol: 'formal_parameters' }, { symbol: 'class_body' }],
		kind: 'record_declaration',
		production: RECEIVER_OWNER_PRODUCTION
	}
] as const;

const LAMBDA_RECEIVER_WITNESSES = [
	{
		text: 'class C { F f = (C this) -> 1; }\n',
		form: [{ symbol: 'formal_parameters' }, '->', { symbol: 'expression' }],
		kind: 'lambda_expression',
		production: RECEIVER_OWNER_PRODUCTION
	}
] as const;

const parametersWithoutReceiver = () =>
	edit(copy('formal_parameters', { name: '_formal_parameters_without_receiver' }), {
		'elements:': edit(copy('formal_parameters_elements', { name: '_formal_parameters_elements_without_receiver' }), { 'item:': narrow.except(match('receiver_parameter')) })
	});

const ARRAY_TYPE_GAP = [
	{
		text: 'class C { int[][] a; }\n',
		form: [{ symbol: '_unannotated_type' }, { symbol: 'dimensions' }],
		kind: 'array_type',
		meaning:
			'JLS 10.1: `int[][]` is an array whose component type is the array `int[]`, and javac nests a JCArrayTypeTree for each `[]`. Upstream reads one array type with a run of brackets, which a node cannot count.'
	}
] as const;

const DIMENSIONS_GAP = [
	{
		text: 'class C { int a[][]; }\n',
		form: ['[', ']', '[', ']'],
		kind: 'dimensions',
		meaning:
			'JLS 4.3 Dims: {Annotation} `[` `]` {{Annotation} `[` `]`}: each pair of brackets is a dimension with annotations of its own. Upstream holds the annotations of all of them in one list and the brackets as bare tokens, so neither their number nor the bracket an annotation belongs to can be read.'
	}
] as const;

const INTERSECTION_CAST_GAP = [
	{
		text: 'class C { Object o = (A & B) x; }\n',
		form: ['(', { symbol: '_type' }, '&', { symbol: '_type' }, ')', { symbol: 'primary_expression' }],
		kind: 'cast_expression',
		meaning:
			'JLS 15.16 and 4.9: a cast converts to one type, and `A & B` is one, an intersection type (javac: JCTypeCast.clazz holds a JCTypeIntersection). Upstream spells its members beside the parentheses.'
	}
] as const;

const UNION_TYPE_GAP = [
	{
		text: 'class C { void f() { try { } catch (A | B e) { } } }\n',
		form: [{ symbol: '_unannotated_type' }, '|', { symbol: '_unannotated_type' }],
		kind: 'catch_type',
		meaning:
			'JLS 14.20 CatchType: UnannClassType {`|` ClassType}. `A | B` is one type, a union, and a type alone is that type (javac: JCVariableDecl.vartype holds a JCTypeUnion, or the type). Upstream wraps both in one kind, so a type alone reads as a union of one.'
	}
] as const;

const ANNOTATED_TYPE_NAME_GAP = [
	{
		text: 'class C { a.@A B b; }\n',
		form: [{ symbol: 'identifier' }, '.', { symbol: '_annotation' }, { symbol: 'identifier' }],
		kind: 'scoped_type_identifier',
		meaning:
			'JLS 4.3 ClassType: PackageName `.` {Annotation} TypeIdentifier. The annotation belongs to the type it precedes, `@A B`, as in the annotated type `@A B` alone (javac: JCFieldAccess.selected `a`, under a JCAnnotatedType). Upstream holds it beside the qualifier.'
	}
] as const;

const FOR_VARIABLE_GAP = [
	{
		text: 'class C { void f() { for (final int x : xs) ; } }\n',
		form: ['for', '(', { symbol: 'modifiers' }, { symbol: '_unannotated_type' }, { symbol: '_variable_declarator_id' }, ':', { symbol: 'expression' }, ')', { symbol: 'statement' }],
		kind: 'enhanced_for_statement',
		meaning:
			'JLS 14.14.2 EnhancedForStatement: `for` `(` LocalVariableDeclaration `:` Expression `)` Statement. What the loop declares is one variable, with its modifiers, type and name (javac: JCEnhancedForLoop.var), which upstream spells out in the loop itself.'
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

type Symbols = Readonly<Record<string, SymbolRule<string>>>;

const statementExpressions = ($: Symbols, list: GrammarRule, name: string) =>
	edit(list, { 0: field(name, $._statement_expression), '1/0/1': field(name, $._statement_expression) });

const commaSeparated = (item: GrammarRule) => seq(item, repeat(seq(',', item)));

const typeArguments = ($: Symbols) => field('type_arguments', alias($._non_empty_type_arguments, $.type_arguments));
const optionalTypeArguments = ($: Symbols) => optional(alias($._non_empty_type_arguments, $.type_arguments));

export default grammar(enrich(base), wire({
	resolutions,
	supertypes: ($, previous) => [...(previous ?? []), $._statement_expression, $.switch_label, $.catch_type],
	reserved: { global: reauthored('accepts-invalid-syntax', RESERVED_WORD_WITNESSES, () => [...RESERVED_WORDS]) },
	layout: { lineMayEndAfter: [';', ',', ')', ']'] },
	options: {
		indent: preference('    '),
		body: { before: preference('indent'), after: preference('dedent') },
		gap: { separator: preference('newline') },
		_: {
			...sharedPunctuation,
			'"@"/after': preference('tight'),
			'"["/before': preference('tight'),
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
		hex_integer_literal: { 'radix_prefix:': preference('0x') },
		binary_integer_literal: { 'radix_prefix:': preference('0b') },
		decimal_floating_point_literal_point: { 'marker:': preference('e') },
		decimal_floating_point_literal_leading_point: { 'marker:': preference('e') },
		decimal_floating_point_literal_scientific: { 'marker:': preference('e') },
		package_declaration: { after: preference('newline') },
		enum_constants: { '_/separator/","/after': preference('newline') },
		switch_block_statement_group: { '":"/before': preference('tight'), '":"/after': preference('newline') },
		type_parameters: { '"<"/after': preference('tight'), '">"/before': preference('tight') },
		ternary_expression: { '"?"/after': preference('space'), '":"/after': preference('space') },
		binary_expression: { 'operator:/after': preference('space') },
		variable_declarator: { '"="/after': preference('space') },
		assignment_expression: { 'operator:/after': preference('space') },
		lambda_expression: { '"->"/after': preference('space') },
		switch_expression_rule: { '"->"/after': preference('space') },
		switch_statement_rule: { '"->"/after': preference('space') },
		return_statement: { '"return"/after': preference('space') },
		cast_expression: { '")"/after': preference('space') },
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
			'switch_expression_block/content:/separator': 'gap/separator',
			'switch_statement_block/content:/separator': 'gap/separator',
			'switch_block_statement_group/statements:/separator': 'gap/separator',
			'block/"{"/after': 'body/before',
			'block/"}"/before': 'body/after',
			'module_body/"{"/after': 'body/before',
			'module_body/"}"/before': 'body/after',
			'module_body/module_directives:/separator': 'gap/separator',
			'class_body/"{"/after': 'body/before',
			'class_body/"}"/before': 'body/after',
			'switch_expression_block/"{"/after': 'body/before',
			'switch_expression_block/"}"/before': 'body/after',
			'switch_statement_block/"{"/after': 'body/before',
			'switch_statement_block/"}"/before': 'body/after',
			'block/statements:/separator': 'gap/separator',
			'program/toplevel_statements:/separator': 'gap/separator',
			'class_body/class_body_declarations:/separator': 'gap/separator'
		}
	},
	expectDiagnostics: {
		'union-slot-routed-repeated': ['annotation_argument_list']
	},
	reparseHosts: {
		hosts: {
			expression: 'class _H { Object _r = $r; }'
		}
	},
	edits: {
		block_comment: { '0/1': blockCommentText, '0/2': blockCommentEnd },
		_element_value: { '(element_value_array_initializer)': arm.default },
		_method_header: { '1/0': orVoid, '3/0': field('thrown') },
		_class_body_declaration: { '";"': ($) => $.empty_statement },
		_variable_initializer: { '(array_initializer)': arm.default },
		annotation_type_body: { 'elements:/0/(_kw_semi)': ($) => $.empty_statement },
		array_creation_expression: { '3/0': variant('sized'), '3/1': variant('initialized') },
		array_creation_expression_sized: { '3/0': ($) => field('lengths', repeat1($.dimensions_expr)) },
		case_label: { 0: variant('constant', { default: true }), 1: variant('pattern') },
		catch_clause: { 2: field('parameter') },
		catch_formal_parameter: { 1: field('type') },
		character_literal: { 0: variant('plain', { default: true }), 1: variant('escaped'), '1/0': variant('simple', { default: true }), '1/1': variant('octal'), '1/2': variant('unicode_fixed') },
		class_literal: { 0: ($) => field('type', orVoid($, $._unannotated_type)) },
		finally_clause: { 1: field('body') },
		generic_type: { 0: field('type') },
		package_declaration: { 0: field('attributes'), 2: field('name') },
		primary_expression: { 2: ($, original) => choice(original, $.qualified_this) },
		interface_body: { 'elements:/0/(_kw_semi)': ($) => $.empty_statement },
		method_invocation: [{ '0/0': ($, original) => (original as FieldRule).content, '0/1': variant('member') }, { 0: field('callee') }],
		method_invocation_member: { '0/0': orQualifiedSuper, 2: blank(), 'type_arguments:': optionalTypeArguments },
		method_reference: { 0: ($, objects) => field('object', orQualifiedSuper($, objects)), 2: ($) => optional(typeArguments($)), 3: field('name') },
		explicit_constructor_invocation: { 0: variant('unqualified'), 1: variant('qualified') },
		decimal_floating_point_literal: { 0: variant('point', { default: true }), 1: variant('leading_point'), 2: variant('scientific'), 3: variant('suffixed') },
		escape_sequence: { 0: variant('simple', { default: true }), 1: variant('octal'), 2: variant('unicode_fixed'), 3: variant('line_break') },
		for_statement: [{ '2/0': ($, original) => (original as FieldRule).content, '2/1': variant('expressions') }, { 2: field('initializers') }],
		object_creation_expression: { 1: variant('qualified') },
		record_pattern: { 0: field('type'), 1: field('arguments') },
		resource: { 0: variant('declaration') },
		scoped_type_identifier: { 0: field('qualifier') },
		statement: { '(expression_statement)': arm.default },
		static_initializer: { 1: field('body') },
		string_literal: { 0: variant('line', { default: true }), 1: variant('text_block') },
		switch_statement_rule: { 'body:/(expression_statement)': arm.default },
		synchronized_statement: { 1: field('value') },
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
		_statement_expression: vocabulary(($) => choice($.method_invocation, $.object_creation_expression, $.assignment_expression, $.update_expression)),
		expression_statement: reauthored('accepts-invalid-syntax', EXPRESSION_STATEMENT_WITNESSES, ($, original) => edit(original, { 'expression:': $._statement_expression })),
		_for_statement_optional1: reauthored('accepts-invalid-syntax', FOR_INIT_WITNESSES, ($, original) => statementExpressions($, original, 'init')),
		_for_statement_optional2: reauthored('accepts-invalid-syntax', FOR_UPDATE_WITNESSES, ($, original) => statementExpressions($, original, 'update')),
		statement: reauthored('semantic-gap', [...SWITCH_STATEMENT_WITNESSES, ...EMPTY_STATEMENT_GAP], ($, original) =>
			edit(original, { '(switch_expression)': $.switch_statement, '";"': $.empty_statement })
		),
		empty_statement: vocabulary(() => ';'),
		switch_expression: reauthored('semantic-gap', SWITCH_EXPRESSION_WITNESSES, ($, original) => {
			const [keyword, selector] = original.members;
			return seq(keyword, field('value', selector.content), field('body', $.switch_expression_block));
		}),
		switch_statement: vocabulary(($) => edit(copy('switch_expression', { name: 'switch_statement' }), { 'body:': $.switch_statement_block })),
		switch_expression_block: vocabulary(($) => edit(copy('switch_block', { name: 'switch_expression_block' }), { '1/1': repeat($.switch_expression_rule) })),
		switch_statement_block: vocabulary(($) => edit(copy('switch_block', { name: 'switch_statement_block' }), { '1/1': repeat($.switch_statement_rule) })),
		switch_expression_rule: vocabulary(($) =>
			seq(field('switch_label', $.switch_label), '->', choice(seq(field('body', $.expression), ';'), field('body', choice($.throw_statement, $.block))))
		),
		switch_statement_rule: vocabulary(($) => seq(field('switch_label', $.switch_label), '->', field('body', choice($.expression_statement, $.throw_statement, $.block)))),
		switch_block_statement_group: reauthored('semantic-gap', CASE_LABEL_GAP, ($, original) => {
			const [, statements] = original.content.members;
			return prec.left(seq(field('switch_label', $.switch_label), ':', statements));
		}),
		switch_label: reauthored(
			[
				['rejects-valid-syntax', SWITCH_LABEL_WITNESSES],
				['misreads-valid-syntax', DEFAULT_LABEL_MISREAD]
			],
			($) => choice($.case_label, $.default_case_label)
		),
		case_label: vocabulary(($) =>
			choice(
				seq('case', commaSeparated(field('labels', $.expression)), optional($._case_label_optional1)),
				seq('case', commaSeparated(field('labels', $.pattern)), optional(field('guard', $.guard)))
			)
		),
		_case_label_optional1: vocabulary(($) => seq(',', field('default_label', $.default_case_label))),
		default_case_label: vocabulary(() => 'default'),
		program: reauthored('accepts-invalid-syntax', PACKAGE_WITNESSES, ($, original) => seq(optional(field('package', $.package_declaration)), original)),
		declaration: reauthored(
			[
				['accepts-invalid-syntax', PACKAGE_WITNESSES],
				['rejects-valid-syntax', MODULE_IMPORT_WITNESSES]
			],
			($, original) => edit(original, { '.': narrow.except(match('package_declaration')) }, { '.': (_$, declarations) => choice(...(declarations as ChoiceRule).members, $.module_import_declaration) })
		),
		assignment_expression: reauthored('rejects-valid-syntax', PARENTHESIZED_TARGET_WITNESSES, ($, original) =>
			edit(original, { 'left:': (_$, targets) => choice(...(targets as ChoiceRule).members, $.parenthesized_expression) })
		),
		requires_module_directive: reauthored('rejects-valid-syntax', TRANSITIVE_MODULE_WITNESSES, ($, original) => edit(original, { 'module:': choice($._name, alias('transitive', $.identifier)) })),
		module_import_declaration: vocabulary(($) => seq('import', 'module', field('argument', $._name), ';')),
		wildcard: reauthored('semantic-gap', WILDCARD_BOUND_GAP, ($, original) => {
			const [annotations, mark] = original.members;
			return seq(annotations, mark, optional(alias($._wildcard_bound, $.wildcard_bound)));
		}),
		_wildcard_bound: vocabulary(($) => choice(seq('extends', field('upper_bound', $._type)), seq('super', field('lower_bound', $._type)))),
		spread_parameter: reauthored(
			[
				['rejects-valid-syntax', VARIADIC_ANNOTATION_WITNESSES],
				['accepts-invalid-syntax', VARIADIC_PARAMETER_WITNESSES]
			],
			($, original) => {
				const [modifiers, type, dots, annotations] = original.members;
				return seq(modifiers, type, annotations, dots, field('name', $.identifier));
			}
		),
		record_pattern_component: reauthored(
			[
				['semantic-gap', RECORD_COMPONENT_GAP],
				['rejects-valid-syntax', RECORD_COMPONENT_WITNESSES]
			],
			($) => choice($.underscore_pattern, $.type_pattern)
		),
		constructor_body: reauthored('rejects-valid-syntax', CONSTRUCTOR_PROLOGUE_WITNESSES, ($) =>
			seq('{', repeat(field('statements', choice($.explicit_constructor_invocation, $.statement))), '}')
		),
		explicit_constructor_invocation: reauthored('semantic-gap', QUALIFIED_CONSTRUCTOR_GAP, ($) =>
			choice(
				seq(optional(typeArguments($)), field('constructor', choice($.this, $.super)), field('arguments', $.argument_list), ';'),
				seq(field('callee', $.qualified_super_constructor), field('arguments', $.argument_list), ';')
			)
		),
		qualified_super_constructor: vocabulary(($) => seq(field('object', $.primary_expression), '.', optional(typeArguments($)), field('constructor', $.super))),
		formal_parameters: reauthored('accepts-invalid-syntax', RECEIVER_LIST_WITNESSES, ($) => seq('(', optional(field('elements', $.formal_parameters_elements)), ')')),
		formal_parameters_elements: vocabulary(($) => commaSeparated(field('item', choice($.receiver_parameter, $.formal_parameter, $.spread_parameter)))),
		record_declaration: reauthored('accepts-invalid-syntax', RECORD_RECEIVER_WITNESSES, ($, original) => edit(original, { 'parameters:': parametersWithoutReceiver() })),
		lambda_expression: reauthored('accepts-invalid-syntax', LAMBDA_RECEIVER_WITNESSES, ($, original) =>
			edit(original, { 'parameters:/(formal_parameters)': parametersWithoutReceiver() })
		),
		receiver_parameter: reauthored('semantic-gap', RECEIVER_GAP, ($, original) => {
			const [annotations, type, , receiver] = original.members;
			return seq(annotations, type, optional($._receiver_parameter_optional1), receiver);
		}),
		_receiver_parameter_optional1: vocabulary(($) => seq(field('qualifier', choice($.identifier, $.scoped_identifier)), '.')),
		array_type: reauthored('semantic-gap', ARRAY_TYPE_GAP, ($, original) => {
			const [element] = original.members;
			return seq(element, field('annotations', repeat($._annotation)), '[', ']');
		}),
		dimensions: reauthored('semantic-gap', DIMENSIONS_GAP, ($) => prec.right(repeat1($.dimension))),
		dimension: vocabulary(($) => seq(field('annotations', repeat($._annotation)), '[', ']')),
		scoped_type_identifier: reauthored('semantic-gap', ANNOTATED_TYPE_NAME_GAP, ($, original) => {
			const [qualifier, dot, , name] = original.members;
			return seq(qualifier, dot, field('name', choice(name.content, alias($._annotated_type_name, $.annotated_type))));
		}),
		_annotated_type_name: vocabulary(($) => edit(copy('annotated_type', { name: '_annotated_type_name' }), { 'unannotated_type:': $.identifier })),
		enhanced_for_statement: reauthored('semantic-gap', FOR_VARIABLE_GAP, ($, original) => {
			const [keyword, open, , , , colon, value, close, body] = original.members;
			return seq(keyword, open, field('variable', $.enhanced_for_variable), colon, value, close, body);
		}),
		enhanced_for_variable: vocabulary(($) => seq(optional(field('modifiers', $.modifiers)), field('type', $._unannotated_type), $._variable_declarator_id)),
		cast_expression: reauthored(
			[
				['misreads-valid-syntax', CAST_MISREAD],
				['rejects-valid-syntax', CAST_OPERAND_REJECTED],
				['semantic-gap', INTERSECTION_CAST_GAP]
			],
			($, original) => {
				const [open, , close] = original.content.members[1].members;
				return prec(
					original.value,
					prec.dynamic(
						-1,
						seq(
							open,
							field('type', choice($._type, $.intersection_type)),
							close,
							field('value', choice($.primary_expression, $.unary_expression, $.update_expression, $.cast_expression, $.switch_expression, $.lambda_expression))
						)
					)
				);
			}
		),
		intersection_type: vocabulary(($) => seq(field('types', $._type), repeat1(seq('&', field('types', $._type))))),
		catch_type: reauthored('semantic-gap', UNION_TYPE_GAP, ($) => choice($._unannotated_type, $.union_type)),
		union_type: vocabulary(($) => seq(field('types', $._unannotated_type), repeat1(seq('|', field('types', $._unannotated_type))))),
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
			const [keyword, forms, type, args] = original.content.members;
			const [annotations] = forms.members[0].members;
			return prec.right(original.value, seq(keyword, optional(typeArguments($)), annotations, type, args, optional(field('body', $.class_body))));
		}),
		_non_empty_type_arguments: vocabulary(($) => edit(copy('type_arguments', { name: '_non_empty_type_arguments' }), { 1: $._type_arguments_optional1 })),
		_simple_type: reauthored('accepts-invalid-syntax', VOID_TYPE_WITNESSES, ($, original) => {
			const [, ...types] = original.members;
			return choice(...types);
		}),
		decimal_integer_literal: reauthored('rejects-valid-syntax', [digitsWitness('1__0', 'decimal_integer_literal')], () =>
			token(seq(/0|[1-9][0-9]*(_+[0-9]+)*/, integerSuffix()))
		),
		hex_integer_literal: reauthored('rejects-valid-syntax', [digitsWitness('0x1__2', 'hex_integer_literal')], () =>
			token(seq(field('radix_prefix', choice('0x', '0X')), /[0-9a-fA-F]+(_+[0-9a-fA-F]+)*/, integerSuffix()))
		),
		octal_integer_literal: reauthored(
			[
				['rejects-valid-syntax', [digitsWitness('0_7', 'octal_integer_literal'), digitsWitness('01__7', 'octal_integer_literal')]],
				['accepts-invalid-syntax', OCTAL_PREFIX_WITNESSES]
			],
			() => token(seq('0', /_*[0-7]+(_+[0-7]+)*/, integerSuffix()))
		),
		binary_integer_literal: reauthored('rejects-valid-syntax', [digitsWitness('0b1__0', 'binary_integer_literal')], () =>
			token(seq(field('radix_prefix', choice('0b', '0B')), /[01]+(_+[01]+)*/, integerSuffix()))
		),
		decimal_floating_point_literal: reauthored(
			'rejects-valid-syntax',
			[
				digitsWitness('1__0.5', 'decimal_floating_point_literal'),
				digitsWitness('1e1__0', 'decimal_floating_point_literal'),
				digitsWitness('01e5', 'decimal_floating_point_literal'),
				digitsWitness('09f', 'decimal_floating_point_literal')
			],
			() =>
				token(
					choice(
						seq(field('integer', DIGITS), '.', field('fraction', optional(DIGITS)), optional(decimalExponent(DIGITS)), field('suffix', optional(floatSuffix()))),
						seq('.', field('fraction', DIGITS), optional(decimalExponent(DIGITS)), field('suffix', optional(floatSuffix()))),
						seq(field('integer', DIGITS), decimalExponent(DIGITS), field('suffix', optional(floatSuffix()))),
						seq(DIGITS, field('suffix', floatSuffix()))
					)
				)
		),
		hex_floating_point_literal: reauthored(
			[
				['accepts-invalid-syntax', BINARY_EXPONENT_WITNESSES],
				['rejects-valid-syntax', SIGNED_INTEGER_WITNESSES]
			],
			() =>
				token(
					seq(
						/0[xX]([0-9a-fA-F]+(_+[0-9a-fA-F]+)*\.?|([0-9a-fA-F]+(_+[0-9a-fA-F]+)*)?\.[0-9a-fA-F]+(_+[0-9a-fA-F]+)*)[pP][+-]?[0-9]+(_+[0-9]+)*/,
						field('suffix', optional(floatSuffix()))
					)
				)
		),
		character_literal: reauthored('accepts-invalid-syntax', CHARACTER_WITNESSES, () =>
			token(seq("'", choice(/[^\\'\r\n]/, seq('\\', choice(field('content', SIMPLE_ESCAPE), field('content', OCTAL_ESCAPE), field('content', UNICODE_ESCAPE)))), "'"))
		),
		escape_sequence: reauthored(
			[
				['accepts-invalid-syntax', ESCAPE_WITNESSES],
				['rejects-valid-syntax', UNICODE_ESCAPE_WITNESSES]
			],
			() => token.immediate(seq('\\', choice(SIMPLE_ESCAPE, OCTAL_ESCAPE, UNICODE_ESCAPE, /\r?\n|\r/)))
		),
		_string_literal: reauthored('accepts-invalid-syntax', LINE_BREAK_ESCAPE_WITNESSES, ($, original) =>
			edit(original, { '(escape_sequence)': narrow.except(match('escape_sequence_line_break')) })
		),
		assert_statement: reauthored('semantic-gap', ASSERT_GAP, ($) => seq('assert', field('condition', $.expression), optional($._assert_statement_optional1), ';')),
		_assert_statement_optional1: vocabulary(($) => seq(':', field('message', $.expression))),
		text_block_white_space: vocabulary(() => token.immediate(/[ \t\f]+/)),
		_line_terminator: vocabulary(() => token.immediate(/\r?\n|\r/)),
		_multiline_string_literal: reauthored('accepts-invalid-syntax', [...TEXT_BLOCK_WITNESSES, ...TEXT_BLOCK_ESCAPE_WITNESSES], ($, original) =>
			seq(
				original.members[0],
				optional(field('white_space', $.text_block_white_space)),
				alias($._line_terminator, '\n'),
				repeat(field('elements', choice(alias($._multiline_string_fragment, $.multiline_string_fragment), $.escape_sequence, $.string_interpolation))),
				original.members[2]
			)
		)
	}
}));
