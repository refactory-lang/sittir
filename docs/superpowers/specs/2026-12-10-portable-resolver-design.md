# The project's portable resolver

**Design revision, 2026-12-22.** Symbol resolution requires a [project](2026-12-22-project-context-design.md). A project can contain a single parsed root, an in-memory program with no output paths, or sources read from disk. The same resolver answers in each case. The [Phase 1 calls](2026-12-22-project-phase1-calls.md) expose the answer on the node. Resolution and hypothetical lookup stay inside the project.

This supersedes the 2026-12-10 “File, then project” split and the earlier proposal to finish a reference when building a file. Collecting facts from one tree remains useful. Only the project decides which binding a use denotes. For a symbolic reference, the project chooses a concrete spelling when printing. The decisions to take scope and slot roles from the vocabulary, keep one resolver across languages and check it against fixtures and language servers stand.

## Why

A [transform](2026-12-10-portable-transforms-design.md) needs to know whether a rename captures another use, whether a moved expression still reads the same names and which values an extracted function takes as parameters. A lowering needs a free temporary name. Translation needs to preserve the distinction between a JavaScript function-scoped variable and a Rust block binding.

A file boundary can't answer these questions. Two Go sources can declare names in one package while keeping their imported names separate. One Rust source can contain several modules. A generated program can already have a service that extends a model before either has an output destination. In all three examples the project knows the logical scopes in which the names occur.

## Today

Sittir parses, builds, queries, edits and renders trees. The grammar gives an identifier its spelling. The following vocabulary facts give the resolver a starting point.

- `declaration.variable.reassignable.function_scoped` describes JavaScript's `var`. The `javascript-bindings` feature adds it beside `let` and `const`.
- The `scope-declarations` feature describes Python's `statement.global` and `statement.nonlocal`. The `dynamic-scope` feature describes JavaScript's `with` as `statement.scope`.
- The `modules` features cover imports, bindings, wildcards and exports. The [bindings design](2026-09-13-bindings-and-vocabulary-design.md) defines the import forms. The `package-clauses` and `visibility` features give package declarations and access levels.
- An `identifier` carries `$value`. An `identifier.qualified` holds a `qualifier` and a `name`.

Some paths need further distinctions. Python's `x = 1` can establish a local binding. In Rust and TypeScript the same assignment path ordinarily writes an existing binding. The vocabulary census identifies those differences before the native tables are fixed.

The original survey found `locals.scm` in the installed JavaScript and TypeScript grammars and only `tags.scm` among the name queries of Go, Python and Rust. Java and C# were unchecked. The queries vary by grammar and give insufficient information for this contract. The underlying model of joining scopes comes from Néron, Tolmach, Visser and Wachsmuth, *A Theory of Name Resolution* (2015). GitHub's stack graphs apply a related approach to Tree-sitter. Here, the grammar's vocabulary supplies the rules.

## Goals

- An engine opens a project. Every semantic question goes to that project, including a question about only one root. There is no independent public resolution object or caller-supplied resolver environment.
- The native resolver's tables are the project's register. Parsed syntax, project constructions and explicit registrations contribute facts to the same tables.
- One grammar-independent implementation consumes generated roles. Each language's module adapter supplies its module relationships and predeclared names.
- Project work is opt-in. Ordinary engine parsing, building, querying and rendering acquire no project state or traversal.
- The project can resolve and check a program before printing. It can also verify that each printed occurrence still denotes its intended binding.

## Non-goals

- **Type inference and overload selection.** For `obj.method`, resolve `obj` and classify the property as a member. Unqualified names can resolve through a class scope where the language permits it. A set of declared overloads can share a binding without the resolver selecting a signature by argument types.
- **Expansion and dynamic evaluation.** Leave names available only through macro expansion, preprocessors or source generators unresolved. Report names affected by `with`, `eval`, `exec` or `globals()` as dynamic when static lookup cannot settle them.
- **Other languages and dependency sources.** Follow supported module relationships within one language. Dependency exports can be registered as external. Leave dependency implementations outside the project. A TypeScript import spelled `./types.js` can name the project's `types.ts` through its adapter. This does not require resolving JavaScript source as TypeScript.
- **Maintaining old answers through edits.** Recompute affected answers before use. An implementation can rebuild all semantic tables for correctness. Incremental maintenance is optional.

