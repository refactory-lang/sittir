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

**Status:** Drafted 2026-12-03 by sittir-design; every open item was ruled the same day. The sub-grammar answers (2026-12-03) add § S and Task 2, and move N11 to M1. The mirror ruling and its census answers (2026-12-03) add § H, and the C# pass settles H17 and C3's member. engine-api's census adds N29. On 2026-12-04 the user's in-place rule ("the only time we have to consider a separate PR is when the tooling has to be changed") moved eleven rows onto the rule-library branch, which lands before this PR with Go and Java (§ On the rule-library branch). X7 followed the same day: Go's `type.expression.*` paths can't generate while python's alias holds the name. The branch also adds the mirrored paths Go and Java need under their ruled names (the Go/Java plan's § Names): `pattern.declaration.variable` and `.constant` (H16), `type.expression.unary.underlying` (H1's namespace), `type.declaration.interface`, `type.expression.collection.map`, `type.channel` and `type.element.attributed`. Every rename here reaches Go's and Java's claims too, `type.reference` for Go's `*T` included (H5). Nothing is open before handoff. The plan goes to an implementer after builders plan Task 9 and the rule-library branch merge. W4 and W9's equal forms were checked on rustc 1.100. engine-api's regen of the branch rows stopped on ratchet rises (2026-12-05), and design ruled the grammar and bindings items: C4 gains `for_binding`, one `left` field over both head forms, and `using`'s binding flags, and C7's parenthesized decorator is reauthored. The user approved the only-item build (the Go/Java plan's Status), which C1's rust `else` and C18's `labels` build through. The user reopened C7: "Decorators are expressions? Attributes/annotations all should be one shared concept." On 2026-12-07 the user ruled the shared shape, "B: a name wherever there is one", with python's decorator edit, as C7 and Y7 now read. The user allowed negated fields at a predicate's site the same day ("Allow negated fields"; the rule-library plan's tooling item 23), which C7's python facts need. C18's two findings wait for engine-api's checks. The user ruled the `for_binding` regen's stops on 2026-12-05, as C4's row now reads. On 2026-12-09 sittir-design added § A, the accessor rows (the user, 2026-12-08 and 2026-12-09). The same day, after the user widened the implicit `self` to every method and made a method's receiver an axis, sittir-design added § R. The modifier ruling (2026-12-09) adds § O and the open items above it, and revises U5, A2 and § R's words. On 2026-12-10, reviewing the portable resolver, the user ruled that a slot's name says its role, with `callee` for a call's target, and asked for the census § D holds; its names wait on the user (open item 7). On 2026-12-10 sittir-design began the PR on `feat/vocabulary-compiler-names` (`wt-portable`), from master f9265215b. Task 1's census is done, with its corrections in U4, C5, N3, N29 and C17, and C16 stays a flag per handler (Step 2 found no build step that sets each item's token from its holder's flag); Task 2's check is committed (`ccc8aea51`). Its first run reports 9 aliases and 61 slots; the rows resolve them (X1's count, M8's sentence, P2's, X4's and Y1's paths and Task 2's Expected line corrected to the after-state of the rows the rule-library branch carried), and Y10 and Y11 take `expression.member_reference.object` and `clause.case.switch.labels`, which the Go/Java plan's O23 and O17 brought after the census (stop 9; the user ruled both the same day). Task 3's grammar layers are in and regenerated, with the bindings lines their edits force; U5's grammar edit moves to Task 4 with its claims. The parse check finds every corpus entry equal once the renamed fields are mapped (rust 149, python 118, typescript 115), tsc refuses the four Flow entries, and every reauthor witness holds. The python rest variance patch is in its own commit (open item 6): a star pattern only in sequence patterns, a double-star only in mapping patterns, as CPython reads them. Tasks 4–6 are left.

**History of the design (2026-12-03):**
- **The where-fold premise was wrong.** The user first ruled that a where bound folds into its type parameter, with its place an option on the bound. The table that ruling rested on hadn't checked that the read could join a predicate to the parameter it names. Bindings have no join, and the spec's "No claim is placed" rule forbids it. rustc_ast and syn keep the two apart anyway. The user then ruled (b).
- **"A grammar patch" was wrong for the four left-recursive rules.** The census first proposed n-ary lists for typescript's `union_type` and `intersection_type` and rust's `or_pattern` and `_let_chain` "by a grammar patch". That would be a whole-rule rewrite without a cause. The user's C10 rule replaced it: a rule is reauthored flat only where the compiler's AST is a list.
- **C6's `'add' | 'remove'` member had the same unchecked premise.** No capture gives a member a value other than its token's text: `#set! value` is boolean, and only on a claim. The user then reopened the typescript type-level vocabulary as a whole and picked tsc's nodes under `type`, with C6's modifiers as refinement axes.

## Open before handoff

Items 1, 3, 4 and 5 are ruled (the user, 2026-12-10). Items 2 and 6 close by the user's "Eligibility, then the AST", through design's census the same day: codegen's `readVocabularySource` over master's vocabulary, 648 kinds and 513 slot types that name one exact kind. Eligibility is drawn at the grammar productions, as the variance scope draws it. Item 7 is ruled too: the user approved § D's slot names ("Approve all (Recommended)").
1. **The parameter `?` is a yes/no modifier in `$modifiers`** (the user, 2026-12-10: "$modifiers (Recommended)", replacing the 12-09 "Path"). An optional parameter stands wherever a parameter does, so `function f(x?: number)` reads `declaration.parameter` with `optional`, and typescript's `exclusions:` refuses its initializer (TS1015).
2. **Paths that only narrow their own slots.** Three move to `$modifiers`, with their narrowing moving to their feature or their grammar's `exclusions:` (the user, 2026-12-10, by "Eligibility, then the AST": tsc keeps each as a token on one node, its `exclamationToken`, `questionToken` and `asteriskToken`):
   - `declaration.variable.definite`: its name an identifier, its type required, no initializer;
   - `element.tuple.member.optional`: its name admits no rest pattern;
   - `expression.yield.delegate`: it requires its operand.

   The census closes the rest. Of 79 paths that narrow their own slots and add none, all stay but two:
   - They stay by eligibility (22 that a slot type names exactly), by a node of their own in the compiler AST (NamedTupleMember, TemplateLiteralTypeSpan, NonNullExpression, the comprehensions), as exclusive values (operators; comment, enum-member and call forms; literal values), or as forms (`expression.call.construct.bare`, the bindings spec §3.3).
   - `.signature.abstract` stays a kind by eligibility: typescript's grammar reaches `abstract_method_signature` only from `class_body_member_declaration`, never from `object_type_content`, which holds `method_signature` (checked in `grammar.json`). A2 stands.
   - `declaration.module.external` folds into `declaration.module`. The same three rules admit `module` and `internal_module` (checked), tsc reads both as one `ModuleDeclaration`, and its `name`, an identifier or a string, says which. Typescript's claim `(module) @declaration.module.external` also takes `module A.B {}`, which tsc reads as a namespace, so the claim changes. Not checked: the builder routing a string name to `module`.
   - `declaration.extension.conformance` folds into `declaration.extension`. Rust claims it through the synonym `impl`, `(impl_item_body trait_clause: …) @declaration.impl.conformance`, which C17 builds on. No grammar production tells a trait impl from an inherent one: `trait_clause` is an optional field of `impl_item_body`, and rustc's `Impl.of_trait` and syn's `ItemImpl.trait_` keep the trait as an optional field. So rust's claim and C17's negative impl read `declaration.impl` with `implements` (and `negative`), and the path leaves rust's API: an API row at the merge.
   - H16 leaves rust's `&pat` at `pattern.reference.value` (claimed today), where §3.3 names it `pattern.reference`, so `.value` moves up.

   Each is an API row in the renames PR.
3. **The getter and the setter stay kinds** (the user, 2026-12-10: "Eligibility, then the AST (Recommended)"; the bindings spec §3.3). Where a fact changes no slot's admission, the compiler AST decides, and tsc and Roslyn give each a node. A1 and A2 stand as ruled on 12-08.
4. **The private name keeps both spellings** (the user, 2026-12-10: "Keep both (Recommended)"): the declarations take the access level `private_name` in their path (O1), and a member access (`this.#x`) keeps the modifier `privateName` in `$modifiers`.
5. **CLAUDE.md** says "a path holds slots, options (a slot bound to a preference) and modifiers" (the user, 2026-12-10: "Say 'modifiers' (Recommended)"), where it said "flags".
6. **The operator census.** None of the 87 operator-area paths changes its parent's eligibility: no slot type names an operator value exactly, and the comparison chain's `comparators` names every comparator through its `Any`. The exception is `pattern.rest.map`, a kind by eligibility once python's grammar reads CPython's: its productions admit `*rest` only in a sequence pattern and `**rest` only in a mapping pattern. Sittir's grammar admits both in both today, since `splat_pattern` is reached from `_simple_pattern` and from `dict_pattern_elements` (checked), so that variance is a grammar patch in the renames PR. `pattern.map.elements` and `pattern.list.elements`, typed `unknown` today, gain their types there.
7. **The role names of § D are approved** (the user, 2026-12-10: "Approve all (Recommended)", for D2–D12 and D20). Sittir-brainstorm proposed them from the census, D1's `callee` excepted, which the user picked. Each is an API row. The import and export rows follow the standard the user approved (the bindings spec §3.6; § D, Review).

The C# pass (2026-12-03) settled the two held rows: H17 is `pattern.expression.call.construct`, and C3's member is `resources`.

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
| V1 | typescript | G15: `type.object` requires `opening` and `closing` today. Its grammar edit lands after the branch rebases onto alias identity (2026-12-05) |
| Y7 | rust | J1: `path`. Ruled with C7 (the user, 2026-12-07): rust's input reads `tokens` and `value`. `arguments` is the parsed argument list the other languages hold |
| C7 | typescript, python | Y7, J1: one shared attribute shape (the user, 2026-12-07, "B: a name wherever there is one"). It reads `attribute{path, arguments?}`, or `{expression}` where the content is no name. `vocabulary-features --check` refused `arguments` on `attribute` while typescript's `attribute.call` declared its own. C7's end state removes the three `attribute.*` kinds (engine-api, 2026-12-04), and python's decorators join it |
| H17 | python, rust | J36: `arguments`. It moves whole, its path included: moving only its members would respell rust's `pattern.struct.tuple` twice. `pattern.struct.field` keeps its path until H15 |
| X7 | python (slot types only; no read changes kind) | E8, O10: `type.expression.unary.underlying` and `type.expression.collection.map` make `type.expression` a namespace, and `vocabulary-features --write` refuses it while python-type-forms declares `type.expression` an alias (engine-api, Task 3) |
| V5 | typescript | none: it rides with C4, whose `using` claim lets a case clause's `statements` hold a bare `declaration.variable`, which tsc rejects (TS1547, TS1548); an import or export there too (TS1184, TS1232) |
| V6 | typescript | none: it follows V5, for the rest of what tsc refuses where upstream's `statement` or `export` holds a declaration (TS1156, TS1235, TS1184, TS1232, TS1344, TS1491, TS1495), and an empty `if` body (TS1313) |
| V7 | typescript | none: it follows V6, whose label refusal leaves `L: function g() {}` and `L: class C {}` parsing as expression statements (TS1344). The expression statement's start also refuses `function () {}`, `class {}` and an object at every site (TS1003, TS1211, TS1005) |
| V8 | typescript | none: it follows V7, for the declarations tsc refuses after `declare` (TS1183, TS1040, TS1221, TS1079, TS1030, TS1491, TS1495), `export declare …` included |
| V9 | typescript | none: it follows V8, whose reauthoring of `ambient_declaration` it extends. Flow's `declare module.exports: T` goes (TS1005), with `declaration.module_property` |
| V10 | typescript | none: it follows V9. An ambient body holds declarations only (TS1036, TS1183, TS1221, TS1545, TS1546, TS1038) |
| V11 | typescript | none: it follows V10. `module` takes only a string name (TS1540) |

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
| N3 | python `statement.exec` | `exec code in g, l` | `inClauses` → `globals?`, `locals?` (py2 ast `Exec{body, globals, locals}`; ruled (a)) | grammar: `exec_statement` member 2 becomes `optional(seq('in', field('globals', $.expression), optional(seq(',', field('locals', $.expression)))))`, in place of `field('in_clause')`. The py2 grammar allows at most two, so this is also a variance patch |
| N4 | python `statement.print` | `print a, b,` | `trailingComma` → `suppressNewline`; `arguments` stays (the user, 2026-12-10: "Keep `arguments`": a binding's name reaches the field, and `print_statement_plain` reads as a list, so `values` collides with the array's `values`) | bindings lines 117 and 121: `"," @trailingComma .` → `"," @suppressNewline .` |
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
| N29 | ts `declaration.member.property` | `accessor x = 1` | the layer's `accessor` field is unread, and the census reports it → the field goes, since the claim states the fact (r5): `accessor x` reads `declaration.member.property`, a plain `x` reads `declaration.member.field`, and the portable path builds only the accessor arm (`map.ts`: `TSKindId.PublicFieldDefinitionAccessor`). The spec's feature table gives `accessors` typescript's auto-accessor; tsc keeps it as its own type (`AutoAccessorPropertyDeclaration`), and TC39 gives a decorator on it the kind `"accessor"` | grammar line 868: `field('accessor', 'accessor')` becomes `'accessor'`, and the `accessor` variant still names the arm. **Expected:** the generated diff is typescript's accessor arm only |

### U: one meaning, one name

