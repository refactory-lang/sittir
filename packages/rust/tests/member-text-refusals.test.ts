import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a member text in a slot beside a node, %s storage', async (nodeStorage) => {
	const rs = await sharedEngine(() => createEngine(rust, { nodeStorage }));

	it('names the slot and the member kind id when no leaf matches it', () => {
		expect(() => rs.build.nonSpecialToken({ content: '+' as never })).toThrow(`NonSpecialToken.content: '+' is an enum member, given by its kind id ${rs.kinds.Plus}`);
	});

	it('builds as the leaf that matches it, and takes a keyword the slot holds', () => {
		expect(rs.render(rs.build.nonSpecialToken({ content: 'true' as never })).toString()).toBe('true');
		expect(rs.render(rs.build.nonSpecialToken({ content: 'bool' })).toString()).toBe('bool');
	});
});
