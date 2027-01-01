import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

type Built = { $render(): string };
type Build = (config: Record<string, unknown>) => Built;
type Read = Record<string, () => unknown>;

const tokens = (built: Built): string => built.$render().replace(/\s+/g, '');
const engines = {
	arena: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))("a slice expression's two forms, in %s storage", (_, engine) => {
	it('are told apart by their capacity, which needs a stop', () => {
		const [full] = [...engine.parse('package p\nvar x = a[1:2:3]\n').$query().$descendants.ofType(engine.kinds.SliceExpressionFull)] as unknown as Read[];
		const [object, start, stop, capacity] = [full!.object!(), full!.start!(), full!.stop!(), full!.capacity!()];
		const { sliceExpressionSimple, sliceExpressionFull } = engine.build as unknown as Record<string, Build>;
		expect(tokens(sliceExpressionSimple!({ object }))).toBe('a[:]');
		expect(tokens(sliceExpressionSimple!({ object, start, stop }))).toBe('a[1:2]');
		expect(tokens(sliceExpressionFull!({ object, start, stop, capacity }))).toBe('a[1:2:3]');
		expect(() => sliceExpressionFull!({ object, start, capacity }).$render()).toThrow();
		expect(engine.parse('package p\nvar x = a[1::3]\n').$errors.length).toBeGreaterThan(0);
	});
});

describe.each(Object.entries(engines))("a field's names, edited on a parsed field, in %s storage", (_, engine) => {
	it("refuses an absent name in 'runtime' mode, as a build does", () => {
		const parsed = engine.parse('package p\ntype S struct {\n\tf int\n}\n');
		const [field] = [...parsed.$query().$descendants.ofType(engine.kinds.FieldDeclarationNamed)] as unknown as { $with: { names: (...items: unknown[]) => Built } }[];
		expect(() => field!.$with.names(null)).toThrow('field_declaration_named.names: absent item at index 0');
	});
});
