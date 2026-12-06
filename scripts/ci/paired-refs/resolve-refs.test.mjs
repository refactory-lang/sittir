import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const RESOLVE = fileURLToPath(new URL('./resolve-refs.sh', import.meta.url));
const IDENTITY = { GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.com' };

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...IDENTITY } }).trim();

function commit(repo, message, files) {
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(dirname(join(repo, path)), { recursive: true });
		writeFileSync(join(repo, path), text);
	}
	git(repo, 'add', '-A');
	git(repo, 'commit', '-q', '-m', message);
}

function refsAfter(masterChange) {
	const root = mkdtempSync(join(tmpdir(), 'resolve-refs-'));
	try {
		const repo = join(root, 'repo');
		mkdirSync(repo);
		git(repo, 'init', '-q', '-b', 'master');
		commit(repo, 'base', { 'packages/a.ts': 'a\n', 'docs/a.md': 'a\n' });
		git(repo, 'checkout', '-q', '-b', 'feature');
		commit(repo, 'feature', { 'packages/a.ts': 'b\n' });
		git(repo, 'checkout', '-q', 'master');
		commit(repo, 'master', masterChange);
		const out = join(root, 'out');
		const env = { ...process.env, FEATURE_REF: 'feature', MASTER_REF: 'master', PROFILE: 'release', ARENA: 'true', CANDIDATES: '', BUILD_PATH: '' };
		const run = spawnSync('bash', [RESOLVE, out], { cwd: repo, encoding: 'utf8', env });
		assert.equal(run.status, 0, run.stderr);
		return JSON.parse(readFileSync(join(out, 'refs.json'), 'utf8'));
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

test("base's code equals master's when master changes only docs/ and .claude/", () => {
	assert.equal(refsAfter({ 'docs/a.md': 'b\n', '.claude/notes.md': 'n\n' }).baseCodeEqualsMaster, true);
});

test("base's code differs from master's when master changes anything outside docs/ and .claude/", () => {
	assert.equal(refsAfter({ 'docs/a.md': 'b\n', 'docs-site/a.md': 'b\n' }).baseCodeEqualsMaster, false);
});
