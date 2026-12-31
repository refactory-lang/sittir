// One parsed rust file's list rebuilt item by item with `$with`, the previous
// root released at each step: the memory the rebuilds leave behind, read after
// forced GCs. `flat` renames one function of the root's list; `nested` renames
// one function inside one function's body, so each step writes the body's list
// and the root's. A fixed sequence picks the items, so every version rebuilds
// the same ones in the same order, and each rebuild names its item after its
// step, so the names left at the end say which rebuild reached each item last:
// a run in which a rebuild did not take effect throws. A rebuild of a parsed
// list keeps the list's parsed bytes and records the ranges that changed, so
// what these steps can show is memory that outlives the roots they release, and
// the counts are far enough to show it, not to the level the memory settles at.
// The paired runner's rebuilt kinds run it.
import { createHash } from 'node:crypto';
import { settle } from './held-trees.mjs';

const INNER = 4;

const sequence = (seed) => {
  let state = seed;
  return (below) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state >>> 8) % below;
  };
};

const SHAPES = {
  flat: {
    items: 1000,
    steps: 8000,
    source: (i) => `fn f${i}() { ${i} }\n`,
    names: (i) => [`f${i}`],
    namesOf: (item) => [item.name().$text()],
    rebuild: (build, item, i, step, _next, names) => {
      names[0] = `f${i}_${step}`;
      return item.$with.name(build.identifier(names[0]));
    }
  },
  nested: {
    items: 1000,
    steps: 2000,
    source: (i) => `fn f${i}() {${Array.from({ length: INNER }, (_, at) => ` fn g${at}() {}`).join('')} }\n`,
    names: () => Array.from({ length: INNER }, (_, at) => `g${at}`),
    namesOf: (item) => [...item.body().statements()].map((inner) => inner.name().$text()),
    rebuild: (build, item, _i, step, next, names) => {
      const inner = [...item.body().statements()];
      const within = next(INNER);
      names[within] = `g${within}_${step}`;
      inner[within] = inner[within].$with.name(build.identifier(names[within]));
      return item.$with.body(item.body().$with.statements(...inner));
    }
  }
};

/** `shape`'s list rebuilt in `engine`: the process and arena memory the rebuilds added, and the last root's render. `release` releases that root. `size` takes the place of the shape's `items` and `steps`, for a test. */
export async function rebuiltList(engine, shape, size = {}) {
  const { items, steps, source, names, namesOf, rebuild } = { ...SHAPES[shape], ...size };
  const expected = Array.from({ length: items }, (_, i) => names(i));
  const next = sequence(1);
  let root = engine.parse(Array.from({ length: items }, (_, i) => source(i)).join(''));
  root.statements();
  await settle();
  const baseline = process.memoryUsage();
  const parsed = engine.diagnostics?.arenaMemory?.();
  for (let step = 0; step < steps; step++) {
    const previous = root;
    const list = [...previous.statements()];
    const at = next(list.length);
    list[at] = rebuild(engine.build, list[at], at, step, next, expected[at]);
    root = previous.$with.statements(...list);
    engine.release(previous);
  }
  await settle();
  const after = process.memoryUsage();
  const arena = engine.diagnostics?.arenaMemory?.();
  const list = [...root.statements()];
  if (list.length !== items) throw new Error(`${shape}: the root holds ${list.length} of ${items} items`);
  list.forEach((item, i) => {
    const held = namesOf(item).join(' ');
    if (held !== expected[i].join(' ')) throw new Error(`${shape}: item ${i} holds ${held}, not the names its rebuilds left, ${expected[i].join(' ')}`);
  });
  const rendered = engine.render(root);
  const sha256 = createHash('sha256').update(rendered.toString()).digest('hex');
  rendered[Symbol.dispose]?.();
  return {
    items,
    steps,
    sha256,
    delta: Object.fromEntries(Object.keys(after).map((key) => [key, after[key] - baseline[key]])),
    arenaChunkBytes: arena && arena.chunks - parsed.chunks,
    release: () => engine.release(root)
  };
}
