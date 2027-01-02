# One node per declaration

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. The session that runs this plan works inline: no subagents and no workflows. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A declaration and what is written in front of it, its decorators, attributes or `declare`, are one node, so a guard, a query and a builder mean the same node.

**Architecture:** The grammar layers of python, typescript and rust move the decorators, the attributes and `declare` into the rule of the declaration, and the rule that stood around it goes. The bindings then claim one kind and read its own fields. No generator rule looks through a surrounding node.

**Tech Stack:** the grammar layers and `bindings.scm` of python, rust and typescript, the vocabulary, the validators, vitest.

**Spec:** [Shared grammar rules](../specs/2026-12-25-grammar-rules-design.md), section 1 ("A declaration is one node"). [Bindings](../specs/2026-09-13-bindings-and-vocabulary-design.md), Decided.

**Status:** not started. Reviewer: smtree-design. It answers [issue 1980](https://github.com/refactory-lang/sittir/issues/1980). Two pull requests: Tasks 1 to 4 together, then Task 5.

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

### Task 1: Python's decorators

**Files:**
- Modify: `packages/python/grammar.smtree.ts` (`function_definition`, `class_definition` and their copies for a class body; `decorated_definition` and `decorated_definition_class_declaration` go), `packages/python/bindings.scm` (lines 29 to 45)
- Test: `packages/python/tests/decorators.test.ts`

- [ ] **Step 1: Failing tests.** For `@d⏎def f(): pass`: the file has one statement, a `function_definition` with `attributes`; `is.declaration.function` holds for it; a query for `kinds.declaration.function` finds it once and its read has the attribute. For `@override⏎def m(self)` in a class: `where((m) => m.is('override'))` finds it. Today that throws "override on method_declaration depends on the node's context".
- [ ] **Step 2: The grammar.** The list keeps its arm with `_line_start` and `_refused`. Two conflicts are new, `function_definition` and `class_definition` each with itself.
- [ ] **Step 3: The claims.** What a decorator says about a method, its receiver, `override`, a getter or a setter, is a condition on the method's own `attributes`.

### Task 2: Typescript's `declare`

**Files:**
- Modify: `packages/typescript/grammar.smtree.ts` (the kinds of `_declaration_after_declare` and `global_module_declaration`; `ambient_declaration` goes), `packages/typescript/bindings.scm` (line 170)
- Test: `packages/typescript/tests/ambient.test.ts`

- [ ] **Step 1: Failing tests.** `declare function f(): void;` is one `function_signature`, `is.declaration.function.signature` holds for it, and a query `where((m) => m.is('ambient'))` finds it. What `build.declaration.function.signature.ambient(…)` returns satisfies `is.declaration.function.signature.ambient`.
- [ ] **Step 2: The grammar.** `global_module_declaration` was reached only through the surrounding rule, so it joins `declaration`. A bare `global { }` stays refused: there `declare` is not optional. One conflict is new, `declaration` with `module_block`.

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
- [ ] **Step 2: The grammar.** Putting `decorator*` in front of the three method rules isn't enough: `class A { get y() { return 1; } }` and `class A { x = 1; m() { } }` on one line then fail. What stands in the way isn't found. An object literal's method takes no decorator. If no rule without an error is found in a day, leave the member as it is, and say in the pull request what stopped it.

### Task 5: Rust's items and statements

A pull request of its own, since rust's parser grows.

**Files:**
- Modify: `packages/rust/grammar.smtree.ts` (every kind of `_declaration_statement` and its two copies, both forms of `expression_statement`, `trailing_expression`), `packages/rust/bindings.scm`, and the vocabulary where a path lacks `attributes`
- Test: `packages/rust/tests/attributes.test.ts`

- [ ] **Step 1: Failing tests.** `#[test]⏎fn f() {}` is one statement, a function with one attribute. A query for functions with the attribute `test` finds it. `#![allow(x)]` stays a statement of its own.
- [ ] **Step 2: The grammar.** `attribute_item` leaves the statement rules. Without the statements and the last expression of a block, 35 of 400 files don't parse as before.
- [ ] **Step 3: Measure** load time, a parse of a large file and the parser's size, before the full gate.

**Tried** on copies of the generated `grammar.json`, without the generator, the bindings or the validators. Compared with today's parser: the number of each kind of node per file, the surrounding ones aside, and the errors.

| | states | compared | surrounding nodes gone | files that differ |
|---|---|---|---|---|
| Task 1 | 2,395 → 2,579 | 400 files of the standard library | 1,745 | 0 |
| Task 2 | 9,262 → 9,430 | 106 of typescript's own `.d.ts` files | 46 | 0 |
| Task 3, fields and variants | 5,139 → 5,155 | 400 files of crates | 2,011 | 0 |
| Task 4, the simple rule | 9,262 → 9,250 | 320 files | 347 | 3 |
| Task 5 | 5,139 → 7,524 | 400 files of crates | none, they are neighbours | 0 |

- Rust's compiled parser grows from 1.9 to 2.8 MB with Task 5. 600 files parse in the same time, measured without optimization.
- Not tried: the parameters and type parameters of Task 3, its Step 3, and all tasks of one language together.

## What this leaves out

- **A statement around an expression.** `a = 1;` is a statement and an assignment, two nodes in most compilers. The guard of the assignment is false for the statement, and that is right.
- **Two builders whose result their path's guard still refuses:** rust's `expression.call.macro` with `terminated` returns the statement, and a typescript loop with a `label` returns the labeled statement, which tsc has as a node of its own.
- **`export`.** An exported class is a `statement.export` until issue 1757.
