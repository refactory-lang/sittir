# A project owns the program before it has files

**Status · Approved by the user, 2026-12-22.** The user’s follow-up replaces the earlier decision to choose a name for a file when a reference is requested. Symbol resolution requires a project. A program can be built and resolved before the caller decides how to distribute it across files. Printing chooses the spelling of each symbolic use, including any qualification, import or export. The public names and signatures below are proposals for API review.

The [resolver](2026-12-10-portable-resolver-design.md) specifies how the project answers questions about names. The [transforms](2026-12-10-portable-transforms-design.md) use those answers and stage changes in the project. The [implementation roadmap](../plans/2026-12-22-project-roadmap.md) maps the four phases and the prerequisites from vocabulary and TextRef.

## One program, two outputs

A caller wants `Service` to extend the particular class it built as `Model`. It knows that fact before it knows an import path.

```ts
using project = engine.openProject()

const model = project.build.classDeclaration({ name: 'Model' })
const service = project.build.classDeclaration({
  name: 'Service',
  extends: model.$reference
})

const [modelSite, serviceSite] = project.add([model, service])

const together = { 'all.ts': [modelSite, serviceSite] }
const apart = { 'model.ts': [modelSite], 'service.ts': [serviceSite] }

const one = project.print(together)
const two = project.print(apart)
const again = project.print(together)
```

Reading `model.$reference` identifies the target before either class has been admitted. `extends` supplies the value use. The same field can supply a type annotation elsewhere.

These are proposed builder calls. The grammar supplies the actual class and heritage slots. The two classes enter the same logical scope in declaration order. `add` selects the program’s roots. No caller lists the names those roots declare. Between `add` and the first print the project can already answer which declaration the base class use denotes.

**Together**, the output for `all.ts` is

```ts
class Model {}
class Service extends Model {}
```

**Apart**, the output for `model.ts` is

```ts
export class Model {}
```

The output for `service.ts` is

```ts
import { Model } from './model.js'
class Service extends Model {}
```

The base of `extends` needs the value. A type-only import would be wrong. The example assumes generated declarations with no fixed export policy, a TypeScript configuration permitting both arrangements, and a relative `.js` import convention. `outputs` that cannot preserve the intended bindings are refused. The last result must equal the first byte for byte. None of these calls writes to disk or changes the program’s logical scopes.

## Responsibilities

