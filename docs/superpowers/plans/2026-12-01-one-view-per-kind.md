# One View per Kind Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A parsed node is the same view as a built one: no registry, equality by address through `$equals`, a built leaf that is plain data until it is placed, object storage's members written once per kind, every parsed cell one word, as a built cell is, and a link record holding only what its node can't give back, or gives back at more cost than the words that keep it.

**Architecture:** Arena storage's record views are already a plain literal of the record's position and shared per-kind functions; what still sets a parsed view apart is the registry (`packages/common/src/identity.ts`), which Task 1 removes in both storages, with `$equals` in its place. Task 2 makes a leaf builder return its kind, text, `$render` and `$engine` only, with a view and its members made when the placed leaf is read; `$with` and `$trivia` stay objects. Task 3 moves object storage's wraps and builders from per-node closures to per-kind shared functions. Task 5 makes every parsed cell one word: a child or a unit is the built cell's word, and a leaf names its row. Task 6 makes a link record name its node by its holder and packed site, and keep its span, since recovering the span from the holder costs more than the two words that keep it.

**Tech Stack:** TypeScript (ESM, `.ts` imports), Rust (`sittir-core`) and cargo for Task 5, the codegen emitters, vitest, `tsrs`, oxlint, the paired-refs CI run.

**Spec:** `docs/superpowers/specs/2026-12-01-one-view-per-kind-design.md` (approved by the maintainer 2026-12-01). Task 5's spec is `docs/superpowers/specs/2026-11-17-read-without-fixed-token-rows-design.md` § The one-word parsed cell. Task 6 amends `docs/superpowers/specs/2026-11-06-arena-trees-from-records-design.md`, whose "The link record stays 8 words" the maintainer reopened on 2026-12-01.

**Status:** Task 1 merged as #1342 (`512541614`), 2026-12-02. Tasks 2–4 merged as #1349 (`6712bf652`), 2026-12-06. Tasks 5 and 6 land together as #1351 on `perf/one-word-cell`: Task 5 is built and gated. Task 6 is built as the five-word link that keeps its span, which the user ruled 2026-12-06, and is gated, measured and reviewed. Executor: sittir-prototype, inline, in its one worktree (`scratchpad/wt-arena-crossing`), on one branch cut from master. The paused `perf/strong-wrapper-registry` branch (`76f45dea5`) is not merged; Task 1 takes from it the parts named below. Deleting that branch is the maintainer's call. Task 5 is the record dedup's first piece (the maintainer, 2026-12-01: fewer words per node first, then one source per fact). The rest of the dedup follows this plan, under its own spec written from what Task 5 measures.

## Global Constraints

