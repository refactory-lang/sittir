# Generated Portable Builders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** each grammar's portable layer is generated code: typed per-path build functions over the low-level loose builders, and a per-kind projection. The emitter writes them through the pinned `@semmetree/typescript` builders. The run-time interpreters, `PortableRuntime` and the shipped tables go.

**Spec:** the [portable API spec](../specs/2026-12-25-portable-api-design.md). Read it first. This plan argues from it and doesn't restate it. The numbered decisions in the finished tasks are those of the older text it replaced.

**Prototype:** `probe/portable-generated` (`packages/tools/src/portable/prototype/`). Task 4 moves its emitter into codegen.

**Executor:** smtree-design, by the user's ruling of 2026-11-14. **Reviewer:** smtree-brainstorm, at the end of every task. Each task lands as its own PR.

## Global Constraints

- **Worktree:** `scratchpad/wt-vocab-rulings`, a branch from `origin/master`. No new worktrees. Pathspec commits. No force, stash, amend, rebase, revert or abort. Push by literal sha.
- **Generated outputs are never hand-edited.** Fix the emitter and regenerate.
- **No run-time mapping.** Generated code may call shared value helpers (text and number spelling), never a table walker.
- **No string fallback in the emitter.** A construct the pinned builders can't express is `portable-emit-pinned-gap`.
- **One source per fact:**
  - a slot's path set comes from the read routes;
  - a path's placement from the build table;
  - a path's node types from `PortableIds`;
  - a path's flags from its arms and facts.
- **No tolerance between semmetree paths.** Until the interpreter is removed, the generated build and the interpreter agree on every corpus structure, or the difference is a listed row the user has ruled on.
- **Three-way verification** before every commit that can change what the pipeline reads, renders, parses or validates: targeted probes, `pnpm run validate:history` compared with numbers, and the full suite with any new failure isolated. Type-only commits also run `pnpm run type-check:tests` and the workspace `pnpm run type-check`.
- **Type-check time** is measured against the baseline and reported. It never gates.
- **Ratchets only tighten.** The emit diagnostics start at the counts Task 4 measures and only fall.
- **Hand-written source in `packages/{codegen,common,tools,types}/src` carries no explanatory comments.** Docs carry no PR or task numbers.

### Task 1: The pin loads only pinned

**Status:** the `pinned-build-unpinned` guard (Steps 1–3, first half) comes from smtree-implement. The child's emit mode (`portableBuild`) is built on `feat/portable-build-emitter`, with Task 4.

**Files:**
- Modify: `packages/codegen/src/bootstrap/pinned.ts`
- Modify: `packages/codegen/src/bindings/read.ts`, `pinned-reader.child.ts` (the emit mode's request type)
- Test: `packages/codegen/src/bootstrap/__tests__/pinned.test.ts`

- [ ] **Step 1: The failing test.** Under the workspace tsconfig, an in-process `loadPinnedBuild()` throws `pinned-build-unpinned`, naming the path the pinned `@semmetree/common` resolved to. Under `tsconfig.pinned.json` it loads, and an arena engine from it parses.
- [ ] **Step 2: Run it.** It fails today with the late arena error.
- [ ] **Step 3: Implement** the resolution check in `loadPinnedBuild`, and add the child's emit mode (request: grammar and the emitter's inputs; reply: module text and diagnostics).
- [ ] **Step 4: Run** the test and the bindings tests. Commit.

### Task 2: The emitter type-checks against the pinned declarations

**Status:** done.

**Files:**
- Modify: `packages/codegen/src/bootstrap/bootstrap.ts` (writes `scratchpad/pinned-types/tsconfig.json` into the checkout on every bootstrap); create `bootstrap/pinned-types.ts` and `packages/codegen/scripts/check-pinned-types.ts` (the boundary)
- Create: `packages/codegen/tsconfig.pinned-types.json`, extending it; `packages/codegen/src/emitters/overlays/portable/emit/` (the emitter's directory: `engine.ts` and the type fixture)
- Modify: the root `type-check` script (`type-check:pinned-types`); the emitter's directory leaves codegen's own and build tsconfigs

- [x] **Step 1: The failing case.** A fixture emitter call `t.switchCase({ value, body: [] })` type-checks today, though `body` isn't a key the pinned builder takes: the prototype typed its builders as `Record<string, any>`.
- [x] **Step 2: Implement.** `semmetree bootstrap` writes a tsconfig mapping every `@semmetree/*` export of the pinned build to the declaration file its `types` condition names, when the pin built it. It extends codegen's tsconfig, so only `paths` change. The emitter's directory type-checks under it.
  - `paths` only redirects: an unmapped subpath or an unbuilt declaration falls through to the live checkout. So `type-check:pinned-types` first lists the emitter program's files (`tsc --explainFiles`) and fails on any `@semmetree/*` import, the pinned declarations' own included, that resolves outside the pin (`pinned-types-escape`).
  - One workspace file is admitted: `packages/types/src/portable-build.ts`, the declarations of the emitters' inputs (the build table, the projection's route, seat, step, fact and query-plan types). The emitter reads workspace data, so its input is typed by the workspace's declarations, while the builders it writes through stay pinned. Every emitter import of them names one specifier, `@semmetree/types/portable-build`, a workspace-only subpath (in `exports`, not in `publishConfig`): a relative import cannot serve the input declarations under `src/emitters/inputs`, which the build project compiles (TS2878). `bootstrap` maps that subpath to the checkout's file, derived from `EMITTER_INPUTS` and each manifest's exports, in place of the pin's entry. The file imports nothing, and the guard fails once it gains an import, so the allowance can't widen by an edit to that file; it also fails when a file of the pin imports the file, since the mapping would then resolve the pin's own declarations to the checkout.
- [x] **Step 3: Run it.** The fixture is an error (TS2345, "an unknown key: body"), held by `@ts-expect-error`; a correct call under the directive is TS2578. The loose config types refuse unknown keys.
- [x] **Step 4: Commit.**

### Task 3: The grammar map carries what the generated signatures need

**Status:** done.
- The tests are `packages/{python,rust,typescript}/tests/build-input.portable.test-d.ts`, in the lane that already holds the map-backed portable tests.
- The node arm types reads as well as inputs, since a read is an input.
- Every routed slot's exact set comes from its read routes, narrowed by its claim's tests. The typed module writes no slot the map types `never`.
- The user widened `declaration.constant.value` and `expression.yield(.delegate).expression` to what python reads, and allowed python's raw-arm ceilings 145 and 2332 for this change.
- Python's getter `parameters` moved to Task 4.
- A map path's `nodes` are the kinds that read as it. `PortableIds` stays family-wide for the guards.
- A slot's exact set is what its read routes return: its own routes, the slots a container contributes, a route slot's fixed texts, a claimed text path, and a varying text as `string`. Derivation arms add nothing (a follow-up PR; python's per-value raw arms 2337 by the user's exception, conformance python 6).
- A path built from text alone declares `$value: string` (decision 8). The bare-text arm keys on the map's `inputs`. `packages/tools/tests/portable/text-values.test.ts` derives the set from the build tables, where an arm that takes a text `$value` is a text arm or a content arm (rust's metavariable).

**Files:**
- Modify: `packages/types/src/vocabulary/{map,input,utils}.ts` (`BuildInput`, `nodes`, the flag sets), `packages/codegen/src/emitters/overlays/portable/grammar-map.ts`
- Modify: the getter vocabulary (`accessors/declaration.ts`, `accessor-signatures/declaration.ts`): a getter takes no `parameters`; setters keep them
- Modify: the vocabulary interfaces of the paths built from text (spec decision 8), `packages/codegen/src/bindings/vocabulary.ts` (a slot's text type), `packages/codegen/src/emitters/overlays/portable/typed.ts` (a view's text `$value` comes from the vocabulary)
- Test: `packages/tools/tests/portable/text-values.test.ts` (the text-value set, derived from the build tables)
- Test: `packages/types/tests/build-input.test-d.ts`

- [x] **Step 1: The failing tests:**
  - python `BuildInput<PythonMap, 'declaration.member.property.getter'>['$flags']` admits `'async'` (decision 3);
  - a `T.Block.Bound` is assignable to the getter's `body`, and a typescript node isn't (decision 2);
  - typescript `{ $path: 'literal.number', $value: 1 }` is assignable to an array element (decision 1);
  - the getter's input has no `parameters`;
  - python `{ $path: 'identifier' }` is refused, `{ $path: 'identifier', $value: 'x' }` and `'x'` are accepted, and a constant's `name` reads as `'X'` (decision 8).
- [x] **Step 2: Run** `pnpm run type-check:tests`. It fails.
- [x] **Step 3: Implement.**
  - Emit `nodes` per path, from the kinds whose read entries read as that path (`readPathsOf`, the read arms' derivation). `PortableIds` stays family-wide for the guards. Emit the flag sets from the arms and facts.
  - Give each path built from text alone `readonly $value: string` (decision 8). `Read`, `InputOf` and the slot default add its bare text, and the typed views take their `$value` from the vocabulary.
  - Emit the `inputs` additions from the build rows with `builds`.
  - Add `BuildInput`.
  - Make the getter vocabulary edits, and run `tool bindings-inventory --write` for each grammar and `tool vocabulary-features --write`.
- [x] **Step 4: Three-way verification,** then commit.

### Task 3b: No slot is named `content`

**Status:** merged as #1259 (d67a0609516a891a234c3cf988e206754d6fbcf6), 2026-11-16.

The bindings spec's §6 (Names, rule 6; Kinds, rule 2) and §9, and decision 8 here, hold the rulings.
- (a) and (b) are bindings and vocabulary only: container patterns and captures, with no compiler change and no new bindings directive.
- (c)'s widened text rule changes the build table and `takesTextValue`.

**Files:**
- Modify: `packages/{python,rust,typescript}/bindings.scm`:
  - container patterns for `decorator`, rust's `attribute_item` and `inner_attribute_item` (`"!" @inner`), and python's `type`;
  - one capture per renamed slot.
- Modify: the vocabulary interfaces that declare `content`:
  - `Attribute`, `Attribute.Decorator` and `Type` go;
  - `Statement.Import.From` and `.Future`, `Clause.Import.Names`, `Expression.Yield`, `Element.Spread.Parenthesized`, `Statement.Expression`, `Declaration.Ambient`, `Element.TypeArgument` and `Type.Literal` take the spec's names;
  - the comment kinds, `Literal.String.Escape` and the raw strings declare `$value: string`;
  - `decorators` and `attributes` admit what the wrappers hold, and rust's attribute gains the `inner` flag.
- Modify: `packages/common/src/portable/facts.ts` (`takesTextValue`) and `packages/codegen/src/emitters/overlays/portable/build.ts`. The content arm covers a node whose one slot holds a text-built kind, and the arm names the child kind it makes.
- Modify: the interpreter's content arm in `packages/common/src/portable/build.ts`, which makes the child from the text.
- Test: `packages/{python,rust,typescript}/tests/build-input.portable.test-d.ts`, `packages/tools/tests/portable/text-values.test.ts`, and read and build tests per shape.

- [x] **Step 1: The failing tests, one per shape:**
  - a decorator reads as its expression in `decorators`;
  - rust's `#![a]` reads as the attribute with `inner`, and builds back;
  - python's `x: int` reads `type: 'int'`;
  - each renamed slot reads under its new name, and `content` is refused in the types;
  - python's `# x` (a lexed token) and rust's `//x` and `r"a"` (a node whose one slot holds a text-built kind) read `{ $path, $value }`, and each builds back from `$value` and from bare text.
- [x] **Step 2: Run them.** They fail.
- [x] **Step 3: Implement.** Bindings and vocabulary for (a) and (b). For (c), widen the content arm in the build table and keep `takesTextValue` the one predicate. The build table is what Task 4's emitter reads, so the widened arm survives the interpreter's removal in Task 6. The interpreter's content arm makes the child from the text until then.
- [x] **Step 4: Regenerate.** Run the type tests, the text-values guard, `validate:native` (the rows must hold), validate history and the suite.
- [x] **Step 5: Bring the open rows to brainstorm before pushing,** each with before and after:
  - whether python's `literal.string.escape` joins the text paths, as the guard decides (if it does, amend decision 8's list);
  - whether the reader and the interpreter keep rust's container-set `inner` (if either drops it, report before fixing);
  - the `attribute.content` path segment rename;
  - the API rows for the whole task.

