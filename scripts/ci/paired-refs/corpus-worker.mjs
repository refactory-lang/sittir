import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import path from 'node:path';
import os from 'node:os';
import { cpuModel } from '../arena-benchmark-cpu.mjs';
import { corpusBatch, hash, nonAsciiSources } from './corpus-batch.mjs';
import { builtText } from './built-text.mjs';
const [root, grammar, out, nodeStorage = 'object'] = process.argv.slice(2);
const language = (await import(root + '/packages/' + grammar + '/dist/index.js')).default;
const engine = await language.createEngine({ nodeStorage });
const entries = JSON.parse(readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'corpus-' + grammar + '.json'), 'utf8'));
const sources = entries.map(entry => entry.source);
const nonAscii = nonAsciiSources(grammar, sources);
const built = await builtText(root, grammar, engine, nodeStorage);
const checked = sources.map((source) => engine.parse(source, { depth: Infinity }));
const checkedForeign = nonAscii.map((source) => engine.parse(source, { depth: Infinity }));
const builtCheck = { ascii: built.check(checked), nonAscii: built.check(checkedForeign), shallow: built.shallow() };
for (const node of [...checked, ...checkedForeign]) node[Symbol.dispose]?.();
let signature;
let byEntry;
let sink = 0;
const samples = [];
const samplesMatched = [];
let peakRss = 0;
function batch(record) {
  const { times, queried, roots, renders, editedRenders, editLabels, wholes, texts, builtCounts } = corpusBatch(engine, sources, nonAscii, built);
  const current = { rendered: hash(renders), edits: hash(editedRenders), texts: hash(texts), entries: roots.length, editCount: editedRenders.length, leaves: texts.length, queried, built: builtCounts };
  if (signature === undefined) {
    signature = current;
    byEntry = entries.map((entry, at) => ({ name: entry.name, rendered: hash(renders[at]), edits: {} }));
    editLabels.forEach(({ entry, key }, at) => { byEntry[entry].edits[key] = hash(editedRenders[at]); });
  } else assert.deepEqual(current, signature);
  sink += wholes.length + renders.reduce((sum, text) => sum + text.length, 0) + editedRenders.reduce((sum, text) => sum + text.length, 0);
  peakRss = Math.max(peakRss, process.memoryUsage.rss());
  if (record) record.push(times);
  // An arena parse stays held until its root is released, so the batch releases each root it parsed, untimed.
  for (const node of roots) node[Symbol.dispose]?.();
  for (const node of wholes) node[Symbol.dispose]?.();
}
try {
  const warmupStart = performance.now();
  let warmupBatches = 0;
  do { batch(undefined); warmupBatches++; await new Promise(setImmediate); } while (performance.now() - warmupStart < 2000);
  for (let i = 0; i < 50; i++) { batch(samples); await new Promise(setImmediate); }
  globalThis.gc(); await new Promise((resolve) => setTimeout(resolve, 50)); globalThis.gc(); await new Promise((resolve) => setTimeout(resolve, 50));
  for (let i = 0; i < 50; i++) { batch(samplesMatched); await new Promise(setImmediate); }
  writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), root, grammar, nodeStorage, builtCheck, buildProfile: engine.diagnostics.buildProfile, node: process.version, v8: process.versions.v8, cpu: cpuModel(), loadAverage: os.loadavg(), protocol: 'Public parse/render and same-value root edits over the identical complete corpus, each edit result released after the timed edit (releaseMs), then every descendant of each parsed root through $query (queryMs), then every entry read whole (depth: Infinity, wholeReadMs); every parse adopts its source\'s style (adoptStyle), and each entry\'s edits render after an untimed adopting re-parse of that entry; at least two seconds of warmup, fifty timed batches; event-loop yield between batches; no forced GC. Then a full GC, a yield for finalizers, a second full GC and fifty more timed batches (samplesMatched), so every version starts that window just after its dead trees are reclaimed. Peak RSS over every batch. Hashes compared across all iterations and versions by runner; byEntry holds, from the first batch, each entry\'s render hash and its edit hash per member key.', warmupBatches, signature, byEntry, samples, samplesMatched, peakRssMB: peakRss / 2 ** 20, memory: process.memoryUsage(), sink }, null, 2) + '\n');
  console.log(JSON.stringify({ grammar, signature, samples: samples.length, builtCheck }));
} finally { engine.dispose(); }
