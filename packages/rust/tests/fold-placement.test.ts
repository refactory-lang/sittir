import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { withDraft } from '../../common/src/with-draft.ts';
import rust from '../src/index.ts';

type Loose = Record<string, (...args: unknown[]) => unknown>;

/* eslint-disable @typescript-eslint/no-explicit-any */
const parsedPlaces: readonly (readonly [title: string, put: (build: any, field: any, path: unknown) => unknown])[] = [
	['a builder', (build, _, path) => build.fieldDeclaration({ name: 'a', type: path })],
	['a `$with` setter', (_, field, path) => field.$with.type(path)],
	["a draft's slot", (_, field, path) => withDraft(field, (draft: any) => void (draft.type = path))]
];

describe.each(['arena', 'object'] as const)('a fold placed at a slot, %s storage', (nodeStorage) => {
	const place = (build: Loose): unknown => build.fieldDeclaration!({ name: 'a', type: build.qualifiedIdentifier!({ qualifier: 'x', name: 'super' }) });

	it("is refused under verifyStructure 'runtime' when its input doesn't fit the grammar kind the slot holds, naming the kind and the slot", async () => {
		using engine = await createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
		expect(() => place(engine.build as unknown as Loose)).toThrow(/qualified_identifier[\s\S]*type|type[\s\S]*qualified_identifier/);
	});

	it.each(parsedPlaces)("is checked under verifyStructure 'runtime' when it is a parsed node too, given to %s", async (_, put) => {
		using engine = await createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
		const nodes = [...(engine.parse('fn f() { x::super }\nstruct S { a: b::c }\n') as any).$query().$descendants];
		const field = nodes.find((node) => node.$type === engine.kinds.FieldDeclaration);
		const path = (text: string): unknown => nodes.find((node) => String(node) === text);
		expect(() => put(engine.build, field, path('x::super'))).toThrow('holds scoped_type_identifier, which this qualified_identifier is not: its name holds super');
		expect(String(put(engine.build, field, path('b::c')))).toBe('a: b::c');
	});

	it("is taken under verifyStructure 'runtime' where its input fits: a path ending in super at an expression, a nested type path at a type", async () => {
		using engine = await createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
		const build = engine.build as unknown as Loose;
		expect(() => build.callExpression!({ function: build.qualifiedIdentifier!({ qualifier: 'x', name: 'super' }), arguments: build.arguments!() })).not.toThrow();
		expect(() => build.fieldDeclaration!({ name: 'a', type: build.qualifiedIdentifier!({ qualifier: build.qualifiedIdentifier!({ qualifier: 'a', name: 'b' }), name: 'Y' }) })).not.toThrow();
	});

	it('is not checked under the default', async () => {
		using engine = await createEngine(rust, { nodeStorage });
		expect(() => place(engine.build as unknown as Loose)).not.toThrow();
	});
});

describe.each(['arena', 'object'] as const)('a fold placed as a list item, %s storage', (nodeStorage) => {
	const typePath = (build: Loose): unknown => build.qualifiedIdentifier!({ qualifier: build.genericType!({ type: 'Vec', typeArguments: 'T' }), name: 'y' });
	const usePath = (build: Loose): unknown => build.qualifiedIdentifier!({ qualifier: 'x', name: 'y' });

	it("is refused under verifyStructure 'runtime' when the item doesn't fit the grammar kind the list holds, naming the list and the kind", async () => {
		using engine = await createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
		const build = engine.build as unknown as Loose;
		expect(() => build.useList!(typePath(build))).toThrow(/use_clauses\.elements: holds scoped_identifier, which this qualified_identifier is not/);
	});

	it("is taken under verifyStructure 'runtime' where the item fits: a use path", async () => {
		using engine = await createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
		const build = engine.build as unknown as Loose;
		expect(() => build.useList!(usePath(build), build.identifier!('a'))).not.toThrow();
	});
});
