// The Rust construction cases the paired construction worker times and the
// worker-shaped phase profile samples: public function builders and name
// edits over 2000 and 8000 roots, each named x (a name node of its own, or one
// shared) and edited to g, or each named x<i> and edited to y<i>, or each named
// x and led by the comment // c, which the edit keeps. One case builds, renders,
// edits, renders the edit, checks both texts and releases the roots and the
// edit, recording each step's window so a GC can be put in the step it ran in.
// A release ends with a call to the engine's arenaMemory, which crosses a
// batched release to native first, so the release step holds that work.
// The list edit parses a list of statements, edits it through $with to hold
// them and one item of another parse, renders that edit and releases it.
// Every check holds one text to another (sameText): a failed strict assertion
// between two nodes inspects both, engine and arena included, and diffs the
// inspections in memory without bound.
// The parsed long list (the list edit over a list longer than three arena
// chunks) and the retained population (32000 function roots kept past forced
// GCs) are here too, so every worker that measures them runs this code.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import v8 from 'node:v8';

export const CASES = [2000, 8000].flatMap((n) => [
  { n, reuse: false, many: false, commented: false },
  { n, reuse: true, many: false, commented: false },
  { n, reuse: false, many: true, commented: false },
  { n, reuse: false, many: false, commented: true }
]);
export const ROUNDS = 7;
export const caseName = ({ n, reuse, many, commented }) => `${n} ${reuse ? 'reused name' : many ? 'many names' : commented ? 'commented' : 'distinct name'}`;
export const LIST_ITEMS = 3 * 2 ** 14 + 1;
export const listTextOf = (items) => Array.from({ length: items }, (_, i) => `x${i};\n`).join('');
export const LIST_WARMUP_BATCHES = 10;
const RETAINED_BATCHES = 4;
const RETAINED_ROOTS = 8000;
const COMMENT = '// c';
const nameOf = (many, i) => (many ? `x${i}` : 'x');
const editedNameOf = (many, i) => (many ? `y${i}` : 'g');
const textOf = (n, nameAt, commented) => Array.from({ length: n }, (_, i) => `${commented ? `${COMMENT}\n` : ''}fn ${nameAt(i)}() {}`).join('\n');
export const sha = (text) => createHash('sha256').update(text).digest('hex');

function sameText(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string') throw new TypeError(`a check holds a text to a text, not ${typeof actual} to ${typeof expected}`);
  assert.equal(actual, expected);
}

/** The cases over `engine`. */
export function constructionCases(engine) {
  const b = engine.build;
  function build(n, reuse, many = false, commented = false) {
    const name = reuse ? b.identifier('x') : undefined;
    const roots = Array.from({ length: n }, (_, i) => {
      const root = b.functionItem({ name: name ?? b.identifier(nameOf(many, i)), parameters: b.parameters(), body: b.block({ statements: [] }) });
      return commented ? root.$trivia.leading(COMMENT) : root;
    });
    return { roots, name, many };
  }
  function rendered(roots) {
    return roots.map((node) => {
      const result = engine.render(node);
      try { return result.toString(); } finally { result[Symbol.dispose]?.(); }
    }).join('\n');
  }
  function edit(tree) {
    return tree.roots.map((node, i) => node.$with.name(b.identifier(editedNameOf(tree.many, i))));
  }
  function release(...lists) {
    for (const list of lists) for (const node of list) node[Symbol.dispose]?.();
    engine.diagnostics.arenaMemory?.();
  }
  function warmup(batch) {
    const tree = build(128, batch % 4 === 1, batch % 4 === 2, batch % 4 === 3);
    const changed = edit(tree);
    const length = rendered(tree.roots).length + rendered(changed).length;
    release(tree.roots, changed);
    return length;
  }
  /** One case, timed: its sample (each step's milliseconds and window) and its two texts. */
  function timed({ n, reuse, many, commented }) {
    const t0 = performance.now();
    const tree = build(n, reuse, many, commented);
    const t1 = performance.now();
    const text = rendered(tree.roots);
    const t2 = performance.now();
    const changed = edit(tree);
    const t3 = performance.now();
    const edited = rendered(changed);
    if (reuse) sameText(rendered([tree.roots[0].name()]), rendered([tree.name]));
    sameText(rendered(tree.roots), text);
    sameText(text, textOf(n, (i) => nameOf(many, i), commented));
    sameText(edited, textOf(n, (i) => editedNameOf(many, i), commented));
    const t4 = performance.now();
    release(tree.roots, changed);
    const t5 = performance.now();
    const sample = {
      n, reuse, many, commented,
      buildMs: t1 - t0, renderMs: t2 - t1, editMs: t3 - t2, releaseMs: t5 - t4, pipelineMs: t2 - t0,
      windows: { build: [t0, t1], render: [t1, t2], edit: [t2, t3], checks: [t3, t4], release: [t4, t5] }
    };
    return { sample, text, edited };
  }
  /** The list edit over `text`: its milliseconds, the edit's window and the edited text. */
  function listEdit(text) {
    const root = engine.parse(text);
    const tail = engine.parse('tail;\n');
    const items = root.statements();
    let start = performance.now();
    const changed = root.$with.statements(...items, tail.statements()[0]);
    const editWindow = [start, performance.now()];
    const editMs = editWindow[1] - start;
    start = performance.now();
    const edited = rendered([changed]);
    const renderMs = performance.now() - start;
    sameText(edited, `${text}tail;\n`);
    start = performance.now();
    release([changed]);
    const releaseMs = performance.now() - start;
    release([root, tail]);
    return { editMs, renderMs, releaseMs, editWindow, edited };
  }
  return { build, rendered, release, warmup, timed, listEdit };
}

