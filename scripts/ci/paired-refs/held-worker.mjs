import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { cpuModel } from '../arena-benchmark-cpu.mjs';
const [root, grammar, out, nodeStorage = 'object', mode = 'read'] = process.argv.slice(2);
const PROTOCOLS = {
  read: 'Every corpus entry parsed once and kept; every node of every tree read through $query().$descendants, and each leaf\'s $text() read. The trees stay referenced until after the measure.',
  unread: 'Every corpus entry parsed once and kept; nothing read. The trees stay referenced until after the measure.',
  dropped: 'Every corpus entry parsed once; every node of every tree read through $query().$descendants, and each leaf\'s $text() read; then every tree dropped without a release or a dispose, so only collection frees it.'
};
if (!(mode in PROTOCOLS)) throw new Error(`unknown mode ${mode}: ${Object.keys(PROTOCOLS).join(', ')}`);
const language = (await import(root + '/packages/' + grammar + '/dist/index.js')).default;
const engine = await language.createEngine({ nodeStorage });
const entries = JSON.parse(readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'corpus-' + grammar + '.json'), 'utf8'));
const settle = async () => {
  for (let n = 0; n < 2; n++) { globalThis.gc(); await new Promise((resolve) => setTimeout(resolve, 50)); }
};
let held;
try {
  await settle();
  const baseline = process.memoryUsage();
  held = entries.map((entry) => engine.parse(entry.source));
  let nodes = 0;
  let leaves = 0;
  let sink = 0;
  if (mode !== 'unread') {
    for (const tree of held) {
      for (const node of tree.$query().$descendants) {
        nodes++;
        if (typeof node.$text === 'function') { leaves++; sink += node.$text().length; }
      }
    }
  }
  const trees = held.length;
  if (mode === 'dropped') held = undefined;
  await settle();
  const after = process.memoryUsage();
  writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), root, grammar, nodeStorage, mode, buildProfile: engine.diagnostics.buildProfile, node: process.version, v8: process.versions.v8, cpu: cpuModel(), loadAverage: os.loadavg(),
    protocol: PROTOCOLS[mode] + ' Then two forced GCs, each followed by a 50 ms yield for finalizers, and process.memoryUsage() against the same measure taken after two forced GCs before the first parse.',
    entries: trees, nodes, leaves, baseline, after, delta: Object.fromEntries(Object.keys(after).map((key) => [key, after[key] - baseline[key]])), sink }, null, 2) + '\n');
  console.log(JSON.stringify({ grammar, nodeStorage, mode, nodes, leaves }));
} finally {
  for (const tree of held ?? []) tree[Symbol.dispose]?.();
  held = undefined;
  engine.dispose();
}
