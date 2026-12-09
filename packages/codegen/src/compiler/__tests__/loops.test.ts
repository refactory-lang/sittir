import { describe, expect, it } from 'vitest';
import { simpleCycles, stronglyConnected, subsetsOfSize } from '../loops.ts';

const graph = (edges: Record<string, readonly string[]>): ReadonlyMap<string, ReadonlySet<string>> =>
	new Map(Object.entries(edges).map(([node, targets]) => [node, new Set(targets)]));

describe('stronglyConnected', () => {
	it('groups the nodes that reach one another and leaves the rest alone, on a dense acyclic graph in linear time', () => {
		const nodes = Array.from({ length: 60 }, (_, at) => `n${at}`);
		const edges = graph(Object.fromEntries(nodes.map((node, at) => [node, nodes.slice(at + 1, at + 4)])));
		const started = performance.now();
		expect(stronglyConnected(nodes, edges).every((group) => group.length === 1)).toBe(true);
		expect(performance.now() - started).toBeLessThan(200);
		expect(stronglyConnected(['a', 'b', 'c'], graph({ a: ['b'], b: ['a'], c: ['c'] })).map((group) => [...group].sort())).toEqual(expect.arrayContaining([['a', 'b'], ['c']]));
	});
});

describe('simpleCycles', () => {
	it('lists each simple cycle once, a self-loop included', () => {
		const cycles = simpleCycles(['a', 'b', 'c'], graph({ a: ['b', 'a'], b: ['a', 'c'], c: ['a'] }), 100);
		expect(cycles?.map((cycle) => cycle.join('>')).sort()).toEqual(['a', 'a>b', 'a>b>c']);
	});

	it('gives up past the limit instead of walking a dense group', () => {
		const nodes = Array.from({ length: 12 }, (_, at) => `n${at}`);
		const edges = graph(Object.fromEntries(nodes.map((node) => [node, nodes])));
		expect(simpleCycles(nodes, edges, 500)).toBeUndefined();
	});
});

describe('subsetsOfSize', () => {
	it('lists the subsets of one size in order of position', () => {
		expect([...subsetsOfSize(['a', 'b', 'c'], 2)]).toEqual([['a', 'b'], ['a', 'c'], ['b', 'c']]);
	});
});
