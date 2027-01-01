import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(typescript, { nodeStorage })) })));

describe.each(engines)('an empty array for a list in a wrapper ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;

	it('is the wrapper with nothing in it, in a builder and in a setter', () => {
		const bare = build.newExpression({ callee: 'A' });
		expect(String(bare)).toBe('new A');
		expect(String(build.newExpression({ callee: 'A', arguments: [] }))).toBe('new A()');
		expect(String(bare.$with.arguments([]))).toBe('new A()');
		expect(String(bare.$with.arguments([]).$with.arguments())).toBe('new A');
	});

	it('takes the parameters of a function without any', () => {
		const none = build.functionType({ parameters: [], returnType: 'T' });
		expect(String(none.$with.parameters(none.parameters()))).toBe('() => T');
		const one = build.functionType({ parameters: [build.requiredParameter({ name: 'x' })], returnType: 'T' });
		expect(String(one.$with.parameters([]))).toBe('() => T');
	});
});
