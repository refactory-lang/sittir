import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(go, { nodeStorage, verifyStructure: 'runtime' })) })));

describe.each(engines)('a name given as text goes where its node goes ($nodeStorage storage)', ({ engine: { build } }) => {
	const branch = (alternative: string) => build.ifStatement({ condition: 'c', consequence: [], alternative });

	it('an else takes the name in a block', () => {
		expect(String(branch('a')).replace(/\s+/g, ' ')).toBe('if c {} else { a }');
	});

	it.each(['nil', 'true', 'iota', '1'])('an else refuses %s, which is no name', (text) => {
		expect(() => branch(text)).toThrow('IfStatement.alternative: takes block, if_statement, not');
	});
});