- Generated outputs (`packages/{rust,python,typescript,regex,scm}/src/*`, `.sittir/*`, `rust/crates/sittir-*/src/*`) are never hand-edited: change the emitter, then `pnpm run regen:all`.
- Three-way verification before every commit that changes what is read, rendered or validated: targeted probes of each case; `pnpm run validate:native` then `pnpm run validate:history`, numbers compared across every grammar; `pnpm test`, with any new failure isolated by a WIP commit and `git switch --detach <base>`, never a stash.
- Gates before each PR: `pnpm run type-check`, `pnpm run lint`, `pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`, `pnpm test`, the validation rows unchanged, rendered bytes unchanged.
- Performance: no arena row of the paired-refs run slower than master's on any CI CPU; arena memory below object storage's on every row. Every review finding's fix names the path it touches and what it adds there; a success-path addition comes to brainstorm before it is taken.
- Public API changes are API rows in the PR body, with before and after: `$equals`, `===` across routes no longer holding for parsed nodes, and an arena built child read through its root no longer `===` its builder's node (Task 1); a leaf builder's result having no `$trivia`, and trivia written only through a placed leaf (Task 2).
- Hand-written source under `packages/common/src`, `packages/codegen/src`, `packages/tools/src` and `packages/types/src` carries no explanatory comments; each new or moved exported declaration gets its glossary entry in `docs/glossary/` in the same PR. A declaration reachable through the engine (`$equals`, a leaf builder's result) carries JSDoc with its usage contract.
- No spec, plan, PR or task numbers in docs or comments; no new jargon. A `$`-prefixed key is public, except a `$_`-prefixed one, which is the engine's: a caller reads it and never writes it (the user, 2026-12-06: "Declare it internal"). A field the literal declares for a member's own use is a symbol key.
- Each PR: a Codex adversarial review under the end condition before it opens, opened unarmed with the Owner line, merged only on the maintainer's word.

## Tasks 2–6 land as one PR

The maintainer, 2026-12-01: "Can prototype take up the next tasks altogether as one PR? This is taking too many iterations/review cycles".

**Split, 2026-12-02 (the maintainer: "PR Tasks 2–4 now").** Tasks 2–4 open as one PR now, with the rules below on its head, and Tasks 5–6 follow as a second PR under the same rules. Task 5 waited for the read's decided leaf kinds; they merged with alias identity (`87ef76c4d`, 2026-12-05), so Tasks 5–6 wait on no other plan. They still come after Task 4's commits, since Task 5 changes the `parsedLeaf` that Task 4 changes, and Task 6's core waits on Task 5. So their branch stacks on `perf/one-view-per-kind` once that branch has taken master (2026-12-05). Their PR's base is that branch, and the two merge top down. Task 6's read-only audit (items 1, 4, 5 and 6) is done and carries over.
- **Two branches, two PRs.** Tasks 2–4 are on `perf/one-view-per-kind`, cut from master after Task 1 merged. Tasks 5–6 stack on it (the split above). sittir-prototype runs Tasks 2, 3, 4, 5 and 6 in that order. Each task is its own commits with its own targeted tests, red then green, each pushed so CI runs.
- **The heavy gates run once on each PR's head:** the three-way verification, the paired runs on the arm and x64 runners, the census and the ratchets. Codex then runs once, before that PR opens. A task's own "Codex, PR" step is its PR's one run. Brainstorm reviews each PR once, then puts the merge question.
- **No step stops for a ruling before code.** Task 5's and Task 6's Step 1 findings and measurements go in the PR body, and the choices they leave open are made as each step says, then judged at the merge question. Public items are built without rows first and listed in the PR body.
- **First, the row Task 1 left open** (the maintainer, 2026-12-02: "Take it out of the merge question"). Regex's built non-ASCII first text read was slower than master on both runners at Task 1's final head: ×1.17 [1.12, 1.18] on arm and ×1.12 [1.01, 1.28] on x64, with A/A 0.97 and 0.99. Arena is still faster than object on that row (0.57 and 0.74), and object slowed ×1.18 on arm too. The row appeared when the harness began timing reads in functions of their own. A layout check ruled out a change of shape: the first read adds no property, and every leaf keeps its properties in-object. A repeat on the same head did not confirm it: ×1.21 [0.85, 1.31] on arm and ×1.10 [0.99, 1.54] on x64, with neither interval wholly above 1. The profile shows the same time under the timed read on arm in every version (320–324 µs a batch), and no collection in the timed window. Only the largest set, 8,580 leaves, leans. The unproven hypothesis is the Neoverse-N2's 1 MiB L2: at 128 B a view (136 B with the ruled `$equals` slot) that set straddles it. Task 2 turns half that set into plain frozen literals, so the row is measured again on Task 2's head and on each PR's head under the gate. If it is worse there, and the cause is the `$equals` slot's size, that is a question for the maintainer, since the slot is ruled.
- **What still stops the work:** a stop condition a task names, a failed gate, or an arena row slower than master's on any CI CPU. Prototype reports it to brainstorm with its cases and numbers, and nothing is reverted to pass a gate.
- **Three master gaps are measured on each PR's head, not fixed here:** arena's first leaf text read against object's, python's pipeline after the GC against object's, and arena's parsed acquire against object's, which Task 5's one-word cell widened (§ Task 5, its gate's ruling), each on the arm and x64 runners. The fix is the next PR from master (the arena plan's order); the acquire gap joins it by the maintainer's ruling at Task 5's gate, 2026-12-06 ("Planned trade; fix from master next").
- **Prototype reports to brainstorm only at a stop or when the PR is ready.**

## Review Focus

1. `$equals` between a node and a node whose record was released: it compares addresses without reading either record, so it answers rather than refusing. Test: Task 1, Step 1.
2. An alias envelope and its own content: not `$equals` in either storage, and each one object along its own route. Test: Task 1, Step 1.
3. A `$with` draft of a parsed object-storage node: built, so not `$equals` its source, whatever coordinate fields it copied. Test: Task 1, Step 1.
4. One built node placed into two built roots (arena storage shares the record): a read through each root is `$equals` the other and the builder's node, and a read through one holder twice is one object. Test: Task 1, Step 1.
5. One leaf literal placed in two holders, then trivia written through the leaf read from one of them: the other placement's render is unchanged. Test: Task 2, Step 1.
6. A parsed child cell naming a record of kind `ERROR` or blank: refused as today, although the built decoder it now shares accepts any named kind. Test: Task 5, Step 2 (`a_parsed_child_naming_an_error_record_is_refused`).
7. A leaf the parser shows as an alias: the kind read from its row is the kind its cell held. Task 5 Step 1 counts the leaves where the two differ, and a count above 0 stops the task.
8. A row, record address or captured-string length past 30 bits: refused by name when the read writes it, never wrapped. Test: Task 5, Step 2 (`a_row_or_address_past_thirty_bits_is_refused`, `captured_text_keeps_its_start_whole`).
9. A `MISSING` unit inside a list, for example rust `fn f( {`: its kind comes from its row. The parity fixtures' `with_errors` cover it.
10. A leaf at row 1, sharing its holder's own node: its kind and span come from the holder's side record `AT`. Test: Task 5, Step 2 (the shared fixture `cell-forms.json` holds one).
11. A linked leaf the parser shows as an alias, or whose kind was restamped: its `$type` and render are as today. Test: Task 6, Step 2 (`a_linked_alias_or_restamped_leaf_keeps_its_type`).
12. A link to content with no record of its own, which shares its holder's own row: the span the link keeps is the one its holder gives for that content. Test: Task 6, Step 2 (`a_link_to_content_with_no_record_reads_its_holders_span`).
13. One parsed leaf placed in two built holders, then one released: the other still renders, and every count balances. Test: Task 6, Step 2 (`placing_and_releasing_one_leaf_twice_keeps_its_counts`).
14. A linked leaf kept after its original root is released: it renders from the holder its link holds. Test: Task 6, Step 2 (`a_linked_leaf_outlives_its_roots_release`).
15. A comment written beside a linked leaf, or a replaced range over its source: both render as today. Test: Task 6, Step 2 (`trivia_and_a_replacement_range_render_at_a_linked_leaf`).

---

### Task 1: No registry; identity by holder; `$equals`

**Files:**
- Delete: `packages/common/src/identity.ts` (`registries`, `register`, `registered`, `wrapRegistered`, `keyOf`). `Role` and `contentRole` go with it if the registry key is their only reader; otherwise `Role` moves beside its reader, with its glossary entry rekeyed.
- Modify: `packages/common/src/utils.ts` (`hydrateWith`: drop the `registered` lookup; `hydrateSlotWith`, `childSlot`, `childItems`: wrap without registering)
- Modify: `packages/common/src/built-arena.ts` (`#readView`, `linkedLeaf`, `node`, `named`: wrap through `#wrap` alone, as `#view` does), and the arena `releaseHandle` clearing its view's `$cache` (from `76f45dea5`)
- Modify: `packages/common/src/create-engine.ts` (the object parse root, no registration)
- Modify: `packages/common/src/query.ts` (`entryOfCoordinate`: a new view per result)
- Create: `packages/common/src/equals.ts` (`nodeEquals`)
- Modify: `packages/codegen/src/emitters/node-members.ts`, `packages/codegen/src/emitters/wrap.ts` (`emitRecordHandle`), `packages/codegen/src/emitters/record-construction.ts` (built views, `leafMakerLines`): every literal names `$equals: nodeEquals`
- Modify: `packages/types/src/node-surface.ts` (`$equals` on every node surface)
- Modify: `docs/superpowers/specs/2026-10-01-shared-arena-design.md` (the "A read handle holds nothing" bullet: no weak hold; identity by holder; a child read is `$equals` its builder's node), in the same PR
- Take from `76f45dea5`: the parse-and-dispose loop (`registry-retention.mts`) as is; the long-lived fully read paired row (`held-worker.mjs` and its `run.py`/`summarize.py` lines). Not as is: `registry-collect.mts` and the identity test assert `kept: true` for a query-only view while its tree lives, which is registry behaviour and inverts here.
- Test: `packages/common/tests/identity.test.ts`, `packages/common/tests/fixtures/registry-collect.mts`, `packages/rust/tests/identity.test.ts` and the files Step 3 lists

**Interfaces:**
- Produces: `export function nodeEquals(this: object, other: unknown): boolean` in `packages/common/src/equals.ts`. True when `other` is a node of the same engine at the same address: in arena storage its `NodeId` (a record's address, or a leaf's holder, item and word); in object storage a parsed node's tree, row and `$type`, and a built node's own object (a `$with` draft is built). It reads no record and allocates nothing.
- Produces: `readonly $equals: (other: unknown) => boolean` on every node surface type in `node-surface.ts`.

- [x] **Step 1: Write the tests, both storages (option values `'object'` and `'arena'`), in `packages/rust/tests/identity.test.ts`, and the alias case in `packages/typescript/tests/alias-envelope-identity.test.ts`**

```ts
it('a query result and an accessor read of one node are $equals, not necessarily ===', () => {
	const root = engine.parse(source);
	const viaQuery = [...root.$query().$descendants.ofType(Kind.FunctionItem)][0]!;
	const viaAccessor = root.statements()[0]!;
	expect(viaQuery.$equals(viaAccessor)).toBe(true);
	expect(viaQuery.$equals(root.statements()[1])).toBe(false);
});
it('a slot read twice through one holder is one object, parsed and built', ...);            // toBe both times
it('a built child read through its root is $equals the node its builder returned', ...);    // object: also toBe
it('one built node in two built roots reads $equals through each root', ...);
it('an alias envelope and its own content are not $equals', ...);
it('a $with draft of a parsed node is not $equals that node', ...);
it('$equals answers for a released node without reading it', ...);                          // arena: release, then compare
it('a tree never released keeps no view after its caller drops it', ...);                   // --expose-gc; a guard: green on master too
it('a parsed root keeps its $errors with no registration', ...);                            // and a root whose kind is not the grammar's root, if one occurs
it('after an arena root is released its renders refuse; an object read after dispose works', ...);
it('QueryView.includes finds a node reached by another route', ...);                         // compares by $equals, not ===
it('$query on a built node is undefined and engine.query refuses it as today', ...);
```

- [x] **Step 2: Run them to verify which fail**

Run: `pnpm exec vitest run packages/rust/tests/identity.test.ts packages/typescript/tests/alias-envelope-identity.test.ts packages/common/tests/identity.test.ts`
Expected: FAIL with `$equals is not a function` for every `$equals` test. The never-released, release-refusal, `$errors` and `$query` tests pass already: they are guards.

- [x] **Step 3: Census of the tests that assert `===` across routes**

Search (Infigraph `search`, `regex=true`) the identity tests: `packages/{rust,python,typescript}/tests/*identity*.test.ts` (including `built-holder-identity`, `coordinate-engine-identity`, `tree-identity-and-verbatim`, each grammar's `leaf-alias-read-identity`, python's `accessor-identity`), `packages/tools/tests/cross-grammar-coordinate-identity.test.ts`, and `packages/common/tests/`. List each `toBe` that compares two routes to one node, or a built child against its builder's node in arena storage, and change it to `$equals`; a comparison within one route keeps `toBe`. Cite the spec's rulings in the commit message, since this reverses the typed-reader ruling that identity is `===`.

- [x] **Step 4: Find each arena leaf view's address fields**

For `parsedLeaf` and `linkedLeaf` views, name the own fields that give the leaf's holder, item and word, so `nodeEquals` reads them without a record read. If a view lacks one, report it before adding a field: that is a per-leaf memory cost.

- [x] **Step 5: Implement and regenerate**

Remove every call to `wrapRegistered`, `registered` and `register`, and delete `identity.ts`. Nothing seeds a holder's cache at build. Carry `releaseHandle`'s `$cache` clear. Add `nodeEquals` and name it in every literal the emitters write. Run: `pnpm run regen:all`.

- [x] **Step 6: Run the tests and the gates**

Expected: PASS; validation rows and rendered bytes unchanged.

- [ ] **Step 7: The paired-refs run**

Add two rows, reported and not gated: a tree parsed and held unread, and the never-released probe (every corpus file parsed and read, dropped without release, retained after a forced collection, both storages). Run the paired-refs run against master. Report every arena ÷ object ratio with its CPU, and object storage's query cost (a query result is now a native read the registry used to skip).

The `$equals` slot's retained memory, 13.736 → 13.980 MiB for 32,000 built roots in arena storage on both runners (8 B on every view literal), is a ruled trade-off (the spec's Ruled trade-offs): the PR body reports it, and it is not gated. Object storage's query cost is reported and not gated. The run is repeated once the built-text phase runs in its own worker; the after-GC row and typescript's built-text read must then come back clean on both runners.

- [x] **Step 8: Commit, Codex, PR**

```bash
git commit -m "feat(identity): a parsed node is held by its holder like a built one; \$equals compares addresses"
```

The PR body carries the API rows, Step 3's census, Step 4's fields and the paired-run table.

### Task 2: A built leaf is plain data until it is placed

**Files:**
- Modify: `packages/codegen/src/emitters/record-construction.ts` (`leafMakerLines`, `BuiltViewTable.leaf`) and `packages/codegen/src/emitters/factories.ts` (object leaf builders): a leaf builder returns a frozen literal of `$type`, `$text`, `$render` and `$engine` in both storages, with no `$trivia`. The view a read makes (arena: the cell's read; object storage: the accessor's first read of the slot, kept by the holder) carries the kind's members and its `$trivia` positions.
- Modify: `packages/common/src/built-arena.ts` (`leaf`, `#site`, `leafSites`, the parked trivia of an unplaced leaf) and `packages/common/src/utils.ts` (`writeTrivia`'s write to every site of an unsited leaf): the leaf's site list and its held trivia go.
- Modify: `packages/types/src/node-surface.ts` and the generated leaf types: a leaf builder's result type is its kind and text; the read type keeps today's members.
- Test: `packages/rust/tests/plain-leaves.test.ts` (new); the existing leaf trivia tests that write on an unplaced or a re-placed leaf, listed by Step 3

**Interfaces:**
- Consumes: Task 1's `nodeEquals` (a leaf literal has no address and is never `$equals` a view).
- Produces: a leaf builder's result with `$type`, `$text`, `$render` and `$engine` only, frozen; nothing reads a leaf's sites.

- [x] **Step 1: Write the failing tests, both storages**

```ts
it('a leaf builder returns only $type, $text, $render and $engine, frozen', () => {
	const id = build.identifier('futures');
	expect(Object.keys(id).sort()).toEqual(['$engine', '$render', '$text', '$type']);
	expect(Object.isFrozen(id)).toBe(true);
});
it('a placed leaf read back has the kind members and $trivia positions', ...);
it('trivia written through a leaf read from one holder stays at that site', ...);   // the same literal in a second holder renders unchanged
it('a builder places a leaf literal as it places the text', ...);                    // awaitExpression(id) renders as awaitExpression('futures')
```

- [x] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run packages/rust/tests/plain-leaves.test.ts`
Expected: FAIL: the builder's result has `$trivia` and a site list.

- [x] **Step 3: Census of the tests and call sites that write trivia on a built leaf before placement, or rely on a write reaching every placement**

List each by file. Each is rewritten to write through the placed leaf, read from its holder. Cite the spec's rulings 4 and 5 in the commit message.

- [x] **Step 4: Implement and regenerate**

Run: `pnpm run regen:all`.

- [ ] **Step 5: Run the tests, the gates and the paired-refs run**

Expected: PASS; rows and bytes unchanged; build rows no slower in arena (the per-placement site list and its pruning go), heap per built leaf reported.

- [ ] **Step 6: Commit, Codex, PR**

```bash
git commit -m "feat(leaf): a built leaf is its kind and text until it is placed"
```

The PR body carries the API rows: a leaf builder's result has `$text`, `$render` and `$engine` only; trivia is written through a placed leaf.

### Task 3: Object storage's members are written once per kind

**Files:**
- Modify: `packages/codegen/src/emitters/node-members.ts` (`nodeMemberParts`, `accessorRead`, `sharedSetterLines`): members become per-kind functions reading `this` (its own fields, `[HANDLE]`, `[READ_TREE]`), named by the literal; no arrow or method is written in a literal. A kind's accessor serves both origins, testing on each call whether the node is parsed (hydrate through its tree) or built (its stored slot), as arena's record views do.
- Modify: `packages/codegen/src/emitters/wrap.ts` (object wraps) and `packages/codegen/src/emitters/factories.ts` (object builders), which take those parts.
- Test: `packages/rust/tests/one-member-set.test.ts` (new); `packages/codegen/src/emitters/__tests__/no-attached-members.test.ts` (extended: no closure in a node literal of `wrap.ts` or `factories/objects.ts`)

**Interfaces:**
- Consumes: Task 1's `nodeEquals`; Task 2's plain leaf literals.
- Produces: for each kind, one set of member functions shared by its object wrap and its object builder.

- [x] **Step 1: Write the failing tests**

```ts
it('a parsed and a built node of one kind name the same member functions', () => {
	for (const storage of ['object', 'arena'] as const) {
		const parsed = parsedNodeOf(storage, Kind.WherePredicate);
		const built = builtNodeOf(storage, Kind.WherePredicate);
		for (const key of MEMBER_KEYS) expect(parsed[key]).toBe(built[key]);
	}
});
```

`MEMBER_KEYS` is the kind's accessors, `$render`, `toString`, `$engine`, `$equals`, `$with` and `$trivia`. `$query` and `$snapshot` are left out, since they are `undefined` on a built node.

- [x] **Step 2: Run it to verify it fails**

Run: `pnpm exec vitest run packages/rust/tests/one-member-set.test.ts`
Expected: FAIL for `'object'`: each member is a different function object. `'arena'` passes already.

- [x] **Step 3: Implement and regenerate**

Run: `pnpm run regen:all`.

- [ ] **Step 4: Run the tests, the gates and the paired-refs run**

Expected: PASS; rows and bytes unchanged; arena rows unchanged; object storage's heap per node read, and its accessor read time, reported against Task 2's head.

- [ ] **Step 5: Commit, Codex, PR**

```bash
git commit -m "feat(objects): an object node names its kind's members, parsed and built alike"
```

### Task 4: A view after its record's release or its chunk's free

The maintainer, 2026-12-01: "Tombstone + flag check". It lands in the one PR for Tasks 2–6, after Tasks 2 and 3, which it does not depend on.

This task owns what an arena view does once what it names is gone (the maintainer, 2026-12-01, approving one owner), in three cases:
- **Released, chunk live:** the released bit in the record header; every read refuses.
- **Chunk freed:** the chunk's words view is detached before its memory goes, so a read through a view of it refuses and never reads freed memory. The arena plan's review item 7 points here. Arena plan Task 12 still makes the engine the one owner of chunk memory, and its `freeing_a_chunk_detaches_every_view_first` test pins the detach.
- **Chunk number reused:** the native writer hands a freed chunk's number out again once every number has been used (`ArenaChunks::number`, `count.rs` `seal_check`, and the native test `a_sealed_chunk_left_with_nothing_live_is_freed_and_its_number_comes_back_last`). `nodeEquals` compares the view's chunk words object (`$words`) as well as its address, so a view kept past its chunk's free is never `$equals` the record now at that address. The cost is one load, on the `$equals` path only.

**Files:**
- Modify: the native release (`release_held`, where a record's count reaches zero and its header word is already loaded): set the released bit in that word.
- Modify: the record header layouts (built and parsed) and their JS readers (`headerKind` and its peers), which mask the bit out of the kind.
- Modify: `packages/codegen/src/emitters/wrap.ts` (`emitRecordHandle`) and `packages/codegen/src/emitters/record-construction.ts`, and `packages/common/src/record-view.ts` (`parsedLeaf`): every arena accessor and leaf text read refuses when the arena's waiting-release flag is set (crossing first) or its record's header word has the bit, with the released-arena message.
- Modify: `packages/common/src/equals.ts` (`nodeEquals`): two arena views are equal only when their `$words` are the same object as well as their addresses.
- Test: `packages/rust/tests/released-reads.test.ts` (new)

**Interfaces:**
- Produces: one bit of each record header, above the kind, flag and layout fields, meaning released. The kind readers never return it.

- [x] **Step 1: Find the bit, and check the `$words` premise.** Name the free bit in the built header (above kind, flag and layout codes) and in the parsed header (above `PARSED_KIND_BITS`), and what the parsed header's upper bits hold today. Confirm that nothing reuses a released record's words inside a live chunk. Confirm that every arena view, parsed and built, carries its chunk's words object (`RecordHandle.$words` is typed `ChunkWords | undefined`), and that a reused chunk number gets a new one. Stop and report if any of these fails. If the `$words` premise fails, cost a generation per chunk for the maintainer before any code.
- [x] **Step 2: Write the failing tests, arena storage, with a second tree holding the chunk live**

```ts
it('a child accessor of a released root refuses', ...);          // fn.body() after root[Symbol.dispose]()
it('a leaf text read of a released root refuses', ...);           // fn.name().$text()
it('a read in the same job as the release refuses', ...);         // no await between dispose and read
it('a record still held elsewhere keeps answering', ...);         // a built root holding the child
it('a view kept past its chunk\'s free refuses', ...);              // the last holder released, the chunk freed
it('a stale view is not $equals the record at its reused address', ...); // how to force the reuse is the builder's call
```

- [x] **Step 3: Run them to verify they fail** (`fn.body()` and `$text()` answer today).
- [x] **Step 4: Implement and regenerate** (`pnpm run regen:all`).
- [ ] **Step 5: Gates, `cargo test` for the release, and the paired-refs run.** The per-accessor cost (one header-word load, the flag load, a mask and a branch) is reported per arena row against master; any row slower on any CPU stops for brainstorm.
- [ ] **Step 6: Commit, Codex, PR.**

### Task 5: A parsed cell is one word

**Status:** built in #1351 (`f0c9efaf3`, and `72453628f` for the template decode ceiling of 39 the user granted), gated on ARM64 at `72453628f`, 2026-12-06. Its slower parsed acquire (×1.14–1.22) and Rust edit (×1.027) the user ruled a planned trade, 2026-12-06; the widened arena-over-object acquire gap continues as work from master.

Its spec is `docs/superpowers/specs/2026-11-17-read-without-fixed-token-rows-design.md` § The one-word parsed cell, that spec's stage two ("Two stages, rows first", 2026-11-17); stage one is the token-rows plan (`docs/superpowers/plans/2026-11-17-read-without-fixed-token-rows.md`), merged at `d4d9caeae`. `PARITY` and `CENSUS` below are the commands that plan's File map defines. The maintainer, 2026-12-01, choosing it as the record dedup's first piece: fewer words per node first, then one source per fact. The rest of the dedup is specified after this lands and is measured.

**The cell word.** The low two bits of every parsed cell name its form. A child or a unit is the built cell's word, bit for bit ("it would be whatever matches built nodes"), so `Cell::decode_built` and `decodeBuiltCell` read it. A parsed cell never marks changed edges, so the two bits a built cell keeps for them are free.

| low bits | form | the bits above them | what it reads from what it names | the built cell |
|---|---|---|---|---|
| 0 | absent, a unit, or a child | a built cell's address: 0 for absent; in chunk 0 a unit's kind, `BLANK_UNIT` for the blank arm; else a record | a child's kind, from its header | the same word (`CellWord::of`, `CellWord::unit`) |
| 1 | a leaf | its row: 1 for its holder's own node, else two past the word its entry starts at in the holder's run | its kind and span, from that row; row 1's from the holder's side record `AT` | names its leaf entry, which holds its kind and text |
| 2 | a unit that is or holds `MISSING` | its row | its kind, from that row | none: a built unit has no row |
| 3 | captured text | its length; the slot's second word holds its start | nothing | names its leaf entry |

A slot that can hold captured text is two words. Every other slot, and every list item, is one. A kind's parsed slot offsets then equal its built ones up to its first slot that can hold text.

**Ruled by the maintainer, 2026-12-01:**
- A leaf cell is as close to a built cell as one word allows ("Whatever makes it identical to a built cell"). It holds no kind, as a built leaf cell holds none, and names what holds its kind and span, as a built leaf cell names its entry. A child or a unit cell is the built cell's word bit for bit. A leaf cell cannot be: the built form that names a parsed leaf is a link record (`Cell::ReadLeaf`), which adds words to every leaf, and fewer words per node comes first. Its low two bits name its form where a built cell's mark changed edges.
- Captured text is `[len << 2 | 3, start]`: a start keeps all 32 bits, and the length takes 30.
- A row and a record address each take 30 bits, as a built cell's address does (`CellWord::of`). A larger one is refused by name when the read writes it, as a row past its field is today (`CellShape::pack`).

**Ruled by the maintainer at the gate, 2026-12-06 ("Planned trade; fix from master next"):**
- Arena's parsed acquire, ×1.14–1.22 over master's arena on every grammar (paired run 47596845162, ARM64 Neoverse-N2), is a planned trade for what the one-word cell saves: deep-read words down 18 to 21%, and unread arena memory down 12 to 17%.
- Rust's edit, ×1.027 [1.005, 1.042] on the same run, is ruled with it ("Rule it with acquire").
- The arena-over-object acquire gap it widens is the next PR's work from master, with the other master gaps (§ Tasks 2–6 land as one PR).

**Files:**
- Modify `rust/crates/sittir-core/src/arena/cell.rs`: `Cell::encode_parsed`, `Cell::decode_parsed`, `CellShape::{pack, unpack, payload_start}`, `parsed_tag`, `PARSED_FORMS`, `parsed_record`, `parsed_cell_walk`; and the shared fixture `arena/cell-forms.json`.
- Modify the callers of `Cell::decode_parsed` and `Cell::encode_parsed` (Infigraph, master `0874ccef3`): `arena/hydrate.rs` (`Hydration::cell`, `Hydration::list`), `arena/run_nodes.rs` (`Walk::holds_unit`, `Walk::listed_into`, `Walk::slot_edge`), `arena/view.rs` (`RecordCtx::slot_cell`, `RecordCtx::item_cell`), `arena/site.rs` (`parsed_cell`, `visit_row_sites`).
- Modify `packages/common/src/record-cell.ts` (`decodeParsedCell`, `parsedRecord`, `packed`), `record-view.ts` (`slotCell`, `recordSlots`, `parsedLeaf`), `built-arena.ts` (`Arena::#parsedCellAt`).
- Modify `packages/codegen/src/emitters/record-layout.ts`: `FORM_WORDS.node` goes from 3 to 1, and `parsedWidth` adds no tag word.
- Regenerate every grammar package and native crate (`gen --all`); nothing generated is edited by hand.
- Test: `cell.rs`'s tests, `packages/rust/tests/record-cell.test.ts`, new `rust/crates/sittir-parity-tests/tests/one_word_cell.rs`, and the parity tests that decode cells: `stage_one_parity.rs` (`cells_of`, `holder_of`), `named_render.rs` (`leaf_of`, `spliced_string`), `render_table.rs` (`rebuilt_record`, `lists_of`), `read_census.rs` (`count_cell`).

**Interfaces:**
- Consumes: stage one's run, where a row names the word its entry starts at (token-rows plan Task 10); `RunEntry::Row { facts, span, inner }` (`side.rs`); `CellWord` and `Cell::decode_built` (`cell.rs`); `decodeBuiltCell` (`built-arena.ts`).
- Produces: `Cell` keeps its variants and their fields. The decoders take what a header or row read needs, as `decode_built` and `decodeBuiltCell` take the arena: `Cell::decode_parsed(words: &[u32], shape: CellShape, holder: Address, arena: &dyn ArenaRead, bits: u32) -> Result<Cell, ArenaError>` and `decodeParsedCell(records: RecordWords, holder: number, words: ArrayLike<number>, at: number, forms: number): RecordCell`. Step 1 can replace this with a decoder that leaves the span to a caller holding the run; the ruled form is the one built.
- `parsedWidth(forms)` is 2 for a slot whose forms hold text, else 1.
- No public item changes. If `CellFormat` (`cellFormatOf`) changes shape, Step 1 names it; it is not reachable through `createEngine` (not checked).

- [x] **Step 1: Measure, and choose.** The census (`read_census.rs` and `analyze.mjs`, kept) gains four columns per grammar and corpus: the largest row, the largest record address, the longest captured string, and the leaf and `MISSING` unit cells whose kind differs from their row's (name which kind the cell holds: `NodeFacts::kind` or `display()`). `CENSUS` on every census corpus, then put in the PR body:
  - each bound against its 30 bits, with the grammar's kind bits beside it;
  - the kind column, which must be 0 everywhere;
  - per call site above, whether it already holds the holder's run, and the work each read adds: a child's header word, a leaf's side-record `RUN` word and row words, and in JavaScript whether `parsedLeaf` reads its span eagerly (its coordinate's `$span`) or only for `$text`;
  - how a leaf cell names its row: by its arena address, as a built cell names its entry, so the row is read without the holder's side record and its `RUN` word; or by the word it starts at in the holder's run plus 2, as today. Keep the word in the holder's run, as the arena spec rules. Measure the arena address beside it, and name each reader that needs the holder-relative number (a link record's row, a `NodeId`, the census), for the maintainer to weigh at the merge question.

  A bound a corpus exceeds, or a kind that differs, stops the task. Otherwise the decoder's interface is prototype's choice, with each read it adds in the PR body, and the work goes on.
