// One rust list of n items, each a parsed name led by the comment /* c */,
// placed in reverse order into a built array expression and rendered. Every
// item is a leaf at a site of the one built holder, so building the list
// copies each item's comment to the holder's rows and rendering reads each
// item's sides at its site there: the list's time grows with n only as each
// of those lookups does. n doubles from 800 to 6400. Each render is checked,
// past its whitespace, against the reversed list's names each led by its
// comment, and its digest is the fact two versions must agree on. A list's
// release ends with a call to the engine's arenaMemory, which crosses the
// batched release, so no list's release is timed in the next list's build.
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export const COMMENTED_LIST_ITEMS = [800, 1600, 3200, 6400];
const COMMENT = '/* c */';
export const commentedListName = (n) => `${n} commented items`;

/** The commented lists over `engine`: `timed(n)` builds and renders one of n items, timing each step, checks its text and releases it. */
export function commentedLists(engine) {
  function timed(n) {
    const names = Array.from({ length: n }, (_, i) => `a${i}`);
    const root = engine.parse(`const A: [u8; ${n}] = [${names.map((name) => `${COMMENT} ${name}`).join(', ')}];\n`);
    const items = [...root.statements()[0].value().elements()].reverse();
    const t0 = performance.now();
    const list = engine.build.arrayExpressionList({ elements: items });
    const t1 = performance.now();
    const result = engine.render(list);
    let text;
    try { text = result.toString(); } finally { result[Symbol.dispose]?.(); }
    const t2 = performance.now();
    const expected = `[${names.reverse().map((name) => `${COMMENT}${name}`).join(',')}]`.replace(/\s/g, '');
    const spelled = text.replace(/\s/g, '');
    if (spelled !== expected) throw new Error(`the ${n} commented items render as ${JSON.stringify(text.slice(0, 80))}…, which spells not ${JSON.stringify(expected.slice(0, 80))}…`);
    list[Symbol.dispose]?.();
    root[Symbol.dispose]?.();
    engine.diagnostics?.arenaMemory?.();
    return { buildMs: t1 - t0, renderMs: t2 - t1, sha256: createHash('sha256').update(text).digest('hex') };
  }
  return { timed };
}
