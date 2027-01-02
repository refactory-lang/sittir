# One node per declaration

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. The session that runs this plan works inline: no subagents and no workflows. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A declaration and what is written in front of it, its decorators, attributes or `declare`, are one node, so a guard, a query and a builder mean the same node.

**Architecture:** The grammar layers of python, typescript and rust move the decorators, the attributes and `declare` into the rule of the declaration, and the rule that stood around it goes. The bindings then claim one kind and read its own fields. No generator rule looks through a surrounding node, and the one that lets a surrounding node say something about the node it holds goes.

**Tech Stack:** the grammar layers and `bindings.scm` of python, rust and typescript, the vocabulary, the validators, vitest.

**Spec:** [Shared grammar rules](../specs/2026-12-25-grammar-rules-design.md), section 1 ("A declaration is one node"). [Bindings](../specs/2026-09-13-bindings-and-vocabulary-design.md), Decided.

**Status:** not started. Reviewer: smtree-design. It answers [issue 1980](https://github.com/refactory-lang/sittir/issues/1980). Three pull requests: Task 0, then Tasks 1 to 4 together, then Task 5.

**The prototype:** [the grammar layers](../probes/2027-01-01-one-node-per-declaration/README.md) and `bindings.scm` of all three languages, as patches. Start from them.

| task | owner | prototype |
|---|---|---|
| 0, the generator | smtree-engine-api | none. Python's patch is its test case. |
| 1, python | smtree-vocab | grammar and claims are written, every sample and 600 files parse as they should. `gen --all` stops for want of Task 0. |
| 2 and 4, typescript | smtree-vocab | written, 600 files and typescript's own `.d.ts` parse as they should, `gen --all` runs through. Two faults in what is generated, see Task 4. |
| 3, rust's fields and variants | smtree-vocab | written, 500 files parse as they should, and the package type-checks. Parameters and type parameters: not tried. |
| 5, rust's items | smtree-vocab | written, 600 files parse as they should. Eleven paths lack `attributes`. |

## Global Constraints

- Code that the language's compiler takes parses without an error, as before. Only the surrounding node disappears from its tree.
- The field is `attributes` in every language, as in typescript's `class_declaration` and the vocabulary's slot.
- The attribute list of several rules is one hidden rule that they share.
- A node begins at its first decorator or attribute. Comments before, between and after them stay where they are, parsed, edited and built.
- No validation count falls. A corpus entry whose expected tree has the surrounding node is replaced by a local entry.
- Every kind, builder and field that goes or comes is a row of the pull request.

## Review Focus

- A comment between a decorator and the `def` below it, and one before the first decorator, after an edit of the function's name.
- A decorator added to a function that had none, and the last one removed: the lines and the indentation.
- `async def` with decorators, and typescript's `export @d class A {}` beside `@d export class A {}`.
- Rust's `#[cfg(x)]` in front of a block's last expression, and in front of `{ … }` and `if` as statements.
- A query for a function with a given decorator finds each function once.

---

### Task 0: A node says something about itself

Before Task 1, in a pull request of its own. Python's `@staticmethod`, `@classmethod`, `@property`, `@x.setter` and `@override` are facts that the surrounding node states about the method it holds (`PortableFact`). No other language has such a fact. When the decorators stand on the method, no container states anything any more, so the container goes from these facts and the node's own slot takes its place.

**Files:**
- Modify: `packages/types/src/query-plan.ts` (`PortableFact`: no `container`, and `same` compares two places of one node), `packages/codegen/src/emitters/overlays/portable/read-tests.ts` (`comparisonOf`, `readTestOf`, `portableFactOf`), `packages/codegen/src/emitters/overlays/portable/build.ts` (the refusal "compares … with texts beside a test a build of … cannot make"), `packages/codegen/src/emitters/pinned/portable-build.ts` (where a build writes the facts), and the query's refusal "depends on the node's context" in `packages/common/src/query.ts`, if nothing else reaches it
- Modify, for conditions: the step into a child in `rust/crates/semmetree-core/src/query.rs` and in the JavaScript evaluator. It takes `same`, which compares the text at a place in that child with the text at a place in the node itself. Without it `m.is('private_name')` can't leave out `@x.setter def __x(self, v)`, since a condition compares with fixed texts only. Both evaluators answer the same, and a condition that doesn't use it pays nothing.
- Test: `packages/codegen/src/emitters/overlays/portable/__tests__/read-table.test.ts` and the build's tests beside it

**Interfaces:**
- Produces: a claim such as the setter's, tested on the node alone:

```scheme
((method_declaration attributes: (decorator_plain path: (dotted_name qualifier: (dotted_name !qualifier name: (identifier) @_object) name: (identifier) @_fact)) name: (identifier) @name …) @declaration.member.accessor.setter (#eq? @_object @name) (#eq? @_fact "setter"))
```

- [ ] **Step 1: Failing tests,** with a grammar of the test's own: a fact in the node's own list reads as the path's value and as a modifier; two captures of one node are compared; a build of the path writes the item into the node's own list, in front of the ones given; what a build does today with a given decorator that states another path's fact stays as it is.
- [ ] **Step 2: The change.** All tests of a claim on an item of a list are about one and the same item, so `@a.setter @x.foo def x(self, v)` is no setter. A claim that tests such an item is tried before one that looks only at the method. It is finished when python's patch applied to the branch runs through `gen --all` with no claim left out. Python on master still has the surrounding node, so the old way goes in the pull request of Task 1, if both can't be there at once.
- [ ] **Step 3: Measure** python's reads and builds of methods in a paired run. The test on a method's own list runs for each method that is read, where the container's ran for each decorated one.

### Task 1: Python's decorators

**Files:**
- Modify: `packages/python/grammar.smtree.ts` (`function_definition`, `class_definition` and their copies for a class body; `decorated_definition` and `decorated_definition_class_declaration` go), `packages/python/bindings.scm` (lines 29 to 45)
- Test: `packages/python/tests/decorators.test.ts`

- [ ] **Step 1: Failing tests.** For `@d⏎def f(): pass`: the file has one statement, a `function_definition` with `attributes`; `is.declaration.function` holds for it; a query for `kinds.declaration.function` finds it once and its read has the attribute. For `@override⏎def m(self)` in a class: `where((m) => m.is('override'))` finds it. Today that throws "override on method_declaration depends on the node's context".
- [ ] **Step 2: The grammar.** The list keeps its arm with `_line_start` and `_refused`. `decorated_definition` is reached by nothing then, but its entry `{ 0: field('decorators') }` has to stay, or `layer-not-enrich-fixpoint` stops the generator.
- [ ] **Step 3: The claims.** What a decorator says about a method, its receiver, `override`, a getter or a setter, is a condition on the method's own `attributes`.

### Task 2: Typescript's `declare`

**Files:**
- Modify: `packages/typescript/grammar.smtree.ts` (the kinds of `_declaration_after_declare` and `global_module_declaration`; `ambient_declaration` goes), `packages/typescript/bindings.scm` (line 170)
- Test: `packages/typescript/tests/ambient.test.ts`

- [ ] **Step 1: Failing tests.** `declare function f(): void;` is one `function_signature`, `is.declaration.function.signature` holds for it, and a query `where((m) => m.is('ambient'))` finds it. What `build.declaration.function.signature.ambient(…)` returns satisfies `is.declaration.function.signature.ambient`.
- [ ] **Step 2: The grammar.** `declare` goes into the first member of each rule, so that no position in the layer moves. `global_module_declaration` was reached only through the surrounding rule, so it joins `declaration`. A bare `global { }` outside a module is refused today and parses in the prototype: two copies, one with `declare` and one without, are refused with `alias-envelope-storage-count`. Typescript's own parser takes it, and its checker reports TS2669 or TS2670. If no rule keeps it refused, the pull request says so.
- [ ] **Step 3: The builder of `var`.** `ir.variableDeclaration(a, b)` takes the declarators as arguments, because they are its only slot. With `declare` it has two slots and takes an object. This is a row for the user.

### Task 3: Rust's fields, variants, parameters and type parameters

**Files:**
- Modify: `packages/rust/grammar.smtree.ts` (`field_declaration`, `enum_variant`, `parameter`, `variadic_parameter`, `self_parameter`, `type_parameter`, `lifetime_parameter`, `const_parameter`; the `attributed_…` rules around them go), `packages/rust/bindings.scm` (lines 78, 214, 289 to 334)
- Test: `packages/rust/tests/attributes.test.ts`

- [ ] **Step 1: Failing tests,** one per kind: `is.declaration.parameter` holds for the one node in `fn g(#[x] a: u8) {}`, and its read has the attribute.
- [ ] **Step 2: The grammar.** A parameter that is only a type, in `fn(#[x] u8)`, keeps its rule, since rustc has a parameter around the type there too. An attributed array element, tuple element and call argument stay as they are: `element.attributed` and `argument` are paths of their own.
- [ ] **Step 3:** `attribute` joins `attribute_item` and `inner_attribute_item`, so that `is.attribute` holds for what an `attributes` list holds.

### Task 4: Typescript's class members

**Files:**
- Modify: `packages/typescript/grammar.smtree.ts` (`class_body_member_method`), `packages/typescript/bindings.scm` (line 133)
- Test: `packages/typescript/tests/decorators.test.ts`

- [ ] **Step 1: Failing tests.** `class A { @d m() {} }` has one member, a method with `attributes`, and `is.declaration.member.method` holds for it.
- [ ] **Step 2: The grammar.** `method_definition` takes the decorators, in the first member of each of its three forms. The class body names `method_definition` and no longer the member around it, and the optional `;` after a method goes, as a `;` alone is a member already. An object literal takes `_object_method`, a copy of each form without the decorators, so `({ @d m() {} })` stays refused. The other way round, with the decorators in the copy, `shown-copy-not-narrowing` stops it. The copy can be made only after `method_definition` is, so `_object_method` copies that first.
- [ ] **Step 3: Two faults of the generator** that the three copies show: `src/factories/overlays/routes.ts` declares `object$items` once per copy, and `src/portable/build.ts` has 98 type errors where an object's properties take a method. They are put right in this pull request, or before it by smtree-tooling.

### Task 5: Rust's items and statements

A pull request of its own, since rust's parser grows.

**Files:**
- Modify: `packages/rust/grammar.smtree.ts` (every kind of `_declaration_statement` and its two copies, both forms of `expression_statement`, `trailing_expression`), `packages/rust/bindings.scm`, and the vocabulary where a path lacks `attributes`
- Test: `packages/rust/tests/attributes.test.ts`

- [ ] **Step 1: Failing tests.** `#[test]⏎fn f() {}` is one statement, a function with one attribute. A query for functions with the attribute `test` finds it. `#![allow(x)]` stays a statement of its own.
- [ ] **Step 2: The grammar.** `attribute_item` leaves the statement rules, and each item takes the list in its first member. The statements and a block's last expression belong to it: with the items alone, 40 of 400 files don't parse as before. An expression with attributes is an `attributed_element` there too, as in an array: `#[a] x;`, `#[a] if b { }`, `{ #[a] 1 }`. With the list on the statement, every `if` that is a statement would get a node around it. `macro_invocation` as a pattern and as a type takes a copy without the list.
- [ ] **Step 3: The vocabulary.** Rust composes `ClassAttributes`, `ConstantAttributes`, `FunctionAttributes`, `StructAttributes` and `TypeAttributes`. Eleven paths need the slot: `declaration.extension`, `.import.package`, `.macro`, `.module`, `.module.foreign`, `.type.type_alias`, `.type.type_alias.associated`, `.type.union`, `.variable`, `expression.call.macro` and `statement.import`.
- [ ] **Step 4: Measure** before the full gate. Measured on the prototype: 7,517 states for 5,139, the compiled parser 2.8 MB for 1.9, and no difference in parsing 20 MB of crates, in a file of 388 kB or in the start.

**When another rule is needed:** if parsing crates takes more than 3 % longer in the paired run on ARM64, or the table has more than 9,300 states. Typescript's has 9,262 today and c#'s 9,455, so up to there rust's is no larger than what is shipped already. Between 7,517 and 9,300 the pull request says what the growth is. Above either number it stops and smtree-design looks for a rule that leaves `attribute_item` a statement inside a block and gives the list to items only. That rule isn't tried.

**Compared with today's parser,** every node by its kind and its end, the surrounding ones aside:

| | states | files | surrounding nodes gone | other nodes that differ |
|---|---|---|---|---|
| Task 1 | 2,395 → 2,517 | 600 of the standard library | 2,750 | 0 |
| Tasks 2 and 4 | 9,262 → 9,547 | 106 of typescript's own `.d.ts`, 600 of matter.js | 1,019 | 0 |
| Task 3, fields and variants | 5,139 → 5,157 | 500 of crates | 4,060 | 0 |
| Task 5, on top of it | 5,157 → 7,517 | 600 of crates | 4,842 with Task 3's | 0 |

Not run: the native build, the validators and the unit tests.

## What this leaves out

- **A statement around an expression.** `a = 1;` is a statement and an assignment, two nodes in most compilers. The guard of the assignment is false for the statement, and that is right.
- **Two builders whose result their path's guard still refuses:** rust's `expression.call.macro` with `terminated` returns the statement, and a typescript loop with a `label` returns the labeled statement, which tsc has as a node of its own.
- **`export`.** An exported class is a `statement.export` until issue 1757.
