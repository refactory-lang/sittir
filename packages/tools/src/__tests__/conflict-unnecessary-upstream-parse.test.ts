import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ts from 'typescript6';
import { allGrammars } from '@semmetree/codegen/grammars';
import type { GrammarName } from '@semmetree/model/grammars';
import { evaluateGrammar, invoke, type RawGrammar } from '../codegen-surface.ts';
import { grammarDiagnosticsPath, readGrammarDiagnostics } from '../validate/grammar-diagnostics-file.ts';
import { loadNodeModel, treeParser, upstreamLanguageOf, type ParserLanguage, type TSNode } from '../validate/common.ts';
import { namedNodes, ourLanguageOf, type NamedNode } from './upstream-parse.ts';

interface Reshape {
	readonly kind: string;
	readonly in: string;
	readonly by?: string;
}

interface Misread {
	readonly text: string;
	readonly differs: readonly string[];
	readonly ruled: string;
}

interface Corrected {
	readonly text: string;
	readonly differs: readonly string[];
	readonly by: string;
}

interface Differential {
	readonly grammar: GrammarName;
	readonly conflict: readonly string[];
	readonly reads: readonly string[];
	readonly reshapes?: readonly Reshape[];
	readonly narrowed?: readonly string[];
	readonly widened?: readonly string[];
	readonly misread?: readonly Misread[];
	readonly corrected?: readonly Corrected[];
}

const line = (text: string): string => `${text}\n`;
const inFunction = (statement: string): string => `fn f() { ${statement} }\n`;
const inMethod = (statement: string): string => `class C { void m() { ${statement} } }\n`;
const inClass = (member: string): string => `class C { ${member} }\n`;

