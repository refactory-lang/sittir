# Queries

A query finds nodes in code: in a file, below a node, or in a whole project. It says what is wanted, and reads no more than the answer needs. The same views and conditions work everywhere, and the edits a search leads to go through them too. A node a query returns is the node an accessor would reach: the same members, at the same place.

**Status:** approved by the user (2026-12-25). What isn't built is marked here and in its section. The work is in the [plan for native queries](../plans/2026-12-22-native-queries.md). Four rulings of 2026-12-28 change it, each quoted where it stands: recorded conditions move to `filter` ([section 1](#1-at-a-glance)), a built or edited tree is to be queryable ([section 2](#2-where-a-query-starts)), a parent is offered only where the walk can give one ([upward navigation](#upward-navigation)), and `not` complements inside `some` ([section 4](#4-conditions)). Two rulings of 2026-12-29 stand in upward navigation: a returned node's type carries its route, and a root list is the parent of its items.

| section | state |
| --- | --- |
| [1. At a glance](#1-at-a-glance) | |
| [2. Where a query starts](#2-where-a-query-starts) | built, except `$query(K)`, the verbs on `$query()` itself, and projects. Not built: `$query()` on a leaf, and [upward navigation](#upward-navigation) |
| [3. The views](#3-the-views) | built, except `count()` and `some()` without a condition, and the upward steps |
| [4. Conditions](#4-conditions) | texts of slots, keywords, flags, patterns, `at`, `count` and `some` are built, each on what the slot's getter gives; the node's own text isn't, nor the 2026-12-28 rule for `not`, nor the refusal of a test that was made and not returned |
| [5. Portable paths](#5-portable-paths) | built, partly in JavaScript, except [conditions by the vocabulary's names](#conditions-on-a-portable-path) |
| [6. In a project](#6-in-a-project) | not built |
| [7. Edits at a hit](#7-edits-at-a-hit) | not built |
| [8. Edits in a loop](#8-edits-in-a-loop) | not built |
| [9. How a query runs](#9-how-a-query-runs) | the walk and the slot tests run in Rust for code that was read, and in JavaScript for what was built or changed; the rest is planned |
| [10. Two evaluators, one meaning](#10-two-evaluators-one-meaning) | built, with two known differences |
| [11. Later](#11-later) | |
| [12. What must hold](#12-what-must-hold) | |

## 1. At a glance

```ts
const ids = root.$query(rs.kinds.Identifier);
const xs = ids.where('x');
xs.find();                              // the first x, or undefined
xs.count();                             // 7
ids.where(/^get/).some();               // is there a name that begins with get?

const definitions = moduleRoot.$query(py.kinds.FunctionDefinition);
definitions.where(f => f.name.match(/^test_/)).map(f => f.name());

fn.$query().parameters.filter(isTyped).find(hasDefault);   // in python
```

- **An accessor returns a value, a view describes a selection.** `fn.parameters()` is the array it always was. `ids` and `xs` read nothing. `find`, `count` and a loop do, each time from the start.
- **`where` is a description, `filter` is a function.** A condition is recorded once and tested in Rust, so a node that fails it never reaches JavaScript. `filter` takes any function, and each node it sees has to be read.
- **Recorded conditions are to move to `filter`** (the user, 2026-12-28: "Yes, decided: recorded conditions are `filter`"). *Not built, and one name is open:* what the verb that takes a plain JavaScript function is then called. Until it is built, every example here uses today's names.

What works today, for the first search: `root.$query().$descendants.ofType(rs.kinds.Identifier).filter(id => id.$text() === 'x')`.

## 2. Where a query starts

| call | what it goes over |
| --- | --- |
| `node.$query()` | everything below the node, a view for each of its slots, and, where the node was reached through a walk, its [parent and ancestors](#upward-navigation) |
| `node.$query(K)` | the same as `node.$query().$descendants.ofType(K)`. *Not built* |
| `engine.query(node)`, `engine.query(node, K)` | the same, asked of the engine; works for a leaf too, which has nothing below it |
| `project.$query()`, `project.$query(K)` | the whole project ([section 6](#6-in-a-project)). *Not built* |

`node.$query()` offers:

- **`.parameters`, `.name`, …** A view for each slot, over what the accessor of that name returns. A slot with one value gives one item or none. A list node that is the slot's value is one item. A view is no function: `fn.parameters()` gives the array, `fn.$query().parameters` the view. Where the getter reads through a wrapper, `call.$query().arguments` gives the items of `call.arguments()` in order, each with the route an edit of it needs. A repeated keyword follows [section 3](#3-the-views).
- **`.$children`** The node's direct children.
- **`.$descendants`** Everything below the node, each parent before its children. The node itself isn't in it.
- **The verbs of [section 3](#3-the-views)**, which go over `$descendants`: `node.$query().where(…)`. A slot of the same name comes first; `$descendants` always works. *Not built.*

Rules:

- **Children and descendants are what stands in the slots:** no punctuation, no comments, and no flag such as `static`. A value that is one fixed word, such as rust's `i32` or python's `pass`, comes as the number of its kind, as its accessor gives it. They come in the order in which the form holds its slots, which on every source of the corpora is the order of the code.
- **A union of kinds** has the slots that all of them have.
- **A built or edited tree can be searched as it stands** (the user, 2026-12-28: "Approve the target; mechanism proposed first"), with no render and no parse in between, in both storages, with the same views, conditions and order of hits. This replaces the rule of 2026-12-25 that only code that was read can be searched. A built node, the copy that `$with` returns, a tree after `$update` and every part of them offer `$query()`. How it is done is in [section 9](#code-that-was-built-or-changed). A leaf has no children and no descendants; `$query()` on it isn't built, and until it is, a leaf is asked through `engine.query(leaf)`. A snapshot and a bare kind number are not nodes of a tree and have no `$query()`.
- **By type,** every built node with slots has `$query`, as a read one does, and its views hold built nodes. The empty form of a kind has the views of the full kind, so an empty block can still stand wherever a block can.
- **A draft that is still open has no `$query()`** (the user, 2026-12-29: "why would I want a, say I were transforming a node, I would be querying the prior state...."). Inside a function given to `$update` or `$withEdits` the caller searches the node itself: `fn.$query()` finds the code as it was, and `fn` stays so until the function ends. Hits are edited through the loop of [section 8](#8-edits-in-a-loop). Once the edit has returned, the tree it made can be searched.
- **`$update` ends the queries made before it** on that tree. A view, or a walk that was begun, refuses its next step in both storages: "this node was read before an edit changed its tree: read it again from its root". An `$update` that fails or writes nothing ends none.
- **`$with` and `$withEdits` end none.** They return a copy and leave the receiver as it was, so a view over the receiver goes on.
- **An unknown name** on `$query()` is refused, and so is writing to it. Symbols and `then` read as `undefined`, so nothing breaks when JavaScript itself looks for them.
- **A kind is asked for** by its number, by a supertype, or by a [portable path](#5-portable-paths). A path the language doesn't have finds nothing. Something that is no kind is an error.

### Upward navigation

*Not built.* `$parent` and `$ancestors` stand on a query facet, on a view whose items are still nodes of the tree, and on the stand-in a recorded condition gets. They are no members of a node: a node that `find()`, `at()` or a loop returns, or that a JavaScript function is given, has exactly the members of one reached by hand, and asks through its own `$query()`.

```ts
const ids = root.$query(K.Identifier)
const hit = ids.find()
hit?.$query().$parent                  // a view of one node, or of none
ids.$parent                            // the parents of the whole selection
ids.$ancestors.ofType(K.FunctionDefinition)
ids.where(i => i.$ancestors.ofType(K.FunctionDefinition)
  .some(f => f.name.eq('main').and(f.is('async'))))
```

- **A parent is offered only where the walk can give one** (the user, 2026-12-28: "Parent would only be visible where traversal supports it"). A node reached by an accessor or returned by a query keeps the route it was reached by, in both storages, and that route is what an edit of it uses; reading it costs an accessor nothing. A node that stands alone, with no route, has no `$parent` and no `$ancestors` on its facet. A route whose tree has changed since is refused.
- **The types know it, for a node a query returns** (the user, 2026-12-29). What a view hands out carries a mark in its type only, so after `root.$query(K.FunctionDefinition).find()`, `fn.$query().$parent.find()` and `fn.$query().$ancestors.ofType(K.ClassDefinition).find()` need no test, cast or assertion. The mark is kept through `ofType`, a recorded condition, a window, `find`, `at`, a loop, a slot's own view and a further upward step, and is lost by a mapping to other values. A node's plain type and the root have no `$parent`. No generated type changes. Measured in a prototype of the types alone: python's type instantiations go from 118.9 M to 133.8 M (+12.5 %), typescript's from 47.4 M to 49.2 M (+3.8 %).
  - A node an accessor returns (`fn.parameters()`) offers the steps at run time, by its route, but not by type. Marking accessor results is a second step with a design of its own, because it changes what the generated portable build types accept.
  - `includes(node)` takes a plain node.
  - *Open:* with the mark, a type guard a caller writes over the plain type, `filter((n): n is T.Call.Parsed => …)`, no longer fits the parameter. A `filter` signature that still takes such a guard is tried first; if none works, the break is its own decision before anything is built.
- **`$parent` goes back over one `$children` edge.** `node.$query().$parent` starts at the node, `node.$query().$descendants.$parent` at each descendant. A list that `$children` shows is the parent of its items; a holder that exists only in storage is passed through to the nearest node `$children` shows. Reading through a wrapper's getter gives an item no other parent. `$ancestors` runs from the parent to the root, without the node itself, and may climb above the node a query started at. It ends at the root that owns the node, in a project too.
- **An item of a list that is its own root has that list as its parent, and nothing above it** (the user, 2026-12-29). Such an item has a route in both storages. An edit through it is still refused ("this list stands alone"), because the route doesn't keep the list alive; see the [rendered-text design](2026-12-16-textref-rendered-text-design.md#routes-on-borrowed-views).
- **A view of parents** holds each input's parents in order, repeats included; a root adds none. The steps after it see the kinds of the parents. `ids.$ancestors.at(0)` picks once over the whole sequence, and a window applies where it is written.
- **In a recorded condition** each step is taken from the item the condition is about, also inside a test on a slot's items. `$parent` has one node or none, `$ancestors` any number. `ofType`, a window, `at`, `count` and `some` apply to them as to a slot. `i.$parent.name.eq('main')` asks for a parent that has that name. At a root `some` fails and a count is 0. That differs from a node with no route, where the question is an error.
- **Each node returned has its own route** for an edit, and two returns of one node follow the rules of a batch for two edits of one place. A bare keyword can be gone over while its holder is known; once returned it is a number, with no route. A hole in a list is no node, and has no parent to ask for.

## 3. The views

| verb | what it does |
| --- | --- |
| `ofType(K)` | keeps the nodes of a kind, and their type |
| `where(condition)` | keeps the nodes the [condition](#4-conditions) holds for |
| `slice(from, to)` | keeps a window |
| `filter(fn)`, `map(fn)`, `flatMap(fn)` | as on an array. A type guard in `filter` narrows |
| `find()`, `at(i)` | one item, or `undefined` |
| `some()`, `count()` | whether there is one, how many there are. *Not built without a function* |
| `find(fn)`, `findIndex(fn)`, `some(fn)`, `every(fn)`, `reduce(fn)` | as on an array |
| `includes(node)` | whether this very occurrence is among them. Two nodes with the same text are two |
| `forEach(fn)` | runs `fn` for each item and groups the edits it makes ([section 8](#8-edits-in-a-loop)) |
| `for (const x of view)`, `[...view]` | reads as it goes |

- **The steps run in the order they are written.** `view.slice(0, 1).where('x')` asks whether the first item is an `x`. `view.where('x').slice(0, 1)` takes the first `x`. `view.filter((_, i) => i === 1).ofType(K)` looks at the second item of `view`, whatever its kind.
- **`slice` and `at` count as arrays do,** with negative, fractional and missing numbers.
- **There is no `length`, `first` or `toArray`.** Reading everything is written `[...view]`.
- **A slot that is a keyword's presence** gives one value, `true` or `false`.
- **A keyword that can be repeated** gives its keywords one by one (the user, 2026-12-25), as a condition sees them. For `from ...a import b` the accessor `dots()` returns `3`, and `$query().dots` has three items, each the number of the dot's kind.

## 4. Conditions

```ts
ids.where('x');                                       // the whole text
ids.where(/^get/);
functions.where(f => f.name.match(/^_/).and(f.name.match(/^__/).not()));
functions.where(f => f.parameters.some(p => p.name.eq('x')));   // in python
classes.where(c => c.members.count().gt(3));
calls.where(c => c.arguments.at(0).eq('x'));
```

A condition is recorded: the function gets a stand-in for the node, calls its tests and returns the result. It runs once per kind, not once per node, and anew for each call of `where`, so a value from outside is the one it had at that call. A condition that can't be right is refused when the view is made, or, where the kinds aren't known yet, at the first node of the kind.

| test | holds when |
| --- | --- |
| `where('x')`, the same as `where(n => n.$text.eq('x'))` | the node's whole text is `x`. *Not built* |
| `where(/p/)`, the same as `where(n => n.$text.match(/p/))` | the node's whole text matches. *Not built* |
| `n.slot.eq('x')`, `n.slot.match(/p/)` | some item of the slot has that text, or matches |
| `n.slot.eq(true)`, `n.slot.eq(false)` | the keyword is there, or isn't |
| `n.is('async')`, `n.slot.is('async')` | the node, or some item of the slot, has that modifier |
| `n.slot.some()`, `n.slot.some(p => …)` | the slot has an item; it has one item for which all of this holds |
| `n.slot.at(i).eq('x')`, `n.slot.at(i).match(/p/)` | the item at that place passes, counted as an array counts: `at(-1)` is the last. A place past either end fails |
| `n.slot.count().eq(2)`, `.lt`, `.lte`, `.gt`, `.gte` | the slot has that many items |
| `a.and(b)`, `a.or(b)`, `a.not()` | both, one, or not |

- **Two tests can be met by two items.** `n.ps.some(a).and(n.ps.some(b))` holds when one parameter meets `a` and another `b`. `n.ps.some(p => a(p).and(b(p)))` asks for one that meets both. `not` turns the finished condition round.
- **Inside `some`, `p` can be any kind the slot holds.** `p.name` is allowed when at least one of those kinds has a `name`. A name none of them has is an error.
- **A test on a slot the item doesn't have fails, and `not` turns that round** (the user, 2026-12-28: "New meaning: `not` complements"). So an item of a kind without the slot fails `p.name.eq('x')` and meets `p.name.eq('x').not()`. This replaces the rulings of 2026-12-27, by which a condition was only about the kinds that have the slots it reads. *Not built: the code still has the rule of 2026-12-27.*

  | `f.parameters.some(p => p.name.eq('x').not())` | until now | from now |
  | --- | --- | --- |
  | `def f(x: int)` | no | no |
  | `def f(y=1)` | yes | yes |
  | `def f(y)`, whose plain `y` has no `name` | no | **yes** |
  | `def f(*x)` | no | **yes** |

  Asking one item for slots that no one kind has together, as in `p.name.eq('x').and(p.pattern.eq('x'))`, is refused today and is false for every item from then on.
- **`where` over several kinds takes the slots they all have.** A form without a slot fails every test on it and `not` around it holds, as [below](#keywords-and-slots-a-form-doesnt-have), which is the rule `some` now shares. Whether `where` may name a slot only some of its kinds have, and narrow its nodes by it, is a step of its own, because it would also narrow their type.
- **A place and a count are whole numbers,** and a count is never negative. Anything else is refused when the view is made.
- **The whole text** can be asked of a kind that has `$text()`. A text made of parts is asked by its parts, and the refusal names them: typescript's `#p` by `n.content.eq('p')`, rust's `'a` by `n.name.eq('a')`.
- **Texts are compared as they are written.** Nothing is cut off, decoded or folded. After a portable path a test compares [what the portable read gives](#conditions-on-a-portable-path).
- **What the function may return:** a recorded condition, and nothing else. `n => n.name === 'x'` gives a plain `false` and is refused.
- **Every test it makes has to be part of what it returns** (the user, 2026-12-31: "Refuse && and ?: (Recommended)"). JavaScript's own operators can't join tests: `a && b` returns `b` and drops `a`, and `a ? b : c` drops `a`. `where` sees a test that was made and isn't in the condition, inside `some` as well, and refuses it with what to write: `a.and(b)`, `a.or(b)`, `a.not()`. Two tests made first, of which a flag picks one, are refused too, so each is made in the branch that returns it. *Not built: today the other test is dropped without a word.*
- **`||` can't be seen.** `a || b` returns `a` and never makes `b`, so only `a` is tested. The lint rule `@typescript-eslint/no-unnecessary-condition` reports all three operators here, and the JSDoc of `where` names it.
- **A value from outside** is written in as it is: `where(needle)`, `n.name.eq(needle)`.

### Keywords, and slots a form doesn't have

| the slot, on this form | `eq(true)` | `eq(false)` | `eq(true).not()` |
| --- | --- | --- | --- |
| there, and set | holds | fails | fails |
| there, and not set | fails | holds | holds |
| not on this form | fails | fails | holds |

Four things are kept apart everywhere:

- **Nothing in the slot:** a missing value, an empty list, a keyword that isn't there. It has no items, and `count().eq(0)` holds. An empty string is one item.
- **A hole in a list,** as in typescript's `[a, , b]`: the getter gives `null` for it, so it is an item. `count()` and `some()` include it, and places count past it: `b` is at 2. It has no text and is no node, so `eq` and `match` fail on it, and so does every condition inside `some`, `not` included. A binding's anchored step, a leading or trailing `.` in its pattern, names a node, as in tree-sitter, so it skips holes.
- **No such slot on this form.** Every test on it fails, `count().eq(0)` too. Only `not` around it holds.
- **An error:** an unknown slot, a wrong value, a read that is over. It is reported, and no `not` turns it into a hit.

### Patterns

A pattern means what JavaScript means by it with the flag `u`, whether or not the flag is written.

- **Every other flag is refused,** also inside the pattern, such as `(?i:a)`. So are look-ahead, look-behind and back-references (the user, 2026-12-24). `filter` takes any of them.
- **`\w`, `\d` and `\b` know ASCII only.** On the names `café`, `x٣`, `plain` and `naïve_ünïcode`, `^\w+$` finds `plain`. Letters and digits of every script are `[\p{L}\p{N}_]` and `\p{Nd}`.
- **Rust runs a translation** of the pattern, in a time that grows with the text alone. It can differ in two places: a character that a newer Unicode version has put into another class, and `\B` in Node, which looks inside a pair of code units. A pattern that grows too large, such as `\p{L}{1,1000}`, or names a property Rust doesn't know, gets an error that says so.

## 5. Portable paths

`root.$query().$descendants.ofType(engine.kinds.portable.expression.call)` finds what the guard `is.portable.expression.call` holds for, in every language.

- **Some paths are decided by the kind alone.** Others need a look at the node: `declaration.member.method.public` is a method with the modifier. *Today those run in JavaScript after the kinds are found; they are to run in Rust with the rest.*
- **A node is judged by itself.** A python method under `@staticmethod` reads as a function, because the decorator stands around the `def`. That stays until the walk can ask the enclosing node (the user, 2026-12-23: "Accept for now"). Then `ofType`, the guard and the portable read have to agree.

### Conditions on a portable path

```ts
const P = engine.kinds.portable, nodes = root.$query().$descendants;
const calls = nodes.ofType(P.expression.call);

calls.where(c => c.callee.some(t => t.name.eq('f')));             // f(), o.f(), rust's a::f() and f::<T>()
calls.where(c => c.callee.some(t => t.name.eq('f')).and(c.arguments.count().eq(1)));
nodes.ofType(P.declaration.function).where(f => f.result.eq('T'));
```

*Not built.* Today a condition after a portable path still has the grammar's slots, so it works in one language: rust has `function` where python has `callee`, and typescript and c# refuse `callee` because a form of theirs has none.

- **After a portable path a condition has the vocabulary's names:** the slots, the modifiers and the [fields](2026-09-13-bindings-and-vocabulary-design.md#37-fields-only-a-condition-has) such as `name` and `result`. The grammar's own names are refused there, and the message gives the vocabulary's: rust's `c.function` is `c.callee`.
- **It takes what the path declares** (the user, 2026-12-31: "Yes (Recommended)"), also where a form beneath the path lacks it. That form fails the test, and `not` turns it round, as for [any slot a form doesn't have](#keywords-and-slots-a-form-doesnt-have). `expression.call` declares `callee` and `arguments`. C#'s `new() { … }` has no callee and typescript's `new Foo` no arguments, so with only what every form has, the second condition above would be refused in both languages. After a namespace it is what every kind has that the language reads there: python's getter and setter both have a `result`, the one from its `type` and the other from its `returnType`.
- **The last `ofType` before it decides** (the user, 2026-12-31: "The last ofType decides (Recommended)"): after a portable path the vocabulary's names and texts, after a grammar's own kind the grammar's. After `.ofType(P.declaration.function).ofType(ts.kinds.FunctionDeclaration)` it is `f.returnType.eq(': T')`, and with the two swapped `f.returnType.eq('T')`.
- **A test compares what the portable read gives** (the user, 2026-12-31: "As the read gives it (Recommended)"): a text as it is, and everything that has a path by its code as it is written. So a condition never contradicts the structure, and one condition fits every language:

  | source | the grammar's text | after a portable path |
  | --- | --- | --- |
  | typescript `o.#f`, python `o.__f` | `#f`, `__f` | `f`, and `is('privateName')` tells it from `o.f` |
  | typescript `function g(): T` | `: T` | `T` |
  | java `C::new`, go `import _ "m"` | `new`, `_` | the same |
  | rust `a::f()` | `a::f` | the same |

  `name.eq('#f')` finds nothing then, and is no error.
- **`count`, `some` and `at` go over the structure's list.** `c.arguments.count()` is 0 for `g()` in every language. After the grammar's own kind they go over what the grammar's slot holds, which for python's `g()`, typescript's `new A()` and c#'s `new A()` is one item, the argument list itself.
- **`name` compares a name,** whatever the source spells it with (the user, 2026-12-29: "As written"). Where a form's `name` holds no text:

  | in the slot | source | compared |
  | --- | --- | --- |
  | a string without an escape | `"f"() {}` | `f` |
  | a number | `0() {}`, `0x10() {}` | `0`, `0x10` |
  | `identifier.computed` around one of these | `["f"]() {}`, `[0]() {}` | `f`, `0` |
  | a qualified name | c# `namespace A.B { }` | `A.B` |
  | anything else | `"\u0066"() {}`, `[f]() {}`, `[Symbol.iterator]() {}`, `const { a } = o` | no name: `eq` and `match` fail |

  Nothing is decoded, in neither evaluator. What stands in the slot can still be asked: `m.name.some(k => k.expression.eq('Symbol.iterator'))`.
- **The `key` of a pair and the `export` of a specifier compare like every other slot,** a string with its quotes. In python `{a: 1}` has the variable `a` as its key and `{"a": 1}` the text, and `key.eq('a')` finds the first only.
- **A hit is a node of the path for which the condition holds.** `not` turns the condition round and never the path.

## 6. In a project

```ts
const classes = project.$query(ts.kinds.ClassDeclaration).where(p => p.name.eq('Model'));
const declarations = project.$query().where(p => p.isDeclaration('Model'));
const uses = project.$query().where(p => p.isReferenceTo(model));
const inside = uses.where(p => p.inSubtree(root));
```

The [projects spec](2026-12-25-projects-design.md#6-questions-a-caller-can-ask) says what a project is, which questions there are and what each means. For queries it adds a source and those conditions, and nothing else changes:

- **The source** is every root the project holds, in the order they came in, each with everything below it. A walk never follows a usage to its declaration. A hit that was only copied into the project can do there what the project allows, and doesn't become a parsed node by it.
- **The conditions** combine with all others. Outside a project they don't exist. One the language doesn't support is refused before the search, even where there would be nothing to search.
- **`ofType`, `where`, `slice` and `filter` keep a hit's place in the project.** `map` and `flatMap` return whatever the function does.
- **A search for the usages of one symbol** can start from the project's register of them. It has to give the same hits in the same order as a walk.

## 7. Edits at a hit

A node that a query returns knows where it stands, as one reached by hand does. The [spec of the switch](2026-12-16-textref-rendered-text-design.md#routes-on-borrowed-views) says how. So it can be changed there, in five ways, and all of them return nothing:

| call | one value | item `i` of a list |
| --- | --- | --- |
| `node.$update(d => { … })` | changes the node itself | the same |
| `node.$replaceWith(v)` | `d.slot = v` | `xs[i] = v` |
| `node.$remove()` | `d.slot = undefined`, refused where the slot can't be empty | `xs.splice(i, 1)` |
| `node.$insertBefore(...vs)` | refused | `xs.splice(i, 0, ...vs)` |
| `node.$insertAfter(...vs)` | refused | `xs.splice(i + 1, 0, ...vs)` |

`d` is the draft of the node that holds it, and `xs` the list there.

- **They mean exactly what that line on the draft means:** what is accepted, what is wrapped, and what becomes of [the comments](2026-12-16-textref-rendered-text-design.md#reads-and-writes). What stands between the items afterwards is the [formatting spec's](2026-12-25-formatting-design.md) matter. The [drafts](2026-12-16-textref-rendered-text-design.md#list-operations-on-drafts) decide it, and the types refuse what they can.
- **A list that would become too short is refused** at the end, when the whole edit is known. Inserting nothing does nothing.
- **A root stands nowhere.** It is changed with `$update`.
- **By itself, each call is an edit of its own** and is done when it returns.

There is no `$edit` (the user, 2026-12-20).

## 8. Edits in a loop

```ts
// In f(a, b, c) and g(d, e), let the hits be the arguments b and d.
hits.forEach(arg => arg.$remove());
// Now the calls read f(a, c) and g(e).

let next = 0;
root.$query(ts.kinds.Identifier).where('x').forEach(id => {
	id.$update(d => { d.text = 'x' + ++next; });
	id.$text();                         // still 'x'
});
// The first x is x1 now, the second x2.
```

**`forEach` groups the edits of its loop into one.** The functions run at once, one after the other, and everything they read is the code as it was. The edits are put together at the end and made in a single step.

- **The selection stands before the first edit.** Nothing removed shifts a later hit, nothing inserted becomes one.
- **Each `$update` gets a draft of its own,** from the code as it was. Draft and builders are over when its function ends.
- **A loop inside a loop** belongs to the outer one. A project's edits go to the [project](2026-12-25-projects-design.md#11-edits-staged-changes-and-saving), which can group several loops with `transaction`.
- **It is all or nothing.** An error, a conflict or a result the grammar refuses undoes the loop, also when the error came from an inner loop and was caught. What the function did outside semmetree isn't undone. Then the nodes read before still work. So they do when nothing was changed.
- **It is synchronous.** An async function, a generator and a returned promise are refused. Other results are ignored.

### How the edits come together

- **By place, never by number.** An edit belongs to the node, slot and item it was made at. An edit inside an item goes where the item goes: with it when it is moved, into each copy when it is copied, away with it when it is removed.
- **What doesn't touch adds up.** The same removal, clearing or assignment twice counts once. Two texts, numbers or booleans are the same when they are equal, two nodes only when they are the same node with the same changes.
- **Two different values for one place are refused,** and so is replacing what another edit removes.
- **Insertions always add up,** in the order of the calls, also of one node put in twice. For a list: what was put at the front, then for each old item what goes before it, the item or its replacement, and what goes after it, then what was added at the end.
- **A draft that puts the old items into another order** decides that list alone. Another edit that adds, removes, replaces or moves items there is refused. Edits inside its items are fine.

```ts
fns.forEach(fn => root.$update(d => { d.statements.push(testFor(fn)); }));
// The tests stand at the end, in the order of the functions.
```

### Other loops

`for (const id of ids)`, `[...ids]` and the other verbs group nothing. In them an edit is made at once, and the walk is over with it. The next step throws, and the first edit stands:

> Query input changed during iteration. Use query.forEach(...) to batch edits or project.transaction(...) for project edits.

## 9. How a query runs

**Everything before the first function of the caller runs in Rust:** the walk, the kinds, the conditions, the windows, and a `count` or `find` that follows them. From that function on, JavaScript goes step by step in the written order, and a `where` there asks Rust about the nodes in hand. *Today the walk, the kinds and the slot tests run in Rust. Windows, `find` and the paths of section 5 that need a look are done in JavaScript.*

| asked for | Rust stops | comes back |
| --- | --- | --- |
| `some()` | at the first hit | yes or no |
| `count()` | at the end | one number |
| `find()`, `at(2)` | at that hit | it, or nothing |
| `at(-2)` | at the end, and holds the last two on the way | it, or nothing |
| a loop, or a function next | when a batch is full | the hits of that batch |

- **Only hits come back.** No node that failed, no text of the file, no positions to test in JavaScript.
- **Batches grow** from 1 hit through 4, 16, 64 and 256 up to 65,536. The first hit comes quickly, and a long result costs few calls. Every batch size gives the same items in the same order.
- **Nothing stays open in Rust between two batches.** JavaScript holds where to go on, as plain data. Stopping early needs no call. Each hit carries its own place, never that of the batch.
- **An upward step reads the walk's own stack.** The nodes above the one being tested are the ones the walk is standing in, above the route of the node the query started at, so a parent costs no link, no index and no second structure. A candidate is tested before any route is made for it, and a rejected one gets none. A plan without upward steps carries nothing more than today. *Not built.*
- **A returned parent has the route an edit uses,** which is the front part of the route of the node it was reached from, holders that only storage has included. No wrapper around a node, no pointer to a parent and no index from child to parent exists for queries alone. *Not built.*
- **A window counted from the end** needs the number of items first. Rust counts them, then reads the window.
- **A plan is compiled once per engine,** its patterns with it, and kept in a cache with a limit. It holds no node and no file.
- **What crosses is numbers and the texts that were given,** not JSON. *Not built: today the plan and the results are JSON.*
- **A change to the code, a release or the end of the engine stops a walk** at its next step, and also hits that have been fetched and not looked at. A change that failed doesn't.

### Code that was built or changed

**JavaScript walks what was built or changed. Where it reaches a part that stands as it was read, Rust searches that part.** After an edit in a long file that is the path from the root to the edit and what stands beside it. Code that was only read keeps the path above, at no cost.

- **Rust gets those parts in one call** with several starts, not in a call for each.
- **The order is the order of the slots,** as everywhere ([section 2](#2-where-a-query-starts)).
- **What is a hit** follows one rule in Rust and in JavaScript: a node or a leaf always, a word held as the number of its kind only where its slot shows that kind as a named one. So `pass` is a hit, and the `+` of `a + b` isn't.
- **In arena storage the walk reads the records** and makes a node only for a hit.
- **A condition on a changed node is tested in JavaScript,** by the evaluator of [section 10](#10-two-evaluators-one-meaning). It asks the node for its slots by name. No generated table is read.
- **A text condition on a built or changed node with parts** renders that node, as the table below says.
- **Where a print leaves a tree standing as read,** all of it is Rust's again. No print does so today.

### Where a text comes from

| asked for | its text |
| --- | --- |
| the node's own text (`$text`) | what `$text()` returns |
| a leaf or a word in a slot | its spelling |
| a word the source doesn't spell out | its kind's own text (the user, 2026-12-25), so parsed and built code answer alike. The automatic semicolon after `foo()` in `foo()⏎bar();` is `\n`, the end of a go file is the NUL character. A word the parser adds to repair broken code counts as one of these (the user, 2026-12-25): `terminator.eq(';')` finds a statement whose `;` is missing, and the root's `$errors` lists every added word. Broken code between the tokens of a word doesn't change its text either. This is about queries only: a portable read hands back what holds such a word as the node ([portable API, section 2](2026-12-25-portable-api-design.md#2-what-a-parse-returns)) |
| a node with parts in a slot, as it was read | the code of that node as it was read, with everything between its parts. In python, `n.callee.match(/^self\./)` finds the calls of `self`'s methods |
| a value nobody read, as in a guard on a built node | what the model knows exactly. If that isn't enough, the test is refused. Nothing is rendered to guess |
| the text of a built or changed node that has parts, in a query's text condition | its rendered text (the user, 2026-12-29: "test the rendered text, yes"), so `calls.where(c => c.callee.match(/^self\./))` finds a built `self.run()` as it finds a parsed one. Only such a condition renders, and only the node it asks. A name, a literal and a keyword have their exact text without rendering. |

## 10. Two evaluators, one meaning

Rust tests conditions for code that was read. The portable guards test the same conditions in JavaScript, for any value in hand, as generated code. The generator has an evaluator of its own besides (`plan-holds.ts`), and the tests hold Rust's answers against it. All of them read the slots by the model's numbers, never by the parser's fields. The generated conditions of the portable paths know a few tests more than `where` offers: the first, the last or the only item of a list, or those after the first. **Every operator has to pass the same cases in Rust and in JavaScript, against results written down independently.** Before JavaScript answers for changed code, two more tests stand: every operator on every slot of every node of the corpora, through both, with the same answer; and for changed code, where Rust has no answer to compare, a tree that is edited, searched, printed and parsed again gives the same hits.

Where the two still differ, each stated in `query-open-differences.test.ts`:

- a test for a trailing comma on a node that wraps its list, as in rust's `g(1u8, 2,)`: JavaScript finds it, Rust doesn't;
- a word the grammar spells in more than one way, as the prefix of python's `UR'a'`: JavaScript reads the one spelling its accessor returns, `ur`, and Rust the text as it is written, which is right.

**Why two:** testing in JavaScript alone would send every candidate's text across, or read every candidate. On the measured files that costs up to 1.4 times and up to 16 times as much. The [measurements](../probes/2026-10-08-one-query-evaluator/README.md) have the numbers. Rust alone would cost a guard a call of 1.3 to 19 µs, against about 1 µs in JavaScript.

## 11. Later

- **Siblings, `within` and `containing`.** Parents and ancestors are in [upward navigation](#upward-navigation).
- **Removing or replacing by value** instead of by place.
- **A shorter way to write a condition,** `n => n == needle`. A function's source doesn't show the values it captured, so nothing reads it at run time. A step before the type check could rewrite such a line. That is an experiment of its own, and `where(needle)` stays.
- **A condition as a tree-sitter query,** for tools that run queries themselves. It is exported only if it finds exactly the same in every supported binding, and otherwise refused by name. semmetree itself never runs an exported one.

### What an exported query can hold

- **Not:** a negated text test on a slot with several values, two texts at one such slot, a test for an item by its place, the absence of a slot without a field, anything inside a token, a hidden kind or a node that forwards to its content, the steps of a view, and an upward step unless the whole condition can be said exactly.
- **Patterns** only where Rust's `regex` and JavaScript with and without `u` agree: ASCII characters and classes that aren't negated, `^`, `$`, groups, alternatives and the usual repeats. Not `.`, `\w`, `\d`, `\s`, `\b`, `\p{…}` or characters outside ASCII. `#eq?` is always exact.
- **How it is built.** Each alternative of the condition becomes a pattern of its own. All tests on a slot share one capture, a test stands inside the pattern it belongs to, and it sits only on a capture that is never empty, since the bindings disagree about an empty one.
- **Before it ships:** a test for each refusal, and both bindings compared with semmetree's own answer on the measured files.

## 12. What must hold

- `x.slot()` and `[...x.$query().slot]` have the same items. Only for a repeated keyword the accessor gives their number instead.
- A condition selects the same nodes in Rust and in JavaScript.
- After a portable path a condition agrees with the portable read: where the structure has the text `t` in a slot, `eq(t)` holds for that slot.
- A hit is the same node, at the same place, as one reached by hand, whatever the batch size. Neither has `$parent` as a member, and their two `$query()` facets give the same parent, the same ancestors in the same order, and the same place for an edit of each.
- A function of the caller sees the items and numbers of the view as written. No step is moved past it.
- A rejected node is never read: `where('x').count()` makes no node in JavaScript, and `where('x').find()` at most one.
- An edit that fails or changes nothing leaves every view and every begun walk usable. An edit in place that succeeds ends the walks on that code. `$with` returns a copy and leaves the walks on its input as they were.
- After a loop of edits there is one change of the tree, and none if nothing was changed.
- On a file whose query took more than a millisecond, a change that makes it more than twice as slow stops the work, and so does any difference in the hits that nobody can explain.

The [plan](../plans/2026-12-22-native-queries.md) lists the test cases.
