# A portable resolver: scopes, declarations and references

**Status:** draft for the user's review, 2026-12-10. Written by sittir-brainstorm. In review the same day, the user ruled where scope comes from, and that a slot's name says its role (§ Scopes, declarations and references). It is the first spec of the shipped portable transforms. The user's picks the same day:
- "A portable resolver": "sittir gains scopes, definitions and references, stated as vocabulary facts the way `function_scoped` already is, so one resolver serves every language";
- "File, then project": the end state links imports to exports across a project's files through a per-language module adapter, built in two phases, a file's scopes, declarations and references first; members (`obj.method`) stay out, since they need types;
- "Language servers + fixtures": over the corpus projects, every identifier must resolve to the declaration its language's own server names; annotated fixtures pin each scoping rule; regex and scm, which have no server, use fixtures only.

## Why

The user, 2026-12-10, on what the shipped transforms are for: "I guess all three are goals". The three are everyday codemods, lowerings, and moving code between languages. Each needs to know what a name refers to:
- rename changes a declaration and every reference to it, and must not capture a name in between;
- inline puts a value where its references were, and the value's own names must still mean the same thing there;
- extract needs the names its selection reads from outside it;
- a lowering's temporaries need names nothing in scope already uses;
- translation carries scope rules that differ: a JavaScript `var` belongs to its function, a Rust `let` to its block.

sittir works on syntax today, so each of these would work by spelling, and shadowing would break it.

## Today

- **No resolution.** sittir parses, builds, queries, edits and renders trees. A name is a leaf's text, and nothing links a use to its declaration.
- **The vocabulary already states some scoping as paths.**
  - `declaration.variable.reassignable.function_scoped` is JavaScript's `var`. The `javascript-bindings` feature adds it beside `let` (`declaration.variable.reassignable`) and `const` (`declaration.variable.constant`).
  - The `scope-declarations` feature holds Python's `statement.global` and `statement.nonlocal`. `dynamic-scope` holds JavaScript's `with` (`statement.scope`).
  - The `modules` feature and its sub-features hold imports (`statement.import`, with `names` and `module`), the bindings they declare (under `declaration.import` and `declaration.export`), wildcards and exports (the bindings spec §3.6). `package-clauses` holds Go's and Java's package clause, and `visibility` holds access levels.
  - A name is an `identifier` (`$value`), or an `identifier.qualified` (`name`, `qualifier`).
- **Not every difference is a path yet.** Python's `x = 1` declares `x` in its function, while Rust's and TypeScript's assignments declare nothing. All three are `expression.assignment`.
- **Tree-sitter's scope queries don't fit.** Of the upstream grammars installed, only javascript's and typescript's ship `locals.scm`. go's, python's and rust's ship none (their name queries are `tags.scm`), and java's and csharp's are not checked. Such queries are written per grammar, for highlighting, not for exact answers.
- **The engine.** The native engine is the source of truth. `createEngine({ api: 'portable' })` returns a portable engine, in preview, and the published Rust API is approved. The corpus reference gives each grammar a project at a pinned commit: next.js, tokio, django, prometheus, guava, aspnetcore, nvim-treesitter, and next.js's regex literals.
- **Prior art.**
  - Scope graphs model name resolution as scopes joined to their parents, declarations held in scopes, and references resolved along the joins. An import joins a module's scope to another module's declarations (Néron, Tolmach, Visser and Wachsmuth, "A Theory of Name Resolution", 2015).
  - GitHub's stack graphs apply that model to tree-sitter grammars, with each language's rules written in its own graph language. sittir's difference is that the rules are written once, in the vocabulary.

## Goals

- **One resolver, whose rules are vocabulary facts.** A path states its scoping, as `function_scoped` does today. A language's rules are the paths and features its bindings compose, and the resolver has no branch on a language.
- **File, then project.** The first phase resolves names within a file. The end state links a project's files: an import resolves to the export it names, through one module adapter per language. The adapters are the only code written per language.
- **Every answer is checked against the language's own server.** Over each corpus project, the resolver's answer for each reference matches what the server's `textDocument/definition` names. It is reported per grammar, with a floor that only rises. Annotated fixtures pin each scoping rule in each language that has it, and regex and scm use fixtures only.
- **Built trees resolve as parsed ones.** The resolver reads slots and leaf text, not source, so a transform can check what it built before rendering it.
- **Nothing when unused.** Parse, render and query do no resolution work and pay nothing for it.

