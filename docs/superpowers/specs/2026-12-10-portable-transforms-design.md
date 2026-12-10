# Portable transforms: the foundation and the everyday codemods

**Status:** approved, 2026-12-10 (the user: "Approve (Recommended)"). A fork of sittir-brainstorm wrote it at the user's request ("can we parallelize and fork another agent to start on the other specs?"), and brainstorm reviewed it. The user ruled its calls the same day, and the four more that design's review of what touches the portable API raised (§ Calls). It's the second spec of the shipped portable transforms (the user, 2026-12-09: "shipped portable api transforms/codemods/lowerings"). It depends on the first, the portable resolver (`docs/superpowers/specs/2026-12-10-portable-resolver-design.md`), which is in review.

## Why

The user, 2026-12-10, on what the shipped transforms are for: "I guess all three are goals". The three are:
- everyday codemods: rename, inline and extract;
- lowerings: rewriting a construct into what a language without it can say;
- moving code between languages.

The same day the user picked "A portable resolver", so names come from scopes, declarations and references stated as vocabulary facts. That's the resolver spec.

All three goals rest on one foundation, which brainstorm proposed when it recorded the goals (the wording is brainstorm's, not the user's):
1. match by portable path;
2. rewrite as portable structures;
3. write back only what changed.

This spec makes that foundation concrete and puts the three codemods on it. Lowerings and translation get scope notes only.

Today a codemod is written per grammar, against the low-level surface, by spelling. The project's own example renames a function by matching `name().$text()`, calls `$with.name(...)`, and rebuilds the root by hand (`examples/23-read-query-with.ts`, `renameInFile`). Nothing checks shadowing. Each rebuilt holder takes its gaps from the render options, so the written file changes in more places than the rename touched.

## Today

- **Match.** A query view's `ofType` takes a portable kind or namespace (`ofType(kinds.declaration.member)`). It selects what `is.declaration.member` holds for: the language's ids for the path go to the native walk, and a late filter runs the guards' own test where the ids don't decide the path (`query.ts::ofTypeSteps`). `where` adds slot conditions, and `is.<path>` tests a node's modifiers.
- **Read.** The run-time interpreter `portableRuntime(engine).read(node, carried)` gives a node's structure. The generated `engine.project(node)` replaces it (approved 2026-11-14), but no grammar generates its `portable/project.ts` yet. A projection holds no comments, and it keeps a node it can't express in place, as the node itself.
- **Build.** Each grammar generates `portableBuild`, one function per path, which calls the strict builders. A parsed node passed as input goes through, placed by its kind (the generated builders spec, "A node passed as input").
- **Edit.**
  - `$with` builds a new node. A rebuilt holder's gaps come from the render options (ruled 2026-11-15), and its untouched children keep their source bytes.
  - `$edit`'s list verbs (`insert`, `removeAt`, `replaceAt`, `move`) are designed in the node API spec and not built: no package holds `removeAt` (searched 2026-12-10).
  - `$set` edits in place, with the source as the node's template (the set-in-place spec, proposed 2026-11-26: "Let's consider handling all edits this way"; "it's a reference so it changes wherever it was referenced not just that path"). The parsed tree keeps a list of replaced ranges, each naming a node, the slot or side it replaces, its offset in the original source, and what now supplies the text. Only the comment-write case is built. The arena's replaced-range entry refuses a slot today (its test, `a_replaced_range_keeps_its_node_side_offset_and_row_in_four_words_and_refuses_a_slot`). The spec's seven questions are still open.
- **Write.** `engine.write` and `engine.create` return a `Pending` write. A `Project` stages changes across engines, shows them (`staged`, `diff`, `files`), and writes all or none (`save`).
- **Names.** The resolver answers, for one tree:
  - a reference's declarations, or why it has none;
  - a declaration's references;
  - what a name written at a point would resolve to;
  - a subtree's free names.

  It doesn't update after an edit.
