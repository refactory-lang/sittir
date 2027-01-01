import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const engines = await Promise.all((['object', 'arena'] as const).map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(python, { nodeStorage })) })));

describe.each(engines)('a number given to a loose builder ($nodeStorage storage)', ({ engine: { build, kinds } }) => {
	it('is a number, whatever kind has the same value', () => {
		expect(String(build.assignment.untyped({ left: 'x', right: 287 }))).toBe('x = 287');
		// @ts-expect-error the types tell the constant from the number; the value alone does not
		expect(String(build.assignment.untyped({ left: 'x', right: kinds.WildcardPattern }))).toBe(`x = ${kinds.WildcardPattern}`);
	});

	it('is the kind where the slot holds that kind', () => {
		expect(String(build.assignment.untyped({ left: 'x', right: kinds.True }))).toBe('x = True');
		expect(String(build.unionPattern(kinds.WildcardPattern, '1'))).toBe('_ | 1');
	});

	it('takes nothing from a text that spells a keyword of another slot', () => {
		expect(String(build.assignment.untyped({ left: 'x', right: '_' }))).toBe('x = _');
	});
});