## Non-goals

- **Members.** `obj.method` needs the type of `obj`, so a member access resolves its object's name only. Names reached through a type (inherited members, methods called on a value, associated items, overloads) are out. A class's own members, named unqualified inside its body, resolve through the class's scope.
- **Expansion.** Macros, preprocessors and source generators are not expanded. A name only an expansion declares is unresolved.
- **Dynamic scope.** Inside `with`, and for names reached through `eval`, `exec` or `globals()`, a name is unresolved, with the reason "dynamic".
- **Outside the project.** A name imported from a dependency resolves to its import, and the import, followed, is external. So is a name the language predeclares (`len`, `String`, `console`). A dependency's sources aren't read.
- **Across languages.** A TypeScript import of a `.js` file, or Rust's FFI, is not followed.
- **Updating after an edit.** A resolution answers for the tree it was made from. After an edit, the caller resolves again.

## Anti-goals

- **No guessing.** A reference the rules can't settle is unresolved, with its reason. It is never resolved by spelling alone.
- **No resolver code per language** outside the module adapters. A rule two languages state differently is two paths or a feature, never a test of the language.
- **No lookup by kind name when resolving.** A kind's role is stamped from its path when the grammar is generated, as kind ids are, and the resolver reads the stamp.
- **The oracle is never the resolver.** No resolution asks a language server. The servers only check the answers.

## The end state

### Scopes, declarations and references

- **Scope comes from the vocabulary itself.** Each declaration is a scope for the declarations inside it, and so is each block (`statement.block`), the one scope that isn't a declaration. A file holds its top-level declarations, and its parent is its package's or module's scope, in the project tier. The user, 2026-12-10: "We know scope from the vocabulary itself"; "Declarations inside declarations are scoped to the declaration containing it".
- **What else holds names is a declaration.** Lambdas, catch clauses, for-each loops, comprehensions, `if let` and match arms are declarations. Where one's path lives elsewhere, as `expression.lambda` does, the vocabulary aliases it into the declaration namespace, so it is still an expression where it's used. The user, the same day: "Arguably with the exception of block, the rest should be declarations…. (Or aliased to the declaration namespace)".
- **A declaration is a path under a `declaration` level:** the host's, or a sub-grammar's mirror of it (`pattern.declaration.variable`, `type.declaration`), or a host path aliased into the host's (`expression.lambda`). No alias crosses a sub-grammar's boundary (the bindings spec §3.5, rule 2), so a pattern's or a type's own declarations sit in its mirror, not in the host's.
- **A declaration's identity is its identifier-typed `name` slot**, in its parent (the user, 2026-12-10). A declaration whose names are a pattern (`let (a, b)`, a destructured parameter) declares the names its pattern binds. An import's declared name is its `name`, and the side it imports is a reference.
- **A slot's name says its role** (the user, 2026-12-10). A slot that holds a reference is named for the declaration it references (`parameter`, `method`, `module`), or for its role where that varies: a call's target is its `callee`. The vocabulary renames plan's § D (`docs/superpowers/plans/2026-12-03-vocabulary-compiler-names.md`) holds the census of reference slots and their names. A qualified identifier's own `qualifier` and `name` spell it, as `$value` spells a bare one: the slot holding it says its role, so `namespace A.B {}` declares and `A.B.f()` refers.
- A **reference** is any other name: an `identifier` in an expression, a type, or a pattern that reads. It resolves to the declarations of its name in the nearest scope that holds one visible at that point. Here a reference is a use of a name, not the vocabulary's `references` feature (`&x`).
- An `ERROR` is opaque: names inside it are neither declarations nor references.

### The facts

