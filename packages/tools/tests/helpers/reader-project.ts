import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPO_ROOT } from '@semmetree/codegen/grammars';

/** An empty project outside the workspace that depends on these packages, so a program in it compiles against their built declarations. `types` still resolves to its source, as its workspace exports say. The caller removes the project. */
export function readerProject(name: string, packages: readonly string[]): string {
	const project = mkdtempSync(join(tmpdir(), `${name}-`));
	mkdirSync(join(project, 'node_modules/@semmetree'), { recursive: true });
	for (const held of packages) symlinkSync(join(REPO_ROOT, 'packages', held), join(project, 'node_modules/@semmetree', held));
	const dependencies = Object.fromEntries(packages.map((held) => [`@semmetree/${held}`, '*']));
	writeFileSync(join(project, 'package.json'), JSON.stringify({ type: 'module', dependencies }));
	return project;
}
