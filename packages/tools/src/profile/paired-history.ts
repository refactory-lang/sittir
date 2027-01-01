import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { MAC_STATE_DIR } from './hold-peers.ts';
import { noiseFloor } from './paired-statistics.ts';

export interface NoiseEntry {
	readonly at: string;
	readonly cpu: string;
	readonly grammar: string;
	readonly row: string;
	readonly ratio: number;
	readonly minimum?: number;
}

export const HISTORY_PAIRS = 20;

const FILE = 'paired-noise-history.jsonl';

export function noiseHistoryPath(output: string, platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env): string {
	if (env['CI']) return join(output, 'noise-history.jsonl');
	return join(platform === 'darwin' ? MAC_STATE_DIR : join(homedir(), '.cache', 'semmetree'), FILE);
}

export function readNoiseHistory(path: string): NoiseEntry[] {
	if (!existsSync(path)) return [];
	return readFileSync(path, 'utf8')
		.split('\n')
		.filter((line) => line !== '')
		.map((line) => JSON.parse(line) as NoiseEntry);
}

export function appendNoiseHistory(path: string, entries: readonly NoiseEntry[]): void {
	if (!entries.length) return;
	mkdirSync(dirname(path), { recursive: true });
	appendFileSync(path, entries.map((entry) => `${JSON.stringify(entry)}\n`).join(''));
}

export function rowFloor(history: readonly NoiseEntry[], grammar: string, row: string, minimum = 1): number | null {
	const ratios = history.filter((entry) => entry.grammar === grammar && entry.row === row && (entry.minimum ?? 1) === minimum).map((entry) => entry.ratio);
	return ratios.length ? noiseFloor(ratios.slice(-HISTORY_PAIRS)) : null;
}
