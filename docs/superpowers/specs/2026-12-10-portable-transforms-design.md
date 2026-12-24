# Portable transforms: the foundation and the everyday codemods

**Status.** The original transform decisions were approved on 2026-12-10 (see [Calls](#calls)). This revision follows the 2026-12-22 [project design](2026-12-22-project-context-design.md) and its [resolver](2026-12-10-portable-resolver-design.md). It supersedes standalone tree resolution, choosing imports while rewriting a file and the requirement to reparse unplaced symbolic constructions between passes. Exact source edits, checked output and all-or-none saving still apply. The API examples use provisional names.

The [implementation plan](../plans/2026-12-22-portable-transforms.md) covers query-based editing, editor output and the first three codemods. See the [roadmap](../plans/2026-12-22-project-roadmap.md) for their dependencies.

Portable codemods run in a project, even on one in-memory root. They change logical declarations and references. Printing decides how to express them in the chosen outputs. Ordinary node operations and structural query iteration also work without a project. This amendment replaces the proposed public pass runner with node operations, query iteration and project transactions.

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
- **Read.** The run-time interpreter `portableRuntime(engine).read(node, carried)` gives a node's structure. The generated `engine.project(node)` replaces it (approved 2026-11-14). The five grammars with bindings generate its `portable/project.ts` now, and no engine has the call yet. A projection holds no comments, and it keeps a node it can't express in place, as the node itself.
- **Build.** Each grammar generates `portableBuild`, one function per path, which calls the strict builders. A parsed node passed as input goes through, placed by its kind (the generated builders spec, "A node passed as input").
- **Edit.** The draft callbacks and `$update` below are the TextRef design's, approved and being built; today `$with` takes one slot at a time.
  - `$with` builds a new node. A rebuilt holder's gaps come from the render options (ruled 2026-11-15), and its untouched children keep their source bytes.
  - A list is edited as an ordinary array on the draft of `$with(callback)` or `$update(callback)` (the TextRef design (`2026-12-16-textref-rendered-text-design.md`)); there is no `$edit` namespace.
  - `$update(callback)` commits a draft's changes to the live tree, and a rebuilt holder reuses its base slice through a replacement table (the TextRef design (`2026-12-16-textref-rendered-text-design.md`), which supersedes the set-in-place spec's `$set`).
- **Write.** `engine.write` and `engine.create` return a `Pending` write. The engine's types declare a project interface. Project transactions and deferred printing are planned.
- **Names.** The engine currently exposes syntax. The project returned by `engine.openProject()` will own the scopes, bindings and references used by transforms. The name `engine.project(node)` is reserved for portable projection.
- **Rust.** The published Rust API ("Rust tool authors", the user, 2026-12-10) edits by replacing slots of a data value whose untouched children stay references into the tree. Queries and the portable layer stay JavaScript's for now (that spec's non-goal).

## Goals

