# A project owns the program before it has files

**Status · Project design approved, public surface revised 2026-12-22.** Symbol resolution requires a project. A program can be built and resolved before the caller decides how to distribute it across files. Printing chooses the spelling of each symbolic use, including any qualification, import or export. The [Phase 1 examples](2026-12-22-project-phase1-calls.md) specify the proposed calls and replace the previous method-based resolution and wrapper identity rules.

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

Parsed inputs retain authored visibility, imports and any known origin or module context. An origin can provide evidence for a module relationship. Phase 1 requires no path. A proposed destination cannot fill a gap in semantic evidence.

### Roots and scopes

A **root** is the top of one admitted syntax contribution. It identifies ownership, occurrence routes, diagnostics and order. A **scope** is a region where language rules decide which declarations a name can see. Splitting a sequence of statements into contributions leaves the same answers when the enclosing scope, order and language boundaries are preserved.

1. **Choose the enclosing scope.** Every project starts with one outer scope. Omit `in` on `parse` or `add` to contribute there, or select it explicitly with `in: project`. For a nested scope pass the admitted node that opens it. A function, its body block and a nested block can have different roles. Use the vocabulary's actual scope opener. A syntax container with no scope of its own is an invalid selector.
2. **Apply the language's boundaries.** A transparent parse wrapper contributes its contents directly to the selected scope. A declaration, block or module that opens a scope still opens it. At the outer level, a complete input that the language identifies as a module opens its own module scope even without an origin. An explicit `in` naming an existing module contributes to that module, including when the fragment contains an import or export. Preserve any modules declared inside the fragment. Reject a contribution illegal in the selected scope. When required membership or visibility evidence is unavailable, report `missing-context`. Never join two scopes by spelling alone.
3. **Place declarations and uses.** Append contributions in admission order, and a batch in argument order. A nested contribution goes at the end of the selected scope for analysis. It does not mutate the enclosing syntax. Collect the entire batch before binding. Apply destination, hoisting, visibility start, redirection and shadowing at each occurrence, including within an initializer. Recheck affected prior uses before publishing the batch.
4. **Distinguish search from visibility.** `find` without `in` searches all scopes. With `in` it searches bindings belonging directly to that scope, excluding ancestors and descendants. An occurrence's `$reference` follows the applicable visibility rules, including allowed parent and import edges. A unique search result alone cannot establish a use's meaning.

| Contributions | Required relationship |
| --- | --- |
| Two unmarked TypeScript scripts, `class Model {}` and `class Service extends Model {}` | Both contribute to the outer script scope. The base use denotes the first class. |
| Two complete TypeScript inputs each declaring `export function helper() {}` | The explicit module syntax opens two module scopes. Each has its own `helper`. Neither leaks into the outer scope. Linking a specifier to one of them needs module evidence. |
| Python `import math` and then `result = math` in the same logical module | The later use sees the local import. Its remote target can remain unknown. A function-local import is visible to contributions inside that function and stays hidden outside. |
| A Rust root containing two inline `mod` declarations | Each module has its own members. Crossing the boundary requires the language's path and access rules. |
| Go sources established as members of one package | Package declarations can span inputs. An imported alias remains in its declaring source's import scope. Without evidence of shared package membership, do not assume it. |

An analysis contribution attached with `in` has its own syntax root. Queries, `freeNames(node)` and `unresolved(node)` follow the actual subtree. Project-wide queries and `references(binding)` see uses in every contribution. For example, appending a separate call in a function's scope can increase the function's local helper's use count without changing the function's query results.

A new module marker or a change of import visibility can affect the meaning of a split or combined program. Printing must prove the resulting correspondence for every affected use or reject that arrangement.

## Project lifecycle

`engine.openProject()` takes its language, storage, builder mode and render options from the engine. I/O phases can add an optional directory as a base for paths. The name `engine.project(node)` is reserved for portable projection. One engine can host several isolated projects. Disposing a project releases its values, analyses and staged changes. Disposing the engine disposes its projects. An unsupported language is refused with a diagnostic naming the missing bindings.

The pinned emitters currently track generated names and assemble per-output imports by hand. They are the first test of whether the project can replace that work without changing generated bytes.

The current engine has a declared `Project` type with no implementation, a pending-write API and ordinary builder wrappers. The type’s `engine()` is replaced by the engine opening the project. The engine’s `create` and `write` keep their behavior. Project printing is separate from a pending engine write.

### How a program enters the project

