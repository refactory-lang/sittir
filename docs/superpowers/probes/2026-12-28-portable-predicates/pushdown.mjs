// @ts-check
// Only the last Rust run injects a plan at the native boundary.
// All public conditions here use existing query methods.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import python from '../../../../packages/python/dist/index.js';
import rust from '../../../../packages/rust/dist/index.js';
import { querySlots as rustSlots } from '../../../../packages/rust/dist/utils.js';
import { treeOf } from '../../../../packages/common/dist/tree-token.js';

/** @typedef {import('../../../../packages/types/src/query.ts').QueryPlan} Plan */

// Reproduce the projection a compiler can generate for the Rust generic arm.
// These kind IDs and ordinals belong in generated metadata in production.
/** @param {number} kind @param {string} name */
function subject(kind, name) {
  const entry = rustSlots[kind]?.find(([key]) => key === name);
  assert.ok(entry);
  return { slots: { [kind]: entry[1] } };
}

/** @param {Plan} plan @returns {Plan} */
function includeGeneric(plan) {
  const K = rust.kinds;
  assert.equal(plan.op, 'or');
  const [exact, namedChild] = plan.of;
  assert.equal(exact?.op, 'eq');
  assert.equal(namedChild?.op, 'child');
  const inner = subject(K.GenericFunction, 'function');
  return { op: 'or', of: [plan, {
    op: 'child', ...subject(K.CallExpression, 'function'), of: {
      op: 'and', of: [
        { op: 'is', self: true, types: [K.GenericFunction] },
        { op: 'or', of: [
          { op: 'eq', ...inner, text: exact.text },
          { op: 'child', ...inner, of: namedChild.of }
        ] }
      ]
    }
  }] };
}

/** @param {object} root @param {string} label @param {() => Iterable<{ $render(): string }>} run @param {((p: Plan) => Plan) | undefined} [specialize] */
function trace(root, label, run, specialize) {
  const query = treeOf(root)?.query;
  if (!query) throw new Error('Expected a live query tree');
  const { descendants, planHolds } = query;
  let planned = 0;
  let pages = 0;
  let delivered = 0;
  let late = 0;
  const operations = new Set();
  try {
    query.descendants = (walk, read) => {
      if (specialize) {
        assert.ok(walk.plan);
        walk = { ...walk, plan: specialize(walk.plan) };
      }
      if (walk.plan) {
        planned++;
        operations.add(walk.plan.op);
      }
      const batch = descendants.call(query, walk, read);
      pages++;
      delivered += batch.items.length;
      return batch;
    };
    query.planHolds = (addresses, plan, read) => {
      late += addresses.length;
      return planHolds.call(query, addresses, plan, read);
    };
    const hits = Array.from(run(), n => n.$render());
    console.log(label, { pages, planned, operations: [...operations], delivered, late, hits });
    return { pages, planned, operations, delivered, late, hits };
  } finally {
    query.descendants = descendants;
    query.planHolds = planHolds;
  }
}

