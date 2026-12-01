# One View per Kind Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A parsed node is the same view as a built one: no registry, equality by address through `$equals`, a built leaf that is plain data until it is placed, and object storage's members written once per kind.

**Architecture:** Arena storage's record views are already a plain literal of the record's position and shared per-kind functions; what still sets a parsed view apart is the registry (`packages/common/src/identity.ts`), which Task 1 removes in both storages, with `$equals` in its place. Task 2 makes a leaf builder return its kind, text, `$render` and `$engine` only, with a view and its members made when the placed leaf is read; `$with` and `$trivia` stay objects. Task 3 moves object storage's wraps and builders from per-node closures to per-kind shared functions.

**Tech Stack:** TypeScript (ESM, `.ts` imports), the codegen emitters, vitest, `tsrs`, oxlint, the paired-refs CI run.

**Spec:** `docs/superpowers/specs/2026-12-01-one-view-per-kind-design.md` (approved by the maintainer 2026-12-01).

**Status:** not started. Executor: sittir-prototype, inline, in its one worktree (`scratchpad/wt-arena-crossing`), one branch per task cut from master after the previous task merges. The paused `perf/strong-wrapper-registry` branch (`76f45dea5`) is not merged; Task 1 takes from it the parts named below. Deleting that branch is the maintainer's call. The record-dedup cleanup follows this plan, under its own spec.

## Global Constraints

