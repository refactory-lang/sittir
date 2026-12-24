# A project owns the program before it has files

**Revised 2026-12-23.** A project binds names on admission. Once a usage has a target, it keeps that target. The printer chooses a spelling, qualification and imports that preserve it. A program can be constructed and analyzed before it has output paths. The [Phase 1 examples](2026-12-22-project-phase1-calls.md) show the public calls.

The [resolver](2026-12-10-portable-resolver-design.md) specifies how the project answers questions about names. The [transforms](2026-12-10-portable-transforms-design.md) use those answers and stage changes in the project. The [implementation roadmap](../plans/2026-12-22-project-roadmap.md) maps the four phases and the prerequisites from vocabulary and TextRef.

## One program, two outputs

A caller wants `Service` to extend the particular class it built as `Model`. It knows that fact before it knows an import path.

```ts
using project = engine.openProject()

const model = project.build.classDeclaration({ name: 'Model' })
const service = project.build.classDeclaration({
  name: 'Service',
  extends: model
})

const [modelSite, serviceSite] = project.add([model, service])

const together = { 'all.ts': [modelSite, serviceSite] }
const apart = { 'model.ts': [modelSite], 'service.ts': [serviceSite] }

const one = project.print(together)
const two = project.print(apart)
const again = project.print(together)
```

The class declaration `model` cannot itself occupy the base expression slot, so the builder records a reference to it. Writing `extends: model.$reference` requests the same target explicitly. Both work before either class is admitted. This slot requires a value. A type annotation could refer to the same class in the type namespace.

These examples use proposed builder calls. The grammar supplies the concrete class and heritage slots. The two classes enter one logical scope in order. Before printing, `project.$query().where(p => p.inSubtree(serviceSite).and(p.isReferenceTo(modelSite))).find()` selects the symbolic base occurrence.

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
| Resolver inside the project | Declaration identities, namespace roles, links from occurrences to targets and the reverse index | Publish with successful admission or edit |
| One print | Ordered destinations, chosen names, generated imports and exports, temporary concrete roots, checked output | One output request |
| Engine and [TextRef](2026-12-16-textref-rendered-text-design.md) | Ordinary syntax, storage, rendering and release | Normal engine ownership rules |

There is one native resolver in `sittir-core`. Its tables are the project’s register. JavaScript and Rust clients ask through a project. There is no public `engine.resolve`, freestanding `Resolution` or environment parameter. Project-free parse, build, projection, query and render keep their existing contracts and pay no project cost.

A file supplies bytes, an origin or a destination. It has no independent semantic API. In Go, declarations in several inputs can share a package scope while an import has narrower reach. A Rust module can be inline or have source of its own. A TypeScript source can contribute to a shared script scope or declare a module. Vocabulary facts and module adapters decide which scopes exist. Creating one scope per pathname would lose these distinctions.

Parsed inputs retain authored visibility, imports and any known origin or module context. An origin can provide evidence for a module relationship. Phase 1 requires no path. A proposed destination cannot fill a gap in semantic evidence.

### Roots and scopes

A **root** is the top of one admitted syntax contribution. It identifies ownership, occurrence routes, diagnostics and order. A **scope** is a region where language rules decide which declarations a name can see. Splitting statements across roots preserves their relationships when the scope, order and visibility evidence at binding time are the same. For mutually dependent inputs whose meaning could change with admission order, admit them as a batch.

1. **Choose the enclosing scope.** Every project starts with one outer scope. Omit `in` on `parse` or `add` to contribute there, or select it explicitly with `in: project`. For a nested scope pass the admitted node that opens it. A function, its body block and a nested block can have different roles. Use the vocabulary's actual scope opener. A syntax container with no scope of its own is an invalid selector.
2. **Apply the language's boundaries.** A transparent parse wrapper contributes its contents directly to the selected scope. A declaration, block or module that opens a scope still opens it. At the outer level, a complete input that the language identifies as a module opens its own module scope even without an origin. An explicit `in` naming an existing module contributes to that module, including when the fragment contains an import or export. Preserve any modules declared inside the fragment. Reject a contribution illegal in the selected scope. When required membership or visibility evidence is unavailable, report `missing-context`. Never join two scopes by spelling alone.
3. **Place declarations and usages.** Append contributions in admission order, and a batch in argument order. A nested contribution sits at the end of the selected scope for analysis. It leaves the enclosing syntax untouched. Collect the whole batch first. Apply hoisting, visibility start, redirection and shadowing at each new occurrence, including within an initializer. Retry unsettled spellings. Protect established targets.
4. **Distinguish search from visibility.** `isDeclaration(name)` searches all scopes. Its `in` option restricts the declaration's destination to one direct scope. Reference lookup during admission follows all applicable parent and import edges. Even a unique spelling cannot establish what a usage denotes.

