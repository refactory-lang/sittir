import { describe, expect, it } from 'vitest';
import { parsePerf, pinnedCpus, runCapped, workerCommand } from '../src/profile/paired-launch.ts';

const linux = (isolated: string) => ({ platform: 'linux' as const, isolated: () => isolated, perf: () => null, memory: 2 ** 34 });
const mac = { platform: 'darwin' as const, isolated: () => '', perf: () => null, memory: 2 ** 34 };
const MiB = 2 ** 20;
const node = (script: string) => ({ command: process.execPath, args: ['-e', script] });

describe('a worker under the resident-set cap', () => {
	it('is killed once its resident set passes the cap, with the size it reached', async () => {
		const run = await runCapped(node('const held = []; for (let i = 0; i < 128; i++) held.push(Buffer.alloc(16 * 2 ** 20, 1));'), { cwd: process.cwd(), env: process.env }, 256 * MiB);
		expect(run.killedAt).toBeGreaterThan(256 * MiB);
		expect(run.code).not.toBe(0);
	});

	it('counts the processes a wrapper starts, and kills them all once their resident sets pass the cap', { timeout: 20_000 }, async () => {
		const grow = 'const held = []; for (let i = 0; i < 32; i++) held.push(Buffer.alloc(16 * 2 ** 20, 1)); setInterval(() => held.length, 1000);';
		const wrapper = `require('node:child_process').spawnSync(process.execPath, ['-e', ${JSON.stringify(grow)}], { stdio: 'inherit' });`;
		const run = await runCapped(node(wrapper), { cwd: process.cwd(), env: process.env }, 256 * MiB);
		expect(run.killedAt).toBeGreaterThan(256 * MiB);
		expect(run.signal).toBe('SIGKILL');
	});

	it('runs to its own exit when it stays under the cap, keeping what it wrote to stderr', async () => {
		const run = await runCapped(
			node('const held = Buffer.alloc(64 * 2 ** 20, 1); process.stderr.write("held"); setTimeout(() => process.exit(held.length > 0 ? 3 : 4), 400);'),
			{ cwd: process.cwd(), env: process.env },
			1024 * MiB
		);
		expect(run).toEqual({ code: 3, signal: null, killedAt: null, stderr: 'held' });
	});
});

describe('pinning the workers', () => {
	it('takes the named CPUs on Linux', () => {
		expect(pinnedCpus('2-3,6', linux('4-5'))).toBe('2-3,6');
		expect(() => pinnedCpus('two', linux(''))).toThrow('--cpus');
	});

	it('takes the isolated cores when the kernel has some and none is named', () => {
		expect(pinnedCpus(undefined, linux('4-5\n'))).toBe('4-5');
		expect(pinnedCpus(undefined, linux('\n'))).toBeNull();
	});

	it('refuses --cpus off Linux, and pins nothing there otherwise', () => {
		expect(() => pinnedCpus('1', mac)).toThrow('Linux');
		expect(pinnedCpus(undefined, { ...mac, isolated: () => '1' })).toBeNull();
	});

	it('runs a pinned worker under taskset', () => {
		expect(workerCommand('/node', ['--expose-gc', 'w.js'], { cpus: '2,3', rssCap: 1 })).toEqual({ command: 'taskset', args: ['-c', '2,3', '/node', '--expose-gc', 'w.js'] });
		expect(workerCommand('/node', ['w.js'], { cpus: null, rssCap: 1 })).toEqual({ command: '/node', args: ['w.js'] });
	});
});

describe('a diagnostic run', () => {
	it('runs a worker under perf stat, outside taskset', () => {
		expect(workerCommand('/node', ['w.js'], { cpus: '2', rssCap: 1, perfOutput: '/o/p.csv' })).toEqual({
			command: 'perf',
			args: ['stat', '-e', 'instructions,context-switches', '-x,', '-o', '/o/p.csv', '--', 'taskset', '-c', '2', '/node', 'w.js']
		});
	});

	it("reads perf's counters, summed over the PMUs that counted, and none where it counted nothing", () => {
		const counted = '# started on\n\n1000,,cpu_core/instructions/u,5,50.00,,\n500,,cpu_atom/instructions/u,5,50.00,,\n12,,context-switches,5,100.00,,\n';
		expect(parsePerf(counted)).toEqual({ instructions: 1500, contextSwitches: 12 });
		expect(parsePerf('<not supported>,,instructions:u,0,100.00,,\n3,,context-switches:u,5,100.00,,\n')).toEqual({ instructions: null, contextSwitches: 3 });
	});
});
