import { existsSync, readFileSync } from 'node:fs';

export interface Host {
	readonly platform: NodeJS.Platform;
	readonly isolated: () => string;
}

export interface Launch {
	readonly cpus: string | null;
}

export interface Command {
	readonly command: string;
	readonly args: readonly string[];
}

const ISOLATED = '/sys/devices/system/cpu/isolated';
const CPU_LIST = /^\d+(-\d+)?(,\d+(-\d+)?)*$/;

export const thisHost: Host = {
	platform: process.platform,
	isolated: () => (existsSync(ISOLATED) ? readFileSync(ISOLATED, 'utf8') : '')
};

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
	return launch.cpus === null ? { command: node, args } : { command: 'taskset', args: ['-c', launch.cpus, node, ...args] };
}
