import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))("the type arguments of a call's name, in %s storage", (_, engine) => {
	it.each(['f<>(1);', 'f<,>(1);', 'f<int,>(1);'])('refuses %s, as C# does', (source) => {
		expect(engine.parse(source).$errors).not.toHaveLength(0);
	});

	it.each(['f(1);', 'f<int>(1);', 'f<int, G<B>>(1);', 'c.f<int>(1);', 'x = typeof(G<>);', 'x = typeof(H<,>);', 'x = nameof(G<>);', 'x = nameof(G<>.N);'])('takes %s', (source) => {
		expect(engine.parse(source).$errors).toHaveLength(0);
	});

	it('reads the type arguments a call names, and writes them back', async () => {
		const runtime = await portableOn(engine);
		const file = runtime.read(engine.parse('f<int, string>(1);') as never) as unknown as { readonly statements: readonly Readonly<Record<string, unknown>>[] };
		expect(JSON.stringify(file.statements[0])).toContain('"typeArguments":[');
		expect(runtime.rebuilt(file as never).trim()).toBe('f<int, string>(1);');
	});
});