- **Rust.** The published Rust API ("Rust tool authors", the user, 2026-12-10) edits by replacing slots of a data value whose untouched children stay references into the tree. Queries and the portable layer stay JavaScript's for now (that spec's non-goal).

## Goals

- **One transform, every language.** A transform is written once, over paths:
  - it matches by path;
  - it reads and writes slots by their portable names;
  - it builds new content as portable structures.

  It runs in every language whose composition has the paths it uses, and the types refuse it where a language lacks one (the bindings spec §8).
- **Only what changed is written.** Every byte outside the slots a transform changes is written as it was read, comments and spacing included.
- **Names only through the resolver.** A transform never finds, compares or chooses a name by its spelling.
- **Every written file is checked.** It reparses to the tree the transform built, or it isn't written.
- **Writes go through a transaction** (the user, 2026-12-10: "Yes, that", on "transaction/batch scoping?"). A transform never touches `$set` or the text. It hands its edits to a transaction, which reparses and checks every changed file and saves all or none. The caller scopes it: one per run by default, one per file or package, or several transforms chained in one. Today's `Project` (`staged`, `diff`, `save`) becomes it.
- **Rename, inline and extract ship on the foundation,** in every grammar the resolver covers.
- **Nothing when unused.** Parse, render and query pay nothing for transforms. A transform pays for:
  - one resolution;
  - a projection of each match;
  - its sets;
  - one render and one reparse per changed file.

## Non-goals

- **Members.** Renaming a method or a field, or anything reached through a type, is out, by the user's reach ruling ("File, then project", 2026-12-10). A member access's property is never rewritten. Its object is a name like any other.
- **Types.** No type is inferred. Extract copies the types written on the declarations it reads (§ Extract).
- **Formatting.** Built content takes the render options' layout. A transform doesn't re-lay what it didn't change.
- **Updating a resolution after an edit.** As in the resolver spec, a resolution answers for the tree it was made from.
- **Edits inside a macro call's tokens.** Rust's token trees aren't parsed into names (§ Rename, and call 8).
- **Edits that span languages.**

## Anti-goals

- **No resolution by spelling.** A name a rule can't settle is a refusal, never a guess.
- **No transform code per language.** A transform that needs a branch on a language is two paths or a feature, as the resolver's rules are.
- **No text outside the tree.** The written text is always a render of the edited tree, never a splice computed beside it.
- **No re-lay of untouched gaps.**
- **No partial write.** A transaction that refuses an edit, or whose check fails, writes nothing, and no other transaction is touched (call 7).

## Approaches

Running example, Rust, laid out unlike the render options' layout on purpose. Rename the parameter `w` to `width`:

```rust
fn area(w:u32, h:u32)->u32 { w*h } // area
```

### A. Structures in, structures out, written back in place (recommended)

| | |
|---|---|
| source | `fn area(w:u32, h:u32)->u32 { w*h } // area` |
| the portable match | the resolver's declaration of `w`, a `declaration.parameter`, and its one reference, the `left` of an `expression.binary.arithmetic.multiply` |
| the rewrite | the transform is given each match's structure and returns it with `name`, or `left`, set to `{ $path: 'identifier', $value: 'width' }`. Every other value is returned as it was given |
| the text written back | `fn area(width:u32, h:u32)->u32 { width*h } // area`. Two identifiers change and nothing else |

The foundation compares each returned structure with the one it gave.
- A value returned as given is its parsed node, written as its source bytes.
- A slot whose value changed is set in place, at the grammar slot its route reaches.
- The render then writes the source with only those ranges replaced, as the set-in-place spec renders a written side.

### B. Rebuild with `$with` up to the root (today's way)

