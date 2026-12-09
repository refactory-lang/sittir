import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Built = { $render(): string };
type Build = (config: Record<string, unknown>) => Built;
type Read = Record<string, () => unknown>;

const tokens = (built: Built): string => built.$render().replace(/\s+/g, '');
const engines = {
	arena: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))("a slice expression's choice of arms, in %s storage", (_, engine) => {
	const read = () => {
		const parsed = engine.parse('package p\nvar x = a[1:2:3]\n');
		const [slice] = [...parsed.$query().$descendants.ofType(engine.kinds.SliceExpression)] as unknown as Read[];
		return { build: engine.build.sliceExpression as unknown as Build, operand: slice!.operand!(), start: slice!.start!(), end: slice!.end!(), capacity: slice!.capacity!() };
	};

	it("builds a slice with or without its capacity, and refuses a capacity without an end in 'runtime' mode", () => {
		const { build, operand, start, end, capacity } = read();
		expect(tokens(build({ operand }))).toBe('a[:]');
		expect(tokens(build({ operand, start, end }))).toBe('a[1:2]');
		expect(tokens(build({ operand, start, end, capacity }))).toBe('a[1:2:3]');
		expect(() => build({ operand, start, capacity })).toThrow(
			"slice_expression: fills 'start', 'capacity', which no arm of its choice admits; an arm holds 'start', 'end'; an arm holds 'start', 'end', 'capacity' and needs 'end', 'capacity'"
		);
	});
});

describe.each(Object.entries(engines))("a field's names, edited on a parsed field, in %s storage", (_, engine) => {
	it("refuses an absent name in 'runtime' mode, as a build does", () => {
		const parsed = engine.parse('package p\ntype S struct {\n\tf int\n}\n');
		const [field] = [...parsed.$query().$descendants.ofType(engine.kinds.FieldDeclaration)] as unknown as { $with: { names: (...items: unknown[]) => Built } }[];
		expect(() => field!.$with.names(null)).toThrow('field_declaration.names: absent item at index 0');
	});
});
