import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn, sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('an expression statement in %s storage', (_, engine) => {
	it.each([
		['<-c', 'expression.unary', 'go builds no expression.unary'],
		['a + b', 'expression.binary', 'go builds no expression.binary.arithmetic.add']
	])('%s reads as its expression, which no builder builds yet', async (statement, path, refusal) => {
		const runtime = await portableOn(engine);
		const parsed = engine.parse(`package p\nfunc f() {\n${statement}\n}\n`);
		const holder = [...parsed.$query().$descendants.ofType(engine.kinds.ExpressionStatement)][0]!;
		const read = runtime.read(holder) as { readonly $path: string };
		expect(read.$path.startsWith(path)).toBe(true);
		expect(runtime.rebuilt(read)).toBe(refusal);
	});
});
