import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const storages = {
	object: await sharedEngine(() => createEngine(java, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(java, { nodeStorage: 'arena' }))
};

describe.each(Object.entries(storages))('a comment that ends its line, in %s storage', (_, java) => {
	/** `source` with `// c` set after its name `name`. */
	const commented = (source: string, name: string): string => {
		const root = java.parse(source);
		const found = [...root.$query().$descendants.ofType(java.kinds.Identifier)].find((node) => typeof node === 'object' && node.$text() === name) as unknown as { $update(edit: (draft: { $trivia: { trailing: unknown[] } }) => void): void };
		found.$update((draft) => void draft.$trivia.trailing.push(java.build.lineComment(' c')));
		return String(root.$render());
	};

	it.each([
		['class C { void g() { f(x, y); } }\n', 'x', 'class C { void g() { f(x, // c\ny); } }\n'],
		['class C { void g() { f(x, y); } }\n', 'y', 'class C { void g() { f(x, y); // c\n} }\n']
	])('goes past what closes around it, in %j on %s', (source, name, expected) => {
		const out = commented(source, name);
		expect(out.replace(/\n +/g, '\n')).toBe(expected);
		expect(java.parse(out).$errors).toEqual([]);
	});
});