For each path, the vocabulary states:
- **Where a name lands**: in the nearest enclosing declaration or block. A `function_scoped` declaration's name skips both and lands in the nearest function: a function, a method or a lambda (the user, 2026-12-10, "Nearest function"), so `for (var i = 0; …)` declares `i` in its function, not its loop.
- **Namespace**, from the sub-grammars. A reference looks in the namespace of the level its identifier sits in: `type.identifier` among types, the host's `identifier` among values, a macro metavariable among metavariables, and a role-named slot in its role's (`label` among labels). A declaration's namespace is its path's: `declaration.type.*` and type parameters declare types, a TypeScript class or enum declares a type and a value, and Rust's lifetimes, labels and macros are namespaces of their own.
- **Visible from**: from the declaration on, so each Rust `let` or Go `:=` shadows the one before; or in the whole scope, as a function declaration, a JavaScript `let` named in an earlier closure, Python's locals and a class's members are.
- **Redirects**: `statement.global` binds its names in the file's scope, and `statement.nonlocal` in the nearest enclosing function's.
- **Hidden from nested functions**: a Python class body, whose names its methods don't see.
- **Opaque**: `statement.scope` (`with`). A name in its body is unresolved, with the reason "dynamic".
- **Imports and exports**, in the project tier: the names an import declares, its module, and whether it is a wildcard (the bindings spec §3.6); the names a file exports, from the `modules` and `visibility` features.

Where two languages give one path different rules, the vocabulary splits the path, a feature carries the difference, or a language's bindings alias its kind to the path whose rule it follows, as `javascript-bindings` carries `function_scoped`.
- **Python's locals** belong to their function: an assignment that binds, a loop variable, `with … as`, `except … as` and a `case` capture. Python's bindings alias them to `declaration.variable.reassignable.function_scoped` (the user, 2026-12-10, "The function_scoped path"; of `x = 1`, "really should be aliased to declaration.variable…. In Python"). Python's lambdas and comprehensions are still scopes.
- **A Rust pattern's bare name** binds unless it already names a constant or a unit variant.

The facts are written on the path's interface, beside its slots, and codegen's vocabulary reader reads them as it reads a member's flag. Their spelling comes from the census.

### Compiled into each grammar

The bindings compiler takes each fact from its path to the kinds the path binds, and codegen writes each kind's role into the grammar's crate, as it writes kind ids. A kind no path claims opens no scope and declares nothing, and a name under it takes its role from the nearest kind that has one. A name no role reaches is reported as unclassified, never guessed.

### Where it runs

There is one implementation, native, in `sittir-core`, over the tree's navigation. It answers in both storages, for built and parsed trees. JavaScript reaches it through the engine, and Rust tool authors through the published crates. The module adapters run beside it and read a project's files natively.

### What a caller asks

- **Of one tree:**
  - for a reference, its declarations, or why it has none (`external`, `dynamic`, `member`, `undeclared`, `unclassified`). A scope can declare one name more than once and still mean one name: Python's repeated assignments, a repeated `var`, and TypeScript's overloads with their implementation. Each Rust `let` is a new name that shadows the last;
  - for a declaration, its references, in tree order;
  - what a name would resolve to if written at a given point, so a transform can tell whether a new name is free or would be captured;
  - a subtree's free names: the references inside it that resolve outside it.
- **Of a project:** the same questions across its files, with imports joined to exports, and the reverse of a reference's: how a file would write a given declaration, by its own name, through an import the file has, or with one it needs. The project, how names get into it, and the order that question tries are the project design's (`2026-12-22-project-context-design.md`).

The calls' names follow the engine's and the Rust API's conventions. The plan lists them as API rows for the user.

### Module adapters

The project tier has one adapter per language, the only code written per language. Each turns an import's source into the files it names and the declarations those files export:
- TypeScript and JavaScript: relative paths, `package.json` exports, `tsconfig.json` paths;
- Python: package roots and relative imports;
- Rust: the crate root, `mod` files, and paths through `crate::`, `super::` and `self::`;
- Go: `go.mod`'s module path, with one scope per package across its files;
- Java: packages by directory, where a package's classes are seen without an import;
- C#: namespaces across the project's files, and `using` directives.

The adapter also answers the reverse: how one file of the project names another in an import (`types.ts` from `wrap.ts` is `./types.js`).

The adapter also supplies the outermost scope: the names the language predeclares, such as Go's universe block, Rust's prelude, Python's builtins, JavaScript's globals and `java.lang`. A reference to one is external.

