# One View per Kind Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A parsed node is the same view as a built one: no registry, equality by address through `$equals`, `$with()` and `$trivia()` as methods, and object storage's members written once per kind.

**Architecture:** Arena storage's record views are already a plain literal of the record's position and shared per-kind functions; what still sets a parsed view apart is the registry (`packages/common/src/identity.ts`), which Task 1 removes in both storages, with `$equals` in its place. Task 2 turns `$with` and `$trivia`, the only members still made per node, into methods that make their object on first call. Task 3 moves object storage's wraps and builders from per-node closures to the same per-kind shared functions.

**Tech Stack:** TypeScript (ESM, `.ts` imports), the codegen emitters, vitest, `tsrs`, oxlint, the paired-refs CI run.

**Spec:** `docs/superpowers/specs/2026-12-01-one-view-per-kind-design.md` (approved by the maintainer 2026-12-01).

**Status:** not started. Executor: sittir-prototype, inline, in its one worktree (`scratchpad/wt-arena-crossing`), one branch per task cut from master after the previous task merges. The paused `perf/strong-wrapper-registry` branch (`76f45dea5`) is not merged; Task 1 may take its tests (the parse-and-dispose loop, the split collect fixture) by cherry-pick. Deleting that branch is the maintainer's call. The record-dedup cleanup follows this plan, under its own spec.

## Global Constraints

- Generated outputs (`packages/{rust,python,typescript,regex,scm}/src/*`, `.sittir/*`, `rust/crates/sittir-*/src/*`) are never hand-edited: change the emitter, then `pnpm run regen:all`.
- Three-way verification before every commit that changes what is read, rendered or validated: targeted probes of each case; `pnpm run validate:native` then `pnpm run validate:history`, numbers compared across every grammar; `pnpm test`, with any new failure isolated by a WIP commit and `git switch --detach <base>`, never a stash.
- Gates before each PR: `pnpm run type-check`, `pnpm run lint`, `pnpm exec tsx packages/cli/src/cli.ts tool glossary-keys`, `pnpm test`, the validation rows unchanged, rendered bytes unchanged.
- Performance: no arena row of the paired-refs run slower than master's on any CI CPU; arena memory below object storage's on every row. Every review finding's fix names the path it touches and what it adds there; a success-path addition comes to brainstorm before it is taken.
- Public API changes are API rows in the PR body, with before and after: `$equals` (Task 1), `===` across routes no longer holding for parsed nodes (Task 1), `$with()` and `$trivia()` (Task 2).
- Hand-written source under `packages/common/src`, `packages/codegen/src`, `packages/tools/src` and `packages/types/src` carries no explanatory comments; each new exported declaration gets its glossary entry in `docs/glossary/` in the same PR. A declaration reachable through the engine (`$equals`, `$with()`, `$trivia()`) carries JSDoc with its usage contract.
- No spec, plan, PR or task numbers in docs or comments; no new jargon. A `$`-prefixed key is public; a field the literal declares for a member's own use is a symbol key.
- Each PR: a Codex adversarial review under the end condition before it opens, opened unarmed with the Owner line, merged only on the maintainer's word.

## Review Focus

1. `$equals` between a node and a node whose record was released: it compares addresses without reading either record, so it answers rather than refusing. Test: Task 1, Step 1.
2. An alias envelope and its own content: they share a parser node, are not `$equals`, and each stays one object along its own route. Test: Task 1, Step 1.
3. One built node placed into two built roots (arena storage shares the record): a read through each root is `$equals` the other and the builder's node, and a read through one holder twice is one object. Test: Task 1, Step 1.
4. A tree never released and dropped by the caller: none of its views survives a forced collection, in either storage. Test: Task 1, Step 1.
5. `$with()` called twice on one node, and a `$with().slot(...)` chain on a draft: one object per node across calls, and a node that never calls it holds none. Test: Task 2, Step 1.

---

### Task 1: No registry; identity by holder; `$equals`

**Files:**
- Delete: `packages/common/src/identity.ts` (`registries`, `register`, `registered`, `wrapRegistered`, `keyOf`), once nothing imports it.
- Modify: `packages/common/src/utils.ts` (`hydrateWith`: drop the `registered` lookup; `childSlot`, `childItems`: wrap without registering)
- Modify: `packages/common/src/built-arena.ts` (`#readView`, `linkedLeaf`, `node`, `named`: wrap through `#wrap` alone, as `#view` does)
- Modify: `packages/common/src/create-engine.ts` (the object parse root: `$errors` set on the root, no registration)
- Modify: `packages/common/src/query.ts` (`entryOfCoordinate`: a new view per result)
- Create: `packages/common/src/equals.ts` (`nodeEquals`)
- Modify: `packages/codegen/src/emitters/node-members.ts` and `packages/codegen/src/emitters/wrap.ts` (every node literal and record view names `$equals: nodeEquals`)
- Modify: `packages/types/src/node-surface.ts` (`$equals` on every node surface)
- Modify: `docs/superpowers/specs/2026-10-01-shared-arena-design.md` (the "A read handle holds nothing" bullet: no weak hold, identity by holder, equality by address), in the same PR
- Test: `packages/common/tests/identity.test.ts`, `packages/common/tests/fixtures/registry-collect.mts`, `packages/{rust,python,typescript}/tests/*identity*.test.ts`, `packages/rust/tests/built-exemplars.test.ts`, `packages/typescript/tests/alias-envelope-identity.test.ts`

