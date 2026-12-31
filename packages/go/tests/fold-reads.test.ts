import { describe, expect, expectTypeOf, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import go from '../src/index.ts';
import type * as T from '../src/types.ts';

const engines = await Promise.all((['object', 'arena'] as const).map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(go, { nodeStorage })) })));

type Read = number | { readonly $type: number } | undefined;
const kindOf = (read: Read): number | undefined => (typeof read === 'object' ? read.$type : read);

describe.each(engines)("a fold's builder builds what its type reads ($nodeStorage storage)", ({ engine }) => {
	const { build, kinds } = engine;

	it('from items given as text, one item, and none', () => {
		const names = build.parameterDeclaration({ names: ['a', 'b'], type: 'T' }).names();
		expectTypeOf(names).toEqualTypeOf<ReturnType<T.ParameterDeclaration.Bound['names']>>();
		expect(names.map(kindOf)).toEqual([kinds.Identifier, kinds.Identifier]);
		const one = build.parameterDeclaration({ names: 'a', type: 'T' }).names();
		expectTypeOf(one).toEqualTypeOf<ReturnType<T.ParameterDeclaration.Bound['names']>>();
		expect(one.map(kindOf)).toEqual([kinds.Identifier]);
		const empty = build.parameterDeclaration({ names: [], type: 'T' }).names();
		expectTypeOf(empty).toEqualTypeOf<ReturnType<T.ParameterDeclaration.Bound['names']>>();
		expect(empty).toEqual([]);
	});

	it('from a kind id beside the items', () => {
		const type = build.parameterDeclaration({ names: 'a', type: kinds.StringKeyword }).type();
		expectTypeOf(type).toEqualTypeOf<ReturnType<T.ParameterDeclaration.Bound['type']>>();
		expect(type).toBe(kinds.StringKeyword);
	});
});
