# Vocabulary Names and Nesting Follow the Compiler AST

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** every vocabulary path, member and flag, and every field sittir's grammar layers author, takes the name and nesting of its language's compiler AST. That is tsc for typescript, Python's `ast` for python, and syn and rustc for rust. A clause kind exists only where that AST has one. Upstream tree-sitter field names stay.

**Authority:**
- the bindings spec's Decided entry on semantic names (`docs/superpowers/specs/2026-09-13-bindings-and-vocabulary-design.md`, amended 2026-12-03), which says that one PR after builders Task 9 carries these renames and reshapes;
- the user's rulings, relayed by sittir-brainstorm:
  - 2026-12-03: the L rows are in ("Definitely rename sittir's own fields - low-level doesn't mean invariant");
  - N4's flag is `suppressNewline`, and E1's comma is a preference;
  - C3 and C6 take the recommended shapes;
  - V1 and V2 are grammar patches, and V3 stays;
  - where-bounds: the clause dissolves and every predicate stays a predicate, option (b) (§ W);
  - C10: "Keep binary in low-level; list to left recursive chain is a new PR unless it is a deviation for the language's own ast". Where tree-sitter's binary shape deviates from the compiler's AST, that is a variance: this PR reauthors the rule flat, with its cause and witnesses, which passes the rule-cause gate;
  - 2026-10-25: no whole-rule rewrite authors a vocabulary shape without a cause. Every other grammar edit here is member-level;
  - 2026-12-03, sub-grammars (the bindings spec §3.5): `type`, `pattern` and `macro` are sub-grammars, with no alias across a boundary and the levels meeting only at `AnyWith…` embedding slots; a `macro` namespace after rustc's macro parser, which rides this PR; `pattern.member` and `pattern.subscript` go, and assignment targets take `V.Pattern.AnyWithExpression<G>` (§ S);
  - 2026-12-03, sub-grammar names mirror the host's, `<root>.<host namespace>.<host path>`, and the user's answers on the census (the bindings spec §3.5 and §2.1; § H).

**Base:** master after builders plan Task 9 and the rule-library branch merge. The branch brings Go and Java, and the rows § On the rule-library branch lists. The implementer is named then.

**Status:** Drafted 2026-12-03 by sittir-design; every open item was ruled the same day. The sub-grammar answers (2026-12-03) add § S and Task 2, and move N11 to M1. The mirror ruling and its census answers (2026-12-03) add § H, and the C# pass settles H17 and C3's member. engine-api's census adds N29. On 2026-12-04 the user's in-place rule ("the only time we have to consider a separate PR is when the tooling has to be changed") moved eleven rows onto the rule-library branch, which lands before this PR with Go and Java (§ On the rule-library branch). X7 followed the same day: Go's `type.expression.*` paths can't generate while python's alias holds the name. The branch also adds the mirrored paths Go and Java need under their ruled names (the Go/Java plan's § Names): `pattern.declaration.variable` and `.constant` (H16), `type.expression.unary.underlying` (H1's namespace), `type.declaration.interface`, `type.expression.collection.map`, `type.channel` and `type.element.attributed`. Every rename here reaches Go's and Java's claims too, `type.reference` for Go's `*T` included (H5). Nothing is open before handoff. The plan goes to an implementer after builders plan Task 9 and the rule-library branch merge. W4 and W9's equal forms were checked on rustc 1.100. engine-api's regen of the branch rows stopped on ratchet rises (2026-12-05), and design ruled the grammar and bindings items: C4 gains `for_binding`, one `left` field over both head forms, and `using`'s binding flags, and C7's parenthesized decorator is reauthored. The user approved the only-item build (the Go/Java plan's Status), which C1's rust `else` and C18's `labels` build through. The user reopened C7: "Decorators are expressions? Attributes/annotations all should be one shared concept." Its row waits for the shared shape. C18's two findings wait for engine-api's checks.

**History of the design (2026-12-03):**
- **The where-fold premise was wrong.** The user first ruled that a where bound folds into its type parameter, with its place an option on the bound. The table that ruling rested on hadn't checked that the read could join a predicate to the parameter it names. Bindings have no join, and the spec's "No claim is placed" rule forbids it. rustc_ast and syn keep the two apart anyway. The user then ruled (b).
- **"A grammar patch" was wrong for the four left-recursive rules.** The census first proposed n-ary lists for typescript's `union_type` and `intersection_type` and rust's `or_pattern` and `_let_chain` "by a grammar patch". That would be a whole-rule rewrite without a cause. The user's C10 rule replaced it: a rule is reauthored flat only where the compiler's AST is a list.
- **C6's `'add' | 'remove'` member had the same unchecked premise.** No capture gives a member a value other than its token's text: `#set! value` is boolean, and only on a claim. The user then reopened the typescript type-level vocabulary as a whole and picked tsc's nodes under `type`, with C6's modifiers as refinement axes.

## Open before handoff

None. The C# pass (2026-12-03) settled the two held rows: H17 is `pattern.expression.call.construct`, and C3's member is `resources`.

Before § H: The user confirmed every name § S adds on 2026-12-03: M5, M6, X5, X6, O1, Y5 and Y7. The Y rows' API changes (Y1, Y3–Y9) go in the PR body's API changes list, and the user approves them at the merge.

The typescript type-level pick (2026-12-03) is option A, tsc's nodes under `type`, written into N16, N18, N19, N27, N28 and C6. Where a language's own AST mixes types and expressions, its slots take gated `AnyWith…` unions, as the python class body does (the bindings spec, §4.5); the Go/Java plan carries those.

## On the rule-library branch (the user, 2026-12-04)

These rows land on the rule-library branch, before this PR, because Go's and Java's reads need them. Each holds a member or shape a Go or Java row reads, or removes a member the contract would otherwise require and Go or Java leave unread. The user's rule puts a vocabulary, bindings or grammar fix in place unless the tooling changes. engine-api executes them there as this plan states them (the Go/Java plan's Task 6 Step 1b), with this plan's census, parse check and tests for their sources, so this PR's base has them.

| row | reads it changes | the Go and Java rows that need it |
|---|---|---|
| C1, with python's loop and `try` `else` | typescript, python, rust | G22, J38: Go and Java have no else node to claim as `clause.else` |
| C2 | typescript, python | J7, J8: `finalizer: [statement]`; python's `try` takes C1's `alternative` beside it |
| C3 | python | J8: `statement.resource` requires `withClause` today |
| C4 | typescript | G26, J42: `target` and `iterable`, with N23 |
| C10 | typescript, python, rust | G8, O2, J6, J26: `type.union` requires `right` today |
| C18 | typescript | G19, G20, J5, O17: `clause.case.switch` requires `value` today |
| N5 | python | J37: `statement.assert` requires `expressions` today |
| N23 | python, rust | G26, J42 |
| V1 | typescript | G15: `type.object` requires `opening` and `closing` today |
| Y7 | rust | J1: `arguments` |
| C7 | typescript | Y7, J1: `vocabulary-features --check` refuses `arguments` on `attribute` while typescript's `attribute.call`, a sub-kind, declares its own `arguments` without extending the owner. C7's end state removes the three `attribute.*` decorator kinds (engine-api, 2026-12-04). Reopened (the user, 2026-12-05): attributes, annotations and decorators are one shared concept, whose shape is open |
| H17 | python, rust | J36: `arguments`. It moves whole, its path included: moving only its members would respell rust's `pattern.struct.tuple` twice. `pattern.struct.field` keeps its path until H15 |
| X7 | python (slot types only; no read changes kind) | E8, O10: `type.expression.unary.underlying` and `type.expression.collection.map` make `type.expression` a namespace, and `vocabulary-features --write` refuses it while python-type-forms declares `type.expression` an alias (engine-api, Task 3) |

## Global Constraints

- **Generated outputs are never hand-edited:** `packages/*/src/*`, `packages/*/.sittir/*`, `rust/crates/sittir-*/src/*`, `packages/types/src/vocabulary/augment.ts` and `features/index.ts`. Regenerate with `pnpm exec tsx packages/cli/src/cli.ts tool vocabulary-features --write && pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --write && pnpm run regen:all`.
- **Where an edit goes:**
  - a member rename is a capture in `packages/<g>/bindings.scm` on the field, `(<node> <field>: (_) @<member>)`;
  - a path rename is the claim's capture;
  - the vocabulary interface (authored, in the owning feature folder under `packages/types/src/vocabulary/features/`) takes the same name;
  - a field sittir's grammar layer authored is renamed in `packages/<g>/grammar.sittir.ts`, member-level.
- **History and commits.** No stash, amend, rebase, revert or force-push. Never `--no-verify`. Commit by pathspec. Check in one call, then commit in a separate call.
- **Glossary, not comments.** No explanatory comments in `packages/{codegen,common,tools,types}/src`. Glossary edits go through `mcp__infigraph__doc_entry`.
- **Naming.** No spec, plan, PR or task numbers in code, comments or docs, and no new jargon. Every new name is one of this plan's rows.
- **Tooling.** Use `tsrs` for type-checks. grep inside a Bash command is blocked: use Infigraph `search` (`regex=true`), or python.
- **API.** Every row is an API change. The PR body lists them all, source → before → after, and the maintainer runs them.
- **A failed gate stops the work.** Keep the failing state, with no revert, and report to sittir-design and sittir-brainstorm.
- **The PR.** No merge and no arming without the user's word. The body starts `Owner: <the implementer>`.

