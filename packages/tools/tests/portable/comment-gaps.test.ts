import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { languageByName } from '../../src/languages.ts';

interface Engine extends Disposable {
	readonly build: { file(structure: unknown): unknown };
	parse(source: string): unknown;
	render(node: unknown): { toString(): string };
}

const GRAMMARS = ['typescript', 'java', 'csharp', 'rust', 'python'] as const;

const uncommented = (structure: unknown): unknown => JSON.parse(JSON.stringify(structure, (key, value: unknown) => (key === '$trivia' ? undefined : value)));

describe.each(['arena', 'object'] as const)('a comment in a gap where the node takes none is read and written, in %s storage', (nodeStorage) => {
	const engines = new Map<string, Engine>();
	beforeAll(async () => {
		for (const grammar of GRAMMARS) engines.set(grammar, (await createEngine(await languageByName(grammar), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine);
	});
	afterAll(() => engines.forEach((engine) => engine[Symbol.dispose]()));

	it.each([
		['typescript', 'function f() {\n  return /* q */ ;\n}\n', '/* q */'],
		['typescript', 'for (;;) {\n  break /* q */ ;\n}\n', '/* q */'],
		['typescript', 'for (;;) {\n  continue /* q */ ;\n}\n', '/* q */'],
		['typescript', 'debugger /* q */ ;\n', '/* q */'],
		['typescript', 'type T = { [K in keyof T]- /* q */ ?: any };\n', '/* q */'],
		['typescript', 'type T = { - /* q */ readonly [K in keyof T]: any };\n', '/* q */'],
		['java', 'class A {\n  public /* q */ static void f() {}\n}\n', '/* q */'],
		['java', 'class A {\n  void f() {\n    x = new int[2][ /* q */ ];\n  }\n}\n', '/* q */'],
		['csharp', 'class A {\n  public /* q */ static int F() { return 0; }\n}\n', '/* q */'],
		['csharp', 'class A {\n  public int B { get; set /* q */ ; }\n}\n', '/* q */'],
		['csharp', 'class F<T> where T : class /* q */ ? {}\n', '/* q */'],
		['rust', 'fn f() {\n    foo:: /* q */ <8>();\n}\n', '/* q */'],
		['rust', 'fn f() {\n    foo:: /* q */ <u8>();\n}\n', '/* q */'],
		['rust', 'fn f() {\n    foo::<u8> /* q */ ();\n}\n', '/* q */'],
		['rust', 'fn f() {\n    foo:: // q\n    <u8>();\n}\n', '// q'],
		['python', 'x = (a < b  # q\n < c)\n', '# q'],
		['java', 'class A {\n  void f() {\n    a.b /* q */ ();\n  }\n}\n', '/* q */'],
		['java', 'class C extends A.B {\n  C(A a) {\n    a.super /* q */ ();\n  }\n}\n', '/* q */'],
		['java', 'class A {\n  void f() {\n    // before\n    a.b /* q */ (); // after\n  }\n}\n', '/* q */'],
		['java', 'class A {\n  void f() {\n    // before\n    a.b /* q */ (); // after\n  }\n}\n', '// before'],
		['java', 'class A {\n  void f() {\n    // before\n    a.b /* q */ (); // after\n  }\n}\n', '// after'],
		['java', 'class A {\n  void f() {\n    Collections./* q */<S>emptyList();\n  }\n}\n', '/* q */'],
		['java', 'class A {\n  void f() {\n    Collections.< S /* q */>emptyList();\n  }\n}\n', '/* q */'],
		['python', 'match x:\n    case {-1  # q\n          : y}:\n        pass\n', '# q'],
		['rust', 'fn main( /* q */ ) {\n    ;\n}\n', '/* q */'],
		['csharp', 'var a = $"{ /* q */ b}";\n', '{ /* q */'],
		['csharp', 'var a = $"{ /* q */ f(),3:x2}";\n', '{ /* q */'],
		['csharp', 'var a = $@"{ // q\n b}";\n', '{ // q']
	])('%s %j', (grammar, source, comment) => {
		const engine = engines.get(grammar)!;
		const built = (structure: unknown): string => String(engine.render(engine.build.file(structure)));
		const read = engine.parse(source);
		expect(JSON.stringify(read).split('"$value":" q')).toHaveLength(2);
		const out = built(read);
		expect(out.split(comment)).toHaveLength(2);
		expect(built(uncommented(engine.parse(out)))).toBe(built(uncommented(read)));
	});

	it.each([
		['java', 'class A {\n  char c = \'\\n\';\n}\n'],
		['csharp', 'var c = \'\\n\';\n'],
		['rust', 'fn f() {\n    let c = \'\\n\';\n}\n']
	])('refuses by name a comment given on the escape inside a %s character literal', (grammar, source) => {
		const engine = engines.get(grammar)!;
		const commented = JSON.parse(JSON.stringify(engine.parse(source)), (_, value: { $path?: string }) =>
			value?.$path === 'literal.string.escape' ? { ...value, $trivia: { leading: [{ $path: 'comment.block', $value: ' q ' }] } } : value
		) as unknown;
		expect(() => engine.build.file(commented)).toThrow('literal.string.escape holds no comments: it is written as text inside the node that holds it');
	});

	it('reads a comment the parser finds inside a regex literal, and refuses by name to write it there', () => {
		const engine = engines.get('typescript')!;
		const read = engine.parse('x = / /* q */ x/;\n');
		expect(() => engine.build.file(read)).toThrow('regex_pattern holds no comment of the kind comment_block before it');
	});

	it('reads a comment after the brace of a C# interpolation as inner to it', () => {
		const engine = engines.get('csharp')!;
		expect(JSON.stringify(engine.parse('var a = $"{ /* q */ b}";\n'))).toContain('"$path":"expression.interpolation","expression":"b","$trivia":{"inner":[{"$path":"comment.block","$value":" q "}]}');
	});

	it('refuses by name a comment given on a part that is built with the node holding it', () => {
		const { build } = engines.get('rust')! as unknown as { readonly build: { readonly expression: { call(structure: object): unknown } } };
		const argument = { $path: 'element.type_argument', argument: 8, $trivia: { leading: [{ $path: 'comment.block', $value: ' q ' }] } };
		expect(() => build.expression.call({ $path: 'expression.call', callee: 'f', arguments: [], typeArguments: [argument] })).toThrow('element.type_argument holds no comments: it is built as part of the node that holds it');
	});
});
