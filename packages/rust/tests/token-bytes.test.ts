// A token or a comment keeps the line breaks inside it as its source or its
// builder spells them, under either line ending, while the layout between
// tokens takes the render's line ending: rendered whole, alone, nested in a
// node an edit made, copied, through the templates, to a file and by width.
// The break that ends a line comment is its line's, also where its token
// swallows a part of it, and takes the line ending. So does the break a
// shebang ends with. A carriage return inside a line comment is a byte of it:
// what follows it is still commented out. An escape that takes the carriage
// return of a line's break keeps it, since the next part of its string holds
// the rest of that break.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

const NEWLINES = ['\n', '\r\n'] as const;
const TOKEN = 'r"a\rb\nc\r\nd"';
const lines = (newline: string, ...parts: string[]): string => parts.join(newline);
const directory = mkdtempSync(join(tmpdir(), 'sittir-token-bytes-'));

afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe.each(['object', 'arena'] as const)('a token holding a lone CR, an LF and a CRLF beside CRLF layout, in %s storage', (nodeStorage) => {
	const open = (newline?: (typeof NEWLINES)[number]) => createEngine(rust, newline === undefined ? { nodeStorage } : { nodeStorage, render: { layout: { newline } } });
	const source = lines('\r\n', 'fn f() {', `    let s = ${TOKEN};`, '}', '');
	const parsedFn = (engine: Awaited<ReturnType<typeof open>>) => {
		const [fn] = engine.parse(source).statements();
		if (fn === undefined || !engine.is.functionItem(fn)) throw new Error('expected a function');
		return fn;
	};

	it.each(NEWLINES)('keeps its bytes in the whole render, under %j', async (newline) => {
		using engine = await open();
		const root = engine.parse(source);
		expect(engine.render(root, { layout: { newline } }).toString()).toBe(lines(newline, 'fn f() {', `    let s = ${TOKEN};`, '}', ''));
	});

	it.each(NEWLINES)('keeps its bytes rendered alone, under %j', async (newline) => {
		using engine = await open();
		const value = (parsedFn(engine) as any).body().statements()[0].value();
		expect(engine.render(value, { layout: { newline } }).toString()).toBe(TOKEN);
	});

	it.each(NEWLINES)('keeps its bytes copied by an edit and nested in the node the edit made, under %j', async (newline) => {
		using engine = await open();
		const root = engine.parse(source);
		const fn = root.statements()[0];
		if (fn === undefined || !engine.is.functionItem(fn)) throw new Error('expected a function');
		const renamed = fn.$with.name(engine.build.identifier('g'));
		expect(engine.render(renamed, { layout: { newline } }).toString()).toBe(lines(newline, 'fn g() {', `    let s = ${TOKEN};`, '}'));
		expect(engine.render(root.$with.statements(renamed), { layout: { newline } }).toString()).toBe(lines(newline, 'fn g() {', `    let s = ${TOKEN};`, '}', ''));
	});

	it.each(NEWLINES)('keeps its bytes through the templates, under %j', async (newline) => {
		using engine = await open(newline);
		const rendered = engine.diagnostics.renderTemplates(engine.parse(source));
		expect(rendered).toContain(TOKEN);
		expect(rendered.replace(TOKEN, '').replaceAll('\r\n', '')).not.toMatch(newline === '\n' ? /\r/ : /\n/);
	});

	it.each(NEWLINES)('writes a file with the bytes of its string, under %j', async (newline) => {
		using engine = await open();
		const root = engine.parse(source);
		const path = join(directory, `${nodeStorage}-${newline === '\n' ? 'lf' : 'crlf'}.rs`);
		engine.render(root, { layout: { newline } }).save(path);
		expect(readFileSync(path, 'latin1')).toBe(engine.render(root, { layout: { newline } }).toString());
	});

	it.each(NEWLINES)('keeps the bytes a builder gives a string literal and a comment, under %j', async (newline) => {
		using engine = await open();
		const { build } = engine as any;
		for (const content of ['a\r\nb', 'a\rb', 'a\nb']) {
			const literal = build.stringLiteral({ stringOpen: '"', elements: [build.stringContent(content)] });
			expect(engine.render(literal, { layout: { newline } }).toString()).toBe(`"${content}"`);
			const host = build.expressionStatement.terminated(build.identifier('y'));
			host.$update((draft: any) => {
				draft.$trivia.with({ leading: [build.blockComment(build.blockCommentRegular(` ${content} `))] });
			});
			expect(engine.render(host, { layout: { newline } }).toString()).toContain(`/* ${content} */`);
		}
	});

	it.each(NEWLINES)('keeps its bytes in a list a width breaks, whose own breaks take the line ending, under %j', async (newline) => {
		using engine = await open();
		const { build } = engine as any;
		const literal = build.stringLiteral({ stringOpen: '"', elements: [build.stringContent('a\r\nb')] });
		const call = build.callExpression({ function: build.identifier('send'), arguments: build.arguments({ elements: [build.identifier('alpha_beta_gamma'), literal] }) });
		expect(engine.render(call, { layout: { width: 12, newline } }).toString()).toBe(lines(newline, 'send(', '    alpha_beta_gamma,', '    "a\r\nb",', ')'));
	});
});