## Scopes, declarations and references

A **scope** holds bindings. Its parent and any permitted module relationships determine where lookup continues. The project starts with a logical root scope. Each tree contributes facts in a logical scope chosen by the project and the language rules. A source path can supply evidence for module membership. It never serves as the identity of a scope. Language rules determine import visibility. Splitting Python's `import math` and `result = math.pi` into two contributions in the same scope keeps the import visible. Go can give imports in one source narrower reach than its package declarations. A proposed output split never determines visibility.

A **declaration site** is the occurrence that introduces a name. A **binding** is what that name denotes. It belongs to a scope and can occupy one or more namespaces. Several declaration sites may contribute to one binding. The same spelling in the same scope can also introduce distinct bindings. Each has its own visibility rule.

The holding slot identifies a **use** even when its binding is unknown. A concrete use has a spelling to look up at that point. A symbolic use supplies the binding directly and may have no spelling yet. The read-only `$reference` field gives the project's answer at a declaration or use. Reading the field creates no occurrence. Only a placement can contribute to `project.references(binding)`. The vocabulary's `references` feature describes syntax such as `&x`.

A detached syntax node has no project meaning. The project identifies an occurrence by its registered tree and route to the site, including the slot and list position where needed. A copied subtree contributes a separate occurrence at each placement. Keep scalar slot routes internal. A public site identifies a node (`at: Node`). For Rust's `$x`, use the metavariable node even when its spelling comes from a scalar `name` slot. Do not manufacture an identifier for that text or recover identity from the text, an arena address, an output path or the JavaScript object a builder returned.

### Registration

