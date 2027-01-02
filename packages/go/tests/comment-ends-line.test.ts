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

	it('goes past a `,`, behind which a line may end', () => {
		const out = commented('package p\n\nfunc g() {\n\tf(x, y)\n}\n', 'x');
		expect(out).toBe('package p\n\nfunc g() {\n\tf(x, // c\n\ty)\n}\n');
		expect(go.parse(out).$errors).toEqual([]);
	});

	it.fails('keeps Go valid behind the last argument (not yet: Go ends no line before the `)`, and the side still takes the comment)', () => {
		const out = commented('package p\n\nfunc g() {\n\tf(x, y)\n}\n', 'y');
		expect(go.parse(out).$errors).toEqual([]);
	});

	it('stays where it was set inside an empty block', () => {
		expect(String(go.build.block().$trivia.with({ inner: ['// c'] }).$render())).toBe('{// c\n}');
	});
});
