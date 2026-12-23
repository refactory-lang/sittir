import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import typescript from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(typescript, { nodeStorage })) })));

describe.each(engines)('a config given alone to a list builder ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('is an item when its tag names another kind', () => {
		expect(String(build.arguments({ $type: kinds.Array, elements: ['a', 'b'] }))).toBe('([a, b])');
		expect(String(build.switchDefault({ $type: kinds.StatementBlock, statements: [] }))).toBe(String(build.switchDefault(build.statementBlock())));
	});

	it("is the list when it has no tag, or the list's own", () => {
		expect(String(build.arguments({ elements: ['a', 'b'] }))).toBe('(a, b)');
		expect(String(build.array({ $type: kinds.Array, elements: ['a', 'b'] }))).toBe('[a, b]');
	});
});
