// The line breaks of a source that doesn't parse. Those between the tokens an
// ERROR holds are layout and take the render's line ending, as those between
// any other tokens do, and a token in it keeps the breaks inside it. Where the
// node around it moves to another column, the lines between its tokens move
// too, and those inside a token stay. A string
// that is never closed takes the carriage return of the CRLF its line ends
// with; that byte belongs to the line break after the string, which is written
// once and whole, and the blank line after it stays.
//
// The same holds for an ERROR that an edit carries, or that a template writes:
// it is its text and nothing else, but the source it was read from still says
// which of its breaks lie in a token.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import { languageByName } from '../src/languages.ts';
import { releaseTrackedEngines } from './helpers/track-engines.ts';

vi.mock('@semmetree/common', async (importOriginal) => (await import('./helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@semmetree/common')>()));
afterAll(releaseTrackedEngines);

const NEWLINES = ['\n', '\r\n'] as const;
const SPELLINGS = NEWLINES.flatMap((own) => NEWLINES.map((newline) => [own, newline] as const));

/** Each source, `n` where layout breaks a line and `t` where a token does. */
const HOLDING_TOKENS = {
	rust: (n: string, t: string) => ['fn a() {}', 'fn f() {', '    b(;', `    let s = "p${t}q";`, '    c();', 'fn g() {}', ''].join(n),
	typescript: (n: string, t: string) => ['let a = 1;', 'let s = {', `  a: \`p${t}q\`,`, '  b: (', ''].join(n),
	python: (n: string, t: string) => ['a = 1', 'x = f(', `    """p${t}q""",`, '    1', 'd = 2', ''].join(n),
	java: (n: string, t: string) => ['class A {', '    int x = (1', '    int y;', `    /* p${t} q */ int z;`, ''].join(n),
	csharp: (n: string, t: string) => ['class A {', '    void F( {', `        var s = @"p${t}q";`, ''].join(n),
	go: (n: string, t: string) => ['package main', '', 'func f() {', '\tg(', `\t\`p${t}q\`,`, '\ta b', '}', ''].join(n)
} as const;

/** A comment that goes on to the end of its line, and one that can stand after it. */
const COMMENTS = {
	rust: ['fn f() {}', '// c', '/* d */'],
	typescript: ['f();', '// c', '/* d */'],
	go: ['package a', '// c', '/* d */'],
	csharp: ['int a;', '// c', '/* d */'],
	python: ['a = 1', '# c', '# d'],
	scm: ['(a)', '; c', '; d']
} as const;

const UNCLOSED = {
	go: {
		source: 'package a\n"abc\n\nvar t = 1\nvar u = 2\n',
		edit: (root: any) => {
			const [t, u] = root.statements();
			return root.$with.statements(u, t);
		},
		edited: 'package a\nvar u = 2\n"abc\n\nvar t = 1\n'
	},
	csharp: {
		source: '"abc\n\nint a;\nint b;\n',
		edit: (root: any) => root.$with.statements(...[...root.statements()].toReversed()),
		edited: 'int b;\n"abc\n\nint a;\n'
	}
} as const;

