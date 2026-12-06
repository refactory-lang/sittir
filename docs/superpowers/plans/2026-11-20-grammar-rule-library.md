# Grammar Rule Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (the sittir-engine-api peer executes inline; no subagents in this repo). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A shared library of grammar rules, organized by construct and written in the names the bindings converge on, which sittir grammars adopt as written in place of their own reauthorings.

**Architecture:** First every claimed kind takes its converged name in the parser (the generated grammar bindings write `rename` entries). Then a seed report over six grammars proposes the constructs grammars spell alike. Then a library package holds hand-written rules; a grammar adopts one by naming it, and the generated bindings layer applies it last, in bound names, with its path as that kind's claim.

**Tech Stack:** the tree-sitter grammar DSL and sittir's authoring DSL (`packages/codegen/src/dsl`), the bindings generator (`packages/codegen/src/bindings`), the inventory (`packages/tools/src/inventory`), vitest, the native validators.

**Spec:** [docs/superpowers/specs/2026-11-20-grammar-rule-library-design.md](../specs/2026-11-20-grammar-rule-library-design.md). Read it before this plan; it is the authority.

**Status:** Task 1 done (04ae9ea4f); Task 1b done, Steps 1 to 8, the refusal of a build no arm admits included (117e8f4, 7641804). Task 1d: Part A done (the turbofish 472e9d0d8, the split dfc49d493); Part B done in two commits (go 46fb923e6, java dd01c8553); Part C done (16b86abcb, 68ac91bb3, C#'s 937029595), and master a3e558cd0 merged at 1e325315c. Measured at 3fd21631e; the 8 vocabulary extensions, Go's variadic variance, Java's labels and the Fits gap go to the Go/Java follow-up (the user's rulings, 2026-12-03). Branch `feat/rule-library` (4e7dede2e: `author/csharp-fields` merged onto the body branch at e77b09679), worktree `scratchpad/wt-rule-library`. Master merged in at 5f0aec078 (master 8458775cb); the merge moves no row against the branch. Before any PR from the branch to master:
- **Ceilings.** Done at 646d3c1c9: the next-join commit lowers python's `read-render-parse-folded-mismatch`, `built-render-parse-ast-mismatch`, `built-render-parse-error`, `read-render-parse-ast-mismatch` and `read-render-parse-error` to 0, so `diagnostic-ceilings.json` equals master's. 42ebe60be's f-string corpus entry had raised them, under the raise-and-lower rule. The same commit raises rust's default-diff ratchet 743 → 745 by the maintainer's grant (2026-11-30): two idiomatic-corpus empty closures now render `| |`, as the spacing-writer spec rules.
- **The branch's 17 failing tests are green.** Done at 150f0a0c7: the full suite has no failure. They failed at 41c8f401c with the same error:
  - C# `implicit_array_creation_expression`'s commas (4): green with the keyword count (00b2ba53b, acceb5619, 27436921d).
  - C# `interpolated_string_expression` (4): green on the branch merged with master 8458775cb; wip/csharp-interpolated-start stays parked (Step 7).
  - Stale `dist` (9): done at 1f01a29db, then superseded by master's c07cc3cef and bd703ce99 (taken at the merge b3449ee4b). The test setup's workspace build stopped at the first package that failed, so the stable grammars tested old builds. Now a failed build stops the run unless `SITTIR_SKIP_TS_BUILD=1`, so no test runs against a stale `dist`. Step 8's workspace type-check 0 closes the rest.
  - At 646d3c1c9 the eight C# tests remain: the commas and interpolated-string groups above. Both are generator defects: the commas take the keyword-count spec's build, and the interpolated strings take the partition chain for arms that share no slot, with an arm's required slots written ungated.
- **Rust's closure and borrow misreads** (the maintainer, 2026-11-30, "Take (b), park the rest"). `break` is reauthored as a misread (e6d7cb0b4), witnessed by `break -1`, `break |x| x` and `break (1)`; the misreads judge admits a derived form when the witness names both readings, and `reauthor-witness.test.ts` checks each against upstream's parser and the grammar's own. Not covered until an empty closure has a shape sittir can express (it comes back after the branch reaches master, with API rows):
  - seven closure misreads (`return || 1`, `yield || 1`, `break || 1`, `break 'a || 1`, `.. || 1`, `0.. || 1`, `if a {} || 1`), which need `||` as one empty-parameter token: an arm on `closure_parameters` mints a kind enrich won't leave alone, an alias over the token and the node is a mixed display, and fixed `||` with `parameters` absent makes the emitter throw in `_let_chain` ("share a partition group but render differently", reached only by that edit);
  - the `0..` closure arm, which enrich lifts into new kinds;
  - five borrow misreads (`&&x` after a keyword), whose only parse-side fix reads every `&&x` as one reference;
  - `m!{a} || b;`, a statement then a closure in rustc, binary here as upstream.
  An empty closure renders `| |` (spacing-writer spec), and rust's default-diff ratchet is 745 by the maintainer's grant.

**Order (the maintainer, 2026-11-22):** generator defects come first: slot-claimed choices that lose an arm's fixed text, then C#'s join seam and the other stops whose root is in codegen. A repair that only authors one of the four grammars' layers is parked, and a test only that repair would clear stays a named failure (brainstorm's call). The token-seam tables are one such repair: the C, C#, Go and Java layers declare no seam, so a rebuilt node takes the token-seam spec's default space (`return 1 ;`, `@ A`), which is valid and not yet the language's style. Inside a string that space would change the value, so it is not left to those tables: the seam rule on `fix/portable-text-seams` (`3d2ef4d1b`) writes no seam beside a list that admits no extras, in every grammar, and a guard test over each generated grammar keeps that true. It rebuilds Java's and Go's `""` exactly on a scratch merge with this branch. Merging it here conflicts in `render-rules.ts` and the glossary: `collectGaps` takes `slotByRuleId.get(kind)?.get(id)` and `withTokenSeams` takes `seamNameOf(x, kind, config)`, and `-X theirs` takes the second silently wrong and crashes `gen`. C#'s string pins wait on its `gen`, which halts at `418d03d88`. Task 2 starts once the vocabulary is settled, meaning the body branch has no pending path change and this branch has merged it, because a bound name derives from its path. The seed report covers six grammars; C# joins when it has bindings.

**A list whose first element the parser doesn't label takes the list's field there** (brainstorm's call, 2026-11-23). Java's `provides A with B, C` is one list in the language's grammar, and upstream labels only its later names. Link folds them into `provider`, so reading any `provides` directive throws. Enrich gives the head position the list's field, so the label reaches the parser and the read is `provider: [B, C]`, with no layer edit and no change to the builder.

**C#, Go and Java land on master, unstable** (the maintainer, 2026-11-23: "You can land those on master", "The extra grammars - just mark them unstable"). `feat/rule-library` tracks 168 files for them: `packages/csharp` 24, `packages/go` 63, `packages/java` 68 and `rust/crates/sittir-java` 13. None of the three `package.json` files sets `"sittir": { "stable": true }`, so they are already outside `stableGrammars()`.

**C stays out of this PR and waits for the directive research** (the spec, "C waits for research into preprocessor directives"; how its files leave is brainstorm's call, 2026-11-23). No enum comma exception is built.

- Its 51 files and uncommitted layer edits are kept, in this order: commit the edits on `feat/rule-library`, create and push `author/c-directives` at that commit, then remove `packages/c` in the next commit. `gen --all` reads every package, so C can't stay in the tree while it halts.
- `author/c-directives` holds C's settled layer work: `_empty_declaration`'s one visible kind (without it `gen` halts on the eight lists that hold that item), `preproc_defined`'s variants, `update_expression`'s `prefix` and `postfix` variants, and `concatenated_string`'s one ordered `elements` list (the maintainer, 2026-11-23: "1. Yes 2. Okay 3. Okay").
- A generator fix C found stays on this branch. A test that reads C by name moves to a grammar on this branch or a fixture, and one only C can show moves with C.
- The seed report keeps C, read from that branch. How it reaches bound names there is settled when Task 2 starts.

That alone does not keep master green. CI's "Regenerate every grammar" step runs `gen --all` and a drift check over `allGrammars()`, the test sweeps that read `allGrammars()` include them, and `rust/crates/*` puts each generated crate in the cargo workspace. So before this branch's PR:

- C#'s `gen` runs to the end. At `418d03d88` it halts with `slot-choice-text-lost` on 4 slots and writes no files. Its `yield_statement` is a generator fix. The others take up their layers for these kinds alone (brainstorm's call, 2026-11-23): `_parameter_array` becomes one visible kind, and `switch_statement` names every arm as a variant and adds no node level, as `call_expression` does.
- Two more kinds halt `gen` past those, and their layers are taken up too (the maintainer, 2026-11-23: "1. Yes 2. Okay 3. Okay"). C#'s `real_literal` names its digit parts as python's are: `integer`, `fraction`, `marker`, `exponent_sign`, `exponent`. C#'s `type_parameter_constraint` keeps `struct`, `notnull` and `unmanaged` through variants, and adds no node level by the group-seating spec's "Shape 2": `class`, `struct`, `notnull` and `unmanaged` are variants, and the `constructor_constraint` and `type` arms share the blank default variant, `type_parameter_constraint_default`, so the parent becomes a supertype. A variant on those two arms alone leaves the parent in place, and a slot holding only the fixed words is ruled out ("It only has to look like a slot in the portable layer"). This waits for the default variant's branch.
- A simplification is removed rather than given an exception (the maintainer, 2026-11-23: "if the bugs are the result of simplifications in the compiler, perhaps the best approach is to eliminate the simplification vs. adding an exception to the simplification"). A bare literal beside an arm with text stops being slot content, so `yield_statement`'s `break` is fixed text written when `expression` is absent, and the two exceptions for it go. That shape is in 0 kinds of the five stable grammars, C# 8 and C 1. Each of C#'s eight is listed with its before and after, and one whose forms can't be told apart by the slot's presence stops.
- Merging master brings its arm-typed configs to the generated portable build, which then passes a possibly undefined value to a required slot (typescript 28 sites, python 2). The config types stay as they are. Design fixes the emitter on its branch, against the default variant's `binaryExpression`, and this branch takes it by merge (brainstorm's call, 2026-11-23). An arm-crossing setter that clears a list slot writes `undefined` where the slot's empty form belongs (Go's `field_declaration`, Java's `cast_expression`); that is a generator fix on this branch.
- Each grammar's generated files are the output of the PR's head.
- The grammar shape files and census rows are committed, which clears the 14 tests they were holding as named failures.
- Any other repair that only authors one of the four layers stays parked, since an unstable grammar makes no promise about its style.

**`gen` refuses a claim on a path the vocabulary doesn't declare** (brainstorm's call, 2026-11-23, from the bindings spec: "A name that resolves to nothing the vocabulary declares is a diagnostic"). It runs the inventory's existing check, not a second copy. A routed slot the vocabulary doesn't declare is the same diagnostic but only warns while Java (150) and Go (72) hold such slots, since their bindings are parked. Typescript, rust and python stay at zero. Also parked: Go's `expression.call` claim captures no members, so a Go call reads as `{ $path }` and its build throws.

**A slot-claimed choice that would lose an arm's fixed text is found at assemble and refused at emit** (brainstorm's call, 2026-11-22). Assemble stamps the kind, and emission halts on the stamp and reports it together with the other emit halts, so a compile that only reads the model still succeeds and `gen` can't get past it. A layer can't expect this refusal. A run that allows its code by name emits anyway, as the test that bootstraps an upstream grammar does, because no entry can floor it. An arm of several fixed tokens counts as fixed text even when the slot's value spells them, because nothing shows a read joins them into that one value: upstream Go's `channel_type` is refused, and Go's layer already names its three arms as variants. That refusal is the generator's fix. A kind it refuses stays refused until its layer is taken up, which landing C#, Go and Java now does for their kinds. The kinds known so far are C#'s `switch_statement`, `parameter_list` and `bracketed_parameter_list`. C#'s `yield_statement` is refused too unless the existing kind gate can write its `return`.

