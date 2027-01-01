import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { REPO_ROOT } from '@semmetree/codegen/grammars';

export interface RepoTree {
	readonly label: string;
	readonly directory?: string;
	read(path: string): Uint8Array;
}

const git = (args: readonly string[]): Buffer => execFileSync('git', [...args], { cwd: REPO_ROOT, maxBuffer: 1 << 28 });

export function repoTreeNamed(name?: string): RepoTree {
	const directory = name === undefined ? REPO_ROOT : resolve(name);
	if (name === undefined || existsSync(join(directory, '.git'))) {
		return { label: name === undefined ? 'this checkout' : directory, directory, read: (path) => new Uint8Array(readFileSync(join(directory, path))) };
	}
	const commit = git(['rev-parse', '--verify', `${name}^{commit}`]).toString().trim();
	return { label: `${name} (${commit.slice(0, 9)})`, read: (path) => new Uint8Array(git(['show', `${commit}:${path}`])) };
}
