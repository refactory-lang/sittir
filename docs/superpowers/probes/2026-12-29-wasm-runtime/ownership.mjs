import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { initialize, getActiveBackend } from './loader.mjs';

const [root, out] = process.argv.slice(2);
assert.equal(typeof global.gc, 'function', 'pass --expose-gc');
const { RENDER_MODULE_HASH } = await import(resolve(root, 'packages/regex/dist/hash.js'));
const { memory } = await initialize(await readFile(resolve(out, 'regex.wasm')), RENDER_MODULE_HASH);
const { native } = getActiveBackend();
const addon = createRequire(import.meta.url)(resolve(root, 'packages/regex/native/index.cjs'));

function open(binding) {
  if (binding.SemmetreeEngine) {
    const engine = new binding.SemmetreeEngine();
    return { handle: engine.handle, dispose: () => engine.dispose() };
  }
  const handle = binding.createEngine();
  return { handle, dispose: () => binding.dispose(handle) };
}

function retain(words, marker) {
  const sub = words.subarray(2, 3);
  const direct = new Uint32Array(words.buffer, words.byteOffset + 8, 1);
  sub[0] = marker;
  assert.equal(direct[0], marker);
  return { parent: new WeakRef(words), sub, direct, marker };
}

function detached(...aliases) {
  for (const alias of aliases) {
    assert.equal(alias.byteLength, 0);
    assert.equal(alias[0], undefined);
    alias[0] = 42;
    assert.equal(alias[0], undefined);
  }
}

for (const binding of [addon, native]) {
  const engine = open(binding);
  const { handle } = engine;
  const held = retain(binding.arenaWords(handle, 128, true).data, 0x51525354);
  const other = open(binding);
  let previous;
  let told = 0;
  for (let pass = 0; pass < 8; pass++) {
    // Let the original typed array die while both kinds of alias survive.
    await setImmediate();
    global.gc();
    await setImmediate();
    if (pass === 1 && binding === native) memory.grow(1);
    // Replacing the empty open chunk frees it inside the same engine.
    const next = binding.arenaWords(other.handle, 128, false, told);
    assert.deepEqual(next.freed, previous ? [previous.chunk] : []);
    told += next.freed.length;
    assert.equal(next.data[2], 0, 'reused storage must be zeroed');
    const aliases = retain(next.data, 0x71727374 + pass);
    if (previous) {
      assert.notEqual(previous.allocation, next.allocation);
      // The pooled native API may retain its internal buffer after notification.
      if (binding === native || binding.SemmetreeEngine) {
        detached(previous.sub, previous.direct, previous.meta);
        assert.equal(aliases.direct[0], aliases.marker, 'stale write reached a new chunk');
      }
    }
    previous = { ...aliases, chunk: next.chunk, allocation: next.allocation, meta: next.meta };
    assert.equal(held.sub[0], held.marker, 'release crossed engine boundaries');
    assert.equal(held.direct[0], held.marker);
    if (pass === 1 && binding === native) {
      assert.notEqual(held.sub.buffer, memory.buffer);
      assert.ok(new Uint32Array(memory.buffer).includes(held.marker), 'JS edit missing from Wasm memory');
    }
  }
  assert.equal(held.parent.deref(), undefined, 'initial view still reachable');
  other.dispose();
  detached(previous.sub, previous.direct, previous.meta);
  assert.equal(held.sub[0], held.marker);
  engine.dispose();
  detached(held.sub, held.direct);
  assert.throws(() => binding.arenaWords(handle, 128, true), /released|disposed/);
}
console.log('Native and Wasm ownership, growth, GC, live reuse and disposal passed');