## Stop rules

Stop, keep the tree as it is, and send sittir-design (copy sittir-brainstorm) the file, the step and the output, when any of these happens:
1. Task 1's census differs from a row's Today, or a field a row's Edit names is missing from `packages/<g>/.sittir/src/node-types.json`.
2. A grammar edit changes the parse of an upstream or local corpus entry beyond the row's own fields (Task 3's check).
3. A capture in an Edit doesn't take: the member keeps its old name, or the deeper pattern doesn't win over a general one.
4. A generated hunk outside § Expected generated diff.
5. A validation pass count falls, or a ceiling would rise.
6. A row needs machinery the bindings don't have: a join, a chain flatten, a value map, or a flag pushed from a holder to a child.
7. A step's output differs from its Expected line.
8. A reauthored or edited rule doesn't generate: a tree-sitter conflict, or a rule-cause diagnostic.
9. The sub-grammar check reports an alias or a slot that no row resolves, or still reports one after its row.

## The rows

The rows § On the rule-library branch lists are done at this PR's base; Task 1 confirms them. "Today" was read from the vocabulary, `bindings.scm`, `grammar.sittir.ts` and `node-types.json` at master `c982b152a`. "After" and "Edit" are expected and were not probed. Task 1 rereads every Today at the base.

### N: renames

| # | grammar, path | source | today → after | edit |
|---|---|---|---|---|
| N1 | rust `type.qualified` | `<T as Iterator>::Item` | `alias` → `trait` | C11 |
| N2 | python `expression.interpolation` | `f"{x!r:>10}"` | `typeConversion`, `formatSpecifier` → `conversion`, `formatSpec` (ast `FormattedValue{conversion, format_spec}`) | `(interpolation type_conversion: (_) @conversion)`, `(interpolation format_specifier: (_) @formatSpec)`, and the same on `format_expression` if it has the fields |
| N3 | python `statement.exec` | `exec code in g, l` | `inClause` → `globals?`, `locals?` (py2 ast `Exec{body, globals, locals}`; ruled (a)) | grammar: `exec_statement` member 2 becomes `optional(seq('in', field('globals', $.expression), optional(seq(',', field('locals', $.expression)))))`, in place of `field('in_clause')`. The py2 grammar allows at most two, so this is also a variance patch |
| N4 | python `statement.print` | `print a, b,` | `arguments`, `trailingComma` → `values`, `suppressNewline` | bindings lines 100–101 and 104–105: `@arguments` → `@values`, `"," @trailingComma .` → `"," @suppressNewline .` |
| N5 | python `statement.assert` | `assert x > 0, "m"` | `expressions` → `condition`, `message?` (ast `Assert{test, msg}`) | grammar: `assert_statement`'s list member becomes `seq(field('condition', $.expression), optional(seq(',', field('message', $.expression))))`. A variance patch: Python allows two |
| N6 | python `statement.delete` | `del a, b[1]` | `expressions` → `targets` (ast `Delete{targets}`) | the capture that names `expressions` today (Task 1 finds it) names `targets` |
| N7 | python `statement.import.from` | `from a.b import c` | `moduleName` → `source` | `(import_from_statement module_name: (_) @source)` |
| N8 | python `pattern.complex` | `case -1+2j:` | `sign` → `negative` | grammar: the layer's `sign` field (`complex_pattern` edits) becomes `negative`, and the `'sign:/after'` preference key follows |
| N9 | python `declaration.member.method.special` | `def __init__(self)` | `stem` goes | bindings line 32: `#match? @name "^__.*__$"`, without the named group |
| N10 | rust `type.function` | `for<'a> fn(&'a u8)` | `forLifetimes` → `typeParameters` | `(function_type_fn_form for_lifetimes: (_) @typeParameters)`, and the trait form's if it has the field |
| N11 | rust `clause.macro.rule` | `($x:expr) => { $x }` | moved to M1 | — |
| N14 | rust `clause.import.list` | `use a::{b, c}` | `useClauses` → `items` (syn `UseGroup{items}`) | `(use_list use_clauses: (_) @items)`, and `scoped_use_list`'s |
| N15 | rust `declaration.type.union` | `union U { a: u8 }` | `body` → `fields` | `(union_item body: (field_declaration_list elements: (_) @fields))`, as `struct_item_brace` (line 86) |
| N16 | ts `type.conditional` | `T extends string ? 1 : 2` | `left`, `right` → `checkType`, `extendsType` | `(conditional_type left: (_) @checkType right: (_) @extendsType)` |
| N17 | ts, every `declare` flag | `class C { declare x: number }` | flag `declare` → `ambient` (tsc `ModifierFlags.Ambient`) | each `"declare" @declare` capture becomes `@ambient` |
| N18 | ts `type.lookup` | `T["a"]` | `type.lookup{type, indexType}` → `type.indexed_access{objectType, indexType}` (tsc `IndexedAccessType`) | claim at line 452. Grammar: the `lookup_type` edit's `field('type')` becomes `field('object_type')` |
| N19 | ts `type.index_query` | `keyof T` | → `type.operator.keyof{type}` (tsc `TypeOperator(KeyOfKeyword)`; the operator is the axis value) | claim at line 471 |
| N27 | ts `type.readonly` | `readonly string[]` | → `type.operator.readonly{type}` (tsc `TypeOperator(ReadonlyKeyword)`) | claim at line 466 |
| N28 | ts `type.primitive.symbol.unique` | `unique symbol` | → `type.operator.unique` (tsc `TypeOperator(UniqueKeyword, symbol)`). The grammar reads `unique symbol` as one aliased leaf, and `symbol` is the only operand TS allows, so the path has no member | claim at line 436 |
| N20 | ts `clause.export` | `export { a as b }` | `exportSpecifiers` → `specifiers` | `(export_clause export_specifiers: (_) @specifiers)` |
| N21 | ts `clause.export.namespace` | `export * as ns from 'm'` | `moduleExportName` → `name` | `(namespace_export (_) @name)` |
| N22 | ts `pattern.assignment`, `pattern.object.assignment` | `[a = 1]`, `{a = 1}` | `left`, `right` → `name`, `default` | `(assignment_pattern left: (_) @name right: (_) @default)`, and the same for `object_assignment_pattern` |
| N23 | the for-each loops: python `statement.loop.for_each`, `clause.comprehension.for`; rust `statement.loop.for_each` | `for x in xs` | `left`, `right` → `target`, `iterable` (ast `For{target, iter}`, syn `ExprForLoop{pat, expr}`) | python `(for_statement left: (_) @target right: (_) @iterable)` and `for_in_clause`'s; rust line 240's captures. Typescript's comes with C4 |
| N24 | ts `clause.import.attribute` | `… assert { type: 'json' }` | `attributeKind` goes. The `assert` form is refinement `clause.import.attribute.legacy` | grammar: the layer's `field('attribute_kind')` goes. Bindings: `(import_attribute "assert") @clause.import.attribute.legacy` |
| N25 | ts `statement.import` | `import j from 'a' with {…}` | `importAttribute` → `attributes` | `(import_statement import_attribute: (_) @attributes)` |
| N26 | python `declaration.member.constructor` | `def __init__(self):` with a docstring | `name` goes; `doc` joins the contract. The path says `__init__`, and tsc's `ConstructorDeclaration` has no name. A docstring is `doc`, as on `declaration.member.method` and `declaration.function` | bindings line 30: `@name` becomes `@_name` and `#eq? @_name "__init__"` follows, as the `@_n` capture at line 292 does. The constructor's interface (`features/methods/classes/declaration.ts`) gains `doc?`, and python's docstring capture (lines 16 and 22) is added for `constructor_declaration` and the `__init__` method |
| N29 | ts `declaration.member.property` | `accessor x = 1` | the layer's `accessor` field is unread, and the census reports it → the field goes, since the claim states the fact (r5): `accessor x` reads `declaration.member.property`, a plain `x` reads `declaration.member.field`, and the portable path builds only the accessor arm (`map.ts`: `TSKindId.PublicFieldDefinitionAccessor`). The spec's feature table gives `accessors` typescript's auto-accessor; tsc keeps it as its own type (`AutoAccessorPropertyDeclaration`), and TC39 gives a decorator on it the kind `"accessor"` | grammar line 770: `field('accessor', 'accessor')` becomes `'accessor'`, and the `accessor` variant still names the arm. **Expected:** the generated diff is typescript's accessor arm only |

### U: one meaning, one name

