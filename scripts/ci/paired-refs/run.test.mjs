import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const RUN = fileURLToPath(new URL('./run.py', import.meta.url));

// run.py over two versions of an empty tree, with a `node` on PATH that exits
// at once for a worker and hands any other command to this node: the receipts
// name every worker run.py chose, by phase and round, and no worker runs.
function receiptsOf(env) {
	const dir = mkdtempSync(join(tmpdir(), 'paired-refs-run-'));
	try {
		const node = join(dir, 'node');
		writeFileSync(node, `#!/bin/sh\ncase "$1" in --expose-gc) exit 0;; esac\nexec "${process.execPath}" "$@"\n`);
		chmodSync(node, 0o755);
		const run = spawnSync('python3', [RUN, join(dir, 'out'), `a=${dir}`, `b=${dir}@arena`], {
			encoding: 'utf8',
			env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, ROWS: '', ROUNDS: '', ...env }
		});
		assert.equal(run.status, 0, run.stderr);
		return JSON.parse(readFileSync(join(dir, 'out', 'receipts.json'), 'utf8'));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

const roundsByPhase = (receipts) => {
	const rounds = {};
	for (const { phase, round } of receipts) (rounds[phase] ??= new Set()).add(round);
	return Object.fromEntries(Object.entries(rounds).map(([phase, set]) => [phase, [...set].sort()]));
};

test('with no rows, every worker runs: five rounds of corpus, built, timing and list, three of memory and held', () => {
	const receipts = receiptsOf({});
	assert.deepEqual(roundsByPhase(receipts), { corpus: [0, 1, 2, 3, 4], built: [0, 1, 2, 3, 4], timing: [0, 1, 2, 3, 4], list: [0, 1, 2, 3, 4], memory: [0, 1, 2], held: [0, 1, 2] });
	assert.deepEqual([...new Set(receipts.map((receipt) => receipt.nodeStorage))], ['object', 'arena']);
});

test('ROUNDS names the rounds of every worker, and memory and held run no more than three', () => {
	assert.deepEqual(roundsByPhase(receiptsOf({ ROUNDS: '2' })), { corpus: [0, 1], built: [0, 1], timing: [0, 1], list: [0, 1], memory: [0, 1], held: [0, 1] });
	assert.deepEqual(roundsByPhase(receiptsOf({ ROUNDS: '4' })).memory, [0, 1, 2]);
});

test('rows run only the workers that time them', () => {
	assert.deepEqual(roundsByPhase(receiptsOf({ ROWS: 'builtTextRereadMs placedTextAgainMs construction:buildMs', ROUNDS: '3' })), { built: [0, 1, 2], timing: [0, 1, 2] });
	assert.deepEqual(roundsByPhase(receiptsOf({ ROWS: 'queryMs', ROUNDS: '1' })), { corpus: [0] });
	assert.deepEqual(roundsByPhase(receiptsOf({ ROWS: 'nonAsciiParsedQueryMs', ROUNDS: '1' })), { built: [0] });
});
