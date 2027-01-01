import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import rust from '@semmetree/rust';
import csharp from '@semmetree/csharp';
import language from '../src/index.ts';

type Read = { readonly $path: string; readonly [slot: string]: unknown };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};
const P = language.kinds.portable;
const SOURCE = 'class A { int f() { return switch (x) { default -> { yield 1; } }; } void g() { l: for (;;) { break l; } } }\n';

describe.each(Object.entries(engines))("Java's `yield`, in %s storage", (_, engine) => {
	const at = (path: unknown) => [...engine.parse(SOURCE).$query().$descendants.ofType(path as never)];

	it('is a break that gives its value, and a path of its own', async () => {
		const runtime = await portableOn(engine);
		const [node] = at(P.statement.break.yield);
		const read = runtime.read(node as never) as unknown as Read;
		expect(read).toMatchObject({ $path: 'statement.break.yield', expression: { $path: 'literal.number.integer', $value: 1 } });
		expect(read).not.toHaveProperty('label');
		expect(language.is.portable.statement.break(node as never)).toBe(true);
		expect(String(engine.render(runtime.build(read as never) as never))).toBe('yield 1;');
		expect(at(P.statement.break)).toHaveLength(2);
	});

	it('leaves a labeled break without a value', async () => {
		const runtime = await portableOn(engine);
		const read = at(P.statement.break).map((node) => runtime.read(node as never) as unknown as Read).find(({ $path }) => $path === 'statement.break');
		expect(read).toMatchObject({ $path: 'statement.break', label: 'l' });
		expect(read).not.toHaveProperty('expression');
	});

	it('is the only break that builds with a value', async () => {
		const runtime = await portableOn(engine);
		expect(() => runtime.build({ $path: 'statement.break', label: 'l', expression: 1 } as never)).toThrow('statement.break has no slot expression');
	});

	it('is no path of Rust or C#', () => {
		expect(rust.kinds.portable.statement.break).not.toHaveProperty('yield');
		expect(csharp.kinds.portable.statement.break).not.toHaveProperty('yield');
	});
});
