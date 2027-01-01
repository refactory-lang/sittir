// A corpus written by fetch-corpora.mts, read back with every file's sha256
// checked, and the tools measured on it: a grammar's semmetree engine and oxfmt,
// both loaded from the measured tree (oxfmt at the version its lockfile pins).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function loadCorpus(manifestPath) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const dir = path.join(path.dirname(manifestPath), manifest.name);
  const sources = manifest.files.map(({ path: file, sha256 }) => {
    const data = readFileSync(path.join(dir, ...file.split('/')));
    assert.equal(createHash('sha256').update(data).digest('hex'), sha256, `${manifest.name} ${file}: changed since it was fetched`);
    return data.toString('utf8');
  });
  return { manifest, dir, paths: manifest.files.map((f) => f.path), sources, bytes: manifest.files.reduce((n, f) => n + f.bytes, 0) };
}

export const loadLanguage = async (tree, grammar) => (await import(pathToFileURL(path.join(tree, 'packages', grammar, 'dist/index.js')).href)).default;

export const loadSemmetree = async (tree, grammar, nodeStorage) => (await loadLanguage(tree, grammar)).createEngine({ nodeStorage });

export const loadNative = (tree, grammar) => createRequire(path.join(tree, 'packages', grammar, 'package.json'))('./native/index.cjs');

// The id of the parsed tree a node holds, which the addon's disposeTree takes.
export async function loadTreeIdOf(tree) {
  const { treeTokenOf } = await import(pathToFileURL(path.join(tree, 'packages/common/dist/tree-token.js')).href);
  return (node) => treeTokenOf(node).treeId;
}

const packageOf = (tree, name) => {
  const require = createRequire(path.join(tree, 'package.json'));
  const manifest = require.resolve(`${name}/package.json`);
  return { dir: path.dirname(manifest), version: JSON.parse(readFileSync(manifest, 'utf8')).version, require };
};

export async function loadOxfmt(tree) {
  const { version, require } = packageOf(tree, 'oxfmt');
  const { format } = await import(pathToFileURL(require.resolve('oxfmt')).href);
  return { format, version };
}

export const oxlintOf = (tree) => {
  const { dir, version } = packageOf(tree, 'oxlint');
  return { bin: path.join(dir, 'bin', 'oxlint'), version };
};
