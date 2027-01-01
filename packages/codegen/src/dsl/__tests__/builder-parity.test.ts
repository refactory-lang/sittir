import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runTreeSitterCliCapturing } from '../../transpile/tree-sitter-cli.ts';
import { evaluateDsl } from '../evaluate.ts';

const fixture = fileURLToPath(new URL('./fixtures/builder-parity/grammar.js', import.meta.url));

function generatedRules(): Record<string, unknown> {
	const dir = mkdtempSync(join(tmpdir(), 'semmetree-builder-parity-'));
	try {
		const run = runTreeSitterCliCapturing(['generate', '--no-parser', '--output', dir, fixture], dir);
		if (run.status !== 0) throw new Error(`tree-sitter generate failed: ${run.stderr}`);
		return (JSON.parse(readFileSync(join(dir, 'grammar.json'), 'utf8')) as { rules: Record<string, unknown> }).rules;
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

describe("semmetree's builders", () => {
	it("build every rule as tree-sitter's builders do, so layer code sees one representation in both runtimes", async () => {
		const evaluated = await evaluateDsl(fixture);
		expect(evaluated.rules).toEqual(generatedRules());
	});
});
