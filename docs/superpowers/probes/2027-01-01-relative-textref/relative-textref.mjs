// Standalone ES module. Run with node relative-textref.mjs.
// This models byte placement and ownership. It never imports a grammar or changes an engine.
'use strict';

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function sameBytes(a, b) {
  return a.length === b.length && a.every((v, i) => b[i] === v);
}

// Also runs in a bare V8 isolate without Node-specific APIs or TextEncoder.
function utf8(s) {
  const binary = encodeURIComponent(s).replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < out.length; ++i) out[i] = binary.charCodeAt(i);
  return out;
}

// Each occurrence gets a private frozen layout. No entry, absolute address, parent
// pointer or source bytes survive in it. Child starts are 0 and left.size.
// Only the method count is fixture-specific, for indexed navigation.
function leaf(kind, size) {
  return Object.freeze({ kind, size, count: 0 });
}

function branch(kind, left, right) {
  return Object.freeze({
    kind, left, right, size: left.size + right.size,
    count: kind === 'method' ? 1 : left.count + right.count
  });
}

function ownLayout(t) {
  return t.left ? branch(t.kind, ownLayout(t.left), ownLayout(t.right)) : leaf(t.kind, t.size);
}

// A clean region in the current root backing. Only transient writer plans use
// source offsets. They have no hold of their own and never chain to older plans.
function clean(layout, from = 0) {
  return { layout, from };
}

function written(kind, text) {
  const bytes = utf8(text);
  return { layout: leaf(kind, bytes.length), bytes };
}

function join(kind, l, r) {
  return { layout: branch(kind, l.layout, r.layout), l, r };
}

function children(part) {
  if (part.l) return [part.l, part.r];
  const { left, right } = part.layout;
  check(left && part.from !== undefined, 'cannot split a literal');
  return [clean(left, part.from), clean(right, part.from + left.size)];
}

function list(items, start = 0, end = items.length) {
  check(end > start, 'fixture requires a nonempty list');
  if (end - start === 1) return items[start];
  const mid = (start + end) >>> 1;
  return join('list', list(items, start, mid), list(items, mid, end));
}

// Change a previously resolved route. The side path within a method is
// LR for the name, RL for the gap before the call, RRR for its suffix.
function replace(part, index, path, value, stats) {
  stats.editVisits++;
  const t = part.layout;
  if (t.kind === 'method') {
    check(index === 0, 'bad method index');
    index = null;
  }
  if (index === null && !path.length) {
    check(!t.left, 'expected one terminal');
    return written(t.kind, value);
  }
  const [l, r] = children(part);
  const left = index === null ? path[0] === 'L' : index < l.layout.count;
  if (index === null) path = path.slice(1);
  else if (!left) index -= l.layout.count;
  return left
    ? join(t.kind, replace(l, index, path, value, stats), r)
    : join(t.kind, l, replace(r, index, path, value, stats));
}

// A permutation visits the list's structure once. It never enters a body.
function methods(part, out, stats) {
  stats.editVisits++;
  if (part.layout.kind === 'method') return out.push(part);
  check(part.layout.kind === 'list', 'expected a flat list');
  const [l, r] = children(part);
  methods(l, out, stats);
  methods(r, out, stats);
}

// Render the dirty paths and maximal clean regions. Adjacent copies with
// the same displacement become one write. Nothing here looks inside a clean region.
function render(part, source, stats) {
  const result = new Uint8Array(part.layout.size);
  let cursor = 0, from = 0, length = 0;
  function flush() {
    if (length === 0) return;
    check(from >= 0 && from + length <= source.length, 'copy past input');
    result.set(source.subarray(from, from + length), cursor);
    stats.copiedRuns++;
    cursor += length;
    length = 0;
  }
  function emit(p) {
    stats.planVisits++;
    if (p.l) {
      emit(p.l);
      emit(p.r);
    } else if (p.bytes) {
      flush();
      result.set(p.bytes, cursor);
      cursor += p.bytes.length;
      stats.literals++;
    } else {
      if (from + length !== p.from) flush();
      if (!length) from = p.from;
      length += p.layout.size;
    }
  }
  emit(part);
  flush();
  check(cursor === result.length, 'incomplete output');
  stats.outputBytes += cursor;
  return result;
}

