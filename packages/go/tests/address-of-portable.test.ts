import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path: string; readonly [member: string]: unknown };

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('an address-of expression in %s storage', (_, engine) => {
	const readOf = async (expression: string): Promise<Read> => {
		const runtime = await portableRuntime(engine);
		const parsed = engine.parse(`package p\nvar a = ${expression}\n`);
		return runtime.read([...parsed.$query().$descendants.ofType(engine.kinds.UnaryExpression)][0]!) as Read;
	};

	it('reads &x as expression.reference and builds it back', async () => {
		const runtime = await portableRuntime(engine);
		const read = await readOf('&x');
		expect(read.$path).toBe('expression.reference');
		expect(withoutSpace(String(engine.render(runtime.build(read as never) as never)))).toBe('&x');
	});

	it('refuses an expression.unary built with &, which reads as expression.reference', async () => {
		const runtime = await portableRuntime(engine);
		const unary = await readOf('-x');
		expect(unary.$path).toBe('expression.unary.negation');
		const { $path: _, ...members } = unary;
		expect(() => runtime.build({ ...members, $path: 'expression.unary', operator: '&' } as never)).toThrow(/does not read as expression\.unary/);
	});
});
