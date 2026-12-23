import { describe, expect, it, vi } from 'vitest';
import { looseResolvers, type LooseResolverTables } from '../src/loose-resolvers.ts';

const IDENT = 1;
const POINT = 2;

type FromMap = { point: (rest: unknown) => { readonly point: unknown } };

const tables = (extra: Partial<LooseResolverTables<FromMap>> = {}): LooseResolverTables<FromMap> => ({
	leafRegistry: { identifier: { pattern: /^[a-z]+$/, factory: (text) => `ident:${text}` as never } },
	affixedKinds: new Set(),
	slotlessTextKinds: new Set(),
	textKindsByRank: ['identifier'],
	envelopeTextLeaves: {},
	fromMap: { point: (rest) => ({ point: rest }) },
	fromOptioned: {},
	slotKeys: { point: ['x'] },
	keywordBranchByText: {},
	keywordBranchBuild: {},
	keywordBranchByKindId: {},
	stringCapableBranches: new Set(),
	kindIdStored: new Set(),
	bareAccepts: {},
	enumsOfMember: {},
	kindNames: new Map([
		[IDENT, 'identifier'],
		[POINT, 'point']
	]),
	wrapKindIds: {},
	wrapElementKinds: {},
	wrapDirectKinds: new Set(),
	wrapOptionalSoleKinds: new Set(),
	wrapWithChildren: (kind, children) => ({ kind, children }),
	...extra
});

describe('looseResolvers', () => {
	it('builds a leaf from bare text and a branch from its config or its tag', () => {
		const { resolveOne } = looseResolvers<FromMap>(tables());
		expect(resolveOne('abc', ['identifier'], [])).toBe('ident:abc');
		expect(resolveOne({ x: 1 }, [], ['point'])).toEqual({ point: { x: 1 } });
		expect(resolveOne({ $type: POINT, x: 2 }, [], ['point'])).toEqual({ point: { x: 2 } });
	});

	it('asks the scalar step once per value, and only when the grammar has one', () => {
		const resolveScalar = vi.fn(() => 7);
		const scalar = looseResolvers<FromMap>(tables({ resolveScalar }));
		expect(scalar.resolveOne(true, [], ['point'])).toBe(7);
		expect(scalar.resolveOneLeaf(3, 'identifier')).toBe(7);
		expect(resolveScalar).toHaveBeenCalledTimes(2);
		const without = looseResolvers<FromMap>(tables());
		expect(() => without.resolveOneLeaf(3, 'identifier')).toThrow("cannot resolve value to leaf kind 'identifier': 3");
	});

	it('names the kinds it could not resolve to', () => {
		const { resolveOne } = looseResolvers<FromMap>(tables());
		expect(() => resolveOne('ABC', ['identifier'], ['point'])).toThrow('_resolveOne: "ABC" matches none of [identifier]');
		expect(() => resolveOne(1, ['identifier'], [])).toThrow('_resolveOne: cannot resolve value to any of [identifier]: 1');
	});

	it('wraps an array through each direct wrapper it names', () => {
		const { wrapArray } = looseResolvers<FromMap>(
			tables({ wrapKindIds: { outer: 10, inner: 11 }, wrapElementKinds: { outer: 'inner' }, wrapDirectKinds: new Set(['outer']) })
		);
		expect(wrapArray('outer', [1])).toEqual({ kind: 'outer', children: [{ kind: 'inner', children: [1] }] });
	});
});
