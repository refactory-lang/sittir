// One parsed rust file's list rebuilt item by item with `$with`, the previous
// root released at each step: the memory the rebuilds leave behind, read after
// forced GCs. `flat` rebuilds one function of the root's list; `nested`
// rebuilds one function inside one function's body, so each step writes the
// body's list and the root's. A fixed sequence picks the items, so every
// version rebuilds the same ones in the same order. The step counts are far
// enough to separate a list's run kept in a shared chunk from one freed with
// its holder, not to the level either settles at. The paired runner's rebuilt
// kinds run it.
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

const renamed = (node) => node.$with.name(node.name());

const SHAPES = {
  flat: {
    items: 1000,
    steps: 8000,
    item: (i) => `fn f${i}() { ${i} }\n`,
    rebuild: (item) => renamed(item)
  },
  nested: {
    items: 3000,
    steps: 6000,
    item: (i) => `fn f${i}() {${Array.from({ length: INNER }, (_, at) => ` fn g${at}() {}`).join('')} }\n`,
    rebuild: (item, next) => {
      const inner = [...item.body().statements()];
      const within = next(INNER);
      inner[within] = renamed(inner[within]);
      return item.$with.body(item.body().$with.statements(...inner));
    }
  }
};

/** `shape`'s list rebuilt in `engine`: the process and arena memory the rebuilds added, and the last root's render. `release` releases that root. */
export async function rebuiltList(engine, shape) {
  const { items, steps, item, rebuild } = SHAPES[shape];
  const source = Array.from({ length: items }, (_, i) => item(i)).join('');
  const next = sequence(1);
  let root = engine.parse(source);
  root.statements();
  await settle();
  const baseline = process.memoryUsage();
  const parsed = engine.diagnostics?.arenaMemory?.();
  for (let step = 0; step < steps; step++) {
    const previous = root;
    const list = [...previous.statements()];
    const at = next(list.length);
    list[at] = rebuild(list[at], next);
    root = previous.$with.statements(...list);
    engine.release(previous);
  }
  await settle();
  const after = process.memoryUsage();
  const arena = engine.diagnostics?.arenaMemory?.();
  const rendered = engine.render(root);
  const sha256 = createHash('sha256').update(rendered.toString()).digest('hex');
  rendered[Symbol.dispose]?.();
  return {
    items: root.statements().length,
    steps,
    sha256,
    delta: Object.fromEntries(Object.keys(after).map((key) => [key, after[key] - baseline[key]])),
    arenaChunkBytes: arena && arena.chunks - parsed.chunks,
    release: () => engine.release(root)
  };
}
