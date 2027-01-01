import { describe, expect, it } from 'vitest';
import scm from '../src/index.ts';
import { sharedEngine } from '@semmetree/common/testing';

const engines = { object: await sharedEngine(() => scm.createEngine({ nodeStorage: 'object' })), arena: await sharedEngine(() => scm.createEngine({ nodeStorage: 'arena' })) };

describe.each(Object.entries(engines))('a parsed leaf in %s storage', (_, engine) => {
	const leaf = engine.parse('(identifier) @x\n').$query().$descendants.ofType(engine.kinds.Identifier).find()!;

	it('carries no $query or $snapshot', () => {
		expect(leaf.$type).toBe(engine.kinds.Identifier);
		expect('$query' in leaf).toBe(false);
		expect('$snapshot' in leaf).toBe(false);
	});

	it('takes its empty facet from engine.query', () => {
		expect(Object.keys(engine.query(leaf))).toEqual(['$children', '$descendants']);
		expect(Array.from(engine.query(leaf).$descendants)).toEqual([]);
		expect(Array.from(engine.query(leaf).$children)).toEqual([]);
	});
});
