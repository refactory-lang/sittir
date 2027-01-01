// Byte-level design oracle, deliberately independent of the Semmetree runtime.
// A string target models final bytes after the writer has checked both joins.
import assert from "node:assert/strict";
const buf = (s) => Buffer.from(s, "utf8");
const size = (s) => Buffer.byteLength(s, "utf8");
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const decode = (b) => utf8.decode(b);
const row = (lo, hi, text) => Object.freeze({ lo, hi, text });
const base = (s) => Object.freeze({ source: buf(s), rows: Object.freeze([]) });
function cut(b, i) {
  return i >= 0 && i <= b.length && (b[i] & 192) !== 128 && !(i && b[i - 1] === 13 && b[i] === 10);
}
// Each new target spans an original interval. The caller has resolved ownership.
// A later replacement can absorb a whole prior region, never part of one.
function change(plan, edit) {
  const { source, rows } = plan;
  const { lo, hi } = edit;
  if (lo >= hi || !cut(source, lo) || !cut(source, hi)) return null;
  const keep = [];
  for (const r of rows) {
    if (r.hi <= lo || hi <= r.lo) keep.push(r);
    else if (lo > r.lo || hi < r.hi) return null;
  }
  keep.push(edit);
  keep.sort((a, b) => a.lo - b.lo);
  return Object.freeze({ source, rows: Object.freeze(keep) });
}
function project(plan, lo = 0, hi = plan.source.length, source = plan.source) {
  if (source !== plan.source || lo > hi || !cut(source, lo) || !cut(source, hi)) return null;
  const { rows } = plan;
  let left = 0,
    right = rows.length;
  while (left < right) {
    const mid = (left + right) >>> 1;
    if (rows[mid].hi <= lo) left = mid + 1;
    else right = mid;
  }
  let p = lo;
  const parts = [];
  for (let i = left; i < rows.length && rows[i].lo < hi; ++i) {
    const r = rows[i];
    if (r.lo < lo || r.hi > hi) return null;
    parts.push(source.subarray(p, r.lo), buf(r.text));
    p = r.hi;
  }
  return decode(Buffer.concat([...parts, source.subarray(p, hi)]));
}
// A single table serves compatible nested slices. A sibling has its own table.
const a = base("[f(x), f(x)]");
const b = change(a, row(9, 10, "long"));
const c = change(a, row(9, 10, "z"));
assert.equal(project(b), "[f(x), f(long)]");
assert.equal(project(b, 7, 11), "f(long)");
assert.equal(project(b, 1, 5), "f(x)");
assert.equal(project(c), "[f(x), f(z)]");
assert.equal(project(a), "[f(x), f(x)]");
assert.equal(project(b, 0, 4, buf("f(x)")), null);
assert.equal(project(change(base("f(x)"), row(2, 3, "long"))), "f(long)");
// Applying child coordinates as if they were parent coordinates is incorrect.
assert.equal(project(change(a, row(2, 3, "long"))), "[flongx), f(x)]");
// At a seam, equal empty intervals encode neither side nor syntax order.
const pair = base("xy");
assert.equal(change(pair, row(1, 1, "!")), null);
const trailing = change(pair, row(0, 1, "x!"));
const leading = change(pair, row(1, 2, "!y"));
assert.equal(project(trailing), project(leading));
assert.deepEqual([project(trailing, 0, 1), project(leading, 0, 1)], ["x!", "x"]);
// Re-edit an inserted subtree by replacing the outer target, in input coordinates.
const r1 = change(a, row(3, 4, "g(t)"));
const r2 = change(change(r1, row(9, 10, "東")), row(3, 4, "g(u)"));
assert.equal(project(r1), "[f(g(t)), f(x)]");
assert.equal(project(r2), "[f(g(u)), f(東)]");
const r3 = change(r2, row(1, 5, "z"));
assert.equal(project(r3), "[z, f(東)]");
assert.equal(project(r3, 2, 5), null);
assert.equal(project(r3, 0, 4), null);
assert.equal(change(r3, row(3, 6, "w")), null);
assert.equal(change(base("東京"), row(1, 3, "e")), null);
assert.equal(change(base("x\r\ny"), row(1, 2, "")), null);
// Every possible nonempty edit subsequence up to length 3 across three leaves,
// with different widths, a leading comment and an empty target. Compare slices
// against independent construction from the current spellings, never old offsets.
// For a skipped ancestor enclosing whole rows, both endpoints need a
// translation. If a splice crosses a boundary we cannot translate that slice.
function translated(plan, lo, hi) {
  let before = 0,
    inside = 0;
  for (const r of plan.rows) {
    const delta = size(r.text) - (r.hi - r.lo);
    if (r.hi <= lo) before += delta;
    else if (r.lo >= hi) break;
    else if (r.lo < lo || r.hi > hi) return null;
    else inside += delta;
  }
  return [lo + before, hi + before + inside];
}
assert.equal(translated(r3, 2, 5), null);
const values = ["東", "x", "café"];
const replacements = ["y", "γγ", "/* note */ 東京", ""];
const line = (x) => "  f(" + x + "),\r\n";
const whole = (xs) => "[\r\n" + xs.map(line).join("") + "]";
const input = base(whole(values));
const start = values.map((_, i) => 3 + size(values.slice(0, i).map(line).join("")));
let versions = 0,
  checks = 0,
  rebased = 0;
function check(plan, xs, depth) {
  const output = buf(project(plan));
  assert.equal(decode(output), whole(xs));
  ++checks;
  for (let i = 0; i < 3; i++) {
    const len = size(line(values[i]));
    assert.equal(project(plan, start[i], start[i] + len), line(xs[i]));
    const [from, to] = translated(plan, start[i], start[i] + len);
    assert.equal(decode(output.subarray(from, to)), line(xs[i]));
    ++rebased;
    ++checks;
  }
  if (depth === 3) return;
  for (let i = 0; i < 3; ++i)
    for (const text of replacements) {
      const oldStart = start[i] + 4;
      const next = change(plan, row(oldStart, oldStart + size(values[i]), text));
      ++versions;
      check(next, xs.with(i, text), depth + 1);
      assert.equal(project(plan), whole(xs));
      ++checks;
    }
}
check(input, values, 0);
// Publication model. A delayed job observing only a span would accept a stale
// version. Model the whole immutable state as one token, including the table.
const owner = { state: b },
  heldChild = { state: b };
const expected = owner.state;
function publish(slot, seen, next, success) {
  if (!success || slot.state !== seen) return false;
  slot.state = next;
  return true;
}
assert.equal(publish(owner, expected, base("discarded"), false), false);
assert.equal(owner.state, b);
assert.equal(publish(owner, expected, base(project(b)), true), true);
assert.equal(project(heldChild.state, 7, 11), "f(long)");
assert.equal(publish(owner, expected, base("late"), true), false);
const sameBytes = { state: c };
assert.equal(sameBytes.state.source, expected.source);
assert.equal(publish(sameBytes, expected, base("wrong table"), true), false);
assert.equal(project(owner.state), "[f(x), f(long)]");
assert.equal(project(sameBytes.state), "[f(x), f(z)]");
console.log(
  JSON.stringify({
    versions,
    differentialChecks: checks,
    translatedSlices: rebased,
    witnesses: "passed",
  }),
);
export { base, row, change, project };
