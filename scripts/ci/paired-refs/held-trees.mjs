// The held-tree measure: every corpus entry parsed once, read or not, kept or
// dropped, between two readings of process.memoryUsage(), each taken after two
// forced GCs. The paired runner's held kinds run it.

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
  const arena = engine.diagnostics?.arenaMemory?.();
  const sourceBytes = entries.reduce((sum, entry) => sum + Buffer.byteLength(entry.source), 0);
  const release = () => {
    for (const tree of held ?? []) tree[Symbol.dispose]?.();
    held = undefined;
  };
  return { entries: trees, nodes, leaves, sourceBytes, arena, baseline, after, delta: Object.fromEntries(Object.keys(after).map((key) => [key, after[key] - baseline[key]])), sink, release };
}
