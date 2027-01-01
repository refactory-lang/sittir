import assert from 'node:assert/strict'
import rust from '@semmetree/rust'

const storage = process.argv[2]
assert(['object', 'arena'].includes(storage))
const count = 64
const line = i => 'fn proc_' + i + '(x: u32) { log(x); run(x); }'
const source = Array.from({ length: count }, (_, i) => line(i) + '\n').join('')
const renamed = line(0).replace('proc_0', 'renamed')
const warmup = 15
const repetitions = 60
using engine = await rust.createEngine({ nodeStorage: storage })

function read(root) {
  let value = 0
  for (const fn of root.statements()) value += fn.name().$text().length + fn.body().statements().length
  return value
}

function query(root) {
  return Array.from(root.$query().$descendants.ofType(engine.kinds.CallExpression)
    .where(call => call.function.eq('log'))).length
}

function build() {
  return engine.build.statement.function({ name: 'hello', parameters: [], body: engine.build.block() }).$render()
}

function edit(root) {
  return root.statements()[0].$with.name(engine.build.identifier('renamed')).$render()
}

// Time only the selected operation. Each iteration gets a new scope and, for
// read/query/edit, a new untimed parse. Check results after stopping the timer.
function measure(op, expected, prepare = false) {
  let elapsed = 0
  for (let i = -warmup; i < repetitions; i++) {
    using scope = engine.scope()
    const root = prepare ? engine.parse(source) : undefined
    const start = performance.now()
    const result = op(root)
    const delta = performance.now() - start
    if (i >= 0) elapsed += delta
    if (expected === undefined) assert.equal(result.$errors.length, 0)
    else assert.equal(result, expected)
  }
  return Number((elapsed * 1000 / repetitions).toFixed(2))
}

const us = {
  parse: measure(() => engine.parse(source)),
  read: measure(read, Array.from({ length: count }, (_, i) => ('proc_' + i).length + 2).reduce((a, b) => a + b), true),
  query: measure(query, count, true),
  buildRender: measure(build, 'fn hello() {}'),
  editRender: measure(edit, renamed, true),
  parseEditRender: measure(() => edit(engine.parse(source)), renamed)
}

async function rss() {
  for (let i = 0; i < 3; i++) {
    if (process.versions.bun) Bun.gc(true)
    else globalThis.gc()
    await new Promise(resolve => setImmediate(resolve))
  }
  return Number((process.memoryUsage().rss / 1048576).toFixed(1))
}
const afterWork = await rss()
for (let i = 0; i < 200; ++i) {
  using scope = engine.scope()
  assert.equal(edit(engine.parse(source)), renamed)
}
const after200 = await rss()
const workload = { functions: count, bytes: Buffer.byteLength(source), warmup, repetitions }
console.log(JSON.stringify({ storage, workload, us, rssMiB: { afterWork, after200 } }))
