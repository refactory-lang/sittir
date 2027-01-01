import { measure } from './workload.mjs';
import { layouts } from './layouts.mjs';
import { destination, translate } from './translation.mjs';

// A worker is thrown away on any failed initialization.
const starts = new Map();
const live = [];
let engine;
const options = new URL(self.location.href).searchParams;
const trim = options.has('trim');
const count = options.has('count');
// The placement-only run keeps pre-timing engine work identical in both arms.
const stress = !options.has('placement');
const independentMiB = options.has('equal') ? 80 : 128;
const bytes = 1024 * 1024;
const compile = async url => {
  const response = await fetch(url);
  if (!response.ok) throw Error(url + ' returned ' + response.status);
  return WebAssembly.compileStreaming(response);
};

async function runtime(WASI, wasm, layout, memory) {
  const shared = layout === 'shared';
  const table = new WebAssembly.Table({ initial: shared ? 36864 : 20480, element: 'anyfunc' });
  const wasi = new WASI({ version: 'preview1', args: [], env: {}, preopens: {} });
  const instance = await WebAssembly.instantiate(wasm, {
    env: { memory, __indirect_function_table: table },
    wasi_snapshot_preview1: wasi.wasiImport
  });
  wasi.initialize(instance);
  if (instance.exports.__heap_base.value < (shared ? 144 : 72) * bytes) throw Error('Runtime overlaps grammar');
  return { memory, table, exports: instance.exports };
}

async function load(lang, layout) {
  const { split } = layouts[layout];
  const t0 = performance.now();
  const [host, wasm, core] = await Promise.all([
    import('./' + lang + (count ? '.count.mjs' : '.mjs')),
    compile(lang + (split ? '.' + layout : '') + '.wasm'),
    split && !engine ? compile('engine.' + layout + (trim ? '.trim.wasm' : '.wasm')) : undefined
  ]);
  const ready = performance.now();
  const initialMiB = layout === 'shared' ? 160 : independentMiB;
  const memory = engine?.memory ?? new WebAssembly.Memory({ initial: initialMiB * 16, maximum: 32768 });
  if (core) engine = await runtime(host.WASI, core, layout, memory);
  const binding = await host.open(wasm, engine, memory);
  const opened = performance.now();
  return { binding, traffic: host.traffic, initialMiB, loadMs: ready - t0, initMs: opened - ready };
}

function start(lang, layout) {
  if (!['typescript', 'python'].includes(lang)) throw Error('Unsupported grammar');
  if (!starts.has(lang)) {
    if (starts.size && layouts[layout].workers !== 1) throw Error('Expected one grammar per worker');
    starts.set(lang, load(lang, layout));
  }
  return starts.get(lang);
}

async function exercise({ lang, layout, input }) {
  const pending = start(lang, layout);
  if (pending !== start(lang, layout)) throw Error('Duplicate initialization');
  const { binding, traffic, initialMiB, loadMs, initMs } = await pending;
  const t = performance.now();
  const results = await binding.run(input);
  const fixtureMs = performance.now() - t;
  const phases = {};
  if (!!traffic !== count) throw Error('Wrong counter configuration');
  for (const mode of ['object', 'arena']) {
    if (traffic) for (const key of Object.keys(traffic)) traffic[key] = 0;
    phases[mode] = await measure(binding.language, lang, mode);
    if (traffic) phases[mode].traffic = { ...traffic };
  }
  const capacity = binding.memory.buffer.byteLength;
  const paired = starts.size === 2;
  if (stress && layouts[layout].workers === 1 && !paired) {
    for (const nodeStorage of ['object', 'arena']) {
      const source = await binding.language.createEngine({ nodeStorage });
      live.push({ nodeStorage, source, ts: source.parse('client.get(url);\n') });
    }
  }
  if (paired) {
    const sourceMemory = (await starts.get('typescript')).binding.memory;
    const shared = layout === 'shared';
    if (live.length !== (stress ? 2 : 0) || (sourceMemory === binding.memory) !== shared ||
        (sourceMemory.buffer === binding.memory.buffer) !== shared ||
        (shared && binding.memory !== engine.memory)) throw Error('Wrong memory topology');
    for (const { nodeStorage, source, ts } of live) {
      const target = await binding.language.createEngine({ nodeStorage });
      try {
        const py = target.parse('client.get(url)\n');
        sourceMemory.grow(1);
        if (!shared) binding.memory.grow(1);
        let refused = false;
        try { String(target.render(ts)); } catch (err) { refused = /cannot render/.test(err.message); }
        if (!refused || String(source.render(ts)) !== 'client.get(url);\n') throw Error('Foreign render');
        let cloned = false;
        try { structuredClone(ts); cloned = true; } catch (err) { if (err.name !== 'DataCloneError') throw err; }
        if (cloned) throw Error('Cloned a live node');
        source.dispose();
        if (String(target.render(py)) !== 'client.get(url)\n') throw Error('Peer disposal');
      } finally {
        target.dispose();
      }
    }
    live.length = 0;
  }
  return { results, exported: binding.exported, initialMiB, loadMs, initMs, fixtureMs, paired,
    capacity, phases, runtime: !!engine };
}
// Only one translation is in flight. Keep the page out of the timed path.
async function dispatch(data) {
  if (!data.op) return exercise(data);
  const { port } = data;
  if (data.op === 'listen') {
    const receive = destination((await starts.get('python')).binding.language);
    port.onmessage = async ({ data }) => {
      try {
        port.postMessage({ value: await receive(data) });
      } catch (e) {
        port.postMessage({ error: e.stack || String(e) });
      }
    };
    return;
  }
  if (data.op !== 'translate') throw Error('Unknown operation');
  const source = (await starts.get('typescript')).binding.language;
  if (!port) {
    const target = (await starts.get('python')).binding.language;
    return translate(source, destination(target), data.round);
  }
  const send = message => new Promise((resolve, reject) => {
    port.onmessage = ({ data: { error, value } }) => error ? reject(Error(error)) : resolve(value);
    port.onmessageerror = () => reject(Error('Bad translation reply'));
    port.postMessage(message);
  });
  try {
    return await translate(source, send, data.round);
  } finally {
    port.close();
  }
}

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(() => dispatch(data)).then(
    value => self.postMessage({ value }),
    e => { self.postMessage({ error: e.stack || String(e) }); self.close(); }
  );
};
