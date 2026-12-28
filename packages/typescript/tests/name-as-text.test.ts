import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import typescript from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(typescript, { nodeStorage, verifyStructure: 'runtime' })) })));

describe.each(engines)('a name given as text goes where its node goes ($nodeStorage storage)', ({ engine: { build } }) => {
	const returning = (returnType: string) => build.functionDeclaration({ name: 'f', parameters: [], returnType, body: [] });

	it('a return type takes the name in a type annotation', () => {
		expect(String(returning('Foo'))).toBe('function f(): Foo {}');
	});

	it('a return type refuses a number, which is no name', () => {
		expect(() => returning('1')).toThrow('FunctionDeclaration.returnType: takes type_annotation');
	});

	it('a template string keeps a name as its own text', () => {
		expect(String(build.templateString(['a']))).toBe('`a`');
	});
});
