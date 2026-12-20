// Run only with the experimental build identified in README.md.
// Each case uses a fresh arena. The optional test double skips a whole
// provenance attachment on a private draft. It never edits counts or words.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const load = (name) => import(pathToFileURL(resolve(process.env.SITTIR_DIR ?? ".", "packages", name)));
const { default: rust } = await load("rust/dist/index.js");
const { placeOf } = await load("common/dist/node-data.js");
const { treeOf } = await load("common/dist/tree-token.js");
const { builtRecordOf } = await load("common/dist/built-arena.js");
const { wordOf, sideUnderRows, decodeSideSource } = await load("common/dist/record-cell.js");

async function check(pad, omit, prefix = "", suffix = "", early = true) {
  const rs = await rust.createEngine({ nodeStorage: "arena" });
  const root = rs.parse("const A: [u8; 2] = " + prefix + "[x, f(y)]" + suffix +
    ";\nfn pad() { /*" + "a".repeat(pad) + "*/ }\n");
  assert.equal(root.$errors.length, 0);
  const array = root.statements()[0].value();
  const rootAt = root.$_layout.at.$node;
  const arena = treeOf(array).arena;
  const fmt = arena.format;
  const index = (at) => wordOf(at, fmt);
  const read = arena.readOf(rootAt);
  const source = decodeSideSource(arena.words(read, 1), index(read), fmt);
  assert.equal(source, arena.sourceOf(rootAt));
  const cache = arena.sourceText(source, rootAt);
  const live = (at) => {
    try {
      arena.refuseReleased(at);
      return true;
    } catch (e) {
      if (!/was released/.test(e.message)) throw e;
      return false;
    }
  };
  const names = {};
  const original = arena.rebuiltFromParsed;
  assert.equal(Object.hasOwn(arena, "rebuiltFromParsed"), false);
  const id = rs.build.identifier("z");
  let output;
  try {
    arena.rebuiltFromParsed = function (draft, key, span, own) {
      const kind = rs.kinds[this.kindAt(key)];
      const which = kind === "ArrayExpressionList" ? "outer" : "inner";
      if (which === "inner") assert.equal(kind, "ArrayExpressionListElements");
      assert.equal(own, true);
      assert.equal(this.readOf(key), read);
      assert.equal(this.sourceOf(key), source);
      assert.equal(names[which], undefined);
      names[which] = key;
      if (omit === which || omit === "both") return draft;
      const out = original.call(this, draft, key, span, own);
      const at = builtRecordOf(out, this);
      const side = sideUnderRows(this, this.words(at, 2)[index(at) + 1]);
      const words = this.words(side, 1);
      const base = index(side);
      // In this fixture SIDES is the first field under any rows.
      assert.ok(words[base] & fmt.sideSides.bit);
      assert.deepEqual(Array.from(words.slice(base + 1, base + 6)), [key, 0, 0, span.start, span.end]);
      return out;
    };
    output = array.$with.elements(id);
  } finally {
    delete arena.rebuiltFromParsed;
  }
  assert.equal(names.outer, array.$_layout.at.$node);
  assert.ok(names.inner);
  rs.release(id);
  // Keep the original available to the existing deferred unit-side transfer
  // even when the control suppresses its normal counted dependency.
  if (early) arena.settle();
  rs.release(root);
  const snapshot = () => ({
    root: live(rootAt), outer: live(names.outer), inner: live(names.inner), read: live(read),
    jsLength: (cache.raw ?? cache.text)?.length ?? 0,
    bytes: rs.diagnostics.arenaMemory().chunks,
  });
  const before = snapshot();
  const keepOuter = omit !== "outer" && omit !== "both";
  const expected = keepOuter ? prefix + "[z]" + suffix : "[z]";
  if (!early && omit === "both") {
    // The deferred unit transfer still needs its old input.
    assert.throws(() => String(output.$render()), /was released/);
    rs.release(output);
    assert.equal(rs.diagnostics.arenaMemory().live, 0);
    rs.dispose();
    console.log(JSON.stringify({ omit, early, stale: "deferred units" }));
    return;
  }
  assert.equal(String(output.$render()), expected);
  assert.equal(String(output.$render()), expected);
  const after = snapshot();
  assert.deepEqual(after, before);
  assert.equal(after.root, false);
  assert.equal(after.outer, keepOuter);
  assert.equal(after.inner, omit !== "both");
  assert.equal(after.read, omit !== "both");
  assert.equal(after.jsLength, omit === "both" ? 0 : pad + 48 + prefix.length + suffix.length);
  if (omit === "both" && !prefix && !suffix) {
    // The JS source identity survives the diagnostic removal of the arena holds.
    assert.equal(placeOf(output).index, names.outer);
    assert.throws(() => output.$trivia.leading(), new RegExp("at " + names.outer + " was released"));
    const next = rs.build.identifier("again");
    assert.throws(() => output.$with.elements(next), new RegExp("at " + names.inner + " was released"));
    rs.release(next);
  }
  rs.release(output);
  assert.equal(live(read), false);
  assert.equal(cache.raw, null);
  assert.equal(cache.text, null);
  const final = rs.diagnostics.arenaMemory();
  assert.equal(final.live, 0);
  rs.dispose();
  console.log(JSON.stringify({ pad, omit, early, expected, ...after, final: final.chunks }));
  return after.bytes;
}

