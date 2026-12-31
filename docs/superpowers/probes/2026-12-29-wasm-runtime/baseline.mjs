import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { measure } from './workload.mjs';
import { fixtures, run } from './cases.mjs';

const [root, out, ...filter] = process.argv.slice(2);
const require = createRequire(import.meta.url);
await mkdir(out, { recursive: true });
const selected = filter.length ? new Set(filter) : new Set(Object.keys(fixtures));
if (selected.has('python')) selected.add('typescript');
let input;
for (const lang of [...selected].sort((a,b) => Number(b === 'typescript') - Number(a === 'typescript'))) {
  if (!Object.hasOwn(fixtures, lang)) throw Error('Unknown language ' + lang);
  const pkg = resolve(root, 'packages', lang);
  const { default: language } = await import(resolve(pkg, 'dist/index.js'));
  const exported = Object.keys(require(resolve(pkg, 'native/index.cjs'))).filter(key => key !== '__napiBindingTarget').sort();
  const results = await run(language, lang, input);
  if (lang === 'typescript') input = Object.fromEntries(results.map(r => [r.nodeStorage, r.selected]));
  if (lang === 'rust') for (const storage of ['object','arena']) console.log('native ms', storage, await measure(language, storage));
  await writeFile(resolve(out, lang + '.json'), JSON.stringify({ results, exported }));
  console.log(lang, exported.length, results.map(r => [r.nodeStorage, r.kinds.length, r.issue1856 ?? '']));
}
