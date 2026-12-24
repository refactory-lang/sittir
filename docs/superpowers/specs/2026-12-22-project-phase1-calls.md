# Projects, Phase 1 · Queries by example

**Status · Phase 1 design, revised 2026-12-23.** The [project design](2026-12-22-project-context-design.md) and [first plan](../plans/2026-12-22-project-context.md) use these examples as acceptance cases. Implementation is pending.

An occurrence query yields the selected nodes directly. A declaration and its resolved references share one opaque `$reference`. The role of the selected node determines which namespaces a question concerns. All examples use the planned [native query API](2026-10-02-node-query-traversal-modification-api-design.md) and assume fresh fixtures unless a snippet continues the preceding one.

**An established reference never changes targets.** A later declaration may settle a previously unresolved name. A rename preserves identity. A new declaration with the same spelling cannot take over an existing reference.

## The calls

| Call or field | What it gives |
| --- | --- |
| `engine.openProject()` | A project in the engine's language. `using` closes it, and closing the engine closes its projects. An engine can have several. |
| `project.parse(source, options?)` | A live project root with the engine's syntax and diagnostics. Eligible declarations, name sites and usages carry `$reference`. Accepts the engine's parse options and `in`. |
| `project.parse([a, b], options?)` | Admit several source strings atomically. Return live, queryable roots in input order, each with its own diagnostics. |
| `project.add(node, { in? })`, `project.add([a, b], { in? })` | A project-owned copy of the same grammar kind, or copies in input order. A batch is admitted whole or not at all. |
| `node.$reference` | A read-only data field containing one project address, or `undefined` at an unresolved name. |
| `a.$reference === b.$reference` | Whether two current nodes with **defined** addresses refer to the same target. |
| `project.$query()` | One lazy sequence of all admitted occurrences, including each contribution's root. |
| `project.$query(K)` | The same sequence narrowed by `ofType(K)`. |
| `root.$query()`, `root.$query(K)` | Descendants of a live structured root, excluding itself. Retain named slot views and explicit traversal. |
| `node.$unresolved` | Diagnostic data on an unsettled project name. Read the reason and known candidates here. |

Use `where` with the existing recorder. The following are conditions on `project.$query()`. Each result supports the same `find()`, `some()`, `count()`, `at(i)` and iteration as a node query. No search produces a wrapper or a new list API.

| Question | Condition |
| --- | --- |
| What declares a name? | `p => p.isDeclaration()` or `p => p.isDeclaration('Model')` |
| What declares this particular symbol? | `p => p.isDeclarationFor(model)` |
| Where are the references? | `p => p.isReference()` |
| Which references point here? | `p => p.isReferenceTo(model)` |
| Which references are settled? | `p => p.isResolved()` |
| Which references depend on outside bindings? | `p => p.isFreeIn(subtree)` |
| Which references lack an answer? | `p => p.isUnresolved()` |

- For the two identity predicates, supply a current declaration, its name or a resolved reference. A declaration alone contributes no reference. An occurrence with both roles can match both.
- For `parse` and `add`, `in` selects a scope opener or the project itself. Omitting it contributes to the outer scope. For `isDeclaration(name, { in: scope })` it selects direct membership. Omitting it searches all scopes.
- `inSubtree(root)` includes that occurrence and its actual descendants. The identity operand can be outside the selection. A starting reference inside it counts.
- The default and strict engines have `openProject`. The portable engine gets it when it can parse and build. Ordinary engine nodes and drafts have no project fields.

The resolver stays inside the project. A spelling search can find several declarations even when only one is visible at a usage. The project records the selected target on admission. Reading the field performs no lookup. Checking a proposed spelling for capture belongs to the resolver and the transform or printer considering the change.

## Where names are visible