**Built modifiers take the grammar's order** (the user, 2026-12-05: "A", then "Seq for rust only", then hoist the sequence "on to the object it modifies"). Flags are a set, so the order of a structure's `$flags` never changes a build. In a seq, each modifier is its own slot, written in the seq's order. Rust's function modifiers move onto the function as a seq in rustc's order, under `accepts-invalid-syntax`, and the `function_modifiers` kind and its `functionModifiers` builder go, an API row. That rides this PR as Task 1c, with the builder-exclusions spec's "Order" as the rule. Java's modifiers become a permutation phrase on each declaration, in their own PR (`docs/superpowers/specs/2026-12-05-permutation-phrase-design.md`). The build table's place stamp is not built, since that PR would remove it (brainstorm's call, 2026-12-05, from standard 2). Until then java's four field paths are built by the interpreter only, in `$flags` order.

**Tooling this branch takes in place.** These are the user's narrow exceptions to the 2026-12-04 rule that a tooling change waits for a PR of its own, numbered as the go/java plan's Status counts them. Each lands as its own red-first commit. The row or step named holds the detail, and a sha is given where it had landed by 46fb923e6.
1. A claim the bindings mint into an alias yields its build arm to the mint (2026-12-04, Q6; the go/java plan's Task 3 Step 4). 5b2d3ae1f.
2. The witness judge admits a `read` equal to `kind` when upstream's parse of the witness holds more nodes of that kind than the branch's (2026-12-04, C10 (A); the vocabulary-names plan's C10 row).
3. The routes split one list by its items' kind, for python's construct pattern (2026-12-05, H17 (B); the H17 row).
4. A list member whose holder node is absent reads as absent (2026-12-05; the C1 row).
5. A spelled route to a claimed kind reads that kind as it reads everywhere, as a one-item list when the member is a list (2026-12-05; the C18 row, and the go/java plan's G20).
6. Text seats as the leaf kind each candidate arm declares (2026-12-05; the H17 row). 16 replaces it for the struct pattern pair it was granted for.
7. The only-item build: a list slot whose routes each hold one node builds a one-item list through the route its item's kind takes, and refuses any other length (2026-12-05; the go/java plan's Status, and the C1 row). aa21c3591.
8. Every fixed-text kind builds as its kind id, and its read mode stays ("Split the check", 2026-12-05; the C18 row). d6bdb7532.
9. A quoted word in a claim resolves only among unnamed tokens ("Follow tree-sitter's rule", 2026-12-05; the C18 row). d9b650cf9.
10. An arm admitted only in slots of its own path's kinds is no root candidate, so python's `statement.if` builds standalone through `if_statement` (2026-12-05, C1's root pick; the go/java plan's Status).
11. A nested route excludes its sibling routes' kinds, as a slot route does, so typescript's explicit else-if line is the only-item route ("Follow the spec", 2026-12-05; the C1 row).
12. A copy keeps its authored variant labels and re-derives its automatic ones at its own site (2026-12-05, C4's copy labels; the go/java plan's Status). 6a669d22b.
13. A registered option doesn't tell a form from its siblings, so the portable build's distinguishing slots leave it out (2026-12-05, the `using` commit's finding; the go/java plan's Status). 92a9a4ab7.
14. When two shared arms fit a path, the arm whose slots include the others' builds at the root (2026-12-05, C4; the go/java plan's Status). c40e191f0.
15. A base path's read type leaves out what a refinement's selector takes from the same kind (2026-12-05, C4; the go/java plan's Status). 659047911.
16. The list given picks a struct pattern's form (2026-12-05; Task 1d Part A). Two changes ride it: `lastPickOf` tests a last arm whose presence test requires a slot its kind leaves optional, and one stamped fact names the slots a refusal needs, in both builds (Part A, Step 4).
17. `hidden-terminal-nonliteral` is one of `alias-shape`'s provoking codes (2026-12-05; Task 1d Part C, Steps 1 and 2).
18. A one-value slot whose kind-taking seats all sit in an optional member of their container, each taking a kind that isn't a text leaf (the model's `textLeaf`), leaves the presence test's `required` (2026-12-06). 33531ebcf, narrowed by c6376e4ac: a seat that takes a text leaf reads `''` when its member holds nothing, so its slot is never absent. Go's `type.object` is the only path that changes, so `struct{}` builds; rust's doc comments keep `$value` required, and no API row follows. The `emptyContainer` stamp was set aside: on a list route it means an absent slot leaves the container out.
19. Enrich's hoist mints no visible-group display over the grammar's word, so C#'s `identifier_token` goes and its enriched stage raises `hidden-terminal-nonliteral` on `identifier` (2026-12-06, "Approve the removal"; Task 1d Part C, Step 3).

**Tooling that rides another ruling.** These are fixes brainstorm approved on the branch, each on the basis named, not grants from the user:
- 3f895e06f: an arm's spelled tests claim the values they name, so no other arm builds them. A Codex review found it on this branch (java's qualified `super`, and rust's `self` and typescript's `this` receivers), and it was fixed where found (2026-12-04).
- 95f93a933: a member-less path's input refuses a primitive at the root. It is a base defect master shares, which brainstorm ruled fixed on this branch rather than filed (2026-12-05).
- e559e1920: a path picked by its text takes that text at the root, so the generated build builds it (brainstorm's ruling, 2026-12-05). Its API rows go to the user in the branch's merge question, as its commit message lists them: 14 new generated root functions (rust 8, typescript 4, java 2), and 10 root inputs widened to take the text their read gives (typescript 6, python 3, rust 1).
- 7023fd1a8: the preset guard splits, so a keyword preset several holders deep builds through the holders' builders, and a refusal names the step's fact (`stepFactOf`) (brainstorm's ruling, 2026-12-05).

## Global Constraints

- A library rule is used as written: no translation, no edit, no per-language variant.
- The goal is correct lexing and parsing per the language's grammar productions, lexical and syntactic; early errors stay out of the parser. Parsing as upstream does is not a measure.
- A library rule's correctness is evidenced by witnesses citing the language's productions and by the language's compiler as judge (`tsc`, `rustc`, CPython `compile()`; the grammar-over-acceptance census's `judges.mts`).
- Moving one of our reauthorings into the library unchanged leaves every generated output byte-identical.
- Kind renames reach the parser; a rename onto an existing kind is a merge and is refused.
- `boundKindName` is the naming contract; the vocabulary is the one source of a path's slots and flags.
- The grammar runs twice: everything a grammar imports, the library included, is erasable TypeScript in plain tree-sitter syntax.
- No fork pins, and a scanner upstream ships is not edited. A grammar may add a scanner (the spec's Constraints). Every authored rule declares its cause, with witnesses where the cause takes them.
- Generated outputs are never hand-edited. Ratchets only tighten. No new terms; "library rule" is the word.
- Three-way verification before every commit that can change what the pipeline reads, renders, parses or validates: targeted probes, `sittir validate history` across every grammar with numbers compared, the full suite plus the cargo workspace (`cargo test --workspace --no-default-features --features sittir-parity-tests/arena` as well).
- Every API change runs by the user through brainstorm, except a binding-driven rename, which is listed with the PR's public changes. No merges without the user's word.

## Review Focus

1. **Two kinds bound to one path.** typescript's statement `lexical_declaration` and its `for` header's `for_initializer_let_const_kind` both read as `declaration.variable`; one bound name can't hold both. Expected: the header kind's missing terminator option tells it apart, so it is not merged: it keeps its base name, the derivation lists it among the claimed kinds not merged, and both read as the path (portable spec, "A path is defined by its slots and flags"). The `for` header kinds' branch pins this, stacked on the body PR; this branch merges it before Task 2, and Task 2 keeps its test passing once kind renames reach the parser. The `for…in` head's `for_declaration_let_const_kind` has the terminator option, so no missing member tells it apart: Task 2's known risk.
2. **The start rule.** Each grammar's start rule binds to `file` (`program`, `source_file`, `module`), and `applyRename` refuses to rename a start rule. Expected: never skipped silently; Task 2 stops for a ruling.
3. **A library rule that names a part a grammar lacks** (a hidden helper such as `_expressions`). Expected: adoption refused, naming the kind. Pinned in Task 5.
4. **A `bindings.scm` claim or member capture on an adopted kind.** Expected: refused, naming the capture. Pinned in Task 5.
5. **Corpus expectations in upstream names.** Upstream corpus files name upstream kinds; once kinds are renamed in the parser, a validator that compares a parse with a corpus tree must read it through `baseNamesOf`. Expected: no validation row moves from the rename alone. Pinned in Task 3.

---

### Task 1: The branch and the four merged grammars

**Files:**
- Modify: `packages/{c,csharp,go,java}/` (regenerated outputs only, plus their `grammar.sittir.ts` where a layer fix is needed)
- Modify: whatever registers a grammar with the tools on master (`packages/tools/src/languages.ts` on the 11-06 branch; find its successor with Infigraph)

- [x] **Step 1:** Brainstorm creates the worktree (`git worktree add scratchpad/wt-rule-library feat/rule-library`). Push the branch by literal sha: `git push origin "4e7dede2e…:refs/heads/feat/rule-library"` (full sha from `git rev-parse`). `pnpm install`.
- [x] **Step 2:** Regenerate each of the four: `pnpm exec tsx packages/cli/src/cli.ts gen --grammar <g> --all --output packages/<g>/src`. Where a grammar fails, use the sittir-new-grammar skill to tell a layer fix (make it) from a generator defect (don't fix here; list it).
- [x] **Step 3:** Verify: typescript, rust and python generated outputs are byte-identical to e77b09679 except `grammar.bindings.ts`'s hash; `sittir validate history` moves 0 rows for them; workspace type-check is 0 or every error is in a listed blocked grammar.
- [x] **Step 4:** Commit the regenerated grammars (pathspec). Send brainstorm: which generate, each failure, the four grammars' validation counts.

Result (8f68332cb, 04ae9ea4f): typescript, rust and python byte-identical but for the hash; `validate history` 954 rows, +0 −0. Layer fixes made: the probe features' bare names, the four layers drop `name:`, C, Go and C# accept their collect-slots shape diagnostics in `expectDiagnostics` (accepted: an authored field would change the shapes the seed report compares), Go's radix claims name the lifted radix kinds. Java's increment/decrement claims were dropped to avoid `layer-not-enrich-fixpoint`; that defect is fixed in Task 1b and the claims come back. None of the four generates a native addon; the generator defects are Task 1b.

### Task 1b: The four grammars generate

C's items in this task are not done on this branch. Its layer items go with `author/c-directives`, and a generator fix it found stays here (§ C stays out of this PR).

The seed report needs every grammar's node model and binding facts, so the generator defects the four grammars found are fixed here, at the root, each as its own commit with a unit test on the smallest grammar that reproduces it. Each fix leaves typescript, rust and python byte-identical (but for the hash) and `validate history` at +0 −0.

- [x] **Step 1: C.** render-options names an edge arm site's kind `alignof___keyword`, which has no kind id, and throws raw. The arm's kind comes from its stamped kind id; a missing one is a diagnostic naming the site, never a raw throw.
- [x] **Step 2: Java.** The interior guard writes `[^bfnrts'\"\\]` into a `u`-flag RegExp, where `\"` is invalid. The guard escapes a character class for the flags it is compiled with.
- [x] **Step 3: C#.** The join-seams `solvePrev` queue exceeds the maximum array length. It has a visited set; the queue is long because every scope in a cycle of through-edges holds its own copy of the same pairs (C#: 261k scopes, 236 cycles), and with the cycles condensed per component, as `solveLex` does, C# still runs out of heap because each scope materialises the union of its callees. The fix is a representation change, with no limit raised: first find whether the consumers (`concrete`, `sightingsOf`, `solvePrevCosts`) need every scope's end-prev or only those under a seam; then a component holds its own pairs and references to the components it depends on, and only a consumer materialises a union. The condensation lands with that change, not alone, since alone it slows typescript's generation from 32.6 s to 40.4 s. Typescript's `join-seams.json` stays byte-identical and its generation no slower than today's; pin it with a test. Progress: the per-scope sharing landed (c5fb8a701; only callees under a seam need a full end-prev; typescript 30 s → 23 s, 4.14 → 3.20 GB). Compact step tables bring typescript to 18 s and 2.87 GB, but C# still exceeds the default heap. A heap snapshot finds no retainer outside the closure and its seams (the 5 GB that seemed to stay live was the probe's): the peak is their own data during derive, mostly Map and Set tables, a sighting's witness closures and a lead's slot closures. The compact tables land, measured as live data at the peak plus external memory (about 6.2 GB against 7.0 GB at HEAD; the raw peak is the probe's 20 GB heap letting garbage gather). Then a sighting's witness becomes data and a lead resolves through the table without a closure, each its own commit and measured the same way; walk entries become typed arrays only if C# still exceeds the default heap after both. Done: C# derives its join seams within Node's default heap (64b857380, 438bb1f78) and generates, so walk entries stay as they are.
- [x] **Step 4: Go's addon.** `\0` is written as `"\u0000"` in Rust strings, and token-interior structuring names a flag `_`. Rust string literals escape through one function; a flag's name comes from its slot. Go's dropped-token stops are not the template defect implement's template-placement branch fixes: merged into this branch, it cleared none of them. They are sorted with Java's under Step 7.
- [x] **Step 5: Java's fixpoint.** Restore the increment/decrement claims and fix the `layer-not-enrich-fixpoint` they hit.
- [x] **Step 6: Go's generated portable `build.ts`.** Its 434 type errors are in design's emitter. Send design the error classes, one minimal example each; design fixes them on the body branch, and this branch merges it. First, Java, Go and C stop binding `expression_statement` to `statement.expression`, a path the vocabulary doesn't have, and unwrap it to its expression as typescript, rust and python do (brainstorm's call, 2026-11-23). What stays red after that one line per grammar is what design gets: done as `ec7c7f812`, leaving Java 5 and Go 433. Merging the body branch clears 429 of Go's and needs this branch's Java, Go and C bindings renamed to the moved paths (23, 14 and 5 captures); `gen`'s refusal proves none is left. One emitter defect followed, done on master as `e7c30a630`: a number arm whose numeric parts have no names (Go's float, `content` and `content2`) takes no `$value`, and its read carries the parsed node instead of a number it can't rebuild (brainstorm's call, 2026-11-23); `1.5` had read as `$value: 1` and rebuilt as `.1`. A read may normalize a number's spelling, never its value. The map-fit errors (Go 18, Java 67) wait on vocabulary or binding rulings. Done: merged with master 8458775cb, Go's and Java's generated portable modules hold one type error each, a `Misfit` that waits on vocabulary rulings.
  - A read may normalize spelling, never value, on any literal (brainstorm's call, 2026-11-23). Go's `'\n'` read as `content: "n"` and rebuilt as `'n'` changed the value, so an escape arm whose slot can't tell it from a plain rune carries its node: the emitter stamps any arm whose slot admits a value an earlier arm of the path also takes, spelled with different fixed text. Java's hex floats (`0x1p3`) are parked: `literal.number.float` has no number arm, so the build refuses them and changes no value, and the repair is layer authoring.
- [x] **Step 7: Layer authoring where generation can't go on.** The `untagged-slot-ambiguous` stops are raised at emit, so no `expectDiagnostics` entry can carry them; where a grammar can't generate otherwise, its layer authors the fields, named as typescript, rust and python name the same slots (this narrows Task 1's "floor, don't author" to diagnostics that don't stop generation). Java's `scoped_type_identifier` takes `qualifier` and `name`; Java's `method_reference` takes `name` for the member it names, and if that doesn't clear both of its diagnostics, stop and report. C's `concatenated_string` fields every position of its three arms and the repeat `strings`, provided sittir reads them as one list; if not, stop and report. Go's seven separator-choosing lists declare `separator: preference(<newline kind>)`, gofmt's form. Go's `\n` and `\0` kind names (`source_file_text`, `null`) follow the existing naming (`<first holder>_text`; tree-sitter's own `NULL`), so they stay.
  - Java's fields are in (80fe7396c): `method_reference`'s one `name` clears both of its diagnostics. Java's next stop, `boundary-arm-unemittable` on `enum_body_declarations`' after-edge, is a generator defect of this task, fixed at the root with a test.
  - C's `concatenated_string`: with `strings` on every position, enrich still lifts arm 0 into its own kind (its leading symbol is the only one no sibling shares), and generation stops at `union-slot-mixed-row`. A choice whose every arm holds one and the same field adds items to one list slot; it is not a structure with several slots, so its arms are not minted. The mint's structured test counts distinct slots, not positions. If enrich sees the arms before the layer's fields reach them, report that ordering rather than working around it. Then check that the fixed prefix and the repeat read as one `strings` list; if not, stop and report. Result: enrich's clause hoist runs over upstream's body before the layer's field patches apply, so fielding the arms can't stop arm 0's mint. C keeps its floor and carries `concatenated_string` without the fields. The ordering is a known limit, taken up when a library rule or a stable grammar needs fields to merge arms.
  - Go's separators: upstream's newline terminator is the pattern `/\n/`, and a pattern has no fixed text to render. A pattern whose language is exactly one string is that fixed text, read from the existing token-interior analysis of a pattern, not a new regex check. Census first: how many patterns in the five stable grammars match exactly one string, and which generated outputs change; any change to typescript, rust or python comes to brainstorm with the census before it is committed. Done (9c28ab1a1): 3 single-string patterns in eight grammars, no stable output change, Go generates with newline separators. The two readings of a pattern's fixed text (`collectFixedLiteral` and the catalog's) become one. Upstream's `/\n/` reads a run of line breaks, because the extras' `\s` also matches `\n`; the Go and C# layers read `/\n+/`, and a separator's text is its literal or its pattern's one shortest text, derived once (70507a847).
  - The `dropped-token` stops in Java and Go, sorted by probe. Two are generator defects of this task, fixed at the root with a test each, after a census of the stable grammars for each shape (any stable output that moves comes to brainstorm, each shown to be a fix). Neither stop remains: Java and Go generate with no `dropped-token` stop at 150f0a0c7:
    - A choice whose arms put different text before the same slot drops that text: the kind-gated literals gate the text after a slot on the arm's kinds, not the text before it. It reaches Go's `var_spec` (`=`), Java's `wildcard_bounds` (`extends`) and `assert_statement` (`assert`, `;`). The text before a slot is gated as the text after it is, wherever no kind is admitted by two arms with different text.
    - A choice between an optional slot and fixed text drops the text: the literal fallback refuses an arm that comes back already gated on its slot. It reaches Java's `method_declaration` (a body, or `;` when it has none). The fallback takes such an arm's inner body.
  - The other four are names (the maintainer, 2026-11-20):
    - Java's `string_literal` splits into variants `line`, the default, and `text_block`, the JLS's term for `"""…"""`, each admitting its own fragments (a "Two variants" answer).
    - Go's `type_conversion_expression` and `special_argument_list_group` take a `trailing_comma` slot bound to the preference blank, as python's `for_in_clause` and rust's `last_match_arm` do ("Per-kind slot, both now"). If a list-level trailing-separator option is ruled later, the list kind moves onto it.
    - Go's embedded field reads its `*T` as the pointer type it is ("Pointer type", replacing the same day's "Flag `pointer`"): the layer reads the starred form as `pointer_type`, keeping the embedded field's limit to a type name, so `struct{ *T }` reads `{ type: type.pointer { type: T } }` as `var p *T` does, and `struct{ *[]int }` stays refused. No flag and no new name; the parser sees a `pointer_type` node there too. The DSL needs no change (the maintainer, 2026-11-21: "We don't need to change the dsl - it works as is", withdrawing the same day's "Copy may merge"; then "There is an enrich pass"). Both failed attempts were the enrich pass working as designed: its overload check (`unaliasOverloadedDisplays`) splits off any storage shown under a display that is a rule of its own, so a copy of the field's arm aliased to `pointer_type` was renamed to its own display, and an inline `seq` there needs a rule of its own. A merge the check leaves alone is a declared display family, and a copy shown as its own source declares one (`displayFamiliesOf`). So the starred form is a copy of `pointer_type` whose `type` is replaced by the field's own type choice (taken from the arm, not restated); the copy shows as `pointer_type` by default, and the family is `pointer_type` with its copy. The copy keeps its own low-level builder and type, `pointerTypeFieldDeclarationArm`, which is how an embedded `*T` is built, and the field's slot refuses `pointerType(…)` at compile time (the maintainer, 2026-11-21: "Keep the builder"). With one slot left, `field_declaration_arm` is a single-slot wrapper: it gains a top-level `fieldDeclarationArm(type)` builder, and `fieldDeclaration`'s `fieldDeclarationArm()` accessor returns the arm's `type` (the maintainer, 2026-11-21: "Accept"). The row's pins include the type error: the embedded field's `type` refuses a `pointer_type` built over `[]int` at compile time (the maintainer, 2026-11-21); whether today's types already give the slot the copy's shape is checked first; if they don't, the mechanism is proposed before it is built, with a census of the other slots that hold a copy shown as a kind it narrows.
  - C#'s layer authors five repairs, the one exception to parked layer repairs (the maintainer, 2026-11-24, "Yes"; spec 841820716). Each is its own commit; typescript's, rust's and python's outputs stay byte-identical; each new or renamed C# kind and each narrowed input goes to the library PR's public changes; C#'s type errors and failing node tests are counted after each.
    - Modifiers the compiler admits at most once each become flags in one legal order: `using` takes `static? unsafe?`; a lambda or anonymous method takes `static` and `async`, rebuilt as `static async`; a parameter takes `this`, `scoped` and one mode of `ref`, `ref readonly`, `out` and `in`, written `this scoped <mode>`. Done (c87b3dc41). A parameter also reads its mode before `this` (`ref this int x`), built in the one order (b0b5be9f1); the other-order rule takes a unit as a keyword beside the flags, as the spec says (6a7638d06), though the parameter's arms reach it as a flat slot order.
    - `new[,,]` and `typeof(D<,>)` (`type_argument_list_unbound`) hold the count of their commas, a count slot (the maintainer, 2026-11-24, replacing the list of empty positions; `specs/2026-11-24-keyword-count-design.md`, c011552a3). It changes what a record's cell holds and what a render writes, so it was to be built after `plans/2026-11-06-arena-trees-from-records.md` Task 6 landed on master. Built on this branch instead (brainstorm, 2026-12-02): 00b2ba53b counts a repeated keyword, acceb5619 a whole-rule repeat of one literal, 27436921d makes a count one value to every reader, and 150f0a0c7 checks a count crossing into the engine and keeps a repeat inside a token text. Python's `import_prefix` holds a count `dots` and `relative_import` holds it as `level` (the user's ruling, 2026-12-02); the portable relative import reads and builds `level` as a number.
    - `orderby` is a list of orderings: `_ordering` becomes a visible `ordering` kind, an expression with an optional direction, a spelling choice on one slot (`refine()`), not variants. `orderby a, b descending` reads `orderings: [{ expression: a }, { expression: b, direction: descending }]`. Done (353805573).
    - `interpolated_string_expression` and `recursive_pattern` are authored so a build with no contents is refused or renders its fixed text, whichever C#'s grammar requires. If `recursive_pattern` still stops at the `shared-slot-choice` partition, its arms go to brainstorm.
      - The interpolated string holds one `start` slot whose kind says which string it is, so a build from a start alone writes `$""` and one with no start is refused. It is parked at 561bf82b6 on `wip/csharp-interpolated-start`: a copy that holds its parse tree renders a regular or verbatim string without its contents, so C#'s read-render-parse and built-render-parse counts fall and 58 rows are new. That render reads the source layout, which `plans/2026-11-06-arena-trees-from-records.md` Task 6 replaces; once that lands, merge master, merge the side branch and rerun, and diagnose it then if the rows are still new. A census of all eight grammars found no other arm gated on a list that can be empty while the arm requires another slot, so the emitter keeps its gate.
      - `recursive_pattern` is authored as Roslyn models it: an optional type, then a positional clause with an optional property clause or a property clause alone, then an optional designation, keeping upstream's dynamic precedence. Done (046ffe0b8): the parser keeps upstream's arms, written out flat and fielded alike, and parses C#'s corpus as before. A build with neither clause still renders empty.
      - A build whose filled slots no arm admits is refused, as a build missing a required slot is (the exclusions spec, "A build no arm admits"). Census of the eight grammars' stamped choices: C# 4 of 14, Rust 1 of 1 (`attribute_input`, so Rust's output moves), Go 2 of 2 and Java 1 of 4 would refuse a build; TypeScript's one does not. It reads the arms' stamps, which first need two repairs: folding same-named slots of exclusive arms keeps only the first slot's arms (C#'s `recursive_pattern.variable_designation`, Java's `object_creation_expression_arm.class_body`), and a stamp names no arm that holds no slot (ten choices, such as a method whose body is `;`). Both repairs are done: a fold joins both slots' arms (3e110c210), and each stamp carries its choice's `armCount`, so an arm that holds no slot is a row with no keys (29975fb5b). In the eight grammars neither admits or refuses a build differently; C# and Java change only in their config types and row seats. Master is merged (2adaff8d0). Done (117e8f4), the user approving it (2026-12-02, "Approve the refusal"): each kind's structure row carries its arms, from the stamps that type `ArmRows`, and a `'runtime'` engine refuses a build whose filled slots no one arm admits, naming the slots, as it refuses a missing required slot. Only the structure tables move. The `$with` parity fixture emptied `attribute_input`'s `arguments` on the other arm's node, an edit the setter's type already refuses; it now asks the setter types' own rule (`armsRequireSlot`) and skips it (328d49d). The refusal also refused 8 of C#'s valid interpolated-string rebuilds: the regular and verbatim arms write the quotes as `"`, which a parse reads into the quote slots. An arm that writes a slot's token as fixed text now holds that slot, not required (7641804). A literal's `resolvedKindId` stays the kind it shows as, which the edge readers take it for, and the kind it parses as goes in its `fixedTokens` (brainstorm's call, 2026-12-02).
- [x] **Step 8:** Register `@sittir/java` and `@sittir/csharp` wherever `languages.ts`'s successor lists grammars, build `dist`, and verify: every grammar on this branch generates, workspace type-check 0, the full suite and the cargo workspace green, `validate history` for typescript, rust and python +0 −0, and the counts of C#, Go and Java recorded. Commit; send brainstorm the numbers.
  - Measured at 3fd21631e (master 33e627b05 merged; master d95a6291e, a plan only, merged after at 9f6634c2d). Every grammar generates.
    - The round since 7641804d3, each with its commit:
      - Codex's arm-refusal findings fixed (1e96210c7, 437701315, 69a75e4d3).
      - Java's reads per the user's 12-02 rulings (60d6c419a, a9f363132, 240ab0ced, d744c158d, 4d5fea47d, 355216aca).
      - The placed-claim refusal (328753081). The wildcard clause's path (f3c3a07df, 0da928f).
      - Only a flag builds a presence slot (cb42114b8); this replaces e5041b5's presence seat.
      - The arm rules in `@sittir/common/arms` (6d3ecd0f6, e19ed74e9). Reauthored fields as patch sites (aa6b0e3d0).
      - Go's type read (114d0e569). Java implements (a8b30a2). Go's `~pkg.List[int]` misread (d1fd885).
    - Deferred to the Go/Java follow-up by the user (2026-12-03): the 8 vocabulary extensions, Go's variadic variance, Java's labels, and the Fits gap.
    - Type errors: as at 7641804d3. C# 5, Go 1, Java 1; tools and cli 1 each, C#'s build table. Every other package and check: 0.
    - Suite: 19859 passed, 6 expected to fail, 19 skipped and 10 todo of 19895, with one failure. propose-14's `--json` ratchet case read a file under `packages/.type-probe-*` that `portable-build-type.test.ts` removed mid-walk (ENOENT); both tests are on master. It passes alone (19/19).
    - Cargo: the seven CI configurations pass. Rows: typescript, rust, python, regex and scm +0 −0 (709). Every diagnostic ceiling holds.
    - Counts (pass/total): C# and Go as at 7641804d3; Java:

      | validator | Java at 7641804d3 | Java at 3fd21631e |
      |---|---|---|
      | from | 146/147 | 145/146 |
      | cov | 143/143 | 143/143 |
      | read-render-parse | 108/108 | 108/108 |
      | read-render-parse shallow | 108/108 | 108/108 |
      | factory-storage | 953/963 | 955/965 |
      | ir-storage | 885/895 | 888/898 |
      | built-render-parse | 1838/1858 | 1843/1863 |
      | portable round trip | 103/108 | 103/108 |

      The failures are unchanged (1, 10, 10, 20). 240ab0ced records factory-storage +2, ir-storage +2, built-render-parse +4 and cov 143 → 144. The rest (from −1, cov −1, ir-storage +1, built-render-parse +1) fits 355216aca, which removed `InstanceofExpressionArm` and made `case final Foo f` parse. That attribution is by reading, not measured per commit.
  - Measured at 7641804d3, the head of Task 1b. Every grammar generates.
    - Type errors: as at 150f0a0c7. C# 5 (its build table's TS2859 and 4 in its generated node tests), Go 1 and Java 1 (each a `Misfit` waiting on vocabulary rulings); tools, cli and the tests project 1 each, C#'s build table. Every other package and check: 0.
    - Suite: 0 failed of 19698 (19663 passed, 6 expected to fail, 19 skipped, 10 todo).
    - Cargo: the seven CI configurations pass. Rows: typescript, rust, python, regex and scm +0 −0 (708). Every diagnostic ceiling holds, and `diagnostic-ceilings.json` equals master's.
    - Counts (pass/total):

      | validator | C# | Go | Java |
      |---|---|---|---|
      | from | 230/257 | 154/154 | 146/147 |
      | cov | 240/240 | 119/119 | 143/143 |
      | read-render-parse | 158/168 | 65/65 | 108/108 |
      | read-render-parse shallow | 167/168 | 65/65 | 108/108 |
      | factory-storage | 1498/2158 | 982/982 | 953/963 |
      | ir-storage | 1480/2136 | 645/677 | 885/895 |
      | built-render-parse | 2646/3980 | 1609/1633 | 1838/1858 |
      | portable round trip | none | 65/65 | 103/108 |

      Java's portable round trip was 103/108 at 5fc5db514 and 90/108 at 150f0a0c7. Master's bare booleans (d63936b27, merged at 2adaff8d0) build only through a boolean literal's takers, so Java's presence slots (module `open`, import `static` and `*`, member `super`, instanceof `final`) were refused. A presence seat now takes a bare boolean (e5041b5).
    - The validators held Python's, C#'s and Java's records after release when a case was refused: a refused build left the children built for it alive. A refused case now disposes them (d3995ae), and the three hold none after a run.
  - Measured at 150f0a0c7, master 8458775cb merged. Every grammar generates.
    - Type errors: C# 5 (its build table's TS2859 and 4 in its generated node tests), Go 1 and Java 1 (each a `Misfit` waiting on vocabulary rulings); tools, cli and the tests project 1 each, C#'s build table. Every other package and check: 0.
    - Suite: 0 failed of 19674 (19639 passed, 6 expected to fail, 19 skipped, 10 todo).
    - Cargo: the seven CI configurations (clippy with and without default features and the arena, the workspace tests in both storages, typed_read with read-debug-checks) pass. Rows: typescript, rust, python, regex and scm +0 −0 (708). Every diagnostic ceiling holds, and `diagnostic-ceilings.json` equals master's.
    - Counts (pass/total):

      | validator | C# | Go | Java |
      |---|---|---|---|
      | from | 230/257 | 154/154 | 146/147 |
      | cov | 240/240 | 119/119 | 143/143 |
      | read-render-parse | 158/168 | 65/65 | 108/108 |
      | read-render-parse shallow | 167/168 | 65/65 | 108/108 |
      | factory-storage | 1498/2158 | 982/982 | 953/963 |
      | ir-storage | 1480/2136 | 645/677 | 885/895 |
      | built-render-parse | 2646/3980 | 1609/1633 | 1838/1858 |
      | portable round trip | none | 65/65 | 90/108 |

  - Measured at 5fc5db514. Registration needed no change: the tools' grammar list, its dependencies and the root build references have named both since the bootstrap. Every grammar generates, and every package builds except C#, whose build stops on its held and parked errors.
    - Type errors: C# 50, all held or parked; Go 1 and Java 1 (each a `Misfit` waiting on vocabulary rulings); tools, cli and the tests project 46 each, all among C#'s. Every other package and check: 0.
    - Suite: 35 failed of 17910. C#'s node tests 24; C#'s argument-optional honesty, whose four kinds (`using_directive`, `order_by_clause`, `anonymous_method_expression`, `implicit_array_creation_expression`) are among its held type errors; and 10 tools tests that run the built CLI, whose `measureBuilt` refuses while any package's build is out of date, which C#'s is while it has errors. Java's node tests pass with its native image (752, none failing), so the 32 render failures above are gone.
    - Cargo workspace: 635 passed, 1 failed (the refusing-record snapshot test), 1 ignored. Rows: typescript, rust and python +0 −0.
    - Counts (pass/total), first recorded here:

      | validator | C# | Go | Java |
      |---|---|---|---|
      | from | 232/259 | 151/154 | 145/146 |
      | cov | 243/243 | 119/119 | 143/143 |
      | read-render-parse | 158/168 | 33/65 | 108/108 |
      | read-render-parse shallow | 163/168 | 65/65 | 108/108 |
      | factory-storage | 1496/2165 | 865/982 | 953/963 |
      | ir-storage | 1469/2134 | 600/677 | 885/895 |
      | built-render-parse | 2546/3985 | 1220/1633 | 1838/1858 |
      | portable round trip | none | 65/65 | 103/108 |
  - Java's node tests (`packages/java/tests/nodes.test.ts`) fail 32 render tests once Java's native image exists: `render produces non-empty string` for `array_creation_expression`, `catch_clause`, `for_statement`, `if_statement`, `try_statement` with catches, `while_statement` and others, and three `sub-factories … builds the parent` (the `for_statement` arm, `method_reference`'s `arrayCreation`, `switch_rule`'s block). The image is git-ignored, so a fresh tree skips the whole file and shows none of them; the library branch built it while gating its variant work. They are part of this step's bar.
  - A built list slot inside a compound node renders with its node's list facts, not its own. `buildTypedTemplateBody` and the `list:` facts in `render-module.ts` read a list's separator and its leading and trailing flanks only from an `AssembledList` node, so a list slot of a compound node gets no flank, and one with no separator of its own inherits the node's first. Built: Go's `make([]int, 1)` renders `make ( [ ] int 1 )` (red pin `pins/go-r7-side.mts`); Java's switch group loses its labels' `:` and joins its statements with it; Java's receiver parameter loses its `.` and joins its annotations with it. Parses round-trip. The census over the nine grammars: 11 flanked list slots in compound nodes, all mandatory (go 1, c 6, java 2, csharp 2), and 6 slots that inherit a separator (c 4, java 2); the five stable grammars have none, so their outputs should not move. The fix: every list view reads its separator and flanks from its slot through one helper, and an optional flank on a compound slot is refused at compile time. The template literal placement check gains the flank: a list member whose separator has a mandatory leading or trailing flank that its list view doesn't render is reported, red on all 11 before the fix. Built on the library branch (fcaaf5725): one helper gives every list view its separator and flanks, the check reports 10 sites before and 0 after, and the stable grammars' outputs and validation rows don't move. Left: C's `generic_expression` repeats `type_descriptor ':' expression` behind a leading `,` that was never lifted into a kind of its own, so its separator sits on an unlifted group rather than a slot, and neither the check nor the helper reaches it; it is C's, for Step 8.
  - C# derives its join seams within Node's default heap (64b857380, 438bb1f78); its gen then stops in emit, and C's stops there too. Each stop is fixed at its root, not by authoring around it. The mechanism goes to brainstorm before it is built, red tests come first, and typescript's, rust's and python's outputs stay byte-identical:
    - C#'s `recursive_pattern` throws a TemplateEmitter duplicate-slot violation: its choice's arms share slots, and the lowering tests each slot on its own (the bootstrap follow-ups' "A choice whose arms share a slot"). The lowering tests the arms exclusively, so a node takes one arm; where neither presence nor a slot's kinds tell two arms apart, assemble refuses with `shared-slot-choice`, the follow-ups' name, in place of the throw. No variant names are minted for it; scm keeps its authored ones. The new-grammar skill's row and the follow-ups' entry change with it. The mechanism, approved: assemble stamps each such choice's partition by rule id, and emit reads it. The chain tests, in turn, a required slot (or a choice of slots) that only one remaining arm holds, or a required slot restricted to the kinds only one remaining arm admits there (IfArm's `kinds`), and the last arm is the fallback. A slot's kind is stamped like its presence, so it splits the same way. Today's output drops go's `a[1:2:3]` third index, adds a stray `;` to C#'s block bodies in seven kinds, and drops the `;` after C's for initializer expression; each is fixed with a red test. C's `sized_type_specifier`, which neither separates, comes under the user's merge rule (2026-11-21): an arm merges into another when the other's body, with the parts only the other holds left out, equals it, and identical bodies are the case where nothing is left out. Its arm 0 merges into arm 1, so `long const int x;` keeps the `const` today's output drops. Where no part is held by one remaining arm only, it splits on a part that some remaining arms require and the rest don't hold, and each side is a chain of its own. An arm that holds that part optionally goes on both sides. No grammar reaches the split today, so a unit test pins it on arms {a b}, {a c}, {b c}. The flat path runs before the chain and is the merge rule for arms made only of slots: it places the slots in an order every arm's slots keep, ties going to the slot that appears first, and keeps today's first-appearance order where the arms' orders conflict. recursive_pattern and sized_type_specifier go through it. Today's dedupe by first slot key goes, along with the `_` it adds silently (`x is P(1)` renders `P(1) _`). recursive_pattern's arms 0 and 1 differ only by `discard` (`_`), a visible fixed-text kind that collect-slots refuses to union-route. Under the user's 11-08 ruling (a fixed word that tells forms apart is carried as a kind at the low level), a visible fixed-text kind with a stamped id becomes a union arm, so the designation is one slot. A census of the nine grammars' choices refused only for such an arm comes first, and that change gets its own commit before the lowering. If a stable grammar's builders or types move, it goes to the user.
    - C's `concatenated_string` stops at `untagged-slot-ambiguous`. The clause hoist sees upstream's body before the layer's field patches reach it (Step 7's known limit, taken up now that C can't generate without it): the hoist reads the fields on the rule and the layer's field sites, which enrich already receives. A choice whose every arm, a blank aside, holds one and the same field is one list slot, wherever the field came from, so none of its arms is minted: the fielded arms read as one `strings` list and every layer's re-run agrees. A choice with any other arm mints as before, so Java's `array_creation_expression`, whose second arm also holds `value`, keeps both its arm kinds. A floor for `untagged-slot-ambiguous` is not taken, since the reader would choose a slot at random.
    - C's `update_expression` names its arms as typescript and java do, with their six bindings: `operator argument` is `variant('prefix')` and `argument operator` is `variant('postfix', { default: true })`. C's arms come in the opposite order to typescript's. Layer repairs are parked, and this edit is taken because C's renders can't be reached without it (brainstorm's call, 2026-11-22). The `expression_statement` binding in Step 6 is the only other.
    - C#'s `join-seam-unreached` on `interpolation_format_clause` (`seq(":", $.interpolation_format_clause_text)`) is diagnosed, red test first, with the cause sent before the fix.
    - A factoring of a choice's arms loses no fact of its arms, meaning everything a rule carries except its id and absorbed ids (brainstorm's call, 2026-11-21). Facts every arm shares stay on the factored seq, and arms that differ in one don't factor. The choice's own facts stay on the choice inside the seq, so they can't disagree with the arms', except the position attributes (field, multiplicity, separator, optional element, tokenized, immediate), which move to the seq and must agree with what the arms share. Arms that repeat (`array`, `nonEmptyArray`) don't factor unless they are copies of one source seq, since `(a x)* | (a y)*` is not `(a (x|y))*`; optional arms do, since `(a x)? | (a y)?` is `(a (x|y))?`. A seq that becomes kind K's root carries no `variantOf: K`, since a kind is not a variant of itself. At a kind's root, `hidden` and `annotations` stay on the root only, and `inlinedFrom` stays on what the choice became, the inner choice or the optional a one-body factoring leaves, where it names the slot. If neither remains, the root keeps it. This holds for normalize's and flatten's factorings and the permutation fold. C#'s `query_expression` and `query_body_group` name the slot for their final clause `select_or_group_clause` (the user, 2026-11-21). A census of the factorings comes before any change that moves output.
    - C's `generic_expression` gives its controlling expression a slot of its own, `controlling_expression` (the C standard's term), named in C's grammar layer, with the builder change listed in the PR's public changes (the user, 2026-11-21). Folding duplicate singular slots stays for slots of the same name and keeps the folded slot's rule ids; slots with different names don't fold (the user, 2026-11-21). The 13 different-named folds fire only at earlier compile stages, and stopping them moves nothing in the final model of the nine grammars.
    - Order: Java's gen with its `join-seams.json`, then the two core fixes, each its own commit, then C#'s gen. Each grammar's `join-seams.json` is committed with its generated outputs. C#'s work is done when the join-seams freshness test passes for every grammar on a clean checkout.