| Owner | Facts it owns | Lifetime |
| --- | --- | --- |
| [Vocabulary](2026-09-13-bindings-and-vocabulary-design.md#declarations-and-reference-bearing-slots) | Declaration facts and slot types, including reference targets, namespaces, scope rules, visibility and call forms | Authored on vocabulary interfaces and composed by features |
| Bindings compiler | Projections of those facts onto the grammar’s kinds, forms and slot routes for builders and resolution | Generated with the grammar |
| Project | Admitted source and construction values, scopes, bindings, declaration sites, reference occurrences, external names and staged changes | Until removed, discarded or disposed |
| Resolver inside the project | The indexes and rules by which a use reaches its binding, including imports and enclosing scopes | Current project analysis |
| One print | Ordered destinations, chosen names, generated imports and exports, temporary concrete roots, checked output | One output request |
| Engine and [TextRef](2026-12-16-textref-rendered-text-design.md) | Ordinary syntax, storage, rendering and release | Normal engine ownership rules |

There is one native resolver in `sittir-core`. Its tables are the project’s register. JavaScript and Rust clients ask through a project. There is no public `engine.resolve`, freestanding `Resolution` or environment parameter. Project-free parse, build, projection, query and render keep their existing contracts and pay no project cost.

A file supplies bytes, an origin or a destination. It has no independent semantic API. In Go, declarations in several inputs can share a package scope while an import has narrower reach. A Rust module can be inline or have source of its own. A TypeScript source can contribute to a shared script scope or declare a module. Vocabulary facts and module adapters decide which scopes exist. Creating one scope per pathname would lose these distinctions.

Parsed inputs retain origin, module context, authored visibility and imports. Those facts can affect meaning immediately. A generated program needs no synthetic path to obtain a scope. A logical module or package that affects name lookup must be known before lookup can succeed. When context is missing, report what is missing. Printing cannot silently select a different target to fill the gap.

## Project lifecycle

`engine.openProject({ directory? })` takes its language, storage, builder mode and render options from the engine. The directory is a base for I/O. It can be absent. The name `engine.project(node)` is reserved for portable projection. One engine can host several isolated projects. Disposing a project releases its values, analyses and staged changes. Disposing the engine disposes its projects. An unsupported language is refused with a diagnostic naming the missing bindings.

The pinned emitters currently track generated names and assemble per-output imports by hand. They are the first test of whether the project can replace that work without changing generated bytes.

The current engine has a declared `Project` type with no implementation, a pending-write API and ordinary builder wrappers. The type’s `engine()` is replaced by the engine opening the project. The engine’s `create` and `write` keep their behavior. Project printing is separate from a pending engine write.

### How a program enters the project

| Operation | Effect |
| --- | --- |
| `project.parse(source, origin?)` | Parse an in-memory source and admit the result. Record diagnostics. An optional origin helps relative lookup and default output placement. It does not assert that a disk file was read. |
| `project.add(rootOrRoots, { in: scope })` | Admit one or more ordered contributions to an existing logical scope. Omit the options to use the project’s outer scope. A contribution can be a concrete tree or a project construction. |
| `project.build.*` | Prepare a construction using the grammar’s builders. Nested or abandoned constructions do not leak names into the outer scope. |
| `project.register(module, names)` | Declare trusted exports of an external module, including their namespaces. |
| `project.register(scope, names)` | Promise declarations in a logical project scope for forward or cyclic uses. Confirm them against real declarations. |
| `await project.add(path)` | Read a file or directory, retain its disk baseline, parse and admit the contributions. Directory traversal takes the language’s extensions and omits git-ignored paths. |
| `project.update(root, fn)` | Stage a replacement for an admitted root through a private edit. Recheck affected scopes and uses. |

For in-memory input, a successful `parse` or single-root `add` returns the admitted root occurrence. A batch returns the occurrences in input order. A caller can navigate an occurrence by a model slot and, for a list, its index. It can obtain the scope enclosing that occurrence and the scope opened by a declaration or block. The project exposes its outer scope for registrations. Diagnostics belong to the corresponding input. `outputs` uses the returned top-level occurrences, so even two placements built from one value remain distinguishable.

The first two operations give the project an in-memory program without disk access. When a module is represented by syntax, admitting that syntax introduces its scope. A caller can also choose an existing logical module or package scope when contributing another root. A detached subtree has syntax. Semantic questions require a particular admitted occurrence.

Admit a batch in two steps. First collect the candidate declarations, scopes and occurrences of the whole batch. Then bind them using the surrounding project. The same rule handles forward uses, subject to the language’s visibility boundaries. A failed admission publishes none of the batch. A parse with diagnostics can contribute analyzable regions. Opaque error regions contribute no fabricated names. An unresolved source reference remains queryable with its reason.

### Identity and placement

- A **binding** is the name a use denotes. It can have several declaration sites and be visible in several namespaces. A class may denote one binding in both the type and value namespaces. Two successive Rust `let` bindings can have the same spelling and scope.
- An **occurrence** is a particular placement within an admitted root. Placement decides its enclosing scopes. An unqualified identifier used in two subtrees can resolve differently in each. A symbolic reference to a particular binding keeps that target at both sites. Each site must be expressible there.
- A **destination** is an output path with an ordered list of contributions. Changing a destination does not create a second logical declaration. Printing cannot make an otherwise inaccessible local visible by moving its use.

A reference to an unplaced declaration construction names that construction provisionally. On admission, match it to its declaration site. A surviving use with no target stays pending until the target arrives. If one construction gives rise to multiple distinct bindings, require the caller to select a binding or a particular declaration occurrence. Never pick the first one. A reference that never enters the program imposes no obligation. A live pending, stale, ambiguous or foreign target blocks the affected output.

For `register`, a string denotes an external module and a scope handle denotes a project promise. The short list form declares values. `{ types: ['Stats'], values: ['readFileSync'] }` names both namespaces. A promised binding must be supplied in its declared scope and namespace. Cross-module use must also match the actual exported name and visibility, including any alias. A nested homonym cannot satisfy the promise. Trust an external registration only for the facts given. Disk existence never decides which rule applies.

**Proposed registration result.** Return read-only `types` and `values` lists of binding handles, in input order within each namespace. The short form populates `values`. This selects an external name without searching the entire project for its spelling.

```ts
const { values: [read], types: [stats] } = project.register('node:fs', {
  values: ['readFileSync'],
  types: ['Stats']
})
```

Here `read.$reference` and `stats.$reference` retain their module and declared namespace restrictions. A name in both lists does not by itself prove a shared declaration. Preserve each selection and unite sites only when the language and the actual declarations license it.

### Questions a caller can ask

[Phase 1's calls](2026-12-22-project-phase1-calls.md) are worked out by example, with their reasons and refusals, and wait for the user's review.

| Proposed call | Answer |
| --- | --- |
| `project.find(name, { in?, namespace? })` | All matching bindings, possibly none. An overload group can be one binding. |
| `project.lookup(name, { at, namespace })` | What the name would mean at a particular occurrence. |
| `project.resolve(occurrence)` | The binding introduced at a declaration site or denoted by a use, with all contributing sites or the reason it cannot be settled. |
| `project.references(binding)` | Its uses in project contribution order and then tree order. |
| `project.freeNames(subtree)` | Uses within this occurrence whose bindings lie outside it. |

For example, in the two-class program, `project.resolve(modelSite)` identifies the class binding. When a declaration introduces several names, select a particular name site first. `project.references` returns the base class occurrence under `serviceSite`. Asking `project.resolve` there gives the original binding. Both answers are available before `project.print`.

A lookup result is specific to its project and the inputs to that answer. On changes, invalidate affected analyses and dependent links before answering again. Reacquire a handle whose identity can no longer be established. Removing a binding and adding another with the same spelling must never retarget an outstanding reference. Implementations may recompute the whole affected analysis. No version or semantic mark is added to an engine node.

## Constructing a symbolic use

`project.build` follows the selected builder namespace, with the same slots, coercions, options and validation where the required facts are available. It also accepts compatible project values at those slots. `engine.build` continues to produce concrete syntax. An engine builder, renderer or ordinary editor rejects an unmaterialized project value. No normal engine call silently prints a project.

A project-bound node that identifies a single declaration binding exposes a read-only `$reference` field. Its value is a reusable [`RefTo<Kind>`](#typed-references). Reading it alone creates no use, registration, import or obligation to print. Placing it in a construction supplies the context for a use. Admitting the construction gives that use an occurrence.

| Where the caller gets the field | What it identifies |
| --- | --- |
| `model.$reference` on a declaration construction | The provisional declaration, including before `add` |
| `modelSite.$reference` on a project-bound declaration occurrence | The binding at that particular placement, whether parsed or built |
| `binding.$reference` on a selected project binding | The selected binding, including a registered external name, promise or overload group |

A declaration of several names, such as `const a = 1, b = 2`, requires selecting the declarator or name site first. For a scalar site use the binding returned by successful resolution. A declaration placed twice can yield distinct bindings. In that case use the particular occurrence. Refuse an ambiguous provisional target, including a reference obtained before the second placement. Neither an array of search results nor a node with no binding supplies a target.

Expose the field directly where the vocabulary guarantees a single target. Otherwise require narrowing or binding selection first. For an existing use, `project.resolve(occurrence)` gives the binding or a reason resolution failed. An unresolved spelling supplies no reference. Plain engine nodes and callback drafts have no `$reference` field.

| Construction | Meaning | Examples after materialization |
| --- | --- | --- |
| `model.$reference` in a type annotation | Type use | `Model`, `types.Model` |
| `model.$reference` in a class base | Value use in TypeScript | `Model`, `T.Model` |
| `field.$reference` in the member slot of an access with a receiver | Member of that object | `object.a` |
| `project.call(fn, args)` | Call using `fn.$reference` | `bar(1)` |
| `project.construct(cls, args)` | Instance form using `cls.$reference` | TypeScript `new Foo(1)`, Python `Foo(1)`, Rust `Foo { a: 1 }` |

The call and construction helpers take a single binding or a project declaration identifying one. They use the same slot admission as a direct builder. An instance member needs a receiver in the enclosing construction. Check the receiver’s own references. The project cannot infer its type or prove which implementation runs. Report that limitation when a guarantee depends on it.

Read the instance form from the declaration path. Examples are `expression.call.construct`, `expression.call` and `expression.collection.struct`. Refuse an unsupported form. Check known positional counts with defaults, variadics and overloads. Accept a count admitted by any signature. Check required and unknown named fields for struct forms. A registration without signatures gives no arity guarantee. Check what is known at construction, what depends on placement at admission, and what depends on output only at printing.

### Typed references

The symbolic identifier exposed by `$reference` has type `RefTo<Kind>`. The type argument describes its target declaration. A reference to the same function keeps that type whether printing eventually produces `load`, `read` or `io.load`. Its binding distinguishes two different functions of the same kind and spelling.

Given a function declaration construction `load`, a portable project can use the reference in an ordinary call slot.

```ts
const direct = project.build.expression.call({ callee: load.$reference, arguments: [] })
const shorthand = project.call(load, [])
```

Infer the specific target from `load`. In a generic grammar `G`, `load.$reference` can be passed wherever `RefTo<V.Declaration.Function.Any<G>>` is accepted. Reading back the callee of that construction should preserve the supplied reference type. Both calls use the same slot checks and report the same count diagnostic if the function requires an argument.

**The [vocabulary slot type](2026-09-13-bindings-and-vocabulary-design.md#declarations-and-reference-bearing-slots) owns the alternatives.** A general call can have a function reference, a reference to a variable or parameter holding a value, or an expression such as the inner call in `getHandler()()`. A call through a parameter targets the parameter binding. It gives no proof about which function will run. Narrow on the actual form and target evidence. A macro call, for example, accepts a macro reference in its `callee` slot. It cannot take the value reference above.

The vocabulary declares `Slot<G, P, M, Syntax, Target>` with a bare declaration kind-set as `Target`. Only the project projection adds `RefTo<Target>` to the eligible syntax inputs and construction reads. Omit the arm for `never`. Apply this to each eligible element before optionality and list wrapping. Keep existing syntax inputs. Parsed reads still expose syntax.

**Namespace belongs to the occurrence.** Infer it from the holding slot and active form, following transparent wrappers. Validate it against the selected binding. The same `model.$reference` can supply both occurrences of `Model` in `const item: Model = new Model()`. An operand of TypeScript’s `typeof` type query also looks up a value, even though the query itself is erased. Import and export forms can restrict or carry several namespaces. Preserve the local alias’s restrictions when following it to its target. A type-only import cannot supply a runtime constructor. Report missing context if the use cannot be classified.

**Passing and storage.** Declare the opaque `RefTo<Kind>` type in `@sittir/types`. Only the project supplies values of that type. Preserve the kind parameter in the type so unrelated targets cannot be interchanged. Registering a value by name alone establishes neither a specific declaration kind nor a signature. Require narrowing before admitting it to a more specific position.

Implement the read-only field on the project view. It can be lazy. Reading it repeatedly identifies the same target while it is valid. Compare project-local target keys, independent of JavaScript object identity. A construction stores the reference directly in its slot, including inside a list. Its key identifies the selected binding or provisional declaration. Each admitted placement gets its own use record. Receivers and arguments remain in the surrounding construction. Import alias preferences belong to the output. A reference contains no spelling, namespace choice, receiver, path, borrowed view or copy of its declaration.

At admission check the project owner, lifetime, applicable target kind, slot role and permitted namespaces, including for untyped callers. Recheck the binding and each placement before printing. Materialize into an allowed concrete form through ordinary slot admission. No symbolic value reaches the concrete renderer or release walk.

### Ownership

Reuse the generated data constructors, admission rules and normalization that serve [scoped builders](2026-12-16-textref-rendered-text-design.md#generated-builders-and-internal-binding). The project has its own lifetime. A callback’s `DraftSession` still ends on every exit. Never store a draft token, extracted callback builder, lazy read or arena address as a project construction.

Capture input lists and configuration by value. Import concrete inputs into project-owned values while they are live, preserving syntax, comments and reusable bytes under normal copy rules. A donor’s later edit or release must leave the project unchanged. Reject expired inputs and values from another project. The resolver holds occurrence facts only. Registering a name never keeps a caller’s tree alive.

Keep an abandoned construction collectible. Retain what an admitted root needs. At materialization each concrete placement owns its structure and TextRef descriptors. Only immutable backing bytes may be shared. A short-lived disposal scope owns all temporary builds, edits, renders and verification parses for an output attempt. Close it on success and on every failure. Preserve the user’s outer scope.

## Printing

`project.print(outputs)` returns an ordered, read-only map from output path to text. `outputs` maps paths to ordered lists of admitted top-level contributions. It has nothing to do with the `layout` option group, which sets indent, newline and line width. For an explicit import alias, a destination may instead supply `{ roots, aliases }`, with the same ordered roots and a list of `{ target: model.$reference, local: 'Base' }` entries. Output paths refer to the project directory when one is present. They can be entirely virtual. A previously admitted input has its origin as the default destination when available. Generated roots and anonymous inputs need an explicit destination if no default exists. No output path is required by the resolver.

1. **Collect all of `outputs`.** Normalize output paths. Reject duplicate destinations, foreign roots, missing contributions and accidental duplicate placement of a top-level declaration. Validate required language boundaries and ordering. Fix the destination of every participating declaration before processing any use, including mutually referring roots. Preserve source-backed inputs by default. A contribution admitted for analysis inside a nested scope requires a specific enclosing syntax slot and position to print. Without that placement, refuse it. Never hoist it to the top level by default.
2. **Read the intended uses.** Visit surviving occurrences in their logical contexts. Validate each symbolic target and record the bindings of concrete uses that must be preserved. Collect all existing imports and exports, including aliases and type-only forms, before choosing any new ones. A discarded request needs nothing. A property named `A` cannot turn a discarded request for `A` into an import.
3. **Plan names and access together.** Use the rules below. Combine requirements for the same destination and binding across all occurrences. Check real use sites, including nested scopes, before admitting a name. An unrelated local with the same spelling elsewhere is harmless. A captured use is refused with the use and both relevant declaration sites.
4. **Materialize concrete syntax.** Use the grammar’s generated builders for each chosen form, import and export. Build the required output roots and wrappers. Reuse compatible existing syntax and preserve authored comments. Keep a temporary correspondence from logical sites to their concrete occurrences through wrapper insertion, list changes and import aliases. A single logical binding can gain a local import binding in several outputs.
5. **Render and verify the batch.** Render through the ordinary engine. Parse the output and compare its structure with the materialized syntax, reporting the first differing route. Verify preserved bytes and comments for transforms. Analyze all candidate outputs together with the same project resolver rules in isolated temporary state, including the relevant unchanged dependencies. Follow generated aliases to their targets. Compare declaration sites and references by the recorded correspondence, never by equal spelling or coincident numeric IDs. Reject capture, an unintended change to an existing use, an unsupported required relationship or a lost site. An unrelated unresolved source use cannot count as proof of success.
6. **Return the checked text.** On any failure, release temporary owners and report the affected destination, occurrence and reason. No output from a failed batch is available for saving. Printing leaves the logical program, user choices, original input and other `outputs` unchanged.

### Choosing the spelling

The logical binding is fixed before these rules run. An optional `local` constraint in `outputs` requests an import alias for a particular destination and binding. Two destinations may choose different aliases for one target. Apply the constraint only to surviving uses. For each destination, try the applicable forms in order, subject to that request and each use’s namespace.

1. Use the visible local name, or a legal qualification through its enclosing namespace, module or package. A function-local declaration cannot be reached from outside that function merely because it is unique.
2. Reuse a compatible named import and its actual local alias.
3. Reuse a compatible whole-module import and qualify the name through it.
4. Ask the module adapter for a legal path and the language’s import form. Create the minimum required import and, where permitted, export. An explicit `local` selects the requested import alias when the language permits it. If the request conflicts, refuse it. Never invent a suffix.

The adapter answers both how a destination can reach a target and what a printed import actually resolves to. A relative TypeScript import might spell `types.ts` as `./types.js`. Package roots, extensions, crate paths and equivalent configuration belong to the adapter. A caller’s path override must pass the same reverse check. Generated imports must preserve the binding of each pre-existing use. If access is uncertain, explain why.

A generated top-level declaration whose visibility was left to the project may receive the least visibility required for the selected arrangement. Keep an explicit visibility choice, authored exports and existing public names. Refuse `outputs` requiring promotion of a private, inaccessible or unknown declaration. A parsed declaration without an export remains subject to its original visibility. A language that cannot express a split without changing the program’s permitted scope relationships must reject it.

Combine compatible names in first-use order. A TypeScript runtime use requires a value-capable import. Track runtime requirements separately from lookup namespace. Add `import type` only when every use of the proposed import permits it. Never use a type-only alias in a runtime expression. Keep existing imports in place and extend a compatible import when possible. Otherwise insert after the last import, or after the opening license, directives, docstring, inner attributes and module comments when there is no import. Preserve each first statement’s own leading comments. Leave unrelated imports alone.

## Edits, staged changes and saving

The transaction belongs to the project. A transform can stage several changes before any output is selected. A project edit works on a private candidate. It may use TextRef’s synchronous `$update` on that private owner. A successful `$update` has no undo chain, so it must never be applied to a caller-owned root in anticipation of a later project check. A refused operation leaves previously accepted project facts intact. An invalid preview rejects that arrangement and leaves the staged program available for another. When a transform itself fails its checks, abort its transaction as the transforms design specifies. A failed save rolls back the write attempt and cannot acknowledge any of its changes as saved.

- `project.print(outputs)` is a preview of the whole output. `staged(outputs)`, `diff(outputs)` and `files(outputs)` expose the changed paths, changes and changed text. They and `save(outputs)` use the same materialization and checks. Each accepts the default arrangement where fully specified. A previous preview never chooses a later call’s `outputs`.
- `discard()` releases unsaved changes and restores the last accepted baseline and its names. Successful save advances the baseline. A preview alone does neither. A later change to a root, a dependency, output options or `outputs` invalidates any affected cached output. Recompute if validity cannot be proved.
- Before writing, check the complete batch, promised declarations and disk baselines. Refuse a changed on-disk input or a new destination already occupied. Create new files exclusively. Do not infer deletion of old files from an alternate preview.
- Run each file interceptor once per write attempt. A skip or refusal aborts the batch. On failure restore this attempt’s earlier writes in reverse order without invoking interceptors again. Remove only files this attempt created. Report any recovery failure with the affected paths. This is a rollback guarantee under ordinary I/O failures. There is no crash journal or guarantee of isolation from another process.

## Scope and verification

The first supported languages are TypeScript, Python and Rust as their vocabulary facts permit. Go and Java follow conformance. C#, regex and scm wait for bindings. A project uses one language. Cross-language lookup, inferred types, runtime import-cycle safety, automatic import cleanup, file watching and arbitrary source reorganization are outside this design. Resolving a cyclic graph does not prove its initialization order safe.

- Verify pre-print resolution, then print together, apart and together again in both storages. Test mixed type and value uses, explicit aliases, capture, public and private declarations, a missing promise, mutual references and refused `outputs`. Compare printed targets against logical targets and the language server where available.
- Validate programs with no `outputs` consisting of one parsed source, several disconnected scopes and several contributions to one scope. Test two projects per engine, independent disposal, removed and replaced declarations, abandoned builders and copied placements. Keep owner and read counts bounded on repeated failure.
- Require atomic save tests for skips, write failures and disk changes. Compare a pinned emitter’s output byte for byte before and after adopting project printing.
- Measure collection, lookup, construction, import planning, materialization, render, verification and temporary storage separately. Check ordinary engine costs against the same TextRef revision. The paired run covers parse, build and render. Measure queries locally on built packages.

## Phases

1. **Project and lexical resolution.** Census the vocabulary first. Open an in-memory project, admit concrete trees, collect and resolve names in logical scopes and expose the project’s questions.
2. **Program construction and printing.** Add project builders, symbolic uses, hand registrations, the adapter operations required for supported generated outputs, checked materialization and all-or-none save. These first two phases share the [first implementation plan](../plans/2026-12-22-project-context.md).
3. **[Existing projects](../plans/2026-12-22-project-modules.md).** Read sources and directories, update admitted inputs and follow configured module relationships. Disk reads require engine read support. Private in-place editing requires the TextRef owner protocol.
4. **[Portable transforms](../plans/2026-12-22-portable-transforms.md).** Stage transformations on the same project. No additional resolver or file-level transaction is introduced.

## Decisions replaced and retained

This revision retires the original file-scoped `ProjectFile` callback, `file.written`, `file.reference`, `file.call` and `file.construct`. It supersedes the earlier choice to determine spelling on request, registration only after parsing a finished output, and the interim check that rejected every homonym at any depth. The resolver’s former file and project tiers now describe increasing coverage inside a single project. No standalone resolution or semantic file is introduced.

The earlier decisions on one engine language per project, registration from both sources and builders, git ignores, explicit aliases, preservation of existing imports, argument checks, bindings availability and rollback remain. The read-only `$reference` field replaces the project method for requesting a reference. The fifth vocabulary slot parameter now names bare target kinds. The project projection wraps them and derives namespace per occurrence. The exact API rows, supported grammar forms, default path conventions and diagnostic shape still require review before implementation.
