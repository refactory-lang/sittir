// One timed pass of the corpus phases over every source: parse, render, a
// same-value edit of each root's settable members (each edit result released
// after the timed edit, releaseMs), then every descendant of each parsed root
// through $query (queryMs), then a whole-tree read (depth: Infinity),
// then each leaf's $text over the whole trees read once and then read
// again ten times over (textReadMs, textRereadMs), and the same over the grammar's non-ASCII
// sources (nonAsciiTextReadMs, nonAsciiTextRereadMs). The built side
// (built-text.mjs) runs the validator's rebuild, tooling a product run never
// loads, so its pass (builtBatch) runs in a worker of its own
// (built-worker.mjs) and the corpus pass loads none of it.
// Every parse adopts its source's style (adoptStyle), as a version that infers
// the style per tree does on its own, so the versions parse and edit alike; a
// version whose parse takes no such option ignores it. Adopting sets the
// engine's style, and the edits render after every parse, so each entry's edits
// render after an untimed adopting re-parse of that entry, released at once
// (editRenders). Adopting is engine-wide, so a batch adopts only on an engine
// no other thread parses on. The roots, renders, edit renders and whole trees
// stay live until the caller drops the result. The parse, render and edit
// phases are exported on their own, so a probe of one phase runs the code this
// pass times. The edit phase pushes each edit's entry index and member key into
// `labels` when it is given, in the same walk that decides which members it
// edits.
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export const hash = (texts) => createHash('sha256').update(JSON.stringify(texts)).digest('hex');

const ADOPT = { adoptStyle: true };

export const parsePhase = (engine, sources) => sources.map((source) => engine.parse(source, ADOPT));

export const renderPhase = (engine, roots) => roots.map((node) => {
  const rendered = engine.render(node);
  try { return rendered.toString(); } finally { rendered[Symbol.dispose]?.(); }
});

export const editPhase = (roots, labels) => roots.flatMap((node, entry) => Object.keys(node.$with ?? {}).sort().flatMap((key) => {
  const setter = node.$with[key];
  if (typeof setter !== 'function' || typeof node[key] !== 'function') return [];
  labels?.push({ entry, key });
  const value = node[key]();
  return [Array.isArray(value) && setter.length === 0 ? setter.call(node.$with, ...value) : setter.call(node.$with, value)];
}));

export function editRenders(engine, sources, changed, labels) {
  let adopted;
  return changed.map((node, at) => {
    const { entry } = labels[at];
    if (entry !== adopted) {
      engine.parse(sources[entry], ADOPT)[Symbol.dispose]?.();
      adopted = entry;
    }
    return node.$render();
  });
}

const NON_ASCII = /[\u0080-￿]/;
const REPEAT = 400;
export const REREADS = 10;
const SYNTHETIC = {
  rust: (i) => `fn é${i}() { let s = "日本🎉 pöop"; }\n`,
  python: (i) => `def é${i}():\n    s = "日本🎉 pöop"\n`,
  typescript: (i) => `function é${i}() { const s = "日本🎉 pöop"; }\n`,
  regex: (i) => `${i ? '|' : ''}日本🎉é${i}pöop`,
  scm: (i) => `; 日本🎉 pöop ${i}\n(identifier) @name\n`
};

// The sources the non-ASCII text phases read: the corpus entries holding a
// non-ASCII byte, then one synthetic source of the grammar, REPEAT units of
// non-ASCII identifiers or text.
export const nonAsciiSources = (grammar, sources) => [...sources.filter((source) => NON_ASCII.test(source)), Array.from({ length: REPEAT }, (_, i) => SYNTHETIC[grammar](i)).join('')];

const leavesOf = (roots) => roots.flatMap((root) => Array.from(root.$query().$descendants).filter((node) => typeof node.$text === 'function'));

// Each timed loop is a function of its own, so a deopt in the untimed work
// around it cannot drop the loop to a lower tier partway through a run.
function readEach(leaves, slots) {
  const texts = leaves.map((leaf) => leaf.$text());
  for (const [node, accessor] of slots) texts.push(node[accessor]() ?? '');
  return texts;
}

function readEachAgain(leaves, slots) {
  let length = 0;
  for (let pass = 0; pass < REREADS; pass++) {
    for (const leaf of leaves) length += leaf.$text().length;
    for (const [node, accessor] of slots) length += (node[accessor]() ?? '').length;
  }
  return length;
}

// Each leaf's `$text`, then each slot's value (a node and its text accessor),
// read once, then read again REREADS times over, each timed; the texts of the
// first read.
export function timedReads(leaves, slots = []) {
  let start = performance.now();
  const texts = readEach(leaves, slots);
  const readMs = performance.now() - start;
  start = performance.now();
  const length = readEachAgain(leaves, slots);
  const rereadMs = performance.now() - start;
  if (length !== REREADS * texts.reduce((sum, text) => sum + text.length, 0)) throw new Error('a reader read again gave other text');
  return { readMs, rereadMs, texts };
}

