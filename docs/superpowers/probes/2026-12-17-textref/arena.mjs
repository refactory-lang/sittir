// Run from the built ef805f1 checkout with the matching native addon, or set SITTIR_DIR.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const base = process.env.SITTIR_DIR ?? process.cwd();
const { default: rust } = await import(pathToFileURL(resolve(base, "packages/rust/dist/index.js")));
const engine = () => rust.createEngine({ nodeStorage: "arena" });
const measure = (rs) => {
  const { chunks, counts, live } = rs.diagnostics.arenaMemory();
  return { chunks, counts, live };
};
const dispose = (rs) => {
  const final = measure(rs);
  assert.equal(final.live, 0);
  rs[Symbol.dispose]();
  return final;
};
const emit = (result) => console.log(JSON.stringify(result));
const show = (tree) => String(tree.$render());
const offset = (text, token) => Buffer.from(text).indexOf(token);
const span = (leaf) => ({ ...leaf.$_layout.at.$span });

function rewrite(rs, root, name) {
  const [fn, other] = root.statements();
  const body = fn.body(),
    item = body.statements()[0],
    content = item.content();
  const id = rs.build.identifier(name);
  const expr = content.expression().$with.left(id);
  const next = content.$with.expression(expr);
  const statement = item.$with.content(next);
  const block = body.$with.statements(statement);
  const func = fn.$with.body(block);
  const file = root.$with.statements(func, other);
  for (const node of [id, next, statement, block, func]) rs.release(node);
  return { expr, file };
}

const input = "fn f() { x  +=  1; }\nfn 東京() {}\n";
for (const nodeStorage of ["arena", "object"])
  for (const subFirst of [true, false]) {
    const rs = await rust.createEngine({ nodeStorage }),
      original = rs.parse(input);
    assert.equal(original.$errors.length, 0);
    const a = rewrite(rs, original, "long"),
      b = rewrite(rs, original, "z");
    const repeated = rewrite(rs, a.file, "again");
    const leaf = original.statements()[1].name();
    const before = span(leaf);
    assert.equal(before.start, offset(input, "東京"));
    if (subFirst) assert.equal(show(a.expr), "long += 1");
    const out = show(a.file);
    assert.equal(out, "fn f() {\n    long += 1;\n}\n\nfn 東京() {}\n");
    assert.equal(show(a.expr), "long += 1");
    assert.equal(show(b.file), out.replace("long", "z"));
    assert.equal(show(repeated.file), out.replace("long", "again"));
    assert.equal(show(original), input);
    assert.equal(show(a.file), out);
    const other = a.file.statements()[1];
    const stand = show(other),
      originalSpan = span(other.name());
    assert.equal(stand, "fn 東京() {}");
    assert.deepEqual(originalSpan, before);
    assert.deepEqual(span(leaf), before);
    const positions = {
      source: before,
      editedFile: offset(out, "東京"),
      standalone: offset(stand, "東京"),
      afterStandalone: span(other.name()),
    };
    rs.release(original);
    for (const updated of [a, b, repeated]) {
      assert.match(show(updated.file), /東京/);
      rs.release(updated.file);
      rs.release(updated.expr);
    }
    if (nodeStorage === "arena")
      emit({ nodeStorage, subFirst, input, out, positions, final: dispose(rs) });
    else {
      emit({ nodeStorage, subFirst, input, out, positions });
      rs.dispose();
    }
  }

const paths = {
  "placed-leaf": (rs, arr) => [rs.build.arrayExpressionList({ elements: [arr.at(0)] }), "[x]"],
  "placed-call": (rs, arr) => [rs.build.arrayExpressionList({ elements: [arr.at(1)] }), "[f(y)]"],
  "with-only-leaf": (rs, arr) => [arr.$with.elements(arr.at(0)), "[x]"],
  "with-new-leaf": (rs, arr) => {
    const id = rs.build.identifier("z"),
      dst = arr.$with.elements(id);
    rs.release(id);
    return [dst, "[z]"];
  },
  "with-call": (rs, arr) => [arr.$with.elements(arr.at(1)), "[f(y)]"],
  "placed-leaf-plus-control": (rs, arr) => [
    rs.build.arrayExpressionList({ elements: [arr.at(0)] }),
    "[x]",
    rs.build.arrayExpressionList({ elements: [arr.at(1)] }),
  ],
};
for (const pad of [0, 4 * 1024 * 1024]) {
  for (const [why, select] of Object.entries(paths)) {
    const rs = await engine();
    const r = rs.parse("const A: [u8; 2] = [x, f(y)];\nfn pad() { /*" + "a".repeat(pad) + "*/ }\n");
    assert.equal(r.$errors.length, 0);
    const [dst, expected, control] = select(rs, r.statements()[0].value());
    rs.release(r);
    const before = measure(rs);
    assert.equal(show(dst), expected);
    assert.equal(show(dst), expected);
    const rendered = measure(rs);
    if (control) {
      assert.equal(show(control), "[f(y)]");
      rs.release(control);
    }
    const alone = measure(rs);
    assert.equal(show(dst), expected);
    rs.release(dst);
    emit({ why, pad, before, rendered, alone, final: dispose(rs) });
  }
}

