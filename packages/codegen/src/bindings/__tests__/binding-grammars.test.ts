import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

const probeDir = mkdtempSync(join(tmpdir(), 'semmetree-binding-grammars-'));
writeFileSync(join(probeDir, 'bindings.scm'), '(identifier) @identifier\n');

vi.mock('../../grammars.ts', async (original) => {
	const actual = await original<typeof import('../../grammars.ts')>();
	return {
		...actual,
		allGrammars: () => ['python', 'probe'],
		stableGrammars: () => ['python', 'regex'],
		grammarPackageDir: (grammar: string) => (grammar === 'probe' ? probeDir : actual.grammarPackageDir(grammar as never))
	};
});

const { bindingGrammars } = await import('../facts.ts');
const { hasPortableApi, portableGrammars } = await import('../module.ts');

afterAll(() => rmSync(probeDir, { recursive: true, force: true }));

describe('bindingGrammars', () => {
	it('names only the stable grammars that ship bindings, so an unstable grammar with bindings stays outside every gate', () => {
		expect(bindingGrammars()).toEqual(['python', 'regex']);
	});

	it('leaves out of the portable ones a grammar whose bindings only say what its kinds mean', async () => {
		expect(await portableGrammars()).toEqual(['python']);
	});

	it('goes by the root: a package that claims it has a portable API before its grammar.bindings.ts is written', async () => {
		expect(await hasPortableApi({ dir: probeDir })).toBe(false);
		writeFileSync(join(probeDir, 'bindings.scm'), '(source_file) @file\n');
		expect(await hasPortableApi({ dir: probeDir })).toBe(true);
	});
});
