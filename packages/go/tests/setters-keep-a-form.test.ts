import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';

const engines = await Promise.all(
	(['object', 'arena'] as const)
		.flatMap((nodeStorage) => (['compileTimeOnly', 'runtime'] as const).map((verifyStructure) => ({ nodeStorage, verifyStructure })))
		.map(async (options) => ({ ...options, engine: await sharedEngine(() => createEngine(go, { ...options })) }))
);

type AnySetters = { readonly $with: Readonly<Record<string, ((...values: readonly unknown[]) => unknown) | undefined>> };
const anySetters = (field: object): AnySetters['$with'] => (field as AnySetters).$with;

describe.each(engines)('a setter on a go field, which is named or embedded ($nodeStorage storage, $verifyStructure)', ({ engine }) => {
	const g = engine;
	const parsed = () => {
		const { $descendants } = g.parse('package p\ntype S struct {\n\ta int\n\tT\n}\n').$query();
		return { named: [...$descendants.ofType(g.kinds.FieldDeclarationNamed)][0]!, embedded: [...$descendants.ofType(g.kinds.FieldDeclarationEmbedded)][0]! };
	};
	const built = () => ({ named: g.build.fieldDeclaration({ names: ['a'], type: g.kinds.IntKeyword }), embedded: g.build.fieldDeclaration.embedded({ type: 'T' }) });

	describe.each([
		['read', parsed],
		['built', built]
	] as const)('%s', (_label, fields) => {
		it('keeps the form of the field it is called on', () => {
			const { named, embedded } = fields();
			const type = g.build.identifier('U');
			expect(String(anySetters(named).type!(type))).toBe('a U');
			expect(String(anySetters(named).names!(g.build.identifier('b')))).toBe('b int');
			expect(String(anySetters(embedded).type!(type))).toBe('U');
		});

		it('refuses to leave a named field with no name, and gives an embedded one none to set', () => {
			const { named, embedded } = fields();
			expect(() => String(anySetters(named).names!())).toThrow(/name.*(?:at least one element|holds no item)|holds no item.*name/);
			expect(anySetters(embedded).names).toBeUndefined();
		});
	});
});
