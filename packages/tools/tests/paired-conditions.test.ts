import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	busyProcesses,
	contamination,
	linuxThermal,
	parseCommandRows,
	parseMemoryPressure,
	parseThermal,
	readLinuxThermal,
	type Conditions,
	type LinuxThermalReading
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
		expect(parseThermal(NOMINAL_PMSET)).toBe('nominal');
		expect(parseThermal('')).toBe('unknown');
	});

	it('is elevated under a speed or scheduler limit, or a recorded warning', () => {
		expect(parseThermal(LIMITED_PMSET)).toBe('elevated');
		expect(parseThermal('Thermal warning level set to 1.\n')).toBe('elevated');
	});
});

describe('the thermal state on Linux', () => {
	const sysfs = (files: Readonly<Record<string, string>>): string => {
		const root = mkdtempSync(join(tmpdir(), 'paired-sysfs-'));
		for (const [file, text] of Object.entries(files)) {
			mkdirSync(dirname(join(root, file)), { recursive: true });
			writeFileSync(join(root, file), text);
		}
		return root;
	};
	const start: LinuxThermalReading = { throttleCount: 3, atPassiveTrip: false, frequencyCaps: { policy0: 3000000 } };

	it('reads the throttle counters, the passive trip points and the frequency caps, and never the current frequency', () => {
		const root = sysfs({
			'devices/system/cpu/cpu0/thermal_throttle/core_throttle_count': '2\n',
			'devices/system/cpu/cpu0/thermal_throttle/package_throttle_count': '1\n',
			'devices/system/cpu/cpu1/thermal_throttle/core_throttle_count': '0\n',
			'class/thermal/thermal_zone0/temp': '45000\n',
			'class/thermal/thermal_zone0/trip_point_0_type': 'critical\n',
			'class/thermal/thermal_zone0/trip_point_0_temp': '40000\n',
			'class/thermal/thermal_zone0/trip_point_1_type': 'passive\n',
			'class/thermal/thermal_zone0/trip_point_1_temp': '90000\n',
			'devices/system/cpu/cpufreq/policy0/scaling_max_freq': '3000000\n',
			'devices/system/cpu/cpufreq/policy0/scaling_cur_freq': '800000\n'
		});
		expect(readLinuxThermal(root)).toEqual(start);
		expect(linuxThermal(start, start, readLinuxThermal(root))).toBe('nominal');
	});

	it('finds a zone at or above its passive trip point', () => {
		const root = sysfs({
			'class/thermal/thermal_zone3/temp': '90000\n',
			'class/thermal/thermal_zone3/trip_point_0_type': 'passive\n',
			'class/thermal/thermal_zone3/trip_point_0_temp': '90000\n'
		});
		expect(readLinuxThermal(root)).toEqual({ throttleCount: null, atPassiveTrip: true, frequencyCaps: {} });
	});

	it('is elevated when a throttle counter rose across the window, a zone reached its passive trip point, or a cap moved from its reading at the start', () => {
		expect(linuxThermal(start, start, { ...start, throttleCount: 4 })).toBe('elevated');
		expect(linuxThermal(start, { ...start, throttleCount: 4 }, { ...start, throttleCount: 4 })).toBe('nominal');
		expect(linuxThermal(start, start, { ...start, atPassiveTrip: true })).toBe('elevated');
		expect(linuxThermal(start, start, { ...start, frequencyCaps: { policy0: 2000000 } })).toBe('elevated');
	});

	it('is unknown where nothing is readable', () => {
		const nothing = readLinuxThermal(sysfs({}));
		expect(nothing).toEqual({ throttleCount: null, atPassiveTrip: null, frequencyCaps: {} });
		expect(linuxThermal(nothing, nothing, nothing)).toBe('unknown');
	});
});

describe('busy processes', () => {
	const rows = parseCommandRows(
		'darwin',
		[
			'  100     1  31 /bin/zsh',
			'  200   100  31 node packages/cli/dist/cli.js tool paired-refs',
			'  201   200  31 node --expose-gc packages/tools/dist/profile/paired-worker.js {}',
			'  300     1  31 /Users/x/.rustup/toolchains/stable/bin/rustc --crate-name semmetree_core',
			'  301     1   4 /Users/x/.rustup/toolchains/stable/bin/rustc --crate-name held_peer',
			'  400     1  31 node /repo/node_modules/vitest/vitest.mjs run',
			'  500     1  31 node --expose-gc packages/tools/dist/profile/paired-worker.js {}',
			'  600     1  31 /usr/bin/infigraph daemon',
			'  700     1  31 /repo/node_modules/@tsrs/darwin-arm64/bin/tsrs --lsp --stdio',
			'  800     1  31 node --expose-gc packages/tools/dist/profile/paired-calls.js {}'
		].join('\n')
	);

	it('lists build, test and other benchmark work that is not held and not the run itself', () => {
		expect(busyProcesses(rows, 200)).toEqual([
			'/Users/x/.rustup/toolchains/stable/bin/rustc --crate-name semmetree_core',
			'node /repo/node_modules/vitest/vitest.mjs run',
			'node --expose-gc packages/tools/dist/profile/paired-worker.js {}',
			'node --expose-gc packages/tools/dist/profile/paired-calls.js {}'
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
