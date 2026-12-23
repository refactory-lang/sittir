import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import go from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(go, { nodeStorage })) })));

describe.each(engines)('a list given as a config ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('keeps every item it holds', () => {
		const field = build.fieldDeclaration({ names: ['i'], type: 'int' });
		const list = build.fieldDeclarations(field);
		expect(String(list)).toContain('i int');
		expect(String(build.fieldDeclarationList({ fieldDeclarations: { $type: kinds.FieldDeclarations, items: [field] } }))).toBe('{ i int }');
	});
});
