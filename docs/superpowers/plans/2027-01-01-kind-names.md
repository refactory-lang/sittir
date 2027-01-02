# Kind names from the vocabulary

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. The session that runs this plan works inline: no subagents and no workflows. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every kind that `bindings.scm` claims has its path's name in the parser, in the builders and in the types, in all six languages.

**Architecture:** First the vocabulary's paths move to where the names need them, and a claim may name an alias. Then the derivation gives each kind its name, with the forms' words for kinds that share a path. Then the generated layers apply every name as a `rename`, and the direct API groups the forms under the name of their path.

**Tech Stack:** the vocabulary (`packages/types/src/vocabulary`), the bindings generator (`packages/codegen/src/bindings`), the authoring DSL (`packages/codegen/src/dsl`), the builder emitters (`packages/codegen/src/emitters`), vitest, the native validators.

**Spec:** [bindings](../specs/2026-09-13-bindings-and-vocabulary-design.md) sections 1 (Decided, 2027-01-01), 2.1, 3.2, 3.6 and 4.5, and [shared grammar rules](../specs/2026-12-25-grammar-rules-design.md), section 4. **The list of names:** [the names of the kinds](../probes/2027-01-01-kind-names/README.md). **C#'s base list:** [its probe](../probes/2027-01-01-csharp-base-list/README.md).