### Task 1c: Rust's function modifiers, on the function in rustc's order

The rule is the builder-exclusions spec's "Order" (the user, 2026-12-05). Design's census at `e559e1920` found two flag lists whose built text follows the caller's `$flags` order. One is rust's `function_modifiers`, this task. The other is java's `modifiers`, which the permutation-phrase spec (`docs/superpowers/specs/2026-12-05-permutation-phrase-design.md`) moves onto each declaration in its own PR. Until then, java's four field paths are built by the interpreter only, in `$flags` order (the ruling above the Global Constraints). Go, python and typescript have none, and C# has no build table yet.

**Rust today.** `function_modifiers` is a kind, `repeat1(choice(async, default, const, unsafe, extern_modifier))`, held by `function_item`, `function_signature_item` and `function_type_fn_form`.
- The flags `async`, `const`, `unsafe` and `default` preset into `functionModifiers.modifiers` in the order the interpreter's `$flags` loop meets them (`packages/common/src/portable/build.ts`), and the `extern` slot writes into the same list.
- Tree-sitter accepts every keyword in every order, in both places. Rustc accepts only `default const async unsafe extern` on a function, and only `unsafe extern` on an `fn` pointer type.
- The paths are `declaration.function`, `declaration.function.signature`, `declaration.member.method` and `declaration.member.method.signature`, each with its five visibility refinements (24), and `type.function` (`unsafe` and `extern`).

