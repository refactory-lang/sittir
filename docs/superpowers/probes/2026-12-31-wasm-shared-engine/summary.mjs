// Run with the JSON saved from compare.html and optionally the number of
// leading rounds to discard. The discarded rounds still have to pass.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const [file, skip = '0'] = process.argv.slice(2);
const rows = JSON.parse(readFileSync(file, 'utf8')).filter(row => row.round >= Number(skip));
const layouts = ['static', 'private', 'shared'];
assert(rows.length && rows.length % layouts.length === 0);
assert(rows.every(r => r.equal === rows[0].equal && r.trim === rows[0].trim && r.count === rows[0].count));
for (const r of new Set(rows.map(row => row.round))) {
  assert.deepEqual(rows.filter(row => row.round === r).map(row => row.layout).sort(), [...layouts].sort());
}

function stats(values) {
  values.sort((a, b) => a - b);
  const median = (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2;
  return [values[0], median, values.at(-1)].map(n => Number(n.toFixed(3)));
}

for (const layout of layouts) {
  const sample = rows.filter(r => r.layout === layout);
  const { equal, trim, count } = sample[0];
  const summary = {
    layout, equal, trim, count, n: sample.length,
    capacityMiB: stats(sample.map(r => r.capacity / 1048576))
  };
  for (const lang of ['typescript', 'python']) {
    const metrics = sample.map(row => row[lang]);
    const row = summary[lang] = {};
    if (!count) {
      row.readyMs = stats(metrics.map(m => m.loadMs + m.initMs));
      row.fixtureMs = stats(metrics.map(m => m.fixtureMs));
    }
    for (const mode of ['object', 'arena']) {
      const runs = metrics.map(m => m.phases[mode]);
      row[mode] = {};
      if (count) {
        for (const key of ['calls', 'fresh', 'into', 'back']) row[mode][key] = stats(runs.map(r => r.traffic[key]));
        continue;
      }
      for (const phase of ['parse', 'read', 'render']) {
        row[mode][phase] = stats(runs.map(r => r[phase] / r.count));
      }
      row[mode].total = stats(runs.map(r => (r.parse + r.read + r.render) / r.count));
    }
  }
  console.log(JSON.stringify(summary));
}
