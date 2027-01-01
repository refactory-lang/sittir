import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a member text in a slot beside a node, %s storage', async (nodeStorage) => {
	const rs = await sharedEngine(() => createEngine(rust, { nodeStorage }));

	it('names the slot and the member kind id when no leaf matches it', () => {
		expect(() => rs.build.nonSpecialToken({ content: '+' as never })).toThrow(`NonSpecialToken.content: '+' is an enum member, given by its kind id: kinds.Plus`);
	});

	it('is refused by an engine that verifies structure at run time, in every form of the input, where a leaf matches it too', async () => {
		using verifying = await createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
		const refusal = `NonSpecialToken.content: 'true' is an enum member, given by its kind id: kinds.TrueKeyword`;
		expect(() => verifying.build.nonSpecialToken({ content: 'true' as never })).toThrow(refusal);
		expect(() => verifying.build.nonSpecialToken('true' as never)).toThrow(refusal);
		expect(verifying.render(verifying.build.nonSpecialToken({ content: verifying.kinds.TrueKeyword })).toString()).toBe('true');
		expect(verifying.render(verifying.build.nonSpecialToken({ content: 'bool' })).toString()).toBe('bool');
		expect(verifying.render(verifying.build.nonSpecialToken({ content: 'truth' })).toString()).toBe('truth');
	});

	it('builds as the leaf that matches it, and takes a keyword the slot holds', () => {
		expect(rs.render(rs.build.nonSpecialToken({ content: 'true' as never })).toString()).toBe('true');
		expect(rs.render(rs.build.nonSpecialToken({ content: 'bool' })).toString()).toBe('bool');
	});
});
