import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path: string; readonly [member: string]: unknown };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('an address-of expression in %s storage', (_, engine) => {
	const readOf = async (expression: string): Promise<Read> => {
		const runtime = await portableOn(engine);
		const parsed = engine.parse(`package p\nvar a = ${expression}\n`);
		return runtime.read([...parsed.$query().$descendants.ofType(engine.kinds.UnaryExpression)][0]!) as Read;
	};

	it('reads &x as expression.reference, and builds it back', async () => {
		const runtime = await portableOn(engine);
		const read = await readOf('&x');
		expect(read.$path).toBe('expression.reference');
		expect(runtime.rebuilt(read)).toBe('&x');
	});

	it('reads -x as expression.unary.negation, since only & is a reference', async () => {
		expect((await readOf('-x')).$path).toBe('expression.unary.negation');
	});
});
