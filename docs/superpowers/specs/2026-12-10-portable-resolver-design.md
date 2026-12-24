# The project's portable resolver

**Design revision, 2026-12-23.** Symbol resolution requires a [project](2026-12-22-project-context-design.md). Bind new spellings when admitting a contribution. Protect established references when the project changes. A printer can choose a spelling for the same target. It cannot select a different target.

This supersedes the file-level resolver, repeated lookup on a field read and the proposal to return public binding records. The native register owns symbols, declaration sites and namespace-specific edges. [Project nodes](2026-12-22-project-phase1-calls.md) expose a plain address, and reference search starts from a node. Keep the vocabulary as the source of roles and use one resolver across languages.

## Why

A [transform](2026-12-10-portable-transforms-design.md) needs to know whether a rename captures another reference, whether a moved expression still reads the same names and which values an extracted function takes as parameters. A lowering needs a free temporary name. Translation needs to preserve the distinction between a JavaScript function-scoped variable and a Rust block binding.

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
- One grammar-independent implementation consumes generated roles and delegates optional feature tests to their registered providers. Each language's module adapter supplies its module relationships and predeclared names.
- Project work is opt-in. Ordinary engine parsing, building, querying and rendering acquire no project state or traversal.
- The project can resolve and check a program before printing. It can also verify that each printed occurrence still denotes its intended binding.

## Non-goals

- **Type inference and overload selection.** For `obj.method`, resolve `obj` and classify the property as a member. Unqualified names can resolve through a class scope where the language permits it. A set of declared overloads can share a binding without the resolver selecting a signature by argument types.
- **Expansion and dynamic evaluation.** Leave names available only through macro expansion, preprocessors or source generators unresolved. Report names affected by `with`, `eval`, `exec` or `globals()` as dynamic when static lookup cannot settle them.
- **Other languages and dependency sources.** Follow supported module relationships within one language. Dependency exports can be registered as external. Leave dependency implementations outside the project. A TypeScript import spelled `./types.js` can name the project's `types.ts` through its adapter. This does not require resolving JavaScript source as TypeScript.
- **Incremental maintenance.** Rebuilding derived indexes is permitted. Even a full rebuild must carry forward the original targets of retained usages by explicit correspondence.

## Scopes, declarations and references

A **scope** holds bindings. Its parent and any permitted module relationships determine where lookup continues. The project starts with a logical root scope. Each tree contributes facts in a logical scope chosen by the project and the language rules. A source path can supply evidence for module membership. It never serves as the identity of a scope. Language rules determine import visibility. Splitting Python's `import math` and `result = math.pi` into two contributions in the same scope keeps the import visible. Go can give imports in one source narrower reach than its package declarations. A proposed output split never determines visibility.

A **declaration site** introduces a name. The project gives the symbol an identity and records the declarations and visibility rules that support each namespace. Several declaration sites may introduce one symbol. Equally spelled declarations can introduce different symbols even in the same scope. The language's declaration and merge rules decide.

A **usage** is an occurrence referring to a symbol. A concrete name initially supplies a spelling in a lexical context. A symbolic occurrence can instead supply the exact address before any output spelling is chosen. The holding slot records the role even for an unsettled name. On a resolved name, `$reference` is an interned `RefTo<K>` shared with the declaration. A **reference search** returns the usages of that symbol in the selected roles. Reading an address has no effect on those indexes. The vocabulary's `references` feature describes syntax such as `&x`.

A detached syntax node has no project meaning. The project identifies an occurrence by its registered tree and route to the site, including the slot and list position where needed. A copied subtree contributes a separate occurrence at each placement. Keep scalar slot routes internal. Return the node at the site directly. For Rust's `$x`, use the metavariable node even when its spelling comes from a scalar `name` slot. Do not manufacture an identifier for that text or recover identity from the text, an arena address, an output path or the JavaScript object a builder returned.

### Registration

