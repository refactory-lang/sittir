// Run after building the workspace. The optional second root supplies C#.
// --json includes every measured row for inspection. No generated files change.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript6';

const args = process.argv.slice(2);
const [root = '.', preview] = args.filter(a => a !== '--json' && a !== '--check').map(a => resolve(a));
const read = p => readFileSync(p, 'utf8');
const unique = xs => [...new Set(xs)].sort();
const parse = path => {
  const unit = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  assert.equal(unit.parseDiagnostics.length, 0, path);
  return unit;
};
const nameOf = node => node.name?.text;
const field = (node, name) => node.members.find(m => nameOf(m) === name);
const vocabulary = join(root, 'packages/types/build/vocabulary');
const declarations = [];
const files = readdirSync(vocabulary, { recursive: true }).filter(f =>
  f.endsWith('.d.ts') && !['augment', 'compositions', 'map', 'input', 'utils', 'index'].includes(f.slice(0, -5))
).sort();
for (const file of files) {
  const unit = parse(join(vocabulary, file));
  function visit(node) {
    if (ts.isInterfaceDeclaration(node)) {
      const path = node.typeParameters?.find(p => nameOf(p) === 'K')?.default?.literal?.text;
      if (path) {
        for (const m of node.members) {
          const slot = nameOf(m);
          if (!slot || slot.startsWith('$') || !m.type) continue;
          const type = m.type.getText(unit).replace(/\s+/g, ' ');
          const category = /^(?:gate\.)?Modifier\b/.test(type) ? 'modifier'
            : type === 'never' ? 'removed' : 'slot';
          declarations.push({ file, path, slot, category, optional: !!m.questionToken, type });
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(unit);
}

const grammars = readdirSync(join(root, 'packages'))
  .filter(g => existsSync(join(root, 'packages', g, 'bindings.scm'))).sort();
assert(grammars.length);
if (preview) {
  assert(!grammars.includes('csharp'), 'C# is already included in the baseline');
  grammars.push('csharp');
}
const rows = [];
const summary = [];
const captures = {};
for (const grammar of grammars) {
  const dir = join(grammar === 'csharp' && preview ? preview : root, 'packages', grammar);
  const load = file => import(pathToFileURL(join(dir, 'dist', file)).href);
  const { queryPaths } = await load('portable/query.js');
  const { querySlots } = await load('utils.js');
  const { paths } = JSON.parse(read(join(dir, '.sittir/portable-read-table.json')));
  for (const path of Object.keys(paths)) assert(queryPaths(path), grammar + ' ' + path);
  // Index capture spellings for source review. Synonyms and guarded choices are
  // already resolved by the binding compiler in the map and selector inputs.
  const scm = read(join(dir, 'bindings.scm')).replace(/"(?:\\.|[^"\\])*"|;[^\n]*/g, '');
  captures[grammar] = unique([...scm.matchAll(/@([\w.-]+)/g)].map(m => m[1]));
  const source = join(dir, 'src/portable/map.ts');
  const unit = parse(existsSync(source) ? source : join(dir, 'dist/portable/map.d.ts'));
  const owner = unit.statements.find(s => ts.isInterfaceDeclaration(s) && field(s, 'overrides'));
  assert(owner, grammar);
  const overrides = field(owner, 'overrides').type.members;
  for (const entry of overrides) {
    const path = nameOf(entry);
    const selection = queryPaths(path);
    const kinds = selection?.kinds ?? [];
    for (const m of entry.type.members ?? []) {
      const slot = nameOf(m);
      if (!slot || slot.startsWith('$') || m.type.kind === ts.SyntaxKind.NeverKeyword) continue;
      const missing = kinds.filter(k => !querySlots[k]?.some(([key]) => key === slot));
      const status = !kinds.length ? 'no candidates' : !missing.length ? 'all'
        : missing.length === kinds.length ? 'none' : 'some';
      rows.push({ grammar, path, slot, status, missing, guarded: !!selection?.reads });
    }
  }
  const counts = {};
  const subset = rows.filter(r => r.grammar === grammar);
  for (const status of ['all', 'some', 'none', 'no candidates'])
    counts[status] = subset.filter(r => r.status === status).length;
  summary.push({ grammar, selectors: Object.keys(paths).length, overrides: overrides.length, slots: subset.length, ...counts });
}

const declared = declarations.filter(d => d.category === 'slot');
const owners = slot => unique(declared.filter(d => d.slot === slot).map(d => d.path));
const repeated = Object.fromEntries(unique(declared.map(d => d.slot)).map(s => [s, owners(s)]).filter(([, paths]) => paths.length > 1));
const overview = {
  declarationFiles: files.length, roles: declared.length, owners: unique(declared.map(d => d.path)).length,
  names: unique(declared.map(d => d.slot)).length, repeatedNames: Object.keys(repeated).length
};
// Optional snapshot check against the Markdown shipped with this probe.
if (args.includes('--check')) {
  const doc = read(new URL('role-review.md', import.meta.url));
  const table = doc.split('### Decisions for all 74 repeated spellings')[1].split('### Binding coverage')[0];
  const classified = table.split('\n').filter(line => line.startsWith('| `'))
    .flatMap(line => [...line.split('|')[1].matchAll(/`(\w+)`/g)].map(m => m[1]));
  assert.deepEqual(classified.sort(), Object.keys(repeated).sort(), 'check omissions or duplicates');
  for (const { grammar, selectors, overrides, slots, ...counts } of summary) {
    const label = grammar === 'csharp' ? 'C# preview' : grammar;
    const row = doc.split('\n').find(line => line.toLowerCase().startsWith('| ' + label.toLowerCase() + ' |'));
    assert.ok(row, label);
    assert.deepEqual(row.split('|').slice(2, -1).map(v => Number(v.replaceAll(',', ''))),
      [selectors, overrides, slots, counts.all, counts.some, counts.none, counts['no candidates']], label);
  }
}
if (args.includes('--json')) console.log(JSON.stringify({ overview, summary, repeated, declarations, captures, rows }, null, 2));
else {
  console.log(overview);
  console.table(summary);
  for (const [name, paths] of Object.entries(repeated)) console.log(name, paths.length);
}