- Generated outputs (`packages/{rust,python,typescript,regex,scm}/src/*`, `.sittir/*`, `rust/crates/sittir-*/src/*`) are never hand-edited: change the emitter, then `pnpm run regen:all`.
- Three-way verification before every commit that changes what is read, rendered or validated: targeted probes of each case; `pnpm run validate:native` then `pnpm run validate:history`, numbers compared across every grammar; `pnpm test`, with any new failure isolated by a WIP commit and `git switch --detach <base>`, never a stash.
- Gates before each PR: `pnpm run type-check`, `pnpm run lint`, `pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`, `pnpm test`, the validation rows unchanged, rendered bytes unchanged.
- Performance: no arena row of the paired-refs run slower than master's on any CI CPU; arena memory below object storage's on every row. Every review finding's fix names the path it touches and what it adds there; a success-path addition comes to brainstorm before it is taken.
- Public API changes are API rows in the PR body, with before and after: `$equals`, `===` across routes no longer holding for parsed nodes, and an arena built child read through its root no longer `===` its builder's node (Task 1); a leaf builder's result having no `$trivia`, and trivia written only through a placed leaf (Task 2).
- Hand-written source under `packages/common/src`, `packages/codegen/src`, `packages/tools/src` and `packages/types/src` carries no explanatory comments; each new or moved exported declaration gets its glossary entry in `docs/glossary/` in the same PR. A declaration reachable through the engine (`$equals`, a leaf builder's result) carries JSDoc with its usage contract.
- No spec, plan, PR or task numbers in docs or comments; no new jargon. A `$`-prefixed key is public; a field the literal declares for a member's own use is a symbol key.
- Each PR: a Codex adversarial review under the end condition before it opens, opened unarmed with the Owner line, merged only on the maintainer's word.

## Review Focus

1. `$equals` between a node and a node whose record was released: it compares addresses without reading either record, so it answers rather than refusing. Test: Task 1, Step 1.
2. An alias envelope and its own content: not `$equals` in either storage, and each one object along its own route. Test: Task 1, Step 1.
3. A `$with` draft of a parsed object-storage node: built, so not `$equals` its source, whatever coordinate fields it copied. Test: Task 1, Step 1.
4. One built node placed into two built roots (arena storage shares the record): a read through each root is `$equals` the other and the builder's node, and a read through one holder twice is one object. Test: Task 1, Step 1.
5. One leaf literal placed in two holders, then trivia written through the leaf read from one of them: the other placement's render is unchanged. Test: Task 2, Step 1.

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

- [ ] **Step 1: Write the tests, both storages (option values `'object'` and `'arena'`), in `packages/rust/tests/identity.test.ts`, and the alias case in `packages/typescript/tests/alias-envelope-identity.test.ts`**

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

- [ ] **Step 2: Run them to verify which fail**

Run: `pnpm exec vitest run packages/rust/tests/identity.test.ts packages/typescript/tests/alias-envelope-identity.test.ts packages/common/tests/identity.test.ts`
Expected: FAIL with `$equals is not a function` for every `$equals` test. The never-released, release-refusal, `$errors` and `$query` tests pass already: they are guards.

- [ ] **Step 3: Census of the tests that assert `===` across routes**

Search (Infigraph `search`, `regex=true`) the identity tests: `packages/{rust,python,typescript}/tests/*identity*.test.ts` (including `built-holder-identity`, `coordinate-engine-identity`, `tree-identity-and-verbatim`, each grammar's `leaf-alias-read-identity`, python's `accessor-identity`), `packages/tools/tests/cross-grammar-coordinate-identity.test.ts`, and `packages/common/tests/`. List each `toBe` that compares two routes to one node, or a built child against its builder's node in arena storage, and change it to `$equals`; a comparison within one route keeps `toBe`. Cite the spec's rulings in the commit message, since this reverses the typed-reader ruling that identity is `===`.

- [ ] **Step 4: Find each arena leaf view's address fields**

For `parsedLeaf` and `linkedLeaf` views, name the own fields that give the leaf's holder, item and word, so `nodeEquals` reads them without a record read. If a view lacks one, report it before adding a field: that is a per-leaf memory cost.

- [ ] **Step 5: Implement and regenerate**

Remove every call to `wrapRegistered`, `registered` and `register`, and delete `identity.ts`. Nothing seeds a holder's cache at build. Carry `releaseHandle`'s `$cache` clear. Add `nodeEquals` and name it in every literal the emitters write. Run: `pnpm run regen:all`.

- [ ] **Step 6: Run the tests and the gates**

Expected: PASS; validation rows and rendered bytes unchanged.

- [ ] **Step 7: The paired-refs run**

Add two rows, reported and not gated: a tree parsed and held unread, and the never-released probe (every corpus file parsed and read, dropped without release, retained after a forced collection, both storages). Run the paired-refs run against master. Report every arena ÷ object ratio with its CPU, and object storage's query cost (a query result is now a native read the registry used to skip).

- [ ] **Step 8: Commit, Codex, PR**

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

- [ ] **Step 1: Write the failing tests, both storages**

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

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run packages/rust/tests/plain-leaves.test.ts`
Expected: FAIL: the builder's result has `$trivia` and a site list.

- [ ] **Step 3: Census of the tests and call sites that write trivia on a built leaf before placement, or rely on a write reaching every placement**

List each by file. Each is rewritten to write through the placed leaf, read from its holder. Cite the spec's rulings 4 and 5 in the commit message.

- [ ] **Step 4: Implement and regenerate**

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

- [ ] **Step 1: Write the failing tests**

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

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm exec vitest run packages/rust/tests/one-member-set.test.ts`
Expected: FAIL for `'object'`: each member is a different function object. `'arena'` passes already.

- [ ] **Step 3: Implement and regenerate**

Run: `pnpm run regen:all`.

- [ ] **Step 4: Run the tests, the gates and the paired-refs run**

Expected: PASS; rows and bytes unchanged; arena rows unchanged; object storage's heap per node read, and its accessor read time, reported against Task 2's head.

- [ ] **Step 5: Commit, Codex, PR**

```bash
git commit -m "feat(objects): an object node names its kind's members, parsed and built alike"
```

### Task 4: A view after its record's release or its chunk's free

The maintainer, 2026-12-01: "Tombstone + flag check". Its own PR, after Task 1 merges, independent of Tasks 2 and 3.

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

- [ ] **Step 1: Find the bit, and check the `$words` premise.** Name the free bit in the built header (above kind, flag and layout codes) and in the parsed header (above `PARSED_KIND_BITS`), and what the parsed header's upper bits hold today. Confirm that nothing reuses a released record's words inside a live chunk. Confirm that every arena view, parsed and built, carries its chunk's words object (`RecordHandle.$words` is typed `ChunkWords | undefined`), and that a reused chunk number gets a new one. Stop and report if any of these fails. If the `$words` premise fails, cost a generation per chunk for the maintainer before any code.
- [ ] **Step 2: Write the failing tests, arena storage, with a second tree holding the chunk live**

```ts
it('a child accessor of a released root refuses', ...);          // fn.body() after root[Symbol.dispose]()
it('a leaf text read of a released root refuses', ...);           // fn.name().$text()
it('a read in the same job as the release refuses', ...);         // no await between dispose and read
it('a record still held elsewhere keeps answering', ...);         // a built root holding the child
it('a view kept past its chunk\'s free refuses', ...);              // the last holder released, the chunk freed
it('a stale view is not $equals the record at its reused address', ...); // how to force the reuse is the builder's call
```

- [ ] **Step 3: Run them to verify they fail** (`fn.body()` and `$text()` answer today).
- [ ] **Step 4: Implement and regenerate** (`pnpm run regen:all`).
- [ ] **Step 5: Gates, `cargo test` for the release, and the paired-refs run.** The per-accessor cost (one header-word load, the flag load, a mask and a branch) is reported per arena row against master; any row slower on any CPU stops for brainstorm.
- [ ] **Step 6: Commit, Codex, PR.**
