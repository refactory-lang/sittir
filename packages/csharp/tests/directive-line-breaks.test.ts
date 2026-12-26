// A directive beside a node ends its line with a token of its own, and that
// line break is layout: it takes the render's line ending wherever the
// directive is written, as the break after a line comment does. The argument
// before it takes the carriage return of a CRLF break, which belongs to the
// break and not to the argument. A line continuation inside the argument is
// the argument's, and keeps its spelling.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import language from '../src/index.ts';

const NEWLINES = ['\n', '\r\n'] as const;
const SPELLINGS = NEWLINES.flatMap((own) => NEWLINES.map((newline) => [own, newline] as const));
const lines = (newline: string, ...parts: string[]): string => parts.join(newline);

describe.each(['object', 'arena'] as const)('a directive beside a member, in %s storage', (nodeStorage) => {
	const open = (newline: (typeof NEWLINES)[number]) => createEngine(language, { nodeStorage, render: { layout: { newline } } });
	const membersOf = (engine: Awaited<ReturnType<typeof open>>, source: string) => {
		const root = engine.parse(source);
		expect(root.$errors).toEqual([]);
		const [body] = [...root.$query().$descendants.ofType(engine.kinds.DeclarationListBodyWithBody)];
		if (body === undefined) throw new Error('expected a class body');
		return { root, body, members: [...body.body()] };
	};

	it.each(SPELLINGS)('ends its line with the line ending on every route, read with %j and written with %j', async (own, newline) => {
		using engine = await open(newline);
		const print = (node: unknown): string => String(engine.render(node as never));
		const { root, body, members } = membersOf(engine, lines(own, 'class A {', '#region Foo bar', '  int x;', '#endregion', '  // c', '  int y;', '}', ''));
		const [x, y] = members;
		expect(print(root)).toBe(lines(newline, 'class A {', '#region Foo bar', '  int x;', '#endregion', '  // c', '  int y;', '}', ''));
		expect(engine.diagnostics.renderTemplates(root)).toBe(lines(newline, 'class A', '{', '    #region Foo bar', '    int x;', '    #endregion', '    // c', '    int y;', '}', ''));
		expect(print(body.$with.body(y!, x!))).toBe(lines(newline, '{', '    #endregion', '    // c', '    int y;', '    #region Foo bar', '    int x;', '}'));
		expect(members.map(print)).toEqual([lines(newline, '#region Foo bar', 'int x;'), lines(newline, '#endregion', '// c', 'int y;')]);
		const [region] = x!.$trivia.leading();
		const { root: other, members: [z] } = membersOf(engine, lines('\n', 'class B', '{', '    int z;', '}', ''));
		z!.$update((draft) => {
			draft.$trivia.with({ leading: [region as never] });
		});
		const [declared] = other.topLevelItems() as readonly any[];
		expect([print(region), print(declared.declarationListBody().body()[0]), print(other)]).toEqual([
			lines(newline, '#region Foo bar', ''),
			lines(newline, '#region Foo bar', 'int z;'),
			lines(newline, 'class B', '{', '    #region Foo bar', '    int z;', '}', '')
		]);
	});

	it.each(SPELLINGS)('gives the carriage return its argument took to its line break, read with %j and written with %j', async (own, newline) => {
		using engine = await open(newline);
		const print = (node: unknown): string => String(engine.render(node as never));
		const { members } = membersOf(engine, lines(own, 'class A {', '  #region Foo bar', '  int x;', '  #region Baz', '  int y;', '}', ''));
		const [foo, baz] = members.map((member) => member.$trivia.leading()[0] as any);
		expect([foo, baz, foo.$with.content(baz.content())].map((region) => print(region.content()))).toEqual(['Foo bar', 'Baz', 'Baz']);
		expect(print(foo.$with.content(foo.content()))).toBe(lines(newline, '#region Foo bar', ''));
		expect(print(foo.$with.content(baz.content()))).toBe(lines(newline, '#region Baz', ''));
		for (const other of ['Other', 'Other\r']) expect(print(foo.$with.content(engine.build.preprocArg(other)))).toBe(lines(newline, '#region Other', ''));
	});

	it.each(SPELLINGS)('keeps a line continuation in its argument, read with %j and written with %j', async (own, newline) => {
		using engine = await open(newline);
		const { root, members } = membersOf(engine, `class A {${own}#error Foo \\${own} bar${own}  int x;${own}}${own}`);
		const [error] = members[0]!.$trivia.leading() as any[];
		expect(String(engine.render(root))).toBe(`class A {${newline}#error Foo \\${own} bar${newline}  int x;${newline}}${newline}`);
		expect(String(engine.render(error))).toBe(`#error Foo \\${own} bar${newline}`);
		expect(String(engine.render(error.preprocArg()))).toBe(`Foo \\${own} bar`);
	});
});

describe.each(['object', 'arena'] as const)('a comment written behind a shebang directive, in %s storage', (nodeStorage) => {
	it.each(NEWLINES.flatMap((newline) => ['/* c */', '// c'].map((comment) => [comment, newline] as const)))('starts a line of its own: %s in a file whose lines end in %j', async (comment, newline) => {
		using engine = await createEngine(language, { nodeStorage, render: { layout: { newline } } });
		const root = engine.parse(lines(newline, '#!/usr/bin/env dotnet', 'Foo();', ''));
		root.shebangDirective()!.$update((draft) => {
			draft.$trivia.with({ trailing: [comment] });
		});
		expect(String(engine.render(root))).toBe(lines(newline, '#!/usr/bin/env dotnet', comment, 'Foo();', ''));
	});
});
