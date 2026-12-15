import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '@sittir/codegen/grammars';

const bundled = async (entry: string): Promise<string> => {
	const { outputFiles } = await build({
		stdin: { contents: entry, resolveDir: REPO_ROOT, loader: 'ts' },
		bundle: true,
		write: false,
		format: 'esm',
		platform: 'node',
		treeShaking: true,
		logLevel: 'silent',
		external: ['node:*', '*.node', '*.cjs']
	});
	return outputFiles[0]!.text;
};

describe.each(['python', 'typescript'])('the generated %s reader', (grammar) => {
	const module = join(REPO_ROOT, 'packages', grammar, 'src/portable/project.ts');

	it('is dropped from a bundle that never calls project', async () => {
		const text = await bundled(`import { project } from ${JSON.stringify(module)};\nexport const unused = 1;\n`);
		expect(text).not.toMatch(/\$\d+ = \(node, held, placed/);
		expect(text).not.toContain('takeErred');
		expect(text).not.toContain('readNode');
		expect(text.length).toBeLessThan(2000);
	});

	it('keeps every arm in a bundle that calls project', async () => {
		const text = await bundled(`import { project } from ${JSON.stringify(module)};\nexport { project };\n`);
		expect(text).toMatch(/\$\d+ = \(node, held, placed/);
		expect(text).toContain('takeErred');
		expect(text).toContain('readNode');
	});
});

const UNCHECKED_CEILING = 5;

describe('the generated readers without type checking', () => {
	it('are no more than the ceiling, which may only fall', () => {
		const unchecked = ['python', 'typescript', 'rust', 'java', 'go'].filter((grammar) => readFileSync(join(REPO_ROOT, 'packages', grammar, 'src/portable/project.ts'), 'utf8').includes('// @ts-nocheck'));
		expect(unchecked.length).toBeLessThanOrEqual(UNCHECKED_CEILING);
	});
});
