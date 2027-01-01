# Alias identity — storage is the grammar symbol, the alias target is display

**Status:** approved design, 2026-09-22 (supersedes the 2026-09-21 draft,
which assumed the native read stamps the alias target; it stamps the grammar
symbol). Built on 2026-12-05 by `docs/archive/superpowers/plans/2026-12-02-alias-identity.md`; what is left is
"Make it generic" below.

**Amended 2026-12-02 (the maintainer):** an alias over a visible kind is not a node of its own, in storage or in types. On master, every alias of `identifier` was an envelope: a `$type` of the alias with a nested `content` slot holding an identifier. The parser issues one node there (the table below: terminal storage under an alias), so the slot isn't nested. The maintainer: "the slot shouldn't be nested.... from a storage PoV.... but also from a type PoV we should inventory all alias envelopes of this flavor.... they should be a different model kind with a different handling.... perhaps no node model at all". Such an alias is its storage kind under the alias's kind id and name. **The model type is `AssembledAlias`** (the maintainer: "a separate model type for this circumstance instead of having a storage alias field and effectively duplicating everything from the alias source"; "Make a new AssembledAlias class which is just a pointer to the storageTypeId"). In its end state:

- **What it holds.** The alias's own identity (kind, kind id, names, provenance), `modelType: 'alias'` and `storageTypeId`, and nothing of its storage's. It is generic in its storage's node type, `AssembledAlias<T>`, and reaches that node through `storageNode`, a lazily initialized getter that looks the storage up by `storageTypeId` in the type-id table on first read and keeps it (the maintainer: "storageNode: N let it be a generic parameter on the AssembledAlias", "storageNode would be lazy init getter probably"). A storage it can't find is the `alias-storage-missing` diagnostic. Nothing is copied and nothing inherits: the alias is not built on its storage as a prototype (the maintainer chose "Drop Object.create; lazy getter").
- **The node map holds the alias.** It carries no shape, so code that reads a shape field (`slots` and the like) on a node that may be an alias fails to compile until it reads it through `storageNodeOf(node)`, which returns `storageNode` for an alias and the node otherwise (the maintainer: "we should get a compile time error for any non refactored spot"; "the point of giving it to haiku is so that it would make the changes in the 600 sites").
- **Dispatch.** Logic is driven off the model type for a switch and the type id for a lookup (the maintainer: "Logic should be driven off modelType for switch / And typeId for lookup"). Each switch on model type has an `alias` case, and a switch that lacks it fails to compile. A class test stays an `instanceof`, asked of `storageNodeOf(node)` ("Or it can be an instance of on the storage node?"), and a comparison of model types reads the storage's through `storageNode`. A site that asks whether a node owns its layout asks `modelType !== 'alias'` ("LayoutNodeOf(node) is replaced with modelType !== 'alias'"), so every alias takes its storage's native layout, the three over a fixed-text leaf (`this_type`, `self_module`, `crate_visibility_modifier`) included. Nothing else dispatches on an alias ("we have to fix all the places where the code expects dispatch by aliasStorageOf, right? That's what I want to get rid of"): no `aliasStorageOf`, `aliasStorageNode` or `aliasDisplays`, no layout lookup, and no lookup of a storage by name.
- **A leaf's stored kind is one of its row's two ids.** The read today stores, for some leaves, a kind neither the parser's raw id nor its shown id gives: raw `string_fragment`, `_block_comment_content` shown as `doc_comment`, and keywords read as `identifier` (view plan Task 5's census; the read-without-fixed-token-rows spec, "The one-word parsed cell"). Which of the two ids a slot holds is this spec's question, so it is settled here and lands with this change (the maintainer: "This of course intersects with design's/implements current work"). A keyword read as `identifier` is already settled by the relaxed-keywords spec (`docs/archive/superpowers/specs/2026-10-13-relaxed-keywords-design.md`): tree-sitter issues it with `kind_id` = `identifier` and its keyword token as `grammar_id`, and it reads and builds as `identifier`. So for that class the row's shown id gives the kind. The rule, by model type: a leaf takes its shown id when that id's node is an alias (`AssembledAlias`) or the word rule under relaxation, and its raw id otherwise. In the other case the shown id is only tree-sitter's public symbol for a name several terminal storages share (typescript `string_fragment`, scm `identifier`, rust `string_content`, `_block_comment_content` under `doc_comment`), so it names a sibling member of a display union over terminals, which Amendment 2026-09-22 models as the storages' enum. The read already decides this once (`stamp`), and it writes that kind into the row in place of tree-sitter's shown id, as a built leaf's entry holds its kind (the maintainer: "Row holds the decided kind"). No new model type is needed. The decision is generated code, not a run-time table (the maintainer: "We don't need a runtime table it can be in the generated code explicitly right?"). Each grammar's crate emits its decided kind as an explicit match over the (grammar id, shown id) pairs that differ, from codegen's one relaxation and alias fact, in place of today's `stamp` over two predicates, where `relaxes` scans `RELAXED_KEYWORDS` and `RELAXED_DISPLAYS` at run time. The grammar-agnostic read reaches that function through one function pointer per node, and the read is then made generic over the grammar so the call is direct (the maintainer: "Make it generic"). That is its own change, in the native engine, after this one.
- **The node model file** stays keyed by name: an alias entry holds its identity and its storage's kind name under `aliasStorage` ("Keep the name pointer"), and only the one resolving helper reads it.

