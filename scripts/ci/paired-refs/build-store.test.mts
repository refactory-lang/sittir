import assert from 'node:assert/strict';
import test from 'node:test';
import { fromInbox, readScopes, uploadable, writableLabel, writeScope, type StoreContext } from './build-store.mts';

const LABEL = 'rust-release-linux-arm64-0123456789abcdef0123456789abcdef';
const masterPush: StoreContext = { eventName: 'push', ref: 'refs/heads/master', sha: 'a'.repeat(40), pullRequestHead: undefined };
const pullRequest: StoreContext = { eventName: 'pull_request', ref: 'refs/pull/7/merge', sha: 'b'.repeat(40), pullRequestHead: 'c'.repeat(40) };
const dispatch: StoreContext = { eventName: 'workflow_dispatch', ref: 'refs/heads/feat/x', sha: 'd'.repeat(40), pullRequestHead: undefined };
const local: StoreContext = { eventName: undefined, ref: undefined, sha: undefined, pullRequestHead: undefined };

test("only a push to master writes master's label space", () => {
	assert.equal(writeScope(masterPush), '');
	assert.equal(writableLabel(LABEL, masterPush), LABEL);
	for (const run of [pullRequest, dispatch, { ...masterPush, eventName: 'workflow_dispatch' }, { ...dispatch, ref: 'refs/heads/master' }])
		assert.throws(() => writableLabel(LABEL, run), /only a push to master writes master's bundles/);
});

test("any other run writes under its head's ref- prefix: a pull request's head, else the run's commit", () => {
	assert.equal(writeScope(pullRequest), `ref-${'c'.repeat(40)}-`);
	assert.equal(writeScope(dispatch), `ref-${'d'.repeat(40)}-`);
	assert.equal(writableLabel(writeScope(pullRequest) + LABEL, pullRequest), `ref-${'c'.repeat(40)}-${LABEL}`);
	assert.throws(() => writeScope(local), /stored only from a GitHub run/);
});

test("a run reads its own head's bundles first, then master's", () => {
	assert.deepEqual(readScopes(pullRequest), [`ref-${'c'.repeat(40)}-`, '']);
	assert.deepEqual(readScopes(dispatch), [`ref-${'d'.repeat(40)}-`, '']);
	assert.deepEqual(readScopes(masterPush), ['']);
	assert.deepEqual(readScopes(local), ['']);
});

test("a run writes under its own head's prefix alone, not another head's", () => {
	assert.throws(() => writableLabel(`ref-${'e'.repeat(40)}-${LABEL}`, dispatch), /only a push to master writes master's bundles/);
	assert.throws(() => writableLabel(`ref-${'d'.repeat(40)}-`, dispatch), /names no bundle/);
});

test('the store uploads every bundle of an outbox under the run\'s own prefix, each as its archive and its manifest', () => {
	const scoped = `ref-${'d'.repeat(40)}-${LABEL}`;
	const compiled = `ref-${'d'.repeat(40)}-compiled-linux-arm64-node26-12-0-${'f'.repeat(32)}`;
	assert.deepEqual(uploadable([`${scoped}.tar.gz`, `${scoped}.manifest.json`, `${compiled}.manifest.json`, `${compiled}.tar.gz`], dispatch), [compiled, scoped]);
	assert.deepEqual(uploadable([], dispatch), []);
});

test('the store refuses the whole outbox for one bundle outside the run\'s prefix, a lone half or a stray file', () => {
	const scoped = `ref-${'d'.repeat(40)}-${LABEL}`;
	const pair = [`${scoped}.tar.gz`, `${scoped}.manifest.json`];
	assert.throws(() => uploadable([...pair, `${LABEL}.tar.gz`, `${LABEL}.manifest.json`], dispatch), /only a push to master writes master's bundles/);
	assert.throws(() => uploadable([...pair, `ref-${'e'.repeat(40)}-${LABEL}.tar.gz`, `ref-${'e'.repeat(40)}-${LABEL}.manifest.json`], dispatch), /only a push to master/);
	assert.throws(() => uploadable([`${scoped}.tar.gz`], dispatch), /lacks its manifest/);
	assert.throws(() => uploadable([`${scoped}.manifest.json`], dispatch), /lacks its archive/);
	assert.throws(() => uploadable([...pair, 'notes.txt'], dispatch), /notes.txt is no bundle/);
});

test("a run restores from its own earlier jobs' outbox only what it wrote under its own prefix", () => {
	assert.equal(fromInbox(`ref-${'d'.repeat(40)}-${LABEL}`, dispatch), true);
	assert.equal(fromInbox(LABEL, dispatch), false);
	assert.equal(fromInbox(`ref-${'e'.repeat(40)}-${LABEL}`, dispatch), false);
	assert.equal(fromInbox(LABEL, masterPush), false);
	assert.equal(fromInbox(LABEL, local), false);
});
