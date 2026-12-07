import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { THROTTLED_PRIORITY } from './hold-peers.ts';
import { harnessScript } from './paired-gate.ts';

export const IDLE_MIN = 75;

export const IDLE_WAIT_MS = 60_000;

export type MemoryPressure = 'normal' | 'warn' | 'critical' | 'unknown';

export type Thermal = 'nominal' | 'elevated' | 'unknown';

export interface Conditions {
	readonly idle: number;
	readonly load1: number;
	readonly memoryPressure: MemoryPressure;
	readonly thermal: Thermal;
	readonly busy: readonly string[];
}

export interface LinuxThermalReading {
	readonly throttleCount: number | null;
	readonly atPassiveTrip: boolean | null;
	readonly frequencyCaps: Readonly<Record<string, number>>;
}

export interface IdleWait {
	readonly reached: boolean;
	readonly idle: number;
	readonly waitedMs: number;
}

export interface CommandRow {
	readonly pid: number;
	readonly ppid: number;
	readonly background: boolean;
	readonly args: string;
}

const BUSY = /\b(cargo|rustc|tsrs|vitest)\b|paired-(worker|calls)\.js|(corpus|built|construction|held)-worker\.mjs/;

const LANGUAGE_SERVER = /\s--lsp\b/;

export function parseMemoryPressure(platform: NodeJS.Platform, text: string): MemoryPressure {
	if (platform === 'darwin') return ({ 1: 'normal', 2: 'warn', 4: 'critical' } as const)[Number(text.trim()) as 1 | 2 | 4] ?? 'unknown';
	if (platform !== 'linux') return 'unknown';
	const average = (kind: string): number => Number(new RegExp(`^${kind} avg10=([\\d.]+)`, 'm').exec(text)?.[1]);
	const some = average('some');
	if (Number.isNaN(some)) return 'unknown';
	if (average('full') >= 5) return 'critical';
	return some >= 10 ? 'warn' : 'normal';
}

export function parseThermal(text: string): Thermal {
	if (!text.trim()) return 'unknown';
	const limited = [...text.matchAll(/CPU_(?:Speed|Scheduler)_Limit\s*=\s*(\d+)/g)].some((match) => Number(match[1]) < 100);
	const warned = [...text.matchAll(/(?:thermal|performance) warning level set to (\d+)/gi)].some((match) => Number(match[1]) > 0);
	return limited || warned ? 'elevated' : 'nominal';
}

const entries = (dir: string, name: RegExp): string[] => (existsSync(dir) ? readdirSync(dir).filter((entry) => name.test(entry)) : []);

const readNumber = (file: string): number | null => {
	if (!existsSync(file)) return null;
	const value = Number(readFileSync(file, 'utf8').trim());
	return Number.isFinite(value) ? value : null;
};

export function readLinuxThermal(sys: string = '/sys'): LinuxThermalReading {
	const cpu = join(sys, 'devices/system/cpu');
	const counts = entries(cpu, /^cpu\d+$/).flatMap((core) => {
		const dir = join(cpu, core, 'thermal_throttle');
		return entries(dir, /_throttle_count$/).flatMap((file) => readNumber(join(dir, file)) ?? []);
	});
	const thermal = join(sys, 'class/thermal');
	const zones = entries(thermal, /^thermal_zone\d+$/).flatMap((zone) => {
		const dir = join(thermal, zone);
		const temp = readNumber(join(dir, 'temp'));
		const trips = entries(dir, /^trip_point_\d+_type$/)
			.filter((file) => readFileSync(join(dir, file), 'utf8').trim() === 'passive')
			.flatMap((file) => readNumber(join(dir, file.replace(/_type$/, '_temp'))) ?? []);
		return temp === null || !trips.length ? [] : [trips.some((trip) => temp >= trip)];
	});
	const policies = join(cpu, 'cpufreq');
	const caps = entries(policies, /^policy\d+$/).flatMap((policy) => {
		const cap = readNumber(join(policies, policy, 'scaling_max_freq'));
		return cap === null ? [] : [[policy, cap] as const];
	});
	return {
		throttleCount: counts.length ? counts.reduce((sum, count) => sum + count, 0) : null,
		atPassiveTrip: zones.length ? zones.some(Boolean) : null,
		frequencyCaps: Object.fromEntries(caps)
	};
}

