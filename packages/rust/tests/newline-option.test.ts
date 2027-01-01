// The line ending is one of the arms of the grammar's `_newline` member its
// parser reads as a line break (`LineEnding`: '\n', '\r\n'), set under
// `render.layout`, per engine or per call. Every layout break of a render takes
// it; the bytes inside a token or a comment keep their own line breaks.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

const rs = await createEngine(rust);

const fn = () =>
	rs.build.functionItem({
		name: 'f',
		parameters: rs.build.parameters(),
		body: rs.build.block({ statements: [rs.build.expressionStatement(rs.build.identifier('a'))] })
	});

describe('newline option', () => {
	it('keeps LF when no line ending is given', () => {
		expect(rs.render(fn()).toString()).toBe('fn f() {\n    a;\n}');
	});

	it('spells every break with the engine line ending', async () => {
		const crlf = await createEngine(rust, { render: { layout: { newline: '\r\n' } } });
		expect(crlf.render(fn()).toString()).toBe('fn f() {\r\n    a;\r\n}');
	});

	it('takes a line ending per call', () => {
		expect(rs.render(fn(), { layout: { newline: '\r\n' } }).toString()).toBe('fn f() {\r\n    a;\r\n}');
		expect(rs.render(fn(), { layout: { newline: '\n' } }).toString()).toBe('fn f() {\n    a;\n}');
	});

	it('sets the line ending and the indent unit together', async () => {
		const engine = await createEngine(rust, { render: { layout: { indent: '\t', newline: '\r\n' } } });
		expect(engine.render(fn()).toString()).toBe('fn f() {\r\n\ta;\r\n}');
	});

	it('refuses an ending outside the arms, naming them', async () => {
		// @ts-expect-error a tab is not a line ending
		await expect(createEngine(rust, { render: { layout: { newline: '\t' } } })).rejects.toThrow(/newline "\\t" is not one of \['\\n', '\\r\\n'\]/);
		// @ts-expect-error a line comment would run on through a lone carriage return
		await expect(createEngine(rust, { render: { layout: { newline: '\r' } } })).rejects.toThrow(/newline "\\r" is not one of/);
		// @ts-expect-error per-call endings are checked the same way
		expect(() => rs.render(fn(), { layout: { newline: '\n\n' } }).toString()).toThrow(/is not one of/);
	});

	it('has no top-level indent or newline key', async () => {
		// @ts-expect-error indent lives under layout
		await expect(createEngine(rust, { render: { indent: '\t' } })).rejects.toThrow(/unknown key indent/);
		// @ts-expect-error newline lives under layout
		await expect(createEngine(rust, { render: { newline: '\n' } })).rejects.toThrow(/unknown key newline/);
	});
});

const engines = {
	object: await createEngine(rust, { nodeStorage: 'object' }),
	arena: await createEngine(rust, { nodeStorage: 'arena' })
};

describe.each(['object', 'arena'] as const)("a token's own line breaks in %s storage", (storage) => {
	const engine = engines[storage];
	const crlf = 'fn f() {\r\n    let s = "a\r\nb";\r\n    /* c\r\nd */\r\n}\r\n';

	it('keep their spelling while the layout between tokens takes the line ending', () => {
		const root = engine.parse(crlf);
		expect(engine.render(root).toString()).toBe('fn f() {\n    let s = "a\r\nb";\n    /* c\r\nd */\n}\n');
		expect(engine.render(root, { layout: { newline: '\r\n' } }).toString()).toBe(crlf);
		expect(engine.diagnostics.renderTemplates(root)).toBe('fn f() {\n    let s = "a\r\nb";\n    /* c\r\nd */\n}\n');
	});

	it('keep their spelling in a node an edit copies from its source', () => {
		const [fn] = engine.parse(crlf).statements();
		if (fn === undefined || !engine.is.functionItem(fn)) throw new Error('expected a function');
		const renamed = fn.$with.name(engine.build.identifier('g'));
		expect(engine.render(renamed).toString()).toBe('fn g() {\n    let s = "a\r\nb";\n    /* c\r\nd */\n}');
	});

	it('keep an LF-only spelling under a CRLF line ending', () => {
		const root = engine.parse('fn f() {\n    let s = "a\nb";\n}\n');
		expect(engine.render(root, { layout: { newline: '\r\n' } }).toString()).toBe(
			'fn f() {\r\n    let s = "a\nb";\r\n}\r\n'
		);
	});

	it("leave a line comment's line break to the layout", () => {
		const root = engine.parse('fn f() {\r\n    // c\r\n}\r\n');
		expect(engine.render(root).toString()).toBe('fn f() {\n    // c\n}\n');
		expect(engine.render(root, { layout: { newline: '\r\n' } }).toString()).toBe('fn f() {\r\n    // c\r\n}\r\n');
	});
});
