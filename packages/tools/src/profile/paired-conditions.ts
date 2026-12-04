import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { THROTTLED_PRIORITY } from './hold-peers.ts';
import { harnessScript } from './paired-gate.ts';

export const IDLE_MIN = 75;

export type MemoryPressure = 'normal' | 'warn' | 'critical' | 'unknown';

export type Thermal = 'nominal' | 'elevated' | 'unknown';

export interface Conditions {
	readonly idle: number;
	readonly load1: number;
	readonly memoryPressure: MemoryPressure;
	readonly thermal: Thermal;
	readonly busy: readonly string[];
}

export interface CommandRow {
	readonly pid: number;
	readonly ppid: number;
	readonly background: boolean;
	readonly args: string;
}

const BUSY = /\b(cargo|rustc|tsrs|vitest)\b|paired-worker\.js|(corpus|built|construction|held)-worker\.mjs/;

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

export function parseThermal(platform: NodeJS.Platform, text: string): Thermal {
	if (platform === 'darwin') {
		if (!text.trim()) return 'unknown';
		const limited = [...text.matchAll(/CPU_(?:Speed|Scheduler)_Limit\s*=\s*(\d+)/g)].some((match) => Number(match[1]) < 100);
		const warned = [...text.matchAll(/(?:thermal|performance) warning level set to (\d+)/gi)].some((match) => Number(match[1]) > 0);
		return limited || warned ? 'elevated' : 'nominal';
	}
	if (platform !== 'linux') return 'unknown';
	const cores = text
		.split('\n')
		.map((line) => line.trim().split(/\s+/).map(Number))
		.filter((pair): pair is [number, number] => pair.length === 2 && pair.every((value) => Number.isFinite(value) && value > 0));
	if (!cores.length) return 'unknown';
	return cores.some(([current, max]) => current < 0.9 * max) ? 'elevated' : 'nominal';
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

function linuxFrequencies(): string {
	const root = '/sys/devices/system/cpu';
	if (!existsSync(root)) return '';
	return readdirSync(root)
		.filter((name) => /^cpu\d+$/.test(name))
		.flatMap((name) => {
			const current = join(root, name, 'cpufreq', 'scaling_cur_freq');
			const max = join(root, name, 'cpufreq', 'cpuinfo_max_freq');
			return existsSync(current) && existsSync(max) ? [`${readFileSync(current, 'utf8').trim()} ${readFileSync(max, 'utf8').trim()}`] : [];
		})
		.join('\n');
}

export async function readConditions(self: number = process.pid): Promise<Conditions> {
	const { idlePercent } = (await import(pathToFileURL(harnessScript('scripts/ci/arena-benchmark-idle.mjs')).href)) as {
		idlePercent(before: ReturnType<typeof cpus>, after: ReturnType<typeof cpus>): number;
	};
	const before = cpus();
	await sleep(1000);
	const idle = idlePercent(before, cpus());
	const platform = process.platform;
	const pressure =
		platform === 'darwin'
			? quiet('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'])
			: existsSync('/proc/pressure/memory')
				? readFileSync('/proc/pressure/memory', 'utf8')
				: '';
	const thermal = platform === 'darwin' ? quiet('pmset', ['-g', 'therm']) : platform === 'linux' ? linuxFrequencies() : '';
	return {
		idle,
		load1: loadavg()[0]!,
		memoryPressure: parseMemoryPressure(platform, pressure),
		thermal: parseThermal(platform, thermal),
		busy: busyProcesses(parseCommandRows(platform, quiet('ps', ['-axo', 'pid=,ppid=,pri=,args='])), self)
	};
}
