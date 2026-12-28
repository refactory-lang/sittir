// Run in a built workspace with Node 24, or import these functions.
// These are today's query methods. No proposed recorder roles are used here.
import assert from 'node:assert/strict';

export const named = name => node => node.name.eq(name);

// Reuse this callback only where the selected kinds expose a name slot.
// See the audit for TypeScript's type_query_member_expression exception.
export function qualifiedNamed(engine, root, name) {
  return root.$query().$descendants
    .ofType(engine.kinds.portable.identifier.qualified)
    .where(named(name));
}

// In Python this selects attribute expressions, including ones outside calls.
export function membersNamed(engine, root, name) {
  return root.$query().$descendants
    .ofType(engine.kinds.portable.expression.member)
    .where(m => m.property.eq(name));
}

// Exact callee text. In Python f(x) matches 'f', o.f(x) does not.
export function exactCalls(engine, root, name) {
  return root.$query().$descendants
    .ofType(engine.kinds.portable.expression.call)
    .where(c => c.callee.eq(name));
}

// The following two examples depend on the Python slot layout.
// A call's arguments slot can hold an ArgumentList or a generator.
// Count entries INSIDE the ArgumentList. This deliberately skips generators.
export function pythonCallsWithOneArgument(py, root, name) {
  return root.$query().$descendants
    .ofType(py.kinds.portable.expression.call)
    .where(c => c.callee.eq(name).or(c.callee.some(m => m.property.eq(name)))
      .and(c.arguments.some(list => list.arguments.count().eq(1))));
}

export function pythonDefinitions(py, root, name, type) {
  return root.$query().$descendants
    .ofType(py.kinds.FunctionDefinition)
    .where(f => f.parameters.some(p => p.name.eq(name).and(p.type.eq(type))));
}

if (import.meta.main) {
  const { default: python } = await import('../../../../packages/python/dist/index.js');
  const py = await python.createEngine();
  const root = py.parse([
    'from pkg.f import x',
    'f(x)', 'o.f(x)', 'o.f()', 'o.f(x, y)', 'o["f"](x)', 'getFn()()',
    'def yes(x: T): pass',
    'def no(x: U, y: T): pass',
    ''
  ].join('\n'));
  assert.equal([...qualifiedNamed(py, root, 'f')].length, 1);
  assert.equal([...membersNamed(py, root, 'f')].length, 3);
  assert.equal([...exactCalls(py, root, 'f')].length, 1);
  assert.equal([...pythonCallsWithOneArgument(py, root, 'f')].length, 2);
  assert.equal([...pythonDefinitions(py, root, 'x', 'T')].length, 1);
  console.log('Python query examples passed');
}
