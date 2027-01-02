import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import scm from '../src/index.ts';

const storages = {
	object: await sharedEngine(() => createEngine(scm, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(scm, { nodeStorage: 'arena' }))
};

describe.each(Object.entries(storages))('two comments between two patterns, in %s storage', (_, query) => {
	it('each stay comments, though the second starts with the `;` that closes nothing here', () => {
		const root = query.parse('(a)\n(b)\n');
		const nodes = () => [...root.$query().$descendants.ofType(query.kinds.NamedNode)] as unknown as { $update(edit: (draft: { $trivia: { leading: unknown[]; trailing: unknown[] } }) => void): void }[];
		nodes()[0]!.$update((draft) => void draft.$trivia.trailing.push('; c1'));
		nodes()[1]!.$update((draft) => void draft.$trivia.leading.push('; c2'));
		expect(String(root.$render())).toBe('(a) ; c1\n; c2\n(b)\n');
	});
});
