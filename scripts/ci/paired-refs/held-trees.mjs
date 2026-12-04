// The held-tree measure: every corpus entry parsed once, read or not, kept or
// dropped, between two readings of process.memoryUsage(), each taken after two
// forced GCs. The held worker and the paired runner's worker both run it.
export const HELD_MODES = {
  read: 'Every corpus entry parsed once and kept; every node of every tree read through $query().$descendants, and each leaf\'s $text() read. The trees stay referenced until after the measure.',
  unread: 'Every corpus entry parsed once and kept; nothing read. The trees stay referenced until after the measure.',
  dropped: 'Every corpus entry parsed once; every node of every tree read through $query().$descendants, and each leaf\'s $text() read; then every tree dropped without a release or a dispose, so only collection frees it.'
};

/** Two forced GCs, each followed by a 50 ms yield for finalizers. */
export async function settle() {
  for (let n = 0; n < 2; n++) { globalThis.gc(); await new Promise((resolve) => setTimeout(resolve, 50)); }
}

/** `entries` parsed with `engine` and held as `mode` says: what was read and the memory it holds. `release` disposes the trees still held. */
export async function heldTrees(engine, entries, mode) {
  await settle();
  const baseline = process.memoryUsage();
  let held = entries.map((entry) => engine.parse(entry.source));
  let nodes = 0;
  let leaves = 0;
  let sink = 0;
  if (mode !== 'unread') {
    for (const tree of held) {
      for (const node of tree.$query().$descendants) {
        nodes++;
        if (typeof node.$text === 'function') { leaves++; sink += node.$text().length; }
      }
    }
  }
  const trees = held.length;
  if (mode === 'dropped') held = undefined;
  await settle();
  const after = process.memoryUsage();
  const release = () => {
    for (const tree of held ?? []) tree[Symbol.dispose]?.();
    held = undefined;
  };
  return { entries: trees, nodes, leaves, baseline, after, delta: Object.fromEntries(Object.keys(after).map((key) => [key, after[key] - baseline[key]])), sink, release };
}
