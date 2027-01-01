import { readFileSync, writeFileSync } from 'node:fs'
import rust from '@semmetree/rust'

function select(rs, root, name) {
  if (root.$errors.length) throw new Error('Rust parse diagnostics')
  const items = root.statements()
  const matches = items.filter(item => rs.is.functionItem(item) && item.name().$text() === name)
  if (matches.length !== 1) throw new Error('expected exactly one matching top-level function')
  return matches[0]
}

async function expose(source, name, nodeStorage) {
  using rs = await rust.createEngine({ nodeStorage })
  using scope = rs.scope()
  const root = rs.parse(source)
  const fn = select(rs, root, name)
  const visibility = fn.visibilityModifier()
  if (visibility) {
    if (visibility.$render() === 'pub') return source
    throw new Error('restricted visibility')
  }
  // Reprinting the statement list can normalize gaps and trailing newlines.
  // Splice only a unique, verbatim function and check the target by reparsing.
  const before = fn.$render()
  const offset = source.indexOf(before)
  if (offset < 0 || source.lastIndexOf(before) !== offset) {
    throw new Error('cannot locate a unique verbatim function')
  }
  const changed = fn.$with.visibilityModifier(rs.build.visibilityModifier.pub()).$render()
  let start = 0
  while (start < before.length && changed[start] === before[start]) ++start
  if (changed !== before.slice(0, start) + 'pub ' + before.slice(start)) {
    throw new Error('printer changed bytes outside the pub insertion')
  }
  const result = source.slice(0, offset) + changed + source.slice(offset + before.length)
  const after = select(rs, rs.parse(result), name)
  if (after.visibilityModifier()?.$render() !== 'pub' || fn.$render() !== before) {
    throw new Error('postcondition failed')
  }
  return result
}

try {
  const [name, nodeStorage = 'arena', ...rest] = process.argv.slice(2)
  if (!name || rest.length || !['arena', 'object'].includes(nodeStorage)) {
    throw new Error('usage: expose NAME [arena|object] < input.rs')
  }
  const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(0))
  writeFileSync(1, await expose(source, name, nodeStorage))
} catch (error) {
  console.error('expose: ' + error.message)
  process.exitCode = 1
}
