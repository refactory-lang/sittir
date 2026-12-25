import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '@sittir/codegen/grammars';
import { readVocabulary } from '@sittir/codegen/bindings';

const VOCABULARY = join(REPO_ROOT, 'packages/types/src/vocabulary');
const TYPES_PER_KIND = 400;

function typesOf(file: string): number {
	const dir = mkdtempSync(join(tmpdir(), 'sittir-type-count-'));
	try {
		const compilerOptions = { strict: true, noEmit: true, allowImportingTsExtensions: true, target: 'esnext', lib: ['esnext'], module: 'esnext', moduleResolution: 'bundler', skipLibCheck: true, types: [] };
		writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: [file] }));
		const tsc = join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin/tsc');
		const { status, stdout } = spawnSync(process.execPath, [tsc, '-p', dir, '--singleThreaded', '--extendedDiagnostics', '--pretty', 'false'], { encoding: 'utf8', cwd: REPO_ROOT });
		const types = /^Types:\s+(\d+)$/m.exec(stdout)?.[1];
		if (status !== 0 || types === undefined) throw new Error(`the vocabulary does not compile: ${stdout.slice(0, 500)}`);
		return Number(types);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

describe("the vocabulary's types", () => {
	it('stay in proportion to its kinds, since every program that imports a language checks them all', async () => {
		const { kinds } = await readVocabulary(VOCABULARY);
		expect(typesOf(join(VOCABULARY, 'index.ts')) / kinds.size).toBeLessThan(TYPES_PER_KIND);
	}, 120_000);
});