| | |
|---|---|
| source | as above |
| the portable match | as above |
| the rewrite | `$with.name(…)` on the parameter, then `$with` on the parameter list, the function and the file, each holding its rebuilt child; likewise from the product up to the function |
| the text written back | each rebuilt holder's own gaps come from the render options, so roughly `fn area(width: u32, h:u32) -> u32 { width * h } // area`. The unchanged `h:u32` keeps its bytes; the re-laid gaps around it don't (not checked: the exact text) |

B works today, but it writes changes the transform didn't make. It also needs each match's holders, which a query doesn't yield (the node API spec defers `$ancestors`).

### C. Text edits spliced into the source

| | |
|---|---|
| source | as above |
| the portable match | as above |
| the rewrite | render `width` on its own, and make one text edit at each `w`'s byte span |
| the text written back | `fn area(width:u32, h:u32)->u32 { width*h } // area` |

C matches A on a leaf rename. It parts from A in three cases:
- A multi-line replacement needs its indentation computed by the caller. A's in-place render computes it (the arena-trees spec's rule for a replaced range).
- Nested edits need their offsets composed by hand. A's sets compose, because a node is a reference.
- Until a reparse, the edited text has no tree. That breaks the anti-goal "no text outside the tree".

**Recommendation: A.** It's the only one that meets "only what changed is written" by construction, for slots and tokens (§ A transform). It finishes a mechanism the user already chose for every edit, of which the side writes are built. A's replaced ranges also give C's output for free: each range is an original offset, a length and new text, which a tool can hand to an editor.

## The end state

```mermaid
flowchart LR
  src["source files"] -->|"parse"| trees["parsed trees"]
  trees -->|"resolve"| res["resolution: declarations, references, free names"]
  trees -->|"match by path: ofType, where"| matches["matches, in tree order"]
  matches -->|"project"| given["each match's structure; its values remember their parsed nodes"]
  given -->|"the transform"| returned["the structure it returns"]
  res -.->|"names only through it"| returned
  returned -->|"compare with what was given"| sets["sets in place, at the changed slots only"]
  sets -->|"render: the source is the template"| text["new text"]
  text -->|"reparse and compare"| check{"same tree?"}
  check -->|"yes"| staged["staged in the transaction: diff, then save all or none"]
  check -->|"no"| refused["nothing written; the first difference reported"]
```

### A transform

- **A transform is a path to match and a rewrite.** The rewrite takes one match's structure, and the run's resolution. It returns a structure, the same one to leave the match alone, or nothing to skip it.
- **A match's structure is its projection.** Every object the runner projects remembers its parsed node, in a weak map the runner fills when it projects a match. A parse's own projection is unchanged, so parse, render and query pay nothing, and a match pays one entry per object of its projection. A primitive leaf keeps its node through its holder: a transform asks the runner for it by holder and slot and returns that node, so a moved literal keeps its spelling (the user, 2026-12-10: "Runner lookup"). A primitive moved without it is rebuilt from its value (`0x1F` becomes `31`). A value returned as given is that parsed node, written as its source bytes. A new structure is built through the language's `portableBuild`.
- **The comparison is by identity, then by slot.**
  - The same object is unchanged.
  - A new object of the same `$path` is compared slot by slot, recursively.
  - A value of another path, a scalar that differs, or a new value is set in place at its slot.
  - A changed list goes through `$edit`'s verbs on the list's holder, per slot, which rebuild the list and its owner (the node API spec § 9). A kept item is written as its source bytes and keeps the comments on its sides, a removed item takes its own with it, and every gap renders from the options, where an item followed by a blank line in the source keeps it. "Only what changed is written" holds for slots and tokens and stops at an edited list (the user, 2026-12-10: "Keep the rebuild", then "Yes, withdraw call 10"). The verbs aren't built, so they join `$set` on slots as this work's prerequisite.
  - A changed value kept in a node's path or its `$modifiers` (an operator, an access level, a modifier keyword) is set in place at the token that spells it. A rename sets an identifier's own text, keyed by the identifier, which has one holder. A replaced range may name a node's own token beside a slot or a side (the user, 2026-12-10: "Yes, in place").
