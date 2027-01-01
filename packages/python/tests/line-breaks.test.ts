import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

// Python goes by the open brackets: inside them a line break is white space,
// wherever the next line starts, and outside them it ends the line. Each text
// was given to CPython 3.15, which takes the first list and refuses the second.
const TAKEN = [
	'if c:\n    x = (a +\nb)\n',
	'if c:\n    x = [a.\nb]\n',
	'if c:\n    f(x=\n1)\n',
	'if c:\n    f(lambda:\n1)\n',
	'if c:\n    x = {1:\n2}\n',
	'if c:\n    x = f"{(a +\nb)}"\n',
	'if c:\n    x = (a +  # c\nb)\n',
	'def f(\na,\nb\n):\n    return (\na\n)\n',
	'@d(\na)\n\n# c\n\n@e\nclass C:\n    pass\n',
	'x = 1 + \\\n2\n',
	'x = f"{1:\\\n}"\n',
	'x = f"{1:(\\\n}"\n',
	'x = f"{1:\\\\\\\n}"\n',
	'x = f"""{1:\n}"""\n',
	'x = f"{1:{2\n}}"\n',
	'x = f"{1\n:5}"\n'
];
const REFUSED = [
	'x = 1 +\n2\n',
	'x =\n1\n',
	'x = a.\nb\n',
	'if c:\n    x = 1 +\n    2\n',
	'if c:\n    x = (a) +\nb\n',
	"x = 'a\nb'\n",
	"x = '\n'\n",
	'x = " # c\nb"\n',
	'x = f"{a}\nb"\n',
	'x = f"{a}\n{b}"\n',
	'x = f"{{ # c\n{b}"\n',
	'x = f"{1:\n}"\n',
	'x = f"{1:{2}\n}"\n',
	'x = f"{1:(\n}"\n',
	'x = f"{1:)\n}"\n',
	'x = f"{1:[\n}"\n',
	'x = f"{1:]\n}"\n',
	'x = f"{1:\\\\\n}"\n',
	'x = f"{1:\\\\\\\\\n}"\n',
	'x = t"{1:>\n5}"\n',
	'import\na\n',
	'x = (a\n'
];

// CPython 3.15 takes each of these formats, and refuses every other text of up
// to four of the characters: a line break needs a backslash that is its own.
const TAKEN_FORMAT = /^(?:[^\\\n]|\\[\s\S])*\\?$/;
const FORMATS = [1, 2, 3, 4].reduce<readonly string[][]>((lengths) => [...lengths, lengths.at(-1)!.flatMap((text) => ['(', ')', '[', ']', '\\', '\n', 'a'].map((next) => text + next))], [['']]).flat();

describe.each(['arena', 'object'] as const)('a line break in python, in %s storage', async (nodeStorage) => {
	const py = await sharedEngine(() => createEngine(python, { nodeStorage }));

	it.each(TAKEN)('is taken where CPython takes it, and printed as it was read: %j', (source) => {
		const tree = py.parse(source);
		expect(py.isErrorNode(tree)).toBe(false);
		expect(tree.$errors).toEqual([]);
		expect(String(py.render(tree))).toBe(source);
	});

	it.each(REFUSED)('is refused where CPython refuses it: %j', (source) => {
		const tree = py.parse(source);
		expect(py.isErrorNode(tree) || tree.$errors.length > 0).toBe(true);
	});

	it('ends a format on one line unless a backslash takes it along, whatever the format starts with', () => {
		const isTaken = (format: string): boolean => {
			const tree = py.parse(`x = f"{1:${format}}"\n`);
			return !py.isErrorNode(tree) && tree.$errors.length === 0;
		};
		expect(FORMATS.filter((format) => isTaken(format) !== TAKEN_FORMAT.test(format))).toEqual([]);
	});

	it.each(['f(\n    $\n)\n', 'f(a,\n    $\n)\n'])('keeps a call whose closing bracket starts a line, around a broken part: %j', (source) => {
		const [call] = Array.from(py.parse(source).$query().$descendants.ofType(py.kinds.Call));
		expect(String(call)).toBe(source.trim());
	});

	it.each(['def f():\n    x =\ny = 1\n', 'x = "a\ny = 1\n', 'x = f"a\ny = 1\n', 'x = ["a, b]\ny = 1\n', 'if a:\n    x = "b\n    y = 1\n'])('reads the next statement where one breaks off: %j', (source) => {
		const tree = py.parse(source);
		expect(tree.$errors.length).toBeGreaterThan(0);
		const names = Array.from(tree.$query().$descendants.ofType(py.kinds.Assignment)).map(String);
		expect(names).toContain('y = 1');
	});
});
