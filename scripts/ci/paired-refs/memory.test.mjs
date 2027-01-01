import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KINDS } from '../../../packages/tools/src/profile/paired-kinds.ts';
import { workerFlags } from '../../../packages/tools/src/profile/paired-launch.ts';
import { retainedPopulation } from './construction-cases.mjs';
import { heldTrees, settle } from './held-trees.mjs';

test('only Node byte workers retain bytecode, even when a timing worker forces GC', () => {
  const memory = ['memory', 'held-read', 'held-unread', 'held-dropped', 'rebuilt-flat', 'rebuilt-nested', 'library'];
  for (const kind of [...Object.keys(KINDS), undefined]) {
    assert.deepEqual(workerFlags(kind, false), memory.includes(kind) ? ['--expose-gc', '--no-flush-bytecode'] : ['--expose-gc'], kind);
    assert.deepEqual(workerFlags(kind, true), [], kind);
  }
});

test('both readings follow three collections and finalizer turns, with roots kept through the reading', async (t) => {
  const events = [];
  const before = globalThis.gc;
  t.after(() => { if (before) globalThis.gc = before; else delete globalThis.gc; });
  globalThis.gc = () => events.push('gc');
  t.mock.method(globalThis, 'setTimeout', (resume, ms) => { events.push(ms); queueMicrotask(resume); });
  t.mock.method(process, 'memoryUsage', () => {
    events.push('read');
    return { heapUsed: 10, external: events.length, rss: 20 };
  });
  const reading = ['gc', 50, 'gc', 50, 'gc', 50, 'read'];
  const held = await heldTrees({ parse: () => ({}) }, [{ source: 'fn f() {}' }], 'unread');
  assert.deepEqual(events, [...reading, ...reading]);
  assert.equal(held.delta.external, 7);
  held.release();
  events.length = 0;
  const retained = await retainedPopulation({
    build: (n) => ({ roots: Array(n) }),
    rendered: (roots) => { assert.equal(events.at(-1), 'read'); return roots; }
  });
  assert.deepEqual(events, [...reading, ...reading]);
  assert.equal(retained.sink, 32_000);
  assert.equal(retained.sample.delta.external, 7);
  events.length = 0;
  await settle(2);
  assert.deepEqual(events, ['gc', 50, 'gc', 50]);
});

test('Bun forces synchronous GC without a V8 global', async (t) => {
  const before = globalThis.Bun;
  t.after(() => { if (before) globalThis.Bun = before; else delete globalThis.Bun; });
  const calls = [];
  globalThis.Bun = { gc: (sync) => calls.push(sync) };
  await settle();
  assert.deepEqual(calls, [true, true, true]);
});