| Operation | Effect |
| --- | --- |
| `project.parse(source, options?)` | Admit a live read using the engine's parse options plus `in`. Phase 3 can supply an origin for relative lookup and default output placement. Only a disk read establishes a disk baseline. |
| `project.add(nodeOrNodes, { in? })` | Admit ordered copies of roots or items accepted by the selected scope. Phase 2 also admits project constructions. |
| `project.build.*` | Prepare a construction using the grammar’s builders. Nested or abandoned constructions do not leak names into the outer scope. |
| `project.register(module, names)` | Declare trusted exports of an external module, including their namespaces. |
| `project.register(scope, names)` | Promise declarations in a logical project scope for forward or cyclic uses. Confirm them against real declarations. |
| `await project.add(path)` | Read a file or directory, retain its disk baseline, parse and admit the contributions. Directory traversal takes the language’s extensions and omits git-ignored paths. |
| `project.update(root, fn)` | Stage a replacement for an admitted root through a private edit. Recheck affected scopes and uses. |

A successful `parse` or single `add` returns the admitted occurrence. A batch returns occurrences in input order. Navigate by model slots and list indices. The opening node selects the introduced scope, and the placement determines its enclosing scope. Diagnostics stay with the corresponding live input. `outputs` uses the returned top-level occurrences so two placements built from one value remain distinguishable.

The first two operations give the project an in-memory program without disk access. When a module is represented by syntax, admitting that syntax introduces its scope. A caller can also choose an existing logical module or package scope when contributing another root. A detached subtree has syntax. Semantic questions require a particular admitted occurrence.

Admit a batch in two steps. First collect the candidate declarations, scopes and occurrences of the whole batch. Then bind them using the surrounding project. The same rule handles forward uses, subject to the language’s visibility boundaries. A failed admission publishes none of the batch. A parse with diagnostics can contribute analyzable regions. Opaque error regions contribute no fabricated names. An unresolved source reference remains queryable with its reason.

### Identity and placement

- A **binding** is the name a use denotes. It can have several declaration sites and be visible in several namespaces. A class may denote one binding in both the type and value namespaces. Two successive Rust `let` bindings can have the same spelling and scope.
- An **occurrence** is a particular placement within an admitted root. Placement decides its enclosing scopes. An unqualified identifier used in two subtrees can resolve differently in each. A symbolic reference to a particular binding keeps that target at both sites. Each site must be expressible there.
- A **destination** is an output path with an ordered list of contributions. Changing a destination does not create a second logical declaration. Printing cannot make an otherwise inaccessible local visible by moving its use.

A declaration construction's `$reference` is its provisional binding. It starts with empty `sites` and is invisible to `find`. Reading it creates no use, registration, import or print obligation. Admitting the declaration populates its sites. A surviving symbolic use admitted first stays pending until its target arrives. Site count alone cannot determine readiness, since a builtin or registered external binding can legitimately lack sites.

Two provisional declarations start distinct. When the language permits a merge, both previously issued handles compare equal by `$equals` and both expose the combined sites and inverse uses. Publish those changes atomically. A failed admission preserves identity, sites and uses. A previously returned array retains its membership. Read the property again for current sites.

Conversely, one declaration construction placed in two distinct binding positions cannot pick a winner. Require a specific admitted declaration occurrence. Reject the now ambiguous construction handle, including a handle taken before the second placement. A surviving pending, ambiguous, stale or foreign target blocks the affected output.

For `register`, a string denotes an external module and a scope selector denotes a project promise. The short list form declares values. `{ types: ['Stats'], values: ['readFileSync'] }` names both namespaces. A promised binding must be supplied in its declared scope and namespace. Cross-module use must also match the actual exported name and visibility, including any alias. A nested homonym cannot satisfy the promise. Trust an external registration only for the facts given. Disk existence never decides which rule applies.

**Proposed registration result.** Return read-only `types` and `values` lists of binding handles, in input order within each namespace. The short form populates `values`. This selects an external name without searching the entire project for its spelling.

```ts
const { values: [read], types: [stats] } = project.register('node:fs', {
  values: ['readFileSync'],
  types: ['Stats']
})
```

Here `read` and `stats` are already bindings. Pass each directly to a compatible slot. Keep module and namespace restrictions on the binding. A name in both lists does not by itself prove a shared declaration. Unite sites only when the language and actual declarations permit it.

### Questions a caller can ask

