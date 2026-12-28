import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const [root = '.', preview] = process.argv.slice(2);
const grammars = readdirSync(join(root, 'packages'))
  .filter(name => existsSync(join(root, 'packages', name, 'bindings.scm')))
  .sort();

function inspect(base, name) {
  const dir = join(base, 'packages', name);
  const read = path => readFileSync(join(dir, path), 'utf8');
  const exact = [...read('bindings.scm').matchAll(/^[^;\n]*?@identifier(?![\w.-])/gm)].length;
  console.log(name, exact, 'direct @identifier lines to review for identifier.simple');
  const { paths } = JSON.parse(read('.sittir/portable-read-table.json'));
  const body = read('src/portable/query.ts').split('export const queryPaths:')[1]?.split('\n};')[0];
  assert(body, name + ': expected a generated queryPaths switch');
  const entries = [...body.matchAll(/case '([^']+)':\s*return \{\s*kinds:\s*\[([\s\d,]*)\]([^}]*)\}/g)];
  const rows = new Map(entries.map(([, path, ids, extra]) => [
    path, { ids: ids.split(',').map(s => s.trim()).filter(Boolean).map(Number), guard: /reads:/.test(extra) }
  ]));
  assert.equal(rows.size, entries.length, name + ': duplicate cases');
  assert.deepEqual([...rows.keys()].sort(), Object.keys(paths).sort(), name + ': inspect generator or stale files');
  const empty = [...rows.keys()].filter(path => rows.get(path).ids.length === 0);
  const reduced = [...rows.keys()].filter(path => paths[path].ids.some(id => !rows.get(path).ids.includes(id)));
  console.log(name, rows.size, 'paths,', [...rows.values()].filter(r => r.guard).length, 'guards,',
    empty.length, 'empty. Review omitted IDs for:', reduced.join(', ') || 'none');
  return rows;
}

function summary(tables) {
  const union = new Set(tables.flatMap(t => [...t.keys()]));
  const shared = [...union].filter(path => tables.every(t => t.has(path)));
  console.log(tables.length, 'grammars,', union.size, 'distinct,', shared.length, 'shared,',
    shared.filter(path => tables.every(t => t.get(path).ids.length)).length, 'shared with candidates');
}

assert(grammars.length, 'No bindings found');
const tables = grammars.map(name => inspect(root, name));
summary(tables);
if (preview) {
  assert(!grammars.includes('csharp'), 'C# is already in the baseline. Omit the preview.');
  tables.push(inspect(preview, 'csharp'));
  grammars.push('csharp');
  summary(tables);
}

console.log('path', ...grammars);
for (const path of [
  'identifier', 'identifier.simple', 'identifier.qualified', 'expression.member', 'expression.call', 'expression.call.member',
  'expression.call.qualified', 'declaration.function', 'declaration.member.method', 'declaration.parameter',
  'declaration.member.method.static', 'statement.import', 'declaration.import.specifier',
  'type.expression.instantiation', 'type.primitive.boolean', 'expression.subscript'
]) {
  console.log(path, ...tables.map(t => {
    const row = t.get(path);
    return row ? String(row.ids.length) + (row.guard ? '*' : '') : '-';
  }));
}
