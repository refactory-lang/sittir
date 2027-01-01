import { layouts, variants } from './layouts.mjs';
import { comparePlacement } from './results.mjs';

const report = document.getElementById('report');
const rows = [];
const options = new URL(location.href).searchParams;
const equal = options.has('equal');
const trim = options.has('trim');
const count = options.has('count');
const languages = ['typescript', 'python'];
const placement = options.has('placement');
const selected = variants(placement);
const rounds = Number(options.get('rounds') ?? 3);

// Keep the modeled visit mix separate from the actual browser timings.
function showTransfer(sizes) {
  const bytes = key => sizes[key].strippedGzip;
  const rate = document.getElementById('rate');
  const body = document.getElementById('estimates');
  const render = () => {
    const p = rate.valueAsNumber / 100;
    document.getElementById('share').value = rate.value + '%';
    const baseline = bytes('typescript') + p * bytes('python');
    body.replaceChildren();
    for (const layout of selected) {
      const side = layouts[layout].split ? '.' + layout : '';
      const core = side ? bytes('engine' + side + (trim ? '.trim' : '')) : 0;
      const first = core + bytes('typescript' + side);
      const next = bytes('python' + side);
      const delta = Math.round(first + p * next - baseline);
      const row = body.insertRow();
      const name = document.createElement('th');
      name.textContent = layout + (side && trim ? ' · trimmed' : '');
      row.append(name);
      for (const value of [first, first + next]) row.insertCell().textContent = value.toLocaleString('en-US');
      row.insertCell().textContent = (delta > 0 ? '+' : '') + delta.toLocaleString('en-US');
    }
  };
  rate.oninput = render;
  render();
}

function showTimings() {
  const names = { call: 'one call', map: 'object → dict', batch: '24 calls' };
  const skip = document.getElementById('skip');
  const body = document.getElementById('timings');
  skip.checked = rounds > 1;
  skip.disabled = rounds === 1;
  function render() {
    body.replaceChildren();
    for (const group of comparePlacement(rows.filter(r => !skip.checked || r.round > 0))) {
      const row = body.insertRow();
      const name = document.createElement('th');
      name.textContent = group.mode + ' · ' + names[group.name];
      row.append(name);
      row.insertCell().textContent = group.oneMs[1].toFixed(2);
      row.insertCell().textContent = group.twoMs[1].toFixed(2);
      row.insertCell().textContent = group.oneFaster + ' / ' + group.n;
      row.insertCell().textContent = group.controlMs[1].toFixed(2);
    }
  }
  document.getElementById('bench').hidden = false;
  skip.onchange = render;
  render();
}

function request(worker, data) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Worker timed out')), 90000);
    worker.onerror = event => { clearTimeout(timer); reject(Error(event.message)); };
    worker.onmessage = ({ data: { value, error } }) => {
      clearTimeout(timer);
      if (error) reject(Error(error));
      else resolve(value);
    };
    worker.postMessage(data, data.port ? [data.port] : []);
  });
}

function canonical(data) {
  if (Array.isArray(data)) return data.map(canonical);
  if (!data || typeof data !== 'object') return data;
  return Object.fromEntries(Object.keys(data).sort().map(k => [k, canonical(data[k])]));
}

async function translations(workers, round) {
  if (workers.length === 1) return request(workers[0], { op: 'translate', round });
  const { port1, port2 } = new MessageChannel();
  await request(workers[1], { op: 'listen', port: port2 });
  return request(workers[0], { op: 'translate', port: port1, round });
}

async function trial(layout, round, expected) {
  const workers = [];
  const metrics = {};
  try {
    let input;
    let capacity = 0;
    for (const lang of languages) {
      const before = performance.now();
      if (layouts[layout].workers === 2 || workers.length === 0) {
        workers.push(new Worker('./compare-worker.mjs' + location.search, { type: 'module' }));
      }
      const reply = await request(workers.at(-1), { lang, layout, input });
      const elapsed = performance.now() - before;
      const { results, exported, paired, runtime, ...timings } = reply;
      if (paired !== (layouts[layout].workers === 1 && lang === 'python') || runtime !== layouts[layout].split) {
        throw Error('Wrong worker topology');
      }
      const actual = JSON.stringify(canonical({ results, exported }));
      if (actual !== expected[lang]) throw Error(layout + ' ' + lang + ' differs from native');
      if (lang === 'typescript') input = Object.fromEntries(results.map(r => [r.nodeStorage, r.selected]));
      // Only the shared runtime has one linear memory.
      capacity = (layout === 'shared' ? 0 : capacity) + timings.capacity;
      metrics[lang] = { ...timings, elapsed };
    }
    if (!count) metrics.translation = await translations(workers, round);
    return { layout, round, equal, trim, count, placement, workers: workers.length, capacity, ...metrics };
  } finally {
    for (const worker of workers) worker.terminate();
  }
}

try {
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 100) throw Error('Invalid rounds');
  showTransfer(await (await fetch('sizes.json')).json());
  const status = document.getElementById('status');
  const expected = {};
  for (const lang of languages) {
    const response = await fetch(lang + '.json');
    if (!response.ok) throw Error('Missing native fixture for ' + lang);
    expected[lang] = JSON.stringify(canonical(await response.json()));
  }
  for (let round = 0; round < rounds; round++) {
    // Balance position and immediate predecessor over blocks of four rounds.
    for (const offset of placement ? [0, 1] : [0, 1, 3, 2]) {
      const layout = selected[(round + offset) % selected.length];
      const row = await trial(layout, round, expected);
      rows.push(row);
      status.textContent = 'Passed ' + rows.length + ' of ' + (rounds * selected.length) + ' paired trials';
    }
  }
  if (!count) showTimings();
  report.textContent = JSON.stringify(rows, null, 2);
  const save = document.getElementById('save');
  save.hidden = false;
  save.onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(rows)], {type: 'application/json'}));
    link.download = 'comparison.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  report.dataset.status = 'passed';
} catch (e) {
  document.getElementById('status').textContent = 'Trial failed';
  report.textContent = e.stack || String(e);
  report.dataset.status = 'failed';
}
