import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import os from 'node:os';
import { cpuModel } from '../arena-benchmark-cpu.mjs';
import { builtBatch, hash, nonAsciiSources } from './corpus-batch.mjs';
import { builtText } from './built-text.mjs';
const [root, grammar, out, nodeStorage = 'object'] = process.argv.slice(2);
const language = (await import(root + '/packages/' + grammar + '/dist/index.js')).default;
const engine = await language.createEngine({ nodeStorage });
const sources = JSON.parse(readFileSync(new URL('corpus-' + grammar + '.json', import.meta.url), 'utf8')).map((entry) => entry.source);
const nonAscii = nonAsciiSources(grammar, sources);
const built = await builtText(root, grammar, engine, nodeStorage);
const checked = sources.map((source) => engine.parse(source, { depth: Infinity }));
const checkedForeign = nonAscii.map((source) => engine.parse(source, { depth: Infinity }));
const builtCheck = { ascii: built.check(checked), nonAscii: built.check(checkedForeign), shallow: built.shallow(), leafSlots: built.classify([...checked, ...checkedForeign]) };
for (const node of [...checked, ...checkedForeign]) node[Symbol.dispose]?.();
let signature;
let sink = 0;
const samples = [];
const samplesMatched = [];
let peakRss = 0;
function batch(record) {
  const { times, texts, counts } = builtBatch(engine, sources, nonAscii, built);
  const current = { texts: hash(texts), leaves: texts.length, built: counts };
  if (signature === undefined) signature = current;
  else assert.deepEqual(current, signature);
  sink += texts.length;
  peakRss = Math.max(peakRss, process.memoryUsage.rss());
  if (record) record.push(times);
}
try {
  const warmupStart = performance.now();
  let warmupBatches = 0;
  do { batch(undefined); warmupBatches++; await new Promise(setImmediate); } while (performance.now() - warmupStart < 2000);
  for (let i = 0; i < 50; i++) { batch(samples); await new Promise(setImmediate); }
  globalThis.gc(); await new Promise((resolve) => setTimeout(resolve, 50)); globalThis.gc(); await new Promise((resolve) => setTimeout(resolve, 50));
  for (let i = 0; i < 50; i++) { batch(samplesMatched); await new Promise(setImmediate); }
  writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), root, grammar, nodeStorage, builtCheck, buildProfile: engine.diagnostics.buildProfile, node: process.version, v8: process.versions.v8, cpu: cpuModel(), loadAverage: os.loadavg(), protocol: 'The built side of the text phases, in a worker of its own so the corpus worker loads no validator code: every corpus entry and the grammar\'s non-ASCII sources read whole (depth: Infinity, untimed), each tree rebuilt through the factories (built-text.mjs), and its leaf texts read once and then again; before them in each batch, the leaf split (built-text.mjs, leafSplit) over whole reads made for it alone: unplaced literal, placed built, parsed and linked leaves, each kind\'s acquire, first text and text again timed in loops of its own, its leaf slots found once over the untimed check reads; at least two seconds of warmup, fifty timed batches, event-loop yield between batches, no forced GC; then a full GC, a yield for finalizers, a second full GC and fifty more timed batches (samplesMatched). Peak RSS over every batch. The signature holds the texts read and the counts, compared across every batch.', warmupBatches, signature, samples, samplesMatched, peakRssMB: peakRss / 2 ** 20, memory: process.memoryUsage(), sink }, null, 2) + '\n');
  console.log(JSON.stringify({ grammar, signature, samples: samples.length, builtCheck }));
} finally { engine.dispose(); }
