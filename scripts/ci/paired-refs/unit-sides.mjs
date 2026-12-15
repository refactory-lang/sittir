// One rust function of n compound assignments, parsed, and a block comment
// written before each assignment's operator: a side of a unit of a parsed
// node, through the version's own writeUnitSides. n is 250 and 1000. The
// writes are timed, then the render; its text is checked against the source
// with each operator led by the comment, and its digest is the fact two
// versions must agree on. A function's release ends with a call to the
// engine's arenaMemory, which crosses the batched release.
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export const UNIT_SIDE_WRITES = [250, 1000];
export const unitSidesName = (n) => `${n} unit sides`;

/** The unit side writes over `engine`: `timed(n)` parses a function of n compound assignments, writes a comment before each operator, renders it, checks its text and releases it. */
export function unitSides(engine, writeUnitSides) {
  function timed(n) {
    const source = `fn f() {\n${Array.from({ length: n }, (_, i) => `    x${i} += ${i};\n`).join('')}}\n`;
    const root = engine.parse(source);
    const assignments = [...root.$query().$descendants.ofType(engine.kinds.CompoundAssignmentExpr)];
    if (assignments.length !== n) throw new Error(`the function of ${n} assignments reads ${assignments.length}`);
    const comments = assignments.map(() => engine.build.blockComment(engine.build.blockCommentRegular(' c ')));
    const t0 = performance.now();
    for (let i = 0; i < n; i++) writeUnitSides(assignments[i], [{ slot: '_operator', item: 0, leading: [comments[i]] }]);
    const t1 = performance.now();
    const text = root.$render();
    const t2 = performance.now();
    const expected = source.replace(/ \+= /g, ' /* c */ += ');
    if (text !== expected) throw new Error(`the ${n} unit sides render as ${JSON.stringify(text.slice(0, 80))}…, not ${JSON.stringify(expected.slice(0, 80))}…`);
    root[Symbol.dispose]?.();
    engine.diagnostics?.arenaMemory?.();
    return { writeMs: t1 - t0, renderMs: t2 - t1, sha256: createHash('sha256').update(text).digest('hex') };
  }
  return { timed };
}