describe.each(['object', 'arena'] as const)('a source that does not parse, in %s storage', (nodeStorage) => {
	const open = async (grammar: string, newline: (typeof NEWLINES)[number]) => (await createEngine(await languageByName(grammar), { nodeStorage, render: { layout: { newline } } })) as any;

	describe.each(Object.entries(HOLDING_TOKENS))("%s's tokens in an ERROR", (grammar, source) => {
		it.each(SPELLINGS)('are parted by the line ending and keep their own breaks, read with %j and written with %j', async (own, newline) => {
			const engine = await open(grammar, newline);
			const text = source(own, own);
			const root = engine.parse(text);
			const errors = root.$errors.filter((error: { kind: string }) => error.kind === 'error').map(({ span }: { span: { start: number; end: number } }) => text.slice(span.start, span.end));
			expect(errors.some((error: string) => error.includes(own))).toBe(true);
			expect(String(engine.render(root))).toBe(source(newline, own));
		});
	});

	describe.each(Object.entries(COMMENTS))('%s: what is put after a file that ends in a line comment', (grammar, [item, line, added]) => {
		it.each([
			['after its last item', `${item}\n${line}`],
			['beside its last item', `${item} ${line}`],
			['after text that does not parse', `${item}\n) ${line}`],
			['alone', line]
		])('starts a new line, the comment %s', async (_, source) => {
			const engine = await open(grammar, '\n');
			const root = engine.parse(source);
			const after = (trailing: readonly unknown[]) => String(engine.render(root.$trivia.with({ trailing })));
			expect(after([])).toBe(source);
			expect(after([added]).trimEnd()).toBe(`${source}\n${added}`);
		});
	});

	it('starts a new line after a comment that only a token the parser added follows', async () => {
		const engine = await open('rust', '\n');
		const root = engine.parse('let x = 1 // c');
		expect(root.$errors.map(({ kind }: { kind: string }) => kind)).toEqual(['missing']);
		expect(String(engine.render(root.$trivia.with({ trailing: ['/* d */'] })))).toBe('let x = 1 // c\n/* d */');
	});

	it.each([
		['fn f() { ', 'let x = 1 // c', '\n}\n', (file: any) => file.statements()[0].body().statements()[0], (file: any) => file.statements[0].body.statements[0]],
		['', 'let x = 1 // c;', '\n', (file: any) => file.statements()[0], (file: any) => file.statements[0]],
		['', 'use a::b // c', '\nfn f() {}\n', (file: any) => file.statements()[0], (file: any) => file.statements[0]]
	] as const)('starts a new line after a statement that only a token the parser added ends: %s%s', async (before, item, after, itemOf, partOf) => {
		const engine = await open('rust', '\n');
		const root = engine.parse(`${before}${item}${after}`);
		expect(root.$errors.map(({ kind }: { kind: string }) => kind)).toEqual(['missing']);
		const trailing = ['/* d */'];
		expect(String(itemOf(root).$trivia.with({ trailing }))).toBe(`${item}\n/* d */`);
		root.$update((draft: any) => void (partOf(draft).$trivia.trailing = trailing));
		expect(String(root).replace(/\n +/g, '\n')).toBe(`${before}${item}\n/* d */${after}`);
	});

	it('starts a new line after an ERROR that ends in a line comment, in a side and as a whole file', async () => {
		const python = await open('python', '\n');
		const source = 'a = 1\n( x try:\n  a\nelse:\n  b # c';
		const root = python.parse(source);
		const [statement] = root.statements();
		const [, error] = statement.$trivia.trailing();
		expect([python.isErrorNode(error), String(error)]).toEqual([true, '( x try:\n  a\nelse:\n  b # c\n']);
		expect(String(python.render(root.$trivia.with({ trailing: ['# d'] }))).trimEnd()).toBe(`${source}\n# d`);
		const rust = await open('rust', '\n');
		const whole = rust.parse('impl A {\n  const default fn b() {\n    // c');
		expect(rust.isErrorNode(whole)).toBe(true);
		whole.$update((draft: any) => void (draft.$trivia.trailing = ['/* d */']));
		expect(String(rust.render(whole))).toBe('impl A {\n  const default fn b() {\n    // c\n/* d */');
	});

	describe('an ERROR that ends in a line comment and that an edit carries on', () => {
		const ERROR = '( x try:\n  a\nelse:\n  b # c';
		const BESIDE = `a = 1\n${ERROR}`;
		const twice = (engine: any, node: unknown): string => {
			const written = String(engine.render(node));
			expect(String(engine.render(node))).toBe(written);
			return written;
		};
		const added = (draft: any): void => void draft.$trivia.trailing.push('# d');
		const updated = (root: any, edit: (draft: any) => unknown): any => {
			root.$update((draft: any) => void edit(draft));
			return root;
		};

		it.each([
			['a changed copy', (root: any) => root.$trivia.with({ trailing: ['# d'] })],
			['an update', (root: any) => updated(root, (draft) => void (draft.$trivia.trailing = ['# d']))]
		])('starts a new line in a file that holds nothing else, after %s', async (_, edit) => {
			const engine = await open('python', '\n');
			expect(twice(engine, edit(engine.parse(ERROR)))).toBe(`${ERROR}\n# d`);
		});

		it('starts a new line beside a statement whose sides are given again with a comment more', async () => {
			const engine = await open('python', '\n');
			const [statement] = engine.parse(BESIDE).statements();
			for (const copy of [statement.$trivia.with({ trailing: [...statement.$trivia.trailing(), '# d'] }), statement.$withEdits(added)]) expect(twice(engine, copy)).toBe(`${BESIDE}\n# d\n`);
			const root = engine.parse(BESIDE);
			updated(root.statements()[0], added);
			expect(twice(engine, root)).toBe(`${BESIDE}\n# d`);
			updated(root.statements()[0], (draft) => void (draft.$trivia.trailing = [...draft.$trivia.trailing, '# e']));
			expect(twice(engine, root)).toBe(`${BESIDE}\n# d\n# e`);
		});

		it('starts a new line in another tree, moved with its statement and given to another one', async () => {
			const engine = await open('python', '\n');
			const { build } = engine;
			const [statement] = engine.parse(BESIDE).statements();
			const [next] = engine.parse('z = 3').statements();
			expect(twice(engine, build.module(statement, next))).toBe(`${BESIDE}\nz = 3\n`);
			const sides = engine.parse(BESIDE).statements()[0].$trivia.trailing();
			expect(twice(engine, engine.parse('z = 3').statements()[0].$trivia.with({ trailing: [...sides, '# d'] }))).toBe(`z = 3\n${ERROR}\n# d\n`);
		});

		it('ends its line, as a comment printed alone does', async () => {
			const engine = await open('python', '\n');
			const [, error] = engine.parse(BESIDE).statements()[0].$trivia.trailing();
			expect(twice(engine, error)).toBe(`${ERROR}\n`);
			const rust = await open('rust', '\n');
			const source = 'impl A {\n  const default fn b() {\n    // c';
			const root = rust.parse(source);
			expect(twice(rust, root)).toBe(`${source}\n`);
			expect(twice(rust, updated(root, (draft) => void (draft.$trivia.trailing = ['/* d */'])))).toBe(`${source}\n/* d */`);
			expect(twice(rust, updated(root, (draft) => void Object.assign(draft.$trivia, { leading: ['// l'], trailing: [] })))).toBe(`// l\n${source}\n`);
			expect(root.$text()).toBe(source);
		});

		it.each(SPELLINGS)('has the breaks between its tokens spelled by the line ending in a tree a builder made, read with %j and written with %j', async (own, newline) => {
			const engine = await open('python', newline);
			const source = HOLDING_TOKENS.python(own, own).trimEnd();
			const [statement] = engine.parse(source).statements();
			expect(twice(engine, engine.build.module(statement))).toBe(`${HOLDING_TOKENS.python(newline, own).trimEnd()}${newline}`);
		});
	});

	it('moves the lines between the tokens an ERROR holds with the node around it, and none inside a token', async () => {
		const engine = await open('rust', '\n');
		const root = engine.parse(['fn f() {', '    a(1, @ [', '        "p', 'q",', '    ] b);', '}', ''].join('\n'));
		expect(root.$errors.map(({ span }: { span: { start: number; end: number } }) => span.end - span.start)).toEqual(['@ [\n        "p\nq",\n    ]'.length]);
		const [moved] = root.statements();
		const written = String(engine.render(engine.build.block({ statements: [moved.$with.name(engine.build.identifier('g'))] })));
		expect(written).toBe(['{', '    fn g() {', '        a(1, @ [', '            "p', 'q",', '        ] b);', '    }', '}'].join('\n'));
	});

	describe('an ERROR that holds tokens, carried by an edit and through the templates', () => {
		const write = async (own: string, newline: (typeof NEWLINES)[number]) => {
			const engine = await open('python', newline);
			const root = engine.parse(HOLDING_TOKENS.python(own, own));
			return [String(engine.render(root.$with.statements(...root.statements()))), engine.diagnostics.renderTemplates(root)];
		};

		it.each(SPELLINGS)('has its tokens parted by the line ending, read with %j and written with %j', async (own, newline) => {
			expect(await write(own, newline)).toEqual([HOLDING_TOKENS.python(newline, own), HOLDING_TOKENS.python(newline, own)]);
		});
	});

	describe.each(Object.entries(UNCLOSED))("%s's string that is never closed", (grammar, { source, edit, edited }) => {
		it.each(SPELLINGS)('ends its line with the line ending, whole and in a changed copy, read with %j and written with %j', async (own, newline) => {
			const engine = await open(grammar, newline);
			const root = engine.parse(source.replaceAll('\n', own));
			expect(root.$errors.length).toBeGreaterThan(0);
			expect([String(engine.render(root)), String(engine.render(edit(root)))]).toEqual([source, edited].map((text) => text.replaceAll('\n', newline)));
		});

		// The arena has no text for a package clause's line break, only its kind.
		(grammar === 'go' && nodeStorage === 'arena' ? it.fails : it).each(SPELLINGS)('ends its line with the line ending through the templates, read with %j and written with %j', async (own, newline) => {
			const engine = await open(grammar, newline);
			expect(engine.diagnostics.renderTemplates(engine.parse(source.replaceAll('\n', own)))).toBe(source.replaceAll('\n', newline));
		});
	});
});
