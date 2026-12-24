import { describe, expect, it } from 'vitest';
import { InternedUnions } from '../interned-unions.ts';

describe('InternedUnions', () => {
	it('names each distinct union once, by its printed text, and lists the names in the order they were first asked for', () => {
		const unions = new InternedUnions<readonly string[]>('_U', (union) => union.join(' | '));
		expect([['a', 'b'], ['c', 'd'], ['a', 'b']].map((union) => unions.nameOf(union))).toEqual(['_U0', '_U1', '_U0']);
		expect(unions.aliases()).toEqual([
			['_U0', ['a', 'b']],
			['_U1', ['c', 'd']]
		]);
	});
});