| # | path | today → after | edit |
|---|---|---|---|
| U1 | `type.array` | ts `type` → `element` (rust's word; syn `elem`, tsc `elementType`) | `(array_type (_) @element)` |
| U2 | `type.generic` | rust `type` → `name` | `(generic_type type: (_) @name)`; the turbofish form's too |
| U3 | `type.tuple` | rust `types`, ts `tupleTypeMembers` → `elements` | each grammar's capture |
| U4 | an import's local name | `alias` → `rename` on ts `clause.import.specifier`, `clause.export.specifier` and rust `statement.import.package` | none: superseded by D13 and D14, whose `alias` → `name` follows the bindings spec §3.6 rule 4 (a rename is its form with `name` set) |
| U5 | ts class field `?`/`!` | `optionality` goes, and the field's `?` and `!` move from the flags `optional` and `definite` (lines 102–103) into its path, `declaration.member.field.optional` and `.definite`, two values that exclude each other, written before the access level as the receiver is (the user, 2026-12-09: "Field `?` / `!` as paths"; § O) | grammar: the layer's `'4/0': field('optionality')` goes. The `'optionality:/before'` preference (line 167) is keyed by the tokens instead. ts bindings: lines 102–103's captures become claims of `.optional` and `.definite`, each pinning its token. The vocabulary: the field's `optional` and `definite` `Flag` declarations go, and `optional-members` and `non-null-assertions` declare the two paths; typescript's `exclusions:` refuses `.definite`'s initializer (TS1263) |

### C: nesting the compiler doesn't have

| # | grammar, source | today → after | edit |
|---|---|---|---|
| C1 | all three; py `if a: … elif b: … else: …`; py `for … else:`, `while … else:`, `try … else:` | `clause.else`, `clause.elif` and the else-if path go. `statement.if{condition, statements, alternative?: [statement]}`, where an else-if is `[statement.if]` (ast `If{orelse}`). Rust's else block keeps its value: `alternative` holds rust's block claim or the `if` (syn `else_branch: Box<Expr>`). Python's `for`, `while` and `try` `else` take the same shape, `alternative?: [statement]`: ast's `For`, `While` and `Try` hold `orelse` as a statement list (the user, 2026-12-04). Not checked: the path rust's `block` claims | ts: `(if_statement alternative: (else_clause body: (statement_block statements: (_) @alternative)))` `(… body: (if_statement) @alternative)`, the else-if, and `(… body: (_) @alternative)` for any other bare statement. The spec rules the build: a form holding one node beside a form holding a list is read only and builds through the block form, braced, except for an `else` holding one `if`; and `buildsOnlyItem` seats only the kinds its capture names. So the else-if line is the only-item route, seating `if_statement` alone. The `(_)` route is read only, and it excludes its sibling routes' kinds (`statement_block`, `if_statement`), as a slot route does, so no node is read through two routes. The user chose this on 2026-12-05 ("Follow the spec"), a narrow tooling exception in its own red-first commit after the renames commit: nested routes take the slot routes' sibling-kind exclusion. Before it, `(_)` seated every one-item list, and an `else` holding one plain statement built bare. Now `else y();` reads `[y()]` and builds `else { y(); }`, and an `else if` builds bare. An `if` with no else read `alternative: []` and built `else {}`. The user ruled a read fix on 2026-12-05, a narrow tooling exception in its own commit after the renames commit (brainstorm's order, 2026-12-05): a list member whose holder node is absent reads as absent, in a list slot one of whose routes is stamped `emptyContainer` (the user narrowed it, 2026-12-06: "Container slots only"). So `if (a) {}` reads no `alternative`, `if (a) {} else {}` still reads `[]` and keeps its else, and `f()` still reads `typeArguments: []`. Applied to every list slot, the read broke 11 tests that pin `[]` for a list slot no stamped route reaches, parsed and built alike (engine-api's count). Rust: lines 263–266 move onto `if_expression`. Python: grammar member edits that right-nest `elif_clause` (see below); then `(elif_clause) @statement.if`, and else bodies are captured into `alternative`. Python's loop and `try`: `for_statement`'s, `while_statement`'s and line 68's `alternative` capture the else body's statements the same way, and lines 113–116 go. Rust's two routes each hold one node, and python's `elif` route holds one beside its list routes. So `alternative` builds through the only-item build: a one-item list goes through the route its item's kind takes, and any other length is refused where no route holds the list. The user approved it on 2026-12-05 as a narrow tooling exception, in its own commit, red-first, after the renames commit. It clears rust's `statement.if` unfit row and python's four emit type errors, where the only item's test was typed from the raw input, not from the item function's type. Python's `if_statement` and `elif_clause` share `statement.if`, and each is admitted at more than one holder slot, so a standalone build of `statement.if` had no root arm and refused. The user approved the fix on 2026-12-05, a narrow tooling exception in its own red-first commit after the renames commit: an arm admitted only in slots of its own path's kinds (`elif_clause`, only in `alternative`) is no root candidate, and the arm left over is the root. No other grammar has such an arm (design's census, 2026-12-05; arms reached only through a hidden helper not checked). Its red tests are python's `empty-suite-builds` `statement.if` rows and the if/elif/else rebuild |
| C2 | ts, py `try … finally` | `clause.finally` goes; `finalizer: [statement]` (tsc `finallyBlock`, ast `finalbody`) | ts `(try_statement finalizer: (finally_clause body: (statement_block statements: (_) @finalizer)))`; python line 68 and lines 124–127 the same way |
| C3 | py `with open(f) as fh:` | `statement.resource{resources: [element.resource{value, target?}], statements}` (ast `withitem{context_expr, optional_vars}`; `resources` is the member in every language, by the C# pass, 2026-12-03). The parenthesized form is the `with_clause` variant preference (`bare` by default, `paren`; grammar lines 507–510) | drop the `clause.resource` and `clause.resource.item` claims (lines 133–134); `(with_statement (with_clause with_items: (_) @resources))`, `(with_item) @element.resource`, line 136's `@name` → `@target` |
| C4 | ts `for (const k of m)` | `header` → `target`, `iterable`. `target` holds `declaration.variable.constant{…}` when the header declares, as the counted loop's initializer reads (lines 124–125), and the pattern otherwise. `for…in` is refinement `statement.loop.for_each.enumerate` (ruled; the ECMAScript spec's iteration kind), and `for…of` stays `statement.loop.for_each` | grammar: the layer's `for_in_statement: { 2: field('header') }` goes. Upstream puts a declaring head's `kind` and `left` straight on `for_in_statement`, so no node holds `const k` to read as `target` (engine-api's probe, 2026-12-04). So `_for_header`'s three declaring arms (`var`, `let`/`const`, `using`) become one visible rule, `for_declaration` (named for ECMA-262's ForDeclaration), a `vocabulary(...)` rule referenced from those arms, the same mechanism as C18's `constant_case_label`. Its arms are `copy.base` of enrich's three arm mints (`for_header_arm1..3`). A plain `copy('_for_header', '1/N')` reads the edited body, where those arms are already the reference, so it would be circular. The layer's `terminator` field, its `automatic_semicolon` alias, and the terminator preferences move onto the copies, and `_for_header` keeps none of them. The arms are copied, not respelled, so what parses is unchanged (engine-api, 2026-12-05), except `var`'s initializer, below. One `seq(kind, left)` would be ambiguous across the arms, and merging them would accept `for (let x = 1 of y)` (engine-api, 2026-12-04). It's a typescript parse change, an API row. Bindings: line 211 goes. `for_declaration` (or enrich's variants of it) takes the counted loop's declaration claims by `kind` (`.constant`, `.reassignable`, `.reassignable.function_scoped`, and `declaration.variable` for `using`). Both head forms sit in one `left` field, `choice(field('left', <the non-declaring arm>), field('left', $.for_declaration))` (ESTree's ForInStatement.left), so `(for_in_statement left: (_) @target)` is `target`'s one route, and the build picks by kind in one seat. Two forms each routing `target` are the build's "builds target through more than one form" refusal (engine-api's regen, 2026-12-05). `(for_in_statement right: (_) @iterable)`. Each copy's binding is a visible rule, `for_binding` (named for ECMA-262's ForBinding), a `vocabulary(...)` rule holding the copies' `name` field: an identifier, `of`, or a destructuring pattern. Its content is `copy.base('for_header_arm2', { path: '1/0', name: '_for_binding_name' })`, the spec's `name` option, named as enrich names a field's content (`_<rule>_<field>`). So its public enum is `ForBindingNameKind`, where the default part-copy name gave `ForHeaderArm210ForBindingKind`, the path's digits included (design, 2026-12-05). The grammars hold two part copies, both typescript's, and only this one reached a public name: the setter parameter's `copy('pattern', '0')` reaches only an underscored kind-id member and keeps its name. It's claimed as the declarators are (lines 127 and 130): `(for_binding) @declaration.variable`, a pattern name `@declaration.variable.pattern`, and `(for_declaration_<kind> (for_binding) @declarators)`. So `for (const [a] of m)` reads `declaration.variable.constant{declarators: [declaration.variable.pattern{name}]}`, as `const [a] = m;` and the counted loop's `for (const [a] = m;;)` read, and as tsc's VariableDeclarationList holds it. `.constant` and `.reassignable` require `declarators`, which a `name` route on the for-declaration left unread. On the three for-declaration kinds, `declarators` holds one node, where every other holder's is a list, and the accessor-class check counts that. The user granted typescript's ceiling 0 → 1 on 2026-12-05. A list would accept `for (let a, b of c)`, which tsc rejects (TS1091, TS1188), and the check's node-pair exemption doesn't fit, since the held node is a binding, not a declarator. The hoist census's typescript pin moves 102 → 105, three API rows the user approved the same day: each for-declaration kind's `declarators` reads through `for_binding`, which holds one field, to its `name`. The four `declaration.variable.name` pattern rows didn't clear: they moved to `portable-emit-unplaced-path`, which went 5 → 9, over its ceiling. The base path's `name` read type still admits `pattern.list` and `pattern.object`, though every pattern name now reads as `.pattern`. At the base, the for kinds' `@name` route hid that. The user ruled on 2026-12-05 that a base path's read type leaves out what a refinement's selector takes from the same kind, so `declaration.variable`'s `name` reads `identifier`. It changes types only, at no run-time cost, and it's a narrow tooling exception in its own red-first commit after the `for_binding` commit. Engine-api confirms the cause first, and another cause is a stop. Not checked: that `unplaced-path` returns to 5. `declaration.variable.pattern` also lost its root build (true → false): two arms fit it, `variable_declarator_plain` and `for_binding`, and no splitter picks one. Python's root rule doesn't decide it. The user ruled the same day that the arm whose slots include the others' builds at root, a narrow tooling exception in the portable build table's shared-arm recovery, in its own red-first commit after the `for_binding` commit. `variable_declarator_plain` {`name`, `type?`, `value?`} includes `for_binding` {`name`}, so `declaration.variable.pattern` builds `variable_declarator_plain` at root, as at the base, and both render a pattern's text the same. Bare `declaration.variable` built no root at the base either. Not checked: whether the rule gives it one, which would be an API row. `var`'s copy drops upstream's `optional(_initializer)`, its member 2, with `blank()` (the user, 2026-12-05). The cause is `accepts-invalid-syntax`: upstream accepts `for (var x = 1 in y) {}` and `for (var x = 1 of y) {}`, which tsc 6.0.3 rejects (TS1189, also in JavaScript files; TS1190). ECMA-262 admits the `in` form only in Annex B's sloppy-mode scripts. A `vocabulary` rule declares that what parses is unchanged, so the cause sits on `_for_header`. It's reauthored `accepts-invalid-syntax` with those two witnesses (kind `for_in_statement`) and its current edit as the body, as `for_statement`'s is. The drop also removes the parser conflict the `for_binding` node added, between `variable_declarator_plain` and the binding copy, which forked every `for (var i = 0; …)` until its `;`. If tree-sitter still needs that conflict, that's a stop. No typescript corpus entry has an initialized for-in head (checked). API row: `for_declaration_var_kind` loses `value`. If the per-value raw-arm count falls (66 → 65, `value` on the var kind), its ceiling lowers with it; not checked. The drop, the accessor grant and the hoist pin land in the `for_binding` commit. `for (using [a] of b) {}` stays misread, upstream's variance: JavaScript reads that head as the subscript target `using[a]`, as statement-level `using [a] = 1;` reads, but ECMA-262's `using` takes ForBinding without its pattern, and a tree-sitter grammar would need a second binding rule for that. `using` and `await using` read as the bindings spec's binding flags, `disposable` and `async` (its flag rule 1; tsc's `Using` and `AwaitUsing` flags), which `DisposableDeclarations` declares on `declaration.variable`, as tsc's flags hold it (`AwaitUsing = Const | Using`, so an `await using` binding is disposable too). The flags sit on the tokens that say them. The user's word on 2026-12-05 was "Reshape: optional await, using": in `using_declaration`, the using copy and `for_initializer`'s `using` arm, `kind`'s `choice('using', seq('await', 'using'))` becomes `seq(optional('await'), 'using')`. That's the same language and the same tokens, with `"using" @disposable` always present and `"await" @async` a presence flag, as `for_in_statement`'s `await` reads. Captures on the one `kind` field had set one slot from both flags, so `await using` read `[async]` and every build put two values in one slot (engine-api's regen, 2026-12-05). The `kind` field and enrich's `using_declaration_arm` go, a recorded variance from upstream's field shape. The user dropped the plain/await split the same day ("Drop the plain/await split"): `refine(USING_FORMS)` on `using_declaration` and on the using copy goes, with `USING_FORMS`, and the flags carry the form. Statement-level `using_declaration` and `for_initializer`'s `using` arm take the copy's claim, `@declaration.variable` with their `variable_declarator`s as `@declarators` and the same two flag captures. No grammar claims them today. So `using x` reads `[disposable]`, and `await using x` reads `[disposable, async]`. API rows: `usingDeclaration.plain`/`.await` and `forDeclarationUsingKind.plain`/`.await` go; the three kinds' low-level `kind: 'using' | 'await using'` becomes `disposable` and `async?`; the `usingDeclarationArm` kind and builder go; `declaration.variable` gains `disposable` and `async`; and `using_declaration` and `for_initializer`'s `using` arm gain their claims. Placement: in the renames commit if it isn't made yet; otherwise its own commit right after it, lowering the `kind` rise. Engine-api's red tests pin `await using`'s two flags and the always-present spelled flag. `_for_header` keeps no variant marks: the declaring arms' marks move onto `for_declaration`'s copies, and the non-declaring arm's `variant('lhs')` goes, so no one-member `for_header_lhs` node wraps `left`. If enrich still mints one, that's stop 2. Enrich no longer mints the `for_header` variants, so `left`, `operator` and `right` sit on `for_in_statement` and `.enumerate` is `((for_in_statement operator: "in") …)`. Each removed `forHeader*` kind and builder is an API row. `ForInHeaders` held only `header`. Only JavaScript holds `for…in`, the matrix's paper languages counted, so the refinement is area content (the spec's contract and area features): `ForInHeaders` becomes `JavaScriptStatements`, typescript's area feature for statements, holding `statement.loop.for_each.enumerate`. A feature rename is an API row |
| C5 | ts `<T = {}>` | `default: clause.default{type}` → `default: <type>` (tsc `TypeParameter{default}`) | `(type_parameter default: (default_type (_) @default))`; line 296 goes |
| C6 | ts `{ -readonly [K in keyof T as N]-?: T[K] }` | `type.object{members: [signature.index.mapped{…clause.mapped_type…}]}` → `type.mapped{typeParameter: type.declaration.type_parameter{name: K, bounds: keyof T}, nameType?: N, type: T[K]}` (tsc `MappedTypeNode{typeParameter, nameType, type}`, whose `typeParameter` is a `TypeParameterDeclaration`; the user, 2026-12-10: "tsc's typeParameter"). `K` declares at H10's path, in the type sub-grammar's mirror (D23). Its two modifiers are refinement axes, named for the result: `.readonly` (`readonly`, `+readonly`) or `.mutable` (`-readonly`); then `.optional` (`?:`, `+?:`) or `.required` (`-?:`); absent means keep. So the source is `type.mapped.mutable.required`. The explicit `+` is a preference. `declaration.member.signature.index.mapped`, `clause.mapped_type` and the index signature's `sign` go | claims on `index_signature_mapped_type_clause`, pinned by its fields (node-types): `sign: "-" readonly: _` → `.mutable`, `readonly: _` → `.readonly`, `type: (omitting_type_annotation)` → `.required`, `type: [(opting_type_annotation) (adding_type_annotation)]` → `.optional`. The combinations are written out, as rust's visibility chains are. Grammar: `mapped_type_clause` holds `name`, `in` and `type` as siblings of `alias`, with no node for the type parameter, so the layer reauthors it (cause `semantic-gap`, witness `{ [K in keyof T]: T[K] }`) to hold the first three as one node in a field `type_parameter`; that node's kind name follows the layer's convention and isn't chosen here. The node claims `type.declaration.type_parameter`, with `name` captured `@name` and `type` `@bounds`; the mapped type captures it `@typeParameter`, `alias` `@nameType`, and the annotation's type `@type`. The mapped object is a kind of its own, not a container: a container is kind-wide (every `object_type` would unwrap), and `object_type` is claimed `type.object` (design, 2026-12-11; brainstorm agreed). So the layer gives `{ <mapped member> }` an arm of its own, and the mapped member leaves `object_type`'s members (cause `accepts-invalid-syntax`, witnessed by TS7061: tsc 7.1 refuses a member on either side of a mapped member, and a `,` after it, TS1005) |
| C7 | ts `@a.b`, `@f(x)`, `@f<T>(x)`, `@(g)`, `@(a[0])`; py `@property`, `@app.route("/")`, `@buttons[0].clicked` | ts: `attribute.member`, `.call` and `.parenthesized`, held in `decorators` → `attributes: [attribute]` (the user, 2026-12-07: "B: a name wherever there is one"). The split is ECMA-262's: DecoratorMemberExpression and DecoratorCallExpression read a name, and DecoratorParenthesizedExpression reads an expression. `@a.b` reads `attribute{path: identifier.qualified{qualifier: a, name: b}}`, `@f(x)` reads `attribute{path: f, arguments: [x]}`, `@f<T>(x)` adds `typeArguments: [T]`, and `@(g)` reads `attribute{expression: g}`; a built `expression` writes the parenthesized form. Py: `decorators: [expression]` → `attributes: [attribute]`. `@property` reads `attribute{path: identifier.qualified{name: property}}` (`dotted_name` reads `identifier.dotted`, `identifier.qualified`'s synonym, as python's imports read it). `@app.route("/")` reads `attribute{path, arguments: ["/"]}`, and `@buttons[0].clicked` reads `attribute{expression: expression.member{…}}`. The three `attribute.*` kinds and `V.Attribute.AnyWithExpression<G>` go. No decorator kind claims an expression path, so the `portable-emit-unplaced-arm` rows this row's expression-path version raised don't arise (not rerun). Not checked: whether python builds typescript's `attribute{path: identifier}` into its `dotted_name` path | **Typescript grammar:** `decorator_parenthesized_expression` is reauthored `reauthored('misreads-valid-syntax', ['@(a[0]) class C {}', '@(a ?? b) class C {}'], seq('(', field('expression', $._expressions), ')'))`, and the layer's `decorator_parenthesized_expression: { 1: field('expression') }` goes with it. ECMA-262's DecoratorParenthesizedExpression is `( Expression )`, and tsc parses any expression there; upstream admits only a name, a member or a call. **Typescript bindings** (lines at 62b46151c): lines 435–437 and 543 go. Add `(decorator) @attribute`; `(decorator expression: (identifier) @path)`; `(decorator expression: (decorator_member_expression) @path)`; `(decorator expression: (decorator_call_expression function: (_) @path))`, `(decorator expression: (decorator_call_expression type_arguments: (_) @typeArguments))` and `(decorator expression: (decorator_call_expression arguments: (arguments (_) @arguments)))`, which read the call node through; `(decorator expression: (decorator_parenthesized_expression expression: (_) @expression))`; and `(decorator_member_expression) @identifier.qualified` with `(decorator_member_expression object: (_) @qualifier property: (_) @name)`. Line 117's `@decorators` becomes `@attributes`. Every other holder of the `decorator` field captures `(<holder> decorator: (_) @attributes)`: `abstract_class_declaration`, `class`, `class_declaration`, `export_statement_default_declaration`, `optional_parameter`, `public_field_definition_accessor`, `public_field_definition_plain`, `receiver_parameter_declaration`, `required_parameter` and `setter_parameter` (node types at 62b46151c). If the inventory asks, `decorator_call_expression` is listed under `unclaimed`, read through by `decorator`. **Python grammar:** member 1 of `decorator` becomes `choice(seq(field('path', $.dotted_name), optional(field('arguments', $.argument_list))), field('expression', $.expression))` (the user, 2026-12-07), in place of enrich's `expression` field. `@` is member 0, and the layer's `newline` is member 2. The name form is preferred by `prec.dynamic` on its arm, with `decorator`'s conflict in the layer's `conflicts` if `tree-sitter generate` asks for one. A static precedence would refuse `@a.b[0]`, and a refused witness is stop 8. The name form's witnesses are `@a`, `@a.b`, `@a.b(x)` and `@a.b(x=1, *y)`. The expression form's are `@a.b[0]`, `@a(x).b`, `@a(x)(y)`, `@a(x for x in y)`, `@(a)` and `@a if b else c` (PEP 614). The Go/Java plan's Task 6 Step 1c measures the fork. **Python bindings:** line 361 goes. Add `(decorator) @attribute`, `(decorator path: (_) @path)`, `(decorator arguments: (argument_list (_) @arguments))` and `(decorator expression: (_) @expression)`; line 34's `@decorators` becomes `@attributes`. **Python's facts** (lines 25–29) keep their meaning only with a field's absence tested at the decorator. Lines 25, 27 and 28 become `(decorator !arguments path: (dotted_name !qualifier name: (identifier) @_fact))`. Line 26 becomes `(decorator !arguments path: (dotted_name qualifier: (qualified_identifier !qualifier name: (identifier) @_object) name: (identifier) @_fact))`, and line 29 the same with `@_module`. The pinned reader refused a negated field at a predicate's site (`read.test.ts`, "a negated field on a predicate's site"). Without the absence tests, `@x.staticmethod`, `@foo.override` and `@Base.x.setter` would read as the facts and rebuild as `@staticmethod`, `@override` and `@x.setter`, which changes the program. **Predecessor:** the rule-library plan's tooling item 23 (the user, 2026-12-07, "Allow negated fields"). Under it, a placement keeps a negated field at a predicate's site, and the spelled item leaves that member out. It lands in its own red-first commit before C7's, and C7, Y7 and J1 follow it. Its success-path cost is one field-presence test per decorator a fact pattern reaches, at read; a build costs nothing more. **Vocabulary:** the Go/Java plan's § E10's features: one shared attribute shape. **Tests** (Task 4 Step 1): every source above, `@x.staticmethod` staying in `attributes` while `@staticmethod` reads `.static`, and `@Base.x.setter` staying a method |
| C8 | ts `import x = require('y')`; `import 'y'` | `fromClause: clause.import.require{name, source}` → `statement.import.alias{name, source}` (ruled); `import x = A.B` stays `{name, value}`. A bare import is `statement.import{source}` | grammar: the layer's `field('from_clause')` (line 439) becomes `field('module_specifier')` (tsc's word). The require arm claims `statement.import.alias`, and `source` is captured through each arm |
| C9 | ts `with { type: 'json' }` | `object` → `elements: [element.pair{key, value}]` (tsc `ImportAttributes{elements}`) | `(import_attribute object: (object (_) @elements))` |
| C10 | python `case 1 \| 2`; ts `A \| B \| C`, `A & B & C`; rust `1 \| 2 \| 3` | `pattern.or{left, right}` → `pattern.or{patterns}` (ast `MatchOr{patterns}`; syn `PatOr{cases}`, checked; rustc_ast's shape not checked). `type.union{left, right}` and `type.intersection{left, right}` → `{types}` (tsc `UnionType{types}`, probed). Rust's `clause.let.chain` stays binary: syn reads a let chain as `ExprLet` leaves in nested binary `&&` (checked; rustc_ast's shape not checked) | python: the layer's `union_pattern` pair edit (line 497) goes, since upstream is n-ary, and `(union_pattern (_) @patterns)`. ts `union_type`, `intersection_type` and rust `or_pattern`: each is reauthored flat as two forms of its one kind, as `reauthored('misreads-valid-syntax', <witnesses>, …)`. `prefix`, `seq('\|', x, repeat(seq('\|', x)))`, has the leading operator and one operand or more. `plain`, the default (`variant('plain', { default: true })`, as the layers name a default form), `seq(x, repeat1(seq('\|', x)))`, has none and two or more. Both corpora hold a leading operator (rust's "Captured patterns", typescript's "Flow Union types"). tsc reads it as a `UnionType` even with one constituent, and syn records it (`PatOr{leading_vert, cases}`). So the form is kept, and a build takes `plain` unless only `prefix` admits, with one operand (engine-api's census, 2026-12-04). A witness's `read` names the kind itself, since tree-sitter nests the kind where the compiler lists. The witness judge refused `read` equal to `kind` (engine-api's stop 8), and the user ruled (A) on 2026-12-04: the judge fix rides the rule-library branch in its own commit before C10's. Gen's judge checks it structurally: the authored rule derives the witness form as one node of the kind, and upstream's rule derives it only by nesting the kind. `misreadFacts` checks the count: over the witness text, upstream's nodes of the kind outnumber the branch's. Each reauthor is witnessed by a three-operand `plain` source and a two-operand `prefix` source, since `A \| B` is one node in both parses. Their layer edits (`left`/`right`, and rust's `binary` variant) go; rust's `prefix` keeps its name. Then `(union_type (_) @types)` and the like. A generate conflict is stop 8 |
| C11 | rust `<T>::f`, `<T as Tr>::f` | `type.bracketed` goes; `type.qualified{type, trait?}` (syn `QSelf`) | `(bracketed_type) @type.qualified`, `(bracketed_type type: (qualified_type type: (_) @type))`, `(bracketed_type type: (qualified_type alias: (_) @trait))`, `(bracketed_type type: (_) @type)`. The deeper pattern must win, as `else_clause`'s lines rely on (stop 3). `(qualified_type) @type.qualified` goes |
| C12 | ts `asserts x is string` | `predicate.asserts{value: predicate{…}}` → `type.predicate{name, type?, asserts}` (tsc `TypePredicate{assertsModifier, parameterName, type}`) | grammar: the layer's `asserts: { 1: field('value') }` goes. `(asserts) @type.predicate` with the inner predicate's captures; `"asserts" @asserts`; line 472's path goes |
| C13 | ts `declare function f(): void` | `declaration.ambient{body}` → the declaration, flag `ambient` | `(ambient_declaration "declare" @ambient (_) @element)`, the container pattern `attributed_type_parameter` uses (rust line 212). Lines 147–148's claim goes. `ambient_declaration_module` keeps its claim. `_global` had none: `declare global {}` read `declaration.ambient{body: statement.block}` through it. It holds no `name`, so by "Eligibility, then the AST" it is a path of its own, `declaration.module.global{statements}`, with `ambient` from the container (tsc: a ModuleDeclaration with GlobalAugmentation; design, 2026-12-11, brainstorm agreed); an API row. `ambient` is declared where the container's elements are claimed: `declaration.variable` and each `declaration.type.*` path. Interface's pinned claim gains a plain one beside it, so its base path is `declaration.type.interface`, not the namespace `declaration.type`; an API row. Two grammar patches, `accepts-invalid-syntax` on tsc 7.1's refusals: `export default` takes only a function, class or interface (TS1109, TS1005), since while it took an ambient declaration the container gave its slot two routes to one landing; and `ambient_declaration` takes no second `declare` (TS1030), since an element set holding the container itself kept it from unwrapping |
| C14 | py `def f(a, b: int, c=1, d: int = 2)` | `.typed`, `.defaulted`, `.typed_default` → `declaration.parameter{name, type?, default?}` (ast `arg{arg, annotation}`) | lines 35–37 claim `declaration.parameter`, with `@name`, `@type`, `@default` |
| C16 | py `except* E:` | each handler's `group` → flag `group` on `statement.try` (ast `TryStar`). Ruled: if Task 1 Step 2 finds no build that sets each handler's `*` from the try's flag, it stays a flag per handler | `(try_statement (except_clause group: _ @group))` |
| C17 | rust `impl !Send for X {}` | `traitClause` (unfit) → `implements`, flag `negative` | grammar: the layer's `trait_clause` field becomes `trait` (syn `ItemImpl.trait_`). Bindings: line 55 follows; the conformance fold (item 2) claims `(impl_item_body) @declaration.impl` with `(impl_item_body trait: (impl_item_positive_clause trait: (_) @implements))`. The negative impl reads with the kind-tested flag `(impl_item_body trait: (impl_item_negative_clause) @negative)` and `implements` through the negative clause, once the tooling PR's item 6 lets a flag pick the form a build takes: the clause's `!` is a fixed token no slot holds (`portable-flag-untestable`), and both clause forms take `implements`. Until then the negative impl stays unread, as at the base. The two clause arms stay, as the user ruled on 2026-09-02 |
| C18 | ts `case 1: f()`; `case 1: case 2: f()`; `default: g()` | `clause.case.switch{value, statements}`, `clause.case.default{statements}` → every switch statement's case holds its labels (the user, 2026-12-03; the spec's C# entry): `clause.case.switch{labels: [1], statements}`, and `default:` is `clause.case.switch{labels: ["default"], statements}`. A label is the expression, type or pattern itself, and a pattern's guard sits on the case (the user, 2026-12-05). The bindings spec's naming rule 6 flattens a one-slot wrapper whose slot repeats its kind, so `clause.case.label.value{value}` goes. The guard moves onto the case, as javac's `CaseTree.getGuard()` holds it, so `clause.case.label.pattern{pattern, guard?}` goes too. Not checked: C#'s per-label `when` (Roslyn's `CasePatternSwitchLabelSyntax.WhenClause`), which would read each guarded label as its own case, as `case 1: case 2:` reads here. tsc's two `CaseClause`s for `case 1: case 2:` stay two cases, the first with no statements. The vocabulary change lands with this row, on the rule-library branch: `clause.case.switch{labels, statements?}`, with `guard?` the gated member `SwitchPatterns` declares on it, as labeled control flow declares `label?` (the bindings spec §4.4); `clause.case.switch.rule`, whose `body?` JavaStatements declares (javac's `CaseTree.getBody()`); and `clause.case.label.default`. `clause.case` becomes a namespace (§3.3 and §3.4: no kind with `labels` can hold match arms and labels beneath it), `clause.case.switch` takes its new shape, `clause.case.default` goes, and `clause.case.match` stays for match arms (rust's, python's, C#'s switch-expression arms). The Go/Java plan's G19, G20 and J5 use it | grammar: none for a value label. `switch_case`'s `value` field holds one node, an expression or a `sequence_expression` (upstream inlines `_expressions`), so `(switch_case value: (_) @labels)` reads it as a one-item list, and `case a, b:` reads `labels: [expression.sequence{…}]`. The `constant_case_label` rule and the `switch_case` edit go with the `.value` kind, so typescript's case parses as upstream's. Engine-api checks that the parse returns to upstream's; a difference is stop 2. `switch_default`'s `default` token is `alias('default', $.default_case_label)` in a `labels` field (`switch_default: [{ 0: alias('default_case_label') }, { 0: field('labels') }]`), since the model gives a fixed word no slot. That's the spelled-field route Java's `super` takes. Bindings: line 268 stays and line 269 becomes `(switch_default) @clause.case.switch`; `(switch_case value: (_) @labels)`, `(default_case_label) @clause.case.label.default`, `(switch_default labels: (default_case_label) @labels)`. That route read the fixed word's text as the whole member (`labels: "default"`). The user ruled a read fix on 2026-12-05, a narrow tooling exception in its own commit after the renames commit (brainstorm's order, 2026-12-05): a spelled route to a claimed kind reads that kind as it reads everywhere, as a one-item list when the member is a list. The user's answer, the same day, was "A text item": `labels: ["default"]`, read as `statements: ["break"]` reads, built through the item's text switch, with no new read mode. It fixes the Go/Java plan's G20 too; lines 270–271 stay. The `Statement.Switch` interface's `cases` is `V.Clause.Case.Switch<G>[]`, and `labels` admits expressions, types, patterns and `clause.case.label.default`. Each case's `labels` form holds one label, so `labels` builds through C1's only-item build too. The regen found two more defects that the read fix doesn't cover, and the user ruled both on 2026-12-05. Each is its own red-first commit after the renames commit. (a) `clause.case.label.default` builds through its holder: a fixed-word arm with neither a literal nor a builder, as `statement.empty`, `identifier.super` and `identifier.receiver` are. `valueTokensOf` was one predicate for read and build. The user's answer was "Split the check": every fixed-text kind builds as its kind id, a constant, and the read mode stays the namespace's. It clears those three and C18's two. Making the 84 claimed fixed words outside `literal` read as nodes is a read-surface question nobody has brought. (b) The bindings' quoted `"default"` (line 529, `@identifier`) resolved to `default_case_label`, which holds the same text, where it had resolved to the unnamed token. `tokenKindOf` took the one fixed-text kind with that text and now found two, so `export { default as x }` and `import { default as x }` lost the claim. The user's answer was "Follow tree-sitter's rule": a quoted word in a claim resolves only among unnamed tokens. Alias identity over unnamed words is the alias identity plan's next reach |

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

Each removes the arm with a grammar edit: a member-level edit for V1–V4 and V9, copies for V5, V6, V8, V10 and V11, since their arms sit under supertypes, and for V7 sub-supertypes written out in the layer. For V1–V4 a local corpus entry records tsc's refusal, as the `typeof f()` entries at `packages/typescript/grammar.sittir.ts:92–98` do (the layout-table spec, "Where the parser and the language's compiler disagree").

**No API name comes from a hidden copy** (the user, 2026-12-07, "Types too").
- No type, kind-id entry, `is` guard or builder is named after a hidden copy. A slot that holds one is typed as its source narrowed: `_declaration_without_using`'s slot is `Exclude<Declaration, UsingDeclaration>`. This completes the authoring spec §4.1's "a slot that holds a copy takes the copy's own shape".
- **Scope.** The rule covers the hidden supertypes these rows make:
  - V5's `_case_clause_statement` and `_declaration_without_using`;
  - V6's `_single_statement`, `_if_consequence`, `_single_statement_declaration` and `_statement_without_declaration`;
  - V7's two sub-supertypes, written out rather than copied, but held by their slot the same way;
  - V8's `_declaration_after_declare`;
  - V10's four.
- **API rows.** For each one already landed, its type, its kind-id entry and its `is` guard go, an API row each. At the branch head: `TSKindId.CaseClauseStatement = 458`, `DeclarationWithoutUsing = 459`, `IfConsequence = 461` and `SingleStatementDeclaration = 462`, each with its guard. Engine-api implements the rule on the rule-library branch.
- A hidden supertype never shows as a node, so no parsed coordinate carries its id. Its parser id stays, and only the name leaves the generated code (read, not run). For these copies this replaces the 2026-10-19 ruling that kinds.ts covers the whole parser catalog.
- **A copy shown under its source's name** (V10's five visible copies; brainstorm, 2026-12-07, under "Types too"). A parsed coordinate carries the copy's own pre-alias grammar id, as rust's `LetChain = 289` is carried for `_let_chain`. That id resolves to its display kind in the generated id tables and gets no enum member of its own. A regen that names such an id after its copy is a stop.
- **V1:** Flow's `{| a: string |}`. `object_type`'s `flow` arm goes (lines 906–912), and with it the `opening`/`closing` fields (L) and `type.object`'s `opening`, `closing`. `object_type` is already reauthored, under a stale `ambiguity` cause that typescript's `expectDiagnostics` lists as `rule-reauthored-without-cause`. It becomes `reauthored('accepts-invalid-syntax', <the Flow witnesses>, …)`, and that expected diagnostic goes (engine-api, 2026-12-04). With one slot left, `object_type` makes upstream's `interface_body` alias an envelope over `object_type_content`, so the interface's members capture is `body: (interface_body (_)? @members)`. The grammar edit lands after the rule-library branch rebases onto alias identity (2026-12-05). On the branch, `interface_body` then assembles as master's `AssembledAlias`, an alias over an envelope, which `irKeyedNodes` skips, so `build.interfaceBody` and the body's build step are lost. Alias identity classes an alias by its storage and asks its class tests of `storageNodeOf`, skipping only supertype envelopes, so `interface_body` keeps its key through `object_type`. No `irKeyedNodes` change rides the branch. Until the rebase, the renames commit keeps base's `object_type`. Not checked: that V1's `object_type` keeps `ownSurface` after the rebase. Go's `type_constraint` and C#'s `element_binding_expression` are base entries that alias identity's rebase note lists.
- **V2:** Flow's `import typeof`, `import { typeof X }` and `export { typeof X }`. The `typeof` arms of `type_keyword` go; bindings lines 228, 284, 286 and 292 go, with the paths `statement.import.typeof`, `clause.import.specifier.typeof` and `clause.export.specifier.typeof`.
- **V3:** Flow's existential type `*`. `existential_type` leaves the type rules, and `type.existential` goes.
- **V4:** Flow's maybe type `?T`. `flow_maybe_type` leaves the type rules, and `type.maybe` goes.
- **V5:** `using` and `await using` directly in a case or default clause, `case 1: using d = f();`, and an import or export there. Upstream, tree-sitter-javascript 0.25.0 under typescript, admits a `using_declaration` wherever it admits a `statement`, since `declaration` holds it. ECMA-262 refuses it in both clauses with an early error, "It is a Syntax Error if ContainsUsing of StatementList is true", and ContainsUsing reads only the clause's own items, so a `using` inside a block in the clause stays valid. tsc 6.0.3 and 7.1.0-beta reject `case 1: using d = f();` (TS1547) and `default: await using d = f();` (TS1548), and accept `case 1: { using d = f(); }`, `case 1: if (x) { using d = f(); }` and `case 1: let y = 1;` (checked, 2026-12-07). The user's direction, 2026-12-07: "We can tighten the grammar here". An import or export there is the same class of variance (brainstorm, 2026-12-07). ECMA-262's import and export declarations are ModuleItems, never StatementListItems. tsc rejects `case 1: export const y = 1;` (TS1184) and `case 1: import y from 'z';` (TS1232), and the same in a default clause, in every mode V6 names (checked, 2026-12-07). An import alias there, `case 1: import y = N.x;`, is the same class (tsc TS1232; Codex review, 2026-12-08). The clauses' declaration route is its own copy, `_case_clause_declaration`, without `using_declaration` and `import_alias`, since `export import y = N.x;` keeps `import_alias` in `_declaration_without_using`. It rides with C4: C4's claim reads `using_declaration` as a bare `declaration.variable`, so a case's `statements` holds one, and `build-input.portable.test-d.ts` lines 52 and 54 fail at the branch head (engine-api, 2026-12-07).
  - **A copy, not a narrow.** `switch_case` and `switch_default` hold `repeat(statement)`, `statement` holds `declaration`, and `declaration` holds `using_declaration`. `narrow.except(match('using_declaration'))` at the clauses would place `statement`'s and `declaration`'s bodies at each site (the authoring spec §5.1, "Through a supertype"). `declaration`'s body holds `prec('declaration', $.internal_module)`, and a placed body may hold no precedence, so the narrow is `narrow-invalid` (read from §5.1 and `placedAtSite` in `dsl/verbs/narrow.ts`, not run). Narrowing `declaration` in place would change `ambient_declaration` and both default-export forms, which hold it too. So the clauses hold a named copy of `statement` without import and export, whose `declaration` member is a named copy of `declaration` without the arm. Nothing is placed, `declaration`'s precedence stays in its own production, and `statement` and `declaration` don't change.
  - **Grammar,** in `packages/typescript/grammar.sittir.ts`. The production text and the witnesses go beside `USING_ASSIGNMENT_WITNESSES`, the four rules go into `rules:` beside `for_statement`, and `narrow` and `match` join the import from `dsl-authoring.ts`:
    ```ts
    const USING_IN_CASE = 'ECMAScript CaseClause and DefaultClause: the clause\'s own StatementList holds no `using` or `await using` declaration (ContainsUsing, an early error), while a block inside the clause may hold one (tsc TS1547, TS1548)';
    const MODULE_ITEM_IN_CASE = 'ECMAScript CaseClause and DefaultClause: the clause\'s StatementList holds StatementListItems, and an import or an export is a ModuleItem, never one (tsc TS1184, TS1232)';
    const SWITCH_CASE_WITNESSES = [
    	{ text: 'switch (x) { case 1: using d = f(); }\n', form: ['case', { symbol: '_expressions' }, ':', { symbol: 'using_declaration' }], kind: 'switch_case', production: USING_IN_CASE },
    	{ text: 'switch (x) { case 1: export const y = 1; }\n', form: ['case', { symbol: '_expressions' }, ':', { symbol: 'export_statement' }], kind: 'switch_case', production: MODULE_ITEM_IN_CASE },
    	{ text: "switch (x) { case 1: import y from 'z'; }\n", form: ['case', { symbol: '_expressions' }, ':', { symbol: 'import_statement' }], kind: 'switch_case', production: MODULE_ITEM_IN_CASE }
    ] as const;
    const SWITCH_DEFAULT_WITNESSES = [
    	{ text: 'switch (x) { default: await using d = f(); }\n', form: ['default', ':', { symbol: 'using_declaration' }], kind: 'switch_default', production: USING_IN_CASE },
    	{ text: 'switch (x) { default: export const y = 1; }\n', form: ['default', ':', { symbol: 'export_statement' }], kind: 'switch_default', production: MODULE_ITEM_IN_CASE },
    	{ text: "switch (x) { default: import y from 'z'; }\n", form: ['default', ':', { symbol: 'import_statement' }], kind: 'switch_default', production: MODULE_ITEM_IN_CASE }
    ] as const;
    const moduleItems = () => [match('export_statement'), match('import_statement')];

    switch_case: reauthored('accepts-invalid-syntax', SWITCH_CASE_WITNESSES, ($, original) => edit(original, { '3/body:/0': $._case_clause_statement })),
    switch_default: reauthored('accepts-invalid-syntax', SWITCH_DEFAULT_WITNESSES, ($, original) => edit(original, { '2/body:/0': $._case_clause_statement })),
    _case_clause_statement: vocabulary(($) => edit(copy('statement', { name: '_case_clause_statement' }), { 4: $._declaration_without_using, '.': narrow.except(...moduleItems()) })),
    _declaration_without_using: vocabulary(() => edit(copy('declaration', { name: '_declaration_without_using' }), { '.': narrow.except(match('using_declaration')) })),
    ```
    - `3/body:/0` is the item of `switch_case`'s upstream `body` field, its member 3; `switch_default`'s field is its member 2. A path steps into a repeat with `0`, as `object`'s `1/properties:/0/1/0` does. A kind-match, `(statement)`, would pass over the symbol, which sits inside a named field. `4` is `statement`'s `declaration` member, upstream's fifth. All three are read from upstream's `grammar.json`, not run.
    - The edits that already address the clauses keep their paths, since the redefinition changes only the repeat's item: `switch_default`'s two `edits:` blocks (member 0), `grammar.bindings.ts`'s `labels` and `statements` fields (`switch_case`'s members 1 and 3, `switch_default`'s member 2), and the layout keys on `body:`.
    - `_case_clause_statement` is named for ECMA-262's CaseClause, whose own StatementList it holds; DefaultClause holds the same list. `_declaration_without_using` is named for what it leaves out, since V6's `export` arms hold it too. A whole copy of a supertype is listed as a supertype (`mintLists` in `dsl/verbs/copy.ts`), as rust's `_pattern_without_range` is. So tree-sitter shows no node for either, and the named tree doesn't change for any text the clauses still admit.
  - **Cause:** `accepts-invalid-syntax`, the registry's cause for syntax upstream accepts and the language rejects. Each witness's form is one the upstream clause derives, through `statement` (and `declaration`, for `using`), both hidden upstream, and the edited clause doesn't. The two copies are `vocabulary` helpers without `serves`: every rule that reaches them is a witness-verified reauthoring or a verified helper, so they're verified (the authoring spec's rule for an entry without `serves`). A `vocabulary` rule declares that what parses is unchanged, so the cause sits on the clauses.
  - **Bindings:** none. `(switch_case body: (_) @statements)` and `(switch_default body: (_) @statements)` match any named child, and no claim names `statement` or `declaration` under a clause.
  - **Parse:** the typescript corpus holds no `using`, and no import or export directly in a case clause (checked at the branch head), so no corpus tree changes and no local entry is added. The refused texts parse with an error, whose recovered tree isn't predicted. The admitted texts parse as at the base. A tree-sitter conflict is stop 8.
  - **Parser size and states.** At the branch head, 37a772314: `STATE_COUNT` 7766, `LARGE_STATE_COUNT` 1117, `SYMBOL_COUNT` 506, `SUPERTYPE_COUNT` 29, `parser.c` 11,506,086 bytes and `parser.wasm` 1,907,348 bytes. The copies should add two symbols and two supertypes (508 and 31); not measured. The regen measures the state count and both sizes, which go to brainstorm with the commit's sha, with no threshold. A case's statement reduces through the copies where it reduced through `statement` and `declaration`, the same number of hidden reductions, so the parse does no more work per statement (not measured). Read and build do no new work.
  - **API rows:**
    - `_case_clause_statement` and `_declaration_without_using` are new supertypes. By the § V intro's rule they get no type, kind-id entry or guard. The branch head has all three for each, so their removal is an API row.
    - `switch_case`'s and `switch_default`'s `statements` hold `_case_clause_statement`. A value typed as the whole `statement` no longer fits without narrowing, and a `using_declaration`, an `import_statement` or an `export_statement` never fits.
    - Portable: `clause.case.switch`'s `statements` leaves out bare `declaration.variable`, `statement.import` and `statement.export`, read and build. `using_declaration` is the one statement that reads as a bare `declaration.variable`, since `lexical_declaration` always reads as `.constant` or `.reassignable` (checked in the branch head's `node-model-portable.json5` and bindings lines 120–123). `statement.block`'s `statements` keeps it.
  - **Tests, red first:**
    - `packages/typescript/tests/acceptance.test.ts` gains `describe('using, import and export in a case clause')`, in the file's `errorsOf` form. It rejects the six witness texts, and accepts `switch (x) { case 1: { using d = f(); } }\n`, `switch (x) { case 1: if (x) { using d = f(); } }\n` and `switch (x) { case 1: let y = 1; }\n`. The rejections are red at the branch head.
    - `packages/typescript/tests/build-input.portable.test-d.ts` lines 52 and 54 pin the refusal again: red at the branch head, green after the edit. Line 52's reason changes, since a block now holds a bare variable declaration: `// @ts-expect-error a case clause's own statements leave out using declarations, and a lexical declaration always reads as a constant or a reassignable declaration, so no case holds a bare variable declaration`. Lines 53 and 54 stay. After line 54, two lines pin the block's admission:
      ```ts
      export const blockVariable: V.BuildInput<TypeScriptMap, 'statement.block'>['statements'] = [variableRead];
      export const blockReadsVariable: [Extract<NonNullable<V.Read<TypeScriptMap, 'statement.block'>['statements']>[number], { readonly $path: 'declaration.variable' }>] extends [never] ? false : true = true;
      ```
  - **Placement:** on the rule-library branch, its own commit after C4's `using` claim: the grammar, the tests and the regenerated outputs.
  - **Not in this row:** `using` at the other sites upstream accepts and tsc refuses, after `export`, after a label and in a one-statement body, is V6's.
- **V6:** declarations in a one-statement body or after a label, `using` after `export`, and an empty `if` body. ECMA-262's IfStatement, IterationStatement and WithStatement take a Statement there, and LabelledItem takes a Statement or, outside strict code, a FunctionDeclaration. A Statement holds no Declaration, import or export. Upstream holds `statement` at each of those bodies, and `statement` holds `declaration`, `export_statement` and `import_statement`. Upstream's `export_statement` holds any `declaration`, `using_declaration` included. It rides the rule-library branch under the user's in-place rule (brainstorm, 2026-12-07).
  - **The yardstick is tsc,** as the over-acceptance census's judge runs it: tsc 7.1.0-beta with `--strict --target esnext --module esnext`. That reads strict code: a module when the file imports or exports, and a script otherwise. Sloppy scripts (no `--strict`, no import or export) give the same verdict for every text in this row, and so does tsc 6.0.3 in strict module mode (checked, 2026-12-07). So Annex B's web-legacy grammar decides nothing here. tsc accepts `if (x) function g() {}` even in strict module code, where ECMA-262 refuses it outside Annex B's sloppy scripts, and it refuses `L: function g() {}` in sloppy scripts, where Annex B allows it.
  - **What tsc refuses, by site:**
    - The body of `if`, `else`, `for`, `for…in`, `for…of`, `while` and `do`:
      - a `let`, `const` or `using` declaration, a type alias or an interface (TS1156);
      - `namespace` or `module` (TS1235);
      - `declare …` or `export …` (TS1184);
      - `import A = B` or `import … from` (TS1232).

      tsc keeps `var`, `function` (generator and async ones too), `class`, `abstract class`, `enum` and a function signature, and every statement that isn't a declaration. A signature there draws TS2391, the missing-implementation check a top-level signature draws too, so that isn't a refusal of where it stands.
    - `with`'s body: tsc refuses every `with` statement (TS1101 in strict code, TS2410 always), so it gives no verdict on the body. ECMA-262's WithStatement takes a Statement, as `if` does, so the body follows `if`'s.
    - A label's body: every declaration, `var` and `function` included, and import and export (TS1344). Statements that aren't declarations stay.
    - `export` and `export default`: `using` (TS1491) and `await using` (TS1495); `export default using …` is TS1005. Every other declaration stays.
    - The `if` consequence alone also refuses the empty statement (TS1313): `if (x);`, `if (x); else {}`, and `if (x) {} else if (x);` through the inner `if`. tsc accepts it everywhere else: `if (x) {} else;`, `for (;;);`, `for (const k of [1]);`, `for (const k in o);`, `while (x);`, `do; while (x);` and `L: ;` (checked in every mode above). ECMA-262 accepts the empty statement in an `if` body, so this refusal follows tsc alone.
  - **Four copies, one per set tsc refuses.** Each is shared by every site that refuses that set, and `export` reuses V5's `_declaration_without_using`:
    - `_single_statement` is `statement` without import and export, whose `declaration` member is `_single_statement_declaration`. It's named for the single-statement context V8's message names ("Lexical declaration cannot appear in a single-statement context"). The bodies of `else`, `for`, `for…in`, `while`, `do` and `with` hold it.
    - `_if_consequence` is `_single_statement` without the empty statement too, named for `if_statement`'s `consequence` field, which holds it. One helper builds both, so the `if` consequence's set differs only by TS1313's refusal.
    - `_single_statement_declaration` is `declaration` without the eight kinds tsc refuses in those bodies.
    - `_statement_without_declaration` is `statement` without `declaration`, import and export: ECMA-262's Statement. A label's body holds it.

    One copy can't serve both the label and the other bodies, and `_if_consequence` exists only because TS1313 refuses at the `if` consequence alone. tsc keeps `var`, `function`, `class` and `enum` in an `if` body and refuses them after a label, so a shared copy would either refuse valid `if` bodies or keep invalid labelled ones. `_single_statement` copies `statement` rather than holding `_statement_without_declaration` in a choice, so a body's statement still reduces through one hidden rule, as it does today.
  - **Grammar,** in `packages/typescript/grammar.sittir.ts`, beside V5's constants and rules:
    ```ts
    const SINGLE_STATEMENT_BODY = 'ECMAScript IfStatement and IterationStatement: the body is a Statement, never a lexical or `using` declaration, an import or an export; TypeScript also allows no type alias, interface, namespace, ambient or import-alias declaration there (tsc TS1156, TS1235, TS1184, TS1232)';
    const WITH_BODY = 'ECMAScript WithStatement: the body is a Statement, as an if or loop body is; tsc refuses every `with` (TS1101 in strict code, TS2410)';
    const LABELLED_ITEM = 'ECMAScript LabelledItem: a label takes a Statement, or outside strict code a function declaration; TypeScript takes no declaration after a label, `var` and functions included (tsc TS1344)';
    const EXPORTED_USING = 'TypeScript ExportDeclaration: neither `export` nor `export default` takes a `using` or `await using` declaration (tsc TS1491, TS1495, TS1005)';
    const EMPTY_IF_BODY = 'TypeScript IfStatement: the consequence is never the empty statement, which ECMA-262 accepts there (tsc TS1313)';
    const ifBody = (text: string, declared: string, production = SINGLE_STATEMENT_BODY) => ({ text, form: ['if', { symbol: 'parenthesized_expression' }, { symbol: declared }], kind: 'if_statement', production });
    const labelled = (text: string, declared: string) => ({ text, form: [{ symbol: 'identifier' }, ':', { symbol: declared }], kind: 'labeled_statement', production: LABELLED_ITEM });
    const IF_BODY_WITNESSES = [
    	ifBody('if (x) const y = 1;\n', 'lexical_declaration'),
    	ifBody('if (x) using d = f();\n', 'using_declaration'),
    	ifBody('if (x) type T = number;\n', 'type_alias_declaration'),
    	ifBody('if (x) interface I {}\n', 'interface_declaration'),
    	ifBody('if (x) namespace N {}\n', 'internal_module'),
    	ifBody('if (x) module M {}\n', 'module'),
    	ifBody('if (x) declare const y: number;\n', 'ambient_declaration'),
    	ifBody('if (x) import A = B;\n', 'import_alias'),
    	ifBody('if (x) export const y = 1;\n', 'export_statement'),
    	ifBody("if (x) import y from 'z';\n", 'import_statement'),
    	ifBody('if (x);\n', 'empty_statement', EMPTY_IF_BODY),
    	{ text: 'if (x); else {}\n', form: ['if', { symbol: 'parenthesized_expression' }, { symbol: 'empty_statement' }, { symbol: 'else_clause' }], kind: 'if_statement', production: EMPTY_IF_BODY }
    ] as const;
    const ELSE_BODY_WITNESSES = [{ text: 'if (x) {} else const y = 1;\n', form: ['else', { symbol: 'lexical_declaration' }], kind: 'else_clause', production: SINGLE_STATEMENT_BODY }] as const;
    const FOR_BODY_WITNESSES = [{ text: 'for (;;) const y = 1;\n', form: ['for', '(', { symbol: 'empty_statement' }, { symbol: 'empty_statement' }, ')', { symbol: 'lexical_declaration' }], kind: 'for_statement', production: SINGLE_STATEMENT_BODY }] as const;
    const FOR_IN_BODY_WITNESSES = [{ text: 'for (const k of [1]) const y = 1;\n', form: ['for', { symbol: '_for_header' }, { symbol: 'lexical_declaration' }], kind: 'for_in_statement', production: SINGLE_STATEMENT_BODY }] as const;
    const WHILE_BODY_WITNESSES = [{ text: 'while (x) const y = 1;\n', form: ['while', { symbol: 'parenthesized_expression' }, { symbol: 'lexical_declaration' }], kind: 'while_statement', production: SINGLE_STATEMENT_BODY }] as const;
    const DO_BODY_WITNESSES = [{ text: 'do const y = 1; while (x);\n', form: ['do', { symbol: 'lexical_declaration' }, 'while', { symbol: 'parenthesized_expression' }], kind: 'do_statement', production: SINGLE_STATEMENT_BODY }] as const;
    const WITH_BODY_WITNESSES = [{ text: 'with (o) const y = 1;\n', form: ['with', { symbol: 'parenthesized_expression' }, { symbol: 'lexical_declaration' }], kind: 'with_statement', production: WITH_BODY }] as const;
    const LABELLED_WITNESSES = [
    	labelled('L: using d = f();\n', 'using_declaration'),
    	labelled('L: var y = 1;\n', 'variable_declaration')
    ] as const;
    const EXPORTED_USING_WITNESSES = [
    	{ text: 'export using d = f();\n', form: ['export', { symbol: 'using_declaration' }], kind: 'export_statement', production: EXPORTED_USING },
    	{ text: 'export await using d = f();\n', form: ['export', { symbol: 'using_declaration' }], kind: 'export_statement', production: EXPORTED_USING },
    	{ text: 'export default using d = f();\n', form: ['export', 'default', { symbol: 'using_declaration' }], kind: 'export_statement', production: EXPORTED_USING }
    ] as const;
    const singleStatement = ($: Readonly<Record<string, SymbolRule<string>>>, name: string, ...refused: ReturnType<typeof match>[]) =>
    	edit(copy('statement', { name }), { 4: $._single_statement_declaration, '.': narrow.except(...moduleItems(), ...refused) });

    if_statement: reauthored('accepts-invalid-syntax', IF_BODY_WITNESSES, ($, original) => edit(original, { '2/consequence:': $._if_consequence })),
    else_clause: reauthored('accepts-invalid-syntax', ELSE_BODY_WITNESSES, ($, original) => edit(original, { 1: field('body', $._single_statement) })),
    for_in_statement: reauthored('accepts-invalid-syntax', FOR_IN_BODY_WITNESSES, ($, original) => edit(original, { '3/body:': $._single_statement })),
    while_statement: reauthored('accepts-invalid-syntax', WHILE_BODY_WITNESSES, ($, original) => edit(original, { '2/body:': $._single_statement })),
    do_statement: reauthored('accepts-invalid-syntax', DO_BODY_WITNESSES, ($, original) => edit(original, { '1/body:': $._single_statement })),
    with_statement: reauthored('accepts-invalid-syntax', WITH_BODY_WITNESSES, ($, original) => edit(original, { '2/body:': $._single_statement })),
    labeled_statement: reauthored('accepts-invalid-syntax', LABELLED_WITNESSES, ($, original) => edit(original, { '2/body:': $._statement_without_declaration })),
    _single_statement: vocabulary(($) => singleStatement($, '_single_statement')),
    _if_consequence: vocabulary(($) => singleStatement($, '_if_consequence', match('empty_statement'))),
    _single_statement_declaration: vocabulary(() =>
    	edit(copy('declaration', { name: '_single_statement_declaration' }), {
    		'.': narrow.except(match('lexical_declaration'), match('using_declaration'), match('type_alias_declaration'), match('interface_declaration'), match('module'), match('internal_module'), match('ambient_declaration'), match('import_alias'))
    	})
    ),
    _statement_without_declaration: vocabulary(() => edit(copy('statement', { name: '_statement_without_declaration' }), { '.': narrow.except(match('declaration'), ...moduleItems()) })),
    ```
    Four rules the layer already has change:
    - `for_statement`'s witnesses become `[...FOR_INITIALIZER_WITNESSES, ...FOR_BODY_WITNESSES]`, and its edit gains `'6/body:': $._single_statement`.
    - `else_clause`'s `edits:` entry `{ 1: field('body') }` goes, and its redefinition names the field instead (above). An `edits:` entry at a member the redefinition already edits inline is `edit-site-conflict`.
    - `export_statement` declares its causes as a list, as `public_field_definition` does: `[['rejects-valid-syntax', <its export type * witness, unchanged>], ['accepts-invalid-syntax', EXPORTED_USING_WITNESSES]]`. Its body's two `field('declaration', $.declaration)` arms become `field('declaration', $._declaration_without_using)`.
    - `export_statement_default`'s `edits:` entries `'1/2/0'` and `'1/2/1/1/0'` hold `{ type: 'SYMBOL', name: '_declaration_without_using' }` where they hold `declaration`. Those two literal symbols reach only the parser, where they drop the arms' field (the glossary's "`export_statement_default` unfielded declaration arms"). The model reads `export_statement`'s body, so the body names the copy too.
  - **Paths.**
    - Each path names the body field's member in upstream's rule, which typescript takes unchanged from tree-sitter-javascript 0.25.0: `if_statement` 2 (`consequence`), `for_statement` 6, `for_in_statement` 3, `while_statement` 2, `do_statement` 1, `with_statement` 2 and `labeled_statement` 2. A path passes through the `prec.right` around `do_statement` and the `prec.dynamic` around `labeled_statement`.
    - `else_clause`'s statement is member 1 with no field upstream, so its edit sets the copy and the `body` field in one value.
    - `4` in `singleStatement`'s copy is `statement`'s `declaration` member, as in V5.
    - All are read from upstream's `grammar.json`, not run.
    - Edits already addressing these rules keep their paths, since each redefinition changes only the body's symbol: `labeled_statement`'s `0/label:` in `grammar.bindings.ts`, `for_in_statement`'s `1/0`, and `do_statement`'s terminator.
  - **Cause.** `accepts-invalid-syntax`, as V5's. Each witness's form is one the upstream rule derives (through `statement` and `declaration`, both hidden upstream) and the edited rule doesn't, since no copy holds the refused kinds.
    - `FOR_INITIALIZER_WITNESSES` and `_for_header`'s witnesses end in `{ symbol: 'statement' }`, which the edited rules no longer derive either, so they still pass.
    - The copies are `vocabulary` helpers without `serves`, reached only by witness-verified reauthorings and verified helpers.
    - `_declaration_without_using` is now also reached from `export_statement`'s body, whose causes both carry witnesses.
  - **Bindings.** Lines 258–259 name the exported declaration by its supertype, `(declaration)`, and a supertype query matches only where that supertype's hidden node wraps the child (the authoring spec §5.1). So they name the copy:
    ```scheme
    (export_statement_default_declaration (_declaration_without_using) @declaration)
    (export_statement_default_declaration (export_statement_default_declaration_default_kw (_declaration_without_using) @declaration))
    ```
    - tree-sitter's query parser takes a hidden supertype's name: on the branch head's `parser.wasm`, `(_class_body_member)` matches, while `(_layout)` is refused as a bad node name. The bindings compiler resolves one in a claim too: `slotByKind` matches the name with its underscore (engine-api, 2026-12-07).
    - These lines hit stop 6 when `export_statement`'s body still held `field('declaration', $.declaration)` twice. The literal edits reach only the parser, so the model never held the copy, and no slot matched the claim's kind. That's why the body names the copy.
    - No other claim names `statement` or `declaration` at these sites: the body captures go through `statement_block` or `(_)`.
  - **Parse.** A pattern scan of the typescript corpus at the branch head finds none of the refused forms, so no corpus tree should change; any change is stop 2. The refused texts parse with an error, whose recovered tree isn't predicted. A tree-sitter conflict is stop 8.
  - **Parser size and states.**
    - Before is V5's commit, 262742cf6: `STATE_COUNT` 7771, `LARGE_STATE_COUNT` 1122, `SYMBOL_COUNT` 509 and `SUPERTYPE_COUNT` 31. The pre-V5 reference is 37a772314, in V5's row (`STATE_COUNT` 7766).
    - Without the `export` part, V6's commit 6a56399a6 measures `STATE_COUNT` 7768, `LARGE_STATE_COUNT` 1121, `SYMBOL_COUNT` 513 and `SUPERTYPE_COUNT` 35, with `parser.c` 11,505,647 bytes and `parser.wasm` 1,928,818 bytes: the four copies' four symbols and four supertypes, three fewer states, and no new conflict resolution (engine-api, 2026-12-07).
    - The regen compares `STATE_COUNT`, `LARGE_STATE_COUNT`, `SYMBOL_COUNT`, `SUPERTYPE_COUNT`, `parser.c` and `parser.wasm` against V5's commit, and sends them to brainstorm with the sha.
    - A rise of more than 10% in `STATE_COUNT` is a stop: the numbers go to brainstorm before engine-api commits.
    - A body's statement reduces through one hidden rule, and a declaration in it through two, as today, so the parse does no more work per statement (not measured). Read and build do no new work.
  - **API rows:**
    - `_single_statement`, `_if_consequence`, `_single_statement_declaration` and `_statement_without_declaration` are new supertypes. By the § V intro's rule they get no type, kind-id entry or guard. The branch head has them, so their removal is an API row.
    - The `if` consequence holds `_if_consequence`, the bodies of `else`, `for`, `for…in`, `while`, `do` and `with` hold `_single_statement`, a label's body holds `_statement_without_declaration`, and `export`'s declaration holds `_declaration_without_using`. Each slot's type leaves out the refused kinds and the portable paths they read. The regen's portable diff lists those paths; they aren't listed here.
  - **Tests, red first:**
    - `packages/typescript/tests/acceptance.test.ts` gains `describe('declarations in a one-statement body')`, in the file's `errorsOf` form.
      - It rejects every witness text above, `for (const k in o) const y = 1;\n` and `if (x) {} else if (x);\n`. All are red at the branch head.
      - `L: function g() {}` and `L: class C {}` still parse, so they are not witnesses. With `declaration` refused after a label, they fall back to an expression statement holding a function or class expression, since upstream lacks ECMA-262's ExpressionStatement lookahead. A test pins that reading for V7 to flip (6a56399a6).
      - It accepts `if (x) var y = 1;\n`, `if (x) function g() {}\n`, `if (x) class C {}\n`, `if (x) enum E { A }\n`, `if (x) { const y = 1; }\n`, `if (x) L: f();\n`, `L: { const y = 1; }\n`, `export const y = 1;\n`, `export default class {}\n`, `export import A = B;\n` and `namespace N { export const y = 1; }\n`. It also accepts the empty statement where tsc does: `if (x) {}\n`, `if (x) {} else;\n`, `for (;;);\n`, `while (x);\n`, `do; while (x);\n` and `L: ;\n`. tsc 7.1.0-beta and 6.0.3 accept all seventeen (checked).
    - `packages/typescript/tests/portable-read.test.ts` reads `export const y = 1;` as `statement.export` with `declaration.variable.constant` in `declaration`, and `export default function g() {}` with its function in `declaration` (a named one: an anonymous default reads as a value). These pin lines 258–259 through the rename.
  - **Placement:** on the rule-library branch, its own commit after V5's, the next in engine-api's queue: the grammar, the tests and the regenerated outputs. The `export` part, with `export_statement`'s causes and body, `export_statement_default`'s edits, the bindings and the `export` tests, is its own commit after that.
- **V7:** an expression statement that is a function, class or object expression. ECMA-262's ExpressionStatement is `[lookahead ∉ { {, function, async [no LineTerminator here] function, class, let [ }] Expression ;`. Upstream's `expression_statement` is `seq(_expressions, _semicolon)` with no lookahead, so it holds any expression.
  - **Where the gap shows.** At statement level a declaration or a block wins wherever one parses. So the gap shows where none parses, at every statement site, the top level included: `function () {}`, `async function () {}`, `function* () {}`, `class {}` and `{a: 1, b: 2};` read as expression statements. V6 adds four more: with `declaration` refused after a label, a labelled function, async function, generator or class declaration falls back to an expression statement holding the expression. 6a56399a6 pins `L: function g() {}` and `L: class C {}` reading that way, for this row to flip. The yardstick is V6's.
  - **What this row refuses,** at every statement site; tsc 7.1.0-beta and 6.0.3 refuse each (checked, 2026-12-07):
    - `function () {}`, `async function () {}` and `function* () {}` (TS1003);
    - `class {}` (TS1211);
    - `{a: 1, b: 2};` (TS1005);
    - after a label: `function g() {}`, `async function g() {}`, `function* g() {}` and `class C {}` (TS1344).
  - **What stays accepted, as upstream accepts it.** These forms start with the refused token, but the token begins the leftmost operand of a larger expression, so the larger kind is what the statement holds:
    - `function g() {}.call(q);`, `class C {}.x;` and `{}.x;` (TS1128);
    - `{a: 1, b: 2}.a;` (TS1005, TS1128);
    - `L: function g() {}();` (TS1109) and `L: function g() {} + 1;` (TS1344);
    - `let [p] = q;`, `let [p];` and `let` then `[p] = q;` on the next line, in an `if`, `else`, loop or `with` body (TS1156) or after a label (TS1344).

    `function g() {}.call(q)` is a `call_expression`, the same kind as `f()`, so a set of kinds at the statement can't tell them apart. Refusing them takes a copy of every expression rule that holds an operand first, 24 rules, measured at 7794 states. The user chose the smaller edit instead: "cheaper sub-supertype, and i wouldn't want to magically create rules when this is a permitted rewrite" (2026-12-07). Case and default clauses add nothing: V5 keeps `let`, and its refused `using`, import and export don't fall back to an expression (checked).
  - **Mechanism.** `expression_statement` holds a sub-supertype of `expression` (the user's term: a supertype holding part of another's arms). It reaches a sub-supertype of `primary_expression` without `function_expression`, `generator_function`, `class` and `object`. The statement's sequence starts with the same sub-supertype, since upstream's `sequence_expression` takes one expression (`commaSep1`): with the sequence left as it is, every refused form parses again as a one-element sequence (measured). All three rules are written out in the layer, as a permitted rewrite (the user, 2026-12-07). No rule is made by `copy()` or by codegen.
  - **Grammar,** in `packages/typescript/grammar.sittir.ts`. The production text and witnesses go beside V6's. The three rules go into `rules:` after V6's, which places them after upstream's rules, as the layer places every vocabulary rule:
    ```ts
    const EXPRESSION_STATEMENT_START = 'ECMAScript ExpressionStatement: [lookahead ∉ { `{`, `function`, `async function`, `class`, `let [` }]; the statement\'s expression is never a function, generator, class or object expression (tsc TS1003, TS1211, TS1005, TS1344)';
    const expressionStatement = (text: string, expression: string) => ({ text, form: [{ symbol: expression }, { symbol: '_semicolon' }], kind: 'expression_statement', production: EXPRESSION_STATEMENT_START });
    const EXPRESSION_STATEMENT_WITNESSES = [
    	expressionStatement('function () {}\n', 'function_expression'),
    	expressionStatement('async function () {}\n', 'function_expression'),
    	expressionStatement('function* () {}\n', 'generator_function'),
    	expressionStatement('class {}\n', 'class'),
    	expressionStatement('{a: 1, b: 2};\n', 'object'),
    	expressionStatement('L: function g() {}\n', 'function_expression'),
    	expressionStatement('L: async function g() {}\n', 'function_expression'),
    	expressionStatement('L: function* g() {}\n', 'generator_function'),
    	expressionStatement('L: class C {}\n', 'class')
    ] as const;
    const RESERVED_IDENTIFIERS = ['declare', 'namespace', 'type', 'public', 'private', 'protected', 'override', 'readonly', 'module', 'any', 'number', 'boolean', 'string', 'symbol', 'export', 'object', 'new', 'get', 'set', 'async', 'await', 'static', 'let', 'using', 'constructor'];

    expression_statement: reauthored('accepts-invalid-syntax', EXPRESSION_STATEMENT_WITNESSES, ($) =>
    	seq(
    		field('expression', choice($._expression_statement_expression, alias($._expression_statement_sequence_expression, $.sequence_expression))),
    		field('terminator', $._semicolon)
    	)
    ),
    _expression_statement_expression: vocabulary(($) =>
    	choice(
    		$.as_expression, $.satisfies_expression, $.instantiation_expression, prec.dynamic(-1, $.type_assertion),
    		$._expression_statement_primary_expression,
    		$.assignment_expression, $.augmented_assignment_expression, $.await_expression, $.unary_expression,
    		prec.dynamic(-1, $.binary_expression), $.ternary_expression, $.update_expression, $.new_expression, $.yield_expression
    	)
    ),
    _expression_statement_primary_expression: vocabulary(($) =>
    	choice(
    		$.subscript_expression, $.member_expression, $.parenthesized_expression, $._identifier,
    		...RESERVED_IDENTIFIERS.map((word) => alias(word, $.identifier)),
    		$.this, $.super, $.number, $.string, $.template_string, $.regex, $.true, $.false, $.null, $.array,
    		$.arrow_function, $.meta_property, $.call_expression, $.non_null_expression
    	)
    ),
    _expression_statement_sequence_expression: vocabulary(($) =>
    	prec.right(seq(field('expression', $._expression_statement_expression), repeat(seq(',', field('expression', $.expression)))))
    ),
    ```
    - The lists are upstream's arms at the layer: `expression`'s after the layer drops `internal_module`, and `primary_expression`'s after it adds `using`, without the four refused kinds. Each word in `RESERVED_IDENTIFIERS` appears once, where upstream's list holds `readonly` and `export` twice. Checked against 6a56399a6's `grammar.json`: the written lists hold exactly those arms. An arm upstream later adds to either rule doesn't reach the statement until it's added here. That's the cost of writing them out.
    - `expression_statement`'s `edits:` entry, `{ 0: field('expression'), 1: field('terminator') }`, goes: the rewrite names both fields, and an `edits:` entry at a member the rule's callback writes is `edit-site-conflict`.
    - The layer lists the two sub-supertypes as supertypes, and gives each its source's place in every precedence list that names the source:
      ```ts
      supertypes: ($, previous) => [...previous, $._expression_statement_expression, $._expression_statement_primary_expression],
      precedences: ($, previous) => [
      	...(previous ?? []).map((list) => list.flatMap((entry) =>
      		entry.type !== 'SYMBOL' ? [entry]
      		: entry.name === 'primary_expression' ? [entry, $._expression_statement_primary_expression]
      		: entry.name === 'expression' ? [entry, $._expression_statement_expression]
      		: [entry])),
      	[$.for_initializer_let_const_kind, $.primary_expression, $._expression_statement_primary_expression]
      ],
      ```
      The `precedences:` callback replaces today's, which adds only the last list, without the sub-supertype. The layer has no `supertypes:` entry today. Both callbacks' shapes are read from `dsl/layer.ts` and `wire/wire.ts`, not run.
  - **Cause.** `accepts-invalid-syntax`. Each witness's form is one that upstream's `expression_statement` derives through `_expressions`, `expression` and `primary_expression`, all without nodes, and the rewrite doesn't. The primary sub-supertype holds none of the four kinds, and the sequence shows as `sequence_expression`. The three vocabulary rules are reached only from the rewritten `expression_statement`, so they're verified helpers. Not checked: that the gate stops its expansion at the alias.
  - **Ties, and the dynamic precedence.** The sub-supertypes come after every upstream rule in symbol order. tree-sitter breaks a tie between two parses by dynamic precedence, then by comparing their symbols. Where the two readings merge into one parse state first, as they do before a `;`, the earlier reading's tree is kept and no symbol decides. Where both trees survive to be compared, as at the end of input when the last statement has no `;`, the symbols decide. Three such ties meet at the statement's expression, where V6 compares `primary_expression` (symbol 235, the lowest of `expression`'s arms) with another arm:
    - `f<T>(x)`: `call_expression_call` against `binary_expression_default`, `(f < T) > (x)`. This is the upstream "Generic calls" corpus entry.
    - `<A>(x) => 2`: a generic `arrow_function` against `type_assertion` over `(x) => 2`.
    - `await (x ? a : b)`: a call of `await` against `await_expression`.

    Without precedence, the primary sub-supertype (about symbol 342) loses all three. `prec.dynamic(-1)` on the `binary_expression` and `type_assertion` arms restores the first two. The third moves to `await_expression`, tsc's reading in a module, and stays there: `prec.dynamic(1)` on the primary arm restores it, but it also acts at mid-file merges and moves two of the repo's files to a call of `await`, in `await (opts.all ? … : …)` and `await (slot[INIT] ??= …)`. Static `prec`, `prec.left` and `prec.right` can't decide these ties. Both readings run through upstream's declared conflicts at `<`, which the parse table leaves to the parser at run time.
  - **Precedence lists.** V6's `[primary_expression, statement_block, 'object']` reads `{ type, x }` at a statement's start as a block. Without the primary sub-supertype in that list, tree-sitter asks for a conflict among `object`, `object_pattern` and the sub-supertype, at `{` followed by a reserved word and `,`. That conflict lets `{ type, x } = o;` parse, which V6 and tsc refuse. With each sub-supertype in its source's lists, no conflict is added (measured).
  - **Bindings:** none. `(binary_expression) @expression.binary` still matches, since `binary_expression` stays an arm and its own hidden node wraps the child. `(sequence_expression) @expression.sequence` matches the alias, and line 269's `(expression_statement expression: (_) @element)` takes any child.
  - **Parse,** measured on scratch builds of 6a56399a6's `grammar.json` with the rules above:
    - The typescript corpus: "Objects with reserved words as keys" (`expressions.txt`) holds objects at statement level, `{ public: true, … };`, which tsc refuses (TS1005), so it parses with an error. Under the rule for rejected upstream syntax, `packages/codegen/fixtures/typescript/local.txt` gains the entry with each object in parentheses, its tree from the built parser. No other corpus tree changes; any other change is stop 2.
    - The repo's 1648 hand-written `.ts` files: 1645 parse the same. The other three hold `await (await x).y()` at a statement's start, which now reads as `await_expression`, tsc's reading, where V6 reads a call of `await`. Both trees survive to be compared there, and the sub-supertype's symbol decides for `await_expression`. The corpus has no such statement.
    - The refused texts parse with an error, whose recovered tree isn't predicted. A tree-sitter conflict is stop 8.
  - **Parser size and states,** against 6a56399a6: `STATE_COUNT` 7790 (+22, 0.28%), `LARGE_STATE_COUNT` 1123, `SYMBOL_COUNT` 516 and `SUPERTYPE_COUNT` 37, with `parser.c` 11,543,561 bytes (+0.33%) and `parser.wasm` 1,940,053 bytes (+0.58%). No conflict is added. Parsing the 1648 files takes the same time: 1240 ms against 1253, the median of five interleaved runs, which is noise. V6's `export` part lands between them, so the regen measures against its commit, sends the numbers to brainstorm with the sha, and a rise of more than 10% in `STATE_COUNT` is a stop.
  - **Stop for engine-api:** sittir's supertype reader must keep the two `prec.dynamic` arms. `supertypeArmsOf` (`dsl/symbol-table.ts`) keeps only `SYMBOL` arms, and the model reads a supertype's members from the normalized rules. sittir already models `_declaration_without_using`'s precedence-wrapped `internal_module` arm as a member, but a `prec.dynamic` arm isn't checked. If either arm drops out of `_expression_statement_expression`'s members, stop, and the finding goes to brainstorm.
  - **Not checked:** that the model reads `sequence_expression` from both bodies, upstream's and the alias over `_expression_statement_sequence_expression`, as one kind, as it reads a copy aliased back to its source.
  - **API rows:**
    - `_expression_statement_expression` and `_expression_statement_primary_expression` are new supertypes. By the § V intro's rule they get no type, kind-id entry or guard. A slot holding one is typed as `expression` or `primary_expression` narrowed.
    - `expression_statement`'s `expression` holds the expression sub-supertype or a sequence. A function, generator, class or object expression doesn't fit as the whole expression, read or build. The regen's portable diff lists the paths; they aren't listed here.
  - **Tests, red first:**
    - `packages/typescript/tests/acceptance.test.ts`: V6's test that pins `L: function g() {}` and `L: class C {}` reading as an expression statement goes. A new `describe('an expression statement that is a function, class or object expression')`, in the file's `errorsOf` form:
      - It rejects the nine witness texts, all red at 6a56399a6.
      - It accepts `(function () {})();\n`, `(class {});\n`, `({ a: 1, b: 2 });\n`, `x = function () {};\n`, `x = { a: 1 };\n`, `{ a: 1 }\n`, `async () => {};\n`, `f(function () {});\n`, `function g() {}\n`, `class C {}\n`, `L: { function g() {} }\n` and `async function g() {}\n`. tsc 7.1.0-beta and 6.0.3 accept all twelve (checked).
      - It pins the three ties, each as the file's last statement without `;`: `f<T>(x)\n` reads `call_expression_call`, `<A>(x) => 2\n` reads `arrow_function`, and `await (x ? a : b)\n` reads `await_expression`.
    - The local corpus entry above.
  - **Placement:** on the rule-library branch, its own commit after V6's `export` part: the grammar, the tests, the local corpus entry and the regenerated outputs.
  - **On V5's and V6's copies (a record, 2026-12-07).** They aren't rules "magically created" in the user's sense. Each is a rule the layer names in `rules:`. `copy()` and `narrow.except` derive its body from upstream's `statement` or `declaration`, and `copy()` lists it as a supertype. Their emitted bodies are plain choices of their source's arms without the refused kinds (checked in 6a56399a6's `grammar.json`). So writing them out as V7's are would emit the same grammar, with the same states, ties and bindings. It would lose DRY: a written list stops following upstream's arms.
- **V8:** a declaration tsc refuses after `declare`. Upstream's `ambient_declaration` is `seq('declare', choice($.declaration, <global>, <module>))`, so `declare` takes any declaration. tsc refuses five of `declaration`'s arms there. All five are modifier-placement errors, so they fall under the user's standing rule: variance is a grammar patch, with tsc's grammar codes as the yardstick (brainstorm, 2026-12-07).
  - **The yardstick is V6's.** tsc 7.1.0-beta strict, 7.1.0-beta sloppy script and 6.0.3 strict give the same codes for every text in this row (checked, 2026-12-07).
  - **What this row refuses:**
    - a function with a body, `declare function f() {}` (TS1183), and `declare async function f() {}` (TS1040, TS1183);
    - a generator, `declare function* g() {}` (TS1183, TS1221);
    - an import alias, `declare import A = B;` (TS1079);
    - a second `declare`, `declare declare const y: number;` (TS1030);
    - `using`, `declare using d: Disposable;` (TS1491), and `declare await using d: AsyncDisposable;` (TS1495).

    The same arm serves `export declare …` and a `declare` in a namespace body. Export's declaration holds `ambient_declaration` (through `_declaration_without_using` after V6's `export` part), and `ambient_declaration` holds the copy. So `export declare using d: Disposable;` (TS1491), `export declare function f() {}` (TS1183) and `namespace N { declare using d: Disposable; }` (TS1491) are refused with no change to `export_statement`. V6's `export` part alone leaves `export declare using …` buildable, because its copy keeps `ambient_declaration`.
  - **What stays accepted** (checked):
    - `declare class C {}`, `declare abstract class C {}`, `declare let y: number;`, `declare const y = 1;`, `declare var y: number;` and `declare function f(): void;`;
    - `declare namespace N {}`, `declare module 'm' {}` and `declare global {}`;
    - `declare type T = number;`, `declare enum E { A }`, `declare const enum E { A }` and `declare interface I {}`;
    - `export declare const y: number;`, `export declare function f(): void;` and `namespace N { declare const y: number; }`.

    `declare module 'm' {}` draws TS2664 in a module, a module-resolution check, and nothing in a script.
  - **One copy, V6's form.** `_declaration_after_declare` is `declaration` without the five kinds, and `ambient_declaration`'s `declaration` arm holds it.
    - Neither existing copy fits. `_declaration_without_using` keeps four of the five kinds. `_single_statement_declaration` leaves out `let`, `const`, namespaces, modules, type aliases and interfaces, which `declare` takes.
    - Leaving out `ambient_declaration` closes `declare declare …` at any depth, since the inner `ambient_declaration` is the same edited rule.
    - The copy is named for its site, "after `declare`", as `_if_consequence` is for its site. It isn't named for tsc's "ambient context". Ambient bodies refuse a different set: they take `import A = B;`, which TS1079 refuses here. So that name stays free for them.
  - **Grammar,** in `packages/typescript/grammar.sittir.ts`, beside V7's constants and rules:
    ```ts
    const DECLARED = 'TypeScript AmbientDeclaration: `declare` takes a variable, class, enum, namespace, module, type alias or interface declaration or a function signature, never a function body, a generator, an import alias, a `using` declaration or a second `declare` (tsc TS1183, TS1040, TS1221, TS1079, TS1030, TS1491, TS1495)';
    const declared = (text: string, declaration: string) => ({ text, form: ['declare', { symbol: declaration }], kind: 'ambient_declaration', production: DECLARED });
    const DECLARED_WITNESSES = [
    	declared('declare function f() {}\n', 'function_declaration'),
    	declared('declare async function f() {}\n', 'function_declaration'),
    	declared('declare function* g() {}\n', 'generator_function_declaration'),
    	declared('declare import A = B;\n', 'import_alias'),
    	declared('declare declare const y: number;\n', 'ambient_declaration'),
    	declared('declare using d: Disposable;\n', 'using_declaration'),
    	declared('declare await using d: AsyncDisposable;\n', 'using_declaration'),
    	declared('export declare using d: Disposable;\n', 'using_declaration'),
    	declared('export declare function f() {}\n', 'function_declaration'),
    	declared('namespace N { declare using d: Disposable; }\n', 'using_declaration')
    ] as const;

    ambient_declaration: reauthored('accepts-invalid-syntax', DECLARED_WITNESSES, ($, original) =>
    	edit(original, { '1/0': $._declaration_after_declare, '1/1': variant('global'), '1/2': variant('module') })
    ),
    _declaration_after_declare: vocabulary(() =>
    	edit(copy('declaration', { name: '_declaration_after_declare' }), {
    		'.': narrow.except(match('function_declaration'), match('generator_function_declaration'), match('import_alias'), match('ambient_declaration'), match('using_declaration'))
    	})
    ),
    ```
    - `1/0` is the `declaration` arm of upstream's choice, member 1; `1/1` and `1/2` are the `global` and `module` arms (read from upstream's `grammar.json`, not run).
    - `ambient_declaration`'s `edits:` entry, `{ '1/1': variant('global'), '1/2': variant('module') }`, goes. The redefinition carries both variants, as `else_clause`'s carries its field (brainstorm, 2026-12-07). `edit()` applies variant patches through `transform` (read in `dsl/transform/transform.ts`, not run).
  - **Cause.** `accepts-invalid-syntax`. Each witness's form is one that upstream's `ambient_declaration` derives through `declaration`, hidden upstream, and that the edited rule doesn't, since the copy holds none of the five kinds. The copy is a `vocabulary` helper without `serves`, reached only from the witness-verified reauthoring, so it's verified. Upstream's prebuilt 0.23.2 wasm doesn't parse `using`. The witness test's upstream does, through the tree-sitter-javascript 0.25.0 override that V5's and V6's `using` witnesses rely on.
  - **Bindings:** none. `(ambient_declaration (_) @body)` takes any named child, and `(ambient_declaration) @declaration.ambient` takes the node. No claim names `declaration` under `ambient_declaration`.
  - **Parse,** measured on a scratch build of V7's grammar (6a56399a6's `grammar.json` with V7's rules) plus the copy:
    - All 188 typescript corpus entries parse as before, and so do all 1648 of the repo's hand-written `.ts` files.
    - The ten witness texts parse without error at 6a56399a6 and on the V7 build, and with an error after the copy. The recovered tree isn't predicted.
    - The controls parse without error before and after.
    - A tree-sitter conflict is stop 8.
  - **Parser size and states,** against the V7 scratch build:
    - `STATE_COUNT` 7808 (+18, 0.23%), `LARGE_STATE_COUNT` 1125 (+2), `SYMBOL_COUNT` 517 (+1) and `SUPERTYPE_COUNT` 38 (+1);
    - `parser.c` 11,554,977 bytes (+0.10%) and `parser.wasm` 1,945,271 bytes (+0.27%);
    - no conflict added;
    - parsing the 1648 files takes the same time: 1204 ms against 1216, the median of five interleaved runs, which is noise.

    The regen measures against V7's commit and sends the numbers to brainstorm with the sha. A rise of more than 10% in `STATE_COUNT` is a stop.
  - **API rows:**
    - `_declaration_after_declare` is a new supertype. By the § V intro's rule it gets no type, kind-id entry or guard, and `ambient_declaration`'s slot is `declaration` narrowed.
    - `ambient_declaration`'s declaration leaves out the five kinds. In the portable read and build, `declaration.ambient`'s `body` leaves out the paths they read. The regen's portable diff lists those paths; they aren't listed here.
  - **Tests, red first:** `packages/typescript/tests/acceptance.test.ts` gains `describe('a declaration tsc refuses after declare')`, in the file's `errorsOf` form.
    - It rejects the ten witness texts. All are red at 6a56399a6.
    - It accepts the sixteen texts under "What stays accepted". tsc accepts all sixteen, `declare module 'm' {}` in a script (checked).
  - **Placement:** on the rule-library branch, its own commit after V7's: the grammar, the tests and the regenerated outputs.
  - **Not in this row:**
    - A body inside `declare namespace`, `declare global` or `declare module`. tsc refuses `using`, statements and implementations there, and a namespace nested inside inherits the refusal. That proposal goes to brainstorm separately.
    - `declare module.exports: T`, Flow's form and `ambient_declaration`'s `module` arm, which tsc refuses (TS1005, checked). It's V9's.
- **V9:** Flow's `declare module.exports: T`. Upstream's `ambient_declaration` has a third arm, `seq('module', '.', alias($.identifier, $.property_identifier), ':', $.type, $._semicolon)`: Flow's declaration of a CommonJS module's export type. TypeScript's grammar has no such form. tsc 7.1.0-beta strict, 7.1.0-beta sloppy script and 6.0.3 strict refuse `declare module.exports: number;` (TS1005, checked 2026-12-07). The user approved the removal with its API row (2026-12-07, "that's fine").
  - **Grammar.** V8's `ambient_declaration` reauthoring drops the arm in a first patch set. The arm is an anonymous `seq` upstream, so no kind names it for `narrow.except`. The layer drops arms from the raw rule elsewhere already: `expression`'s reauthoring filters `original.members`, and `object`'s uses `withoutExportAndNewArms`. V8's callback becomes:
    ```ts
    const FLOW_MODULE_EXPORTS = "Flow's `declare module.exports: T`, a form TypeScript's grammar doesn't have (tsc TS1005)";
    const FLOW_MODULE_EXPORTS_WITNESSES = [
    	{ text: 'declare module.exports: number;\n', form: ['declare', 'module', '.', { symbol: 'identifier' }, ':', { symbol: 'predefined_type' }, { symbol: '_semicolon' }], kind: 'ambient_declaration', production: FLOW_MODULE_EXPORTS }
    ] as const;
    const withoutFlowModuleExports = (_$: unknown, member: any): any =>
    	choice(...member.members.filter((arm: any) => !(arm.type === 'SEQ' && arm.members[0]?.type === 'STRING' && arm.members[0].value === 'module')));

    ambient_declaration: reauthored('accepts-invalid-syntax', [...DECLARED_WITNESSES, ...FLOW_MODULE_EXPORTS_WITNESSES], ($, original) =>
    	edit(original, { 1: withoutFlowModuleExports }, { '1/0': $._declaration_after_declare, '1/1': variant('global') })
    ),
    ```
    - `edit()` applies its patch sets in order (`transform` in `dsl/transform/transform.ts`, read), so after the first set, `1/0` and `1/1` still name the `declaration` and `global` arms. A function value at a path is replace's function form, as `reservedShorthand` is. Neither is run here.
    - `variant('module')` and the `ambient_declaration_module` vocabulary rule in `rules:` go.
  - **Cause.** `accepts-invalid-syntax`, as V1's Flow witnesses are. The witness's form is the arm's members, which upstream's `ambient_declaration` derives and the edited rule doesn't.
  - **Bindings and vocabulary.**
    - Line 155, `(ambient_declaration_module) @declaration.module_property`, goes.
    - `declaration.module_property` leaves the vocabulary. Typescript is the only grammar that holds it. `ModuleProperty` goes from `packages/types/src/vocabulary/features/type-annotations/ambient-declarations/declaration.ts`, and `augment.ts` and `vocabulary-paths.ts` regenerate without it. Its glossary entry goes too.
    - The Go/Java plan's list of `AmbientDeclarations`' paths drops it.
  - **Parse.**
    - The upstream entry "Flow module.exports declarations" (`declarations.txt`) holds only this form, so it parses with an error, and the validators skip it as `parse-error`. No local entry restores it: its one shape is the kind that leaves. If the baseline check refuses the drop, stop.
    - No other corpus tree changes, and the repo's 1648 files parse unchanged (measured).
    - These still parse: `declare module 'm' {}`, `declare module M {}`, `declare global {}`, `module.exports = x;`, `declare const exports: { foo: string };` and `declare var module: { exports: number };`. tsc refuses `declare module M {}` (TS1540), a separate question that is not in this row.
  - **Parser size and states,** against the V8 scratch build: `STATE_COUNT` 7796 (−12), `LARGE_STATE_COUNT` 1007 (−118), `SYMBOL_COUNT` 516 (−1), `SUPERTYPE_COUNT` 38, `parser.c` 11,133,263 bytes (−3.7%) and `parser.wasm` 1,826,288 bytes (−6.1%). No conflict is added. The regen measures against V8's commit and sends the numbers to brainstorm with the sha.
  - **API rows** (approved, 2026-12-07):
    - the kind `ambient_declaration_module` (`TSKindId.AmbientDeclarationModule`) and its builder go;
    - `ambient_declaration` loses its `module` variant;
    - the portable path `declaration.module_property` goes, with `declaration.ambient`'s `body` arm for it.
  - **Tests, red first.** `packages/typescript/tests/acceptance.test.ts`'s V8 `describe` also rejects `declare module.exports: number;\n`, which is red at 6a56399a6. It accepts the five texts above that tsc takes, which is all of them except `declare module M {}`.
  - **Placement:** on the rule-library branch, its own commit after V8's: the grammar, the bindings line, the vocabulary path, the tests and the regenerated outputs.
- **V10:** an ambient body holds declarations only. tsc calls everything under `declare` an ambient context: the body of `declare namespace`, `declare module` or `declare global`, and of a namespace or module nested in one. Upstream holds `statement_block` in each body, and that block holds any `statement`. The user picked this tier (2026-12-07): the statement level only, measured at 3.2% with no conflict.
  - **What this row refuses** in an ambient body. tsc 7.1.0-beta strict, 7.1.0-beta sloppy script and 6.0.3 strict give the same codes (checked, 2026-12-07):
    - any statement that isn't a declaration (TS1036): `declare namespace N { f(); }`, `declare global { if (x) {} }`, `declare module 'm' { f(); }`, `declare namespace N { ; }`, and `export declare namespace N { f(); }` through V8's site;
    - a function with a body, `declare namespace N { function g() {} }` (TS1183), and a generator, `function* g() {}` (TS1183, TS1221);
    - `using` and `await using`: `declare namespace A { namespace B { using u: Disposable; } }` (TS1545), where the nested namespace is ambient too, and `declare namespace N { await using u: AsyncDisposable; }` (TS1546);
    - a nested `declare`, `declare namespace N { declare const y: number; }` (TS1038);
    - the same through an export: `declare namespace N { export function g() {} }` (TS1183), `declare namespace N { export declare const y: number; }` (TS1038) and `declare namespace A { export namespace B { f(); } }` (TS1036).
  - **What stays accepted** (checked):
    - `declare namespace N { let y: number; function g(): void; export const z: number; import a = M; interface I {} type T = 1; enum E { A } namespace B {} class C {} }`, so an ambient body keeps `import A = B`, which V8's site refuses;
    - `declare module 'm' { import y from 'z'; export default M; export = M; }`;
    - `declare global { interface W {} }`;
    - `declare namespace A.B { const y: number; }`;
    - `namespace N { f(); function g() {} }`, a body that isn't ambient.
  - **Not in this row:**
    - an ambient class's member bodies (TS1183) and field initializers (TS1039);
    - initializers on `let`, `var` and non-literal `const` (TS1039, TS1254);
    - `export =`, `export default` and `import … from` in a namespace (TS1063, TS1319, TS1147), which tsc refuses in every namespace, ambient or not.
  - **Ten copies along the body chain, V5's form.** The layer authors seven. Item 24 of the rule-library plan's tooling list mints the other three from the export copy. Each visible copy is shown under its source's name at every reference, so trees and kinds don't change for any text the row admits.
    - `_ambient_body` is `statement_block` whose item is `_statement_in_ambient_body`. It's shown as `statement_block`.
    - `_statement_in_ambient_body` is `statement` without its 17 statement kinds that aren't declarations, import or export. Its `export_statement` member is `_export_statement_in_ambient_body`, and its `declaration` member is `_declaration_in_ambient_body`.
    - `_declaration_in_ambient_body` is `declaration` without `function_declaration`, `generator_function_declaration`, `ambient_declaration` and `using_declaration`. Its namespace and module are the ambient copies.
    - `_export_statement_in_ambient_body` is `export_statement` whose two `declaration` fields hold `_declaration_in_ambient_body`. It carries `export_statement`'s variant edits (the rule-library plan's tooling item 24), so it mints the three forms its edit changes: the `default` supertype, `export_statement_default_declaration` and its `default` keyword form. Each minted form is shown under the source's form name. The forms its edit leaves unchanged are the source's own: the `from` forms, `export =` and `export as namespace`.
    - `_ambient_internal_module` and `_ambient_module` are `internal_module` and `module` holding `_module_with_ambient_body`, shown as `internal_module` and `module`.
    - `_module_with_ambient_body` is `_module` whose body is `_ambient_body`.

    V8's `_declaration_after_declare` holds the two ambient module copies, and `ambient_declaration_global`'s body is `_ambient_body`. So the chain starts at `declare`, and `export declare …` reaches it through V8's site.
  - **Grammar,** in `packages/typescript/grammar.sittir.ts`, beside V9's:
    ```ts
    const AMBIENT_BODY = 'TypeScript ambient context: the body of `declare namespace`, `declare module` or `declare global`, and of a namespace or module inside one, holds declarations only: no statement, no function or generator body, no `using` and no second `declare` (tsc TS1036, TS1183, TS1221, TS1545, TS1546, TS1038)';
    const inAmbientBody = (text: string, declared: string) => ({ text, form: ['declare', { symbol: declared }], kind: 'ambient_declaration', production: AMBIENT_BODY });
    const AMBIENT_BODY_WITNESSES = [
    	inAmbientBody('declare namespace N { f(); }\n', 'internal_module'),
    	inAmbientBody('declare namespace N { function g() {} }\n', 'internal_module'),
    	inAmbientBody('declare namespace N { function* g() {} }\n', 'internal_module'),
    	inAmbientBody('declare namespace A { namespace B { using u: Disposable; } }\n', 'internal_module'),
    	inAmbientBody('declare namespace N { await using u: AsyncDisposable; }\n', 'internal_module'),
    	inAmbientBody('declare namespace N { declare const y: number; }\n', 'internal_module'),
    	inAmbientBody('declare namespace N { ; }\n', 'internal_module'),
    	inAmbientBody("declare module 'm' { f(); }\n", 'module'),
    	inAmbientBody('export declare namespace N { f(); }\n', 'internal_module'),
    	inAmbientBody('declare namespace N { export function g() {} }\n', 'internal_module'),
    	inAmbientBody('declare namespace N { export declare const y: number; }\n', 'internal_module'),
    	inAmbientBody('declare namespace A { export namespace B { f(); } }\n', 'internal_module'),
    	{ text: 'declare global { if (x) {} }\n', form: ['declare', 'global', { symbol: 'statement_block' }], kind: 'ambient_declaration', production: AMBIENT_BODY }
    ] as const;
    const NOT_IN_AMBIENT_BODY = ['debugger_statement', 'expression_statement', 'statement_block', 'if_statement', 'switch_statement', 'for_statement', 'for_in_statement', 'while_statement', 'do_statement', 'try_statement', 'with_statement', 'break_statement', 'continue_statement', 'return_statement', 'throw_statement', 'empty_statement', 'labeled_statement'];
    const STATEMENT_BLOCK_TERMINATOR = { 3: field('terminator') };
    const ambientModules = ($: Readonly<Record<string, SymbolRule<string>>>) => ({ 3: alias($._ambient_module, $.module), 4: alias($._ambient_internal_module, $.internal_module) });
    const ambientBody = ($: Readonly<Record<string, SymbolRule<string>>>) => ({ '1/body:/0': alias($._ambient_body, $.statement_block) });

    ambient_declaration: reauthored('accepts-invalid-syntax', [...DECLARED_WITNESSES, ...FLOW_MODULE_EXPORTS_WITNESSES, ...AMBIENT_BODY_WITNESSES], ($, original) =>
    	edit(original, { 1: withoutFlowModuleExports }, { '1/0': $._declaration_after_declare, '1/1': variant('global') })
    ),
    ambient_declaration_global: vocabulary(($) => seq('global', field('body', alias($._ambient_body, $.statement_block)))),
    _declaration_after_declare: vocabulary(($) =>
    	edit(copy('declaration', { name: '_declaration_after_declare' }), {
    		...ambientModules($),
    		'.': narrow.except(match('function_declaration'), match('generator_function_declaration'), match('import_alias'), match('ambient_declaration'), match('using_declaration'))
    	})
    ),
    _ambient_body: vocabulary(($) => edit(copy('statement_block', { name: '_ambient_body' }), { ...STATEMENT_BLOCK_TERMINATOR, '1/0': $._statement_in_ambient_body })),
    _statement_in_ambient_body: vocabulary(($) =>
    	edit(copy('statement', { name: '_statement_in_ambient_body' }), {
    		0: $._export_statement_in_ambient_body,
    		4: $._declaration_in_ambient_body,
    		'.': narrow.except(...NOT_IN_AMBIENT_BODY.map((kind) => match(kind)))
    	})
    ),
    _export_statement_in_ambient_body: vocabulary(($) =>
    	edit(copy('export_statement', { name: '_export_statement_in_ambient_body' }), {
    		'0/1/2/0': field('declaration', $._declaration_in_ambient_body),
    		'0/1/2/1/1/0': field('declaration', $._declaration_in_ambient_body)
    	})
    ),
    _declaration_in_ambient_body: vocabulary(($) =>
    	edit(copy('declaration', { name: '_declaration_in_ambient_body' }), {
    		...ambientModules($),
    		'.': narrow.except(match('function_declaration'), match('generator_function_declaration'), match('ambient_declaration'), match('using_declaration'))
    	})
    ),
    _ambient_internal_module: vocabulary(($) => edit(copy('internal_module', { name: '_ambient_internal_module' }), { 1: $._module_with_ambient_body })),
    _ambient_module: vocabulary(($) => edit(copy('module', { name: '_ambient_module' }), { 1: $._module_with_ambient_body })),
    _module_with_ambient_body: vocabulary(($) => edit(copy('_module', { name: '_module_with_ambient_body' }), ambientBody($))),
    ```
    - **Paths,** read from upstream's `grammar.json`, not run:
      - `statement`'s member 0 is `export_statement` and member 4 is `declaration`.
      - In `export_statement`'s redefinition (layer line 934), `0/1/2/0` and `0/1/2/1/1/0` are its two `declaration` fields: the plain arm and the `default` arm. These are the paths V6's `export` part writes on the `default` form as `1/2/0` and `1/2/1/1/0`.
      - `declaration`'s members 3 and 4 are `module` and `internal_module`; member 4 sits in `prec('declaration', …)`, which a path passes through.
      - `internal_module`'s and `module`'s member 1 is `_module`.
      - `_module`'s member 1 is its `body` field, whose arm 0 is `statement_block`.
      - `statement_block`'s member 1 is its repeat, and member 3 is the optional automatic semicolon.

      If enrich's `statements` field needs its own segment, the block's item is `'1/statements:/0'`.
    - **Edits don't travel into a copy** (the authoring spec §4.1). So `_ambient_body` restates `statement_block`'s `terminator` field, and the `edits:` entry `statement_block: { 3: field('terminator') }` becomes `statement_block: STATEMENT_BLOCK_TERMINATOR`, so one constant serves both.
    - The generated bindings layer's `_module: { '0/0/2': alias('qualified_identifier') }` names `_module` only. Not checked: that the bindings generator emits the same alias for `_module_with_ambient_body`. If `declare namespace A.B {}` reads `nested_identifier` after the regen, stop.
    - **Options.** `statement_block`'s preferences (`before` and `terminator:`, line 307) reach `_ambient_body`: a copy made by `copy()` inherits its source's options (§4.1). Not run.
    - **Written list.** `NOT_IN_AMBIENT_BODY` is upstream's `statement` arms without `export_statement`, `import_statement` and `declaration` (checked against upstream's `grammar.json`). A statement kind upstream adds later stays admitted until it's added here, as V7's written lists cost.
    - **V6's literal edits.** If V6's `export_statement_default` literal-symbol edits stay (engine-api's `export` report), they are edits on a form, not variant edits. So item 24 doesn't carry them, and the copy's `export_statement_default_declaration` would keep the `declaration` field that the source's form drops in the parser. Not checked. If the regen shows the copy's form with a field the source's form lacks, stop.
  - **Cause.** `accepts-invalid-syntax`, on `ambient_declaration`, whose witnesses gain the thirteen above. The copies, `ambient_declaration_global` and V8's helper are reached only from that reauthoring, so they're verified helpers.
    - Each witness's top-level form, `['declare', <namespace or module>]`, is one the edited rule still derives: the refusal lies inside the child's body.
    - Not checked: that the witness judge accepts a witness whose refused form sits below the named child. The witness test parses each text with both parsers, and every text parses with an error after the copies (measured). If the judge refuses a witness, stop.
  - **Visible names.** `statement_block`, `internal_module`, `module`, `export_statement_default_declaration` and its `default` keyword form are shown by their copies under their own names. So no copy name becomes a kind, a builder, a route segment or a sub-factory name (the visible-names ruling).
    - The four hidden supertype copies (`_statement_in_ambient_body`, `_declaration_in_ambient_body`, `_export_statement_in_ambient_body` and its `default` form) get no type and no kind-id entry. A slot that holds one is typed as its source narrowed, by the § V intro's rule.
  - **Bindings:** none. The claims match the displayed kinds: `(internal_module) @declaration.module`, `(module) @declaration.module.external`, and `(internal_module body: (statement_block statements: (_) @statements))` and `module`'s, which the aliases show. Not checked: that the bindings compiler resolves a claim through an alias of a copy. No V5–V9 copy is shown as a visible kind. If a claim finds no slot, that's stop 6.
  - **Parse,** measured on scratch builds of V9's grammar with the ten copies:
    - The repo's 1648 files parse unchanged.
    - Upstream `declarations.txt` "Ambient declarations" holds `declare module Foo { break; continue; debugger; … finally { } }`, which tsc refuses (TS1036), so it parses with an error.
    - Under the rule for rejected upstream syntax, `local.txt` gains that entry with only `declare module Foo {` respelled `namespace Foo {`. That body isn't ambient, so every statement row stays. local.txt's own "Ambient declarations with for-let" changes the same way, in place. Both parse without error after the copies (measured). Their trees come from the built parser.
    - The respelling uses `namespace` rather than `module`, so V11 needn't change it again.
    - If the baseline check refuses the drop, stop. No other corpus tree changes.
  - **Parser size and states,** against the V9 scratch build:
    - `STATE_COUNT` 8047 (+251, 3.2%), `LARGE_STATE_COUNT` 1033, `SYMBOL_COUNT` 527 and `SUPERTYPE_COUNT` 42;
    - `parser.c` 11,393,610 bytes (+2.3%) and `parser.wasm` 1,894,917 bytes (+3.8%);
    - no conflict added.
    - Without the export copy, six copies measure 8128, more than the ten.

    The regen measures against V9's commit and sends the numbers to brainstorm with the sha. A rise of more than 10% in `STATE_COUNT` is a stop. Parse time isn't measured.
  - **API rows:**
    - No new type or kind-id entry: the hidden copies under "Visible names" get none.
    - An ambient namespace's and module's `statements` take the copy's shape: a slot that holds a copy is typed as its source narrowed (§4.1). So building `declare namespace N { f(); }` or `declare namespace N { export function g() {} }` is a type error, in read and build. The regen's portable diff lists the paths; they aren't listed here.
  - **Tests, red first:** `packages/typescript/tests/acceptance.test.ts` gains `describe('an ambient body holds declarations only')`, in the file's `errorsOf` form.
    - It rejects the thirteen witness texts, red at 6a56399a6.
    - It accepts the five texts under "What stays accepted", and also `declare namespace N { export const y: number; export function g(): void; export namespace B { let z: number; } }` and `declare module 'm' { export default M; export = M; export * from 'x'; export { a } from 'b'; }`, which keep the export forms the copy leaves unchanged (measured).
    - The two local corpus entries above.
  - **Placement:** on the rule-library branch, its own commit after V9's and after item 24 of the rule-library plan's tooling list: the grammar, the tests, the corpus entries and the regenerated outputs.
- **V11:** `module` takes only a string name. TypeScript spells an internal module `namespace`. tsc 7.1.0-beta and 6.0.3 refuse `module` with an identifier or qualified name as an error, TS1540: "A 'namespace' declaration should not be declared using the 'module' keyword". It does so in strict, sloppy and module code, and `--ignoreDeprecations 6.0` doesn't silence it (checked, 2026-12-07). Not checked: tsc 5.x, which isn't installed here. The user ruled to refuse it (2026-12-07, "refuse it").
  - **What this row refuses** (TS1540 in every mode above): `module M {}`, `declare module M {}`, `declare module Foo.Bar {}`, `export module M {}`, and `declare namespace A { module B {} }` through V10's ambient copy.
  - **What stays accepted** (checked): `declare module 'm' {}`, `namespace N {}`, `declare namespace N.M {}` and `module.exports = 1;`.
  - **Grammar.** `module` holds a copy of `_module` whose `name` holds only `string`. `internal_module` keeps identifier and qualified names. `_module` carries both the name and the body, so V10's ambient `module` takes a second copy with both restrictions.
    ```ts
    const MODULE_STRING_NAME = 'TypeScript ModuleDeclaration: `module` takes a string, an ambient module\'s name; an identifier or qualified name is a namespace, spelled `namespace` (tsc TS1540)';
    const moduleNamed = (text: string, name: string) => ({ text, form: ['module', { symbol: name }, { symbol: 'statement_block' }], kind: 'module', production: MODULE_STRING_NAME });
    const MODULE_STRING_NAME_WITNESSES = [
    	moduleNamed('module M {}\n', 'identifier'),
    	moduleNamed('declare module M {}\n', 'identifier'),
    	moduleNamed('declare module Foo.Bar {}\n', 'nested_identifier'),
    	moduleNamed('export module M {}\n', 'identifier'),
    	moduleNamed('declare namespace A { module B {} }\n', 'identifier')
    ] as const;
    const STRING_NAME_ONLY = { '0/name:': narrow.except(match('identifier'), match('nested_identifier')) };

    module: reauthored('accepts-invalid-syntax', MODULE_STRING_NAME_WITNESSES, ($, original) => edit(original, { 1: $._module_with_string_name })),
    _module_with_string_name: vocabulary(() => edit(copy('_module', { name: '_module_with_string_name' }), STRING_NAME_ONLY)),
    _ambient_module_with_string_name: vocabulary(($) => edit(copy('_module', { name: '_ambient_module_with_string_name' }), { ...STRING_NAME_ONLY, ...ambientBody($) })),
    ```
    - V10's `_ambient_module` holds `{ 1: $._ambient_module_with_string_name }`. `copy('module')` reads `module`'s redefinition, and V10's edit replaces member 1.
    - `_module`'s member 0 is its `name` field, whose content is the choice of `string`, `identifier` and `nested_identifier` (read from upstream's `grammar.json`, not run).
    - Neither copy holds `nested_identifier`, so the bindings layer's `qualified_identifier` alias has nothing to reach in them.
  - **Cause.** `accepts-invalid-syntax`. Each witness's form is one that upstream's `module` derives through `_module`, hidden, and that the edited rule doesn't. The two copies are verified helpers.
  - **Bindings:** none. `(module) @declaration.module.external` takes the node, and its `name` claim takes any child.
  - **Parse,** measured on a scratch build of V10's ten copies plus these two:
    - The repo's 1648 files parse unchanged; none holds a `module` with an identifier name.
    - Five corpus entries hold one and parse with an error: upstream `declarations.txt` "Import aliases in modules" (`module C`), "Export import aliases" (`module M`, `export module N`) and "Ambient module declarations" (`module Promise`), plus V10's two local "Ambient declarations" entries (`declare module Foo.Bar`).
    - Under the rule for rejected upstream syntax, `local.txt` gains the three upstream entries with each `module <name>` respelled `namespace <name>`, and V10's two local entries are respelled in place. All five parse without error after the change (measured). Their trees come from the built parser.
    - If the baseline check refuses the drop, stop. No other corpus tree changes.
  - **Parser size and states,** against the V10 scratch build: `STATE_COUNT` 8057 (+10, 0.12%), `LARGE_STATE_COUNT` 1034, `SYMBOL_COUNT` 529 (+2) and `SUPERTYPE_COUNT` 42, with `parser.c` +0.14% and `parser.wasm` +0.33%. No conflict is added. The regen measures against V10's commit, and a rise of more than 10% in `STATE_COUNT` is a stop.
  - **API rows:** no kind or path changes. `module`'s `name` slot narrows from a string, identifier or qualified name to a string, in read and build. So `declaration.module.external`'s `name` takes a string only, and `ir.module({ name })` with an identifier is a type error.
  - **Tests, red first:** `packages/typescript/tests/acceptance.test.ts` gains `describe('module takes a string name')`. It rejects the five witness texts, red at 6a56399a6, and accepts the four texts above. The five corpus entries above.
  - **Placement:** on the rule-library branch, its own commit after V10's: the grammar, the tests, the corpus entries and the regenerated outputs.

### E: a comma with no meaning to name

- **E1:** python's `trailingComma` goes from the portable API at bindings lines 80, 96, 230, 249, 260 and 263, and from `clause.comprehension.for`. Render writes the comma where the form requires it, a one-element tuple, and otherwise as a preference. Each site gets `for_in_clause`'s low-level treatment: a `trailing_comma` field with `preference('blank')` (grammar lines 217 and 431), and the bindings capture it `@dropped` with a reason. The field keeps its token name; the 12-01 ruling keeps token names at the low level.
- `statement.print`'s comma is N4, not E1.

### L: the fields sittir's grammar layers author

Every one is a row above: ts `from_clause` (C8), `header` (C4), `attribute_kind` (N24), `optionality` (U5), `accessor` (N29), `opening`/`closing` (V1), `value` on `asserts` (C12), `type` on `lookup_type` (N18), `left`/`right` on `union_type` and `intersection_type` (C10); rust `trait_clause` (C17), `left`/`right` on `or_pattern` (C10); python `in_clause` (N3), `sign` (N8), and `union_pattern`'s `left`/`right` (C10). Rust's `_let_chain` `left`/`right` stay: the chain stays binary.

### S: sub-grammars (ruled 2026-12-03; the bindings spec §3.5)

Today was read at master `79b8ef5de`. The check (Task 2) reports an alias whose target crosses a sub-grammar's boundary, and a slot whose type spells kinds of two levels, one of them a sub-grammar, outside an `AnyWith…` type. The host is `expression`, `statement` and `declaration`; other namespaces belong to no level. A python approximation of the check over master's vocabulary reports 96 slots. The M, P, X and Y rows resolve them all. The approximation and its list are in sittir-design's scratchpad; Task 2's first run is the list of record. At `f9265215b` it reports 9 aliases and 61 slots, and the rows below resolve them, read at the after-state of the rows the rule-library branch carried, and Y10 and Y11 resolve the two slots the Go/Java plan's O17 and O23 brought after the census, `expression.member_reference.object` and `clause.case.switch.labels` (the user, 2026-12-10).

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
| M8 | rust, `metavariable` in the host's rules | `fn $f() {}` outside a macro | rustc rejects `$` outside a macro's token trees, and none of the corpus's ten metavariables is outside one. A grammar patch, `accepts-invalid-syntax`: `metavariable` leaves `_type`, `_expression_except_range`, the 18 host field sites `node-types.json` lists (function, method and signature names, `call_expression.function`, the `use` and `attribute` paths, the range-pattern bounds, `pub(in …)` paths) and the layer's `attributed_type_parameter` choice. The 17 type-parameter slots that spell `V.Identifier.Metavariable<G>` drop it (the check reports them once M7 moves the metavariable beneath `macro`, since `identifier` belongs to no level) | member-level, where an edit can drop the arm; otherwise a reauthor with the cause and one witness per site. Task 1 Step 4 lists the sites in `grammar.json` |

**O1, the fragment table.** The spec says a fragment names a host kind-set. Proposed: an authored type in the macro feature folder, `V.Macro.Metavariable.Fragment<G>`, keyed by the refinement's last segment: `expression` → `V.Expression.Any<G>`, `type` → `V.Type.Any<G>`, `pattern` → `V.Pattern.Any<G>`, `identifier` → `V.Identifier.Any<G>`, `block` → `V.Statement.Block<G>`, `statement` → `V.Statement.Any<G>`, `literal` → `V.Literal.Any<G>`, `token_tree` → `V.Macro.TokenTree<G>`, `item` → `V.Statement.Declaration<G>` (the base alias rust's `_declaration_statement` names), `path` → `V.Identifier.Any<G>`, `lifetime` → `V.Identifier.Lifetime<G>`, `meta` → `V.Attribute.Any<G>`, `visibility` → `V.Modifier.Visibility.Any<G>` (generated as `V.Pattern.Tuple.Any<G>` is; nothing names it today). Read from `augment.ts` at `79b8ef5de`, not type-checked.

#### P: the pattern aliases go

| # | grammar, path | source | today → after | edit |
|---|---|---|---|---|
| P1 | the base, `pattern.member`, `pattern.subscript` | `a.b = 1`, `a[0] = 1` | the two aliases leave the base's `Pattern.Any` (2026-11-22's ruling, reversed 2026-12-03) | the alias declarations; `augment.ts` regenerates |
| P2 | the target slots | below | `V.Pattern.Any<G>`, or a spelled union of patterns and expressions → `V.Pattern.AnyWithExpression<G>` | each slot's interface |
| P3 | ts `pattern.non_null` | `x! = 1`, `[a!] = x` | the alias goes: tsc reads `x!` as a target as a `NonNullExpression`, so it reads `expression.cast.non_null` in P2's slots | the alias declaration |

P2's slots, with N22's and N23's names. Each holds a member or a subscript as an assignment target, which tsc and `ast` read as an expression:
- `clause.comprehension.for.target` (today `left`): python `[x for a.b in c]`;
- `element.resource.target` (C3's `element.resource{value, target?}`): python `with f() as a.b:`;
- `pattern.tuple.elements`: python `a, b.c = x`;
- `pattern.rest.pattern`: ts `[...a.b] = x`, python `*a.b, c = x`;
- `pattern.object.pair.value`: ts `({k: a.b} = o)`;
- `pattern.assignment.name` (today `left`): ts `[a.b = 1] = x`.

Already `V.Pattern.AnyWithExpression<G>`: `expression.assignment.left`, `.compound.left`, `clause.catch.name`, and `statement.loop.for_each.target` (ts `for (a.b of c)`, python `for a.b in c:`; N23 and C4 on the rule-library branch). Staying `V.Pattern.Any<G>`: `declaration.variable.pattern.name` (tsc's `BindingPattern`), `pattern.object.properties` and `pattern.object.assignment.name` (a shorthand holds an identifier), and the case patterns (R1).

#### X: the other aliases that crossed

| # | grammar, path | source | today → after | edit |
|---|---|---|---|---|
| X1 | rust `type.macro` | `type T = m!();` | alias of `expression.call.macro` → a kind, `type.macro{function, arguments}` (rustc's `TyKind::MacCall`, syn's `TypeMacro`). The check's 21 type slots (22 declarations: two features declare `declaration.member.field.type`) that spell `V.Expression.Call.Macro<G>` beside `V.Type.Any<G>` drop it | a kind the `_type` site decides (the spec's §9): the layer names `_type`'s `macro_invocation` arm `macro_type`, and the claim reads it |
| X2 | rust `pattern.macro` | `let m!() = x;` | → a kind, `pattern.macro{function, arguments}` (rustc's `PatKind::MacCall`, syn's `PatMacro`) | as X1, at `_pattern`'s `macro_invocation` arm, `macro_pattern` |
| X3 | rust `pattern.const` | `const { N } => …` | alias of `statement.block.const` → a kind, `pattern.const`, with `statement.block.const`'s members (syn's `Pat::Const`) | as X1, at `_pattern`'s `const_block` arm, `const_pattern` |
| X4 | python `expression.rest` | `*a` in an expression position | alias of `pattern.rest` → a kind, `expression.rest{value}` (`ast`'s `Starred`) | a kind its site decides; Task 1 Step 6 reads which python rule the alias serves and whether that kind brings `V.Pattern.Any<G>` into the 22 python expression slots that spell it beside `V.Expression.Any<G>` (`element.resource.target` is also P2's). If it does, they drop it |
| X5 | python `declaration.parameter.rest` | `def f(*args):` | alias of `pattern.rest` → the parameter kind `declaration.parameter.variadic{name}` (`ast`'s `arguments.vararg`, an `arg`; the vocabulary's word for C's and rust's variadic parameter) | a kind the parameter-list site decides |
| X6 | python `declaration.parameter.tuple` | python 2's `def f((a, b)):` | the alias goes: python 2's `ast` holds an expression `Tuple` among `args`, so the parameter slots admit `pattern.tuple` beside `Declaration.Parameter.Any` through `V.Declaration.Parameter.AnyWithPattern<G>`, owned by `python-declarations` | the alias declaration; the parameter slots' interfaces |
| X7 | python `type.expression` | `x: int \| None` | the alias goes; python's annotation slots, the check's 17 that spell `V.Expression.Any<G>` and `V.Pattern.Rest<G>` beside `V.Type.Any<G>` (Y9's qualifier aside), take `V.Type.AnyWithExpression<G>`, owned by `python-type-forms`, whose expression arm is gated on it (§4.5), so typescript's and rust's slots keep `Type.Any`. `V.Type.AnyWithBounds<G>` and `V.Type.AnyWithTypeArgument<G>` take it in place of `Type.Any`: python's bounds (`[T: int]`) and type arguments (`list[int]`) are annotations too, which the alias hid from the check's 17 (engine-api, 2026-12-04) | the alias declaration; each slot's interface; the two unions |

`declaration.member.macro` places a host kind beneath the host, so it stays.

#### Y: the check's other reports (census 2026-12-03)

`tool bindings-inventory --slots` at `79b8ef5de` gives the kinds each slot's claims hold. The approximation's remaining reports resolve as follows.

| # | grammar, path | source | today → after | edit |
|---|---|---|---|---|
| Y1 | the case-pattern slots: `clause.case.match.pattern`, `pattern.or.left`, `.right`, `pattern.expression.call.construct.fields` and `.arguments` (H17's), `pattern.struct.field.pattern` | `Some(m!()) \| 1` | each interface spells `V.Expression.Any<G>` and, in rust's, `V.Type.Primitive<G>`. No claim puts either there: the only host kinds are `expression.call.macro` and `statement.block.const`, which X2 and X3 take. Both arms leave the interfaces. Python's value pattern `case Color.RED:` reads `identifier.qualified`, which belongs to no level | the six interfaces |
| Y2 | rust `pattern.tuple` | `(\|x\| x, 1)` as a pattern | `tuple_pattern` admits `closure_expression`, which reads `expression.lambda` in `pattern.tuple.elements`. rustc rejects a closure in a pattern, and no corpus tuple pattern holds one. A grammar patch, `accepts-invalid-syntax` | member-level, dropping the arm; otherwise a reauthor with the cause and a witness |
| Y3 | rust `declaration.type_parameter.default` | `T = Vec<u8>` | the interface spells `V.Statement.Block<G>`, which no claim puts there. It leaves; X1 and M8 take the macro call and the metavariable | the interface |
| Y4 | python `pattern.tuple.bare`, `pattern.rest` read as values | `x = *a, b`, `f"{*a, b}"` | an assignment's or augmented assignment's right side and an interpolation hold python's `pattern_list`, which reads `pattern.tuple.bare` with `pattern.rest` inside. `ast` reads both as expressions (`Tuple`, `Starred`), so they read `expression.collection.tuple.bare` and X4's `expression.rest` | a kind each value site decides: the layer names `pattern_list` at those sites. Task 1 Step 7 lists the sites |
| Y5 | python `**kwargs` | `def f(**kw):` | `map_rest_pattern` reads `pattern.rest.map` in the parameter lists → the parameter kind `declaration.parameter.variadic.keyword{name}` (python's `VAR_KEYWORD`, `ast`'s `arguments.kwarg`), a refinement of variadic, so `is.declaration.parameter.variadic` holds for `**kw` | a kind the parameter-list site decides, as X5 |
| Y6 | rust's bare-type parameter | `fn(u8)`, `fn f(u8);` in a 2015 trait | the parameter lists admit a type through `V.Declaration.Parameter.AnyWithType<G>`, which goes: syn's `BareFnArg{name: None, ty}` makes it a `declaration.parameter{type}` with no name. The slots are `declaration.function.parameters`, `declaration.function.signature.parameters`, `type.function.parameters` and the method lists the union types | grammar: the layer's `attributed_parameter` arm `$._type` becomes `alias(field('type', $._type), $.parameter)`; Task 1 Step 8 reads the `'_'` arm beside it |
| Y7 | rust `attribute.input` | `#[a = "x"]`, `#[derive(Debug)]`, `#![inner]` | `input` holds a token tree or an expression → two members (the user, 2026-12-07, "B: a name wherever there is one": rust's input isn't parsed, so it isn't `arguments`). `tokens` is the delimited token tree, as `expression.call.macro.arguments` holds one (syn's `Meta::List.tokens`). `value` is `Expression.Any` (syn's `MetaNameValue.value`, rustc's `AttrArgs::Eq`). `path` and the flag `inner` read as today | bindings lines 530–531 at 62b46151c: the `value:` line's `@input` → `@value`, and the `arguments:` line's `@input` → `@tokens`. Vocabulary: `RustDeclarations`' `Attribute` loses `input?` and gains `tokens?` (the token-tree arms `input` admits today) and `value?: V.Expression.Any<G>`. `inner` stays there, and `path?` moves to `Attributes` (the Go/Java plan's § E10's features: one shared attribute shape) |
| Y8 | rust, a primitive type in a token tree | `m!(i32)`, `$($t:ty),* => i32` | `_non_special_token` admits `primitive_type`, which reads `type.primitive.*` in `macro.token_tree.tokens` and `macro.repetition.*.tokens`. rustc reads `i32` in a token tree as an identifier token → `identifier` | grammar: the layer aliases `_non_special_token`'s `primitive_type` arm as `identifier` |
| Y9 | python `identifier.qualified` from `member_type` | `x: typing.List` | `member_type` reads `identifier.qualified{qualifier}`, and its `base_type` brings python's expressions and `type` node into `identifier.qualified.qualifier`. `ast` reads `typing.List` in an annotation as an `Attribute`, so it reads `expression.attribute{object, property}`, as python's `attribute` does, and X7's annotation union admits it. The qualifier then holds identifiers and qualified names only | bindings lines 295–296: `@identifier.qualified` → `@expression.attribute`, `@qualifier` → `@object`, and the name's capture `@property`; Task 1 Step 9 reads `member_type`'s fields |
| Y10 | java `expression.member_reference.object` | `int[]::new`, `String::valueOf` | `V.Expression.Any<G> \| V.Type.Any<G>` → `V.Expression.AnyWithType<G>`: javac holds the qualifier as one `JCExpression` (§3.5 rule 3's reuse form). Go's union is shared, its type arm gated on go's feature or member-references (the user, 2026-12-10, "Share go's union") | `go-expressions/expression.ts`: the type arm's gate takes `features.GoExpressions \| features.MemberReferences`; `member-references/expression.ts`: `object`'s type |
| Y11 | go and java `clause.case.switch.labels` | go `case 1, 2:`, `case []int:`; java `case String s ->` | `V.Clause.Case.Label.Default<G> \| V.Expression.Any<G> \| V.Pattern.Any<G> \| V.Type.Any<G>` → `V.Clause.Case.Label.Default<G> \| V.Expression.AnyWithType<G> \| V.Expression.AnyWithPattern<G>`: go's type-switch values through go's union (§4.5), java's patterns through declaration-patterns' union (the user, 2026-12-10, "Java's pattern union"). Java's labels also type-admit a bare type, which javac's labels don't hold | `multiway-branch/clause.ts`: `labels`' type |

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
| H17 | `pattern.struct` (rust `S { a: p }`, python `Point(1, x=2)`), `.tuple` (rust `S(a, b)`) | one kind, `pattern.expression.call.construct{type?, arguments?, fields?, name?}`: the positional subpatterns are `arguments`, the named ones `fields` (each a `pattern.element.struct.field`, H15), and `name` is C#'s designation. `pattern.struct` and `.tuple` go. Only C# holds `name` (Java's record patterns bind no name), so it's C#'s area content and lands with C#'s bindings. Declared in `StructPatterns`, it would give python and rust, which compose that feature, a `composed-not-claimed` row. The branch authors `type?`, `arguments?` and `fields?`. Python's `class_pattern` holds every subpattern in one list, keyword ones included. Reauthoring it to order them fails: enrich lifts the ordering's choice arm and renames every item (engine-api's probe, 2026-12-04). The user ruled (B) on 2026-12-05: the routes split one list by its items' kind, a narrow tooling exception on the branch in its own commit before python's H17. A `case_pattern` holding a `keyword_pattern` routes to `fields`, the rest to `arguments`, and python's tree is unchanged. `case P(x=1, 2):`, which CPython refuses ("positional patterns follow keyword patterns"), is a recorded variance with that witness. A build can't emit it, since `arguments` render before `fields`. Rust's struct patterns didn't build: under one path the build picked an arm by `type`'s kind, and once the merge with alias identity reads `type_identifier` as `identifier`, both arms' `type` admits the same kinds. The user ruled on 2026-12-05 that the list given picks the form (the generated-builders spec, "A struct pattern's two forms are one path"), a narrow tooling exception in its own commit after the merge: the rule-library plan's Task 1d Part A. It replaces the same day's build fix (text seats as the leaf kind each candidate arm declares), which can't tell the two apart once both declare `identifier` | C#'s CS8: Roslyn's one `RecursivePatternSyntax`, mirroring construction |
| H18 | `macro.rule` (M1); `macro.metavariable` and its fragments (M6, M7); O1's `V.Macro.Metavariable.Fragment<G>` | `macro.clause.case.match{matcher, transcriber}`; `macro.identifier.metavariable` and `.expression`, `.type` … (M6's fifteen); `V.Macro.Identifier.Metavariable.Fragment<G>` | B4.8, B4.9 |
| H19 | a token-class capture in a type, pattern or macro position (`["keyof" "readonly" "unique"] @keyword.operator` on typescript's type nodes) | the root before the class, pinned on the sub-grammar node: `(index_type_query "keyof" @type.keyword.operator)`, and likewise `@pattern.*` and `@macro.*` | §2.1 |

Flow's `*` (`type.existential`) and `?T` (`type.maybe`) are syntax tsc rejects, so they're grammar patches V3 and V4 (§ V), not mirrored paths.

### A: accessors (ruled 2026-12-08 and 2026-12-09; the bindings spec, Decided, "Accessors are kinds of their own")

The user, 2026-12-08: a getter and a setter are kinds under an accessor subnamespace ("let it be a kind under an accessor subnamespace", then "declaration.member.accessor.* yes"), and a setter holds one `parameter`, with python's `self` implicit ("self has to be implicit"). The user, 2026-12-09, on how far that reaches: "Accessors only". Every other python method keeps `self` or `cls` first in `parameters`, as Python's `ast` keeps it in `FunctionDef.args` (checked on CPython 3.15), so nothing outside these rows changes.

Today was read at master `93d1d6a88`, and the typescript setter's low-level `parameter` field at the rule-library branch's `3a4d20cac`. Python's read was probed at `0fde62fd0`, whose python `bindings.scm` is master's: `@x.setter def x(self, v)` reads `parameters: [self, v]`, and `def x(self, v, w)` and `def x(v)` under `@x.setter` read as setters too.

| # | grammar, source | today → after | edit |
|---|---|---|---|
| A1 | ts `get x() { return 1 }`, `set x(v) {}`; py `@property def x(self)`, `@x.setter def x(self, v)` | `declaration.member.property.getter` → `declaration.member.accessor.getter` and `.setter` → `declaration.member.accessor.setter`, with their visibility refinements (`.private`, `.protected`, `.public`). `declaration.member.accessor` is a namespace, not a kind: tsc's `AccessorDeclaration` is the union of `GetAccessorDeclaration` and `SetAccessorDeclaration`, not a node of its own | ts `bindings.scm` lines 37, 41–44 and 47–49, py lines 25–26: each claim's capture. The interfaces move from `features/methods/accessors/declaration.ts`'s `Property` namespace to `Member.Accessor`, and `features/visibility/class-visibility/declaration.ts`'s and `features/type-annotations/declaration.ts`'s with them |
| A2 | ts `interface I { get x(): T; set x(v); }`, `abstract class C { abstract get x(): T }` | `declaration.member.property.signature.getter` → `declaration.member.accessor.getter.signature`, `.signature.setter` → `declaration.member.accessor.setter.signature`, `.signature.abstract.getter` → `declaration.member.accessor.getter.signature.abstract` and `.signature.abstract.setter` → `declaration.member.accessor.setter.signature.abstract`, each with its access-level paths. A getter was a value of `property`'s accessor, after `signature`; it is now a kind, and `signature` a kind beneath it, as `declaration.member.method.signature.abstract` reads (§3.3, "A path is written in one order"). `declaration.member.property.signature` and `.signature.abstract` stay: typescript's `abstract accessor x` claims the second (line 115) | ts lines 62, 66–69, 72–74, 82, 86–89 and 92–94; `features/methods/accessors/accessor-signatures/declaration.ts` and `class-visibility` |
| A3 | ts bound names | `boundKindName` leaves `accessor` out, as it leaves `member` out, since no other name under `declaration.member` is `getter` or `setter` (`vocabularyShortened`). In `packages/typescript/grammar.bindings.ts`'s `renames`: `method_definition_getter` `getter_property_declaration` → `getter_declaration`, `method_definition_setter` → `setter_declaration`, `method_signature_getter` `getter_signature_property_declaration` → `signature_getter_declaration`, `method_signature_setter` → `signature_setter_declaration`, `abstract_method_signature_getter` `getter_abstract_signature_property_declaration` → `abstract_signature_getter_declaration`, `abstract_method_signature_setter` → `abstract_signature_setter_declaration`. These are the names `method_signature_plain` and `abstract_method_signature_plain` already follow (`signature_method_declaration`, `abstract_signature_method_declaration`). The low-level types and factories keep the grammar's names (`MethodDefinitionGetter`), and python's claims rename no kind | none: `tool bindings-inventory --write` regenerates the renames from A1 and A2. Expected, not probed |
| A4 | ts, py: what an accessor holds | Getter and setter no longer extend `declaration.member.property`, so they stop inheriting from it, and each declares what an accessor holds. `name` comes from accessors. These members and flags that features put on `property` today reach the accessors too: `computed` (computed-keys; ts lines 40 and 46), `privateName` (field-encapsulation; lines 39 and 45), `static` (javascript-classes; the ts `static` field), `override` (explicit-overrides; the ts `override` field, py `@override`) and `decorators` (decorators; `attributes` after C7). The getter keeps `type` (accessor-annotations; a getter's annotation is its `type`, the user, 2026-11-06), and the setter keeps python's `returnType?`. Both drop `value?` (accessors), `definite?` (non-null-assertions) and `optionality?` (optional-members, which U5 removes): no typescript accessor node has the field (`node-types.json`), so no claim reads it. The setter drops `type?` as well: `method_definition_setter` has no `type` field | each feature folder that declares the member on `declaration.member.property` declares it on the accessor kinds too |
| A5 | ts `set x(v) {}`, `set x(v,) {}`; py `@x.setter def x(self, v)` | The setter's `parameters` list → `parameter`, one node, typed as today's list item. ts: at the base, each of the three setters holds `setter_parameters` with one `parameter` field (the node-surface hoist spec §7), and the bindings capture it `@parameters` (the branch's lines 170, 182 and 184) → `@parameter`. py: `self` is implicit. The claim gains `parameters: (parameters (parameters_elements . (identifier) @_self . (_) @parameter .))` and `(#eq? @_self "self")`, as the getter's claim (line 25) tests its lone `self`. A python setter whose parameters are not `self` and one more reads as a method that keeps them and its decorator, as a `@property` method with other parameters does (the user, 2026-11-13, "Claim tests for self"). A build writes `self` back | ts lines 170, 182 and 184 at the base; py line 26; the setter, signature setter and abstract signature setter interfaces |
| A6 | guards and tests | `is.declaration.member.accessor.getter(x)` and `.setter(x)` take the old guards' place. `is.declaration.member.property(x)` no longer holds for a getter or a setter, since neither is a property kind (§3.4, "A guard tests each fact its path names"). The tests that name an old path or a setter's `parameters` follow: python `decorator-facts.test.ts` (its setter build input `parameters: ['self', 'v']` → `parameter: 'v'`, line 99), `empty-suite-builds.test.ts`, `portable-build.test.ts`, `fact-at.portable.test-d.ts` and `build-input.portable.test-d.ts`; typescript `portable-build.test.ts` and `build-input.portable.test-d.ts`; tools `portable-generated-build.test.ts`, `inventory/bindings-inventory.test.ts`, `portable/is.test.ts` and `portable/spelling-text.test.ts`; types `vocabulary-consumers.test-d.ts` | each test's path and member |

### R: a method's receiver (ruled 2026-12-09; the bindings spec, Decided, the accessor entry's `self` and `cls` lines, and §3.3, "A method's receiver is a value kept in the path")

The user, 2026-12-09:
- "Every method": python's `self` is implicit in every method, not only in accessors.
- "Implicit; classmethod a fact": `cls` is implicit too.
- On a first parameter other than an untyped `self` or `cls`: "Claim tests the name".
- On `__new__`, `__init_subclass__` and `__class_getitem__`: "Keep them as written".
- On a def under a compound statement in a class body: "Leave them functions".
- On §3.3's test, values that exclude each other are kept in the path: a method's receiver is one, and python's spelling of it is claimed in python's `bindings.scm` ("language-specific convention-based lowering so it is part of the bindings.scm vs. future universal lowering work").
- On typescript's `static m()`: "`.static`", chosen over `.class`, because a JavaScript static has no receiver of its own (the bindings spec §3.3, "A method's receiver is a value kept in the path", records the reason the user accepted).

The grounds the user accepted for the implicit receiver are two. One portable method builds correctly in typescript and in python. And Python's bound-method signature has no `self` or `cls`: `inspect.signature(A().m)` is `(a)`, as is a classmethod's `inspect.signature(A.c)`. It is the user's exception to the compiler-AST yardstick, since Python's `ast` keeps `self` in `FunctionDef.args`.

**The census.** `docs/superpowers/probes/2026-12-09-python-receiver-census/census.py` puts every `def` a class body states into exactly one row. On CPython 3.15.2's standard library (`site-packages` and test directories excluded, 760 files) it counts 13,761 methods:

| row | methods |
|---|---|
| R1, an untyped `self` | 12,921 |
| R1, an untyped `self` before a positional-only marker | 111 |
| R2, a first parameter other than an untyped `self` | 75 |
| R2, a `@classmethod` whose first parameter is not an untyped `cls` | 9 |
| R2, no positional parameter | 10 |
| R3, a `@classmethod` with an untyped `cls` | 378 |
| R3, a `@staticmethod` | 111 |
| R4, `__new__`, `__init_subclass__` or `__class_getitem__` | 65 |
| R5, a `def` under a compound statement in the class body | 81 |
| total | 13,761 |

Today was read at master `e05662ffe`. Python's read was probed at `0fde62fd0`, whose python `bindings.scm` is master's. Every method form reads its first parameter as the first item of `parameters`, and a `def` under an `if` in a class body reads as `declaration.function`.

| # | grammar, source | today → after | edit |
|---|---|---|---|
| R1 | py `class A:` with `def m(self, a)`, `def __init__(self, x)`, `def __eq__(self, o)`, `def __m(self)`, `@override def f(self)` | `parameters: [self, a]` → `[a]`; a build writes `self` first. It applies to every claim on a `def` that a class body states directly: `declaration.member.method` (lines 23–24), `.override` (28–29), `.constructor` (30), `.special` (32) and `.privateName` (33), and A5's setter. The claim tests an untyped `self`, as the getter's (line 25) tests its lone one, and the items after it are `parameters`. A positional-only marker after `self` stays the first item (`def m(self, /, a)` reads `['/', a]`) | python `bindings.scm` lines 23–24 and 28–33: the self test, and `parameters` captured past it. Expected, not probed: if the capture past the first item doesn't take, it is stop 6 |
| R2 | py `def _make(op)`, `def register(cls, sub)`, `def m()`, `def m(*args)`, `def m(self: Self)`, `@classmethod def f(mcls)` in a class body | a `def` whose first parameter fails R1's or R3's test reads as a function declared in the class body, `declaration.function`, keeping every parameter and decorator, as a `@property` with other parameters reads as a method (the user, 2026-11-13, "Claim tests for self") | the function claim reaches a class body's `def` that fails the test |
| R3 | ts `static m() {}`; rust `impl A { fn f() {} }`; py `@staticmethod def f(a)`, `@classmethod def f(cls, a)` | A method's receiver is a modifier kept in its path. A method with none in its path, `declaration.member.method`, takes an instance, `.class` takes its class, and `.static` takes none. `static` was a flag on methods; it moves into the path as `.static`, and stays in `$modifiers` on fields, properties and accessors (§3.3: "One modifier can be kept in the path on one kind and in `$modifiers` on another"). Typescript's `static` method reads `.static` (the user's answer above). Python's `@classmethod` reads `.class`, with `cls` implicit: the claim tests an untyped `cls`, and a build writes `@classmethod` and `cls`. `@staticmethod` reads `.static`, and a build writes it. The receiver is written after `signature`, as rust's `.signature.static` already reads, and before the access level: `declaration.member.method.static.private` | the vocabulary: `static` moves from `$modifiers` on `declaration.member.method` to its paths `.static` and `.signature.static`, and `.class` is added, owned by `classes`. Rust's claims already spell the path (lines 51–52). Python's line 27 keeps its path, and a `@classmethod` claim is added beside it. Typescript's method claims on the `static` token claim `.static` |
| R4 | py `def __new__(cls, x)`, `def __init_subclass__(cls, **kw)`, `def __class_getitem__(cls, item)` | as written: `declaration.member.method.special` with `cls` first in `parameters` (the user, "Keep them as written") | the special-method claim (line 32) excepts the three names from R1's test |
| R5 | py `class A:` with `if c: def m(self, a): …` (also `try`, `with`, `for`, `while`, `match`) | as today: `declaration.function` with `parameters: [self, a]` (the user, "Leave them functions") | none; Task 4 pins it |

### O: modifiers (ruled 2026-12-09; the bindings spec, Decided, "A node is its kind and its modifiers", and §3.3)

The user, 2026-12-09, adopting design's answers to their questions ("Modifier, not flag", "Kind = eligibility", "Exclusive values in $path", "Modifiers may narrow"): a node is its kind and its modifiers. A fact that changes which slots admit the node is part of its kind, and every other fact is a modifier, given in any order. Modifiers whose values exclude each other are kept in `$path`, and a yes/no modifier in `$modifiers`, which replaces `$flags` ("(a) storage stays"). The spec's Decided entry quotes each answer. A typescript field's `?` and `!` are U5's, and the receiver is § R's. A yes/no modifier that carries data is kept in the path as well (the user, 2026-12-09: "Keep them in the path"): `special`, `big`, `.value` and `asserts` keep today's paths. The open items above hold the rest.

| # | grammar, source | today → after | edit |
|---|---|---|---|
| O1 | ts `class A { #x = 1; #m() {} get #g() {} }` and the other private-name holders among the 12 member kinds (fields, methods, method signatures, accessors, property signature); py `def __m(self)` in a class body | the flag `privateName` → the access level `private_name`, kept in the path beside `public`, `protected` and `private`, which typescript refuses with it (TS18010) (the user, 2026-12-09: "Access-level path"): `declaration.member.field.private_name`, `declaration.member.method.private_name` and so on. The path leaves out `computed`, `abstract` and `declare` (TS18019) | the vocabulary: `encapsulation` declares `private_name` and each kind's path for it, and the `privateName` `Flag` on those kinds goes; a member access keeps `privateName` (open item 4). ts bindings: each claim that captures the private name's token claims `.private_name` instead, pinning it. py bindings: a `def` in a class body whose name has two leading underscores and is no dunder claims `.private_name` |
| O2 | ts `abstract x: T` | `abstract` stays in `$modifiers`; `abstract-classes` declares that an abstract member has no value, so after `.abstract` a field's structure has no `value` | the vocabulary: the feature's narrowing. Typescript's TS1267 group in `exclusions:` states the same fact for the low-level builder (not checked: whether the feature's narrowing should replace it) |
| O3 | py `except* E:` | `except*`'s modifier stays in `$modifiers`; python's group `['group', absent('exception')]` takes effect in the types, so after its step `exception` is required | none here: the builders plan's modifier-steps task types slot atoms |
| O4 | ts `declare x: T`, `declare function f(): void`, `declare class C {}` | as today: `declare` in `$modifiers` until a census of every ambient kind (the user, 2026-12-09: "Census first") | none until the census |
| O5 | API | `$flags` → `$modifiers`, with the code names that follow it, as one API row for the PR body's list: the vocabulary's marker type `Flag`, `FlagsAt`, `FeatureFlagsAt` and `NamedFlags` (`vocabulary/utils.ts`), `GrammarMap`'s `flags` key, `PortableRows.flags` (`portable.ts`), `vocabularyFlags` (`@sittir/common`'s `portable/vocabulary-paths.ts`), `queryFlags`, and the portable overlay emitter's `flags.ts` (`slotFlagsOf`, `claimFlags`, `SlotFlag`). The query layer's `querySlotFlags`, `QuerySlotFlags`, `SharedFlags`, `FlagOf`, `QueryFlags` and `everyFlag` keep the word where they test a low-level slot (not checked which do) | names after, proposed: `Modifier`, `ModifiersAt`, `FeatureModifiersAt`, `NamedModifiers`, `modifiers`, `vocabularyModifiers`, `queryModifiers`; generated portable modules regenerate |

### D: a slot's name says its role (the user, 2026-12-10)

The user, 2026-12-10, reviewing the portable resolver (`docs/superpowers/specs/2026-12-10-portable-resolver-design.md`): a slot's name should tell its role. A declaration's identifier-typed `name` is its identity in its parent. A slot that holds a reference "shouldn't be 'name' and it shouldn't be 'reference' since a node may have more than one reference slot"; "maybe it should simply be given the name of the declaration it references". For a call's target the user picked `callee`, over `functionOrMethod` and today's `function`, since a call's target can be a function, a method, a closure held in a variable or another call's result.

The rows below are sittir-brainstorm's census of the vocabulary's authored files at master `35fa14097`, with the names the user approved on 2026-12-10 (open item 7: "Approve all (Recommended)"). Each rename is an API row.

**Review, 2026-12-10.** Design's check found nine places where § D meets its rows: D18 and D19 duplicate N21 and N1; D7 replaces U2; D13–D15 replace U4's `rename`; D5's `parameter` goes into C12's shape; D17 changes C8's `import x = A.B`; D3's `macro` reaches X1's type-level macro call; D16 meets N7; D23 meets H10 and C6. The user ruled two of them the same day:
- **A module reference is `module`, in both languages** ("module for both"): python's `moduleName` and typescript's `source` both become `module`, C8's `import x = require('y')` included, and N7 goes.
- **A mapped type's `K` is a type-parameter declaration** ("tsc's typeParameter"): C6 holds `typeParameter: type.declaration.type_parameter{name, bounds}`, as tsc's `MappedTypeNode` does, which gives D23 its declaration. Design edits C6.

On the rest, the user asked for "a cohesive standard for imports and exports" first. It is the bindings spec §3.6, approved 2026-12-10 ("Approve as drafted"). D13–D18 and D25–D29 follow it, and item 7 approved the other rows. Python's `from __future__ import x` keeps its own path, `statement.import.future`, a named exception to the AST rule (the user, 2026-12-10: "Keep its own path").
- **Kept:** a qualified identifier's own `qualifier` and `name`, which spell it as `$value` spells a bare identifier, so the slot holding it says its role; and operand slots that admit a name among other expressions (`condition`, `body`, a union's `left` and `right`), already named for their role. A slot whose content is a type or a module keeps a role name it already has: `type`, `returnType`, `trait`, `label`, `path`, `package`.
- **Where the referenced declaration's kind never varies,** the slot takes that kind's word (`parameter`, `method`, `module`). **Where it varies,** the slot takes its role's word (`callee`).
- **An import or export specifier** holds its declared name as `name`, as tsc's specifiers do, and the other side in a slot named for what it is.

| # | grammar, source | today → after | edit |
|---|---|---|---|
| D1 | ts, py, rust `f(x)`, `o.m(x)`, `getFn()(x)` | `expression.call`'s `function` → `callee` (the user's pick) | the vocabulary member; each call claim's `@function` → `@callee` |
| D2 | ts `@dec(x)` | `attribute.call`'s `function` → `callee`, as D1 | the vocabulary member; ts's claim |
| D3 | rust `println!(…)` | `expression.call.macro`'s `function` → `macro`: it always names a macro | the vocabulary member; rust's claim |
| D4 | py `f(key=1)` | `argument.named`'s `name` → `parameter`: the callee's parameter it sets | the vocabulary member; py's claim |
| D5 | ts `x is string`, `asserts x is T` | `type.predicate`'s `name` → `parameter`, tsc's `parameterName` | the vocabulary member; ts's claim |
| D6 | java `Foo::bar`, `ArrayList::new` | `expression.member_reference`'s `name` → `method`. A constructor reference names `new` | the vocabulary member; java's claim |
| D7 | ts `Map<K, V>`, rust `Vec<T>`, py `list[int]` | `type.generic`'s `name` and `type` → one slot, `type`: both hold the type it instantiates, tsc's `TypeReference.typeName` | the vocabulary members; each claim's `@name` on a generic type → `@type` |
| D8 | rust `Point { x: 1 }` | `expression.collection.struct`'s `name` → `type`: the struct it builds | the vocabulary member; rust's claim |
| D9 | rust `Point { x: px }`, `Point { x }`; py `case Point(x=px)` | `pattern.struct.field`'s `name` → `field`: the field it matches. Its binding is its `pattern`, or in the shorthand the field's name read as one | the vocabulary member; rust's and py's claims |
| D10 | rust `Iterator<Item = T>` | `element.type_binding`'s `name` → `associatedType` | the vocabulary member; rust's claim |
| D11 | rust, a generic path in a pattern | `pattern.generic`'s `name` → `type`, as D7. Not checked: which source reaches it | the vocabulary member; rust's claim |
| D12 | java `requires a.b;`, `exports a.b;`, `opens a.b;`, `uses a.b.S;`, `provides a.b.S with …;` | the module directives' `name` → `module` (`requires`), `package` (`exports`, `opens`) and `service` (`uses`, `provides`), the Java Language Specification's words | the vocabulary members; java's claims |
| D13 | rust `extern crate serde as s;` | `statement.import.package` → `declaration.import.package`, with `name` → `module` and `alias` → `name` (the bindings spec §3.6) | the vocabulary member and its visibility paths; rust's claim |
| D14 | ts `import { a as b } from 'm'`, `export { a as b }`, `export { a as b } from 'm'` | `clause.import.specifier` → `declaration.import.specifier`, with `name` → `export` and `alias` → `name`. `clause.export.specifier` → `declaration.export.specifier`, with `name` → `local` in a local export and `export` in a re-export, and `alias` → `name`. Without `as`, only `name` is set | the vocabulary members; ts's claims |
| D15 | rust `use a::b as c;`; py `import a.b as c`, `from m import x as y` | `clause.import.alias` goes, since a rename is no form: rust's is `declaration.import.specifier{path, name}`, python's `import` form `declaration.import.namespace{module, name}`, and its `from` form `declaration.import.specifier{export, name}`. Python's `aliased_import` takes one kind per holder | the vocabulary member goes; rust's and py's claims; python's layer aliases `aliased_import` in one holder (not checked: whether a claim can pin its holder instead) |
| D16 | py `from .m import x`, `from . import x`; ts `import … from 'm'`; go `import "fmt"` | `clause.import.relative`'s `name` and `statement.import.from`'s `moduleName` → `module`, Python's `ast` `ImportFrom.module`; typescript's `source` → `module` on `statement.import`, `statement.export` and the require form (the user, 2026-12-10, "module for both"); go's import path → `module` (D28). `type.import` keeps H2's call shape, its specifier in `arguments`. N7 goes | the vocabulary members; py's, ts's and go's claims |
| D17 | ts `import x = A.B;` | `statement.import.alias` → `declaration.import.alias`, with `value` → `path`: `A.B` reaches a namespace, a class, an enum or a value, so its kind varies | the vocabulary member; ts's claim |
| D18 | ts `export * as ns from 'm'` | N21's rename (`moduleExportName` → `name`), with `clause.export.namespace` → `declaration.export.namespace` (D25) | none beyond N21 and D25 |
| D19 | rust `<T as Trait>::Item` | N1's rename (`alias` → `trait`, with C11's shape); not a row of its own | none beyond N1 |
| D20 | rust `pub(in crate::a)` | `modifier.visibility.public.restricted`'s `scope` → `module` | the vocabulary member; every rust visibility claim's `@scope` → `@module`; the bindings spec §3.3 and §4.3 say `module` (brainstorm, 2026-12-10) |

**Declarations by alias.** The resolver's scope ruling (the user, 2026-12-10, "the rest should be declarations…. (Or aliased to the declaration namespace)") reaches these paths, whose `name` declares but which are not declarations yet. Their `name` stays, as their identity:

| # | grammar, source | today → after | edit |
|---|---|---|---|
| D21 | go `switch v := x.(type)` | `statement.switch.type` joins the declaration namespace by an alias | the alias, in the feature that owns the path |
| D22 | ts `const f = function g() {}`, a class expression `class C {}` | `expression.function` and `expression.class` join it by an alias, as `expression.lambda` does | the aliases |
| D23 | ts `infer U`, `{ [K in keyof T]: … }` | each declares in the type sub-grammar's mirror, since no alias crosses a sub-grammar's boundary (the bindings spec §3.5, rule 2): `infer U` at H10's `type.declaration.type_parameter`, and the mapped type's `K` as C6's `typeParameter`, the same path (the user, 2026-12-10, "tsc's typeParameter") | H10; C6, design's edit |
| D24 | rust `x @ p`; py `case p as x` | H16 already moves `pattern.as` to `pattern.declaration.variable` | none beyond H16 |

**Imports and exports** (the bindings spec §3.6; the user, 2026-12-10). The forms are declarations by path, not by alias:

| # | grammar, source | today → after | edit |
|---|---|---|---|
| D25 | ts `import * as ns from 'm'`, `import x from 'm'`, `import x = require('m')`, `export * as ns from 'm'` | the forms are declarations by path (the user, 2026-12-10: "Move under declaration.import (Recommended)"): `clause.import.namespace` → `declaration.import.namespace`, `clause.import.names` → `declaration.import.clause` (tsc's `ImportClause`), `clause.import.require` → `declaration.import.alias` (C8), and `clause.export.namespace` → `declaration.export.namespace` | the vocabulary members; ts's claims |
| D26 | ts `import x from 'm'` | `declaration.import.clause`'s `default` → `name`, tsc's `ImportClause.name` | the vocabulary member; ts's claim |
| D27 | every import statement; ts's export statement | a statement's bindings are `names`: rust's and java's `argument`, ts's `importClause`, and `statement.export`'s `exportClause` | the vocabulary members; each claim |
| D28 | go `import "fmt"`, `import f "fmt"`, `import . "fmt"`, `import _ "fmt"` | go's import spec takes the namespace and wildcard forms: `clause.import` and `.alias` → `declaration.import.namespace{module, name?}`, `.wildcard` holds `module`, and go's path → `module`. `_` declares nothing | the vocabulary members; go's claims, with captures (today they capture nothing) |
| D29 | ts `export function f() {}`, `export default class C {}`, `export default x;`, `export = x;`, `export * from 'm';` | exports take tsc's shape (the user, 2026-12-10: "Reshape to tsc (Recommended)"): an exported declaration has the level `public` and a default export the modifier `default`, so `statement.export`'s `declaration` slot goes. `export default x` and `export = x` are one kind, tsc's `ExportAssignment`, with `export =` its modifier (tsc's `isExportEquals`), so `statement.export.default` and `statement.export`'s `value` go. `statement.export.all` goes: `export * from 'm'` is a `statement.export` with `module` and no `names`. The kind is `statement.export.assignment` and `export =`'s modifier `equals` (the user, 2026-12-10). `export function f() {}` reads `declaration.function.public`, as rust's `pub fn` does, and `default` is owned by `javascript-modules` (the user, 2026-12-10: "public, as rust's pub", "Namespaced by owner", "No, the claim suffices"); rust's specialization `default` is read only on impl items, as methods, and a free function's is dropped (the user, 2026-12-10: "Not read on a free fn") | the vocabulary members; ts's claims, `export` claimed as `public`; the owner-scoped check in `vocabulary-features --check`; rust's `default` dropped on `function_item` and `function_signature_item` and read on methods |

## The tooling PR, before this one

Codegen fixes the rows surfaced, one PR from `master`, each red first, landing before this PR; validation +0 −0. Then `master` merges into this branch and the rows waiting on them go green.

1. `dsl/bind.ts::fieldHoldsOnly` walks the IR's OPTIONAL, so typescript's `import_statement` field authored over the optional and the specifiers' field inside it take one name.
2. Builders refuse `{**_}` at the fold placement, in the mode typescript's reserved-word refusal takes; the wordset check runs only where a fold is placed into a reserved slot.
3. The doc anchor is stamped as `first`, so python's docstring reads as `doc` (N26).
4. A token whose arms the refinements pin, leaving one arm, reads as no member, and the base builds that arm (N24). A census of every grammar comes first; anything beyond N24 is a stop.
5. The bindings module prints the relax block before the rename block (`object_assignment_pattern`). Gate: every grammar.json byte-identical at master; bindings modules change only in block order. After it: `pattern.object.assignment{name, default}`.
6. A flag whose route tests the kind a slot holds picks that form in the build (`common/src/portable/build.ts::ownerFor`), so C17's negative impl builds. Red: `impl !Send for X {}` round-trips with `negative`; `impl Send for X {}` and `impl X {}` still build.
7. A container whose element set holds the container itself unwraps: the reader's seat with the container stripped matched the raw container (typescript's `ambient_declaration` before its TS1030 patch). Red: such a container, in a list slot, reads as its element with the container's flag.

## Expected generated diff

- `packages/{rust,typescript,python}/.sittir/*`, `src/*` and the three native crates, at the rows' kinds only: the renamed members and paths, and the parse-tree fields of the grammar edits.
- `packages/types/src/vocabulary/augment.ts` and `features/index.ts`, regenerated.
- `packages/{go,java}/src/*` and `grammar.bindings.ts`, at the paths and members the rows rename.
- `packages/typescript/grammar.bindings.ts`'s `renames`, at A3's six kinds.
- Any other hunk is stop 4.

## Tasks

### Task 1: The census at the base

- [x] **Step 1:** For every row, read Today at the base: the vocabulary interface, the bindings line and, for an L row, the grammar-layer edit. Use Infigraph `search` and python over `node-types.json`.
  - **Expected:** § The rows' Today, and every field an Edit names exists.
- [x] **Step 2:** For C16, read the portable build: can it set each list item's token from its holder's flag? Show the lines either way. A "no" keeps C16 as today (its row).
- [x] **Step 3:** C1 lands on the rule-library branch, which records the path rust's `block` claims (the Go/Java plan's Task 2 Step 2).
- [x] **Step 4:** For M8, list every rule in rust's `.sittir/src/grammar.json` that names `metavariable`, and every `grammar.sittir.ts` site that does.
  - **Expected:** `_type`, `_expression_except_range`, the 18 host field sites, `attributed_type_parameter`, and the token-tree rules.
- [x] **Step 5:** For the `macro` namespace, find where code lists the top-level namespaces (`packages/codegen/src/bindings/derive.ts`'s namespace loop is one).
- [x] **Step 6:** For X4, read which python rule the `expression.rest` alias serves. The census found python's `rest_pattern` (an alias of `list_splat_pattern`) in `primary_expression`, `parameter`, `typed_parameter`, `pattern` and `splat_pattern`.
- [x] **Step 7:** For Y4, list the python sites where `pattern_list` is read as a value.
- [x] **Step 8:** For Y6, read the `'_'` arm of rust's `attributed_parameter`.
- [x] **Step 9:** For Y9, read the fields of python's `member_type`.
- [x] **Step 10:** For § H, list every claim, synonym and token-class line naming a path H1–H19 renames, in every grammar, Go and Java included, and rust's `primitive_type` claims (H13).
- [x] **Step 11:** For § A, read at the base: the typescript setters' `setter_parameters` and their binding lines, python's setter claim, the six kinds A3 names in `packages/typescript/grammar.bindings.ts`, and every feature that declares a member or flag on `declaration.member.property` (A4's list).
  - **Expected:** A1–A5's Today, and A4's list complete.
- [x] **Step 12:** For § R, read at the base: python's method claims (lines 23–33), the vocabulary's `static` declarations on `declaration.member.method` and every kind beneath it, and typescript's and rust's claims that set `static` on a method. Rerun `docs/superpowers/probes/2026-12-09-python-receiver-census/census.py`.
  - **Expected:** R1–R5's Today, and the census's table, or the change named if the interpreter differs.

### Task 2: The sub-grammar check, tests first

- [x] **Step 1: Tests, red.** In `packages/tools/tests/vocabulary/vocabulary-features.test.ts`, beside the alias checks:
  - an alias whose target crosses a sub-grammar's boundary is reported, and an alias of `identifier` beneath `pattern` is not;
  - a slot spelling `V.Expression.Any<G> | V.Pattern.Any<G>` is reported, and so is one spelling `V.Expression.Call.Macro<G> | V.Type.Any<G>`;
  - a slot typed `V.Pattern.AnyWithExpression<G>` is not, and neither is `V.Clause.Bounds.Removed<G> | V.Type.Any<G>`, since `clause` belongs to no level.
- [x] **Step 2:** The check, in `packages/tools/src/vocabulary/`. Step 1's tests pass.
- [x] **Step 3:** Run `tool vocabulary-features --check` at the base and keep its report in the ledger.
  - **Expected:** § S's lists: X1's 21 slots (22 declarations), X4's 22 python slots, P2's, the parameter lists X5, X6 and Y5 retype, the Y rows', and the aliases X1–X6, P1 and P3. M8's 17 slots spell `V.Identifier.Metavariable<G>`, and `identifier` belongs to no level, so the check reports them only once M7 moves the metavariable beneath `macro`. X7 landed with the rule-library branch. A report outside them is stop 9.
- [x] **Step 4:** Commit by pathspec. The check reports until Task 4 ends, so it doesn't join the gates before then.

### Task 3: The grammar layers, tests first

- [x] **Step 1: The parse check, red.** Extract the base's `.sittir` with `git archive <base> packages/{rust,typescript,python}/.sittir | tar -x -C <scratchpad dir>` (no worktree). After the edits, parse every upstream and local corpus entry with both parsers.
  - **Expected:** each pair of S-expressions is equal once the renamed fields are mapped.
  - The V2–V4 entries now carry tsc's refusal as an ERROR.
  - Anything else is stop 2.
- [x] **Step 2:** The member-level edits: N3, N8, N18, N24, N29, U5, C8, C12, C17, V2 and E1's fields. Then M5's `kleene`, M8's patch with its witnesses, X1–X3's site names, and V3 and V4.
  - U5's grammar edit moves to Task 4 with its claims. While lines 102–103 still capture `?` and `!` as flags, the generated layer wraps each token in a field, and the preference keyed by the tokens then names no site (`option-address-invalid`).
  - E1's list sites need no grammar edit: their trailing comma is already the list's delimiter preference. Its work is Task 4's, the `@trailingComma` captures dropped.
- [x] **Step 3:** `pnpm run regen:all`, then Step 1's check passes.
  - Run per grammar the layers change (`gen --grammar <g> --all`): the pre-commit guard takes a grammar's sources only with all their regenerated outputs, and the inventory's derivation and the reauthor-witness test read those outputs. `regen:all` runs in Task 5.

### Task 4: Bindings and the vocabulary

- [ ] **Step 1: Tests, red first,** in `packages/{rust,typescript,python}/tests/` beside the portable tests. Go's and Java's tests that name a renamed path or member follow it. Each row's source is read, rendered and parsed back with the same kinds, in object and arena storage. Each row's build input builds the source's tree. C6, C8 and E1 also check the preference's forms: `+readonly`, and `(a, b,)` against `(a, b)`.
  - § A: `@x.setter def x(self, v)` reads `{ $path: 'declaration.member.accessor.setter', parameter: v }` and builds back with its `self`. Under `@x.setter`, `def x(self, v, w)` and `def x(v)` read as methods that keep their parameters and decorator. Typescript's `set x(v,) {}` reads `parameter: v` and keeps its comma. A getter fails `is.declaration.member.property`.
  - § R: `def m(self, a)` in a class reads `parameters: [a]` and builds back with its `self`. `@classmethod def f(cls, a)` reads `{ $path: 'declaration.member.method.class', parameters: [a] }`, and `@staticmethod def f(a)` reads `.static`; each builds its decorator back. `def _make(op)` and `def m()` in a class read as `declaration.function`. `__new__(cls, x)` keeps `cls`. A `def` under an `if` in a class body reads as `declaration.function` with its `self`. Typescript's `static m() {}` and rust's `fn f() {}` in an impl read `.static`.
- [ ] **Step 2:** The bindings edits, row by row, and the feature folders' interfaces, then § H's renames last. U5's grammar edit lands with its claims (Task 3 Step 2). The `macro` namespace: its root file beside `pattern.ts` with its `Any` and guard, the M rows' interfaces in `features/syntactic-metaprogramming/`, O1's table, and Task 1 Step 5's namespace lists.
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