| Contributions | Required relationship |
| --- | --- |
| Two unmarked TypeScript scripts, `class Model {}` and `class Service extends Model {}` | Both contribute to the outer script scope. The base name denotes the first class. |
| Two complete TypeScript inputs each declaring `export function helper() {}` | The explicit module syntax opens two module scopes. Each has its own `helper`. Neither leaks into the outer scope. Linking a specifier to one of them needs module evidence. |
| Python `import math` and then `result = math` in the same logical module | The later usage sees the local import. Its remote target can remain unknown. A function-local import is visible to contributions inside that function and stays hidden outside. |
| A Rust root containing two inline `mod` declarations | Each module has its own members. Crossing the boundary requires the language's path and access rules. |
| Go sources established as members of one package | Package declarations can span inputs. An imported alias remains in its declaring source's import scope. Without evidence of shared package membership, do not assume it. |

An analysis contribution attached with `in` has its own syntax root. The [subtree predicate](#questions-a-caller-can-ask) includes the named root and its structural descendants. A separate call admitted into the body’s scope increases the project-wide reference count for `helper` without changing the count inside `outer`. Scope selection and structural containment answer different questions.

A new module marker or a change of import visibility can affect the meaning of a split or combined program. Printing must prove the resulting correspondence for every affected usage or reject that arrangement.

## Project lifecycle

`engine.openProject()` takes its language, storage, builder mode and render options from the engine. I/O phases can add an optional directory as a base for paths. The name `engine.project(node)` is reserved for portable projection. One engine can host several isolated projects. Disposing a project releases its values, analyses and staged changes. Disposing the engine disposes its projects. An unsupported language is refused with a diagnostic naming the missing bindings.

The pinned emitters currently track generated names and assemble per-output imports by hand. They are the first test of whether the project can replace that work without changing generated bytes.

The current engine has a declared `Project` type with no implementation, a pending-write API and ordinary builder wrappers. The type’s `engine()` is replaced by the engine opening the project. The engine’s `create` and `write` keep their behavior. Project printing is separate from a pending engine write.

### How a program enters the project

| Operation | Effect |
| --- | --- |
| `project.parse(sourceOrSources, options?)` | Admit one source string or an ordered array of strings as project-owned live reads with the engine's parse options plus `in`. Project names carry the plain `$reference` field. Phase 3 can supply an origin. Only a disk read establishes a disk baseline. |
| `project.add(nodeOrNodes, { in? })` | Admit ordered copies of roots or items accepted by the selected scope. Phase 2 also admits project constructions. |
| `project.build.*` | Prepare a construction using the grammar’s builders. Nested or abandoned constructions do not leak names into the outer scope. |
| `project.register(module, names)` | Declare trusted exports of an external module, including their namespaces. |
| `project.register(scope, names)` | Promise declarations in a logical project scope for forward or cyclic references. Confirm them against real declarations. |
| `await project.add(path)` | Read a file or directory, retain its disk baseline, parse and admit the contributions. Directory traversal takes the language’s extensions and omits git-ignored paths. |
| `project.transaction(fn)` | Group synchronous node edits and query iterations. Publish one checked project change in memory. See [editing](#edits-staged-changes-and-saving). |

A single input returns its admitted occurrence. A batch returns a read-only list in input order, preserving tuple length for a tuple input. For example, `project.parse(['f();', 'function f() {}'])` binds the call before returning either root in a shared script scope. Each parsed root supports `$query()` and keeps its own diagnostics. Apply the same options and enclosing scope to every input. On failure, including `errors: 'throw'` on any input, release all tentative reads and publish nothing. Navigate by model slots and list indices. The opening node selects the introduced scope, and the placement determines its enclosing scope. Diagnostics stay with the corresponding live input. `outputs` uses the returned top-level occurrences so two placements built from one value remain distinguishable.

`parse` and `add` give the project an in-memory program without disk access. When a module is represented by syntax, admitting that syntax introduces its scope. A caller can also choose an existing logical module or package scope when contributing another root. A detached subtree has syntax. Semantic questions require a particular admitted occurrence.

Collect the candidate scopes, declarations and occurrences of the whole batch. Then bind the new spellings against that candidate, applying language-specific visibility even for forward references. Preserve supplied targets. Publish the roots, identities, diagnostics and reverse index together or leave all prior state intact. A parse with errors can contribute analyzable regions. Opaque regions contribute no fabricated names.

### Identity and placement

A declaration introduces a **symbol**. Its binding facts live in the project. An **occurrence** is one placement in an admitted tree. A **usage** is an occurrence that refers to a symbol, such as the base expression in `extends Model`. A registered feature can further distinguish reads and writes. A declaration can also be a usage where the language gives it both roles. Several declarations can introduce one symbol. Two Rust `let` declarations can instead have the same spelling and different identities.

**A resolved reference never changes its target.** The project issues an opaque, interned `RefTo<K>` address. A declaration and the usages of its symbol carry that address as plain read-only `$reference` data on their project views. No getter, name lookup or new registration runs on field access. Only the project interprets the address. It contains no public name, site list, path, wrapper or arena location. The resolver owns the semantic facts.

| Event | Required behavior |
| --- | --- |
| Construct a declaration | Allocate its provisional address immediately. Reading it introduces no usage or visibility. A construction that refers to it can be admitted first. A surviving pending target blocks printing until fulfilled. |
| Admit a new declaration | Keep the address on ordinary single placement. Index the declaration and its usages. Language-provided or registered names can have an address with no declaration in the trees. |
| Admit a spelling without a target | A materialized name view has `$reference === undefined`. `$unresolved` reports the reason. An absent address conveys no identity. |
| Admit `function f() {}` after `f()` in shared scripts | Reconsider the unresolved call during admission. A fresh navigation or query from the live root now returns a name with the declaration's address. The previously returned view and diagnostic stay unchanged. An unrelated module's `f` cannot settle it. |
| Introduce shadowing after a target was fixed | Keep the earlier target. New occurrences bind in the new context. At printing, choose a legal spelling for the old target or reject capture. |
| Rename or move a preserved declaration | Carry its identity and every retained reference through explicit correspondence. Check all affected placements. |
| Replace a usage intentionally | Bind a fresh spelling at its destination. A replacement carrying a target retains it under the copy rules below. Unchanged usages retain their targets. Reusing text, storage or a route establishes no correspondence. |
| Remove the last declaration supporting a required target | Retire that role unless an independent source still supports it. Keep the address for any surviving roles. Retire the address itself when none remain. Report `retired-target` for surviving affected usages. Refuse their output. After full retirement a later declaration with the same name gets a new address. Restoring a lost role on a surviving symbol never revives its old usages. |

An unchanged root may acquire new answers for previously unsettled names. Invalidate the affected view caches on publication. Materialize fresh name views with the current data on subsequent navigation, including query hits. A saved field, diagnostic or result array is a snapshot. Never compare two absent fields as evidence of equality. An unchanged syntax occurrence satisfies `before.$equals(current)` even after its spelling acquires a target. Semantic operations require a current occurrence. For a changed or expired occurrence reacquire it from its current root. Preserve the independent TextRef rules for syntax reads.

**Merging.** Keep the address of the already admitted symbol. For a new legal merge, take the first declaration in input order, then tree order, and keep its provisional address if present. Allocate one if needed. Two independent `interface Model {}` constructions `a` and `b` therefore keep `a.$reference` for both `add([a, b])` and successive `add(a)`, `add(b)`. A fresh batch in reverse order keeps `b.$reference`. All current nodes of the symbol share that address. Privately redirect the other unambiguous addresses so saved builder inputs work for the lifetime of the target. Saved `Set` and `Map` keys retain their original identities. Group by the addresses on current nodes after a merge. Publish no redirects on failure.

**Multiple placements.** If the first admission of a construction creates two distinct symbols in one batch, give each its own address. The provisional address is ambiguous. Reject it as a new input, refuse to print any pending request for it and require selection of a specific admitted declaration. If the first admission already fixed a unique target, later placement in another scope creates a fresh symbol while the original address continues to designate the first. A failed or discarded candidate cannot change accepted identities.

A destination is just a path and an ordered list of contributions. An output split cannot introduce new logical declarations or grant visibility to a private local.

For `register`, a string denotes an external module and a scope selector denotes a project promise. The short list form declares values. `{ types: ['Stats'], values: ['readFileSync'] }` names both namespaces. A promised binding must be supplied in its declared scope and namespace. A cross-module reference must also match the actual exported name and visibility, including any alias. A nested homonym cannot satisfy the promise. Trust an external registration only for the facts given. Disk existence never decides which rule applies.

**Registration result.** Return read-only `types` and `values` lists of addresses, in order within each namespace. The short form populates `values`. This selects an external name without a spelling search or a synthetic declaration.

```ts
const { values: [read], types: [stats] } = project.register('node:fs', {
  values: ['readFileSync'],
  types: ['Stats']
})
```

Here `read` and `stats` are addresses. Pass each directly to a compatible slot. Check module and namespace restrictions. Apply the language's symbol rules to registrations and promises, as for declarations. In TypeScript, registering `{ values: ['Readable'], types: ['Readable'] }` for one module export gives the same address at index zero in both lists. Keep the two permitted roles. A type annotation and a runtime usage together need only one value-capable import. Keep distinct symbols for different modules or where the language separates those names.

### Questions a caller can ask

A project is a query source. Use the [same views and terminals](2026-10-02-node-query-traversal-modification-api-design.md#the-project-as-a-source) as on a node. `project.$query()` visits every admitted contribution, including its root, once in contribution and structural order. `project.$query(K)` narrows that sequence with `ofType(K)`. Both include owned copies. They exclude abandoned builders, unplaced registrations and temporary print trees. A structural walk never follows semantic links.

`node.$query()` and `node.$query(K)` search descendants and exclude the receiver. The no-argument form retains slot views. An admitted live read supplies project predicates on its node queries too. For inclusive searches or admitted values without a live read, use the project source with `inSubtree`. The project can walk its own placements without granting a copied node the donor's live read.

In the table `p` is the `where` recorder. Each selection yields the actual project views. The [examples](2026-12-22-project-phase1-calls.md) replace the five separate lookup calls with these expressions.

| Question | Condition on `project.$query()` |
| --- | --- |
| Where does this name get declared? | `p.isDeclaration('Model')`, optionally `p.isDeclaration('Model', { in: scope, namespace: 'type' })` |
| Which sites declare this target? | `p.isDeclarationFor(target)` |
| Which occurrences refer to this target? | `p.isReferenceTo(target)`, optionally `.and(p.inSubtree(root))` |
| What bindings does this subtree depend on? | `p.isFreeIn(root)` |
| Which references lack a target? | `p.isUnresolved()`, optionally `.and(p.inSubtree(root))`. Read the reason on the hit's `$unresolved`. |

`isDeclaration()` tests the role at this site. `isReference()` includes both resolved and unresolved references. `isResolved()` selects just the former. A pure declaration can have a defined `$reference` without satisfying either reference test. One occurrence can satisfy both declaration and reference predicates. Spelling, a grammar kind and a resolved role are independent constraints.

Pass a current declaration, its name or a resolved reference as `target`. In the two-class example, `modelSite.$reference === model.$reference` and `project.$query().where(p => p.isDeclarationFor(base)).find()` gives `modelSite`. The [resolver](2026-12-10-portable-resolver-design.md#what-a-caller-asks) intersects the target's namespace roles with each site. A shared TypeScript export can select both sides of a merged symbol. Count it once. A bare address lacks the role. A foreign, retired, stale, unresolved or ambiguous identity operand fails even on an empty source.

A materialized semantic field keeps its data. A materialized array keeps its membership. Rerunning a project query starts from the current admissions and revalidates its captured operands. Refuse to resume a partially consumed selection after a publication changes its input. A failed change leaves those continuations usable.

### Copying project syntax

Apply these rules to `project.add` and every project builder slot, including nested expressions and list items. Syntax admission determines which tree to insert. It never clears the tree's references.

1. **Keep outside targets.** An established usage keeps its target wherever it lands. The printer can qualify it, import it under a legal alias or refuse capture. A retired target remains an error.
2. **Map internal targets to the copy.** Record the correspondence between original and copied declarations before attaching their usages. A copied function reads its own copied parameter. Build a separate correspondence per placement. For a symbol with sites inside and outside the copy, preserve the outside dependency. Refuse a copy that cannot satisfy both relationships unambiguously.
3. **Bind names with no target at the destination.** This includes a detached engine identifier, a name built from a spelling and a previously unsettled spelling. Enforce the destination's role, visibility and grammar rules throughout.

For example, take `load` to be the module's function declaration and its first reference to be the identifier in `load()`.

```ts
const callee = project.$query().where(p => p.isReferenceTo(load)).find()!
const call = project.build.expression.call({ callee, arguments: [] })
```

Place this call in a function with a local `load`. The reference still points to the module function, just as it would with `callee: callee.$reference`. Copying the entire original call has the same result. If no legal spelling reaches that function, printing fails. A new identifier built from the string `'load'` can select the local instead.

## Constructing a symbolic reference

`project.build` follows the selected builder namespace, with the same slots, coercions, options and validation where the required facts are available. It also accepts compatible project values at those slots. `engine.build` continues to produce concrete syntax. An engine builder, renderer or ordinary editor rejects an unmaterialized project value. No normal engine call silently prints a project.

**Syntax takes priority in a slot.** Apply the grammar's ordinary syntax admission first to a node. If it fits, insert its syntax with the [copy rules](#copying-project-syntax). Otherwise, when the slot admits a symbolic target, a compatible project declaration or resolved usage supplies its address. An explicit `RefTo<K>` always requests a reference. Reject a node fitting neither alternative. An error while validating a chosen syntax alternative must not silently turn it into a reference.

| Supplied value | Interpretation |
| --- | --- |
| `extends: model` where `model` is a class declaration | A reference to the class. The declaration cannot serve as the base expression. |
| A named TypeScript function expression or a Python assignment expression in an expression slot | Insert that expression, even if it introduces a name. |
| The same expression's `$reference`, where a single name is defined | Refer to the declared name. Still check its visibility in the destination. |
| An ordinary identifier in an expression slot | Preserve a resolved usage's target, exactly as for its `$reference`. Look up a fresh spelling at placement. |
| One of the declarations returned by a declaration query | Apply the same syntax-first rule. A list never selects a declaration implicitly. |

The [field](2026-12-22-project-phase1-calls.md#what-an-answer-holds) lives on project name views. Ordinary engine nodes and callback drafts carry no project fields. A scalar spelling is internal to its owning node. A construction can refer to a declaration before placement. Its reference contributes a usage only at an admitted occurrence.

Before admission, reading a symbolic slot returns the requested address. At admission, give each symbolic placement a project view carrying its role and target's `$reference`. The untyped query includes it at its logical slot. It can supply the target for either identity predicate before printing. Two references in a list give two occurrences with equal addresses. Keep their positions private. A symbolic occurrence has `$type === undefined` and `$text() === undefined`. Narrow to a concrete kind before using grammar accessors. Printing leaves the symbolic view unchanged.

| Construction | Meaning | Examples after materialization |
| --- | --- | --- |
| `model.$reference` in a type annotation | Type usage | `Model`, `types.Model` |
| `model.$reference` in a class base | Value usage in TypeScript | `Model`, `T.Model` |
| `field.$reference` in the member slot of an access with a receiver | Member of that object | `object.a` |
| `project.call(fn, args)` | Call using `fn.$reference` | `bar(1)` |
| `project.construct(cls, args)` | Instance form using `cls.$reference` | TypeScript `new Foo(1)`, Python `Foo(1)`, Rust `Foo { a: 1 }` |

The call and construction helpers explicitly request a target. Accept a compatible address or a project node identifying one and run the same target checks as the direct builder. An instance member needs a receiver. Check its own references and report any guarantee that would need type inference or knowledge of the implementation that runs.

Read the instance form from the declaration path. Examples are `expression.call.construct`, `expression.call` and `expression.collection.struct`. Refuse an unsupported form. Check known positional counts with defaults, variadics and overloads. Accept a count admitted by any signature. Check required and unknown named fields for struct forms. A registration without signatures gives no arity guarantee. Check what is known at construction, what depends on placement at admission, and what depends on output only at printing.

### Typed references

`RefTo<K>` is the opaque type of the project address for a target of declaration kind `K`. An address is neither a node nor a public record of binding details. The same function can print as `load`, `read` or `io.load`. Distinct declarations can have the same spelling and kind. Only the project issues addresses.

Given a function declaration construction `load`, a portable project can use the reference in an ordinary call slot.

```ts
const direct = project.build.expression.call({ callee: load.$reference, arguments: [] })
const shorthand = project.call(load, [])
```

Infer the specific target from `load`. In a generic grammar `G`, `load.$reference` can be passed wherever `RefTo<V.Declaration.Function.Any<G>>` is accepted. Reading back the callee of that construction should preserve the supplied reference type. Both calls use the same slot checks and report the same count diagnostic if the function requires an argument.

**The [vocabulary slot type](2026-09-13-bindings-and-vocabulary-design.md#declarations-and-reference-bearing-slots) owns the alternatives.** A general call can have a function reference, a reference to a variable or parameter holding a value, or an expression such as the inner call in `getHandler()()`. A call through a parameter targets the parameter binding. It gives no proof about which function will run. Narrow on the actual form and target evidence. A macro call, for example, accepts a macro reference in its `callee` slot. It cannot take the value reference above.

The vocabulary declares `Slot<G, P, M, Syntax, Target>` with a bare declaration kind-set as `Target`. Preserve ordinary syntax. For nonempty targets only, the project input also accepts `RefTo<Target>` and project nodes that can supply a compatible address. Project construction reads return syntax when syntax wins and an address when a reference was requested. Apply the rule per element before optionality and list wrapping. A copied expression remains syntax and carries its established targets separately from its grammar fields.

**Namespace belongs to the occurrence.** Infer it from the holding slot and active form, following transparent wrappers. Validate it against the selected binding. The same `model.$reference` can supply both occurrences of `Model` in `const item: Model = new Model()`. An operand of TypeScript’s `typeof` type query also looks up a value, even though the query itself is erased. Import and export forms can restrict or carry several namespaces. Preserve the local alias’s restrictions when following it to its target. A type-only import cannot supply a runtime constructor. Report missing context if the usage cannot be classified.

**Passing and storage.** Define `RefTo<K>` with a private brand in `@sittir/types`. Preserve the kind parameter. A registration by name alone supplies no precise kind or signature. Require evidence before narrowing it. Intern each address within its project and keep the native target key private. A symbolic slot stores the address and the project records the required namespace at the placement. Store no borrowed view, path or declaration subtree in a reference.

Validate ownership, availability, target kind, slot role and namespace even for untyped callers. Reject a foreign or forged address, a retired target, a stale occurrence or a closed project. Equality on JavaScript values cannot validate lifetime. A saved value after disposal can still compare equal to itself, but no project operation accepts it. Never reuse a retired address for a new target. Recheck placements before printing. Materialize only grammar-admitted syntax through ordinary builders. No address reaches the concrete renderer or release walk.

### Ownership

Reuse the generated data constructors, admission rules and normalization that serve [scoped builders](2026-12-16-textref-rendered-text-design.md#generated-builders-and-internal-binding). The project has its own lifetime. A callback’s `DraftSession` still ends on every exit. Never store a draft token, extracted callback builder, lazy read or arena address as a project construction.

Capture input lists and configuration by value. Import concrete inputs into project-owned values while they are live, preserving syntax, comments and reusable bytes under normal copy rules. A donor’s later edit or release must leave the project unchanged. Reject expired inputs and values from another project. The resolver holds occurrence facts only. Registering a name never keeps a caller’s tree alive. The project owns admitted roots independently of the caller’s temporary engine scope. Expose borrowed project views. Only a live project parse has the input read capabilities. A copied placement inherits no query, position, snapshot or diagnostic state.

Keep an abandoned construction collectible. Retain what an admitted root needs. At materialization each concrete placement owns its structure and TextRef descriptors. Only immutable backing bytes may be shared. A short-lived disposal scope owns all temporary builds, edits, renders and verification parses for an output attempt. Close it on success and on every failure. Preserve the user’s outer scope.

## Printing

`project.print(outputs)` returns an ordered, read-only map from output path to text. `outputs` maps paths to ordered lists of admitted top-level contributions. It has nothing to do with the `layout` option group, which sets indent, newline and line width. For an explicit import alias, a destination may instead supply `{ roots, aliases }`, with the same ordered roots and a list of `{ target: model, local: 'Base' }` entries. As with `call` and `construct`, accept a compatible project declaration, resolved usage or explicit address. Normalize to the live symbol before checking duplicate or conflicting requests. A node and its `$reference` request the same target. Output paths refer to the project directory when one is present. They can be entirely virtual. A previously admitted input has its origin as the default destination when available. Generated roots and anonymous inputs need an explicit destination if no default exists. No output path is required by the resolver.

1. **Collect all of `outputs`.** Normalize output paths. Reject duplicate destinations, foreign roots, missing contributions and accidental duplicate placement of a top-level declaration. Validate required language boundaries and ordering. Fix the destination of every participating declaration before processing any usage, including mutually referring roots. Preserve source-backed inputs by default. A separate analysis contribution in a nested scope has no concrete enclosing slot. Refuse an output that would drop it or hoist it. To print nested syntax, build it inside its enclosing tree before admission.
2. **Read the established targets.** Visit surviving usages and their namespace roles in logical context. Follow valid merge redirects. Read the targets fixed on admission, including those of concrete names. Treat visibility checks as tests of a proposed spelling. Collect existing imports and exports, including aliases and type-only forms, before choosing new ones. A discarded request needs nothing.
3. **Plan names and access together.** Use the rules below. Combine requirements for the same destination and binding across all occurrences. Check reference sites, including nested scopes, before admitting a name. An unrelated local with the same spelling elsewhere is harmless. Report a captured usage and both relevant declaration sites.
4. **Materialize concrete syntax.** Use the grammar’s generated builders for each chosen form, import and export. Build the required output roots and wrappers. Reuse compatible existing syntax and preserve authored comments. Keep a temporary correspondence from logical sites to their concrete occurrences through wrapper insertion, list changes and import aliases. A single logical binding can gain a local import binding in several outputs.
5. **Render and verify the batch.** Render through the ordinary engine. Parse the output and compare its structure with the materialized syntax, reporting the first differing route. Verify preserved bytes and comments for transforms. Analyze all candidate outputs together with the same project resolver rules in isolated temporary state, including the relevant unchanged dependencies. Follow generated aliases to their targets. Compare declaration sites and references by the recorded correspondence, never by equal spelling or coincident numeric IDs. Reject capture, an unintended change to an existing usage, an unsupported required relationship or a lost site. An unrelated unresolved source usage cannot count as proof of success.
6. **Return the checked text.** On any failure, release temporary owners and report the affected destination, occurrence and reason. No output from a failed batch is available for saving. Printing leaves the logical program, user choices, original input and other `outputs` unchanged.

### Choosing the spelling

The logical binding is fixed before these rules run. An optional `local` constraint in `outputs` requests an import alias for a particular destination and binding. Two destinations may choose different aliases for one target. Apply the constraint only to surviving usages. For each destination, try the applicable forms in order, subject to that request and each usage’s namespace.

1. Use the visible local name, or a legal qualification through its enclosing namespace, module or package. A function-local declaration cannot be reached from outside that function merely because it is unique.
2. Reuse a compatible named import and its actual local alias.
3. Reuse a compatible whole-module import and qualify the name through it.
4. Ask the module adapter for a legal path and the language’s import form. Create the minimum required import and, where permitted, export. An explicit `local` selects the requested import alias when the language permits it. If the request conflicts, refuse it. Never invent a suffix.

The adapter answers both how a destination can reach a target and what a printed import actually resolves to. A relative TypeScript import might spell `types.ts` as `./types.js`. Package roots, extensions, crate paths and equivalent configuration belong to the adapter. A caller’s path override must pass the same reverse check. Generated imports must preserve the binding of each pre-existing usage. If access is uncertain, explain why.

A generated top-level declaration whose visibility was left to the project may receive the least visibility required for the selected arrangement. Keep an explicit visibility choice, authored exports and existing public names. Refuse `outputs` requiring promotion of a private, inaccessible or unknown declaration. A parsed declaration without an export remains subject to its original visibility. A language that cannot express a split without changing the program’s permitted scope relationships must reject it.

Combine compatible names in order of first occurrence. A TypeScript runtime usage requires a value-capable import. Track runtime requirements separately from lookup namespace. Add `import type` only when every usage of the proposed import permits it. Never use a type-only alias in a runtime expression. Keep existing imports in place and extend a compatible import when possible. Otherwise insert after the last import, or after the opening license, directives, docstring, inner attributes and module comments when there is no import. Preserve each first statement’s own leading comments. Leave unrelated imports alone.

## Edits, staged changes and saving

The five [node operations](2026-10-02-node-query-traversal-modification-api-design.md#edits-at-an-occurrence) are the same on project syntax. The owner determines publication. A standalone edit on a project node enters a private project candidate. [Query `forEach`](2026-10-02-node-query-traversal-modification-api-design.md#batched-iteration) runs each callback immediately and groups its writes automatically. Use `project.transaction(fn)` to group multiple queries and direct edits, including across contributions. The edit methods, `forEach` and `transaction` return `void`. A project edit is visible in memory on successful outer exit. Saving remains explicit.

```ts
// A simple fixture with one named class and direct references in scripts.
const model = project.$query(ts.kinds.ClassDeclaration)
  .where(p => p.name.eq('Model')).find()!
project.transaction(() => {
  model.$update(d => { d.name = 'Entity' })
  project.$query(ts.kinds.Identifier)
    .where(p => p.isReferenceTo(model))
    .forEach(id => id.$update(d => { d.text = 'Entity' }))
})
```

This spells out the writes for this fixture only. Use the [rename helper](2026-12-10-portable-transforms-design.md#rename) when aliases, shorthand keys or capture checks require more than direct token edits.

- **Original reads.** Freeze the logical input for the outer scope, including earlier successful unsaved edits. All ordinary navigation, queries, field reads and nested iterations see that input. Only an active draft sees its own writes. Nested scopes in this project join. No intermediate rebind or invalidation occurs. Finish one outer operation and reacquire nodes before selecting on its results.
- **Scope.** Allow synchronous edits on current occurrences. Reject asynchronous callbacks, thenables, reentrant writes through an active draft and attempts to admit, discard or save during a batch. Reject generators as well. An escaping callback exception or a refused operation aborts the entire batch. A nested failure remains fatal if caught. External JavaScript effects are outside rollback. Independent owners do not join by accident.
- **Prepare.** Use the [query composition rules](2026-10-02-node-query-traversal-modification-api-design.md#batched-iteration) for direct and iterated edits. Apply the captured changes through one ordinary root update per changed private concrete owner. Preserve distinct placements and established targets. Never replay user callbacks or commit a live root ahead of project validation. Keep symbolic values in the project until materialization. An unspelled target cannot be edited as a concrete token. Preserve declaration identity through an in-place name edit with validated correspondence. A deliberate replacement creates a new occurrence.
- **Publish in memory.** Validate all affected roots, scopes, dependent references and obligations known at their current placements together using the identity rules above. Retire lost roles and retain their diagnostics. Never rebind an established reference by spelling. Publish staged roots, addresses, reverse entries, diagnostics and cache invalidations together. Revoke changed owners' borrows only at successful publication. Reacquire changed sites from the project. A failed or read-only batch leaves prior staging, tokens, views and disk intact. Commit no caller-owned tree in anticipation of a later check.

A failed candidate check aborts the transaction. After publication, [output checks](2026-12-10-portable-transforms-design.md#writing-back) apply to the requested arrangement, including the default. A binding or byte mismatch rejects the whole request before any file is written. It preserves the staged program and its current views. Expired views stay expired. A failed save rolls back the write attempt and cannot acknowledge any of its changes as saved.

- `project.print(outputs)` is a preview of the whole output. `staged(outputs)`, `diff(outputs)` and `files(outputs)` expose the changed paths, changes and changed text. They and `save(outputs)` use the same materialization and checks. Each accepts the default arrangement where fully specified. A previous preview never chooses a later call’s `outputs`.
- `discard()` releases unsaved changes and restores the last accepted baseline and its names. Successful save advances the baseline. A preview alone does neither. A later change to a root, a dependency, output options or `outputs` invalidates any affected cached output. Recompute if validity cannot be proved.
- Before writing, check the complete batch, promised declarations and disk baselines. Refuse a changed on-disk input or a new destination already occupied. Create new files exclusively. Do not infer deletion of old files from an alternate preview.
- Run each file interceptor once per write attempt. A skip or refusal aborts the batch. On failure restore this attempt’s earlier writes in reverse order without invoking interceptors again. Remove only files this attempt created. Report any recovery failure with the affected paths. This is a rollback guarantee under ordinary I/O failures. There is no crash journal or guarantee of isolation from another process.

## Scope and verification

The first supported languages are TypeScript, Python and Rust as their vocabulary facts permit. Go and Java follow conformance. C#, regex and scm wait for bindings. A project uses one language. Cross-language lookup, inferred types, runtime import-cycle safety, automatic import cleanup, file watching and arbitrary source reorganization are outside this design. Resolving a cyclic graph does not prove its initialization order safe.

- Verify pre-print resolution, then print together, apart and together again in both storages. Test mixed type and value usages, explicit aliases, capture, public and private declarations, a missing promise, mutual references and refused `outputs`. Compare printed targets against logical targets and the language server where available.
- Validate programs with no `outputs` consisting of one parsed source, several disconnected scopes and several contributions to one scope. Test two projects per engine, independent disposal, removed and replaced declarations, abandoned builders and copied placements. Keep owner and read counts bounded on repeated failure.
- Require atomic save tests for skips, write failures and disk changes. Compare a pinned emitter’s output byte for byte before and after adopting project printing.
- Measure collection, lookup, construction, import planning, materialization, render, verification and temporary storage separately. Check ordinary engine costs against the same TextRef revision. The paired run covers parse, build and render. Measure queries locally on built packages.

## Phases

1. **Project and lexical resolution.** Census the vocabulary first. Open an in-memory project, bind concrete names on admission and expose opaque addresses and semantic predicates through the shared query API. Require no output path or disk access.
2. **Program construction and printing.** Add project builders, symbolic references, explicit registrations, checked materialization and all-or-none save. These phases share the [first implementation plan](../plans/2026-12-22-project-context.md).
3. **[Existing projects](../plans/2026-12-22-project-modules.md).** Integrate node edits, batched iteration and explicit transactions on in-memory contributions. Add sources, configured environments, module relationships and import targets. Phase 1 has no host configuration. Report `missing-context` for host names requiring that evidence. Disk reads require engine read support. Private editing requires the TextRef owner protocol.
4. **[Portable transforms](../plans/2026-12-22-portable-transforms.md).** Stage transformations on the same project. No additional resolver or file-level transaction is introduced.

## Decisions replaced and retained

This revision retires the original file-scoped `ProjectFile` callback, `file.written`, `file.reference`, `file.call` and `file.construct`. It supersedes the earlier choice to determine spelling on request, registration only after parsing a finished output, and the interim check that rejected every homonym at any depth. The resolver’s former file and project tiers now describe increasing coverage inside a single project. No standalone resolution or semantic file is introduced.

This revision also replaces the dedicated name lookups, usage wrappers, root-update method and public transform runner with project queries, node edits and transactions. No separate node collection, selection draft or public resolver is required. Preserve the fifth vocabulary slot parameter for bare target kinds, project-only reference inputs, legal merge and copy rules, aliases, per-language projects, argument checks, git ignores and rollback.
