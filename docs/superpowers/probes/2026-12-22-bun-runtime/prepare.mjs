import { copyFileSync, cpSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [, , workspace, destination] = process.argv
if (!workspace || !destination) throw new Error('usage: node prepare.mjs WORKSPACE NEW_DIRECTORY')
const dest = resolve(destination)
const here = fileURLToPath(new URL('.', import.meta.url))
const grammars = ['rust', 'typescript', 'python', 'regex', 'scm']
mkdirSync(dest)
mkdirSync(join(dest, 'node_modules/@semmetree'), { recursive: true })
for (const name of ['common', 'types', 'model', ...grammars]) {
  const from = join(workspace, 'packages', name)
  const to = join(dest, 'packages', name)
  const pkg = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8'))
  if (pkg.name !== '@semmetree/' + name) throw new Error('unexpected package ' + pkg.name)
  // Simulate the export map of the published package, never load workspace TS.
  if (pkg.publishConfig?.exports) pkg.exports = pkg.publishConfig.exports
  mkdirSync(to, { recursive: true })
  writeFileSync(join(to, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  cpSync(join(from, 'dist'), join(to, 'dist'), { recursive: true })
  if (grammars.includes(name)) {
    mkdirSync(join(to, 'native'))
    const files = readdirSync(join(from, 'native'))
    const std = files.filter(file => /^libstd[-\w]*\.so$/.test(file))
    if (std.length !== 1) throw new Error('expected one Rust libstd shared library for ' + name)
    for (const file of ['index.cjs', 'semmetree-' + name + '.linux-x64-gnu.node', 'libsemmetree_engine.so', ...std]) {
      copyFileSync(join(from, 'native', file), join(to, 'native', file))
    }
  }
  symlinkSync('../../packages/' + name, join(dest, 'node_modules/@semmetree', name), 'dir')
}
mkdirSync(join(dest, 'probe'))
for (const file of readdirSync(here).filter(name => name.endsWith('.mjs'))) {
  copyFileSync(join(here, file), join(dest, 'probe', file))
}
cpSync(join(here, 'native'), join(dest, 'probe/native'), { recursive: true })