- [x] **Step 2: Write the failing tests.**
  - `cell-forms.json`'s parsed section is rewritten in the new words. It gains the arena those words name: a record's header, and a holder whose side record's run holds a row. It holds one entry of each form: absent (`0`), child (`at << 2`), unit (`kind << 2`), blank arm (`BLANK_UNIT << 2`), leaf at row 1, leaf at row `r` (`r << 2 | 1`), `MISSING` unit (`r << 2 | 2`), and text (`[len << 2 | 3, start]`). Both `every_parsed_form_is_written_and_read_as_the_shared_fixture_holds_it` and `record-cell.test.ts` read it, and each asserts the decoded `Cell` and the re-encoded words.
  - `a_parsed_child_or_unit_cell_is_the_built_cell`: each child and unit entry's word equals `CellWord::of(at, ChangedEdges::default())` or `CellWord::unit(kind)`, and `Cell::decode_built` of it equals `Cell::decode_parsed` of it.
  - `a_parsed_child_naming_an_error_record_is_refused`: a child cell naming a record whose header kind is `ERROR` or blank decodes to `Err`, as `parsed_record` refuses it today.
  - `a_row_or_address_past_thirty_bits_is_refused`: row `1 << 30` encodes to `Err(ArenaError::Unwritable(..))` naming the row, and `(1 << 30) - 1` round-trips. This replaces `a_parsed_cell_packs_its_kind_beside_a_row_and_refuses_one_past_the_bits_left`.
  - `captured_text_keeps_its_start_whole`: a span of length 3 starting at `u32::MAX - 4` round-trips.
  - `one_word_cell.rs`, `every_parsed_cell_is_one_word`: over `read_fixtures`, every record's slot widths are 1, or 2 for a slot whose forms hold text, and every list run's item width is 1.
  - Tests that pin three-word cells change by design: `a_value_its_slot_does_not_hold_is_refused` ("a node takes three words") and `a_list_reads_its_run_of_item_cells_back` (width 3). Each is shown to pin the old width before its expectation changes (working standard 4).
