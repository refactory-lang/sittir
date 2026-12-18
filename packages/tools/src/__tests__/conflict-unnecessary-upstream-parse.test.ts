import { describe, expect, it } from 'vitest';
import ts from 'typescript6';
import { allGrammars } from '@sittir/codegen/grammars';
import type { GrammarName } from '@sittir/model/grammars';
import { evaluateGrammar, invoke, type RawGrammar } from '../codegen-surface.ts';
import { readGrammarDiagnostics } from '../validate/grammar-diagnostics-file.ts';
import { treeParser, upstreamLanguageOf, type ParserLanguage, type TSNode } from '../validate/common.ts';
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

interface Differential {
	readonly grammar: GrammarName;
	readonly conflict: readonly string[];
	readonly reads: readonly string[];
	readonly reshapes?: readonly Reshape[];
	readonly narrowed?: readonly string[];
	readonly widened?: readonly string[];
	readonly misread?: readonly Misread[];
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
		grammar: 'java',
		conflict: ['_unannotated_type', 'primary_expression', 'scoped_type_identifier'],
		reads: [
			'a.b c;', 'a.b.c d;', 'a.b.c();', 'a.b.c = 1;', 'a.b[] c;', 'a.b<C> d;', 'a.b.c[] d = null;', 'x = A.B.class;', 'x = a.b::c;', 'x = A.B.this;',
			'A.B.super.c();', 'x = (a.b) c;', 'a.b<C>.D e;', 'x = a.b.c;', 'x = a.b[0];', 'x = a.b.c[0];', '@A a.b c;', 'a.@A b c;', 'final a.b c = d;',
			'for (a.b c : d) {}', 'try (a.b c = d) {}', 'x = a instanceof a.b.c;', 'x = a instanceof a.b.c d;', 'x = new a.b.c();', 'x = a.b.c.length;'
		].map(inMethod),
		reshapes: [{ kind: 'type_pattern', in: 'instanceof_expression' }]
	},
	{
		grammar: 'python',
		conflict: ['with_item', '_collection_elements'],
		reads: [
			'with (a, b):\n  pass\n', 'with (a, b) as c:\n  pass\n', 'with (a as b, c):\n  pass\n', 'with (a as b, c as d,):\n  pass\n',
			'with (a, *b) as c:\n  pass\n', 'with (a):\n  pass\n', 'with (yield):\n  pass\n'
		]
	},
	{
		grammar: 'python',
		conflict: ['type_alias_statement', 'primary_expression'],
		reads: [
			'type X = int', 'type = 1', 'type(x)', 'type.x = 1', 'type X[T] = list[T]', 'print(type)', 'type[0]', 'type, x = 1, 2', 'type: int = 1', 'type',
			'type X[*Ts] = tuple[*Ts]'
		].map(line),
		reshapes: [{ kind: 'type', in: 'type_alias_statement' }],
		narrowed: ['type a.b = int\n']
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
		reshapes: [{ kind: 'function_modifiers', in: 'function_item' }],
		narrowed: ['extern "C" unsafe fn f() {}\n']
	},
	{
		grammar: 'typescript',
		conflict: ['primary_expression', 'rest_pattern'],
		reads: ['(...a) => a;', '(a, ...b) => a;', '[a, ...b] = c;', '({a, ...b} = c);', '[...a] = b;', 'f(...a);', 'x = [...a];'].map(line)
	},
	{
		grammar: 'typescript',
		conflict: ['primary_expression', 'pattern'],
		reads: ['(a) => a;', '(a);', '(a, b) => a;', '(a, b);', '[a] = b;', '({a} = b);', 'for (a of b) {}', 'for ([a] of b) {}', '(a) => (b) => c;'].map(line)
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
		reads: ['({a = 1} = b);', '({a = 1}) => a;', '[{a = 1}] = b;', '({a: b = 1} = c);', 'for ({a = 1} of b) {}', 'let f = ({a = 1}) => a;', '({a = 1, b} = c);', 'x = {a: 1};', 'x = {a};'].map(line)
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
		reads: ['type T = (1);', 'type T = (true);', 'type T = (-1);', 'type T = (undefined);', 'let x = (undefined);', 'let f: (...undefined) => void;', 'let f = (...undefined) => 0;'].map(line)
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
		].map(line)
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

