// Exercise read-rules.mjs against the actual recorder and generated
// selectors and slot tables. The tree, walk source and plan subjects are fixtures.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { queryFacet } from '../../../../packages/common/dist/query.js';
import { holdTreeOn, mintTreeToken, registerTree } from '../../../../packages/common/dist/tree-token.js';
import { holdsKinds } from '../../../../packages/common/dist/language.js';
import { holds } from '../../../../packages/codegen/dist/bindings/plan-holds.js';
import { TSKindId } from '../../../../packages/python/dist/kinds.js';
import { portableKinds } from '../../../../packages/python/dist/portable/is.js';
import { queryPaths } from '../../../../packages/python/dist/portable/query.js';
import { querySlots, querySlotKinds, querySlotPaths } from '../../../../packages/python/dist/utils.js';
import { exactCalls, membersNamed, pythonCallsWithOneArgument, pythonDefinitions, qualifiedNamed } from './read-rules.mjs';

const py = { kinds: { ...TSKindId, portable: portableKinds } };
const hooks = {
  querySlots, querySlotKinds, querySlotPaths, queryPaths,
  membership: { isMember: (a, b) => a === b, membersOf: k => [k] },
  kindTest: holdsKinds, kindName: k => TSKindId[k] ?? String(k),
  wrap: n => n, view: n => n
};

function recordOn(engine, tables, example, ...args) {
  const walks = [];
  const root = {
    $type: 0,
    $_layout: { at: { $treeHandle: 1, $span: { start: 0, end: 0 }, $type: 0 } },
    $query() { return queryFacet(this, tables); }
  };
  const token = mintTreeToken(1);
  registerTree(token, { query: {
    descendants(walk) {
      walks.push(walk);
      return { items: [], resume: null, origin: { handle: 0 }, prefixes: [], routes: [] };
    },
    planHolds() { assert.fail('unexpected late evaluation'); }
  } });
  holdTreeOn(root, token);
  const view = example(engine, root, ...args);
  assert.equal(walks.length, 0);
  assert.deepEqual([...view], []);
  assert.equal(walks.length, 1);
  assert.ok(walks[0].plan);
  return walks[0];
}

const record = (...args) => recordOn(py, hooks, ...args);
const qualified = record(qualifiedNamed, 'f');
const member = record(membersNamed, 'f');
const exact = record(exactCalls, 'f');
const one = record(pythonCallsWithOneArgument, 'f');
const definitions = record(pythonDefinitions, 'x', 'T');

// Use the repository's plan evaluator. A row holds source text and the values
// at each numeric slot. Include the intervening wrappers the recorder emitted.
const K = TSKindId;
const row = (kind, text, slots = {}) => ({ kind, text, slots });
const id = text => row(K.Identifier, text);
function subjects(node) {
  const values = s => node.slots[s.slots[node.kind]];
  return {
    types: s => { assert.equal(s.self, true); return [node.kind]; },
    texts: s => (values(s) ?? []).map(item => item.text),
    children: s => (values(s) ?? []).map(subjects),
    count: s => values(s)?.length
  };
}

let checks = 0;
function check(walk, node, expected) {
  const actual = walk.kinds.includes(node.kind) && holds(walk.plan, subjects(node));
  assert.equal(actual, expected, JSON.stringify(node));
  checks++;
}

assert.deepEqual(qualified.kinds, queryPaths('identifier.qualified').kinds);
assert.deepEqual(one.kinds, [K.Call]);
for (const kind of qualified.kinds) {
  const slot = querySlots[kind].find(([name]) => name === 'name')[1];
  check(qualified, row(kind, 'f', { [slot]: [id('f')] }), true);
  check(qualified, row(kind, 'g', { [slot]: [id('g')] }), false);
}
check(qualified, id('f'), false);
check(qualified, row(K.DottedName, 'f.g', { 0: [row(K.DottedName, 'f', { 1: [id('f')] })], 1: [id('g')] }), false);

