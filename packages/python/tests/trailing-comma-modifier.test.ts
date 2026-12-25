import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn, sharedEngine } from '@sittir/common/testing';
import type { NodeStorageOptions } from '@sittir/types';
import python from '../src/index.ts';

const STORAGES: readonly (readonly [string, NodeStorageOptions])[] = [
	['arena storage', {}],
	['object storage', { nodeStorage: 'object' }]
];

const runtimes = await Promise.all(STORAGES.map(async ([name, storage]) => [name, await portableOn(await sharedEngine(() => createEngine(python, { api: 'strict', ...storage })))] as const));

describe.each(runtimes)("a for clause's trailing comma is a modifier, in %s", (_storage, runtime) => {
	it('reads on a built clause given the comma, and not on one given its blank arm or nothing', () => {
		const b = runtime.engine.build;
		const clause = (options?: { readonly trailingComma: typeof python.kinds.Comma | null }) =>
			b.forInClause({ target: b.identifier('x'), iterables: [b.identifier('a'), b.identifier('b')] }, options);
		const modifiers = (node: { readonly $type: number }): unknown => (runtime.read(node) as { readonly $modifiers?: unknown }).$modifiers;
		expect(modifiers(clause({ trailingComma: python.kinds.Comma }))).toEqual(['trailingComma']);
		expect(modifiers(clause({ trailingComma: null }))).toBeUndefined();
		expect(modifiers(clause())).toBeUndefined();
	});

	it('builds a clause from a portable value, the comma written by its modifier and left to the blank default without it', () => {
		const list = (clause: object): string =>
			String(runtime.engine.render(runtime.build({ $path: 'expression.comprehension.list', body: 'x', clauses: [clause] } as never) as never));
		const clause = { $path: 'clause.comprehension.for', target: 'x', iterables: ['a', 'b'] };
		expect(list({ ...clause, $modifiers: ['trailingComma'] })).toBe('[x for x in a, b,]');
		expect(list({ ...clause, $modifiers: [] })).toBe('[x for x in a, b]');
		expect(list(clause)).toBe('[x for x in a, b]');
	});

	it('reads the comma as a modifier of a plain portable value, not a node carried whole', () => {
		const read = runtime.read(runtime.engine.parse('[x for x in a, b,]\n')) as { statements: [{ clauses: unknown[] }] };
		expect(read.statements[0].clauses).toEqual([{ $path: 'clause.comprehension.for', $modifiers: ['trailingComma'], target: 'x', iterables: ['a', 'b'] }]);
	});

	it('reads and builds a clause back with its comma, and one without it without', () => {
		const roundTrip = (source: string): string => String(runtime.engine.render(runtime.build(runtime.read(runtime.engine.parse(source)) as never) as never));
		expect(roundTrip('[x for x in a, b,]\n')).toBe('[x for x in a, b,]\n');
		expect(roundTrip('[x for x in a, b]\n')).toBe('[x for x in a, b]\n');
	});
});
