const all = ['typescript', 'rust', 'python', 'java', 'go', 'csharp', 'scm', 'regex'];
const langs = new URL(location.href).searchParams.get('langs')?.split(',') ?? all;
const table = document.querySelector('tbody');
const details = document.querySelector('pre');
let passed = 0;
function sample(lang, input) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('./worker.mjs', { type: 'module' });
    const timer = setTimeout(() => finish(reject, Error(lang + ' timed out')), 90000);
    function finish(fn, value) {
      clearTimeout(timer);
      worker.terminate();
      fn(value);
    }
    worker.onmessage = ({ data }) => data.error
      ? finish(reject, Error(data.error + '\n' + data.trace)) : finish(resolve, data);
    worker.onerror = e => finish(reject, Error(e.message || 'Worker failed to load'));
    worker.postMessage({ lang, input });
  });
}
function compare(left, right, path = 'root') {
  if (left === right) return;
  if (left && right && typeof left === 'object' && typeof right === 'object' && Array.isArray(left) === Array.isArray(right)) {
    const keys = Object.keys(left).sort();
    if (JSON.stringify(keys) === JSON.stringify(Object.keys(right).sort())) {
      for (const k of keys) compare(left[k], right[k], path + '.' + k);
      return;
    }
  }
  throw Error('Mismatch at ' + path + ' (' + JSON.stringify(left) + ' vs ' + JSON.stringify(right) + ')');
}
const inputs = [];
const sequence = langs.includes('python') ? ['typescript', ...langs.filter(l => l !== 'typescript')] : langs;
for (const lang of sequence) {
  const row = table.insertRow();
  row.insertCell().textContent = lang;
  const status = row.insertCell();
  status.textContent = 'Running…';
  try {
    if (!all.includes(lang)) throw Error('Unknown grammar');
    const response = await fetch('./' + lang + '.json');
    if (!response.ok) throw Error('Missing native fixture');
    const expected = await response.json();
    const timings = [];
    for (let i = 0; i < 2; i++) {
      const actual = await sample(lang, lang === 'python' ? inputs[i] : undefined);
      if (lang === 'typescript') inputs[i] = Object.fromEntries(actual.results.map(r => [r.nodeStorage, r.selected]));
      compare(actual.exported, expected.exported, 'exports');
      compare(actual.results, expected.results);
      timings.push(actual);
    }
    const first = timings[0];
    status.textContent = 'Passed twice';
    status.className = 'pass';
    row.insertCell().textContent = first.exported.length;
    for (const t of timings) row.insertCell().textContent = t.initMs.toFixed(1) + ' ms';
    row.insertCell().textContent = (first.after / 1048576).toFixed(1) + ' MiB';
    if (first.results.some(r => r.issue1856)) details.textContent += 'Python matches native, including the argument-count discrepancy.\n';
    if (lang === 'rust') {
      details.textContent += 'Rust rename · 128 functions · median of five warm samples (ms)\n';
      for (const [storage, metrics] of Object.entries(first.workload)) {
        details.textContent += storage + '  ' + Object.entries(metrics).map(([k,v]) => k + ' ' + v.toFixed(2)).join('  ') + '\n';
      }
    }
    if (lang === 'python') details.textContent += 'Selected object → Python map  ' + first.results[0].map.trim() + '\n';
    passed++;
  } catch (e) {
    status.className = 'fail';
    status.textContent = 'Failed';
    details.textContent += lang + ' ' + e.message + '\n';
  }
}
document.querySelector('#status').textContent = passed + ' of ' + sequence.length + ' grammars passed';
