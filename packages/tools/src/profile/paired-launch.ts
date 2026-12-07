import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { totalmem } from 'node:os';

export interface Host {
	readonly platform: NodeJS.Platform;
	readonly isolated: () => string;
	readonly perf: () => string | null;
	readonly memory: number;
}

export interface Launch {
	readonly cpus: string | null;
	readonly rssCap: number;
	readonly perfOutput?: string;
	readonly cpuProfile?: string;
}

export interface Capped {
	readonly code: number | null;
	readonly signal: NodeJS.Signals | null;
	readonly killedAt: number | null;
	readonly stderr: string;
}

export interface Counters {
	readonly instructions: number | null;
	readonly contextSwitches: number | null;
}

export interface Command {
	readonly command: string;
	readonly args: readonly string[];
}

const ISOLATED = '/sys/devices/system/cpu/isolated';
const PROC = existsSync('/proc/self/status');
const POLL_MS = 100;
const CPU_LIST = /^\d+(-\d+)?(,\d+(-\d+)?)*$/;
const PERF_STAT = ['stat', '-e', 'instructions,context-switches', '-x,'];
const CPU_PROFILE_INTERVAL_MICROS = '50';

function perfFailure(): string | null {
	try {
		execFileSync('perf', [...PERF_STAT, '--', 'true'], { stdio: ['ignore', 'ignore', 'pipe'] });
		return null;
	} catch (error) {
		const { code, stderr } = error as { code?: string; stderr?: Buffer };
		return code === 'ENOENT' ? 'perf is not installed' : `perf stat cannot run: ${stderr?.toString().trim().split('\n')[0] ?? String(error)}`;
	}
}

export const thisHost: Host = {
	platform: process.platform,
	isolated: () => (existsSync(ISOLATED) ? readFileSync(ISOLATED, 'utf8') : ''),
	perf: perfFailure,
	memory: totalmem()
};

function residentBytes(pid: number): number {
	try {
		if (!PROC) return Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' }).trim()) * 1024;
		const line = readFileSync(`/proc/${pid}/status`, 'utf8')
			.split('\n')
			.find((entry) => entry.startsWith('VmRSS:'));
		return line === undefined ? 0 : Number(line.split(/\s+/)[1]) * 1024;
	} catch {
		return 0;
	}
}

export async function runCapped(command: Command, options: { readonly cwd: string; readonly env: NodeJS.ProcessEnv }, cap: number): Promise<Capped> {
	const child = spawn(command.command, [...command.args], { ...options, stdio: ['ignore', 'ignore', 'pipe'] });
	let stderr = '';
	child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
	let killedAt: number | null = null;
	const poll = setInterval(() => {
		if (child.pid === undefined || killedAt !== null) return;
		const size = residentBytes(child.pid);
		if (size <= cap) return;
		killedAt = size;
		child.kill('SIGKILL');
	}, POLL_MS);
	try {
		const [code, signal] = (await once(child, 'close')) as [number | null, NodeJS.Signals | null];
		return { code, signal, killedAt, stderr };
	} finally {
		clearInterval(poll);
	}
}

export function pinnedCpus(named: string | undefined, host: Host = thisHost): string | null {
	if (host.platform !== 'linux') {
		if (named !== undefined) throw new Error('--cpus pins workers with taskset, on Linux only');
		return null;
	}
	if (named === undefined) return host.isolated().trim() || null;
	if (!CPU_LIST.test(named)) throw new Error(`--cpus takes a CPU list such as 2-3,6, not ${named}`);
	return named;
}

export function workerCommand(node: string, args: readonly string[], launch: Launch): Command {
	const nodeArgs = launch.cpuProfile === undefined ? args : ['--cpu-prof', '--cpu-prof-interval', CPU_PROFILE_INTERVAL_MICROS, '--cpu-prof-dir', launch.cpuProfile, ...args];
	const pinned: Command = launch.cpus === null ? { command: node, args: nodeArgs } : { command: 'taskset', args: ['-c', launch.cpus, node, ...nodeArgs] };
	if (launch.perfOutput === undefined) return pinned;
	return { command: 'perf', args: [...PERF_STAT, '-o', launch.perfOutput, '--', pinned.command, ...pinned.args] };
}

export function parsePerf(text: string): Counters {
	const total = (event: string): number | null => {
		const counts = text.split('\n').flatMap((line) => {
			const [value, , name = ''] = line.split(',');
			const counted = Number(value);
			return new RegExp(`(^|/)${event}(/|:|$)`).test(name) && value !== '' && Number.isFinite(counted) ? [counted] : [];
		});
		return counts.length ? counts.reduce((sum, count) => sum + count, 0) : null;
	};
	return { instructions: total('instructions'), contextSwitches: total('context-switches') };
}
