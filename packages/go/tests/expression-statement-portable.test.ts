import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('an expression statement in %s storage', (_, engine) => {
	it.each([
		['<-c', 'expression.unary.receive'],
		['a + b', 'expression.binary.arithmetic.add']
	])('%s reads as its expression, and builds back', async (statement, path) => {
		const runtime = await portableOn(engine);
		const parsed = engine.parse(`package p\nfunc f() {\n${statement}\n}\n`);
		const holder = [...parsed.$query().$descendants.ofType(engine.kinds.ExpressionStatement)][0]!;
		const read = runtime.read(holder) as { readonly $path: string };
		expect(read.$path).toBe(path);
		expect(runtime.rebuilt(read)).toBe(statement);
	});
});
