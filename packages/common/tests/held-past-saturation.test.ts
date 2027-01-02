import { describe, expect, it } from 'vitest';
import { nativeEngineOf, type NativeModuleLike } from '../src/engine.ts';

function recording() {
	const calls: unknown[][] = [];
	const handle = {};
	const call =
		(name: string) =>
		(...[, ...args]: unknown[]) => {
			calls.push([name, ...args]);
		};
	const native = {
		createEngine: () => handle,
		parse: () => '',
		dispose: () => {},
		arenaBump: call('arenaBump'),
		arenaRender: call('arenaRender')
	} as unknown as NativeModuleLike;
	return { calls, engine: nativeEngineOf(native) };
}

describe('holds past a saturated count', () => {
	it('cross to native once per address, before the next engine call', () => {
		const { calls, engine } = recording();
		for (let held = 0; held < 500; held++) engine.holdSaturated!(64);
		engine.holdSaturated!(96);
		expect(calls).toEqual([]);
		engine.arenaRender!({}, 64, false, false, undefined, undefined, undefined, undefined);
		expect(calls).toEqual([
			['arenaBump', 64, 500],
			['arenaBump', 96, 1],
			['arenaRender', {}, 64, false, false, undefined, undefined, undefined, undefined]
		]);
	});

	it('are told once', () => {
		const { calls, engine } = recording();
		engine.holdSaturated!(64);
		engine.arenaRender!({}, 64, false, false, undefined, undefined, undefined, undefined);
		engine.arenaRender!({}, 64, false, false, undefined, undefined, undefined, undefined);
		expect(calls.filter(([name]) => name === 'arenaBump')).toEqual([['arenaBump', 64, 1]]);
	});

	it('are told before a render reads them', () => {
		const { calls, engine } = recording();
		engine.holdSaturated!(64);
		engine.arenaRender!({}, 64, false, false, undefined, undefined, undefined, undefined);
		expect(calls.map(([name]) => name)).toEqual(['arenaBump', 'arenaRender']);
	});

	it('go with a disposed engine', () => {
		const { calls, engine } = recording();
		engine.holdSaturated!(64);
		engine.dispose();
		expect(calls).toEqual([]);
	});
});