export function linuxThermal(start: LinuxThermalReading, previous: LinuxThermalReading, now: LinuxThermalReading): Thermal {
	const caps = Object.entries(now.frequencyCaps);
	if (now.throttleCount === null && now.atPassiveTrip === null && !caps.length) return 'unknown';
	const rose = now.throttleCount !== null && previous.throttleCount !== null && now.throttleCount > previous.throttleCount;
	const moved = caps.some(([policy, cap]) => start.frequencyCaps[policy] !== undefined && start.frequencyCaps[policy] !== cap);
	return rose || now.atPassiveTrip === true || moved ? 'elevated' : 'nominal';
}

export function parseCommandRows(platform: NodeJS.Platform, text: string): CommandRow[] {
	return text.split('\n').flatMap((line) => {
		const match = /^\s*(\d+)\s+(\d+)\s+(-?\d+)\s+(.+?)\s*$/.exec(line);
		return match
			? [{ pid: Number(match[1]), ppid: Number(match[2]), background: platform === 'darwin' && Number(match[3]) === THROTTLED_PRIORITY, args: match[4]! }]
			: [];
	});
}

export function busyProcesses(rows: readonly CommandRow[], self: number): string[] {
	const parent = new Map(rows.map((row) => [row.pid, row.ppid]));
	const related = new Set<number>([self]);
	for (let up = parent.get(self); up !== undefined && up > 1 && !related.has(up); up = parent.get(up)) related.add(up);
	const descends = (pid: number): boolean => {
		for (let up: number | undefined = pid, depth = 0; up !== undefined && up > 1 && depth < 64; up = parent.get(up), depth++) if (up === self) return true;
		return false;
	};
	return rows.filter((row) => !row.background && !related.has(row.pid) && !descends(row.pid) && BUSY.test(row.args) && !LANGUAGE_SERVER.test(row.args)).map((row) => (row.args.length > 120 ? `${row.args.slice(0, 117)}...` : row.args));
}

export function contamination(conditions: Conditions): string[] {
	return [
		...(conditions.idle < IDLE_MIN ? [`idle ${conditions.idle}% < ${IDLE_MIN}%`] : []),
		...(conditions.memoryPressure === 'warn' || conditions.memoryPressure === 'critical' ? [`memory pressure ${conditions.memoryPressure}`] : []),
		...(conditions.thermal === 'elevated' ? ['thermal elevated'] : []),
		...conditions.busy.map((command) => `busy: ${command}`)
	];
}

const quiet = (command: string, args: readonly string[]): string => {
	try {
		return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16 << 20 });
	} catch {
		return '';
	}
};

interface IdleGate {
	idlePercent(before: ReturnType<typeof cpus>, after: ReturnType<typeof cpus>): number;
	waitForIdle(directories: readonly string[], boundMs: number, options: { readonly minimum: number }): Promise<IdleWait>;
}

const idleGate = async (): Promise<IdleGate> => (await import(pathToFileURL(harnessScript('scripts/ci/arena-benchmark-idle.mjs')).href)) as IdleGate;

export async function waitIdle(trees: readonly string[]): Promise<IdleWait> {
	return (await idleGate()).waitForIdle(trees, IDLE_WAIT_MS, { minimum: IDLE_MIN });
}

export function conditionsReader(self: number = process.pid): () => Promise<Conditions> {
	const platform = process.platform;
	let start: LinuxThermalReading | undefined;
	let previous: LinuxThermalReading | undefined;
	const thermal = (): Thermal => {
		if (platform === 'darwin') return parseThermal(quiet('pmset', ['-g', 'therm']));
		if (platform !== 'linux') return 'unknown';
		const now = readLinuxThermal();
		start ??= now;
		const state = linuxThermal(start, previous ?? now, now);
		previous = now;
		return state;
	};
	return async () => {
		const { idlePercent } = await idleGate();
		const before = cpus();
		await sleep(1000);
		const idle = idlePercent(before, cpus());
		const pressure =
			platform === 'darwin'
				? quiet('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'])
				: existsSync('/proc/pressure/memory')
					? readFileSync('/proc/pressure/memory', 'utf8')
					: '';
		return {
			idle,
			load1: loadavg()[0]!,
			memoryPressure: parseMemoryPressure(platform, pressure),
			thermal: thermal(),
			busy: busyProcesses(parseCommandRows(platform, quiet('ps', ['-axo', 'pid=,ppid=,pri=,args='])), self)
		};
	};
}
