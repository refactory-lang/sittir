import { describe, expect, it } from 'vitest';
import {
	busyProcesses,
	contamination,
	parseCommandRows,
	parseMemoryPressure,
	parseThermal,
	type Conditions
} from '../src/profile/paired-conditions.ts';

const NOMINAL_PMSET = [
	'Note: No thermal warning level has been recorded',
	'Note: No performance warning level has been recorded',
	'Note: No CPU power status has been recorded',
	''
].join('\n');

const LIMITED_PMSET = ['CPU_Scheduler_Limit \t= 100', 'CPU_Available_CPUs \t= 14', 'CPU_Speed_Limit \t= 70', ''].join('\n');

const clean: Conditions = { idle: 90, load1: 1, memoryPressure: 'normal', thermal: 'nominal', busy: [] };

describe('memory pressure', () => {
	it('reads macOS levels', () => {
		expect(parseMemoryPressure('darwin', '1\n')).toBe('normal');
		expect(parseMemoryPressure('darwin', '2\n')).toBe('warn');
		expect(parseMemoryPressure('darwin', '4\n')).toBe('critical');
		expect(parseMemoryPressure('darwin', '')).toBe('unknown');
	});

	it('reads Linux pressure stall information', () => {
		const psi = (some: number, full: number) => `some avg10=${some.toFixed(2)} avg60=1.00 avg300=0.10 total=1\nfull avg10=${full.toFixed(2)} avg60=0.00 avg300=0.00 total=0\n`;
		expect(parseMemoryPressure('linux', psi(0, 0))).toBe('normal');
		expect(parseMemoryPressure('linux', psi(12, 0))).toBe('warn');
		expect(parseMemoryPressure('linux', psi(12, 6))).toBe('critical');
		expect(parseMemoryPressure('linux', '')).toBe('unknown');
	});
});

describe('the thermal state', () => {
	it('is nominal on this Mac with no warning recorded', () => {
		expect(parseThermal('darwin', NOMINAL_PMSET)).toBe('nominal');
	});

	it('is elevated under a speed or scheduler limit, or a recorded warning', () => {
		expect(parseThermal('darwin', LIMITED_PMSET)).toBe('elevated');
		expect(parseThermal('darwin', 'Thermal warning level set to 1.\n')).toBe('elevated');
	});

	it('is elevated on Linux when a core runs below 90% of its maximum', () => {
		expect(parseThermal('linux', '3000000 3000000\n2950000 3000000')).toBe('nominal');
		expect(parseThermal('linux', '3000000 3000000\n2000000 3000000')).toBe('elevated');
		expect(parseThermal('linux', '')).toBe('unknown');
	});
});

describe('busy processes', () => {
	const rows = parseCommandRows(
		'darwin',
		[
			'  100     1  31 /bin/zsh',
			'  200   100  31 node packages/cli/dist/cli.js tool paired-refs',
			'  201   200  31 node --expose-gc packages/tools/dist/profile/paired-worker.js {}',
			'  300     1  31 /Users/x/.rustup/toolchains/stable/bin/rustc --crate-name sittir_core',
			'  301     1   4 /Users/x/.rustup/toolchains/stable/bin/rustc --crate-name held_peer',
			'  400     1  31 node /repo/node_modules/vitest/vitest.mjs run',
			'  500     1  31 node --expose-gc packages/tools/dist/profile/paired-worker.js {}',
			'  600     1  31 /usr/bin/infigraph daemon',
			'  700     1  31 /repo/node_modules/@tsrs/darwin-arm64/bin/tsrs --lsp --stdio'
		].join('\n')
	);

	it('lists build, test and other benchmark work that is not held and not the run itself', () => {
		expect(busyProcesses(rows, 200)).toEqual([
			'/Users/x/.rustup/toolchains/stable/bin/rustc --crate-name sittir_core',
			'node /repo/node_modules/vitest/vitest.mjs run',
			'node --expose-gc packages/tools/dist/profile/paired-worker.js {}'
		]);
	});

	it('reads the background class only on macOS', () => {
		expect(parseCommandRows('linux', '  301     1   4 rustc')[0]!.background).toBe(false);
	});
});

describe('contamination', () => {
	it('is empty for a clean reading, and unknown readings are no reason', () => {
		expect(contamination(clean)).toEqual([]);
		expect(contamination({ ...clean, memoryPressure: 'unknown', thermal: 'unknown' })).toEqual([]);
	});

	it('names every reason', () => {
		expect(contamination({ idle: 60, load1: 9, memoryPressure: 'warn', thermal: 'elevated', busy: ['rustc'] })).toEqual([
			'idle 60% < 75%',
			'memory pressure warn',
			'thermal elevated',
			'busy: rustc'
		]);
	});
});
