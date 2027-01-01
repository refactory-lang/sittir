import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';

const storages = {
	object: await sharedEngine(() => createEngine(go, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(go, { nodeStorage: 'arena' }))
};

describe.each(Object.entries(storages))('a comment that ends its line, in %s storage', (_, go) => {
	/** `source` with `// c` set after its name `name`. */
	const commented = (source: string, name: string): string => {
		const root = go.parse(source);
		const found = [...root.$query().$descendants.ofType(go.kinds.Identifier)].find((node) => typeof node === 'object' && node.$text() === name) as unknown as { $update(edit: (draft: { $trivia: { trailing: unknown[] } }) => void): void };
		found.$update((draft) => void draft.$trivia.trailing.push('// c'));
		return String(root.$render());
	};

	it.each([
		['package p\n\nfunc g() {\n\tf(x, y)\n}\n', 'x', 'package p\n\nfunc g() {\n\tf(x, // c\n\ty)\n}\n'],
		['package p\n\nfunc g() {\n\tf(x, y)\n}\n', 'y', 'package p\n\nfunc g() {\n\tf(x, y // c\n\t)\n}\n']
	])('goes past a `,` and no `)`, in %j on %s', (source, name, expected) => {
		const out = commented(source, name);
		expect(out).toBe(expected);
		expect(go.parse(out).$errors).toEqual([]);
	});

	it('stays where it was set inside an empty block', () => {
		expect(String(go.build.block().$trivia.with({ inner: ['// c'] }).$render())).toBe('{// c\n}');
	});
});