const DIFFERENTIALS: readonly Differential[] = [
	{
		grammar: 'csharp',
		conflict: ['tuple_pattern', 'parameter'],
		reads: [
			'var f = (a, b) => a;', 'var (a, b) = c;', '(a, b) = c;', 'var f = (int a, int b) => a;',
			'var t = (a, b);', '(int a, var b) = c;'
		].map(inMethod),
		reshapes: [{ kind: 'argument', in: 'tuple_expression', by: 'argument' }],
		corrected: [
			{
				text: inMethod('if (x is (a, b)) {}'),
				differs: [
					'only ours reads constant_pattern in subpattern at 31-32',
					'only ours reads constant_pattern in subpattern at 34-35',
					'only ours reads positional_pattern_clause in recursive_pattern at 30-36',
					'only ours reads recursive_pattern in is_expression at 30-36',
					'only ours reads subpattern in positional_pattern_clause at 31-32',
					'only ours reads subpattern in positional_pattern_clause at 34-35',
					'only upstream reads constant_pattern in is_pattern_expression at 30-36',
					'only upstream reads tuple_expression in constant_pattern at 30-36'
				],
				by: 'constant_pattern'
			},
			{
				text: inMethod('switch (x) { case (a, b): break; }'),
				differs: [
					'only ours reads constant_pattern in subpattern at 40-41',
					'only ours reads constant_pattern in subpattern at 43-44',
					'only ours reads positional_pattern_clause in recursive_pattern at 39-45',
					'only ours reads recursive_pattern in switch_section_case at 39-45',
					'only ours reads subpattern in positional_pattern_clause at 40-41',
					'only ours reads subpattern in positional_pattern_clause at 43-44',
					'only upstream reads constant_pattern in switch_section at 39-45',
					'only upstream reads tuple_expression in constant_pattern at 39-45'
				],
				by: 'constant_pattern'
			},
			{
				text: inMethod('var r = x switch { (a, b) => 1, _ => 0 };'),
				differs: [
					'only ours reads constant_pattern in subpattern at 41-42',
					'only ours reads constant_pattern in subpattern at 44-45',
					'only ours reads positional_pattern_clause in recursive_pattern at 40-46',
					'only ours reads recursive_pattern in switch_expression_arm at 40-46',
					'only ours reads subpattern in positional_pattern_clause at 41-42',
					'only ours reads subpattern in positional_pattern_clause at 44-45',
					'only upstream reads constant_pattern in switch_expression_arm at 40-46',
					'only upstream reads tuple_expression in constant_pattern at 40-46'
				],
				by: 'constant_pattern'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['tuple_pattern', '_simple_name'],
		reads: ['if (x is (int a, int b)) {}', 'var f = (A a, B b) => a;', 'var f = (a) => a;', 'var t = (A, B);'].map(inMethod),
		reshapes: [{ kind: 'argument', in: 'tuple_expression', by: 'argument' }],
		corrected: [
			{
				text: inMethod('if (x is (A, B)) {}'),
				differs: [
					'only ours reads constant_pattern in subpattern at 31-32',
					'only ours reads constant_pattern in subpattern at 34-35',
					'only ours reads positional_pattern_clause in recursive_pattern at 30-36',
					'only ours reads recursive_pattern in is_expression at 30-36',
					'only ours reads subpattern in positional_pattern_clause at 31-32',
					'only ours reads subpattern in positional_pattern_clause at 34-35',
					'only upstream reads constant_pattern in is_pattern_expression at 30-36',
					'only upstream reads tuple_expression in constant_pattern at 30-36'
				],
				by: 'constant_pattern'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['_reserved_identifier', 'modifier'],
		reads: [
			...['var async = 1;', 'file = 1;', 'var f = async (a) => a;', 'var f = async a => a;', 'var f = static (a) => a;', 'var f = async static (a) => a;'].map(inMethod),
			...['async void M() {}', 'async M() {}', 'partial void M();', 'required int A;', 'record R;'].map(inClass),
			...['partial class C {}', 'file class C {}', 'record R(int a);'].map(line)
		],
		reshapes: [{ kind: 'modifier', in: 'lambda_expression', by: '_lambda_expression_init' }]
	},
	{
		grammar: 'csharp',
		conflict: ['_reserved_identifier', 'scoped_type'],
		reads: [...['scoped ref int x = ref y;', 'scoped Span<int> s = default;', 'int scoped = 1;', 'scoped.x = 1;'].map(inMethod), inClass('scoped S;')]
	},
	{
		grammar: 'csharp',
		conflict: ['_reserved_identifier', 'implicit_type'],
		reads: [...['var x = 1;', 'var.x = 1;', 'var var = 1;', 'var (a, b) = c;'].map(inMethod), inClass('var x;')]
	},
	{
		grammar: 'csharp',
		conflict: ['_reserved_identifier', 'from_clause'],
		reads: ['var x = from a in b select a;', 'var x = from.y;', 'from = 1;', 'var x = from;', 'int from = 1;', 'var x = (from a in b select a);'].map(inMethod)
	},
	{
		grammar: 'csharp',
		conflict: ['_reserved_identifier', 'implicit_type', 'var_pattern'],
		reads: ['if (x is var y) {}', 'var x = y is var var;'].map(inMethod),
		corrected: [
			{
				text: inMethod('if (x is var (a, b)) {}'),
				differs: [
					'only ours reads declaration_pattern in is_expression at 30-40',
					'only ours reads is_expression in if_statement at 25-40',
					'only ours reads parenthesized_variable_designation in declaration_pattern at 34-40',
					'only upstream reads argument in argument_list at 35-36',
					'only upstream reads argument in argument_list at 38-39',
					'only upstream reads argument_list in invocation_expression at 34-40',
					'only upstream reads invocation_expression in if_statement at 25-40',
					'only upstream reads is_expression in invocation_expression at 25-33'
				],
				by: 'invocation_expression'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['_reserved_identifier', 'type_parameter_constraint'],
		reads: [
			...['class C<T> where T : notnull {}', 'class C<T> where T : unmanaged {}', 'class C<T> where T : notnull, I {}', 'class C<notnull> {}'].map(line),
			...['notnull = 1;', 'unmanaged = 1;'].map(inMethod)
		]
	},
	{
		grammar: 'csharp',
		conflict: ['_reserved_identifier', 'parameter', 'scoped_type'],
		reads: [
			...['void M(scoped ref int x) {}', 'void M(scoped int x) {}', 'void M(scoped ref scoped x) {}', 'void M(scoped scoped x) {}'].map(inClass),
			inMethod('var f = (scoped ref int a) => a;')
		],
		reshapes: [
			{ kind: 'modifier', in: 'parameter' },
			{ kind: 'scoped_type', in: 'parameter' }
		]
	},
	{
		grammar: 'csharp',
		conflict: ['_reserved_identifier', 'parameter'],
		reads: [
			...['void M(int scoped) {}', 'void M(ref int x) {}', 'void M(in int x) {}', 'void M(this C c) {}', 'void M(var x) {}', 'void M(params int[] a) {}'].map(inClass),
			inMethod('var f = (ref int a) => a;')
		],
		reshapes: [{ kind: 'modifier', in: 'parameter' }],
		misread: [{ text: inClass('void M(scoped scoped) {}'), differs: ['only upstream reads identifier in parameter at 17-23'], ruled: '2026-12-18' }]
	},
	{
		grammar: 'csharp',
		conflict: ['using_directive', 'modifier'],
		reads: [
			...['global using X;', 'global using static X;', 'global using X = Y;', 'global using global::X;', 'global::X.Y();'].map(line),
			...['global = 1;', 'var x = global::A.B;'].map(inMethod)
		]
	},
	{
		grammar: 'csharp',
		conflict: ['using_directive'],
		reads: [
			...[
				'using X;', 'using X = Y;', 'using static X;', 'using unsafe X = int*;', 'using X = (int, int);', 'using global::X;', 'using X.Y;',
				'namespace N { using X; }', 'using var x = y;', 'using (var x = y) {}', 'using static global::X;', 'using X = global::Y;'
			].map(line),
			...['using var x = y;', 'using (x) {}'].map(inMethod)
		]
	},
	{
		grammar: 'csharp',
		conflict: ['_expression_statement_expression', 'constant_pattern'],
		reads: ['a++;', 'await a;', 'a = b;', 'F(a);', 'var y = x is F;', 'var y = x is nameof(a);', 'var y = x is a.b;'].map(inMethod),
		reshapes: [{ kind: 'argument', in: 'argument_list', by: 'argument' }]
	},
	{
		grammar: 'csharp',
		conflict: ['_name', 'constant_pattern'],
		reads: ['var y = x is A;', 'var y = x is A.B;', 'switch (x) { case A.B: break; }', 'var y = x switch { A => 1, A.B => 2 };', 'var y = x is not A.B;'].map(inMethod),
		corrected: [
			{
				text: inMethod('if (x is A && y) {}'),
				differs: [
					'only ours reads constant_pattern in is_expression at 30-31',
					'only ours reads is_expression in binary_expression at 25-31',
					'only upstream reads binary_expression in constant_pattern at 30-36',
					'only upstream reads constant_pattern in is_pattern_expression at 30-36'
				],
				by: 'constant_pattern'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['_name', 'constant_pattern', 'lvalue_expression'],
		reads: ['var y = x is A { };', 'var y = x is A { B: 1 };', 'switch (x) { case A when b: break; }', 'switch (x) { case A.B { C: 1 }: break; }'].map(inMethod),
		corrected: [
			{
				text: inMethod('if (x is A.B && y) {}'),
				differs: [
					'only ours reads constant_pattern in is_expression at 30-33',
					'only ours reads is_expression in binary_expression at 25-33',
					'only upstream reads binary_expression in constant_pattern at 30-38',
					'only upstream reads constant_pattern in is_pattern_expression at 30-38'
				],
				by: 'constant_pattern'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['_name', 'lvalue_expression'],
		reads: ['A.B x = c;', 'A.B = c;', 'A<B> x = c;', 'a.b.c();', 'A x;', 'a = b;', 'A.B<C> x = d;', 'a.b++;'].map(inMethod),
		corrected: [
			{
				text: inMethod('i = a < b >> 1;'),
				differs: [
					'only ours reads binary_expression in binary_expression at 29-35',
					'only upstream reads generic_name in binary_expression at 25-32',
					'only upstream reads type_argument_list in generic_name at 27-32'
				],
				by: 'lvalue_expression'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['range_expression', 'spread_element'],
		reads: [
			'int[] a = [..b];', 'int[] a = [1, ..b.c, ..f()];', 'int[] a = [..a..b];', 'int[] a = [x..y];', 'int[] a = [..];', 'var r = ..b;', 'var q = x[..b];'
		].map(inMethod),
		reshapes: [{ kind: 'argument', in: 'bracketed_argument_list', by: 'argument' }],
		corrected: [
			{
				text: inMethod('int[] a = [..a ?? b];'),
				differs: [
					'only ours reads binary_expression in spread_element at 34-40',
					'only ours reads spread_element in collection_element at 32-40',
					'only upstream reads binary_expression in expression_element at 32-40',
					'only upstream reads expression_element in collection_element at 32-40',
					'only upstream reads range_expression in binary_expression at 32-35'
				],
				by: 'range_expression'
			},
			{
				text: inMethod('int[] a = [..c ? a : b];'),
				differs: [
					'only ours reads conditional_expression in spread_element at 34-43',
					'only ours reads spread_element in collection_element at 32-43',
					'only upstream reads conditional_expression in expression_element at 32-43',
					'only upstream reads expression_element in collection_element at 32-43',
					'only upstream reads range_expression in conditional_expression at 32-35'
				],
				by: 'range_expression'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['_name_invocation_pattern', 'attribute', 'recursive_pattern', 'type'],
		reads: [...['var y = x is A(1) { B: 2 };'].map(inMethod), ...['[A(1)] void M() {}', '[A] int B;'].map(inClass)],
		reshapes: [{ kind: 'attribute_argument', in: 'attribute_argument_list', by: 'attribute_argument' }],
		corrected: [
			{
				text: inMethod('var y = x is A(1);'),
				differs: [
					'only ours reads constant_pattern in subpattern at 36-37',
					'only ours reads positional_pattern_clause in recursive_pattern at 35-38',
					'only ours reads recursive_pattern in is_expression at 34-38',
					'only ours reads subpattern in positional_pattern_clause at 36-37',
					'only upstream reads argument in argument_list at 36-37',
					'only upstream reads argument_list in invocation_expression at 35-38',
					'only upstream reads constant_pattern in is_pattern_expression at 34-38',
					'only upstream reads invocation_expression in constant_pattern at 34-38'
				],
				by: 'recursive_pattern'
			},
			{
				text: inMethod('var y = x switch { nameof(A) => 1, _ => 0 };'),
				differs: [
					'only ours reads argument_list in invocation_expression at 46-49',
					'only ours reads constant_pattern in switch_expression_arm at 40-49',
					'only ours reads invocation_expression in constant_pattern at 40-49',
					'only upstream reads declaration_pattern in switch_expression_arm at 40-49',
					'only upstream reads parenthesized_variable_designation in declaration_pattern at 46-49'
				],
				by: 'constant_pattern'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['_name_invocation_pattern', 'recursive_pattern', 'type'],
		reads: ['var y = x is nameof(a);', 'var y = x is A.B(1) { C: 2 };'].map(inMethod),
		reshapes: [{ kind: 'argument', in: 'argument_list', by: 'argument' }],
		corrected: [
			{
				text: inMethod('var y = x is A.B(1);'),
				differs: [
					'only ours reads constant_pattern in subpattern at 38-39',
					'only ours reads positional_pattern_clause in recursive_pattern at 37-40',
					'only ours reads qualified_name in recursive_pattern at 34-37',
					'only ours reads recursive_pattern in is_expression at 34-40',
					'only ours reads subpattern in positional_pattern_clause at 38-39',
					'only upstream reads argument_list in invocation_expression at 37-40',
					'only upstream reads constant_pattern in is_pattern_expression at 34-40',
					'only upstream reads invocation_expression in constant_pattern at 34-40',
					'only upstream reads member_access_expression in invocation_expression at 34-37'
				],
				by: 'recursive_pattern'
			},
			{
				text: inMethod('switch (x) { case A(1): break; }'),
				differs: [
					'only ours reads constant_pattern in subpattern at 41-42',
					'only ours reads positional_pattern_clause in recursive_pattern at 40-43',
					'only ours reads recursive_pattern in switch_section_case at 39-43',
					'only ours reads subpattern in positional_pattern_clause at 41-42',
					'only upstream reads argument_list in invocation_expression at 40-43',
					'only upstream reads constant_pattern in switch_section at 39-43',
					'only upstream reads invocation_expression in constant_pattern at 39-43'
				],
				by: 'recursive_pattern'
			},
			{
				text: inMethod('var y = x is A(var b);'),
				differs: [
					'only ours reads declaration_pattern in subpattern at 36-41',
					'only ours reads is_expression in variable_declarator at 29-42',
					'only ours reads positional_pattern_clause in recursive_pattern at 35-42',
					'only ours reads recursive_pattern in is_expression at 34-42',
					'only ours reads subpattern in positional_pattern_clause at 36-41',
					'only upstream reads argument_list in invocation_expression at 35-42',
					'only upstream reads constant_pattern in is_pattern_expression at 34-35',
					'only upstream reads declaration_expression in argument at 36-41',
					'only upstream reads invocation_expression in variable_declarator at 29-42',
					'only upstream reads is_pattern_expression in invocation_expression at 29-35'
				],
				by: 'constant_pattern'
			},
			{
				text: inMethod('switch (x) { case nameof(a): break; }'),
				differs: [
					'only ours reads argument_list in invocation_expression at 45-48',
					'only ours reads constant_pattern in switch_section_case at 39-48',
					'only ours reads invocation_expression in constant_pattern at 39-48',
					'only upstream reads declaration_pattern in switch_section at 39-48',
					'only upstream reads parenthesized_variable_designation in declaration_pattern at 45-48'
				],
				by: 'constant_pattern'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['_simple_name', 'subpattern'],
		reads: ['var y = x is { A: 1 };', 'var y = x is A { B: 1 };', 'if (x is { A.B: 1 }) {}'].map(inMethod),
		corrected: [
			{
				text: inMethod('var y = x is (a: 1, b: 2);'),
				differs: [
					'only ours reads constant_pattern in subpattern at 38-39',
					'only ours reads constant_pattern in subpattern at 44-45',
					'only ours reads positional_pattern_clause in recursive_pattern at 34-46',
					'only ours reads recursive_pattern in is_expression at 34-46',
					'only ours reads subpattern in positional_pattern_clause at 35-39',
					'only ours reads subpattern in positional_pattern_clause at 41-45',
					'only upstream reads argument in tuple_expression at 35-39',
					'only upstream reads argument in tuple_expression at 41-45',
					'only upstream reads constant_pattern in is_pattern_expression at 34-46',
					'only upstream reads tuple_expression in constant_pattern at 34-46'
				],
				by: 'constant_pattern'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['constant_pattern', 'lvalue_expression'],
		reads: ['var y = x is -1;', 'var y = x is a.b;', 'var y = x is 1;', 'switch (x) { case a: break; }', 'var y = x switch { a => 1 };'].map(inMethod),
		corrected: [
			{
				text: inMethod('if (x is (a)) {}'),
				differs: [
					'only ours reads constant_pattern in is_expression at 30-33',
					'only upstream reads constant_pattern in parenthesized_pattern at 31-32',
					'only upstream reads parenthesized_pattern in is_pattern_expression at 30-33'
				],
				by: 'constant_pattern'
			},
			{
				text: inMethod('if (x is a || b) {}'),
				differs: [
					'only ours reads constant_pattern in is_expression at 30-31',
					'only ours reads is_expression in binary_expression at 25-31',
					'only upstream reads binary_expression in constant_pattern at 30-36',
					'only upstream reads constant_pattern in is_pattern_expression at 30-36'
				],
				by: 'constant_pattern'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['constant_pattern', 'non_lvalue_expression'],
		reads: ['var y = x is null;', 'var y = x is "a";', 'var y = x is 1 or 2;', 'var y = x is default(int);', 'switch (x) { case 1 + 2: break; }'].map(inMethod),
		corrected: [
			{
				text: inMethod('if (x is null && y) {}'),
				differs: [
					'only ours reads constant_pattern in is_expression at 30-34',
					'only ours reads is_expression in binary_expression at 25-34',
					'only upstream reads binary_expression in constant_pattern at 30-39',
					'only upstream reads constant_pattern in is_pattern_expression at 30-39'
				],
				by: 'constant_pattern'
			},
			{
				text: inMethod('if (x is 1 == y) {}'),
				differs: [
					'only ours reads constant_pattern in is_expression at 30-31',
					'only ours reads is_expression in binary_expression at 25-31',
					'only upstream reads binary_expression in constant_pattern at 30-36',
					'only upstream reads constant_pattern in is_pattern_expression at 30-36'
				],
				by: 'constant_pattern'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['lvalue_expression', 'parameter'],
		reads: ['var f = (a) => a;', 'var f = (a, b) => a;', 'var f = a => a;'].map(inMethod),
		corrected: [
			{
				text: inMethod('x = (a) - b;'),
				differs: [
					'only ours reads binary_expression in assignment_expression at 25-32',
					'only upstream reads cast_expression in assignment_expression at 25-32',
					'only upstream reads prefix_unary_expression in cast_expression at 29-32'
				],
				by: 'cast_expression'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['member_access_expression', 'qualified_name'],
		reads: ['a.b.c = d;', 'A.B.C x;', 'A.B.C x = d;', 'var y = x is A.B.C;', 'var y = a.b < c;', 'var y = (A.B)c;', 'a.b.c();', 'A.B[] x;'].map(inMethod),
		corrected: [
			{
				text: inMethod('var y = (a.b) - c;'),
				differs: [
					'only ours reads binary_expression in variable_declarator at 29-38',
					'only ours reads member_access_expression in parenthesized_lvalue_expression at 30-33',
					'only upstream reads cast_expression in variable_declarator at 29-38',
					'only upstream reads prefix_unary_expression in cast_expression at 35-38',
					'only upstream reads qualified_name in cast_expression at 30-33'
				],
				by: 'cast_expression'
			}
		]
	},
	{
		grammar: 'csharp',
		conflict: ['base_list'],
		reads: [
			'class C : A {}', 'class C : A, I {}', 'class C(int x) : A(x) {}', 'class C(int x) : N.A(x), I {}', 'class C : A(1);', 'class C<T> : A<T>, I where T : J {}',
			'struct S(int x) : I {}', 'interface I : J, K {}', 'enum E : byte {}', 'record R(int x) : A(x), I;'
		].map(line),
		reshapes: [
			{ kind: 'primary_constructor_base_type', in: 'base_list_class', by: 'base_list' },
			{ kind: 'base_list', in: 'struct_declaration', by: '_struct_declaration_initializer' },
			{ kind: 'base_list', in: 'interface_declaration', by: '_interface_declaration_initializer' },
			{ kind: 'base_list', in: 'enum_declaration', by: '_enum_declaration_initializer' },
			{ kind: 'argument', in: 'argument_list', by: 'argument' }
		]
	},
	{
		grammar: 'csharp',
		conflict: ['_simple_name', 'generic_name'],
		reads: [
			...['G<T> x;', 'G<T>.H y;', 'var x = f<T>(1);', 'var x = a < b;', 'var x = G<T>.P;', 'var x = new G<T>();'].map(inMethod),
			...['class C : G<T> {}', 'class C : N.G<T>, IG<T> {}', 'using A = N.G<T>;'].map(line)
		],
		reshapes: [{ kind: 'argument', in: 'argument_list', by: 'argument' }]
	},
	...[
		['type', 'array_creation_expression'],
		['type', 'nullable_type', 'array_creation_expression']
	].map((conflict): Differential => ({
		grammar: 'csharp',
		conflict,
		reads: ['var x = new int[3];', 'var x = new A?[2];', 'var x = new A[2] { a, b };', 'var x = new int[3, 4][];', 'var x = new A();', 'var x = new int?(3);', 'var x = new A { X = 1 };', 'new A();', 'var x = new A[3].Length;', 'f(new int*[1]);'].map(inMethod),
		reshapes: [
			{ kind: 'argument', in: 'argument_list', by: 'argument' },
			{ kind: 'array_type', in: 'array_type' }
		]
	})),
	{
		grammar: 'csharp',
		conflict: ['_simple_name', 'type_parameter'],
		reads: [
			...['void f<T>() {}', 'T f<T, U>(T a) { return a; }', 'f<T>();', 'f<T, U>(a);'].map(inMethod),
			...['void M<T>() {}', 'void I.M<T>() {}', 'delegate void D<T>();'].map(inClass),
			...['class C<T> {}', 'interface I<in T, out U> {}'].map(line)
		],
		reshapes: [{ kind: 'argument', in: 'argument_list', by: 'argument' }]
	},
	{
		grammar: 'csharp',
		conflict: ['array_creation_expression', '_array_base_type', 'type'],
		reads: ['var x = new int[3];', 'var x = new int[2][];', 'var x = new A.B[3] { 1, 2, 3 };', 'var x = new int[] { 1 };', 'var x = new A<int>[3];', 'var x = new int?[3];', 'int[][] x;'].map(inMethod),
		reshapes: [{ kind: 'array_type', in: 'array_type' }]
	},
	{
		grammar: 'csharp',
		conflict: ['stackalloc_expression', '_array_base_type'],
		reads: ['Span<int> x = stackalloc int[3];', 'Span<int> x = stackalloc int[] { 1 };'].map(inMethod)
	},
	{
		grammar: 'csharp',
		conflict: ['event_declaration', 'variable_declarator'],
		reads: ['event H E;', 'event H E, F;', 'event H E = null;', 'event H E { add { } remove { } }', 'event H I.E { add { } remove { } }', 'event N.H E;'].map(inClass)
	},
	{
		grammar: 'java',
		conflict: ['_unannotated_type', 'primary_expression', 'scoped_type_identifier'],
		reads: [
			'a.b c;', 'a.b.c d;', 'a.b.c();', 'a.b.c = 1;', 'a.b[] c;', 'a.b<C> d;', 'a.b.c[] d = null;', 'x = A.B.class;', 'x = a.b::c;', 'x = A.B.this;',
			'A.B.super.c();', 'x = (a.b) c;', 'a.b<C>.D e;', 'x = a.b.c;', 'x = a.b[0];', 'x = a.b.c[0];', '@A a.b c;', 'a.@A b c;', 'final a.b c = d;',
			'for (a.b c : d) {}', 'try (a.b c = d) {}', 'x = a instanceof a.b.c;', 'x = a instanceof a.b.c d;', 'x = new a.b.c();', 'x = a.b.c.length;'
		].map(inMethod),
		reshapes: [
			{ kind: 'type_pattern', in: 'instanceof_expression' },
			{ kind: 'field_access', in: 'assignment_expression', by: 'field_access' },
			{ kind: 'field_access', in: 'field_access' },
			{ kind: 'field_access', in: 'method_invocation', by: 'field_access' },
			{ kind: 'scoped_identifier', in: 'qualified_this', by: 'field_access' },
			{ kind: 'scoped_identifier', in: 'qualified_super', by: 'field_access' },
			{ kind: 'dimensions', in: 'array_type' },
			{ kind: 'annotated_type', in: 'scoped_type_identifier' }
		]
	},
	{
		grammar: 'java',
		conflict: ['modifiers', 'annotated_type', 'receiver_parameter'],
		reads: [
			'void f(@A final C x) { }', 'void f(@A C x) { }', 'void f(@A @B C x, int y) { }', 'void f(final @A C x) { }', 'void f(@A C... xs) { }', 'void f(@A int[] x) { }',
			'void f(C this) { }'
		].map(inClass),
		reshapes: [
			{ kind: 'variable_declarator', in: 'spread_parameter' },
			{ kind: 'dimensions', in: 'array_type' }
		],
		corrected: [
			{
				text: inClass('void f(@A C this) { }'),
				differs: [
					'only ours reads receiver_parameter in formal_parameters_elements_receiver at 17-26',
					'only ours reads this in receiver_parameter at 22-26',
					'only upstream reads formal_parameter in formal_parameters at 17-26',
					'only upstream reads identifier in formal_parameter at 22-26',
					'only upstream reads modifiers in formal_parameter at 17-19'
				],
				by: 'formal_parameters'
			}
		]
	},
	{
		grammar: 'java',
		conflict: ['expression', 'statement'],
		reads: [
			'switch (x) { case 1: f(); }', 'switch (x) { case 1 -> f(); }', 'switch (x) { default -> { } }', 'int y = switch (x) { case 1 -> 2; default -> 3; };',
			'f(switch (x) { case 1 -> 2; default -> 3; });', 'switch (x) { }'
		].map(inMethod),
		reshapes: [
			{ kind: 'switch_expression', in: 'block', by: 'statement' },
			{ kind: 'switch_label', in: 'switch_rule', by: 'switch_label' },
			{ kind: 'expression_statement', in: 'switch_rule', by: 'switch_expression' }
		]
	},
	{
		grammar: 'python',
		conflict: ['with_item', '_collection_elements'],
		reads: [
			'with (a, b):\n  pass\n', 'with (a, b) as c:\n  pass\n', 'with (a as b, c):\n  pass\n', 'with (a as b, c as d,):\n  pass\n',
			'with (a, *b) as c:\n  pass\n', 'with (yield):\n  pass\n'
		],
		corrected: [
			{
				text: 'with (a):\n  pass\n',
				differs: [
					'only ours reads with_item in with_clause_with_items at 6-7',
					'only upstream reads parenthesized_expression in with_item at 5-8',
					'only upstream reads with_item in with_clause at 5-8'
				],
				by: 'with_clause'
			}
		]
	},
	{
		grammar: 'python',
		conflict: ['type_alias_statement', 'primary_expression'],
		reads: [
			'type X = int', 'type = 1', 'type(x)', 'type.x = 1', 'type X[T] = list[T]', 'print(type)', 'type[0]', 'type, x = 1, 2', 'type: int = 1', 'type',
			'type X[*Ts] = tuple[*Ts]'
		].map(line),
		reshapes: [
			{ kind: 'type', in: 'type_alias_statement' },
			{ kind: 'generic_type', in: 'type', by: 'type_alias_statement' },
			{ kind: 'type_parameter', in: 'generic_type', by: 'type_alias_statement' },
			{ kind: 'type', in: 'type_parameter', by: 'type_alias_statement' },
			{ kind: 'splat_type', in: 'type', by: 'type_alias_statement' }
		],
		narrowed: ['type a.b = int\n']
	},
	{
		grammar: 'python',
		conflict: ['as_pattern', 'named_expression'],
		reads: [
			'with a as b:\n  pass\n', 'with a as b, c as d:\n  pass\n', 'with f(a := 1) as b:\n  pass\n', 'with (a := b):\n  pass\n',
			'(a := b)\n', 'f(a := 1)\n', 'if (n := 10) > 5:\n  pass\n', 'x = (y := 1)\n'
		],
		narrowed: ['x = a as b\n', 'f(a as b)\n']
	},
	{
		grammar: 'rust',
		conflict: ['parameters', '_pattern'],
		reads: [
			...['trait T { fn f(_); }', 'trait T { fn f(u8); }', 'trait T { fn f(_: u8); }', 'trait T { fn f(&self, _); }', 'trait T { fn f(_, _: u8); }'].map(line),
			...['trait T { fn f((u8, u16)); }', 'trait T { fn f(S); }', 'trait T { fn f(a::B); }', 'trait T { fn f(&u8); }', 'trait T { fn f([u8; 2]); }'].map(line),
			...['fn f(_: i32) {}', 'fn f((a, b): (i32, i32)) {}', 'fn f(S(a): S) {}', 'fn f(&a: &i32) {}', 'fn f([a, b]: [u8; 2]) {}'].map(line)
		]
	},
	{
		grammar: 'rust',
		conflict: ['array_expression'],
		reads: ['let a = [#[cfg(x)] 1, 2];', 'let a = [1, #[cfg(x)] 2];', 'let a = [1; 3];', 'let a = [];', 'let a = [#[a] #[b] 1];', 'let a = [1, 2,];'].map(inFunction),
		narrowed: ['fn f() { let a = [#[a]]; }\n', 'fn f() { let a = [#[a] 1; 3]; }\n']
	},
	{
		grammar: 'rust',
		conflict: ['foreign_mod_item', 'function_modifiers'],
		reads: [
			'extern "C" { fn f(); }', 'extern "C" fn f() {}', 'extern { fn f(); }', 'extern fn f() {}', 'unsafe extern "C" { fn f(); }', 'unsafe extern "C" fn f() {}',
			'extern "C" { static A: u8; }', 'pub extern "C" fn f() {}', 'extern crate a;', 'const extern "C" fn f() {}', 'type F = extern "C" fn();'
		].map(line),
		reshapes: [
			{ kind: 'function_modifiers', in: 'function_item' },
			{ kind: 'function_modifiers', in: 'function_type' }
		],
		narrowed: ['extern "C" unsafe fn f() {}\n']
	},
	{
		grammar: 'typescript',
		conflict: ['await_expression', 'binary_expression', 'call_expression', 'instantiation_expression'],
		reads: ['async () => { await a < b; };', 'async () => { await a; };', 'async () => { await f(a); };', 'async () => { await a < b && c > d; };'].map(line),
		reshapes: [{ kind: 'call_signature', in: 'arrow_function' }],
		corrected: [
			{
				text: line('async () => { await f<T>(a); };'),
				differs: [
					'only ours reads await_expression in expression_statement at 14-27',
					'only upstream reads await_expression in call_expression at 14-21',
					'only upstream reads call_expression in expression_statement at 14-27'
				],
				by: 'call_expression'
			},
			{
				text: line('async () => { x = await f<T>; };'),
				differs: [
					'only ours reads await_expression in assignment_expression at 18-28',
					'only ours reads instantiation_expression in await_expression at 24-28',
					'only upstream reads await_expression in instantiation_expression at 18-25',
					'only upstream reads instantiation_expression in assignment_expression at 18-28'
				],
				by: 'instantiation_expression'
			}
		]
	},
	{
		grammar: 'typescript',
		conflict: ['binary_expression', 'call_expression', 'instantiation_expression'],
		reads: ['a < b;', 'a + b < c;', 'f<T>(a);', 'a < b && c > d;', 'x = f<T>;', 'a < b - c;', 'a && f<T>(b);'].map(line),
		corrected: [
			{
				text: line('a + f<T>(b);'),
				differs: [
					'only upstream reads binary_expression in call_expression at 0-5',
					'only upstream reads call_expression in expression_statement at 0-11'
				],
				by: 'call_expression'
			}
		]
	},
	{
		grammar: 'typescript',
		conflict: ['binary_expression', 'call_expression', 'instantiation_expression', 'unary_expression'],
		reads: ['!a < b;', '-a < b;', 'typeof a < b;', '!f(a);'].map(line),
		corrected: [
			{
				text: line('!f<T>(a);'),
				differs: [
					'only ours reads unary_expression in expression_statement at 0-8',
					'only upstream reads call_expression in expression_statement at 0-8',
					'only upstream reads unary_expression in call_expression at 0-2'
				],
				by: 'call_expression'
			},
			{
				text: line('typeof f<T>();'),
				differs: [
					'only ours reads unary_expression in expression_statement at 0-13',
					'only upstream reads call_expression in expression_statement at 0-13',
					'only upstream reads unary_expression in call_expression at 0-8'
				],
				by: 'call_expression'
			}
		]
	},
	{
		grammar: 'typescript',
		conflict: ['binary_expression', 'call_expression', 'instantiation_expression', 'update_expression'],
		reads: ['++a < b;', '--a < b;', '++a.b;', 'for (; ++i < n;) {}'].map(line),
		corrected: [
			{
				text: line('++f<T>(a).b;'),
				differs: [
					'only ours reads member_expression in update_expression_prefix at 2-11',
					'only upstream reads call_expression in member_expression at 0-9',
					'only upstream reads member_expression in expression_statement at 0-11',
					'only upstream reads update_expression in call_expression at 0-3'
				],
				by: 'call_expression'
			}
		]
	},
	{
		grammar: 'typescript',
		conflict: ['primary_expression', 'rest_pattern'],
		reads: ['(...a) => a;', '(a, ...b) => a;', '[a, ...b] = c;', '({a, ...b} = c);', '[...a] = b;', 'f(...a);', 'x = [...a];'].map(line),
		reshapes: [{ kind: 'call_signature', in: 'arrow_function' }]
	},
	{
		grammar: 'typescript',
		conflict: ['primary_expression', 'pattern'],
		reads: ['(a) => a;', '(a);', '(a, b) => a;', '(a, b);', '[a] = b;', '({a} = b);', 'for (a of b) {}', 'for ([a] of b) {}', '(a) => (b) => c;'].map(line),
		reshapes: [{ kind: 'call_signature', in: 'arrow_function' }]
	},
	{
		grammar: 'typescript',
		conflict: ['variable_declarator', '_for_header'],
		reads: [
			'for (let a in b) {}', 'for (let a of b) {}', 'for (let a = 0; a < 1; a++) {}', 'for (let [a, b] of c) {}', 'for (const {a} of b) {}', 'for (var a in b) {}',
			'for (let a, b;;) {}', 'for (var a = b, c = d;;) {}', 'for (var a: T = 1;;) {}'
		].map(line),
		reshapes: [
			{ kind: 'lexical_declaration', in: 'for_statement' },
			{ kind: 'variable_declaration', in: 'for_statement' }
		]
	},
	{
		grammar: 'typescript',
		conflict: ['assignment_expression', 'object_assignment_pattern'],
		reads: ['({a = 1} = b);', '({a = 1}) => a;', '[{a = 1}] = b;', '({a: b = 1} = c);', 'for ({a = 1} of b) {}', 'let f = ({a = 1}) => a;', '({a = 1, b} = c);', 'x = {a: 1};', 'x = {a};'].map(line),
		reshapes: [{ kind: 'call_signature', in: 'arrow_function' }]
	},
	{
		grammar: 'typescript',
		conflict: ['binary_expression', '_initializer'],
		reads: ['var a = b in c;', 'for (var a = (b in c);;) {}', 'for (var a = b; a in c;) {}', 'for (var a in b) {}'].map(line),
		reshapes: [{ kind: 'variable_declaration', in: 'for_statement' }],
		narrowed: ['{ for (var x = 1 in y) {} }\n']
	},
	{
		grammar: 'typescript',
		conflict: ['primary_expression', 'literal_type', 'rest_pattern'],
		reads: ['type T = (1);', 'type T = (true);', 'type T = (-1);', 'type T = (undefined);', 'let x = (undefined);', 'let f: (...undefined) => void;', 'let f = (...undefined) => 0;'].map(line),
		reshapes: [{ kind: 'unary_expression', in: 'literal_type' }, { kind: 'call_signature', in: 'arrow_function' }]
	},
	{
		grammar: 'typescript',
		conflict: ['primary_expression', 'predefined_type', 'rest_pattern'],
		reads: ['let f: (...string) => void;', 'let f: (...any) => void;', 'let f = (...string) => 0;', 'type T = (string);', 'let f: (string, a) => void;', 'let f = (any) => 0;', 'let f = (string): number => 0;'].map(line),
		reshapes: [{ kind: 'call_signature', in: 'arrow_function' }],
		widened: ['let f: (string) => void;', 'let f: (number) => void;', 'let f: (any) => void;'].map(line)
	},
	{
		grammar: 'typescript',
		conflict: ['primary_expression', 'pattern', 'primary_type'],
		reads: ['let f: (a) => void;', 'let f: (a.b);', 'let f: (a.b) => void;', 'let f: ([a]) => void;', 'let f: ([a]);', 'let f: ({a});', 'let f: (A<B>);', 'let f: (keyof a);', 'let f: new (a) => T;'].map(line)
	},
	{
		grammar: 'typescript',
		conflict: ['pattern', 'primary_type'],
		reads: [
			'let f: (a, b?) => void;', 'let f: ([a, b]: [string, number]) => void;', 'let f: ({ a }: { a: string }) => void;', 'let t: [a: string, ...b: number[]];',
			'let t: [a?: string];', 'let t: [string?];', 'function f(this: X) {}', 'let f = (a?: string) => a;', 'let f = (a = 1) => a;'
		].map(line),
		reshapes: [{ kind: 'required_parameter', in: 'formal_parameters', by: 'formal_parameters_elements' }, { kind: 'call_signature', in: 'arrow_function' }]
	},
	{
		grammar: 'typescript',
		conflict: ['rest_pattern', 'primary_type', 'primary_expression'],
		reads: [
			'let f: (...a: string[]) => void;', 'let f: (...a) => void;', 'let f: (a: string, ...rest) => void;', 'let t: [string, ...number[]];', 'let t: [...T];',
			'let f = (...a: T[]) => a;', 'let f = <T,>(a: T) => a;', 'let x = (a as T);', 'let x = (a satisfies T);'
		].map(line),
		reshapes: [{ kind: 'call_signature', in: 'arrow_function' }]
	},
	{
		grammar: 'typescript',
		conflict: ['nested_identifier', 'nested_type_identifier'],
		reads: [
			'let x: A.B;', 'let x: A.B.C<D>;', 'class C extends A.B<D> {}', 'class C implements A.B {}', 'interface I extends A.B {}', 'let x = y as A.B;',
			'import x = a.b;', 'enum E { A = B.C }'
		].map(line),
		reshapes: [{ kind: 'generic_type', in: 'extends_clause' }, { kind: 'member_expression', in: 'extends_clause' }]
	},
	{
		grammar: 'typescript',
		conflict: ['_call_signature', 'function_type'],
		reads: [
			'let f: () => T;', 'let f: (a: string) => T;', 'let f: <T>(a: T) => T;', 'let f: { (a: string): T; };', 'let f = (a: string): T => a;', 'let f = <T>(a: T) => a;',
			'let f = (): (() => T) => a;', 'x = <() => T>a;', 'x = <(a: string) => T>b;', 'x = <<T>(a: T) => T>b;', 'x = <(a: () => T) => U>b;', 'let f: (this: A) => T;'
		].map(line),
		reshapes: [{ kind: 'call_signature', in: 'arrow_function' }, { kind: 'type_arguments', in: 'type_assertion' }, { kind: 'required_parameter', in: 'formal_parameters', by: 'formal_parameters_elements' }],
		narrowed: ['x = (this: A) => 1;\n', 'x = async (this: A, b) => 1;\n']
	},
	{
		grammar: 'typescript',
		conflict: ['_call_signature', 'constructor_type'],
		reads: [
			'let f: new () => T;', 'let f: abstract new (a: string) => T;', 'let f: new <T>(a: T) => T;', 'let f: { new (a: string): T; };', 'interface I { new (): new () => T }',
			'interface I { new () }', 'interface I { new: T }', 'interface I { <T>(a: T): T }'
		].map(line),
		corrected: [
			{
				text: line('let f: new () => T | U;'),
				differs: [
					'only ours reads constructor_type in type_annotation at 7-22',
					'only upstream reads constructor_type in union_type at 7-18',
					'only upstream reads union_type in type_annotation at 7-22'
				],
				by: 'type'
			}
		]
	}
];

const conflictKey = (symbols: readonly string[]): string => [...symbols].sort().join(', ');

interface GrammarFacts {
	readonly upstream: ParserLanguage;
	readonly ours: ParserLanguage;
	readonly upstreamAliases: ReadonlyMap<string, ReadonlySet<string>>;
	readonly sourcesOf: Readonly<Record<string, string>>;
}

function aliasSourcesOf(rules: Readonly<Record<string, unknown>>): Map<string, Set<string>> {
	const sources = new Map<string, Set<string>>();
	const pending: unknown[] = Object.values(rules);
	for (let rule = pending.pop(); rule !== undefined; rule = pending.pop()) {
		if (typeof rule !== 'object' || rule === null) continue;
		const { type, content, value, named } = rule as { readonly type?: unknown; readonly content?: { readonly type?: unknown; readonly name?: unknown }; readonly value?: unknown; readonly named?: unknown };
		if (type === 'ALIAS' && named === true && typeof value === 'string' && content?.type === 'SYMBOL' && typeof content.name === 'string')
			(sources.get(value) ?? sources.set(value, new Set<string>()).get(value))?.add(content.name);
		pending.push(...Object.values(rule));
	}
	return sources;
}

const facts = new Map<string, Promise<GrammarFacts>>();
function factsOf(grammar: string): Promise<GrammarFacts> {
	let pending = facts.get(grammar);
	if (pending === undefined) {
		pending = Promise.all([upstreamLanguageOf(grammar), ourLanguageOf(grammar), evaluateGrammar(grammar, { base: true }), loadNodeModel(grammar)]).then(([upstream, ours, base, model]) => ({
			upstream,
			ours,
			upstreamAliases: aliasSourcesOf(base.rules),
			sourcesOf: { ...model.splitFrom, ...model.variantOf }
		}));
		facts.set(grammar, pending);
	}
	return pending;
}

const evaluated = new Map<string, Promise<RawGrammar>>();
function evaluatedOf(grammar: string): Promise<RawGrammar> {
	let pending = evaluated.get(grammar);
	if (pending === undefined) {
		pending = evaluateGrammar(grammar);
		evaluated.set(grammar, pending);
	}
	return pending;
}

interface Parsed {
	readonly theirs: TSNode;
	readonly mine: TSNode;
	readonly facts: GrammarFacts;
	readonly [Symbol.dispose]: () => void;
}

async function parsed(grammar: string, text: string): Promise<Parsed> {
	const grammarFacts = await factsOf(grammar);
	const upstreamParser = treeParser(grammarFacts.upstream);
	const ourParser = treeParser(grammarFacts.ours);
	const theirs = upstreamParser.parse(text);
	const mine = ourParser.parse(text);
	return {
		theirs: theirs.root,
		mine: mine.root,
		facts: grammarFacts,
		[Symbol.dispose]: () => {
			for (const owned of [theirs, mine, upstreamParser, ourParser]) owned[Symbol.dispose]();
		}
	};
}

function keepsTogether(root: TSNode, span: string): boolean {
	const [start, end] = span.split('-').map(Number);
	const pending = [root];
	for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
		if (node.startIndex === start && node.endIndex === end) return true;
		const children = node.children.filter((child) => child !== null);
		const first = children.findIndex((child) => child.startIndex === start);
		if (first >= 0 && children.slice(first).some((child) => child.endIndex === end)) return true;
		pending.push(...children);
	}
	return false;
}

function differences({ theirs, mine, facts: { upstream, ours, upstreamAliases, sourcesOf } }: Parsed, reshapes: readonly Reshape[]): { readonly unexplained: string[]; readonly used: Set<Reshape> } {
	const has = (language: ParserLanguage) => (kind: string): boolean => language.language.idForNodeType(kind, true) !== null;
	const upstreamHas = has(upstream);
	const oursHas = has(ours);
	const upstreamNames = (node: NamedNode): Set<string> => new Set([node.type, node.grammarType, ...(node.aliased ? (upstreamAliases.get(node.type) ?? []) : [])]);
	const ourNames = (node: NamedNode): Set<string> => {
		const names = new Set([node.type, node.grammarType]);
		for (let source = sourcesOf[node.type]; source !== undefined && !names.has(source); source = sourcesOf[source]) names.add(source);
		return names;
	};
	const same = (upstreamNode: NamedNode, ourNode: NamedNode, bySpan: boolean): boolean => {
		const names = ourNames(ourNode);
		return [...upstreamNames(upstreamNode)].some((name) => names.has(name)) || (bySpan && !oursHas(upstreamNode.type));
	};
	const unmatched = (nodes: readonly NamedNode[], others: readonly NamedNode[], pairs: (node: NamedNode, other: NamedNode, bySpan: boolean) => boolean): NamedNode[] => {
		const taken = new Set<NamedNode>();
		const othersAt = Map.groupBy(others, (other) => other.span);
		const left = (bySpan: boolean) => (node: NamedNode): boolean => {
			const other = othersAt.get(node.span)?.find((candidate) => !taken.has(candidate) && pairs(node, candidate, bySpan));
			if (other !== undefined) taken.add(other);
			return other === undefined;
		};
		return nodes.filter(left(false)).filter(left(true));
	};
	const upstreamNodes = namedNodes(theirs);
	const ourNodes = namedNodes(mine).filter((node) => upstreamHas(node.type));
	const used = new Set<Reshape>();
	const unexplained: string[] = [];
	const explain = (side: string, other: TSNode) => (node: NamedNode): void => {
		const reshape = reshapes.find((candidate) => candidate.kind === node.type && candidate.in === node.parent);
		const at = `${side} ${node.type} in ${node.parent} at ${node.span}`;
		if (reshape === undefined) unexplained.push(at);
		else if (!keepsTogether(other, node.span)) unexplained.push(`${at}, whose tokens the other parser splits`);
		else used.add(reshape);
	};
	unmatched(upstreamNodes, namedNodes(mine), same).forEach(explain('only upstream reads', mine));
	unmatched(ourNodes, upstreamNodes, (ourNode, upstreamNode, bySpan) => same(upstreamNode, ourNode, bySpan)).forEach(explain('only ours reads', theirs));
	return { unexplained: unexplained.sort(), used };
}

const rewritesIn = (raw: RawGrammar): ((rule: string) => boolean) => {
	const patched = new Set((raw.patchSites ?? []).map((site) => site.ownerKind));
	return (rule) => raw.ruleCauses?.[rule]?.kind === 'reauthored' || patched.has(rule);
};

function typescriptParses(text: string): boolean {
	return ts.transpileModule(text, { reportDiagnostics: true, fileName: 'widened.ts' }).diagnostics?.length === 0;
}

describe('the differential compares node by node', () => {
	it('reports a node of another kind at the same span: java reads the A.B of A.B.this as a name, upstream as a field access', async () => {
		using trees = await parsed('java', inMethod('x = A.B.this;'));
		expect(differences(trees, []).unexplained).toContain('only upstream reads field_access in field_access at 25-28');
	});

	it('excuses only the node a reshape names, not every node at its span: a type alias name keeps its generic type unexcused', async () => {
		using trees = await parsed('python', line('type X[T] = list[T]'));
		expect(differences(trees, [{ kind: 'type', in: 'type_alias_statement' }]).unexplained).toContain('only upstream reads generic_type in type at 5-9');
	});
});

describe("each conflict upstream declares and the reshaped grammar never reports gets a parse differential against upstream's parser", () => {
	it.each(allGrammars())("%s's conflict-unnecessary-upstream entries are the table's", (grammar) => {
		expect(existsSync(grammarDiagnosticsPath(grammar)), grammarDiagnosticsPath(grammar)).toBe(true);
		const { entries } = readGrammarDiagnostics(grammar);
		expect(entries.filter((entry) => entry.code === 'grammar-diagnostics-read-error')).toEqual([]);
		const declared = entries
			.filter((entry) => entry.code === 'conflict-unnecessary-upstream')
			.map((entry) => conflictKey((entry.details as { readonly symbols: readonly string[] }).symbols));
		const tabled = DIFFERENTIALS.filter((entry) => entry.grammar === grammar).map((entry) => conflictKey(entry.conflict));
		expect(tabled.toSorted()).toEqual(declared.toSorted());
	});

	describe.each(DIFFERENTIALS.map((entry) => [`${entry.grammar} [${entry.conflict.join(', ')}]`, entry] as const))('%s', (_name, entry) => {
		const reshapes = entry.reshapes ?? [];

		it.each(entry.reads)('reads %j as upstream does', async (text) => {
			using trees = await parsed(entry.grammar, text);
			expect(trees.theirs.hasError).toBe(false);
			expect(trees.mine.hasError).toBe(false);
			expect(differences(trees, reshapes).unexplained).toEqual([]);
		});

		it.runIf(reshapes.length > 0)('reshapes only where a reauthored or patched rule shows a node otherwise, and each reshape is met', async () => {
			const rewrites = rewritesIn(await evaluatedOf(entry.grammar));
			for (const { in: holder, by = holder } of reshapes) expect(rewrites(by), by).toBe(true);
			const met = new Set<Reshape>();
			for (const text of entry.reads) {
				using trees = await parsed(entry.grammar, text);
				for (const reshape of differences(trees, reshapes).used) met.add(reshape);
			}
			expect(reshapes.filter((reshape) => !met.has(reshape))).toEqual([]);
		});

		it.each(entry.narrowed ?? [])('refuses %j, which upstream reads, as a declared narrowing witnesses', async (text) => {
			using trees = await parsed(entry.grammar, text);
			expect(trees.theirs.hasError).toBe(false);
			expect(trees.mine.hasError).toBe(true);
			const raw = await evaluatedOf(entry.grammar);
			const witnessed = await Promise.all(
				Object.values(raw.ruleCauses ?? {}).flatMap((declaration) =>
					declaration.kind === 'reauthored'
						? declaration.causes.filter(({ witnesses = [] }) => witnesses.some((witness) => witness.text === text)).map(({ cause }) => invoke('ruleCauses', 'isNarrowing', cause))
						: []
				)
			);
			expect(witnessed).toContain(true);
		});

		it.each(entry.widened ?? [])("reads %j, which upstream refuses and the language's own parser accepts", async (text) => {
			expect(entry.grammar).toBe('typescript');
			using trees = await parsed(entry.grammar, text);
			expect(trees.theirs.hasError).toBe(true);
			expect(trees.mine.hasError).toBe(false);
			expect(typescriptParses(text)).toBe(true);
		});

		it.each((entry.misread ?? []).map((misread) => [misread.text, misread] as const))('misreads %j as the user ruled, and only as recorded', async (_text, { text, differs, ruled }) => {
			expect(ruled).toMatch(/^\d{4}-\d{2}-\d{2}$/);
			using trees = await parsed(entry.grammar, text);
			expect(trees.theirs.hasError).toBe(false);
			expect(trees.mine.hasError).toBe(false);
			expect(differences(trees, reshapes).unexplained).toEqual(differs);
		});

		it.each((entry.corrected ?? []).map((corrected) => [corrected.text, corrected] as const))('reads %j as the language does and upstream does not, by a reauthored or patched rule, and only as recorded', async (_text, { text, differs, by }) => {
			expect(rewritesIn(await evaluatedOf(entry.grammar))(by), by).toBe(true);
			using trees = await parsed(entry.grammar, text);
			expect(trees.theirs.hasError).toBe(false);
			expect(trees.mine.hasError).toBe(false);
			expect(differences(trees, reshapes).unexplained).toEqual(differs);
		});
	});
});