**Interfaces:**
- Produces: `export function nodeEquals(this: object, other: unknown): boolean` in `packages/common/src/equals.ts`. True when `other` is a node of the same engine with the same address and role: in arena storage the `NodeId` (a record's address, or a leaf's holder, item and word) and the role (`node` or `aliasContent`); in object storage a parsed node's tree and row and role, and a built node's own object. It reads no record and allocates nothing.
- Produces: `readonly $equals: (other: unknown) => boolean` on every node surface type in `node-surface.ts`.

- [ ] **Step 1: Write the failing tests, both storages, in `packages/rust/tests/identity.test.ts` (and the python and typescript identity files where the shape exists)**

```ts
it('a query result and an accessor read of one node are $equals, not necessarily ===', () => {
	const root = engine.parse(source);
	const viaQuery = root.$query().$descendants.ofType(Kind.FunctionItem)[0]!;
	const viaAccessor = root.items()[0]!;
	expect(viaQuery.$equals(viaAccessor)).toBe(true);
	expect(viaQuery.$equals(root.items()[1])).toBe(false);
});
it('a slot read twice through one holder is one object, parsed and built', ...);           // === both times
it('a built child read through its root is the node its builder returned', ...);           // === while held
it('one built node in two built roots reads $equals through each root', ...);
it('an alias envelope and its own content are not $equals', ...);                          // typescript alias-envelope fixture
it('$equals answers for a released node without reading it', ...);                         // arena: release, then compare
it('a tree never released keeps no view after its caller drops it', ...);                  // --expose-gc, both storages
it('a parsed root keeps its $errors with no registration', ...);
it('a read through an arena view after its record is released refuses; an object read after dispose works', ...);
it('$query on a built node refuses as it does today', ...);
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run packages/rust/tests/identity.test.ts packages/common/tests/identity.test.ts`
Expected: FAIL: `$equals is not a function`; the never-released test keeps views (strong registry absent, weak `WeakRef` targets pinned); the built child read through its root is a new object in arena storage.

- [ ] **Step 3: Census of the tests that assert `===` across routes**

Run: Infigraph `search` with `regex=true` for `toBe\(` beside `$query` or a second accessor route in `packages/*/tests` and `packages/common/tests`. List each, and change it to `$equals` only where it compares two routes to one node; a test comparing within one route keeps `toBe`. The change follows the spec's ruling 3, which reverses the typed-reader ruling that identity is `===`; cite it in the commit message.

- [ ] **Step 4: Implement**

Remove every call to `wrapRegistered`, `registered` and `register`, and delete `identity.ts`. A builder's child stays the object the builder was given: the holder's cache is seeded with it when the holder is built, in both storages. Add `nodeEquals` and name it in every literal the emitters write. Regenerate: `pnpm run regen:all`.

- [ ] **Step 5: Run the tests and the gates**

Run: `pnpm exec vitest run packages/rust/tests/identity.test.ts packages/common/tests/identity.test.ts`, then the Global Constraints' gates.
Expected: PASS; validation rows and rendered bytes unchanged.

- [ ] **Step 6: The paired-refs run**

Add two rows, reported and not gated: a tree parsed and held unread, and the never-released probe (every corpus file parsed and read, dropped without release, retained after a forced collection, both storages). Run the paired-refs run against master. Report every arena ÷ object ratio with its CPU, and the object rows' query cost (a query result is now a native read the registry used to skip).

- [ ] **Step 7: Commit, Codex, PR**

```bash
git add packages/common packages/codegen/src/emitters packages/types/src docs/glossary docs/superpowers/specs/2026-10-01-shared-arena-design.md packages/*/tests packages/*/src
git commit -m "feat(identity): a parsed node is held by its holder like a built one; \$equals compares addresses"
```

The PR body carries the API rows (`$equals`; `===` across routes), the census of Step 3, and the paired-run table.

### Task 2: `$with()` and `$trivia()` are methods

