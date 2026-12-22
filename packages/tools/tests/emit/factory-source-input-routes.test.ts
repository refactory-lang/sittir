import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../../../..');
const CLI = join(ROOT, 'packages/cli/src/cli.ts');
const SNIPPET = 'fn main() {}\n';
const scratch = mkdtempSync(join(tmpdir(), 'factory-source-routes-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function cli(args: readonly string[], input?: string) {
	return spawnSync('pnpm', ['exec', 'tsx', CLI, 'tool', 'emit-factory-source', '--grammar', 'rust', ...args], {
		cwd: ROOT,
		input,
		encoding: 'utf8',
		timeout: 120_000
	});
}

describe('emit-factory-source input routes', () => {
	const file = join(scratch, 'snippet.rs');
	writeFileSync(file, SNIPPET);

	it('prints identical output from a file, from --source and from stdin', () => {
		const viaFile = cli(['--file', file, '--export', 'rebuild']);
		const viaSource = cli(['--source', SNIPPET, '--export', 'rebuild']);
		const viaStdin = cli(['--file', '-', '--export', 'rebuild'], SNIPPET);
		for (const run of [viaFile, viaSource, viaStdin]) expect(run.status, run.stderr).toBe(0);
		expect(viaSource.stdout).toBe(viaFile.stdout);
		expect(viaStdin.stdout).toBe(viaFile.stdout);
		expect(viaFile.stdout).toContain('export function rebuild() {');
	});

	it('names the default export rebuildSource when no file gives a name', () => {
		const run = cli(['--source', SNIPPET]);
		expect(run.status, run.stderr).toBe(0);
		expect(run.stdout).toContain('export function rebuildSource() {');
	});

	it('refuses both --file and --source, naming the two options', () => {
		const run = cli(['--file', file, '--source', SNIPPET]);
		expect(run.status).not.toBe(0);
		expect(run.stderr).toContain('--file');
		expect(run.stderr).toContain('--source');
	});

	it('refuses neither --file nor --source, naming the two options', () => {
		const run = cli([]);
		expect(run.status).not.toBe(0);
		expect(run.stderr).toContain('--file');
		expect(run.stderr).toContain('--source');
	});
});
