import { describe, expect, expectTypeOf, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import typescript from '../src/index.ts';
import type * as T from '../src/types.ts';

const engines = await Promise.all((['object', 'arena'] as const).map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(typescript, { nodeStorage })) })));

type Read = number | { readonly $type: number } | undefined;
const kindOf = (read: Read): number | undefined => (typeof read === 'object' ? read.$type : read);

describe.each(engines)("a fold's builder builds what its type reads ($nodeStorage storage)", ({ engine }) => {
	const { build, kinds } = engine;

	it('from a number, a boolean or a kind id', () => {
		const five = build.pair({ key: 'k', value: 5 }).value();
		expectTypeOf(five).toEqualTypeOf<ReturnType<T.Pair.Bound['value']>>();
		expect(kindOf(five)).toBe(kinds.NumberDecimal);
		const yes = build.pair({ key: 'k', value: true }).value();
		expectTypeOf(yes).toEqualTypeOf<ReturnType<T.Pair.Bound['value']>>();
		expect(yes).toBe(kinds.True);
		const none = build.pair({ key: 'k', value: kinds.Null }).value();
		expectTypeOf(none).toEqualTypeOf<ReturnType<T.Pair.Bound['value']>>();
		expect(none).toBe(kinds.Null);
	});

	it('from the text of a keyword, and of a kind the slot reads text as', () => {
		const yes = build.pair({ key: 'k', value: 'true' }).value();
		expectTypeOf(yes).toEqualTypeOf<ReturnType<T.Pair.Bound['value']>>();
		expect(yes).toBe(kinds.True);
		const half = build.pair({ key: 'k', value: '1.5' }).value();
		expectTypeOf<T.NumberFloatPoint.Bound>().toExtend<typeof half>();
		expect(kindOf(half)).toBe(kinds.NumberFloatPoint);
	});

	it('from a config of its own kind, and configs two deep', () => {
		const { QualifiedIdentifier: $type } = kinds;
		const own = build.qualifiedIdentifier({ $type, qualifier: 'x', name: 'y' }).name();
		expectTypeOf(own).toEqualTypeOf<T.Identifier.Bound>();
		expect(kindOf(own)).toBe(kinds.Identifier);
		const outer = build.qualifiedIdentifier({ qualifier: { $type, qualifier: { $type, qualifier: 'a', name: 'b' }, name: 'c' }, name: 'd' }).qualifier();
		if (outer.$type !== $type) throw new Error('expected a qualified identifier');
		const inner = outer.qualifier();
		if (inner.$type !== $type) throw new Error('expected a nested qualified identifier');
		expectTypeOf(inner.name()).toEqualTypeOf<T.Identifier.Bound>();
		expect([kindOf(inner), kindOf(inner.qualifier()), kindOf(inner.name())]).toEqual([$type, kinds.Identifier, kinds.Identifier]);
	});
});