`AssembledAlias` replaces A.6's flat display, with its `aliasStorage` field and link's body copy, for the ten A.6 flattened. The eight aliases of `identifier` (the word displays) are not kinds at all: see "The word displays are dropped" below. Reserved words stay where they live, on the slot that holds the alias, each site checking its own set. The class that held aliases until now is renamed `AssembledSupertypeEnvelope` (the maintainer: "Rename the existing assembled alias"; not "wrapper", which the 2026-08-29 naming ruling rejected). It is an `AssembledEnvelope` for an alias over a supertype, which the parser does wrap (python `as_pattern_target`, rust `closure_parameter`). An alias over a hidden rule stays a plain `AssembledEnvelope` (typescript `lhs_expression`). smtree-design finalized it, and smtree-implement builds it from `docs/archive/superpowers/plans/2026-12-02-alias-identity.md` as its own PR from master, before builders plan Task 9 (the maintainer: "After finalizing the change, smtree-design hands it to implement").

**Goal:** close every open alias defect on the identity model the repo
already has: a parsed node carries two parser-issued identities, the grammar
symbol (`grammar_id()`, the rule that parsed it) and the display kind
(`kind_id()`, the alias target). The grammar symbol is the storage kind. The
display kind is a name over storage kinds. Nothing derives either from the
other by string manipulation, and nothing models an alias as a node the
parser never issues.

**Closes:** #314 (reduced: a hidden twin of a display union), #289
(`publicKindName` underscore strip), #291 (`alias()` cannot promote an
unnamed alias; leaf mints over-tagged `hoisted`), #290 (no primitive mints a
real rule with an authored body), #214 (validator compares display names).

## Global constraints

- DRY: one storage identity per node, stamped by the read from
  `grammar_id()`, consumed everywhere; one display identity, the alias
  target, read from the alias mapping.
- Generated outputs are never hand-edited; every codegen edit regenerates all
  three grammars and commits the manifests.
- Gate for every task: read-render-parse and AST-match rows equal the
  baselines in all three grammars; cargo green; api-surface snapshots change
  only where this spec says they change.
- Comments live in `docs/glossary/`, never in `packages/codegen/src/`.
- Settled facts this spec builds on:
  - The native read stamps `KindId(node.grammar_id())`
    (`read_node.rs::stamped_kind`). The wire `$type` is the storage kind and
    alias display collapses are injective on the wire by construction.
  - `aliasedFrom` names the alias source, `name` the target, in the
    canonical ref form; the older `aliasedTo` form is the same fact in
    transition.
  - tree-sitter applies an alias to every step of inline content: an alias
    over a choice reaches each arm, an alias over a sequence reaches each
    member. Only a symbol, a literal or a pattern is aliased as one node.

## 1. The model, stated once

| identity | source of truth | what keys on it |
| --- | --- | --- |
| storage kind | `grammar_id()`; the rule (or literal symbol) that parsed the node | `$type`, native node structs, factories, wrap dispatch, spacing sites, options addresses |
| display kind | `kind_id()`; the alias target at the site, else the storage kind | node-types, `bindings.scm` queries, the validator's `type`, the display union in the typed surface |

A display kind that is only ever an alias target (`property_identifier`,
`case_as_pattern`, `primitive_type`) is a **display union**: the set of
storage kinds that display under that name. It is a name, not a kind: no
struct, no factory, no wrap function, no supertype entry. The typed surface
exposes it as a union type (`PropertyIdentifier = Identifier |
ReservedIdentifier`) and `is.<display>()` narrows to that union.

A display kind that is also a rule of its own (`generic_type`, aliased from
`generic_type_with_turbofish`) is both: its own storage kind, and a display
union with one more member. The two never collide on the wire because their
grammar symbols differ.

