// The last of a method's twelve slots, its body, written in each of n parsed
// rust methods: by the setter (`$with.body(block)`) and by a draft
// (`$withEdits`). A write names one slot among the kind's slots, so the last
// one of a kind with the most slots costs the most to find. Both leave the
// parsed file as it is, and what they make is rendered and checked: the
// digest is the fact two versions must agree on. The blocks are built before
// the clock starts.
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export const WRITTEN_METHODS = 2000;
export const writtenMethodsName = `${WRITTEN_METHODS} written methods`;

const method = (i, body) => `pub default const async unsafe extern "C" fn m${i}<T>(a: A) -> R where T: B ${body}`;
const spelled = (text) => text.replace(/\s/g, '');

/** The writes over `engine`: `timed()` reads a file of methods, times each way to write their bodies, checks what they made and releases it. */
export function writtenBodies(engine) {
  const text = (node) => {
    const result = engine.render(node);
    try { return result.toString(); } finally { result[Symbol.dispose]?.(); }
  };
  function timed() {
    const root = engine.parse(`impl S {\n${Array.from({ length: WRITTEN_METHODS }, (_, i) => method(i, '{ a(); }')).join('\n')}\n}\n`);
    const methods = [...root.statements()[0].body()];
    if (methods.length !== WRITTEN_METHODS) throw new Error(`the file reads as ${methods.length} methods, not ${WRITTEN_METHODS}`);
    const steps = {};
    const hash = createHash('sha256');
    const write = (step, writing) => {
      const blocks = methods.map(() => engine.build.block());
      const made = Array.from({ length: WRITTEN_METHODS });
      const start = performance.now();
      for (let i = 0; i < WRITTEN_METHODS; i++) made[i] = writing(methods[i], blocks[i]);
      steps[step] = performance.now() - start;
      made.forEach((node, i) => {
        const written = text(node);
        if (spelled(written) !== spelled(method(i, '{}'))) throw new Error(`method ${i} of ${step} prints as ${JSON.stringify(written)}, not with an empty body`);
        hash.update(written);
      });
      for (const node of made) node[Symbol.dispose]?.();
    };
    write('setMs', (node, block) => node.$with.body(block));
    write('draftMs', (node, block) => node.$withEdits((draft) => void (draft.body = block)));
    root[Symbol.dispose]?.();
    return { steps, sha256: hash.digest('hex') };
  }
  return { timed };
}
