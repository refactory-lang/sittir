// Run with Node from the root of a built Sittir checkout, with its release Rust addon.
// Only the benchmark worker's in-memory flag changes. No files in the measured tree change.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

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

// Each worker loads the same native build, selecting one flag for the whole process.
// The existing January harness is run before installing any instrumentation.
const args = process.argv.slice(2);
if (args[0] !== 'worker') {
  const pairs = Number(args[0] ?? 10);
  assert.ok(Number.isInteger(pairs) && pairs > 0);
  for (let p = 0; p < pairs; p++) {
    let oracle;
    for (const on of p % 2 === 0 ? [false, true] : [true, false]) {
      const child = spawnSync(process.execPath, [
        ...process.execArgv, fileURLToPath(import.meta.url), 'worker', String(p), String(+on)
      ], { encoding: 'utf8' });
      if (child.status !== 0) {
        console.error(child.stdout, child.stderr);
        throw child.error ?? Error('worker failed ' + child.status);
      }
      const samples = child.stdout.split('\n').filter(l => l.startsWith('ENGINE '));
      assert.equal(samples.length, 2);
      const digest = samples.map(l => JSON.parse(l.slice(7)).digest);
      if (oracle) assert.deepEqual(digest, oracle);
      oracle = digest;
      for (const row of samples) console.log(row);
    }
  }
  console.log('ENGINE_OK', pairs);
} else {
  publication.on = args[2] === '1';
  try { await worker(Number(args[1])); }
  finally { publication.on = false; }
}

async function open() {
  const engine = await rust.createEngine({nodeStorage: 'arena'});
  assert.equal(engine.diagnostics.buildProfile, 'release');
  return engine;
}

