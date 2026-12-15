// Usage: node halve.mjs <corpora dir> <name> <out dir>
// Writes a malformed corpus from one fetch-corpora.mts corpus: each source cut
// to its first half of lines (rounded up), as an editor holds a file mid-edit,
// into <out dir>/<name>-halved/ with a manifest <out dir>/<name>-halved.json
// in fetch-corpora.mts's shape, so run.sh reads it like a fetched corpus.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [corpora, name, out] = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(join(corpora, `${name}.json`), 'utf8'));
const halved = `${name}-halved`;
const files = [];
for (const { path } of manifest.files) {
	const lines = readFileSync(join(corpora, name, path), 'utf8').split('\n');
	const text = lines.slice(0, Math.ceil(lines.length / 2)).join('\n');
	const target = join(out, halved, path);
	mkdirSync(dirname(target), { recursive: true });
	writeFileSync(target, text);
	files.push({ path, bytes: Buffer.byteLength(text) });
}
writeFileSync(join(out, `${halved}.json`), `${JSON.stringify({ ...manifest, name: halved, rule: `${manifest.rule}, each cut to its first half of lines`, files }, null, 1)}\n`);
console.log(`${halved}: ${files.length} files, ${(files.reduce((total, file) => total + file.bytes, 0) / 2 ** 20).toFixed(2)} MiB`);
