import { describe, expect, it, vi } from 'vitest';
import { looseResolvers, type LooseResolverTables } from '../src/loose-resolvers.ts';
import { SOURCE } from '../src/source-stamp.ts';
import { Source } from '../src/source.ts';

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
	kindIdNames: {},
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

	it('sends a bare value that fits several arms to the declared default, and refuses it where none is declared', () => {
		const two = { alpha: (rest: unknown) => ({ alpha: rest }), beta: (rest: unknown) => ({ beta: rest }) };
		const { resolveOne } = looseResolvers(tables({ stringCapableBranches: new Set(['alpha', 'beta']) }) as never as LooseResolverTables<typeof two>);
		const { resolveOne: bound } = looseResolvers<typeof two>({ ...(tables({ stringCapableBranches: new Set(['alpha', 'beta']) }) as never as LooseResolverTables<typeof two>), fromMap: two });
		expect(bound('Q', [], ['alpha', 'beta'], 'beta')).toEqual({ beta: 'Q' });
		expect(() => resolveOne('Q', [], ['alpha', 'beta'])).toThrow('declare the arm (defaultArm())');
	});

	it('builds the only branch of an array slot through its wrappers', () => {
		const { resolveOneBranch } = looseResolvers<FromMap>(tables({ wrapKindIds: { outer: 10 } }));
		expect(resolveOneBranch([1, 2], 'outer')).toEqual({ kind: 'outer', children: [1, 2] });
	});

	it('wraps a node of another kind, and passes its own kind and an alternate one through', () => {
		const { resolveOneBranch } = looseResolvers<FromMap>(tables({ wrapKindIds: { outer: 10 } }));
		const node = ($type: number) => ({ $type, [SOURCE]: Source.Factory });
		expect(resolveOneBranch(node(IDENT), 'outer')).toEqual({ kind: 'outer', children: [node(IDENT)] });
		expect(resolveOneBranch(node(10), 'outer')).toEqual(node(10));
		expect(resolveOneBranch(node(IDENT), 'outer', [IDENT])).toEqual(node(IDENT));
	});

	it('admits a member id where the slot names one of the enums holding it', () => {
		const { resolveOne } = looseResolvers<FromMap>(
			tables({ kindIdStored: new Set([3]), kindNames: new Map([[3, 'string_keyword']]), enumsOfMember: { 3: ['predefined_type'] } })
		);
		expect(resolveOne(3, ['predefined_type'], [])).toBe(3);
		expect(() => resolveOne(3, ['identifier'], [])).toThrow('cannot resolve value to any of [identifier]: 3');
	});

	it('keeps a number on a mixed-enum slot only when the slot stores that id', () => {
		const { resolveKindEnum } = looseResolvers<FromMap>(tables());
		expect(resolveKindEnum(3, [3], () => 'resolved')).toBe(3);
		expect(resolveKindEnum(4, [3], () => 'resolved')).toBe('resolved');
	});

	it('refuses a $type tag that is not the id of a kind the slot takes, and reads no `kind` key', () => {
		const { resolveOne } = looseResolvers<FromMap>(tables());
		expect(() => resolveOne({ $type: POINT }, [], ['other'])).toThrow('the $type tag 2 is not a kind id of [other]');
		expect(resolveOne({ kind: 'other' }, [], ['point'])).toEqual({ point: { kind: 'other' } });
	});

	it('names the kind id to give where bare text is an enum member of the slot', () => {
		const leafRegistry = { identifier: { factory: (text: string) => text as never, word: (text: string) => text as never } };
		const { resolveOne, resolveOneLeaf } = looseResolvers<FromMap>(tables({ kindIdNames: { 4: 'Comma' }, leafRegistry }));
		const members = () => [[',', 4]] as const;
		const refusal = "slot.separator: ',' is an enum member, given by its kind id: kinds.Comma";

		expect(() => resolveOne(',', ['identifier'], ['point'], undefined, undefined, 'slot.separator', members)).toThrow(refusal);
		expect(() => resolveOneLeaf(',', 'identifier', new Map([[',', 'is reserved']]), 'slot.separator', members)).toThrow(refusal);
	});

	it('reads any text as a set boolean keyword and keeps every other value', () => {
		const { resolveBooleanKeyword } = looseResolvers<FromMap>(tables());
		expect(['static', '', true, false, undefined, null].map((v) => resolveBooleanKeyword(v))).toEqual([true, true, true, false, undefined, null]);
	});
});
