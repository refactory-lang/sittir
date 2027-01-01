import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = fileURLToPath(new URL('.', import.meta.url))
const [bunPath, output] = process.argv.slice(2)
assert(bunPath && output, 'usage: node compare.mjs BUN OUTPUT_DIRECTORY')
const out = resolve(output)
const hosts = { node: process.execPath, bun: resolve(bunPath) }
const storage = ['arena', 'object']
const scratch = mkdtempSync(join(tmpdir(), 'semmetree-compare-'))
const temp = join(scratch, 'tmp')
const env = { HOME: scratch, TMPDIR: temp, PATH: '/none' }

function run(host, program, args = [], input = '', status = 0) {
  const exe = hosts[host] ?? join(out, program + '-' + host)
  const flags = host === 'node' && program === 'workload' ? ['--expose-gc'] : []
  const entry = program === 'lifetime' ? 'native/lifetime.mjs' : program + '.mjs'
  const argv = hosts[host] ? [...flags, join(dir, entry), ...args] : args
  const start = performance.now()
  const result = spawnSync(exe, argv, { cwd: scratch, encoding: 'utf8', timeout: 60000, env, input })
  const ms = performance.now() - start
  if (result.error) throw result.error
  assert.equal(result.status, status, [host, program, ...args, result.signal, result.stderr.slice(0, 700)].join(' '))
  if (!status) assert.equal(result.stderr, '')
  return { ms: Number(ms.toFixed(2)), stdout: result.stdout, stderr: result.stderr }
}

const sample = 'fn greet( x: u32 ) {\n    // keep me α\n    log(x); run(x);\n}\n'
const fixtures = [
  [sample, 'pub ' + sample],
  ['pub fn greet() {}', 'pub fn greet() {}'],
  ['fn log() {}\nfn greet() { log(); }\n', 'fn log() {}\npub fn greet() { log(); }\n'],
  ['fn greet() {}\r\n', 'pub fn greet() {}\r\n'],
  ['fn greet() {}', 'pub fn greet() {}'],
  ['fn greet() {', null, 'Rust parse diagnostics'],
  ['pub(crate) fn greet() {}', null, 'restricted visibility'],
  ['fn other() {}', null, 'expected exactly one matching top-level function'],
  ['fn greet() {}\nfn greet() {}', null, 'expected exactly one matching top-level function'],
  ['const S: &str = "fn greet() {}";\nfn greet() {}\n', null, 'cannot locate a unique verbatim function']
]
function cli(host, mode, [input, output, error]) {
  const result = run(host, 'expose', ['greet', mode], input, error ? 1 : 0)
  assert.equal(result.stdout, output ?? '')
  assert.equal(result.stderr, error ? 'expose: ' + error + '\n' : '')
  return result.ms
}

function median(values) {
  const ordered = [...values].sort((a, b) => a - b)
  return ordered[Math.floor(ordered.length / 2)]
}

function compare() {
  const report = {
    system: { platform: process.platform, arch: process.arch, cpu: cpus()[0].model },
    binaryBytes: {}, compat: {}, lifetime: {}, cliCasesPerStorage: fixtures.length,
    cliMs: {}, emptyCacheMs: {}, medians: {}, samples: []
  }
  const executables = ['bytecode', 'aot']
  const runtimes = ['node', 'bun', ...executables]
  const targets = [...runtimes]
  for (const host of executables) report.binaryBytes[host] = statSync(join(out, 'expose-' + host)).size
  for (const host of runtimes) {
    report.compat[host] = JSON.parse(run(host, 'compat').stdout)
    assert.deepEqual(report.compat[host], report.compat.node, host + ' compatibility')
    const args = executables.includes(host) ? ['--embedded'] : []
    report.lifetime[host] = JSON.parse(run(host, 'lifetime', args).stdout)
    assert(report.lifetime[host].ok)
  }
  for (const host of targets) {
    for (const mode of storage) for (const fixture of fixtures) cli(host, mode, fixture)
    report.cliMs[host] = []
    console.error(host, 'CLI cases passed')
  }
  // Fresh processes; the cases above have filled the filesystem's caches and Bun's transpiler cache. Rotate who runs first.
  for (let i = 0; i < 15; ++i) {
    for (const host of targets) report.cliMs[host].push(cli(host, 'arena', fixtures[0]))
    targets.push(targets.shift())
  }
  for (const host of targets) report.medians[host] = { cliMs: median(report.cliMs[host]) }
  for (const host of executables) report.emptyCacheMs[host] = []
  for (let i = 0; i < 11; ++i) {
    for (const host of executables) {
      rmSync(temp, { recursive: true })
      mkdirSync(temp)
      report.emptyCacheMs[host].push(cli(host, 'arena', fixtures[0]))
    }
    executables.reverse()
  }
  for (const host of executables) report.medians[host].emptyCacheMs = median(report.emptyCacheMs[host])
  for (let i = 0; i < 5; ++i) {
    for (const mode of i % 2 ? [...storage].reverse() : storage) {
      for (const host of runtimes) {
        const result = JSON.parse(run(host, 'workload', [mode]).stdout)
        assert.equal(result.storage, mode)
        report.workload ??= result.workload
        assert.deepEqual(result.workload, report.workload)
        report.samples.push({ host, storage: mode, us: result.us, rssMiB: result.rssMiB })
      }
    }
    runtimes.push(runtimes.shift())
    console.error('workload round', i + 1)
  }
  for (const host of runtimes) {
    for (const mode of storage) {
      const samples = report.samples.filter(s => s.host === host && s.storage === mode)
      const summarize = field => Object.fromEntries(Object.keys(samples[0][field])
        .map(key => [key, median(samples.map(s => s[field][key]))]))
      report.medians[host][mode] = { us: summarize('us'), rssMiB: summarize('rssMiB') }
    }
  }
  return report
}

try {
  mkdirSync(temp)
  console.log(JSON.stringify(compare(), null, 2))
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
