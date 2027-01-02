import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import { getActiveBackend } from '../../../typescript/src/backend.ts';
import { sideOwnersOf } from '../../../common/src/node-data.ts';
import { languageByName } from '../../src/languages.ts';

interface Built {
	readonly $trivia: { with(sides: { readonly leading: readonly string[] }): Built };
}

interface Engine extends Disposable {
	readonly build: { file(structure: object): Built; readonly declaration: { readonly type: { class(structure: object): Built } } };
	parse(source: string): { readonly statements: readonly unknown[] };
	project(node: Built): unknown;
	render(node: Built): { toString(): string };
	release(node: unknown): void;
}

const line = (text: string) => ({ $path: 'comment.line', $value: text });

describe('a portable read of TypeScript carries comments in $trivia', () => {
	let engine: Engine;
	beforeAll(async () => {
		engine = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict' })) as unknown as Engine;
	});
	afterAll(() => engine[Symbol.dispose]());

	const statement = (source: string): unknown => engine.parse(source).statements[0];

	it('puts a comment before a declaration on its leading side', () => {
		expect(statement('// a\nclass C {}\n')).toMatchObject({ $path: 'declaration.type.class', $trivia: { leading: [line(' a')] } });
	});

	it('gives a member wrapped by a kind with no path what that wrapper leads and trails', () => {
		expect(statement('class C {\n  /** doc */\n  a: string; // tail\n}\n')).toMatchObject({
			members: [{ $path: 'declaration.member.field', $trivia: { leading: [{ $path: 'comment.block.doc' }], trailing: [line(' tail')] } }]
		});
	});

	it("puts an empty body's comment on the function that holds the body's statements", () => {
		expect(statement('function f() {\n  // only\n}\n')).toMatchObject({ $path: 'declaration.function', statements: [], $trivia: { inner: [line(' only')] } });
	});

	it('reads a bare value that has a comment in its long form, and leaves the others bare', () => {
		expect(statement('f(a, /* two */ b);\n')).toMatchObject({
			arguments: ['a', { $path: 'identifier.simple', $value: 'b', $trivia: { leading: [{ $path: 'comment.block', $value: ' two ' }] } }]
		});
	});

	it('gives the structure that holds a bare token the comment beside it', () => {
		expect(statement('let x: /* t */ string = y;\n')).toMatchObject({
			declarators: [{ $trivia: { leading: [{ $path: 'comment.block', $value: ' t ' }] } }]
		});
	});

	it('reads the comments of a node it built, not only of one it parsed', () => {
		const built = engine.build.declaration.type.class({ $path: 'declaration.type.class', name: 'C', members: [] });
		expect(engine.project(built.$trivia.with({ leading: ['// made'] }))).toMatchObject({ $trivia: { leading: [line(' made')] } });
	});

	it('gives a structure without comments no $trivia', () => {
		expect(JSON.stringify(engine.parse('class C {\n  a: string;\n}\nfunction f() {\n\n}\n'))).not.toContain('$trivia');
	});
});

describe('a portable build writes the comments a structure carries', () => {
	let typescript: Engine;
	let python: Engine;
	beforeAll(async () => {
		typescript = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict' })) as unknown as Engine;
		python = (await createEngine(await languageByName('python'), { api: 'portable' as 'strict' })) as unknown as Engine;
	});
	afterAll(() => {
		typescript[Symbol.dispose]();
		python[Symbol.dispose]();
	});

	it.each([
		'// a\nclass C {}\n',
		'class C {\n  /** doc */\n  a: string; // tail\n}\n',
		'function f() {\n  // only\n}\n',
		'f(a, /* two */ b);\n',
		'// top\nconst x = 1; // one\n'
	])('reads %j back from what it built', (source) => {
		const read = typescript.parse(source);
		const written = String(typescript.render(typescript.build.file(read)));
		expect(typescript.parse(written)).toEqual(read);
	});

	it('keeps a comment that stood where the built node has no place for it', () => {
		const written = String(typescript.render(typescript.build.file(typescript.parse('let x: /* t */ string = y;\n'))));
		expect(written).toContain('/* t */');
	});

	it('writes another language\'s block comment as one line comment a line', () => {
		const built = python.build.file({
			$path: 'file',
			statements: [{ $path: 'expression.call', callee: 'f', arguments: [], $trivia: { leading: [{ $path: 'comment.block.doc', $value: ' a\n b ' }] } }]
		});
		expect(String(python.render(built))).toBe('# a\n# b\nf()\n');
	});
});

