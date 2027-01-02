// A rust function with two modifiers its path doesn't keep, built by the
// portable builders in three ways: named in the structure's `$modifiers`, by
// the steps behind a function kept in a variable, and by the steps written
// out at every call. A version without the steps names them in the structure
// each time, so its rows are what a step is measured against. Every
// function's text goes into a digest, the fact two versions must agree on.
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export const STEPPED_FUNCTIONS = 4000;
export const steppedFunctionsName = `${STEPPED_FUNCTIONS} functions with modifiers`;

const WRITTEN = 'pub async unsafe fn f() {}';

/** The functions over a `portable` engine: `timed()` builds them in each way and returns the milliseconds of each. */
export function steppedFunctions(portable) {
  const { build } = portable;
  const plain = { name: 'f', parameters: [], statements: [] };
  const listed = { ...plain, $modifiers: ['async', 'unsafe'] };
  const named = () => build.declaration.function.public(listed);
  const hasSteps = build.declaration.function.public.async !== undefined;
  const held = hasSteps ? build.declaration.function.public.async.unsafe : build.declaration.function.public;
  const taken = hasSteps ? plain : listed;
  const ways = {
    listedMs: named,
    heldMs: () => held(taken),
    writtenMs: hasSteps ? () => build.declaration.function.async.public.unsafe(plain) : named
  };
  const text = (node) => {
    const result = portable.render(node);
    try { return String(result).trim(); } finally { result[Symbol.dispose]?.(); }
  };
  function timed() {
    const hash = createHash('sha256');
    const steps = {};
    for (const [step, make] of Object.entries(ways)) {
      const nodes = Array.from({ length: STEPPED_FUNCTIONS });
      const start = performance.now();
      for (let i = 0; i < STEPPED_FUNCTIONS; i++) nodes[i] = make();
      steps[step] = performance.now() - start;
      for (const [i, node] of nodes.entries()) {
        const written = text(node);
        if (written !== WRITTEN) throw new Error(`function ${i} of ${step} prints as ${JSON.stringify(written)}, not ${WRITTEN}`);
        hash.update(written);
      }
      for (const node of nodes) node[Symbol.dispose]?.();
    }
    return { steps, sha256: hash.digest('hex') };
  }
  return { timed };
}
