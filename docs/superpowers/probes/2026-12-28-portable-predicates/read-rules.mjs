// @ts-check
// Run from this directory in a built checkout with the native engines.
// Importing the functions from recorder-check.mjs never creates an engine.
import assert from 'node:assert/strict';

/** @typedef {import('../../../../packages/python/dist/index.js').Engine} Python */
/** @typedef {import('../../../../packages/typescript/dist/index.js').Engine} TypeScript */
/** @typedef {ReturnType<Python['parse']>} PyRoot */
/** @typedef {ReturnType<TypeScript['parse']>} TsRoot */
/** @typedef {import('../../../../packages/types/src/query.ts').TextRef} TextRef */

/** @param {string} name */
export function named(name) {
  /** @param {{ readonly name: TextRef }} node */
  return node => node.name.eq(name);
}

// The following functions target Python. The recorder matrix deliberately
// attempts the first three with other grammars to detect incompatible slots.
/** @param {Python} py @param {PyRoot} root @param {string} name */
export function qualifiedNamed(py, root, name) {
  return root.$query().$descendants
    .ofType(py.kinds.portable.identifier.qualified)
    .where(named(name));
}

/** @param {Python} py @param {PyRoot} root @param {string} name */
export function membersNamed(py, root, name) {
  return root.$query().$descendants
    .ofType(py.kinds.portable.expression.member)
    .where(m => m.property.eq(name));
}

/** @param {Python} py @param {PyRoot} root @param {string} name */
export function exactCalls(py, root, name) {
  return root.$query().$descendants
    .ofType(py.kinds.portable.expression.call)
    .where(c => c.callee.eq(name));
}

// Check the entries inside an ArgumentList. A generator has no such list.
/** @param {Python} py @param {PyRoot} root @param {string} name */
export function pythonCallsWithOneArgument(py, root, name) {
  return root.$query().$descendants
    .ofType(py.kinds.portable.expression.call)
    .where(c => c.callee.eq(name).or(c.callee.some(m => m.property.eq(name)))
      .and(c.arguments.some(list => list.arguments.count().eq(1))));
}

/** @param {Python} py @param {PyRoot} root @param {string} name @param {string} type */
export function pythonDefinitions(py, root, name, type) {
  return root.$query().$descendants
    .ofType(py.kinds.FunctionDefinition)
    .where(f => f.parameters.some(p => p.name.eq(name).and(p.type.eq(type))));
}

/** @param {TypeScript} ts @param {TsRoot} root */
export function typescriptQueries(ts, root) {
  const nodes = root.$query().$descendants;
  const P = ts.kinds.portable;
  const imports = nodes.ofType(P.declaration.import.specifier);
  const aliases = nodes.ofType(P.declaration.type.type_alias);
  const namedC = named('C');
  const local = imports.where(namedC);
  const alias = aliases.where(namedC);
  const renamed = imports.where(s => s.export.eq('B').and(s.name.eq('C')));
  const boxes = nodes.ofType(P.type.expression.instantiation)
    .where(t => t.type.eq('Box').and(t.typeArguments.count().eq(1)));
  return { local, alias, renamed, boxes };
}

/** @param {Iterable<{ $render(): string }>} view */
const texts = view => Array.from(view, n => n.$render());

if (import.meta.main) {
  const { default: python } = await import('../../../../packages/python/dist/index.js');
  const { default: typescript } = await import('../../../../packages/typescript/dist/index.js');
  for (const nodeStorage of /** @type {const} */ (['arena', 'object'])) {
    const py = await python.createEngine({ nodeStorage });
    try {
      const root = py.parse([
        'from pkg.f import x',
        'f(x)', 'o.f(x)', 'o.f()', 'o.f(x, y)', 'o["f"](x)', 'getFn()()',
        'f(x for x in xs)',
        'def yes(x: T): pass',
        'def no(x: U, y: T): pass',
        ''
      ].join('\n'));
      assert.deepEqual(texts(qualifiedNamed(py, root, 'f')), ['pkg.f']);
      assert.deepEqual(texts(membersNamed(py, root, 'f')), ['o.f', 'o.f', 'o.f']);
      assert.deepEqual(texts(exactCalls(py, root, 'f')), ['f(x)', 'f(x for x in xs)']);
      assert.deepEqual(texts(pythonCallsWithOneArgument(py, root, 'f')), ['f(x)', 'o.f(x)']);
      assert.deepEqual(texts(pythonDefinitions(py, root, 'x', 'T')), ['def yes(x: T): pass']);
    } finally {
      py.dispose();
    }

    const ts = await typescript.createEngine({ nodeStorage });
    try {
      const root = ts.parse([
        'import { B as C, D, E as F } from "m";',
        'namespace Example {',
        'type C = Box<T>;',
        'type D = Box<T, U>;',
        'type E = ns.Box<T>;',
        '}',
        ''
      ].join('\n'));
      const { local, alias, renamed, boxes } = typescriptQueries(ts, root);
      assert.deepEqual(texts(local), ['B as C']);
      assert.deepEqual(texts(alias), ['type C = Box<T>;']);
      assert.deepEqual(texts(renamed), ['B as C']);
      assert.deepEqual(texts(boxes), ['Box<T>']);
    } finally {
      ts.dispose();
    }
    console.log(`${nodeStorage}: Python and TypeScript source assertions passed`);
  }
}
