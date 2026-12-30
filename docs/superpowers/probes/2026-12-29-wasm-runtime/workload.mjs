// One whole-file rename. Validate each sample before reporting phase times.
export async function measure(language, storage, grow = () => {}) {
  const count = 128;
  const lines = Array.from({ length: count }, (_, i) => 'fn item_' + i + '() {}\n');
  const source = lines.join('');
  const expected = source.replace('item_64', 'updated');
  const engine = await language.createEngine({ nodeStorage: storage });
  const trials = [];
  try {
    for (let pass = 0; pass < 6; pass++) {
      const scope = engine.scope();
      try {
        const start = performance.now();
        const root = engine.parse(source);
        const parsed = performance.now();
        const functions = root.$query().$descendants.ofType(engine.kinds.FunctionItem);
        const hit = functions.where(f => f.name.eq('item_64')).at(0);
        const queried = performance.now();
        if (pass === 0) grow();
        const name = hit.name().$render();
        if (name !== 'item_64') throw Error('Lost name after growth');
        const read = performance.now();
        hit.$update(draft => { draft.name = 'updated'; });
        const edited = performance.now();
        const output = String(engine.render(root));
        const rendered = performance.now();
        if (output !== expected || String(engine.render(engine.parse(output))) !== expected) {
          throw Error('Rust workload changed untouched bytes');
        }
        if (pass) trials.push({ parse: parsed - start, query: queried - parsed, read: read - queried,
          edit: edited - read, render: rendered - edited });
      } finally {
        scope[Symbol.dispose]();
      }
    }
  } finally {
    engine.dispose();
  }
  return Object.fromEntries(Object.keys(trials[0]).map(key => [key, trials.map(row => row[key]).sort((a,b) => a - b)[2]]));
}
