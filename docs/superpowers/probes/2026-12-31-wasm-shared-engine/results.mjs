import { storages, witnesses } from './translation.mjs';

export function stats(values) {
  if (!values.length || !values.every(Number.isFinite)) throw Error('Incomplete measurements');
  values.sort((a, b) => a - b);
  const median = (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2;
  return [values[0], median, values.at(-1)].map(n => Number(n.toFixed(3)));
}

// Match by round, never by arrival order. Positive differences favor one worker.
export function comparePlacement(rows) {
  const byRound = layout => new Map(rows.filter(r => r.layout === layout).map(r => [r.round, r]));
  const one = byRound('colocated');
  const two = byRound('static');
  if (one.size !== two.size || !one.size) throw Error('Missing static pair');
  const results = [];
  for (const mode of storages) {
    for (const name of witnesses) {
      const runs = table => [...one.keys()].map(i => table.get(i).translation[mode][name]);
      const local = runs(one);
      const remote = runs(two);
      const deltas = remote.map((r, i) => r.totalMs / r.count - local[i].totalMs / local[i].count);
      results.push({
        mode, name, n: one.size,
        oneMs: stats(local.map(r => r.totalMs / r.count)),
        twoMs: stats(remote.map(r => r.totalMs / r.count)),
        deltaMs: stats(deltas),
        oneFaster: deltas.filter(n => n > 0).length,
        twoFaster: deltas.filter(n => n < 0).length,
        controlMs: stats(remote.map(r => r.controlMs / r.count))
      });
    }
  }
  return results;
}
