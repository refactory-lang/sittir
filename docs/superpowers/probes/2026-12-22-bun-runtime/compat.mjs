import assert from 'node:assert/strict'
import { Worker, isMainThread, workerData } from 'node:worker_threads'

const fixtures = {
  rust: 'fn greet( x: u32 ) {\n    // keep me α\n    log(x); run(x);\n}\n',
  typescript: 'export function add(x: number, y: number) { return x + y; }\n',
  python: 'def add(x, y):\n    return x + y\n',
  regex: '(a|bc)+',
  scm: '(identifier) @name\n'
}

async function check(lang, nodeStorage) {
  const grammar = (await import('@sittir/' + lang)).default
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
  console.log(JSON.stringify({ cases, workers: 2 }))
}
