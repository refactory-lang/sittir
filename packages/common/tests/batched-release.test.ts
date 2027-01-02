import { describe, expect, it } from 'vitest';
import { nativeEngineOf, type NativeModuleLike } from '../src/engine.ts';

function recording(refusal?: Error) {
	const calls: unknown[][] = [];
	const queued: number[] = [];
	const handle = {};
	const call =
		(name: string) =>
		(...[, ...args]: unknown[]) => {
			calls.push([name, ...args]);
		};
	const native = {
		createEngine: () => handle,
		parse: () => '',
		dispose: () => void calls.push(['dispose']),
		arenaBump: call('arenaBump'),
		arenaRelease: (_: object, batch: Float64Array) => {
			calls.push(['arenaRelease', [...batch]]);
			queued.push(batch.buffer.byteLength);
			if (refusal !== undefined) throw refusal;
			return null;
		},
		arenaRender: call('arenaRender'),
		arenaMemory: call('arenaMemory')
	} as unknown as NativeModuleLike;
	return { calls, queued, engine: nativeEngineOf(native) };
}

describe('a batched release', () => {
	it('crosses to native in one call for every release before the next engine call', () => {
		const { calls, engine } = recording();
		engine.arenaRelease!(64, 0);
		engine.arenaRelease!(96, 257);
		expect(calls).toEqual([]);
		const none = new Float64Array(0);
		engine.arenaMemory!(none);
		expect(calls).toEqual([['arenaRelease', [64, 0, 96, 257]], ['arenaMemory', none]]);
	});

	it('crosses after the holds told before it, and once', () => {
		const { calls, engine } = recording();
		engine.holdSaturated!(64);
		engine.arenaRelease!(64, 0);
		engine.arenaRender!({}, 8, false, false, undefined, undefined, undefined, undefined);
		engine.arenaRender!({}, 8, false, false, undefined, undefined, undefined, undefined);
		expect(calls.map(([name]) => name)).toEqual(['arenaBump', 'arenaRelease', 'arenaRender', 'arenaRender']);
	});

	it('leaves holds alone when the arena asks for the releases and none waits, and sends them before one that does', () => {
		const { calls, engine } = recording();
		engine.holdSaturated!(64);
		engine.crossReleases!();
		expect(calls).toEqual([]);
		engine.arenaRelease!(96, 0);
		engine.crossReleases!();
		expect(calls).toEqual([
			['arenaBump', 64, 1],
			['arenaRelease', [96, 0]]
		]);
	});

	it('crosses at the end of the microtask when no engine call comes first', async () => {
		const { calls, engine } = recording();
		engine.arenaRelease!(64, 0);
		await Promise.resolve();
		expect(calls).toEqual([['arenaRelease', [64, 0]]]);
	});

	it('keeps the room a turn full of releases took no longer than that turn', async () => {
		const { calls, queued, engine } = recording();
		engine.arenaRelease!(64, 0);
		await Promise.resolve();
		for (let n = 1; n <= 50_000; n++) engine.arenaRelease!(n * 8, 0);
		await Promise.resolve();
		engine.arenaRelease!(64, 0);
		await Promise.resolve();
		expect(calls.map(([, batch]) => (batch as number[]).length)).toEqual([2, 100_000, 2]);
		expect(queued[1]).toBeGreaterThanOrEqual(100_000 * 8);
		expect(queued[2]).toBe(queued[0]);
	});

	it('surfaces a refusal on the engine call that crosses with it, not on the release', () => {
		const refusal = new Error('released count');
		const { engine } = recording(refusal);
		engine.arenaRelease!(64, 0);
		expect(() => engine.arenaRender!({}, 8, false, false, undefined, undefined, undefined, undefined)).toThrow(refusal);
		expect(() => engine.arenaRender!({}, 8, false, false, undefined, undefined, undefined, undefined)).not.toThrow();
	});

	it('surfaces a refusal from the end of the microtask on the next engine call', async () => {
		const refusal = new Error('released count');
		const { engine } = recording(refusal);
		engine.arenaRelease!(64, 0);
		await Promise.resolve();
		expect(() => engine.arenaRender!({}, 8, false, false, undefined, undefined, undefined, undefined)).toThrow(refusal);
		expect(() => engine.arenaRender!({}, 8, false, false, undefined, undefined, undefined, undefined)).not.toThrow();
	});

	it('crosses what waits when the engine is disposed, then disposes it', async () => {
		const { calls, engine } = recording();
		engine.arenaRelease!(64, 0);
		engine.dispose();
		await Promise.resolve();
		expect(calls).toEqual([['arenaRelease', [64, 0]], ['dispose']]);
	});

	it('surfaces a refusal met crossing on dispose from that dispose, the engine disposed', () => {
		const refusal = new Error('released count');
		const { calls, engine } = recording(refusal);
		engine.arenaRelease!(64, 0);
		expect(() => engine.dispose()).toThrow(refusal);
		expect(calls.at(-1)).toEqual(['dispose']);
	});

	it('surfaces a refusal from the end of the microtask on dispose when no engine call comes first', async () => {
		const refusal = new Error('released count');
		const { calls, engine } = recording(refusal);
		engine.arenaRelease!(64, 0);
		await Promise.resolve();
		expect(() => engine.dispose()).toThrow(refusal);
		expect(calls.at(-1)).toEqual(['dispose']);
	});
});
