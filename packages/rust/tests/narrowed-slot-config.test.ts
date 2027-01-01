import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

type Loose = Record<string, (...args: unknown[]) => object>;

const engines = await Promise.all(
	(['object', 'arena'] as const)
		.flatMap((nodeStorage) => (['compileTimeOnly', 'runtime'] as const).map((verifyStructure) => ({ nodeStorage, verifyStructure })))
		.map(async (options) => ({ ...options, engine: await sharedEngine(() => createEngine(rust, { ...options })) }))
);

const tokens = (node: object): string => String(node).replace(/\s+/g, '');

describe.each(engines)('a config for a type path ($nodeStorage storage, $verifyStructure)', ({ engine, verifyStructure }) => {
	const untyped = engine.build as unknown as Loose;
	const { QualifiedIdentifier: $type } = engine.kinds;

	it('builds the path a node of it does', () => {
		expect(tokens(engine.build.fieldDeclaration({ name: 'a', type: { $type, qualifier: 'x', name: 'Y' } }))).toBe('a:x::Y');
		expect(tokens(engine.build.fieldDeclaration({ name: 'a', type: { $type, qualifier: { $type, qualifier: 'x', name: 'y' }, name: 'Z' } }))).toBe('a:x::y::Z');
		expect(tokens(engine.build.dynamicType({ $type, qualifier: 'x', name: 'Y' }))).toBe('dynx::Y');
	});

	it('builds one item of a list of bounds, as several do', () => {
		const item = { $type, qualifier: 'x', name: 'Y' } as const;
		expect(tokens(engine.build.dynamicType(item, item))).toBe('dynx::Y+x::Y');
		expect(tokens(engine.build.abstractType(item))).toBe('implx::Y');
	});

	it.runIf(verifyStructure === 'runtime')('is refused where the types refuse it: a path that ends in super', () => {
		expect(() => untyped.fieldDeclaration!({ name: 'a', type: { $type, qualifier: 'x', name: 'super' } })).toThrow(/field_declaration\.type: holds scoped_type_identifier, which this qualified_identifier is not: its name holds super/);
	});
});