describe.each(['arena', 'object'] as const)('a portable read of a parsed node edited since, in %s storage', (nodeStorage) => {
	interface Node {
		$update(change: (draft: { readonly $trivia: { leading: readonly string[] }; readonly statements: unknown[] }) => void): void;
		readonly $trivia: { with(sides: { readonly leading: readonly string[] }): Node };
		$query(): { readonly $descendants: { ofType(kind: number): { at(index: number): Node } } };
		statements(): readonly Node[];
	}
	interface Direct extends Disposable {
		readonly kinds: Readonly<Record<string, number>>;
		parse(source: string): Node;
	}
	let direct: Direct;
	let portable: Engine;
	beforeAll(async () => {
		const typescript = await languageByName('typescript');
		direct = (await createEngine(typescript, { nodeStorage })) as unknown as Direct;
		portable = (await createEngine(typescript, { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
	});
	afterAll(() => {
		portable[Symbol.dispose]();
		direct[Symbol.dispose]();
	});

	const source = 'function f() {\n  a();\n}\n';
	const added = { leading: [{ $path: 'comment.line', $value: ' added' }] };

	it('finds a comment added to one of its descendants', () => {
		const file = direct.parse(source);
		const inside = file.$query().$descendants.ofType(direct.kinds['ExpressionStatement']!).at(0);
		inside.$update((draft) => void (draft.$trivia.leading = ['// added']));
		expect(portable.project(file as unknown as Built)).toMatchObject({ statements: [{ statements: [{ $trivia: added }] }] });
	});

	it('finds a comment on a node of another tree pushed into it', () => {
		const file = direct.parse(source);
		const other = direct.parse('// added\nb();\n').statements()[0]!;
		file.$update((draft) => void draft.statements.push(other));
		expect(portable.project(file as unknown as Built)).toMatchObject({ statements: [{}, { $trivia: added }] });
	});

	it('finds a comment on the copy an edit of it returns', () => {
		const statement = direct.parse(source).statements()[0]!;
		expect(portable.project(statement.$trivia.with({ leading: ['// added'] }) as unknown as Built)).toMatchObject({ $trivia: added });
	});

	it('loses a comment an edit removed, though it was read before the edit', () => {
		const file = direct.parse('function f() {\n  // old\n  a();\n}\n');
		expect(JSON.stringify(portable.project(file as unknown as Built))).toContain(' old');
		const inside = file.$query().$descendants.ofType(direct.kinds['ExpressionStatement']!).at(0);
		inside.$update((draft) => void (draft.$trivia.leading = []));
		expect(JSON.stringify(portable.project(file as unknown as Built))).not.toContain('$trivia');
	});

	it('finds a comment on a built node placed in it', () => {
		const file = direct.parse(source);
		const made = direct.parse('b();\n').statements()[0]!.$trivia.with({ leading: ['// added'] });
		file.$update((draft) => void draft.statements.push(made));
		expect(portable.project(file as unknown as Built)).toMatchObject({ statements: [{}, { $trivia: added }] });
	});

	it('keeps the comment of a statement projected alone, over a call or over a bare name', () => {
		const file = direct.parse('// lead\na();\nfoo; // tail\n');
		expect(portable.project(file.statements()[0] as unknown as Built)).toMatchObject({ $path: 'expression.call', $trivia: { leading: [{ $path: 'comment.line', $value: ' lead' }] } });
		expect(portable.project(file.statements()[1] as unknown as Built)).toEqual({ $path: 'identifier.simple', $value: 'foo', $trivia: { trailing: [{ $path: 'comment.line', $value: ' tail' }] } });
	});

	it('reads each part of it with its own comments, before and after an edit of another part', () => {
		const file = direct.parse('a();\n// two\nb();\n');
		const second = { leading: [{ $path: 'comment.line', $value: ' two' }] };
		expect(portable.project(file.statements()[1] as unknown as Built)).toMatchObject({ $trivia: second });
		file.statements()[0]!.$update((draft) => void (draft.$trivia.leading = ['// added']));
		expect(portable.project(file.statements()[1] as unknown as Built)).toMatchObject({ $trivia: second });
		expect(portable.project(file.statements()[0] as unknown as Built)).toMatchObject({ $trivia: added });
	});
});

describe.each(['arena', 'object'] as const)('comments stay with the value they belong to, in %s storage', (nodeStorage) => {
	let typescript: Engine;
	let other: Engine;
	let rust: Engine;
	beforeAll(async () => {
		typescript = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		other = (await createEngine(await languageByName('python'), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		rust = (await createEngine(await languageByName('rust'), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
	});
	afterAll(() => {
		typescript[Symbol.dispose]();
		other[Symbol.dispose]();
		rust[Symbol.dispose]();
	});

	const rebuilt = (engine: Engine, source: string): string => String(engine.render(engine.build.file(engine.parse(source))));

	it("keeps a nested call's comment when its function has one inside too", () => {
		expect(rebuilt(typescript, 'function f(/* parameter */) { g(/* argument */); }\n')).toBe('function f(/* parameter */) {\n  g(/* argument */);\n}\n');
	});

	it.each(['f(/* a */ 1, /* b */ 2);\n', 'f(/* a */ x, /* b */ y);\n'])('builds two commented leaves of %j', (source) => {
		expect(rebuilt(typescript, source)).toBe(source);
	});

	interface Calls {
		readonly expression: { call(structure: object): { $update(change: () => void): void } };
	}
	const noted = { $path: 'identifier', $value: 'x', $trivia: { leading: [{ $path: 'comment.block', $value: ' c ' }] } };
	const calling = (callee: string, ...given: readonly unknown[]): object => ({ $path: 'expression.call', callee, arguments: given });

	it('keeps the comment of a build a getter starts before the outer build has one', () => {
		let nested: unknown;
		const outer = {
			$path: 'expression.call',
			callee: 'f',
			get arguments() {
				nested = (typescript.build as unknown as Calls).expression.call(calling('g', noted));
				return ['y'];
			}
		};
		const built = typescript.build.file({ $path: 'file', statements: [outer] });
		expect(String(typescript.render(nested as Built))).toBe('g(/* c */ x)');
		expect(String(typescript.render(built))).toBe('f(y);\n');
	});

	it.each([
		['another argument of it', calling('f', undefined, noted), 'f(g(), /* c */ x)'],
		['its callee', { $path: 'expression.call', callee: noted, arguments: [undefined] }, '/* c */ x(g())']
	])('leaves a node given to a build editable when %s has a comment', (_name, shape, written) => {
		const { expression } = typescript.build as unknown as Calls;
		const given = expression.call(calling('g'));
		const structure = shape as { arguments: unknown[] };
		const built = expression.call({ ...structure, arguments: structure.arguments.map((argument) => argument ?? given) });
		expect(() => given.$update(() => {})).not.toThrow();
		expect(String(typescript.render(built as unknown as Built))).toBe(written);
	});

	const assigned = (right: unknown): object => ({ $path: 'file', statements: [{ $path: 'expression.assignment', left: 'x', right }] });
	const beside = (side: string): object => ({ [side]: [{ $path: 'comment.block', $value: ' n ' }] });
	const interpolated = (element: unknown): object => assigned({ $path: 'literal.string.interpolated', elements: [element] });

	it.each([
		['an escape', (side: string) => assigned({ $path: 'literal.string', elements: [{ $path: 'literal.string.escape', $value: 'n', $trivia: beside(side) }] })],
		['a text piece of a template', (side: string) => interpolated({ $path: 'literal.string.text', $value: 'one', $trivia: beside(side) })],
		['an interpolation', (side: string) => interpolated({ $path: 'expression.interpolation', expression: 'name', $trivia: beside(side) })],
		["a regex's pattern", (side: string) => assigned({ $path: 'literal.regex', pattern: { $path: 'literal.regex.pattern', $value: 'ab', $trivia: beside(side) } })]
	])('refuses a comment that would become the text of a string, beside %s', (_name, shape) => {
		for (const side of ['leading', 'trailing']) expect(() => typescript.build.file(shape(side))).toThrow('holds no comment');
	});

	it.each(['python', 'csharp'])('refuses a comment after a format specifier in %s, and writes one before it', async (grammar) => {
		using engine = (await createEngine(await languageByName(grammar), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		const formatted = (side: string): object => {
			const comment = { $path: grammar === 'python' ? 'comment.line' : 'comment.block', $value: ' n ' };
			const value = { $path: 'literal.string.interpolated', elements: [{ $path: 'expression.interpolation', expression: 'y', formatSpec: { $path: 'expression.interpolation.format', elements: ['N2'], $trivia: { [side]: [comment] } } }] };
			const statement = grammar === 'python' ? { $path: 'declaration.variable', name: 'x', value } : { $path: 'declaration.variable', type: 'var', declarators: [{ $path: 'declaration.variable', name: 'x', value }] };
			return { $path: 'file', statements: [statement] };
		};
		expect(() => engine.build.file(formatted('trailing'))).toThrow('holds no comment');
		expect(engine.parse(String(engine.render(engine.build.file(formatted('leading'))))).statements).toHaveLength(1);
	});

	it('refuses a comment whose holder was released before the build ended', () => {
		const call = {
			$path: 'expression.call',
			callee: 'f',
			get arguments() {
				const { expression } = typescript.build as unknown as Calls;
				typescript.release(expression.call(calling('g', noted)));
				return ['y'];
			}
		};
		expect(() => typescript.build.file({ $path: 'file', statements: [call] })).toThrow(/released|read before an edit|place/);
	});

	it("refuses a file's inner comment where the file has statements, and writes it in no call", () => {
		const file = { $path: 'file', statements: [calling('f'), calling('g')], $trivia: { inner: [{ $path: 'comment.block', $value: ' c ' }] } };
		expect(() => typescript.render(typescript.build.file(file))).toThrow('program is not empty');
	});

	it("builds a function's inner comment back into its empty parameters though its body has statements", () => {
		const source = 'fn f(/* c */) { a(); }\n';
		expect(rebuilt(rust, source)).toBe('fn f(/* c */) {\n    a();\n}\n');
	});

	it('builds an inner comment its read put beside a list with content, rather than refusing the read', async () => {
		using csharp = (await createEngine(await languageByName('csharp'), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		expect(rebuilt(csharp, 'var z = stackalloc int[ /* c */ ] { 1, 2, 3 };\n')).toBe('var z = /* c */ stackalloc int[] { 1, 2, 3 };\n');
	});

	it.each([
		'x = y\n# d\nz\n',
		'def f():\n    x = y\n    # d\n    z\n',
		'# d\na = 1\nb\n',
		'x = y\n# d\nz  # c\n'
	])('keeps a comment on the python name it stands before, in %j', (source) => {
		expect(rebuilt(other, source)).toBe(source.replace(/(\S)  #/g, '$1 #'));
	});

	it.each([
		['x = a as T; // c\n', 'x = a as T; // c\n'],
		['class C {\n  a: T; // c\n  b: U;\n}\n', 'class C {\n  a: T; // c\n  b: U;\n}\n'],
		['x = a // c\n;\n', 'x = a; // c\n']
	])('writes a comment after the semicolon of the statement it trails in %j', (source, written) => {
		expect(rebuilt(typescript, source)).toBe(written);
	});

	it('writes a comment after the semicolon in rust too', () => {
		expect(rebuilt(rust, 'fn f() { g(); // c\n }\n')).toBe('fn f() {\n    g(); // c\n}\n');
	});

	it.each([
		['x = 1\npass  # c\ny = 2\n', 'x = 1\npass\n# c\ny = 2\n'],
		['def f():\n    pass  # c\n    x = 1\n', 'def f():\n    pass\n    # c\n    x = 1\n'],
		['x = 1\n# c\nbreak\ny = 2\n', '# c\nx = 1\nbreak\ny = 2\n']
	])('gives a comment on a word that cannot hold it to the neighbour on its side, in %j', (source, written) => {
		expect(rebuilt(other, source)).toBe(written);
	});

	it.each([
		['if x:\n    break  # c\nelse:\n    g()\n', '# c\nif x:\n    break\nelse:\n    g()\n'],
		['if x:\n    pass  # c\nelif y:\n    g()\n', '# c\nif x:\n    pass\nelif y:\n    g()\n'],
		['if x:\n    a()\nelif y:\n    pass  # c\nelse:\n    g()\n', 'if x:\n    a()\n# c\nelif y:\n    pass\nelse:\n    g()\n'],
		['if x:\n    a()\nelif y:\n    pass  # c\n', 'if x:\n    a()\nelif y:\n    pass # c\n'],
		['try:\n    pass  # c\nexcept E:\n    g()\n', '# c\ntry:\n    pass\nexcept E:\n    g()\n'],
		['try:\n    g()\nexcept E:\n    pass  # c\nfinally:\n    h()\n', 'try:\n    g()\nexcept E:\n    pass # c\nfinally:\n    h()\n'],
		['for i in x:\n    pass  # c\nelse:\n    g()\n', '# c\nfor i in x:\n    pass\nelse:\n    g()\n'],
		['while x:\n    continue  # c\nelse:\n    g()\n', '# c\nwhile x:\n    continue\nelse:\n    g()\n'],
		['if x:\n    break  # c\ny = 1\n', 'if x:\n    break # c\ny = 1\n'],
		['if x:\n    pass  # c\n    pass\n', 'if x:\n    pass\n    pass # c\n'],
		['x = 1\npass  # c\npass\n', 'x = 1\npass\npass # c\n']
	])('writes a comment on a bare word before no later statement, in %j', (source, written) => {
		expect(rebuilt(other, source)).toBe(written);
	});

	it('carries no comment past a bare name that opens a block', () => {
		expect(rebuilt(other, 'if a:\n  # one\n  b\n    # four\n  c\n')).toBe('# one\nif a:\n    b\n    # four\n    c\n');
	});

	it("keeps a comment through a build another engine's build interrupts", () => {
		const call = {
			$path: 'expression.call',
			callee: 'f',
			get arguments() {
				other.build.file({ $path: 'file', statements: [] });
				return ['y'];
			}
		};
		const commented = { $path: 'identifier', $value: 'x', $trivia: { leading: [{ $path: 'comment.block', $value: ' c ' }] } };
		const built = typescript.build.file({ $path: 'file', statements: [{ $path: 'expression.call', callee: 'f', arguments: [commented, call] }] });
		expect(String(typescript.render(built))).toBe('f(/* c */ x, f(y));\n');
	});

	it.each([
		['m!(a /* c */ b);\n', ['identifier.simple a', 'b']],
		['m!(x => /* c */ y);\n', ['x', '=>', 'identifier.simple y']]
	])('reads the commented token of %j in its long form, and writes the comment back inside the group', (source, tokens) => {
		const read = rust.parse(source) as unknown as { statements: [{ arguments: { tokens: unknown[]; $trivia?: unknown } }] };
		const group = read.statements[0].arguments;
		expect(group.tokens.map((token) => (typeof token === 'string' ? token : `${(token as { $path: string }).$path} ${(token as { $value: string }).$value}`))).toEqual(tokens);
		expect(group.$trivia).toBeUndefined();
		expect(rebuilt(rust, source)).toBe(source);
	});

	it('places no comment of a build that failed in the build after it', () => {
		const commented = { $path: 'identifier', $value: 'x', $trivia: { leading: [{ $path: 'comment.block', $value: ' lost ' }] } };
		expect(() => typescript.build.file({ $path: 'file', statements: [{ $path: 'expression.call', callee: 'f', arguments: [commented, { $path: 'statement.none' }] }] })).toThrow();
		expect(String(typescript.render(typescript.build.file({ $path: 'file', statements: ['g'] })))).toBe('g;\n');
	});

	it('places no comment of a build that failed, when another engine stood between it and its caller', () => {
		const commented = { $path: 'identifier', $value: 'x', $trivia: { leading: [{ $path: 'comment.block', $value: ' lost ' }] } };
		const failing = {
			$path: 'file',
			get statements(): never {
				(typescript.build as unknown as { identifier(structure: object): unknown }).identifier(commented);
				throw new Error('the inner build failed');
			}
		};
		const call = {
			$path: 'expression.call',
			callee: 'f',
			get arguments() {
				expect(() => other.build.file(failing)).toThrow('the inner build failed');
				return ['y'];
			}
		};
		expect(String(typescript.render(typescript.build.file({ $path: 'file', statements: [call] })))).toBe('f(y);\n');
	});

	it.each([
		[{ $path: 'comment.block', $value: null }, 'comment.block.$value takes text, not null'],
		[{ $path: 'comment.line', $value: 7 }, 'comment.line.$value takes text, not 7'],
		[{ $path: 'comment.line.doc', $value: 'd', extra: 1 }, 'comment.line.doc takes no extra']
	])('refuses the comment %j by name in every language', (comment, message) => {
		for (const engine of [typescript, other]) {
			expect(() => engine.build.file({ $path: 'file', statements: [], $trivia: { inner: [comment] } })).toThrow(message);
		}
	});
});

describe("a doc comment's text stands between its marks", () => {
	const engines = new Map<string, Engine>();
	const engineOf = async (grammar: string): Promise<Engine> => {
		if (!engines.has(grammar)) engines.set(grammar, (await createEngine(await languageByName(grammar), { api: 'portable' as 'strict' })) as unknown as Engine);
		return engines.get(grammar)!;
	};
	afterAll(() => {
		for (const engine of engines.values()) engine[Symbol.dispose]();
	});
	const call = (comment: object): object => ({ $path: 'file', statements: [{ $path: 'expression.call', callee: 'f', arguments: [], $trivia: { leading: [comment] } }] });

	it.each([
		['typescript', '/** bd */\nf();\n', { $path: 'comment.block.doc', $value: ' bd ' }],
		['rust', '/// d\nfn f() {}\n', { $path: 'comment.line.doc', $value: ' d' }],
		['csharp', '/// d\nclass A {}\n', { $path: 'comment.line.doc', $value: ' d' }],
		['rust', '/** bd */\nfn f() {}\n', { $path: 'comment.block.doc', $value: ' bd ' }]
	])('reads and writes back a %s doc comment in %j', async (grammar, source, comment) => {
		const engine = await engineOf(grammar);
		const read = engine.parse(source) as unknown as { statements: [{ $trivia: { leading: unknown[] } }] };
		expect(read.statements[0].$trivia.leading).toEqual([comment]);
		expect(String(engine.render(engine.build.file(read)))).toContain(source.slice(0, source.indexOf('\n')));
	});

	it.each([
		['comment.line.doc', { typescript: '/** d */', rust: '/// d ', python: '# d ', go: '// d ', csharp: '/// d ' }],
		['comment.block.doc', { typescript: '/** d */', rust: '/** d */', python: '# d\n', go: '// d\n' }]
	])('writes a %s in every language', async (path, written) => {
		for (const [grammar, text] of Object.entries(written)) {
			const engine = await engineOf(grammar);
			expect(String(engine.render(engine.build.file(call({ $path: path, $value: ' d ' })))), grammar).toContain(text);
		}
	});

	const LANGUAGES = ['typescript', 'rust', 'python', 'go', 'java', 'csharp'];

	it.each([
		['comment.line', ' n', ['// n', '// n', '# n', '// n', '// n', '// n']],
		['comment.block', ' n ', ['/* n */', '/* n */', '# n', '/* n */', '/* n */', '/* n */']],
		['comment.line.doc', ' n', ['/** n */', '/// n', '# n', '// n', '/** n */', '/// n']],
		['comment.block.doc', ' n ', ['/** n */', '/** n */', '# n', '// n', '/** n */', '/** n */']],
		['comment.line.doc.inner', ' n', ['/** n */', '//! n', '# n', '// n', '/** n */', '/// n']],
		['comment.block.doc.inner', ' n ', ['/** n */', '/*! n */', '# n', '// n', '/** n */', '/** n */']],
		['comment.html', '<!-- n', ['<!-- n', '// n', '# n', '// n', '// n', '// n']]
	])('lowers a %s into each language, which reads it back', async (path, value, written) => {
		for (const [at, grammar] of LANGUAGES.entries()) {
			const engine = await engineOf(grammar);
			const out = String(engine.render(engine.build.file({ $path: 'file', statements: [], $trivia: { inner: [{ $path: path, $value: value }] } })));
			expect(out.replace(/\n$/, ''), grammar).toBe(written[at]);
			expect(JSON.stringify(engine.parse(out)), grammar).toContain('"$path":"comment.');
		}
	});

	it.each([
		['typescript', 'comment.block', ' a /* x */ b ', '// a /* x */ b'],
		['typescript', 'comment.block', ' a */ b ', '// a */ b'],
		['go', 'comment.block', ' x /* y */\n z ', '// x /* y */\n// z'],
		['typescript', 'comment.line.doc', ' see /*/x', '// see /*/x'],
		['typescript', 'comment.html', ' n', '// n'],
		['go', 'comment.line.doc', '/x', '///x'],
		['typescript', 'comment.block', '/ /* y */', '/// /* y */'],
		['python', 'comment.line.doc', '/x', '#/x']
	])('writes in %s a %s of %j with the form that can hold it', async (grammar, path, value, written) => {
		const engine = await engineOf(grammar);
		expect(String(engine.render(engine.build.file(call({ $path: path, $value: value }))))).toContain(written);
	});

	const written = async (grammar: string, ...comments: readonly object[]): Promise<string> => {
		const engine = await engineOf(grammar);
		return String(engine.render(engine.build.file({ $path: 'file', statements: [], $trivia: { inner: comments } }))).replace(/\n$/, '');
	};

	it.each([
		['python', 'comment.block', '\n * a\n * b\n ', '# a\n# b'],
		['python', 'comment.block', '\nplain\n  deeper\n', '#plain\n#  deeper'],
		['python', 'comment.block', '\n * a\n b\n ', '# * a\n# b'],
		['python', 'comment.block', '\n\n * a\n * b\n ', '# a\n# b'],
		['python', 'comment.block', '\n *a\n * b\n ', '#*a\n# b'],
		['go', 'comment.block.doc', '\n * a\n * b\n ', '// a\n// b'],
		['typescript', 'comment.line.doc', ' see */x', '// see */x']
	])('writes in %s the lines of a %s of %j', async (grammar, path, value, text) => {
		expect(await written(grammar, { $path: path, $value: value })).toBe(text);
	});

	it.each(['typescript', 'java'])('writes a run of doc lines as one block in %s, which a plain comment ends', async (grammar) => {
		const doc = (value: string) => ({ $path: 'comment.line.doc', $value: value });
		expect(await written(grammar, doc(' a'), doc(' b'))).toBe('/**\n * a\n * b\n */');
		const broken = await written(grammar, doc(' a'), { $path: 'comment.line', $value: ' x' }, doc(' b'));
		for (const part of ['/** a */', '// x', '/** b */']) expect(broken).toContain(part);
	});

	it.each(['typescript', 'java'])('lowers alone, in %s, the line of a run that no doc block takes', async (grammar) => {
		const doc = (value: string) => ({ $path: 'comment.line.doc', $value: value });
		expect(await written(grammar, doc(' a'), doc(' b'), doc(' see */x'), doc(' c'), doc(' d'))).toBe('/**\n * a\n * b\n */\n// see */x\n/**\n * c\n * d\n */');
	});

	it.each([
		['typescript', 'comment.block', '* x ', '/* * x */'],
		['java', 'comment.block', '* x ', '/* * x */'],
		['csharp', 'comment.block', '* x ', '/* * x */'],
		['rust', 'comment.block', '! jquery ', '/* ! jquery */'],
		['rust', 'comment.block', '* x ', '/* * x */'],
		['rust', 'comment.line', '/x', '// /x'],
		['csharp', 'comment.line', '/x', '// /x'],
		['rust', 'comment.line', '!x', '// !x'],
		['rust', 'comment.html', '<!--! n', '// ! n']
	])('puts a space in front of a plain comment %s would read as a doc comment: a %s of %j', async (grammar, path, value, text) => {
		expect(await written(grammar, { $path: path, $value: value })).toBe(text);
	});

	it.each([
		['rust', 'comment.line', '//x', '////x'],
		['typescript', 'comment.line', '!x', '//!x'],
		['typescript', 'comment.line', '/x', '///x'],
		['go', 'comment.line', '/x', '///x'],
		['java', 'comment.block', '! x ', '/*! x */'],
		['rust', 'comment.block', '** x ', '/*** x */'],
		['rust', 'comment.block', '*', '/***/'],
		['csharp', 'comment.block', '*', '/***/']
	])('leaves a plain comment %s reads as one as it is: a %s of %j', async (grammar, path, value, text) => {
		expect(await written(grammar, { $path: path, $value: value })).toBe(text);
	});

	it.each(['typescript', 'rust'])('takes a doc comment with no $value in %s as one with no text', async (grammar) => {
		const engine = await engineOf(grammar);
		const outcome = (comment: object): string => {
			try {
				return String(engine.render(engine.build.file({ $path: 'file', statements: [], $trivia: { inner: [comment] } })));
			} catch (cause) {
				return (cause as Error).message;
			}
		};
		for (const $path of ['comment.line.doc', 'comment.block.doc']) expect(outcome({ $path })).toBe(outcome({ $path, $value: '' }));
	});
});

describe.each(['arena', 'object'] as const)('every comment of a source is read exactly once, in %s storage', (nodeStorage) => {
	const read = async (grammar: string, source: string): Promise<readonly string[]> => {
		using engine = (await createEngine(await languageByName(grammar), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		return (JSON.stringify(engine.parse(source)).match(/"\$path":"comment\.[a-z.]+","\$value":"[^"]*"/g) ?? []).map((found) => found.slice(found.lastIndexOf(':"') + 2, -1));
	};

	it.each([
		['rust', 'type F = fn(u8, /*i*/ u8);\n', ['i']],
		['rust', 'type F = fn(A, /*i*/ u8);\n', ['i']],
		['python', '# 1\nif a:\n  b\n# 2\nelif c:\n  d\n# 3\nelse:\n  f\n', [' 1', ' 2', ' 3']],
		['python', 'if a:\n  b\n# 2\nelse:\n  f\n', [' 2']],
		['typescript', '// c\nfoo\n// d\n', [' c', ' d']],
		['typescript', '\n// c\n', [' c']],
		['python', '\n# c\n', [' c']],
		['typescript', 'class C {\n  // first\n  a: string;\n  // last\n}\n', [' first', ' last']]
	])('reads the comments of %s %j', async (grammar, source, comments) => {
		expect([...(await read(grammar, source))].sort()).toEqual([...comments].sort());
	});
});

describe('a comment the target cannot write is refused by name', () => {
	it('names the comment, its path and the reason', async () => {
		using typescript = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict' })) as unknown as Engine;
		const file = { $path: 'file', statements: [], $trivia: { inner: [{ $path: 'comment.line', $value: ' a\n b' }] } };
		expect(() => typescript.build.file(file)).toThrow('the comment.line " a\\n b" can\'t be written here: ');
	});
});

describe('a comment carried into another language leaves the code meaning what it did', () => {
	const engines = new Map<string, Engine>();
	beforeAll(async () => {
		for (const grammar of ['typescript', 'rust', 'python', 'go']) engines.set(grammar, (await createEngine(await languageByName(grammar), { api: 'portable' as 'strict' })) as unknown as Engine);
	});
	afterAll(() => engines.forEach((engine) => engine[Symbol.dispose]()));

	const uncommented = (structure: unknown): object => JSON.parse(JSON.stringify(structure, (key, value: unknown) => (key === '$trivia' ? undefined : value))) as object;
	const written = (to: string, structure: unknown): string => String(engines.get(to)!.render(engines.get(to)!.build.file(structure as object)));
	const carried = (from: string, to: string, source: string): { out: string; bare: string } => {
		const read = engines.get(from)!.parse(source);
		return { out: written(to, read), bare: written(to, uncommented(read)) };
	};
	const meaning = (grammar: string, source: string): string => written(grammar, uncommented(engines.get(grammar)!.parse(source)));

	it.each([
		['rust', 'python', 'fn f() -> u8 {\n    return /* n */ x;\n}\n'],
		['typescript', 'python', 'function f() {\n  return /* n */ x;\n}\n'],
		['rust', 'typescript', 'fn f() -> u8 {\n    return // n\n        x;\n}\n'],
		['rust', 'typescript', 'fn f() -> u8 {\n    return /* a /* n */ */ x;\n}\n']
	])('a returned value from %s to %s', (from, to, source) => {
		const { out, bare } = carried(from, to, source);
		expect(meaning(to, out)).toBe(bare);
	});

	it('does not end a Go line after an operand the next line continues', () => {
		const { out } = carried('rust', 'go', 'fn f() {\n    g(a // n\n        + b);\n}\n');
		expect(out).not.toMatch(/\ba \/\/ n\n/);
	});
});

describe.each(['arena', 'object'] as const)('a parsed tree names its commented nodes once, in %s storage', (nodeStorage) => {
	it('however many of its parts are projected', async () => {
		const status = getActiveBackend();
		if (status.name !== 'native') throw new Error(status.reason);
		using listed = vi.spyOn(status.native as unknown as Record<'arenaSideOwners' | 'sideOwners', () => unknown>, nodeStorage === 'arena' ? 'arenaSideOwners' : 'sideOwners');
		const typescript = await languageByName('typescript');
		using direct = (await createEngine(typescript, { nodeStorage })) as unknown as { parse(source: string): { statements(): readonly object[] } } & Disposable;
		using portable = (await createEngine(typescript, { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		const parts = direct.parse(Array.from({ length: 1000 }, (_, at) => `// ${at}\nfunction f${at}() {}\n`).join('')).statements();
		for (const [at, part] of parts.entries()) expect(portable.project(part as Built)).toMatchObject({ $trivia: { leading: [{ $path: 'comment.line', $value: ` ${at}` }] } });
		expect(sideOwnersOf(parts.at(-1)!)).toHaveLength(2000);
		expect(listed).toHaveBeenCalledTimes(1);
	});
});

describe.each(['arena', 'object'] as const)('a commented structure built in an edit callback, in %s storage', (nodeStorage) => {
	type Builders = {
		statement: { return(structure: object): unknown };
		identifier: { simple(structure: object): unknown };
		declaration: { function(structure: object): { $update(edit: (draft: { name: unknown; body: { statements: unknown[] } }, build: Builders) => void): void } };
		comment: { line(structure: object): unknown };
	};
	const named = (name: string, trivia?: object) => ({ $path: 'identifier.simple', $value: name, ...(trivia && { $trivia: trivia }) });
	const returning = (expression: unknown, trivia?: object) => ({ $path: 'statement.return', expression, ...(trivia && { $trivia: trivia }) });

	it.each([
		['above a statement', () => returning(named('a'), { leading: [line(' n')] })],
		['behind a statement', () => returning(named('a'), { trailing: [line(' n')] })],
		['before a name', () => returning(named('a', { leading: [{ $path: 'comment.block', $value: ' n ' }] }))],
		['behind a name', () => returning(named('a', { trailing: [{ $path: 'comment.block', $value: ' n ' }] }))],
		['given as a built node', (build: Builders) => returning(named('a'), { leading: [build.comment.line(line(' n'))] })]
	] as const)('is the one built outside it: a comment %s', async (_, commented) => {
		using engine = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		const build = engine.build as unknown as Builders;
		const edited = build.declaration.function({ name: 'f', parameters: [], statements: [] });
		edited.$update((draft, drafting) => {
			draft.body.statements.push(drafting.statement.return(commented(build)));
		});
		const direct = build.declaration.function({ name: 'f', parameters: [], statements: [returning(named('a'))] });
		const given = build.declaration.function({ name: 'f', parameters: [], statements: [commented(build)] });
		expect(String(edited)).toBe(String(given));
		expect(String(edited)).not.toBe(String(direct));
	});

	it('is the one built outside it: a value set into a single slot', async () => {
		using engine = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		const build = engine.build as unknown as Builders;
		const name = named('h', { leading: [{ $path: 'comment.block', $value: ' n ' }] });
		const edited = build.declaration.function({ name: 'f', parameters: [], statements: [] });
		edited.$update((draft, drafting) => {
			draft.name = drafting.identifier.simple(name);
		});
		expect(String(edited)).toBe(String(build.declaration.function({ name, parameters: [], statements: [] })));
		expect(String(edited)).toContain('/* n */');
	});

	it('takes a comment built in the same callback', async () => {
		using engine = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		const build = engine.build as unknown as Builders;
		const edited = build.declaration.function({ name: 'f', parameters: [], statements: [] });
		edited.$update((draft, drafting) => {
			draft.body.statements.push(drafting.statement.return(returning(named('a'), { leading: [drafting.comment.line(line(' n'))] })));
		});
		expect(String(edited)).toBe(String(build.declaration.function({ name: 'f', parameters: [], statements: [returning(named('a'), { leading: [line(' n')] })] })));
	});

	type Sided = { $trivia: { leading: unknown[] }; expression: { $trivia: { leading: unknown[] } } };
	const note = { $path: 'comment.block', $value: ' n ' };
	it.each([
		['pushed onto the node', (last: Sided): void => void last.$trivia.leading.push('// x'), (): object => returning(named('a'), { leading: [line(' n'), line(' x')] }), { leading: [line(' n')] }],
		['assigned over the node', (last: Sided): void => void (last.$trivia.leading = ['// x']), (): object => returning(named('a'), { leading: [line(' x')] }), { leading: [line(' n')] }],
		['pushed onto a value inside it', (last: Sided): void => void last.expression.$trivia.leading.push('/* x */'), (): object => returning(named('a', { leading: [note, { $path: 'comment.block', $value: ' x ' }] })), undefined]
	] as const)('keeps both when the callback has a comment %s', async (_, edit, expected, onStatement) => {
		using engine = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		const build = engine.build as unknown as Builders;
		const edited = build.declaration.function({ name: 'f', parameters: [], statements: [] });
		edited.$update((draft, drafting) => {
			draft.body.statements.push(drafting.statement.return(returning(onStatement === undefined ? named('a', { leading: [note] }) : named('a'), onStatement)));
			edit(draft.body.statements.at(-1) as Sided);
		});
		expect(String(edited)).toBe(String(build.declaration.function({ name: 'f', parameters: [], statements: [expected()] })));
	});

	it('shows the callback the comments of a node it has just built', async () => {
		using engine = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		const build = engine.build as unknown as Builders;
		const edited = build.declaration.function({ name: 'f', parameters: [], statements: [] });
		let seen = 0;
		edited.$update((draft, drafting) => {
			draft.body.statements.push(drafting.statement.return(returning(named('a'), { leading: [line(' n')] })));
			seen = (draft.body.statements.at(-1) as Sided).$trivia.leading.length;
		});
		expect(seen).toBe(1);
	});

	it('leaves the tree as it was when the callback throws after building, and no comment behind', async () => {
		using engine = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		const build = engine.build as unknown as Builders;
		const edited = build.declaration.function({ name: 'f', parameters: [], statements: [] });
		const before = String(edited);
		expect(() =>
			edited.$update((draft, drafting) => {
				draft.body.statements.push(drafting.statement.return(returning(named('a', { leading: [{ $path: 'comment.block', $value: ' n ' }] }), { leading: [line(' n')] })));
				throw new Error('stop');
			})
		).toThrow('stop');
		expect(String(edited)).toBe(before);
		expect(String(build.statement.return(returning(named('a'))))).toBe('return a;');
	});

	it('is the one built outside it: a comment inside an empty body', async () => {
		using engine = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		const build = engine.build as unknown as Builders;
		const empty = { $path: 'declaration.function', name: 'g', parameters: [], statements: [], $trivia: { inner: [line(' n')] } };
		const edited = build.declaration.function({ name: 'f', parameters: [], statements: [] });
		edited.$update((draft, drafting) => {
			draft.body.statements.push(drafting.declaration.function(empty));
		});
		const given = build.declaration.function({ name: 'f', parameters: [], statements: [empty] });
		expect(String(edited)).toBe(String(given));
		expect(String(edited)).toContain('// n');
	});
});

describe.each(['arena', 'object'] as const)('comments handed on by two nodes keep their order, and an edit takes what a build takes, in %s storage', (nodeStorage) => {
	const engines = new Map<string, any>();
	beforeAll(async () => {
		for (const grammar of ['python', 'csharp', 'go', 'typescript', 'rust', 'java']) engines.set(grammar, await createEngine(await languageByName(grammar), { api: 'portable' as 'strict', nodeStorage }));
	});
	afterAll(() => engines.forEach((engine) => engine[Symbol.dispose]()));

	const rebuild = (source: string): string => {
		const python = engines.get('python');
		return String(python.render(python.build.file(python.parse(source))));
	};

	it.each([
		['def f():\n    pass  # FIRST\n    # LAST\n', 'def f():\n    pass # FIRST\n# LAST\n'],
		['if x:\n    pass  # noqa\n    # last\ny\n', 'if x:\n    pass # noqa\n# last\ny\n'],
		['if x:\n    pass  # noqa\n    # last\nelse:\n    y\n', '# noqa\n# last\nif x:\n    pass\nelse:\n    y\n'],
		['if x:\n    pass\nelif y:  # head\n    # first\n    a  # tail\n', 'if x:\n    pass\nelif y:\n    # head\n    # first\n    a # tail\n'],
		['if x:\n    g()  # noqa\n    # last\ny\n', 'if x:\n    g() # noqa\n    # last\ny\n']
	])('writes the comments of %j in their order', (source, written) => {
		expect(rebuild(source)).toBe(written);
	});

	it.each([
		['python', 'def f():\n    pass  # type: ignore[name-defined]\n    pass  # SECOND\n    missing()\n', '# type: ignore[name-defined]\ndef f():\n    pass\n    pass\n    # SECOND\n    missing()\n'],
		['python', 'True\nFalse  # a\n# b\nNone\n', 'True\nFalse\nNone # a\n# b\n'],
		['csharp', 'class C { void F() { break; // a\n // b\n continue; // c\n g(); } }\n', 'class C\n{\n    // a\n    // b\n    void F()\n    {\n        break;\n        continue;\n        // c\n        g();\n    }\n}\n'],
		['typescript', 'function f() {\n    ; // a\n    ; // b\n    g();\n}\n', '// a\nfunction f() {\n  ;;\n  // b\n  g();\n}\n'],
		['go', '// a\npackage main // b\n', '// a\npackage main // b\n']
	])('moves no comment past a later statement or a keyword, in %s: %j', (grammar, source, written) => {
		const engine = engines.get(grammar);
		expect(String(engine.render(engine.build.file(engine.parse(source))))).toBe(written);
	});

	it.each([
		['python', 'def f():\n    g()\n    # type: ignore\n    pass\n', '# type: ignore\ndef f():\n    g()\n    pass\n'],
		['typescript', 'function f() {\n    g();\n    // c\n    ;\n}\n', '// c\nfunction f() {\n  g();;\n}\n'],
		['rust', 'fn f() {\n    g();\n    // c\n    ;\n}\n', '// c\nfn f() {\n    g();;\n}\n'],
		['go', 'package p\n\nfunc f() {\n\tg()\n\t// c\n\t;\n}\n', 'package p\n\n// c\nfunc f() {\n\tg()\n\t;\n}\n'],
		['java', 'class A {\n    void f() {\n        g();\n        // c\n        ;\n    }\n}\n', 'class A {\n    // c\n    void f() {\n        g();;\n    }\n}\n'],
		['csharp', 'class A\n{\n    void f()\n    {\n        g();\n        // c\n        break;\n    }\n}\n', 'class A\n{\n    // c\n    void f()\n    {\n        g();\n        break;\n    }\n}\n']
	])('puts no comment in front of a fixed token behind the statement before it, in %s: %j', (grammar, source, written) => {
		const engine = engines.get(grammar);
		expect(String(engine.render(engine.build.file(engine.parse(source))))).toBe(written);
	});

	it('keeps a comment in front of a fixed token behind an item a comma lists it with', () => {
		const rust = engines.get('rust');
		const source = 'fn f() {\n    match x {\n        D {\n            f: g,\n            // c\n            ..\n        } => g,\n    }\n}\n';
		expect(String(rust.render(rust.build.file(rust.parse(source))))).toBe('fn f() {\n    match x {\n        D { f: g, // c\n        .. } => g\n    }\n}\n');
	});

	it.each([
		['python', 'def f():\n    g("中中中")\n    # a, b\n    pass\n', '# a, b\ndef f():\n    g("中中中")\n    pass\n'],
		['rust', 'fn f() {\n    match x {\n        D {\n            f: "中中中中中中中中",\n            // c\n            ..\n        } => g,\n    }\n}\n', 'fn f() {\n    match x {\n        D { f: "中中中中中中中中", // c\n        .. } => g\n    }\n}\n'],
		['python', 'try:  # 中中中中中中中中\n    # 中中中中中中中中\n    g()\nfinally:\n    h()\n', 'try:\n    # 中中中中中中中中\n    # 中中中中中中中中\n    g()\nfinally:\n    h()\n']
	])('places a comment the same when the text before it is wider in bytes than in characters, in %s: %j', (grammar, source, written) => {
		const engine = engines.get(grammar);
		expect(String(engine.render(engine.build.file(engine.parse(source))))).toBe(written);
	});

	it.each([
		['python', 'class A:\n    x = 1\n\n    @property  # type: ignore[misc]\n    def f(self):\n        return 1\n', 'class A:\n    x = 1\n    # type: ignore[misc]\n    @property\n    def f(self):\n        return 1\n'],
		['python', 'class A:\n    @staticmethod  # one\n    def f():\n        return 1\n', 'class A:\n    # one\n    @staticmethod\n    def f():\n        return 1\n'],
		['python', 'class A:\n    @a  # one\n    # between\n    @b  # two\n    def f(self):\n        return 1\n', 'class A:\n    @a # one\n    # between\n    @b # two\n    def f(self):\n        return 1\n'],
		['python', 'g()\n\n@a  # one\n# between\n@b  # two\ndef f():\n    return 1\n', 'g()\n@a # one\n# between\n@b # two\ndef f():\n    return 1\n'],
		['typescript', 'class A {\n    @a // one\n    @b // two\n    f() {\n        return 1;\n    }\n}\n', 'class A {\n  // one\n  // two\n  @a\n  @b\n  f() {\n    return 1;\n  }\n}\n'],
		['rust', '#[inline] // one\n#[cold] // two\nfn f() {}\n', '#[inline] // one\n#[cold] // two\nfn f() {}\n'],
		['java', 'class A {\n    @Override // one\n    public void f() {}\n}\n', 'class A {\n    @Override // one\n    public void f() {}\n}\n'],
		['csharp', 'class A\n{\n    [Obsolete] // one\n    void F() {}\n}\n', 'class A\n{\n    [Obsolete] // one\n    void F()\n    {}\n}\n']
	])('keeps the comment of a decorator or an attribute with the definition it is on, in %s: %j', (grammar, source, written) => {
		const engine = engines.get(grammar);
		expect(String(engine.render(engine.build.file(engine.parse(source))))).toBe(written);
	});

	it.each([
		['rust', 'fn f() {\n    (0, // b\n    ); // c\n}\n', 'fn f() {\n    (0 // b\n    ,); // c\n}\n'],
		['csharp', 'class C { void F() {\n    var x = [y, // b\n    ]; // c\n} }\n', 'class C\n{\n    void F()\n    {\n        var x = [y] // b\n        ; // c\n    }\n}\n'],
		['java', 'class C { void f() {\n    g(0 // b\n    ); // c\n} }\n', 'class C {\n    void f() {\n        g(0 // b\n        ); // c\n    }\n}\n']
	])('carries no comment past a closing text in a statement a comment trails, in %s: %j', (grammar, source, written) => {
		const engine = engines.get(grammar);
		expect(String(engine.render(engine.build.file(engine.parse(source))))).toBe(written);
	});

	it('edits in a parsed statement whose comment a node takes only after its opening part', () => {
		const csharp = engines.get('csharp');
		const source = 'class C { string M() { return $"X{ /* keep */ 1}"; } }\n';
		const statement = csharp.parse(source).statements[0].members[0].statements[0];
		const method = csharp.build.declaration.member.method(csharp.parse('class C { void M() { } }\n').statements[0].members[0]);
		method.$update((draft: any, drafting: any) => {
			draft.body.statements.push(drafting.statement.return(statement));
		});
		expect(String(method)).toContain('$"X{ /* keep */1}"');
	});
});