So, at `alias(choice($.identifier, $._reserved_identifier),
$.property_identifier)`, the parser issues grammar ids `identifier`,
`anon_sym_type`, `anon_sym_public`, …, all displaying as
`property_identifier`. The site's storage type is `Identifier |
KindEnum<'type' | 'public' | …, TSKindId.TypeKeyword | …>`: exactly the ids
the parser issues. That typing is correct and stays.

## 2. What is wrong today, per item

### 2.1 A hidden twin of every inline-aliased display union (#314, residual)

`evaluate.ts::synthesizeInlineAliasSources` rewrites
`alias(<inline content>, $.t)` into `rules[_t] = <content>` plus
`alias($._t, $.t)`, so that the alias source has a name for the storage
linkage. tree-sitter never sees `_t` (the rewrite runs on semmetree's pass
only), so `_t` is a phantom hidden supertype, and the typed surface carries
it twice: `PropertyIdentifier` and `_PropertyIdentifier`, both
`Identifier | ReservedIdentifier`; `is.propertyIdentifier` narrows to the
twin. Typescript lists `_property_identifier`, `_statement_identifier`,
`_shorthand_property_identifier`, `_shorthand_property_identifier_pattern`,
`_import_identifier`, `_identifier` and `_module_export_name` in its
supertypes this way; rust and python have the same family for
`primitive_type` and `identifier`.

The synthesis is also a misrepresentation for a sequence: tree-sitter aliases
each member, never the sequence as one node, so `_t = seq(…)` describes a
node that does not exist.

### 2.2 Display names by underscore strip (#289)

`publicKindName` is `kind.replace(/^_+/, '')`. It answers two different
questions with one guess: "what is this kind's display name" and "what is a
readable name for this kind's struct or site". `alias($._as_pattern,
$.case_as_pattern)` strips to `as_pattern`, the name of an unrelated rule,
and the two rules' spacing sites collapse. Seventy-one call sites.

### 2.3 Authoring gaps (#290, #291)

`alias()` and `variant()` only wrap content already at a path and always go
through `registerAliasedVariant`, which mints `_<name>` aliased to `<name>`.
There is no way to declare a real rule with an authored body at a path, to
promote an unnamed alias to a named one, or to mint a bare literal as a
supertype member without it being tagged `hoisted`.

### 2.4 The validator compares display names (#214)

`astStructuralDiff` compares `TSNode.type`, the display name, so a wrapper
reparse that does not reproduce the alias position shows `generic_type ≠
generic_type_with_turbofish` and is tolerated by a known pair. The grammar
type is on the node (`grammarType`, `grammarId` in web-tree-sitter) and is
the same in both parses.

### 2.5 Nothing stops an alias over a sequence or a repeat

`alias(seq(a, b), $.t)` and `alias(repeat(x), $.t)` distribute per step in
tree-sitter. The model would describe one node; the parser issues several.
This is the public-field-definition failure, found once, guarded nowhere.

## 3. Design

### 3.1 Inline alias content is distributed, not synthesized

`synthesizeInlineAliasSources` is replaced by distribution, the semantics
tree-sitter itself applies:

- `alias(choice(a, b, …), $.t)` becomes `choice(alias(a, $.t), alias(b, $.t),
  …)`, recursively through nested choices, and through a hidden rule whose
  body is a choice (`_reserved_identifier`) when the alias is the only use of
  it. Each arm then carries its own storage identity with `t` as display:
  a symbol arm is `SYMBOL(a, aliasedTo: t)`; a literal arm is the literal's
  own symbol with display `t`, the form `foldAliasLiteralsIntoEnumRules`
  already consumes.
- `alias(<symbol | literal | pattern>, $.t)` is unchanged.
- `alias(seq(…), $.t)` and `alias(repeat(…), $.t)` are the §3.5 diagnostic.

No `_t` rule is minted. The display union `t` is assembled in the node model
from every site that displays as `t`: `displayUnions: Map<displayName,
Set<storageKind>>`, built once in link from the aliased refs, replacing the
per-consumer walks (`collectAliasedHiddenKinds`, `aliasSourceKinds`,
`includeAliasMemberKinds`'s structural discovery). The typed surface emits one
union type per display union; the `_` twins, their supertype entries, their
`wrap_*` functions and factories disappear. `is.<display>()` narrows to the
union.

`innermostNamedAliasContent` keeps its job for chained aliases: the innermost
symbol is the storage identity, the outermost target the display.

### 3.2 Two name derivations, neither a strip

`publicKindName` is deleted. Its call sites are split by the question they
ask:

- **Display name of a kind at a site**: `displayNameOf(ref)` = the ref's
  alias target when it has one, else the storage kind's own name. Used by
  the options addresses and any surface that must match `bindings.scm` and
  node-types spelling.
- **Identifier for a storage kind**: the storage kind's own name, hidden
  prefix included, through the existing identifier casing
  (`_as_pattern` → `_AsPattern…`, as the node already spells hidden
  structs). Used by struct names, spacing-site keys, wrap function names.

A spacing site is keyed by storage kind. `case_as_pattern` then works from
the declarative patch alone: `_as_pattern`'s sites are keyed `_as_pattern`,
`as_pattern`'s are keyed `as_pattern`, and the display name
`case_as_pattern` comes from the alias mapping where a display name is
needed. The audit of the seventy-one call sites is the implementation task;
each site records which of the two it uses.

### 3.3 `rule(name, body)`

A new `patches:` placeholder declares a real rule named `name` with the
authored `body` and replaces the content at the path with `SYMBOL(name)`:

```ts
patches: {
  list_comprehension: {
    1: rule('comprehension_clauses', ($) => repeat1(choice($.for_in_clause, $.if_clause)))
  }
}
```

The same name at several paths must carry `rulesEqual` bodies; a mismatch is
a compile-time error naming the paths. The rule is visible unless `name`
starts with `_`. Storage kind equals display kind: there is no alias. The
body callback receives the grammar's `$`, so the rule reaches both pipelines
through wire like every other patch. It carries no `hoisted` annotation.

### 3.4 `alias(name)` promotes; leaf mints are not hoisted

`resolveAliasPlaceholder`'s retarget branch sets `named: true` with
`value: name`; the original content is kept. `registerAliasedVariant` stamps
`hoisted` only on group and arm mints; a bare literal or pattern minted at a
supertype subtype position (`wildcard_pattern`) is a subtype, not a hoist,
and the hoisted census needs no change.

### 3.5 `alias-distributed` diagnostic

The grammar-diagnostics preflight gains one blocking diagnostic: an `ALIAS`
whose content, after looking through hidden single-use rules, is a `SEQ` of
two or more members or a `REPEAT`/`REPEAT1`. It names the rule, the target
and the shape. No grammar hits it today.

### 3.6 The validator compares grammar types

`astStructuralDiff` compares `grammarType` (and the root by `grammarId`)
instead of `type`. The root-alias tolerance, `leafAliasPairs` and the
`renderedKind`/`targetKind` pair at the call site are deleted. The wrapper
reparse stays.

## 4. Acceptance

- **Native**: read-render-parse and AST-match rows equal the baselines in
  rust, typescript and python at every task.
- **Surface**: api-surface snapshots lose the `_<display>` twin declarations
  and nothing else; `is.propertyIdentifier` narrows to `PropertyIdentifier`.
- **Model test**: for every `ALIAS` in each grammar's `grammar.json`, the
  node model has no kind named `_<target>` unless the grammar declares one,
  and `displayUnions.get(target)` equals the set of grammar symbols the
  alias content can produce.
- **Authoring**: the retirement spec's `case_as_pattern` (#289),
  `comprehension_clauses` (#290), `_wildcard_pattern` and
  `string_literal`/`_string_literal_open` (#291) overrides are retired
  through `rule()`, `alias()` and the patch already verified at the
  node-model level, each with byte-identical native output.
- **Diagnostics**: `alias-distributed` fires on an alias over a sequence and
  over a repeat in a unit fixture and is silent on all three grammars.
- **Validator**: the tolerances are gone and the three validation runs match
  the baselines.

## 5. Out of scope

- Splicing rendered text into the real source for reparse; §3.6 removes the
  need.
- Retiring the older `aliasedTo` ref form in favour of `aliasedFrom`; that
  flip is in progress on its own branch and this spec reads whichever form
  a ref carries through one accessor.
- Case spelling of prefixes and markers as render options.

## Amendment 2026-09-22 — display unions are virtual supertypes; hidden never flips

**Status:** approved ruling, 2026-09-22, after Task 1 landed and exposed
the `_reserved_identifier` / `pair.key` regression. Where this section and
§1–§3 disagree, this section wins; the plan's Task 1 and Task 5 are updated
to match.

### A.1 Ground truth, from parser.c

Every alias site is a parser-issued kind: `alias_sym_<target>` in
`ts_symbol_names`. Three shapes exist, and the parser tells them apart:

| shape | example (typescript) | grammar id | type id |
| --- | --- | --- | --- |
| nonterminal storage under an alias | `alias($._lhs_expression, $.lhs_expression)` | `sym__lhs_expression` (253) | `alias_sym_lhs_expression` (457) |
| terminal storage under an alias | `alias($.identifier, $.property_identifier)`, `alias('declare', $.property_identifier)` | the token: `identifier` (1), `anon_sym_declare` (109) | `alias_sym_property_identifier` (458) |
| dissolved hidden rule | `_reserved_identifier` | none: no `sym__reserved_identifier` exists, in our parser.c or upstream's | n/a |

`ts_non_terminal_alias_map` lists exactly the hidden nonterminals that
materialize under an alias (`_lhs_expression`, and rust's `_let_chain`,
python's `_simple_statements`, rust's `_block_comment_content`). A hidden
choice of terminals (`_reserved_identifier`) is dissolved: the alias lands on
each token, and at a bare reference the token stays bare. The storage kind at
`{ declare: 1 }`'s key is the `declare` token, displayed as
`property_identifier`.

Two facts follow, and they are independent:

- **Hidden is a name fact.** A reference to a `_`-named rule elides at every
  bare occurrence, always. `RuleBase.hidden` is `isParserHiddenName(name)`
  and is never flipped by a later phase. `link.ts::unhideAliasedTargets` is
  deleted. The seven rules that are referenced both bare and through an
  alias (rust `_tuple_type_elements`, `_let_chain`, `_block_comment_content`;
  typescript `_jsx_identifier`, `_lhs_expression`; python
  `_simple_statements`, `_print_arguments`) are then correct without special
  handling: hidden by name, materialized only where an alias ref says so.
- **Materialization is a site fact.** Whether a node exists at an occurrence
  is entirely described by that occurrence's alias ref (`aliasedFrom` /
  `aliasedTo`). A hidden storage kind that some site displays gets its struct
  under its storage identifier (§3.2: `_LhsExpression`) and is a member of
  the display's supertype (A.2). No rule-level flag carries this.

### A.2 A display kind is an envelope over its storage node

§1 called a display union "a name, not a kind: no struct, no factory, no wrap
function, no supertype entry". Amended: every alias site is a node the
parser issues (`alias_sym_*`), and the node model gives it a class: an
**AssembledEnvelope** whose single `content` slot carries the storage node.
The treatment is identical for every storage shape:

| display | content | example |
| --- | --- | --- |
| over a nonterminal | the storage struct | `LhsExpression { $type: 457, content: _LhsExpression {…} }` |
| over terminals | the AssembledEnum of the storage kinds, or the leaf | rust `doc_comment` over its external comment contents |
| over a leaf and terminals | the union of both | `PropertyIdentifier { $type: 458, content: Identifier \| TSKindId.DeclareKeyword \| … }` |

The envelope has its own struct, wrap function, node, factory and
render template; the template writes the content. It has no `ir` key (user
ruling): the `ir` surface names kinds a user constructs, and an envelope is
reached through the storage it wraps. `is.<display>()` narrows to the
envelope.

**Identity.** The envelope's `$type` is the type id. This revises the settled
fact in *Global constraints*: the native read stamps `KindId(kind_id())` for
an aliased node and places the `KindId(grammar_id())` node in `content`;
for an unaliased node the two ids coincide and nothing changes. One rule,
no exception: an aliased node is always an envelope over its storage node.
The storage node keeps its own identity inside the envelope, so native node
structs, spacing sites and options addresses stay keyed by storage kind.
The validator (§3.6) is unaffected: it compares parse trees.

**Overloaded displays are unaliased in enrich.** A kind cannot be both a
struct and an envelope, so `unaliasOverloadedDisplays` gives every display
one parser identity. Each alias site's storage is classified the way
tree-sitter's extract_tokens files it (`parserSymbolClassOf`: an external is
a terminal; an `inline` rule has no symbol; a single-token body used once is
a terminal unless it is a plain string under a hidden name; everything else
is a nonterminal), and a unit test holds the classification to every
alias-site storage in the three generated parsers.

- A display that is a rule of its own keeps its sites over itself. When that
  rule is a terminal, terminal storages under it stay too: the parser reuses
  the display's symbol for them (a contextual keyword aliased to `identifier`
  is `sym_identifier`), so they are the same kind. Every other storage is
  split off (`member_expression` over `nested_identifier`; `call_expression`
  over the decorator shapes).
- A display with no rule of its own splits two or more nonterminal storages;
  a single nonterminal beside terminals is split unless its underscore-less
  name is the display, in which case the terminals' aliases are dropped.
- A split drops the alias over a visible symbol or an inline literal,
  renames the alias over a hidden symbol to the symbol's underscore-less
  name (`<display>_<name>` when that is taken; a free name is required), and
  refuses an inline nonterminal, which needs a rule of its own.

A display over terminals only is the envelope's enum and is not split: rust
`doc_comment`'s storages are external comment contents, so it is a terminal
union. The rewrite reaches the parser and the IR alike; the tree then shows
`decorator_member_expression` where upstream shows `member_expression`, the
divergence policy already applied to `<text>_keyword` and `number_decimal`.
After enrich, every nonterminal display is 1:1.

The virtual-supertype alternative (no node class; a type alias and guard
over the members, `$type` = grammar symbol) was considered and rejected:
the parser issues a node at every alias site and the model should have one.

### A.3 An alias distributes the way the parser does

§3.1 distributes an alias through a hidden choice rule "when the alias is the
only use of it". Amended: use count is not the criterion; tree-sitter's
semantics are, and enrich applies them so the parser and the IR see the same
arms (`distributeInlineAliasChoices`).

- `alias(choice(a, b), $.t)` becomes `choice(alias(a, $.t), alias(b, $.t))`,
  recursively, whether or not `t` is a rule of its own. Each arm keeps its
  own storage with `t` as display: a keyword aliased to `identifier` is
  stored as the keyword's own symbol, which is what a read reports.
- An `inline` rule has no symbol — tree-sitter substitutes its body — so an
  alias over an inlined choice rule, or an inlined choice rule among the
  arms, contributes that rule's arms. Rust and typescript
  `alias($._reserved_identifier, $.identifier)` becomes one
  `alias('<keyword>', $.identifier)` per keyword, the shape python writes
  directly, and `_reserved_identifier` never enters the node model.
- A hidden rule whose whole body is an alias (rust `_reserved_identifier:
  alias(choice(…), $.identifier)`) is lifted first
  (`liftAliasedHiddenRuleBodies`), so its references read like typescript's
  alias sites before distribution.

A slot that admits such keywords says so in its type (`Identifier |
DefaultKeyword | …`): the per-site admitted set the reserved-word guard
consumes. Options address a displayed literal through its display: it names
no seam of its own.

### A.4 Mixed displays are a blocking diagnostic

No display in the three grammars sits over both a terminal and a nonterminal
storage kind (externals such as `_template_chars` and the rust doc-comment
markers are tokens). A display whose members mix the two has no single
content shape and is not modelled; the preflight reports
`display-union-mixed`, naming the display and the members on each side. It
sits beside `alias-distributed` (§3.5) and is specified with the other shape
diagnostics in `2026-09-22-unsupported-shape-diagnostics-design.md`.

### A.5 Acceptance additions

- `unhideAliasedTargets` is gone; no `Rule.hidden` differs from
  `isParserHiddenName(name)` in any linked grammar.
- `_reserved_identifier` is absent from every node map and no grammar has a
  `reserved_identifier` kind; node-types.json keeps upstream's `identifier`
  for contextual keywords. The three `pair.key` fixtures pass and typescript
  read-render-parse stays at its 112/114 baseline.
- `parserSymbolClassOf` agrees with each generated parser.c at every
  alias-site storage.
- A slot's name-keyed display → storage redirect exists only when the display
  has exactly one storage there and is not itself a storage there; a
  supertype decoder claims each member's own storage ids before any id it
  accepts through a display.
- For every `alias_sym_*` in each grammar's parser.c after enrich, the node
  model has exactly one AssembledEnvelope of that name, its content is the
  set of grammar symbols the parser issues under it, and no nonterminal
  display name is also a storage kind (a terminal display rule keeps the
  terminal storages the parser gives its symbol, per A.2).
- `read_node.rs::stamped_kind` stamps `kind_id()` for an aliased node and
  the parity fixtures show the envelope with its storage node as content.
- `display-union-mixed` fires on a unit fixture and is silent on all three
  grammars.

## Amendment 2026-10-24 — an alias over a visible kind is flat on the low-level surface

**Status:** approved ruling, 2026-10-24. Where this section and A.2
disagree, this section wins. Amended 2026-12-02 (the amendment at the top):
the word displays are no longer kept apart, and nothing is copied.

### A.6 An alias over a visible kind is its storage's shape under its own kind id

The bindings spec's §9 says an alias kind's builder "builds the aliased
rule's node under the alias's kind id"; A.2 gave every display one
`content` slot instead. This section settles it for the low-level surface.
Three classes of alias site are told apart by structure, never by a list,
read from stamped facts: the model's hidden and supertype flags.

- **A hidden-nonterminal envelope** (`AssembledEnvelope`, a hidden
  nonterminal the parser materializes under an alias: typescript
  `lhs_expression`, rust `let_chain` and `block_comment_content`, python
  `simple_statements` and `simple_pattern`) is unchanged. Its slots are the
  hidden rule's body.
- **A supertype envelope** (`AssembledSupertypeEnvelope`) is an alias over a
  hidden supertype, which the parser wraps in the parse tree: python
  `as_pattern_target` over `expression` (node-types: no fields, one
  required child) and rust `closure_parameter` over `_pattern`. It keeps
  its one `content` slot.
- **An alias over a visible kind** (`AssembledAlias`) is every other alias:
  its storage is neither hidden nor a supertype. It is flat.
- **The word displays are dropped** (2026-12-02). An alias whose storage is
  the grammar's `word` rule differs from the word only in which keywords
  its sites relax and reserve, and that differs by slot. So the slot holds
  both sets, the relaxed keywords beside the reserved words it already
  holds, and the display's kind is thrown away: such a node reads and builds
  as `identifier` (the maintainer: "It's different by slot, so you would
  want to add that to the slot itself and throw away the id in fact", and,
  asked which id, "decide based on the approach we took for the portable
  api? Which was dropping the kind", as the vocabulary maps each of these to
  `identifier`). The word displays are rust `field_identifier`,
  `shorthand_field_identifier` and `type_identifier`, and typescript
  `property_identifier`, `shorthand_property_identifier`,
  `shorthand_property_identifier_pattern`, `statement_identifier` and
  `type_identifier`. A relaxed keyword at one of their sites reads as
  `identifier` too. The display dies at the grammar layer, so both runs agree (the maintainer chose "Grammar layer, in enrich" over semmetree-only inlining at link, which would leave the parser issuing the display and semmetree mapping it): an enrich step rewrites each alias whose target is a word display to the word itself, and a keyword aliased to a display becomes the word's own relaxation, keeping any `reserved(...)` at the site. The parser then issues `identifier` there, and the read needs no mapping. Link attaches each site's relaxed and reserved word lists to the word's symbol reference, once (the maintainer: "Attach the word list to the symbol ref"), and every later phase reads them from it.
- **Where the sets are checked** (2026-12-12). Text is checked once, where it becomes a word leaf. Codegen stamps each word-leaf site with the words its context refuses: the reserved set the site takes (the global set, a named set, or the global set less the keywords the context admits by an explicit keyword arm), together with the slot's own keywords. Turning text into a leaf runs the word's pattern test and one set lookup. A node value is not checked again, since its text was checked when it was built. The type level checks it instead (the user, 2026-12-13: "A: const text typing"). A word builder's result carries its literal text in its type, and a word slot's type refuses a leaf whose text is one of the words its site refuses. So a literal word fails to compile in a slot that refuses it, wherever it was built, at no run-time cost. A node's types hold one table of its slots' words, keyed by slot, taken from the same site stamp the run-time check reads. Every surface that takes a slot value (strict and loose builders, list builders and `$with`) reads the slot's words from that table by its key and applies the refusal, and the error names the path and the word. Text known only at run time (`string`) still builds. Not covered, by the user's ruling of 2026-12-12 ("Not covered"): a word leaf whose text is known only at run time, built in a looser context and then moved into a stricter slot, is not refused. That covers typescript's property names, which hold any reserved word (`a.class`, `{ default: 1 }`), and `new` and `export` in expressions; rust's `static` from a `'static` lifetime; and python's `_` moved into a mapping pattern's `**` name, where python refuses it. It covers a python rest pattern that holds an identifier `_`, as a parameter's `*_` does, moved into a case pattern: the text is the same, and the parser gives a wildcard there (a row the user approved, 2026-12-23). Each is reachable only by moving a built node across contexts. Until a rust token tree reads a keyword token as its text, as rustc's `Ident` does, a token tree's identifier also admits `else`, `extern`, `in`, `move`, `ref` and `yield`, and such a leaf moved into a stricter slot is not refused either. That case closes when the macro namespace's token-tree read lands and the token tree gains those keywords' arms.

