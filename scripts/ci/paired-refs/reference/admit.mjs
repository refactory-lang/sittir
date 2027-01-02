// Usage: node admit.mjs <tree> <corpora-dir> [<grammar>]
// Admits the files of each corpus in <corpora-dir> (or of <grammar>'s alone)
// that its grammar's parser accepts, so every tool is measured on the same bytes: semmetree's parse reports
// no ERROR or MISSING region ($errors), and for typescript oxfmt's format()
// reports no error either. Writes <corpora-dir>/<name>.admitted.json (the pin,
// the admitted files and the refused ones with each parser's error count) and
// prints one line per corpus.
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadCorpus, loadOxfmt, loadSemmetree } from './corpus.mjs';

export const admits = (grammar, { semmetreeErrors, oxfmtErrors }) => semmetreeErrors === 0 && (grammar !== 'typescript' || oxfmtErrors === 0);

async function admit(tree, manifestPath, only) {
  const { manifest, sources } = loadCorpus(manifestPath);
  const { grammar } = manifest;
  if (only !== undefined && grammar !== only) return;
  const oxfmt = grammar === 'typescript' ? await loadOxfmt(tree) : undefined;
  const engine = await loadSemmetree(tree, grammar, 'object');
  const admitted = [];
  const refused = [];
  try {
    for (const [i, file] of manifest.files.entries()) {
      const counts = { semmetreeErrors: engine.parse(sources[i]).$errors.length, ...(oxfmt && { oxfmtErrors: (await oxfmt.format(file.path, sources[i], {})).errors.length }) };
      if (admits(grammar, counts)) admitted.push(file);
      else refused.push({ ...file, ...counts });
    }
  } finally {
    engine.dispose();
  }
  const bytes = admitted.reduce((n, f) => n + f.bytes, 0);
  writeFileSync(manifestPath.replace(/\.json$/, '.admitted.json'), JSON.stringify({ ...manifest, ...(oxfmt && { oxfmt: oxfmt.version }), files: admitted, refused }, null, 1) + '\n');
  console.log(`${manifest.name}: ${admitted.length} of ${manifest.files.length} files admitted, ${(bytes / 1e6).toFixed(2)} MB; refused by semmetree ${refused.filter((f) => f.semmetreeErrors).length}${oxfmt ? `, by oxfmt ${refused.filter((f) => f.oxfmtErrors).length}` : ''}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tree, dir] = process.argv.slice(2, 4).map((p) => path.resolve(p));
  const only = process.argv[4];
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.json') && !f.endsWith('.admitted.json')).sort()) await admit(tree, path.join(dir, name), only);
}