// Every leaf's `$text` under `roots`, through `timedReads`.
export const textPhase = (roots) => timedReads(leavesOf(roots));

export function corpusBatch(engine, sources, nonAscii = []) {
  let start = performance.now();
  const roots = parsePhase(engine, sources);
  const parseMs = performance.now() - start;
  start = performance.now();
  const renders = renderPhase(engine, roots);
  const renderMs = performance.now() - start;
  const editLabels = [];
  start = performance.now();
  const changed = editPhase(roots, editLabels);
  const editMs = performance.now() - start;
  const editedRenders = editRenders(engine, sources, changed, editLabels);
  start = performance.now();
  for (const node of changed) node[Symbol.dispose]?.();
  const releaseMs = performance.now() - start;
  start = performance.now();
  const queried = roots.reduce((count, root) => count + Array.from(root.$query().$descendants).length, 0);
  const queryMs = performance.now() - start;
  start = performance.now();
  const wholes = sources.map((source) => engine.parse(source, { ...ADOPT, depth: Infinity }));
  const wholeReadMs = performance.now() - start;
  const text = textPhase(wholes);
  const foreign = nonAscii.map((source) => engine.parse(source, { ...ADOPT, depth: Infinity }));
  const nonAsciiText = textPhase(foreign);
  for (const node of foreign) node[Symbol.dispose]?.();
  const times = { parseMs, renderMs, editMs, releaseMs, queryMs, wholeReadMs, pipelineMs: parseMs + renderMs, textReadMs: text.readMs, textRereadMs: text.rereadMs, nonAsciiTextReadMs: nonAsciiText.readMs, nonAsciiTextRereadMs: nonAsciiText.rereadMs };
  const texts = [...text.texts, ...nonAsciiText.texts];
  return { times, queried, roots, renders, editedRenders, editLabels, wholes, texts };
}

// One timed pass of the built side over every source and the grammar's
// non-ASCII sources, each read whole (depth: Infinity, untimed): the trees
// rebuilt through the factories, their leaf texts read once and then again
// (builtTextReadMs, builtTextRereadMs, builtNonAsciiTextReadMs,
// builtNonAsciiTextRereadMs). The whole trees are released before it returns.
export function builtBatch(engine, sources, nonAscii, built) {
  const split = leafSplitOf(engine, sources, nonAscii, built);
  const wholes = sources.map((source) => engine.parse(source, { ...ADOPT, depth: Infinity }));
  const foreign = nonAscii.map((source) => engine.parse(source, { ...ADOPT, depth: Infinity }));
  const ascii = built.phase(wholes);
  const others = built.phase(foreign);
  for (const node of [...wholes, ...foreign]) node[Symbol.dispose]?.();
  const times = { builtTextReadMs: ascii.readMs, builtTextRereadMs: ascii.rereadMs, builtNonAsciiTextReadMs: others.readMs, builtNonAsciiTextRereadMs: others.rereadMs, ...split.times };
  return { times, texts: [...ascii.texts, ...others.texts], counts: { ascii: ascii.counts, nonAscii: others.counts, split: split.counts } };
}

const LEAF_KINDS = ['literal', 'placed', 'parsed', 'linked'];
const LEAF_STEPS = [['acquireMs', 'AcquireMs'], ['firstMs', 'FirstTextMs'], ['againMs', 'TextAgainMs']];
const leafRowName = (corpus, kind) => (corpus === '' ? kind : `${corpus}${kind[0].toUpperCase()}${kind.slice(1)}`);

// The leaf split's rows (built-text.mjs, leafSplit): per kind of leaf, the
// time to get the leaves, their first $text and REREADS more, over the corpus
// and over the non-ASCII sources (nonAscii...).
export const LEAF_SPLIT_PHASES = ['', 'nonAscii'].flatMap((corpus) => LEAF_KINDS.flatMap((kind) => LEAF_STEPS.map(([, step]) => `${leafRowName(corpus, kind)}${step}`)));

// The leaf split over whole reads of `sources` and of `nonAscii` made for it
// alone and released before it returns: each row's time, and each kind's leaf
// count and text length, which every batch must repeat.
function leafSplitOf(engine, sources, nonAscii, built) {
  const times = {};
  const counts = {};
  for (const [corpus, texts] of [['', sources], ['nonAscii', nonAscii]]) {
    const roots = texts.map((source) => engine.parse(source, { ...ADOPT, depth: Infinity }));
    const rows = built.leafSplit(roots);
    for (const node of roots) node[Symbol.dispose]?.();
    for (const kind of LEAF_KINDS) {
      const name = leafRowName(corpus, kind);
      for (const [field, step] of LEAF_STEPS) times[`${name}${step}`] = rows[kind][field];
      counts[name] = [rows[kind].count, rows[kind].length];
    }
  }
  return { times, counts };
}
