import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

type Loose = Record<string, (...args: unknown[]) => unknown>;

describe.each(['arena', 'object'] as const)('a fold placed at a slot, %s storage', (nodeStorage) => {
	const place = (build: Loose): unknown => build.fieldDeclaration!({ name: 'a', type: build.qualifiedIdentifier!({ qualifier: 'x', name: 'super' }) });

	it("is refused under verifyStructure 'runtime' when its input doesn't fit the grammar kind the slot holds, naming the kind and the slot", async () => {
		using engine = await createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
		expect(() => place(engine.build as unknown as Loose)).toThrow(/qualified_identifier[\s\S]*type|type[\s\S]*qualified_identifier/);
	});

	it('is not checked under the default', async () => {
		using engine = await createEngine(rust, { nodeStorage });
		expect(() => place(engine.build as unknown as Loose)).not.toThrow();
	});
});
