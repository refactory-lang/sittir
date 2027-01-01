import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';
import { readPortableTable } from '../../codegen/src/grammars.ts';

const table = readPortableTable('go')!;

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe("a struct type, whose fields sit in an optional member of its required field list", () => {
	it("doesn't require its fields: their slot sits in the field list's optional member, so the read leaves it out of `struct{}`", () => {
		const [arm] = table.paths['type.expression.collection.object']!.arms;
		expect(arm!.slots.map((slot) => slot.name)).toContain('members');
		expect(arm!.when.flatMap((test) => ('absent' in test ? test.required : []))).not.toContain('members');
	});

	describe.each(Object.entries(engines))('in %s storage', (_, engine) => {
		it.each(['struct{}', 'struct{ X int }', 'struct{\n\tX int\n\tY string\n}'])('%j reads as type.expression.collection.object, and builds back', async (text) => {
			const runtime = await portableOn(engine);
			const parsed = engine.parse(`package p\nvar v ${text}\n`);
			const holder = [...parsed.$query().$descendants.ofType(engine.kinds.StructType)][0]!;
			const read = runtime.read(holder) as { readonly $path: string };
			expect(read.$path).toBe('type.expression.collection.object');
			expect(withoutSpace(runtime.rebuilt(read))).toBe(withoutSpace(text));
		});
	});
});
