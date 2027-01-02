import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import csharp from '../src/index.ts';

const storages = {
	object: await sharedEngine(() => createEngine(csharp, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(csharp, { nodeStorage: 'arena' }))
};

describe.each(Object.entries(storages))('a comment that ends its line, in %s storage', (_, cs) => {
	const after = (comment: string): string => {
		const returned = cs.parse('class C { void M() { return x; } }\n');
		const call = cs.build.invocationExpression({ function: cs.build.identifier('g'), arguments: cs.build.argumentList() } as never);
		const value = call.$trivia.with({ trailing: [comment] as never });
		const statement = returned.$query().$descendants.ofType(cs.kinds.ReturnStatement).at(0) as unknown as { $with: { expression(value: unknown): { $render(): string } } };
		return statement.$with.expression(value).$render();
	};

	it('goes past the `;` behind a returned value', () => {
		expect(after('// c')).toBe('return g(); // c\n');
		expect(after('//// d')).toBe('return g(); //// d\n');
	});

	it('stays where it is as a doc comment', () => {
		expect(after('/// d')).toBe('return g() /// d\n;');
	});
});