// Does a tiny live TextRef retain another spelling in the same TextRef chunk?
for (const n of [16, 4194304, 4194304, 16, 16, 4194304]) {
  const rs = await engine(),
    b = rs.build;
  const list = (elements) => b.arrayExpressionList({ elements });
  const keep = list([b.identifier("x")]);
  const big = list([b.identifier("z".repeat(n))]);
  rs.release(big);
  const tiny = measure(rs);
  assert.equal(show(keep), "[x]");
  const many = list(Array.from({ length: 4200 }, (_, i) => b.identifier("f" + i)));
  rs.release(many);
  const aged = measure(rs);
  assert.equal(show(keep), "[x]");
  rs.release(keep);
  emit({ spellingBytes: n, tiny, aged, final: dispose(rs) });
}

// Rebuild a real list from one parsed leaf with trivia or one fresh spelling.
// These timings measure today's API, including the JS rest argument spread.
for (const n of [64, 1024, 6400]) {
  const rs = await engine(),
    b = rs.build;
  const source = rs.parse("const X: [u8; 2] = [ /* note */ x, q];");
  const noted = source.statements()[0].value().at(0);
  const all = Array.from({ length: n }, () => b.identifier("x"));
  const old = b.arrayExpressionList({ elements: all });
  const prefix = "[" + "x, ".repeat(n - 1);
  const prior = prefix + "x]";
  assert.equal(show(old), prior);
  const targets = [b.identifier("long"), noted];
  const timings = [[], []];
  for (let i = 0; i < 15; i++)
    for (const k of [i & 1, 1 - (i & 1)]) {
      const next = all.slice();
      next[n - 1] = targets[k];
      const t = process.hrtime.bigint();
      const out = old.$with.elements(...next);
      const u = process.hrtime.bigint();
      const got = show(out);
      const v = process.hrtime.bigint();
      assert.equal(got, prefix + (k ? "/* note */ x]" : "long]"));
      assert.equal(show(old), prior);
      assert.equal(show(out), got);
      if (i >= 4) timings[k].push([Number(u - t) / 1e3, Number(v - u) / 1e3]);
      rs.release(out);
    }
  const medians = timings.map((samples) =>
    [0, 1].map((j) => samples.map((row) => row[j]).sort((a, b) => a - b)[5]),
  );
  rs.release(targets[0]);
  rs.release(old);
  rs.release(source);
  emit({ items: n, renameUs: medians[0], triviaUs: medians[1], final: dispose(rs) });
}

// Compare moving a parsed side with re-placing a built leaf that has a written side.
// Pin the donor spelling and record observations without accepting either policy.
for (const nodeStorage of ["arena", "object"]) {
  for (const parsed of [false, true]) {
    const rs = await rust.createEngine({ nodeStorage }),
      b = rs.build;
    const old = b.arrayExpressionList({ elements: [b.identifier("a"), b.identifier("x")] });
    const input = parsed ? rs.parse("const X: [u8; 2] = [ /* note */ x, q];") : undefined;
    const donor = parsed
      ? input.statements()[0].value()
      : b.arrayExpressionList({ elements: [b.identifier("x")] });
    const body = parsed ? undefined : b.blockCommentRegular(" note ");
    const comment = parsed ? undefined : b.blockComment(body);
    if (!parsed) donor.at(0).$trivia.leading(comment);
    const x = donor.at(0),
      a = b.identifier("a");
    assert.equal(show(x), "/* note */ x");
    const out = old.$with.elements(a, x);
    assert.equal(show(old), "[a, x]");
    const result = show(out);
    assert.equal(show(out), result);
    emit({ nodeStorage, parsed, donor: show(x), result });
    for (const node of [out, old, a, input ?? donor, comment, body]) if (node) rs.release(node);
    if (nodeStorage === "arena") dispose(rs);
    else rs.dispose();
  }
}

// Compare the independent byte oracle to manual $with chains, including a child
// reused at two offsets and in another root. No new API is invoked here.
const { base: plan, row, change, project } = await import("./table.mjs");
for (const nodeStorage of ["arena", "object"])
  for (const childFirst of [false, true]) {
    const rs = await rust.createEngine({ nodeStorage }),
      b = rs.build;
    const list = (...elements) => b.arrayExpressionList({ elements });
    const x = b.identifier("x"),
      z = b.identifier("z"),
      id = b.identifier("long");
    const child = list(x),
      old = list(child, child),
      other = list(z, child);
    const donor = rs.parse("const X: [u8; 2] = [/* note */ x, q];");
    const noted = donor.statements()[0].value().at(0);
    const source = plan("[[x], [x]]");
    const edits = [
      [id, "long"],
      [noted, "/* note */ x"],
    ].map(([item, text]) => {
      const inner = child.$with.elements(item);
      return {
        inner,
        outer: old.$with.elements(child, inner),
        view: change(source, row(7, 8, text)),
      };
    });
    for (const { inner, outer, view } of edits) {
      const checkChild = () => assert.equal(show(inner), project(view, 6, 9));
      if (childFirst) checkChild();
      assert.equal(show(outer), project(view));
      checkChild();
      assert.equal(show(outer), project(view));
      assert.equal(show(other), "[z, [x]]");
      assert.equal(show(old), project(source));
    }
    for (const node of [old, other, child, x, z, id]) rs.release(node);
    for (const { inner, outer, view } of edits) {
      // Placement may have adopted the child's count. A second live parent
      // keeps the child available if we release the edited document first.
      const keeper = list(inner);
      if (childFirst) rs.release(keeper);
      assert.equal(show(outer), project(view));
      rs.release(outer);
      if (!childFirst) {
        assert.equal(show(keeper.at(0)), project(view, 6, 9));
        rs.release(keeper);
      }
      rs.release(inner);
    }
    rs.release(donor);
    if (nodeStorage === "arena") dispose(rs);
    else rs.dispose();
    emit({ nodeStorage, childFirst, sharedChild: "passed" });
  }
