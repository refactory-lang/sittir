import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { run, type EmitFactorySourceOptions } from '../../src/emit/factory-source.ts';
import { disposeNativeEngines } from '../../src/validate/common.ts';

const ROOT = resolve(import.meta.dirname, '../../../..');
const CLI = join(ROOT, 'packages/cli/src/cli.ts');
const SNIPPET = 'fn main() {}\n';
const scratch = mkdtempSync(join(tmpdir(), 'factory-source-routes-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
afterAll(disposeNativeEngines);

let outputs = 0;

async function emitted(options: Partial<EmitFactorySourceOptions>): Promise<string> {
	const out = join(scratch, `out-${outputs++}.ts`);
	await run({ grammar: 'rust', ...options, out });
	return readFileSync(out, 'utf8');
}

describe('emit-factory-source input routes', () => {
	const file = join(scratch, 'snippet.rs');
	writeFileSync(file, SNIPPET);

	it('prints identical output from a file and from --source', async () => {
		const viaFile = await emitted({ file, exportName: 'rebuild' });
		expect(await emitted({ source: SNIPPET, exportName: 'rebuild' })).toBe(viaFile);
		expect(viaFile).toContain('export function rebuild() {');
	});

	it('prints what a file gives when the file is - and the text comes on standard input', async () => {
		const piped = spawnSync('pnpm', ['exec', 'tsx', CLI, 'tool', 'emit-factory-source', '--grammar', 'rust', '--file', '-', '--export', 'rebuild'], {
			cwd: ROOT,
			input: SNIPPET,
			encoding: 'utf8',
			timeout: 120_000
		});
		expect(piped.status, piped.stderr).toBe(0);
		expect(piped.stdout).toBe(await emitted({ file, exportName: 'rebuild' }));
	});

	it('names the default export rebuildSource when no file gives a name', async () => {
		expect(await emitted({ source: SNIPPET })).toContain('export function rebuildSource() {');
	});

	it('refuses both --file and --source, naming the two options', async () => {
		await expect(emitted({ file, source: SNIPPET })).rejects.toThrow(/--file.*--source/);
	});

	it('refuses neither --file nor --source, naming the two options', async () => {
		await expect(emitted({})).rejects.toThrow(/--file.*--source/);
	});
});
