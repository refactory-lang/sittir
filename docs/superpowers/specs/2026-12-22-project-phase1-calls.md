# Projects, Phase 1: the calls, by example

**Status · Phase 1 design, revised 2026-12-23.** The [project design](2026-12-22-project-context-design.md) and [first plan](../plans/2026-12-22-project-context.md) use these examples as acceptance cases. Implementation is pending.

A **usage** is a reference to a name at a specific place in the program. `project.findReferences` finds those occurrences. A declaration and each resolved usage carry the same opaque address in `$reference`. Compare the addresses directly.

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
| `project.find(name, { in?, namespace? })` | All matching declaration nodes, including separate declarations that share an address. |
| `project.findDeclarations(node)` | A read-only list of declaration nodes for the selected symbol and roles, including the starting declaration. |
| `project.findReferences(node, { in? })` | A `readonly Usage[]` for a declaration, declaration name or usage node. |
| `project.freeNames(node)` | A `readonly Usage[]` of references inside the subtree that depend on names declared outside it, including writes. |
| `project.unresolved(node?)` | Every unresolved usage, in the node or in the whole project, with its reason. |

- Pass a declaration, its name or a resolved usage to `findDeclarations` or `findReferences`. Its role tells the project which namespaces apply. A pure declaration contributes no usage. A declaration that also writes can have both roles.
- For `parse`, `add` and `find`, `in` selects a scope opener or the project itself for the outer scope. Without `in`, `parse` and `add` contribute to the outer scope and `find` searches every scope.
- For `findReferences`, `in` restricts results to that syntax node and its actual descendants. The starting node can be outside this subtree. Omit `in` to search all contributions. A call with a usage node includes the usage itself if it lies within the search.
- Use ordinary accessors and `engine.render` on concrete project nodes. A live parse also supports `$query()`. Navigation and query hits retain their placement in the project. Plain engine nodes and drafts have no `$reference`.
- The default and strict engines have `openProject`. The portable engine gets it when that engine can parse and build.

The resolver stays inside the project. A spelling search can find several declarations even when only one is visible at a usage. The project records the selected target on admission. Reading the field performs no lookup. Checking a proposed spelling for capture belongs to the resolver and the transform or printer considering the change.

## Where names are visible

