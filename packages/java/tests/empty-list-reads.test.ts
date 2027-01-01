import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const STORAGES = ['arena', 'object'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(java, { nodeStorage })) })));

describe.each(engines)('an enum without constants, in $nodeStorage storage', ({ engine }) => {
	const bodies = (source: string) => engine.parse(source).$query().$descendants.ofType(engine.kinds.EnumBody);

	it('reads [] and is what a condition counts as none', () => {
		const file = bodies('enum E {}\nenum F { ; }\nenum G { A }\nenum H { A, B }\n');
		const counted = [0, 1, 2, 3].map((count) => [...file.where((c) => c.enumConstants.count().eq(count))].map((body) => body.enumConstants().length));
		expect([...file].map((body) => body.enumConstants().length)).toEqual([0, 0, 1, 2]);
		expect(counted).toEqual([[0, 0], [1], [2], []]);
	});

	it('is left empty by a setter given []', () => {
		const [body] = bodies('enum G { A }\n');
		if (body === undefined) throw new Error('no body');
		const cleared = body.$with.enumConstants([]);
		expect(cleared.enumConstants()).toEqual([]);
		expect(cleared.$render()).toBe('{}');
	});
});
