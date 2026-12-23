import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import typescript from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a number where an expression goes, %s storage', async (nodeStorage) => {
	const ts = await sharedEngine(() => createEngine(typescript, { nodeStorage }));

	it('is that number even when it equals the other kind id of a keyword', () => {
		expect(ts.render(ts.build.arguments(75)).toString()).toBe('(75)');
	});
});
