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
import { createEngine } from '@sittir/common';
import { languageByName } from '../src/languages.ts';
import { releaseTrackedEngines } from './helpers/track-engines.ts';

vi.mock('@sittir/common', async (importOriginal) => (await import('./helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@sittir/common')>()));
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
		edit: (root: any) => root.$with.topLevelItems(...[...root.topLevelItems()].toReversed()),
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

	it('starts a new line after an ERROR that ends in a line comment, in a side and as a whole file', async () => {
		const python = await open('python', '\n');
		const source = 'a = 1\n( x try:\n  a\nelse:\n  b # c';
		const root = python.parse(source);
		const [statement] = root.statements();
		const [, error] = statement.$trivia.trailing();
		expect([python.isErrorNode(error), String(error)]).toEqual([true, '( x try:\n  a\nelse:\n  b # c']);
		expect(String(python.render(root.$trivia.with({ trailing: ['# d'] }))).trimEnd()).toBe(`${source}\n# d`);
		const rust = await open('rust', '\n');
		const whole = rust.parse('impl A {\n  const default fn b() {\n    // c');
		expect(rust.isErrorNode(whole)).toBe(true);
		whole.$trivia.trailing('/* d */');
		expect(String(rust.render(whole))).toBe('impl A {\n  const default fn b() {\n    // c\n/* d */');
	});

	it.fails('starts a new line after an ERROR that ends in a line comment and that an edit carries on', async () => {
		const engine = await open('python', '\n');
		const source = '( x try:\n  a\nelse:\n  b # c';
		expect(String(engine.render(engine.parse(source).$trivia.with({ trailing: ['# d'] }))).trimEnd()).toBe(`${source}\n# d`);
	});

	(nodeStorage === 'object' ? it.fails : it)('starts a new line after a root that is one such ERROR, for a comment $update puts there', async () => {
		const engine = await open('rust', '\n');
		const source = 'impl A {\n  const default fn b() {\n    // c';
		const root = engine.parse(source);
		root.$update((draft: any) => draft.$trivia.with({ trailing: ['/* d */'] }));
		expect(String(engine.render(root))).toBe(`${source}\n/* d */`);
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