for (const nodeStorage of /** @type {const} */ (['arena', 'object'])) {
  console.log(nodeStorage);
  const py = await python.createEngine({ nodeStorage });
  try {
    const root = py.parse('f(1)\no.f(2)\nf.g(3)\no["f"](4)\nget().f(5)\nf(6)(7)\ng(8)\n');
    const P = py.kinds.portable;
    const nodes = root.$query().$descendants;
    const calls = nodes.ofType(P.expression.call);
    const byText = calls.where(c => c.callee.eq('f'));
    const byPattern = calls.where(c => c.callee.match(/^f$/));
    const literal = nodes.ofType(py.kinds.Call).where(c => c.callee.eq('f'));
    const exact = trace(root, 'exact', () => byText);
    const pattern = trace(root, 'pattern', () => byPattern);
    const grammarFirst = trace(root, 'grammar first', () => nodes.ofType(py.kinds.Call)
      .ofType(P.expression.call).where(c => c.callee.eq('f')));
    const portableFirst = trace(root, 'portable first', () => calls.ofType(py.kinds.Call)
      .where(c => c.callee.eq('f')));
    const testedFirst = trace(root, 'test first', () => literal.ofType(P.expression.call));
    const raw = trace(root, 'numeric', () => literal);
    const spelling = trace(root, 'whole spelling', () => calls.where(c => c.callee.eq('o.f')));
    const expanded = trace(root, 'expanded', () => calls.where(c =>
      c.callee.eq('f').or(c.callee.some(m => m.property.eq('f')))));
    const negated = trace(root, 'negated', () => calls.where(c =>
      c.callee.eq('f').or(c.callee.some(m => m.property.eq('f'))).not()));
    const guardedNegative = trace(root, 'member selector negated', () => nodes.ofType(P.expression.call.member)
      .where(c => c.callee.some(m => m.property.eq('f')).not()));
    assert.deepEqual(guardedNegative.hits, ['f.g(3)']);
    const guarded = trace(root, 'member selector', () => nodes.ofType(P.expression.call.member)
      .where(c => c.callee.some(m => m.property.eq('f'))));
    assert.deepEqual(exact.hits, ['f(1)', 'f(6)']);
    for (const result of [raw, pattern, grammarFirst, portableFirst, testedFirst]) {
      assert.deepEqual(result.hits, exact.hits);
    }
    assert.deepEqual(spelling.hits, ['o.f(2)']);
    assert.deepEqual(expanded.hits, ['f(1)', 'o.f(2)', 'get().f(5)', 'f(6)']);
    assert.deepEqual(negated.hits, ['f.g(3)', 'o["f"](4)', 'get()', 'f(6)(7)', 'g(8)']);
    assert.deepEqual(guarded.hits, ['o.f(2)', 'get().f(5)']);
    for (const result of [exact, raw, pattern, grammarFirst, portableFirst, testedFirst, spelling, expanded, negated]) {
      assert.equal(result.planned, result.pages);
      assert.equal(result.delivered, result.hits.length);
      assert.equal(result.late, 0);
    }
    assert.ok(expanded.operations.has('or') && negated.operations.has('not'));
    // Pin the current JavaScript guard until it runs in the native walk.
    assert.equal(guarded.planned, 0);
    assert.equal(guarded.delivered, 9);
    assert.equal(guarded.late, 3);
  } finally {
    py.dispose();
  }

  const rs = await rust.createEngine({ nodeStorage });
  try {
    const root = rs.parse('fn test(){ f(1); o.f(2); a::f(3); f::g(4); o.0(5); f::<T>(6); a::f::<T>(7); f(8)(9); }');
    const calls = root.$query().$descendants.ofType(rs.kinds.CallExpression);
    const direct = trace(root, 'Rust slot', () => calls.where(c => c.function.eq('f')));
    const oneHop = () => calls.where(c =>
      c.function.eq('f').or(c.function.some(t => t.property.eq('f').or(t.name.eq('f')))));
    const both = trace(root, 'Rust one hop', oneHop);
    // Deliberately unsafe hypothesis. Pins why shape alone is insufficient.
    const unguarded = trace(root, 'Rust unchecked hop', () => calls.where(c =>
      c.function.some(t => t.function.eq('f'))));
    const specialized = trace(root, 'Rust generic guard', oneHop, includeGeneric);
    assert.deepEqual(direct.hits, ['f(1)', 'f(8)']);
    assert.deepEqual(both.hits, ['f(1)', 'o.f(2)', 'a::f(3)', 'f(8)']);
    assert.deepEqual(unguarded.hits, ['f::<T>(6)', 'f(8)(9)']);
    assert.deepEqual(specialized.hits, ['f(1)', 'o.f(2)', 'a::f(3)', 'f::<T>(6)', 'a::f::<T>(7)', 'f(8)']);
    for (const result of [direct, both, unguarded, specialized]) {
      assert.equal(result.planned, result.pages);
      assert.equal(result.delivered, result.hits.length);
      assert.equal(result.late, 0);
    }
  } finally {
    rs.dispose();
  }
}

const doc = readFileSync(new URL('role-review.md', import.meta.url), 'utf8');
const code = readFileSync(new URL(import.meta.url), 'utf8');
const blocks = [...doc.matchAll(/```js\n([\s\S]*?)\n```/g)];
assert.equal(blocks.length, 1);
assert.ok(code.includes(blocks[0][1].split('\n').map(line => '    ' + line).join('\n')));