- [x] **Step 3: Run them.** Run `cargo test -p sittir-core --no-default-features --features arena arena::cell`, then `cargo test -p sittir-parity-tests --no-default-features --features arena --test one_word_cell`, then `pnpm vitest run packages/rust/tests/record-cell.test.ts`. Expected: FAIL, since cells are three words and a tagged slot opens with a word of its own.
- [x] **Step 4: Implement** the ruled form: the encoder, both decoders, the callers, `parsedWidth`, then regenerate.
- [x] **Step 5: Run and commit.** Run Step 3's commands, then `PARITY`. Expected: PASS, with no stage-one parity expectation changed. Commit: `feat(core): a parsed cell is one word`.
- [x] **Step 6: Run the gates** once on its PR's head, as token-rows plan Task 10 Step 5 lists them, each result reported as numbers:
  - the three-way verification (working standard 5): every validation row unchanged;
  - read words, from `CENSUS` on every corpus as a share of today beside the spec's "stage two" column, each row's lowest in bold. Expected: at or under that column, plus each read's own side record as token-rows plan Task 10's Status measured it;
  - ratchets: the `deep_read_words` pins lowered to the new counts, and the lock-free census at or under its ceilings;
  - timings, from CI's paired run on the arm and x64 runners, per grammar, feature over master's arena for parse, render and edit and the leaf-text reread row, and arena over object. An arena row slower than master's on either CPU holds the landing unless it is fixed or ruled a planned trade-off. Such a row comes to brainstorm as words saved against time;
  - for the record-dedup spec: per grammar, the number of kinds whose parsed slot offsets equal their built ones (`recordLayoutOf`'s `word` and `built`), in the PR body.

  A failed gate stops the task and is reported with its numbers. Nothing is reverted to pass a gate.
- [x] **Step 7: Mark the plan.** Tick this task and set its Status line and the plan's.

### Task 6: A link record holds only what its node can't give back

**Status:** built in #1351 (`85e47d629`) as the five-word link the maintainer ruled, 2026-12-06. Codex's findings are fixed there (`85ae7259a`), with the site split by shift and mask, which brings linked acquire to master's or under. Its gates pass with every validation row unchanged, and paired runs 47653166604 and 47674655844 measured it. The user ruled, 2026-12-06, that the Rust long-list render (about +1%, the same reads per item as master, cause not found) and Rust parsed query (above master in two of four runs) are part of the one-word-cell trade, and continue as work from master.

The maintainer, 2026-12-01, on a brief from Codex, reopens the arena spec's "The link record stays 8 words". The ownership and identity rulings around the link stay. The maintainer placed the task here, made sittir-prototype its executor, and named the `$set` spec (`docs/superpowers/specs/2026-11-26-set-in-place-design.md`, Proposed) as the text-reference work to reconcile with.

**The link today** (master `304e4a833`):
- `BuiltWriter::link` (`arena/built_write.rs`) and `BuiltImage::link` (`arena/built_image.rs`) write `[kind | LINK, 0, holder, slot word, item, 0, start, end]`. The built cell naming the link is one more word.
- `cell.rs::linked` refuses words 1 and 5 unless they are 0. `count.rs::release_held` reads the holder at word 2. JavaScript reads the words at fixed offsets (`built-arena.ts`, the `linkedLeaf` decode).
- `NodeId::packed_site` already holds the slot word and item in one word, `NodeId::of_packed` reads them back, and the codec hands JavaScript `NODE_ID_HOLDER_BITS`, `NODE_ID_WORD_BITS` and `NODE_ID_ITEM_BITS`.
- `LINK_WORDS`'s doc comment describes an older layout ("tree, row, subtree end"); this task corrects it.

**The candidates:**

| link | words | what it stops storing |
|---|---|---|
| three words | `[kind \| LINK, holder, packed site]` | the side word, the empty word, the slot word and item apart, and the span |
| four words | `[kind \| LINK, 0, holder, packed site]` | the same, but keeps the side word the record header has |
| five words (ruled) | `[kind \| LINK, holder, packed site, start, end]` | the side word, the empty word, and the slot word and item apart |

The four-word link is taken only for a correctness, speed or implementation advantage Step 1 shows. No field stays to keep an old offset.

**Ruled by the maintainer, 2026-12-06 ("5 words, span kept").** The link is `[kind | LINK, holder, packed site, start, end]`, in place of the three words Step 1 set as its default. The rule that a link keeps a span only when the target can't give it back gains one stated exception: a link keeps a span the target gives back when recovering it costs more than the two words that keep it. Prototype measured where the span comes from, local macOS arm:

| the span | what it costs |
|---|---|
| recovered at decode | render preparation 50 chunk lookups a built record, against its ceiling of 27 (`PREPARE_LOOKUPS_A_BUILT_RECORD`); linked acquire ×1.13–1.23 |
| recovered at first text | first text ×2.36–2.67; reread ×1.22–1.29 |
| kept in the link | **every row at head's speed** |

Step 6's theory is then five words: 20 bytes, not 32, or 24, not 36, with its cell, before allocation overhead.

**Rulings that stay:**
- Parsed and built records share one arena and one address space.
- A link holds its holder's record, so a linked leaf survives the release of its original parsed root.
- A JavaScript view holds no count of its own on a record.
- Changed edges are the referencing site's, held in its cell.
- Source offsets stay relative to the original source, which never changes.
- A replacement range over the source still applies when linked content is rendered.
- No edited flag on an ancestor, and nothing that propagates one.
- `$with` builds as it does today.
- A navigation row is reached in constant time: no scan, no table per render, and no tree-sitter tree kept.

**Not in this task:**
- `$set` itself.
- Two placements sharing one link, until a placement's own state is kept apart from the link's address.
- A separate source-map table or a new storage form, unless the code shows one is needed.
- A span as a string-pool entry. The read census measured it and set it aside (arena plan, Task 6d's notes); it comes back only with new evidence.

**Files:**
- Modify `rust/crates/sittir-core/src/arena/cell.rs` (`LINK_WORDS`, `linked`), `arena/built_write.rs` (`BuiltWriter::link`), `arena/built_image.rs` (`BuiltImage::link`), `arena/count.rs` (`release_held`), `arena/view.rs` (`RecordCtx::linked`, `linked_leaf_place`), `napi_engine.rs` (`LINK_RECORD_WORDS`).
- Modify `packages/common/src/built-arena.ts` (the link decode, `Arena::linkedLeaf`) and `record-cell.ts` (`RecordCodecConstants`, the `linkedLeaf` cell).
- Test: `rust/crates/sittir-parity-tests/tests/arena_tree_lifetime.rs` (`a_link_record_takes_eight_words`), `arena/cell-forms.json` (the built section's link entry and `linkWords`), `count.rs` (`a_released_link_record_drops_its_count_of_its_holder_s_record`), `read_census.rs` (the `link_records` tally), `packages/rust/tests/record-cell.test.ts`, and the tests in Step 2.
- Step 1 lists every other reader, writer, validator and release path it finds, generated code included.

**Interfaces:**
- Consumes: `NodeId::{packed_site, of_packed, site, address}` (`types.rs`), and Task 5's `Cell::decode_parsed` only where a link reads its kind from its holder's cell at its site. A link keeps its span, so it recovers none.
- Produces: `LINK_WORDS` at the ruled five words, and the JavaScript constant with it. `Cell::ReadLeaf` keeps its fields (`kind`, `at`, `name`, `span`, `changed`). Its `span` is the link's own `start` and `end`; its `kind` is read from the holder where Step 1 shows the target gives it back.
- Public items: Step 1 says whether the addon's `LINK_RECORD_WORDS` export counts as public. It is in the native typings, not reachable through `createEngine` (not checked).

- [x] **Step 1: Audit, and choose.** Put in the PR body:
  1. every reader, writer, validator and release path of a link record, Rust and TypeScript, generated code included, each by file and symbol;
  2. whether a stored span ever differs from the one recovered through the link's `NodeId`. Check aliases, restamped kinds, envelope content that shares its holder's own row, zero-width nodes and captured text, on every parity fixture and census corpus;
  3. whether the header's kind is always the target's. Where it differs (an alias's display kind, a restamped kind), say what the link must keep so a node's `$type` stays as it is;
  4. whether a link needs the record header's second word, or only ordinary records do;
  5. whether render preparation uses a link's address as the identity of one placement (`linked_leaf_place`), and so whether two placements of one leaf must keep two links;
  6. what the `$set` spec would need a link to keep: node identity, provenance, and replacement ranges over the source. Say whether a text reference could stand in for the link without losing any of them or raising the words, and if so, present it before a separate format;
  7. the comparison of the three-word link, the four-word link and any text-reference alternative, measured where it can be, with a recommendation;
  8. the arena spec amendment, as text, replacing "The link record stays 8 words" and the engine-dylib spec's three mentions.

  A span or kind the target can't give back stays in the link, and the PR body names each case. The link is the five words ruled above, which keep the span the target gives back. Brainstorm commits the spec amendment to master once the maintainer rules on it at the merge question.
- [x] **Step 2: Write the failing tests.**
  - Codec parity: `cell-forms.json`'s link entry in the ruled words, read by both `every_built_form_is_decoded_as_the_shared_fixture_holds_it` and `record-cell.test.ts`.
  - The width: `a_link_record_takes_eight_words` becomes `a_link_record_takes_<n>_words`, asserting `LINK_WORDS` and the JavaScript constant.
  - `a_linked_alias_or_restamped_leaf_keeps_its_type`: `$type` and the render as today.
  - `a_link_to_content_with_no_record_keeps_its_holders_span`, written only if a parsed node takes the JavaScript writer's link with no site: none of the paired corpora's 10,976 parsed records does (Step 1, item 3).
  - `a_link_keeps_the_kind_and_span_its_holder_gives`: on every fixture, each link gives back the kind, span and name it was written with, and they are its holder's cell's.
  - `a_linked_leaf_outlives_its_roots_release`, and `placing_and_releasing_one_leaf_twice_keeps_its_counts`.
  - `trivia_and_a_replacement_range_render_at_a_linked_leaf`.
  - `a_wide_list_of_linked_leaves_renders_in_linear_run_decodes`: reversed, and interleaved from two sources, as token-rows plan Task 10's `a_rebuilt_list_renders_in_linear_run_decodes` counts.
  - `a_malformed_link_or_a_link_to_a_released_address_is_refused`, naming what it refuses.
- [x] **Step 3: Run them.** Run `cargo test -p sittir-core --no-default-features --features arena arena::`, then `cargo test -p sittir-parity-tests --no-default-features --features arena --test arena_tree_lifetime`, then `pnpm vitest run packages/rust/tests/record-cell.test.ts`. Expected: FAIL on the width and the decoders.
- [x] **Step 4: Implement** the ruled link in the writers, both decoders and release.
- [x] **Step 5: Run and commit.** Run Step 3's commands and the storage-parity and render-validation suites. Expected: PASS. Commit: `feat(core): a link record holds only what its node can't give back`.
- [x] **Step 6: Gates and measurements.** Run the Global Constraints' gates, then measure against master, each as numbers, keeping theoretical savings apart from measured ones. The theory: a three-word link takes 12 bytes, not 32, or 16, not 36, with its cell, before allocation overhead.
  - link words, and allocation overhead per link;
  - total arena memory on the paired run's edit workloads;
  - construction, render and release time;
  - run-entry decodes (`RUN_ENTRIES_DECODED`);
  - wide rebuilt lists.

  An arena row slower than master's on any CI CPU stops for brainstorm.
- [x] **Step 7: Commit, Codex, PR.** The PR body lists the limitations that remain.
