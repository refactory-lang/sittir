import { describe, expect, it } from 'vitest';
import { parsePerf, pinnedCpus, workerCommand } from '../src/profile/paired-launch.ts';

const linux = (isolated: string) => ({ platform: 'linux' as const, isolated: () => isolated, perf: () => null });
const mac = { platform: 'darwin' as const, isolated: () => '', perf: () => null };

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
		expect(workerCommand('/node', ['--expose-gc', 'w.js'], { cpus: '2,3' })).toEqual({ command: 'taskset', args: ['-c', '2,3', '/node', '--expose-gc', 'w.js'] });
		expect(workerCommand('/node', ['w.js'], { cpus: null })).toEqual({ command: '/node', args: ['w.js'] });
	});
});

describe('a diagnostic run', () => {
	it('runs a worker under perf stat, outside taskset', () => {
		expect(workerCommand('/node', ['w.js'], { cpus: '2', perfOutput: '/o/p.csv' })).toEqual({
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
