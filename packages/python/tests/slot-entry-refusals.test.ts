import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';

describe.each(['object', 'arena'] as const)('values a slot refuses on entry, %s storage', async (nodeStorage) => {
	const py = await sharedEngine(() => createEngine(python, { nodeStorage }));

	it("refuses a keyword's other kind id instead of building a number", () => {
		expect(() => py.build.unionPattern({ left: py.kinds.Underscore, right: '1' })).toThrow(`UnionPattern.left: kind id ${py.kinds.Underscore} is not the id this slot holds for '_'`);
		expect(py.render(py.build.unionPattern({ left: py.kinds.WildcardPattern, right: '1' })).toString()).toBe('_ | 1');
	});
});
