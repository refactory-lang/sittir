# Projects, Phase 1: the calls, by example

**Status · Revised proposal, 2026-12-22.** The [project design](2026-12-22-project-context-design.md) and [first plan](../plans/2026-12-22-project-context.md) use these examples as acceptance cases. Implementation is pending.

A project answers questions about names in memory. Read `node.$reference` to get the binding at a declaration or use. Compare bindings with `$equals`, just as you compare nodes. Phase 2 lets a builder take that same binding before either declaration or use has an output path.

## The calls

| Call or field | What it gives |
| --- | --- |
| `engine.openProject()` | A project in the engine's language. `using` closes it, and closing the engine closes its projects. An engine can have several. |
| `project.parse(source, options?)` | The root that `engine.parse` gives, as part of the project. It takes the same options, and `in`. |
| `project.add(node, { in? })`, `project.add([a, b], { in? })` | A project-owned copy of the same grammar kind, or copies in input order. A batch is admitted whole or not at all. |
| `node.$reference` | The binding at that name, all distinct bindings at a use that spans namespaces, or an unresolved answer. |
| `binding.$equals(other)` | Whether two live handles currently denote the same binding in the same project. |
| `project.find(name, { in?, namespace? })` | Every binding with this name, possibly none. |
| `project.references(binding)` | Every use of the binding. |
| `project.freeNames(node)` | Uses inside the subtree that depend on bindings outside it, including writes. |
| `project.unresolved(node?)` | Every use without an answer, in the node or in the whole project, with its reason. |

- A **binding** represents one variable, function, type or import and all its declaration sites. Reading `$reference` is side-effect free. A binding returned by `find` or `use.binding` is already a reference.
- `in` takes the node that opens a scope, such as a function, block or module. Use `in: project` for the outer scope. Without `in`, `parse` and `add` contribute to the outer scope and `find` searches every scope. Language rules determine visibility within those contributions.
- Use ordinary accessors and `engine.render` on concrete project nodes. A live parse also supports `$query()`. Navigation and query hits retain their placement in the project. Plain engine nodes and drafts have no `$reference`.
- The default and strict engines have `openProject`. The portable engine gets it when that engine can parse and build.

The resolver stays inside the project. A search by spelling can find several declarations even when only one is visible at a use. The field gives the answer there. Checking a proposed spelling at a position belongs to the resolver and the transform that is considering the edit.

## Reading one binding

The examples use this local assertion when the fixture requires exactly one answer. It keeps an unresolved reason visible and refuses to choose the first of several targets.

```ts
function one<K extends DeclarationKind>(answer: Answer<K>): Binding<K> {
    if ('$equals' in answer) return answer;
    if ('reason' in answer) throw new Error(answer.name + ' — ' + answer.reason);
    throw new Error('Select one namespace');
}
```

