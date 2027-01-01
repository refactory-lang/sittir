import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path: string; readonly [slot: string]: unknown };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};
const struct = (field: string): string => `package p\n\ntype T struct {\n\t${field}\n}\n`;

describe.each(Object.entries(engines))('an embedded field, in %s storage', (_, engine) => {
	const fieldOf = (source: string) => [...engine.parse(source).$query().$descendants.ofType(language.kinds.portable.declaration.member.field)][0]!;

	it.each([
		['Base', { $path: 'declaration.member.field.embedded', type: 'Base' }],
		['*pkg.Other `json:"x"`', { $path: 'declaration.member.field.embedded', type: { $path: 'type.expression.reference' }, tag: { $path: 'literal.string.raw' } }],
		['List[int]', { $path: 'declaration.member.field.embedded', type: { $path: 'type.expression.instantiation', type: 'List' } }],
		['n int', { $path: 'declaration.member.field.private', names: ['n'], type: 'int' }],
		['N, M int', { $path: 'declaration.member.field.public', names: ['N', 'M'], type: 'int' }]
	])('%s reads as its own kind of field, and builds back', async (text, expected) => {
		const runtime = await portableOn(engine);
		const read = runtime.read(fieldOf(struct(text)) as never) as unknown as Read;
		expect(read).toMatchObject(expected);
		if (read.$path.endsWith('.embedded')) expect(read).not.toHaveProperty('names');
		expect(String(engine.render(runtime.build(read as never) as never))).toBe(text);
	});

	it.each(['chan int', '[]int', 'map[string]int', 'func()', 'struct{}', 'interface{}', '(E)', '*(E)', '**E'])('%s is no embedded field, as in gofmt', (type) => {
		expect((engine.parse(struct(type)) as { readonly $errors: readonly unknown[] }).$errors).not.toHaveLength(0);
	});
});
