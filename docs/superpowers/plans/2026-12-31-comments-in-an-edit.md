# Comments in an edit: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task by task, inline and without subagents (rule 22 of `.claude/peers.md`). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** in an edit, `build.comment(text)` picks the form that fits the place, a side refuses a comment that can't stand there, and the builders of the forms have the vocabulary's names in every language.

**Architecture:** the draft already checks each entry when it is put on a side (`DraftEdit.#entryTaken` in `packages/common/src/with-draft.ts`) and refuses some comment kinds by kind and side (`refusedComments`). The form is picked at that point, and the refusal gains the place. The writer in `rust/crates/semmetree-core` moves a comment that nobody put where it stands. Names come from `bindings.scm` through the generated `grammar.bindings.ts`.

**Tech stack:** TypeScript (codegen, `@semmetree/common`), Rust (`semmetree-core`), the generated packages.

**Spec:** [builders, "Comments"](../specs/2026-12-25-builders-design.md#comments); [formatting, "A comment that ends its line"](../specs/2026-12-25-formatting-design.md#a-comment-that-ends-its-line); [lowerings, section 7](../specs/2026-12-30-lowerings-design.md#7-the-lowerings-for-comments). Read them first. This plan doesn't restate them.

**Reviewer:** smtree-brainstorm. Each task is a PR of its own.

## Global constraints

- Generated outputs are never hand-edited: fix the emitter and regenerate.
- Nothing reads a generated table at run time. A language's facts are generated code, a `switch` on the kind and the slot.
- No name of a comment form is written by hand, in no emitter and in no grammar.
- A program that edits no comment runs nothing new. A render without a comment that ends its line pays nothing.
- No full test suite locally; CI runs it on the draft PR. Speed is judged on ARM64.
- New exported declarations get their glossary entry in the same PR.

## Order

| task | executor | waits for |
| --- | --- | --- |
| 1. Python's half of the writer | smtree-implement | nothing |
| 2. The names of the forms | smtree-vocab, in the grammar bundle | nothing |
| 3. `build.comment(text)` picks the form | smtree-engine-api | 1 for python, 2 for the names |
| 4. A side refuses what can't stand there | smtree-engine-api | 3, and for typescript and go the fact "a line may end here" (smtree-vocab, `.smtree/join-seams.json`) |
| 5. The writer for typescript and go, and the end of the interim rule | smtree-implement, smtree-tooling | the same fact, and the PR that carries comments through the portable API |

## Review focus

- **A part that is moved after its comment was put there** (`splice`, a swap): the form of `build.comment` is picked again, and a comment with a form of its own is checked again. Task 3 Step 1, Task 4 Step 1.
- **A comment on the first part of a part:** `a` in `return a + b` stands behind `return` too. Task 4 Step 1.
- **Two comments on one part, one of them moved:** they never share a line, so no text is swallowed. Task 1 Step 1.
- **A comment kept in a variable and put on two sides:** each gets the form of its own place. Task 3 Step 1.
- **Text that reads as another form:** `'* x'` in a block comment, `'/ x'` in rust's line comment. The space in front keeps it a plain comment. Task 3 Step 1.

---

### Task 1: Python's half of the writer

**Status:** on `feat/python-comment-line-end`: the parked `feat/comment-ends-line` converted to the new names, over PR 1943 and PR 1945. It takes nothing of PR 1824's writer. Steps 1 to 4 and 6 are in, except that a held comment and one already in copied source still share a line. Step 5 runs on the final head.

**Files:**
- Modify: `rust/crates/semmetree-core/src/spacing.rs`, `rust/crates/semmetree-core/src/spacing/splice.rs`, `rust/crates/semmetree-core/src/options.rs`
- Modify: `packages/python/grammar.smtree.ts`, one line: `layout: { newline: { outside: '\\', within: '' } }`, as formatting section 7 says. It changes options only: python's parser comes out unchanged. The line is a commit of its own, with the code that reads it (smtree-vocab, 2026-12-31: it can ride in this PR)
- Modify: `listsMayBreak` in `packages/codegen/src/dsl/wire/options-block.ts`, which refuses every form but `'lists'` today. It takes python's form too and answers false for it: python's lists don't break for a line width yet (formatting section 11)
- Test: `packages/python/tests/comment-ends-line.test.ts`, `rust/crates/semmetree-core/tests/`

**Interfaces:**
- Consumes: `SpacingWriter::defer_trailing`, `write_deferred` and `hold_line_end`, and the held comment of the branch
- Produces: in python, a comment that ends its line outside of brackets is written before the next line break of the output. The parked branch's rule for the other languages came with it, as [formatting section 5](../specs/2026-12-25-formatting-design.md#a-comment-that-ends-its-line) gives it until their fact is derived: rust, java and c# write such a comment past a following `;`, `,`, `)` or `]`, typescript and go past `;` or `,`

- [ ] **Step 1: The failing tests,** each through an edit of parsed code and in both storages:

```ts
expect(commented('def f():\n    return y\n', 'y', 'leading', '# c')).toBe('def f():\n    return y # c\n');
expect(commented('x = y\n', 'y', 'leading', '# c')).toBe('x = y # c\n');
expect(commented('while c:\n    g()\n', 'c', 'leading', '# c')).toBe('while c: # c\n    g()\n');
expect(commented('if x: a; b\n', 'a', 'trailing', '# c')).toBe('if x: a; b # c\n');
expect(commented('f(a, b)\n', 'b', 'leading', '# c')).toBe('f(a, # c\nb)\n');
expect(commented('x = a + b\n', 'b', 'leading', '# c1', '# c2')).toBe('x = a + b # c1\n# c2\n');
```

	One test each for a statement over several lines, a string over several lines, and a line that ends in `\`, with the outputs of section 5, "Where the line ends".
- [ ] **Step 2:** Run `pnpm exec vitest run packages/python/tests/comment-ends-line.test.ts`; they fail with the comment in its place.
- [ ] **Step 3:** One test for `listsMayBreak`: `{ newline: 'lists' }` is true, `{ newline: { outside: '\\', within: '' } }` is false, any other shape is refused as today. Then the writer counts the open `(`, `[` and `{` of the tokens it writes and of the source it copies, for a language whose `layout.newline` says so. A comment that ends its line at depth 0 is held until the next line break between two tokens.
- [ ] **Step 4:** The tests pass. The other languages' `comment-ends-line` tests of the branch came with their rule; Task 5 takes the gaps that need the fact.
- [ ] **Step 5:** A render without comments in a paired ARM64 run, python and typescript: no slower row.
- [ ] **Step 6: The interim rule.** If the portable API carries comments on master by then, the same PR takes python out of the rule that puts a carried comment above the statement: `return /* n */ x;` from rust gives `return x # n`.
- [ ] **Step 7:** Commit, push, draft PR. Its text lists the outputs that change in python.

### Task 2: The names of the forms come from the bindings

**Status:** not started.

**Files:**
- Modify: the derivation in `packages/codegen/src/bindings/grammar-bindings.ts` and `packages/codegen/src/bindings/module.ts`; the emitter of the builder namespace, `packages/codegen/src/emitters/overlays/builder-namespace.ts`
- Regenerate: every package with a `bindings.scm`
- Test: `packages/codegen/src/bindings/__tests__/grammar-bindings.test.ts`, `packages/<lang>/tests/nodes.test.ts`

**Interfaces:**
- Produces: `build.comment.line`, `build.comment.block`, `build.comment.block.doc` and `build.comment.line.doc`, each where `bindings.scm` claims the path, and `build.comment(text)` in all six languages. Java's `trivia.comment` is there

- [ ] **Step 1: The failing test.** For each language, the names under `build.comment` are exactly the paths under `comment` that its `bindings.scm` claims, `comment.html` and `comment.text` aside; and `lineComment`, `blockComment`, `commentArm1` and `commentArm2` are no builders:

```ts
expect(namesUnder(java.build.comment)).toEqual(['block', 'block.doc', 'line']);
expect(namesUnder(python.build.comment)).toEqual(['line']);
expect(namesUnder(rust.build.comment)).toEqual(['block', 'block.doc', 'block.doc.inner', 'line', 'line.doc', 'line.doc.inner']);
```

- [ ] **Step 2:** C#'s arms get names in its grammar first: `variant('line', { default: true })` and `variant('block')` on `comment`, as Go and TypeScript have them. `arm1` is a number that semmetree gave the arm, and in a public name it is a bug (the user, 2026-12-31). Then the generated layer writes the names. Kinds that bindings claim take the name of their path anyway once [renames reach the parser](../specs/2026-12-25-grammar-rules-design.md#4-kind-renames-reach-the-parser); if that hasn't landed, only the builder's route is written here, from the same derivation. No list of comment kinds in the generator.
- [ ] **Step 3: A doc builder writes its marks.** `comment.block.doc('Adds two numbers.')` is `/** Adds two numbers. */`; `'a\nb'` is `/**⏎ * a⏎ * b⏎ */`; rust's and c#'s `comment.line.doc('a\nb')` is `/// a⏎/// b`. Put on a side, it stands on lines of its own. Today a block above a function stays on the function's line: `/** why */ function f() {`.
- [ ] **Step 4: Java takes a comment as text,** `'// c'` and `'/* c */'`.
- [ ] **Before Step 5, a question for the user:** may a plain builder refuse a text that reads as a doc comment, `comment.block('* x')`, and name the doc builder? Today it is the only way to write a doc comment by hand in typescript, java and c#, so nothing refuses it until `comment.block.doc` is there. Rust's cases are in issue 1901.
- [ ] **Step 5:** Every name that goes and every name that comes is an API row of the PR, by language, the kind names of [the spec's table](../specs/2026-12-25-builders-design.md#comments) included.

### Task 3: `build.comment(text)` and a bare text pick the form

**Status:** not started.

**Files:**
- Modify: `packages/common/src/with-draft.ts` (`#entryTaken`, and the check when the edit ends), `packages/common/src/trivia-entry.ts` (`textEntryOf`), `packages/codegen/src/emitters/draft-kinds.ts` and the emitter of `factories/draft.ts`
- Test: `packages/<lang>/tests/comment-form.test.ts` (new, one per language)

**Interfaces:**
- Consumes: Task 1 (python), Task 2 (names)
- Produces: a comment without a form as the result of a draft's `build.comment(text)`; the function that says where a part of a draft stands, which Task 4 uses: whether it starts a line, whether the line ends behind it, and the slots from it out to the root, `$update`'s own route included

- [ ] **Step 1: The failing tests,** in every language, typescript's shown:

```ts
expect(put('return y;', 'y', 'leading', 'why')).toBe('return /* why */ y;');
expect(put('return y;', 'return y;', 'leading', 'why')).toBe('// why\nreturn y;');
expect(put('return y;', 'return y;', 'trailing', 'why')).toBe('return y; // why');
expect(put('f(a, b);', 'a', 'trailing', 'why')).toBe('f(a /* why */, b);');
expect(put('return y;', 'return y;', 'leading', 'a\nb')).toBe('// a\n// b\nreturn y;');
expect(put('f(a, b);', 'b', 'leading', 'a\nb')).toBe('f(a, // a\n// b\nb);');
expect(() => put('return y;', 'y', 'leading', 'a\nb')).toThrow(/statement/);   // until Task 5
expect(put('return y;', 'y', 'leading', '* x')).toBe('return /* * x */ y;');
```

	`put` runs once with `build.comment(text)` and once with the bare text, and both give the same. Python: `return y # why`, `while c: # why`. In brackets the line may end, so there the comment stays at its item, by the writer's one rule: `f(# why⏎a, b)` for `a`, `f(a, # why⏎b)` for `b`. Then: a part moved from an own line into a line after the call gets the block form; one comment on two sides gets two forms; `side.at(-1)` shows the picked comment right after `push`; outside an edit `build.comment('why')` is `// why`.
- [ ] **Step 2:** The form is picked in `#entryTaken`, where the side is known, and again when the edit ends for a part that was moved. A part that was read says by its source whether it starts a line; a new one by what its list puts between two items. A line that python continues with `\` doesn't count.
- [ ] **Step 3: One space** behind the mark unless the text brings one, and before the closing mark of a block.
- [ ] **Step 4:** The [probe](../probes/2026-12-31-comment-forms/README.md) again, with `build.comment` in place of the marks: every place is the same code in typescript, go, python and rust.
- [ ] **Step 5:** The PR's behaviour row: a bare text gives `// why` and no longer `//why`.

### Task 4: A side refuses what can't stand there

**Status:** not started.

**Files:**
- Modify: `packages/common/src/with-draft.ts` (`#refusedBeside`, `#refuseBeside`), `packages/common/src/draft-kinds.ts` (`refusedComments`), `packages/codegen/src/emitters/draft-kinds.ts` (`refusedCommentsLines`), and the emitter of the draft's types
- Test: `packages/{typescript,go,python}/tests/comment-refused.test.ts`, `packages/{typescript,go,python}/tests/*.test-d.ts`

**Interfaces:**
- Consumes: Task 3's place of a part; per gap, whether a line may end there
- Produces: `refusedComments` answers for a place and no longer for a kind alone

- [ ] **Step 1: The failing tests.** Refused, by an error that names the side and `build.comment(text)`: typescript's and go's `'// c'` before the value of `return`, and before `a` in `return a + b`; go's behind `a` in `f(a, b)`; python's `'# c'` before `y` in `x = y` and before `a` in `x = a + b`. Taken: python's before `a` in `x = (a + b)`, every language's before `b` in `f(a, b)`. A part that is moved to such a place is refused when the edit ends.
- [ ] **Step 2: The types.** `draft.expression.$trivia.leading.push(build.comment.line('c'))` on typescript's `return` doesn't compile; on a call's argument it does. What the slot alone can't tell stays allowed.
- [ ] **Step 3: What came with its node is taken:** a commented node in a config, a setter, `$with`, a slot of a draft, and one that is moved.
- [ ] **Step 4:** The PR lists every place, by language and slot, that refuses a comment it takes today.

### Task 5: The writer for typescript and go, and the end of the interim rule

**Status:** not started.

**Files:**
- Modify: `rust/crates/semmetree-core/src/spacing.rs` and what carries the fact of a gap to it (`JoinArm`), the emitter that writes it
- Modify: the portable build's place for a carried comment (`packages/codegen/src/emitters/pinned/portable-build.ts`)
- Test: `packages/<lang>/tests/comment-ends-line.test.ts` from `feat/comment-ends-line`

**Interfaces:**
- Consumes: per gap, whether a line may end there, given to the writer with each text

- [ ] **Step 1:** Every row of the formatting spec's tables is a test in every language it names, and so are the outputs the parked branch got wrong: rust's parsed `f(// a⏎);` keeps its comment, and `a; // c⏎    // d` keeps the second line's indent.
- [ ] **Step 2:** The writer asks the three questions of section 5 at a gap where a comment has ended the line, and nowhere else.
- [ ] **Step 3:** `build.comment` with a text of several lines on a value gives `return y; // a⏎// b` in typescript and go; the refusal of Task 3 goes.
- [ ] **Step 4:** The portable build no longer puts a carried comment above the statement. Python drops out of that rule with Task 1, Step 6.
- [ ] **Step 5:** A render without comments in a paired ARM64 run: no slower row. One more call at each refused place was estimated and not measured.
