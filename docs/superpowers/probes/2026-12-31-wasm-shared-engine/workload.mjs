// Timed in both storage modes, with the same input and checks in every layout.
export async function measure(language, lang, nodeStorage, count = 12) {
  const source = Array.from({ length: 48 }, (_, i) =>
    'client.fetch(value' + i + ')' + (lang === 'python' ? '' : ';') + '\n').join('');
  const engine = await language.createEngine({ nodeStorage });
  const sums = { parse: 0, read: 0, render: 0 };
  try {
    for (let i = -2; i < count; i++) {
      const scope = engine.scope();
      try {
        const before = performance.now();
        const root = engine.parse(source);
        const parsed = performance.now();
        const calls = root.$query().$descendants.ofType(engine.kinds.portable.expression.call.member);
        const argument = String(engine.render(calls.at(17).arguments()[0]));
        const read = performance.now();
        const result = String(engine.render(root));
        const rendered = performance.now();
        if (argument !== 'value17' || result !== source) throw Error('Read or render mismatch');
        if (i >= 0) {
          sums.parse += parsed - before;
          sums.read += read - parsed;
          sums.render += rendered - read;
        }
      } finally {
        scope[Symbol.dispose]();
      }
    }
  } finally {
    engine.dispose();
  }
  return { count, ...sums };
}
