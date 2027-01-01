// Run with Node from the root of a built Sittir checkout, with its release Rust addon.
// Only the benchmark worker's in-memory flag changes. No files in the measured tree change.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const load = path => import(pathToFileURL(resolve(path)));
const { default: rust } = await load('packages/rust/dist/index.js');
const { publication } = await load('packages/common/dist/built-arena.js');
const { arenaRefOf } = await load('packages/common/dist/built-ref.js');
const { getActiveBackend } = await load('packages/rust/dist/backend.js');
const { updatedLists } = await load('scripts/ci/paired-refs/update-in-place.mjs');
const backend = getActiveBackend();
assert.equal(backend.name, 'native', backend.reason);
const { native } = backend;
assert.equal(publication.on, false);
const tick = () => new Promise(resolve => setImmediate(resolve));
function render(engine, root) {
  const result = engine.render(root);
  try { return result.toString(); }
  finally { result[Symbol.dispose]?.(); }
}
const item = name => `fn ${name}(a: A) -> R {\n    a();\n    b + 1;\n}\n`;
const query = (engine, root) => [...root.$query().$descendants.ofType(engine.kinds.FunctionItem).where(c => c.name.eq('x'))];

for (const on of [false,true]) {
  const stats = {};
  for (const name of ['arenaDrain','arenaFinishMoves','arenaMoveToOutput','arenaRelease','arenaPublish','readEntryText']) {
    const fn = native[name];
    if (fn && !on) native[name] = (...args) => { stats[name] = (stats[name] || 0) + 1; return fn(...args); };
  }
  publication.on = on;
  const engine = await rust.createEngine({ nodeStorage:'arena' });
  const root = engine.parse(Array.from({length:800},(_,i)=>item('f'+i)).join('\n'));
  const { arena } = arenaRefOf(root);
  root.statements()[400].$update(d => void(d.name='x'));
  const text = render(engine,root);
  assert.equal(arena.publications, Number(on));
  console.log('SMOKE',on,text.length,root.statements()[400].name().$text(),query(engine,root).length,engine.diagnostics.buildProfile);
  engine.release(root);
  console.log('FLUSH',engine.diagnostics.arenaMemory());
  for(let i=0;i<64;i++) await tick();
  console.log('DONE',stats,engine.diagnostics.arenaMemory());
  engine[Symbol.dispose]();
  publication.on = false;
}
