import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';

type Loose = Record<string, (...args: unknown[]) => object>;

const engines = await Promise.all(
	(['object', 'arena'] as const)
		.flatMap((nodeStorage) => (['compileTimeOnly', 'runtime'] as const).map((verifyStructure) => ({ nodeStorage, verifyStructure })))
		.map(async (options) => ({ ...options, engine: await sharedEngine(() => createEngine(go, { ...options })) }))
);

const tokens = (node: object): string => String(node).replace(/\s+/g, '');

describe.each(engines)('a config for an embedded pointer ($nodeStorage storage, $verifyStructure)', ({ engine, verifyStructure }) => {
	const untyped = engine.build.fieldDeclaration as unknown as Loose;
	const { PointerType: $type, QualifiedType, SliceType } = engine.kinds;

	it('builds the pointer a node of it does', () => {
		expect(tokens(engine.build.fieldDeclaration.embedded({ type: { $type, type: 'T' } }))).toBe('*T');
		expect(tokens(engine.build.fieldDeclaration.embedded({ type: { $type, type: { $type: QualifiedType, qualifier: 'p', name: 'T' } } }))).toBe('*p.T');
	});

	it.runIf(verifyStructure === 'runtime')('is refused where the types refuse it: a pointer to a slice', () => {
		expect(() => untyped.embedded!({ type: { $type, type: { $type: SliceType, element: 'T' } } })).toThrow(/field_declaration_embedded\.type: holds a pointer_type whose type is .* which this pointer_type is not: its type holds slice_type/);
	});
});
