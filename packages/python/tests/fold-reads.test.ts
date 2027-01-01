import { describe, expect, expectTypeOf, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';
import type * as T from '../src/types.ts';

const engines = await Promise.all((['object', 'arena'] as const).map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(python, { nodeStorage })) })));

type Read = number | { readonly $type: number } | undefined;
const kindOf = (read: Read): number | undefined => (typeof read === 'object' ? read.$type : read);

describe.each(engines)("a fold's builder builds what its type reads ($nodeStorage storage)", ({ engine }) => {
	const { build, kinds } = engine;

	it('from a config of its own kind', () => {
		const own = build.spreadPattern({ $type: kinds.SpreadPattern, pattern: 'a' }).pattern();
		expectTypeOf(own).toEqualTypeOf<T.Identifier.Bound>();
		expect(kindOf(own)).toBe(kinds.Identifier);
	});

	it('from the items of a list, a config among them', () => {
		const [name, rest] = build.bareTuplePattern('a', { $type: kinds.SpreadPattern, pattern: 'b' }).elements();
		expectTypeOf(name).toEqualTypeOf<T.Identifier.Bound>();
		expectTypeOf(rest.pattern()).toEqualTypeOf<T.Identifier.Bound>();
		expect([kindOf(name), kindOf(rest), kindOf(rest.pattern())]).toEqual([kinds.Identifier, kinds.SpreadPattern, kinds.Identifier]);
	});
});