A root is one contribution of syntax. [Scopes](2026-12-22-project-context-design.md#roots-and-scopes) determine what its names mean. A function or module can introduce a scope inside a root, while several roots can contribute to one scope. The project never invents a scope solely because `parse` or `add` was called again.

| Operation | Where it looks or places syntax |
| --- | --- |
| `parse(source)` or `add(node)` | Start in the project’s outer scope. Preserve any scopes introduced by the syntax. |
| `parse(source, { in: block })` or `add(node, { in: block })` | Append to the selected scope for analysis, after prior contributions. The original block’s syntax and rendered text stay unchanged. |
| `p.isDeclaration(name)` | All scopes, including hidden and shadowed declarations. |
| `p.isDeclaration(name, { in: project })` | Declarations directly in the outer scope. |
| `p.isDeclaration(name, { in: opener })` | Declarations directly in the selected scope, after destination rules. |
| `name.$reference` | The result of binding this occurrence under its visibility rules, including enclosing scopes and permitted imports. |
| `p.isReferenceTo(node).and(p.inSubtree(root))` | References inside this syntax, even if the root opens no scope. |

For TypeScript in Phase 1, unmarked scripts share the outer scope. A complete input admitted there with an explicit top-level import or export opens a module scope. Its root can select that scope because the syntax makes it a module. A transparent script root cannot select a scope. Pass the existing module as `in` to append a fragment to it.

```ts
using typescriptEngine = await typescript.createEngine();
using modules = typescriptEngine.openProject();
const [left, right] = modules.parse([
    'export function helper() {}',
    'export function helper() {}',
]);

modules.$query().where(p => p.isDeclaration('helper')).count() // 2
modules.$query().where(p => p.isDeclaration('helper', { in: modules })).count() // 0
const functionKind = typescriptEngine.kinds.FunctionDeclaration
const lhs = left.$query(functionKind).find()!
const rhs = right.$query(functionKind).find()!
lhs.$reference === rhs.$reference // false

const fragment = modules.parse('helper()', { in: left })
const leftRefs = modules.$query().where(p => p.isReferenceTo(lhs))
leftRefs.count() // 1
modules.$query().where(p => p.isReferenceTo(rhs)).count() // 0
leftRefs.where(p => p.inSubtree(left)).count() // 0
leftRefs.where(p => p.inSubtree(fragment)).count() // 1
```

The local declarations are known without paths. Which module an import specifier reaches can still require additional context. A name visible only in one module never becomes a fallback for another because it is unique. The appended call belongs to the left module for resolution but keeps its own syntax root. A query on `left` sees the original tree. The same subtree boundary applies to `p.isFreeIn(left)` and `p.isUnresolved().and(p.inSubtree(left))`.

A source array shares the parse options and enclosing scope. A tuple of source strings gives a read-only tuple of the same length. The project collects every contribution before binding any of its new names. Each source retains its own syntax boundaries and live read. If one source fails under `errors: 'throw'`, the project admits none of them.

## Examples

Use a kind when the form is known and a predicate when the answer depends on binding. These are separate questions even when both happen to select the same class.

### One name, three variables (Rust)

```rust
fn consume(value: i32) {}

fn main() {
    let x = 1;
    let x = x + 1;
    {
        let x = x * 2;
        consume(x);
    }
    consume(x);
}
```

```ts
using rs = await rust.createEngine();
using project = rs.openProject();

const root = project.parse(source);
const xs = root.$query(rs.kinds.Identifier).where('x')
const [first, second, , inner, , , last] = xs
```

The query finds seven places spelled `x`. Destructuring visits the lazy view once. Each letter below represents a distinct address.

| `let x = 1` | `let x = …` | `x + 1` | inner `let x = …` | `x * 2` | inner `consume(x)` | last `consume(x)` |
| --- | --- | --- | --- | --- | --- | --- |
| a | b | a | c | b | c | b |

```ts
project.$query().where(p => p.isDeclaration('x')).count() // 3
const target = last!.$reference;
if (target === undefined) throw new Error('Expected a resolved x');
target === second!.$reference; // true
target === first!.$reference; // false
target === inner!.$reference; // false
project.$query().where(p => p.isReferenceTo(second!)).count() // 2
root.$query().where(p => p.isReferenceTo(last!)).count() // 2
```

Both calls find the read in `x * 2` and the last call's argument. The second declaration itself contributes no usage.

### Finding declarations from a node

A spelling test finds three declarations of `x`. Starting at the last argument selects just the second binding. Its declaring node and its name both lead to the same symbol.

```ts
const declarations = project.$query().where(p => p.isDeclarationFor(last!))
declarations.count() // 1, the second let
const declaration = declarations.find()!
declaration.$reference === second!.$reference // true
project.$query().where(p => p.isDeclarationFor(second!)).count() // 1
project.$query().where(p => p.isReferenceTo(declaration)).count() // 2
```

Include the starting declaration and all contributing sites in the selected roles. An overload or merged interface can give several hits. A built-in without a declaration gives none. An imported name leads to its local alias. Use `.some()` on the reference query to check whether a pure declaration has uses. Neither operation chooses a preferred implementation.

### A closure, and a name nothing declares (Python)

```python
def outer(limit):
    def within(value):
        return value + total < limit

    total = 0
    return report(within)
```

```ts
using py = await python.createEngine();
using project = py.openProject();

const root = project.parse(source);
const within = root.$query(py.kinds.FunctionDefinition).at(1)!
const free = project.$query(py.kinds.Identifier).where(p => p.isFreeIn(within))
const missing = project.$query(py.kinds.Identifier).where(p => p.isUnresolved())
const dependencies = [...free.map(id => id.$text())] // ['total', 'limit']
const reasons = [...missing.map(id => [id.$text(), id.$unresolved!.reason])]
// [['report', 'undeclared']]
```

`total` is found although it's assigned after the function that reads it.

### Imports in two contributions (Python)

```ts
using imports = py.openProject();
imports.parse('import math');
const second = imports.parse('result = math');
const math = second.$query(py.kinds.Identifier).where('math').find()!
const local = imports.$query().where(p => p.isDeclaration('math', { in: imports })).find()!
math.$reference === local.$reference // true
imports.$query().where(p => p.isReferenceTo(math)).count() // 1
```

Parsing the two lines together gives the same relationship between the local declaration and its usage. The local import is known even while its module target lacks context. Each language decides where its imports are visible. A later choice to print the contributions separately must preserve that relationship or fail.

### Two roots, and a function inside another (TypeScript)

```ts
using ts = await typescript.createEngine();
using project = ts.openProject();

project.parse('class Model {}');
const service = project.parse('class Service extends Model {}');
const base = service.$query(ts.kinds.Identifier).where('Model').find()!
const model = project.$query(ts.kinds.ClassDeclaration)
  .where(p => p.name.eq('Model')).find()!
base.$reference === model.$reference // true
project.$query().where(p => p.isDeclaration('Model')).count() // 1
service.$query().where(p => p.isReferenceTo(model)).count() // 1
```

```ts
const root = project.parse('function outer() {\n\tfunction helper() {}\n\thelper();\n}\nhelper();\n');
const [outer, helper] = root.$query(ts.kinds.FunctionDeclaration)
const uses = project.$query().where(p => p.isReferenceTo(helper!))
uses.count() // 1 inside outer
const unknown = project.$query(ts.kinds.Identifier).where(p => p.isUnresolved()).find()!
unknown.$text() // 'helper' outside outer
unknown.$unresolved!.reason // 'undeclared'

project.parse('helper()', { in: outer!.body() })
uses.count() // 2 across contributions. The target declaration is unchanged.
uses.where(p => p.inSubtree(root)).count() // 1 in the original tree
```

### A declaration added later (TypeScript)

```ts
const calls = project.parse('later();');
const callee = () => calls.$query(ts.kinds.Identifier).find()!
const before = callee();
before.$reference; // undefined
const issue = project.$query()
  .where(p => p.inSubtree(before).and(p.isUnresolved())).find()!.$unresolved!
issue.reason // 'undeclared'

project.parse('function later() {}');
const current = callee();
before.$equals(current); // true, the same syntax occurrence
current.$reference === project.$query().where(p => p.isDeclaration('later')).find()!.$reference // true
project.$query().where(p => p.isReferenceTo(current)).count() // 1
calls.$query().where(p => p.isUnresolved()).count() // 0
before.$reference // still undefined
issue.reason // still 'undeclared'
```

The first admission had no target to preserve. The second settles the spelling and refreshes the index. Obtain a fresh view by navigating or querying again from the same live root. The saved node and diagnostic retain their old data. `$equals` compares the unchanged syntax occurrence. It says nothing about the currency of its semantic fields. `project.$query().where(p => p.isReferenceTo(before)).count()` now rejects the stale input. If the second input instead declared `export function later() {}` in its own module, the script would still have no visible `later`.

### Two namespaces at one usage (TypeScript)

```ts
const shapeRoot = project.parse(`
    const Shape = 1;
    type Shape = string;
    const label: Shape = '';
    const size = Shape;
    export { Shape };
`);
const value = project.$query()
  .where(p => p.isDeclaration('Shape', { in: shapeRoot, namespace: 'value' })).find()!
const type = project.$query()
  .where(p => p.isDeclaration('Shape', { in: shapeRoot, namespace: 'type' })).find()!
value.$reference === type.$reference // true, both defined
const typeRefs = project.$query().where(p => p.isReferenceTo(type))
typeRefs.count() // 2, the annotation and the export
project.$query().where(p => p.isReferenceTo(value)).count() // 2
const exported = typeRefs.at(-1)!
project.$query().where(p => p.isReferenceTo(exported)).count() // 3, export once
project.$query().where(p => p.isDeclarationFor(exported)).count() // 2
project.$query().where(p => p.isDeclarationFor(type)).count() // 1
```

TypeScript combines the constant and type into one symbol. Their declaration nodes share an address. The starting node's role chooses the type side, value side or both. The export spans both, so the search takes their union and counts each occurrence once. Address equality alone cannot select a side. `export type { Shape }` selects only the type.

- A single `class Shape {}` contributes one declaration covering both namespaces. Each side includes a shared export once.
- A collision **within** a namespace gives `ambiguous`. An unsettled required namespace prevents a partial success. Keep known candidates for diagnostics. An unrestricted export of a value alone needs no separate type declaration.
- A declaration introducing different names requires selecting the particular name node first.

### Reads and writes

```ts
using totals = py.openProject()
totals.parse('total = 0; total = 5; total += 1; log(total)')
const bindings = totals.$query().where(p => p.isDeclaration('total'))
bindings.count() // 3 sites supporting one Python binding
const target = bindings.find()!
totals.$query().where(p => p.isReferenceTo(target)).count() // 4
totals.$query().where(p =>
  p.isDeclarationFor(target).or(p.isReferenceTo(target))
).count() // 4 distinct occurrences
```

For TypeScript `let total = 0; total = 5; total += 1; log(total)` the corresponding counts are one declaration, three references and four distinct occurrences. The three Python assignment targets have both roles. Classifying the expression as an assignment alone cannot answer whether it binds a name.

Both languages can distinguish a simple write, a compound read and write, and a read in the call when the [relevant feature](2026-09-13-bindings-and-vocabulary-design.md#semantic-predicates) supplies that evidence. The base API requires no read/write flags. In Python's `total = 0` followed by `for item in items: total = item`, the loop depends on `total` because its binding also has an outside declaration. The same holds for `+=`.

### Adding a node the engine already has

```ts
const parsed = ts.parse('class Copied {}');
const decl = parsed.$query(ts.kinds.ClassDeclaration).find()!
const kept = project.add(decl);
const copy = project.$query().where(p => p.isDeclaration('Copied')).find()!
kept.$reference === copy.$reference // true
project.$query().where(p => p.inSubtree(kept).and(p.isDeclaration())).count() // 1, itself
```

`kept` belongs to the project even after the donor is released. Its accessors and reference work without the donor's [live read](2026-12-16-textref-rendered-text-design.md#verdict). A structural copy inherits no node query, snapshot, diagnostic or position capability. The project can still select the placement itself. Use `project.parse` for a project-owned live read.

When `project.add` copies a node from the same project, each resolved name keeps its target, even deep in the copied syntax. A copied function refers to its own copied parameter. References to declarations outside the copy still point out. Names with no previous target bind at the destination. A retired target stays retired. The [copy rules](2026-12-22-project-context-design.md#copying-project-syntax) also govern builder slots.

## What an answer holds

```ts
// K ranges over the grammar's declaration kinds. Only the project can issue an address.
declare const kind: unique symbol;
interface RefTo<K extends DeclarationKind = DeclarationKind> {
    readonly [kind]: K;
}

// Project query hits are the nodes themselves. This is their diagnostic data.
interface UnresolvedName {
    readonly reason: Reason
    readonly name: string
    readonly candidates: readonly Node[]
    readonly module?: string
    readonly cause?: Node
}
```

On a mixed project view, type `$reference` and `$unresolved` as possibly absent. Narrow by kind for syntax-specific fields. A declaration of one name carries `RefTo<K>`. At a potentially unresolved reference the type is `RefTo<K> | undefined`. Each address is plain data on the eligible project view. Read `node.$unresolved` for an unsettled occurrence's diagnostic. It is absent on a resolved name. The hit is the site. An arbitrary node lacking an address need not be a reference at all.

`Node` denotes a project-bound view. The native resolver can follow scalar fields internally. For Rust's `$x` in a macro, the caller uses the metavariable node even when its spelling contains a [scalar name](2026-09-17-token-interior-slots.md#where-it-applies). No synthetic identifier or public slot address is needed.

Phase 2 adds symbolic references before concrete syntax exists. An untyped project query can return such a placement. Its `$type` and `$text()` give `undefined` and its address is already known. Either identity predicate accepts it. Narrow to concrete syntax before using grammar accessors.

- **Equality.** A project interns addresses. Compare defined addresses on current views with `===`. They also work as keys in `Map` and `Set`. Two unresolved occurrences both holding `undefined` have no established identity to compare.
- **Admission.** Resolve new spellings and reconsider affected unresolved ones. Preserve established references. Publish new facts only on successful admission. An old view's field never changes. Reacquire a current node after its answer changes.
- **Lifetime.** A reference follows the same declaration through a rename. If a new declaration shadows it, print a legal spelling that preserves the intended target or refuse capture. Removing the last declaration for a role retires that role. The address survives while any role remains. On a fresh view of an affected usage, `$reference` is then `undefined` and `$unresolved.reason` reports `retired-target`. Never retry it as a spelling, even after a same-named declaration appears. An explicit replacement introduces a new occurrence.
- **Order and snapshots.** Project queries are lazy. Each terminal rechecks operands and observes the current project outside a batch. Spread to save membership. A saved view can become stale.
- **Names the language supplies.** Python's `print` and ECMAScript's `String` have addresses even with no local declaration. Search from a resolved usage to find their references. Declaration queries and diagnostic candidates contain only actual declaration nodes, so targets without declarations contribute no entries. Host names such as `console`, `document` and `process` without visible declarations yield `missing-context` in Phase 1.
- **Imports.** A local import alias has its own address. Its local usages can be known before the project has evidence for linking to an external declaration. A language can give imports narrower visibility than the surrounding package.

### What happens when declarations merge

In a fresh TypeScript project, parse `interface Model {}` twice in the same scope. The second declaration shares the first one's admitted address. Save `[...project.$query().where(p => p.isDeclaration('Model'))]` before the second admission. That array keeps one element. A fresh `isDeclarationFor` query starting at either current declaration returns both.

Phase 2 adds the case where both declarations were built in advance. Given independent project constructions `a` and `b` of those interfaces in a fresh project, the two provisional addresses differ. The first declaration in input order supplies the address, just as it would in two successive admissions.

```ts
const ra = a.$reference;
const rb = b.$reference;
ra === rb; // false
const [left, right] = project.add([a, b]);
left!.$reference === right!.$reference; // true
left!.$reference === ra; // true
right!.$reference === rb; // false
a.$reference === ra; // true
b.$reference === rb; // true, the saved input still works
```

Reversing the batch in a fresh project selects the other address. A legal merge always reuses an existing admitted address when available. The project accepts the other provisional address in compatible builder slots as an alias for the merged symbol while the target stays live and unambiguous. No JavaScript comparison or collection rewrites an old key. Use the admitted nodes for current comparisons. Failed admission publishes no aliases. The [project design](2026-12-22-project-context-design.md#identity-and-placement) also covers one construction placed in distinct scopes.

### The reasons

| Reason | The name | Example |
| --- | --- | --- |
| `undeclared` | is declared by nothing this place can see | `helper()` outside `outer` |
| `inaccessible` | is declared, and private to another place | Rust's `a::secret()` from outside `mod a` |
| `ambiguous` | fits competing bindings in the same namespace | `const x = 1; const x = 2; use(x)` |
| `dynamic` | depends on what happens when the program or a macro runs | `size` in `with (settings) { size; }`, `w` in `println!("{}", w)` |
| `member` | depends on the type or the function before it | `size` in `box.size`, `key` in `f(key=1)` |
| `missing-context` | needs unavailable module or environment facts | `load()` after `from m import *` |
| `retired-target` | referred to a target that has since been removed | A surviving call after removal of its function |
| `parse-error` | could be declared in a part that didn't parse | |
| `unclassified` | sits where the grammar's bindings give it no role, which is a gap to fix | |

Use `undeclared` only when the project has enough evidence to rule out other reasons. It describes this usage at the time of analysis. A proposed rename still needs checks for capture in both directions.

`candidates` contains known declaration nodes and can be incomplete. For the parameter `w`, a transform can look for its address among the candidates for the token in `println!("{}", w)`. An empty result cannot certify a rename. For example, `println!("{w}")` can capture the name inside an opaque string. [Rename](2026-12-10-portable-transforms-design.md#rename) must account for such regions.

## Rules for the less obvious cases

| Source | Answer |
| --- | --- |
| `const { a, b } = obj` | Select `a` or `b`. The whole declaration exposes no single reference. |
| TypeScript overloads, two interfaces of one name, JavaScript's `var x` twice | Separate declarations sharing an address |
| `export { a }`, `{ x }` | One export occurrence covering each applicable namespace, or a read of the local `x` in the shorthand |
| `A.f()` | `f`'s own address when `A` is a namespace, a module or an enum. Otherwise `member`. |
| Rust's `a::b::f` given whole | What `f` means. `a` and `b` resolve on their own. |
| `p.isFreeIn(loop)` for Python's `for item in items: total += item`, with `total = 0` above it | `items` and `total`. The loop declares `item` although its scope is the function. |
| Python's `global total` | A usage of the outer `total` that neither reads nor writes |
| `this`, and Rust's `self` | Keywords, so no binding predicate reports them. Python's `self` is a parameter like any other. |

- **`parse` with errors.** The root is added and its `$errors` lists them, as with `engine.parse`. With `errors: 'throw'` nothing is added.
- **What `add` takes.** A whole root, or anything the scope's own list takes, such as a statement. It keeps the code and its comments. The `$errors` of a parse stay with the original root, so parse in the project to keep those.
- **Where it goes.** After everything that's already in that scope.
- **`isDeclaration` with `in`.** Return each direct declaration node of the selected scope once. Two merged declarations both appear. One declaration spanning two namespaces appears once. A declaration from an enclosing scope can be visible without being a direct member.
- **Search and visibility.** `isDeclaration` selects sites, including shadowed ones. To know which one a particular usage denotes, read its `$reference`.
- **Namespaces.** `'value'` and `'type'` exist in every language, and the vocabulary census settles the rest. In Python both find the same declarations.
- **Spelling.** Names match as the language matches them, so Rust's `r#x` is `x`.

## What throws

An unsettled name gives a reason. Invalid operations throw an error naming the operation and the problem.

- a foreign, detached or expired node where a project occurrence or scope is required
- an address from another project, a retired or ambiguous address, or an address from a closed project
- a non-scope node given as `in` to `parse`, `add` or `isDeclaration`, a contribution the scope cannot accept, or another engine's node given to `add`
- a bare address or an unresolved, retired, stale or multi-name operand for `isDeclarationFor` or `isReferenceTo`. Report the reason when known. A valid target without matches gives a count of zero.
- a project predicate on detached syntax, an unsupported namespace or a predicate whose language feature is unavailable
- any call after the project is closed
- `openProject` for a grammar without bindings

## Editing after Phase 1

This acceptance case uses the later [project editing milestone](../plans/2026-12-22-project-modules.md#task-7--stage-private-updates-and-preserve-established-targets). It requires no files.

```ts
using edits = ts.openProject()
edits.parse(['function ping() {}', 'ping(); ping();'])
const ping = edits.$query(ts.kinds.FunctionDeclaration).where(p => p.name.eq('ping')).find()!
edits.transaction(() => {
    ping.$update(d => { d.name = 'pong' })
    edits.$query(ts.kinds.Identifier).where(p => p.isReferenceTo(ping)).forEach(id => {
        id.$update(d => { d.text = 'pong' })
        id.$text() // 'ping' in both callbacks
    })
    edits.$query().where(p => p.isDeclaration('ping')).count() // 1
})
edits.$query(ts.kinds.Identifier).where('pong').count() // 3
```

A single query's `forEach` already batches its edits. The explicit transaction groups the declaration write with both reference writes. Throw after the second reference to leave all three spellings and prior views unchanged. The example covers simple direct calls. The portable rename helper also checks aliases, opaque regions and capture.

## Left for later phases

- **Paths.** Phase 1 takes no source path. A logical scope can span contributions. Where separate modules need context that the project lacks, report it and defer linking and following import targets to the module phase.
- **Environment.** Supply host declarations through later project configuration. Once the configured environment rules a name out and no declaration is visible, report `undeclared`.
- **Line numbers.** Public name answers identify nodes. A tool reporting original positions needs the corresponding live read or saved coordinates.
- **Construction.** `project.build`, `register`, `call`, `construct` and `print` come in Phase 2. A fitting expression keeps its syntax and every established reference inside it. Passing a resolved identifier as `callee` preserves the same target as passing its `$reference`, even under shadowing. Printing must preserve the target or refuse. A class declaration cannot fill a base expression, so `extends: model` refers to the class. For a named expression that fits, pass its `$reference` to request just its name. Check namespace and target kind at each placement.
