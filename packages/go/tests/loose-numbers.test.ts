import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import golang from '../src/index.ts';

const engines = await Promise.all((['object', 'arena'] as const).map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(golang, { nodeStorage })) })));

describe.each(engines)('a number given to a loose builder ($nodeStorage storage)', ({ engine: { build } }) => {
	it('may be 0, which is no octal number', () => {
		expect(String(build.returnStatement(0))).toBe('return 0');
		expect(String(build.returnStatement(10))).toBe('return 10');
	});

	it('is refused when it is negative', () => {
		// @ts-expect-error a negative number is a unary minus applied to a positive literal
		expect(() => build.returnStatement(-1)).toThrow(RangeError);
	});
});
