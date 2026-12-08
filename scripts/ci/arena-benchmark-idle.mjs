import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpus } from 'node:os';
import { setTimeout } from 'node:timers/promises';

export function idlePercent(before, after) {
	assert.equal(before.length, after.length, 'CPU count changed');
	let idle = 0;
	let total = 0;
	for (let index = 0; index < before.length; index++)
		for (const field of Object.keys(before[index].times)) {
			const elapsed = after[index].times[field] - before[index].times[field];
			assert(Number.isFinite(elapsed) && elapsed >= 0, 'CPU time went backwards');
			total += elapsed;
			if (field === 'idle') idle += elapsed;
		}
	assert(total > 0, 'CPU time did not advance');
	return Math.floor((idle / total) * 100);
}

const sampleIdle = async () => {
	const before = cpus();
	await setTimeout(1000);
	return idlePercent(before, cpus());
};

const liveWatchers = (directories) => {
	try {
		return execFileSync('infigraph', ['ps'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
			.split('\n')
			.filter((line) => line.trim().split(/\s+/)[1] === 'live' && directories.some((directory) => line.includes(directory)));
	} catch (error) {
		if (error.code !== 'ENOENT') throw error;
		return [];
	}
};

export async function waitForIdle(directories, boundMs, { minimum = 75, sample = sampleIdle, watchers = liveWatchers, pause = setTimeout, clock = Date.now } = {}) {
	assert(directories.length, 'measured directories required');
	assert(Number.isFinite(minimum) && minimum >= 0 && minimum <= 100, 'invalid idle threshold');
	assert(Number.isFinite(boundMs) && boundMs >= 0, 'invalid idle bound');
	const start = clock();
	for (;;) {
		const idle = await sample();
		const live = watchers(directories);
		const waitedMs = clock() - start;
		if (idle >= minimum && !live.length) return { reached: true, idle, waitedMs };
		if (waitedMs >= boundMs) return { reached: false, idle, waitedMs };
		console.error(`waiting for idle: ${idle}% idle, ${live.length} matching watchers`);
		await pause(5000);
	}
}
