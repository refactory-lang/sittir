// @ts-check
// Same predicate instance, portable selector and query methods in five grammars.
import assert from 'node:assert/strict';
import python from '../../../../packages/python/dist/index.js';
import typescript from '../../../../packages/typescript/dist/index.js';
import go from '../../../../packages/go/dist/index.js';
import java from '../../../../packages/java/dist/index.js';
import rust from '../../../../packages/rust/dist/index.js';
import { named } from './read-rules.mjs';

const isRun = named('run');
for (const nodeStorage of /** @type {const} */ (['arena', 'object'])) {
  const py = await python.createEngine({ nodeStorage });
  const ts = await typescript.createEngine({ nodeStorage });
  const goEngine = await go.createEngine({ nodeStorage });
  const j = await java.createEngine({ nodeStorage });
  const rs = await rust.createEngine({ nodeStorage });
  try {
    const pyRoot = py.parse('class C:\n    def run(self): pass\n    def skip(self): pass\n');
    const tsRoot = ts.parse('class C { run() {} skip() {} }');
    const goRoot = goEngine.parse('package p\ntype C struct{}\nfunc (c C) run() {}\nfunc (c C) skip() {}\n');
    const javaRoot = j.parse('class C { void run() {} void skip() {} }');
    const rsRoot = rs.parse('struct C; impl C { fn run(&self) {} fn skip(&self) {} }');

    const pyHits = pyRoot.$query().$descendants.ofType(py.kinds.portable.declaration.member.method).where(isRun);
    const tsHits = tsRoot.$query().$descendants.ofType(ts.kinds.portable.declaration.member.method).where(isRun);
    const goHits = goRoot.$query().$descendants.ofType(goEngine.kinds.portable.declaration.member.method).where(isRun);
    const javaHits = javaRoot.$query().$descendants.ofType(j.kinds.portable.declaration.member.method).where(isRun);
    const rsHits = rsRoot.$query().$descendants.ofType(rs.kinds.portable.declaration.member.method).where(isRun);

    assert.deepEqual([...pyHits].map(n => n.$render()), ['def run(self): pass']);
    assert.deepEqual([...tsHits].map(n => n.$render()), ['run() {}']);
    assert.deepEqual([...goHits].map(n => n.$render()), ['func (c C) run() {}']);
    assert.deepEqual([...javaHits].map(n => n.$render()), ['void run() {}']);
    assert.deepEqual([...rsHits].map(n => n.$render()), ['fn run(&self) {}']);
    console.log(`${nodeStorage}: shared method predicate passed for five grammars`);
  } finally {
    for (const engine of [py, ts, goEngine, j, rs]) engine.dispose();
  }
}
