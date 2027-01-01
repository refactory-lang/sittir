// One parsed rust file of n functions edited in place with `$update`, each
// edit timed alone, in the order a tree meets them: the first rename after the
// read, a rename of an item nothing touched yet, a rename of the first item
// again, a reverse of the list, a print, the same print again, then a rename
// and its print, and a reverse. A second read of the same text times a reverse
// as its first edit, a third one rename, its print and the same print again,
// then a copy of an item nothing touched, one of the renamed item, and rounds
// of a rename and its print: first with no turn of the event loop between
// them, then with SETTLING_TURNS after each, whose own time is a row too,
// since an engine can leave work to them. Then a round over a file an eighth
// as long: read, rename, print, copy one item, release. The last rows are
// rounds with no turn between them over a printed tree: of one item each time,
// and over the items as the methods of impl blocks, of one block or of each
// block in turn (BLOCK_ROUNDS). An edit's time depends on what stood before
// it: a record as its read left it, one an edit changed, or one a print left;
// a print's on that and on how much changed since. n is 800 and 6400, so a row
// that grows with the list shows it. The edited tree's print is checked, past
// its whitespace, against the names the edits leave in their order, and its
// digest is the fact two versions must agree on. A tree's release ends with a
// call to the engine's arenaMemory, which crosses the batched release, so no
// tree's release is timed in the next one's edits.
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export const UPDATED_LIST_ITEMS = [800, 6400];
export const updatedListName = (n) => `${n} updated items`;

const ROUNDS = 10;
const SETTLING_TURNS = 64;
/** The rounds over the methods of `impl` blocks: the row, how many blocks share the n methods, and how many of them are changed in turn. */
const BLOCK_ROUNDS = [['oneBlockRoundsMs', 2, 1], ['twoBlocksRoundsMs', 2, 2], ['threeBlocksRoundsMs', 3, 3], ['eightBlocksRoundsMs', 8, 8]];
const turn = () => new Promise((resolve) => setImmediate(resolve));

const method = (name) => `    fn ${name}(a: A) -> R {\n        a();\n        b + 1;\n    }\n`;
const item = (name) => `fn ${name}(a: A) -> R {\n    a();\n    b + 1;\n}\n`;
const spelled = (text) => text.replace(/\s/g, '');

/** The updated lists over `engine`: `timed(n)` reads one of n items, times each edit and the print, checks the text the edits leave and releases its trees; it turns the event loop where a row says so. */
export function updatedLists(engine) {
  const printed = (root) => {
    const result = engine.render(root);
    try { return result.toString(); } finally { result[Symbol.dispose]?.(); }
  };
  async function timed(n) {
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
    if (time('printOnlyRenameAgainMs', () => printed(once)) !== one) throw new Error(`the ${n} items with one renamed print another text the second time`);
    const copied = (tree, at) => tree.statements()[at].$with.name(engine.build.identifier('c'));
    const copies = [time('copyAfterPrintMs', () => copied(once, second)), time('copyChangedAfterPrintMs', () => copied(once, first))];
    for (const copy of copies) if (!spelled(printed(copy)).startsWith('fnc(a:A)->R{')) throw new Error(`a copy of one of the ${n} items prints as ${JSON.stringify(printed(copy))}`);
    for (const copy of copies) copy[Symbol.dispose]?.();
    const round = (tree, k) => {
      tree.statements()[k * 3].$update((draft) => void (draft.name = `w${k}`));
      return printed(tree);
    };
    let last;
    time('roundsMs', () => {
      for (let k = 0; k < ROUNDS; k++) last = round(once, k);
    });
    steps.settledRoundsMs = 0;
    steps.settlingTurnsMs = 0;
    for (let k = 0; k < ROUNDS; k++) {
      const start = performance.now();
      for (let turns = 0; turns < SETTLING_TURNS; turns++) await turn();
      const settled = performance.now();
      last = round(once, k + ROUNDS);
      steps.settledRoundsMs += performance.now() - settled;
      steps.settlingTurnsMs += settled - start;
    }
    const looped = Array.from({ length: n }, (_, i) => (i === first ? 'x' : i % 3 === 0 && i < 6 * ROUNDS ? `w${i / 3}` : `f${i}`));
    if (last !== looped.map(item).join('\n')) throw new Error(`the ${n} items renamed in rounds print as ${JSON.stringify(last.slice(0, 80))}…, not their source with those names`);
    const rounds = last;
    const part = names.slice(0, n >> 3).map((_, i) => item(`f${i}`)).join('\n');
    time('fileRoundsMs', () => {
      for (let k = 0; k < ROUNDS; k++) {
        const file = engine.parse(part);
        round(file, k);
        copied(file, 1)[Symbol.dispose]?.();
        file[Symbol.dispose]?.();
      }
    });
    const loop = (step, tree, renameAt) => {
      const renamed = (k) => {
        renameAt(k).$update((draft) => void (draft.name = `v${k}`));
        return printed(tree);
      };
      renamed(ROUNDS);
      time(step, () => {
        for (let k = 0; k < ROUNDS; k++) last = renamed(k);
      });
    };
    const loops = [];
    loop('sameItemRoundsMs', once, () => once.statements()[first]);
    loops.push(last);
    if (last !== looped.map((name, i) => item(i === first ? `v${ROUNDS - 1}` : name)).join('\n')) throw new Error(`one of the ${n} items renamed in rounds prints as ${JSON.stringify(last.slice(0, 80))}…, not with its last name`);
    for (const [step, count, changed] of BLOCK_ROUNDS) {
      const blocks = engine.parse(Array.from({ length: count }, (_, block) => `impl T${block} {\n${names.slice(0, Math.floor(n / count)).map((_, i) => method(`f${i}`)).join('\n')}}\n`).join('\n'));
      loop(step, blocks, (k) => blocks.statements()[k % changed].body()[k * 3]);
      loops.push(last);
      const renames = last.split('\n    fn v').length - 1;
      if (renames !== ROUNDS + 1) throw new Error(`the methods of ${count} blocks renamed in rounds print ${renames} new names, not ${ROUNDS + 1}`);
      blocks[Symbol.dispose]?.();
    }
    root[Symbol.dispose]?.();
    fresh[Symbol.dispose]?.();
    once[Symbol.dispose]?.();
    engine.diagnostics?.arenaMemory?.();
    return { steps, sha256: createHash('sha256').update(text).update(turned).update(one).update(rounds).update(loops.join('')).digest('hex') };
  }
  return { timed };
}