const padding = 4 * 1024 * 1024;
for (const omit of ["none", "inner", "outer", "both"]) {
  const small = await check(0, omit);
  const large = await check(padding, omit);
  if (omit === "both") assert.equal(large, small);
  else assert.ok(large - small >= padding); // Capacity includes allocator rounding.
  await check(0, omit, "/* prefix */ ");
  await check(0, omit, "", " /* suffix */");
  if (omit === "none") assert.equal(await check(padding, omit, "", "", false), large);
}

await check(0, "both", "", "", false);

// Positive control. Model the storage of a finished edit with existing
// builders. No source identity is attached. The read supplies the actual
// comments and (in half the cases) a placed leaf. This does not implement
// the proposed writer, immutable trivia API, publication or rebasing.
async function independent(pad, placed, keepOther, renderFirst) {
  const rs = await rust.createEngine({ nodeStorage: "arena" });
  const b = rs.build;
  const root = rs.parse("const A: [u8; 2] = /* prefix */ [x, f(y)] /* suffix */;\nfn pad() { /*" +
    "a".repeat(pad) + "*/ }\n");
  assert.equal(root.$errors.length, 0);
  const from = root.statements()[0].value();
  const arena = treeOf(from).arena;
  const at = from.$_layout.at.$node;
  const read = arena.readOf(at);
  const cache = arena.sourceText(arena.sourceOf(at), at);
  const item = placed ? from.at(0) : b.identifier("z");
  const out = b.arrayExpressionList({ elements: [item] });
  if (!placed) rs.release(item);
  for (const side of ["leading", "trailing"]) {
    const comments = from.$trivia[side]().filter((entry) => typeof entry !== "number");
    assert.equal(comments.length, 1);
    const body = b.blockCommentRegular(comments[0].content().$text());
    const comment = b.blockComment(body);
    out.$trivia[side](comment);
    rs.release(comment);
    rs.release(body);
  }
  const other = keepOther ? b.arrayExpressionList({ elements: [from.at(1)] }) : undefined;
  const expected = "/* prefix */ [" + (placed ? "x" : "z") + "] /* suffix */";
  if (renderFirst) assert.equal(String(out.$render()), expected);
  rs.release(root);
  if (other) {
    arena.refuseReleased(read);
    assert.equal(String(other.$render()), "[f(y)]");
    assert.equal(String(out.$render()), expected);
    assert.ok((cache.raw ?? cache.text).length >= pad);
    rs.release(other);
  }
  assert.throws(() => arena.refuseReleased(read), /was released/);
  assert.equal(cache.raw, null);
  assert.equal(cache.text, null);
  assert.equal(placeOf(out), undefined);
  const bytes = rs.diagnostics.arenaMemory().chunks;
  // Keep more parsed records alive while the detached list is edited.
  const unrelated = rs.parse("const B: [u8; 2] = /* other */ [a, b];");
  assert.equal(String(out.$render()), expected);
  assert.equal(String(out.$render()), expected);
  for (const [side, value] of [["leading", " prefix "], ["trailing", " suffix "]]) {
    assert.equal(out.$trivia[side]()[0].content().$text(), value);
  }
  const fresh = b.identifier("again");
  const next = out.$with.elements(fresh);
  rs.release(fresh);
  assert.equal(placeOf(next), undefined);
  assert.equal(String(out.$render()), expected);
  rs.release(out);
  rs.release(unrelated);
  assert.equal(String(next.$render()), "/* prefix */ [again] /* suffix */");
  assert.equal(next.$trivia.leading()[0].content().$text(), " prefix ");
  assert.equal(next.$trivia.trailing()[0].content().$text(), " suffix ");
  rs.release(next);
  assert.equal(rs.diagnostics.arenaMemory().live, 0);
  rs.dispose();
  console.log(JSON.stringify({ independent: true, pad, placed, keepOther, renderFirst, bytes }));
  return bytes;
}

for (const placed of [false, true])
  for (const keepOther of [false, true])
    for (const renderFirst of [false, true]) {
      const small = await independent(0, placed, keepOther, renderFirst);
      assert.equal(await independent(padding, placed, keepOther, renderFirst), small);
    }
