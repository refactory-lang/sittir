# A portable resolver: scopes, declarations and references

**Status:** draft for the user's review, 2026-12-10. Written by sittir-brainstorm. It is the first spec of the shipped portable transforms. The user's picks the same day:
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
  - The `modules` feature and its sub-features hold imports (`statement.import`, with `names` and `source`), aliases, wildcards and exports. `package-clauses` holds Go's and Java's package clause, and `visibility` holds access levels.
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

- A **scope** is a region where names are declared: a file, a package, a function, a block, a class body, a comprehension, a catch clause, a loop's header. Each scope's parent is the scope around it. A file's parent is its package's or module's scope, in the project tier.
- A **declaration** is a name a declaring slot holds: a function's `name`, a parameter's `name`, the names a variable's pattern binds, the names an import binds.
- A **reference** is any other name: an `identifier` in an expression, a type, or a pattern that reads. It resolves to the declaration of the same name in the nearest scope that holds one visible at that point. Here a reference is a use of a name, not the vocabulary's `references` feature (`&x`).
- An `ERROR` is opaque: names inside it are neither declarations nor references.

### The facts

For each path, the vocabulary states:
- **Opens a scope**, over which slots: a function over its parameters and body, a block over its statements, a class over its body, a `for` loop over its header and body.
- **Declares**: which slots hold the names it declares, and the scope they land in, the nearest one, the nearest function's (`function_scoped`), the file's or the package's.
- **Namespace**: whether a declaration names a type, a value or both. A reference looks in the namespace of its position, so a name in a type is looked up among types. Rust's lifetimes, labels and macros are namespaces of their own.
- **Visible from**: from the declaration on, so each Rust `let` or Go `:=` shadows the one before; or in the whole scope, as a function declaration, a JavaScript `let` named in an earlier closure, Python's locals and a class's members are.
- **Redirects**: `statement.global` binds its names in the file's scope, and `statement.nonlocal` in the nearest enclosing function's.
- **Hidden from nested functions**: a Python class body, whose names its methods don't see.
- **Opaque**: `statement.scope` (`with`). A name in its body is unresolved, with the reason "dynamic".
- **Imports and exports**, in the project tier: the names an import binds, its source, and whether it is a wildcard; the names a file exports, from the `modules` and `visibility` features.

Where two languages give one path different rules, the vocabulary splits the path or a feature carries the difference, as `javascript-bindings` carries `function_scoped`. Python's binding assignment is one case. Another is a Rust pattern's bare name, which binds unless it already names a constant or a unit variant.

The facts are written on the path's interface, beside its slots, and codegen's vocabulary reader reads them as it reads a member's flag. Their spelling comes from the census.

### Compiled into each grammar

The bindings compiler takes each fact from its path to the kinds the path binds, and codegen writes each kind's role into the grammar's crate, as it writes kind ids. A kind no path claims opens no scope and declares nothing, and a name under it takes its role from the nearest kind that has one. A name no role reaches is reported as unclassified, never guessed.

### Where it runs

There is one implementation, native, in `sittir-core`, over the tree's navigation. It answers in both storages, for built and parsed trees. JavaScript reaches it through the engine, and Rust tool authors through the published crates. The module adapters run beside it and read a project's files natively.

### What a caller asks

- **Of one tree:**
  - for a reference, its declaration, or why it has none (`external`, `dynamic`, `member`, `undeclared`, `unclassified`);
  - for a declaration, its references, in tree order;
  - what a name would resolve to if written at a given point, so a transform can tell whether a new name is free or would be captured;
  - a subtree's free names: the references inside it that resolve outside it.
- **Of a project:** the same questions across its files, with imports joined to exports.

The calls' names follow the engine's and the Rust API's conventions. The plan lists them as API rows for the user.

### Module adapters

