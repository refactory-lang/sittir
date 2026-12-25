# Projects

How sittir knows what the names in a program mean, how a program is built before it has files, and how it is changed, printed and saved.

**Status:** approved by the user (2026-12-25). Nothing of it is built, and nothing starts before the user says so (2026-12-23: "We can wait on 1471").

A name means something only among other names. A **project** holds a program, or a part of one, and knows for each name what it refers to. So it can print the program as one file or as ten, rename a function everywhere it is meant and nowhere else, and refuse what would change a meaning.

| phase | what works at its end | sections | plan |
| --- | --- | --- | --- |
| 1 | code goes in, names get their meaning, queries find declarations and usages | [3](#3-the-calls) to [8](#8-how-it-is-worked-out) | [first plan](../plans/2026-12-22-project-context.md), Tasks 1 to 4 |
| 2 | code is built with references, printed and saved | [9](#9-building-with-references), [10](#10-printing), and saving in [11](#11-edits-staged-changes-and-saving) | the same, Tasks 5 to 10 |
| 3 | files, folders and module settings go in, and code is edited | [11](#11-edits-staged-changes-and-saving) | [existing projects](../plans/2026-12-22-project-modules.md) |
| 4 | rename, inline, extract | [12](#12-what-the-codemods-stand-on) to [16](#16-evaluation-order-and-shorthand-keys) | [transforms](../plans/2026-12-22-portable-transforms.md) |

The [roadmap](../plans/2026-12-22-project-roadmap.md) has the order, and what each step needs from the vocabulary, the queries and TextRef. TypeScript, Python and Rust come first, then Go and Java. C#, regex and scm wait for their bindings.

## 1. One program, two outputs

A caller builds a class `Model` and a class `Service` that extends it. It knows which class it means long before it knows a path.

```ts
using project = engine.openProject()

const model = project.build.classDeclaration({ name: 'Model' })
const service = project.build.classDeclaration({ name: 'Service', extends: model })
const [modelSite, serviceSite] = project.add([model, service])

project.print({ 'all.ts': [modelSite, serviceSite] })
project.print({ 'model.ts': [modelSite], 'service.ts': [serviceSite] })
```

| output | text |
| --- | --- |
| `all.ts` | `class Model {}⏎class Service extends Model {}` |
| `model.ts` | `export class Model {}` |
| `service.ts` | `import { Model } from './model.js'⏎class Service extends Model {}` |

- `extends` needs the value, so the import is no `import type`.
- Printing both into `all.ts` once more gives the same bytes again. A print writes no file and changes nothing in the project.

The builder calls only illustrate: the grammar has the real slots. The texts assume that nobody has fixed what is exported, and module settings with relative `.js` imports.

Four rules carry the rest:

1. **A name gets its target when its code enters the project, and keeps it.** A later declaration can settle a name that was open. It never takes over a settled one.
2. **The printer chooses the spelling, never the target.** It can qualify a name, import it or give it an alias. If no spelling reaches the target, it refuses.
3. **Whole or not at all:** what goes in as a batch, a transaction, an output, a save.
4. **Nothing is decided by spelling.** What the project can't know, it says, and a change that would need to know it is refused.

## 2. What belongs to whom

| who | what | for how long |
| --- | --- | --- |
| the [vocabulary](2026-09-13-bindings-and-vocabulary-design.md#declarations-and-reference-bearing-slots) | what declares and what refers, in which namespace, what opens a scope, what is visible, how something is called | written once, on its interfaces |
| a grammar's bindings | the same facts for its own kinds, forms and slots | generated with the grammar |
| a project | the code in it, scopes, what each name refers to, names from outside, changes not saved yet | until removed, discarded or closed |
| one print | the destinations, the spellings, the imports and exports it adds, the checked text | one call |
| the engine and [TextRef](2026-12-16-textref-rendered-text-design.md) | syntax, storage, rendering, release | as without a project |

- **There is one resolver,** in `sittir-core`, for every language. Its register belongs to the project, and JavaScript and Rust ask through a project. There is no `engine.resolve`, no resolution object, and no environment for a caller to pass in (the user, 2026-12-23).
- **Who opens no project pays nothing.** Parse, build, query, render and `engine.project(node)`, the portable view of a node, stay as they are.
- **A file has no meaning of its own.** It supplies bytes, an origin or a destination. A Go package spans several files, one Rust file holds several modules, and several TypeScript scripts share a scope. The language says what a scope is, never the number of files.
- **An engine can have several projects,** each apart from the others. A project has one language. It takes the language, the storage, the builders and the render options from its engine. From phase 3 on it can have a folder that paths start from. `using` closes a project, and closing the engine closes its projects.
- **A grammar without bindings** is refused at `openProject`, which names what is missing.

## 3. The calls

| call | what it does | phase |
| --- | --- | --- |
| `engine.openProject()` | opens a project in the engine's language | 1 |
| `project.parse(source, options?)`, `project.parse([a, b], options?)` | parses code into the project and gives back its live root, or one per source in order, each with its own `$errors`. The options are those of `engine.parse`, and `in` | 1 |
| `project.add(node, { in? })`, `project.add([a, b], { in? })` | puts copies of nodes into the project and gives the copies back, in order | 1 |
| `node.$reference` | the address of what the name means, or `undefined` ([section 5](#5-what-a-name-means)) | 1 |
| `node.$unresolved` | why a name has no address ([the reasons](#the-reasons)) | 1 |
| `project.$query()`, `project.$query(K)` | everything in the project, or everything of a kind ([section 6](#6-questions-a-caller-can-ask)) | 1 |
| `project.build.*` | the engine's builders, which also take what the project knows ([section 9](#9-building-with-references)) | 2 |
| `project.call(fn, args)`, `project.construct(cls, args)` | a call, an instance | 2 |
| `project.register(module, names)`, `project.register(scope, names)` | names from outside, and names promised for later | 2 |
| `project.print(outputs)` | the checked text of every destination ([section 10](#10-printing)) | 2 |
| `project.staged(outputs?)`, `diff(outputs?)`, `files(outputs?)` | the paths that would change, the changes, the changed texts | 2 |
| `project.save(outputs?)`, `project.discard()` | writes what isn't saved, or drops it ([section 11](#11-edits-staged-changes-and-saving)) | 2 |
| `await project.add(path)` | reads a file or a folder into the project. A folder gives the files with the language's extensions that git doesn't ignore | 3 |
| `project.transaction(fn)` | several edits as one change | 3 |

The default and the strict engine have `openProject` first, and the portable engine gets it as well. `$reference` and `$unresolved` are fields of a project's nodes only. An engine's nodes and a draft don't have them.

`@sittir/types` declares a `Project` today that nobody implements. This one replaces it, and its `engine()` goes, since the engine opens the project. `engine.create` and `engine.write` have nothing to do with a project's print and save, and stay. All names here are provisional: the user sees each one with the PR that adds it.

**What goes in**

- **A batch goes in whole or not at all.** All its declarations are collected before any of its names is bound, so `parse(['f();', 'function f() {}'])` binds the call. If one source fails under `errors: 'throw'`, none goes in and nothing stays behind. What comes back is a read-only list, and a tuple for a tuple.
- **`add` takes a whole root, or anything the scope's own list takes,** such as a statement. From phase 2 on it also takes what `project.build` made. The copy keeps its code and its comments and belongs to the project, whatever becomes of the tree it came from. It can be found, read and referred to. It is no live read, so it has no query, position, snapshot or `$errors` of its own: who needs those parses in the project.
- **Code goes to the end of its scope,** after everything that is there.
- **Code with errors goes in** as with `engine.parse`. Names in the parts that didn't parse are left out.
- **A node that isn't in the project has syntax and no meaning.** Every question about names needs a place in the project.

## 4. Roots and scopes

A **contribution** is one piece of code in the project, and its **root** is the top of it. It tells whose code it is, in which order it came, and where it can be printed. A **scope** is a region in which the language looks for names. The two are different things: several roots can share a scope, and one root can open several.

1. **Where code goes.** Every project starts with one outer scope. `parse` and `add` put code there, or into the scope that `in` names: the node that opens it, or `project` for the outer one. A function, its body and a block inside it can each open a scope of their own. A node that opens none is refused, a transparent root included.
2. **The language's borders hold.** Declarations, blocks and modules open the scopes they always open. A transparent wrapper opens none, and what it holds goes directly into the chosen scope. A complete source that the language takes for a module, such as a TypeScript source with an `import` or `export` at its top level, opens a module scope, even without a path. With `in` a piece goes into a module that exists, also when it has an import or export itself. What a scope can't hold is refused. Two scopes are never joined because of a spelling: where the project would have to know more about a module, the reason is `missing-context`.
3. **`in` changes the meaning, not the text.** The code keeps a root of its own. The tree it was put into keeps its syntax and its text, and a query inside that tree doesn't find it.
4. **Order counts as the language says.** Code is bound in the order it came, a batch in the order of its arguments. Hoisting, the point from which a name is visible, redirection and shadowing apply at each place, also inside an initializer. Code split over several roots means the same as in one, as long as scope, order and visibility are the same. Pieces that depend on each other go in as one batch.
5. **Finding is not seeing.** `isDeclaration(name)` finds the declarations of a name in all scopes, hidden and shadowed ones too, and with `in` those directly in that scope. What a name *means* at a place follows the scopes and imports that the place can see. That a name is declared only once settles nothing.

| in the project | what it means |
| --- | --- |
| two TypeScript scripts, `class Model {}` and `class Service extends Model {}` | both are in the outer scope, and `Model` is the first one's class |
| two TypeScript modules with `export function helper() {}` each | two scopes with a `helper` each, and none outside. Which of them an import reaches takes module facts |
| Python's `import math`, and `result = math` in the same module | the usage finds the import, also while nobody knows what `math` is. An import inside a function is visible to code put into that function, and not outside |
| a Rust source with two inline `mod`s | two scopes. A name crosses them by the path and the access Rust asks for |
| Go sources known to be one package | they see each other's declarations, but not each other's imports. Without evidence for the package, none is assumed |

## 5. What a name means

A **declaration** introduces a **symbol**. An **occurrence** is one place in a tree of the project. A **usage** is an occurrence that refers to a symbol, as `Model` does in `extends Model` (the user, 2026-12-23: "Can we call that 'usage'?"). One occurrence can do both where the language says so, as `x` does in Python's second `x = 2`. Several declarations can introduce one symbol, such as overloads. And two declarations with one name can be two symbols, such as Rust's `let x` after `let x`.

**A symbol has one address,** and `node.$reference` holds it, on the declaration and on each usage (the user, 2026-12-23: "an opaque address known only to the project.... and could be unchanging"). It is plain data: reading it looks nothing up and registers nothing. It shows no name, place or path, and only the project can use it. On current nodes, two defined addresses that are `===` mean the same symbol, and an address works as a key of a `Map` or a `Set`. Two `undefined`s say nothing.

A name that has a target is **settled**, and one that has none is **open**.

### Identity and placement

| what happens | what follows |
| --- | --- |
| a declaration is built | it has an address at once, and code can refer to it. Nobody sees it yet |
| code that refers to it goes in first | allowed. Such a usage can't be printed before the declaration is there |
| it goes in | it keeps its address. Names that the language or `register` supplies have an address without any declaration |
| a name goes in that finds nothing | its `$reference` is `undefined`, and `$unresolved` says why |
| `f()` is there, and `function f() {}` follows in a script of the same scope | the call gets the address. A node read afresh from the live root has it. An `f` in another module settles nothing |
| a new declaration would shadow a settled name | the name keeps its target. New names see the new declaration. Printing finds a spelling for the old target or refuses |
| a declaration is renamed or moved | it keeps its address, and every usage follows |
| a usage is replaced | the new name is bound where it stands, unless what is put there already has a target: then it keeps that. The same text, storage or place makes nothing the same symbol |
| the last declaration of a role is removed | the usages in that role get the reason `retired-target`, and can't be printed. The address lives as long as another role of the symbol does. Afterwards a declaration of the same name gets a new one |

- **Nothing revives a retired usage,** not even a new declaration of the lost role on the same symbol. Only new usages bind to that one. The role goes on, too, while an independent source still supplies it.
- **What was read stays as it was:** a node's field, a diagnostic, an array of hits. `before.$equals(now)` still holds after a name was settled, since the syntax is the same. But every question about names takes current nodes, and refuses an old one.
- **A destination declares nothing.** Splitting the output makes no new declaration, gives nobody access to a private or local one, and is no evidence for what an import reaches.

### Declarations that merge

Where the language lets declarations share a symbol, as with two `interface Model {}`, they share one address: that of the declaration that is already in the project, else that of the first one, in the order of the input and then of the tree.

Two that were built apart have an address each until they go in. Then both nodes carry the first one's. The second address still works in the builders as long as its target lives, so saved values stay usable. No saved field, `Set` or `Map` is rewritten, so group by the addresses on current nodes. A batch that fails merges nothing.

### One construction in several places

If its first batch puts a declaration into two scopes, that gives two symbols with an address each. Its own first address is then ambiguous: it is refused as an input, a usage that still waits for it can't be printed, and a caller picks one of the added declarations. If the first batch settled it in one place, the address stays with that place, and a later one gets a symbol of its own.

## 6. Questions a caller can ask

`project.$query()` goes over every contribution, its root included, in the order the code came in and then of the tree. Copies are in it. Constructions that weren't added, registered names without a place, and the trees of a print are not. `project.$query(K)` takes only one kind. `node.$query()` searches below a live node of the project, with the same conditions. For a copy, or to include the node itself, there is `p.inSubtree(node)`. They are the views and terminals of the [query API](2026-10-02-node-query-traversal-modification-api-design.md#the-project-as-a-source), and a hit is the node itself: there is no wrapper and no list type.

| question | condition |
| --- | --- |
| What declares something? | `p.isDeclaration()` |
| What declares this name? | `p.isDeclaration('Model')`, or `p.isDeclaration('Model', { in: scope, namespace: 'type' })` |
| What declares this symbol? | `p.isDeclarationFor(node)` |
| What refers to anything? | `p.isReference()`, open names included |
| What refers to this symbol? | `p.isReferenceTo(node)` |
| Which usages are settled, which are open? | `p.isResolved()`, `p.isUnresolved()` |
| What stands in this node? | `p.inSubtree(node)`: the node itself and everything below it |
| What does this node need from outside? | `p.isFreeIn(node)`: the settled usages in it whose symbol is declared outside it, also if it is declared inside as well, and those of names that nobody declares, such as Python's `print` |

- **`isDeclarationFor` and `isReferenceTo` take a node:** a declaration, its name, or a settled usage (the user, 2026-12-23: "in most circumstances we probably don't have to pass the $reference directly"). They refuse a text, an address alone, a node of another project, an old one, an open or retired name, and a declaration of several names, of which the caller picks one. They refuse also where nothing would be searched. No hit is an answer.
- **The node's role counts.** An address doesn't say which side of a symbol is meant, so the node does ([the example](#two-namespaces-at-one-usage-typescript)).
- **One node stands for each place that declares:** the class itself, or the one name inside a pattern. An occurrence that declares and refers is found by both questions, and once by both together.
- **An import has a symbol of its own.** Its usages lead to the import, never silently to what it imports.
- **What the language supplies,** such as Python's `print` or ECMAScript's `String`, has an address and usages, but no declaration to find.
- **`'value'` and `'type'`** are namespaces in every language. The census of the vocabulary settles the rest. Names match as the language matches them, so Rust's `r#x` is `x`.
- **A query is lazy.** Each terminal looks at the project as it is then. A walk that was begun before a change refuses to go on after it, and a change that failed disturbs none.
- **A hit is a node, not a line.** Its position is the live read's to give, where there is one.
- **More conditions, such as reading and writing, belong to a [feature](2026-09-13-bindings-and-vocabulary-design.md#semantic-predicates)** of the language. One that a grammar doesn't implement is refused, and never answered with "none".

### What an answer holds

```ts
// Only a project makes an address. K is the kind of the declaration.
declare const kind: unique symbol;
interface RefTo<K extends DeclarationKind = DeclarationKind> {
	readonly [kind]: K;
}

interface UnresolvedName {
	readonly reason: Reason
	readonly name: string
	readonly candidates: readonly Node[]
	readonly module?: string
	readonly cause?: Node
}
```

A declaration of one name has `$reference: RefTo<K>`, and a usage `RefTo<K> | undefined`. A declaration of several names, such as `const { a, b } = obj`, has none itself: its names do. `candidates` are declarations the name could mean. The list can be incomplete, so an empty one proves nothing.

### The reasons

| reason | the name | example |
| --- | --- | --- |
| `undeclared` | is declared by nothing that this place can see | `helper()` outside `outer` |
| `inaccessible` | is declared, and private to another place | Rust's `a::secret()` outside `mod a` |
| `ambiguous` | fits several symbols of one namespace | `const x = 1; const x = 2; use(x)` |
| `dynamic` | depends on what the program or a macro does when it runs | `size` in `with (settings) { size; }`, `w` in `println!("{}", w)` |
| `member` | depends on the type or the function before it | `size` in `box.size`, `key` in `f(key=1)` |
| `missing-context` | needs facts about modules or the environment that nobody gave | `load()` after `from m import *`, TypeScript's `console` in phase 1 |
| `retired-target` | referred to something that has been removed | a call that outlived its function |
| `parse-error` | could be declared in a part that didn't parse | |
| `unclassified` | stands where the bindings give it no role. That is a gap to fix | |

`undeclared` is said only where every other reason is ruled out.

### What is refused

An open name is an answer. These are errors, and each names the operation and what is wrong:

- a node without a place in this project, or an old one, where a place is needed
- an address of another project, of a closed one, retired, ambiguous or forged
- as `in`: a node that opens no scope. As `add`'s input: a node of another engine, or what the scope can't hold
- a condition about names on nodes outside a project, an unknown namespace, a condition the grammar doesn't implement
- any call on a closed project, and `openProject` for a grammar without bindings

## 7. Examples

They are the acceptance cases of phase 1. Each block starts with fresh projects, unless it goes on from the one before.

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
using rs = await rust.createEngine()
using project = rs.openProject()

const root = project.parse(source)
const [first, second, , inner, , , last] = root.$query(rs.kinds.Identifier).where('x')
```

There are seven `x`. Each letter is an address:

| `let x = 1` | `let x = …` | `x + 1` | inner `let x = …` | `x * 2` | inner `consume(x)` | last `consume(x)` |
| --- | --- | --- | --- | --- | --- | --- |
| a | b | a | c | b | c | b |

```ts
project.$query().where(p => p.isDeclaration('x')).count() // 3
last!.$reference === second!.$reference // true
last!.$reference === first!.$reference // false
last!.$reference === inner!.$reference // false
project.$query().where(p => p.isReferenceTo(second!)).count() // 2: in `x * 2` and in the last call
root.$query().where(p => p.isReferenceTo(last!)).count() // 2
```

### Finding declarations from a node

```ts
const declarations = project.$query().where(p => p.isDeclarationFor(last!))
declarations.count() // 1, the second let
const declaration = declarations.find()!
declaration.$reference === second!.$reference // true
project.$query().where(p => p.isDeclarationFor(second!)).count() // 1
project.$query().where(p => p.isReferenceTo(declaration)).count() // 2
```

The declaration a search starts from is among its hits. Overloads and merged interfaces give several, and none of them is preferred.

### A closure, and a name nothing declares (Python)

```python
def outer(limit):
    def within(value):
        return value + total < limit

    total = 0
    return report(within)
```

```ts
using py = await python.createEngine()
using project = py.openProject()

const root = project.parse(source)
const within = root.$query(py.kinds.FunctionDefinition).at(1)!
const free = project.$query(py.kinds.Identifier).where(p => p.isFreeIn(within))
const open = project.$query(py.kinds.Identifier).where(p => p.isUnresolved())
free.map(id => id.$text()) // total, limit
open.map(id => [id.$text(), id.$unresolved!.reason]) // ['report', 'undeclared']
```

`total` is found although it is assigned after the function that reads it.

### Imports in two contributions (Python)

```ts
using project = py.openProject()
project.parse('import math')
const second = project.parse('result = math')
const math = second.$query(py.kinds.Identifier).where('math').find()!
const local = project.$query().where(p => p.isDeclaration('math', { in: project })).find()!
math.$reference === local.$reference // true
project.$query().where(p => p.isReferenceTo(math)).count() // 1
```

### Two modules, and a piece put into one (TypeScript)

```ts
using ts = await typescript.createEngine()
using project = ts.openProject()
const [left, right] = project.parse([
	'export function helper() {}',
	'export function helper() {}'
])
project.$query().where(p => p.isDeclaration('helper')).count() // 2
project.$query().where(p => p.isDeclaration('helper', { in: project })).count() // 0
const lhs = left.$query(ts.kinds.FunctionDeclaration).find()!
const rhs = right.$query(ts.kinds.FunctionDeclaration).find()!
lhs.$reference === rhs.$reference // false

const fragment = project.parse('helper()', { in: left })
const uses = project.$query().where(p => p.isReferenceTo(lhs))
uses.count() // 1
project.$query().where(p => p.isReferenceTo(rhs)).count() // 0
uses.where(p => p.inSubtree(left)).count() // 0: the piece has a root of its own
uses.where(p => p.inSubtree(fragment)).count() // 1
```

### Two scripts, and a function inside another (TypeScript)

```ts
using project = ts.openProject()
project.parse('class Model {}')
const service = project.parse('class Service extends Model {}')
const base = service.$query(ts.kinds.Identifier).where('Model').find()!
const model = project.$query(ts.kinds.ClassDeclaration).where(p => p.name.eq('Model')).find()!
base.$reference === model.$reference // true
service.$query().where(p => p.isReferenceTo(model)).count() // 1

const root = project.parse('function outer() {\n\tfunction helper() {}\n\thelper();\n}\nhelper();\n')
const [outer, helper] = root.$query(ts.kinds.FunctionDeclaration)
const uses = project.$query().where(p => p.isReferenceTo(helper!))
uses.count() // 1, inside outer
const open = project.$query(ts.kinds.Identifier).where(p => p.isUnresolved()).find()!
open.$text() // 'helper', the call outside outer
open.$unresolved!.reason // 'undeclared'

project.parse('helper()', { in: outer!.body() })
uses.count() // 2
uses.where(p => p.inSubtree(root)).count() // 1
```

### A declaration added later (TypeScript)

```ts
using project = ts.openProject()
const calls = project.parse('later();')
const callee = () => calls.$query(ts.kinds.Identifier).find()!
const before = callee()
before.$reference // undefined
const issue = before.$unresolved!
issue.reason // 'undeclared'

project.parse('function later() {}')
const current = callee()
before.$equals(current) // true: the same place in the same syntax
current.$reference === project.$query().where(p => p.isDeclaration('later')).find()!.$reference // true
project.$query().where(p => p.isReferenceTo(current)).count() // 1
calls.$query().where(p => p.isUnresolved()).count() // 0
before.$reference // still undefined
issue.reason // still 'undeclared'
```

`p.isReferenceTo(before)` is refused now, because `before` is old. Had the second source been `export function later() {}`, a module of its own, the call would stay open.

### Two namespaces at one usage (TypeScript)

```ts
using project = ts.openProject()
const root = project.parse(`
	const Shape = 1;
	type Shape = string;
	const label: Shape = '';
	const size = Shape;
	export { Shape };
`)
const value = project.$query().where(p => p.isDeclaration('Shape', { in: root, namespace: 'value' })).find()!
const type = project.$query().where(p => p.isDeclaration('Shape', { in: root, namespace: 'type' })).find()!
value.$reference === type.$reference // true: one symbol with two roles
const typeUses = project.$query().where(p => p.isReferenceTo(type))
typeUses.count() // 2: the annotation and the export
project.$query().where(p => p.isReferenceTo(value)).count() // 2: the initializer and the export
const exported = typeUses.at(-1)!
project.$query().where(p => p.isReferenceTo(exported)).count() // 3, the export once
project.$query().where(p => p.isDeclarationFor(exported)).count() // 2
project.$query().where(p => p.isDeclarationFor(type)).count() // 1
```

`export type { Shape }` has only the type role. A `class Shape {}` is one declaration with both. If one side of a usage that needs both can't be settled, or two symbols compete within a namespace, the usage stays open and `candidates` names what is known.

### Reads and writes

```ts
using project = py.openProject()
project.parse('total = 0; total = 5; total += 1; log(total)')
const sites = project.$query().where(p => p.isDeclaration('total'))
const total = sites.find()!
sites.count() // 3
project.$query().where(p => p.isReferenceTo(total)).count() // 4
project.$query().where(p => p.isDeclarationFor(total).or(p.isReferenceTo(total))).count() // 4
```

For TypeScript's `let total = 0; total = 5; total += 1; log(total)` the counts are 1, 3 and 4. Whether an occurrence writes, reads or does both is a feature's answer.

### Adding a node the engine already has

```ts
using project = ts.openProject()
const parsed = ts.parse('class Copied {}')
const kept = project.add(parsed.$query(ts.kinds.ClassDeclaration).find()!)
kept.$reference === project.$query().where(p => p.isDeclaration('Copied')).find()!.$reference // true
project.$query().where(p => p.inSubtree(kept).and(p.isDeclaration())).count() // 1, itself
```

### Declarations built apart (phase 2)

`a` and `b` are two constructions of `interface Model {}`:

```ts
const ra = a.$reference
const rb = b.$reference
ra === rb // false
const [left, right] = project.add([a, b])
left!.$reference === right!.$reference // true
left!.$reference === ra // true
right!.$reference === rb // false
b.$reference === rb // true, and it still works as an input
```

### Editing after phase 1

```ts
using project = ts.openProject()
project.parse(['function ping() {}', 'ping(); ping();'])
const ping = project.$query(ts.kinds.FunctionDeclaration).where(p => p.name.eq('ping')).find()!
project.transaction(() => {
	ping.$update(d => { d.name = 'pong' })
	project.$query(ts.kinds.Identifier).where(p => p.isReferenceTo(ping)).forEach(id => {
		id.$update(d => { d.text = 'pong' })
		id.$text() // 'ping' in both callbacks
	})
	project.$query().where(p => p.isDeclaration('ping')).count() // 1
})
project.$query(ts.kinds.Identifier).where('pong').count() // 3
```

If the callback throws after the second usage, all three are still spelled `ping`, and the nodes read before still work. This spells out the writes of a simple case. [Rename](#13-rename) also checks aliases, shorthand keys, macros and capture.

### Less obvious cases

| source | answer |
| --- | --- |
| overloads, two interfaces of one name, JavaScript's `var x` twice | several declarations with one address |
| `export { a }`, and `{ x }` in an object | an export occurrence with every role that applies, and a read of the local `x` |
| `A.f()` | the address of `f` where `A` is a namespace, a module or an enum. Otherwise `member` |
| Rust's `a::b::f` as a whole | what `f` means. `a` and `b` have their own |
| Rust's `$x` in a macro | the metavariable's node. No identifier is made up for the text inside it |
| Python's `for item in items: total += item` with `total = 0` above it | `items` and `total` come from outside the loop. `item` is declared in the function, and the loop is its place |
| Python's `global total` | a usage of the outer `total` that neither reads nor writes |
| `this`, Rust's `self` | keywords, so no condition finds them. Python's `self` is a parameter like any other |

## 8. How it is worked out

### The facts

The vocabulary's interfaces are their only source. A refinement inherits them. Where two languages differ, the path is split, a feature says it, or the kind is bound to the path that fits.

| fact | what it says |
| --- | --- |
| scope | which declarations, blocks and modules open one, and where the search goes on. A declaration's own name goes into the scope around it. The root of a parse is no border |
| where something is declared | the `name` of its holder, or the routes through `names`, `declarators` and patterns: all of `const a = 1, b = 2` and `let (a, b)`. An identifier that is itself the item of a declaring slot counts too: `a` in Python's `def f(a)`, `x` in `x => x`. It stays an [`identifier`](2026-09-13-bindings-and-vocabulary-design.md#21-form), and its slot says that it declares |
| where something is referred to | the slot gives the role: `callee`, `parameter`, `method`, `module`. The parts of `A.B` declare in `namespace A.B {}` and refer in `A.B.f()`. A property key is no usage. A shorthand key is both |
| where the declaration lands | JavaScript's `var` skips blocks and loops up to the function, which its path says: `declaration.variable.reassignable.function_scoped` |
| namespace | a type position looks among types, an expression among values. A TypeScript class or enum is in both. Labels, and Rust's lifetimes, macros and macro variables have their own |
| visibility | who sees it, and from where on. Rust's `let` begins after its initializer. A `let` that stands later can be what an earlier closure means. Whether the value is there yet is another question |
| repetition | whether a second one is a new symbol, the same one or a conflict. Python's second `x = 2` is the same. Go's `x, y := …` can reuse `x` and introduce `y` |
| redirection and hiding | Python's `global` leads to the module, `nonlocal` to the nearest function around it that binds the name. A method doesn't see the names of its class body |
| imports, exports, access | the local name, the module, the imported side, the alias, wildcard, namespace, visibility |
| what can't be read | names inside an error are left out. A scope that is decided at run time gives `dynamic` |

Lambdas, catch clauses, loops, comprehensions, `if let` and match arms can declare as well. In Python, a loop's variable, `with … as`, `except … as` and a case's captures land in the function, while a lambda and a comprehension have scopes of their own. In a Rust pattern a bare name can be a constant that is visible there: without the facts to tell, the name stays open. A name that no fact covers is `unclassified`.

**The facts are generated as code.** Each grammar's native module gets a match on kind, form and slot, and the one resolver calls it. No generated table is read at run time (the user, 2026-12-23), and the resolver never asks which language it works for. A transparent wrapper hands the role on to what it holds. The generator refuses a route that leads nowhere and two facts that contradict each other.

### The steps

1. **Collect.** The new code is walked in the order of its slots: scopes, declarations, usages, imports, and the route to each. Nothing is bound before all of a batch is collected.
2. **Declare.** Where each declaration lands, redirection, visibility and merging are worked out for the whole batch. Each symbol gets its address or keeps the one it has. Promises are checked.
3. **Bind.** A usage inside a copy points to the copied declaration, one that points out of it keeps its target, and one with a given address takes that. Only a name without a target is looked up, at its place and per namespace. Open names that the new declarations could settle are looked up again.
4. **Protect.** If a new declaration would hide a target, the usage keeps it. Whether its old spelling still works is the printer's question, or the codemod's. A pattern that used to declare and now means a constant loses its symbol. Its usages don't move to the constant.
5. **Publish.** All of it at once, or nothing: symbols, reverse index, reasons, and the views that have to be read afresh.

The register holds roles, targets and places, and never a view, a parent link or a read. A place is known by its route in its root, never by its text, its address in memory or an output path. After a change everything may be worked out anew. What each remaining usage referred to is carried over.

The same resolver tells the printer and the codemods what a name *would* mean at a place. That question isn't public, since a search by spelling can't answer it.

### Module adapters

An adapter supplies what depends on the module system, with origins and settings as evidence. It answers both ways: what an import reaches, and how a destination can reach a target.

| language | relationships |
| --- | --- |
| TypeScript, JavaScript | script or module, relative imports, package exports, configured paths |
| Python | package roots, relative imports |
| Rust | crate root, inline and external modules, `crate::`, `super::`, `self::` |
| Go | module path, and package scope across sources with imports of their own |
| Java | packages, and the types visible in them across sources |
| C# | shared namespaces and `using`, once it has bindings |

Names the language itself supplies need no adapter. Names of the host, such as `console`, do. In phase 1 there are no settings, so they are `missing-context`. A project never asks a language server.

## 9. Building with references

`project.build` has the engine's builders with the same slots, coercions, options and checks. Its slots also take what the project knows. `engine.build` makes ordinary syntax, and no engine's builder, renderer or editor takes a value that only a project understands.

**Syntax goes first.** A node that fits a slot as syntax goes in as syntax. Only one that doesn't fit, and names something the slot can refer to, becomes a reference. An address always asks for the reference. If a node fits as syntax and fails a check, that is an error and no reason to try the other way. Each item of a list is judged by itself.

| given | what it becomes |
| --- | --- |
| a class declaration for `extends` | a reference, since a declaration can't stand there |
| a named function expression, or Python's `x := 1`, where an expression goes | that expression |
| the `$reference` of the same expression | its name, if it is visible there |
| an identifier | the identifier. If it has a target, it keeps it, as its `$reference` would. A new spelling is looked up where it lands |
| a list of declarations | refused, also with one item. The caller picks one |

**Before it is printed, a reference has a target and no spelling.** Reading the slot back gives the address. In the project it is an occurrence like any other, so queries find it, and two equal references in a list are two occurrences. Its `$type` and `$text()` are `undefined`, and printing doesn't change that.

| where the reference stands | what it asks for | printed, for example |
| --- | --- | --- |
| a type annotation | the type | `Model`, `types.Model` |
| a class's base | the value, in TypeScript | `Model`, `T.Model` |
| the member of an access with a receiver | that object's member | `object.a` |
| `project.call(fn, args)` | a call | `bar(1)` |
| `project.construct(cls, args)` | an instance, in the form the declaration's path names | TypeScript `new Foo(1)`, Python `Foo(1)`, Rust `Foo { a: 1 }` |

`call` and `construct` take an address or a node that names one, and check as the builder does: the number of positional arguments against defaults, rest parameters and every overload, and the required and unknown fields of a struct. A name without a signature is let through. A member needs a receiver.

What a project knows about names it checks in every mode, as early as it can: at the build, when the code goes in, or at the print. The shape of a node is checked as the engine's `verifyStructure` says.

### Copying project syntax

This holds for `project.add` and for every slot of `project.build`, however deep the names stand:

1. **What points out of the copy keeps its target,** wherever the copy lands. A retired target stays an error.
2. **What points into the copy points to the copied declaration.** A copied function reads its own copied parameter. Each copy has its own. If a symbol is declared inside and outside the copy, and a usage would need both, the copy is refused.
3. **What has no target is bound where it lands:** an identifier of an engine, a name built from a text, a name that was open.

```ts
const callee = project.$query().where(p => p.isReferenceTo(load)).find()!
const call = project.build.expression.call({ callee, arguments: [] })
```

`load` is a function of the module. Put into a function with a local `load`, this call still means the module's, just as with `callee: callee.$reference`. If no spelling reaches it from there, printing fails. A new identifier `'load'` would mean the local one.

### Typed references

`RefTo<K>` is the type of an address, and `K` the kind of its declaration. It isn't a node and shows nothing about the symbol. The vocabulary says per slot which kinds can be referred to, apart from the syntax the slot takes (`Slot<G, P, M, Syntax, Target>`). Only a project's builders add those.

```ts
const direct = project.build.expression.call({ callee: load.$reference, arguments: [] })
const shorthand = project.call(load, [])
```

- **`load.$reference` goes wherever `RefTo<V.Declaration.Function.Any<G>>` does,** and reading the callee back gives the same type. A call can also refer to a variable or a parameter: then the target is that, and not the function that will run. A macro's `callee` takes a macro only.
- **The slot decides the namespace.** One `model.$reference` serves both places in `const item: Model = new Model()`. The operand of TypeScript's `typeof` in a type is a value. An import that is only a type can't be constructed.
- **A name that was registered without a kind** has no exact type, and nothing narrows it without evidence.
- **Every use is checked,** also for untyped callers: the project it belongs to, whether it is alive, its kind, its role, its namespace. An address is never given out twice.

### Names from outside, and names promised

`project.register('node:fs', { values: ['readFileSync'], types: ['Stats'] })` states what a module exports, and gives back `{ values, types }`: read-only lists of addresses in the same order. A plain list, `register(module, ['readFileSync'])`, means values. The project trusts it for what it says and nothing more. Whether a file exists on disk decides nothing.

- One export that is a value and a type has one address in both lists, and one import serves both. The same name from two modules is two symbols.
- With a scope of the project in place of a text, the names are **promises**: declarations that will come, for code that refers ahead or in a circle. The declaration that keeps one has to be in that scope, in that namespace, under the name it is exported as. A nested one of the same name doesn't. A promise that isn't kept blocks printing.

### Ownership

- A project takes lists and configs by value, and copies nodes while they live, with their comments and the bytes that can be reused. What the caller does with the original afterwards changes nothing. It refuses expired nodes and nodes of another project.
- A construction that is dropped can be collected, and leaves no name behind. A draft, a callback's builder and a live read never become part of one. A registered name keeps no tree of the caller alive.
- Each printed place owns its structure, and only immutable bytes are shared. What a print needs in between lives in a scope of its own that closes on success and on every failure.

## 10. Printing

`project.print(outputs)` gives a read-only map from path to text, in order. `outputs` maps each path to the contributions that go there, in order: the nodes that `parse` and `add` gave back. Where a destination wants a name of its own for something, it is `{ roots, aliases: [{ target: model, local: 'Base' }] }`, with a declaration, a usage or an address as `target`. A source that came from a file has that file as its default destination. Everything else needs one. A path starts from the project's folder if it has one, and needn't exist.

1. **Collect the destinations** before looking at any usage. Refused are: a path twice, a root of another project, a contribution that is missing or placed twice by accident, a border or an order the language doesn't allow. A piece that was put into a scope with `in` has no place in a text of its own, so an output that would drop or lift it is refused. Who wants to print it builds it inside its tree.
2. **Read the targets** of the usages that are printed, with their namespaces. They were fixed when the code went in. What isn't printed needs nothing.
3. **Choose spellings, imports and exports together,** for all usages of one destination ([below](#choosing-the-spelling)). An unrelated name elsewhere doesn't matter. A capture is reported with the usage and both declarations.
4. **Build ordinary syntax** with the grammar's own builders. Existing syntax and the author's comments are kept. The project remembers which place of the program became which place of the text.
5. **Check all outputs together.** Each text is parsed and compared with what was built. The names are bound again with the same resolver, apart from the project, together with the unchanged code they depend on. Each usage has to lead to its declaration, through any alias that was added, compared place by place and never by spelling. An open name counts as not checked, never as right. Kept bytes and comments are compared too. A new border of a module, or an import that is now visible elsewhere, must not change any meaning.
6. **Give back the text,** or fail with the destination, the place and the reason. If one output fails, none can be saved. The program, the caller's choices and other `outputs` stay as they were.

### Choosing the spelling

For each destination, the first of these that is legal at every usage:

1. the name itself, or its qualified form through its namespace, module or package. What is local to a function can't be reached from outside, unique or not
2. an import of the name that is already there, under its alias
3. an import of the whole module that is already there
4. a new import with a path from the module adapter, and an export where that is allowed

A `local` from `outputs` asks for an alias in this destination. If it can't be used, the output is refused: the printer never makes up a suffix. An alias nobody uses is ignored, and two that contradict each other are refused.

- **A path is checked in both directions:** what it would reach has to be the target. A path the caller gives passes the same check.
- **Exports.** A declaration that was built without a choice of visibility gets the least the arrangement needs. A choice the caller made, an existing export and a public name stay. An output that would need a private declaration, or one whose visibility isn't known, is refused.
- **Imports are combined** in the order of first use. `import type` is written only if every use of it allows that. An import that fits is extended. Otherwise a new one goes after the last import, or after the license, the directives, the docstring, the inner attributes and the module's comments if there is none. A first statement keeps its own comments, and other imports stay as they are.

## 11. Edits, staged changes and saving

A project's nodes have the five [node operations](2026-10-02-node-query-traversal-modification-api-design.md#edits-at-an-occurrence), which return nothing. An edit changes the program in memory at once, and files only when it is saved. A query's `forEach` groups its edits by itself, and `project.transaction(fn)` groups several queries and edits, across contributions ([the example](#editing-after-phase-1)).

- **Everybody reads the state before.** Inside the outermost of these, every query, every field and every nested loop sees the program as it was when it began, with earlier unsaved edits. Only a draft sees its own writes. A nested one joins the one around it. Afterwards nodes are read afresh.
- **It is synchronous.** Async functions, generators and thenables are refused, and so are adding, discarding and saving inside one, and a second write while a draft is open. An error that leaves the callback ends all of it, also one from a nested step that was caught. What the callback does outside sittir isn't undone.
- **Prepare.** The edits of all callbacks are composed by the [rules of the query API](2026-10-02-node-query-traversal-modification-api-design.md#batched-iteration) and applied to a private copy, once per root. No callback runs twice. A changed name keeps its symbol, a replaced one starts anew. A reference without a spelling can't be edited as text.
- **Publish.** The affected roots, scopes, usages and promises are checked together, and then everything becomes visible at once: code, addresses, reasons. The caller's old nodes of the changed roots expire. If a check fails, or nothing was changed, everything stays valid as it was.

**Before anything is written,** `staged`, `diff`, `files` and `save` build and check the same output as `print`. An output that is refused leaves the program as it is, ready for another try. An earlier preview never decides what a later call writes. A change to a root, a dependency, an option or `outputs` makes the project work an output out again.

**Saving**

- Before the first write, the whole batch is checked: every output, every promise, and the files on disk. A file that has changed since it was read, or a new path that is already taken, refuses the save. New files are created so that they never overwrite one. The project never deletes an old file because another arrangement has no use for it.
- Each file interceptor runs once per file. One that refuses or skips a file ends the save.
- If a write fails, the files written before it are restored in reverse order, without the interceptors. A file this save created is removed only if it is provably still that file, and otherwise left and reported (the user, 2026-12-25). Whatever couldn't be put back is named with its path.
- That covers ordinary errors. There is no journal for a crash, and no protection from another program that writes at the same moment.

A save makes the saved state the new baseline. `discard()` goes back to the last baseline, names included.

## 12. What the codemods stand on

The user named three uses for transforms (2026-12-10: "I guess all three are goals"): everyday codemods, lowering a construct for a language that lacks it, and moving code between languages. All three match by portable path, rewrite portable structures, and write back only what changed. This spec has the first.

- **One codemod, every language.** It is written over paths and features, once. Where a language lacks one, the types refuse it. There is no code per language: a difference is two paths or a feature.
- **It runs in a project,** also on one source in memory.
- **It is made of what every caller has:** queries, node edits, a transaction. A caller's own codemod can be as short as `calls.forEach(call => call.$replaceWith(rewritten(call)))`. `rename(target, name)`, `inline(declaration)` and `extract(input, name)` are helpers on top. They join the transaction around them, or run in one of their own. One that has to see what another did starts after that one's transaction.
- **It writes through the portable builders,** so an operand that can't stand bare gets its parentheses ([builders, section 11](2026-12-25-builders-design.md#11-parentheses)).
- **It refuses rather than guesses.** A missing feature, an open name in the way or a missing piece of evidence is a refusal that names the places.

**What it changes, it changes in place.** The helper compares the structure it was given with the one it wants, by identity and then slot by slot:

| the value | what happens |
| --- | --- |
| the same object | nothing |
| a new object of the same path | compared slot by slot. Addresses with `===`, and role, form and receiver by themselves |
| another path, another scalar, something new | set at its slot. If the slot needs a holder that isn't there, as a Python function's return type does, it is built as a build does it |
| an operator, an access level, a keyword | set at the token that spells it (the user, 2026-12-10: "Yes, in place"). A rename sets an identifier's own text |
| a list | edited as the draft's array. Items that stay keep their bytes and comments, a removed one takes its comments along, and the list's gaps are written anew (the user, 2026-12-10: "Keep the rebuild") |

- A match remembers its place for the pass, and its original node, so that a moved `0x1F` doesn't become `31` (the user, 2026-12-10: "Runner lookup"). An ordinary projection pays nothing for that.
- Edits nest: an inner one goes along when its node is kept or moved, and is dropped with it.
- **A comment goes with its node** (the user, 2026-12-25). So a codemod that puts something in the place of a usage puts the comments beside the usage next to it.

**What is checked before anything leaves the project:**

1. The changed roots are parsed and bound again when the transaction is published: every usage has to have the target it should have. Names without a spelling wait for the print.
2. Each output is compared with the structure that was meant, and each kept node by kind and exact text. Usages in unchanged code are checked as well.
3. **Bytes.** Which intervals of a source may change is fixed before anything is changed, imports and exports included. Everything outside them has to be identical. A changed list may change its holder's range, and in it the comments are compared, in order (the user, 2026-12-10: "Compare comments too"). A wider render never widens the permission.
4. The first difference is reported with its place, and nothing is written.

**Text edits for editors.** For a source that exists, the project gives the original offset, the old length in bytes and the new text of each change. Several changes in a row are given relative to the original. Replaying them gives the checked output, and they stay valid after the project is closed.

## 13. Rename

**Input:** a declaration or a usage, and a new name.

1. It takes `p.isDeclarationFor(node).or(p.isReferenceTo(node))`, each name once. A later `let` of the same name in Rust is another symbol. For an exported name it follows the links between modules, and tells an imported name from its local alias.
2. It refuses if
   - a declaration isn't in the project, or is a member
   - a usage in the scope is `dynamic`
   - the new name is already declared in the same scope
   - at some usage the new name would mean a nearer declaration (**capture**)
   - some other usage of the new name would now mean the renamed declaration (**reverse capture**)
   - renaming one role of a symbol would tear it from the other, or change the other side of an export
3. It sets the names. An ordinary rename changes the bytes of identifiers and nothing else.

```rust
fn area(w: u32, h: u32) -> u32 {
    let w = w * 2; // doubled
    w * h
}
```

The `let w`, renamed to `scaled`:

```rust
fn area(w: u32, h: u32) -> u32 {
    let scaled = w * 2; // doubled
    scaled * h
}
```

The `w` in the initializer is the parameter, since a `let` is visible only after it. Renamed to `h` instead, the `let` would take over the `h` below it. That is a reverse capture and refused, and so is renaming `x` to `y` in `const y = 1; function f(x) { return x + y; }`.

In Python the module's `total`, renamed to `grand_total`, changes in a function that says `global total`, in that line and in `total += n`. Without `global`, `total += n` is the function's own and stays.

- **Imports.** Renaming the local side of `import { a }` writes `import { a as b }` ([imports and exports](2026-09-13-bindings-and-vocabulary-design.md#36-imports-and-exports)). Two forms have no such spelling and are refused by name: Python's `import a.b`, which declares `a`, and Java's import of one type.
- **Shorthand keys.** `{x}` becomes `{x: y}` ([section 16](#16-evaluation-order-and-shorthand-keys)).
- **Macros.** Rust's macro calls aren't parsed into names. A rename refuses, and lists the places that spell the name (the user, 2026-12-10: "Refuse, list sites"): the token in `println!("{}", w)`, and the one hidden in the text of `println!("{w}")`, for which it names the call.
- **Members** aren't renamed, nor anything that is reached through a type. The object before the dot is a name like any other.

## 14. Inline

**Input:** the declaration of a variable, with its value.

1. The symbol has one declaration, with a value, and nothing else writes to it.
2. Each name in the value means the same at every usage as at the declaration.
3. The move doesn't change what runs or what is read ([section 16](#16-evaluation-order-and-shorthand-keys)). A literal goes to every usage, and so does a name whose value can't have changed since. Any other value goes only to a single usage in the same block, with no statement between, that is sure to run (the user, 2026-12-10).
4. Each usage is replaced by the value, in its original spelling. A usage that needs a name, as `global total` does, is refused.
5. The declaration goes, and the comments beside it with it. The comments beside a usage stay there.

```ts
const rate = 0.2; // VAT
const tax = price * rate;
```

becomes `const tax = price * 0.2;`. And

```rust
let base = width + 1;
let area = base * height;
```

becomes `let area = (width + 1) * height;`. With `let width = 3;` between the two lines it is refused, because `width` would mean the second one.

## 15. Extract

**Input:** an expression, or a run of statements in a block, and a new name.

**A variable.** A declaration with the expression goes before the statement that holds it, and the name takes the expression's place. The name must mean nothing at either place. It builds `declaration.variable.constant`, or the path above it in a language without that one.

**A function.** The statements become a function in the scope of the top-level declaration around them, right after it.

- Its parameters are the names it uses that are declared in the function around it, in the order of first use. A parameter takes the type that its declaration writes, if it writes one.
- A name that the statements declare and the rest reads is returned. Two or more are refused in this version.
- It refuses statements that leave the run (`return`, `break`, `continue`, `?`, `yield`, `await`), write a name from outside, or read the receiver. It also refuses where the language needs a type that nothing writes.
- The statements keep their bytes and comments. The call refers to the new function by its address, and its arguments keep their targets.

```python
def report(items):
    total = 0
    for item in items:
        total += item.price
    print(f"total: {total}")
```

The first two statements, extracted as `sum_prices`:

```python
def report(items):
    total = sum_prices(items)
    print(f"total: {total}")


def sum_prices(items):
    total = 0
    for item in items:
        total += item.price
    return total
```

`items` is declared by `report`, so it becomes the parameter. `total` is declared in the run and read after it, so it is returned. The loop alone is refused, since it would write a `total` from outside. In TypeScript the parameter is written `items: Item[]` if the original says so, and the return type is left to `tsc`. In Rust the same is refused unless `total` is declared with a type, since a function's return type has to be written.

## 16. Evaluation order and shorthand keys

The user settled both on 2026-12-22.

**Inline and extract refuse a move that could change whether an expression runs, how often, in what order, or what it reads.** If the project can't show that a move is safe, it refuses and says why. Parsing and binding again can't find these cases, so they have fixtures of their own.

| move | why it is refused |
| --- | --- |
| inline `v` in `const v = tick(); const y = flag && v;` | the call would be skipped when `flag` is false |
| extract `tick()` from `flag && tick()` into a variable before the statement | the call would always run |
| inline `x` in `let n = 1; const x = n; n = 2; return x;` | `n` has changed by the time it is read |

**Renaming `x` to `y` writes `{x}` as `{x: y}`.** The key keeps its name, so whoever reads the object sees no difference.

## 17. What it doesn't do, and what comes later

- **No types.** Nothing is inferred and no overload is chosen. In `obj.method` the project knows `obj`, and `method` is a member.
- **Nothing is run.** Names that exist only through macro expansion, a preprocessor, `eval`, `exec` or `globals()` stay open. A cycle of imports can be printed, and whether it runs safely is another question.
- **One language per project.** Dependencies are registered or found by an adapter, and not resolved inside.
- **No tidying.** Unused imports aren't removed, code isn't moved around, files aren't watched.
- **Rust.** The resolver is shared. The codemods come to Rust with the portable layer.

**Lowerings,** and then **translation,** get specs of their own. A lowering finds what to rewrite by path: the paths whose feature the target lacks. It asks the resolver for a free temporary name. A translation reads one language's projection and builds in a project of the other language. The projection has to carry the comments first: today it drops them ([issue 1033](https://github.com/refactory-lang/sittir/issues/1033)). Which declaration becomes which is stated, and never found by name.

## 18. Checks

- **Fixtures.** Every declaration, its usages and every refusal is labeled and compared exactly, in both storages, for parsed and for built code: [section 7](#7-examples), a `nonlocal` through a function without the name, a method that skips its class, a loop variable read after the loop, wildcards, Go's mixed redeclaration. Each codemod has pairs of before and after per language, and one refusal per reason.
- **Identity.** An address survives a rename, a merge and a failed batch. A shadowing or an equally named declaration never takes over a usage.
- **Printing.** Together, apart, and together again: the same targets, and the first bytes again. Refused outputs leave the project as it was. Two projects on one engine, and closing in any order, leave nothing behind.
- **Saving.** Skipped files, failing writes and files changed on disk leave no half-written batch.
- **Bytes.** A rename on the corpora touches identifiers only. Tested on their own: wider joins, text beyond ASCII, CRLF, lost comments, missing parentheses, an edit inside inserted text.
- **Language servers as a second opinion,** in the corpus workflow: typescript-language-server, rust-analyzer, pyright, gopls, jdtls. Each answer to "go to definition" is compared with the project's. Agreements, differences, open names by reason and partial answers are counted per grammar, and the number of agreements may only rise. A server is never asked at run time.
- **The first user is sittir's own generator,** which keeps names and imports by hand today. With a project it has to write the same bytes.
- **Cost.** Collecting, binding, planning, printing and checking are measured apart, next to a parse of the same code, on ARM64. An engine without a project costs what it cost before. Changing a long list item by item must not hold memory that grows with the square of its length ([probe](../probes/2026-12-10-list-rebuild-growth/README.md)).

## 19. Considered and dropped

| idea | why not |
| --- | --- |
| rebuilding with `$with` up to the root, as a codemod does it today | each rebuilt holder's gaps are written anew, so the file changes in places the codemod never touched |
| splicing text into the source | indentation and nested edits would be computed by hand, and until the next parse the text has no tree |
| resolving each file by itself | a Go package, two TypeScript scripts and code without files need more than one |
| looking a name up when it is read | the answer would depend on the moment, and a later declaration could take over |
| a public `resolve`, `use` or `findReferences`, and objects for usages | queries ask the same, and a hit is the node itself |
| going on with the old name after its declaration was removed | it would silently mean something else |
| tree-sitter's `locals.scm` | the queries differ from grammar to grammar and say too little. The vocabulary has the facts. The model of scopes comes from Néron, Tolmach, Visser and Wachsmuth, *A Theory of Name Resolution* (2015) |
