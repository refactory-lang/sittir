import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const root = '/Users/pmouli/GitHub.nosync/refactory-lang/sittir';
const lang = process.argv[2], d = `${root}/scratchpad/keep-design/target/${lang}${process.argv[3] ?? ''}`;
const p = spawnSync('node', ['scratchpad/keep-design/target/patch.mjs', lang, d], { cwd: root, encoding: 'utf8' });
if (p.status) { console.log(lang, p.stderr.slice(0, 500)); process.exit(1); }
spawnSync('cp', ['-R', `${root}/packages/${lang}/.smtree/src/scanner.c`, `${root}/packages/${lang}/.smtree/src/tree_sitter`, `${d}/src/`]);
const g = JSON.parse(fs.readFileSync(`${d}/grammar.json`, 'utf8'));
const before = g.conflicts.length, added = [], t0 = Date.now();
let last = '';
while (Date.now() - t0 < 100000) {
	const r = spawnSync(`${root}/node_modules/.bin/tree-sitter`, ['generate', 'grammar.json'], { cwd: d, encoding: 'utf8', timeout: 100000 });
	last = (r.stdout ?? '') + (r.stderr ?? '');
	if (r.status === 0) { last = 'OK'; break; }
	const m = last.match(/Add a conflict for these rules: (.*)/);
	if (!m) break;
	const c = [...m[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
	if (added.some((a) => a.join() === c.join())) { last = 'REPEATED ' + c.join(); break; }
	added.push(c); g.conflicts.push(c);
	fs.writeFileSync(`${d}/grammar.json`, JSON.stringify(g));
}
const states = (f) => Number(fs.readFileSync(f, 'utf8').slice(0, 4000).match(/STATE_COUNT (\d+)/)?.[1]);
console.log(`== ${lang}: ${last === 'OK' ? 'generates' : last.slice(0, 1500)} | conflicts ${before} + ${added.length} | states ${states(`${root}/packages/${lang}/.smtree/src/parser.c`)} -> ${last === 'OK' ? states(`${d}/src/parser.c`) : '-'} | ${Math.round((Date.now() - t0) / 1000)}s\n   ${added.map((a) => a.join('+')).join('; ')}`);
fs.writeFileSync(`${d}/added.json`, JSON.stringify(added));
