import assert from 'node:assert/strict'
import { Worker, isMainThread, workerData } from 'node:worker_threads'

const fixtures = {
  rust: 'fn greet( x: u32 ) {\n    // keep me α\n    log(x); run(x);\n}\n',
  typescript: 'export function add(x: number, y: number) { return x + y; }\n',
  python: 'def add(x, y):\n    return x + y\n',
  regex: '(a|bc)+',
  scm: '(identifier) @name\n'
}

// Literal imports keep the test graph visible to the ahead-of-time compiler.
const grammars = {
  rust: () => import('@semmetree/rust'),
  typescript: () => import('@semmetree/typescript'),
  python: () => import('@semmetree/python'),
  regex: () => import('@semmetree/regex'),
  scm: () => import('@semmetree/scm')
}

async function lifetime(retry) {
  const { default: rust } = await grammars.rust()
  const observed = { exposesWords: false }
  let alias
  {
    using engine = await rust.createEngine({ nodeStorage: 'arena' })
    alias = observeScope(engine, observed, retry)
  }
  if (alias) {
    observed.afterDispose = alias.byteLength
    assert.equal(alias.byteLength, 0)
  }
  return observed
}

function observeScope(engine, observed, retry) {
  let root, name, built, identifier, edited, alias
  {
    using scope = engine.scope()
    root = engine.parse(fixtures.rust)
    const fn = root.statements()[0]
    // Current builds expose the backing view. Future private arenas can omit it.
    const words = root.$words
    if (words !== undefined) {
      assert(words instanceof Uint32Array)
      assert(words.buffer instanceof ArrayBuffer)
      alias = new Uint8Array(words.buffer, words.byteOffset, 4)
      observed.exposesWords = true
      observed.sameView = words === fn.$words
      observed.words = words.length
      observed.aliasBytes = alias.byteLength
    }
    name = fn.name()
    built = engine.build.statement.function({ name: 'hello', parameters: [], body: engine.build.block() })
    identifier = engine.build.identifier('handle')
    edited = fn.$with.name(identifier)
    assert.equal(root.$render(), fixtures.rust)
    assert.equal(name.$text(), 'greet')
    assert.equal(built.$render(), 'fn hello() {}')
    assert.equal(edited.name().$text(), 'handle')
  }
  if (alias) observed.afterScope = alias.byteLength
  if (!retry) return alias
  assert.throws(() => root.$render(), /released/)
  if (alias) observed.afterRejectedRender = alias.byteLength
  assert.throws(() => name.$text(), /released/)
  assert.throws(() => built.$render(), /released/)
  assert.throws(() => edited.$render(), /released/)
  // Record how this build handles a standalone leaf, without specifying its lifetime.
  try {
    observed.identifierAfterClose = identifier.$render()
  } catch (error) {
    assert.match(error.message, /released/)
    observed.identifierAfterClose = null
  }
  return alias
}

async function check(lang, nodeStorage) {
  const grammar = (await grammars[lang]()).default
  using engine = await grammar.createEngine({ nodeStorage })
  using scope = engine.scope()
  const source = fixtures[lang]
  const root = engine.parse(source)
  assert.equal(root.$errors.length, 0)
  assert.equal(root.$render(), source)
  const kinds = Array.from(root.$query().$descendants, n => n.$type)
  assert(kinds.length > 0)
  if (lang === 'rust') {
    const fn = root.statements()[0]
    assert(engine.is.functionItem(fn))
    const logged = root.$query().$descendants.ofType(engine.kinds.CallExpression)
      .where(call => call.function.eq('log'))
    assert.deepEqual(Array.from(logged, c => c.function().$text()), ['log'])
    const renamed = fn.$with.name(engine.build.identifier('handle'))
    const output = root.$with.statements([renamed]).$render()
    assert.equal(output, source.replace('greet', 'handle'))
    assert.equal(root.$render(), source)
    assert.equal(engine.parse(output).$errors.length, 0)
    assert(engine.parse('fn broken() {').$errors.length > 0)
    const built = engine.build.statement.function({ name: 'hello', parameters: [], body: engine.build.block() })
    assert.equal(built.$render(), 'fn hello() {}')
  }
  return kinds
}

if (!isMainThread) {
  await check('rust', workerData)
} else {
  const scope = { idle: await lifetime(false), retry: await lifetime(true) }
  const cases = {}
  for (const name of Object.keys(fixtures)) {
    const arena = await check(name, 'arena')
    const object = await check(name, 'object')
    assert.deepEqual(arena, object, name + ' storage traversal')
    cases[name] = arena
  }
  for (const storage of ['arena', 'object']) {
    const worker = new Worker(new URL(import.meta.url), { workerData: storage })
    await new Promise((resolve, reject) => {
      worker.on('error', reject)
      worker.on('exit', code => code === 0 ? resolve() : reject(new Error('worker exit ' + code)))
    })
  }
  console.log(JSON.stringify({ cases, workers: 2, scope }))
}
