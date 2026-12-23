# Projects, Phase 1: the calls, by example

**Status · For the user's review.** Nothing here is built. The [project design](2026-12-22-project-context-design.md) was approved with its public names left open, and this page proposes them for Phase 1. When it's approved, its rules replace the matching rows of that design, and its examples become acceptance cases of the [first plan](../plans/2026-12-22-project-context.md).

A project knows what each name means. In Phase 1 it takes sources and nodes that are in memory, and answers questions about them. Building with references, printing and reading files come in later phases.

## The calls

| Call | What it gives |
| --- | --- |
| `engine.openProject()` | A project in the engine's language. `using` closes it, and closing the engine closes its projects. An engine can have several. |
| `project.parse(source, options?)` | The root that `engine.parse` gives, as part of the project. It takes the same options, and `in`. |
| `project.add(node, { in? })`, `project.add([a, b], { in? })` | The project's own copy of a node, with the same type. A list gives its copies in order, and is added whole or not at all. |
| `project.resolve(node)` | What the name at this node means: its binding, or the reason there is no answer. |
| `project.lookup(name, { at })` | What `name` would mean if it were written at this node. |
| `project.find(name, { in?, namespace? })` | Every binding with this name, possibly none. |
| `project.references(binding)` | Every use of the binding. |
| `project.freeNames(node)` | Every use inside the node whose binding is declared outside it. |
| `project.unresolved(node?)` | Every use without an answer, in the node or in the whole project, with its reason. |

- A **binding** is what a name means: one variable, function, type or import, with every place that declares it.
- `in` names a scope by the node that opens it, such as a function, a block or a module. Without it, `parse` and `add` use the project's outer scope, which all its roots share, and `find` looks in every scope.
- The nodes are ordinary nodes. Accessors, `$query()` and `engine.render` work on them, and any node reached from a project's root can go to these calls.
- The default and strict engines have `openProject`. The portable engine gets it when that engine can parse and build.

## Examples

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
const xs = [...root.$query().$descendants.ofType(rs.kinds.Identifier)].filter((id) => id.$text() === 'x');
const [a, b, , c] = xs.map((x) => project.resolve(x));
```

A query finds the seven places spelled `x` today. The project adds which of them belong together:

| `let x = 1` | `let x = …` | `x + 1` | inner `let x = …` | `x * 2` | inner `consume(x)` | last `consume(x)` |
| --- | --- | --- | --- | --- | --- | --- |
| a | b | a | c | b | c | b |

```ts
project.find('x'); // [a, b, c]

const last = project.resolve(xs.at(-1)!);
if (last.reason) throw new Error(`${last.name}: ${last.reason}`);
project.references(last).length; // 2: in `x * 2` and in the last call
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
const [, within] = [...root.$query().$descendants.ofType(py.kinds.FunctionDefinition)];

project.freeNames(within!).map((use) => use.binding.name); // ['total', 'limit']
project.unresolved().map(({ name, reason }) => `${name}: ${reason}`); // ['report: undeclared']
```

`total` is found although it's assigned after the function that reads it.

### Would this rename be safe? (the same Python source)

```ts
const total = project.find('total')[0]!;
const [use] = project.references(total);

project.lookup('limit', { at: use!.at }); // the parameter: renaming `total` to `limit` would change what is read
project.lookup('maximum', { at: use!.at }).reason; // 'undeclared': the name is free here
```

### Two roots, and a function inside another (TypeScript)

```ts
using ts = await typescript.createEngine();
using project = ts.openProject();

project.parse('class Model {}');
const service = project.parse('class Service extends Model {}');
const [, base] = [...service.$query().$descendants.ofType(ts.kinds.Identifier)];
project.resolve(base!) === project.find('Model')[0]; // true: the roots share a scope
```

```ts
const root = project.parse('function outer() {\n\tfunction helper() {}\n\thelper();\n}\nhelper();\n');
const helper = project.find('helper')[0]!;

project.references(helper).length; // 1: the call inside `outer`
project.unresolved().map(({ name, reason }) => `${name}: ${reason}`); // ['helper: undeclared']: the call outside it

const [outer] = [...root.$query().$descendants.ofType(ts.kinds.FunctionDeclaration)];
project.parse('helper();', { in: outer!.body() }); // what this call would mean at the end of `outer`
project.references(helper).length; // 2
```

### Reads and writes

| | TypeScript | Python |
| --- | --- | --- |
| Source | `let total = 0; total = 5; total += 1; log(total);` | `total = 0; total = 5; total += 1; log(total)` |
| Declared by | `let total = 0` | all three assignments, since each of them declares |
| `references` | `total = 5` writes, `total += 1` reads and writes, `log(total)` reads | `total += 1` reads and writes, `log(total)` reads |

### Adding a node the engine already has

```ts
const parsed = ts.parse('class Model {}');
const kept = project.add(parsed);

const nameOf = (tree: typeof parsed) => [...tree.$query().$descendants.ofType(ts.kinds.Identifier)][0]!;
project.resolve(nameOf(kept)); // the class's binding
project.resolve(nameOf(parsed)); // throws: this node isn't in the project, the one `add` returned is
```

## What an answer holds

```ts
type Answer = Binding | Unresolved;

