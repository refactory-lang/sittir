// Plain names built alone, `identifier('x')` with no node around it, by the
// direct builder and by the portable one, each timed over the same texts. A
// construction row builds a name inside a whole function item, which hides
// what the name's own builder costs. Every name's text goes into a digest,
// the fact two versions must agree on.
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export const PLAIN_NAMES = 20000;

/** The names over a `direct` and a `portable` engine: `timed()` builds them with each and returns the milliseconds of each. */
export function plainNames(direct, portable) {
  const texts = Array.from({ length: PLAIN_NAMES }, (_, i) => `x${i % 512}`);
  const built = (engine) => {
    const { build } = engine;
    const nodes = Array.from({ length: PLAIN_NAMES });
    const start = performance.now();
    for (let i = 0; i < PLAIN_NAMES; i++) nodes[i] = build.identifier(texts[i]);
    return { ms: performance.now() - start, nodes };
  };
  function timed() {
    const hash = createHash('sha256');
    const steps = {};
    for (const [step, engine] of [['directMs', direct], ['portableMs', portable]]) {
      const { ms, nodes } = built(engine);
      steps[step] = ms;
      for (let i = 0; i < PLAIN_NAMES; i++) {
        const text = nodes[i].$text();
        if (text !== texts[i]) throw new Error(`name ${i} reads as ${JSON.stringify(text)}, not ${texts[i]}`);
        hash.update(text);
      }
      for (const node of nodes) node[Symbol.dispose]?.();
    }
    return { steps, sha256: hash.digest('hex') };
  }
  return { timed };
}
