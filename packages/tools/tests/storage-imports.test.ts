import { join } from 'node:path';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackageDir } from '@semmetree/codegen/grammars';

async function loadedBy(grammar: string, entry: string): Promise<readonly string[]> {
	const src = join(grammarPackageDir(grammar), 'src');
	const { metafile } = await build({ entryPoints: [entry], absWorkingDir: src, bundle: true, write: false, metafile: true, format: 'esm', packages: 'external', logLevel: 'silent' });
	return Object.keys(metafile.inputs);
}

describe.each(allGrammars())('the storage modules of %s', (grammar) => {
	it('arena storage loads nothing of object storage', async () => {
		const loaded = await loadedBy(grammar, 'records/read.ts');
		expect(loaded).toContain('records/views.ts');
		expect(loaded.filter((file) => file.startsWith('objects/'))).toEqual([]);
	});

	it('object storage loads nothing of arena storage', async () => {
		const loaded = await loadedBy(grammar, 'objects/read.ts');
		expect(loaded).toContain('objects/views.ts');
		expect(loaded.filter((file) => file.startsWith('records/'))).toEqual([]);
	});

	it.each(['factories/raw.ts', 'factories/setters.ts', 'factories/coerce.ts', 'draft/build.ts', 'ir.ts', 'ir-strict.ts'])('%s, which either storage loads, loads neither', async (entry) => {
		expect((await loadedBy(grammar, entry)).filter((file) => file.startsWith('objects/') || file.startsWith('records/'))).toEqual([]);
	});

	it.each(['records/views.ts', 'records/build.ts', 'objects/views.ts', 'objects/build.ts'])('%s loads no read module', async (entry) => {
		expect((await loadedBy(grammar, entry)).filter((file) => file === 'objects/read.ts' || file === 'records/read.ts')).toEqual([]);
	});
});