interface Binding {
	readonly reason?: undefined;
	readonly name: string;
	readonly namespaces: readonly Namespace[]; // 'value', 'type', … ; a class has both
	readonly sites: readonly { readonly at: Node; readonly declaration: Node }[]; // the name, and what declares it
	readonly target?: Answer; // an import's: what it leads to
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
	readonly candidates: readonly Binding[]; // the bindings it could be, where some are known
	readonly module?: string; // for 'missing-context'
	readonly cause?: Node; // for 'dynamic', 'member' and 'parse-error'
}
```

- **Comparing.** A project has one object per binding, so `===`, `Set` and `Map` work. Nodes compare with `$equals`, as they do now.
- **Order.** Lists follow the order in which roots were added, then the order in the source.
- **Names the language supplies.** `print`, `String` and `console` are bindings with no `sites`. Each grammar carries the names its language supplies with no configuration.
- **Imports.** A use resolves to the import in its own root. An import in another root doesn't count, since the two roots can be printed apart. `target` says what the import leads to. In Phase 1 that is always `missing-context`, with the module's name.
- **Later changes.** A list that was already returned stays as it was. A binding stays valid while the project is open, and asking again gives the current answer.

### The reasons

| Reason | The name | Example |
| --- | --- | --- |
| `undeclared` | is declared by nothing this place can see | `helper()` outside `outer` |
| `inaccessible` | is declared, and private to another place | Rust's `a::secret()` from outside `mod a` |
| `ambiguous` | fits several bindings | `const x = 1; const x = 2; use(x)` |
| `dynamic` | depends on what happens when the program or a macro runs | `size` in `with (settings) { size; }`, `w` in `println!("{}", w)` |
| `member` | depends on the type or the function before it | `size` in `box.size`, `key` in `f(key=1)` |
| `missing-context` | could come from a module that isn't in the project | `load()` after `from m import *` |
| `parse-error` | could be declared in a part that didn't parse | |
| `unclassified` | sits where the grammar's bindings give it no role, which is a gap to fix | |

`undeclared` is never given where one of the others could apply, so it's safe to read as "this name is free".

`candidates` keeps an uncertain use findable. The `w` in `println!("{}", w)` has the parameter `w` as its candidate, so `project.unresolved().filter(({ candidates }) => candidates.includes(w))` lists every use that a rename of that parameter can't prove.

## Rules for the less obvious cases

| Source | Answer |
| --- | --- |
| `const { a, b } = obj` given whole to `resolve` | `ambiguous`, with both bindings as candidates. The name `a` in it resolves. |
| TypeScript overloads, two interfaces of one name, JavaScript's `var x` twice | One binding with several sites |
| `const Shape = …; type Shape = …` | Two bindings, one in each namespace |
| `export { a }`, `{ x }` | A read of the local `a` or `x` |
| `A.f()` | `f`'s own binding when `A` is a namespace, a module or an enum. Otherwise `member`. |
| Rust's `a::b::f` given whole | What `f` means. `a` and `b` resolve on their own. |
| `freeNames` of Python's `for item in items: total += item`, with `total = 0` above it | `items` and `total`. `item` is declared inside the loop, although it belongs to the function. |
| Python's `global total` | A use of the outer `total` that neither reads nor writes |
| `this`, and Rust's `self` | Keywords, so no call reports them. Python's `self` is a parameter like any other. |

- **`parse` with errors.** The root is added and its `$errors` lists them, as with `engine.parse`. With `errors: 'throw'` nothing is added.
- **What `add` takes.** A whole root, or anything the scope's own list takes, such as a statement. It keeps the code and its comments. The `$errors` of a parse stay with the original root, so parse in the project to keep those.
- **Where it goes.** After everything that's already in that scope.
- **`find` with `in`.** That scope only, without the scopes inside it.
- **`lookup` at a node.** The point where that node starts, in the scope around it. In `let x = x + 1;` the statement gives the earlier `x`. `lookup(name, { in: block })` asks at the end of a block. `namespace` can be left out when `at` is a name.
- **Namespaces.** `'value'` and `'type'` exist in every language, and the vocabulary census settles the rest. In Python both find the same bindings.
- **Spelling.** Names match as the language matches them, so Rust's `r#x` is `x`.

## What throws

A name that can't be settled gives a reason. A wrong call throws, and says which call and why:

- a node that isn't in this project, such as another project's, or the original of a copy
- a node with no name, given to `resolve`
- a node that the scope's list doesn't take, or another engine's node, given to `add`
- `$update` on a project's node, since only the project changes its trees
- any call after the project is closed
- `openProject` for a grammar without bindings

## Left for later phases

- **Paths.** `parse` takes no path. All roots without `in` share one scope, so two TypeScript modules that both export `helper` have to wait for the phase that reads files.
- **Line numbers.** A node has no public source position today, so these calls name nodes, not lines. A tool that reports lines needs that first.
- **References.** `$reference`, `project.build`, `register`, `call`, `construct` and `print` come in Phase 2.
