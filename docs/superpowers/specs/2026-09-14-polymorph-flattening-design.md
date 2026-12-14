# Polymorph flattening

**Amended by the user, 2026-11-06** ("Merge: display as block", then "block_statement everywhere (Recommended)"): python's `suite_inline` is merged into the block, so every python block is `block_statement` (bindings spec §6, Kinds, rule 2). The `_suite` examples below name the forms as they stood when this design was written.

A polymorph parent is a kind whose rule is a pure choice of its variants. It costs a `content` slot in every model, factory and vocabulary interface, and when the parent is visible it also costs a level of nesting in every parse tree. This design lists every such parent as a tree-sitter supertype, so its variants become its subtypes and each variant carries everything the parent carried.

What that removes depends on whether the parent is visible:

- **A visible parent** (`with_clause`, `assignment`) has a node in the parse tree today. Flattening removes that node, so the variant sits directly in the slot.
- **A hidden or inlined parent** (python's `_suite`, which is in the grammar's `inline` list) has no node today; `suite_inline` and `suite_block` already sit directly in the slot. Flattening removes only sittir's wrapper: the model's `content` slot and the parent factory. The parser gains supertype metadata for the rule and no parse tree changes.

Either way, the factory overlay keeps the ergonomic surface, `ir.<parent>.<variant>(…)`, so construction reads the same.

It depends on the whole-arm variant hoist, which makes a variant parent a pure choice, and it precedes the rule re-authoring retirement, whose gate snapshots the flattened model.

## 1. End state

- Every parent whose rule is a pure choice of `variant()` aliases is a supertype in both pipelines. Its variants are its subtypes, and a slot that admitted the parent admits the supertype.
- Every variant is a kind in both pipelines, including a variant whose arm is a single symbol or a single token. The parser already emits such a variant as its own node; sittir mints the same kind.
- An arm that is a copy of a variant under its own name, as typescript's `constructor_declaration` beside the class body's getter, plain and setter methods, stands where that variant stands: the parent lists it among its subtypes, and a claim on the parent's holder reaches it as it reaches the variants. It takes no variant label, since a label is a public arm (`is.<parent>.<label>`), so the parent's public variants don't change. The claims of the variant it copies don't reach it (authoring spec, § A copy re-shown under its own name).
- The parse tree has no node for a flattened parent. For a visible parent that is a change; for a hidden or inlined parent it was already so. A node's variant is its own kind, and the reader dispatches on it.
- The strict surface has no factory for a flattened parent. The overlay entry `ir.<parent>` remains, with one route per variant and the chained routes the variants already carry.
- A patch that addresses a flattened parent descends through it by the variant structure (§4). No grammar file's patches change.

## 2. What the spike established

Listing four pure python parents (`expression_statement`, `with_clause`, `_match_block`, `_suite`) under `supertypes:` with no other change:

- `tree-sitter generate` succeeds and no rule body changes. `node-types.json` lists each parent as a supertype whose subtypes are its variant kinds.
- A visible parent's level leaves the parse tree: `with_statement with_clause: (with_clause_bare …)` where master has a `with_clause` node around it. `_suite` was already inlined on master, so `body: (suite_inline …)` is unchanged.
- A query still matches through a supertype: tree-sitter-rust's own highlights query uses `(_expression)`.
- Listing hides a rule without an underscore rename: python's `expression` is a supertype and never appears in a parse tree.

Where it broke, and why: 51 factory-render-parse mismatches, all in slots typed by the new supertypes. Sittir's node model had never minted a kind for a variant whose arm is a bare symbol (`suite_inline` over `_simple_statements`, `suite_empty` over a newline); it dereferenced the alias to its content and relied on the parent's dispatch to map the parser's `suite_inline` node back. With the parent gone, the reader meets `suite_inline` nodes the model has no kind for.

## 3. Variants mint kinds on both sides

A `variant()` names a kind. Sittir mints it whenever the parser does, whatever the arm's shape:

- **A structured arm** (a sequence, a choice, a whole-arm body) is minted today and is unchanged.
- **A bare-symbol arm** (`suite_inline` over `_simple_statements`) becomes a kind with one slot holding the aliased content. Its storage and parse kind are the variant, not the aliased rule.
- **A token arm** (`suite_empty` over a newline) becomes a leaf kind whose text is the token's.

The unmaterializable-branch rule (a hidden rule with no token of its own and at most one named child, which tree-sitter inlines away) keeps deciding when an alias would promise a node the parser never emits. A variant it declines is not a subtype; its parent is not pure and is not flattened (§5).

## 4. Patch descent through a flattened parent

Patches run on the enriched rules after the hoist has made the parent a pure choice, and grammar files address the parent's original positions. Path descent gains one step, beside the existing steps through an enrich lift and a content alias. At a parent that is a pure choice of whole-arm variants, whose variant bodies keep the parent's member positions:

- **The choice position followed by `/k`** selects variant `k`. `'1/0': variant('input')` labels the first variant.
- **Any other position** applies to that position in every variant. `0: field('path')` names the path in each variant.
- **A position some variant lacks** is an error naming the variant, never a silent skip.

