import assert from 'node:assert/strict';
import test from 'node:test';
import { idlePercent, waitForIdle } from './arena-benchmark-idle.mjs';

test('idle sampling averages cumulative CPU time across cores', () => {
	const before = [
		{ times: { user: 20, nice: 0, sys: 10, idle: 70, irq: 0 } },
		{ times: { user: 20, nice: 0, sys: 10, idle: 70, irq: 0 } }
	];
	const after = [
		{ times: { user: 40, nice: 0, sys: 15, idle: 145, irq: 0 } },
		{ times: { user: 20, nice: 0, sys: 10, idle: 170, irq: 0 } }
	];
	assert.equal(idlePercent(before, after), 87);
	assert.throws(() => idlePercent(before, before), /CPU time/);
	assert.throws(() => idlePercent(after, before), /CPU time/);
	assert.throws(() => idlePercent(before, after.slice(1)), /CPU count/);
});

const clocked = (idle, watched = () => []) => {
	let now = 0;
	const samples = [...idle];
	return {
		sample: async () => ((now += 1000), samples.length > 1 ? samples.shift() : samples[0]),
		watchers: watched,
		pause: async (ms) => void (now += ms),
		clock: () => now
	};
};

test('the idle gate returns once the machine is idle with no watcher on a measured tree', async () => {
	const seen = [];
	const watched = (directories) => (seen.push(directories), seen.length < 3 ? ['live /t/feature'] : []);
	assert.deepEqual(await waitForIdle(['/t/master', '/t/feature'], 60000, clocked([50, 90, 90], watched)), { reached: true, idle: 90, waitedMs: 13000 });
	assert.deepEqual(seen[0], ['/t/master', '/t/feature']);
});

test('the idle gate stops at its bound and says the machine never idled', async () => {
	assert.deepEqual(await waitForIdle(['/t/master'], 60000, clocked([40])), { reached: false, idle: 40, waitedMs: 61000 });
});