The project tier has one adapter per language, the only code written per language. Each turns an import's source into the files it names and the declarations those files export:
- TypeScript and JavaScript: relative paths, `package.json` exports, `tsconfig.json` paths;
- Python: package roots and relative imports;
- Rust: the crate root, `mod` files, and paths through `crate::`, `super::` and `self::`;
- Go: `go.mod`'s module path, with one scope per package across its files;
- Java: packages by directory, where a package's classes are seen without an import;
- C#: namespaces across the project's files, and `using` directives.

The adapter also supplies the outermost scope: the names the language predeclares, such as Go's universe block, Rust's prelude, Python's builtins, JavaScript's globals and `java.lang`. A reference to one is external.

In the file tier, a name another file of the same package declares (Go, Java, C#) is undeclared, and so is a predeclared name. The project tier resolves both.

## Verification

- **Fixtures.** Each fact has an annotated source in each language whose composition has its path. A comment line under a source line puts a caret under a name and says what it is: a declaration with a label, a reference to a label, or unresolved with its reason. regex and scm keep their expectations in a file beside the source, since a regex has no comments. Their names are a named group and its backreference, and a capture and the predicates that name it (not checked: how their paths spell these). The hard cases each have one:
  - hoisting, and a closure over a later `let`;
  - shadowing by a later `let` or `:=`;
  - `global` and `nonlocal`, and a method that doesn't see its class body's names;
  - a Rust pattern's name that is a constant;
  - a type and a value of the same name;
  - a wildcard import.
- **The oracle.** Each grammar runs over its corpus project at the pinned commit, with pinned server versions: typescript-language-server, rust-analyzer, pyright, gopls, jdtls, and a C# server not yet chosen.
  - For every reference the resolver answers, the oracle asks `textDocument/definition` at the reference's position, driving the server as lsproxy does, and compares the location with the declaration's name.
  - An `external` answer agrees when the server's location is outside the project.
  - The report gives, per grammar: agreed; disagreed, with both answers; unresolved, by reason; no answer from the server; and out of scope (a member).
  - The file tier counts only references the server places in the same file. The project tier counts all of them.
- **Floors.** Each grammar's agreement is a floor in the corpus workflow's baseline, and it only rises. The oracle runs in the corpus workflow, as the corpus reference does, not on every push.
- **Not checked:** whether each server loads its corpus project within CI's time and memory. aspnetcore and guava are large, and next.js's types need its dependencies installed. The census measures each one. A grammar whose server can't load its project is reported as fixtures only, never as passing.
- **Cost.** A paired benchmark row times resolution per file against parse, on ARM64, the perf reference. The existing parse and render rows don't move.

## Phases

0. **Census.** For each grammar:
   - the paths that open scopes, declare, redirect and hide;
   - where one path's rules differ between languages;
   - names under kinds no path claims;
   - each server over its corpus project: load time, memory and answers.
1. **File tier.** The facts in the vocabulary, their stamps in each grammar, the native resolver, the fixtures, and the oracle on same-file references.
2. **Project tier.** The module adapters, and the oracle on every reference.

The transform specs follow: the foundation and codemods, then lowerings, then translation.

## Calls made here, for review

1. **Words.** "Declaration" is what a name resolves to, the vocabulary's word; the language servers call it a definition. A "reference" is a use of a name, distinct from the `references` feature.
2. **Rules differ by path, never by branch.** Where two languages give one path different rules, the vocabulary splits the path or adds a feature.
3. **Native, one implementation.** The resolver runs in `sittir-core`, in both storages, for JavaScript through the engine and for Rust through the published crates.
4. **Namespaces are facts.** A declaration names a type, a value or both, and a reference looks in its position's namespace.
5. **No incremental update.** A resolution answers for one tree. After an edit, the caller resolves again.
6. **Unclassified is counted.** A name no role reaches is reported, never guessed.
7. **The oracle runs in the corpus workflow**, with a floor per grammar that only rises, not on every push. The file tier checks same-file references only.

## Left to the builder

- The spelling of the facts on a path's interface, from the census.
- The names of the public calls, offered to the user as API rows.
- The fixture annotation's exact syntax.
- The C# language server.
- How each adapter reads its project's configuration.
