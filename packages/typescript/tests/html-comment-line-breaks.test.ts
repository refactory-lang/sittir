// An html comment reads to the end of its line, closed or not, and takes the
// carriage return of the CRLF its line ends with. That byte belongs to the
// line break after the comment: wherever the comment is written, its line ends
// with the render's line ending, and the code after it stays code.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

const NEWLINES = ['\n', '\r\n'] as const;
const SPELLINGS = NEWLINES.flatMap((own) => NEWLINES.map((newline) => [own, newline] as const));

describe.each(['object', 'arena'] as const)('an html comment, in %s storage', (nodeStorage) => {
	const open = (newline: (typeof NEWLINES)[number]) => createEngine(typescript, { nodeStorage, render: { layout: { newline } } });
	type Engine = Awaited<ReturnType<typeof open>>;
	type Root = ReturnType<Engine['parse']>;
	const nodesOf = (root: Root) => root.statements().filter((statement) => typeof statement !== 'number');

	const ROUTES: Record<string, readonly [source: string, write: (engine: Engine, root: Root) => unknown, written: string]> = {
		'beside statements set again': ['a();\n<!-- foo\nb();\nc();\n', (engine, root) => engine.render(root.$with.statements(...root.statements())), 'a();\n<!-- foo\nb();\nc();\n'],
		'through the templates': ['a();\n<!-- foo\nb();\nc();\n', (engine, root) => engine.diagnostics.renderTemplates(root), 'a();\n<!-- foo\nb();\nc();\n'],
		'after a statement that becomes the last': ['a(); <!-- foo\nb();\nc();\n', (engine, root) => engine.render(root.$with.statements(...[...root.statements()].toReversed())), 'c();\nb();\na(); <!-- foo\n'],
		'that begins with its end': ['a();\n--> foo\nb();\nc();\n', (engine, root) => engine.render(root.$with.statements(...root.statements())), 'a();\n--> foo\nb();\nc();\n'],
		'with its statement alone': ['a();\n<!-- foo\nb();\nc();\n', (engine, root) => engine.render(root.statements()[1]!), '<!-- foo\nb();'],
		'given to another statement': [
			'a();\n<!-- foo\nb();\nc();\n',
			(engine, root) => {
				const [, second, third] = nodesOf(root);
				third!.$update((draft) => {
					draft.$trivia.with({ leading: [...second!.$trivia.leading()] });
				});
				return engine.render(root);
			},
			'a();\n<!-- foo\nb();\n<!-- foo\nc();\n'
		]
	};

	describe.each(Object.entries(ROUTES))('%s', (_, [source, write, written]) => {
		it.each(SPELLINGS)('ends its line with the line ending, read with %j and written with %j', async (own, newline) => {
			using engine = await open(newline);
			expect(String(write(engine, engine.parse(source.replaceAll('\n', own))))).toBe(written.replaceAll('\n', newline));
		});
	});

	it.each(NEWLINES)('ends its line beside a statement a builder makes, written with %j', async (newline) => {
		using engine = await open(newline);
		const { build } = engine;
		const statement = () => build.expressionStatement(build.identifier('x'));
		expect(String(engine.render(statement().$trivia.with({ leading: [build.htmlComment('<!-- foo -->')] })))).toBe(`<!-- foo -->${newline}x;`);
		expect(String(engine.render(build.program({ statements: [statement().$trivia.with({ trailing: [build.htmlComment('--> foo')] }), statement()] })))).toBe(`x; --> foo${newline}x;${newline}`);
	});

	it('holds what stands after its end on its line', async () => {
		using engine = await open('\n');
		const root = engine.parse('a();\n<!-- foo --> b();\nc();\n');
		const [, second, ...rest] = nodesOf(root);
		expect(rest).toEqual([]);
		expect(second!.$trivia.leading().map((comment) => String(engine.render(comment as never)))).toEqual(['<!-- foo --> b();\n']);
	});

	it('is built from the text the scanner reads as one, and from no other', async () => {
		using engine = await open('\n');
		for (const text of ['<!-- foo -->', '<!-- foo', '--> foo', '<!-- foo --> b()']) expect(String(engine.render(engine.build.htmlComment(text)))).toBe(`${text}\n`);
		for (const text of ['<!-- a\nb -->', 'foo', '<!- foo']) expect(() => engine.build.htmlComment(text)).toThrow(/does not match/);
	});
});
