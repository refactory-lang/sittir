# Permutation Phrase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (inline; no subagents in this repo). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the grammar DSL gains `permutation(…)`, and java's modifiers become a permutation phrase on each declaration, with each part its own field of the declaration.

**Architecture:**
- A DSL primitive lowers a phrase to `seq` (a choice of seqs, each sequence once) or `repeat` (`repeat(choice(…))`) by its count, and stamps which lowering it took.
- Link reads the stamp, so each part is one field of the holder in both lowerings.
- Java's layer reauthors its declaration rules with the phrase, under `accepts-invalid-syntax`, and its `modifiers` kind goes.

**Spec:** `docs/superpowers/specs/2026-12-05-permutation-phrase-design.md`, approved 2026-12-05 with the threshold at 64. It is the authority. Also read the builder-exclusions spec's "Order" (`docs/superpowers/specs/2026-10-19-builder-exclusions-design.md`).

**Base:** master after the grammar rule library merges (`feat/rule-library`). Java exists only on that branch, and so does the answer this plan reuses from its Task 1c Step 1: how the corpus-tree validators read a kind the layer removed. If the work must start sooner, the branch stacks on `feat/rule-library` with its PR based there, and the two merge top down. The implementer is named then.

**Status:** written 2026-12-05 by sittir-design. Not started. Ruling R1 is needed before Task 3.

## Rulings needed before code

- **R1. A part read twice, under the `repeat` lowering.** The spec says the read keeps the first and sets the node's `Excluded` bit (builder-exclusions spec, §7). Neither exists in code: there is no `excludedBy`, no `exclusionGroups` stamp, no contexts mask, and no `Excluded` bit, on master or on the rule library at `7023fd1a8`.
  - Design's proposal: until the builder-exclusions primitive lands, the read keeps the first occurrence and marks nothing. The variance record with its witnesses is the record that the parse admits it.
  - An untouched node still renders as its source slice. A rebuilt node holds the part once.
  - When the primitive lands, the read sets the bit as the spec says.
  - This amends the approved spec, so it goes to the user.
- **Not in this plan:** javac's other illegal combinations, such as `abstract final`, are exclusions, and the exclusions primitive isn't built. They stay unrefused by the builders, as today.

## Global Constraints

- **Generated outputs are never hand-edited:** `packages/*/src/*`, `packages/*/.sittir/*`, `rust/crates/sittir-*/src/*`.
- **History and commits.** No stash, amend, rebase, revert or force-push. Never `--no-verify`. Commit by pathspec. Check in one call, then commit in a separate call.
- **The grammar runs twice.** `permutation` is imported by grammar files that tree-sitter's CLI runs, so its module and everything it imports are erasable TypeScript.
- **Glossary, not comments.** No explanatory comments in `packages/{codegen,common,tools,types}/src`. Each new declaration gets its glossary entry in the same commit, through `mcp__infigraph__doc_entry`.
- **Naming.** No spec, plan, PR or task numbers in code, comments or docs, and no new jargon.
  - The words are the spec's: permutation phrase, part, the `seq` lowering, the `repeat` lowering, the count, the threshold, the stamp.
  - A field name the vocabulary, the bindings or the JLS doesn't already give is a stop.
- **Three-way verification** before every commit that can change what the pipeline reads, renders, parses or validates: targeted probes, `sittir validate history` across every grammar with numbers compared, and the full suite plus the cargo workspace.
- **A failed gate stops the work.** Keep the failing state, with no revert, and report to sittir-design and sittir-brainstorm.
- **Tooling.** Use `tsrs` for type-checks. grep inside a Bash command is blocked: use Infigraph `search` (`regex=true`).
- **The PR.** No merge and no arming without the user's word. The body starts `Owner: <the implementer>`. Every API change goes to the user through brainstorm.

## Stop rules

Stop, keep the tree as it is, and send sittir-design (copy sittir-brainstorm) the file, the step and the output, when any of these happens:
1. Task 1's census differs from § What is known.
2. A stable grammar's generated output moves anywhere outside § Expected generated diff.
3. Tree-sitter reports a conflict, or refuses a lowering.
4. A count differs from the spec's: 4, 15, 64, 325 and 1,956 for 2 to 6 optional single-keyword parts, and 10 for `declare` beside a three-keyword access.
5. A bindings claim can't move onto its declaration.
6. A part needs a field name that neither the vocabulary, nor the bindings, nor the JLS gives.
7. A step's output differs from its Expected line.

## What is known

Design's census, at rule library `e559e1920`:
- **Rules:** java's `modifiers` kind is held by 18 rules: `annotation_type_declaration`, `annotation_type_element_declaration`, `catch_formal_parameter`, `class_declaration`, `compact_constructor_declaration`, `constant_declaration`, `constructor_declaration`, `enhanced_for_statement`, `enum_constant`, `enum_declaration`, `field_declaration`, `formal_parameter`, `interface_declaration`, `local_variable_declaration`, `method_declaration`, `record_declaration`, `resource_arm`, `spread_parameter`. `requires_modifier` is repeated in `requires_module_directive`.
- **Bindings:** `packages/java/bindings.scm` claims through `modifiers` on lines 13, 23, 24, 31, 32, 40 and 45–57, and `(modifiers) @modifier` on line 186.
- **Corpus:** the upstream corpus's expected trees hold 52 `modifiers` nodes, in 3 files.
- **javac 21:** each rule admits exactly its JLS production's keywords (the spec's § Reach, Java).

