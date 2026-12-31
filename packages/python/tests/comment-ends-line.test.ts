import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';

const storages = {
	object: await sharedEngine(() => createEngine(python, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(python, { nodeStorage: 'arena' }))
};

describe.each(Object.entries(storages))('a comment that ends its line, in %s storage', (_, py) => {
	const { build } = py;
	const called = (name: string, ...values: unknown[]) => build.call({ callee: name, arguments: build.argumentList(...(values as never[])) } as never);
	const noted = (name: string) => called(name).$trivia.with({ trailing: ['# c'] as never });

	/** The output, pinned exactly, and read back with no `ERROR`. */
	const writes = (value: unknown, expected: string): void => {
		const statement = build.simpleStatements(build.expressionStatement(value as never) as never);
		const out = String((statement as { $render(): string }).$render());
		expect(out).toBe(expected);
		expect(py.parse(out).$errors).toEqual([]);
	};

	it('goes past the `)` behind the last argument', () => {
		writes(called('f', build.identifier('a'), noted('b')), 'f(a, b()) # c\n');
	});

	it('goes past a `,`, and stays there when a value follows', () => {
		writes(called('f', noted('a'), build.identifier('b')), 'f(a(), # c\nb)\n');
	});
});
