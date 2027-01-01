// Standalone relative layout. Same flat function bytes and rename as the
// January harness. All timed paths use the same prototype on each side.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { branch, clean, counters, leaf, list, Owner, Pool, render, replace, savedCall, visitCalls } from './relative-textref.mjs';

const decoder = new TextDecoder('utf-8', { fatal:true });
const clock = () => performance.now();
const gap = '(a: A) -> R {\n    ';
const rest = '();\n    b + 1;\n}\n';
const item = name => 'fn ' + name + gap + 'a' + rest;
const sourceFor = n => Array.from({length:n}, (_,i)=>item('f'+i)).join('\n');

// Fixture widths are known. This measures building the binary index after
// parsing, without estimating parser, AST or addon costs. All bytes are ASCII.
function index(n) {
  const nodes = Array.from({length:n}, (_,i)=>{
    const header = branch('header', leaf('prefix',3), leaf('name',('f'+i).length));
    const tail = branch('tail', leaf('callee',1), leaf('suffix', rest.length + Number(i+1<n)));
    return clean(branch('method', header, branch('body', leaf('gap',gap.length), tail)));
  });
  return list(nodes).layout;
}

// Off keeps the dirty layout and its old backing. On uses the actual
// transactional Owner.print in the model. Decode the entire result either way.
function print(owner, on, stats) {
  const state = owner.state;
  const bytes = on ? owner.print(stats)
    : render(state.part, owner.pool.get(state.entry).bytes, stats);
  return decoder.decode(bytes);
}
function probe(n, round, on, base, source, expected, lookup, reps) {
  // Independent owner states, sharing read-only fixture storage across trials.
  // No two states are active in one document. No copy or transfer is timed.
  const owners = Array.from({length:reps},()=>{
    const pool = new Pool();
    return new Owner(pool,pool.add(source),base);
  });
  const stat = { n, round, on, reps };
  const edit = counters(), first = counters(), again = counters();
  const measure = (key, op) => {
    const begin = clock();
    for (let i=0;i<reps;i++) op(owners[i],i);
    stat[key] = (clock()-begin)*1000/reps;
  };
  measure('edit', o => o.edit(p => replace(p,n>>1,'LR','x',edit)));
  const out = new Array(reps);
  for (const [part,counts] of [['first',first],['repeat',again]]) {
    measure(part,(o,i)=>{out[i] = print(o,on,counts);});
    for(let i=0;i<reps;++i) {
      assert.equal(out[i],expected);
      out[i] = undefined;
      assert.equal(owners[i].pool.live.size,1);
      assert.equal(owners[i].state.dirty,!on);
    }
  }
  assert.equal(first.rootSwaps, on ? reps : 0);
  assert.equal(first.copiedRuns, reps*2);
  assert.equal(first.literals, reps);
  assert.equal(again.copiedRuns, on ? 0 : reps*2);
  assert.equal(again.literals, on ? 0 : reps);
  assert.equal(again.rootSwaps,0);
  stat.rootSwaps = first.rootSwaps/reps;
  stat.firstBytesWritten = first.outputBytes/reps;
  stat.repeatBytesWritten = again.outputBytes/reps;
  stat.planVisits = first.planVisits/reps;
  stat.repeatPlanVisits = again.planVisits/reps;
  const results = new Array(reps);
  const views = owners.map(o => lookup.map(i=>savedCall(o,i)));
  for (const kind of ['first128','repeat128']) {
    measure(kind,(_,i)=>{
      let total=0;
      for(const read of views[i]) total += read()[0];
      results[i]=total;
    });
    assert.ok(results.every(x=>x===lookup.length*97));
  }
  // A sequential predicate that checks all of the callee bytes and positions.
  measure('scan',(o,i)=>{
    let total=0;
    visitCalls(o.state.part, o.pool.get(o.state.entry).bytes, (_,at,bytes)=>{
      if(bytes.length===1 && bytes[0]===97) total+=at+1;
    });
    results[i]=total;
  });
  const total = Array.from(expected.matchAll(/a\(\);/g),m=>m.index+1).reduce((a,b)=>a+b,0);
  assert.ok(results.every(x=>x===total));
  // This is logical release only. Heap reclamation is left to JS.
  measure('release', o=>o.release());
  assert.ok(owners.every(o=>!o.pool.live.size && o.state===null));
  if(round>=0) console.log('REL '+JSON.stringify(stat,(_,v)=>typeof v==='number'?Math.round(v*1e6)/1e6:v));
}

for (const n of [800,6400]) {
  const text = sourceFor(n);
  const source = new TextEncoder().encode(text);
  const expected = text.replace('fn f'+(n>>1)+'(', 'fn x(');
  const lookup = Array.from({length:128},(_,i)=>(i*1891+17)%n);
  const reps = n===800?96:24;
  for (let round=-4;round<16;round++) {
    const begin = clock();
    const base = index(n);
    const built = (clock()-begin)*1000;
    assert.equal(base.size,source.length);
    if (round>=0) console.log('BUILD',n,round,built.toFixed(5));
    for (const on of round%2===0?[false,true]:[true,false]) {
      global.gc?.();
      probe(n,round,on,base,source,expected,lookup,reps);
    }
  }
}
console.log('REL_OK');
