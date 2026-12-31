import { describe, expect, expectTypeOf, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';
import type * as T from '../src/types.ts';

const engines = await Promise.all((['object', 'arena'] as const).map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(python, { nodeStorage })) })));

type Read = number | { readonly $type: number } | undefined;
const kindOf = (read: Read): number | undefined => (typeof read === 'object' ? read.$type : read);

describe.each(engines)("a fold's builder builds what its type reads ($nodeStorage storage)", ({ engine }) => {
	const { build, kinds } = engine;

	it('from a config of its own kind', () => {
		const own = build.spreadPattern({ $type: kinds.SpreadPattern, pattern: 'a' }).pattern();
		expectTypeOf(own).toEqualTypeOf<ReturnType<T.SpreadPattern.Bound['pattern']>>();
		expect(kindOf(own)).toBe(kinds.Identifier);
	});

	it('from the items of a list, a config among them', () => {
		const elements = build.bareTuplePattern('a', { $type: kinds.SpreadPattern, pattern: 'b' }).elements();
		expectTypeOf(elements).toEqualTypeOf<ReturnType<T.BareTuplePattern.Bound['elements']>>();
		const [name, rest] = elements;
		if (typeof rest !== 'object' || rest.$type !== kinds.SpreadPattern) throw new Error('expected a spread pattern');
		expectTypeOf(rest.pattern()).toEqualTypeOf<ReturnType<T.SpreadPattern.Bound['pattern']>>();
		expect([kindOf(name), kindOf(rest), kindOf(rest.pattern())]).toEqual([kinds.Identifier, kinds.SpreadPattern, kinds.Identifier]);
	});
});
