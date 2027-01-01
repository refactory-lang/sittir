import { asMap } from '../2026-12-29-wasm-runtime/map.mjs';

// Keep the witnesses narrow enough to certify that the entire projected
// selection is portable. No stringify/parse round trip in either path.
const cases = {
  call: { source: 'client.fetch(url);\n', expected: 'client.fetch(url)\n' },
  map: { source: 'client.request({url: path});\n', expected: '{"url": path}\n' },
  batch: {
    source: Array.from({ length: 24 }, (_, i) => 'client.fetch(value' + i + ');\n').join(''),
    expected: Array.from({ length: 24 }, (_, i) => 'client.fetch(value' + i + ')\n').join('')
  }
};

function project(direct, portable, name) {
  const scope = direct.scope();
  try {
    const root = direct.parse(cases[name].source);
    const calls = root.$query().$descendants.ofType(direct.kinds.portable.expression.call.member);
    const items = [];
    for (const call of calls) {
      const selected = name === 'map' ? call.arguments()[0] : call;
      const item = portable.project(selected, () => { throw Error('Unresolved source node'); });
      items.push(item);
    }
    if (items.length !== (name === 'batch' ? 24 : 1)) throw Error('Wrong selection size');
    return items;
  } finally {
    scope[Symbol.dispose]();
  }
}

function lower(item) {
  const mapped = asMap(item, { plain: true, ordered: true });
  if (mapped.warning) throw Error(mapped.warning.route + ': ' + mapped.warning.reason);
  return mapped.value;
}

function rebuild(engine, { name, items }) {
  const scope = engine.scope();
  try {
    const statements = name === 'map' ? items.map(lower) : items;
    const output = String(engine.render(engine.build.file({ statements })));
    const parsed = engine.parse(output).statements;
    if (parsed.length !== items.length) throw Error('Wrong Python statement count');
    for (const [i, node] of parsed.entries()) {
      const valid = name === 'map'
        ? node.$path === 'expression.collection.map' && node.elements[0].key.elements[0].$value === 'url'
          && node.elements[0].value === 'path'
        : node.$path === 'expression.call.member' && node.arguments[0] === (name === 'call' ? 'url' : 'value' + i);
      if (!valid) throw Error('Python reparse failed for ' + name);
    }
    return output;
  } finally {
    scope[Symbol.dispose]();
  }
}

// The same destination runs locally or on the far end of a MessageChannel.
// Setup and teardown never enter a timed iteration.
export function destination(python) {
  let target;
  return async message => {
    if (message.open) {
      target = await python.createEngine({ nodeStorage: message.open, api: 'portable' });
    } else if (message.close) {
      target.dispose();
      target = undefined;
    } else if (message.control) {
      return { output: cases[message.name].expected, targetMs: 0 };
    } else {
      const start = performance.now();
      const output = rebuild(target, message);
      return { output, targetMs: performance.now() - start };
    }
  };
}

export const witnesses = Object.keys(cases);
export const storages = ['object', 'arena'];

export async function translate(typescript, send, round, count = 12, warmups = 3) {
  const timings = {};
  for (const mode of round % 2 ? storages : [...storages].reverse()) {
    await send({ open: mode });
    const direct = await typescript.createEngine({ nodeStorage: mode });
    const portable = await typescript.createEngine({ nodeStorage: mode, api: 'portable' });
    timings[mode] = {};
    let detached;
    try {
      for (let j = 0; j < witnesses.length; j++) {
        const name = witnesses[(j + round) % witnesses.length];
        const row = timings[mode][name] = { count, sourceMs: 0, targetMs: 0, totalMs: 0, controlMs: 0 };
        let selection;
        for (let i = -warmups; i < count; i++) {
          const start = performance.now();
          const items = project(direct, portable, name);
          const projected = performance.now();
          const { output, targetMs } = await send({ name, items });
          const end = performance.now();
          if (output !== cases[name].expected) throw Error(name + ' rendered ' + JSON.stringify(output));
          selection = items;
          if (i >= 0) {
            row.sourceMs += projected - start;
            row.targetMs += targetMs;
            row.totalMs += end - start;
          }
        }
        // Repeat the same round trip with the last projection and the same
        // reply size, bypassing both engines. Never subtract this from total.
        const control = { name, items: selection, control: true };
        await send(control);
        const before = performance.now();
        for (let i = 0; i < count; i++) {
          const reply = await send(control);
          if (reply.output !== cases[name].expected) throw Error('Incorrect control reply');
        }
        row.controlMs = performance.now() - before;
      }
      detached = project(direct, portable, 'map');
    } finally {
      portable.dispose();
      direct.dispose();
    }
    const { output } = await send({ name: 'map', items: detached });
    if (output !== cases.map.expected) throw Error('Translation depends on a disposed source');
    await send({ close: true });
  }
  return timings;
}
