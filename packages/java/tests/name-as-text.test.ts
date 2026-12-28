import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import java from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(java, { nodeStorage, verifyStructure: 'runtime' })) })));

describe.each(engines)('a name given as text goes where its node goes ($nodeStorage storage)', ({ engine: { build } }) => {
	it('an annotation takes the name after its @', () => {
		expect(String(build.typeParameter({ name: 'T', attributes: ['Override'] }))).toBe(String(build.typeParameter({ name: 'T', attributes: [build.identifier('Override')] })));
		expect(String(build.typeParameter({ name: 'T', attributes: ['Override'] }))).toBe('@Override T');
	});

	it('a text with the @ in it is no name', () => {
		expect(() => build.typeParameter({ name: 'T', attributes: ['@Override'] })).toThrow('TypeParameter.attributes');
	});

	it('a string keeps a name as its own text', () => {
		expect(String(build.stringLiteralLine(['a']))).toBe('"a"');
	});
});