The step is the same whether or not the parent is also a supertype, so the hoist and the flattening share it.

## 5. Which parents flatten

A parent flattens when all of these hold:

- its rule, after the hoist, is a pure choice whose every arm is a `variant()` alias or an enrich lift that carries one;
- every arm is a kind on both sides (§3);
- it is not an extra (a supertype cannot be one);
- no rule references it in a position a supertype cannot occupy, which today means its name is another alias's value.

Wire lists each such parent under `supertypes:` from the same analysis the hoist uses, so the listing reaches both pipelines from one place and the grammar files stay unchanged. Wire drops an alias whose content is a flattened parent, so the slot holds the parent's variants directly, as any supertype slot does; a flattened parent is never shown as a node. A parent that fails a condition keeps its wrapper, and the regen log names it with the condition.

After the hoist: python 6 of 7 variant parents, typescript 15 of 18, rust 19 of 21 are pure. The rest (python `except_clause`; typescript `binary_expression`, `import_statement`, `arrow_function`; rust `attribute`, `function_type`) keep their wrappers until their variants can be hoisted.

## 6. Downstream

- **Reader.** A slot typed by a flattened supertype reads the variant node directly through the existing supertype dispatch. The parse-kind to storage-kind mapping that the parent's dispatch applied for bare-symbol variants is gone, because the variant is its own kind.
- **Model.** The parent is an `AssembledSupertype`; its variants are compounds or leaves of their own. No `content` slot exists for a flattened parent.
- **Strict factories.** No factory for the parent. A slot that admits it takes any variant's built node.
- **Overlay.** `ir.<parent>` keeps a route per variant, `strict` and `coerce`, plus the chained routes a variant carries. Its type is the union of the variant routes. It is the one construction spelling for a flattened parent. Every form route `ir.<kind>.<form>`, whether the parent is flattened or keeps its wrapper, has a guard `is.<kind>.<form>` beside it. Both come from the same routes, the kind's arms whose stamped `variantOf` names it and its alias wires, so a form is reached the same way on both surfaces and no name is split to find one. A form guard narrows to its route's return type: it is true exactly on what `ir.<kind>.<form>` builds and on a parsed node in that form, and false on a sibling form. Where the route builds the form's own node (a flattened parent's variant, an alias wire), the guard is the form kind's test. Where it builds the host with the form in an arm's seat, the guard tests the host kind and, at each step of the chain, the form in that step's seat, read through the node's model slot names; such a guard takes a node, not a kind id, and is not a kind test. Every read-side kind keeps exactly one guard that tests it as itself: at its builder path when that route builds the kind, else flat at its type key. A route that sets arms of two slots in one call (an `ir` composition across slots) is not a form route: a form is one arm whose stamped `variantOf` names the kind, so the composition has no guard of its own, and the single-form guards of its arms together say whether a node is in both. An arm that stores an anonymous token is not a form but an enum value of its kind: its `ir` route is a shortcut that builds the token, and it has no guard. Whether the stored kind is anonymous is the named fact on its catalog row, never a test of its name or text.
- **Options.** An address that names the parent reaches its variants through the supertype member map, which already treats a polymorph parent as the union of its variants.
- **Vocabulary and bindings.** Flattening makes a variant node claimable directly (`(struct_item_brace) @declaration.type.struct.brace`), as a refinement of its parent's claim. This design only enables that: existing bindings that capture the parent keep matching through the supertype, and moving claims onto variants is the later bindings pass (§8).

## 7. Verification

- **Fresh validation.** `pnpm run validate:native` regenerates all three grammars and records a new run; `sittir validate history` then compares that run against the last pre-change run, per grammar and lane. Every lane at or above the pre-change run, accessor throws at zero. History alone is never the gate, since it only prints recorded rows.
- **Grammar diff.** Per grammar, the generated grammar and node model before and after differ exactly by the listed parents becoming supertypes, their `content` slots (and, for visible parents, their wrapper nodes) disappearing, and the bare-symbol and token variants gaining kinds. Anything else is a failure.
- **Workspace and native checks.** `pnpm run build`, `pnpm run type-check`, `pnpm run type-check:examples` and `pnpm run lint` clean, and an independent `cargo check` of the generated crates, since the regeneration's own native build is not the check.
- **Suite and examples.** The unit suite green, run on its own; the dogfood rebuild examples regenerated by their generator; API-surface and options snapshots updated with the listed parent factories removed.
- **Unit tests.** Path descent through a flattened parent: arm selection, fan-out, and the missing-position error. Minting a bare-symbol variant and a token variant on sittir's side. The eligibility classifier (§5) on synthetic grammars: a positive case that flattens, and negative cases proving that an extra, a parent with an unmaterializable arm, and an alias-target parent each stay wrapped, so a future grammar shape cannot flatten into an invalid parser grammar unnoticed; and a parent referenced only under an alias, which flattens with the alias dropped.

## 8. Out of scope

Flattening the parents the hoist leaves per-arm, the rule re-authoring retirement, and the bindings pass that claims the variant kinds.