function counters() {
  return { editVisits: 0, planVisits: 0, copiedRuns: 0, literals: 0, outputBytes: 0, rootSwaps: 0 };
}

class Pool {
  live = new Map();
  next = 0;
  peak = 0;
  add(bytes) {
    const id = ++this.next;
    this.live.set(id, { bytes, holds: 1 });
    this.peak = Math.max(this.peak, this.live.size);
    return id;
  }
  get(id) {
    const entry = this.live.get(id);
    check(entry, 'dead backing');
    return entry;
  }
  hold(id) {
    this.get(id).holds++;
    return id;
  }
  drop(id) {
    if (--this.get(id).holds === 0) this.live.delete(id);
  }
}

// Only an owner holds an entry. Before publication, its plan may also own new
// literal bytes. A prepared output owns one separate hold until committed or canceled.
class Owner {
  // A view survives publication but expires on a structural commit or release.
  token = {};
  constructor(pool, entry, layout) {
    this.pool = pool;
    this.state = { entry, part: clean(layout), dirty: false };
  }
  copy() {
    const { entry, part, dirty } = this.state;
    check(!dirty, 'copy fixture requires published input');
    const layout = ownLayout(part.layout);
    return new Owner(this.pool, this.pool.hold(entry), layout);
  }
  edit(build) {
    const before = this.state;
    const part = build(before.part);
    check(this.state === before, 'stale edit');
    this.state = { entry: before.entry, part, dirty: true };
    this.token = {};
  }
  prepare(stats) {
    const before = this.state;
    check(before.dirty, 'a clean print reuses the entry');
    const bytes = render(before.part, this.pool.get(before.entry).bytes, stats);
    const after = { part: clean(before.part.layout), dirty: false, entry: this.pool.add(bytes) };
    let open = true;
    return (accept) => {
      check(open, 'attempt already finished');
      open = false;
      if (!accept || this.state !== before) {
        this.pool.drop(after.entry);
        return false;
      }
      this.state = after;
      stats.rootSwaps++;
      this.pool.drop(before.entry);
      return true;
    };
  }
  print(stats) {
    if (this.state.dirty) check(this.prepare(stats)(true), 'stale print');
    return this.pool.get(this.state.entry).bytes;
  }
  release() {
    this.pool.drop(this.state.entry);
    this.state = null;
  }
}

// The same occurrence has a logical start in the current document and, before
// publication, a potentially different read position in the old entry.
function visitCalls(part, source, visit, at = 0) {
  const t = part.layout;
  if (t.left) {
    const [l, r] = children(part);
    visitCalls(l, source, visit, at);
    visitCalls(r, source, visit, at + t.left.size);
  } else if (t.kind === 'callee') {
    visit(t, at, part.bytes ?? source.subarray(part.from, part.from + t.size));
  }
}

// Simulate a caller entering at a specific index with a route, independently
// of the sequential visit. Never cache a physical address across publication.
function callAt(owner, index) {
  const { entry, part } = owner.state;
  let p = part, at = 0, edges = 0;
  check(index >= 0 && index < p.layout.count, 'bad index');
  function step(left) {
    const [l, r] = children(p);
    if (!left) at += l.layout.size;
    p = left ? l : r;
    edges++;
  }
  while (p.layout.kind !== 'method') {
    const n = p.layout.left.count;
    const left = index < n;
    if (!left) index -= n;
    step(left);
  }
  step(false);
  step(false);
  step(true);
  check(p.layout.kind === 'callee', 'bad route');
  return { ref: p.layout, at, edges, bytes: p.bytes ?? owner.pool.get(entry).bytes.subarray(p.from, p.from + p.layout.size) };
}

// A saved route captures neither the old pool entry nor a physical offset.
// The cached spelling is a detached copy. New views start cold.
function savedCall(owner, index) {
  const token = owner.token;
  let cached;
  return () => {
    if (!owner.state || owner.token !== token) throw new Error('expired route');
    return cached ??= callAt(owner, index).bytes.slice();
  };
}

