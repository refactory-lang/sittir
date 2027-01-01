import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';

const out = process.argv[2];
const languages = ['typescript', 'python'];
const rows = {};
const mib = 1024 * 1024;
const strip = join(process.env.WASI_SDK_PATH, 'bin', 'llvm-strip');

// Instantiate without running the reactor. Inspect the actual memory and table
// footprint before allowing any pair of modules to share a worker.
function inspect(file, bounds) {
  const path = join(out, file + '.wasm');
  const raw = readFileSync(path);
  execFileSync(strip, ['--strip-all', path, '-o', path + '.stripped']);
  const data = readFileSync(path + '.stripped');
  unlinkSync(path + '.stripped');
  const module = new WebAssembly.Module(data);
  const row = rows[file] = {
    gate: raw.length, gateGzip: gzipSync(raw).length,
    stripped: data.length, strippedGzip: gzipSync(data).length
  };
  if (bounds) {
    const [lo, hi, start, end] = bounds;
    const table = new WebAssembly.Table({ initial: 36864, element: 'anyfunc' });
    const memory = new WebAssembly.Memory({ initial: 2560, maximum: 32768 });
    const imports = { env: { memory, __indirect_function_table: table } };
    const names = WebAssembly.Module.imports(module);
    for (const { module: group, name, kind } of names) {
      if (kind === 'function') (imports[group] ??= {})[name] = () => { throw Error(name); };
    }
    if (!file.startsWith('engine.')) {
      const wrapped = names.map(i => i.name).filter(k => k.startsWith('__wrap_'));
      for (const key of ['ts_parser_new', 'ts_tree_delete', 'malloc', 'free', '13claim_tree_id', '5stamp6loaded']) {
        assert(wrapped.some(n => n.endsWith(key)), file + ' missing import ' + key);
      }
      row.forwarded = wrapped.length;
    }
    const instance = new WebAssembly.Instance(module, imports);
    row.heapBase = instance.exports.__heap_base.value;
    assert(row.heapBase > lo * mib && row.heapBase <= hi * mib, file + ' stack crosses slot');
    const indices = [];
    for (let i = 0; i < table.length; i++) if (table.get(i)) indices.push(i);
    row.table = [indices.at(0), indices.at(-1)];
    assert(row.table[0] >= start && row.table[1] < end, file + ' table crosses slot');
  }
  // Compare the same stripped deployment candidates in the browser.
  writeFileSync(path, data);
}
for (const lang of languages) inspect(lang);
for (const mode of ['private', 'shared']) {
  const shared = mode === 'shared';
  for (const suffix of ['', '.trim']) {
    inspect('engine.' + mode + suffix, [shared ? 144 : 72, shared ? 160 : 128, 1, 4096]);
  }
  inspect('typescript.' + mode, [0, 72, 4096, 20480]);
  inspect('python.' + mode, shared ? [72, 144, 20480, 36864] : [0, 72, 4096, 20480]);
}
console.table(rows);
writeFileSync(join(out, 'sizes.json'), JSON.stringify(rows, null, 2));