/** Each GC `entries` holds, put in the window of `samples` it started in: per sample and step, the count and milliseconds by kind. */
export function gcBySample(samples, entries, kindName) {
  const starts = samples.flatMap((sample, at) => Object.entries(sample.windows).map(([step, [from, to]]) => ({ at, step, from, to })));
  for (const sample of samples) sample.gc = {};
  for (const entry of entries) {
    const window = starts.find(({ from, to }) => entry.startTime >= from && entry.startTime < to);
    if (window === undefined) continue;
    const kind = kindName(entry.detail?.kind);
    const step = (samples[window.at].gc[window.step] ??= {});
    const tally = (step[kind] ??= { n: 0, ms: 0 });
    tally.n += 1;
    tally.ms += entry.duration;
  }
}

const heapOf = () => {
  const heap = v8.getHeapStatistics();
  return { used: heap.used_heap_size, total: heap.total_heap_size, external: heap.external_memory };
};

/** One edit of the parsed long list over `engine`, timed: its sample. `cases` is `constructionCases` over the same engine. */
export function parsedList(engine, { listEdit }) {
  const listText = listTextOf(LIST_ITEMS);
  const arenaMemoryOf = () => engine.diagnostics.arenaMemory?.();
  return function parsedListEdit() {
    const before = { heap: heapOf(), arenaMemory: arenaMemoryOf() };
    const { editMs, renderMs, releaseMs, editWindow, edited } = listEdit(listText);
    return { items: LIST_ITEMS, editMs, renderMs, releaseMs, renderSha256: sha(edited), before, editWindow };
  };
}

/** The retained population over `cases`: 32000 function roots built after a forced GC and kept past two more, with the process memory before and after. The roots are returned so the caller holds them while it needs them. */
export function retainedPopulation({ build, rendered }) {
  assert.equal(typeof global.gc, 'function');
  global.gc(); global.gc();
  const baseline = process.memoryUsage();
  const retained = Array.from({ length: RETAINED_BATCHES }, (_, i) => build(RETAINED_ROOTS, Boolean(i % 2)));
  global.gc(); global.gc();
  const after = process.memoryUsage();
  let sink = 0;
  for (const tree of retained) sink += rendered(tree.roots).length;
  const sample = { retainedBatches: RETAINED_BATCHES, retainedFunctionRoots: RETAINED_BATCHES * RETAINED_ROOTS, baseline, after, delta: Object.fromEntries(Object.keys(after).map((key) => [key, after[key] - baseline[key]])) };
  return { sample, retained, sink };
}
