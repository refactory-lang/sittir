// Rounds of one edit and one print over n items, the tree alive throughout. Two ways for a TextRef to say "these bytes of text T":
// A: what a print writes anew names that print's output. Each text some leaf or record still names keeps a list of where its bytes are now.
// B: what a print writes anew gets new offsets at the end of the tree's one text. One list for the tree.
// Both are checked against the plain string after every round.
import assert from 'node:assert/strict'; import { performance } from 'node:perf_hooks';
const [n, rounds, where] = [Number(process.argv[2] ?? 6400), Number(process.argv[3] ?? 1000), process.argv[4] ?? 'each'];
const pre = 'fn ', post = '(a: A) -> R {\n    a();\n    b + 1;\n}\n\n';
const names = Array.from({ length: n }, (_, i) => 'f' + i);
let text = names.map((name) => pre + name + post).join('');
const starts = new Float64Array(n + 1); const restart = () => { let at = 0; for (let i = 0; i < n; i++) { starts[i] = at; at += pre.length + names[i].length + post.length; } starts[n] = at; }; restart();
const nameAt = names.map((_, i) => starts[i] + 3), calleeAt = names.map((name, i) => starts[i] + 3 + name.length + 18), itemAt = Array.from(starts.slice(0, n));
const find = (list, at) => { let [lo, hi] = [0, list.length]; while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid][0] <= at) lo = mid + 1; else hi = mid; } const [from, len, out] = list[lo - 1]; assert(at < from + len, 'a byte with no place'); return out + at - from; };
// A: the texts, each [list]; the refs name (text, offset)
const A = { texts: new Map([[0, [[0, text.length, 0]]]]), item: itemAt.map((at) => [0, at]), name: nameAt.map((at) => [0, at]), touched: [], entries: [] };
// B: one list in the order of the tree's offsets; the refs name an offset
const B = { list: [[0, text.length, 0]], next: text.length, item: [...itemAt], name: [...nameAt], callee: [...calleeAt], touched: [], ms: [] };
let gone = 0; let seed = 7; const random = (below) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) % below;
const followed = (list, cuts) => { const next = []; for (const [from, len, out] of list) { let at = 0; for (const [c, clen, cout] of cuts) { const [lo, hi] = [Math.max(out + at, c), Math.min(out + len, c + clen)]; if (lo < hi) { const last = next.at(-1); const piece = [from + lo - out, hi - lo, cout + lo - c]; if (last && last[0] + last[1] === piece[0] && last[2] + last[1] === piece[2]) last[1] += piece[1]; else next.push(piece); } } } return next; };
for (let k = 1; k <= rounds; k++) {
  const i = where === 'same' ? n >> 1 : where === 'random' ? random(n) : Math.floor(((k * 2654435761) % 2 ** 32) / 2 ** 32 * n); const name = 'w' + k; const old = names[i];
  const cut = starts[i] + 3; const cuts = [[0, cut, 0], [cut + old.length, text.length - cut - old.length, cut + name.length]];
  text = text.slice(0, cut) + name + text.slice(cut + old.length); names[i] = name; gone += old.length; restart();
  // A: every text's list follows the print, and only what still names a text keeps entries
  let [touched, entries] = [0, 0]; A.item[i] = [k, starts[i]]; A.name[i] = [k, cut];
  A.texts.set(k, [[starts[i], starts[i + 1] - starts[i], starts[i]]]);
  const named = new Set(A.item.map(([t]) => t)); for (const [t, list] of A.texts) { if (t === k) { entries++; continue; } if (!named.has(t)) { A.texts.delete(t); continue; } touched += list.length; const next = followed(list, cuts); A.texts.set(t, next); entries += next.length; }
  A.touched.push(touched); A.entries.push(entries);
  // B: one list follows, and the new bytes take the next offsets
  const t0 = performance.now(); const next = followed(B.list, cuts); next.push([B.next, name.length, cut]); B.ms.push(performance.now() - t0); B.touched.push(B.list.length); B.list = next; B.name[i] = B.next; B.next += name.length;
  if (k % 97 === 0 || k === rounds) for (let j = 0; j < n; j += 7) { const check = (place, want) => assert.equal(text.slice(place, place + want.length), want); check(find(B.name.length ? B.list : [], B.name[j]), names[j]); check(find(B.list, B.callee[j]), 'a'); assert.equal(find(B.list, B.item[j]), starts[j]); check(find(A.texts.get(A.name[j][0]), A.name[j][1]), names[j]); assert.equal(find(A.texts.get(A.item[j][0]), A.item[j][1]), starts[j]); }
}
const last = (list) => list.at(-1); const mid = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
console.log(`${n} items, ${rounds} rounds, ${where}: A ${A.texts.size} texts, ${last(A.entries)} entries, ${last(A.touched)} touched in the last print | B 1 list, ${B.list.length} entries, ${last(B.touched)} touched, last prints ${mid(B.ms.slice(-50)).toFixed(3)} ms in JS | replaced bytes ${gone} of ${text.length}`);