- **One transform, every language.** A transform is written once, over paths:
  - it matches by path;
  - it reads and writes slots by their portable names;
  - it builds new content as portable structures.

  It runs in every language whose composition supplies the paths and semantic features it uses. The types refuse it where a language lacks one ([structure API](2026-09-13-bindings-and-vocabulary-design.md#8-the-structure-api)).
- **Only what changed is written.** Preserve source bytes outside the permitted edits, including comments and spacing. An edited list has the exception described in [A transform](#a-transform).
- **Names come from the project.** Once bound, a reference keeps its target through renames, moves and changes to scope. Rechecking a spelling can detect capture. It cannot choose a new target for that occurrence.
- **Check every output.** Each concrete output must reparse to the intended tree and keep the intended bindings.
- **Writes go through a transaction.** A helper stages node edits. A query iteration or an explicit project transaction commits the group. A caller can limit selection to one input or a package. Check every affected reference even when the write set is restricted.
- **Rename, inline and extract ship on the foundation** in each supported project language with the required paths and evidence.
- **Nothing when unused.** Ordinary parse, render and query pay nothing for transforms. Each pass pays for project analysis, projecting matches and staging edits. Printing pays for placement, materialization, rendering, reparsing and checking the resulting bindings.

## Non-goals

- **Members.** Renaming a method or a field, or anything reached through a type, remains out of scope. A member access's property is never rewritten. Its object is a name like any other.
- **Types.** No type is inferred. Extract copies the types written on the declarations it reads ([Extract](#extract)).
- **Formatting.** Built content takes the render options' layout. A transform doesn't re-lay what it didn't change.
- **Incremental resolution.** Between transactions the project can recompute all affected facts, including links to other roots.
- **Edits inside a macro call's tokens.** Rust's token trees aren't parsed into names ([Rename](#rename), and call 8).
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
| the portable match | the parameter binding of `w`, its declaration at `declaration.parameter` and its one reference, the `left` of an `expression.binary.arithmetic.multiply` |
| the rewrite | the transform is given each match's structure and returns it with `name`, or `left`, set to `{ $path: 'identifier', $value: 'width' }`. Every other value is returned as it was given |
| the text written back | `fn area(width:u32, h:u32)->u32 { width*h } // area`. Two identifiers change and nothing else |

The internal comparison compares each returned structure with the one it gave. For this source edit it records both identifier sites and their original spans. It applies the changes together on a private root. The native writer can copy compatible bytes from a base slice, and the project verifies the exact edit when it prints.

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
- Nested text edits require offset composition by hand. A composes edits at occurrences before writing bytes.
- Until a reparse, the edited text has no tree. That breaks the anti-goal "no text outside the tree".

**Decision.** A keeps syntax authoritative. The project verifies the byte guarantee against the permitted edits, even when the writer has to regenerate a larger region.

## The end state

```mermaid
flowchart TD
  project["Original project state"] --> matches["Select occurrences"]
  project --> names["Read target addresses"]
  matches --> stage["Stage logical edits"]
  names --> stage
  stage --> refresh["Validate private candidate"]
  refresh -->|"Success"| publish["Publish once in memory"]
  refresh -->|"Failure"| rollback["Discard candidate"]
  publish -->|"Separate transaction"| project
  publish -->|"Print"| place["Place declarations and spell references"]
  place --> write["Materialize, render and reparse"]
  write --> check{"Trees, bindings and bytes agree?"}
  check -->|"Yes"| show["Preview or save together"]
  check -->|"No"| abort["Reject output and keep staged edits"]
```

### A transform

Use [query iteration](2026-10-02-node-query-traversal-modification-api-design.md#batched-iteration) for one selection or [a project transaction](2026-12-22-project-context-design.md#edits-staged-changes-and-saving) for several. Each hit is the actual node. Its route identifies the destination even when successive hits belong to different lists.

```ts
// Independent examples on eligible occurrences.
debugStatements.forEach(statement => statement.$remove())
calls.forEach(call => call.$replaceWith(rewriteCall(call)))
returns.forEach(statement => statement.$insertBefore(buildTrace(statement)))
setup.$insertAfter(cleanup)
fn.$update(draft => { draft.name = 'compute' })
```

The callback's return value never requests an edit. `map` and `flatMap` still compute values. Use array operations such as `splice` only on real draft lists. No public pass descriptor, occurrence parameter, collection editor or second transformation language is needed.

`rename(target, name)`, `inline(declaration)` and `extract(input, name)` are checked helpers over the same operations. Run a helper in the target's project transaction or join the enclosing one. A helper that needs to observe a previous result starts after the earlier transaction has completed. A missing language feature or insufficient evidence for safety requires refusal.

- **Projection and comparison are internal.** A helper can project matched nodes, compute a replacement and compare portable structures to preserve unchanged syntax. An unprinted construction supplies its logical paths and slots. A symbolic occurrence supplies its target and role without a fabricated identifier or source interval.
- **A match retains its place for the pass.** The helper associates each projected object with the root and route of its occurrence in a temporary weak map. This adds no work to ordinary projection. For a parsed primitive, a private lookup by holder and slot supplies its original node, including its spelling. Moving the primitive value alone can turn `0x1F` into `31`. For project constructions the helper preserves symbolic references through the rewrite. A request for an output-specific spelling has to wait for printing.
- **The comparison is by identity, then by slot.**
  - The same object is unchanged.
  - A new object of the same `$path` is compared slot by slot, recursively. Compare current target addresses by `===` within the pass. Compare the role, form and receiver separately. The project follows earlier addresses through legal merges before comparing the current targets.
  - A value of another path, a scalar that differs, or a new value is set in place at its slot.
  - A changed list is edited as the draft's array on its holder. A surviving item keeps its compatible bytes and comments. A removed item takes its own comments with it. Rebuilding the list regenerates its gaps from the render options and preserves a blank line following an item. The approved list exception allows rewriting the owner's range ([Calls](#calls)).
  - A changed value kept in a node's path or its `$modifiers` (an operator, an access level, a modifier keyword) is set in place at the token that spells it. A rename sets an identifier's own text, keyed by the identifier, which has one holder. A replaced range may name a node's own token beside a slot or a side (the user, 2026-12-10: "Yes, in place").
- **A set follows the portable slot's route.** If the route needs a container missing in the source, build it through the same seat a build uses. A Python function gaining a return type is one example.
- **Match in original tree order and publish only after iteration.** Capture the routes while the input is live. Compose edits from the inside out. Returning an inner occurrence as given carries its staged edit, moving it moves that edit, and dropping it drops the edit. Two identical siblings have different routes. Copying one into a second place creates a distinct occurrence. Apply the [project copy rules](2026-12-22-project-context-design.md#copying-project-syntax) before checking visibility.

### Names

Every selection is interpreted in a project. Admit contributions with `project.add(rootOrRoots, { in: scope })` or parse into the project. Logical scopes can span several roots or nest within one. The language's scope rules determine import visibility. Source origins can supply module information when available. Output destinations only affect how a reference can be printed. A detached syntax node alone has no binding.

| Question | Project API |
| --- | --- |
| Which target does this declaration or usage denote? | `node.$reference` |
| Which declarations contribute to this symbol? | `project.$query().where(p => p.isDeclarationFor(node))` |
| Where does it occur as a reference? | `project.$query().where(p => p.isReferenceTo(node))` |
| Which references occur inside this subtree? | Add `.where(p => p.inSubtree(subtree))` to that selection |
| Which names come from outside this subtree? | `project.$query().where(p => p.isFreeIn(subtree))` |
| Why is a selected name unresolved? | Read `node.$unresolved` on a hit of `where(p => p.isUnresolved())` |

Read [`$reference`](2026-12-22-project-phase1-calls.md) directly from the selected name node. The field holds an opaque project address or `undefined`. Reject an unresolved selection with its diagnostic before comparing addresses. A detached node or draft has no field. `isDeclarationFor` includes the selected declaration and any other contributing declarations in its roles. The native records and alias links stay internal.

A hit carries its own address and role. Make a direct reference query from a current declaration or resolved reference. Where inline and extract need access information, require the [registered feature](2026-09-13-bindings-and-vocabulary-design.md#semantic-predicates) for the grammar and evidence at the actual site. Missing evidence cannot establish that an expression is safe to move. A declaration can also be a reference. Normalize overlapping results to one write per physical name.

Compare two current, resolved addresses with `===`. The selected node supplies the applicable namespace roles. In TypeScript, `const Shape = 1; type Shape = string; export { Shape };` shares one address. Selecting the type declaration reaches its type references and the export. The distinct value declaration still matters. Refuse a rename that would split the shared identity or alter the unselected side of the export. Never select occurrences by address alone.

`p.isDeclaration(name, { in: scope, namespace })` selects declarations in the selected semantic scope. The project's resolver checks proposed names internally in every affected namespace at the declaration and wherever the new name will be visible. Recheck the staged program for capture in either direction and report both sites. When renaming `x` to `y` in `const y = 1; function f(x) { return x + y; }`, every renamed reference could reach the new parameter, yet the unchanged `y` would also start reading it. Refuse that rename.

A compatible node fills a project builder slot as syntax. Preserve the target of a resolved identifier and every resolved name inside an expression. A copied function refers to its own copied parameter. Only a spelling with no prior target binds at the destination. When the node does not fit as syntax and its target kind fits the slot, the builder records a reference, as in `extends: model` for a class declaration. Supply [`RefTo<K>`](2026-12-22-project-context-design.md#typed-references) explicitly to request the name even when the expression fits. For example, passing a named function expression as a callee preserves the whole expression. Passing its `$reference` asks for its name and requires a placement where that name is accessible. A new function declaration can supply a provisional address before placement. Reading the field creates no usage. Check namespace, receiver and access at each placement. Only surviving references need a spelling.

A successful legal merge preserves an admitted address when one exists. For a new symbol, keep the first provisional address in input and tree order. Each saved provisional address stays unchanged. Later addresses remain valid for compatible builder inputs through private redirects while the target is live and unambiguous. Reacquire nodes and rebuild address-keyed collections after a merge.

A rename preserves identity. An explicit replacement of a single usage can introduce a new target for that occurrence alone. Deleting one declaration preserves the address of every surviving role. Losing the last declaration supporting a role retires that target unless an independent source remains. A later declaration cannot revive a retired target. Across isolated projects and reparsed outputs, follow explicit site correspondence instead of comparing addresses.

### Writing back

1. **Plan against one project state per outer transaction.** Ask every semantic question against that state. Stage each changed root privately. Combine nested edits by route and retain the target of each surviving reference, including those in unchanged roots. The project retains construction data between passes. Allow no symbolic object through the concrete builder or native render boundary. No borrowed view, TextRef descriptor, callback-scoped builder or draft token serves as the identity of a binding.
2. **Apply concrete edits in one private root draft per affected root.** Use the [TextRef editor](2026-12-16-textref-rendered-text-design.md#owner-edits) when the replacements are ordinary syntax. Keep symbolic replacements in the project until materialization. Project-bound node writes stage on the private owner. Public child views expire only at successful publication. Reacquire them before further work and discard temporary views and maps at pass end. Caller-owned trees and other transactions remain usable on failure.
3. **Validate and publish in memory.** Admit new occurrences and refresh affected scopes privately. For concrete edits at known placements, reparse and compare observed targets with intended ones. Reject capture, foreign addresses and lost dependencies. Defer symbolic spelling to printing. A failure in steps 1–3 discards the private candidate and preserves prior staging and views. On success publish once and expire changed owners' old views. Inside the transaction all queries see the original tree. Reacquire sites for a subsequent transaction.
4. **Print the affected outputs together.** `project.print(outputs)` assigns top-level contributions to destinations. Existing inputs default to their origins. The project computes legal qualifications, aliases, imports and exports, and materializes ordinary syntax through the generated builders. A move that would change meaning or violate visibility is refused. Keep the logical input intact so a second print can use it. The native writer sees only concrete syntax.
5. **Check structure and bindings.** Compare every changed output's reparsed projection to its intended concrete projection. Compare a kept node by `$type` and exact text. Check the resulting references against the intended bindings across the whole output set, including existing references affected by new names or imports. Refuse a surviving reference to a still-pending declaration. A renamed binding or new parameter has the explicit correspondence established by the rewrite. Report the first mismatch with its destination and site.
6. **Check source bytes.** Record permitted input intervals before changing the source, including explicit import and export edits when materializing into existing inputs. A list edit allows its owner's range, potentially the root for top-level statements. Compare the ordered comments there against the intended tree. Outside the permitted edits require identical bytes. A widened render or a structural fallback never expands permission. Refuse a change that cannot be verified. Newly generated outputs have no original bytes to compare.
7. **Accept only verified output.** Steps 4–6 run on the staged program for each output request, including the default arrangement. Preview, diff, text edits and save must pass them for all destinations before returning results or writing any file. A binding or byte mismatch rejects the whole output attempt. Keep the staged program and its current views available for retry. Views expired at step 3 stay expired. A skipped or failed write rolls back the entire save attempt. Close temporary scopes on every exit and release private working trees and verification reads.

**Text edits for editors.** For an existing input, record the original and emitted intervals by value during printing. Return the original offset, old byte length and replacement text. Compose chained changes back to the original input, including an edit within previously inserted text. Replaying the edits must reproduce the checked output. A writer's replacement table can be absent, widened or retired during publication. The editor result must survive its release.

### Where it runs

JavaScript helpers compose the same query and owner operations in both storages. Native selection and binding checks use the project's resolver. The native writer sees concrete syntax. Rust tool authors gain transforms when the portable layer reaches Rust (call 14).

## The codemods

### Rename

**Input.** A current declaration or usage node in the project and a new name.

1. Select `project.$query().where(p => p.isDeclarationFor(node).or(p.isReferenceTo(node)))`. Deduplicate overlapping name routes and write each once. A later Rust `let` with the same spelling creates another binding. Follow module links for exported names, distinguishing an imported target from its local alias.
2. It refuses when any of these hold:
   - a declaration is `external` or a member;
   - a reference in the declaration's scope is `dynamic`;
   - the new name already resolves to a declaration in the same scope;
   - at any reference, the new name would resolve to a nearer declaration (capture);
   - a reference that today resolves outside the scope to a declaration of the new name would resolve to the renamed one (reverse capture).
3. Set the selected declarations' names and their concrete lexical references. Follow any import link through its imported name while preserving a separately named local alias. Keep symbolic references directed to the renamed binding. An ordinary rename changes only identifier bytes. A form requiring an explicit alias uses the import rule below. A shorthand key `{x}` renamed to `y` becomes `{x: y}` ([rule](#evaluation-order-and-shorthand-keys)).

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

`global` redirects `total` to the module's scope, so both names in `add` are its references. The directive neither reads nor writes the value. Without `global`, `total += n` would be the function's own local and stay unchanged.

**Uncertain references.** A diagnostic’s `candidates` lists possible declaration nodes. The list can be incomplete. Check affected opaque regions and reverse capture even when no candidate matches. Refuse and report the sites if the project cannot prove the rename safe. In Rust, cover both the token in `println!("{}", w)` and the implicit capture in `println!("{w}")`. The latter has no separate identifier token. Report the enclosing macro site when a more precise site is unavailable.

**Imports and exports.** Renaming an imported name's local side sets the binding's `name`. The other side is absent where the source wrote no rename, so the rename fills it with the old name, and `import { a }` becomes `import { a as b }` ([imports and exports](2026-09-13-bindings-and-vocabulary-design.md#36-imports-and-exports), rules 2 and 3). Two forms can't be renamed that way, and the rename refuses them, naming the form:
- python's `import a.b`, which declares `a`: `import a.b as c` declares `c` as `a.b` itself, a different binding;
- java's single-type import, which has no rename.

The refusal's word is left to the plan, with the report's format.

### Inline

**Input:** a variable's declaration, with its value.

**What it does:**
1. It requires one initialized declaration site for the selected binding. Apart from that initialization, refuse any write through assignment, compound assignment or update.
2. Each free name of the value must resolve to the same binding at every destination as at its declaration. Otherwise it refuses the move as a capture.
3. It refuses a value whose evaluation the move could change (call 9).
4. Replace each read with the value. Refuse usages that require a name, such as a scope directive. Carry the original occurrence for source spelling and keep symbolic targets on constructed values. Parenthesize an operand that binds looser than its new holder (call 11).
5. It removes the declaration from its list with the draft list's `splice`, which rewrites the list's run. The declaration takes the comments on its sides with it.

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

**Extract a variable:** the expression becomes a declaration before the statement that holds it, and the expression becomes the new name. The new name must resolve to nothing at both points. It builds `declaration.variable.constant`, and a language without that path builds the path above it ([structure API](2026-09-13-bindings-and-vocabulary-design.md#8-the-structure-api)). Not checked: which path each language builds.

**Extract a function.** The items become a new function in the same logical scope as their enclosing top-level declaration, immediately after it in declaration order. In a common output the render options supply the gap (Python's `double_blankline`).
- Its parameters are the items' free names whose declarations sit inside the enclosing function, in order of first occurrence. A parameter takes its declaration's written `type`, where there is one.
- A name the items declare and the rest of the function reads is returned. Two or more are refused in this version (call 12).
- It refuses items that:
  - leave the run by control flow (`return`, `break`, `continue`, `?`, `yield`, `await`);
  - write a free name;
  - read the receiver.

  It also refuses where the language needs a type that no declaration writes (call 12).
- Retain compatible source bytes for the moved items. Stage the replacement with the new declaration’s `$reference` as callee, or use `project.call` on the declaration. Declare any returned name with its original path. Replace parameterized reads with fresh references to the new parameters. The call arguments keep their original targets. Check the remaining free references in the new scope. Keep any required reference to an outside binding symbolic until printing.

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

Selecting just the loop leaves the initialization of `total` outside the run. Refuse the write to that free binding even if the body uses plain `total = item.price`. That assignment also contributes a declaration site. Moving it alone would lose the original value on an empty input.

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

`items` takes its written type, `Item[]`, and the return type is left to tsc. This example assumes an environment that supplies `console`. It remains external and requires no extracted parameter. In Rust the same extraction is refused unless `total` is declared with a type, since a Rust function's return type must be written.

## What lowerings and translation will need

Scope notes only. Each gets its own spec, in the order the queue gives: lowerings, then translation.

**Lowerings** rewrite a construct a target lacks, keyed by the feature table.
- Every path has one owner feature ([feature ownership](2026-09-13-bindings-and-vocabulary-design.md#41-features)). So a lowering finds what to rewrite by path: the paths whose owner the target's composition lacks. Those are the paths the target's build refuses.
- It sets a match's slot to a structure of another path, which the comparison already handles.
- The resolver checks a proposed temporary name internally at its insertion point and verifies that the staged declaration captures no existing reference.
- Evaluating once needs a declaration inserted before the statement holding the match: the draft list's `splice`, which rewrites the statement list's run.

**Translation** reads one language and builds another.
- A source root's projection supplies the input. Translation needs comments carried in projections first.
- Lower the paths the target lacks under its contract ([structure API](2026-09-13-bindings-and-vocabulary-design.md#8-the-structure-api)). Build in a separate target project and map source bindings explicitly to target declarations.
- Resolve moved names in their target scopes, including differences such as JavaScript's `var` and Rust's `let`.
- Print the target project using its module adapters. A generated output has no pre-existing source bytes to preserve.

## Verification

- **Fixtures.** Include before-and-after pairs per codemod and language, and a refusal for each reason. In `let x = 1; let x = x + 1; consume(x);`, renaming only the second Rust binding must leave both the first declaration and the second initializer's read untouched.
- **Deferred placement.** Stage a call using `load.$reference` before placement, rename the declaration in a second pass and print a legal TypeScript program both together and split. Verify the same logical targets with the imports and exports required each way. A discarded reference must produce no import. Reject a split that hides a target or captures an existing reference. Verify that printing the first way again gives identical bytes.
- **Ownership.** Edit only the second of two identical nested occurrences. Then move, copy or discard it in the outer rewrite. Check both storages. Fail candidate validation and verify prior views and registrations survive. Separately fail the last output after a successful transaction. Check current views and staging survive, old views stay expired and disk contents remain unchanged.
- **Bytes.** An ordinary corpus rename touches identifier bytes only. Check explicit alias expansions separately. Exercise a lexical join that widens a render, non-ASCII text, CRLF, a dropped list comment, missing parentheses and a chained edit within inserted text. Verify editor replay after releasing temporary owners.
- **Oracle.** Compare the language server's reference sets before and after a sampled rename, accounting for changed coordinates. Run in the corpus workflow with a floor per grammar that only rises. Measure the run time first.
- **Cost.** Time a project rename with analysis, projection, staging, materialization, rendering and verification broken out. Compare ordinary parse, build and render on the same TextRef revision. Measure queries locally on built packages.

## Calls

The decisions below retain the original 2026-12-10 rulings except where the project and query revisions above change selection, staging, resolution and printing. The original record follows.

- call 1, "A: set in place (Recommended)". The user's note that the write-back "should be abstracted" is the transaction ([Writing back](#writing-back)), which the user confirmed ("Yes, that");
- calls 5 and 7, by the same answer: the check and the all-or-none apply per transaction;
- call 8, "Refuse, list sites (Recommended)";
- calls 2–4, 6 and 9–14, "Approve as drafted (Recommended)".

Design's review the same day raised four more, which the user ruled:
- a primitive leaf keeps its node through a runner lookup by holder and slot ("Runner lookup (Recommended)");
- a token a path value or a modifier spells, and an identifier's text, are set in place ("Yes, in place (Recommended)");
- a transform's list edit rewrites the list ("Keep the rebuild"), so call 10 is withdrawn ("Yes, withdraw call 10 (Recommended)");
- `$with` returns a new node and leaves the original as it was, and `$update` changes the live tree (the user, 2026-12-20, adopting the TextRef design over the earlier "Keep both (Recommended)" for `$set`). Layout stays as the 2026-11-15 ruling has it (the user: "i'm not worried about layout").

Brainstorm asked the same day what checks the comments inside an edited list's range, which the byte comparison no longer reaches once call 10 is withdrawn. The user: "Compare comments too (Recommended)" ([Writing back](#writing-back)), and then approved the spec ("Approve (Recommended)").

From an arena audit the same day, the user queued a probe of arena memory under repeated list rebuilds, run before this spec's plan ("List-rebuild growth probe"). The arena only appends, so a transform that rebuilds lists grows memory until a whole chunk dies. The arena spec measured a plateau near 43–50× the live words for `$with` edits, but list rebuilds were never measured.

The probe (`docs/superpowers/probes/2026-12-10-list-rebuild-growth/`) found one long list's memory settling near the square of its length when its items are rebuilt one per step, while many short lists settle as the arena spec found. The fix is the record-deduplication plan's Task 15: a long run takes a chunk of its own (the user, 2026-12-10: "Long runs, own chunks", replacing "Go with 1 as is", under which an inner list's run would still pin the root's). It lands as its own PR ahead of this spec's list tasks.

### Current decisions

1. **The foundation is approach A.** Helpers may compare computed structures internally. The public operation is a node edit against the original occurrence. Source bytes supply the template where available.
2. **`$update` and the draft lists are this work's prerequisite,** built from the TextRef design's plan.
3. **Project each match.** A temporary route preserves its occurrence and any available spelling for this pass.
4. **Replacing a whole match needs its holder's slot.** Capture the original route and carry the staged occurrence through list edits.
5. **Verify every concrete output.** Reparse, compare, check bindings and verify the permitted source edits before returning output or writing any files. A rejected output leaves the published logical program staged.
6. **Use one input analysis for the entire outer transaction.** Validate the private candidate before publishing it in memory. A subsequent transaction can use the resulting facts. Unplaced symbolic constructions require no intermediate reparse. Printing still requires reparsing every changed output.
7. **No partial write.** A refused edit stops its transaction. A later output refusal stops that output request. A save writes all destinations or rolls back its writes.
8. **Rust's macro calls.** A rename refuses and lists the token sites spelled as the name, rather than renaming those tokens (a guess) or leaving them (a broken program).
9. **Inline's values.** A literal inlines at every reference, and so does a name whose value can't have changed since the declaration. Any other value inlines only into a single reference in the same block, with no statement between the two, that is sure to run. Everything else is refused ([evaluation order](#evaluation-order-and-shorthand-keys)).
10. **Lists.** Withdrawn: a transform's list edit goes through the draft list inside `$update` ([A transform](#a-transform)).
11. **Parentheses.** Where an expression can't stand bare in its place, the portable layer adds the parentheses, in a build and in a transform's set. The direct layer refuses the value (the user, 2026-12-23: "Portable adds them, direct refuses (Recommended)", "I'm good with that"), by type where the types know its operator. Types are refused in both layers: by name in a portable build, at render for a node built with the default direct builders, and at compile time on both direct APIs (the user, 2026-12-23: "Refuse it - but it should be a compile error for the loose api too").
    - **What decides it is the generated parser.** The grammar's precedences are enough for an operator inside an operator: over 21,198 texts in six languages they give the parser's grouping 20,987 times, and in 125 of the rest the compiler sides with them against our parser. They say nothing of an empty object as an arrow function's body, of rust's struct literal in an `if`, or of rust's `a as T < c`, whose `<` opens type arguments. At generation, for each place an expression can stand in and each kind and operator it admits there, codegen parses the bare text and the parenthesized text. The value stands bare when the first gives the tree of the second without its wrapper, layout tokens such as an automatic semicolon aside. The verdicts are stamped as a table, with the parser they came from, as the join seams are. A probe on 2026-12-23 judged 1,122 pairs of typescript in 0.15 s and 990 of rust in 0.11 s.
    - **The direct layer refuses at compile time.** A builder's result carries the operator it was given, and an operand whose operator is known not to stand bare in its place is a type error (the user, 2026-12-23: "we can technically do a compile time check"). Where the types don't know the operator (an operand read from source, or a `$with` that changes the operator of an existing node), the build writes what it is given and does no more work. An engine built with `verifyStructure: 'runtime'` throws there, naming the slot and the value (the user, 2026-12-23, over a check in the default mode).
    - **The portable layer decides at run time,** since it has to know where to add the parentheses. It looks up its place with the value's kind and operator, and with what stands at the value's open end: rust's `&|| x` may stand before `* 2` by its own kind, but the closure it ends in may not. The walk follows the edge that faces the holder's next token and stops at the first closed node. Its cost is measured before it ships.
    - **Which node only groups** is a fact of the bindings, `expression.parenthesized`. The portable layer reads it and the direct layer doesn't, which is why the direct layer refuses. A place whose parenthesized text doesn't parse either is refused in both.
    - **Where the parser differs from the language's compiler,** the table inherits the difference. So the pairs are judged by the compiler too, and each difference is a grammar patch (the layout-table spec, "Where the parser and the language's compiler disagree"). In the probe, TypeScript 6.0.3 agreed on 1,036 of the 1,122 pairs. Comparing the parser with the grammar's own precedences finds most of the operator cases without a compiler, so a test does that for every grammar.
12. **Extract's limits in this version:**
    - one returned name;
    - no control flow leaving the run;
    - no writes to free names;
    - no receiver;
    - types only as written;
    - the new function follows the top-level declaration holding the run in logical declaration order.
13. **Words.** The spec uses the user's words, transform, codemod and lowering (2026-12-09), and translation, brainstorm's word for the third goal, which the user accepted ("I guess all three are goals"). Two things have no existing word: extract's input (here "a run of a list slot's items, or one expression") and the comparison of a returned structure with the given one (described, not named). The plan proposes words for both to you before using any.
14. **Where it runs.** Transforms ship in JavaScript first. Native project resolution is shared. Rust transforms depend on the portable layer.

## Evaluation order and shorthand keys

The user settled both on 2026-12-22. Rechecking syntax and bindings alone can't decide these cases, so each has its own fixtures.

**Evaluation order.** Inline and extract refuse a move that could change whether an expression runs, how often, in what order, or what it reads. When the project can't show that a move is safe, it refuses and gives the reason.

| Move | Why it's refused |
| --- | --- |
| Inline `v` in `const v = tick(); const y = flag && v;` | the call would be skipped when `flag` is false |
| Extract `tick()` from `flag && tick()` into a variable before the statement | the call would always run |
| Inline `x` in `let n = 1; const x = n; n = 2; return x;` | `n` has changed by the time it's read |

**Shorthand keys.** Renaming `x` to `y` writes `{x}` as `{x: y}`. The key keeps its name, so what reads the object is unaffected.

## Left to the builder

- How to represent temporary routes for the projection and the before-and-after correspondence of bindings.
- The names of the public calls, offered to the user as API rows.
- The report's format for a refusal and for a failed check.
- The fixture format, shared with the resolver's where it fits.
- Which corpus declarations the byte check samples.