A root is one contribution of syntax. [Scopes](2026-12-22-project-context-design.md#roots-and-scopes) determine what its names mean. A function or module can introduce a scope inside a root, while several roots can contribute to one scope. The project never invents a scope solely because `parse` or `add` was called again.

| Operation | Where it looks or places syntax |
| --- | --- |
| `parse(source)` or `add(node)` | Start in the project’s outer scope. Preserve any scopes introduced by the syntax. |
| `parse(source, { in: block })` or `add(node, { in: block })` | Append to the selected scope for analysis, after prior contributions. The original block’s syntax and rendered text stay unchanged. |
| `find(name)` | All scopes in the project, including hidden and shadowed declarations. |
| `find(name, { in: project })` | Declarations directly in the outer scope only. |
| `find(name, { in: opener })` | Declarations directly in that opening node's scope only. Declaration destination rules still apply. |
| `name.$reference` | The result of binding this occurrence under its visibility rules, including enclosing scopes and permitted imports. |
| `findReferences(node, { in: root })` | References within the selected syntax tree, even when the root opens no scope. |

For TypeScript in Phase 1, unmarked scripts share the outer scope. A complete input admitted there with an explicit top-level import or export opens a module scope. Its root can select that scope because the syntax makes it a module. A transparent script root cannot select a scope. Pass the existing module as `in` to append a fragment to it.

```ts
using typescriptEngine = await typescript.createEngine();
using modules = typescriptEngine.openProject();
const [left, right] = modules.parse([
    'export function helper() {}',
    'export function helper() {}',
]);

modules.find('helper').length; // 2
modules.find('helper', { in: modules }).length; // 0
const functionKind = typescriptEngine.kinds.FunctionDeclaration;
const lhs = left.$query().$descendants.ofType(functionKind).find()!;
const rhs = right.$query().$descendants.ofType(functionKind).find()!;
lhs.$reference === rhs.$reference; // false

const fragment = modules.parse('helper();', { in: left });
modules.findReferences(lhs).length; // 1
modules.findReferences(rhs).length; // 0
modules.findReferences(lhs, { in: left }).length; // 0
modules.findReferences(lhs, { in: fragment }).length; // 1
```

The local declarations are known without paths. Which module an import specifier reaches can still require additional context. A name visible only in one module never becomes a fallback for another because it is unique. The appended call belongs to the left module for resolution but keeps its own syntax root. A query on `left` sees the original tree. The same subtree boundary applies to `freeNames(left)` and `unresolved(left)`.

A source array shares the parse options and enclosing scope. A tuple of source strings gives a read-only tuple of the same length. The project collects every contribution before binding any of its new names. Each source retains its own syntax boundaries and live read. If one source fails under `errors: 'throw'`, the project admits none of them.

## Examples

The acceptance cases use the existing lazy query API. Selecting syntax by kind or spelling requires no intermediate array. The project answers questions about references through its own index.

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
const xs = root.$query().$descendants
    .ofType(rs.kinds.Identifier)
    .filter((id) => id.$text() === 'x');
const [first, second, , inner, , , last] = xs;
```

The query finds seven places spelled `x`. Destructuring reads the lazy view once. Once the native query shorthand ships, `root.$query(rs.kinds.Identifier).where('x')` selects the same seven places. Each letter below represents a distinct address.

| `let x = 1` | `let x = …` | `x + 1` | inner `let x = …` | `x * 2` | inner `consume(x)` | last `consume(x)` |
| --- | --- | --- | --- | --- | --- | --- |
| a | b | a | c | b | c | b |

```ts
project.find('x').length; // 3 declarations
const target = last!.$reference;
if (target === undefined) throw new Error('Expected a resolved x');
target === second!.$reference; // true
target === first!.$reference; // false
target === inner!.$reference; // false
project.findReferences(second!).length; // 2
project.findReferences(last!, { in: root }).length; // 2
```

Both calls find the read in `x * 2` and the last call's argument. The second declaration itself contributes no usage.

### Finding declarations from a node

Keep `find(name)` for spelling searches. `findDeclarations(node)` follows the symbol and role recorded on the node. In the Rust example either the last argument or the second declaration leads to the same result.

```ts
const declarations = project.findDeclarations(last!);
declarations.length; // 1, the second let
declarations[0]!.$reference === second!.$reference; // true
project.findDeclarations(second!).length; // 1, the second let itself
project.findReferences(declarations[0]!).length; // 2
```

Pass a declaration, its name, a resolved usage or the `at` from a search result. Return every contributing declaration for the selected roles in contribution and traversal order, once per site. Starting at any overload or merged interface declaration includes that declaration and its peers. A built-in with no declaration in the project gives an empty list. An import usage leads to its local alias. Reject a string, bare address or unresolved usage.

`project.findReferences(decl).length === 0` still tests whether the declaration has no usages. A declaration that also writes can occur in both lists. Phase 1 returns the full set of sites. Reserve `findDefinition` for a later decision about choosing a defining implementation.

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
const within = root.$query().$descendants.ofType(py.kinds.FunctionDefinition).at(1)!;

project.freeNames(within).map(({ at }) => at.$text()); // ['total', 'limit']
project.unresolved().map(({ name, reason }) => `${name}: ${reason}`); // ['report: undeclared']
```

`total` is found although it's assigned after the function that reads it.

### Imports in two contributions (Python)

```ts
using imports = py.openProject();
imports.parse('import math');
const second = imports.parse('result = math');
const math = second.$query().$descendants.ofType(py.kinds.Identifier)
    .find((id) => id.$text() === 'math')!;
const [local] = imports.find('math', { in: imports });
math.$reference === local!.$reference; // true
imports.findReferences(math).length; // 1
```

Parsing the two lines together gives the same relationship between the local declaration and its usage. The local import is known even while its module target lacks context. Each language decides where its imports are visible. A later choice to print the contributions separately must preserve that relationship or fail.

### Two roots, and a function inside another (TypeScript)

```ts
using ts = await typescript.createEngine();
using project = ts.openProject();

project.parse('class Model {}');
const service = project.parse('class Service extends Model {}');
const base = service.$query().$descendants.ofType(ts.kinds.Identifier)
    .find((id) => id.$text() === 'Model')!;
base.$reference === project.find('Model')[0]!.$reference; // true
```

```ts
const root = project.parse('function outer() {\n\tfunction helper() {}\n\thelper();\n}\nhelper();\n');
const functions = root.$query().$descendants.ofType(ts.kinds.FunctionDeclaration);
const [outer, helper] = functions;

project.findReferences(helper!).length; // 1 inside outer
project.unresolved().map(({ name, reason }) => `${name}: ${reason}`); // ['helper: undeclared'] outside outer

project.parse('helper();', { in: outer!.body() });
project.findReferences(helper!).length; // 2 across contributions
project.findReferences(helper!, { in: root }).length; // 1 in the original tree
```

### A declaration added later (TypeScript)

```ts
const calls = project.parse('later();');
const callee = () => calls.$query().$descendants.ofType(ts.kinds.Identifier).find()!;
const before = callee();
before.$reference; // undefined
const issues = project.unresolved(before);
issues[0]!.reason; // 'undeclared'

project.parse('function later() {}');
const current = callee();
before.$equals(current); // true, the same syntax occurrence
current.$reference === project.find('later')[0]!.$reference; // true
project.findReferences(current).length; // 1
project.unresolved(calls).length; // 0
before.$reference; // still undefined
issues[0]!.reason; // still 'undeclared'
```

The first admission had no target to preserve. The second settles the spelling and refreshes the index. Obtain a fresh view by navigating or querying again from the same live root. The saved node and diagnostic retain their old data. `$equals` compares the unchanged syntax occurrence. It says nothing about the currency of its semantic fields. `project.findReferences(before)` now rejects the stale input. If the second input instead declared `export function later() {}` in its own module, the script would still have no visible `later`.

### Two namespaces at one usage (TypeScript)

```ts
const shapeRoot = project.parse(`
    const Shape = 1;
    type Shape = string;
    const label: Shape = '';
    const size = Shape;
    export { Shape };
`);
const [value] = project.find('Shape', { in: shapeRoot, namespace: 'value' });
const [type] = project.find('Shape', { in: shapeRoot, namespace: 'type' });
const address: RefTo = value!.$reference;
address === type!.$reference; // true
project.findReferences(type!).length; // 2, the annotation and the export
project.findReferences(value!).length; // 2, the initializer and the export
const exported = project.findReferences(type!).at(-1)!.at;
project.findReferences(exported).length; // 3, the export counted once
project.findDeclarations(exported).length; // 2 declarations of one symbol
project.findDeclarations(type!).length; // 1, the type alias
```

TypeScript combines the constant and type into one symbol. Their declaration nodes share an address. The starting node's role chooses the type side, value side or both. The export spans both, so the search takes their union and counts each occurrence once. Address equality alone cannot select a side. `export type { Shape }` selects only the type.

- A single `class Shape {}` contributes one declaration covering both namespaces. Each side includes a shared export once.
- A collision **within** a namespace gives `ambiguous`. An unsettled required namespace prevents a partial success. Keep known candidates for diagnostics. An unrestricted export of a value alone needs no separate type declaration.
- A declaration introducing different names requires selecting the particular name node first.

### Reads and writes

| | TypeScript | Python |
| --- | --- | --- |
| Source | `let total = 0; total = 5; total += 1; log(total);` | `total = 0; total = 5; total += 1; log(total)` |
| Declared by | `let total = 0` | All three assignments declare the same local name |
| `findReferences` | `total = 5` writes, `total += 1` reads and writes, `log(total)` reads | `total = 0` and `total = 5` write, `total += 1` reads and writes, `log(total)` reads |

Declaration, read and write are independent facts. Record each usage once even when it both reads and writes. For Python's `total = 0` followed by `for item in items: total = item`, `freeNames` of the loop includes the write to `total` because `total` also has a declaration outside the loop. The same rule covers `+=`. A transform that visits declarations and usages must edit an overlapping site only once.

### Adding a node the engine already has

```ts
const parsed = ts.parse('class Copied {}');
const decl = parsed.$query().$descendants.ofType(ts.kinds.ClassDeclaration).find()!;
const kept = project.add(decl);
kept.$reference === project.find('Copied')[0]!.$reference; // true
```

`kept` belongs to the project even after the donor is released. Its accessors and reference work without the donor's [live read](2026-12-16-textref-rendered-text-design.md#verdict). A structural copy inherits no query, snapshot, diagnostic or position capability. Use `project.parse` for a project-owned live read.

When `project.add` copies a node from the same project, each resolved name keeps its target, even deep in the copied syntax. A copied function refers to its own copied parameter. References to declarations outside the copy still point out. Names with no previous target bind at the destination. A retired target stays retired. The [copy rules](2026-12-22-project-context-design.md#copying-project-syntax) also govern builder slots.

## What an answer holds

```ts
// K ranges over the grammar's declaration kinds. Only the project can issue an address.
declare const kind: unique symbol;
interface RefTo<K extends DeclarationKind = DeclarationKind> {
    readonly [kind]: K;
}

interface Usage {
    readonly at: Node & { readonly $reference: RefTo };
    readonly reads: boolean;
    readonly writes: boolean;
}

interface Unresolved {
    readonly reason: Reason;
    readonly name: string;
    readonly at: Node;
    readonly candidates: readonly Node[];
    readonly module?: string;
    readonly cause?: Node;
}
```

A declaration of one name carries `RefTo<K>`. At a potentially unresolved usage the type is `RefTo<K> | undefined`. Both have their own plain data field. The project stores the address when materializing the node. A resolved usage has no list of targets and needs no getter. Retrieve the reason for an unresolved occurrence through `project.unresolved(node)`.

`Node` here is a project-bound view. The native resolver can follow scalar fields internally. For Rust's `$x` in a macro, the caller uses the metavariable node even when its spelling contains a [scalar name](2026-09-17-token-interior-slots.md#where-it-applies). No synthetic identifier or public slot address is needed.

In Phase 2 a symbolic usage can precede any concrete syntax. For that alternative of `Usage.at`, `at.$type` and `at.$text()` both give `undefined`. The occurrence still carries its address and can start either search. Narrow on `$type` before using grammar accessors. The Python example above visits concrete names.

- **Equality.** A project interns addresses. Compare defined addresses on current views with `===`. They also work as keys in `Map` and `Set`. Two unresolved occurrences both holding `undefined` have no established identity to compare.
- **Admission.** Resolve new spellings and reconsider affected unresolved ones. Preserve established references. Publish new facts only on successful admission. An old view's field never changes. Reacquire a current node after its answer changes.
- **Lifetime.** A reference follows the same declaration through a rename. If a new declaration shadows it, print a legal spelling that preserves the intended target or refuse capture. Removing the last declaration for a role retires that role. The address survives while any role remains. On a fresh view of an affected usage, `$reference` is then `undefined` and `project.unresolved(node)` reports `retired-target`. Never retry it as a spelling, even after a same-named declaration appears. An explicit replacement introduces a new occurrence.
- **Order and snapshots.** Return declaration nodes, usages and diagnostics by contribution, then in tree traversal order. Returned arrays retain their membership.
- **Names the language supplies.** Python's `print` and ECMAScript's `String` have addresses even with no local declaration. Search from a resolved usage to find their references. `find`, `findDeclarations` and `candidates` contain only actual declaration nodes, so targets without declarations contribute no entries. Host names such as `console`, `document` and `process` without visible declarations yield `missing-context` in Phase 1.
- **Imports.** A local import alias has its own address. Its local usages can be known before the project has evidence for linking to an external declaration. A language can give imports narrower visibility than the surrounding package.

### What happens when declarations merge

In a fresh TypeScript project, parse `interface Model {}` twice in the same scope. The second declaration shares the first one's admitted address. `project.find('Model')` now gives two declarations. Starting `findDeclarations` at either interface now returns both sites. A result saved before the second admission still contains one.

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
| `freeNames` of Python's `for item in items: total += item`, with `total = 0` above it | `items` and `total`. `item` is declared inside the loop, although it belongs to the function. |
| Python's `global total` | A usage of the outer `total` that neither reads nor writes |
| `this`, and Rust's `self` | Keywords, so no call reports them. Python's `self` is a parameter like any other. |

- **`parse` with errors.** The root is added and its `$errors` lists them, as with `engine.parse`. With `errors: 'throw'` nothing is added.
- **What `add` takes.** A whole root, or anything the scope's own list takes, such as a statement. It keeps the code and its comments. The `$errors` of a parse stay with the original root, so parse in the project to keep those.
- **Where it goes.** After everything that's already in that scope.
- **`find` with `in`.** Return each direct declaration node of the selected scope once. Two merged declarations both appear. One declaration spanning two namespaces appears once. A declaration from an enclosing scope can be visible without being a direct member.
- **Search and visibility.** `find` lists declarations, including shadowed ones. To know which one a particular usage denotes, read its `$reference`.
- **Namespaces.** `'value'` and `'type'` exist in every language, and the vocabulary census settles the rest. In Python both find the same declarations.
- **Spelling.** Names match as the language matches them, so Rust's `r#x` is `x`.

## What throws

An unsettled name gives a reason. Invalid operations throw an error naming the operation and the problem.

- a foreign, detached or expired node where a project occurrence or scope is required
- an address from another project, a retired or ambiguous address, or an address from a closed project
- a non-scope node given as `in` to `parse`, `add` or `find`, a contribution the scope cannot accept, or another engine's node given to `add`
- a bare address in place of a node for `findDeclarations` or `findReferences`, or a stale, unresolved or multi-name starting node. An unresolved starting name is refused with its reason, including `retired-target`. A valid target with no matching usages gives an empty list.
- `$update` on a project's node, since only the project changes its trees
- any call after the project is closed
- `openProject` for a grammar without bindings

## Left for later phases

- **Paths.** Phase 1 takes no source path. A logical scope can span contributions. Where separate modules need context that the project lacks, report it and defer linking and following import targets to the module phase.
- **Environment.** Supply host declarations through later project configuration. Once the configured environment rules a name out and no declaration is visible, report `undeclared`.
- **Line numbers.** Public name answers identify nodes. A tool reporting original positions needs the corresponding live read or saved coordinates.
- **Construction.** `project.build`, `register`, `call`, `construct` and `print` come in Phase 2. A fitting expression keeps its syntax and every established reference inside it. Passing a resolved identifier as `callee` preserves the same target as passing its `$reference`, even under shadowing. Printing must preserve the target or refuse. A class declaration cannot fill a base expression, so `extends: model` refers to the class. For a named expression that fits, pass its `$reference` to request just its name. Check namespace and target kind at each placement.
