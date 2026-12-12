import { describe, expect, it } from 'vitest';
import regex from '../src/index.ts';

const engines = { object: await regex.createEngine({ nodeStorage: 'object' }), arena: await regex.createEngine({ nodeStorage: 'arena' }) };

describe.each(Object.entries(engines))('a parsed leaf in %s storage', (_, engine) => {
	const leaf = engine.parse('ab').$query().$descendants.ofType(engine.kinds.PatternCharacter).find()!;

	it('carries no $query or $snapshot', () => {
		expect(leaf.$type).toBe(engine.kinds.PatternCharacter);
		expect('$query' in leaf).toBe(false);
		expect('$snapshot' in leaf).toBe(false);
	});

	it('takes its empty facet from engine.query', () => {
		expect(Object.keys(engine.query(leaf))).toEqual(['$children', '$descendants']);
		expect(Array.from(engine.query(leaf).$descendants)).toEqual([]);
		expect(Array.from(engine.query(leaf).$children)).toEqual([]);
	});
});
