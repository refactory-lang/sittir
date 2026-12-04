import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { WorkerRequest, WorkerResult } from '../src/profile/paired-worker.ts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const WORKER = join(ROOT, 'packages/tools/dist/profile/paired-worker.js');

function run(request: Omit<WorkerRequest, 'out' | 'tree'>, env: NodeJS.ProcessEnv = {}): WorkerResult {
	const out = join(mkdtempSync(join(tmpdir(), 'paired-worker-')), 'result.json');
	execFileSync(process.execPath, ['--expose-gc', WORKER, JSON.stringify({ ...request, tree: ROOT, out })], {
		env: { ...process.env, NODE_ENV: 'production', ...env },
		stdio: ['ignore', 'ignore', 'inherit']
	});
	return JSON.parse(readFileSync(out, 'utf8')) as WorkerResult;
}

describe('the paired worker', { timeout: 120_000 }, () => {
	it('times a fixed count of batches, with its CPU time and output identity', () => {
		const result = run({ kind: 'corpus', grammar: 'regex', storage: 'object', warmupMs: 200, count: 3 });
		expect(result.count).toBe(3);
		expect(Object.keys(result.rows)).toContain('corpus.parseMs');
		for (const times of Object.values(result.rows)) expect(times).toHaveLength(3);
		expect(result.cpu.userMicros).toBeGreaterThan(0);
		expect(result.signature).toMatch(/^[0-9a-f]{64}$/);
		expect(result.byEntry?.length).toBeGreaterThan(0);
	});

	it('calibrates its count to the window when none is given', () => {
		const result = run({ kind: 'corpus', grammar: 'regex', storage: 'object', warmupMs: 200, count: null }, { SITTIR_PAIRED_WINDOW_MS: '300' });
		expect(result.count).toBeGreaterThanOrEqual(1);
		expect(result.wallMs).toBeGreaterThanOrEqual(300);
		expect(result.wallMs).toBeLessThan(900);
	});

	it('gives the same identity in both node storages', () => {
		const object = run({ kind: 'corpus', grammar: 'regex', storage: 'object', warmupMs: 0, count: 1 });
		const arena = run({ kind: 'corpus', grammar: 'regex', storage: 'arena', warmupMs: 0, count: 1 });
		expect(arena.signature).toBe(object.signature);
	});

	it('times the built side in its own kind', () => {
		const result = run({ kind: 'built', grammar: 'regex', storage: 'object', warmupMs: 0, count: 2 });
		expect(Object.keys(result.rows).every((row) => row.startsWith('built.'))).toBe(true);
		expect(result.count).toBe(2);
	});
});
