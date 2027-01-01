import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const storages = {
	object: await sharedEngine(() => createEngine(python, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(python, { nodeStorage: 'arena' }))
};

describe.each(Object.entries(storages))('a comment that ends its line stays where it was set, in %s storage', (_, py) => {
	/** `source` with `# c` set after its name `a`. */
	const commented = (source: string): string => {
		const root = py.parse(source);
		const a = [...root.$query().$descendants.ofType(py.kinds.Identifier)].find((node) => typeof node === 'object' && node.$text() === 'a') as unknown as { $update(edit: (draft: { $trivia: { trailing: unknown[] } }) => void): void };
		a.$update((draft) => void draft.$trivia.trailing.push('# c'));
		return String(root.$render());
	};

	it.each([
		['def f(a):\n    pass\n', 'def f(a # c\n):\n    pass\n'],
		['if f(a):\n    pass\n', 'if f(a # c\n):\n    pass\n'],
		['with f(a) as b:\n    pass\n', 'with f(a # c\n) as b:\n    pass\n'],
		['x = f(a) + b\n', 'x = f(a # c\n) + b\n'],
		['f(a).y\n', 'f(a # c\n).y\n'],
		['x = [a] if b else c\n', 'x = [a # c\n] if b else c\n'],
		['x = f(a), b\n', 'x = f(a # c\n), b\n'],
		['if x: a; b\n', 'if x: a # c\n; b\n']
	])('in %j', (source, expected) => {
		expect(commented(source)).toBe(expected);
	});
});
