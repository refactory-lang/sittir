# Hoisted groups: what the parser holds, and what inlining the hidden ones moves

Measured at `f30cf542c` (the metadata Phase 2 head), 2026-12-08. Probe scripts: `hoisted-groups.cjs` and `alias-check.cjs` (read `.sittir/node-model.json5`, `.sittir/src/grammar.json` and `.sittir/src/parser.c`).

## 1. The groups per grammar

A hoisted group is a node-model kind with `seated: true` that is not unbuildable or a list (the `hoisted-census` set).

| grammar | hoisted | visible rule in `grammar.json` | hidden rule | alias, no rule | sum |
|---|---|---|---|---|---|
| python | 42 | 38 | 0 | 4 | 42 |
| rust | 83 | 74 | 0 | 9 | 83 |
| typescript | 76 | 74 | 1 | 1 | 76 |
| scm | 8 | 8 | 0 | 0 | 8 |
| regex | 8 | 8 | 0 | 0 | 8 |

- **Alias, no rule:** every one of the 14 reaches the parser as a named ALIAS node whose value is the group's name, over a hidden `_<name>` symbol: python `yield_from_clause` (alias in `yield`, over `_yield_from_clause`), rust `argument` (alias in `arguments_elements`, over `_argument`), typescript `constructor_declaration` (alias in `_method_definition_class_body_member_method`).
- **Python's three "visible, no parser symbol" groups** (`splat_pattern_dictionary`, `splat_pattern_list`, `suite_inline`) have parser symbols under other display names (`map_rest_pattern`, `rest_pattern`, `block_statement`).
- **The one hidden group** is typescript `_formal_parameters_elements_set_accessor_signature`. It goes when the rule-library branch (f212b478f, the setter commit) lands, so it is not a lasting case.
- So every hoisted group on master is a visible node in the parse tree (a visible rule, or a visible alias), except that one.

## 2. The scratch variant

In a detached tree off the Phase 2 head, normalize's single-use inlining of hidden rules (`inlineSingleUseHidden`) skipped any rule with `annotations.hoisted === true`. The variant removed that exemption, so a hidden hoisted group inlines like any other hidden rule.

- Regen of all five grammars: no generated file changed. `validate:native` and `validate history --diff` therefore compare identical outputs; the rows stay at python 115/116, rust 148/148, typescript 116/119, regex 37/37, scm 19/19 read-render-parse.
- Why nothing moved: the one hidden hoisted group is not a candidate. A probe at the inlining step shows `_formal_parameters_elements_set_accessor_signature` with `isHiddenRule` false, `hoisted` true and no counted symbol reference, so there is nothing to splice.

## 3. What this answers and what it does not

- On master there is no hidden hoisted group for the variant to inline, so the measurement cannot show whether read and render need the seated group. Every group that matters is a visible node, and inlining those is not what tree-sitter does, because it would change `grammar.json`'s shape.
- A different measurement would be needed to answer the question: inline the visible hoisted groups in the IR only, leaving `grammar.json` alone, and compare `validate:native`. That moves the generated API (the groups' factories and types disappear) and is a larger variant than the plan's Step 2 describes.
- Not checked: python, rust and scm for hidden groups reached through a path other than a `_`-named rule; the census counts a `hidden` rule by the name's underscore prefix only.