In Phase 1, `project.parse(sourceOrSources, options?)` and `project.add(nodeOrNodes, { in? })` follow the [roots and scopes rules](2026-12-22-project-context-design.md#roots-and-scopes). Start at the outer scope by default. The project itself selects that scope explicitly. An admitted scope opener selects its scope. Preserve language boundaries and place the contents of transparent wrappers in the selected scope. `parse([a, b])` collects both source strings before binding them and returns live roots in order. Only `parse` retains input reads. Neither operation takes a path. Later, a source origin helps the adapter interpret the input.

In Phase 2, a single-name declaration construction has a provisional address immediately. It has no admitted site and stays out of project query results until placed. In a project builder, admit fitting nodes as syntax with their [established references](2026-12-22-project-context-design.md#copying-project-syntax). If a node cannot fit but supplies a compatible target, insert a reference. An explicit [`RefTo<K>`](2026-12-22-project-context-design.md#typed-references) requests the reference even when a node could express a declaration inline. Record the target on each surviving placement. A pending construction may refer to a declaration still to come. It cannot be printed before the target is ready.

[Identity and placement](2026-12-22-project-context-design.md#identity-and-placement) govern address allocation. Preserve an existing admitted address on a legal merge. For a new symbol keep the first declaration's address in input and tree order. Redirect later provisional addresses for compatible builder inputs while the target stays live and unambiguous. Never resolve a split by choosing an arbitrary placement. Publish identities, redirects, declaration sites and reverse edges atomically.

Apply the language's symbol rules to registered exports. Both roles of the same TypeScript module export share one address. Preserve role restrictions independently. Equal names from different modules remain distinct.

Compare **defined** addresses on current views by `===`. This also supports `Map` and `Set`. Saved keys keep their original identity across a merge. Comparing keys does not check liveness. Validate project membership, the selected role, lifetime and current occurrence at every consuming operation. A project rejects a retired, forged, ambiguous or foreign address. A closed project accepts no operation.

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

Select the symbol visible at a new usage under the language's rules. A set of declarations returned by a spelling search cannot perform this selection.

## The facts

The [vocabulary interfaces](2026-09-13-bindings-and-vocabulary-design.md#declarations-and-reference-bearing-slots) are the sole source of declaration and slot facts. An individual fact can be inherited by a refinement. Where two languages differ, split the path, supply a feature or alias a kind to the appropriate path in the language's bindings. The shared resolver never branches on a language name.

| Fact | Contract |
| --- | --- |
| Scope | Mark which declarations, blocks or module forms open scopes and where lookup may continue. A declaration ordinarily introduces its own name in the enclosing scope. A syntax root alone creates no boundary. |
| Declaration sites | Use the identifier-typed `name` in its holder. Follow declared routes through `names`, `declarators` and patterns. Enumerate all the sites in `const a = 1, b = 2` or `let (a, b)`. An identifier that is itself an item of a declaring slot is a site too: `a` in Python's `def f(a)`, `x` in TypeScript's `x => x`, `a` and `b` in Java's `(a, b) -> a`. The vocabulary [keeps it an `identifier`](2026-09-13-bindings-and-vocabulary-design.md#21-form), so its slot, not its path, says that it declares. |
| Reference sites | The holding slot gives the role, including `callee`, `parameter`, `method` or `module`. A qualified identifier's segments spell a declaration in `namespace A.B {}` and a usage in `A.B.f()`. Distinguish a property key from a lexical read and record both roles when a shorthand combines them. |
| Destination | A function-scoped declaration skips intervening blocks and loops to reach the nearest applicable function, method or lambda. At top level use the language's enclosing scope. |
| Namespace | A type position looks among types and an expression among values, subject to its slot role. A TypeScript class or enum can contribute to both. Include role-specific namespaces such as labels and the distinct spaces for Rust lifetimes, macros and macro metavariables. |
| Visibility | Specify which regions can see the binding and when visibility starts. A Rust `let` starts after its initializer. A later JavaScript `let` can bind a name in an earlier closure. Resolving a name says nothing about whether its value has been initialized. |
| Repetition | State whether a site introduces a fresh binding, contributes to an existing one, reuses one or conflicts. Keep any feature-supplied access facts independent of declaration status. In Python, successive assignments `x = 1` and `x = 2` contribute sites and write the same binding. A subsequent `x += 1` also reads it. For Go `x, y := …`, an existing same-block variable `x` can be reused while `y` is introduced. A declaration in an outer block can instead be shadowed. |
| Redirection and hiding | Python `global` redirects to the module scope. `nonlocal` searches outward for the nearest enclosing function scope **that binds the name**. Ordinary methods skip the Python class body's local names. |
| Imports, exports and access | Record the local binding, imported side, module, alias, wildcard, export name, namespace and visibility as applicable. Keep the local binding and the binding reached through the import distinguishable. |
| Opaque regions | Ignore names inside `ERROR`. Keep parse diagnostics. A dynamic scope that prevents a reliable answer yields the dynamic reason. |

Lambdas, catch clauses, for-each loops, comprehensions, `if let` and match arms can hold declarations. Structural aliases preserve their roles, including `expression.lambda`. A potential binding becomes a declaration site only under the binding rules at that occurrence. A sub-grammar keeps its own mirror, such as `pattern.declaration.variable` or `type.declaration`. No alias crosses a sub-grammar boundary. The [vocabulary census](../plans/2026-12-03-vocabulary-compiler-names.md) records slot names and roles.

The destination and visibility rules can differ even where the syntax has the same shape. In a Python function, binding assignments, loop variables, `with … as`, `except … as` and case captures use the function-scoped rule unless redirected. Lambdas and comprehensions still have scopes. In a Rust pattern, a bare name can refer to a visible constant or unit variant. Collect a candidate first. If the project lacks the context that would distinguish a reference from a new binding, report the uncertainty.

### Compiled into each grammar

Generate slot ordinals, role, scope and namespace facts from the composed kind, form and slot. Keep the target kind-set distinct from concrete syntax. Propagate the enclosing role through transparent wrappers. The project projection supplies the address type `RefTo<Kind>`. Use the same discriminator as the portable reader when one kind admits several forms. Report route gaps under the inventory rules. Reject malformed routes and contradictory stamps. An uncovered name remains unclassified.

Check alias restrictions and the required namespace at each occurrence. A class can supply both a type and a value. A type-only import can supply only the former. A call through a parameter points to that parameter. Inferring the implementation of the call is outside the resolver's contract.

The [feature contract](2026-09-13-bindings-and-vocabulary-design.md#semantic-predicates) controls richer predicates. Generate the recorder types, supported operations and grammar-specific evaluation from each registered feature. Read/write classification needs evidence from the relevant language. Preserve available evidence privately for safety checks. A missing classification cannot certify a move, inlining or extraction.

## Where it runs

The project owns one native implementation in `sittir-core`. JavaScript and the published Rust API reach it through their project surfaces. The native walk uses the same slot roles in object and arena storage. The [TextRef design](2026-12-16-textref-rendered-text-design.md) governs concrete ownership, routes and view expiry.

1. **Collect the complete admission.** For each candidate root, walk its model slots in tree order. Collect scope boundaries, candidate declarations, references, available feature facts, module facts and physical routes. Preserve the association between a kept occurrence and its target across private edits. For syntax copied via `add`, a builder or an edit, record the source targets and a declaration correspondence per copy. A detached parse has no such history.
2. **Establish declarations.** Apply destination, redirection, visibility and merge rules to the whole batch. Allocate addresses for new symbols. Keep provisional and admitted addresses through placement where possible. Give each declaration its own role and site even when several share a symbol. Check registration promises by scope and namespace.
3. **Bind once.** Point internal usages at the copied declarations. Keep the targets of outside dependencies, even under shadowing. Reject contradictory requirements or a retired target. For each spelling with no established target, apply lexical and module lookup at the exact occurrence. Follow permitted edges independently per required namespace. Attach a supplied address directly after validation. Reconsider affected unresolved spellings, including forward references. Successful resolution fixes the target. Store only role facts, the target key and occurrence locations in the register. No record owns a syntax view, parent link or live read.
4. **Protect retained edges.** When a new declaration could hide a target, retain the established edge. Checking whether the old spelling still works is a capture test. A rename preserves identity. A replacement starts a new occurrence and preserves any target it supplies. If a previously declaring Rust pattern now denotes a constant, retire the lost declaration identity and treat the changed role as a new occurrence. Never transfer the previous declaration's references to that constant.
5. **Publish together.** For each current occurrence and symbol, retain the applicable namespace set, available feature facts and one reverse entry. Refresh affected materialized views on reacquisition, including query hits. Discard failed candidates without changing any live address, edge, cache or diagnostic.

For `f()` followed by `function f() {}` in TypeScript scripts, the first view holds `undefined` and an initial diagnostic is available on its `$unresolved` field. Once the declaration arrives, fresh navigation yields its address. The views satisfy `before.$equals(current)` because the syntax occurrence is unchanged. The earlier field stays `undefined`. A supplied symbolic address awaiting admission already has a target and never enters spelling lookup.

Losing the last declaration for a required role retires that association. A remaining role on the same symbol can still be valid. An affected surviving usage reports `retired-target`, is absent from the reverse index of any replacement and prevents printing that usage. Track which introduction of a role each edge depends on. If `type Shape` disappears while `const Shape` survives, a later compatible type can share the surviving address. Only fresh type usages can bind to that new declaration. A bare address identifies the surviving symbol and is checked against its current roles. It cannot identify a past role. Do not retry retired references by name. A failed edit cannot retire anything.

## What a caller asks

The [Phase 1 calls](2026-12-22-project-phase1-calls.md) define the public answers. The [project design](2026-12-22-project-context-design.md) governs their lifetime and use in constructions.

Use [project queries](2026-12-22-project-context-design.md#questions-a-caller-can-ask) for these questions. Resolver predicates are conditions in `where`. Results are occurrences. For each binding site the generated role selects one representative node, e.g. a single-name class declaration or the specific name in a destructuring pattern. A declaration's name can supply the same target to a predicate without emitting an extra declaration. Normalize name and holder edits to their actual physical write sites.

| Predicate | Native test |
| --- | --- |
| `isDeclaration()`, `isDeclaration(name, { in?, namespace? })` | A contributing site, optionally restricted by language-normalized spelling, direct destination scope and namespace. The options can be omitted. Include separate overloads and merges. |
| `isDeclarationFor(node)` | A declaring site for the current symbol in an intersecting role, including the starting declaration. |
| `isReference()` | An occurrence in a referring role, even if the name cannot be resolved. Pure declarations fail this test. |
| `isResolved()`, `isUnresolved()` | Partition reference occurrences by established identity. Keep a pending explicit symbolic target distinct from an unresolved spelling. |
| `isReferenceTo(node)` | A resolved reference to that symbol in an intersecting role. Include the starting reference itself. |
| `inSubtree(root)` | The same contribution and a route equal to or extending the operand's route. No scope edges. |
| `isFreeIn(root)` | A resolved reference inside that inclusive subtree whose applicable binding depends on an outside declaration. Include a binding with sites both inside and outside, and a supplied target with no local site. Query unsettled references separately. |

**Selection.** A node operand for either identity test supplies an address and namespace roles. Accept a declaration, its name or a resolved reference. Validate before execution, including an empty result. Reject a bare address, spelling, unresolved, retired, foreign, stale or multi-name target. Scope and subtree operands instead require a current opener (or the project for its outer scope) and a current occurrence respectively. Validate a namespace against the grammar. Use the reverse index when equivalent to the ordered query. Deduplicate by occurrence, then deliver in contribution and traversal order. Zero sites is a valid answer.

A local import reference resolves to its alias, even before its provider is known. A built-in can have references without a declaration. In Phase 3 the module adapter can follow links separately for analysis. Never silently widen a direct identity test to every alias. A declaration and reference can overlap. Emit the occurrence once for their union, regardless of how many roles match.

**Namespaces.** For TypeScript `const Shape = 1; type Shape = string; export { Shape };` the constant and type alias share a symbol. Searching from either declaration includes the export and the respective value or type usages. Starting from the export includes both sides and counts a shared occurrence once. A class also covers both namespaces. `export type` selects only the type role. Never merge unrelated names merely to manufacture one address. An unresolved required side, incompatible targets with no shared identity or a conflict within a namespace prevents successful resolution. Return the appropriate diagnostic with available declaration candidates. Keep partial evidence private. No name node returns an array of addresses.

The resolver also tests what a proposed name would mean at a particular point and in a particular namespace. Transforms use that internal operation for capture and reverse capture. Searching by spelling alone cannot answer it.

Distinguish missing context, inaccessible names, dynamic lookup, unsupported member resolution, undeclared spellings, unclassified roles, retired targets and ambiguity. Keep local import aliases separate. A search from the alias follows its local identity. Module integration can follow its remote target separately. Never ask a language server to choose an answer.

## Module adapters

The adapter supplies the relationships that depend on the module system, using known origins and configuration as evidence. Generated contributions can join logical scopes without an origin. Language-provided names such as Python's `print` or Go's universe can resolve without project declarations. Such names supply no synthetic declaration hits. Host symbols such as TypeScript's `console` require environment evidence. Phase 1 has no host configuration input. Report `missing-context` in its absence and cover configured environments in the module phase.

| Language | Module evidence and relationships |
| --- | --- |
| TypeScript and JavaScript | Script versus module scope, relative imports, package exports and configured path mappings |
| Python | Package roots and relative imports |
| Rust | Crate root, inline and external modules, `crate::`, `super::` and `self::` |
| Go | Module path and package scope shared by sources with distinct import visibility |
| Java | Package membership and package-visible types across compilation units |
| C# | Shared namespaces and `using` directives when bindings are available |

### When printing

A symbolic reference identifies its target before any output is chosen. Check each occurrence against logical scope, namespace and visibility as soon as the project has its context. An unplaced expression may still need the scope of its eventual usage. A physical arrangement cannot grant access that the program forbids.

In `project.print(outputs)`, `outputs` maps destinations to registered top-level contributions. The adapter answers the reverse question of how a proposed destination can reach a target. The project materializes qualified names and any required imports and exports for surviving occurrences. It checks the whole proposed output together using the same resolver. Map each materialized reference through any generated alias to its intended declaration. Check that existing references keep their meaning. Refuse `outputs` that would introduce capture, lose visibility or require an unsupported module relationship. Printing leaves the logical program available for different `outputs`.

## Verification

- **Annotated fixtures.** Label each declaration site, its binding, each usage and each expected refusal. Assert the exact declaration sites and inverse references for each binding. Include the Rust example, repeated Python assignments, TypeScript overloads, Go mixed redeclaration, hoisting, a closure over a later `let`, a loop-scoped shadow and a `var` or Python loop variable read after the loop. Include a three-function `nonlocal` search through an intermediate function that lacks the binding, `global`, a method skipping its class, a constant in a Rust pattern, a type/value pair, an alias and a wildcard. Check named groups and backreferences in regex and captures and predicates in scm with sidecar fixtures once the bindings exist.
- **Reference identity.** Hold two independent provisional addresses through a failed batch and a legal merge. Require the first address on both admitted nodes, unchanged saved keys and valid earlier inputs. Compare a shared class, a coalesced constant and type, an export spanning both, a conflicting namespace, a foreign address and a retired pattern declaration. Check that a missing name can settle and a shadow or same-spelled replacement never steals an established reference.
- **Project boundaries.** Compare both storages and equivalent parsed and constructed programs. Resolve an in-memory program before assigning paths. Print it together once and split across destinations once. Verify the same targets in both, reject `outputs` that capture a usage and confirm the prior project is unchanged. Test two placements of identical syntax under different scopes, two projects on one engine and invalidation after a change in another contribution.
- **Oracle.** In the corpus workflow pin the source revisions and language servers. Use typescript-language-server, rust-analyzer, pyright, gopls and jdtls, and select a C# server when supported. Ask `textDocument/definition` for each reference within the measured scope and normalize returned locations to declaration sites. Compare full sets where the server exposes them. Record a partial server answer separately when it exposes only a representative of a merged binding. A single matching location cannot establish that extra sites are correct. An external target agrees when the server places it outside the project. Keep exact fixture checks even when a server supplies no answer.
- **Reporting.** Per grammar, count agreements, disagreements with both answers, partial answers, unresolved by reason, no answer and out-of-scope members. Report the coverage denominator alongside the agreement floor. Preserve the existing corpus ratchets. Measure startup, memory and answer coverage for Next.js, Tokio, Django, Prometheus, Guava and ASP.NET Core. A server that cannot load its project is reported as fixtures only. Regex and scm use fixtures only.
- **Costs.** Measure collection and resolution separately against parsing on the ARM64 reference. Report costs per tree and per project. Ordinary parse and render rows must remain unchanged. Check queries locally on built packages as specified by the TextRef design.

## Phases

The [roadmap](../plans/2026-12-22-project-roadmap.md) connects the [first two milestones](../plans/2026-12-22-project-context.md), [source integration](../plans/2026-12-22-project-modules.md) and [transforms](../plans/2026-12-22-portable-transforms.md). The phases describe what the project can answer at each step. The resolver stays internal throughout.

1. **Vocabulary census and in-memory resolution.** Inventory declarations, roles, visibility, aliases and missing evidence. Generate the facts. Admit parsed input, expose plain addresses and query usages from nodes. Check supported lexical cases against the oracle. Record missing module and host context separately.
2. **Symbolic construction and printing.** Include project builders and explicit registrations. Check symbolic targets and verify concrete references in each supported form of `outputs`.
3. **Source integration.** Add disk inputs, editing, complete module adapters and configuration. Extend verification to references crossing source and module boundaries.
4. **Transforms.** Use the same project answers for rename, inline, extract and subsequent transformations.

The census determines how paths express their facts, how fixtures label occurrences and how each adapter reads configuration. The project plan offers any new public names for review.
