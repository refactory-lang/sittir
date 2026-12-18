import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';
import { build as table } from '../src/portable/table.ts';

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe("a struct type, whose fields sit in an optional member of its required field list", () => {
	it("doesn't require its fields: their slot sits in the field list's optional member, so the read leaves it out of `struct{}`", () => {
		const [arm] = table.paths['type.expression.collection.object']!.arms;
		expect(arm!.slots.map((slot) => slot.name)).toContain('fieldDeclarationList');
		expect(arm!.when.flatMap((test) => ('absent' in test ? test.required : []))).not.toContain('fieldDeclarationList');
	});

	describe.each(Object.entries(engines))('in %s storage', (_, engine) => {
		it.each(['struct{}', 'struct{ X int }', 'struct{ X int; Y string }'])('%s reads as type.expression.collection.object and builds back', async (text) => {
			const runtime = await portableRuntime(engine);
			const parsed = engine.parse(`package p\nvar v ${text}\n`);
			const holder = [...parsed.$query().$descendants.ofType(engine.kinds.StructType)][0]!;
			const read = runtime.read(holder) as { readonly $path: string };
			expect(read.$path).toBe('type.expression.collection.object');
			const built = runtime.build(read as never) as { readonly $type: number };
			expect(built.$type).toBe(engine.kinds.StructType);
			const rendered = String(engine.render(built as never));
			expect(withoutSpace(rendered)).toBe(withoutSpace(text));
			const reparsed = [...engine.parse(`package p\nvar v ${rendered}\n`).$query().$descendants.ofType(engine.kinds.StructType)][0]!;
			expect(Object.keys(runtime.read(reparsed) as object).sort()).toEqual(Object.keys(read).sort());
		});
	});
});