**Status:** not started. Executor: smtree-vocab. Reviewer: smtree-design. It answers [issue 1947](https://github.com/refactory-lang/sittir/issues/1947) and the comment kinds of [issue 1938](https://github.com/refactory-lang/sittir/issues/1938). It stands on the change that lets the vocabulary state a path's default form (`DefaultForm` as a type in the path's namespace). It replaces Tasks 2 and 3 of the [rule library plan](2026-11-20-grammar-rule-library.md).

## Global Constraints

- The names and the words are the probe's. A name that comes out differently goes to smtree-design before the commit.
- "the names shouldn't be manually fixed - grammar.bindings.ts should automatically rename them" (the user, 2026-12-31): no rename is written by hand, in a grammar's layer or anywhere else.
- "it should be applied regardless of provenance.... if we don't want to rename a name, don't include it in bindings.ts..." (the user, 2026-12-31).
- Nothing generated reads a table at run time.
- Validation counts don't move: rows may change their kind's name, never their number.
- Every changed public name is a row of the pull request, and the user approves the rows.

## Review Focus

- A name that the tree shows only through an alias (c#'s `unary_expression`): a rename onto it must be refused, not give two kinds one name. Task 2.
- Two renames in one grammar where one takes the name the other leaves (typescript's `lexical_declaration` and `variable_declaration`): both apply, whatever their order in the file. Task 3.
- Two tokens that match the same text: renaming the first must not let the second win. Task 3.
- A query written with the grammar's old name (`(lexical_declaration) @x`): it must fail with the new name in the message, not match `var x`. Task 5.
- A class that C#'s naming convention gets wrong (`class A : ICSharpHelper`): it reads into `extends`, and the text it builds back must be the source's. Task 1, Step 4.
- A form's builder and the default form's called with the same arguments, such as `closure({ name: 'x' })` and `parameterDeclaration({ name: 'x' })`: the second must refuse the missing `type`. Task 4.

---

### Task 1: The paths the names stand on

Three pull requests, each reviewed apart: the moved paths and Java's `yield` (Steps 1 and 7), the claims on aliases (Step 2), and what a class extends (Steps 3 to 6). The first two change `portable` rows and no direct name. The third also changes two grammars, and its fields are rows too.

**Files:**
- Modify: `packages/types/src/vocabulary/features/type-aliases/declaration.ts` and the seven features that restate `TypeAlias`, `packages/types/src/vocabulary/features/modules/**/clause.ts`, `packages/types/src/vocabulary/features/go-declarations/clause.ts`, `packages/types/src/vocabulary/clause.ts`, `packages/types/src/vocabulary/map.ts`
- Modify: `packages/types/src/vocabulary/features/methods/classes/` (`base-lists` becomes `multiple-inheritance`; `single-inheritance`, `constructor-initializers`, `primary-constructors`, `javascript-classes/clause.ts`), `packages/types/src/vocabulary/features/struct-conformance/declaration.ts`, `packages/types/src/vocabulary/compositions.ts`
- Modify: the grammar layers of c# (`base_list`) and typescript (`extends_clause`)
- Modify: every `packages/<lang>/bindings.scm` but regex's
- Modify: `packages/codegen/src/bindings/facts.ts`, `packages/codegen/src/bindings/routes.ts`, `packages/codegen/src/bindings/vocabulary.ts` (a claim on an alias)
- Test: `packages/codegen/src/bindings/__tests__/routes.test.ts`, `packages/codegen/src/bindings/__tests__/vocabulary-paths.test.ts`, the portable tests of each language

**Interfaces:**
- Produces: `VocabularyAlias.target` resolved for a claim. A claim's fact has `vocab`, the target where the alias names a kind, and `named`, the path as the claim wrote it. `named` is what Task 2 derives the name from.

- [ ] **Step 1: The moved paths, failing tests first.**

| today | becomes | languages |
| --- | --- | --- |
| `declaration.type.type_alias`, `.associated` beneath it, the alias `declaration.member.type_alias` | `declaration.type.alias`, `declaration.type.alias.associated`, `declaration.member.alias` | go, python, rust, typescript |
| `clause.import.wildcard` | `declaration.import.wildcard` | c#, go, java, python, rust |
| `clause.import.list`, `.list.scoped` | `declaration.import.list`, `.list.scoped` | rust |
| `clause.import.relative{level, module}` in `module` | `level` on `statement.import.from`, `module` the name alone | python |
| `clause.import.attributes{elements}`, `.legacy` | `attributes` on `statement.import`, `statement.export` and `type.expression.call.import`, a list of `element.pair` | typescript |
| `expression.call` on `(import)` | the call whose function is `import`, `expression.call.import` | typescript |

```ts
expect(read(python, 'from ..m import x')).toEqual({ $path: 'statement.import.from', module: 'm', level: 2, names: ['x'] });
expect(read(python, 'from . import x')).toEqual({ $path: 'statement.import.from', level: 1, names: ['x'] });
expect(rebuilt(python, 'from ..m import x')).toBe('from ..m import x');
expect(read(typescript, `import j from 'm' with { type: 'json' };`).attributes).toHaveLength(1);
expect(rebuilt(typescript, `import j from 'm' assert { type: 'json' };`)).toBe(`import j from 'm' with { type: 'json' };`);
expect(paths(go, 'import . "fmt"')).toContain('declaration.import.wildcard');
expect(found(typescript, `import('m'); f(1);`, P.expression.call)).toEqual([`import('m')`, 'f(1)']);
```

	The last line fails today: the query also finds the bare word `import`. *Not checked: whether the bindings can build python's dots from `level`. If they can't, `level` stays a slot of the grammar's kind, and smtree-design decides what the path is.*
- [ ] **Step 2: Claims on aliases, failing tests first.** The vocabulary gets the four aliases of the bindings spec, section 4.5, each in the feature its table names. Java's `character` alias goes into a feature that java composes and rust doesn't.

```scheme
((integral_type) @type.primitive.integral.character (#eq? @type.primitive.integral.character "char"))
((predefined_type) @type.primitive.unique (#match? @type.primitive.unique "^unique"))
(type_spec value: (struct_type …)) @declaration.type.definition.struct
(composite_literal) @expression.composite
(import_spec) @declaration.import
```

```ts
it('a claim on an alias of a kind reads as the target')      // java `char c;` → $path 'type.primitive.character'
it('a guard of the alias\'s namespace holds for it')          // is.type.primitive.integral(char) is true in java, false in rust
it('a claim on an alias of a namespace gives no path')        // go `[]int{1}` → $path 'expression.collection.list'
it('generation stops at a form an alias of a namespace leaves without a path')  // names the kind and the form
```

- [ ] **Step 3: C#'s constructor initializer is the constructor's own,** failing tests first. `constructor-initializers` declares `initializer?` (`identifier.super` or `identifier.receiver`) and `arguments?`. The three claims on `constructor_initializer` go.

```scheme
(constructor_declaration (constructor_initializer operator: _ @initializer))
(constructor_declaration (constructor_initializer argument_list: (argument_list argument: (_) @arguments)))
```

```ts
expect(read(csharp, 'class C { C(int x) : base(x) { } }').members[0]).toMatchObject({ initializer: 'base', arguments: ['x'] });
expect(read(csharp, 'class C { C() : this() { } }').members[0]).toMatchObject({ initializer: 'this', arguments: [] });
expect(() => build(csharp, { $path: 'declaration.member.constructor', name: 'C', arguments: ['x'] })).toThrow(/arguments/);   // no initializer
```

	Checked: today's generator derives the two routes from these lines, and `arguments` then requires `initializer`. Not checked: the build's output.
- [ ] **Step 4: C#'s base list is `extends` and `implements`,** failing tests first. C# leaves `base-lists` and composes `single-inheritance` and `interface-conformance`. `primary-constructors` declares `arguments?` on the class. The claims on `primary_constructor_base_type` go, and `implements` on a struct no longer takes a call.

```js
// class and record class; the list of an interface, a struct, a record struct and an enum takes types alone
base_list: ($) => seq(':', choice(
	seq(field('extends', $.primary_constructor_base_type), repeat(seq(',', field('implements', $.type)))),
	seq(field('extends', /* a type whose last name is no interface's */), repeat(seq(',', field('implements', $.type)))),
	seq(field('implements', $.type), repeat(seq(',', field('implements', $.type))))))
```

```scheme
(class_declaration base_list: (base_list extends: (primary_constructor_base_type type: (_) @extends)))
(class_declaration base_list: (base_list extends: (primary_constructor_base_type argument_list: (argument_list argument: (_) @arguments))))
(class_declaration base_list: (base_list extends: (type) @extends))
(class_declaration base_list: (base_list implements: (_) @implements))
```

| source | reads as |
| --- | --- |
| `class A : B, I { }` | `extends: 'B', implements: ['I']` |
| `class A : IFoo { }`, `class A : System.IDisposable { }`, `class A : IList<int> { }` | `implements` alone |
| `class A : IOException { }`, `class A : System.IO.Stream { }`, `class A : IO.Base { }`, `class A : Item { }` | `extends` alone |
| `class A(int x) : B(x), IFoo { }` | `extends: 'B', arguments: ['x'], implements: ['IFoo']` |
| `class A(int x) : IFoo(x) { }` | `extends: 'IFoo', arguments: ['x']` |
| `class A : B() { }`, `class A : B { }` | `arguments: []`; no `arguments` |

	The test on the name stands on `extends` alone: one token whose pattern is every name but one that starts with exactly two capitals, the first an `I`. Both `extends` and the plain `identifier` take it, so a name elsewhere is an `identifier` as before. Each row builds back to its source.
	A build follows the same rule (the user, 2027-01-01: "extends single slot with our rule, and the implements permitting anything"):

```ts
expect(() => build(csharp, { $path: 'declaration.type.class', name: 'A', extends: 'IFoo' })).toThrow(/extends/);
expect(text(build(csharp, { $path: 'declaration.type.class', name: 'A', extends: 'IFoo', arguments: ['x'] }))).toContain('A : IFoo(x)');
expect(text(build(csharp, { $path: 'declaration.type.class', name: 'A', implements: ['Foo'] }))).toContain('A : Foo');
```

	The direct builder refuses the same name.
	Checked: the rule on a small grammar (the probe), and that the generator builds `extends` through both of its forms by whether `arguments` is there. Not checked: that a builder refuses the name when it comes as a node, an `identifier` built elsewhere, and not as text; and the rule in c#'s grammar. There every keyword is taken out of the word token, so a token that matches most names may hide the contextual keywords. If it does, the token is the interface's name instead, the same test from the other side. Parser sizes before and after go into the pull request.
- [ ] **Step 5: Typescript's class extends one class,** failing tests first. `extends_clause` takes one entry and never none (TS1174, TS1097), and the claims on `extends_clause`, `extends_type_clause` and `implements_clause` go with the paths `clause.extends`, `.type` and `clause.implements`.

```ts
expect(read(typescript, 'class C extends B implements I {}')).toMatchObject({ extends: 'B', implements: ['I'] });
expect(read(typescript, 'class C extends B<T> {}').extends).toMatchObject({ $path: 'type.expression.instantiation', type: 'B', typeArguments: ['T'] });
expect(read(typescript, 'class C extends f() {}').extends).toMatchObject({ $path: 'expression.call' });
expect(errors(typescript, 'class C extends A, B {}')).toBeGreaterThan(0);
expect(read(typescript, 'interface I extends A, B {}').extends).toEqual(['A', 'B']);
```

	Not checked: whether the grammar can read `B<T>` as a type where an expression may stand. If it can't without a conflict that changes other rows, stop and ask smtree-design. A corpus entry with two classes after `extends` becomes a local entry, as rejected syntax does.
- [ ] **Step 6: Python's bases are `extends` and `keywords`,** failing tests first. The feature `base-lists` becomes `multiple-inheritance`, with `extends` as a list and `keywords` for `metaclass=M` and `**kw`.

```scheme
(class_definition superclasses: (argument_list (argument_list_elements item: [(expression) (list_splat) (parenthesized_list_splat)]* @extends item: [(keyword_argument) (dictionary_splat)]* @keywords)))
```

```ts
expect(read(python, 'class A(B, C, metaclass=M): pass')).toMatchObject({ extends: ['B', 'C'], keywords: [{ $path: 'argument.keyword' }] });
expect(rebuilt(python, 'class A(B, *C, metaclass=M, **kw): pass')).toBe('class A(B, *C, metaclass=M, **kw): pass');
expect(rebuilt(python, 'class A: pass')).toBe('class A: pass');
```

	Checked: today's generator derives both slots from this pattern. Not checked: the order in `class A(metaclass=M, *B)`, where a base follows a keyword.
	**One change to the vocabulary's reader:** `extends` is then one thing under one feature and a list under another, and `readVocabulary` takes the list for every language, because it joins a slot's features before it looks at what a language composes. A slot's arity has to come from the features the language has: `it('a slot is a list only in a language whose feature declares the list')`.
- [ ] **Step 7: Java's `yield` is a path of its own,** `statement.break.yield{expression}`, declared by a feature that only java composes (the user, 2027-01-01: "statement.break.yield (Recommended)"). `yield 1;` reads `statement.break.yield`, `is.statement.break` still holds for it, and rust and c# lack the path. Its kind keeps the name `yield_statement`: the vocabulary states this one shortening, `export type StatementShortened = 'break.yield'`.
- [ ] **Step 8: Three-way verification,** the portable rows in each pull request's text, and the commit.

- [ ] **Step 9: Python's `case` guard is a kind of its own.** A pull request of its own, after the one that makes `x = a` an assignment, since both change python's grammar, and before Task 3: `if_clause` becomes `if_comprehension_clause` there, which would be wrong for a guard. It answers [issue 1969](https://github.com/refactory-lang/sittir/issues/1969).

	```ts
	if_clause: { 1: ($) => field('condition', $._disjunction) },                              // only in a comprehension
	guard: vocabulary(($) => seq('if', field('condition', expressionOrNamed($)))),
	// in case_clause: optional(field('guard', $.guard))
	```

	```scheme
	(case_clause guard: (guard condition: _ @guard))
	```

	Witnesses, under `accepts-invalid-syntax` with CPython's `for_if_clause`: `[i for i in a if x := i]` and `[i for i in a if lambda: 0]` are refused; `[i for i in a if (x := i)]`, `[i for i in a if (lambda: 0)]` and `case b if x := i:` are taken. The portable read doesn't change: a guard is the expression itself, and the comprehension's `clause.comprehension.if` keeps its path. API rows: the kind `guard` with its builder, and `caseClause`'s `guard` takes it in place of an `ifClause`.

	Tried in a throwaway clone on python: no type is added, the package compiles without an error, and 184 conditions compared with CPython 3.15 agree but for 20, which have other causes. `(yield x)` in a comprehension is an early error, and `not lambda: 0` and `x or lambda: 0` are taken at every place, a `case` included. The 2,062 files of CPython's library parse as before. The [prototype](../probes/2027-01-01-python-guard/README.md) is a patch on the branch that makes `x = a` an assignment. `serves: 'case_clause'` is refused there and isn't needed. Not tried: the witnesses, the validators.

### Task 2: The derivation gives every kind its name

**Files:**
- Modify: `packages/codegen/src/bindings/vocabulary.ts` (`vocabularyShortened`, `vocabularySubNamespaces`), `packages/codegen/src/bindings/names.ts`, `packages/codegen/src/bindings/grammar-bindings.ts` (`deriveGrammarBindings`), `packages/types/src/vocabulary/declaration.ts`, `packages/types/src/vocabulary/macro.ts`, every `bindings.scm` but regex's
- Test: `packages/codegen/src/bindings/__tests__/bound-names.test.ts`, `packages/codegen/src/bindings/__tests__/grammar-bindings.test.ts`

**Interfaces:**
- Consumes: `named` from Task 1, and the default form's word from the vocabulary (`DefaultForm`).
- Produces: `boundKindName(vocab: string, hidden: boolean, naming: BoundNaming, form?: string): string`. `GrammarBindings.forms: Readonly<Record<string, { readonly path: string; readonly word: string; readonly default: boolean }>>`, keyed by the grammar's kind, for Task 4. `GrammarBindings.refusedRenames: readonly { kind: string; to: string; reason: 'merge' | 'factory-inline' | 'hiddenness' }[]`, printed by the inventory.

- [ ] **Step 1: The names, failing tests first.**

```ts
expect(nameOf('declaration.type.class')).toBe('class_type_declaration');
expect(nameOf('declaration.type.alias')).toBe('alias_type_declaration');
expect(nameOf('macro.clause.case.match')).toBe('match_case_macro_clause');
expect(nameOf('declaration.member.method')).toBe('method_declaration');
expect(nameOf('declaration.parameter', 'Closure')).toBe('closure_parameter_declaration');
expect(nameOf('statement.if', 'ElseIf')).toBe('else_if_statement');     // no word twice
expect(nameOf('statement.break.yield')).toBe('yield_statement');          // StatementShortened
expect(nameOf('identifier.qualified', 'TypePath')).toBe('type_path_qualified_identifier');
```

	A form's word that ends in the path's last word stands for both. The families that keep their words are read from `DeclarationUnshortened` and `MacroUnshortened`, the one shortened kind from `StatementShortened`, and from nowhere else. All other shortening stays as it is.
- [ ] **Step 2: Who has the name, failing tests first,** each on a small grammar:

```ts
it('the default form has the path\'s name, the others their word and the name')
it('a path without a default form gives every form its word')
it('a rule whose variants all lie at one path has the path\'s name, and the variants follow it')
it('a kind that also reads as something outside its path isn\'t renamed')
it('identifier isn\'t renamed')
it('a name only an alias shows is taken')
it('a name another rename gives up is free')
it('two kinds of different shape on one path without words stop the generation')  // names both kinds and the path
```

	**Ruled: a list and a single value under one slot name are two shapes** (the user, 2026-12-07). `sameShapeAs` compares each supplied slot's name together with whether it holds a list, read from `slotShape`. Every merge this splits is listed in the pull request.
	The generator's stop for a default form that no kind has applies only where the path then isn't built on its own. Python's three parameters are told apart by their slots, so they need no `Function`.
- [ ] **Step 3: The words.** Each claim of the probe's table gets its last word, and each path its `DefaultForm`. `bindings-inventory --check` passes for every language, and the derived names equal the probe's list.
- [ ] **Step 4:** Commit. Nothing applies the names yet, so no generated file but the bindings modules changes.

### Task 3: The names reach the parser

**Files:**
- Modify: `packages/codegen/src/dsl/verbs/rename.ts` (`applyRename`, `applyRenames`), `packages/codegen/src/bindings/module.ts` (`printBindingsModule`; `renames` and its export go), `packages/codegen/src/emitters/pinned/grammar-bindings.ts`, `packages/tools/src/inventory/index.ts`
- Test: the rename verb's suite, `packages/codegen/src/bindings/__tests__/round-trip.test.ts`

**Interfaces:**
- Consumes: `GrammarBindings.renames` from Task 2.
- Produces: the generated layer's `edits` hold `{ [kind]: { '.': rename(name) } }` for every name.

- [ ] **Step 1: The verb, failing tests first.**

```ts
it('a renamed rule keeps its place')                        // Object.keys(rules) has the new name where the old one stood
it('the first of two tokens that match one text still wins after its rename')
it('the start rule is renamed and stays first')
it('two renames where one takes the other\'s name both apply')
it('a rename carries down to the kind\'s variants at every level')
it('a variant with a claim of its own keeps the claim\'s name')
it('a name the grammar keeps is refused as a merge')
```

	A rule keeps its place because tree-sitter takes the token that stands first when two match the same text. `grammar()` in tree-sitter's own runtime puts a new rule at the end and can't remove one, so the names are changed in the base's rules before `grammar()` sees them. *Not checked: that the layer can do so in both runtimes.*
- [ ] **Step 2: The layer.** `printBindingsModule` writes each name as a `rename` entry. The `renames` export and everything that reads it go.
- [ ] **Step 3: One pass.** `bindings-inventory --check` checks captures against what the derivation gives, so a capture that renames a field passes without a generation before it.
- [ ] **Step 4:** Commit.

### Task 4: The direct API groups the forms

**Files:**
- Modify: `packages/codegen/src/emitters/overlays/builder-namespace.ts`, `packages/codegen/src/emitters/types.ts` (`formNamespaces`), the emitter of the `is` guards
- Test: `packages/rust/tests/parameter-forms.test.ts` (new), `packages/rust/tests/parameter-forms.test-d.ts` (new), `packages/csharp/tests/comment-routes.test.ts` (new)

**Interfaces:**
- Consumes: `GrammarBindings.forms` from Task 2.
- Produces: `build.<name>.<word>` and `is.<name>.<word>` for every form that isn't the default, the word in camel case.

- [ ] **Step 1: Failing tests.**

```ts
expect(text(rust.build.parameterDeclaration({ name: 'x', type: 'T' }))).toBe('x: T');
expect(text(rust.build.parameterDeclaration.closure({ name: 'x' }))).toBe('x');
expect(rust.build.parameterDeclaration.closure).toBe(rust.build.closureParameterDeclaration);
expect(rust.is.parameterDeclaration(closureParameter)).toBe(true);
expect(rust.is.parameterDeclaration.closure(functionParameter)).toBe(false);
expect(rust.kinds.ParameterDeclaration).toBe(functionParameter.$type);
```

	A path without a default form has the group and no call: `rust.build.constructPattern` is an object with `fields` and `positional`, as `rust.build.structItem` is today.
- [ ] **Step 2: The routes of a claimed variant.** Where a variant has a claim of its own beneath its rule's path, its route is the rest of the path: c#'s `build.comment.arm1` and `.arm2` become `build.comment.line` and `.block`. Any other variant keeps its label: `methodDefinition.getter`.
- [ ] **Step 3: Implement** in the one place that builds the namespaces from `variant()` labels today, with the bindings' forms as a second source of the same record. No second mechanism beside it.
- [ ] **Step 4:** Type-check times before and after, for typescript and rust. Commit.

### Task 5: Every grammar with its names

**Files:**
- Modify: the generated files of the six languages; tests, bindings and layers that name a kind by its old name; `docs/glossary/`
- Test: `packages/tools/tests/` (the corpus comparison of a renamed kind), `packages/common` (the query error)

- [ ] **Step 1: Failing tests.** A corpus entry whose expected tree says `lexical_declaration` matches a parse whose kind is `variable_declaration`, through `baseNamesOf`. A query with a grammar's old name is refused, and the message gives the new one: `unknown kind 'lexical_declaration': it is 'variable_declaration' here`.
- [ ] **Step 2:** Make both pass, then generate the six languages.
- [ ] **Step 3:** Fix the tests that use an old name by using the new one, never by loosening an assertion.
- [ ] **Step 4: Three-way verification.** `semmetree validate history` has the same counts in every language, and both storages agree. Parser sizes before and after are in the pull request: renaming changes none of the states.
- [ ] **Step 5:** The public rows: for each language every kind whose name changed, from the probe's list, and every refused one with its reason. They go to the user.

## What this plan leaves

- The numbered kinds of [issue 1938](https://github.com/refactory-lang/sittir/issues/1938) that no claim names. C#'s directives get their paths with [issue 1796](https://github.com/refactory-lang/sittir/issues/1796). A numbered token that means nothing of its own is hidden and not named; whether that works for each is not checked. The inventory counts the numbered names that are left, and the count may only fall.
- Names for the grammars without bindings, regex among them.
