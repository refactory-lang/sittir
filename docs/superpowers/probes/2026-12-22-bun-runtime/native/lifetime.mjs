import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isMainThread, Worker, workerData } from 'node:worker_threads'

const require = createRequire(import.meta.url)
const trials = 128
const runtime = process.versions.bun ? 'bun' : 'node'
const tick = () => new Promise(resolve => setImmediate(resolve))

function create(addon) {
  const bytes = new Uint8Array(addon.allocate())
  assert.equal(bytes.byteLength, 4096)
  assert.equal(bytes[0], 0)
  bytes[0] = 0xa5
  assert.equal(addon.borrow(), bytes.buffer)
}

async function collect() {
  for (let i = 0; i < 6; ++i) {
    await tick()
    if (runtime === 'bun') Bun.gc(true)
    else globalThis.gc()
  }
  await tick()
}

async function detach(addon) {
  const views = []
  for (let i = 0; i < trials; ++i) {
    create(addon)
    if (i === 0) await collect()
    const buffer = addon.borrow()
    const a = new Uint32Array(buffer)
    const b = new Uint8Array(buffer, 8, 32)
    assert.equal(a.length, 1024)
    assert.equal(b.length, 32)
    addon.retire()
    assert.equal(a.byteLength, 0)
    assert.equal(b.byteLength, 0)
    assert.equal(buffer.byteLength, 0)
    assert.throws(() => addon.borrow(), /unavailable/)
    views.push(a, b)
  }
  assert(views.every(view => view.byteLength === 0))
  views.length = 0
  await collect()
  writeSync(2, 'buffer-probe gc 0\n')
}

async function worker(binary) {
  const child = new Worker(new URL(import.meta.url), { workerData: binary })
  await new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', code => code === 0 ? resolve() : reject(new Error('worker exit ' + code)))
  })
  writeSync(2, 'buffer-probe worker_exit 0\n')
}

function check(binary, scenario) {
  const options = runtime === 'node' ? ['--expose-gc'] : []
  const child = spawnSync(process.execPath, [...options, fileURLToPath(import.meta.url), binary, scenario],
    { timeout: 20000, encoding: 'utf8' })
  const log = child.stderr ?? ''
  const events = log.split(/\r?\n/).filter(s => s.startsWith('buffer-probe '))
  const ids = name => events.filter(s => s.startsWith('buffer-probe ' + name + ' '))
    .map(s => Number(s.split(' ')[2])).sort((a, b) => a - b)
  const before = (name, end) => ids(name).filter(id => events.indexOf('buffer-probe ' + name + ' ' + id)
    < events.indexOf('buffer-probe ' + end)).length
  const expected = Array.from({ length: scenario === 'detach' ? trials : 1 }, (_, i) => i + 1)
  const result = { scenario, exported: ids('export').length, freed: ids('free').length }
  if (scenario === 'detach') {
    result.insideDetach = ids('inline').length
    result.byGCCheckpoint = before('free', 'gc 0')
  } else {
    result.beforeCleanup = before('free', 'cleanup 1')
  }
  if (scenario === 'worker') result.byWorkerExit = before('free', 'worker_exit 0')
  try {
    assert.equal(child.status, 0, child.error?.message ?? child.signal ?? 'child failed')
    assert.deepEqual(ids('export'), expected, 'missing export')
    assert.deepEqual(ids('cleanup'), [scenario === 'detach' ? 0 : 1], 'environment cleanup')
    assert.deepEqual(ids('retired'), scenario === 'detach' ? expected : [], 'logical retirement')
    if (scenario === 'detach') assert.deepEqual(ids('gc'), [0], 'collection checkpoint')
    if (scenario === 'worker') assert.deepEqual(ids('worker_exit'), [0], 'worker exit')
    assert.equal(ids('duplicate').length, 0, 'double finalizer')
    assert.deepEqual(ids('free'), expected, 'missing finalizer')
    return { ...result, ok: true }
  } catch (e) {
    const failure = log.split('\n').filter(s => !s.startsWith('buffer-probe ')).join('\n').trim()
    return { ...result, ok: false, error: failure.slice(0, 800) || e.message }
  }
}

if (!isMainThread) {
  create(require(workerData))
} else {
  const [, , path, scenario] = process.argv
  assert(path, 'usage: lifetime.mjs path/to/lifetime.node')
  const binary = resolve(path)
  if (scenario === 'detach') await detach(require(binary))
  else if (scenario === 'shutdown') create(require(binary))
  else if (scenario === 'worker') await worker(binary)
  else {
    const results = ['detach', 'shutdown', 'worker'].map(name => check(binary, name))
    const ok = results.every(test => test.ok)
    console.log(JSON.stringify({ runtime, version: process.versions[runtime], napi: process.versions.napi, results, ok }))
    if (!ok) process.exitCode = 1
  }
}