describe.each(['object', 'arena'] as const)("a string whose escape takes the carriage return of its line's break, in %s storage", (nodeStorage) => {
	const token = '"a\\\r\n  b"';

	it.each(NEWLINES)('keeps its bytes whole, through the templates, in a changed copy and part by part, under %j', async (newline) => {
		using engine = await createEngine(rust, { nodeStorage, render: { layout: { newline } } });
		const root = engine.parse(lines('\r\n', `const S: &str = ${token};`, ''));
		const print = (node: unknown): string => engine.render(node as never).toString();
		const [string] = [...root.$query().$descendants.ofType(engine.kinds.StringLiteral)] as any[];
		const parts = [...string.elements()];
		expect(print(root)).toBe(lines(newline, `const S: &str = ${token};`, ''));
		expect(engine.diagnostics.renderTemplates(root)).toBe(lines(newline, `const S: &str = ${token};`, ''));
		expect([print(string), print(string.$with.elements(...parts))]).toEqual([token, token]);
		expect(parts.map(print)).toEqual(['a', '\\\r', '\n  b']);
	});
});

describe.each(['object', 'arena'] as const)('a line comment whose token holds the break that ends its line, in %s storage', (nodeStorage) => {
	const open = () => createEngine(rust, { nodeStorage });

	it.each(NEWLINES)('ends its line with the line ending, whole and copied by an edit, under %j', async (newline) => {
		using engine = await open();
		const root = engine.parse(lines('\r\n', 'fn a() {}', '/// a', '// b', 'fn f() {}', ''));
		const [, f] = root.statements();
		if (f === undefined || !engine.is.functionItem(f)) throw new Error('expected a function');
		expect(engine.render(root, { layout: { newline } }).toString()).toBe(lines(newline, 'fn a() {}', '/// a', '// b', 'fn f() {}', ''));
		expect(engine.render(f.$with.name(engine.build.identifier('h')), { layout: { newline } }).toString()).toBe(lines(newline, '/// a', '// b', 'fn h() {}'));
		expect(engine.render(engine.parse('fn a() {}\n/// a\r\nfn f() {}\n'), { layout: { newline } }).toString()).toBe(lines(newline, 'fn a() {}', '/// a', 'fn f() {}', ''));
	});

	it.each(NEWLINES)('keeps a lone carriage return inside it, whole, through the templates, copied by an edit and built, under %j', async (newline) => {
		using engine = await createEngine(rust, { nodeStorage, render: { layout: { newline } } });
		for (const own of NEWLINES) {
			const root = engine.parse(lines(own, 'fn a() {}', '// a\rfn b() {}', 'fn f() {}', ''));
			const [, f] = root.statements();
			if (f === undefined || !engine.is.functionItem(f)) throw new Error('expected a function');
			expect(engine.render(root).toString()).toBe(lines(newline, 'fn a() {}', '// a\rfn b() {}', 'fn f() {}', ''));
			expect(engine.diagnostics.renderTemplates(root)).toBe(lines(newline, 'fn a() {}', '', '// a\rfn b() {}', 'fn f() {}', ''));
			expect(engine.render(f.$with.name(engine.build.identifier('h'))).toString()).toBe(lines(newline, '// a\rfn b() {}', 'fn h() {}'));
		}
		const { build } = engine as any;
		const host = build.expressionStatement.terminated(build.identifier('y'));
		host.$update((draft: any) => {
			draft.$trivia.with({ leading: [build.lineComment(build.lineCommentRegular(' a\rb'))] });
		});
		expect(engine.render(host).toString()).toBe(lines(newline, '// a\rb', 'y;'));
	});

	it.each(NEWLINES)('prints its content alone without the carriage return it swallowed, of the comment read and of a copy, under %j', async (newline) => {
		using engine = await open();
		const contents = (source: string): string[] => {
			const [, f] = engine.parse(source).statements();
			if (f === undefined || !engine.is.functionItem(f)) throw new Error('expected a function');
			return [f, f.$with.name(engine.build.identifier('g'))].map((node) => engine.render((node.$trivia.leading()[0] as any).content(), { layout: { newline } }).toString());
		};
		expect(contents(lines('\r\n', 'fn a() {}', '// a', 'fn f() {}', ''))).toEqual([' a', ' a']);
		expect(contents(lines('\r\n', 'fn a() {}', '/// a', 'fn f() {}', ''))).toEqual([`/ a${newline}`, `/ a${newline}`]);
	});

	it.each(NEWLINES)('ends a built doc comment\'s line with the line ending, under %j', async (newline) => {
		using engine = await open();
		const { build } = engine as any;
		const host = build.expressionStatement.terminated(build.identifier('y'));
		host.$update((draft: any) => {
			draft.$trivia.with({ leading: [build.lineComment.docOuter(' doc\r\n')] });
		});
		expect(engine.render(host, { layout: { newline } }).toString()).toBe(lines(newline, '/// doc', 'y;'));
	});
});

