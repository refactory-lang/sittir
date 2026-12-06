import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const MiB = 2 ** 20;

function capped(script, cap) {
	const python = [
		'import json, subprocess, sys',
		`sys.path.insert(0, ${JSON.stringify(HERE)})`,
		'from rss_cap import run_capped',
		`run = run_capped(['node', '-e', ${JSON.stringify(script)}], ${cap}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)`,
		'print(json.dumps({"returncode": run.returncode, "peak": run.peak, "killedAt": run.killed_at}))'
	].join('\n');
	const { status, stdout, stderr } = spawnSync('python3', ['-c', python], { encoding: 'utf8' });
	assert.equal(status, 0, stderr);
	return JSON.parse(stdout);
}

test('a worker whose resident set passes the cap is killed, with the size it reached', () => {
	const run = capped('const held = []; for (let i = 0; i < 128; i++) held.push(Buffer.alloc(16 * 2 ** 20, 1));', 256 * MiB);
	assert.ok(run.killedAt !== null, `ran to exit ${run.returncode} with a peak of ${run.peak / MiB} MiB`);
	assert.ok(run.killedAt > 256 * MiB, `killed at ${run.killedAt / MiB} MiB`);
	assert.notEqual(run.returncode, 0);
});

test('a worker under the cap runs to its own exit, with its peak', () => {
	const run = capped('const held = Buffer.alloc(64 * 2 ** 20, 1); setTimeout(() => process.exit(held.length > 0 ? 3 : 4), 400);', 1024 * MiB);
	assert.equal(run.killedAt, null);
	assert.equal(run.returncode, 3);
	assert.ok(run.peak > 64 * MiB, `peak ${run.peak / MiB} MiB`);
});
