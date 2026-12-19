// Finite ownership model only. No engine, thread scheduler or allocator.
// Two holders use one template. The child can outlive the parent and a
// second render may overtake the first cleanup. Entries and the unrelated
// spelling share allocation space but have independent logical owners.
import assert from "node:assert/strict";

const next = {
  publish: [],
  cleanup: ["publish"],
  later: ["publish"],
  finishLater: ["later"],
  releaseRead: [],
  releaseAlias: [],
  releaseChild: [],
};
let paths = 0, states = 0, stale = 0, disposed = 0;
function exercise(order) {
  const counts = new Map();
  const children = {
    read: ["input", "directory"],
    directory: ["oldLeaf"],
    oldLeaf: ["input"],
    table: ["comment"],
    template: ["input", "table"],
    skipped: ["template", "oldLeaf"],
    job1: ["input", "table", "output1"],
    job2: ["output1", "output2"],
    comment: ["spelling"],
    sibling: ["neighbor"],
  };
  function count(entry) { return counts.get(entry) ?? 0; }
  function change(entry, delta) {
    const n = count(entry) + delta;
    assert.ok(n >= 0);
    counts.set(entry, n);
    if ((delta > 0 && n === 1) || (delta < 0 && n === 0))
      for (const child of children[entry] ?? []) change(child, delta);
  }
  const owners = new Map();
  function set(owner, entry) {
    const old = owners.get(owner);
    if (entry) { change(entry, 1); owners.set(owner, entry); }
    else owners.delete(owner);
    if (old) change(old, -1);
  }
  set("parse", "read");
  set("otherVersion", "template");
  set("root", "template");
  set("child", "skipped");
  set("effectiveSide", "comment");
  set("neighbor", "sibling");

  // A failed attempt consumes no old state.
  set("stage", "job1");
  set("stage");
  assert.equal(count("output1"), 0);
  assert.equal(owners.get("root"), "template");

  const done = new Set();
  for (const event of order) {
    done.add(event);
    switch (event) {
      case "publish": set("queue1", "job1"); set("root", "output1"); break;
      case "later":
        set("queue2", "job2");
        set("root", "output2");
        // Synchronously visit this child on the second render.
        if (owners.has("child")) set("child", "output2");
        break;
      case "cleanup":
        if (owners.get("child") === "skipped") set("child", "output1");
        else stale++;
        set("queue1");
        break;
      case "finishLater": set("queue2"); break;
      case "releaseRead": set("parse"); break;
      case "releaseAlias": set("otherVersion"); break;
      case "releaseChild": set("child"); break;
    }
    states++;
    const needsOld = !done.has("releaseRead") || !done.has("releaseAlias") || !done.has("cleanup");
    assert.equal(count("input") > 0, needsOld);
    assert.equal(count("table") > 0, !done.has("releaseAlias") || !done.has("cleanup"));
    assert.equal(count("spelling"), 1);
    assert.equal(count("neighbor"), 1);
    if (done.has("later")) {
      assert.equal(owners.get("root"), "output2");
      if (owners.has("child")) assert.equal(owners.get("child"), "output2");
    }
    // Dispose at each prefix. Cancel both jobs and release all owners.
    const snapshot = new Map(owners);
    for (const key of snapshot.keys()) set(key);
    assert.ok([...counts.values()].every(n => n === 0));
    for (const [key, entry] of snapshot) set(key, entry);
    disposed++;
  }
  assert.equal(count("input"), 0);
  assert.equal(count("output1"), 0);
  assert.equal(count("output2"), 1);
  assert.equal(count("table"), 0);
  for (const key of [...owners.keys()]) set(key);
  assert.ok([...counts.values()].every(n => n === 0));
  paths++;
}
function visit(order) {
  if (order.length === Object.keys(next).length) return exercise(order);
  for (const [event, requires] of Object.entries(next))
    if (!order.includes(event) && requires.every(x => order.includes(x))) visit([...order, event]);
}
visit([]);
assert.equal(paths, 630);
console.log(JSON.stringify({ paths, states, stale, disposed }));