describe.each(['object', 'arena'] as const)("a block doc comment, whose content is shown as the kind of a line doc comment's, in %s storage", (nodeStorage) => {
	const cases = NEWLINES.flatMap((own) => NEWLINES.map((newline) => [own, newline] as const));

	it.each(cases)('read with %j, keeps the break its content ends in, whole, through the templates, part by part and given its own content, under %j', async (own, newline) => {
		using engine = await createEngine(rust, { nodeStorage, render: { layout: { newline } } });
		const print = (node: unknown): string => engine.render(node as never).toString();
		const token = lines(own, '/** outer', '*/');
		const root = engine.parse(lines(own, token, 'fn f() {}', ''));
		const [comment] = (root.statements()[0] as any).$trivia.leading();
		const content = comment.content();
		expect(print(root)).toBe(lines(newline, token, 'fn f() {}', ''));
		expect(engine.diagnostics.renderTemplates(root)).toBe(lines(newline, token, 'fn f() {}', ''));
		expect([print(comment), print(content.doc()), print(comment.$with.content(content.$with.doc(content.doc())))]).toEqual([token, ` outer${own}`, token]);
	});
});

describe.each(['object', 'arena'] as const)("a shebang, whose token ends in its line's break, in %s storage", (nodeStorage) => {
	const cases = NEWLINES.flatMap((own) => NEWLINES.map((newline) => [own, newline] as const));

	it.each(cases)('read with %j, ends its line with the line ending, whole, through the templates and built from another one\'s content, under %j', async (own, newline) => {
		using engine = await createEngine(rust, { nodeStorage, render: { layout: { newline } } });
		const root = engine.parse(lines(own, '#!/bin/sh', 'fn main() {}', ''));
		const shebang = root.shebang();
		if (shebang === undefined) throw new Error('expected a shebang');
		expect(engine.render(root).toString()).toBe(lines(newline, '#!/bin/sh', 'fn main() {}', ''));
		expect(engine.diagnostics.renderTemplates(root)).toBe(lines(newline, '#!/bin/sh', 'fn main() {}', ''));
		expect(engine.render(engine.build.shebang(shebang.content())).toString()).toBe(lines(newline, '#!/bin/sh', ''));
		expect(engine.render(root.$with.statements(engine.build.functionItem({ name: 'f', parameters: engine.build.parameters({}), body: engine.build.block({ statements: [] }) }))).toString()).toBe(
			lines(newline, '#!/bin/sh', 'fn f() {}', '')
		);
	});
});