A single-target declaration already gives a `Binding<K>`. A use in one namespace can still be unresolved. Only a role that can carry multiple namespaces needs the array alternative. The [answer types](#what-an-answer-holds) below show the general case.

## Where names are visible

A root is one contribution of syntax. [Scopes](2026-12-22-project-context-design.md#roots-and-scopes) determine what its names mean. A function or module can introduce a scope inside a root, while several roots can contribute to one scope. The project never invents a scope solely because `parse` or `add` was called again.

| Operation | Where it looks or places syntax |
| --- | --- |
| `parse(source)` or `add(node)` | Start in the project’s outer scope. Preserve any scopes introduced by the syntax. |
| `parse(source, { in: block })` or `add(node, { in: block })` | Append to the selected scope for analysis, after prior contributions. The original block’s syntax and rendered text stay unchanged. |
| `find(name)` | All scopes in the project, including hidden and shadowed bindings. |
| `find(name, { in: project })` | Direct bindings of the outer scope only. |
| `find(name, { in: opener })` | Direct bindings of that opening node's scope only. Declaration destination rules still apply. |
| `name.$reference` | Follow visibility from this occurrence, including enclosing scopes and permitted imports. |

For TypeScript in Phase 1, unmarked scripts share the outer scope. A complete input admitted there with an explicit top-level import or export opens a module scope. Its root can select that scope because the syntax makes it a module. A transparent script root cannot select a scope. Pass the existing module as `in` to append a fragment to it.

```ts
using typescriptEngine = await typescript.createEngine();
using modules = typescriptEngine.openProject();
const left = modules.parse('export function helper() {}');
const right = modules.parse('export function helper() {}');

modules.find('helper').length; // 2
modules.find('helper', { in: modules }).length; // 0
const [lhs] = modules.find('helper', { in: left });
const [rhs] = modules.find('helper', { in: right });
lhs!.$equals(rhs!); // false

modules.parse('helper();', { in: left });
modules.references(lhs!).length; // 1
modules.references(rhs!).length; // 0
```

The local declarations are known without paths. Which module an import specifier reaches can still require additional context. A name visible only in one module never becomes a fallback for another because it is unique. The appended call belongs to the left module for resolution but keeps its own syntax root. A query on `left` sees the original tree. The same subtree boundary applies to `freeNames(left)` and `unresolved(left)`.

## Examples

These examples use the proposed query shorthand. `root.$query(kind)` selects descendants of that kind in traversal order, excluding the root. On identifiers, `.where('x')` tests the spelling before JavaScript receives a node. The project acceptance cases can also run with today's lazy query API, as shown below.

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
const xs = root.$query(rs.kinds.Identifier).where('x');
const [a, b, , c, , , last] = xs.map((x) => one(x.$reference));
```

The query finds seven places spelled `x`. Destructuring reads the lazy view once. The letters group the bindings by `$equals`.

| `let x = 1` | `let x = …` | `x + 1` | inner `let x = …` | `x * 2` | inner `consume(x)` | last `consume(x)` |
| --- | --- | --- | --- | --- | --- | --- |
| a | b | a | c | b | c | b |

```ts
project.find('x'); // three bindings in declaration order
last!.$equals(b!); // true
last!.$equals(a!); // false
last!.$equals(c!); // false
project.references(last!).length; // 2, in `x * 2` and in the last call
```

With today's query API, use the following view in place of `xs`. It gives the same seven occurrences in this fixture. The JavaScript callback reads each identifier, including those it rejects. Neither form needs an intermediate array.

```ts
const sameXs = root.$query().$descendants
    .ofType(rs.kinds.Identifier)
    .filter((id) => id.$text() === 'x');
```

Once native queries integrate with project bindings, you can also search this root by identity. This optional example selects the second declaration and both of its uses. `project.references(last!)` returns only the uses and searches across contributions.

```ts
root.$query(rs.kinds.Identifier).where(last!).count(); // 3
```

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
const within = root.$query(py.kinds.FunctionDefinition).at(1)!;

project.freeNames(within).map((use) => use.binding.name); // ['total', 'limit']
project.unresolved().map(({ name, reason }) => `${name}: ${reason}`); // ['report: undeclared']
```

`total` is found although it's assigned after the function that reads it.

### Imports in two contributions (Python)

```ts
using imports = py.openProject();
imports.parse('import math');
const second = imports.parse('result = math');
const math = second.$query(py.kinds.Identifier).where('math').find()!;
const local = one(math.$reference);
local.$equals(imports.find('math', { in: imports })[0]!); // true
imports.references(local).length; // 1
```

Parsing the two lines together gives the same local binding and use relationship. The local import is known even while its module target lacks context. Each language decides where its imports are visible. A later choice to print the contributions separately must preserve that relationship or fail.

### Two roots, and a function inside another (TypeScript)

```ts
using ts = await typescript.createEngine();
using project = ts.openProject();

project.parse('class Model {}');
const service = project.parse('class Service extends Model {}');
const base = service.$query(ts.kinds.Identifier).where('Model').find()!;
one(base.$reference).$equals(project.find('Model')[0]!); // true
```

```ts
const root = project.parse('function outer() {\n\tfunction helper() {}\n\thelper();\n}\nhelper();\n');
const helper = project.find('helper')[0]!;

project.references(helper).length; // 1: the call inside `outer`
project.unresolved().map(({ name, reason }) => `${name}: ${reason}`); // ['helper: undeclared']: the call outside it

const outer = root.$query(ts.kinds.FunctionDeclaration).find()!;
project.parse('helper();', { in: outer.body() }); // append a real contribution to this scope
project.references(helper).length; // 2
```

### Two namespaces at one use (TypeScript)

```ts
const Shape = 1;
type Shape = string;
export { Shape };
```

The export name's `$reference` gives both bindings in declaration order. Each binding's inverse uses include that export once. A type annotation or `export type { Shape }` selects just the type. An expression selects just the value. The namespace comes from the slot and active form. For a general export, select the desired binding from the result by its `namespaces` when that identifies one answer.

- `class Shape {}` with `export { Shape }` gives one binding in both namespaces and one inverse use. Deduplicate by `$equals`.
- A collision **within** a namespace gives `ambiguous`. An unsettled required namespace prevents a partial success. Keep known candidates for diagnostics. An unrestricted export of a value alone needs no separate type declaration.
- A declaration introducing different names requires selecting the particular name node first. The array case is for one occurrence with several valid targets.

### Reads and writes

| | TypeScript | Python |
| --- | --- | --- |
| Source | `let total = 0; total = 5; total += 1; log(total);` | `total = 0; total = 5; total += 1; log(total)` |
| Declared by | `let total = 0` | All three assignments contribute sites to the same binding |
| `references` | `total = 5` writes, `total += 1` reads and writes, `log(total)` reads | `total = 0` and `total = 5` write, `total += 1` reads and writes, `log(total)` reads |

Declaration, read and write are independent facts. Record each use once per binding even when it both reads and writes. For Python's `total = 0` followed by `for item in items: total = item`, `freeNames` of the loop includes the write to `total` because the same binding has a site outside the loop. The same rule covers `+=`. A transform that visits declarations and uses must edit an overlapping site only once.

### Adding a node the engine already has

```ts
const parsed = ts.parse('class Copied {}');
const decl = parsed.$query(ts.kinds.ClassDeclaration).find()!;
const kept = project.add(decl);
kept.$reference.$equals(project.find('Copied')[0]!); // true
```

`kept` belongs to the project even after the donor is released. Its accessors and reference work without the donor's [live read](2026-12-16-textref-rendered-text-design.md#verdict). A structural copy inherits no query, snapshot, diagnostic or position capability. Use `project.parse` for a project-owned live read.

## What an answer holds

```ts
// K ranges over the grammar's declaration kinds. The private brand preserves K.
declare const kind: unique symbol;
type RefTo<K extends DeclarationKind> = Binding<K>;
type Answer<K extends DeclarationKind = DeclarationKind> =
    | Binding<K>
    | readonly Binding<K>[]
    | Unresolved;

interface Binding<K extends DeclarationKind = DeclarationKind> {
    readonly [kind]: K;
    readonly name: string;
    readonly namespaces: readonly Namespace[];
    readonly sites: readonly { readonly at: Node; readonly declaration: Node }[];
    readonly target?: Answer; // where a local import leads
    $equals(other: Binding): boolean;
}

interface Use {
    readonly at: Node;
    readonly binding: Binding;
    readonly reads: boolean;
    readonly writes: boolean;
}

interface Unresolved {
    readonly reason: Reason;
    readonly name: string;
    readonly at: Node;
    readonly candidates: readonly Binding[];
    readonly module?: string;
    readonly cause?: Node;
}
```

`Node` here is a project-bound view. The native resolver can follow scalar fields internally. For Rust's `$x` in a macro, the caller uses the metavariable node even when its spelling contains a [scalar name](2026-09-17-token-interior-slots.md#where-it-applies). No synthetic identifier or public slot address is needed.

- **Equality.** Compare bindings with `$equals`. Two live bindings in different projects compare false, as do shadowed declarations. JavaScript `===`, `includes`, `Set` and `Map` compare wrapper identity. A handle passed to another project's operations is rejected.
- **Changes.** Returned arrays are snapshots. Read `binding.sites` again to see new sites, and read `node.$reference` again for the current answer at a surviving occurrence. A held binding never follows a use to a different target. If its identity is lost, reads and comparisons throw. Reusing a spelling or route cannot revive it.
- **Order.** Order sites and uses by contribution, then by tree traversal order. Order bindings by their first site. List predeclared bindings without sites first in the grammar's declared order.
- **Names the language supplies.** Python's `print` and ECMAScript's `String` are bindings with no sites. Host globals such as `console` require environment evidence. If that evidence is missing, report `missing-context`. If a known environment excludes the name and no other binding is visible, report `undeclared`.
- **Imports.** The local alias is a binding in its own right. In Phase 1 its `target` reports `missing-context` and the module name for an unlinked module. Resolving a local use does not require resolving the module. A language can give imports narrower visibility than the surrounding package.

### What happens when declarations merge

In Phase 1, parse `interface Model {}` twice in the same TypeScript scope. Save the first binding and its `sites` array before the second parse. The saved array keeps one site. Reading the field again gives both sites and both declaration nodes' references compare equal.

Phase 2 adds the case where **both handles already exist** before admission. Given two independent project constructions `a` and `b` of those interfaces in a fresh project, the same rule applies.

```ts
const ra = a.$reference;
const rb = b.$reference;
const before = ra.sites; // []
ra.$equals(rb); // false
project.add([a, b]);
ra.$equals(rb); // true
ra.sites.length; // 2
rb.sites.length; // 2
before.length; // 0
```

The project publishes the merge only on successful admission. Both saved handles now select the same inverse uses. A failed batch leaves their identities and sites unchanged. The [project design](2026-12-22-project-context-design.md#identity-and-placement) also covers one construction placed in distinct scopes.

### The reasons

| Reason | The name | Example |
| --- | --- | --- |
| `undeclared` | is declared by nothing this place can see | `helper()` outside `outer` |
| `inaccessible` | is declared, and private to another place | Rust's `a::secret()` from outside `mod a` |
| `ambiguous` | fits competing bindings in the same namespace | `const x = 1; const x = 2; use(x)` |
| `dynamic` | depends on what happens when the program or a macro runs | `size` in `with (settings) { size; }`, `w` in `println!("{}", w)` |
| `member` | depends on the type or the function before it | `size` in `box.size`, `key` in `f(key=1)` |
| `missing-context` | needs unavailable module or environment facts | `load()` after `from m import *` |
| `parse-error` | could be declared in a part that didn't parse | |
| `unclassified` | sits where the grammar's bindings give it no role, which is a gap to fix | |

Use `undeclared` only when the project has enough evidence to rule out other reasons. It describes this use in the current program. A proposed rename still needs checks for capture in both directions.

`candidates` contains known possibilities. For a parameter binding `w`, `project.unresolved().filter(u => u.candidates.some(c => c.$equals(w)))` can locate the token in `println!("{}", w)`. An empty result cannot certify a rename. For example, `println!("{w}")` can capture the name inside an opaque string. [Rename](2026-12-10-portable-transforms-design.md#rename) must account for such regions.

## Rules for the less obvious cases

| Source | Answer |
| --- | --- |
| `const { a, b } = obj` | Select `a` or `b`. The whole declaration exposes no single reference. |
| TypeScript overloads, two interfaces of one name, JavaScript's `var x` twice | One binding with several sites |
| `export { a }`, `{ x }` | A use in each applicable namespace of the export, or a read of the local `x` in the shorthand |
| `A.f()` | `f`'s own binding when `A` is a namespace, a module or an enum. Otherwise `member`. |
| Rust's `a::b::f` given whole | What `f` means. `a` and `b` resolve on their own. |
| `freeNames` of Python's `for item in items: total += item`, with `total = 0` above it | `items` and `total`. `item` is declared inside the loop, although it belongs to the function. |
| Python's `global total` | A use of the outer `total` that neither reads nor writes |
| `this`, and Rust's `self` | Keywords, so no call reports them. Python's `self` is a parameter like any other. |

- **`parse` with errors.** The root is added and its `$errors` lists them, as with `engine.parse`. With `errors: 'throw'` nothing is added.
- **What `add` takes.** A whole root, or anything the scope's own list takes, such as a statement. It keeps the code and its comments. The `$errors` of a parse stay with the original root, so parse in the project to keep those.
- **Where it goes.** After everything that's already in that scope.
- **`find` with `in`.** Return each direct binding of the selected scope once. A binding with two sites or two namespaces appears once. A binding in an enclosing scope can be visible without being a direct member.
- **Search and visibility.** `find` lists bindings, including shadowed ones. To know which one a particular use denotes, read its `$reference`.
- **Namespaces.** `'value'` and `'type'` exist in every language, and the vocabulary census settles the rest. In Python both find the same bindings.
- **Spelling.** Names match as the language matches them, so Rust's `r#x` is `x`.

## What throws

An unsettled name gives a reason. Invalid operations throw an error naming the operation and the problem.

- a foreign, detached or expired node where a project occurrence or scope is required
- a stale binding, or a list or unresolved answer passed where a single binding is required
- a non-scope node given as `in`, a contribution the scope cannot accept, or another engine's node given to `add`
- `$update` on a project's node, since only the project changes its trees
- any call after the project is closed
- `openProject` for a grammar without bindings

## Left for later phases

- **Paths.** Phase 1 takes no source path. A logical scope can span contributions. Where separate modules need context that the project lacks, report it and defer linking to the module phase.
- **Line numbers.** Public name answers identify nodes. A tool reporting original positions needs the corresponding live read or saved coordinates.
- **Construction.** `project.build`, `register`, `call`, `construct` and `print` come in Phase 2. Pass one binding directly to an eligible builder slot. `RefTo<K>` is a type alias for `Binding<K>`.