**Files:** `packages/rust/grammar.sittir.ts` (the three holders); `packages/rust/bindings.scm` (the 12 claims); `packages/tools/src/__tests__/reauthor-witness.test.ts`; the build tests beside rust's portable ones; rust's generated outputs.

- [ ] **Step 1: Probes and census, before any code.** Record in the ledger:
  - Through the interpreter, in object and arena storage:
    - `declaration.function` with `$flags: ['unsafe']` and `extern` `"C"`: where `extern "C"` lands against `unsafe`. Neither design nor brainstorm checked it.
    - each of Step 2's builds as it renders today. Design read them from the `$flags` loop and didn't probe them.
  - What names `function_modifiers`. At `e559e1920` design found:
    - the three holders;
    - the 12 claims at `bindings.scm` 11–15, 23–27 and 471–472;
    - 9 nodes in the expected trees of 3 upstream corpus files.
  - How each validator that compares a parse with an upstream corpus tree reads a kind the layer removed. If none can, stop for design.
  - The kinds whose ids shift when `function_modifiers` leaves rust's symbol table.
- [ ] **Step 2: Red cases.**
  - Builds, through the interpreter in object and arena storage, each rendered and parsed back with the same kinds:
    - `declaration.function`, `$flags: ['unsafe', 'async']`: `async unsafe fn f() {}`;
    - `declaration.member.method` in an `impl`, `$flags: ['async', 'default']`: `default async fn f() {}`;
    - `declaration.function`, `$flags: ['const', 'unsafe']`: `const unsafe fn f() {}`;
    - `declaration.function`, `$flags: ['unsafe']` and `extern` `"C"`: `unsafe extern "C" fn f() {}`;
    - `type.function`, `$flags: ['unsafe']` and `extern` `"C"`: `unsafe extern "C" fn()`.
  - Rust's own parser refuses the witnesses `unsafe async fn f() {}` and `type F = async fn();`. The witness test checks a witness against upstream's parser and the grammar's own.
  - **Expected:** red. The builds write the caller's order, and the parser accepts the witnesses, as upstream's does. A case Step 1 found green already stays as a case.
