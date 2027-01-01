// Focused Node 26 probe on the built January release. The hook is process-local.
// Ordinary off and on keep their existing code. Relative on uses the output
// hold from arenaPublish for a separate relative snapshot of this flat file.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { branch, clean, counters, leaf, list, replace } from './relative-textref.mjs';

const clock = () => performance.now();
const moduleURL = name => pathToFileURL(resolve('packages', name)).href;
const target = moduleURL('common/dist/built-arena.js');
let state;
let applied = 0;
// Count scheduling by phase without suppressing any arena or runtime work.
// The observer's own tick() calls are outside the synchronous phases.
let phase;
const savedImmediate=globalThis.setImmediate, savedMicrotask=globalThis.queueMicrotask;
function observe(kind) {
  const row=state?.row;
  if (!row || !phase) return;
  const name=phase+kind;
  row[name]=(row[name]??0)+1;
}
globalThis.setImmediate=function(fn,...args) {
  observe('Immediate');
  return savedImmediate(fn,...args);
};
globalThis.queueMicrotask=function(fn) {
  observe('Microtask');
  return savedMicrotask(fn);
};
const timing = { get current() { return state; }, set phase(v) { phase = v; }, clock };
globalThis.__relative1948 = timing;

// Only touch the string publication boundary in the loaded module. The
// normal guard, replacement table, Rust writer, pool and return path still run.
const hook = registerHooks({
  load(url, context, next) {
    if (url !== target) return next(url, context);
    const result = next(url, context);
    let code = readFileSync(new URL(url),'utf8');
    function once(re, value) {
      assert.equal([...code.matchAll(re)].length,1,String(re));
      code = code.replace(re,value);
    }
    once(/export class Arena\s*\{/g, `$&
      probeRead1948(at, start, end) { return this.#entryText(at, start, end); }
      probeDrop1948(at) { this.#dropText(at); }
    `);
    once(/const \[text, words, slots\] = this\.#publish\(at, leading, trailing\);/g, `
      const probe = globalThis.__relative1948;
      const p = probe.current;
      if (p?.relative && p.owner.clean) {
        if (p.at !== at || p.arena !== this || p.node !== node) throw Error('unexpected repeat root');
        return this.#entryText(p.owner.entry);
      }
      const stamp = p?.owner;
      const t0 = probe.clock();
      $&
      const t1 = probe.clock();
      if (p) p.row.writer = t1 - t0;
    `);
    once(/this\.#publishOutput\(at, words, slots, this\.#isFile\(at\) \? undefined : text\);/g, `
      if (p?.relative) {
        probe.phase='handoff';
        const t2 = probe.clock();
        if (!p.commit(this, node, at, stamp, words)) {
          if (words[0] !== undefined) this.#dropText(words[0]);
          throw Error('cancelled relative publication');
        }
        // No pending subtree, so no publication-specific cleanup turn.
        this.#publications++;
        p.row.commit = probe.clock() - t2;
        probe.phase='first';
      } else {
        const t2 = probe.clock();
        $&
        if (p) p.row.commit = probe.clock() - t2;
      }
    `);
    ++applied;
    return {...result, source:code};
  }
});
const {default: rust} = await import(moduleURL('rust/dist/index.js'));
const {publication, recordWordsOf} = await import(target);
const {arenaRefOf} = await import(moduleURL('common/dist/built-ref.js'));
const {wordOf, sideUnderRows, decodeSideSpan} = await import(moduleURL('common/dist/record-cell.js'));
const {getActiveBackend} = await import(moduleURL('rust/dist/backend.js'));
hook.deregister();
assert.equal(applied,1);
assert.equal(publication.on,false);
const backend = getActiveBackend();
assert.equal(backend.name,'native',backend.reason);
const {native} = backend;
for (const method of ['arenaPublish','arenaMoveToOutput','arenaFinishMoves','arenaDrain']) {
  const fn = native[method];
  assert.equal(typeof fn,'function');
  native[method] = function(...args) {
    const p = phase==='edit' ? undefined : state;
    const start = clock();
    const ret = fn(...args);
    if (p) {
      const r = p.row;
      r[method] = (r[method] ?? 0) + clock()-start;
      r[method+'Calls'] = (r[method+'Calls'] ?? 0)+1;
      if (method==='arenaMoveToOutput') r.suppliedRoots = args[4].length;
      if (method==='arenaDrain') r.more = +ret.more;
    }
    return ret;
  };
}
function entryOf(arena,at) {
  const r = recordWordsOf(arena);
  const side = sideUnderRows(r,r.words(at,2)[wordOf(at,r.format)+1]);
  return decodeSideSpan(r.words(side,1),wordOf(side,r.format),r.format).entry;
}
function print(engine,root) {
  const result=engine.render(root);
  try { return result.toString(); } finally { result[Symbol.dispose]?.(); }
}
const tick=()=>new Promise(done=>setImmediate(done));
async function drain(row) {
  let count=0,quiet=0;
  for(let i=0;i<256;i++) {
    await tick();
    const total=row.arenaDrainCalls??0;
    quiet = total === count ? quiet+1 : 0;
    count = total;
    if (quiet>=2) {
      assert.equal(row.more??0,0);
      return;
    }
  }
  throw Error('cleanup exceeded 256 turns');
}

// Known January ASCII grammar fixture. A name edit changes the spine to the
// root. The callee and body retain their local offsets and object identity.
const gap = '(a: A) -> R {\n    ';
const tail = '();\n    b + 1;\n}\n';
const item = name => 'fn '+name+gap+'a'+tail;
const sourceFor = n => Array.from({length:n},(_,i)=>item('f'+i)).join('\n');
function build(n) {
  const refs=[];
  const parts=Array.from({length:n},(_,i)=>{
    const header=branch('header',leaf('prefix',3),leaf('name',('f'+i).length));
    const call=leaf('callee',1);
    refs.push(call);
    const suffix=branch('tail',call,leaf('suffix',tail.length + +(i+1<n)));
    return clean(branch('method',header,branch('body',leaf('gap',gap.length),suffix)));
  });
  return {layout:list(parts).layout,refs};
}

// A second relative implementation for the flat, one-edit fixture. A run
// stores local ends once. A change splits it into prefix, one replacement
// and suffix. Suffix positions are based on the run's new start. A callee
// occurrence owns an immutable span relative to its body, never a pool entry.
function packedIndex(n) {
  const ends=new Uint32Array(n+1);
  const refs=new Array(n);
  for(let i=0;i<n;i++) {
    refs[i]=Object.freeze({offset:gap.length,size:1});
    ends[i+1]=ends[i]+3+('f'+i).length+gap.length+1+tail.length+ +(i+1<n);
  }
  const run={first:0,end:n,ends,refs};
  return {layout:{size:ends[n],runs:[run]},refs};
}
function splitRun(layout, at, newName) {
  const run=layout.runs[0];
  const {ends,refs}=run;
  const changed=ends[at+1]-ends[at]+newName.length-('f'+at).length;
  return {
    size:layout.size+changed-(ends[at+1]-ends[at]),
    runs:[
      {...run,end:at},
      {first:at,end:at+1,ends:new Uint32Array([0,changed]),refs,shift:at},
      {...run,first:at+1}
    ]
  };
}
function visitPacked(layout, visit, n) {
  let base=0;
  for(const {first,end,ends,refs,shift=0} of layout.runs) {
    const from=ends[first-shift];
    for(let i=first;i<end;i++) {
      const start=base+ends[i-shift]-from;
      const finish=base+ends[i+1-shift]-from;
      const body=finish-tail.length-1-gap.length- +(i+1<n);
      visit(start,body,refs[i],body+refs[i].offset);
    }
    base+=ends[end-shift]-from;
  }
}

class Snapshot {
  constructor(arena, entry, layout) {
    arena.holdText(entry);
    this.arena=arena;
    this.owner={entry,layout,clean:false};
  }
  // The whole old object serves as an occurrence/version token. One call
  // consumes the new hold if accepted. The caller drops an unaccepted hold.
  commit(arena,node,at,before,words) {
    if (this.cancel || this.owner!==before || this.arena!==arena ||
        this.at!==at || this.node!==node || before.clean || !words[0] ||
        words[2]!==before.layout.size) return false;
    this.owner={entry:words[0],layout:before.layout,clean:true};
    arena.probeDrop1948(before.entry);
    return true;
  }
  read() { return this.arena.probeRead1948(this.owner.entry); }
  release() {
    this.arena.probeDrop1948(this.owner.entry);
    this.owner=null;
  }
}
function verify(snapshot,refs,expected,n) {
  const {layout,entry}=snapshot.owner;
  const text=snapshot.read();
  assert.equal(text,expected);
  let index=0, pos=0;
  function visit(at,body,call,start) {
    const i=index++;
    const name=i===(n>>1)?'x':'f'+i;
    assert.equal(at,pos);
    assert.equal(call,refs[i]);
    assert.equal(text.slice(at+3,body),name);
    assert.equal(start,pos+3+name.length+gap.length);
    assert.equal(text.slice(start,start+call.size),'a');
    if(i===0 || i===(n>>1) || i===n-1)
      assert.equal(snapshot.arena.probeRead1948(entry,start,start+1),'a');
    pos+=item(name).length+ +(i+1<n);
  }
  function walk(t,at) {
    if(t.kind==='method') {
      const body=at+t.left.size;
      visit(at,body,t.right.right.left,body+t.right.left.size);
    } else {
      walk(t.left,at);
      walk(t.right,at+t.left.size);
    }
  }
  if(layout.runs) visitPacked(layout,visit,n);
  else walk(layout,0);
  assert.equal(index,n);
  assert.equal(pos,expected.length);
}
async function trial(n,mode,round,cancel=false) {
  const packed=mode==='packed';
  const relative=mode==='relative' || packed;
  const row={n,round,mode};
  const source=sourceFor(n);
  const expected=source.replace('fn f'+(n>>1)+'(', 'fn x(');
  const engine=await rust.createEngine({nodeStorage:'arena'});
  assert.equal(engine.diagnostics.buildProfile,'release');
  const root=engine.parse(source);
  const first=arenaRefOf(root);
  const {arena}=first;
  const old=entryOf(arena, first.at);
  const before=arena.publications;
  const held=root.statements()[n>>1];
  let refs, p={};
  try {
    if(relative) {
      const t=clock();
      const init=packed ? packedIndex(n) : build(n);
      refs=init.refs;
      p=new Snapshot(arena,old,init.layout);
      row.build=clock()-t;
      assert.equal(p.owner.layout.size,source.length);
    }
    p.row=row;
    state=p;
    phase='edit';
    const begin=clock();
    held.$update(d=>void(d.name='x'));
    if(relative) {
      const edit=counters();
      const layout=packed ? splitRun(p.owner.layout,n>>1,'x') : replace(clean(p.owner.layout),n>>1,'LR','x',edit).layout;
      p.owner={entry:old,layout,clean:false};
      if (packed) row.runs=layout.runs.length;
      else row.editVisits=edit.editVisits;
    }
    row.edit=clock()-begin;
    Object.assign(p,{node:root,at:arenaRefOf(root).at,arena,relative,row,cancel});
    const stamp=p.owner;
    state=p;
    if(cancel) {
      assert.throws(()=>print(engine,root),/cancelled relative publication/);
      assert.equal(p.owner,stamp);
      assert.equal(p.read(),source);
      assert.equal(arena.publications,before);
      p.cancel=false;
      p.row={};
      assert.equal(print(engine,root),expected);
      assert.equal(p.read(),expected);
      assert.equal(arena.publications,before+1);
      p.release();
      engine.release(root);
      assert.equal(engine.diagnostics.arenaMemory().live,0);
      return;
    }
    phase='first';
    const t=clock();
    const output=print(engine,root);
    row.first=clock()-t;
    assert.equal(output,expected);
    assert.equal(arena.publications-before,Number(publication.on));
    if(relative) {
      assert.equal(p.owner.clean,true);
      assert.equal(p.owner.layout,stamp.layout);
      assert.notEqual(p.owner.entry,old);
      assert.equal(row.arenaMoveToOutputCalls??0,0);
    }
    phase='repeat';
    const r=clock();
    const repeat=print(engine,root);
    row.repeat=clock()-r;
    assert.equal(repeat,expected);
    assert.equal(row.arenaPublishCalls??0,+publication.on);
    assert.equal(row.arenaMoveToOutputCalls??0,+(mode==='current'));
    phase=undefined;
    await drain(row);
    row.idle=row.arenaDrain??0;
    row.turns=row.arenaDrainCalls??0;
    assert.equal(row.arenaFinishMovesCalls??0,0);
    if (relative) {
      row.handoffImmediate ??= 0;
      row.handoffMicrotask ??= 0;
      assert.equal(row.handoffImmediate,0);
    }
    state=undefined;
    const start=clock();
    engine.release(root);
    engine.diagnostics.arenaMemory();
    row.astDrop=clock()-start;
    if(relative) {
      verify(p,refs,expected,n);
      const end=clock();
      p.release();
      engine.diagnostics.arenaMemory();
      row.lastDrop=clock()-end;
    }
    assert.equal(engine.diagnostics.arenaMemory().live,0);
    if(round>=0) console.log('ROOT '+JSON.stringify(row));
  } finally {
    phase=undefined;
    state=undefined;
    engine[Symbol.dispose]();
  }
}

const lanes=['off','current','relative','packed'];
// Balance lane positions and immediate predecessors in each four-round block.
const orders=[[0,1,3,2],[1,2,0,3],[2,3,1,0],[3,0,2,1]];
try {
  publication.on=true;
  await trial(800,'relative',-1,true);
  await trial(800,'packed',-1,true);
  console.log('ROLLBACK OK');
  for(let round=-4;round<16;round++) {
    for (const n of [800,6400]) {
      for (const i of orders[(round+4)%4]) {
        publication.on=lanes[i]!=='off';
        global.gc?.();
        await tick();
        await trial(n,lanes[i],round);
      }
    }
  }
  console.log('ROOT_OK');
} finally {
  publication.on=false;
  globalThis.setImmediate=savedImmediate;
  globalThis.queueMicrotask=savedMicrotask;
  delete globalThis.__relative1948;
}