## Tasks

### Task 1: The census at the base

- [ ] **Step 1:** Repeat § What is known at the base: the rules, the claims, the corpus nodes.
  - Add java's portable paths that preset an access keyword or a flag through `modifiers`: field, method, constructor, enum, constant, class and local variable, with their refinements.
  - Add what reads the portable `modifier` path that line 186 claims.
  - **Expected:** § What is known. A difference is stop 1.
- [ ] **Step 2:** Take from the rule library's Task 1c Step 1 how the corpus-tree validators read a kind the layer removed. If that answer was a stop for design, this plan waits on its ruling.
- [ ] **Step 3: Probe tree-sitter with the stamp.** Write a `grammar.json` rule whose `CHOICE` and `REPEAT1` carry an `annotations` member, as a choice arm carries `variantOf`, and run tree-sitter 0.27.1's `generate` on it.
  - **Expected:** it generates. If it doesn't, find where sittir drops `annotations` before tree-sitter reads `grammar.json`, and record it. A stamp that can't reach `grammar.json` is a stop.

### Task 2: `permutation` in the DSL, tests first

**Files:** `packages/codegen/src/dsl/primitives/permutation.ts` (new), exported from `packages/codegen/src/dsl/dsl-authoring.ts`; `RuleAnnotations` in `packages/codegen/src/types/rule.ts`; tests beside the primitives' own.

- [ ] **Step 1: Red tests,** over hand-built parts:
  - **The count:**
    - 4, 15, 64, 325 and 1,956 for 2 to 6 optional keywords;
    - 10 for `declare` beside a choice of three keywords;
    - fewer when a part is required: the sets counted hold every required part.
  - **The lowering by count:** 64 lowers to `seq` and 65 to `repeat`. A phrase with a `repeat(x)` part lowers to `repeat` whatever its count.
  - **The `seq` shape:**
    - each sequence appears once, factored by shared prefix: each part leads one arm, followed by `optional` of the phrase of the other parts;
    - no arm is a seq of optionals;
    - a choice part's arms share its one position in the prefix.
  - **The `repeat` shape:** `repeat1(choice(…))`, each part under its field, and a repeated part's items under theirs.
  - **The stamp:** the lowered rule carries `annotations` naming the lowering (`seq` or `repeat`) and the parts with their fields, through `withAnnotations` (`packages/codegen/src/dsl/annotations.ts`).
  - **Non-empty:** `permutation(…)` never matches the empty string. A holder writes `optional(permutation(…))` where every part may be absent, so `optional` of the `repeat` lowering is `repeat(choice(…))`, the spec's shape, and a hidden rule may hold the `seq` lowering.

  **Expected:** red; the module doesn't exist.
- [ ] **Step 2:** Write `permutation(part, …)` with one exported threshold constant, 64.
  - A part is a keyword, a `choice` of keywords, or `repeat(x)`, each under its field, and is optional unless the author marks it required. Name that marking with the DSL's existing words; a new word is stop 6.
  - Step 1 passes.
- [ ] **Step 3: Tree-sitter generates each lowering** in the primitive's tests, over a scratch grammar outside the repo:
  - 2–6 optional parts, each lowering;
  - a choice part;
  - a `seq` lowering shared by three holders as one hidden rule.

  **Expected:** no conflicts, and the spec's § Measured states within 5%.
- [ ] **Step 4:** Glossary entries for `permutation`, its threshold constant and the stamp's annotation member.

### Task 3: The model reads the stamp (after R1)

**Files:** link, where a slot's multiplicity and its field are derived from a rule; the native read of a singular slot; tests beside them. Find each site with Infigraph `search` and `get_doc_context`, and list them in the ledger before editing.

- [ ] **Step 1: Red tests,** over a scratch grammar with one holder in each lowering:
  - each part is one slot of the holder: a keyword is a flag, a choice part a slot whose kinds are fixed text, a repeated part a list slot;
  - under the `repeat` lowering, a keyword part is singular, although tree-sitter's node types call its field multiple;
  - a `seq` lowering held by a hidden rule puts its parts on each holder;
  - a read of `static static` under the `repeat` lowering keeps one `static` (R1);
  - a read in any order fills the same slots.

  **Expected:** red.
- [ ] **Step 2:** Link reads the stamp once, where the rule is resolved, and stamps each part's slot (standard 3). No later pass reads the rule again by name.
- [ ] **Step 3:** The read of a singular slot that meets its field twice keeps the first (R1). Step 1 passes in object and arena storage.

### Task 4: Java's declarations take the phrase

**Files:** `packages/java/grammar.sittir.ts`; `packages/java/bindings.scm`; `packages/tools/src/__tests__/reauthor-witness.test.ts`.

