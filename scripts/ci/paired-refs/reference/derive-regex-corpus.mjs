// Usage: node derive-regex-corpus.mjs <tree> <corpora-dir>
// Derives the regex corpus from the fetched corpus corpora.json names for it:
// <tree>'s semmetree typescript engine parses each of its files, and the pattern
// of every regex literal is written as a file of its own, in file order and
// then tree order, under <corpora-dir>/<name> with a manifest beside it like
// the ones fetch-corpora.mts writes.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadCorpus, loadLanguage } from './corpus.mjs';

export function regexCorpus(source, patterns) {
  const files = patterns.flatMap(({ path: file, texts }) => texts.map((text, n) => ({ path: `${file}/${n}.regex`, text })));
  const { name, url, commit, license } = source;
  const manifest = {
    name: `${name}-regex`,
    grammar: 'regex',
    url,
    commit,
    license,
    derivedFrom: { name, commit },
    rule: `the pattern of every regex literal semmetree's typescript parse of ${name} yields, one file per pattern`,
    files: files.map(({ path: file, text }) => ({ path: file, bytes: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex') }))
  };
  return { manifest, files };
}

async function derive(tree, dir, from) {
  const { manifest: source, paths, sources } = loadCorpus(path.join(dir, `${from}.json`));
  const language = await loadLanguage(tree, 'typescript');
  const engine = await language.createEngine({ nodeStorage: 'object' });
  let patterns;
  try {
    patterns = sources.map((text, i) => {
      const root = engine.parse(text);
      try {
        return { path: paths[i], texts: Array.from(root.$query().$descendants.ofType(language.kinds.RegexPattern), (node) => node.$text()) };
      } finally {
        root[Symbol.dispose]?.();
      }
    });
  } finally {
    engine.dispose();
  }
  const { manifest, files } = regexCorpus(source, patterns);
  const corpus = path.join(dir, manifest.name);
  rmSync(corpus, { recursive: true, force: true });
  for (const { path: file, text } of files) {
    const target = path.join(corpus, ...file.split('/'));
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  writeFileSync(path.join(dir, `${manifest.name}.json`), JSON.stringify(manifest, null, 1) + '\n');
  console.log(`${manifest.name} ${manifest.commit.slice(0, 12)}: ${files.length} patterns, ${(manifest.files.reduce((n, f) => n + f.bytes, 0) / 1024).toFixed(1)} KiB`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tree, dir] = process.argv.slice(2).map((p) => path.resolve(p));
  const pins = JSON.parse(readFileSync(new URL('./corpora.json', import.meta.url), 'utf8'));
  for (const pin of pins.filter((p) => p.derivedFrom)) await derive(tree, dir, pin.derivedFrom);
}
