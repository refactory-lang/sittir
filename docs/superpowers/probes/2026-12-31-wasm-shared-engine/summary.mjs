// Usage: node summary.mjs run.json [skipRounds [another-run.json ...]]
// Match complete rounds within each run before pooling observations.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { layouts, variants } from './layouts.mjs';
import { storages, witnesses } from './translation.mjs';
import { comparePlacement, stats } from './results.mjs';

const [file, skip = '0', ...repeats] = process.argv.slice(2);
assert(Number.isInteger(Number(skip)) && Number(skip) >= 0, 'Expected a nonnegative round count');
const rows = [file, ...repeats].flatMap((path, run) => {
  const data = JSON.parse(readFileSync(path, 'utf8'));
  const keep = data.filter(row => row.round >= Number(skip));
  assert(keep.length, 'No rounds after exclusion in ' + path);
  return keep.map(row => ({ ...row, round: run + '/' + row.round }));
});
const selected = variants(rows[0].placement);
for (const row of rows) {
  for (const field of ['equal', 'trim', 'count', 'placement']) assert.equal(row[field], rows[0][field]);
  assert.equal(row.workers, layouts[row.layout].workers);
  assert.equal(row.capacity, row.python.capacity + (row.layout === 'shared' ? 0 : row.typescript.capacity));
}
for (const r of new Set(rows.map(row => row.round))) {
  assert.deepEqual(rows.filter(row => row.round === r).map(row => row.layout).sort(), [...selected].sort());
}

for (const layout of selected) {
  const sample = rows.filter(r => r.layout === layout);
  const { equal, trim, count } = sample[0];
  const summary = {
    layout, placement: sample[0].placement, equal, trim, count, n: sample.length,
    capacityMiB: stats(sample.map(r => r.capacity / 1048576))
  };
  for (const lang of ['typescript', 'python']) {
    const metrics = sample.map(row => row[lang]);
    const row = summary[lang] = {};
    if (!count) {
      row.readyMs = stats(metrics.map(m => m.loadMs + m.initMs));
      row.fixtureMs = stats(metrics.map(m => m.fixtureMs));
    }
    for (const mode of storages) {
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
  if (!count) {
    summary.translation = {};
    for (const mode of storages) {
      const group = summary.translation[mode] = {};
      for (const name of witnesses) {
        const runs = sample.map(row => row.translation[mode][name]);
        assert(runs.every(r => r.count === 12));
        group[name] = {};
        for (const key of ['sourceMs', 'targetMs', 'totalMs', 'controlMs']) {
          group[name][key] = stats(runs.map(r => r[key] / r.count));
        }
      }
    }
  }
  console.log(JSON.stringify(summary));
}
if (!rows[0].count) console.log(JSON.stringify({ placementComparison: comparePlacement(rows) }));
