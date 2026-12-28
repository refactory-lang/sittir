import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';

const STORAGES = ['arena', 'object'] as const;
const engines = await Promise.all(
	STORAGES.map(async (nodeStorage) => ({
		nodeStorage,
		loose: await sharedEngine(() => createEngine(rust, { nodeStorage })),
		strict: await sharedEngine(() => createEngine(rust, { nodeStorage, api: 'strict' }))
	}))
);

describe.each(engines)('an empty list in $nodeStorage storage', ({ loose }) => {
	it('reads as [] where the source leaves its brackets out', () => {
		const [struct, fn] = loose.parse('struct S;\nfn f() {}\n').statements();
		if (struct === undefined || fn === undefined || !loose.is.functionItem(fn)) throw new Error('not the two items');
		expect(fn.typeParameters()).toEqual([]);
		expect((struct as unknown as { typeParameters(): unknown }).typeParameters()).toEqual([]);
	});

	it('leaves the brackets out of what is built', () => {
		const built = loose.build.functionItem({ name: 'f', typeParameters: [], parameters: [], body: loose.build.block() });
		expect(built.typeParameters()).toEqual([]);
		expect(built.$render()).toBe('fn f() {}');
	});
});
