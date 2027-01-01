import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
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

describe.each(engines)('a suffixed float ($nodeStorage storage)', ({ engine: { build } }) => {
	it('takes its content and its suffix, and no lone text', () => {
		expect(String(build.decimalFloatingPointLiteralSuffixed({ content: '5', suffix: 'f' }))).toBe('5f');
		// @ts-expect-error the suffix decides the type, so nothing fills it in
		expect(() => build.decimalFloatingPointLiteralSuffixed('5')).toThrow();
	});
});
