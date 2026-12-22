import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

const [, , entry, output] = process.argv
if (!entry || !output) throw new Error('Usage: bun compile.mjs <entry.mjs> <outfile>')
if (process.platform !== 'linux' || process.arch !== 'x64') {
  throw new Error('This packaging probe targets Linux x64 GNU only')
}

const source = resolve(entry)
const grammar = Bun.resolveSync('@sittir/rust', dirname(source))
const loader = resolve(dirname(grammar), '../native/index.cjs')
const addon = 'sittir-rust.linux-x64-gnu.node'
const platform = 'sittir-rust-linux-x64-gnu'
let native = dirname(loader)
if (!existsSync(join(native, addon))) {
  try {
    native = dirname(Bun.resolveSync(platform, native))
  } catch {
    throw new Error(`Build ${addon} beside ${loader} or install ${platform}`)
  }
}
const std = readdirSync(native).filter(name => /^libstd[-\w]*\.so$/.test(name))
if (std.length !== 1) throw new Error(`Expected one Rust libstd shared library in ${native}, found ${std.length}`)
const files = [loader, ...[addon, 'libsittir_engine.so', ...std].map(name => join(native, name))]
for (const file of files) if (!existsSync(file)) throw new Error(`Missing native runtime file: ${file}`)

const stage = mkdtempSync(join(tmpdir(), 'sittir-build-'))
function build(...args) {
  const result = Bun.spawnSync([process.execPath, 'build', ...args], { stdout: 'inherit', stderr: 'inherit' })
  if (!result.success) throw new Error(`Bun build failed (${result.signalCode ?? result.exitCode})`)
}

try {
  mkdirSync(join(stage, 'dist'))
  mkdirSync(join(stage, 'native'))
  build('--target=bun', source, '--outfile', join(stage, 'dist/main.mjs'))
  const names = ['dist/main.mjs']
  for (const file of files) {
    const name = 'native/' + basename(file)
    copyFileSync(file, join(stage, name))
    names.push(name)
  }
  const imports = names.map((name, i) => `import asset${i} from "./${name}" with { type: "file" }`)
  const payload = names.map((name, i) => `[${JSON.stringify(name)},asset${i}]`)
  const bootstrap = join(stage, 'launch.mjs')
  writeFileSync(bootstrap, `
${imports.join('\n')}
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const folder = mkdtempSync(join(tmpdir(), 'sittir-run-'))
const cleanup = () => rmSync(folder, { recursive: true, force: true })
process.once('exit', cleanup)
try {
  mkdirSync(join(folder, 'dist'))
  mkdirSync(join(folder, 'native'))
  for (const [name, asset] of [${payload.join(',')}]) {
    writeFileSync(join(folder, name), readFileSync(asset))
  }
  await import(pathToFileURL(join(folder, 'dist/main.mjs')).href)
} finally {
  cleanup()
  process.off('exit', cleanup)
}
`)
  build('--compile', '--compile-exec-argv=--no-install', '--no-compile-autoload-dotenv',
    '--no-compile-autoload-bunfig', bootstrap, '--outfile', resolve(output))
} finally {
  rmSync(stage, { recursive: true, force: true })
}