- [ ] **Step 3: The modifiers move onto their holders** (the user, 2026-12-05: hoist the sequence onto the object it modifies).
  - `function_item` and `function_signature_item` take `seq(optional('default'), optional('const'), optional('async'), optional('unsafe'), optional(extern_modifier))` where `function_modifiers` stood, each keyword under its own field. `function_type_fn_form` takes `seq(optional('unsafe'), optional(extern_modifier))`.
  - Each seq is one helper in rust's layer source, spread into each holder's seq. It can't be a rule of its own: tree-sitter 0.27.1 refuses a rule that matches the empty string whether it is named, hidden or listed in `inline:` (brainstorm probed it).
  - `function_modifiers` goes.
  - Cause `accepts-invalid-syntax`, with witnesses that rustc 1.100 refuses as it parses (design and brainstorm compiled them, 2026-12-05):
    - on a function: `unsafe async fn f() {}` and `unsafe const fn f() {}` ("expected one of `extern` or `fn`, found keyword …"), `extern "C" unsafe fn f() {}` ("expected `fn`, found keyword `unsafe`") and `impl T for S { async default fn f() {} }` ("non-item in item list");
    - on an `fn` pointer type: `type F = async fn();` and `type F = const fn();` ("an `fn` pointer type cannot be `async`", "… `const`"), `type F = default fn();` ("expected one of `!`, `(`, `+`, `::`, `;`, `<`, or `where`, found keyword `fn`") and `type F = extern "C" unsafe fn();` ("expected `fn`, found keyword `unsafe`").
  - `default` stays on `function_signature_item` and on a free `function_item`. Rustc refuses it there only after parsing ("`default` is only allowed on items in trait impls"), which is a place rule, and early errors stay out of the parser.
  - **The bindings:** the 12 claims move onto the holder, as `(function_item "async" @async)` and `(function_item (extern_modifier) @extern)` and so on. A claim that can't move is a stop.
  - **API row:** `function_modifiers` and its `functionModifiers` builder go. `functionItem` and `functionSignatureItem` take `default`, `const`, `async`, `unsafe` and `extern`, and the `fn` pointer type's builder takes `unsafe` and `extern`. It goes in the PR body with the callers in tests and tools.
- [ ] **Step 4: Regen and gates.**
  - **Expected generated diff:**
    - rust's parser;
    - the three holders' nodes, builders, render bodies and table routes, with each flag presetting its own slot on the holder;
    - `function_modifiers` gone;
    - the shifted kind ids Step 1 named.

    Nothing in another grammar.
  - Step 1's probe again: `extern "C"` lands after `unsafe`.
  - Three-way verification (Global Constraints). No pass count falls, and a moved rust row is named with its cause. Rust's `portable-emit-unfit-slot` count doesn't change, since its function and method paths stop first at "builds parameters through more than one form". A message that changes on one of those rows is recorded, not a stop.
- [ ] **Step 5: Commit** the change with its witnesses, bindings and generated outputs, by pathspec, as its own commit, and send brainstorm the API row.

### Task 1d: What the word displays carried, after the merge with alias identity