See [Phase 1's calls](2026-12-22-project-phase1-calls.md) for the answer types, examples and refusals.

| Surface | Answer |
| --- | --- |
| `node.$reference` | The binding at a declaration or use, the distinct bindings at a multi-namespace occurrence, or an unresolved answer. |
| `a.$equals(b)` | Whether the two handles currently identify the same binding in one project. |
| `project.find(name, { in?, namespace? })` | All matching bindings, possibly none. An overload group can be one binding. |
| `project.references(binding)` | Inverse uses in contribution order and then tree order, once per occurrence for this binding. |
| `project.freeNames(subtree)` | Uses that depend on outside bindings, including writes to a binding with both inside and outside sites. |
| `project.unresolved(node?)` | Unsettled uses and reasons within a subtree or the project. |

In the two-class program, `modelSite.$reference.$equals(model.$reference)` is true. `project.references(model.$reference)` includes the base occurrence under `serviceSite` before printing. The resolver checks hypothetical spellings internally for capture and name planning.

The field answers for the current occurrence. A stored binding continues to denote its original target even when re-reading a use would now produce another answer. Recheck affected analyses on every change. Reject retired handles on access or comparison. Two live bindings in different projects compare unequal. A project refuses foreign bindings as inputs. Never retarget a handle to a replacement with the same spelling or route. No version or semantic mark is added to an engine node.

## Constructing a symbolic use

`project.build` follows the selected builder namespace, with the same slots, coercions, options and validation where the required facts are available. It also accepts compatible project values at those slots. `engine.build` continues to produce concrete syntax. An engine builder, renderer or ordinary editor rejects an unmaterialized project value. No normal engine call silently prints a project.

The [read-only field](2026-12-22-project-phase1-calls.md#what-an-answer-holds) supplies the binding itself. A builder takes one compatible binding. Admitting the construction gives each placement its own use record.

| Source | How to supply one binding |
| --- | --- |
| Declaration construction | Pass `model.$reference`, even before `add`. |
| Admitted declaration | Pass `modelSite.$reference`. For a multi-name declaration select the declarator or name node first. |
| Existing use | Read the name node's `$reference`. Require a successful answer and select one target if several namespaces apply. |
| Search, registration or inverse use | Pass the selected binding directly. A list, an unresolved answer and a node with no binding cannot supply one target. |

Plain engine nodes and callback drafts have no `$reference` field. A scalar spelling is read internally from its owning node.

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

`RefTo<K>` is a type alias for `Binding<K>`. The argument describes the target declaration kind. A reference to the same function keeps its type whether printing produces `load`, `read` or `io.load`. Two declarations of the same kind and spelling can still introduce distinct bindings.

Given a function declaration construction `load`, a portable project can use the reference in an ordinary call slot.

```ts
const direct = project.build.expression.call({ callee: load.$reference, arguments: [] })
const shorthand = project.call(load, [])
```

Infer the specific target from `load`. In a generic grammar `G`, `load.$reference` can be passed wherever `RefTo<V.Declaration.Function.Any<G>>` is accepted. Reading back the callee of that construction should preserve the supplied reference type. Both calls use the same slot checks and report the same count diagnostic if the function requires an argument.

**The [vocabulary slot type](2026-09-13-bindings-and-vocabulary-design.md#declarations-and-reference-bearing-slots) owns the alternatives.** A general call can have a function reference, a reference to a variable or parameter holding a value, or an expression such as the inner call in `getHandler()()`. A call through a parameter targets the parameter binding. It gives no proof about which function will run. Narrow on the actual form and target evidence. A macro call, for example, accepts a macro reference in its `callee` slot. It cannot take the value reference above.

The vocabulary declares `Slot<G, P, M, Syntax, Target>` with a bare declaration kind-set as `Target`. Only the project projection adds `RefTo<Target>` to the eligible syntax inputs and construction reads. Omit the arm for `never`. Apply this to each eligible element before optionality and list wrapping. Keep existing syntax inputs. Parsed reads still expose syntax.

**Namespace belongs to the occurrence.** Infer it from the holding slot and active form, following transparent wrappers. Validate it against the selected binding. The same `model.$reference` can supply both occurrences of `Model` in `const item: Model = new Model()`. An operand of TypeScript’s `typeof` type query also looks up a value, even though the query itself is erased. Import and export forms can restrict or carry several namespaces. Preserve the local alias’s restrictions when following it to its target. A type-only import cannot supply a runtime constructor. Report missing context if the use cannot be classified.

**Passing and storage.** Define the project-issued `Binding<K>` and the alias `RefTo<K>` in `@sittir/types`. Preserve the kind parameter so unrelated targets cannot be interchanged. A registration by name alone establishes neither a specific declaration kind nor a signature. Require evidence before narrowing it.

Implement the read-only field on the project view. It can be lazy. A construction stores the binding in its slot, including inside a list. The project can follow a private key to the current binding after a legal merge. Compare with `$equals` within that project. JavaScript object identity cannot track a merge. A binding has a semantic name and supported namespaces. The use determines the required namespace, receiver and arguments. The output determines spelling, qualification and aliases. Store no borrowed view, path or copy of a declaration in a reference.

At admission check the project owner, lifetime, applicable target kind, slot role and permitted namespaces, including for untyped callers. Recheck the binding and each placement before printing. Materialize into an allowed concrete form through ordinary slot admission. No symbolic value reaches the concrete renderer or release walk.

### Ownership

Reuse the generated data constructors, admission rules and normalization that serve [scoped builders](2026-12-16-textref-rendered-text-design.md#generated-builders-and-internal-binding). The project has its own lifetime. A callback’s `DraftSession` still ends on every exit. Never store a draft token, extracted callback builder, lazy read or arena address as a project construction.

Capture input lists and configuration by value. Import concrete inputs into project-owned values while they are live, preserving syntax, comments and reusable bytes under normal copy rules. A donor’s later edit or release must leave the project unchanged. Reject expired inputs and values from another project. The resolver holds occurrence facts only. Registering a name never keeps a caller’s tree alive. The project owns admitted roots independently of the caller’s temporary engine scope. Expose borrowed project views. Only a live project parse has the input read capabilities. A copied placement inherits no query, position, snapshot or diagnostic state.

Keep an abandoned construction collectible. Retain what an admitted root needs. At materialization each concrete placement owns its structure and TextRef descriptors. Only immutable backing bytes may be shared. A short-lived disposal scope owns all temporary builds, edits, renders and verification parses for an output attempt. Close it on success and on every failure. Preserve the user’s outer scope.

## Printing

`project.print(outputs)` returns an ordered, read-only map from output path to text. `outputs` maps paths to ordered lists of admitted top-level contributions. It has nothing to do with the `layout` option group, which sets indent, newline and line width. For an explicit import alias, a destination may instead supply `{ roots, aliases }`, with the same ordered roots and a list of `{ target: model.$reference, local: 'Base' }` entries. Output paths refer to the project directory when one is present. They can be entirely virtual. A previously admitted input has its origin as the default destination when available. Generated roots and anonymous inputs need an explicit destination if no default exists. No output path is required by the resolver.

1. **Collect all of `outputs`.** Normalize output paths. Reject duplicate destinations, foreign roots, missing contributions and accidental duplicate placement of a top-level declaration. Validate required language boundaries and ordering. Fix the destination of every participating declaration before processing any use, including mutually referring roots. Preserve source-backed inputs by default. A separate analysis contribution in a nested scope has no concrete enclosing slot. Refuse an output that would drop it or hoist it. To print nested syntax, build it inside its enclosing tree before admission.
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

1. **Project and lexical resolution.** Census the vocabulary first. Open an in-memory project, admit concrete trees and expose node references, binding equality, search, inverse uses, free names and unresolved uses.
2. **Program construction and printing.** Add project builders, symbolic uses, hand registrations, the adapter operations required for supported generated outputs, checked materialization and all-or-none save. These first two phases share the [first implementation plan](../plans/2026-12-22-project-context.md).
3. **[Existing projects](../plans/2026-12-22-project-modules.md).** Read sources and directories, update admitted inputs and follow configured module relationships. Disk reads require engine read support. Private in-place editing requires the TextRef owner protocol.
4. **[Portable transforms](../plans/2026-12-22-portable-transforms.md).** Stage transformations on the same project. No additional resolver or file-level transaction is introduced.

## Decisions replaced and retained

This revision retires the original file-scoped `ProjectFile` callback, `file.written`, `file.reference`, `file.call` and `file.construct`. It supersedes the earlier choice to determine spelling on request, registration only after parsing a finished output, and the interim check that rejected every homonym at any depth. The resolver’s former file and project tiers now describe increasing coverage inside a single project. No standalone resolution or semantic file is introduced.

The decisions on one engine language per project, registration from both sources and builders, git ignores, explicit aliases, preservation of existing imports, argument checks, bindings availability and rollback remain. A project-bound node exposes the answer as `$reference`. The binding itself is the symbolic input, with `$equals` for logical equality. The fifth vocabulary slot parameter names bare target kinds. The project projection derives compatible binding inputs and the permitted namespaces per occurrence.
