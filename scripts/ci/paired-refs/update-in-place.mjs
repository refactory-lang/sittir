// One parsed rust file of n functions edited in place with `$update`, each
// edit timed alone, in the order a tree meets them: the first rename after
// the read, a rename of an item nothing touched yet, a rename of the first
// item again, a reverse of the list, a print, the same print again, then a
// rename and its print, and a reverse. A second read of the same text times a
// reverse as its first edit, a third one rename and its print. An edit's time
// depends on what stood before it: a record as its read left it, one an edit
// changed, or one a print left; a print's on that and on how much changed
// since. n is 800 and 6400, so a row that grows with the list shows it. The
// edited tree's print is checked, past its whitespace, against the names the
// edits leave in their order, and its digest is the fact two versions must
// agree on. A tree's release ends with a call to the engine's arenaMemory,
// which crosses the batched release, so no tree's release is timed in the
// next one's edits.
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export const UPDATED_LIST_ITEMS = [800, 6400];
export const updatedListName = (n) => `${n} updated items`;

const item = (name) => `fn ${name}(a: A) -> R {\n    a();\n    b + 1;\n}\n`;
const spelled = (text) => text.replace(/\s/g, '');

/** The updated lists over `engine`: `timed(n)` reads one of n items, times each edit and the print, checks the text the edits leave and releases its trees. */
export function updatedLists(engine) {
  const printed = (root) => {
    const result = engine.render(root);
    try { return result.toString(); } finally { result[Symbol.dispose]?.(); }
  };
  function timed(n) {
    const names = Array.from({ length: n }, (_, i) => `f${i}`);
    const source = names.map(item).join('\n');
    const root = engine.parse(source);
    const steps = {};
    const time = (step, run) => {
      const start = performance.now();
      const out = run();
      steps[step] = performance.now() - start;
      return out;
    };
    const renamed = (step, tree, at, name) => {
      const held = tree.statements()[at];
      time(step, () => held.$update((draft) => void (draft.name = name)));
    };
    const rename = (step, at, name) => {
      renamed(step, root, at, name);
      names[at] = name;
    };
    const reverse = (step, tree) => time(step, () => tree.$update((draft) => void draft.statements.reverse()));
    const [first, second, third] = [n >> 1, n >> 2, n >> 3];
    rename('firstRenameMs', first, 'x');
    rename('secondRenameMs', second, 'y');
    rename('repeatRenameMs', first, 'z');
    reverse('reverseMs', root);
    names.reverse();
    const print = time('printMs', () => printed(root));
    if (time('printAgainMs', () => printed(root)) !== print) throw new Error(`the ${n} updated items print another text the second time`);
    rename('renameAfterPrintMs', third, 'w');
    time('printAfterRenameMs', () => printed(root));
    reverse('reverseAfterPrintMs', root);
    names.reverse();
    const fresh = engine.parse(source);
    reverse('firstReverseMs', fresh);
    const text = printed(root);
    if (spelled(text) !== spelled(names.map(item).join(''))) throw new Error(`the ${n} updated items print as ${JSON.stringify(text.slice(0, 80))}…, not the names their edits left`);
    const turned = printed(fresh);
    if (spelled(turned) !== spelled(Array.from({ length: n }, (_, i) => item(`f${n - 1 - i}`)).join(''))) throw new Error(`the ${n} items reversed as a first edit print as ${JSON.stringify(turned.slice(0, 80))}…, not in reverse`);
    const once = engine.parse(source);
    renamed('onlyRenameMs', once, first, 'x');
    const one = time('printOnlyRenameMs', () => printed(once));
    if (one !== source.replace(`fn f${first}(`, 'fn x(')) throw new Error(`the ${n} items with one renamed print as ${JSON.stringify(one.slice(0, 80))}…, not their source with that name`);
    root[Symbol.dispose]?.();
    fresh[Symbol.dispose]?.();
    once[Symbol.dispose]?.();
    engine.diagnostics?.arenaMemory?.();
    return { steps, sha256: createHash('sha256').update(text).update(turned).update(one).digest('hex') };
  }
  return { timed };
}
