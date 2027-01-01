import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '@semmetree/codegen/grammars';
import { readVocabulary } from '@semmetree/codegen/bindings';
import { parseTypeCheckDiagnostics, tsrsOutput } from '../../../codegen/src/typecheck.ts';

const VOCABULARY = join(REPO_ROOT, 'packages/types/src/vocabulary');
const TYPES_PER_KIND = 1_000;

function typesOf(file: string): number {
	const dir = mkdtempSync(join(tmpdir(), 'semmetree-type-count-'));
	try {
		const compilerOptions = { strict: true, noEmit: true, allowImportingTsExtensions: true, target: 'esnext', lib: ['esnext'], module: 'esnext', moduleResolution: 'bundler', skipLibCheck: true, types: [] };
		writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: [file] }));
		const output = tsrsOutput(['-p', dir, '--singleThreaded', '--extendedDiagnostics'], REPO_ROOT);
		const types = /^Types:\s+(\d+)$/m.exec(output)?.[1];
		if (parseTypeCheckDiagnostics(output).length > 0 || types === undefined) throw new Error(`the vocabulary does not compile: ${output.slice(0, 500)}`);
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
