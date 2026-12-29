import { expect, it } from 'vitest';
import { queryContext } from './support/query-context.ts';

it('asks a walk for one node, then four times as many at each call, up to the largest batch', () => {
	const { view, walks } = queryContext<Iterable<unknown>>({}, undefined, undefined, 11);
	expect([...view]).toEqual([]);
	expect(walks.map(({ limit }) => limit)).toEqual([1, 4, 16, 64, 256, 1024, 4096, 16_384, 65_536, 65_536, 65_536]);
});
