import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');

it('writes a declaration for every export the portability pins name', () => {
	const scratch = mkdtempSync(join(tmpdir(), 'declarations-'));
	const config = join(scratch, 'tsconfig.json');
	writeFileSync(
		config,
		JSON.stringify({
			extends: join(REPO_ROOT, 'packages/rust/tsconfig.json'),
			compilerOptions: { noEmit: false, declaration: true, declarationMap: false, emitDeclarationOnly: true, incremental: false, composite: false, rootDir: REPO_ROOT, outDir: join(scratch, 'out'), typeRoots: [join(REPO_ROOT, 'node_modules/@types')] },
			files: [join(REPO_ROOT, 'packages/rust/tests/declaration-portability.test-d.ts')],
			include: [],
			references: []
		})
	);
	const { stdout, stderr, status } = spawnSync(join(REPO_ROOT, 'node_modules/.bin/tsrs'), ['-p', config], { cwd: REPO_ROOT, encoding: 'utf8' });
	expect([status, stdout, stderr]).toEqual([0, '', '']);
}, 120_000);
