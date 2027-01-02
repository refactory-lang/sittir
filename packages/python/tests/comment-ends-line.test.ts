import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const storages = {
	object: await sharedEngine(() => createEngine(python, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(python, { nodeStorage: 'arena' }))
};

type Side = 'leading' | 'trailing';

describe.each(Object.entries(storages))('a comment that ends its line, in %s storage', (_, py) => {
	/** `source` with `comments` added to one side of the name `name`: the output, read back with no `ERROR`. */
	const commented = (source: string, name: string, side: Side, ...comments: string[]): string => {
		const root = py.parse(source);
		const named = [...root.$query().$descendants.ofType(py.kinds.Identifier)].find((node) => typeof node === 'object' && node.$text() === name) as unknown as {
			$update(edit: (draft: { $trivia: Record<Side, unknown[]> }) => void): void;
		};
		named.$update((draft) => void draft.$trivia[side].push(...comments));
		const out = String(root.$render());
		expect(py.parse(out).$errors).toEqual([]);
		return out;
	};

	it.each([
		['def f(a):\n    pass\n', 'def f(a # c\n):\n    pass\n'],
		['if f(a):\n    pass\n', 'if f(a # c\n):\n    pass\n'],
		['with f(a) as b:\n    pass\n', 'with f(a # c\n) as b:\n    pass\n'],
		['x = f(a) + b\n', 'x = f(a # c\n) + b\n'],
		['f(a).y\n', 'f(a # c\n).y\n'],
		['x = [a] if b else c\n', 'x = [a # c\n] if b else c\n'],
		['x = f(a), b\n', 'x = f(a # c\n), b\n']
	])('stays inside the brackets it was set in, in %j', (source, expected) => {
		expect(commented(source, 'a', 'trailing', '# c')).toBe(expected);
	});

	it.each<[string, string, Side, string[], string]>([
		['def f():\n    return y\n', 'y', 'leading', ['# c'], 'def f():\n    return y # c\n'],
		['x = y\n', 'y', 'leading', ['# c'], 'x = y # c\n'],
		['while c:\n    g()\n', 'c', 'leading', ['# c'], 'while c: # c\n    g()\n'],
		['if x: a; b\n', 'a', 'trailing', ['# c'], 'if x: a; b # c\n'],
		['f(a, b)\n', 'b', 'leading', ['# c'], 'f(a, # c\nb)\n'],
		['x = a + b\n', 'b', 'leading', ['# c1', '# c2'], 'x = a + b # c1\n# c2\n']
	])('is written where %j may end its line', (source, name, side, comments, expected) => {
		expect(commented(source, name, side, ...comments)).toBe(expected);
	});

	it('stays inside empty brackets, which it is all that holds', () => {
		const empty = py.build.argumentList().$trivia.with({ inner: ['# c'] as never });
		expect(String(py.build.call({ callee: py.build.identifier('f'), arguments: empty as never }).$render())).toBe('f(# c\n)');
	});

	it('stands behind the `:` of a built block, whose lines stay its own', () => {
		const body = py.build.suiteBlock(py.build.identifier('foo'), py.build.identifier('bar')).$trivia.with({ leading: ['# c'] as never });
		expect(String(py.build.ifStatement({ condition: py.build.identifier('x'), consequence: body as never }).$render())).toBe('if x: # c\n    foo\n    bar\n');
	});

	it.each([
		{ behind: 'nothing', blank: '', line: 'if a: # c' },
		{ behind: 'a space', blank: ' ', line: 'if a: # c' },
		{ behind: 'a tab', blank: '\t', line: 'if a:\t# c' }
	])('stands one blank behind the `:` of a parsed block whose source has $behind there', ({ blank, line }) => {
		const root = py.parse(`if a:${blank}\n    x = 1\n    foo()\n`) as any;
		root.statements()[0].consequence().$update((draft: any) => void draft.$trivia.leading.push('# c'));
		expect(String(root.$render())).toBe(`${line}\n    x = 1\n    foo()\n`);
	});

	it('is written on the first line of a statement over several lines', () => {
		expect(commented('x = y + [\n    1,\n]\n', 'y', 'leading', '# c')).toBe('x = y + [ # c\n    1,\n]\n');
	});

	it('is written behind a string over several lines', () => {
		expect(commented('x = y + """a\nb"""\n', 'y', 'leading', '# c')).toBe('x = y + """a\nb""" # c\n');
	});

	it('goes past a line that ends in `\\`', () => {
		expect(commented('x = y + \\\n    1\n', 'y', 'leading', '# c')).toBe('x = y + \\\n    1 # c\n');
	});

	it('stays on its line where the statement behind it is replaced', () => {
		const root = py.parse('def f():\n    x = a\n    y = b\n    z = c\n') as any;
		const named = [...root.$query().$descendants.ofType(py.kinds.Identifier)].find((node: any) => node.$text() === 'a') as any;
		named.$update((draft: any) => void draft.$trivia.trailing.push('# c'));
		root.statements()[0].body().$update((draft: any) => void (draft.block[1] = py.build.identifier('n')));
		expect(String(root.$render())).toBe('def f():\n    x = a # c\n    n\n    z = c\n');
	});
});
