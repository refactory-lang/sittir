import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { deepStrictEqual } from 'node:assert';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const [dir, ...langs] = process.argv.slice(2);
if (!langs.length) throw Error('Supply one or more grammar names');
const inputs = [];
const sequence = langs.includes('python') ? ['typescript', ...langs.filter(l => l !== 'typescript')] : langs;
for (const lang of sequence) {
  const prefix = resolve(dir, lang);
  const { execute } = await import(pathToFileURL(prefix + '.mjs'));
  const bytes = await readFile(prefix + '.wasm');
  const { results, exported, ...metrics } = await execute(bytes, inputs[0]);
  if (lang === 'typescript') inputs[0] = Object.fromEntries(results.map(r => [r.nodeStorage, r.selected]));
  const expected = JSON.parse(await readFile(prefix + '.json', 'utf8'));
  deepStrictEqual(exported, expected.exported);
  deepStrictEqual(results, expected.results);
  console.log(lang, { exports: exported.length, storages: results.length, ...metrics,
    wasm: bytes.length, gzip: gzipSync(bytes).length });
}