// Reference output comes from strings in an independent flat buffer.
function row(i, grouped = false) {
  return {
    lead: grouped ? '    fn ' : 'fn ', name: 'f' + i, gap: '() { ',
    call: i % 3 ? 'k' : 'other', suffix: '(); }\n'
  };
}

function spelling(x) {
  return x.lead + x.name + x.gap + x.call + x.suffix;
}

function method(x) {
  const ref = (kind, s) => leaf(kind, utf8(s).length);
  const header = branch('header', ref('prefix', x.lead), ref('name', x.name));
  const tail = branch('tail', ref('callee', x.call), ref('suffix', x.suffix));
  return branch('method', header, branch('body', ref('gap', x.gap), tail));
}

function expected(groups) {
  return utf8(groups.map((g, i) => {
    const contents = g.map(spelling).join('');
    return groups.length === 1 ? contents : 'impl T' + i + ' {\n' + contents + '}\n';
  }).join(''));
}

function fixture(n, blocks = 1) {
  const pool = new Pool();
  const groups = Array.from({ length: blocks }, (_, id) =>
    Array.from({ length: n / blocks }, (_, i) => row(id * n / blocks + i, blocks > 1)));
  const calls = [];
  const parts = groups.map((g, id) => {
    const body = list(g.map(x => {
      const layout = method(x);
      calls.push(layout.right.right.left);
      return clean(layout);
    }));
    if (blocks === 1) return body;
    return join('impl', written('open', 'impl T' + id + ' {\n'), join('members', body, written('close', '}\n')));
  });
  const layout = list(parts).layout;
  const bytes = expected(groups);
  check(layout.size === bytes.length, 'initial extent');
  const owner = new Owner(pool, pool.add(bytes), layout);
  return { owner, pool, groups, calls, checks: 0 };
}

// Verify every callee, its exact logical byte position, original occurrence
// identity and the complete ordered result of the text predicate, even mid-edit.
function verify(f, published) {
  const { owner, pool, calls, groups } = f;
  const { part, entry, dirty } = owner.state;
  check(dirty !== published, 'unexpected state');
  const source = pool.get(entry).bytes;
  const wanted = [], hits = [], offsets = [];
  let offset = 0, index = 0;
  for (const [id, g] of groups.entries()) {
    if (groups.length > 1) offset += utf8('impl T' + id + ' {\n').length;
    for (const x of g) {
      const at = offset + utf8(x.lead + x.name + x.gap).length;
      offsets.push(at);
      if (x.call === 'k') wanted.push(at);
      offset += utf8(spelling(x)).length;
    }
    if (groups.length > 1) offset += 2;
  }
  const rows = groups.flat(), key = utf8('k');
  visitCalls(part, source, (ref, at, bytes) => {
    check(ref === calls[index], 'wrong occurrence at ' + index);
    check(at === offsets[index] && sameBytes(bytes, utf8(rows[index].call)), 'bad call at ' + index);
    if (sameBytes(bytes, key)) hits.push(at);
    index++;
  });
  check(index === calls.length && part.layout.size === offset, 'extent or count changed');
  check(hits.length === wanted.length && hits.every((at, i) => at === wanted[i]), 'text predicate');
  for (const i of [0, 1, calls.length >>> 1, calls.length - 1]) {
    const hit = callAt(owner, i);
    check(hit.at === offsets[i] && hit.ref === calls[i] && sameBytes(hit.bytes, utf8(rows[i].call)), 'route mismatch');
  }
  if (published) check(sameBytes(source, expected(groups)), 'wrong printed bytes');
  f.checks += index;
}

function rename(f, i, name, stats) {
  const n = f.groups[0].length;
  f.owner.edit(p => replace(p, i, 'LR', name, stats));
  f.groups[Math.floor(i / n)][i % n].name = name;
}

function publishChecked(f, stats) {
  const layout = f.owner.state.part.layout;
  verify(f, false);
  const result = f.owner.print(stats);
  check(f.owner.state.part.layout === layout, 'publication replaced relative spans');
  verify(f, true);
  const again = counters();
  check(f.owner.print(again) === result && Object.values(again).every(n => !n), 'repeat print did work');
  check(f.pool.live.size === 1 && f.pool.get(f.owner.state.entry).holds === 1, 'old entry retained');
}