**The rule.** On every low-level surface an alias over a visible kind is its storage's
shape under the display's kind id. It has no `content` member, slot, wire
key, record word or builder parameter. Its storage is a model fact link
resolves once (a display → storage table) and the emitters consume at
codegen. Such an alias has exactly one storage: one with several is a
compile-time diagnostic, so the table maps each display to one kind. A
bindings fold is the one display over several storages: they render one
template, and the fold is one kind with one builder (portable generated
builders spec, "A fold is one kind with one builder").

**Identity (A.2's paragraph kept).** `$type` is the display's type id, as
the native read already stamps it. The storage keeps its identity inside:
the native node struct is the storage's, and spacing sites and options
addresses stay keyed by the storage kind, reached through the table. The
storage is internal: no public reader names it.

**Building.** Every alias over a visible kind except a word display has an `ir` key (a word display has none, as before), and its builder takes
its storage's parameters. A slot that holds the display admits only the
display: a storage node is never re-kinded implicitly, since re-kinding a
built node is a clone and a clone is explicit. This replaces "an alias has
a raw factory but no `ir` key".

#### By storage shape

**1. A visible nonterminal, which the parser renames.** Python
`method_declaration` over `function_definition`, `format_expression` over
`interpolation`, and `names` over `_import_list` (node-types: field `name`,
repeated); rust `method_declaration` over `function_item` and
`signature_method_declaration` over `function_signature_item`; typescript
`interface_body` over `object_type`.

| surface | flat |
| --- | --- |
| readers | the storage's: `method.name()`, `.parameters()`, `.body()`; no `content()` |
| builder | `ir.methodDeclaration` takes the storage builder's parameters and returns a node whose `$type` is the display id |
| `$with` | the storage's setters; each returns the display kind |
| `is` | `is.methodDeclaration(n)` narrows to the flat node; `is.functionItem(n)` is false on it, since `$type` differs |
| node JSON | `{ "$type": "method_declaration", "name": …, "parameters": …, "body": … }`; the reviver builds through the display's builder |
| native | the storage's struct (`FunctionItemNode`), with the display id in its `#[node(kind = …)]` list; the read stamps the display id and reads the storage's slots from the same parser node |
| record | the storage's layout, with the display id in the kind word: one record per parsed node instead of an envelope and its content |

**2. One terminal.** Rust `crate_visibility_modifier` over `crate`;
typescript `this_type` over `this`; regex `lazy` over `?` and
`unicode_property_name` over the `unicode_property` pattern leaf; and the
word displays over the word.

| surface | flat |
| --- | --- |
| readers | a leaf: `$text` only (a leaf has no slots) |
| builder | the leaf builder: a string narrowed by the storage's pattern, or no argument where the text is fixed |
| `$with` | none |
| `is` | narrows to the display leaf |
| node JSON | `{ "$type": "this_type", "$text": "this" }` |
| native | a leaf of the display kind; its storage token comes from the table |
| record | the leaf layout with the display id; no content word |

No display with a rule of its own has several terminal storages other than a
word display's relaxed keywords, so no third shape is modelled. (A display union
with no rule of its own, such as typescript `string_fragment`, is the storages'
enum, per Amendment 2026-09-22.)