const languages = new Map<string, Promise<{ readonly upstream: ParserLanguage; readonly ours: ParserLanguage }>>();
function languagesOf(grammar: string): Promise<{ readonly upstream: ParserLanguage; readonly ours: ParserLanguage }> {
	let pending = languages.get(grammar);
	if (pending === undefined) {
		pending = Promise.all([upstreamLanguageOf(grammar), ourLanguageOf(grammar)]).then(([upstream, ours]) => ({ upstream, ours }));
		languages.set(grammar, pending);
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

async function parsed(grammar: string, text: string): Promise<{ readonly theirs: TSNode; readonly mine: TSNode; readonly upstreamHas: (kind: string) => boolean; readonly [Symbol.dispose]: () => void }> {
	const { upstream, ours } = await languagesOf(grammar);
	const upstreamParser = treeParser(upstream);
	const ourParser = treeParser(ours);
	const theirs = upstreamParser.parse(text);
	const mine = ourParser.parse(text);
	return {
		theirs: theirs.root,
		mine: mine.root,
		upstreamHas: (kind) => upstream.language.idForNodeType(kind, true) !== null,
		[Symbol.dispose]: () => {
			for (const owned of [theirs, mine, upstreamParser, ourParser]) owned[Symbol.dispose]();
		}
	};
}

function differences(theirs: TSNode, mine: TSNode, upstreamHas: (kind: string) => boolean, reshapes: readonly Reshape[]): { readonly unexplained: string[]; readonly used: Set<Reshape> } {
	const used = new Set<Reshape>();
	const reshapeOf = (nodes: readonly NamedNode[]): Reshape | undefined =>
		nodes.flatMap((node) => reshapes.filter((reshape) => reshape.kind === node.type && reshape.in === node.parent))[0];
	const upstreamAt = Map.groupBy(namedNodes(theirs), (node) => node.span);
	const oursAt = Map.groupBy(namedNodes(mine), (node) => node.span);
	const unexplained: string[] = [];
	const compare = (side: string, present: Map<string, NamedNode[]>, other: Map<string, NamedNode[]>, compared: (node: NamedNode) => boolean): void => {
		for (const [span, all] of present) {
			const nodes = all.filter(compared);
			if (nodes.length === 0 || other.has(span)) continue;
			const reshape = reshapeOf(nodes);
			if (reshape === undefined) unexplained.push(`${side} ${nodes.map((node) => `${node.type} in ${node.parent}`).join(' / ')} at ${span}`);
			else used.add(reshape);
		}
	};
	compare('only upstream reads', upstreamAt, oursAt, () => true);
	compare('only ours reads', oursAt, upstreamAt, (node) => upstreamHas(node.type));
	return { unexplained, used };
}

function typescriptParses(text: string): boolean {
	return ts.transpileModule(text, { reportDiagnostics: true, fileName: 'widened.ts' }).diagnostics?.length === 0;
}

describe("each conflict upstream declares and the reshaped grammar never reports gets a parse differential against upstream's parser", () => {
	it.each(allGrammars())("%s's conflict-unnecessary-upstream entries are the table's", (grammar) => {
		const declared = readGrammarDiagnostics(grammar)
			.entries.filter((entry) => entry.code === 'conflict-unnecessary-upstream')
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
			expect(differences(trees.theirs, trees.mine, trees.upstreamHas, reshapes).unexplained).toEqual([]);
		});

		it.runIf(reshapes.length > 0)('reshapes only where a reauthored or patched rule shows a node otherwise, and each reshape is met', async () => {
			const raw = await evaluatedOf(entry.grammar);
			const patched = new Set((raw.patchSites ?? []).map((site) => site.ownerKind));
			for (const { in: holder, by = holder } of reshapes) expect(raw.ruleCauses?.[by]?.kind === 'reauthored' || patched.has(by), by).toBe(true);
			const met = new Set<Reshape>();
			for (const text of entry.reads) {
				using trees = await parsed(entry.grammar, text);
				for (const reshape of differences(trees.theirs, trees.mine, trees.upstreamHas, reshapes).used) met.add(reshape);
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
			expect(differences(trees.theirs, trees.mine, trees.upstreamHas, reshapes).unexplained).toEqual(differs);
		});
	});
});