function finish(f) {
  f.owner.release();
  check(!f.pool.live.size, 'entry leak');
  return { calleeChecks: f.checks, peakEntries: f.pool.peak };
}

// Diagnostic only, outside the measured plans. An eager absolute representation
// must change at least these callee starts, even when the call text is identical.
function starts(f) {
  const result = new Map();
  const { part, entry } = f.owner.state;
  visitCalls(part, f.pool.get(entry).bytes, (ref, at) => result.set(ref, at));
  return result;
}

function shifted(before, after) {
  let moved = 0;
  for (const [ref, at] of after) {
    check(before.has(ref), 'replaced a surviving reference');
    if (before.get(ref) !== at) moved++;
  }
  return moved;
}

function flat(n) {
  const f = fixture(n);
  const one = counters(), reversal = counters();
  const initial = starts(f);
  const i = n >>> 1;
  const before = callAt(f.owner, n - 1);
  rename(f, i, 'longer_δ', one);
  publishChecked(f, one);
  const after = callAt(f.owner, n - 1);
  const renamed = starts(f);
  one.changedAbsoluteStarts = shifted(initial, renamed);
  check(one.changedAbsoluteStarts === n - i, 'unexpected shift');
  check(before.ref === after.ref && before.at !== after.at, 'unchanged occurrence did not shift');
  check(one.copiedRuns === 2 && one.literals === 1 && one.rootSwaps === 1, 'rename copy count');
  check(one.planVisits <= 2 * Math.ceil(Math.log2(n)) + 5, 'wide rename walk');
  f.owner.edit(p => {
    const all = [];
    methods(p, all, reversal);
    return list(all.reverse());
  });
  f.groups[0].reverse();
  f.calls.reverse();
  publishChecked(f, reversal);
  reversal.changedAbsoluteStarts = shifted(renamed, starts(f));
  check(reversal.copiedRuns === n && !reversal.literals, 'permutation');
  return { n, one, reversal, lastCallRouteEdges: after.edges, ...finish(f) };
}

function alternating(n, rounds) {
  const f = fixture(n, 2);
  let maxEditVisits = 0, maxPlanVisits = 0;
  for (let i = 0; i < rounds; i++) {
    const stats = counters();
    rename(f, (i % 2) * (n / 2) + (i * 3) % (n / 2), 'v' + i, stats);
    publishChecked(f, stats);
    check(stats.copiedRuns === 2 && stats.literals === 1, 'sibling block expanded');
    maxEditVisits = Math.max(maxEditVisits, stats.editVisits);
    maxPlanVisits = Math.max(maxPlanVisits, stats.planVisits);
  }
  check(f.pool.peak === 2, 'generations accumulated');
  return { n, rounds, maxEditVisits, maxPlanVisits, ...finish(f) };
}

function expectExpired(read) {
  let message;
  try { read(); } catch (error) { message = error.message; }
  check(message === 'expired route', 'old route accepted');
}

