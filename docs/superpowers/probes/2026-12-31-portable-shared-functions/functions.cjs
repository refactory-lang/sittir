// Rewrites a generated portable build.ts so that slot functions with the same code are one function.
// The name of the slot, which only an error needs, becomes an argument.
// node functions.cjs <build.ts> <map.ts> <output>
const { readFileSync, writeFileSync } = require('node:fs');
const ts = require('typescript6');
const [, , inFile, mapFile, outFile] = process.argv;
const text = readFileSync(inFile, 'utf8');
const sf = ts.createSourceFile('build.ts', text, ts.ScriptTarget.Latest, true);
const consts = new Map(), types = new Map();
for (const s of sf.statements) {
  if (ts.isVariableStatement(s) && s.declarationList.declarations.length === 1 && ts.isIdentifier(s.declarationList.declarations[0].name)) consts.set(s.declarationList.declarations[0].name.text, s);
  else if (ts.isTypeAliasDeclaration(s)) types.set(s.name.text, s);
}
const isSlot = (n) => /\$\d+_[A-Za-z]/.test(n) && consts.has(n) && ts.isArrowFunction(consts.get(n).declarationList.declarations[0].initializer);
const slots = [...consts.keys()].filter(isSlot);
// what the map holds per owner and slot
const mapSf = ts.createSourceFile('map.ts', readFileSync(mapFile, 'utf8'), ts.ScriptTarget.Latest, true);
const flat = (n, f = sf) => n.getText(f).replace(/\s+/g, ' ');
const held = new Map();
(function find(n) {
  if (ts.isPropertySignature(n) && ['wrappers', 'narrowings'].includes(n.name.text) && n.type && ts.isTypeLiteralNode(n.type)) for (const o of n.type.members) held.set(`${n.name.text}/${o.name.text}`, flat(o.type, mapSf));
  ts.forEachChild(n, find);
})(mapSf);
const typeText = (t) => {
  if (ts.isUnionTypeNode(t)) return [...new Set(t.types.map(typeText))].join(' | ');
  if (ts.isParenthesizedTypeNode(t)) return typeText(t.type);
  const s = flat(t).replace(/^\| /, '');
  const m = s.match(/^\w+\['(wrappers|narrowings)'\]\['([^']+)'\]\[(.*)$/);
  if (m) return `HELD<${held.get(m[1] + '/' + m[2])}>[${m[3]}`;
  if (ts.isTypeReferenceNode(t) && !t.typeArguments && types.has(s) && /\$Item$/.test(s)) return typeText(types.get(s).type);
  if (ts.isIndexedAccessTypeNode(t)) { const o = flat(t.objectType), k = t.indexType.literal?.text; const decl = types.get(o); if (decl && /\$Slots$/.test(o) && ts.isTypeLiteralNode(decl.type)) { const member = decl.type.members.find((x) => x.name.text === k); if (member) return typeText(member.type); } }
  return s;
};
const pathSlot = (n) => [n.replace(/\$.*$/, ''), n.match(/\$\d+_([A-Za-z]+)/)[1]];
const info = new Map();
for (const n of slots) {
  const [p, s] = pathSlot(n); let where; const strict = [];
  (function walk(x) {
    if (ts.isStringLiteral(x)) { const i = x.text.lastIndexOf('.'); if (i > 0 && x.text.slice(0, i).replace(/\./g, '_') === p && x.text.slice(i + 1) === s) where = x.text; }
    if (ts.isCallExpression(x) && ts.isIdentifier(x.expression) && /^admitted(Word|Structure)$/.test(x.expression.text)) { const a = x.arguments.at(-1); if (ts.isStringLiteral(a) && !strict.includes(a.text)) strict.push(a.text); }
    ts.forEachChild(x, walk);
  })(consts.get(n));
  const fn = consts.get(n).declarationList.declarations[0].initializer;
  info.set(n, { n, where, strict: strict.length === 1 ? strict[0] : undefined, fn, type: fn.parameters[0].type });
}
let group = new Map(slots.map((n) => [n, n])); // representative of each function
const labels = (n) => { const i = info.get(n); return { w: i.where, s: i.strict }; };
const needs = new Map(); // representative -> {w,s}: which labels it takes, filled to a fixpoint
for (const n of slots) needs.set(n, { w: info.get(n).where !== undefined, s: info.get(n).strict !== undefined });
const labelOf = (n) => { const p = info.get(n); if (p.where) return p.where; const [a, b] = pathSlot(n); const from = [...info.values()].find((x) => x.where && pathSlot(x.n)[0] === a); return from ? from.where.replace(/\.[^.]+$/, '') + '.' + b : a.replace(/_/g, '.') + '.' + b; };
// print a node with references to slot functions rewritten
const printed = (root, self, sym) => {
  const own = self && info.get(self), edits = [], base = root.getStart(sf);
  const argsFor = (g, f) => { const nd = needs.get(g) ?? { w: false, s: false }, l = { w: labelOf(f), s: info.get(f).strict }; const lit = (v, kind) => own && v === (kind === 'w' ? labelOf(self) : own.strict) ? (kind === 'w' ? 'where' : 'word') : `'${v}'`; return [...(nd.w || nd.s ? [lit(l.w, 'w')] : []), ...(nd.s ? [l.s === undefined ? 'undefined' : lit(l.s, 's')] : [])]; };
  (function walk(x) {
    if (own && ts.isStringLiteral(x)) {
      if (x.text === own.where) { edits.push([x.getStart(sf), x.end, 'where']); return; }
      const c = x.parent; if (own.strict !== undefined && x.text === own.strict && ts.isCallExpression(c) && ts.isIdentifier(c.expression) && /^admitted(Word|Structure)$/.test(c.expression.text)) { edits.push([x.getStart(sf), x.end, 'word']); return; }
    }
    if (ts.isIdentifier(x) && info.has(x.text) && !(ts.isVariableDeclaration(x.parent) && x.parent.name === x)) {
      const g = group.get(x.text), args = argsFor(g, x.text), c = x.parent;
      if (ts.isCallExpression(c) && c.expression === x) { edits.push([x.getStart(sf), x.end, sym(g)]); if (args.length) edits.push([c.arguments.end, c.arguments.end, (c.arguments.hasTrailingComma ? ' ' : ', ') + args.join(', ')]); }
      else if (ts.isCallExpression(c)) edits.push([x.getStart(sf), x.end, args.length ? `(item) => ${sym(g)}(item, ${args.join(', ')})` : sym(g)]);
      else if (!ts.isTypeQueryNode(c)) throw new Error('reference ' + x.text + ' in ' + ts.SyntaxKind[c.kind]);
    }
    ts.forEachChild(x, walk);
  })(root);
  edits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let out = '', at = base; for (const [s, e, r] of edits) { out += text.slice(at, s) + r; at = e; } return out + text.slice(at, root.end);
};
for (let round = 0; ; round++) {
  const byKey = new Map(), next = new Map();
  for (const n of slots) {
    const i = info.get(n), key = printed(i.fn.body, n, (g) => (g === group.get(n) && g === n ? 'SELF' : g)).replace(/\s+/g, ' ') + (i.fn.type ? ' :' + flat(i.fn.type) : '');
    if (!byKey.has(key)) byKey.set(key, n); next.set(n, byKey.get(key));
  }
  // labels a representative takes
  let changed = [...next].some(([n, g]) => group.get(n) !== g); group = next;
  for (const g of new Set(group.values())) { const body = printed(info.get(g).fn.body, g, (x) => x), nd = { w: /\bwhere\b/.test(body), s: /\bword\b/.test(body) }, old = needs.get(g); if (old.w !== nd.w || old.s !== nd.s) { needs.set(g, nd); changed = true; } }
  if (!changed || round > 12) { console.error('rounds', round); break; }
}
const reps = [...new Set(group.values())], id = new Map(reps.map((g, i) => [g, `_slot${i}`]));
const members = new Map(reps.map((g) => [g, slots.filter((n) => group.get(n) === g)]));
const own$Item = (n) => { const s = flat(info.get(n).type); return s; };
const paramType = (g) => { const seen = new Map(); for (const n of members.get(g)) { const t = typeText(info.get(n).type); if (!seen.has(t)) seen.set(t, own$Item(n)); } return [...seen.values()].join(' | '); };
let out = '', dropped = new Set(slots);
const slotText = reps.map((g) => { const i = info.get(g), nd = needs.get(g); const ps = [`value: ${paramType(g)}`, ...(nd.w || nd.s ? ['where: string'] : []), ...(nd.s ? [`word: string${members.get(g).some((n) => info.get(n).strict === undefined) ? ' | undefined' : ''}`] : [])]; return `const ${id.get(g)} = (${ps.join(', ')})${i.fn.type ? ': ' + i.fn.type.getText(sf) : ''} => ${printed(i.fn.body, g, (x) => id.get(x))};`; });
let placed = false;
for (const s of sf.statements) {
  const n = ts.isVariableStatement(s) ? s.declarationList.declarations[0].name.text : undefined;
  if (n && dropped.has(n)) { if (!placed) { out += '\n' + slotText.join('\n') + '\n'; placed = true; } continue; }
  out += text.slice(s.getFullStart(), s.getStart(sf)).replace(/^\n?/, '\n') + printed(s, undefined, (x) => id.get(x));
}
writeFileSync(outFile, out + '\n');
console.log('slot functions', slots.length, '->', reps.length, '| bytes', text.length, '->', out.length, '| groups of several types', reps.filter((g) => new Set(members.get(g).map((n) => typeText(info.get(n).type))).size > 1).length);
