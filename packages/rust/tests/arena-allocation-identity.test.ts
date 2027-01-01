import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { cellFormatOf, chunkOf } from '@semmetree/common/engine';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import rust from '../src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const addon = createRequire(import.meta.url)('../native/index.cjs') as Record<string, any>;
let handle: object | undefined;
const createEngine = addon.createEngine;
addon.createEngine = (...args: unknown[]): object => (handle = createEngine(...args) as object);
const SOURCE = '// c\nfn a() { x; }\n';
const VIEW_METHODS = ['words', 'textRefs', 'chunks', 'liveWords'];

function reachable(root: unknown): { readonly views: string[]; readonly objects: Set<object> } {
	const objects = new Set<object>();
	const views: string[] = [];
	const walk = (value: unknown, path: string): void => {
		if (value === null || (typeof value !== 'object' && typeof value !== 'function') || objects.has(value)) return;
		objects.add(value);
		if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
			views.push(path);
			return;
		}
		for (const key of Reflect.ownKeys(value)) {
			const own = Reflect.getOwnPropertyDescriptor(value, key);
			if (own !== undefined && 'value' in own) walk(own.value, `${path}.${String(key)}`);
		}
		walk(Reflect.getPrototypeOf(value), `${path}.__proto__`);
	};
	walk(root, 'node');
	return { views, objects };
}

function taken(engine: any): Readonly<Record<string, unknown>> {
	const root = engine.parse(SOURCE);
	const child = root.statements()[0];
	const query = root.$query();
	const built = engine.build.functionItem({ name: engine.build.identifier('b'), parameters: engine.build.parameters(), body: engine.build.block() });
	return { root, child, leaf: child.name(), comment: child.$trivia.leading()[0], query, hits: query.$descendants, built, 'built child': built.body(), 'built leaf': built.name() };
}

describe.each(['arena', 'object'] as const)('what a node reaches, in %s storage', (nodeStorage) => {
	it('holds no view of native memory and no buffer under one', async () => {
		using engine = await rust.createEngine({ nodeStorage });
		for (const [name, value] of Object.entries(taken(engine))) expect(reachable(value).views, name).toEqual([]);
	});

	it('has no member that hands one out', async () => {
		using engine = await rust.createEngine({ nodeStorage });
		for (const [name, value] of Object.entries(taken(engine))) {
			for (const object of reachable(value).objects) for (const member of VIEW_METHODS) expect(member in object && typeof (object as any)[member] === 'function', `${name}: ${member}`).toBe(false);
		}
	});
});

describe('a view of a chunk made beside the one the addon answered', () => {
	it('is emptied with it when the engine is disposed', () => {
		const handle = createEngine();
		const { data } = addon.arenaWords(handle, 64, true);
		const beside = new Uint8Array(data.buffer, 0, 4);
		expect([data.length, beside.length]).toEqual([64, 4]);
		addon.dispose(handle);
		expect([data.length, beside.length]).toEqual([0, 0]);
	});
});

describe("an arena's own storage, which no buffer is over", () => {
	const format = cellFormatOf(addon)!;
	const chunkAt = (node: object): number => chunkOf(arenaRefOf(node)!.at!, format);
	const memory = (engine: any): { chunks: number; counts: number; live: number } => engine.diagnostics.arenaMemory();

	it('counts the live entries of the words chunks a builder opened, each chunk once and only under the identity it was handed out with', async () => {
		using engine = (await rust.createEngine({ nodeStorage: 'arena' })) as any;
		const b = engine.build;
		const built = b.functionItem({ name: b.identifier('f'), parameters: b.parameters(), body: b.block() });
		const arena = arenaRefOf(built)!.arena;
		const named = arena.builderChunks();
		const [chunk, allocation] = named;
		const live = (pairs: readonly number[]): number => addon.arenaMemory(handle, Float64Array.from(pairs)).live;
		const counted = live([...named]);
		expect(counted).toBeGreaterThan(0);
		expect([live([...named, ...named]), live([chunk!, allocation! + 1]), live([])]).toEqual([counted, 0, 0]);
		expect(() => live([chunk!])).toThrow('builder chunks come in pairs, not 1 numbers');
		engine.parse(SOURCE).statements();
		expect(live([...arena.builderChunks()])).toBe(counted);
	});

	it('keeps a second read in the chunk of a first, and what the first gave stays usable once its root is released', async () => {
		using engine = (await rust.createEngine({ nodeStorage: 'arena' })) as any;
		const first = engine.parse('fn one() { a; }\n');
		const second = engine.parse('// two\nfn two() { b; }\n');
		const [one, two] = [first.statements()[0], second.statements()[0]];
		expect(chunkAt(one)).toBe(chunkAt(two));
		const name = one.name();
		const text = String(name);
		const before = memory(engine);
		engine.release(first);
		await Promise.resolve();
		expect(text).toBe('one');
		expect(() => String(one)).toThrow();
		expect([String(second), String(two.name()), String(two.$trivia.leading()[0])]).toEqual(['// two\nfn two() { b; }\n', 'two', '// two\n']);
		expect(memory(engine).chunks).toBeLessThanOrEqual(before.chunks);
	});

	it('pools the comment of a read without opening a words chunk for builders', async () => {
		using engine = (await rust.createEngine({ nodeStorage: 'arena' })) as any;
		const root = engine.parse(SOURCE);
		const item = root.statements()[0];
		const [comment] = item.$trivia.leading();
		expect(String(comment)).toBe('// c\n');
		expect(Array.from(arenaRefOf(item)!.arena.builderChunks())).toEqual([]);
	});

	it('frees a 4 MiB input when the last node of its read is released, in a program that takes no turn, and a string it gave stays', async () => {
		using engine = (await rust.createEngine({ nodeStorage: 'arena' })) as any;
		const literal = 'a'.repeat(4 << 20);
		const source = `const S: &str = "${literal}";\nfn kept() {}\n`;
		const texts: string[] = [];
		const round = async (): Promise<void> => {
			const root = engine.parse(source);
			const before = memory(engine).chunks;
			texts.push(String(root.statements()[1].name()));
			engine.release(root);
			await Promise.resolve();
			expect(before - memory(engine).chunks).toBeGreaterThanOrEqual(4 << 20);
		};
		for (let n = 0; n < 4; n++) await round();
		const before = process.memoryUsage().rss;
		for (let n = 0; n < 40; n++) await round();
		expect((process.memoryUsage().rss - before) / 2 ** 20).toBeLessThan(60);
		expect(new Set(texts)).toEqual(new Set(['kept']));
	});
});