In Phase 1, `project.parse(source, options?)` and `project.add(nodeOrNodes, { in? })` follow the [roots and scopes rules](2026-12-22-project-context-design.md#roots-and-scopes). Start at the outer scope by default. The project itself selects that scope explicitly. An admitted scope opener selects its scope. Preserve language boundaries and place the contents of transparent wrappers in the selected scope. Neither operation takes a path. Later, a source origin helps the adapter interpret the input.

In Phase 2, read `$reference` on a construction declaring one name to obtain its provisional binding. It has no sites and is invisible to search until admission. A builder accepts the binding itself as [`RefTo<Kind>`](2026-12-22-project-context-design.md#typed-references). Refuse to print a surviving use whose binding is still pending. Check the target, namespace and access at each placement. If one construction produces distinct bindings, require a particular declaration occurrence. Store the links outside concrete syntax and any callback's draft lifetime.

Admission populates the binding's `sites`. A fresh read sees the current sites while a previously returned list keeps its contents. An empty list alone cannot identify a provisional binding because predeclared names can lack sites too. Publish sites and any legal merges together. Failed admission leaves held bindings unchanged.

Compare live bindings with `a.$equals(b)` using the project's current binding identity. Two provisional TypeScript interfaces with the same name compare unequal. If admission legally merges them, the same two handles now compare equal and each reports both sites. Shadowed declarations and bindings in different projects compare unequal. Reject stale handles, including on comparison. JavaScript's `===`, `Set` and `Map` compare object identity and cannot establish binding equality.

### Example

```rust
let x = 1;
let x = x + 1;
consume(x);
```

| Occurrence | Binding |
| --- | --- |
| First declaration | A |
| Second declaration | B |
| Read in the second initializer | A |
| Read in the call | B |

Renaming B to `y` gives `let y = x + 1;` and `consume(y);`. A retains its original declaration and read. In a Python function, repeated ordinary assignments to `x` instead contribute to the same local binding. A repeated JavaScript `var` and TypeScript overload declarations can also share a binding where their rules permit it.

This replaces the earlier rule returning every declaration of the spelling in the nearest scope. First choose the binding visible at the use. Its declaration sites are then available together.

## The facts

The [vocabulary interfaces](2026-09-13-bindings-and-vocabulary-design.md#declarations-and-reference-bearing-slots) are the sole source of declaration and slot facts. An individual fact can be inherited by a refinement. Where two languages differ, split the path, supply a feature or alias a kind to the appropriate path in the language's bindings. The shared resolver never branches on a language name.

| Fact | Contract |
| --- | --- |
| Scope | Mark which declarations, blocks or module forms open scopes and where lookup may continue. A declaration ordinarily introduces its own name in the enclosing scope. A syntax root alone creates no boundary. |
| Declaration sites | Use the identifier-typed `name` in its holder. Follow declared routes through `names`, `declarators` and patterns. Enumerate all the sites in `const a = 1, b = 2` or `let (a, b)`. An identifier that is itself an item of a declaring slot is a site too: `a` in Python's `def f(a)`, `x` in TypeScript's `x => x`, `a` and `b` in Java's `(a, b) -> a`. The vocabulary [keeps it an `identifier`](2026-09-13-bindings-and-vocabulary-design.md#21-form), so its slot, not its path, says that it declares. |
| Reference sites | The holding slot gives the role, including `callee`, `parameter`, `method` or `module`. A qualified identifier's segments spell a declaration in `namespace A.B {}` and a use in `A.B.f()`. Distinguish a property key from a lexical read and record both roles when a shorthand combines them. |
| Destination | A function-scoped declaration skips intervening blocks and loops to reach the nearest applicable function, method or lambda. At top level use the language's enclosing scope. |
| Namespace | A type position looks among types and an expression among values, subject to its slot role. A TypeScript class or enum can contribute to both. Include role-specific namespaces such as labels and the distinct spaces for Rust lifetimes, macros and macro metavariables. |
| Visibility | Specify which regions can see the binding and when visibility starts. A Rust `let` starts after its initializer. A later JavaScript `let` can bind a name in an earlier closure. Resolving a name says nothing about whether its value has been initialized. |
| Repetition | State whether a site introduces a fresh binding, contributes to an existing one, reuses one or conflicts. Record reads and writes independently. In Python, successive assignments `x = 1` and `x = 2` contribute sites and write the same binding. A subsequent `x += 1` also reads it. For Go `x, y := …`, an existing same-block variable `x` can be reused while `y` is introduced. A declaration in an outer block can instead be shadowed. |
| Redirection and hiding | Python `global` redirects to the module scope. `nonlocal` searches outward for the nearest enclosing function scope **that binds the name**. Ordinary methods skip the Python class body's local names. |
| Imports, exports and access | Record the local binding, imported side, module, alias, wildcard, export name, namespace and visibility as applicable. Keep the local binding and the binding reached through the import distinguishable. |
| Opaque regions | Ignore names inside `ERROR`. Keep parse diagnostics. A dynamic scope that prevents a reliable answer yields the dynamic reason. |

Lambdas, catch clauses, for-each loops, comprehensions, `if let` and match arms can hold declarations. The vocabulary aliases such forms into the appropriate declaration namespace, preserving the expression role of `expression.lambda`. A sub-grammar keeps its own mirror, such as `pattern.declaration.variable` or `type.declaration`. No alias crosses a sub-grammar boundary. The [vocabulary census](../plans/2026-12-03-vocabulary-compiler-names.md) records slot names and roles.

The destination and visibility rules can differ even where the syntax has the same shape. In a Python function, binding assignments, loop variables, `with … as`, `except … as` and case captures use the function-scoped rule unless redirected. Lambdas and comprehensions still have scopes. In a Rust pattern, a bare name can refer to a visible constant or unit variant. Collect a candidate first. If the project lacks the context that would distinguish a reference from a new binding, report the uncertainty.

### Compiled into each grammar

The bindings compiler follows each path to the admitted kinds, forms and slots. Codegen emits the role and required slot routes for the grammar's crate. Read the composed slot’s target declaration kind-set separately from its syntax. The project projection uses `RefTo<Kind>`, a type alias for `Binding<Kind>`. Infer the permitted namespaces at each occurrence from its holding slot and active form. Check the binding and any alias restrictions in each applicable namespace. A single class target may have type and value uses. An import or export can carry multiple namespaces. A call through a parameter resolves to that parameter. Do not skip it in search of a function declaration. A kind ID alone may leave a choice between forms. Use the same generated discriminator and slot model as the portable reader. Report route gaps under the vocabulary's inventory rules. Reject malformed routes and contradictory stamps at generation. Use the role of the enclosing slot through transparent wrappers. Record a name for which no role applies as unclassified.

## Where it runs

The project owns one native implementation in `sittir-core`. JavaScript and the published Rust API reach it through their project surfaces. The native walk uses the same slot roles in object and arena storage. The [TextRef design](2026-12-16-textref-rendered-text-design.md) governs concrete ownership, routes and view expiry.

1. **Collect.** For each registered tree, collect scope boundaries, candidate sites, reads and writes, import and export facts and their routes in tree order. Use model slots and leaf text. A built tree needs no source buffer. This step can run independently for a tree.
2. **Bind.** Join the contributions in their logical scopes, including explicit registrations. Apply namespace, destination, merge, redirection and visibility rules. Establish scope-wide declarations before resolving earlier uses. Resolve context-dependent candidates against available module and lexical facts. Defer a decision that needs missing context.
3. **Resolve.** At a concrete use, consider visible candidates in each permitted namespace at that precise point. Follow the language's lexical and module lookup order. Keep edges per namespace, including alias and export edges. Record one inverse use per distinct binding at the occurrence, even when several namespaces lead to it.
4. **Recheck.** A change to one contribution can affect uses elsewhere, even through a wildcard import or a newly shadowing name. Refresh those answers before exposing them. Check that a held occurrence or target still identifies its original site. A newly visible Rust constant can turn a pattern binding into a use. Retire the original binding if its identity no longer holds. Refuse stale or foreign inputs to project operations. Reusing a spelling or a route after replacing a tree must never silently retarget a reference.

Store the facts and occurrence locations independently of borrowed handles. Keep no live read, syntax owner, parent link or project stamp in a name record. A failed change preserves the previous project state. A project may discard and recompute derived facts.

## What a caller asks

The [Phase 1 calls](2026-12-22-project-phase1-calls.md) define the public answers. The [project design](2026-12-22-project-context-design.md) governs their lifetime and use in constructions.

| Question | Answer |
| --- | --- |
| `project.find(name, { in: scope, namespace })` | An array of matching bindings. Both filters are optional. An empty result is valid. The search alone cannot decide which binding a use denotes. |
| `node.$reference` | The binding for this declaration, name site or use, all distinct bindings when several namespaces apply, or an unresolved reason. Select the name site for a declaration introducing multiple names. A local alias remains distinguishable from its ultimate target. |
| `project.references(binding)` | Uses of the selected binding in tree order within each contribution. Retain enough information to follow an import to its target separately for a project-wide rename. |
| `a.$equals(b)` | Whether the two live bindings denote the same binding now. |
| `project.freeNames(subtree)` | Uses in the selected syntax that depend on outside bindings. Include writes when the binding has sites both inside and outside. Surface unresolved uses separately so a transform cannot silently move them. |
| `project.unresolved(node?)` | Unsettled uses and their reasons in a subtree or across the project. Candidates can be incomplete. An empty candidate list cannot prove a rename safe. |

A TypeScript `export { Shape }` can expose both `const Shape = 1` and `type Shape = string`. Return both bindings. Select by `namespaces` only when exactly one answer matches the required namespace. `export type { Shape }` selects only the type. When a class supplies both namespaces, collapse equal answers with `$equals` and return one binding. A conflict within a namespace is `ambiguous`. If a conflict or missing evidence blocks one part of a combined answer, return `Unresolved` with the known candidates and retain the per-namespace facts internally.

The resolver also tests what a proposed name would mean at a particular point and in a particular namespace. Transforms use that internal operation for capture and reverse capture. Searching by spelling alone cannot answer it.

Distinguish external names, dynamic lookups, members requiring type information, undeclared names, unclassified roles, ambiguous candidates and missing project context. Keep occurrence information for diagnostics. A name reached through an external import has a local binding and an external target. Never guess the target from a spelling, select the first search result by default or ask a language server during resolution.

## Module adapters

The language adapter supplies the logical relationships that depend on the module system. With parsed input, use known source origins and configuration as evidence. Generated contributions can join logical scopes without any source origin. An adapter supplies known predeclared bindings such as Go's universe, Rust's prelude, Python's builtins or `java.lang`. Separate language-provided names from environment-dependent globals. TypeScript's `console` needs evidence of an environment that supplies it. Report missing context where that evidence is required and unavailable.

| Language | Module evidence and relationships |
| --- | --- |
| TypeScript and JavaScript | Script versus module scope, relative imports, package exports and configured path mappings |
| Python | Package roots and relative imports |
| Rust | Crate root, inline and external modules, `crate::`, `super::` and `self::` |
| Go | Module path and package scope shared by sources with distinct import visibility |
| Java | Package membership and package-visible types across compilation units |
| C# | Shared namespaces and `using` directives when bindings are available |

### When printing

A symbolic reference identifies its target before any output is chosen. Check each occurrence against logical scope, namespace and visibility as soon as the project has its context. An unplaced expression may still need the scope of its eventual use. A physical arrangement cannot grant access that the program forbids.

In `project.print(outputs)`, `outputs` maps destinations to registered top-level contributions. The adapter answers the reverse question of how a proposed destination can reach a target. The project materializes qualified names and any required imports and exports for surviving occurrences. It checks the whole proposed output together using the same resolver. Map each materialized use through any generated alias to its intended declaration. Check that existing uses keep their meaning. Refuse `outputs` that would introduce capture, lose visibility or require an unsupported module relationship. Printing leaves the logical program available for different `outputs`.

## Verification

- **Annotated fixtures.** Label each declaration site, its binding, each use and each expected refusal. Assert the exact declaration sites and inverse references for each binding. Include the Rust example, repeated Python assignments, TypeScript overloads, Go mixed redeclaration, hoisting, a closure over a later `let`, a loop-scoped shadow and a `var` or Python loop variable read after the loop. Include a three-function `nonlocal` search through an intermediate function that lacks the binding, `global`, a method skipping its class, a constant in a Rust pattern, a type/value pair, an alias and a wildcard. Check named groups and backreferences in regex and captures and predicates in scm with sidecar fixtures once the bindings exist.
- **Binding identity.** Hold both interface bindings through a failed batch and then a successful merge. Check equality, both site lists and the inverse references through each handle. Test a dual-namespace class, a split type/value export, a conflicting namespace, a foreign binding and a retired pattern binding.
- **Project boundaries.** Compare both storages and equivalent parsed and constructed programs. Resolve an in-memory program before assigning paths. Print it together once and split across destinations once. Verify the same targets in both, reject `outputs` that capture a use and confirm the prior project is unchanged. Test two placements of identical syntax under different scopes, two projects on one engine and invalidation after a change in another contribution.
- **Oracle.** In the corpus workflow pin the source revisions and language servers. Use typescript-language-server, rust-analyzer, pyright, gopls and jdtls, and select a C# server when supported. Ask `textDocument/definition` for each reference within the measured scope and normalize returned locations to declaration sites. Compare full sets where the server exposes them. Record a partial server answer separately when it exposes only a representative of a merged binding. A single matching location cannot establish that extra sites are correct. An external target agrees when the server places it outside the project. Keep exact fixture checks even when a server supplies no answer.
- **Reporting.** Per grammar, count agreements, disagreements with both answers, partial answers, unresolved by reason, no answer and out-of-scope members. Report the coverage denominator alongside the agreement floor. Preserve the existing corpus ratchets. Measure startup, memory and answer coverage for Next.js, Tokio, Django, Prometheus, Guava and ASP.NET Core. A server that cannot load its project is reported as fixtures only. Regex and scm use fixtures only.
- **Costs.** Measure collection and resolution separately against parsing on the ARM64 reference. Report costs per tree and per project. Ordinary parse and render rows must remain unchanged. Check queries locally on built packages as specified by the TextRef design.

## Phases

The [roadmap](../plans/2026-12-22-project-roadmap.md) connects the [first two milestones](../plans/2026-12-22-project-context.md), [source integration](../plans/2026-12-22-project-modules.md) and [transforms](../plans/2026-12-22-portable-transforms.md). The phases describe what the project can answer at each step. The resolver stays internal throughout.

1. **Vocabulary census and in-memory resolution.** Inventory declaration and reference routes, missing aliases, language differences, redirections, visibility, unclaimed names and oracle feasibility. Generate the facts. Open a project, accept parsed input and expose `$reference`, binding equality and inverse references. Exercise the oracle on supported lexical cases and count missing module context separately.
2. **Symbolic construction and printing.** Include project builders and explicit registrations. Check symbolic targets and verify concrete references in each supported form of `outputs`.
3. **Source integration.** Add disk inputs, editing, complete module adapters and configuration. Extend verification to references crossing source and module boundaries.
4. **Transforms.** Use the same project answers for rename, inline, extract and subsequent transformations.

The census determines how paths express their facts, how fixtures label occurrences and how each adapter reads configuration. The project plan offers any new public names for review.
