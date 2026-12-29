import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import rust from '../src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const addon = createRequire(import.meta.url)('../native/index.cjs') as Record<string, any>;
const entered: string[] = [];
let handle: object | undefined;
for (const [name, call] of Object.entries(addon)) {
	if (typeof call !== 'function') continue;
	addon[name] = function (this: unknown, ...args: unknown[]) {
		entered.push(name);
		const answer = call.apply(this, args);
		if (name === 'createEngine') handle = answer;
		return answer;
	};
}

const SOURCES = ['fn a() {}\n', 'fn b() { x; }\n', '// c\nfn c() {}\n'] as const;
const STORAGES = ['object', 'arena'] as const;

describe("the engine's boundary", () => {
	it('is entered once for every root released in a turn', async () => {
		using engine = await rust.createEngine({ nodeStorage: 'arena' });
		const roots = SOURCES.map((source) => engine.parse(source));
		for (const root of roots) (root as any).statements();
		entered.length = 0;
		for (const root of roots) engine.release(root);
		expect(entered).toEqual([]);
		await Promise.resolve();
		expect(entered).toEqual(['arenaRelease']);
	});

	it.each(STORAGES)("is entered once by a print through another engine than the node's, in %s storage", async (nodeStorage) => {
		using engine = await rust.createEngine({ nodeStorage });
		using other = await rust.createEngine({ nodeStorage });
		const root = engine.parse(SOURCES[1]);
		entered.length = 0;
		expect(String(other.render(root))).toBe(SOURCES[1]);
		expect(entered).toEqual([nodeStorage === 'arena' ? 'arenaRender' : 'render']);
		expect(String(engine.render(engine.parse(SOURCES[0])))).toBe(SOURCES[0]);
		expect(String(other.render(other.parse(SOURCES[0])))).toBe(SOURCES[0]);
	});

	it.each(STORAGES)('is free again after a call it refused, in %s storage', async (nodeStorage) => {
		using engine = await rust.createEngine({ nodeStorage });
		expect(() => addon.arenaRelease(handle, Float64Array.of(1))).toThrow('a release batch holds pairs, not 1 numbers');
		expect(() => addon.arenaRelease(handle, Float64Array.of(8, 9))).toThrow('held entry tag 9');
		expect(String(engine.render(engine.parse(SOURCES[2])))).toBe(SOURCES[2]);
	});

	it.each(STORAGES)('refuses every call by name once the engine is disposed, also after a refused one, in %s storage', async (nodeStorage) => {
		const engine = await rust.createEngine({ nodeStorage });
		const mine = handle;
		engine.parse(SOURCES[0]);
		expect(() => addon.arenaRelease(mine, Float64Array.of(1))).toThrow('pairs');
		entered.length = 0;
		engine[Symbol.dispose]();
		expect(entered).toEqual(['dispose']);
		expect(() => addon.parse(mine, SOURCES[0])).toThrow('the engine is disposed, so parse is refused');
		expect(() => addon.arenaRelease(mine, new Float64Array(0))).toThrow('the engine is disposed, so arenaRelease is refused');
		expect(() => addon.arenaMemory(mine, new Float64Array(0))).toThrow('the engine is disposed, so arenaMemory is refused');
		expect(() => engine[Symbol.dispose]()).not.toThrow();
	});
});