- **A set lands at the grammar slot the portable slot's route reaches.** Where the route passes through a container the source lacks (a python function gaining a return type), the set builds the container through its seat, as a build does.
- **Matches are found before any write, in tree order.** A match inside another match's subtree is rewritten first. Since a node is a reference, an outer rewrite that returns the inner node as given carries the inner edit with it. One that drops the inner node drops its edit.

### Names

- A transform reads names only through the resolver:
  - a declaration's references;
  - a reference's declarations;
  - what a name written at a point would resolve to;
  - a subtree's free names.
- **A new name is checked where it will be written and where it will be seen.** A rename's target, an extracted function's name and a lowering's temporary must each resolve to nothing at the point they're declared, and must capture no reference that resolves elsewhere today.
- **A refusal names its reason:** the resolver's `external`, `dynamic`, `member`, `undeclared` or `unclassified`, or a capture with both declarations.

### Writing back

- **One resolution per run.** Every edit of a run is planned from one resolution, before any is applied. A second transform in the same transaction runs on the first's result, after a reparse and a new resolution, and the two save together.
- **The render writes the source as the template,** with only the set ranges filled by their new values (the set-in-place spec's render, extended from sides to slots).
- **The check.** Each changed file is reparsed, and its projection must equal the projection of the tree the transform built. A node a projection keeps as itself (an error node, an unclaimed kind) compares by `$type` and source text. The written bytes outside the replaced ranges must equal the source, which catches a lost or doubled comment that no projection shows. An edited list's replaced range is its owner's whole range, the file for a top-level statement, so the comments inside each replaced range are compared too: in order, they must equal those of the tree the transform built (the user, 2026-12-10: "Compare comments too"). It costs one pass over the comments in the replaced ranges of both trees, paid on write only. A file that differs is not written. The report names the file and the first path that differs. This is where a missing parenthesis or a form the grammar can't take is caught.
- **The transaction.** Each changed file is a staged change in its transaction: `diff()` shows it, and `save()` writes every file of the transaction or none. A refused edit or a failed check aborts its own transaction only.
- **Text edits for editors.** A run can also return each file's replaced ranges as text edits (an original offset, a length and the new text), read from the same list. They aren't a second source. An edited list's text edit spans its owner.

### Where it runs

The foundation runs in JavaScript, on the portable engine, in both storages. The in-place render is native. The resolver is native, so Rust tool authors have it now. They get transforms when the portable layer comes to Rust (call 12).

## The codemods

### Rename

**Input:** a declaration, or a reference to one, and a new name.

**What it does:**
1. It takes every declaration of the name the resolver finds in that scope, such as Python's repeated assignments, and their references. In the project tier, an exported name's references are reached through the module adapters.
2. It refuses when any of these hold:
   - a declaration is `external` or a member;
   - a reference in the declaration's scope is `dynamic`;
   - the new name already resolves to a declaration in the same scope;
   - at any reference, the new name would resolve to a nearer declaration (capture);
   - a reference that today resolves outside the scope to a declaration of the new name would resolve to the renamed one (reverse capture).
3. It sets each declaration's `name` and each reference's identifier to the new name. Only identifiers' text changes.

**Rust.** Rename the `let w` to `scaled`:

```rust
fn area(w: u32, h: u32) -> u32 {
    let w = w * 2; // doubled
    w * h
}
```

```rust
fn area(w: u32, h: u32) -> u32 {
    let scaled = w * 2; // doubled
    scaled * h
}
```

The initializer's `w` resolves to the parameter, since a `let`'s name is visible only after it, so it stays. Renaming the `let w` to `h` is refused by reverse capture: the existing reference `h` would resolve to the renamed `let`.

**Python.** Rename the module's `total` to `grand_total`:

```python
total = 0

def add(n):
    global total
    total += n
```

```python
grand_total = 0

def add(n):
    global grand_total
    grand_total += n
```

`global` redirects `total` to the module's scope, so both names in `add` are its references. Without `global`, `total += n` would be the function's own local and stay unchanged. Not checked: how `statement.global`'s names read, as declarations or as references. The resolver's census settles it.

**Rust's macro calls.** A name inside `println!("{}", w)` is a token, not a reference, so the resolver doesn't see it, and a rename that leaves it unchanged breaks the program. Call 8 decides what happens.

**Imports and exports.** Renaming an imported name's local side sets the binding's `name`. The other side is absent where the source wrote no rename, so the rename fills it with the old name, and `import { a }` becomes `import { a as b }` (the bindings spec §3.6, rules 2 and 3). Two forms can't be renamed that way, and the rename refuses them, naming the form:
- python's `import a.b`, which declares `a`: `import a.b as c` declares `c` as `a.b` itself, a different binding;
- java's single-type import, which has no rename.

The refusal's word is left to the plan, with the report's format.

### Inline

**Input:** a variable's declaration, with its value.

**What it does:**
1. It refuses unless the name has one declaration and no reference that writes it: an assignment's target, a compound assignment or an update.
2. Each of the value's free names must resolve, at every reference, to the declaration it resolves to at the declaration. Otherwise it refuses as a capture.
3. It refuses a value whose evaluation the move could change (call 9).
4. It sets each reference's slot to the value, given as its parsed node, so the value keeps its source spelling. An operand that binds looser than its new holder is parenthesized (call 11).
5. It removes the declaration from its list with `$edit`'s `removeAt`, which rebuilds the list. The declaration takes the comments on its sides with it.

**Typescript:**

```ts
const rate = 0.2; // VAT
const tax = price * rate;
```

```ts
const tax = price * 0.2;
```

The comment `// VAT` was the removed statement's, so it goes with it.

**Rust:**

```rust
let base = width + 1;
let area = base * height;
```

```rust
let area = (width + 1) * height;
```

With `let width = 3;` between the two lines, inlining `base` is refused. Its `width` would resolve to the second `let`.

### Extract

**Input:** one expression, or a run of a list slot's items: statements in a block. There's no existing word for extract's input (call 13). The input also carries a new name.

**Extract a variable:** the expression becomes a declaration before the statement that holds it, and the expression becomes the new name. The new name must resolve to nothing at both points. It builds `declaration.variable.constant`, and a language without that path builds the path above it (the bindings spec §8). Not checked: which path each language builds.

**Extract a function:** the items become a new function, placed after the top-level declaration that holds them, with the gap the render options give (python's `double_blankline`).
- Its parameters are the items' free names whose declarations sit inside the enclosing function, in order of first use. A parameter takes its declaration's written `type`, where there is one.
- A name the items declare and the rest of the function reads is returned. Two or more are refused in this version (call 12).
- It refuses items that:
  - leave the run by control flow (`return`, `break`, `continue`, `?`, `yield`, `await`);
  - write a free name;
  - read the receiver.

  It also refuses where the language needs a type that no declaration writes (call 12).
- The items are moved as their parsed nodes, so they keep their bytes. The call replaces them, declaring the returned name with the path its declaration had.

**Python.** Extract the loop and its total into `sum_prices`:

```python
def report(items):
    total = 0
    for item in items:
        total += item.price
    print(f"total: {total}")
```

```python
def report(items):
    total = sum_prices(items)
    print(f"total: {total}")


def sum_prices(items):
    total = 0
    for item in items:
        total += item.price
    return total
```

`items` is a free name declared by `report`, so it becomes the parameter. `total` is declared in the run and read after it, so it's returned. `item` stays inside. `item.price` is a member, and only its object, `item`, is a name.

**Typescript.** The same extraction:

```ts
function report(items: Item[]) {
  let total = 0;
  for (const item of items) {
    total += item.price;
  }
  console.log(`total: ${total}`);
}
```

```ts
function report(items: Item[]) {
  let total = sumPrices(items);
  console.log(`total: ${total}`);
}

function sumPrices(items: Item[]) {
  let total = 0;
  for (const item of items) {
    total += item.price;
  }
  return total;
}
```

`items` takes its written type, `Item[]`, and the return type is left to tsc. `console` is predeclared, so it's external and not a free name of the run. In Rust the same extraction is refused unless `total` is declared with a type, since a Rust function's return type must be written.

## What lowerings and translation will need

Scope notes only. Each gets its own spec, in the order the queue gives: lowerings, then translation.

**Lowerings** rewrite a construct a target lacks, keyed by the feature table.
- Every path has one owner feature (the bindings spec §4.1). So a lowering finds what to rewrite by path: the paths whose owner the target's composition lacks. Those are the paths the target's build refuses.
- It sets a match's slot to a structure of another path, which the comparison already handles.
- A temporary needs a name that resolves to nothing at its point: the resolver's question about a point.
- Evaluating once needs a declaration inserted before the statement holding the match: `$edit`'s `insert`, which rebuilds the statement list.

**Translation** reads one language and builds another.
- A whole file's projection is its input. Today a projection drops comments, so translation needs comments carried in projections first.
- It lowers what the target lacks, then builds in the target through its `portableBuild`, over a contract (the bindings spec §8).
- Scope rules that differ (a JavaScript `var` against a Rust `let`) are resolver work: renames and moved declarations.
- There's no source to keep in the target. Its whole text is built and laid out by its options, so only the check applies, not "only what changed".
- Modules go through the resolver's module adapters and the import/export standard (not checked).

## Verification

- **Fixtures.** Each codemod has before-and-after pairs in each language the resolver covers, and a refusal fixture for each reason, the captures included.
- **Bytes.** Over each corpus project, a rename of sampled resolved declarations writes a diff that touches only identifier bytes. Outside the replaced ranges, the written text equals the source.
- **The check.** Every write is reparsed and compared. A fixture with a missing parenthesis shows the refusal, and one whose rebuilt list drops a comment shows the comment comparison's.
- **The oracle.** After a corpus rename, the language server's references for the new name are the old name's references. This runs in the corpus workflow, beside the resolver's, with a floor per grammar that only rises. Not checked: the run time.
- **Cost.** A paired benchmark row times a rename over a corpus file: resolution, projection, sets, render and reparse. The parse, render and query rows don't move.

## Calls

The user ruled every call on 2026-12-10:
- call 1, "A: set in place (Recommended)". The user's note that the write-back "should be abstracted" is the transaction (§ Writing back), which the user confirmed ("Yes, that");
- calls 5 and 7, by the same answer: the check and the all-or-none apply per transaction;
- call 8, "Refuse, list sites (Recommended)";
- calls 2–4, 6 and 9–14, "Approve as drafted (Recommended)".

Design's review the same day raised four more, which the user ruled:
- a primitive leaf keeps its node through a runner lookup by holder and slot ("Runner lookup (Recommended)");
- a token a path value or a modifier spells, and an identifier's text, are set in place ("Yes, in place (Recommended)");
- `$edit`'s list verbs keep their rebuild ("Keep the rebuild"), so call 10 is withdrawn ("Yes, withdraw call 10 (Recommended)");
- `$set` and `$with` both stay ("Keep both (Recommended)"): `$with` returns a new node and leaves the original as it was, and `$set` changes the node itself. Layout stays as the 2026-11-15 ruling has it (the user: "i'm not worried about layout").

Brainstorm asked the same day what checks the comments inside an edited list's range, which the byte comparison no longer reaches once call 10 is withdrawn. The user: "Compare comments too (Recommended)" (§ Writing back), and then approved the spec ("Approve (Recommended)").

From an arena audit the same day, the user queued a probe of arena memory under repeated list rebuilds, run before this spec's plan ("List-rebuild growth probe"). The arena only appends, so a transform that rebuilds lists grows memory until a whole chunk dies. The arena spec measured a plateau near 43–50× the live words for `$with` edits, but list rebuilds were never measured.

The probe (`docs/superpowers/probes/2026-12-10-list-rebuild-growth/`) found one long list settling near the square of its length: rebuilding the items of a 3000-item list one per step holds 177 MiB, where one copy takes 0.27 MiB. Many short lists settle as the arena spec found (100 roots of 100 items, 57×). Reordering alone costs nothing, so the copy is not the cause: each step's new list run shares its chunk with the rebuilt item, which outlives it, and a chunk is freed only when nothing in it is live. So list runs get chunks of their own: the writer keeps one open chunk for list runs and one for everything else, and a superseded run frees its chunk whole (the user, 2026-12-10: "1", then "Go with 1 as is"). It lands in its own PR ahead of this plan's list tasks, and that PR's first task reruns the probe's long-list shape as its failing measurement. A run stays as it is, a length word and a full cell per item. An offset per item would name only items in the run's own chunk, which a list's items rarely are, and shrinking runs would only scale the level, not end its growth with the square of the length.



1. **The foundation is approach A:** structures in and out, compared and written back in place, with the source as the template. B and C are the alternatives.
2. **`$set` on slots becomes this work's prerequisite.** The set-in-place spec's seven open questions come to you before this spec's plan: return value, what it admits, list slots, object storage, counts, the built list, and drafts.
3. **A transform sees a match as its projection,** with each value remembering its parsed node, so returning a value as given keeps its bytes. The alternative: transforms call `$set` on low-level nodes themselves.
4. **Replacing a whole match needs its holder's slot.** Either an in-place set can be keyed by the node itself, since each parsed node has one holder, or a match yields its holder and slot.
5. **Every written file is reparsed and compared,** and a file that differs isn't written. That costs one reparse per changed file.
6. **One resolution per run.** Edits are planned before any is applied, and a chained transform reparses and resolves first.
7. **No partial write.** A refused edit stops its transaction: nothing of it is written, as `Project.save` writes all or none.
8. **Rust's macro calls.** A rename refuses and lists the token sites spelled as the name, rather than renaming those tokens (a guess) or leaving them (a broken program).
9. **Inline's values.** Literals and names inline at every reference. Any other value inlines only into a single reference in the same block, with no statement between the two, and is refused otherwise.
10. **Lists.** Withdrawn: a transform's list edit goes through `$edit`'s rebuild (§ A transform), not in place as this call proposed.
11. **Parentheses.** A set into an operand slot wraps a value that binds looser, by the grammar's precedences stamped at generation. The alternative: the transform writes `expression.parenthesized`, and the check refuses a mismatch. It's new work: the portable build parenthesizes nothing by precedence today, so each operand slot's precedence is stamped at generation, and a set pays one comparison (design's review; the native render not checked).
12. **Extract's limits in this version:**
    - one returned name;
    - no control flow leaving the run;
    - no writes to free names;
    - no receiver;
    - types only as written;
    - the new function placed after the top-level declaration holding the run.
13. **Words.** The spec uses the user's words, transform, codemod and lowering (2026-12-09), and translation, brainstorm's word for the third goal, which the user accepted ("I guess all three are goals"). Two things have no existing word: extract's input (here "a run of a list slot's items, or one expression") and the comparison of a returned structure with the given one (described, not named). The plan proposes words for both to you before using any.
14. **Where it runs.** Transforms ship in JavaScript first. Rust tool authors get the resolver natively now, and transforms when the portable layer comes to Rust.

## Left to the builder

- How a projected value remembers its parsed node.
- The names of the public calls, offered to the user as API rows.
- The report's format for a refusal and for a failed check.
- The fixture format, shared with the resolver's where it fits.
- Which corpus declarations the byte check samples.