In the file tier, a name another file of the same package declares (Go, Java, C#) is undeclared, and so is a predeclared name. The project tier resolves both.

## Verification

- **Fixtures.** Each fact has an annotated source in each language whose composition has its path. A comment line under a source line puts a caret under a name and says what it is: a declaration with a label, a reference to a label, or unresolved with its reason. regex and scm keep their expectations in a file beside the source, since a regex has no comments. Their names are a named group and its backreference, and a capture and the predicates that name it (not checked: how their paths spell these). The hard cases each have one:
  - hoisting, and a closure over a later `let`;
  - a `var` inside a loop, read after the loop, and a Python loop variable read after its loop;
  - shadowing by a later `let` or `:=`;
  - `global` and `nonlocal`, and a method that doesn't see its class body's names;
  - a Rust pattern's name that is a constant;
  - a type and a value of the same name;
  - a wildcard import.
- **The oracle.** Each grammar runs over its corpus project at the pinned commit, with pinned server versions: typescript-language-server, rust-analyzer, pyright, gopls, jdtls, and a C# server not yet chosen.
  - For every reference the resolver answers, the oracle asks `textDocument/definition` at the reference's position, driving the server as lsproxy does. It agrees when the server's location is one of the declarations' names.
  - An `external` answer agrees when the server's location is outside the project.
  - The report gives, per grammar: agreed; disagreed, with both answers; unresolved, by reason; no answer from the server; and out of scope (a member).
  - The file tier counts only references the server places in the same file. The project tier counts all of them.
- **Floors.** Each grammar's agreement is a floor in the corpus workflow's baseline, and it only rises. The oracle runs in the corpus workflow, as the corpus reference does, not on every push.
- **Not checked:** whether each server loads its corpus project within CI's time and memory. aspnetcore and guava are large, and next.js's types need its dependencies installed. The census measures each one. A grammar whose server can't load its project is reported as fixtures only, never as passing.
- **Cost.** A paired benchmark row times resolution per file against parse, on ARM64, the perf reference. The existing parse and render rows don't move.

## Phases

0. **Census.** For each grammar:
   - the paths that declare, redirect and hide, and the constructs that hold names but aren't declarations yet, to alias;
   - where one path's rules differ between languages;
   - names under kinds no path claims;
   - each server over its corpus project: load time, memory and answers.
1. **File tier.** The facts in the vocabulary, their stamps in each grammar, the native resolver, the fixtures, and the oracle on same-file references.
2. **Project tier.** The module adapters, and the oracle on every reference. The project itself comes before both tiers: the project design's first phase registers names by hand, in the tables the file tier then fills.

The transform specs follow: the foundation and codemods, then lowerings, then translation.

## Calls made here, for review

1. **Words.** "Declaration" is what a name resolves to, the vocabulary's word; the language servers call it a definition. A "reference" is a use of a name, distinct from the `references` feature.
2. **Rules differ by path, never by branch.** Where two languages give one path different rules, the vocabulary splits the path, adds a feature, or the language's bindings alias its kind to the path whose rule it follows, as the user ruled for Python's locals.
3. **Native, one implementation.** The resolver runs in `sittir-core`, in both storages, for JavaScript through the engine and for Rust through the published crates.
4. **Namespaces come from the sub-grammars.** A reference looks in its level's namespace, and a declaration's namespace is its path's.
5. **No incremental update.** A resolution answers for one tree. After an edit, the caller resolves again. In the project tier each file keeps its own resolution, so an edit re-resolves that file and its links, not the project.
6. **Unclassified is counted.** A name no role reaches is reported, never guessed.
7. **The oracle runs in the corpus workflow**, with a floor per grammar that only rises, not on every push. The file tier checks same-file references only.
8. **One name, several declarations.** A reference answers with every declaration of its name in the scope it finds, and the oracle agrees when the server names any of them.

## Left to the builder

- The spelling of the facts on a path's interface, from the census.
- The names of the public calls, offered to the user as API rows.
- The fixture annotation's exact syntax.
- The C# language server.
- How each adapter reads its project's configuration.
