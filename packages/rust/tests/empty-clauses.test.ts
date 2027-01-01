import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(rust, { nodeStorage })) })));

describe.each(engines)('an empty array for a clause without brackets ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;
	const signature = { name: 'f', parameters: build.parameters() } as const;

	it('leaves the clause out, since only its word would be left', () => {
		const bare = String(build.functionSignatureItem(signature));
		expect(bare).toBe('fn f();');
		expect(String(build.functionSignatureItem({ ...signature, whereClause: [] }))).toBe(bare);
	});

	it('is refused by the types where the clause is no list', () => {
		// @ts-expect-error an ABI is one string
		void (() => build.functionSignatureItem({ ...signature, extern: [] }));
	});

	it('is an empty pair of brackets where the list has them', () => {
		expect(String(build.enumVariant({ name: 'A', body: [] }))).toBe('A {}');
	});
});
