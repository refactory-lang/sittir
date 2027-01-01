// Puts a comment on sampled nodes of real files and writes each changed file, with rows.json for the checks.
// A line comment above a node that starts a line; a block comment before any other. A language without block
// comments gets the line comment above the nearest node around it that starts a line.
// node place.mjs <language> <folder> <extension> <built package> <built @semmetree/common> <output folder> [nodes per file]
import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [l, dir, ext, dist, common, out, limit = '14'] = process.argv.slice(2);
const { createEngine } = await import(resolve(common, 'dist/index.js'));
const { spanOf } = await import(resolve(common, 'dist/node-data.js'));
const rangeOf = (n) => { const r = spanOf(n); return r === undefined ? undefined : [r.start, r.end]; };
const language = (await import(resolve(dist, 'dist/index.js'))).default; const engine = await createEngine(language, {});
const mark = l === 'python' ? '#' : '//'; const block = l !== 'python';
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith(ext) && !f.endsWith('.d.ts') && !/_test\.go$/.test(f)).map((f) => join(dir, f)).filter((f) => { const s = statSync(f).size; return s > 600 && s < 14000; }).sort().slice(0, 60);
const rows = [], tally = {}; const end = Date.now() + 40_000; let id = 0;
for (const f of files) { if (Date.now() > end) break; const src = readFileSync(f, 'utf8'); if (/[^\x00-\x7f]/.test(src)) continue; let count; try { count = [...engine.parse(src).$query().$descendants].length; } catch { continue; }
  for (let k = 0; k < +limit && Date.now() < end; k++) { const root = engine.parse(src); const all = [...root.$query().$descendants]; const pick = Math.floor(rnd() * all.length); const n = all[pick]; const at = rangeOf(n); if (!at) { tally['no range'] = (tally['no range'] ?? 0) + 1; continue; }
    const s = at[0]; const before = src.slice(src.lastIndexOf('\n', s - 1) + 1, s); const starts = /^\s*$/.test(before);
    let how, target = n; if (starts) how = 'above it'; else if (block) how = 'block before it'; else { how = 'above the part around it'; const ls = src.lastIndexOf('\n', s - 1) + 1; const off = rangeOf; const e = at[1]; target = undefined; let best = Infinity; for (const x of all) { const r = off(x); if (!r || r[0] > s || r[1] < e) continue; const b = src.slice(src.lastIndexOf('\n', r[0] - 1) + 1, r[0]); if (/^\s*$/.test(b) && r[1] - r[0] < best) { best = r[1] - r[0]; target = x; } } if (!target) { tally['nothing around it starts a line'] = (tally['nothing around it starts a line'] ?? 0) + 1; continue; } }
    try { target.$update((d) => { d.$trivia.leading.push(how.startsWith('block') ? '/* why */' : `${mark} why`); }); const text = String(root); tally[how] = (tally[how] ?? 0) + 1; writeFileSync(join(out, `${id}.txt`), text); rows.push({ id, f, how, kind: n.$type, at: s }); id++; } catch (e) { const m = 'refused: ' + e.message.replace(/["'].*/, '').slice(0, 70); tally[m] = (tally[m] ?? 0) + 1; } } }
writeFileSync(join(out, 'rows.json'), JSON.stringify(rows)); console.log(l, 'files', files.length, 'written', id, JSON.stringify(tally));