function cases() {
  check(sameBytes(utf8('Aδ🙂'), Uint8Array.of(65, 206, 180, 240, 159, 153, 130)), 'UTF-8');
  const f = fixture(12), { owner, pool, groups, calls } = f;
  const stats = counters();
  const before = owner.state, old = before.entry;
  const original = savedCall(owner, 1);
  const copy = owner.copy();
  check(copy.state.entry === old && copy.state.part.layout !== before.part.layout, 'copy ownership');
  check(callAt(copy, 1).ref !== calls[1], 'shared placement');
  const fail = new Error('simulated abort');
  try {
    owner.edit(p => {
      replace(p, 2, 'LR', 'discarded', stats);
      throw fail;
    });
  } catch (error) {
    if (error !== fail) throw error;
  }
  check(owner.state === before && sameBytes(original(), utf8('k')), 'aborted edit leaked');
  rename(f, 2, 'δοκιμή', stats);
  expectExpired(original);
  const dirty = owner.state;
  const cancel = owner.prepare(stats);
  check(!cancel(false) && owner.state === dirty && pool.live.size === 1, 'failed write published');
  verify(f, false);
  const stale = owner.prepare(stats);
  rename(f, 5, 'second', stats);
  check(!stale(true) && pool.live.size === 1, 'stale attempt installed');
  verify(f, false);
  const warm = savedCall(owner, 4), cold = savedCall(owner, 4);
  const spellingBefore = warm();
  owner.print(stats);
  verify(f, true);
  check(pool.get(old).holds === 1 && sameBytes(copy.print(stats), expected([Array.from({ length: 12 }, (_, i) => row(i))])), 'independent copy changed');
  copy.release();
  check(!pool.live.has(old), 'last old hold not released');
  check(warm() === spellingBefore && sameBytes(cold(), spellingBefore), 'saved route lost across print');

  // A length-preserving overall render can still move an internal boundary.
  // Place the callee one byte later, removing one byte after it. A blind swap
  // would read the wrong bytes despite a matching root size.
  const x = groups[0][1], saved = callAt(owner, 1);
  x.gap = '() {  ';
  x.suffix = '();}\n';
  const changed = expected(groups);
  check(changed.length === owner.state.part.layout.size, 'control changed length');
  check(!sameBytes(changed.subarray(saved.at, saved.at + saved.ref.size), saved.bytes), 'blind swap should fail');
  owner.edit(p => replace(replace(p, 1, 'RL', x.gap, stats), 1, 'RRR', x.suffix, stats));
  publishChecked(f, stats);
  check(callAt(owner, 1).at === saved.at + 1, 'new layout not applied');
  expectExpired(warm);

  // A multi-byte comment and CRLF change the layout before a permutation.
  x.gap = '() { /* λ🙂 */\r\n    ';
  x.suffix = '();\r\n}\r\n';
  owner.edit(p => replace(replace(p, 1, 'RL', x.gap, stats), 1, 'RRR', x.suffix, stats));
  // Duplicate an unchanged occurrence. The bytes are shared until the print,
  // but the placements and the new callee references are independent.
  owner.edit(p => {
    const a = [];
    methods(p, a, stats);
    const original = a[4];
    a.splice(6, 1, clean(ownLayout(original.layout), original.from));
    calls[6] = a[6].layout.right.right.left;
    return list(a.reverse());
  });
  groups[0][6] = { ...groups[0][4] };
  groups[0].reverse();
  calls.reverse();
  check(calls[5] !== calls[7], 'duplicate identity');
  publishChecked(f, stats);
  rename(f, 5, 'only_one', stats);
  publishChecked(f, stats);
  check(groups[0][7].name === 'f4', 'duplicate changed');
  const outcome = finish(f);

  const late = fixture(3);
  rename(late, 0, 'released', stats);
  const savedLate = savedCall(late.owner, 1);
  const pending = late.owner.prepare(stats);
  late.owner.release();
  expectExpired(savedLate);
  check(!pending(true) && late.pool.live.size === 0, 'publication after release');
  return { ...outcome, equalLengthBlindSwapRejectedByOracle: true, rollbackAndRelease: true };
}

function stress(rounds) {
  const f = fixture(32, 2), stats = counters();
  let seed = 101;
  const next = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0);
  for (let i = 0; i < rounds; ++i) {
    const edits = 1 + (next() >>> 30);
    for (let j = 0; j < edits; ++j) rename(f, next() >>> 27, 'x_' + i + '_λ' + j, stats);
    publishChecked(f, stats);
  }
  check(stats.rootSwaps === rounds && f.pool.peak === 2, 'unbounded live entries');
  return { rounds, ...finish(f) };
}

// Also used by the separate on/off timing driver.
export { branch, clean, counters, leaf, list, Owner, Pool, render, replace, savedCall, visitCalls };

if (import.meta.main ?? true) {
  const results = {
    flat: [800, 6400].map(flat),
    alternating: alternating(6400, 10),
    cases: cases(),
    stress: stress(1000)
  };
  console.log(JSON.stringify(results, null, 2));
}
