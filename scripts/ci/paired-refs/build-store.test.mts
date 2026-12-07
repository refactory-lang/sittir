import assert from 'node:assert/strict';
import test from 'node:test';
import { readScopes, writableLabel, writeScope, type StoreContext } from './build-store.mts';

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
