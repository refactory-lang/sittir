import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path: string; readonly [slot: string]: unknown };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

const module = { $path: 'literal.string' };

describe.each(Object.entries(engines))('a Go import, in %s storage', (_, engine) => {
	it.each([
		['"fmt"', { $path: 'declaration.import.namespace', module }, ['name', 'path']],
		['f "fmt"', { $path: 'declaration.import.namespace', module, name: 'f' }, ['path']],
		['_ "fmt"', { $path: 'declaration.import.namespace', module, name: '_' }, ['path']],
		['. "fmt"', { $path: 'clause.import.wildcard', module }, ['name', 'path']]
	])('import %s reads its form, and builds back', async (spec, expected, gone) => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`package p\n\nimport ${spec}\n`);
		const node = [...parsed.$query().$descendants.ofType(engine.kinds.ImportSpec)][0]!;
		const read = runtime.read(node) as Read;
		expect(read).toMatchObject(expected);
		for (const member of gone) expect(read).not.toHaveProperty(member);
		expect(String(engine.render(runtime.build(read as never) as never))).toBe(spec);
	});
});
