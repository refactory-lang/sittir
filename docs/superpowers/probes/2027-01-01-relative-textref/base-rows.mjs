// Run inside the repo with Node 22.18+ (TypeScript type stripping).
// Exercise the unmodified BaseRows and standingRuns, with synthetic occurrences
// at the point where #noteCells has already obtained the itemRuns result.
import assert from 'node:assert/strict';
import { BaseRows, REPLACED_PARTS } from '../../../../packages/common/src/base-slice.ts';
import { standingRuns } from '../../../../packages/common/src/list-runs.ts';

const word = 2;
const width = s => Buffer.byteLength(s, 'utf8');

function input(n) {
  let cursor = 0;
  const occurrences = Array.from({ length: n }, (_, i) => {
    // Repeated spellings deliberately make text equality ambiguous.
    const prefix = 'fn ' + ['first', 'δ', 'last', 'δ'][i % 4] + '() { ';
    const text = prefix + 'k(); }\n';
    const start = cursor;
    cursor += width(text);
    const ref = Object.freeze({ offset: width(prefix), length: 1 });
    return { text, ref, span: { start, end: cursor } };
  });
  return { occurrences, slice: { start: 0, end: cursor } };
}

function permute({ occurrences, slice }, order) {
  const n = order.length;
  const origins = order.map((from, item) => ({ from, item, length: 1, untouched: true }));
  const standing = standingRuns(origins, n, n);
  const base = new BaseRows();
  const draft = base.staged();
  const sides = new BaseRows();
  const values = occurrences.map(({ span }) => ({
    leaf: false, kind: 7, over: span, own: () => span, stood: () => span, sides: () => sides
  }));
  let lookups = 0;
  // Each output position replaces the value that formerly stood there.
  for (const run of standing) {
    assert.equal(run.untouched, false);
    for (let j = 0; j < run.length; j++) {
      const old = values[run.from + j];
      const incoming = values[order[run.item + j]];
      assert.ok(draft.noteValue(word, run.from + j, old, incoming, slice, undefined, true));
    }
  }
  assert.ok(draft.noteItems(word, n, n, standing, i => { lookups++; return values[i]; }));
  assert.equal(lookups, 0);
  assert.deepEqual([...base.replaced()], []); // Staging leaves the live rows alone.
  const rows = [...draft.settled().replaced()];
  assert.equal(rows.length, n);
  assert.ok(rows.every((r, i) => r.part === REPLACED_PARTS.moved && r.item === i));

  // Keep the old occurrence for each destination using the pre-normalization runs.
  // A writer supplies the new start. It cannot infer occurrence identity from bytes.
  const refs = [];
  const bytes = Buffer.from(order.map(i => occurrences[i].text).join(''));
  let at = 0;
  for (const { from, item } of origins) {
    const { ref, span } = occurrences[from];
    assert.equal(ref, occurrences[order[item]].ref);
    assert.equal(bytes.subarray(at + ref.offset, at + ref.offset + ref.length).toString(), 'k');
    refs.push(ref);
    at += span.end - span.start;
  }
  assert.equal(at, bytes.length);
  return { rows, standing, refs, bytes };
}

function collision(n) {
  const data = input(n);
  const reversed = permute(data, Array.from({ length: n }, (_, i) => n - i - 1));
  const rotated = permute(data, Array.from({ length: n }, (_, i) => (i + 1) % n));
  assert.deepEqual(reversed.standing, rotated.standing);
  assert.deepEqual(reversed.rows, rotated.rows);
  assert.deepEqual(reversed.bytes, rotated.bytes); // [A, δ, C, δ] repeated
  const distinct = reversed.refs.filter((ref, i) => ref !== rotated.refs[i]).length;
  assert.equal(distinct, n - 2);
  console.log('COLLISION', n, 'same rows and output bytes, distinct occurrence positions', distinct);
}

// A retained in-order run really does compose. A staged failure must not change
// the mapping, and a whole rewrite is no longer evidence for any retained run.
function splice() {
  const { occurrences, slice } = input(8);
  const base = new BaseRows();
  for (const [i, { span }] of occurrences.entries()) base.stand(word, i, 'node', span);
  const former = i => {
    const span = base.standingNode(word, i);
    return { leaf: true, kind: 7, over: span, own: () => span, stood: () => span };
  };
  const run = (from, item, length) => ({ from, item, length, untouched: true });
  const drop = base.staged();
  assert.ok(drop.noteItems(word, 8, 7, [run(0, 0, 2), run(3, 2, 5)], former));
  assert.equal(drop.standingNode(word, 2), occurrences[3].span);
  assert.equal(base.standingNode(word, 2), occurrences[2].span);
  const kept = drop.settled();
  const undo = kept.staged();
  undo.layAnew(slice);
  assert.equal(undo.whole, true);
  assert.equal(kept.whole, false);
  const insert = kept.staged();
  assert.ok(insert.noteItems(word, 7, 8, [run(0, 0, 5), run(5, 6, 2)], former));
  assert.deepEqual(Array.from({ length: 8 }, (_, i) => insert.standingNode(word, i)),
    [0, 1, 3, 4, 5, undefined, 6, 7].map(i => occurrences[i]?.span));
  assert.equal(kept.standingNode(word, 5), occurrences[6].span);
  console.log('SPLICE retained runs composed and abandoned stage isolated');
}

splice();
collision(800);
collision(6400);
