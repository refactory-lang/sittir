import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { upstreamLanguageOf } from '../generated-metadata.ts';
import { grammarPackage, semmetreeDirOf, upstreamWasmOf } from '../../grammars.ts';

describe("upstream's parser, which judges a grammar's rejected-syntax witnesses", () => {
	const typescript = grammarPackage('typescript');
	const dir = mkdtempSync(join(tmpdir(), 'semmetree-upstream-language-'));
	afterAll(() => rmSync(dir, { recursive: true, force: true }));

	it("loads typescript's committed upstream.wasm, whose bytes its record names", async () => {
		await expect(upstreamLanguageOf(typescript)).resolves.toHaveProperty('language');
	});

	it("refuses typescript's record beside another grammar's wasm", async () => {
		mkdirSync(semmetreeDirOf({ dir }), { recursive: true });
		copyFileSync(join(semmetreeDirOf(typescript), 'upstream.json'), join(semmetreeDirOf({ dir }), 'upstream.json'));
		copyFileSync(upstreamWasmOf(grammarPackage('scm')), upstreamWasmOf({ dir }));
		await expect(upstreamLanguageOf({ dir, name: 'typescript' })).rejects.toThrow(/bytes are not the ones upstream\.json records/);
	});

	it('refuses a package whose upstream.wasm is absent, naming the gen command', async () => {
		const empty = mkdtempSync(join(tmpdir(), 'semmetree-upstream-absent-'));
		try {
			await expect(upstreamLanguageOf({ dir: empty, name: 'typescript' })).rejects.toThrow(/semmetree gen --grammar typescript --all/);
		} finally {
			rmSync(empty, { recursive: true, force: true });
		}
	});
});
