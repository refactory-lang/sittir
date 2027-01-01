// Translate the executable guard of one feature rule, using generated bindings on both sides.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { can_lower } from './data-map.ts';

const { default: ts } = await import(resolve(process.argv[2], 'packages/typescript/dist/index.js'));
const { default: rs } = await import(resolve(process.argv[2], 'packages/rust/dist/index.js'));
const source = readFileSync(new URL('./data-map.ts', import.meta.url), 'utf8');
const check = (test, route) => {
  if (!test) throw new Error('unsupported source at ' + route);
};
function translate(file) {
  const origins = [];
  function requireShape(node, path, slots, route) {
    check(node?.$path === path, route);
    for (const key of Object.keys(node)) {
      check(key === '$path' || slots.includes(key), route + '.' + key);
    }
    for (const key of slots) check(Object.hasOwn(node, key), route + '.' + key);
    origins.push([route, path]);
  }
  const only = (xs, route) => {
    check(xs?.length === 1, route);
    return xs[0];
  };
  requireShape(file, 'file', ['statements'], 'file');
  const wrapper = only(file.statements, 'statements');
  requireShape(wrapper, 'statement.export', ['attributes', 'declaration'], 'statements[0]');
  // This private Rust test harness calls the translated guard within its module.
  check(wrapper.attributes.length === 0, 'export.attributes');
  const fn = wrapper.declaration;
  requireShape(fn, 'declaration.function', ['name','typeParameters','parameters','returnType','statements'], 'function');
  check(fn.typeParameters.length === 0 && fn.returnType === 'boolean', 'function.signature');
  check(fn.name === 'can_lower' && fn.parameters.length === 3, 'function.name/arity');
  const names = new Set();
  const parameters = fn.parameters.map((p, i) => {
    const route = 'parameters[' + i + ']';
    requireShape(p, 'declaration.parameter', ['attributes', 'type', 'name'], route);
    check(!p.attributes.length && p.type === 'boolean' && /^[a-z]+$/.test(p.name) && !names.has(p.name), route);
    names.add(p.name);
    return { ...p, type: 'bool' };
  });
  const ret = only(fn.statements, 'function.statements');
  requireShape(ret, 'statement.return', ['expression'], 'return');
  function expression(node, route) {
    if (typeof node === 'string') {
      check(names.has(node), route);
      return node;
    }
    if (node.$path === 'expression.unary.not') {
      requireShape(node, node.$path, ['argument'], route);
      return { ...node, argument: expression(node.argument, route + '.argument') };
    }
    requireShape(node, 'expression.binary.logical.and', ['left', 'right'], route);
    return { ...node, left: expression(node.left, route + '.left'), right: expression(node.right, route + '.right') };
  }
  const statements = [{ ...ret, expression: expression(ret.expression, 'return.expression') }];
  return { file: { ...file, statements: [{ ...fn, parameters, returnType: 'bool', statements, bounds: [] }] }, origins };
}

for (const nodeStorage of ['object','arena']) {
  const opts = { api: 'portable', nodeStorage };
  const from = await ts.createEngine(opts);
  const to = await rs.createEngine(opts);
  const tmp = mkdtempSync(join(tmpdir(), 'semmetree-rule-'));
  try {
    const plain = code => JSON.parse(JSON.stringify(from.parse(code)));
    const { file, origins } = translate(plain(source));
    const rust = String(to.render(to.build.file(file)));
    assert.deepEqual(JSON.parse(JSON.stringify(to.parse(rust))), file);
    assert.throws(() => translate(plain(source.replace('&&', '||'))), /unsupported source/);
    assert.throws(() => translate(plain(source.replace('boolean', 'number'))), /unsupported source/);
    const calls = [];
    const expected = [];
    for (let i = 0; i < 8; i++) {
      const args = [4, 2, 1].map(bit => Boolean(bit & i));
      const outcome = can_lower(...args);
      assert.equal(outcome, i === 6);
      calls.push('println!("{}", can_lower(' + args.join(', ') + '));');
      expected.push(String(outcome));
    }
    writeFileSync(join(tmp, 'guard.rs'), rust + '\nfn main() {\n' + calls.join('\n') + '\n}\n');
    execFileSync('rustc', ['--edition=2021', 'guard.rs'], { cwd: tmp });
    assert.deepEqual(execFileSync(join(tmp, 'guard'), { encoding: 'utf8' }).trim().split(/\r?\n/), expected);
    console.log({ nodeStorage, rust, matched: expected.length, origins: origins.length, refused: 2 });
  } finally {
    from.dispose();
    to.dispose();
    rmSync(tmp, { recursive: true, force: true });
  }
}