**Files:**
- Modify: `packages/codegen/src/emitters/node-members.ts` (`withLines`, `builtWithLines`, `OBJECT_TRIVIA`, `receivedMembers`), `packages/codegen/src/emitters/wrap.ts` (the record views' `$with` and `$trivia` objects), `packages/codegen/src/emitters/factories.ts`
- Modify: `packages/common/src` (where `RECEIVER` lives: two symbol keys, `WITH` and `TRIVIA`, and the shared `withOf` and `triviaOf` functions)
- Modify: `packages/types/src/node-surface.ts` (`$with` and `$trivia` become methods returning today's object types)
- Modify: every hand-written `.$with.` and `.$trivia.` call site in `packages/*/src` that is not generated, `packages/*/tests`, `tests/`, `examples/`, and the docs that show the API
- Test: `packages/rust/tests/with-trivia-methods.test.ts` (new)

**Interfaces:**
- Consumes: Task 1's literals (no registry).
- Produces: `export const WITH: unique symbol`, `export const TRIVIA: unique symbol`; `export function withOf(this: object): object` and `export function triviaOf(this: object): object`, which make the kind's setter or trivia object on first call, store it at `this[WITH]` or `this[TRIVIA]`, and return the stored object after. Every literal declares `[WITH]: undefined` and `[TRIVIA]: undefined` and names `$with: withOf, $trivia: triviaOf`.

- [ ] **Step 1: Write the failing tests, both storages**

```ts
it('$with() returns one object per node across calls', () => {
	expect(node.$with()).toBe(node.$with());
});
it('a node that never calls $with() or $trivia() holds neither', () => {
	expect(node[WITH]).toBeUndefined();
	expect(node[TRIVIA]).toBeUndefined();
});
it('a $with() draft chains as $with did', ...);            // node.$with().left(x).$with().bounds(y) renders as today's chain
it('$trivia().leading reads what $trivia.leading read', ...);
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm exec vitest run packages/rust/tests/with-trivia-methods.test.ts`
Expected: FAIL: `node.$with is not a function`.

- [ ] **Step 3: Census of call sites**

Count every `.$with.`, `.$with[` and `.$trivia.` in hand-written code, tests, examples and docs, by file, and put the counts in the commit message. Generated sites change with the emitters.

- [ ] **Step 4: Implement, regenerate, convert the call sites**

Run: `pnpm run regen:all`, then convert the census's sites.

- [ ] **Step 5: Run the tests, the gates and the paired-refs run**

Expected: PASS; rows and bytes unchanged; per-node heap untouched below Task 1's for the same read, reported per grammar.

- [ ] **Step 6: Commit, Codex, PR**

```bash
git commit -m "feat(node): \$with() and \$trivia() make their object on first call"
```

The PR body carries the API rows (`$with.` → `$with().`, `$trivia.` → `$trivia().`) with before and after.

### Task 3: Object storage's members are written once per kind

**Files:**
- Modify: `packages/codegen/src/emitters/node-members.ts` (`nodeMemberParts`, `accessorRead`, `sharedSetterLines`): members become per-kind functions reading `this` (its own fields, `[HANDLE]`, `[READ_TREE]`), named by the literal; no arrow or method is written in a literal.
- Modify: `packages/codegen/src/emitters/wrap.ts` (object wraps) and `packages/codegen/src/emitters/factories.ts` (object builders), which take those parts.
- Test: `packages/rust/tests/one-member-set.test.ts` (new); `packages/codegen/src/emitters/__tests__/no-attached-members.test.ts` (extended: no closure in a node literal of `wrap.ts` or `factories/objects.ts`)

**Interfaces:**
- Consumes: Task 1's `nodeEquals`, Task 2's `withOf` and `triviaOf`.
- Produces: for each kind, one set of member functions shared by its object wrap and its object builder.

- [ ] **Step 1: Write the failing tests**

```ts
it('a parsed and a built node of one kind have the same own keys and the same member functions', () => {
	for (const storage of ['objects', 'records'] as const) {
		const parsed = parsedNodeOf(storage, Kind.WherePredicate);
		const built = builtNodeOf(storage, Kind.WherePredicate);
		expect(Object.keys(parsed).sort()).toEqual(Object.keys(built).sort());
		for (const key of MEMBER_KEYS) expect(parsed[key]).toBe(built[key]);
	}
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm exec vitest run packages/rust/tests/one-member-set.test.ts`
Expected: FAIL for `objects`: each member is a different function object. `records` passes already.

- [ ] **Step 3: Implement and regenerate**

Run: `pnpm run regen:all`.

- [ ] **Step 4: Run the tests, the gates and the paired-refs run**

Expected: PASS; rows and bytes unchanged; object storage's heap per node read reported against Task 2's.

- [ ] **Step 5: Commit, Codex, PR**

```bash
git commit -m "feat(objects): an object node names its kind's members, parsed and built alike"
```
