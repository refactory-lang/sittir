// node build.mjs <repo root> others-read; node build.mjs <repo root with the changed python> py out.json; node build.mjs <repo root> others-build out.json
// Python runs in a process of its own: two builds of the engine library don't load into one.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const root = process.argv[2];
const at = (p) => import(join(root, 'packages', p));
const { createEngine } = await at('common/dist/index.js');
const E = async (d) => createEngine((await at(`${d}/dist/index.js`)).default, { api: 'portable' });
const mode = process.argv[3], out = process.argv[4];
const names = mode.startsWith('py') ? ['python'] : ['typescript', 'rust', 'go', 'java', 'csharp'];
const e = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await E(n)])));
const inBody = { typescript: (s) => `function f() {\n  ${s}\n}\n`, rust: (s) => `fn f() {\n    ${s}\n}\n`, python: (s) => `def f():\n    ${s}\n`, go: (s) => `package p\n\nfunc f() {\n\t${s}\n}\n`, java: (s) => `class C { void f() {\n    ${s}\n} }\n`, csharp: (s) => `class C { void f() {\n    ${s}\n} }\n` };
const show = (x) => JSON.stringify(x, (k, v) => (typeof v === 'bigint' ? `${v}n` : v));
const find = (v) => { if (Array.isArray(v)) { for (const x of v) { const r = find(x); if (r) return r; } return; } if (v && typeof v === 'object') { if (Array.isArray(v.statements) && /function|method/.test(v.$path ?? '')) return v.statements; for (const k of Object.keys(v)) { const r = find(v[k]); if (r) return r; } } };
const stmts = (l, s) => find(e[l].parse(inBody[l](s)));
const build = (l, st) => { try { const f = { $path: 'declaration.function', name: 'f', parameters: [], statements: [st] }; if (l === 'java' || l === 'csharp') { const b = st.$path.split('.').reduce((o, k) => o?.[k], e[l].build); if (typeof b !== 'function') return `refused: no builder ${st.$path}`; return String(e[l].render(b(st))); } return String(e[l].render(e[l].build.declaration.function(f))).split('\n').slice(1).map((x) => x.trim()).filter((x) => x && x !== '}').join(' ⏎ '); } catch (x) { return 'refused: ' + x.message.slice(0, 100); } };
const to = [['typescript', 'x = a;'], ['typescript', 'o.x = a;'], ['typescript', 'o[i] = a;'], ['typescript', 'x = y = a;'], ['typescript', 'f(x = a);'], ['typescript', 'if (x = g()) { h(); }'], ['typescript', 'return x = a;'], ['typescript', 'x += 1;'], ['typescript', 'MAX = 1;'], ['rust', 'let MAX = 1;'], ['typescript', 'const g = () => (x = a);'], ['rust', 'x = a;'], ['rust', 'self.x = a;'], ['rust', 'let x = a;'], ['rust', 'let x: i32 = a;'], ['java', 'x = a;'], ['csharp', 'x = y = a;']];
const from = ['x = a', 'x: int = a', 'x: int', 'self.x = a', 'a[i] = b', 'x = y = a', 'x, y = a, b', 'x += 1', 'f(x := a)', 'MAX = 1'];

const wr = (f, x) => writeFileSync(f, JSON.stringify(x, (k, v) => (typeof v === 'bigint' ? { $big: `${v}` } : v)));
const rd = (f) => JSON.parse(readFileSync(f, 'utf8'), (k, v) => (v && typeof v === 'object' && '$big' in v ? BigInt(v.$big) : v));
if (mode === 'others-read') wr('others.json', to.map(([l, s]) => [l, s, stmts(l, s)[0]]));
if (mode === 'py') {
console.log('## into python'); for (const [l, s, st] of rd('others.json')) console.log(`${(l + '  ' + s).padEnd(36)} ${build('python', st)}`);
wr(out, from.map((s) => { try { const st = stmts('python', s)[0]; try { show(st); } catch (x) { return [s, null, `raw node of kind ${st.$type ?? '?'}, $path ${st.$path}: ` + Object.keys(st).slice(0, 8) + ' | ' + x.message]; } return [s, st]; } catch (x) { return [s, null, x.message]; } }));
const py = e.python; const alone = (f) => { try { return String(py.render(f())); } catch (x) { return 'refused: ' + x.message.slice(0, 140); } };
console.log('## python by itself'); const as = () => py.build.expression.assignment({ left: 'x', right: 'a' });
console.log('expression.assignment            ', alone(as));
console.log('  the node as a statement        ', JSON.stringify(alone(() => py.build.declaration.function({ name: 'f', parameters: [], statements: [as()] }))));
console.log('  the structure as a statement   ', JSON.stringify(alone(() => py.build.declaration.function({ name: 'f', parameters: [], statements: [{ $path: 'expression.assignment', left: 'x', right: 'a' }] }))));
console.log('  o.x = a, by itself             ', alone(() => py.build.expression.assignment({ left: { $path: 'expression.member', object: 'o', property: 'x' }, right: 'a' })));
console.log('declaration.variable             ', alone(() => py.build.declaration.variable({ name: 'x', value: 'a' })));
console.log('declaration.constant             ', alone(() => py.build.declaration.constant({ name: 'MAX', value: 'a' })));
console.log('class body                       ', show(py.parse('class C:\n    x = 1\n    MAX = 2\n    y: int = 3\n').statements?.[0]?.members));
}
if (mode === 'others-build') { console.log('## from python'); for (const [s, st, err] of rd(out)) { console.log(`${s.padEnd(14)} reads ${err ?? show(st).slice(0, 200)}`); if (st) for (const l of names) console.log(`      ${l.padEnd(11)}${build(l, st)}`); } }
