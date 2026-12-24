import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ts from 'typescript6';
import { allGrammars } from '@sittir/codegen/grammars';
import type { GrammarName } from '@sittir/model/grammars';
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
			'var f = (a, b) => a;', 'var (a, b) = c;', '(a, b) = c;', 'if (x is (a, b)) {}', 'var f = (int a, int b) => a;',
			'var t = (a, b);', 'switch (x) { case (a, b): break; }', 'var r = x switch { (a, b) => 1, _ => 0 };', '(int a, var b) = c;'
		].map(inMethod)
	},
	{
		grammar: 'csharp',
		conflict: ['tuple_pattern', '_simple_name'],
		reads: ['if (x is (A, B)) {}', 'if (x is (int a, int b)) {}', 'var f = (A a, B b) => a;', 'var f = (a) => a;', 'var t = (A, B);'].map(inMethod)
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
		reads: ['if (x is var y) {}', 'if (x is var (a, b)) {}', 'var x = y is var var;'].map(inMethod)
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
		conflict: ['base_list'],
		reads: [
			'class C : A {}', 'class C : A, I {}', 'class C(int x) : A(x) {}', 'class C(int x) : N.A(x), I {}', 'class C : A(1);', 'class C<T> : A<T>, I where T : J {}',
			'struct S(int x) : I {}', 'interface I : J, K {}', 'enum E : byte {}', 'record R(int x) : A(x), I;'
		].map(line),
		reshapes: [{ kind: 'primary_constructor_base_type', in: 'base_list' }]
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
			{ kind: 'scoped_identifier', in: 'qualified_super', by: 'field_access' }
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