const attribute = name => row(K.Attribute, 'o.' + name, { 0: [id('o')], 1: [id(name)] });
const list = args => row(K.ArgumentList, '()', args.length ? { 0: [row(K.ArgumentListElements, '', { 0: args })] } : {});
const call = (callee, args) => row(K.Call, callee.text + '(...)', { 0: [callee], 1: [list(args)] });
const x = id('x');
const f = id('f');
check(member, attribute('f'), true);
check(member, attribute('g'), false);
check(exact, call(f, [x]), true);
check(exact, call(attribute('f'), [x]), false);
check(one, call(f, [x]), true);
check(one, call(attribute('f'), [x]), true);
check(one, call(f, []), false);
check(one, call(f, [x, x]), false);
check(one, call(attribute('f'), []), false);
check(one, call(attribute('f'), [x, x]), false);
check(one, call(attribute('g'), [x]), false);
check(one, call(row(K.Subscript, 'o["f"]'), [x]), false);
check(one, call(call(f, []), [x]), false);
// Deliberately partial subject to test a missing slot in the evaluator.
check(one, row(K.Call, 'f', { 0: [f] }), false);
check(one, row(K.Call, 'f(x for x in xs)', { 0: [f], 1: [row(K.GeneratorExpression, '')] }), false);

const typed = (name, type, kind = K.TypedParameter) =>
  row(kind, name, { 0: [id(name)], 1: [row(K.Type, type, { 0: [id(type)] })] });
const fn = (...items) => row(K.FunctionDefinition, '', {
  3: [row(K.Parameters, '', items.length ? { 0: [row(K.ParametersElements, '', { 0: items })] } : {})]
});
check(definitions, fn(typed('x', 'T')), true);
check(definitions, fn(typed('x', 'T', K.TypedDefaultParameter)), true);
check(definitions, fn(typed('x', 'U'), typed('y', 'T')), false);
check(definitions, fn(typed('y', 'U'), typed('x', 'T')), true);
check(definitions, fn(x), false);
check(definitions, fn(), false);
console.log(`5 recorded queries, ${checks} fixture checks passed`);

// These are pinned observations of today's recorder. Fail on a changed outcome
// so that the table in the audit gets reviewed as each gap is closed.
const grammars = ['python', 'go', 'java', 'rust', 'typescript'];
const preview = process.argv[2];
if (preview) grammars.push('csharp');
const refusals = {
  typescript: { qualifiedNamed: 'name is not a slot of 348', exactCalls: 'callee is not a slot of 199' },
  java: { membersNamed: 'property is not a slot of 313' },
  rust: { exactCalls: 'callee is not a slot of 276' },
  csharp: { membersNamed: 'property is not a slot of 577', exactCalls: 'callee is not a slot of 312' }
};
for (const lang of grammars) {
  const base = lang === 'csharp' ? pathToFileURL(resolve(preview) + '/') : new URL('../../../../', import.meta.url);
  const dir = new URL(`packages/${lang}/dist/`, base);
  const { portableKinds: portable } = await import(new URL('portable/is.js', dir));
  const { queryPaths: paths } = await import(new URL('portable/query.js', dir));
  const slots = await import(new URL('utils.js', dir));
  const tables = {
    ...hooks, kindName: String, queryPaths: paths, querySlots: slots.querySlots,
    querySlotPaths: slots.querySlotPaths, querySlotKinds: slots.querySlotKinds
  };
  for (const fn of [qualifiedNamed, membersNamed, exactCalls]) {
    const run = () => recordOn({ kinds: { portable } }, tables, fn, 'f');
    const refusal = refusals[lang]?.[fn.name];
    if (refusal) assert.throws(run, error => error.message.includes(refusal));
    else assert.equal(run().plan.op, 'eq');
    console.log(lang, fn.name, refusal ?? 'recorded');
  }
}

// Keep published excerpts in sync with the typed, native-tested examples.
const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const examples = read('read-rules.mjs');
const methods = read('methods.mjs').split('\n').map(line => line.trim());
for (const doc of ['README.md', 'read-lowerings.md']) {
  const blocks = [...read(doc).matchAll(/```js\n([\s\S]*?)\n```/g)];
  assert.ok(blocks.length, `expected query examples in ${doc}`);
  for (const [, block] of blocks) {
    if (doc === 'README.md') {
      for (const line of block.split('\n')) assert.ok(methods.includes(line.trim()), line);
    } else {
      for (const fn of block.split('\n\n')) assert.ok(examples.includes(fn), fn);
    }
  }
}