Merging master brings alias identity, which drops the word displays: rust's, typescript's, go's and java's aliases of the word (`type_identifier`, `field_identifier`, go's `package_identifier` and `label_name`, and the like) read as `identifier` (the alias-identity spec, "The word displays are dropped"). Three things on this branch leaned on a display. The user ruled each on 2026-12-05 from design's proposal. engine-api commits the merge with its transients named, rust's ungenerated corpus structures 599 → 629 among them, and Part A's commit lowers them. Each part lands after the merge, in the order A, B, C, each as its own commit; Part C's tooling step is one more.

#### Part A: rust's `S {}` and `S()` are told apart by the list given

- **Why the pick fails.** Under H17 both forms read `pattern.expression.call.construct{type?, arguments?, fields?}` (row H17 of the vocabulary-names plan, `docs/superpowers/plans/2026-12-03-vocabulary-compiler-names.md`).
  - `fields` and `arguments` are both optional, so the build's slot-set split (`overlays/portable/build.ts`) puts the two arms in one component.
  - On the merge, `type` admits `identifier` in both arms, so `type`'s kind can't separate them either. At 7023fd1a8, `type_identifier` against `identifier` was the only thing that did.
  - So `decide` raises `portable-pick-undecided`, and the path is left to the interpreter.
- **The ruling** (the user, 2026-12-05: "(A)", over a default form with a named variant and over splitting the path along syn's two shapes) is the generated-builders spec's "A struct pattern's two forms are one path, and the list given picks the form".
  - It is the presence pick, with `[]` counting as given. It needs no name and no parser change.
  - syn agrees: `PatStruct.fields` and `PatTupleStruct.elems` are always present and may be empty.
- **Tooling, a narrow exception** ("Tooling this branch takes in place", above): one red-first commit after the merge. It replaces H17's build fix for this pair, and the H17 row says so.
- **Success-path cost:** one `!== undefined` test per build of the path, among the tests the pick already runs. A path the split doesn't reach is unchanged.

- [x] **Step 1: Probes and census, before any code.** Record in the ledger:
  - Rust's reads of `S {}`, `S()`, `S { a }` and `S(a)`, in object and arena storage. Expected, from the spec and not probed: `fields: []`, `arguments: []`, `fields: [a]` and `arguments: [a]`, each with `type: S`. If an empty form reads its list absent, stop for design.
  - What the generated build and the interpreter make today of `{type: S, fields: []}`, `{type: S, arguments: []}`, `{type: S}` and `{type: S, fields: [], arguments: []}`. Design didn't probe the interpreter.
  - Census: every pick in the nine grammars the new split would decide. Expected: rust's construct pattern pair only (not checked). Each other pick it decides is listed with its generated diff, and one in a stable grammar goes to design before the commit.
- [x] **Step 2: Red cases.**
  - A unit test on a synthetic grammar: one path over two kinds, `seq($.name, '{', optional(<list a>), '}')` and `seq($.name, '(', optional(<list b>), ')')`, where `name` is the same kind in both and each list is non-empty, separated and fielded `a` or `b`. The generated build makes the first kind from `{name, a: []}` and `{name, a: [x]}`, and the second from `{name, b: []}`. It refuses `{name}` and `{name, a: [], b: []}`, naming `a` and `b`. Today `decide` raises `portable-pick-undecided` on it.
  - Rust, through the generated build and the interpreter, in object and arena storage, each rendered and parsed back with the same kinds:
    - `{type: S, fields: []}` builds `S {}` (`struct_pattern`), and `{type: S, arguments: []}` builds `S()` (`tuple_struct_pattern`);
    - `{type: S, fields: [a]}` builds `S { a }`, and `{type: S, arguments: [a]}` builds `S(a)`;
    - `{type: S::<i32>, fields: [a]}` builds `S::<i32> { a }`, which needs Step 3's patch. Done through the interpreter; the generated build picks the braces and stops at `element.type_argument is not generated`, a gap present at 7023fd1a8, and the test pins that;
    - `{type: S}` is refused, naming `fields` and `arguments`;
    - each of Step 1's four reads builds back to its own source.
  - **Expected:** red. A case Step 1 found green stays as a case.
- [x] **Step 3: A struct pattern takes a turbofish type, in its own commit before the split's.** Done at 472e9d0d8.
  - **What engine-api found:** with the split deciding by the list, `{type: <a turbofish type>, fields: […]}` picks the struct arm. Upstream's `struct_pattern` admits no turbofish (`type: choice(_type_identifier, scoped_type_identifier)`), so it refuses `let S::<T> { a } = b;`. rustc 1.100 compiles `let S::<i32> { a } = b;` and `let S::<i32> { .. } = b;` with `struct S<T> { a: T }` in scope (brainstorm and design each compiled them, 2026-12-05).
  - **The ruling** (brainstorm, 2026-12-05, under the user's standing rule that a variance between tree-sitter and the compiler is a grammar patch): rust's layer reauthors `struct_pattern` with `rejects-valid-syntax`. Its body is upstream's with `type` widened: `replace(original, '0', field('type', choice($._type_identifier, $.scoped_type_identifier, $.generic_type_with_turbofish)))`. The layer's existing `2: field('fields')` edit still applies to the redefinition.
  - The turbofish is admitted as `tuple_struct_pattern` holds it in sittir's enriched grammar: the plain symbol, since enrich dissolves upstream's alias of it to `generic_type`, an existing kind, under alias identity. So the construct pattern's `type` reads `S::<i32>` as one kind in both forms. An alias written in the patch stops `gen` at `layer-not-enrich-fixpoint`, and a layer entry is written in enrich's final form (the user's rule; brainstorm, 2026-12-05).
  - **Witnesses**, each with kind `struct_pattern`:
    - `fn f(b: S<i32>) { let S::<i32> { a } = b; }`, form `[{ symbol: 'generic_type_with_turbofish' }, '{', { symbol: 'field_pattern' }, '}']`;
    - `fn g(b: S<i32>) { let S::<i32> { .. } = b; }`, form `[{ symbol: 'generic_type_with_turbofish' }, '{', { symbol: 'remaining_field_pattern' }, '}']`.
  - **Expected:**
    - the witness test passes: upstream's parser errors on both texts, and the grammar's own parses them clean;
    - `S::<i32> { a }` reads its `type` as the same kind `S::<i32>(a)` does;
    - rust's generated diff is the parser and `struct_pattern`'s `type` and what follows from it, with its counts. Any other rust output change is a stop for design;
    - typescript and python are byte-identical, at +0 −0.
  - Commit by pathspec, as its own commit. Landing it before the split keeps rust's `portable-emit-unplaced-arm` at 34 after the split (engine-api's count).
- [x] **Step 4: The split.**
  - It applies to a pick whose arms no other test tells apart, each holding a list slot none of the others holds. It tests whether each arm's list is given (`!== undefined`), whatever the list reads when absent.
  - It decides only picks no existing split decides (Step 1's census), so no other generated build changes.
  - `lastPickOf` also tests the last arm when its presence test requires a slot its kind leaves optional. So the generated build refuses `{type: S}` and a structure with both lists, as the interpreter does.
  - The refusal names the slots the pick needs, in both builds, from one stamped fact.
  - Any new export gets its glossary entry.
- [x] **Step 5: Regen and gates.** Three-way verification (Global Constraints). Expected:
  - rust's `portable-pick-undecided` on `pattern.expression.call.construct` is gone;
  - the transients the merge commit names are lowered, rust's ungenerated corpus structures 629 → 599 among them. Measured 601: the "Struct patterns" entry's `file` and first `match` now build through the interpreter and have no generated build, and the user granted 601 for those two gains;
  - rust's `portable-emit-unplaced-arm` is at 34;
  - no other generated change but those Step 1's census lists;
  - typescript and python at +0 −0.
- [x] **Step 6: Commit** the split by pathspec, as its own commit, after Step 3's. Done at dfc49d493.

#### Part B: go's and java's claims name `identifier` where they named a display

The user ruled the three rows on 2026-12-05. engine-api read the merge's `node-types.json` against 7023fd1a8:
- every site these lines name still holds the word, in the same field, now as `identifier`;
- no `field_identifier`, `type_identifier`, `package_identifier` or `label_name` exists on the merge, so as written these lines name a missing kind (`label_name` is fatal).

Line numbers are at 7023fd1a8. The rows edit `bindings.scm` only.

| row | lines | today | after |
|---|---|---|---|
| 1. the kind becomes `identifier` | go 19–20 (`method_declaration name:`), 37–38 (`type_spec name:`), 44–45 (`type_alias name:`), 48–49 (`field_declaration name:`) | `((method_declaration name: (field_identifier) @_n) @declaration.member.method.public (#match? @_n "^[A-Z]"))` | `… name: (identifier) @_n …`, and likewise for the others |
| | go 53 | `(import_spec name: (package_identifier)) @clause.import.alias` | `(import_spec name: (identifier)) @clause.import.alias` |
| | go 72, 74 | `(break_statement (label_name) @label)` | `(break_statement (identifier) @label)`, and `continue_statement` likewise |
| | go 100 | `(composite_literal type: (type_identifier)) @expression.collection.struct` | `(composite_literal type: (identifier)) @expression.collection.struct` |
| 2. deleted | go 176–178, java 210 | `(field_identifier) @identifier`, `(type_identifier) @identifier`, `(package_identifier) @identifier` | gone: `(identifier) @identifier` (go 175, java 209) reads them. Java's `portable-claim-unplaced` row goes with 210 |
| 3. deleted, with no replacement | go 180 | `(label_name) @identifier.label` | gone |

- **Row 1.** Each line claims the holder, or names a member of it, and names the word only as a condition in its pattern. So the derive mints no split and the parser doesn't change. Go's lines 15 and 30–34 already have this shape.
- **Row 3: go's portable surface no longer reads `identifier.label`.**
  - A go label is an `identifier` in its holder's `label` member: `labeled_statement`, `break_statement` and `continue_statement`. go/ast agrees: `LabeledStmt.Label` and `BranchStmt.Label` are `*ast.Ident`. Typescript's label claim went the same way under alias identity.
  - A claim placed on the word at those holders, `(labeled_statement label: (identifier) @identifier.label)`, is refused (`placed-claim-on-word`), because it would split the word there and mint a display again. A bare `(identifier) @identifier.label` would claim every identifier.
  - `identifier.label` stays a path: rust's `(label) @identifier.label` claims a kind of its own (`'a`).
  - Not checked: whether go composes a feature for `identifier.label` alone. If it does, the feature guard reports it, and the feature leaves go's list in this commit.
- **Go's 11 predeclared type names are not among these.** 114d0e569 dropped their claims on this branch (the user, 2026-12-03: go/ast reads them as identifiers, since they can be shadowed).

- [x] **Step 1:** Edit go's and java's `bindings.scm` as the table says.
- [x] **Step 2:** Run the inventory, `gen` for go and java, then the inventory again, then `regen:all`. Expected:
  - go and java generate, and neither's parser changes;
  - java's `portable-claim-unplaced` row for line 210 goes, and go's reads lose `identifier.label`;
  - typescript, rust and python are byte-identical, and every generated change in go and java is one these rows explain. Any other change is a stop for design.
- [x] **Step 3:** Three-way verification (Global Constraints), with `pnpm exec vitest run packages/go/tests packages/java/tests` green. Commit by pathspec, as its own commit. Done in two commits: go 46fb923e6, which also names `special_argument_list_group`'s type and expressions, since both now hold `identifier` (`untagged-slot-ambiguous`), and java dd01c8553.

#### Part C: C#'s `identifier` is the word, as typescript's is

- **Today** (7023fd1a8):
  - The word is the hidden `_identifier_token`, and `identifier: choice($._identifier_token, $._reserved_identifier)`. `_reserved_identifier` holds the 22 contextual keywords: `alias`, `ascending`, `by`, `descending`, `equals`, `file`, `from`, `global`, `group`, `into`, `join`, `let`, `notnull`, `on`, `orderby`, `scoped`, `select`, `unmanaged`, `var`, `when`, `where` and `yield`.
  - Enrich shows the hidden word as a display, `identifier_token`. So an ordinary name reads `(identifier (identifier_token))` and a contextual keyword reads `(identifier)`. Enrich also names `identifier`'s two arms as variants, `token` and `reserved_identifier`.
  - On the merge `unaliasWordDisplays` strips the display with the other word displays, and enrich's hoist mints it again over the hidden word. Enrich reaches no fixpoint, so C# stops at `structured-choice-arm` on `identifier` (engine-api, at the branch head, 2026-12-06). The minted alias also clears `hidden-terminal-nonliteral` at the enriched stage, so only the raw stage raises it on `identifier`, and the judge reads the enriched stage's codes.
  - So the hoist stops minting a display over the word (the user, 2026-12-06: "Approve the removal"; a tooling exception, listed above). It is Step 3, its own commit before C#'s edit, after which the enriched stage raises `hidden-terminal-nonliteral` on `identifier`.
- **The ruling** (the user, 2026-12-05, over keeping enrich's display as a `wordDisplaysOf` exception; the hidden rule and the reserved set, 2026-12-06):
  - `word: ($) => $.identifier`, and `identifier` is the token `_identifier_token` is today, its `@` prefix included, read from upstream's `_identifier_token` through `baseRulesOf` with a guard rather than copied. `_identifier_token` goes.
  - Every reference to `identifier` names one hidden rule, `_identifier`, which admits the contextual keywords as an `identifier`, as typescript's upstream does with `choice($.identifier, alias($._reserved_identifier, $.identifier))`. C#'s reserved keywords are the layer's `reserved` set, which the parser and the builders both refuse as a name (the user, 2026-12-06: "Reserved dsl function in the slot, right? (Via hidden rule or directly) we used this for typescript"). § What the edit writes gives the form.
  - The tree is upstream's: `var y = x;` and `var from = x;` both read `(identifier)` with no child. `identifier` is a text leaf, as in typescript, rust, python, go and java.
  - `identifier_token` and `identifier`'s `token` and `reserved_identifier` variants go, and kind ids shift. So do `implicit_parameter` and `tuple_pattern_element_name` (the user accepted both, 2026-12-06; § What the edit writes). C# isn't on master, so no public builder there changes.
  - C#'s `token-interior-unstructurable` floor names `identifier_token` today, and `identifier` after the edit (engine-api's probe, 2026-12-06).
- **Every reference admits the keywords** (design's ruling, correcting its proposal, which said the corpus would decide).
  - Tree-sitter's keyword extraction lexes `from` as the keyword in any state that admits the keyword. So a reference without the alias rejects a contextual keyword as a name wherever the keyword is also valid, as in `var y = from;`, and upstream accepts it there.
  - The corpus can show where a missing alias breaks a parse, but not where one is safe to leave out. A reference the corpus doesn't exercise would narrow silently.
  - With every reference naming `_identifier`, each reference keeps the language upstream's own `identifier` gave it.
  - C#'s generated `grammar.json` at 7023fd1a8 holds 50 references in 47 rules, counting enrich's mints. The edits address upstream's rules: upstream tree-sitter-c-sharp 0.23.5 holds 51 references to `identifier` in 47 rules, and references `_reserved_identifier` only from `identifier` (engine-api's probes, 2026-12-06).
  - The corpus checks the result (Step 7).
- **What the edit writes** (design, 2026-12-06, on engine-api's probes; the user ruled the hidden rule and the reserved set the same day):
  - **One hidden rule, in enrich's form.** `_identifier: choice($.identifier, alias('alias', $.identifier), …, alias('yield', $.identifier))`, one alias per contextual keyword, and every reference upstream makes to `identifier` names `$._identifier`, `_lambda_parameters`' included. `_reserved_identifier` leaves C#'s grammar.
    - A layer writes enrich's final form, and `alias($._reserved_identifier, $.identifier)` isn't one. In a layer, enrich rewrites every rule holding it (`layer-not-enrich-fixpoint`, with `hidden-display-fold`), and marking `_reserved_identifier` inline gives `alias-over-choice` instead. Typescript's upstream holds 5 `alias($._reserved_identifier, $.identifier)`, and its final grammar 346 `alias('<keyword>', $.identifier)` and no `_reserved_identifier`.
    - Enrich mints nothing over `_identifier` and adds only variant annotations on its arms. The rule stays one hidden choice, referenced 50 times from 47 rules (`tuple_pattern`'s two element positions share enrich's lift, so one edit covers both), at enrich's fixpoint, with no `structured-choice-arm`.
    - The earlier form, an alias at each of the 51 references, gave every reference 22 alias productions where upstream shares one nonterminal, and the parser grew by an eighth. The hidden rule keeps the head's size, and the reserved set takes it a little below, near upstream's 8053 states (engine-api's probes; the native addon not measured):

      | form | states | `parser.c` | `parser.wasm` |
      |---|---|---|---|
      | the edit: the hidden rule and the reserved set | 8059 | 31.20 MB | 6.10 MB |
      | the hidden rule alone | 8312 | 32.07 MB | 6.29 MB |
      | the head | 8314 | 32.24 MB | 6.31 MB |
      | an alias at each reference | 9366 | 35.8 MB | 6.86 MB |
  - **It is written as `vocabulary(body)` in `rules:`**, and each reference through one helper edit, `(_$, member) => replaceSymbols(member, …)` (`dsl/rule-patterns.ts`), which renames `identifier` to `_identifier` inside the member its path lands on and changes nothing else. Two edits replace instead, since each carries a removal the user accepted: `$._identifier` replaces `_lambda_parameters`' `alias($.identifier, $.implicit_parameter)`, and `tuple_pattern`'s `field('name', identifier)` arm. `using_directive`'s existing rewrite of its alias form names `$._identifier` itself. `rule('_identifier', …)` at the edits raises `patch-without-cause` 48 times, since `rule()` only resolves a reference, and `vocabulary({ serves: 'identifier' }, …)` raises `vocabulary-serves-unwitnessed`, since `alias-shape` takes no witness.
  - **The keywords come from upstream's `_reserved_identifier`**, not a list in the layer, read through `baseRulesOf` with a type guard and no cast. If upstream's rule stops being a choice of strings, generation throws.
  - **A bare reference keeps its slot.** Where upstream's reference sits bare in a sequence, enrich fields it `identifier`, in 8 rules: `generic_name`, `join_into_clause`, `labeled_statement`, `let_clause`, `qualified_identifier` (twice), `subpattern`, `type_parameter_constraints_clause` and `with_initializer`. Over `_identifier` the field holds the whole choice, and node-types' fields equal the head's.
    - An edit lands on the reference, or on the field enrich puts around it or around a choice holding it (`calling_convention`'s conventions), and never steps inside a field enrich adds. The helper keeps the field.
    - Two reasons rule out a path inside such a field. The layer's type check reads paths through a copy of enrich's shape that adds fields only at a rule's top level (`grammar-shapes/enrich-type.ts`), so a path into a nested one fails it, though `gen` accepts it; the user ruled a layer file's type check an editing aid (2026-10-16), so the copy isn't widened for this. And an edit that replaces what it lands on inside a field drops the rest of what the field holds: an earlier form lost `integer_literal` from `#pragma warning disable 414`.
    - A field the helper returns is stamped `fieldSource: 'override'`, as every field a patch returns is. Nothing generated reads differently for it.
  - **Two kinds go** (the user accepted both, 2026-12-06):
    - `implicit_parameter`. `_lambda_parameters` holds upstream's only alias over `identifier`, `alias($.identifier, $.implicit_parameter)`. With `identifier` the word, that alias is a word display, and `unaliasWordDisplays` strips it as it strips typescript's `property_identifier`. So `x => x` reads `parameters: (identifier)` where upstream reads `(implicit_parameter)`, and the lambda's `parameters` slot carries the role. Its builder and type go.
    - `tuple_pattern_element_name`, the kind enrich mints over the `field('name', identifier)` arm of `tuple_pattern`'s element, which upstream doesn't have. `var (a, b) = t;` reads `(tuple_pattern (identifier) (identifier))`, the kinds upstream's parser gives, though upstream labels each name `name:`. `TuplePatternElementName` and its `name` slot go, and a name element of `tuple_pattern.elements` is an `Identifier` directly.
  - **The conflicts are the head's, renamed.** Every conflict is derived. The edit resolves 52, as the head does, and its 11 added are the head's 11 removed, renamed: 9 `_reserved_identifier` → `_identifier`, and 2 `tuple_pattern_element_name` → `_tuple_pattern_element`. Upstream's 8 declarations naming `_reserved_identifier` (one, with `type_parameter_constraint`, covers both the `notnull` and the `unmanaged` resolution) come back as `conflict-unnecessary-upstream` infos, 4 → 12, and the 9 are derived again on `_identifier`. The reserved set changes none of them. Step 7's stop is any other change to the set.
  - **A choice read as structure goes to a PR of its own** (the user, 2026-12-06). `partitionChoiceArms` (`choice-arm-partition.ts`) classes a choice directly inside a choice, and a field over a choice, as structure, where tree-sitter reads alternatives. The hidden rule puts a choice in neither place, so C#'s edit doesn't wait on it.
  - **C#'s reserved keywords are the layer's `global` reserved set**, written once in the layer: the 77 words of the C# specification's keyword list, which lists the contextual keywords apart.
    - Not upstream's keywords less the 22. Upstream's word-shaped literals less the 22 are 61 of the 77 (upstream keeps the 16 type names inside `predefined_type`'s one token) and 39 words C# reads as names, among them `get`, `set`, `async`, `await`, `record`, `with`, `type`, `method`, `field`, `warning`, `_` and `Cdecl`. Reserving those refuses valid C#, such as `var get = 1;`. A keyword upstream adds would also be reserved until someone wrote it out, and the keywords C# has added since its first version are all contextual (not checked edition by edition). Under the specification's list, a keyword upstream adds stays a name wherever upstream reads one.
    - A test holds the list against upstream: no word is in upstream's `_reserved_identifier`, and every word is a keyword token of C#'s grammar. Tree-sitter checks the second itself ("Reserved word 'int' must be a token"), and C#'s layer already splits `predefined_type`'s token per keyword, so each type name is a token.
    - Nothing wraps it. Tree-sitter applies the first set at every position that lexes the word, and link stamps every word reference outside a `reserved(…)` with `global` (`stampWordRefs`). So the parser and the builders read the set at every slot holding `identifier`, `_identifier`'s included. Typescript wraps its shorthand positions in `reserved('global', …)` only to put the global set back inside upstream's `reserved('properties', …)`, and C# has no such override. In engine-api's probe, wrapping `_identifier`'s body in `reserved('global', …)` gives a byte-identical `parser.c`, and an empty global set with a named set around the body gives the same parser. A named set at each reference instead leaves reserved keywords read as names (60,718 of the reserved sweep's swaps), so the set never goes there.
  - **The builders refuse a reserved keyword as a name**, by the mechanism every grammar with a reserved set uses: `stampReservedWordsets` gives each slot holding `identifier` the set less the keywords the slot admits, and the `identifier` builder refuses the rest. So `identifier 'class'` is refused, and `identifier 'from'` builds, since `from` is one of `_identifier`'s keywords. In engine-api's probe, in object and arena storage, the `identifier` builder refuses `class`, `int`, `double` and `this` ("identifier: 'class' is a reserved word") and builds `from`, `var`, `select`, `global` and `x`. No `reserved-member-not-literal` fires.
  - **The parser refuses them too, which narrows upstream's language.** Upstream declares no reserved set, so keyword extraction lexes `class` as a name wherever the keyword isn't valid: upstream reads `int class = 1;` with `class` an `identifier`, and C# rejects it. Under the set it errors. Engine-api's reserved sweep swaps each of the 77 into the corpus's 1,889 identifier sites, 145,453 swaps. Upstream reads 115,331 of them with the keyword as a name, and under the set none reads so: of all the swaps it refuses 107,925, and in 7,858 the keyword parses as itself (`this`, `null`, `default`, a type name).
    - Refused: `int class = 1;`, `int foreach = 1;`, `void M(int lock) {}` and `[assembly: abstract]`. Upstream's corpus holds one such text, `Literals`' `string double = $"{{nope}}";`, which now errors (Step 7). A verbatim name still reads, as in `var @class = 1;` and `var x = y.@class;`.
    - So the parser reads no reserved keyword as a name where the builders refuse it, and there is no variance to record.
    - No rule's cause holds this: the narrowing witnesses judge rule bodies, and every authored rule still derives the form through `identifier`. Step 5's cases and Step 7's sweep hold it.
- **The cause is `alias-shape`.**
  - No witnessed cause fits. Each one claims a difference from upstream's parse: a form one rule derives and the other doesn't (`rejects-valid-syntax`, `accepts-invalid-syntax`, `ruled-narrowing`), or a text read as another kind or with another meaning (`accepts-other-kind`, `misreads-valid-syntax`, `semantic-gap`). `identifier`'s rewrite has neither: through `_identifier`, every reference reads the names upstream's `identifier` reads, and upstream's parser already gives `(identifier)`. The names the reserved set refuses are the set's narrowing, not the rewrite's (§ What the edit writes). `ambiguity` is a precedence or conflict fix.
  - The difference is in sittir's model, which can't read a visible kind over a hidden terminal (`hidden-terminal-nonliteral`). An alias restructure fixes it, and `alias-shape` is the cause for one: "an alias or hoist restructuring the patch forms cannot express" (the glossary's `reauthored` entry). Python's `string_content` declares `alias-shape` on the same ground: hidden arms its upstream rule holds bare.
  - **It takes no witness:** `reauthored('alias-shape', body)`. Its evidence is a provoking code or the regrouping proof. The proof fails, since the reserved arm leaves `identifier`, so the evidence is the code.
  - **`hidden-terminal-nonliteral` becomes one of `alias-shape`'s provoking codes** (the user, 2026-12-05: "Register the diagnostic", on this branch; a tooling exception, listed above). Once Step 3's hoist change lands, the enriched stage raises it on `identifier`, so the reauthor is justified and C# takes no `rule-reauthored-without-cause` floor.
  - As for every provoking code, the judge counts the code on the rule's upstream body (`judgeReauthored`), not on what clears it. A reauthor that leaves the bare terminal unclaimed is still refused, by the final grammar's own blocking `hidden-terminal-nonliteral`.

- [x] **Step 1: The provoking code, tooling first, red-first.** Done at 16b86abcb: python's `string_content` is the only reauthored rule the code justifies.
  - Red cases, in `rule-causes`' tests, on a synthetic grammar shaped as C#'s: a visible rule over a hidden word and a choice of keywords, so the enriched stage raises `hidden-terminal-nonliteral` on that rule:
    - the rule reauthored `alias-shape` as Part C reauthors `identifier` raises no `rule-reauthored-without-cause`. Today it does;
    - the same rule reauthored `ambiguity` is a `rule-cause-mismatch` naming the code, as for `alias-shape`'s other codes.
  - The change: `hidden-terminal-nonliteral` joins `PROVOKING_CODES['alias-shape']`. Its glossary entry, which lists `alias-shape`'s codes, names it. Compile time only, so it costs nothing on the success path.
  - **Census, in the same commit:** every reauthored rule in every grammar whose enriched stage raises `hidden-terminal-nonliteral` on it.
    - An `alias-shape` rule is now justified, and its `rule-reauthored-without-cause` floor entry goes in this commit, since the ratchet only tightens.
    - Any other cause on such a rule would turn from its floor into a blocking `rule-cause-mismatch`. That is a stop for design.
- [x] **Step 2: Python's `string_content`.** Done at 16b86abcb: justified, and its floor entry went (python's blocking `rule-reauthored-without-cause` 4 → 3).
  - Expected: justified, and its entry leaves python's `rule-reauthored-without-cause` floor in Step 1's commit. Its upstream body holds the external `_string_content` bare, and the enriched stage records that, since python's `renderAs` entry claims the record only later (the glossary's `hiddenTerminalNonliteralDiagnostics`; not checked on the branch).
  - Its own reauthor doesn't clear that reference. It keeps `$._string_content` bare (the `renderAs` entry makes it visible as `string_fragment`), aliases `_not_escape_sequence`, a literal token the diagnostic doesn't flag, and adds the `elements` field. The judge counts the code on the rule whatever clears it, as it does for every `alias-shape` code, so this is the table's rule and not a stop.
  - If it isn't justified, record why (no record on `string_content` in the enriched stage, or a record the judge doesn't count), and the floor entry stays.
  - Expected generated diff: the floors and the diagnostics records only. Typescript's, rust's and python's generated code is byte-identical, at +0 −0.
- [x] **Step 3: Enrich's hoist mints no display over the word, red-first** (the user, 2026-12-06: "Approve the removal"; a tooling exception, listed above). Its own codegen commit, before C#'s edit. Done at 68ac91bb3: C# alone has a hidden word, and every other grammar's outputs are byte-identical. C#'s floor entry `identifier_token` became `_identifier_token`, the same token under its own name. Until Step 6, the suite's `hidden-terminal-nonliteral` case "leaves no site in any final grammar" fails on C#'s `identifier`.
  - Red cases, in enrich's tests, on a synthetic grammar whose hidden word is a choice arm under a visible rule, as `_identifier_token` is under C#'s `identifier`:
    - enrich reaches its fixpoint, mints no visible-group alias over the word, and raises no `structured-choice-arm`. Today the hoist mints one, `unaliasWordDisplays` strips it as a word display, and the hoist mints it again;
    - the enriched stage raises `hidden-terminal-nonliteral` on the visible rule;
    - a hidden terminal arm that isn't the word is hoisted as it is today.
  - The change: enrich's hoist skips an arm that is the grammar's word. Compile time only, so it costs nothing on the success path.
  - **Census, in the same commit:** every hidden word arm under a visible rule, in every grammar (not checked: whether any grammar but C# has one). Any change to a stable grammar's outputs is a stop for design.
  - Expected: C#'s enriched stage raises `hidden-terminal-nonliteral` on `identifier`, and `structured-choice-arm` and `identifier_token` are gone. C#'s `gen` then stops at `hidden-terminal-nonliteral`, which Step 6's rewrite clears under the registered `alias-shape`. Typescript, rust and python are byte-identical, at +0 −0, under the three-way verification (Global Constraints).
- [x] **Step 4: Probes, before C#'s edit.** Record in the ledger: Done after 68ac91bb3: C#'s `gen` stops at `hidden-terminal-nonliteral` on `identifier` alone, every other blocking code being in its floor, and the parser holds 8314 states (`parser.c` 32,238,758 bytes).
  - after Step 3, the `hidden-terminal-nonliteral` record C#'s `identifier` raises (its owner is `identifier`, so Step 1's code justifies the reauthor), and whether it is the only C# stop the word causes;
  - the references to `identifier` in upstream's `grammar.json`, by rule. Engine-api's count on upstream 0.23.5: 51 references in 47 rules, and `_reserved_identifier` referenced only from `identifier`;
  - upstream's parse of `var y = from;`. If upstream doesn't read `from` there as an `identifier`, Step 5 drops that case. Engine-api's probes: every contextual keyword probed as a name reads `(identifier)`;
  - the parser's size and state count before the edit. Engine-api's: 8314 states, a 32.2 MB `parser.c`.
- [x] **Step 5: Red cases.** Done at 937029595: `packages/csharp/tests/identifier-word.test.ts`, 52 cases. Against the hidden rule alone the reserved cases fail (the three parses, `identifier('class')`, the reserved-set test), and against the parent the package doesn't load. C# reads, in object and arena storage:
  - in `var y = x;`, both names read as `(identifier)` with no child, by `$text`, and a build from text renders `var y = x;` and parses back with the same kinds;
  - in `var from = x;`, `int select = 1;` and `var y = from;`, the contextual keyword reads as `(identifier)` and builds back the same way;
  - `var q = from x in xs select x;` still reads a query expression;
  - no generated file names `identifier_token`;
  - `x => x` reads `parameters: (identifier)`, and no generated file names `implicit_parameter`;
  - a contextual keyword as a name in one of the 8 rules where enrich fields a bare reference `identifier`, at a position where the keyword is valid too (probed against upstream first, as `var y = from;` was), reads `(identifier)` in that rule's `identifier` slot;
  - `var (a, b) = t;` reads `elements: [(identifier), (identifier)]`, as upstream's `(tuple_pattern (identifier) (identifier))` does, and no generated file names `tuple_pattern_element_name`;
  - `#pragma warning disable CS0168, 414` reads its two elements, an `identifier` and an `integer_literal`, and builds back;
  - `int class = 1;`, `int foreach = 1;` and `void M(int lock) {}` each error where upstream reads the keyword as a name, and `var @class = 1;` still reads. The builders refuse `identifier 'class'`, and `identifier 'from'` builds and renders `from`;
  - the reserved list's test: no word in upstream's `_reserved_identifier`, and every word a keyword token of C#'s grammar.

  **Expected:** red. After Step 3, before the edit, C#'s `gen` stops at `hidden-terminal-nonliteral`.
- [x] **Step 6: The edit**, in `packages/csharp/grammar.sittir.ts`. Done at 937029595: the helper lands at 48 references, and `token-interior-unstructurable` stays on `identifier`:
  - `word:`;
  - `identifier`'s reauthoring with its cause;
  - `reserved: { global: … }`, the 77 reserved keywords;
  - `_identifier` as § What the edit writes rules it: `vocabulary(body)` in `rules:`, enrich's form, its keywords read from upstream's `_reserved_identifier` through `baseRulesOf`, the helper edit at upstream's references, each landing on the reference or on the field enrich puts around it, and the two replacing edits at `_lambda_parameters` and `tuple_pattern`;
  - the `token-interior-unstructurable` entry in `expectDiagnostics` names whatever Step 7 finds. No `rule-reauthored-without-cause` entry: Step 1's code justifies the reauthor.
- [x] **Step 7: Regen and gates.** Done at 937029595: 52 conflicts resolved as at the parent, the 11 removed being the 11 added, renamed; only `Literals` reads differently; the parser holds 8059 states (`parser.c` 31.20 MB, Step 4's 8314 and 32.24 MB); the contextual sweep fails 0 of 41,558 swaps, and the reserved sweep reads none of 145,453 as a name (107,925 refused, 7,858 read as the keyword); `validate:native` +0 −0; the suite's 33 C# failures go and none is new. Python's parity pin moves to 5830 in its own commit (302067486): master's six edge items and an elif fragment's two error-recovered ones, no valid parse's placement. Expected:
  - tree-sitter generates with no new conflict;
  - every upstream C# corpus entry parses with the tree it expects and no new error, but for `Literals`, whose `string double = $"{{nope}}";` names a variable with a reserved keyword and errors under the set, so C#'s corpus errors go from 1 to 2 (the user accepted it, 2026-12-06);
  - `identifier` raises no `rule-reauthored-without-cause`;
  - the parser's size and state count are recorded beside Step 4's (C# isn't stable, so no ceiling moves);
  - the keyword sweeps, with upstream's parser as the oracle: every corpus identifier swapped with each of the 22 contextual keywords fails 0 swaps, and with each of the 77 reserved keywords reads none with the keyword as a name. The script reads the 22 from upstream's `_reserved_identifier` and the 77 from the generated grammar's `reserved.global`, and is committed with C#'s commit as a probe under `docs/superpowers/probes/`. `Literals` errors before any swap, so its sites drop out of both sweeps;
  - typescript, rust and python are byte-identical, at +0 −0;
  - three-way verification (Global Constraints).

  A conflict change beyond the two renames (§ What the edit writes), a corpus entry that reads differently but `Literals`, a contextual swap that fails against upstream, a reserved swap read as a name, or any change to a stable grammar's outputs or rows is a stop for design. The edit touches C#'s layer alone, so a stable grammar moving means a shared mechanism moved.
- [x] **Step 8: Commit** by pathspec: Steps 1 and 2 as one commit (16b86abcb), Step 3 as its own, then Steps 4 to 7 as C#'s. Done: 16b86abcb, 68ac91bb3, 937029595.

### Task 2: Kind renames reach the parser

**Files:**
- Modify: `packages/codegen/src/bindings/module.ts` (`printBindingsModule`, `editEntries`; delete `renamesData` and the `renames` export)
- Modify: `packages/codegen/src/bindings/grammar-bindings.ts` (`deriveGrammarBindings`: report refused renames)
- Modify: `packages/tools/src/inventory/index.ts` (`bindingsModule`: check captures against the derivation's result)
- Modify: `docs/glossary/bindings.md`, `docs/glossary/packages-tools-src-inventory.md` (the entries for every symbol changed)
- Test: `packages/codegen/src/bindings/__tests__/grammar-bindings.test.ts`, `packages/codegen/src/bindings/__tests__/round-trip.test.ts`

**Interfaces:**
- Produces: the generated layer's `edits` carry `{ [baseKind]: { '.': rename(boundName) } }` for every accepted rename. `GrammarBindings.renames` stays the derivation's output. `GrammarBindings.refusedRenames: readonly { kind: string; to: string; reason: 'merge' | 'start-rule' | 'factory-inline' | 'hiddenness' }[]`, printed by the inventory report.

**Known risk: a list member and a single member of one name merge.** `sameShapeAs` compares the member names a kind supplies, not whether a member holds a list.
- **The case** (engine-api, 2026-12-05). Typescript's statement `lexical_declaration` and the `for…in` head's `for_declaration_let_const_kind` both supply `kind`, `declarators` and the `terminator` option, so they merge under one name. But `declarators` is a list on the statement and one `for_binding` on the head.
  - It's inert until this task, since nothing applies the generated `renames`. The `lexical_declaration → variable_declaration` rename it held before the `for_binding` commit has dropped out of them.
  - Applied in the parser, the merge would give both kinds one name. The head's `declarators` would then read and build a list, and the builder would accept `for (let a, b of c)`, which tsc rejects (TS1091, TS1188). That's the shape the user's accessor-class grant (2026-12-05) kept out.
  - Step 1's first test names that rename, so it can't pass while the merge stands.
- **Design's ruling.** A member's count is part of what a kind supplies, so a list member and a single member of one name tell two kinds apart. A path is defined by its slots, and `x: T` and `x: T[]` are two slots, not one slot restricted. `lambda_within_for_in_clause` is a legitimate merge only because its body admits less.
- **The cost.** It's a codegen change in `sameShapeAs`, compile-time only, so it needs the user's word through brainstorm before Step 3.
- **Not checked:** which other merges in the five grammars pair a list member with a single one. Each merge the change splits keeps its base name, an API row.

- [ ] **Step 1: Failing tests.** In `grammar-bindings.test.ts`: `it('a derived kind rename is a rename entry in the generated layer')`, asserting the printed module holds `rename('variable_declaration')` under `lexical_declaration` and no `export const renames`; `it('a rename onto a kind another rename already gives is refused as a merge')`, on two naming claims of one path, asserting the second appears in `refusedRenames` with `reason: 'merge'` and keeps its base name. typescript's header kinds are placed claims, pinned by the `for` header branch's test, which keeps passing.
- [ ] **Step 2:** Run them; they fail.
- [ ] **Step 3:** Implement. `printBindingsModule` writes each accepted rename as a `rename` entry beside the patch sets; `deriveGrammarBindings` checks each rename against `applyRename`'s refusals before printing it and records the refused ones.
- [ ] **Step 4: The start rule.** If every grammar's start rule lands in `refusedRenames` (`reason: 'start-rule'`), stop and send brainstorm the three cases and what keeping or renaming the start rule needs; the maintainer rules before Task 3. Don't work around the refusal.
- [ ] **Step 5: Inventory in one pass.** Failing test: a capture that renames a field passes `bindings-inventory --check` without a prior regen. Make the inventory check captures against `deriveGrammarBindings`'s result, not the last generated grammar's fields. Run; it passes.
- [ ] **Step 6:** Tests pass; `missing_docs` and `stale_docs` clean for the changed symbols; commit (pathspec).

### Task 3: Every grammar regenerated with renamed kinds

**Files:**
- Modify: the generated outputs of every grammar on this branch; tests that name a kind by its base name; validators that compare a parse with a corpus tree
- Test: `packages/tools/tests/` (the corpus comparison for a renamed kind)

- [ ] **Step 1: Failing test.** A corpus entry whose expected tree names `lexical_declaration` matches a parse in which the kind is `variable_declaration`, through `baseNamesOf`.
- [ ] **Step 2:** Make the validators' corpus comparison read kind names through `baseNamesOf`; the test passes.
- [ ] **Step 3:** `pnpm run validate:native`, then `regen:all`. Fix tests that name a kind by its base name by naming it as the parser now does (never by loosening an assertion).
- [ ] **Step 4:** Verify: `sittir validate history` counts unchanged in every grammar (rows may be renamed, not moved); storage parity 0 apart; the full suite and the cargo workspace green.
- [ ] **Step 5:** Write the public-change list: per grammar, every low-level kind name that changed, and every refused rename with its reason. Commit; send brainstorm the list and the numbers.

### Task 4: The seed report

**Files:**
- Create: `docs/superpowers/probes/<date the probe starts>-rule-library-seed/` (`seed.mts`, `README.md`, `results/`)

- [ ] **Step 1:** `seed.mts` reads, for each of the six grammars with bindings, its `grammar.json` (bound names, after Task 3) and its binding facts. For each path two or more grammars bind, it writes the grammars' rules side by side, the shape they share with each grammar's difference, the kinds a shared shape references that some grammar lacks under that name, and which of today's reauthorings or edits in typescript, rust and python the path covers.
- [ ] **Step 2:** `README.md` states the question, the run command, and the measure of "the same shape" chosen (Step 1's comparison, symbols set aside), and lists the candidates: construct, path, grammars, differences, the reauthoring it would replace.
- [ ] **Step 3:** Commit the probe. Send brainstorm the candidate list. **Stop here** until the maintainer rules which library rules move, and how a part no path names is named if most candidates reference one.

### Task 5: The library package, its check and adoption

**Files:**
- Create: `packages/rules/` (`package.json` named `@sittir/rules`, `src/index.ts`, one module per library rule under `src/<construct>.ts`)
- Create: `packages/rules/tests/library-check.test.ts`
- Modify: `packages/codegen/src/bindings/grammar-bindings.ts` (skip adopted kinds; refuse facts that target one), `packages/codegen/src/bindings/module.ts` (apply adopted rules last), `packages/tools/src/inventory/index.ts` (merge an adopted rule's claim; refuse captures on adopted kinds)
- Create: `packages/<lang>/library.ts` in a grammar that adopts (the list of adopted library rules)

**Interfaces:**
- Produces: `export interface LibraryRule { readonly path?: string; readonly rules: Readonly<Record<string, RuleBuilder>>; readonly witnesses?: Witnesses<InvalidSyntaxWitness | OtherKindWitness>; readonly conflicts?: readonly (readonly string[])[] }` in `packages/rules/src/index.ts`, with `RuleBuilder` the tree-sitter rule callback type the DSL already uses. A grammar's `library.ts` default-exports `readonly LibraryRule[]`.
- Produces: `checkLibraryRule(rule: LibraryRule, vocabulary): readonly LibraryRuleIssue[]`, refusing a kind name that isn't `boundKindName(path)` and a path whose slots and flags the rule's fields don't produce.

- [ ] **Step 1: Failing tests.** `library-check.test.ts`: `checkLibraryRule` refuses a rule whose kind name isn't `boundKindName` of its path, and one missing a slot its path declares. `grammar-bindings.test.ts`: `it('an adopted kind gets no patch, rename, wrap or split')`, `it('a bindings.scm capture on an adopted kind is refused')`, `it('an adopted rule naming a kind the grammar lacks is refused, naming it')` (Review Focus 3, 4), and `it('an adoption that replaces an upstream rule records renamedFrom')`.
- [ ] **Step 2:** Run; they fail.
- [ ] **Step 3:** Implement `LibraryRule` and `checkLibraryRule`; the derivation reads a grammar's `library.ts`, skips adopted kinds and takes each rule's path as that kind's claim; `printBindingsModule` applies adopted rules as `rules:` entries after the renames.
- [ ] **Step 4:** Tests pass; the package type-checks under tsrs; commit with glossary entries for every new export.

### Task 6 onward: one library rule per commit

For each library rule the maintainer approved in Task 4, one task and one commit:

- [ ] **Step 1:** Write `packages/rules/src/<construct>.ts` from the seed report's shared shape, to the language's grammar. Its witnesses: the forms it accepts and refuses, each citing its production, and the valid neighbours that must still parse.
- [ ] **Step 2:** Witness test: each witness through the grammar and through the language's compiler (`judges.mts`); they agree.
- [ ] **Step 3:** Adopt it in each of typescript, rust and python that spell the construct this way: add it to `library.ts`, delete the reauthoring or edits it replaces.
- [ ] **Step 4:** Verify: where the library rule equals the replaced reauthoring, every generated output is byte-identical. Otherwise, each validation row it moves is named with its reason, and a corpus case that now reads differently because upstream was wrong is replaced by a corrected local entry.
- [ ] **Step 5:** Three-way verification; commit; tick the task here and update Status.

### Later: a label diff for witnessed reauthorings

Out of scope until this plan's library tasks need it. A witnessed cause proves the forms its witnesses cite, not that the body changes nothing else (the authoring DSL spec, §3.4, "Known limit of a witnessed cause"); today a reviewer checks the rest.

- [ ] **Step 1: Failing test.** A rule reauthored with `accepts-invalid-syntax` whose body also renames a slot (or drops one, or adds a hand-written alias) gets a non-blocking record naming each label it adds, drops or renames. The same rule without that change gets none.
- [ ] **Step 2:** Implement: walk the expanded authored body and the enriched upstream body with the regrouping proof's walk (`regroupingShape`'s expansion), collect the hand-written field and alias labels on each side, and record the difference on the rule.
- [ ] **Step 3:** What it won't catch, stated in the record's glossary entry: a narrowing inside a slot it keeps, such as an arm dropped from a slot's content, is a content change with the same labels; the reviewer still checks that.

### Later: join-seam reachability from the parse stack

Out of scope until a narrowing needs it; rust's `let` narrowing does. Rust's `let_declaration` takes `_pattern_no_top_alt`, witnessed by `fn g(y: E) { let E::A(x) | E::B(x) = y; }` (rustc: "`let` bindings require top-level or-patterns in parentheses"; upstream reads it clean). It waits on this task. The narrowing gives `let` its own parse states, and with them goes the only check that proved six closure-parameter seams' `next` arm (`..` then `=`, in the lex state the closure's pattern-initial `..` is lexed in). No context that reaches that lex state can put `=` after `..`, so no instance proves it, and the seams stay unproven. A test on the state after the shift alone can't decide it: tree-sitter merges that state with the `let` contexts' state, where a reduction does admit `=`.

- [ ] **Step 1: Failing tests.** A (lex state, pair) whose only admitting path runs through a merged successor reached from another context is decided unreachable, and its check leaves the kept list with that verdict and its table evidence recorded. One a parse does reach, including through a reduction or a GLR fork, stays kept.
- [ ] **Step 2:** Implement: for a check left `unbuildable` because every sighting's instance lexed the token in another state (or there was no sighting), simulate from each parse state in that lex state that shifts `previous`. Follow tree-sitter's own parse actions (each reduction's symbol and length, the goto from the stack the state was entered with, every action of a conflicting entry) and ask whether any path admits a token that starts with `next`. The actions come from tree-sitter's generated tables, not from the prover's walk; design reviews the shape before code.
- [ ] **Step 3:** Each grammar's `join-seams.json` changes only by checks that leave the kept list as unreachable, each named with its evidence; validation rows +0 −0. Then the `let` narrowing lands as its own commit with its witness, and the six closure seams leave as unreachable.
