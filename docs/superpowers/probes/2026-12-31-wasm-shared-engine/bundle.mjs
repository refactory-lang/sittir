import { cp, readFile, writeFile, mkdir, symlink, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Stage the original browser probe. Keep its host substitutions, validation,
// fixture logic and detachable buffers identical in all three configurations.
const root = process.cwd();
const out = resolve(process.argv[2]);
const original = fileURLToPath(new URL('../2026-12-29-wasm-runtime/', import.meta.url));
const stage = join(out, 'stage');
await mkdir(stage, { recursive: true });
await rm(join(stage, 'node_modules'), { force: true });
await symlink(join(original, 'node_modules'), join(stage, 'node_modules'), 'dir');
for (const name of ['cases.mjs', 'map.mjs', 'data-map.ts', 'workload.mjs', 'index.html', 'worker.mjs', 'verify.mjs']) {
  await cp(join(original, name), join(stage, name));
}
async function adapt(name, edits) {
  let code = await readFile(join(original, name), 'utf8');
  for (const [anchor, replacement] of edits) {
    if (code.split(anchor).length !== 2) throw Error(name + ' changed at ' + anchor);
    code = code.replace(anchor, () => replacement);
  }
  await writeFile(join(stage, name), code);
}
// Separate bundles keep the counters out of timing runs.
const count = process.argv.includes('--count');
const instrumentation = count ? [
  ['sync(true);', 'traffic.calls++; sync(true);'],
  ['copy = memory.buffer.slice', 'traffic.fresh += owner.byteLength; copy = memory.buffer.slice'],
  ['if (toWasm) wasm.set(js);', 'traffic[toWasm ? "into" : "back"] += js.length; if (toWasm) wasm.set(js);']
] : [];
await adapt('loader.mjs', [
  ...instrumentation,
  ['let active;', `export { WASI }; export const traffic = ${count ? '{ calls: 0, fresh: 0, into: 0, back: 0 }' : 'null'}; let active;`],
  ['const wasm = await WebAssembly.compile(bytes);', 'const { wasm, runtime } = bytes;'],
  ['const memory = new WebAssembly.Memory', 'const memory = runtime?.memory ?? bytes.initialMemory ?? new WebAssembly.Memory'],
  ['context: createContext(),', 'context: createContext(), getTable: runtime ? () => runtime.table : undefined,'],
  ['imports.env.memory = memory;', `imports.env.memory = memory;
      if (runtime) {
        imports.env.__indirect_function_table = runtime.table;
        imports.engine = runtime.exports;
        for (const { module, name } of WebAssembly.Module.imports(wasm)) {
          if (module === 'env' && name.startsWith('__wrap_')) {
            const key = name.slice(7);
            if (typeof runtime.exports[key] !== 'function') throw Error('Missing engine export ' + key);
            imports.env[name] = runtime.exports[key];
          }
        }
      }`]
]);
await adapt('browser-build.mjs', [
  ['export async function execute(bytes, input) {', `export { WASI, traffic } from './loader.mjs';
        export async function open(wasm, runtime, initialMemory) {
          const { memory, exported } = await initialize({ wasm, runtime, initialMemory }, RENDER_MODULE_HASH);
          return { memory, exported, language, run: input => run(language, \${JSON.stringify(lang)}, input) };
        }
        export async function execute(bytes, input) {`]
]);
execFileSync(process.execPath, [join(stage, 'browser-build.mjs'), root, out, 'typescript', 'python'], { stdio: 'inherit' });
