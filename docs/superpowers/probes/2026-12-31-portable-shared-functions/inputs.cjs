// Rewrites the shared slot types of a build.ts, today aliases (_I0, _I1), as members of an interface.
// node inputs.cjs <build.ts> <output>
const { readFileSync, writeFileSync } = require('node:fs'); const ts = require('typescript6');
const [, , inFile, outFile] = process.argv; const text = readFileSync(inFile, 'utf8'), sf = ts.createSourceFile('b.ts', text, ts.ScriptTarget.Latest, true); const e = [], members = [];
const show = (root, from, to) => { const inner = []; (function w(n) { if (ts.isTypeReferenceNode(n) && /^_I\d+$/.test(n.typeName.getText(sf))) { inner.push([n.getStart(sf), n.end, `Shared['${n.typeName.getText(sf).slice(1).toLowerCase()}']`]); return; } ts.forEachChild(n, w); })(root); let o = '', at = from; for (const [s, f, r] of inner) { o += text.slice(at, s) + r; at = f; } return o + text.slice(at, to); };
let out = ''; for (const s of sf.statements) { if (ts.isTypeAliasDeclaration(s) && /^_I\d+$/.test(s.name.text)) { members.push(`\treadonly ${s.name.text.slice(1).toLowerCase()}: ${show(s.type, s.type.getStart(sf), s.type.end)};`); continue; } out += show(s, s.getFullStart(), s.end); }
out += `\ninterface Shared {\n${members.join('\n')}\n}\n`; writeFileSync(outFile, out); console.log('shared inputs', members.length, text.length, '->', out.length);
