import { readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { cpuModel } from '../arena-benchmark-cpu.mjs';
import { HELD_MODES, heldTrees } from './held-trees.mjs';
const [root, grammar, out, nodeStorage = 'object', mode = 'read'] = process.argv.slice(2);
if (!(mode in HELD_MODES)) throw new Error(`unknown mode ${mode}: ${Object.keys(HELD_MODES).join(', ')}`);
const language = (await import(root + '/packages/' + grammar + '/dist/index.js')).default;
const engine = await language.createEngine({ nodeStorage });
const entries = JSON.parse(readFileSync(new URL('corpus-' + grammar + '.json', import.meta.url), 'utf8'));
let held;
try {
  held = await heldTrees(engine, entries, mode);
  const { release: _release, ...measured } = held;
  writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), root, grammar, nodeStorage, mode, buildProfile: engine.diagnostics.buildProfile, node: process.version, v8: process.versions.v8, cpu: cpuModel(), loadAverage: os.loadavg(),
    protocol: HELD_MODES[mode] + ' Then two forced GCs, each followed by a 50 ms yield for finalizers, and process.memoryUsage() against the same measure taken after two forced GCs before the first parse.',
    ...measured }, null, 2) + '\n');
  console.log(JSON.stringify({ grammar, nodeStorage, mode, nodes: measured.nodes, leaves: measured.leaves }));
} finally {
  held?.release();
  held = undefined;
  engine.dispose();
}
