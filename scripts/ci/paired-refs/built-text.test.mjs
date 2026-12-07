import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const BUILT_TEXT = new URL('./built-text.mjs', import.meta.url).href;
const KINDS = ['literal', 'placed', 'parsed', 'linked'];

// V8 serves an identical `new Function` source from one compilation, whose
// functions share one feedback vector, so a kind's loops see only that kind's
// leaves only when each kind's loops come from a script of their own.
test('each kind of leaf gets its loops from a script of its own', () => {
	const probe = `import { kindLoops } from ${JSON.stringify(BUILT_TEXT)};
const kinds = ${JSON.stringify(KINDS)};
console.log(JSON.stringify(kinds.map((kind) => %FunctionGetScriptId(kindLoops(kind).again))));`;
	const run = spawnSync(process.execPath, ['--allow-natives-syntax', '--input-type=module', '-e', probe], { encoding: 'utf8' });
	assert.equal(run.status, 0, run.stderr);
	const scripts = JSON.parse(run.stdout);
	assert.equal(new Set(scripts).size, KINDS.length, `the kinds' again loops come from scripts ${scripts.join(', ')}`);
});
