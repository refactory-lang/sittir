import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import rust from '../src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const addon = createRequire(import.meta.url)('../native/index.cjs') as Record<string, any>;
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
		const handle = addon.createEngine();
		const { data } = addon.arenaWords(handle, 64, true);
		const beside = new Uint8Array(data.buffer, 0, 4);
		expect([data.length, beside.length]).toEqual([64, 4]);
		addon.dispose(handle);
		expect([data.length, beside.length]).toEqual([0, 0]);
	});
});