| # | path | today → after | edit |
|---|---|---|---|
| U1 | `type.array` | ts `type` → `element` (rust's word; syn `elem`, tsc `elementType`) | `(array_type (_) @element)` |
| U2 | `type.generic` | rust `type` → `name` | `(generic_type type: (_) @name)`; the turbofish form's too |
| U3 | `type.tuple` | rust `types`, ts `tupleTypeMembers` → `elements` | each grammar's capture |
| U4 | an import's local name | `alias` → `rename` on ts `clause.import.specifier`, `clause.export.specifier` and rust `statement.import.package` | each `alias:` field captured `@rename` |
| U5 | ts class field `?`/`!` | `optionality` goes; the flags `optional`, `definite` (lines 102–103) stay | grammar: the layer's `'4/0': field('optionality')` goes. The `'optionality:/before'` preference (line 167) is keyed by the tokens instead |

### C: nesting the compiler doesn't have

| # | grammar, source | today → after | edit |
|---|---|---|---|
| C1 | all three; py `if a: … elif b: … else: …`; py `for … else:`, `while … else:`, `try … else:` | `clause.else`, `clause.elif` and the else-if path go. `statement.if{condition, statements, alternative?: [statement]}`, where an else-if is `[statement.if]` (ast `If{orelse}`). Rust's else block keeps its value: `alternative` holds rust's block claim or the `if` (syn `else_branch: Box<Expr>`). Python's `for`, `while` and `try` `else` take the same shape, `alternative?: [statement]`: ast's `For`, `While` and `Try` hold `orelse` as a statement list (the user, 2026-12-04). Not checked: the path rust's `block` claims | ts: `(if_statement alternative: (else_clause body: (statement_block statements: (_) @alternative)))` and `(… body: (_) @alternative)`, which routes an `else if` as well (a separate `if_statement` line put two routes on one slot). An `if` with no else read `alternative: []` and built `else {}`. The user ruled a read fix on 2026-12-05, a narrow tooling exception in its own commit after the renames commit (brainstorm's order, 2026-12-05): a list member whose holder node is absent reads as absent, so `if (a) {} else {}` still reads `[]` and keeps its else. Rust: lines 263–266 move onto `if_expression`. Python: grammar member edits that right-nest `elif_clause` (see below); then `(elif_clause) @statement.if`, and else bodies are captured into `alternative`. Python's loop and `try`: `for_statement`'s, `while_statement`'s and line 68's `alternative` capture the else body's statements the same way, and lines 113–116 go. Rust's two routes each hold one node, and python's `elif` route holds one beside its list routes. So `alternative` builds through the only-item build: a one-item list goes through the route its item's kind takes, and any other length is refused where no route holds the list. The user approved it on 2026-12-05 as a narrow tooling exception, in its own commit, red-first, after the renames commit. It clears rust's `statement.if` unfit row and python's four emit type errors, where the only item's test was typed from the raw input, not from the item function's type |
| C2 | ts, py `try … finally` | `clause.finally` goes; `finalizer: [statement]` (tsc `finallyBlock`, ast `finalbody`) | ts `(try_statement finalizer: (finally_clause body: (statement_block statements: (_) @finalizer)))`; python line 68 and lines 124–127 the same way |
| C3 | py `with open(f) as fh:` | `statement.resource{resources: [element.resource{value, target?}], statements}` (ast `withitem{context_expr, optional_vars}`; `resources` is the member in every language, by the C# pass, 2026-12-03). The parenthesized form is the `with_clause` variant preference (`bare` by default, `paren`; grammar lines 507–510) | drop the `clause.resource` and `clause.resource.item` claims (lines 133–134); `(with_statement (with_clause with_items: (_) @resources))`, `(with_item) @element.resource`, line 136's `@name` → `@target` |
| C4 | ts `for (const k of m)` | `header` → `target`, `iterable`. `target` holds `declaration.variable.constant{…}` when the header declares, as the counted loop's initializer reads (lines 124–125), and the pattern otherwise. `for…in` is refinement `statement.loop.for_each.enumerate` (ruled; the ECMAScript spec's iteration kind), and `for…of` stays `statement.loop.for_each` | grammar: the layer's `for_in_statement: { 2: field('header') }` goes. Upstream puts a declaring head's `kind` and `left` straight on `for_in_statement`, so no node holds `const k` to read as `target` (engine-api's probe, 2026-12-04). So `_for_header`'s three declaring arms (`var`, `let`/`const`, `using`) become one visible rule, `for_declaration` (named for ECMA-262's ForDeclaration), a `vocabulary(...)` rule referenced from those arms, the same mechanism as C18's `constant_case_label`. Its arms are `copy.base` of enrich's three arm mints (`for_header_arm1..3`). A plain `copy('_for_header', '1/N')` reads the edited body, where those arms are already the reference, so it would be circular. The layer's `terminator` field, its `automatic_semicolon` alias, the terminator preferences and `using`'s plain/await refine move onto the copies, and `_for_header` keeps none of them. The arms are copied, not respelled, so what parses is unchanged (engine-api, 2026-12-05). One `seq(kind, left)` would be ambiguous across the arms, and merging them would accept `for (let x = 1 of y)` (engine-api, 2026-12-04). It's a typescript parse change, an API row. Bindings: line 211 goes. `for_declaration` (or enrich's variants of it) takes the counted loop's declaration claims by `kind` (`.constant`, `.reassignable`, `.reassignable.function_scoped`, and `declaration.variable` for `using`), `var`'s initializer reading into `value`. Both head forms sit in one `left` field, `choice(field('left', <the non-declaring arm>), field('left', $.for_declaration))` (ESTree's ForInStatement.left), so `(for_in_statement left: (_) @target)` is `target`'s one route, and the build picks by kind in one seat. Two forms each routing `target` are the build's "builds target through more than one form" refusal (engine-api's regen, 2026-12-05). `(for_in_statement right: (_) @iterable)`. Each copy's binding is a visible rule, `for_binding` (named for ECMA-262's ForBinding), a `vocabulary(...)` rule holding the copies' `name` field: an identifier, `of`, or a destructuring pattern. It's claimed as the declarators are (lines 127 and 130): `(for_binding) @declaration.variable`, a pattern name `@declaration.variable.pattern`, and `(for_declaration_<kind> (for_binding) @declarators)`. So `for (const [a] of m)` reads `declaration.variable.constant{declarators: [declaration.variable.pattern{name}]}`, as `const [a] = m;` and the counted loop's `for (const [a] = m;;)` read, and as tsc's VariableDeclarationList holds it. `.constant` and `.reassignable` require `declarators`, which a `name` route on the for-declaration left unread. The four `declaration.variable.name` pattern rows go back to `portable-emit-unplaced-path`, at its base ceiling (design, 2026-12-05). `var`'s Annex B initializer stays on the for-declaration as `value`, a variance from tsc, which holds it on the declaration. `for (using [a] of b) {}` stays misread, upstream's variance: JavaScript reads that head as the subscript target `using[a]`, as statement-level `using [a] = 1;` reads, but ECMA-262's `using` takes ForBinding without its pattern, and a tree-sitter grammar would need a second binding rule for that. `using` and `await using` read as the bindings spec's binding flags, `disposable` and `async` (its flag rule 1; tsc's `Using` and `AwaitUsing` flags), which `DisposableDeclarations` declares on `declaration.variable`: a `@disposable` capture on the using copy's `kind` and an `@async` capture on its `await using` arm. `kind` is no member. Statement-level `using_declaration` takes the same claim, `(using_declaration) @declaration.variable` with its `variable_declarator`s as `@declarators` and the same flags. No grammar claims it today. Each new flag and claim is an API row. `_for_header` keeps no variant marks: the declaring arms' marks move onto `for_declaration`'s copies, and the non-declaring arm's `variant('lhs')` goes, so no one-member `for_header_lhs` node wraps `left`. If enrich still mints one, that's stop 2. Enrich no longer mints the `for_header` variants, so `left`, `operator` and `right` sit on `for_in_statement` and `.enumerate` is `((for_in_statement operator: "in") …)`. Each removed `forHeader*` kind and builder is an API row. `ForInHeaders` held only `header`. Only JavaScript holds `for…in`, the matrix's paper languages counted, so the refinement is area content (the spec's contract and area features): `ForInHeaders` becomes `JavaScriptStatements`, typescript's area feature for statements, holding `statement.loop.for_each.enumerate`. A feature rename is an API row |
| C5 | ts `<T = {}>` | `default: clause.default{type}` → `default: <type>` (tsc `TypeParameter{default}`) | `(type_parameter value: (default_type (_) @default))`; line 296 goes |
| C6 | ts `{ -readonly [K in keyof T as N]-?: T[K] }` | `type.object{members: [signature.index.mapped{…clause.mapped_type…}]}` → `type.mapped{name: K, bounds: keyof T, nameType?: N, type: T[K]}` (tsc `MappedType`). Its two modifiers are refinement axes, named for the result: `.readonly` (`readonly`, `+readonly`) or `.mutable` (`-readonly`); then `.optional` (`?:`, `+?:`) or `.required` (`-?:`); absent means keep. So the source is `type.mapped.mutable.required`. The explicit `+` is a preference. `declaration.member.signature.index.mapped`, `clause.mapped_type` and the index signature's `sign` go | claims on `index_signature_mapped_type_clause`, pinned by its fields (node-types): `sign: "-" readonly: _` → `.mutable`, `readonly: _` → `.readonly`, `type: (omitting_type_annotation)` → `.required`, `type: [(opting_type_annotation) (adding_type_annotation)]` → `.optional`. The combinations are written out, as rust's visibility chains are. `mapped_type_clause`'s `name`, `type` and `alias` are captured `@name`, `@bounds` and `@nameType`; the annotation's type `@type`. The `object_type` holding the signature is transparent to it through the container pattern (Task 1 reads the exact nesting) |
| C7 | ts `@a.b @f() @(g)` | `attribute.member`, `.call` and `.parenthesized` → `decorators: [expression.member \| expression.call \| expression.parenthesized]`, as python's | lines 414–416 claim the expression paths, with those paths' members. **Reopened** (the user, 2026-12-05): attributes, annotations and decorators are one shared concept, so python's decorators-as-expressions reopen with this row. The row waits for the shared shape. Either way `decorator_parenthesized_expression` is reauthored: `reauthored('misreads-valid-syntax', ['@(a[0]) class C {}', '@(a ?? b) class C {}'], seq('(', field('expression', $._expressions), ')'))`. ECMA-262's DecoratorParenthesizedExpression is `( Expression )`, and tsc parses any expression there. Upstream admits only a name, a member or a call |
| C8 | ts `import x = require('y')`; `import 'y'` | `fromClause: clause.import.require{name, source}` → `statement.import.alias{name, source}` (ruled); `import x = A.B` stays `{name, value}`. A bare import is `statement.import{source}` | grammar: the layer's `field('from_clause')` (line 439) becomes `field('module_specifier')` (tsc's word). The require arm claims `statement.import.alias`, and `source` is captured through each arm |
| C9 | ts `with { type: 'json' }` | `object` → `elements: [element.pair{key, value}]` (tsc `ImportAttributes{elements}`) | `(import_attribute object: (object (_) @elements))` |
| C10 | python `case 1 \| 2`; ts `A \| B \| C`, `A & B & C`; rust `1 \| 2 \| 3` | `pattern.or{left, right}` → `pattern.or{patterns}` (ast `MatchOr{patterns}`; syn `PatOr{cases}`, checked; rustc_ast's shape not checked). `type.union{left, right}` and `type.intersection{left, right}` → `{types}` (tsc `UnionType{types}`, probed). Rust's `clause.let.chain` stays binary: syn reads a let chain as `ExprLet` leaves in nested binary `&&` (checked; rustc_ast's shape not checked) | python: the layer's `union_pattern` pair edit (line 497) goes, since upstream is n-ary, and `(union_pattern (_) @patterns)`. ts `union_type`, `intersection_type` and rust `or_pattern`: each is reauthored flat as two forms of its one kind, as `reauthored('misreads-valid-syntax', <witnesses>, …)`. `prefix`, `seq('\|', x, repeat(seq('\|', x)))`, has the leading operator and one operand or more. `plain`, the default (`variant('plain', { default: true })`, as the layers name a default form), `seq(x, repeat1(seq('\|', x)))`, has none and two or more. Both corpora hold a leading operator (rust's "Captured patterns", typescript's "Flow Union types"). tsc reads it as a `UnionType` even with one constituent, and syn records it (`PatOr{leading_vert, cases}`). So the form is kept, and a build takes `plain` unless only `prefix` admits, with one operand (engine-api's census, 2026-12-04). A witness's `read` names the kind itself, since tree-sitter nests the kind where the compiler lists. The witness judge refused `read` equal to `kind` (engine-api's stop 8), and the user ruled (A) on 2026-12-04: the judge fix rides the rule-library branch in its own commit before C10's. Gen's judge checks it structurally: the authored rule derives the witness form as one node of the kind, and upstream's rule derives it only by nesting the kind. `misreadFacts` checks the count: over the witness text, upstream's nodes of the kind outnumber the branch's. Each reauthor is witnessed by a three-operand `plain` source and a two-operand `prefix` source, since `A \| B` is one node in both parses. Their layer edits (`left`/`right`, and rust's `binary` variant) go; rust's `prefix` keeps its name. Then `(union_type (_) @types)` and the like. A generate conflict is stop 8 |
| C11 | rust `<T>::f`, `<T as Tr>::f` | `type.bracketed` goes; `type.qualified{type, trait?}` (syn `QSelf`) | `(bracketed_type) @type.qualified`, `(bracketed_type type: (qualified_type type: (_) @type))`, `(bracketed_type type: (qualified_type alias: (_) @trait))`, `(bracketed_type type: (_) @type)`. The deeper pattern must win, as `else_clause`'s lines rely on (stop 3). `(qualified_type) @type.qualified` goes |
| C12 | ts `asserts x is string` | `predicate.asserts{value: predicate{…}}` → `type.predicate{name, type?, asserts}` (tsc `TypePredicate{assertsModifier, parameterName, type}`) | grammar: the layer's `asserts: { 1: field('value') }` goes. `(asserts) @type.predicate` with the inner predicate's captures; `"asserts" @asserts`; line 472's path goes |
| C13 | ts `declare function f(): void` | `declaration.ambient{body}` → the declaration, flag `ambient` | `(ambient_declaration "declare" @ambient (_) @element)`, the container pattern `attributed_type_parameter` uses (rust line 212). Lines 147–148's claim goes. `ambient_declaration_module` and `_global` keep theirs |
| C14 | py `def f(a, b: int, c=1, d: int = 2)` | `.typed`, `.defaulted`, `.typed_default` → `declaration.parameter{name, type?, default?}` (ast `arg{arg, annotation}`) | lines 35–37 claim `declaration.parameter`, with `@name`, `@type`, `@default` |
| C16 | py `except* E:` | each handler's `group` → flag `group` on `statement.try` (ast `TryStar`). Ruled: if Task 1 Step 2 finds no build that sets each handler's `*` from the try's flag, it stays a flag per handler | `(try_statement (except_clause group: _ @group))` |
| C17 | rust `impl !Send for X {}` | `traitClause` (unfit) → `implements`, flag `negative` | grammar: the layer's `trait_clause` field becomes `trait` (syn `ItemImpl.trait_`). Bindings: line 55 follows; `(impl_item_body trait: (impl_item_negative_clause trait: (_) @implements "!" @negative)) @declaration.impl.conformance` |
| C18 | ts `case 1: f()`; `case 1: case 2: f()`; `default: g()` | `clause.case.switch{value, statements}`, `clause.case.default{statements}` → every switch statement's case holds its labels (the user, 2026-12-03; the spec's C# entry): `clause.case.switch{labels: [clause.case.label.value{value: 1}], statements}`, and `default:` is `clause.case.switch{labels: [clause.case.label.default], statements}`. tsc's two `CaseClause`s for `case 1: case 2:` stay two cases, the first with no statements. The vocabulary change lands with this row, on the rule-library branch: `clause.case.switch{labels, statements?, body?}`, `clause.case.switch.rule`, `clause.case.label.value{value}`, `.pattern{pattern, guard?}` and `.default`. `clause.case` becomes a namespace (§3.3 and §3.4: no kind with `labels` can hold match arms and labels beneath it), `clause.case.switch` takes its new shape, `clause.case.default` goes, and `clause.case.match` stays for match arms (rust's, python's, C#'s switch-expression arms). The Go/Java plan's G19, G20 and J5 use it | grammar: `switch_case`'s value is `_expressions`, which upstream inlines (expression or `sequence_expression`), so an alias over it spreads per arm and generates two storages for one envelope, and over `sequence_expression` it would rename the node (engine-api's stop 8, 2026-12-04). So the label is a visible rule, `rules: { constant_case_label: vocabulary(($) => $._expressions) }`, with `switch_case: { '1/0': ($) => $.constant_case_label }`: `case 1:` reads as the alias would, and `case a, b:` keeps its `sequence_expression` inside the label. `switch_default`'s `default` token is `alias('default', $.default_case_label)` in a `labels` field (`switch_default: [{ 0: alias('default_case_label') }, { 0: field('labels') }]`), since the model gives a fixed word no slot. That's the spelled-field route Java's `super` takes. Bindings: line 268 stays and line 269 becomes `(switch_default) @clause.case.switch`; `(constant_case_label) @clause.case.label.value`, `(constant_case_label (_) @value)`, `(switch_case value: (constant_case_label) @labels)`, `(default_case_label) @clause.case.label.default`, `(switch_default labels: (default_case_label) @labels)`. That route read the fixed word's text (`labels: "default"`). The user ruled a read fix on 2026-12-05, a narrow tooling exception in its own commit after the renames commit (brainstorm's order, 2026-12-05): a spelled route to a claimed kind reads as that kind's node, as a one-item list when the member is a list. It fixes the Go/Java plan's G20 too; lines 270–271 stay. The `Statement.Switch` interface's `cases` is `V.Clause.Case.Switch<G>[]`. Each case's `labels` form holds one label, so `labels` builds through C1's only-item build too. Two regen findings that the read fix doesn't cover wait for engine-api's checks (2026-12-05). (a) `clause.case.label.default` builds through its holder: a fixed-word arm with neither a literal nor a builder, as `statement.empty`, `identifier.super` and `identifier.receiver` are. (b) The bindings' quoted `"default"` (line 529, `@identifier`) now resolves to `default_case_label`, which holds the same text; before, it resolved to the anonymous token. So `export { default as x }` and `import { default as x }` lose that claim. In tree-sitter's query, a quoted word names only the anonymous symbol |

**C1's python grammar edits** (on the rule-library branch; member-level, not checked to generate without conflicts):
- `if_statement`'s `repeat(elif_clause)` member becomes `optional(field('alternative', choice($.elif_clause, $.else_clause)))`, and its trailing `else` member becomes blank.
- `elif_clause`'s suite member becomes `seq(field('consequence', $._suite), optional(field('alternative', choice($.elif_clause, $.else_clause))))`.
- Rendering `elif` against `else:` with a nested `if` is the grammar's choice between two forms, a preference.

### W: where-bounds (ruled (b), 2026-12-03)

The clause dissolves, as "a bounds clause is its bounds, read at its holder" already does. Every where predicate sits in the declaration's `bounds`. Inline bounds stay on the parameter.

| # | source | today | after (b) | build |
|---|---|---|---|---|
| W1 | `fn f<T>() where T: Copy {}` | `whereClause: where{wherePredicates: [pred{left: T, bounds: [Copy]}]}` | `bounds: [element.predicate{type: T, bounds: [Copy]}]` | `{name: 'f', bounds: [{type: 'T', bounds: ['Copy']}]}` |
| W2 | `fn f<T: Copy>() {}` | `typeParameters: [tp{name: T, bounds: [Copy]}]` | unchanged | unchanged |
| W3 | `fn f<'a, 'b>() where 'a: 'b {}` | `pred{left: 'a, bounds: ['b]}` | `element.predicate.lifetime{lifetime: 'a, bounds: ['b]}` | `{lifetime: "'a", bounds: ["'b"]}` |
| W4 | `where for<'a> F: Fn(&'a u8)` | `pred{left: higher_ranked{…}, bounds}` | `element.predicate{typeParameters: ['a], type: F, bounds: [Fn(&'a u8)]}` (syn `PredicateType.lifetimes`) | `{typeParameters: ["'a"], type: 'F', bounds: […]}` |
| W5 | `where Vec<T>: Debug` | `pred{left: Vec<T>, …}` | `element.predicate{type: Vec<T>, bounds: [Debug]}` | as W1 |
| W6, W7 | a method's predicate on its impl's `T` or `'a` | `pred` | a predicate on the method, as W1 and W3 | as W1 |
| W8 | `type A<T> = B<T> where T: C;` / `type A<T> where T: C = B<T>;` | `trailingWhereClause` / `whereClause` | both in `bounds`; each predicate's place, before or after `=`, is an option on the predicate (rustc_ast keeps the split) | the option, else the grammar's default |
| W9 | `trait A where Self: B {}` | `whereClause: [pred{left: Self, …}]` | `bounds: [element.predicate{type: Self, bounds: [B]}]`. `trait A: B` stays `extends: [B]` | as W1 |
| W10 | `where T: Iterator, T::Item: Debug` | two preds | two predicates, in source order | as W1 |

- **Checked (rustc 1.100):** W4's predicate-level binder, a binder per bound and the inline form each imply the others. W9's `where Self: B` acts as a supertrait. Both pairs are equal forms, and under (b) each form keeps its own shape, as rustc_ast and syn do.
- **Edit:** rust lines 260–262 become `(<decl> where_clause: (where_clause (where_predicate) @bounds))` for each declaration with a where clause. The predicate claims `element.predicate` with `left` captured `@type` (`@lifetime` under the lifetime refinement), its `for<…>` as `@typeParameters`, and `bounds` as today. `clause.where` and `clause.where.predicate` go. `whereClause` and `trailingWhereClause` go.
- Typescript and python have no where form (W11, W12). W13, python's constrained TypeVar, stays a separate question.

### V: syntax tree-sitter accepts and tsc rejects (grammar patches)

Each is a member-level grammar edit that removes the arm. A local corpus entry records tsc's refusal, as the `typeof f()` entries at `packages/typescript/grammar.sittir.ts:92–98` do (the layout-table spec, "Where the parser and the language's compiler disagree").
- **V1:** Flow's `{| a: string |}`. `object_type`'s `flow` arm goes (lines 906–912), and with it the `opening`/`closing` fields (L) and `type.object`'s `opening`, `closing`. `object_type` is already reauthored, under a stale `ambiguity` cause that typescript's `expectDiagnostics` lists as `rule-reauthored-without-cause`. It becomes `reauthored('accepts-invalid-syntax', <the Flow witnesses>, …)`, and that expected diagnostic goes (engine-api, 2026-12-04). With one slot left, `object_type` makes upstream's `interface_body` alias an envelope over `object_type_content`, so the interface's members capture is `body: (interface_body (_)? @members)`.
- **V2:** Flow's `import typeof`, `import { typeof X }` and `export { typeof X }`. The `typeof` arms of `type_keyword` go; bindings lines 228, 284, 286 and 292 go, with the paths `statement.import.typeof`, `clause.import.specifier.typeof` and `clause.export.specifier.typeof`.
- **V3:** Flow's existential type `*`. `existential_type` leaves the type rules, and `type.existential` goes.
- **V4:** Flow's maybe type `?T`. `flow_maybe_type` leaves the type rules, and `type.maybe` goes.

### E: a comma with no meaning to name

- **E1:** python's `trailingComma` goes from the portable API at bindings lines 80, 96, 230, 249, 260 and 263, and from `clause.comprehension.for`. Render writes the comma where the form requires it, a one-element tuple, and otherwise as a preference. Each site gets `for_in_clause`'s low-level treatment: a `trailing_comma` field with `preference('blank')` (grammar lines 217 and 431), and the bindings capture it `@dropped` with a reason. The field keeps its token name; the 12-01 ruling keeps token names at the low level.
- `statement.print`'s comma is N4, not E1.

### L: the fields sittir's grammar layers author

Every one is a row above: ts `from_clause` (C8), `header` (C4), `attribute_kind` (N24), `optionality` (U5), `accessor` (N29), `opening`/`closing` (V1), `value` on `asserts` (C12), `type` on `lookup_type` (N18), `left`/`right` on `union_type` and `intersection_type` (C10); rust `trait_clause` (C17), `left`/`right` on `or_pattern` (C10); python `in_clause` (N3), `sign` (N8), and `union_pattern`'s `left`/`right` (C10). Rust's `_let_chain` `left`/`right` stay: the chain stays binary.

### S: sub-grammars (ruled 2026-12-03; the bindings spec §3.5)

Today was read at master `79b8ef5de`. The check (Task 2) reports an alias whose target crosses a sub-grammar's boundary, and a slot whose type spells kinds of two levels, one of them a sub-grammar, outside an `AnyWith…` type. The host is `expression`, `statement` and `declaration`; other namespaces belong to no level. A python approximation of the check over master's vocabulary reports 96 slots. The M, P, X and Y rows resolve them all. The approximation and its list are in sittir-design's scratchpad; Task 2's first run is the list of record.

#### M: the macro namespace (after rustc's macro parser)

| # | grammar, path | source | today → after | edit |
|---|---|---|---|---|
| M1 | rust `clause.macro.rule` | `($x:expr) => { $x }` | `clause.macro.rule{left, right}` → `macro.rule{matcher, transcriber}` (the Rust reference's `MacroMatcher => MacroTranscriber`) | claim at line 282 becomes `@macro.rule`; `(macro_rule left: (_) @matcher right: (_) @transcriber)` |
| M2 | rust `element.macro.token_tree` and `.paren`, `.bracket`, `.brace` | a transcriber's `{ $x + 1 }` | → `macro.token_tree` and `.paren`, `.bracket`, `.brace`, each `{tokens}` (rustc's `Delimited`; the delimiter is the axis value) | claims at lines 303–306 |
| M3 | rust `element.macro.token_tree.pattern` and its three | a matcher's `($x:expr)` | → M2's four paths: rustc's matcher and transcriber trees are one `Delimited`, and the `matcher` slot holds this one | claims at lines 311–314, and line 311's `@tokens` |
| M4 | rust `element.macro.token_tree.delimited` and its three | `m!(a, b)`'s arguments | → M2's four paths (rustc's `DelimArgs` holds a delimited token stream) | claims at lines 307–310; `expression.call.macro.arguments` (line 327) takes `macro.token_tree`. M2–M4 make one path's claims three kinds' each, as python's `pattern.tuple` is `tuple_pattern`'s and `case_tuple_pattern`'s; Task 4's tests build each in its slot |
| M5 | rust `element.macro.token_repetition{operator, separator?, tokens}`, `.pattern{operator, separator?, tokenPatterns}` | `$($x),*` | → `macro.repetition.zero_or_more` (`*`), `.one_or_more` (`+`), `.zero_or_one` (`?`), each `{separator?, tokens}` (rustc's `SequenceRepetition{tts, separator, kleene}`). The operator is the axis value, and `tokenPatterns` becomes `tokens` | bindings lines 316–317 become six claims pinned on `operator: "*"`, `"+"`, `"?"`, three for each kind; `(token_repetition_pattern token_patterns: (_) @tokens)`. Grammar: the layer's `field('operator')` on both rules becomes `field('kleene')`, rustc's word, and the two `'operator:/before'` preference keys follow |
| M6 | rust `element.macro.token_binding{name, fragment}`, `element.macro.fragment` | `$x:expr` | → `macro.metavariable.<fragment>{name}`, one refinement per fragment: `.expression` (`expr`), `.expression.edition_2021` (`expr_2021`), `.type` (`ty`), `.pattern` (`pat`), `.pattern.parameter` (`pat_param`), `.identifier` (`ident`), `.path`, `.block`, `.statement` (`stmt`), `.item`, `.lifetime`, `.literal`, `.meta`, `.token_tree` (`tt`), `.visibility` (`vis`) (rustc's `MetaVarDecl` and `NonterminalKind`). `element.macro.fragment` goes. `name` holds the `$x` leaf (M7), as today, since a capture reaches one level | bindings lines 315 and 318 become fifteen claims on `token_binding_pattern`, each `fragment: (_) @_f (#eq? @_f "expr")`, as N26's `#eq?` |
| M7 | rust `identifier.metavariable` | a transcriber's `$x` | → `macro.metavariable{name}` (rustc's `MetaVar`) | claim at line 511 |
| M8 | rust, `metavariable` in the host's rules | `fn $f() {}` outside a macro | rustc rejects `$` outside a macro's token trees, and none of the corpus's ten metavariables is outside one. A grammar patch, `accepts-invalid-syntax`: `metavariable` leaves `_type`, `_expression_except_range`, the 18 host field sites `node-types.json` lists (function, method and signature names, `call_expression.function`, the `use` and `attribute` paths, the range-pattern bounds, `pub(in …)` paths) and the layer's `attributed_type_parameter` choice. The check's 17 type-parameter slots that spell `V.Identifier.Metavariable<G>` drop it | member-level, where an edit can drop the arm; otherwise a reauthor with the cause and one witness per site. Task 1 Step 4 lists the sites in `grammar.json` |

**O1, the fragment table.** The spec says a fragment names a host kind-set. Proposed: an authored type in the macro feature folder, `V.Macro.Metavariable.Fragment<G>`, keyed by the refinement's last segment: `expression` → `V.Expression.Any<G>`, `type` → `V.Type.Any<G>`, `pattern` → `V.Pattern.Any<G>`, `identifier` → `V.Identifier.Any<G>`, `block` → `V.Statement.Block<G>`, `statement` → `V.Statement.Any<G>`, `literal` → `V.Literal.Any<G>`, `token_tree` → `V.Macro.TokenTree<G>`, `item` → `V.Statement.Declaration<G>` (the base alias rust's `_declaration_statement` names), `path` → `V.Identifier.Any<G>`, `lifetime` → `V.Identifier.Lifetime<G>`, `meta` → `V.Attribute.Any<G>`, `visibility` → `V.Modifier.Visibility.Any<G>` (generated as `V.Pattern.Tuple.Any<G>` is; nothing names it today). Read from `augment.ts` at `79b8ef5de`, not type-checked.

#### P: the pattern aliases go

| # | grammar, path | source | today → after | edit |
|---|---|---|---|---|
| P1 | the base, `pattern.member`, `pattern.subscript` | `a.b = 1`, `a[0] = 1` | the two aliases leave the base's `Pattern.Any` (2026-11-22's ruling, reversed 2026-12-03) | the alias declarations; `augment.ts` regenerates |
| P2 | the target slots | below | `V.Pattern.Any<G>`, or a spelled union of patterns and expressions → `V.Pattern.AnyWithExpression<G>` | each slot's interface |
| P3 | ts `pattern.non_null` | `x! = 1`, `[a!] = x` | the alias goes: tsc reads `x!` as a target as a `NonNullExpression`, so it reads `expression.cast.non_null` in P2's slots | the alias declaration |

P2's slots, with N22's and N23's names. Each holds a member or a subscript as an assignment target, which tsc and `ast` read as an expression:
- `statement.loop.for_each.target` (today `left`): ts `for (a.b of c)`, python `for a.b in c:`;
- `clause.comprehension.for.target` (today `left`): python `[x for a.b in c]`;
- `clause.resource.item.name`: python `with f() as a.b:`;
- `pattern.tuple.elements`: python `a, b.c = x`;
- `pattern.rest.pattern`: ts `[...a.b] = x`, python `*a.b, c = x`;
- `pattern.object.pair.value`: ts `({k: a.b} = o)`;
- `pattern.assignment.name` (today `left`): ts `[a.b = 1] = x`.

Already `V.Pattern.AnyWithExpression<G>`: `expression.assignment.left`, `.compound.left`, `clause.catch.name`. Staying `V.Pattern.Any<G>`: `declaration.variable.pattern.name` (tsc's `BindingPattern`), `pattern.object.properties` and `pattern.object.assignment.name` (a shorthand holds an identifier), and the case patterns (R1).

#### X: the other aliases that crossed

| # | grammar, path | source | today → after | edit |
|---|---|---|---|---|
| X1 | rust `type.macro` | `type T = m!();` | alias of `expression.call.macro` → a kind, `type.macro{function, arguments}` (rustc's `TyKind::MacCall`, syn's `TypeMacro`). The check's 22 type slots that spell `V.Expression.Call.Macro<G>` beside `V.Type.Any<G>` drop it | a kind the `_type` site decides (the spec's §9): the layer names `_type`'s `macro_invocation` arm `macro_type`, and the claim reads it |
| X2 | rust `pattern.macro` | `let m!() = x;` | → a kind, `pattern.macro{function, arguments}` (rustc's `PatKind::MacCall`, syn's `PatMacro`) | as X1, at `_pattern`'s `macro_invocation` arm, `macro_pattern` |
| X3 | rust `pattern.const` | `const { N } => …` | alias of `statement.block.const` → a kind, `pattern.const`, with `statement.block.const`'s members (syn's `Pat::Const`) | as X1, at `_pattern`'s `const_block` arm, `const_pattern` |
| X4 | python `expression.rest` | `*a` in an expression position | alias of `pattern.rest` → a kind, `expression.rest{value}` (`ast`'s `Starred`) | a kind its site decides; Task 1 Step 6 reads which python rule the alias serves and whether that kind brings `V.Pattern.Any<G>` into the 22 python expression slots that spell it beside `V.Expression.Any<G>` (`clause.resource.item.name` is also P2's). If it does, they drop it |
| X5 | python `declaration.parameter.rest` | `def f(*args):` | alias of `pattern.rest` → the parameter kind `declaration.parameter.variadic{name}` (`ast`'s `arguments.vararg`, an `arg`; the vocabulary's word for C's and rust's variadic parameter) | a kind the parameter-list site decides |
| X6 | python `declaration.parameter.tuple` | python 2's `def f((a, b)):` | the alias goes: python 2's `ast` holds an expression `Tuple` among `args`, so the parameter slots admit `pattern.tuple` beside `Declaration.Parameter.Any` through `V.Declaration.Parameter.AnyWithPattern<G>`, owned by `python-declarations` | the alias declaration; the parameter slots' interfaces |
| X7 | python `type.expression` | `x: int \| None` | the alias goes; python's annotation slots, the check's 17 that spell `V.Expression.Any<G>` and `V.Pattern.Rest<G>` beside `V.Type.Any<G>` (Y9's qualifier aside), take `V.Type.AnyWithExpression<G>`, owned by `python-type-forms`, whose expression arm is gated on it (§4.5), so typescript's and rust's slots keep `Type.Any`. `V.Type.AnyWithBounds<G>` and `V.Type.AnyWithTypeArgument<G>` take it in place of `Type.Any`: python's bounds (`[T: int]`) and type arguments (`list[int]`) are annotations too, which the alias hid from the check's 17 (engine-api, 2026-12-04) | the alias declaration; each slot's interface; the two unions |

`declaration.member.macro` places a host kind beneath the host, so it stays.

#### Y: the check's other reports (census 2026-12-03)

`tool bindings-inventory --slots` at `79b8ef5de` gives the kinds each slot's claims hold. The approximation's remaining reports resolve as follows.

| # | grammar, path | source | today → after | edit |
|---|---|---|---|---|
| Y1 | the case-pattern slots: `clause.case.match.pattern`, `pattern.or.left`, `.right`, `pattern.struct.fields`, `pattern.struct.field.pattern` | `Some(m!()) \| 1` | each interface spells `V.Expression.Any<G>` and, in rust's, `V.Type.Primitive<G>`. No claim puts either there: the only host kinds are `expression.call.macro` and `statement.block.const`, which X2 and X3 take. Both arms leave the interfaces. Python's value pattern `case Color.RED:` reads `identifier.qualified`, which belongs to no level | the five interfaces |
| Y2 | rust `pattern.tuple` | `(\|x\| x, 1)` as a pattern | `tuple_pattern` admits `closure_expression`, which reads `expression.lambda` in `pattern.tuple.elements`. rustc rejects a closure in a pattern, and no corpus tuple pattern holds one. A grammar patch, `accepts-invalid-syntax` | member-level, dropping the arm; otherwise a reauthor with the cause and a witness |
| Y3 | rust `declaration.type_parameter.default` | `T = Vec<u8>` | the interface spells `V.Statement.Block<G>`, which no claim puts there. It leaves; X1 and M8 take the macro call and the metavariable | the interface |
| Y4 | python `pattern.tuple.bare`, `pattern.rest` read as values | `x = *a, b`, `f"{*a, b}"` | an assignment's or augmented assignment's right side and an interpolation hold python's `pattern_list`, which reads `pattern.tuple.bare` with `pattern.rest` inside. `ast` reads both as expressions (`Tuple`, `Starred`), so they read `expression.collection.tuple.bare` and X4's `expression.rest` | a kind each value site decides: the layer names `pattern_list` at those sites. Task 1 Step 7 lists the sites |
| Y5 | python `**kwargs` | `def f(**kw):` | `map_rest_pattern` reads `pattern.rest.map` in the parameter lists → the parameter kind `declaration.parameter.variadic.keyword{name}` (python's `VAR_KEYWORD`, `ast`'s `arguments.kwarg`), a refinement of variadic, so `is.declaration.parameter.variadic` holds for `**kw` | a kind the parameter-list site decides, as X5 |
| Y6 | rust's bare-type parameter | `fn(u8)`, `fn f(u8);` in a 2015 trait | the parameter lists admit a type through `V.Declaration.Parameter.AnyWithType<G>`, which goes: syn's `BareFnArg{name: None, ty}` makes it a `declaration.parameter{type}` with no name. The slots are `declaration.function.parameters`, `declaration.function.signature.parameters`, `type.function.parameters` and the method lists the union types | grammar: the layer's `attributed_parameter` arm `$._type` becomes `alias(field('type', $._type), $.parameter)`; Task 1 Step 8 reads the `'_'` arm beside it |
| Y7 | rust `attribute.input` | `#[a = "x"]`, `#[derive(Debug)]` | `input` holds a token tree or an expression → two members, `value` (`Expression.Any`; syn's `MetaNameValue.value`, rustc's `AttrArgs::Eq`) and `arguments` (`macro.token_tree`, as `expression.call.macro.arguments`; syn's `MetaList`) | bindings lines 535–536: `@input` → `@value` and `@arguments`. `path` and `arguments` belong to `AttributeContent`, a contract feature rust and Java compose (J1 reads both; the Go/Java plan's § E10's features). `value` and `inner` stay `RustDeclarations`' |
| Y8 | rust, a primitive type in a token tree | `m!(i32)`, `$($t:ty),* => i32` | `_non_special_token` admits `primitive_type`, which reads `type.primitive.*` in `macro.token_tree.tokens` and `macro.repetition.*.tokens`. rustc reads `i32` in a token tree as an identifier token → `identifier` | grammar: the layer aliases `_non_special_token`'s `primitive_type` arm as `identifier` |
| Y9 | python `identifier.qualified` from `member_type` | `x: typing.List` | `member_type` reads `identifier.qualified{qualifier}`, and its `base_type` brings python's expressions and `type` node into `identifier.qualified.qualifier`. `ast` reads `typing.List` in an annotation as an `Attribute`, so it reads `expression.attribute{object, property}`, as python's `attribute` does, and X7's annotation union admits it. The qualifier then holds identifiers and qualified names only | bindings lines 295–296: `@identifier.qualified` → `@expression.attribute`, `@qualifier` → `@object`, and the name's capture `@property`; Task 1 Step 9 reads `member_type`'s fields |

Typescript's type queries need no row: `typeof import("m")` already reads `type.import` (bindings lines 456 and 458), and `typeof a["b"]` parses as a `lookup_type` over a `type_query`, as tsc's indexed access of a type query does (the upstream corpus, `types.txt`).

### H: sub-grammar names mirror the host's (ruled 2026-12-03; the bindings spec §3.5 and §2.1)

§ H applies after every other row. A row above names a `type`, `pattern` or `macro` path as it stands before the mirror, and § H gives the path the PR leaves. A synonym (§4.2) follows its path. Task 1 Step 10 lists each claim, synonym and token-class line these rows touch.

| # | before | after | why |
|---|---|---|---|
| H1 | `type.operator.keyof`, `.readonly`, `.unique` (N19, N27, N28); `type.query` | `type.expression.unary.keyof`, `.readonly`, `.unique`; `type.expression.unary.typeof` | tsc `TypeOperator`, `TypeQuery`; the host's `expression.unary.typeof` |
| H2 | `type.indexed_access` (N18), `type.conditional` (N16), `type.parenthesized`, `type.import`, `type.macro` (X1) | `type.expression.subscript`, `.conditional`, `.parenthesized`, `.call.import`, `.call.macro` | the census's A list |
| H3 | `type.array` (U1), `type.tuple` (U3), `type.unit`, `type.object` (V1) | `type.expression.collection.list` (rust's `[T; N]`: `.repeat`), `.collection.tuple`, `type.expression.unit`, `type.expression.collection.object` | A; `type.object` by B4.4 |
| H4 | `type.generic`, `.turbofish` (U2); `type.nullable` | `type.expression.instantiation`, `.turbofish`; `type.expression.instantiation.nullable` | A |
| H5 | `type.reference`; `type.pointer` | `type.expression.reference`; `type.expression.reference.raw{type}`, with `writable` for `*mut T`, as §3.3 names a raw pointer's mutability. Go's `*T` is the plain reference (the Go/Java plan) | B4.5 |
| H6 | `type.function`, `.constructor` | `type.expression.function`, `.constructor` | B4.1 |
| H7 | `type.union{types}`, `type.intersection{types}`, `pattern.or{patterns}` (C10) | the kinds `type.expression.binary.logical.or{types}`, `.and{types}` and `pattern.expression.binary.logical.or{patterns}`. `type.union`, `type.intersection` and `pattern.or` become aliases of them, declared by the kinds' owners | B4.2: "Kind at binary.logical, alias" |
| H8 | `type.mapped.*` (C6) | `type.expression.comprehension.map.*`, with C6's axes and members | A |
| H9 | `type.qualified` (C11) | `type.expression.member` | B4.6 |
| H10 | `type.infer` | `type.declaration.type_parameter` | A |
| H11 | `type.rest`, `type.splat`; `element.tuple.member`, `.optional` and `type.optional` | `type.element.spread`; `type.element.tuple.member`, `.optional` (an unnamed optional element is the optional member with no `name`) | A. The tuple rows follow from 12-03's level rule: tsc's `NamedTupleMember` and `OptionalType` are type nodes |
| H12 | `type.literal`, a kind typescript's `literal_type` claims | the base's alias of `literal`, as `pattern.literal`. `literal_type` is a container, `(literal_type (_) @element)` | B1 |
| H13 | rust's `type.primitive.*` claims on `primitive_type` | `(primitive_type) @identifier`: syn reads a path there, and the name can be shadowed. Y8's grammar alias isn't needed. Typescript's and java's keyword types keep `type.primitive.*`. A path only rust claimed stays declared | B2 (a) |
| H14 | `type.dynamic`, `type.abstract`, `type.bounded`, `type.predicate` (C12), `type.receiver`, `type.template`, `type.constrained` (W13), `pattern.wildcard`, `macro.token_tree.*` (M2–M4), `macro.repetition.*` (M5) | unchanged, beneath their roots | B3 |
| H15 | `pattern.tuple`, `.bare`; `pattern.list`; `pattern.map`; `pattern.object`; `pattern.object.pair`; `pattern.assignment` and `pattern.object.assignment` (N22); `pattern.range.*`; `pattern.complex.add`, `.subtract` (N8); `pattern.rest`, `.map`; `pattern.struct.field`; `pattern.struct.rest`; `pattern.generic`; `pattern.reference.value`; `pattern.macro` (X2); `pattern.const` (X3) | `pattern.expression.collection.tuple`, `.bare`; `….collection.list`; `….collection.map`; `….collection.object`; `pattern.element.pair`; one path, `pattern.expression.assignment` (tsc's `BindingElement` for both); `pattern.expression.range.*`; `pattern.expression.binary.arithmetic.add`, `.subtract`; `pattern.element.spread`, `.map`; `pattern.element.struct.field`; `pattern.element.struct.base`; `pattern.expression.instantiation`; `pattern.expression.reference`; `pattern.expression.call.macro`; `pattern.statement.block.const` | A |
| H16 | rust's `pattern.mutable` (`mut x`), `pattern.reference` (`ref x`), `pattern.as` (`x @ p`); python's `pattern.as` (`case p as x`) | `pattern.declaration.variable{name, pattern?}`, with `mutable` and `byReference` (§3.3's binding flags). syn's one `PatIdent{by_ref, mutability, ident, subpat}`, `ast`'s `MatchAs{pattern, name}` | B4.7 |
| H17 | `pattern.struct` (rust `S { a: p }`, python `Point(1, x=2)`), `.tuple` (rust `S(a, b)`) | one kind, `pattern.expression.call.construct{type?, arguments?, fields?, name?}`: the positional subpatterns are `arguments`, the named ones `fields` (each a `pattern.element.struct.field`, H15), and `name` is C#'s designation. `pattern.struct` and `.tuple` go. Only C# holds `name` (Java's record patterns bind no name), so it's C#'s area content and lands with C#'s bindings. Declared in `StructPatterns`, it would give python and rust, which compose that feature, a `composed-not-claimed` row. The branch authors `type?`, `arguments?` and `fields?`. Python's `class_pattern` holds every subpattern in one list, keyword ones included. Reauthoring it to order them fails: enrich lifts the ordering's choice arm and renames every item (engine-api's probe, 2026-12-04). The user ruled (B) on 2026-12-05: the routes split one list by its items' kind, a narrow tooling exception on the branch in its own commit before python's H17. A `case_pattern` holding a `keyword_pattern` routes to `fields`, the rest to `arguments`, and python's tree is unchanged. `case P(x=1, 2):`, which CPython refuses ("positional patterns follow keyword patterns"), is a recorded variance with that witness. A build can't emit it, since `arguments` render before `fields`. Rust's struct patterns didn't build: under one path the build picked an arm by `type`'s kind, and text seats as `identifier`. The user ruled a build fix on 2026-12-05, a narrow tooling exception in its own commit after the renames commit (brainstorm's order, 2026-12-05): text seats as the leaf kind each candidate arm declares, so the `fields`/`arguments` absence tests decide the arm | C#'s CS8: Roslyn's one `RecursivePatternSyntax`, mirroring construction |
| H18 | `macro.rule` (M1); `macro.metavariable` and its fragments (M6, M7); O1's `V.Macro.Metavariable.Fragment<G>` | `macro.clause.case.match{matcher, transcriber}`; `macro.identifier.metavariable` and `.expression`, `.type` … (M6's fifteen); `V.Macro.Identifier.Metavariable.Fragment<G>` | B4.8, B4.9 |
| H19 | a token-class capture in a type, pattern or macro position (`["keyof" "readonly" "unique"] @keyword.operator` on typescript's type nodes) | the root before the class, pinned on the sub-grammar node: `(index_type_query "keyof" @type.keyword.operator)`, and likewise `@pattern.*` and `@macro.*` | §2.1 |

Flow's `*` (`type.existential`) and `?T` (`type.maybe`) are syntax tsc rejects, so they're grammar patches V3 and V4 (§ V), not mirrored paths.

## Expected generated diff

- `packages/{rust,typescript,python}/.sittir/*`, `src/*` and the three native crates, at the rows' kinds only: the renamed members and paths, and the parse-tree fields of the grammar edits.
- `packages/types/src/vocabulary/augment.ts` and `features/index.ts`, regenerated.
- `packages/{go,java}/src/*` and `grammar.bindings.ts`, at the paths and members the rows rename.
- Any other hunk is stop 4.

## Tasks

### Task 1: The census at the base

- [ ] **Step 1:** For every row, read Today at the base: the vocabulary interface, the bindings line and, for an L row, the grammar-layer edit. Use Infigraph `search` and python over `node-types.json`.
  - **Expected:** § The rows' Today, and every field an Edit names exists.
- [ ] **Step 2:** For C16, read the portable build: can it set each list item's token from its holder's flag? Show the lines either way. A "no" keeps C16 as today (its row).
- [ ] **Step 3:** C1 lands on the rule-library branch, which records the path rust's `block` claims (the Go/Java plan's Task 2 Step 2).
- [ ] **Step 4:** For M8, list every rule in rust's `.sittir/src/grammar.json` that names `metavariable`, and every `grammar.sittir.ts` site that does.
  - **Expected:** `_type`, `_expression_except_range`, the 18 host field sites, `attributed_type_parameter`, and the token-tree rules.
- [ ] **Step 5:** For the `macro` namespace, find where code lists the top-level namespaces (`packages/codegen/src/bindings/derive.ts`'s namespace loop is one).
- [ ] **Step 6:** For X4, read which python rule the `expression.rest` alias serves. The census found python's `rest_pattern` (an alias of `list_splat_pattern`) in `primary_expression`, `parameter`, `typed_parameter`, `pattern` and `splat_pattern`.
- [ ] **Step 7:** For Y4, list the python sites where `pattern_list` is read as a value.
- [ ] **Step 8:** For Y6, read the `'_'` arm of rust's `attributed_parameter`.
- [ ] **Step 9:** For Y9, read the fields of python's `member_type`.
- [ ] **Step 10:** For § H, list every claim, synonym and token-class line naming a path H1–H19 renames, in every grammar, Go and Java included, and rust's `primitive_type` claims (H13).

### Task 2: The sub-grammar check, tests first

- [ ] **Step 1: Tests, red.** In `packages/tools/tests/vocabulary/vocabulary-features.test.ts`, beside the alias checks:
  - an alias whose target crosses a sub-grammar's boundary is reported, and an alias of `identifier` beneath `pattern` is not;
  - a slot spelling `V.Expression.Any<G> | V.Pattern.Any<G>` is reported, and so is one spelling `V.Expression.Call.Macro<G> | V.Type.Any<G>`;
  - a slot typed `V.Pattern.AnyWithExpression<G>` is not, and neither is `V.Clause.Bounds.Removed<G> | V.Type.Any<G>`, since `clause` belongs to no level.
- [ ] **Step 2:** The check, in `packages/tools/src/vocabulary/`. Step 1's tests pass.
- [ ] **Step 3:** Run `tool vocabulary-features --check` at the base and keep its report in the ledger.
  - **Expected:** § S's lists: M8's 17 slots, X1's 22, X4's and X7's python slots, P2's, and the Y rows'. A report outside them is stop 9.
- [ ] **Step 4:** Commit by pathspec. The check reports until Task 4 ends, so it doesn't join the gates before then.

### Task 3: The grammar layers, tests first

- [ ] **Step 1: The parse check, red.** Extract the base's `.sittir` with `git archive <base> packages/{rust,typescript,python}/.sittir | tar -x -C <scratchpad dir>` (no worktree). After the edits, parse every upstream and local corpus entry with both parsers.
  - **Expected:** each pair of S-expressions is equal once the renamed fields are mapped.
  - The V2–V4 entries now carry tsc's refusal as an ERROR.
  - Anything else is stop 2.
- [ ] **Step 2:** The member-level edits: N3, N8, N18, N24, N29, U5, C8, C12, C17, V2 and E1's fields. Then M5's `kleene`, M8's patch with its witnesses, X1–X3's site names, and V3 and V4.
- [ ] **Step 3:** `pnpm run regen:all`, then Step 1's check passes.

### Task 4: Bindings and the vocabulary

- [ ] **Step 1: Tests, red first,** in `packages/{rust,typescript,python}/tests/` beside the portable tests. Go's and Java's tests that name a renamed path or member follow it. Each row's source is read, rendered and parsed back with the same kinds, in object and arena storage. Each row's build input builds the source's tree. C6, C8 and E1 also check the preference's forms: `+readonly`, and `(a, b,)` against `(a, b)`.
- [ ] **Step 2:** The bindings edits, row by row, and the feature folders' interfaces, then § H's renames last. The `macro` namespace: its root file beside `pattern.ts` with its `Any` and guard, the M rows' interfaces in `features/syntactic-metaprogramming/`, O1's table, and Task 1 Step 5's namespace lists.
- [ ] **Step 3:** Regenerate (Global Constraints). `tool vocabulary-features --check` reports nothing (stop 9), and `tool bindings-inventory --check` passes.
- [ ] **Step 4:** Step 1's tests pass.

### Task 5: Gates

- [ ] **Step 1:** `pnpm exec tsx packages/cli/src/cli.ts validate counts --node-storage object`, then `--node-storage arena`, then `pnpm run validate:history`.
  - **Expected:** no pass count falls, and no ceiling rises. A ceiling that falls is lowered and committed with `validation-report.json`.
- [ ] **Step 2:** The full unit suite. Isolate a new failure with a WIP commit and a detached switch to the base, never a stash.
- [ ] **Step 3:** Commit by pathspec: the grammar edits, the bindings, the feature folders, the tests and every regenerated output.

### Task 6: Glossary and PR

- [ ] **Step 1:** `mcp__infigraph__stale_docs` and `missing_docs` over the touched trees. Entries that name a renamed path or member are edited (`doc_entry`); then `search` with `scope="docs"` finds each old name.
- [ ] **Step 2:** A Codex adversarial review of the branch against its base.
- [ ] **Step 3:** Open the PR, `Owner: <the implementer>`, with every row as an API row (source → before → after), the parse check's result, and every `Ruling:` from the ledger.