### Task 4: The build emitter

**Status:** merged in #1312 (c03b7bc1a); the open items are built on `feat/portable-emitter-open-steps`, and Steps 1 to 4 are done:
- python's getter takes no `parameters` and its generated build writes `self` (e04591ed9);
- decision 9's tails, on the map's input side and as `case` labels (1cac68316);
- `portable-emit-pinned-gap` and `portable-emit-type` are raised, and `portable-emit-tail-is-path` fails generation, each at ceiling 0 (1562bee9d). The type check reads the module gen wrote; it found nothing under `regen:all` until d63936b27, and reads a custom `--output` from c4844f260;
- literal arms (71d24879a), and decision 7's bare booleans (d63936b27), whose taker is a path every one of whose arms reads the value (5c85862df).

Step 3: 0 type errors in all three grammars. Step 4's times, branch base against head: rust's module check 3.3 s to 4.2 s (the tails add 1.5 s), python 4.3 s to 4.4 s, typescript 10.6 s to 8.5 s; without the native build, rust's codegen takes about 15 s, about 8 s of it the per-module check.

Built: decision 4 (335ff4d3a), decision 5 (5e24a3738), decision 7's optional `$path` (9fd46572b) and bare numbers by taker (2f95ba872), the header comment (c1e641e55), and number spelling through `decimalSpelling` (64ae5b972). The member and type declarations nest under the namespaces `declaration.member` and `declaration.type`, and the operator and collection groups are namespaces: a bound name leaves a namespace's segment out (9ca10eff4), and the paths, the portable trees' namespace nodes and their guards move with it (f306683bb). A namespace is left out only when every name beneath it is unique within its parent, so the shift family keeps `shift` (963df888a), and `ofType` takes a namespace as the guards do (037105fbe). A namespace's `Any` holds its aliases, stamped per grammar and read by the guards and `ofType`, and rust's modifier blocks lie beneath `statement.block` (5341f2abc). Slots name their kind-set, with the nine `AnyWith…` types for the unions they share (1760978db). A lambda's block body holds `statements` and only an expression body keeps `body`, and a rust closure builds the arm the parser reads (52500aec8). Rust's struct pattern forms are two paths, `pattern.struct` for braces and `pattern.struct.tuple` for parentheses (f873d7dc7). Six structures both builds refused before now build in the interpreter and stop at paths the generated build already lacks (`statement.match` ×3, `file` ×2, `element.type_argument` ×1), so rust's ungenerated count goes 770 → 776 and its ceiling 771 → 776 by the user's grant; a commit that generates one of those paths lowers the ceiling to its new count. `try`, `catch`, `finally`, python's `with` and python's `case` hold `statements`, and rust's match arm keeps its expression in `body`, each slot gated to its language's feature (93ec48c2f). A number read keeps its value or carries its node: an arm whose slots can't spell its value takes no `$value`, and a base prefix in its own slot builds with its digits (e7c30a630). An arm with nothing to pass keeps no direct builder (36e74eee3), and a direct builder's fixed text choice is narrowed at its seat (774470867).
- Built on the body branch:
  - a slot read through a list container takes the hoist's route, and a list the grammar requires non-empty is non-empty;
  - a switch holds `cases` and a match `arms`; enum, interface, trait, extension, conformance and `expression.class` hold `members`; typescript's static block, function expression and switch case hold `statements` (the case at both levels);
  - a slot's raw arms count the items it reads through a container, and the admission ratchet counts each claimed kind once;
  - the generated build places an arm by the flags its container sets, compiles a `through` container, and seats refined kinds;
  - the generated build picks an arm by the kinds a slot builds (a generated kind function per slot), and a path a holder's kinds test excludes is not an unplaced arm there;
  - a slot picks a number path's arm by its `$value`'s scalar, as the root does, and a path the vocabulary declares a text kind gets no structure case. Go's generated module goes from 432 type errors to 19 at the rule library's b4288e89e; the 3 left in its build are table rows;
  - a kind leaves a family path's reads when no arm of the path builds it and one refinement holds each of its cases: typescript's `declaration.variable` leaves the 18 statement slots that held it (unplaced-path 20 → 9), and rust's slots take only the refined ranges;
  - the module holds `statements` (rust's inline and foreign modules, typescript's namespace and module), and a list read through a container that may be left out, where the list may be empty, keeps an empty container apart from a missing one (`emptyContainer`): `namespace M {}` and `declare module "m";` build back as themselves, and `new Foo()` no longer builds `new Foo`;
  - in a path whose arms no test tells apart, the one arm more than one seat takes is the root build (python's bare tuple, typescript's `f<T>` and string text gain one, `*x` keeps none), and the generated module calls builders that take options (their preference defaults) and passes an arm's own list delimiter flag: unfit-slot python 66 → 64 and typescript 122 → 108, ungenerated python 667 → 494 and typescript 887 → 685;
  - rust's value blocks (`unsafe`, `async`, `const`, `try`, `gen`) hold `statements` and `trailingExpression`, and the generated build fills a container that several slots' routes share once, as the interpreter's frames do: rust's validation numbers are unchanged;
  - rust's structs and enum variants hold `fields` (a unit variant reads none), and the variant base generates: rust unfit-slot 169 → 168, ungenerated 795 → 788;
  - rust's struct literal holds `fields`, and captures of one slot at one path join into one route, so a capture of alternatives reads its items in order; a nested capture whose route has no path is refused rather than dropped. Validation numbers are unchanged. The base stays `fields`' last item, `element.struct.base`, which is the spec's end state; that it comes last becomes a type in Task 8;
  - a slot reads through each form its grammar slot holds and builds through the form that holds its list: a form holding one node is read only (`PortableBuildArm.readOnly`), forms that each hold a list build by what the items fit, and only a route of the same slot takes a form out of the slot's own route, through a supertype too, opening only the supertypes that hold the form. A form holds a list only when the slot's declared arity is a list; where every structure a list form takes the grammar slot's default subtype also takes, the other form is read only, so a tie goes to the default (python's inline suite builds as the indented block). A bare capture beside a nested route through the same field leaves the field its name. A step that enters one form of its grammar slot's kinds holds that form's kinds (`PortableSlotStep.kinds`), and the read refuses a node of another kind there. Python's `with_item` value gives up `as_pattern`, and validation numbers are unchanged.
  - the loops hold `statements` (and rust's `trailingExpression`) through each form their body takes: typescript's bare statement reads and builds braced, python's suites build indented; rust's ungenerated count falls 788 → 782.
  - `if` holds `statements` beside `condition` and `alternative`, `else` and python's `elif` hold `statements`, and rust's `if` and `else` take the block's `trailingExpression`. An `else` whose statements are one `if` builds bare in rust and typescript: where a slot's form holding one node sits beside a form holding the list and its capture names kinds, the route splits into a built route of those kinds, seating only them, and a read-only route of the slot's other kinds; a slot whose only item is one of those kinds builds through the built route in both builds (`buildsOnlyItem`), and two routes of one slot may land on one grammar slot when their kinds don't overlap (`landsTwice`). Every validation number and emit diagnostic count equals the base's; ungenerated rust 782 → 779, typescript 685 → 684.
  - generation refuses a list step that leaves items no route reads (`unreadListItems`). Each kind's `SubKindOf` heritage names every member it restates, written by `vocabulary-features` from the members it declares that a kind above it also declares, and each binding grammar's `tests/vocabulary-restated.test-d.ts` checks those members against the parent's at the grammar's map, the known unfit ones (`unfit-restated.json`) as expected failures. The tools type-check goes from 103.16M instantiations and 20.3 s to 92.56M and 4.67 s; emitted declarations differ only in the restated argument.
  - a function, method, constructor and accessor hold `statements` in all three grammars, and rust's function and method take the block's `trailingExpression`. A list slot every arm of a path routes, each route a list with no empty container, reads `[]` when absent, and both builds build an absent one as `[]` (`readsEmptyWhenAbsent`, in the arm pick and the placement alike); where an arm lacks the route, absence picks that arm (rust's `mod m;`). A route that builds its empty container and cannot be left out refuses an absent slot in both builds: typescript's `new Foo` needs its `arguments`. Validation numbers are unchanged; ungenerated rust 779 → 771, typescript 684 → 681.
  - a step names the form of its grammar slot that holds nothing (`PortableSlotStep.empty`), and an empty list, or an absent one that reads as empty, builds it in both builds: every python `_suite` holder builds `suite_empty` for no statements and `suite_block` only around at least one. `PortableBuildArm.empty` is gone; nothing read it. The empty form is the one kind the step admits whose every read entry is stamped `empty`.
  - a context's copy of a variant-bearing choice keeps its default, and a copied supertype finds its variants through its copy base: python's class suite defaults to the class block, as its source defaults to the block. Python's grammar changes only by that default; the parser is unchanged.
  - a class holds `members`: python's items of an indented class block and of an inline class suite, typescript's members of a class body and of an abstract class body. The generated build builds them through the indented block and keeps the inline suite read only. A python class body runs statements, so `executable-class-bodies` adds statements and expressions to what its `members` admit (`V.Declaration.Member.AnyWithStatement`). A class-level assignment reads as `declaration.variable` (as `expression.assignment` once Task 14 is built), and python holds no `declaration.member.field`.
  - a placed claim steps through a name the grammar shows a hidden rule as, read through the rule it shows, as a claimed kind is; and a copy path that enters a group lift edits a copy of the lift, hidden, named for the copy's holder and shown as the lift, so an edit through a class copy into a lifted list is no longer lost. Every generated output is unchanged.
  - a test pins `divergeSharedLifts` as a live guard: a layer patch outside a copy that edits through a group lift edits the lift in place, and a context copy of its holder keeps the body it was made from, under a lift name of its own.
  - two claim routes of one owner that pass through one copy print the edit inside it once: a later route is printed only as far as the copy, with an edit that leaves it unchanged, so it still copies and repoints each holder on the way. A claim reaches its statement copy through the block form and the inline suite, and no longer stops on a site the first route replaced. Outputs unchanged.
  - a bare reference to a copy is no second display: a hidden copy shown under a new name at one reference stays bare at another, as its source's reference is there, and only two new names for one copy conflict. A copy aliased back to its visible source still takes no second name, as a hidden rule takes one display. The copy keeps the new name whichever reference an entry reaches last. Outputs unchanged.
- Left on the body branch: a content slot that is a list (python's raw strings) or that sits inside a container (rust's doc comments); the suite and braces options; class members the generated build does not build: a method whose flag spells into its name's text (`privateName`), a method whose name a template spells (`declaration.method.special`), and a setter, whose `@x.setter` needs `expression.member`, which is not generated; rust's `const default fn` as `declaration.method`; feature-gated slots no arm routes; python's docstring, which reads as a statement and never as its function's or class's `doc`, against the bindings spec's `doc` capture (the routes exist and are covered, so the read never takes them); a deep capture reaching only its owner, not the owner's copies, which is why python's `constructor_declaration` and typescript's constructor carry written-out lines; python's `declaration.constructor` has two arms no test tells apart, the `__init__` copy and the method its name claims: no read produces the claimed method (every `__init__` in the corpus and the probes, decorated or not, parses as `constructor_declaration`), so the claim goes and the path keeps one arm. Until then the generated dispatcher's presence test sends an absent `parameters`, which the type refuses, to the other arm than the interpreter takes.
- The generated builders call the strict API (ruled 2026-11-17). The module is a table of functions that take no engine; it imports the strict table (`ir-strict.ts`), and a caller scopes it with `scopeBuilders(engine, portableBuild)`. The strict list arguments of the six hole-taking kinds take `null`.
- Built:
  - the emitter in the pinned child;
  - gen writing `portable/table.ts` and `portable/build.ts`;
  - the corpus test (Step 1), green in all three grammars and both storages, the interpreter and the generated module on one strict engine.
- Built of Step 2:
  - decisions 1, 2 and 4;
  - the header comment;
  - paths that pick their arm by the `$value`'s type, and number arms that take the scalar whole or in their last numeric slot;
  - text-built arms from their text, where the path reads its `$value` as text;
  - containers whose builder takes an elements or spread input, holding a single value;
  - decision 7's optional `$path`: the map's `decided` names each slot's one structure-built path, and a path function's input is `PathInput<Map, P>`;
  - slots that take one value or a list, built by whether the value is a list;
  - number spelling in decimal parts (exponent forms included) through `decimalSpelling`, with a part the builder takes as an option passed in the call's options;
  - strict calls for what the loose builders coerced: a token's kind id in its seat's containers, a text no token, leaf or text seat takes refused (`untexted`), an integer passed to a direct builder once per scalar type;
  - the module's own `isNode` guard, typed by the grammar's node union;
  - token-only slots typed as their token texts, read and build (python 16, rust 5, typescript 9), the generated slot function taking its text type from the map;
  - a generated arm refuses a slot its path admits that the arm has no route for, as the interpreter does (`<path> has no slot <x>`);
  - a path no build takes leaves the exact sets, and read types narrow with it: codegen stamps, per kind that reads as such a family path, whether its refinements cover every case (all 13 are covered, across 16 kinds), and refuses an uncovered one (`portable-family-uncovered`);
  - arms with several forms, each form tried under the test that the slots outside it are absent, and slots reached in several steps, each step's builder a container of the slot's seats;
  - each container fact's spelling with no holes carries its text, derived from the render bodies in the same run;
  - arms that build their text through a content slot of one text or leaf seat, picked by the patterns their `$value` must spell;
  - a preset of fixed text through a leaf builder, as rust's opening string quote;
  - containers that hold slots of their own, filled from the structure they wrap, with an arm's container facts among that slot's items at the index and in the spelling `$at` records; a seat is chosen by the slots the structure states and the facts it sets, and a root path with facts builds their container. Python's `file` builds (unfit 96 to 95).
- Emit diagnostics count only functions the module keeps. The corpus test's not-generated ceilings are python 809, rust 1297, typescript 1315.
- A path the emitter can't compile whole is left out with `portable-emit-unfit-slot` and counted by the corpus test's not-generated ceiling. That covers holders, mounts, options, and an arm whose forms build one slot through different routes.
- The generated module stays out of `dist` beside the map, which `dist` already leaves out; only the corpus test loads it, from source.
- The emit diagnostics' ceilings are recorded at their counts (`diagnostic-ceilings.json`).
- A number path is its path, its `$value` and its other slots. Two kinds of slot leave it: the slots its value is written from (`valueSource` on the model), and its options, the slots a preference binds (the model's `registered`). The low-level builder writes an option from its preference default. Python loses 32 fields, rust 4 and typescript 24. Two kinds one path claims stay apart when their options differ.
- The portable code says "slot" where it said "member": a path holds slots, options (a slot a preference binds) and flags. The bindings' collections that hold slots and flags together are named slots too, since a bindings flag is read from a grammar slot, by its presence or its kind. Each symbol was renamed through the TypeScript language service: the `@semmetree/types` build table (`PortableSlotRoute`, an arm's and a container's `slots`, a fact's, template's, pick test's and sole delimiter's `slot`), the module emitter's input and its diagnostic `portable-emit-unfit-slot`, the build interpreter, the bindings (`Vocabulary.slots`, `SlotFact`, `SlotRoute`, `DeclaredSlot`), the build table emitter, the portable tools (`AdmissionSlot`, `holdsSlot`, `UNHELD_SLOTS`, the conformance causes `extra slot` and `missing slot`), the inventory's `--slots`, the tests and the spec. A refused key says whether it is a flag of the path (state it in `$flags`) or an option of the kind (the build writes it from its preference default, and `$with` changes it), from `PortableBuildPath.flags` and `PortableBuildArm.options`.
- Decision 7's bare numbers, by the outermost taker (ruled 2026-11-17). Each slot route carries `takers`: per scalar type, the path a bare number builds through there, the one inside none of the slot's other candidates. No slot has two, so none is undecided. Slots with takers: python 179 and 2 container slots, rust 178, typescript 200. In such a slot a number is a number, built by the interpreter and the generated module as `{ $path: taker, $value }`; a type the slot has no taker for is refused (`unnumbered`). The map's `inputs` admit each number path's scalars. The type can't refuse a fixed word's bare kind id there, since a numeric enum member and `number` are assignable both ways; the build reads it as a number, never a kind id.

**Ceiling:** the user allowed rust's count of structures only the interpreter builds to rise from 771 to 776 for the struct-pattern paths. Both builds refused those six rows before, and the generated build now stops at paths that were already ungenerated: `statement.match`, `file` and `element.type_argument`. A commit that generates one of them lowers the ceiling to its new count.

**Files:**
- Create: `packages/codegen/src/emitters/overlays/portable/emit/build.ts` (from the prototype, its builders typed by `emit/engine.ts`), run in the pinned child
- Generated: `packages/<lang>/src/portable/build.ts` becomes `portableBuild`, a table a caller scopes with `scopeBuilders(engine, portableBuild)`
- Test: `packages/tools/src/__tests__/portable-generated-build.test.ts`

- [x] **Step 1: The failing test.** For every corpus file in all three grammars, in both storages, project each node with today's reader. Then build the projection with the generated function and with the interpreter. The two renders are identical.
  - The known differences are rows: python's root getter and static method, which the interpreter refuses. Every other difference stops the task for review.
- [x] **Step 2: Implement** the emitter over every path:
  - decisions 1, 4, 5 and 7;
  - python's getter takes no `parameters`, and its generated build writes `self`. The vocabulary edit to `accessors/declaration.ts` comes from Task 3. It lands here because the interpreted build table takes that slot's list arity from the vocabulary. The type tests gain "the getter's input has no `parameters`" for python and typescript;
  - decision 9's tails. Each slot's tails are computed beside its exact set, written as `$path` spellings on the map's input side and as `case` labels in the slot function, and checked by `portable-emit-tail-is-path`. The type and build tests gain:
    - the types: rust `declaration.function.name` accepts `{ $path: 'metavariable', $value: 'y' }`; rust `statement.return.expression` accepts `'arithmetic.add'` and refuses `'add'` and `'binary.arithmetic.add'`; python `statement.return.expression` accepts `'add'`; a root `PathInput` refuses a tail;
    - the builds, in both storages: each tail builds as its full path builds, on rust `clause.let.value` (`metavariable` gives `$y`, `arithmetic.add`) and python `statement.return.expression` (`add`); rust `clause.let.value` refuses `'add'` and `'binary.arithmetic.add'`; a root build refuses a tail. The rust builds run on `clause.let.value` because rust's function `name` and return `expression` are not generated yet;
  - the five emit diagnostics;
  - the header comment through `$trivia.leading`;
  - number spelling (exponent forms included) through one shared value helper.
- [x] **Step 3: Regenerate.** The generated modules type-check with 0 errors, or each error is a `portable-emit-type` row. Record the per-grammar counts of every emit diagnostic as the ceilings.
- [x] **Step 4: Run** the corpus test, validate history and the suite. Report type-check times against the baseline. Commit.

### Task 4b: No kind id on the portable surface

The spec's "A kind id has no meaning on the portable surface", as approved: a literal union for paths, no nominal brand, and the kind-id gap closed. No code before Task 4 is in a PR.

**Status:** done on `feat/portable-no-kind-id` (6bf2ad1ad), stacked on Task 4's branch. The generated slot functions that place a bare number as a kind id, counted at Task 4's head as `if (seated(value, …)) return value` inside a number branch: python 94, rust 111, typescript 134, and 0 in each after. Measured with the old `NodeOf` fallback, no build slot that admits no number admitted a fixed word's kind id in any grammar; the fallback reached reads only (python `statement.import.from`'s `argument`, rust `type.generic`'s `name`, typescript `argument`'s `value`), so those read pins are the type tests that fail without the change, and the build pins hold before and after. Rust `type.unit` is a text path, read and built as `'()'`. Validation +0 −0, native baseline 26818, conformance 4, 3 and 5.

**Files:**
- Modify: `packages/types/src/vocabulary/map.ts` (`NodeOf`), `packages/types/src/portable-build.ts` (`PortableStructure`'s JSDoc)
- Modify: `packages/common/src/portable/build.ts`, `packages/codegen/src/emitters/overlays/portable/emit/build.ts`
- Test: `packages/{python,rust,typescript}/tests/build-input.portable.test-d.ts`, `packages/tools/tests/portable/bare-numbers.test.ts`, `packages/codegen/src/bindings/__tests__/pinned-emit.test.ts`

What the census checked, so the task needs no new probe:
- A bare kind id reaches the portable types only through a map's `nodes` block, where `NodeOf` falls back to the id of a kind with no bound node type: the fixed words (python 9 paths, rust 16 with 33 ids, typescript 23 with 25 ids). Each is already a vocabulary path.
- A structure path's fixed word reads as its structure (`{ $path: 'literal.null' }`, a boolean with its `$value`). A text path's reads as its text (python `'pass'`, `'*'`, `'_'`; rust `'usize'`, `'()'`, `'..'`, `'self'`; typescript `'unique symbol'`, `'import.meta'`, `'super'`).
- No table data reaches the kind-id branch of the interpreter's `element()`: a spelled fact's items are structures, and no item slot holds a number (python's 8 facts and 12 spellings; rust and typescript have none). Presets write their kind ids into the builder config directly.
- Before this task, the generated slot functions that place a bare number as a kind id: python 52, rust 63, typescript 34.

- [x] **Step 1: The failing tests.**
  - Types: a fixed word's bare kind id is refused where a slot holds its path and admits no number (a slot that admits `number` admits every numeric enum member, so a number slot is pinned at run time instead); its structure is admitted (`{ $path: 'literal.null' }`); a text path admits its text (rust `type.primitive.integral.size` as `'usize'`).
  - Run time: a bare number in a slot with no number taker is refused, by the interpreter and the generated slot function alike, with the same refusal.
  - Emit: a slot with no takers writes the refusal for a number, never `seated(value, …)`.
- [x] **Step 2: Implement.**
  - `NodeOf`'s fallback is `never`.
  - The interpreter's `element()` refuses a number instead of placing it as a kind id.
  - The emitter's no-taker number branch calls `unnumbered`, and `placedByKind` keeps only nodes.
  - `PortableStructure`'s JSDoc drops "a kind id".
- [x] **Step 3: Regenerate,** run the three-way verification, and commit.

### Task 5: The projection emitter

**Status:** Steps 1 to 4 are done on `feat/portable-reader-emit`: `gen` writes `packages/<lang>/src/portable/project.ts` for python, typescript, rust, java and go, and the corpus test reads every file as today's interpreter does in both storages (python 256, typescript 238, rust 300, java 218, go 130, no listed rows and no refused arm). A bundle that never calls `project` drops the reader whole; one that calls it keeps every arm. Every parameter and recursing return of the generated reader is typed with built type nodes, so the five grammar packages type-check without a suppression. The ratios are in the PR body. Executor: smtree-tooling.

Until Task 6 lands, `portable/table.ts` is still shipped and still walked at run time, which the spec rules out. So from here on:
- A build fix goes into the generated build only, not into the interpreter. Where the generated build is ahead, the comparison test lists the structure, as it lists `INTERPRETER_REFUSES`.
- A read fix goes into the read routes codegen derives, which both readers take. It touches the interpreter only where the read would otherwise be wrong until this task lands.

**Files:**
- Create: `packages/codegen/src/emitters/pinned/portable-project.ts`
- Generated: `packages/<lang>/src/portable/project.ts`
- Test: `packages/tools/tests/portable-projection.test.ts`

- [x] **Step 1: Prototype first,** on the spec's eight paths, and bring brainstorm the generated getter case and its size beside today's read. The claim test `(#eq? @_self "self")` compiles to code.
- [x] **Step 2: The failing test.** In both storages: every corpus file's generated projection equals today's read, and every corpus node that a file's read reaches, projected alone, equals the generated reader's in-file read of it. A node no in-file read reaches, because an ancestor is kept, has nothing to equal, and neither does one whose in-file read used context a lone node can't have (its container, held slots, set flags, text mode or a fold): the test lists those nodes by kind and claims no parity for them (go's top-level declarations, until the go/java plan's R4 claims `source_file`'s arms). `project` enters at the mode a seat read uses. Where only the interpreter's read of a lifted node differs, the interpreter's behaviour is not ported. Listed rows:
  - the python getter has no `parameters`;
  - typescript `identifier.qualified`'s honest slots, moved here from the portable-grammar-map plan.
- [x] **Step 3: Implement,** regenerate, and run the test, validate history and the suite. Commit.
- [x] **Step 4: Measure** parse against parse-with-projection over the corpus, per grammar and storage, and put the ratios in the PR body. They don't gate.
- [ ] **Step 5: Dead bindings,** its own PR from `master` after the reader's, owner smtree-tooling. The emitter drops a binding nothing reads and prefixes an unread parameter with `_`, tracked by reference while it builds each arm, never by scanning the emitted text. The `no-unused-vars` override for `packages/*/src/portable/project.ts` in `oxlint.config.ts`, which names the unread identifiers the reader's PR leaves, goes in the same PR (the user, 2026-12-16: "Narrow override, retire it later"). Red: the generated readers lint clean with the override removed.

### Task 6: The portable engine and the removals

**Status:** done. Its three PRs are on `master`: the generator's coverage (`2be647f0b`, 2026-12-24), the engine, the removals and Task 7 (`67440ac4f`, 2026-12-25), and the reads without tables (`80656c858`, 2026-12-25). Task 12 landed between the last two (`8ff5b3189`). Executor: smtree-tooling. The rulings it stands on are the user's: "The portable build is supposed to use a concrete build function at that path - not a path parameter - and there isn't supposed to be a runtime build table" (2026-12-23), and "Yes" to dropping the run-time table before Go's and Java's paths are claimed (2026-12-23). What is left belongs to other work: Go's and Java's paths with no portable builder need claims first, in the [Go and Java conformance plan](2026-12-03-go-java-conformance.md). Thirteen paths have no root function by the spec's rule, since their arms are reached only from a holder (rust's `argument` and `element.type_argument`, python's 11 `element.comparator` paths).

**The generator's coverage.** Python, rust and typescript have no `portable-emit-unfit-slot` row, and the corpus test expects no structure that only the interpreter builds. Go keeps 95 rows. Java has 63 by master's measure and 70 as counted now: seven of its arms fail only in a holder's slot, on master too, and such an arm now gets a row. The corpus holds no source for two gaps this found, a python pattern's negative key (`case {-1: a}`) and a class's decorated methods, so the two builds were also compared over real files: 60 of python's standard library, 50 of `semmetree-core` and 92 of this repo's TypeScript, about 142,000 structures, with the same text and none that only the interpreter builds. The generated build alone builds python's decorated methods with no class around them, since it builds their decorated definition.

**The engine and the removals,** with Task 7. The engine parses, projects and builds through the generated modules, and both interpreters, the run-time build table and their exports are gone. The build table stays as `.smtree/portable-build-table.json`, a record no package ships and nothing reads at run time. The approved removals of the portable read types, `portablePathHasFacts` and the guards came with the reads without tables, which removed what read them. The method path of rust decides its list form by its receiver: a form that lacks a slot the path requires is left out where the forms that remain hold all of its slots.

**The reads without tables.** Each package's `src/portable/` has three more generated files, all switches on the kind id: `paths.ts` (which path a node reads as, where its kind doesn't decide), `is.ts` (the `is.portable` guards and the `kinds.portable` tree) and `query.ts` (`ofType` by path, and the modifier tests). `table`, `rows`, `classifierOf`, `registerPortableRows` and `portableGuardsOf` are gone. `project.ts` reads no table by key any more: what `readOnlyTokens`, `meaningFacets` and `readThrough` held is in functions that switch on the kind id. The read table stays as `.smtree/portable-read-table.json`, a record no package ships and nothing reads at run time. The old interpreter and the generated code gave the same answer to every guard, `ofType`, kind id, text and modifier question over the corpora of the five languages, and importing each package loads fewer bytes and takes less time than before. The counts are in the PR.

**What a build refuses.** A build names what it refuses, for a caller the types don't reach: a slot, a modifier, a fact in `$at` or a `$` key its builder doesn't place, and a `$path` other than its own (`f5cbe694f`). It also names a slot it needs that was left out. A `null` is a hole, so only a list with holes takes it. Elsewhere the refusal names the slot and the null literal, `{ $path: 'literal.null' }` (the user, 2026-12-25).

**Files:**
- Modify: `packages/common/src/create-engine.ts` (`api: 'portable'`), the generated descriptor's portable entry
- Delete: `packages/common/src/portable/{build,read}.ts` and the run-time table registry; `PortableRuntime` and the rest of the spec's export rows
- Modify: `@semmetree/types` `PortableEngine`, `PortableSurface`; move the table types into codegen
- Test: `packages/python/tests/portable-engine.test-d.ts`, `packages/common/tests/portable-engine.test.ts`, and the surface test

- [x] **Step 1: The failing tests.**
  - `createEngine(python, { api: 'portable' })` has `build.declaration.property.getter`, typed by `BuildInput`.
  - `parse(source)` returns `File<G>`, projected whole in the call; `project(node, carried?)` reports kept nodes through `PortableCarried` from `@semmetree/types`.
  - Nothing named in the spec's removed rows is exported.
- [x] **Step 2: Implement.** First (done for python, rust and typescript, above), in every grammar, the count of corpus structures only the interpreter builds is zero, or each remaining path is a row the user has ruled on, as Go's and Java's 152 unclaimed paths are. Then delete the interpreters and move every caller (tools, tests, conformance) to the engine. Remove the Task 4 interpreter comparison, with its rows recorded in the commit.
- [x] **Step 3: Three-way verification,** plus the workspace type-check. Commit.
- [x] **Step 4: The reads without tables** (above), its own PR.

### Task 7: Gates and ratchets

**Status:** done, on `master` with Task 6's engine and removals (`67440ac4f`, 2026-12-25). Executor: smtree-tooling.

- [x] **Step 1: Retire the conformance mirror** (`tool portable-conformance` and its ceilings). The generated modules' type-check replaces it.
  - The mirror is today the only check of `packages/<lang>/tests/*.portable.test-d.ts`, which each package's `tsconfig.json` excludes. Each package's own type-check, which CI runs, now includes them, and `packages/tools/tests/portable/type-tests-checked.test.ts` fails if a package excludes one. Java and Go exclude their `map-fits` test, whose maps don't fit yet; their conformance plan owns it.
- [x] **Step 2: Add the emit-diagnostic ratchet,** per grammar, at Task 4's counts. `packages/tools/diagnostic-ceilings.json` is that ratchet: it counts the emit diagnostics of python, rust and typescript with every other code, and Java and Go carry no ceilings (the user, 2026-12-22). There is no list of paths that must never be missing: the falling count is enough (the user, 2026-12-25).
- [x] **Step 3: Run every gate:** the ratchets, validate history against base, the suite, the workspace type-check, and the times against the baseline.
- [x] **Step 4: Open the PR** with its `Owner:` on the first line, the API rows (every public export added, changed or removed, before → after), the counts and the times. Brainstorm reviews, and the merge needs the user's word.

### Task 8: An item a language requires last, typed as its list's last item

**Status:** not started. It follows Task 4 and is not on the body branch: there the base already reads and builds as `fields`' last item.

The spec's ruling: rust's struct base (`P { x: 1, ..base }`), its struct pattern's `..` and its variadic parameter (`fn f(a: i32, ...)`), and typescript's object and array rest (`{a, ...r}`, `[a, ...r]`) and rest parameter (`(a, ...args)`) each stay their list's last item, and the list's type says so: `fields` is `readonly Field[] | readonly [...Field[], StructBase]`. Python's parameter sections are not this case. The estimate below is not built; each "not checked" is a question for the step that reaches it.

**Files:**
- Modify: `packages/rust/grammar.smtree.ts`, `packages/typescript/grammar.smtree.ts` (or their rule-library layer)
- Modify: `packages/codegen/src/emitters/overlays/portable/typed.ts`, `packages/codegen/src/emitters/overlays/portable/emit/build.ts`
- Test: the corpus test, `packages/tools/src/__tests__/portable-generated-build.test.ts`, the typed overlay's tests

- [ ] **Step 1: Narrow each list in its grammar layer** to its items, then an optional last item: rust's `field_initializer_list`, `struct_pattern` and `parameters`; typescript's `object_pattern`, `array_pattern` and `formal_parameters`. Upstream admits the item anywhere and only the compiler refuses it, so each is an accepts-invalid fix, the rule library's kind of rule; engine-api may own this step. The narrowing carries each language's comma rule after the last item (rust refuses `..base,` and typescript `...r,`; rust's `...,` is not checked). Each changes its grammar's parser; whether the corpus holds a misplaced item, which would move a validation row, is not checked.
- [ ] **Step 2: Type the last item.** The portable typed overlay writes such a list as `readonly Item[] | readonly [...Item[], Last]`. The low-level surface already types a list whose last value is `final` as a tuple (rust's `match` arms: `readonly [...MatchArm[], LastMatchArm]`); whether the narrowed lists' last values are marked `final` is not checked.
- [ ] **Step 3: Place the last item in both builds, and refuse a misplaced one** for a caller the types don't reach. The runtime build already places a `final` seat and refuses a list whose last item builds in none of its last element's forms. The generated build refuses every `final` seat today (`emit/build.ts`, "holding a list's last element"), which also leaves rust's `statement.match` ungenerated; it gains the placement and the same refusal.
- [ ] **Step 4: Three-way verification,** with the validation rows the narrowing moves, if any, sent to brainstorm before the commit.

### Task 9: A fold is one kind with one builder

**Status:** done, on `master` since 2026-12-10 (`43695a473`). Executor: smtree-implement through Step 4; smtree-design from Step 5. The spec's "A fold is one kind with one builder" and its rulings ("A fold is declared", "A copy shown under its source's name is a fold its author declared", "A fold's placement is checked at run time only in the `'runtime'` admit mode") are the authority. Two rulings of 2026-12-10 came with the build, both the user's: a position holding a copy types it inline, with no name ("Inline, no name"), and a field holding one unnamed token, against a slot, stays refused ("Refuse; ruling says so"). `linkFolds` decides, checks and stamps both kinds of fold, a `merge` and a copy shown as its source. A kind's slot is read through the fold's accessor, and a narrowed accessor the fold hoists stops generation. The run-time check reads what a builder or setter stores, so a positional argument and a `$with` value are checked as a config key is. One finding of the review is open, for a design ruling: the run-time check of a fold nested in another fold's slot. No grammar has a fold whose kinds hold different kinds of another fold in one slot.

**The folds** (the bindings derivation's `aliases`, with each kind's `render-bodies.json` compared and join stamps taken together):

| grammar | folded name | grammar kinds | after this task |
|---|---|---|---|
| rust | `qualified_identifier` | `scoped_identifier`, `scoped_type_identifier`, `scoped_type_identifier_in_expression_position` | one kind, builder `qualifiedIdentifier` |
| typescript | `qualified_identifier` | `nested_identifier`, `nested_type_identifier` | one kind, builder `qualifiedIdentifier` |
| python | `lambda_expression` | `lambda`, `lambda_within_for_in_clause` | one kind, builder `lambdaExpression` |
| python | `bare_tuple_pattern` | `pattern_list`, `case_pattern_list` | one kind, builder `bareTuplePattern` |
| python | `map_rest_pattern` | `dictionary_splat_pattern`, `splat_pattern_dictionary` | one kind, builder `mapRestPattern` |
| python | `rest_pattern` | `list_splat_pattern`, `splat_pattern_list` | one kind, builder `restPattern`; only `list_splat_pattern`'s `pattern` carries a join stamp, and the stamps are taken together |
| python | `qualified_identifier` | `dotted_name`, `member_type` | unfolds: `dotted_name`'s qualifier is optional, `member_type`'s required |
| python | `block_statement` | `block`, `suite_inline` | unfolds: `block` ends adjacent and dedented, `suite_inline` with a newline seam |

**What the grammar kind keys today, and the fold's replacement:**
- `$type`: the parser names every symbol under a fold by the folded name (rust `parser.c`: `sym_scoped_identifier`, `sym_scoped_type_identifier_in_expression_position` and `sym_scoped_type_identifier` all spell `qualified_identifier`), so a parsed node's `$type` is already the folded name. The record keeps the grammar kind's id, internal as an alias envelope's storage is; reads dispatch every id under the fold to the one kind through a table stamped at codegen.
- Builder: the folded name has no node-model entry today, so it has no builder, and a rebuild of a parsed node drops the text below it. It gets one node and one builder, which chooses no grammar kind. A built node carries the id of the fold's first grammar kind in the order its `merge` lists them.
- Slot types: the builder returns the exact type of its input; a position's slot type is the fold's type narrowed to the grammar kind the position holds (the model's `fieldAliasMap`, per owner and slot), so `qualifiedIdentifier({ qualifier: 'x', name: 'super' })` type-checks at rust `call_expression.function` and not at `field_declaration.type`.
- Native: one `AnyNode` variant per fold in place of one per grammar kind (rust `render/node.rs` has three today), whose slot types are the union of the grammar kinds' slot contents.
- Spacing sites: each site is emitted once per grammar kind today, with identical rows (rust `render/options.rs`, the `qualified_identifier` rows); a fold emits one set.
- Edge rows: `edgeSitesOf` drops a kind whose name resolves to more than one id, so rust's `qualified_identifier` has no edge row today (predicted from the code; not checked against `EDGE_SITES`). One kind gains one, which can move render rows.
- Run-time placement: a folded node a slot stores has its children checked against the grammar kind that position holds, by the structure check of what the builder stores, in `verifyStructure: 'runtime'`. The default `'compileTimeOnly'` engine runs no structure check.

**Files:**
- Create: `packages/codegen/src/dsl/verbs/merge.ts` (the `merge(name, kinds)` verb, beside `verbs/rename.ts`), and its export from the authoring DSL
- Modify: `packages/codegen/src/bindings/grammar-bindings.ts` (`deriveGrammarBindings` records one merge per fold in place of `aliases`; `grammarBindingsPatches` stops writing per-site aliases), `packages/codegen/src/bindings/module.ts` (`printBindingsModule` writes `merge(...)` declarations)
- Modify: `packages/codegen/src/compiler/alias-envelopes.ts` (the storage-count check reaches use-site displays), `packages/codegen/src/compiler/model/node-map.ts` (the fold's node; `resolveSlotAliasPairs`)
- Modify: the emitters that key by grammar kind: `emitters/factories.ts` and the typed overlays (builder and types), `emitters/render-module.ts` (the native variant and the id dispatch), `emitters/render-options-rs.ts` (spacing and edge rows). Which other emitter keys a kind's builder or variant by grammar kind is not checked.
- Regenerate: `packages/{rust,typescript,python}/grammar.bindings.ts` (`tool bindings-inventory --write`), then `pnpm run regen:all`
- Modify: `packages/tools/src/validate/factory-storage.ts`, or whichever validator owns the rebuild rows (Step 1)
- Test: `packages/codegen/src/dsl/__tests__/merge.test.ts`, `packages/codegen/src/bindings/__tests__/grammar-bindings.test.ts`, a per-grammar rebuild test in `packages/{rust,typescript,python}/tests/`, a type test per grammar for the narrowed slot types, the validator's own tests

- [x] **Step 1: The validator fails a rebuild that drops text.** The three losses passed the factory-storage rows silently; prototype's bench caught them only by comparing read and rebuilt leaf text by kind.
  - Find out why the rows let them through. It is not checked whether the rows compare only the kinds a rebuild reaches, compare a rebuilt subtree against itself, or skip a node whose kind has no builder.
  - Add the check the validator lacks, whichever of these it is: the rebuilt tree's leaf text equals the read tree's, or the rebuilt subtree renders the source span it was read from. A kind with no builder is a failed row, never a skip.
  - Red first on master: the check fails on the three losses (rust `Result`, typescript `Iterable.Keyed`, python `*objects`) in both storages, and on no other corpus entry, or every other entry it fails is listed for brainstorm before Step 5. It turns green in Step 6. The row counts rise and fall within this task's PR, so no ceiling moves on master.
  - Cost: validation time only, the tooling path; no product path changes. Measure the validator's time before and after, and state it in the PR.
- [x] **Step 2: Write the failing tests.** Each row names its test; a row green before Step 5 says why.
  - The text losses, in object and arena storage: parse, rebuild through the builders, render equals the source. Rust `Result` as a scoped type path, typescript `Iterable.Keyed<K, V>`, python `objects` (the `*objects` rest in a case list pattern, corpus "Matching multiple values", `splat_pattern_list` under `rest_pattern`), and one row per remaining fold: rust `a::b()` and `<T as a::B>::C`, python a lambda in a comprehension's `for … in` clause, `*rest` and `**rest` in an assignment target and a `case` pattern, a bare tuple pattern in both. `packages/{rust,typescript,python}/tests/fold-rebuild.test.ts` over `packages/common/tests/support/fold-rebuild.ts`: green, since the fold's node and builder landed first.
  - `merge`: a fold whose slots or templates disagree is refused with a blocking diagnostic naming the kinds and the first difference; templates that differ only in join stamps agree; the verb writes the alias at every use site, in both runtimes. The verb: `dsl/__tests__/merge.test.ts`, green. The predicate: `compiler/__tests__/merge-shape.test.ts`, green. The compile: `compiler/__tests__/fold-link.test.ts`, whose fold stamps and slot refusal are green.
  - The derivation writes one `merge` per fold and no per-site alias; python's `dotted_name`/`member_type` and `block`/`suite_inline` are not merged. `bindings/__tests__/grammar-bindings.test.ts`: green.
  - A display with no rule of its own over two or more nonterminal grammar kinds that no `merge` declares is refused with `alias-envelope-storage-count`. Displays over terminal kinds are not folds and pass unchanged: typescript's `string_fragment`, rust's `doc_comment`. `compiler/__tests__/fold-link.test.ts`: the refusal is red, because today such a display is a display union with no node, as master's rust `qualified_identifier` was; the terminal display is green, and the three grammars generate.
  - Types: `qualifiedIdentifier({ qualifier: 'x', name: 'super' })` is assignable at an expression position and not at a type position (rust). Typescript has no type pin: its fold told `name: PropertyIdentifier` from `name: TypeIdentifier`, and with the word displays dropped (alias identity, Task 3c) both positions take `identifier`. `packages/rust/tests/fold-narrowing.test-d.ts`: red.
  - Run-time placement: under `verifyStructure: 'runtime'`, the rust `x::super` value placed at `field_declaration.type` is refused, naming the kind and the slot; under the default it is not checked. `packages/rust/tests/fold-placement.test.ts`: the two `'runtime'` rows are red.
  - The check compares templates, not only slots: two kinds whose slots agree and whose templates differ are refused with `merge-shape-differs`, naming the first difference. An option naming a kind under a fold is refused with `option-address-invalid`. `compiler/__tests__/fold-link.test.ts`: green since Step 5 (`linkFold` projects `templateLayout`), and the option row with it. The bindings derivation compares the same layout on the model of the grammar compiled without its bindings, and keeps apart kinds that model holds no layout for (`grammar-bindings.test.ts`), green.
  - **Equal layouts, different templates** (brainstorm's pin, 2026-12-08). A census over the three grammars (in-process compile; join stamps erased, seam names taken together) found 52 layouts shared by two or more kinds, and 8 whose templates differ beyond join stamps, from two causes, both specialization by what a slot holds. A slot holding one fixed token is written as its text: rust `parameter`/`receiver_parameter_declaration` (`self`); typescript `required_parameter`/`receiver_parameter_declaration` (`this`), `augmented_assignment_expression`/`binary_expression_in` (`in`) and `type_query_call_expression` (`import`); python `function_definition`/`constructor_declaration` (`__init__`). Seams are gated by the kinds a slot holds: typescript `unary_expression`'s word seam for `typeof`, `void` and `delete`, and `for_header_*` and `for_initializer_*`, which keep `kind_before`/`kind_after` for `let` and `const` and drop them for `using`. Every fold's kinds agree. The user ruled the layout (the spec's "Templates agree by structure"), and `compiler/__tests__/layout-template-census.test.ts` pins it over every grammar: each difference must be one of the two specializations, checked against the model, and a third cause fails it.
  - A copy shown as its source is a fold (the user, 2026-12-08, "One fold mechanism"). Go's embedded field: the low-level slot type is `pointer_type` narrowed to the field's three type names, so a `pointerType` whose `type` is a slice is a type error there (a type test), and a fold builder's result is typed by its input. Under `verifyStructure: 'runtime'` the slice is refused at the embedded field, naming the kind and the slot; under the default it is not checked. A copy that admits a kind its source slot doesn't is refused, and takes its own name. `packages/go/tests/fold-narrowing.test-d.ts` (red: the slice type-checked), `packages/go/tests/embedded-pointer-field.test.ts` (red: the default refused it in every mode, and a `$with` was not refused), and the refusal rows in `compiler/__tests__/fold-link.test.ts` (red: widening, a changed shape, a nested copy and a copy that holds itself).
- [x] **Step 3: Run them and confirm they fail** for the reason each names.
- [x] **Step 4: The verb and the derivation.** Add `merge`, move the derivation to it, regenerate the three `grammar.bindings.ts`. Each must stay enrich's fixpoint (`bindings-inventory --check`).
- [x] **Step 5: The fold's node, builder, types, native variant and tables,** and the check extended to use-site displays. A copy shown as its source folds through the same steps (the user, 2026-12-08, "One fold mechanism"; the authoring DSL spec §4.1, "A slot that holds a copy takes the copy's own shape" and "A copy shown as its source either narrows it or is named"):
  - **One site decides, checks and stamps every fold.** A `merge`-declared fold's display is a node of its own over its kinds. A copy the author shows as its source, `alias(copy(…), $.source)`, is a fold whose display is the source, over the source and the copy. Both stamp `foldedInto` on each kind under the fold and `foldedKinds` on the display, and every emitter keyed by kind id reads those stamps.
  - **One shape predicate**, `mergeDifference`, serves the merge check, the copy fold's check and the bindings derivation's `sameShapeAs`. It compares slots in order by name, requiredness and arity, then the template (`layoutOf`) with join stamps taken together. Options are the fold's display's, and an address naming a kind under a fold is refused, so the record has no options. Each caller projects its kinds into the predicate's shape record: the compile from the model, the derivation from the model of the grammar compiled without its bindings, where a kind with no template layout (a supertype, a leaf) is not folded.
  - **A fold whose display is one of its kinds may not widen it.** For a copy fold, each slot of the copy admits only kinds the source slot admits, so the display's slots stay the source's own. A copy that adds to its source is refused, and takes its own name, `alias(copy(…), $.name)`.
  - **A copy's narrowing is the fold's position narrowing**, in the low-level types too. A position that holds the copy types its slot as the source narrowed to what the copy holds, as a position that holds one of a `merge` fold's kinds does. The copy's narrowing is written inline at each position with no name, where a `merge` member's is an internal alias (the user, 2026-12-10): a copy that holds itself or another copy is refused, so it never refers to itself. The run-time refusal names the copy by what it holds.
  - **Placement is checked at run time only in the `'runtime'` mode**, for `merge` and copy folds alike, by the structure check of what a builder or setter stores (`checkRow`, through `settle` for an object node and `verifyStored` for a record). The default `'compileTimeOnly'` engine runs no structure check.
  - **The rule library's copy fold is reworked onto this site after `feat/rule-library` merges.** There, `stampCopyFolds` (`compiler/model/copy-folds.ts`) decides copy folds with checks of its own, removes the copy from the model and puts a `narrowing` on each reference to it, and the holder's builder calls `rejectOutsideNarrowing(...)` outside `if (handle !== undefined)`, so the check runs in every mode. Its decision moves to the one site and its checks to the one predicate; the copy stays a kind under its source's fold; the narrowing becomes the fold's position narrowing; and the `rejectOutsideNarrowing` call gives way to the `'runtime'` structure check. Its refusals that are not shape (a supertype that lists the copy, a slot holding a copy that narrows its own source, a copy that holds itself) stay refusals of the one site.
- [x] **Step 6: Three-way verification,** in both storages:
  - the tests of Step 2, and Step 1's validator check green on the three losses;
  - `pnpm run regen:all` and the generated diff: the three grammars' `grammar.bindings.ts`, python's parser for the two unfolds, and the per-kind tables; any other moved file is a finding;
  - `pnpm run validate:history` against master, numbers compared; the rust `qualified_identifier` edge row, and any row it moves, goes to brainstorm before the commit;
  - the suite, the workspace type-check and the type tests.
- [x] **Step 7: Open the PR** with `Owner: smtree-design`, the validator's time before and after, and these API rows:
  - new builders: rust and typescript `qualifiedIdentifier`; python `lambdaExpression`, `bareTuplePattern`, `mapRestPattern`, `restPattern`;
  - internal, leaving the public build namespace: rust `scopedIdentifier`, `scopedTypeIdentifier`, `scopedTypeIdentifierInExpressionPosition`; typescript `nestedIdentifier`, `nestedTypeIdentifier`; python `lambda`, `lambdaWithinForInClause`, `patternList`, `casePatternList`, `dictionarySplatPattern`, `splatPatternDictionary`, `listSplatPattern`, `splatPatternList`;
  - python `$type` of parsed nodes: `dotted_name` and `member_type` in place of `qualified_identifier`, `block` and `suite_inline` in place of `block_statement`;
  - the node-type unions that follow, and the new `merge` verb;
  - Go's embedded field: the low-level slot type narrows `pointer_type` to the field's three type names, written inline, `pointerType` returns the type of its input, and the refusal of a slice there moves from every mode to the `'runtime'` mode, reading `field_declaration_arm.type: holds a pointer_type whose type is identifier / generic_type / qualified_type, which this pointer_type is not: its type holds slice_type`;
  - `@semmetree/common/utils`: `rejectOutsideNarrowing` removed (only Go's generated builders called it);
  - `@semmetree/types` `StructureRow`: new `folds` (`[storageKey, label, fold, held]`) and `narrowings`, the run-time fold placement facts;
  - a copy shown as its source that does not narrow it stops generation (`shown-copy-not-narrowing`), where it was a warning.

### Task 10: Modifiers are steps, in any order

**Status:** not started. It answers [issue 1635](https://github.com/refactory-lang/sittir/issues/1635) and builds the [portable API spec, section 5](../specs/2026-12-25-portable-api-design.md#5-modifier-steps). Executor: named by smtree-brainstorm. Reviewer: smtree-design. Two pull requests, the builders first (Steps 1 to 4), then the guards and conditions (Steps 5 to 7). Task 13 changes the same emitter, so the two don't run at the same time; either may go first.

**What changed since the approval of 2026-12-09:**

- The grammars' `exclusions:` aren't built, so the steps leave out only the other values of one fact. The cases that need them (TS1243, TS1015, python's `except*`) and the narrowing that holds in every language (an abstract member has no value) move to the builders spec's section 9 and come with it.
- Each path has its own build function now. A step calls it, so the chain needs no builder of its own and no number for the modifiers in `$modifiers`.
- The access levels and `extern` are declared as facts (`PathFacts`), so they need no mark.

**How it is built.** For each kind with modifiers, one generated function:

```ts
const declaration_member_method$steps = (values: number, names: readonly string[]) => {
	const build = (input) => {
		const whole = withModifiers(input, names);          // the structure's own $modifiers and the steps' names, each once
		switch (values) {
			case 0: return declaration_member_method(whole);
			case 1: return declaration_member_method_static(whole);
			case 2: return declaration_member_method_private(whole);
			case 3: return declaration_member_method_static_private(whole);
			default: throw …                                    // untyped code only: two access levels
		}
	};
	return steps(build, { static: () => declaration_member_method$steps(values | 1, names), async: () => declaration_member_method$steps(values, [...names, 'async']), … });
};
```

`values` has one bit per segment of a value kept in the path. `steps` defines a getter per entry, which keeps what it made. Under an engine a path's builder is wrapped when it is read, and a getter is read like any member (`Reflect.get` in `create-engine.ts`); that a step's function is scoped, counted and refused under `'runtime'` like its path's is not checked.

**Measured** in a prototype on typescript's `build.ts`, for `declaration.member.method`: every order builds the same node as today's call, `static.private.async` takes 0.54 µs as today's `static.private` with `$modifiers: ['async']` does, and a plain build 0.39 against 0.40 µs. That is with the chain's function kept in a variable. A chain written out in a loop costs about 0.05 µs more per step. The types below compile and refuse what they should.

| language | kinds with steps | getters | cases |
| --- | --- | --- | --- |
| typescript | 45 | 132 | 118 |
| python | 21 | 28 | 26 |
| rust | 23 | 79 | 88 |
| go | 5 | 5 | 5 |
| java | 13 | 56 | 46 |
| c# | 73 | 503 | 355 |

The numbers are those of the generated files. A path that only has a builder for one place, as typescript's `declaration.variable`, has no build function of its own and so no steps.

**Files:**
- Modify: the vocabulary's declarations of `Static`, `Class`, `Optional` and `Definite` beneath `declaration.member` (`ModifierOf`), `packages/types/src/vocabulary/utils.ts`, `packages/codegen/src/bindings/pinned-vocabulary.ts`
- Modify: `packages/codegen/src/emitters/overlays/portable/` and `packages/codegen/src/emitters/pinned/` (`portable-build.ts`, `portable-project.ts`, and what writes `is.ts` and `query.ts`), `packages/types/src/portable.ts`, `packages/common/src/portable/utils.ts` (`steps`, `withModifiers`)
- Test: `packages/tools/src/__tests__/portable-generated-build.test.ts`, `packages/types/tests/portable-engine.test-d.ts`, `packages/types/tests/vocabulary-consumers.test-d.ts`, `packages/<lang>/tests/modifier-steps.portable.test-d.ts`

**Interfaces:**
- Produces, in `@semmetree/types`, once for all languages. `F` maps each path to its build function and `L` each path to the values that can follow and the path they lead to. The generator writes both per language, as interfaces that the module doesn't export.

```ts
export type ModifierSteps<F, L, G extends GrammarMap, P, N = never> = F[P & keyof F]
	& { readonly [M in Exclude<ModifiersAt<G, P>, N>]: ModifierSteps<F, L, G, P, N | M> }
	& { readonly [S in keyof L[P & keyof L]]: ModifierSteps<F, L, G, L[P & keyof L][S], N> };
```

- [ ] **Step 1: The marks, test first.** `ModifierOf<'receiver'>` on a method's `static` and `class`, `ModifierOf<'presence'>` on a field's and an auto-accessor's `optional` and `definite`. The generator lists each kind's modifiers from the marks, the facts and `$modifiers`. Expected: typescript's `declaration.member.method` lists `static`, `public`, `protected`, `private`, `private_name`, and its names in `$modifiers`; rust's `declaration.function` has `restricted` beneath `public`; `signature`, `record`, `init` and `abstract` beneath `signature` are in no list. The fact's name is the user's choice (2027-01-01: "presence (Recommended)").
- [ ] **Step 2: The steps, test first.** On typescript: `method.private.static(m)` and `method.static.private(m)` give equal nodes that read back with `$path: 'declaration.member.method.static.private'`; `method.async.private.override.static(m)` reads back with `async` and `override`; a structure that states `$modifiers: ['override']` and a step `.async` give both. On rust: `function.public.restricted({ path: …, … })` writes `pub(in …)`. Untyped `method.private.public(m)` is refused by the names of both. Every path's own function is byte-identical.
- [ ] **Step 3: The types, test first.**

```ts
build.declaration.member.method.async.private.override.static({ name: 'm', parameters: [], statements: [] });
// @ts-expect-error async is chosen
build.declaration.member.method.async.override.async;
// @ts-expect-error one access level, also with a step between
build.declaration.member.method.private.static.async.public;
// @ts-expect-error a slot the path requires
build.declaration.member.method.async.static({ name: 'm' });
```

	Thirteen builders return another node where a modifier is stated (`WrappedBuild` with `ambient`, `override` or `terminated`). After such a step the result is the wrapper's node. How the types say it is not tried.
- [ ] **Step 4: Three-way verification,** the generated size per language, and the pull request. Rows: each kind's builder gains a step per modifier, `ModifierOf`, `ModifierSteps`.
- [ ] **Step 5: The guards' steps, test first.** `is.<kind>.<a>.<b>(x)` holds where the kind's guard and each modifier's holds, so an order needs no case of its own. A structure answers by its `$path` and its `$modifiers`. For a node, the generator writes the guard's test from `portable-read-table.json`, where the reader's `$modifiers` and a query's `m.is('async')` come from already, so the three have one source and the reader stays as it is. Expected: on a corpus file, `method.private.static` and `method.static.private` agree on every method, parsed, built or read, and agree with the read's `$path` and `$modifiers`.
- [ ] **Step 6: What a failed guard says.** The type a guard narrows to is narrower than the kind, so that the other branch keeps it: a structure's `$modifiers` carries a mark of the modifier, and a node's `$type` one of the path. A list with at least one item isn't enough: every modifier would narrow to the same type, and in `if (async(m)) { if (!override(m)) m }` the inner `m` would be `never`. This also repairs today's guards of a path that a look at the node decides: after `if (!is.declaration.member.method.private(node))`, TypeScript takes `node` for no method at all ([issue 1972](https://github.com/refactory-lang/sittir/issues/1972)).

```ts
if (!is.declaration.member.method.private(node)) {
	// @ts-expect-error a method that isn't private is still possible
	const other: ClassDeclaration.Parsed = node;
}
```

	The mark on `$type` was tried on typescript's types and compiles. A guard that the kind alone decides, `is.statement.return`, keeps ruling its kind out.
- [ ] **Step 7: Conditions.** After a portable path, `m.is('static')` takes a value kept in the path, by the test the claim has. Expected: `ofType(kinds.declaration.member.method).where((m) => m.is('static'))` finds what `is.declaration.member.method.static` holds for. Then three-way verification and the second pull request, with the guards' rows.

### Task 11: An expression that can't stand bare in its place

**Status:** waits for a spec of its own, which the user drafts with Codex from issue 1557 (the user, 2026-12-23: "I can draft the spec with codex if you can open an issue for everything related to this"). That text becomes section 11 of the [builders spec](../specs/2026-12-25-builders-design.md#11-parentheses), and its plan replaces this task. The bug is issue 1553. The work follows Task 6, which leaves one portable build, and the grammar patches of issue 1550, since the table repeats what our parser reads. Its executor is named then. The rule stands in that section, and the trials behind it in the issue.

**Files:**
- Create: the oracle beside `packages/codegen/src/compiler/model/join-seams/`, on that module's instances and parse oracle, and its record in `.smtree/` with the parser's stamp
- Modify: the direct builders' types (`packages/codegen/src/emitters/factories.ts`, `from.ts`, `types.ts`, `packages/types/src/`), the structure check that `verifyStructure: 'runtime'` turns on, the generated portable build (`emitters/pinned/portable-build.ts`)
- Test: the oracle's own, one per grammar on the built parser, and the portable and direct build tests

- [ ] **Step 1: The verdicts, test first.** Expected: `a + b` doesn't stand bare left of `*`, `a * b` does left of `+`; `a - b` does left of `-` and doesn't right of it; typescript's `{ }` doesn't as an arrow function's body; rust's struct literal doesn't in an `if`'s condition and does in a `let`; a pair whose trees differ by an automatic semicolon alone stands bare; a pair with no parenthesized form is recorded as one.
- [ ] **Step 2: The language's compiler as the second judge,** a `semmetree tool` command made from the scripts under `semmetree-evidence/parentheses/2026-12-23/`. Each pair where it differs from our parser is a grammar patch with its witness, or a row for the user.
- [ ] **Step 3: The open end, test first.** Expected: rust's `&|| x` is refused left of `*` though each neighbouring pair stands bare, and `f(|| x)` is not.
- [ ] **Step 4: The direct layer's types, type tests first.** Expected: a built `a + b` is a type error left of `*` and right of `-`, and compiles left of `-`; an operand read from source compiles everywhere; the built node's `operator()` has the type of the operator it was given. The trial is `compile-time-trial.ts` under `semmetree-evidence/parentheses/2026-12-23/`.
- [ ] **Step 5: The direct layer under `verifyStructure: 'runtime'`, test first.** Expected: the builder and its `$with` setter throw, naming the slot and the value, for an operand read from source too. In the default mode neither throws, and a build does no more work than before.
- [ ] **Step 6: The portable layer, test first.** Expected: `(a + b) * c` is written, and reads back with `expression.parenthesized` in the slot. The time per operand slot is measured in both storages and reported before the PR opens.
- [ ] **Step 7: The corpus.** Every node of every grammar rebuilt from its own parts is refused nowhere under `verifyStructure: 'runtime'`, and its portable build gains no parentheses.
- [ ] **Step 8: Open the PR** with the API and behaviour rows and the cost for the user.

### Task 12: A slot reads a path as the arms its place holds

**Status:** done, on `master` since 2026-12-25 (`8ff5b3189`). Executor: smtree-tooling, between Task 6's engine and its reads without tables. It is the read side of the narrowing the generated builds already have.

**Before.** `engine.build.file(engine.parse(source))` worked at run time in python, rust and typescript, and type-checked only for rust. The spec shows it as the round trip, and by decision 1 a projection is the build's input as it stands, so `build.file`'s input isn't loosened (brainstorm, 2026-12-24). A path has one read type wherever it occurs, the union of all its arms, and the build's item types take only the arms a place can hold. It concerns paths that more than one kind reads as: 29 in typescript and 16 in python. Examples:
- python's bare tuple holds slices only inside a subscript;
- python's `case` patterns and its assignment targets share four paths;
- typescript's `element.pair` in an object pattern takes no computed key;
- typescript's `expression.instantiation` in a type query takes 3 kinds of function, where the other takes 64.

A slot's type listing paths its own route never reads was a second cause, fixed with Task 6's second PR.

**End state.** A slot's read type gives each path as the arms the slot's seats hold: `V.Read<PythonMap, 'identifier.qualified', 'dotted_name'>`. The arms come from the walk that already derives each slot's exact set (`exactSetsOf` in `overlays/portable/exact.ts`), which now keeps the kinds each path was reached through. The build's own narrowing (`heldOf`) runs in the emitter that takes the map's exact sets as input, so the map can't use it. Instead the build's item types name the arms the map states, so a read and an input of one place have one source.

The same check, a read printed as a literal and judged by the compiler, found three more places where the types refused what runs, and they are fixed here: a list hole is `null` in the read and the input, python's imaginary integer reads as a number, and a feature can no longer require a member of a kind another feature adds.

**Files:**
- Modify: `packages/codegen/src/emitters/overlays/portable/{exact,grammar-map}.ts`, and the emitter whose derivation they share
- Test: `packages/{python,rust,typescript,java,go}/tests/*.portable.test-d.ts`, `packages/tools/tests/portable/reads-fit-types.test.ts`

- [x] **Step 1: The failing tests.** `engine.build.file(engine.parse(source))` type-checks in python and typescript; and one type test per example above, at the narrow place and at the wide one.
- [x] **Step 2: Implement** on the shared derivation, and regenerate.
- [x] **Step 3: Prove the reads still fit their types:** over each corpus and the real files Task 6 used, every path and arm read at a slot is one the slot's type lists.
- [x] **Step 4: Three-way verification,** the type-check times against the baseline, and the PR with its API rows: each narrowed read type, before and after.

### Task 13: Each function and each type is written once

**Status:** not started. Executor: smtree-tooling, one PR, after the one that carries comments through the portable read and build (`feat/portable-comments`), since both change the build emitter and every generated module. Design reviewed by smtree-brainstorm, 2026-12-31. It answers [issue 1812](https://github.com/refactory-lang/sittir/issues/1812), which stays open until Step 8.

**Why.** Every path and form gets its own function for each slot, and each writes out all the slot can hold. The access levels only multiply that. The spec's [section 9](../specs/2026-12-25-portable-api-design.md#9-the-generated-code) says what replaces it, and the [trial](../probes/2026-12-31-portable-shared-functions/README.md) has the sizes, the checks and the scripts.

**End state**

| module | today | then |
| --- | --- | --- |
| `build.ts`, slot functions | one per path, form and slot | one per answer; the slot's name is an argument |
| `build.ts`, what a path lacks (`…$lacked`) | one per path | one per content |
| `build.ts`, shared slot types | aliases `_I0`, `_I1`, … | members of an interface that isn't exported |
| `project.ts` | `seat240`, `seat241`, … numbered by place | one per answer; the file is renamed `read.ts` |
| `map.ts` | each path writes out its unions and object types | each repeated one once, as a member of an interface that isn't exported |

**Files:**
- Modify: `packages/codegen/src/emitters/pinned/portable-build.ts`, `packages/codegen/src/emitters/pinned/portable-project.ts`, and the emitter that writes `map.ts` (`packages/codegen/src/emitters/overlays/portable/grammar-map.ts`)
- Read first: `packages/codegen/src/emitters/slot-functions.ts` and `packages/codegen/src/emitters/interned-unions.ts`, with their glossary entries
- Test: `packages/tools/src/__tests__/portable-generated-build.test.ts`, and the packages' `*.portable.test-d.ts`

- [ ] **Step 1: The failing guard.** For every grammar with a portable API: no two functions of a portable module have the same code once their arguments and their own names are taken out, no larger union or object type stands twice in `map.ts`, and no shared type is an alias. Comparing the printed text is right here, and only here.
- [ ] **Step 2: Share the slot functions.** The key is what the generator worked out for the slot, its answer, and not the printed text. Use `SlotFunctions`' way of sharing, or that class, and no second one beside it. The slot's portable name becomes the argument `where`, the only one: a reserved word is refused under it too, no longer under the direct API's kind (the user, 2026-12-31). Slots whose answers agree but whose types are spelled by owner (`TypeScriptMap['wrappers'][<path>][…]`) share too: the parameter is the union of the types that differ.
- [ ] **Step 3: Lists.** `items.map(fn)` can't stay as it is, since `map` would pass the index as the second argument.
- [ ] **Step 4: The reader, the functions of what a path lacks, and the types,** each by the same rule. Rename `project.ts` to `read.ts` with its emitter and its imports.
- [ ] **Step 5: What a caller sees.** Hovers name what a slot holds. A compile error names the types: today a wrong value in a build is reported against `'_I1 | undefined'`. A project that imports the built package compiles with `skipLibCheck: false`.
- [ ] **Step 6: The same behaviour,** in every language with a portable API and in both storages: [`same.mjs`](../probes/2026-12-31-portable-shared-functions/same.mjs) on the packages built before and after. Reads, builds, refusals and their texts are equal, except the name in front of a reserved word's refusal, which is the portable one now.
- [ ] **Step 7: Speed on ARM64,** a paired run with c# in it: the start of a portable engine, the first build and warm builds. One shared `switch` sees more kinds of values than 134 separate ones did, so a slower warm build gets its cause before the PR is ready. The type-check time is reported.
- [ ] **Step 8: Measure what the access levels still cost.** After this, the functions of a path and form are the largest part of c#'s module. Those that differ only in the level take 1.05 MB of source there and would take 0.26 if the level were an argument; in typescript 0.19 and 0.05. By estimate that is about 7 ms of c#'s start and 1 ms of typescript's. With the measured numbers smtree-design proposes it, or asks the user to close the issue.
- [ ] **Step 9: Three-way verification,** and the PR. No API changes. Two rows go into its text: the compile errors of Step 5, and the name in a reserved word's refusal.

### Task 14: Python's `x = a` is an assignment

**Status:** not started. Executor: smtree-vocab, in the grammar bundle. It waits for the default form by name, `DefaultForm` in the vocabulary, which smtree-engine-api builds ([bindings spec, section 3.2](../specs/2026-09-13-bindings-and-vocabulary-design.md#32-path-and-kind-set)). Reviewer: smtree-brainstorm. It answers [issue 1928](https://github.com/refactory-lang/sittir/issues/1928).

**Why.** TypeScript's `x = a;` becomes `x := a` in Python, which Python refuses as a statement, and Python's `x = a` becomes `let x = a;` in Rust, a new variable each time. The rule is in the [bindings spec](../specs/2026-09-13-bindings-and-vocabulary-design.md#41-features), "Python's `x = a` is an assignment", and in the [portable spec](../specs/2026-12-25-portable-api-design.md#7-how-a-build-finds-its-form), rule 7. The [trial](../probes/2026-12-31-python-assignments/README.md) has the claims and the grammar that worked.

**Files:**
- Modify: `packages/python/bindings.scm`, `packages/python/grammar.smtree.ts`, `packages/types/src/vocabulary/expression.ts`. The generator stays as it is.
- Test: `packages/python/tests/assignment.test.ts` (new), the cross-language tests of the portable build

- [ ] **Step 1: The failing tests in python.** Each source is parsed in its language and its structure built in python:

```ts
expect(inPython(ts, 'x = a;')).toBe('x = a');
expect(inPython(ts, 'o.x = a;')).toBe('o.x = a');
expect(inPython(ts, 'o[i] = a;')).toBe('o[i] = a');
expect(inPython(ts, 'x = y = a;')).toBe('x = y = a');
expect(inPython(ts, 'f(x = a);')).toBe('f(x := a)');
expect(inPython(rust, 'let x = a;')).toBe('x = a');
expect(read('x = a')).toEqual({ $path: 'expression.assignment', left: 'x', right: 'a' });
expect(read('x: int = a').$path).toBe('declaration.variable');
expect(read('MAX = 1').$path).toBe('declaration.constant');
expect(read('f(x)').$path).toBe('expression.call');
expect(read('with open(f) as g:\n    pass').resources[0].target).toBe('g');
expect(() => python.parse('x := a\n')).toThrow();
expect(String(python.build.expression.assignment({ left: 'x', right: 'a' }))).toBe('x = a');
expect(() => python.build.expression.assignment({ left: 'MAX', right: 1 })).toThrow();
```

	And from python: `x = a`, `self.x = a`, `a[i] = b` and `x = y = a` give the same assignment in typescript, rust, java and c#.
- [ ] **Step 2: The grammar.**
  - `_expression_without_named` becomes a rule of its own: `expression` without `named_expression` and without `as_pattern`.
  - An expression statement, `_right_hand_side`, and the items of a bare tuple at both places take it.
  - `with_item` takes it **or an `as_pattern`**. Its copy of today keeps the `as`. With the new rule alone `with open(f) as g` doesn't read.
  - A bare tuple as a statement needs its comma, so that `f(x)` stays an expression. `tupleElements` writes that already for `tuple`. Its builder stays `expressionStatement.tuple`: in the trial the build table named it `expressionStatementTuple`.
  - The witness `x = a as b` of `expression` moves to the rule that refuses it now.
  - The other places that take a bare `:=` and shouldn't go into the same pull request where the rule fits. CPython 3.15 takes one only as an item between brackets (a call's or a class's positional arguments, a list, a set, a tuple in parentheses, a subscript, the first part of a comprehension, `(x := a)` itself), after `if`, `elif`, `while`, `match` and a `case`'s `if`, and in a decorator. It refuses it after `return`, `assert`, `del`, `yield`, `raise` and `for … in`, as a keyword argument's or a parameter's value, in the body of a `lambda`, as a dict's key or value, in a slice and as an operand.
- [ ] **Step 3: The claims,** in this order. The last two test nothing, so the first of them is read and both build:

```scheme
((assignment_untyped left: (identifier) @name right: (_) @value) @declaration.constant (#match? @name "^[A-Z][A-Z_0-9]*$"))
(assignment_untyped left: (_) @left right: (_) @right) @expression.assignment.Statement
(assignment_untyped left: (_) @name right: (_) @value) @declaration.variable
```

	`named_expression` gets the name `.Named` on the same path, and the vocabulary gets `export namespace Assignment { export type DefaultForm = 'Statement' }` beside `Expression.Assignment`. That says what `build.expression.assignment(…)` writes by itself: `x = a`, and not the `x := a` of `named_expression`. The other languages have one kind on the path and need no name. `assignment` gets no `{ default: true }` in the grammar. That would only make the direct API's `assignment(…)` a function beside `assignment.untyped(…)`, and it adds tests to every build of a `declaration.variable`.
- [ ] **Step 4:** Python's corpus and the validation counts. If an upstream example has a `:=` that CPython refuses, it is listed as a local exception. The trial didn't run the corpus.
- [ ] **Step 5:** The API rows of the pull request: `assignment.untyped({ name, value })` becomes `({ left, right })`; python's `x = a`, `self.x = a`, `a[i] = b` and `x = y = a` change their path; `ofType` on `declaration.variable` finds only the typed ones; `MAX = 1;` from another language is refused in python; a node that `build.expression.assignment(…)` built by itself is a statement's, so a call refuses it as an argument, while the structure gives `f(x := a)`.

### Task 15: A word is a structure and carries its comment

**Status:** built and in review as [pull request 1933](https://github.com/refactory-lang/sittir/pull/1933); the paired run of step 5 is not done. One difference from step 1's table: a kind with a read modifier is no word, because `{ $path }` can't state the modifier, so rust's `u8` stays text and the rust row uses `i8`. Executor: smtree-tooling. It answers [issue 1895](https://github.com/refactory-lang/sittir/issues/1895) for every language and comes after the pull request that carries comments through the portable read and build. Reviewer: smtree-design. Spec: [section 3, Texts](../specs/2026-12-25-portable-api-design.md#3-what-a-structure-holds).

**Today** a comment beside a word leaves it: `f(node, /*isFlags*/ false, /*other*/ undefined)` is built from its read as `/*isFlags*/ /*other*/ f(node, false, undefined)`. In typescript's own compiler 4,424 of 5,425 comments in front of an argument or another name stand before `null`, `true`, `false`, `undefined` or `this`.

**Files:**
- Modify: `packages/codegen/src/emitters/pinned/portable-project.ts` (what a seat makes of a word), `packages/codegen/src/emitters/pinned/portable-build.ts` (each slot that takes a word takes its structure), `packages/codegen/src/emitters/overlays/portable/exact.ts` and `grammar-map.ts` (the read and input types), `packages/common/src/portable/project-values.ts` (`takeUnitComments`) and `structures.ts` (`attachGiven`)
- Test: `packages/tools/tests/portable/comments.test.ts` and `packages/tools/tests/portable/words.test.ts`

- [x] **Step 1: Failing tests.** Each source reads as given and is built as it stands:

| language | source | the word reads |
|---|---|---|
| typescript | `f(a, /* c */ null);` `f(a, /* c */ true, this);` | `{ $path: 'literal.null', $trivia: { leading: [c] } }` |
| typescript | `f(/* c */ this);` `let x: /* c */ string;` | `identifier.receiver`, `type.primitive.string`, each with `$trivia` |
| typescript | `f(this);` `let x: string;` `x = new.target;` | the same paths without `$trivia`; `{ $path: 'expression.meta', $value: 'new.target' }` |
| typescript | `class A { m(): this { return this; } }` | `returnType: { $path: 'type.receiver' }` and `expression: { $path: 'identifier.receiver' }` |
| rust | `g(/* c */ true);` `fn f(a: /* c */ u8) {}` `fn f() -> /* c */ () {}` | `literal.boolean.true`, `type.primitive.integral.int8.unsigned`, `type.expression.unit` |
| java, c#, go | `Object b = /* c */ null;` `F(a, /* c */ null)` `[]any{a, /* c */ true}` | |
| java | `private /* c */ static int b;` | the field has the comment in `inner`, as today |
| python | `if x:⏎    break  # c⏎else:⏎    g()` `def f():⏎    # d⏎    pass` | `statement.break` with `trailing`, `statement.empty` with `leading` |

	And between languages: a parameter `let x: string` read from typescript is built in rust with `str`, where today it is a type named `string`.
- [x] **Step 2: The read.** A seat returns the structure of a word that has a path. A comment beside the word goes to that structure and no longer to its holder. The stand-ins that turn a `pass` without a comment back into text (`lined`, `standIns`, `bareWords` on `feat/bare-statement-comments`) go: the word is a structure either way.
- [x] **Step 3: The build.** Every slot that takes the word takes its structure, with or without `$trivia`, and the text as today. A word is stored as a kind id, which has nothing to hang a comment on. So with a comment the arm returns a leaf for the word that holds its sides until it is placed, as a name's leaf does (`commentOncePlaced`). Where it lands, the slot stores the plain kind id, and the sides go on as the holder's unit sides at that place, as for a parsed word. A plain leaf of a word's kind does not work: neither storage has a writer or a view for it. Tried in both storages with typescript, rust, java and python words. Without a comment the arm returns the kind id as today, so nothing is added there.
- [x] **Step 4: The types.** In the read types a slot's words need no text arm any more. If one arm per word costs too many types, a slot has one for all its words: `{ readonly $path: 'type.primitive.string' | 'type.primitive.void' | …; readonly $trivia?: … }`. The count is a finding for the report, not a reason to loosen a type.
- [ ] **Step 5: Measure** a paired run on ARM64, reading and building files without comments: a file such as `with-draft.ts` gets 15 % more objects (1,109 words beside 7,411 structures), python's `argparse.py` 2 %.
- [x] **Step 6: API rows.** What reads change from text to a structure, per language: `identifier.receiver`, `identifier.super`, `pattern.wildcard`, `statement.empty`, `statement.break`, `statement.continue`, the unit `()`, every `type.primitive` path, and the single ones such as c#'s `type.inferred`. Code that compares a read with `'this'` or `'string'` changes.

## Follow-ups

- **Aliasing a lift that an `options:` key addresses fails enrich.** When the grammar bindings alias an enrich lift and the grammar's `options:` block addresses that lift by name, evaluating the layer throws `resolveLiftNames: '<lift>' carries a variant name but is not a rule enrich minted`. No grammar hits this today, because the bindings keep the two kinds apart. The case: python's `integer_legacy_octal_long` has `{ 'marker:': preference('L') }`. Derive python's bindings with `sameShapeAs` not counting options, and the bindings alias it into `octal_big_integer_number_literal` (`integer_legacy_octal: { "-2": alias(…), "-1": alias(…) }`). `bindings-inventory --write` then fails evaluating the layer it wrote. The fix belongs in the enrich/wire layer: an alias at a lift should carry the lift's options with it, or refuse with the options key named.
- **Python's map misfits `declaration.type.class.members`, and the type error stays** (the maintainer, 2026-11-21: "Leave the type error - it's transient"). Python's class body is a block, so `members` reads every item in it. Bare expressions (`print(1)`, `x`, `x += 1`, a string that isn't the docstring) read as expressions, identifiers, literals and `pattern.rest`, and today's interim `(Declaration.Any | Statement.Any)[]` admits none of them (TS2344 `Misfit<"declaration.type.class", "members">`). Neither widening the vocabulary type nor building a widening override is taken. The error clears when `members` is narrowed and python's override admits its statements, which the spec's "Rename now, narrow later" leaves for later. Until then the workspace type-check carries this one error; any other new error is a regression.
