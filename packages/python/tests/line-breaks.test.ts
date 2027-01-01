import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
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
	'x = 1 + \\\n2\n'
];
const REFUSED = [
	'x = 1 +\n2\n',
	'x =\n1\n',
	'x = a.\nb\n',
	'if c:\n    x = 1 +\n    2\n',
	'if c:\n    x = (a) +\nb\n',
	"x = 'a\nb'\n",
	"x = '\n'\n",
	'import\na\n',
	'x = (a\n'
];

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

	it('ends the block where a statement breaks off, so the next statement is read', () => {
		const tree = py.parse('def f():\n    x =\ny = 1\n');
		expect(tree.$errors.length).toBeGreaterThan(0);
		const names = Array.from(tree.$query().$descendants.ofType(py.kinds.Assignment)).map(String);
		expect(names).toContain('y = 1');
	});
});
