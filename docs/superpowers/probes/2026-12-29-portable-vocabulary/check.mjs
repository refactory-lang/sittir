import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../..');
const types = 'packages/types';
const tsc = createRequire(join(root, types, 'package.json')).resolve('typescript/bin/tsc');
const work = mkdtempSync(join(tmpdir(), 'sittir-vocabulary-'));
const copy = (source, dest) => {
	const target = join(work, dest);
	mkdirSync(dirname(target), { recursive: true });
	cpSync(source, target, { recursive: true });
};

try {
	for (const path of [
		'docs/glossary/packages-types-src.md',
		'packages/types/package.json',
		'packages/types/src',
		'packages/types/tests/vocabulary-consumers.test-d.ts',
		'packages/typescript/bindings.scm',
		'packages/typescript/tests/build-input.portable.test-d.ts',
		'packages/typescript/tests/portable-compiler-names.test.ts'
	]) {
		copy(join(root, path), path);
	}
	for (const path of ['node_modules', 'packages/types/node_modules']) {
		if (existsSync(join(root, path))) symlinkSync(join(root, path), join(work, path), 'junction');
	}
	execFileSync('git', ['apply', '--whitespace=error-all', join(here, 'owners.patch')], { cwd: work, stdio: 'inherit' });
	copy(join(here, 'read'), 'packages/types/src/vocabulary/read');
	copy(join(here, 'vocabulary-read-fields.test-d.ts'), 'packages/types/tests/vocabulary-read-fields.test-d.ts');
	const cfg = {
		compilerOptions: {
			module: 'nodenext',
			noEmit: true,
			strict: true,
			noUncheckedIndexedAccess: true,
			allowImportingTsExtensions: true,
			verbatimModuleSyntax: true,
			isolatedModules: true,
			skipLibCheck: true,
			types: []
		},
		include: ['packages/types/src/vocabulary/**/*.ts', 'packages/types/tests/*.test-d.ts']
	};
	writeFileSync(join(work, 'tsconfig.json'), JSON.stringify(cfg));
	execFileSync(process.execPath, [tsc, '-p', 'tsconfig.json'], { cwd: work, stdio: 'inherit' });
	console.log('The vocabulary patch applies and the proposed fields pass the consumer and declaration checks.');
} finally {
	rmSync(work, { recursive: true, force: true });
}
