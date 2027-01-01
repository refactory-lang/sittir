import { describe, expect, expectTypeOf, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';
import type * as T from '../src/types.ts';

const engines = await Promise.all((['object', 'arena'] as const).map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(go, { nodeStorage })) })));

type Read = number | { readonly $type: number } | undefined;
const kindOf = (read: Read): number | undefined => (typeof read === 'object' ? read.$type : read);

describe.each(engines)("a fold's builder builds what its type reads ($nodeStorage storage)", ({ engine }) => {
	const { build, kinds } = engine;

	it('from items given as text, one item, and none', () => {
		const names = build.parameterDeclaration({ names: ['a', 'b'], type: 'T' }).names();
		expectTypeOf(names).toEqualTypeOf<readonly [T.Identifier.Bound, T.Identifier.Bound]>();
		expect(names.map(kindOf)).toEqual([kinds.Identifier, kinds.Identifier]);
		const one = build.parameterDeclaration({ names: 'a', type: 'T' }).names();
		expectTypeOf(one).toEqualTypeOf<readonly [T.Identifier.Bound]>();
		expect(one.map(kindOf)).toEqual([kinds.Identifier]);
		const empty = build.parameterDeclaration({ names: [], type: 'T' }).names();
		expectTypeOf(empty).toEqualTypeOf<readonly []>();
		expect(empty).toEqual([]);
	});

	it('from a kind id beside the items', () => {
		const type = build.parameterDeclaration({ names: 'a', type: kinds.StringKeyword }).type();
		expectTypeOf(type).toEqualTypeOf<typeof kinds.StringKeyword>();
		expect(type).toBe(kinds.StringKeyword);
	});
});
