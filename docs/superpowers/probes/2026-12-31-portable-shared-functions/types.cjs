// Rewrites a generated portable map.ts so that each repeated union and object type stands once,
// as a member of an interface that isn't exported.
// node types.cjs <map.ts> <output>
const { readFileSync, writeFileSync } = require('node:fs'); const ts = require('typescript6');
const [, , inFile, outFile] = process.argv; const text = readFileSync(inFile, 'utf8'), sf = ts.createSourceFile('m.ts', text, ts.ScriptTarget.Latest, true);
const names = new Map(), uses = new Map(); const MIN = 60;
const count = new Map();
const show = (n, name) => { let out = '', at = n.getStart(sf); ts.forEachChild(n, function kid(c) { if (ts.isTypeNode(c)) { const r = name(c); out += text.slice(at, c.getStart(sf)) + r; at = c.end; } else ts.forEachChild(c, kid); }); return out + text.slice(at, n.end); };
const memo = new Map(); const canon = (n) => { if (memo.has(n)) return memo.get(n); const s = show(n, canon).replace(/\s+/g, ' '); memo.set(n, s); return s; };
const nameable = (n) => ts.isUnionTypeNode(n) || ts.isTypeLiteralNode(n);
const map = sf.statements.find((s) => ts.isInterfaceDeclaration(s) && /Map$/.test(s.name.text)); const inside = (n) => { for (let p = n; p; p = p.parent) if (p === map) return true; return false; };
(function walk(n) { if (nameable(n) && inside(n)) { const k = canon(n); if (k.length > MIN) count.set(k, (count.get(k) ?? 0) + 1); } ts.forEachChild(n, walk); })(map);
const decls = []; const print = (n) => { const k = nameable(n) ? canon(n) : undefined; if (k && k.length > MIN && count.get(k) > 1) { if (!names.has(k)) { const nm = `m${names.size}`; names.set(k, nm); const body = show(n, print); decls.push(`\treadonly ${nm}: ${body};`); } return `Shared['${names.get(k)}']`; } return show(n, print); };
let out = ''; for (const s of sf.statements) out += text.slice(s.getFullStart(), s.getStart(sf)) + (s === map ? show(s, print) : text.slice(s.getStart(sf), s.end)); out += '\ninterface Shared {\n' + decls.join('\n') + '\n}\n';
writeFileSync(outFile, out); console.log(inFile.match(/packages\/(\w+)/)[1], 'map.ts named types', decls.length, 'bytes', text.length, '->', out.length);