async function worker(pair) {
  const on = publication.on;
  const harness = await open();
  const jan = new Map();
  try {
    for (const n of [800,6400]) {
      const { steps, sha256 } = await updatedLists(harness).timed(n);
      const { printOnlyRenameMs, printOnlyRenameAgainMs, reverseAfterPrintMs, twoBlocksRoundsMs } = steps;
      jan.set(n, { pair, on, n, digest:sha256, janPrint:printOnlyRenameMs, janRepeat:printOnlyRenameAgainMs,
        janReverse:reverseAfterPrintMs, janAlternate:twoBlocksRoundsMs/10 });
    }
  } finally { harness[Symbol.dispose](); }

  // Capture the actual scheduled native calls. Never call arenaDrain manually.
  // Timings are inclusive. Instrumented calls are subintervals, not extra work.
  let stage, stats;
  const add = (key, x) => { stats[key] = (stats[key] ?? 0) + x; };
  const clock = () => performance.now();
  const original = {};
  for (const [key, tag] of Object.entries({
    arenaDrain:'Drain', arenaFinishMoves:'Finish', arenaMoveToOutput:'Move',
    arenaRelease:'NativeRelease', arenaPublish:'Publish', readEntryText:'Decode'
  })) {
    const fn = native[key];
    assert.equal(typeof fn,'function', key);
    original[key] = fn;
    native[key] = function(...a) {
      if (stage === undefined) return fn(...a);
      const label = stage + tag;
      if (tag === 'Decode') { add(label+'Calls',1); return fn(...a); }
      const start = clock();
      const value = fn(...a);
      const elapsed = clock()-start;
      add(label,elapsed);
      add(label+'Calls',1);
      if (tag === 'Drain') {
        assert.equal(a[1],16384);
        stats[label+'Max'] = Math.max(stats[label+'Max'] ?? 0, elapsed);
        stats[label+'More'] = Number(value.more);
      }
      if (tag === 'Move') add(label+'Roots',a[4].length);
      return value;
    };
  }

  function measure(key, op) {
    stage = key;
    const start = clock();
    try { return op(); }
    finally { add(key,clock()-start); stage = undefined; }
  }
  async function drain(key) {
    stage = key;
    const start = clock();
    let last = 0, quiet = 0;
    for (let i=0; i<256; ++i) {
      await tick();
      const count = stats[key+'DrainCalls'] ?? 0;
      if (last !== count) {
        last = count;
        quiet = 0;
        stats[key+'ToLast'] = clock() - start;
      } else if (++quiet >= 2) {
        assert.equal(stats[key+'DrainMore'] ?? 0, 0);
        stage = undefined;
        return;
      }
    }
    throw Error('cleanup failed to quiesce');
  }
  function scan(names) {
    let sum = 0;
    for (let i=0; i<names.length; i++) {
      const raw = names[i].$text();
      sum += raw.length + raw.charCodeAt(raw.length-1);
    }
    return sum;
  }
  function read(engine, root, prefix, expected) {
    const names = measure(prefix+'Views', () => Array.from(root.statements(), f => f.name()));
    assert.equal(names.length, expected.length);
    const first = measure(prefix+'Read',()=>scan(names));
    const next = measure(prefix+'ReadAgain',()=>scan(names));
    assert.equal(first, next);
    for (let i=0;i<names.length;++i) assert.equal(names[i].$text(),expected[i]);
  }
  function lookup(engine, root, key) {
    const hit = measure(key,()=>query(engine,root));
    assert.equal(hit.length,1);
    assert.equal(hit[0].name().$text(),'x');
  }
  async function retire(engine, root, prefix) {
    const start = clock();
    measure(prefix+'Release',()=>engine.release(root));
    // This crosses the pending native batch before stopping the clock.
    const memory = measure(prefix+'Fence',()=>engine.diagnostics.arenaMemory());
    stats[prefix+'ReleaseThroughFence'] = clock()-start;
    stats[prefix+'Live'] = memory.live;
    await drain(prefix+'After');
    assert.equal(engine.diagnostics.arenaMemory().live, 0);
    assert.equal(memory.live,0);
  }

  // Each scenario starts with a fresh engine so that no read, query or retirement
  // can quietly pay another scenario's deferred work. Only one operation follows
  // the first print before the first event-loop turn.
  async function scenario(n, which) {
    const engine = await open();
    const originalNames = Array.from({length:n}, (_,i)=>'f'+i);
    const source = originalNames.map(item).join('\n');
    const expected = originalNames.slice();
    expected[n>>1] = 'x';
    const printed = expected.map(item).join('\n');
    const prefix = which;
    try {
      const root = measure(prefix+'Parse',()=>engine.parse(which==='fresh' ? printed : source));
      if (which==='fresh') {
        read(engine,root,prefix,expected);
        lookup(engine,root,'freshQuery');
      } else {
        const { arena } = arenaRefOf(root);
        const prior = arena.publications;
        const held = root.statements()[n>>1];
        const begin = clock();
        measure(prefix+'Edit',()=>held.$update(d=>void (d.name='x')));
        const result = measure(prefix+'Print',()=>render(engine,root));
        stats[prefix+'EditAndPrint'] = clock()-begin;
        assert.equal(arena.publications-prior, Number(on));
        assert.equal(result,printed);
        if (which.startsWith('gap')) {
          // A fresh tree for each print count. Pay scheduled work before
          // the next print or release. Deliberate wait time is kept separate.
          await drain(which+'Idle');
          const times = Number(which.slice(3));
          for (let i=1;i<times;++i) {
            const next = measure(which+'Again'+i,()=>render(engine,root));
            assert.equal(next,printed);
            await drain(which+'Pause'+i);
          }
        } else if (which==='now') {
          // Release below without waiting or reading again.
        } else if (which==='repeat') {
          assert.equal(measure('again',()=>render(engine,root)),printed);
        } else if (which==='pending') {
          read(engine,root,prefix,expected);
        } else if (which==='search') {
          lookup(engine,root,'query');
          lookup(engine,root,'queryAgain');
        } else if (which==='ready') {
          await drain('idle');
          read(engine,root,prefix,expected);
          lookup(engine,root,'readyQuery');
        } else if (which==='reverse') {
          measure('reverseList',()=>root.$update(d=>void d.statements.reverse()));
          assert.equal(root.statements()[0].name().$text(), expected[n-1]);
          assert.equal(root.statements()[n-1].name().$text(), expected[0]);
        } else if (which==='force') {
          measure('finishRoot',()=>arena.finishMoves(root));
          await drain('tail');
        }
      }
      await retire(engine,root,prefix);
    } finally { engine[Symbol.dispose](); }
  }

  try {
    const scenarios = ['now','repeat','pending','search','ready','force','fresh','reverse'];
    for (const n of [800,6400]) {
      stats = jan.get(n);
      const start = pair % scenarios.length;
      for (const which of [...scenarios.slice(start),...scenarios.slice(0,start)]) {
        global.gc?.();
        await tick();
        await scenario(n,which);
      }
      if (n === 6400) {
        for (let i=0;i<4;++i) {
          global.gc?.();
          await tick();
          await scenario(n,'gap'+(1+((pair+i)%4)));
        }
      }
      assert.equal(stats.nowPrintMoveCalls ?? 0, Number(on));
      assert.ok(!on || stats.idleDrainCalls>0);
      assert.ok(!on || stats.finishRootFinishCalls>0);
      assert.ok(stats.nowFenceNativeReleaseCalls || stats.nowReleaseNativeReleaseCalls, 'release never crossed');
      console.log('ENGINE '+JSON.stringify(stats, (_,v) => typeof v==='number' ? Math.round(v*1e6)/1e6 : v));
    }
  } finally { Object.assign(native,original); }
}
