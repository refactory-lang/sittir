import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import python from '../src/index.ts';

describe.each(['arena', 'object'] as const)('a private name under a path that declares no private names, %s storage', (nodeStorage) => {
	it.each([
		['a getter', 'class C:\n    @property\n    def __x(self):\n        pass\n'],
		['a getter under a second decorator', 'class C:\n    @property\n    @deco\n    def __x(self):\n        pass\n']
	])('reads %s with its whole name, and builds it back with its decorators', async (_what, source) => {
		using engine = await createEngine(python, { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const carries: unknown[] = [];
		const file = runtime.read(engine.parse(source), (_node: unknown, carry: unknown) => carries.push(carry));
		expect(carries).toEqual([]);
		expect(file).toMatchObject({ statements: [{ members: [{ $path: 'declaration.member.accessor.getter', name: '__x' }] }] });
		expect(String(engine.render(runtime.build(file as never) as never))).toBe(source);
	});
});
