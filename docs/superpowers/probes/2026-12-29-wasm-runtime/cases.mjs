export const fixtures = {
  typescript: 'client.fetch(url);\nclient.fetch(path);\nclient.fetch(url, opts);\nbackup.fetch(url);\nclient?.fetch(url);\n',
  rust: 'fn main() { let x = 1; }\n',
  python: 'client.fetch(url)\nclient.fetch(url, opts)\n',
  go: 'package main\nfunc main() { println("hi") }\n',
  java: 'class Main { int add(int a, int b) { return a + b; } }\n',
  csharp: 'class Example { int Add(int a, int b) { return a + b; } }\n',
  regex: 'a(b|c)+',
  scm: '(identifier) @name\n'
};

import { asMap } from './map.mjs';

function equal(actual, expected, label) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(label + ' expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
  }
}
function edit(engine, kind) {
  const tree = engine.parse(fixtures.typescript);
  const hits = tree.$query().$descendants.ofType(kind).where(c =>
    c.callee.some(m => m.object.eq('client').and(m.property.eq('fetch')).and(m.is('optionalChain').not()))
      .and(c.arguments.count().eq(1)));
  const filtered = hits.filter(c => engine.is.portable.identifier(c.arguments()[0]));
  const names = [...filtered].map(c => String(engine.render(c.arguments()[0])));
  equal(names, ['url', 'path'], 'query');
  hits.at(0).$update((draft, build) => {
    const value = draft.arguments[0];
    draft.callee.property = 'request';
    draft.arguments[0] = build.object(build.pair({ key: build.identifier('url'), value }));
  });
  const output = String(engine.render(tree));
  equal(output, fixtures.typescript.replace('fetch(url)', 'request({ url: url })'), 'edit');
  equal(String(engine.render(engine.parse(output))), output, 'reparse');
  return { names, output };
}
function rustChecks(engine) {
  const root = engine.parse(fixtures.rust);
  const functions = root.$query().$descendants.ofType(engine.kinds.FunctionItem);
  const match = functions.where(f => f.name.eq('main')).at(0);
  match.$update(d => { d.name = 'entry'; });
  const edited = String(engine.render(root));
  equal(edited, fixtures.rust.replace('main', 'entry'), 'rename');
  equal(String(engine.render(engine.parse(edited))), edited, 'reparse');
  const built = String(engine.render(engine.build.identifier('dogfood')));
  equal(built, 'dogfood', 'build');
  const errors = engine.parse('fn f( {').$errors;
  equal(errors.length, 1, 'error count');
  equal(errors[0].span.end, 7, 'malformed range');
  const scope = engine.scope();
  const stale = engine.parse('fn f() {}').$query().$descendants.ofType(engine.kinds.FunctionItem).at(0);
  scope[Symbol.dispose]();
  let refused = false;
  try { stale.$update(d => { d.name = 'changed'; }); }
  catch (e) { if (!/releas|closed|freed/.test(e.message)) throw e; refused = true; }
  equal(refused, true, 'released edit');
  return { edited, built, errors, refused };
}
function pythonChecks(engine, tree) {
  const calls = tree.$query().$descendants.ofType(engine.kinds.portable.expression.call.member);
  const lengths = rows => [...rows].map(c => c.arguments().length);
  const getter = lengths(calls.filter(c => c.arguments().length === 1));
  const recorded = lengths(calls.where(c => c.arguments.count().eq(1)));
  equal(getter, [1], 'projected count');
  return { getter, recorded, issue1856: JSON.stringify(getter) !== JSON.stringify(recorded) };
}
export async function run(language, lang, input) {
  const rows = [];
  for (const nodeStorage of ['object', 'arena']) {
    const engine = await language.createEngine({ nodeStorage });
    let portable;
    try {
      const root = engine.parse(fixtures[lang]);
      const roundtrip = String(engine.render(root));
      equal(roundtrip, fixtures[lang], lang + ' round trip');
      const kinds = [...root.$query().$descendants].map(n => typeof n === "number" ? n : n.$type);
      if (!kinds.length || kinds.some(k => !Number.isInteger(k))) throw Error('invalid descendants');
      const row = { nodeStorage, roundtrip, kinds };
      if (lang === 'typescript') {
        row.direct = edit(engine, engine.kinds.CallExpressionCall);
        row.portable = edit(engine, engine.kinds.portable.expression.call.member);
        equal(row.direct, row.portable, 'surface agreement');
        const code = '// α🌱\nclient.fetch(url);\n';
        equal(String(engine.render(engine.parse(code))), code, 'unicode');
      }
      if (lang === 'rust') Object.assign(row, rustChecks(engine));
      if (lang === 'python') Object.assign(row, pythonChecks(engine, root));
      try { portable = await language.createEngine({ nodeStorage, api: 'portable' }); }
      catch (error) {
        if (!['scm', 'regex'].includes(lang) || !/no portable surface/.test(error.message)) throw error;
        row.noBindings = true;
      }
      if (portable) {
        row.projection = JSON.parse(JSON.stringify(portable.parse(fixtures[lang])));
        if (lang === 'typescript') {
          const origin = portable.parse('client.request({url: path});').statements[0];
          row.selected = JSON.parse(JSON.stringify(origin.arguments[0]));
          row.emptyList = origin.typeArguments;
          equal(row.emptyList, [], 'absent type arguments');
          equal(portable.parse('client.fetch<T>(url);').statements[0].typeArguments.length, 1, 'explicit type argument');
        }
        if (lang === 'python') {
          const selected = input?.[nodeStorage];
          if (!selected) throw Error('Pass a projected TypeScript object');
          const policy = { plain: true, ordered: true };
          const mapped = asMap(selected, policy);
          if (mapped.warning) throw Error(mapped.warning.reason);
          const proto = { ...selected, properties: [{ ...selected.properties[0], key: '__proto__' }] };
          row.warnings = [asMap(proto, policy).warning, asMap(selected, { ...policy, plain: false }).warning];
          equal(row.warnings.map(w => w.route), ['properties[0].key', 'properties'], 'refusal routes');
          row.routes = mapped.routes;
          const built = portable.build.file({ statements: [mapped.value] });
          row.map = String(portable.render(built));
          equal(row.map.trim(), '{"url": path}', 'lowered map');
          const parsed = portable.parse(row.map).statements[0];
          equal(parsed.$path, mapped.value.$path, 'map reparse');
          equal(parsed.elements[0].key.elements[0].$value, 'url', 'reparsed key');
          equal(parsed.elements[0].value, 'path', 'reparsed value');
          const call = row.projection.statements[0];
          row.rebuilt = String(portable.render(portable.build.file({ statements: [call] })));
          equal(row.rebuilt.trim(), 'client.fetch(url)', 'portable build');
        }
      }
      rows.push(row);
    } finally {
      portable?.dispose();
      engine.dispose();
    }
  }
  return rows;
}