#### What stays internal, and what goes

- Assemble makes an `AssembledAlias`, which holds the display's identity
  and its storage's kind id, and the node map holds it. Nothing is copied
  and nothing inherits: a read of the display's shape goes to its storage
  through `storageNodeOf`. Memberships, variant
  parents, supertype rows and claims come from the sites where the parser
  issues the display, never from the storage. node-model.json5 writes the
  alias as its identity and its storage's kind name under `aliasStorage`
  (the file names kinds and holds no kind ids), and every reader of the
  file resolves it through one helper.
- The native side has one layout, the storage's: the native struct, the
  record layout, spacing sites, options addresses and every id that
  crosses the native boundary are the storage's, reached through the
  table. Bindings routes
  through an alias over a visible kind start at the storage's slots, with no content
  step.
- For an alias over a visible kind, word displays included, the content step's surfaces go: the
  `__aliasContent__` brand and `<Alias>.Types`, `_content` and `content()`,
  admission of the storage's node at the display's slots
  (`aliasContentAdmission`, `admitAliasContent`), the content accessor's
  hydration role (`contentRole`), alias-content trivia ownership
  (`envelopeKindOf`), the `display, content = content` native node form,
  and the validator's display → storage redirect.

#### Acceptance

- Each such alias's interface, builder, JSON, native struct and record
  carry its storage's members and no `content`, and `ir` has a key for it unless it is a word display.
- A built alias over a visible kind and a read one are byte-identical per validation
  entry.
- No word display is a kind: a node at a word display's site reads and
  builds as `identifier` and round-trips in both storages, and text given
  to a slot that holds one is checked against that slot's relaxed and
  reserved sets where it becomes a leaf ("Where the sets are checked").
- Reading shape from an `AssembledAlias` is a compile error; every such
  read goes through `storageNodeOf`.
