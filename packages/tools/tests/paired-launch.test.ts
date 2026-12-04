import { describe, expect, it } from 'vitest';
import { pinnedCpus, workerCommand } from '../src/profile/paired-launch.ts';

const linux = (isolated: string) => ({ platform: 'linux' as const, isolated: () => isolated });
const mac = { platform: 'darwin' as const, isolated: () => '' };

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
