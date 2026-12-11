import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';

const engines = { object: await typescript.createEngine({ nodeStorage: 'object' }), arena: await typescript.createEngine({ nodeStorage: 'arena' }) };

describe.each(Object.entries(engines))('a parsed leaf in %s storage', (_, engine) => {
	const tree = engine.parse('let x = 1;\n');
	const declarator = tree.$query().$descendants.ofType(engine.kinds.VariableDeclarator).find()!;
	const leaves = { 'a query': tree.$query().$descendants.ofType(engine.kinds.Identifier).find()!, 'a slot read': declarator.name() };

	it.each(Object.entries(leaves))('reached through %s carries no $query or $snapshot', (_, leaf) => {
		expect(leaf.$type).toBe(engine.kinds.Identifier);
		expect('$query' in leaf).toBe(false);
		expect('$snapshot' in leaf).toBe(false);
	});

	it('takes its empty facet from engine.query', () => {
		const leaf = leaves['a query'];
		expect(Object.keys(engine.query(leaf))).toEqual(['$children', '$descendants']);
		expect(Array.from(engine.query(leaf).$descendants)).toEqual([]);
		expect(Array.from(engine.query(leaf).$children)).toEqual([]);
	});
});
