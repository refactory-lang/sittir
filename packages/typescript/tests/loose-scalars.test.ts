import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

const engines = await Promise.all((['object', 'arena'] as const).map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(typescript, { nodeStorage })) })));

describe.each(engines)('a number or a boolean given to a slot of several kinds ($nodeStorage storage)', ({ engine: { build } }) => {
	it('is its literal where the slot can hold one', () => {
		expect(String(build.returnStatement(0))).toBe('return 0;');
		expect(String(build.array(1, 10n, true))).toBe('[1, 10, true]');
	});

	it.each([0, 1, 1.5, 0n, 10n, true, false])('is refused where no kind of the slot holds the literal: %s', (value) => {
		expect(() => (build.classBody as (...members: unknown[]) => unknown)(value)).toThrow(/^ClassBody\.members: takes .*, not /);
	});
});
