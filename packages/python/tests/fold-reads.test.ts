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

	it('from a number, a boolean or a kind id', () => {
		const five = build.lambdaExpression({ body: 5 }).body();
		expectTypeOf(five).toEqualTypeOf<T.IntegerDecimalPlain.Bound>();
		expect(kindOf(five)).toBe(kinds.IntegerDecimalPlain);
		const yes = build.lambdaExpression({ body: true }).body();
		expectTypeOf(yes).toEqualTypeOf<typeof kinds.True>();
		expect(yes).toBe(kinds.True);
		const none = build.lambdaExpression({ body: kinds.None }).body();
		expectTypeOf(none).toEqualTypeOf<typeof kinds.None>();
		expect(none).toBe(kinds.None);
	});

	it('from the text of a keyword, and of a kind the slot reads text as', () => {
		const yes = build.lambdaExpression({ body: 'True' }).body();
		expectTypeOf(yes).toEqualTypeOf<typeof kinds.True>();
		expect(yes).toBe(kinds.True);
		const half = build.lambdaExpression({ body: '1.5' }).body();
		expectTypeOf<T.FloatPoint.Bound>().toExtend<typeof half>();
		expect(kindOf(half)).toBe(kinds.FloatPoint);
	});

	it('from a config of its own kind, and configs two deep', () => {
		const own = build.spreadPattern({ $type: kinds.SpreadPattern, pattern: 'a' }).pattern();
		expectTypeOf(own).toEqualTypeOf<T.Identifier.Bound>();
		expect(kindOf(own)).toBe(kinds.Identifier);
		const { LambdaExpression: $type } = kinds;
		const inner = build.lambdaExpression({ body: { $type, body: { $type, parameters: ['a'], body: 5 } } }).body().body();
		expectTypeOf(inner.body()).toEqualTypeOf<T.IntegerDecimalPlain.Bound>();
		expect(kindOf(inner.body())).toBe(kinds.IntegerDecimalPlain);
		expect(inner.parameters().map(kindOf)).toEqual([kinds.Identifier]);
	});

	it('from items given as text, one item, a wrapper of them, and none', () => {
		const items = build.lambdaExpression({ parameters: ['a', '/', 'b'], body: 'x' }).parameters();
		expectTypeOf(items).toEqualTypeOf<readonly [T.Identifier.Bound, typeof kinds.PositionalSeparator, T.Identifier.Bound]>();
		expect(items.map(kindOf)).toEqual([kinds.Identifier, kinds.PositionalSeparator, kinds.Identifier]);
		const one = build.lambdaExpression({ parameters: 'a', body: 'x' }).parameters();
		expectTypeOf(one).toEqualTypeOf<readonly [T.Identifier.Bound]>();
		expect(one.map(kindOf)).toEqual([kinds.Identifier]);
		const wrapped = build.lambdaExpression({ parameters: build.lambdaParameters('a', 'b'), body: 'x' }).parameters();
		expectTypeOf(wrapped).toEqualTypeOf<NonNullable<ReturnType<T.LambdaExpression.Bound['parameters']>>>();
		expect(wrapped.map(kindOf)).toEqual([kinds.Identifier, kinds.Identifier]);
		const empty = build.lambdaExpression({ parameters: [], body: 'x' }).parameters();
		expectTypeOf(empty).toEqualTypeOf<undefined>();
		expect(empty).toBeUndefined();
	});

	it('from the items of a list, a config among them', () => {
		const [name, rest] = build.bareTuplePattern('a', { $type: kinds.SpreadPattern, pattern: 'b' }).elements();
		expectTypeOf(name).toEqualTypeOf<T.Identifier.Bound>();
		expectTypeOf(rest.pattern()).toEqualTypeOf<T.Identifier.Bound>();
		expect([kindOf(name), kindOf(rest), kindOf(rest.pattern())]).toEqual([kinds.Identifier, kinds.SpreadPattern, kinds.Identifier]);
	});
});
