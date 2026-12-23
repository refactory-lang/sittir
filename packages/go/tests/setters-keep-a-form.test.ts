import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import go from '../src/index.ts';

const engines = await Promise.all(
	(['object', 'arena'] as const)
		.flatMap((nodeStorage) => (['compileTimeOnly', 'runtime'] as const).map((verifyStructure) => ({ nodeStorage, verifyStructure })))
		.map(async (options) => ({ ...options, engine: await sharedEngine(() => createEngine(go, { ...options })) }))
);

type AnySetters = { readonly $with: Readonly<Record<'names' | 'type', (...values: readonly unknown[]) => unknown>> };
const anySetters = (field: object): AnySetters['$with'] => (field as AnySetters).$with;

describe.each(engines)('a setter on a go field, which is named or embedded ($nodeStorage storage, $verifyStructure)', ({ engine }) => {
	const g = engine;
	const parsed = () => {
		const [named, embedded] = [...g.parse('package p\ntype S struct {\n\ta int\n\tT\n}\n').$query().$descendants.ofType(g.kinds.FieldDeclaration)];
		return { named: named!, embedded: embedded! };
	};
	const built = () => ({ named: g.build.fieldDeclaration({ names: ['a'], type: 'int' }), embedded: g.build.fieldDeclaration({ fieldDeclarationArm: 'T' }) });

	describe.each([
		['read', parsed],
		['built', built]
	] as const)('%s', (_label, fields) => {
		it('leaves the embedded type alone when the names are set to none', () => {
			const { embedded } = fields();
			expect(String(anySetters(embedded).names())).toBe('T');
		});

		it('still turns a field from one form to the other when the value fills it', () => {
			const { named } = fields();
			expect(String(named.$with.fieldDeclarationArm(g.build.identifier('U')))).toBe('U');
		});

		it('refuses to leave a named field with no name', () => {
			const { named } = fields();
			expect(() => anySetters(named).names()).toThrow(/field_declaration: fills 'type', which no arm of its choice admits/);
		});

		it('refuses to give an embedded field a type of its own', () => {
			const { embedded } = fields();
			expect(() => anySetters(embedded).type(g.build.identifier('X'))).toThrow(/field_declaration: fills 'type', which no arm of its choice admits/);
		});
	});
});
