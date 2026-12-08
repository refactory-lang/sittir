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

function resolveIn(masterChange, candidates = '') {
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
		const env = { ...process.env, FEATURE_REF: 'feature', MASTER_REF: 'master', PROFILE: 'release', ARENA: 'true', CANDIDATES: candidates, BUILD_PATH: '' };
		const run = spawnSync('bash', [RESOLVE, out], { cwd: repo, encoding: 'utf8', env });
		return run.status === 0 ? { refs: JSON.parse(readFileSync(join(out, 'refs.json'), 'utf8')), stderr: run.stderr } : { refs: undefined, stderr: run.stderr };
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

function refsAfter(masterChange) {
	const { refs, stderr } = resolveIn(masterChange);
	assert.ok(refs, stderr);
	return refs;
}

test("base's code equals master's when master changes only docs/ and .claude/", () => {
	assert.equal(refsAfter({ 'docs/a.md': 'b\n', '.claude/notes.md': 'n\n' }).baseCodeEqualsMaster, true);
});

test("base's code differs from master's when master changes anything outside docs/ and .claude/", () => {
	assert.equal(refsAfter({ 'docs/a.md': 'b\n', 'docs-site/a.md': 'b\n' }).baseCodeEqualsMaster, false);
});

test("refuses a candidate whose name is another tree's followed by a hyphen, feature, base and master among them, since that tree's store scope would hold its labels", () => {
	for (const [candidates, refused, tree] of [
		['split=feature split-two=feature', 'split-two', 'split'],
		['feature-compiled=feature', 'feature-compiled', 'feature'],
		['base-python=feature', 'base-python', 'base'],
		['master-x=feature', 'master-x', 'master']
	]) {
		const { refs, stderr } = resolveIn({ 'docs/a.md': 'b\n' }, candidates);
		assert.equal(refs, undefined, candidates);
		assert.match(stderr, new RegExp(`candidate ${refused}: its name continues ${tree}'s`));
	}
	assert.ok(resolveIn({ 'docs/a.md': 'b\n' }, 'split=feature splits=feature features=feature').refs);
});