- [ ] **Step 1: Red cases.**
  - **Builds,** through the interpreter and the generated root (`bothBuilds`), each rendered and parsed back with the same kinds:
    - `declaration.member.field.private`, type `int`, declarator `x`, `$flags` `['readonly', 'static']` and then `['static', 'readonly']`: `private static final int x;` both times;
    - a read of `public @A static int x;`, rebuilt: `@A public static int x;`;
    - `requires transitive static java.sql;` from a structure with both flags, whatever their order.
  - **Witnesses:**
    - the grammar's own parser refuses `requires static static java.sql;` (the `seq` lowering);
    - `static static int x` and `public private int x` are recorded as variance: both parsers accept them, and the builders can't build them.
  - **Expected:** red.
- [ ] **Step 2:** Each rule takes `permutation(…)` of the parts its JLS production admits, as the spec's § Reach, Java gives them, where `optional($.modifiers)` stood.
  - The parts go in the production's order. `method_declaration` takes `default` after `abstract`, as InterfaceMethodModifier lists it.
  - A "more than one of" rule is one choice part: access; and on a class, one of `final`, `sealed`, `non-sealed`.
  - `enum_constant` takes its annotations as a list, not a phrase.
  - `requires_module_directive` takes `permutation(transitive, static)` in place of its `repeat(requires_modifier)`.
  - The `modifiers` kind goes, and `requires_modifier` goes if nothing else holds it.
  - Cause `accepts-invalid-syntax`, with the witnesses above.
- [ ] **Step 3: The bindings move onto the declaration.**
  - `(field_declaration (modifiers "static" @static))` becomes `(field_declaration "static" @static)`, and every claim of § What is known moves the same way, refinements included.
  - `(modifiers) @modifier` goes, with what Task 1 found reads it.
  - A claim that can't move is stop 5.
- [ ] **Step 4:** Step 1 passes in object and arena storage.

### Task 5: The validators read a phrase's parts as a set

**Files:** `packages/tools/src/validate/read-render-parse.ts` (`astStructuralDiff`, `AstTolerance`); `packages/tools/src/validate/common.ts` (`loadFlagTokens`); `packages/tools/src/validate/__tests__/ast-flag-reorder.test.ts`.

- [ ] **Step 1: Red tests,** beside the flag-reorder tests:
  - java's `public @A static int x;` against `@A public static int x;` passes and records the reorder;
  - a changed set of parts still mismatches;
  - a reorder of anything outside a phrase still mismatches.

  **Expected:** red. The annotation isn't a flag token.
- [ ] **Step 2:** The tolerance reads each kind's phrase parts from the stamp, through the node model, beside the flag tokens. The flag tokens stay for typescript's field until that field takes a phrase.
- [ ] **Step 3:** Step 1 passes, and the existing flag-reorder tests pass unchanged.

### Task 6: Regen and gates

- [ ] **Step 1:** `pnpm run regen:all`, then `gen` for go, java and csharp.
  - **Expected generated diff, java only:**
    - its parser, `grammar.json` and node types: the `modifiers` kind gone, the parts as fields of each declaration, and the stamps on the lowered rules;
    - its node model, builders, render bodies and table routes: each declaration's builder takes its parts, the `modifiers` builder is gone, and each flag presets its own slot on the declaration;
    - the kind ids after `modifiers` in java's symbol table, shifted;
    - its `grammar-diagnostics.json`: the four field paths' `portable-emit-unfit-slot` rows ("flag static's preset is not one keyword") gone, so its generated `build.ts` gains their functions.
  - No other grammar moves (stop 2).
- [ ] **Step 2:** Task 2's, Task 3's, Task 4's and Task 5's tests pass. Then run the three-way verification.
  - No pass count falls.
  - A moved java row is named with its cause. The 52 corpus nodes are read as Task 1 Step 2 says.
  - Ceilings only fall.
- [ ] **Step 3:** The full unit suite and the cargo workspace. Isolate a new failure with a WIP commit and a detached switch to the base, never a stash.
- [ ] **Step 4: Commit** by pathspec, in this order:
  1. the primitive and its tests;
  2. the model;
  3. java's layer, bindings and generated outputs;
  4. the validators.

### Task 7: Glossary, review and PR

- [ ] **Step 1:** `mcp__infigraph__missing_docs` and `stale_docs` over the changed directories. Write and fix the entries.
- [ ] **Step 2:** A Codex adversarial review of the branch against its base.
- [ ] **Step 3:** Open the PR, `Owner: <the implementer>`, with:
  - the census;
  - the API rows: java's `modifiers` kind and builder go, each declaration's builder takes its parts, and `requires_modifier` goes if Step 2 of Task 4 removed it;
  - R1's ruling;
  - every `Ruling:` from the ledger.

## Later

- **Typescript's class field** takes `permutation(abstract?, readonly?)` and `permutation(declare?, access?)`, which lower to `seq` (counts 4 and 10). That replaces its spelled-out second arm. First check whether the builder-exclusions "Order" rule about a later arm being only the source's other order has any case left (the spec's Not checked). A stable grammar's output moves, so that gets its own plan.
- **C#** takes `seq(permutation(…), optional('partial'))` when it gets a build table, with its access pairs settled then.
