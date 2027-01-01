import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(rust, { nodeStorage, verifyStructure: 'runtime' })) })));

describe.each(engines)('a name given as text goes where its node goes ($nodeStorage storage)', ({ engine: { build } }) => {
	it("a variant's body takes the name in parentheses", () => {
		expect(String(build.enumVariant({ name: 'A', body: 'T' }))).toBe('A(T)');
	});

	it('a block takes the name as a statement', () => {
		expect(String(build.block({ statements: ['x'] })).replace(/\s+/g, ' ')).toBe('{ x; }');
	});

	it.each(['self', '1', '()'])('a block refuses %s, which is no name', (text) => {
		expect(() => build.block({ statements: [text] })).toThrow('Block.statements: takes _statement, not');
	});
});
