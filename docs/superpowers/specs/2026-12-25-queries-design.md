# Queries

A query finds nodes in parsed code: in a file, below a node, or in a whole project. It says what is wanted, and reads no more than the answer needs. The same views and conditions work everywhere, and the edits a search leads to go through them too.

**Status:** approved by the user (2026-12-25). What isn't built is marked here and in its section. The work is in the [plan for native queries](../plans/2026-12-22-native-queries.md).

| section | state |
| --- | --- |
| [1. At a glance](#1-at-a-glance) | |
| [2. Where a query starts](#2-where-a-query-starts) | built, except `$query(K)`, the verbs on `$query()` itself, and projects |
| [3. The views](#3-the-views) | built, except `count()` and `some()` without a condition |
| [4. Conditions](#4-conditions) | Slot text, keywords, flags, patterns, `at`, `count` and slot `some` are built. They test what the getter gives. The node's own text is pending. [Projected portable fields](#the-name-of-an-item) and nested conditions at an index are planned |
| [5. Portable paths](#5-portable-paths) | built, partly in JavaScript |
| [6. In a project](#6-in-a-project) | not built |
| [7. Edits at a hit](#7-edits-at-a-hit) | not built |
| [8. Edits in a loop](#8-edits-in-a-loop) | not built |
| [9. How a query runs](#9-how-a-query-runs) | the walk and the slot tests run in Rust; the rest is planned |
| [10. Two evaluators, one meaning](#10-two-evaluators-one-meaning) | built, with five known differences |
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

What works today, for the first search: `root.$query().$descendants.ofType(rs.kinds.Identifier).filter(id => id.$text() === 'x')`.

## 2. Where a query starts

| call | what it goes over |
| --- | --- |
| `node.$query()` | everything below the node, and a view for each of its slots |
| `node.$query(K)` | the same as `node.$query().$descendants.ofType(K)`. *Not built* |
| `engine.query(node)`, `engine.query(node, K)` | the same, asked of the engine; works for a leaf too, which has nothing below it |
| `project.$query()`, `project.$query(K)` | the whole project ([section 6](#6-in-a-project)). *Not built* |

`node.$query()` offers:

- **`.parameters`, `.name`, …** A view for each slot, over what the accessor of that name returns. A slot with one value gives one item or none. A list node that is the slot's value is one item. A view is no function: `fn.parameters()` gives the array, `fn.$query().parameters` the view.
- **`.$children`** The node's direct children.
- **`.$descendants`** Everything below the node, each parent before its children. The node itself isn't in it.
- **The verbs of [section 3](#3-the-views)**, which go over `$descendants`: `node.$query().where(…)`. A slot of the same name comes first; `$descendants` always works. *Not built.*

Rules:

- **Children and descendants are what stands in the slots:** no punctuation, no comments, and no flag such as `static`. A value that is one fixed word, such as rust's `i32` or python's `pass`, comes as the number of its kind, as its accessor gives it. They come in the order in which the form holds its slots, which on every source of the corpora is the order of the code.
- **A union of kinds** has the slots that all of them have.
- **Only code that was read can be searched.** A built node, a draft and the changed copy that `$with` returns have no text of their own yet: render it, parse the text and search that. The same goes for a part of a changed copy that nobody touched: it is refused, "changed after it was parsed" (the user, 2026-12-25), because an answer from the old text wouldn't fit the new tree.
- **An unknown name** on `$query()` is refused, and so is writing to it. Symbols and `then` read as `undefined`, so nothing breaks when JavaScript itself looks for them.
- **A kind is asked for** by its number, by a supertype, or by a [portable path](#5-portable-paths). A path the language doesn't have finds nothing. Something that is no kind is an error.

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
- **Inside `some`, `p` can be any kind the slot holds.** `p.name` is allowed when at least one of those kinds has a `name`, and an item of another kind doesn't match (the user, 2026-12-27: "Test fails on those kinds"). On the grammar recorder a python parameter can be nine kinds, and three have a `name`; without the rule the example above would be refused. A name none of them has is still an error, and so is asking one item for slots that no one kind has together, as in `some(p => p.name.eq('x').and(p.pattern.eq('x')))`. `where` over several kinds still takes only the slots they all have. `p.is('async')` follows the same rule, as `n.slot.is('async')` does.
- **A condition inside `some` is about the kinds that have the slots it reads** (the user, 2026-12-27: "Skip it"). `p.name.eq('x')` is about the kinds with a `name`, `a.and(b)` about those of both sides, `a.or(b)` about those of either, and `a.not()` about the same ones as `a`. So on the grammar recorder `some(p => p.name.eq('x').not())` asks for a parameter that has a name other than `x`, and `def f(y)`, whose plain `y` has no `name`, doesn't match.
- **`where` differs on purpose.** There a missing slot fails every test and `not` around it holds, as [below](#keywords-and-slots-a-form-doesnt-have). A `where` callback can only name slots that all its kinds have, so the difference shows only on a form without the slot. Letting `where` narrow its nodes the same way is a step of its own, because it would also narrow their type.
- **A place and a count are whole numbers,** and a count is never negative. Anything else is refused when the view is made.
- **The whole text** can be asked of a kind that has `$text()`. A text made of parts is asked by its parts, and the refusal names them: typescript's `#p` by `n.content.eq('p')`, rust's `'a` by `n.name.eq('a')`.
- **Texts are compared as they are written.** Nothing is cut off, decoded or folded.
- **What the function may return:** a recorded condition, and nothing else. `n => n.name === 'x'` gives a plain `false` and is refused. JavaScript's `&&`, `||` and `? :` can't be recorded: `a && b` quietly returns `b`. Write `a.and(b)`.
- **A value from outside** is written in as it is: `where(needle)`, `n.name.eq(needle)`.

### The name of an item

**Planned portable fields.** Use the ordinary `name` field of the [shared vocabulary interface](2026-09-13-bindings-and-vocabulary-design.md#shared-interfaces-and-projected-fields). A recorded `some` selects an item and the condition on `name` tests its written identifier. `eq` and `match` always compare the text of the field they receive. There is no name-specific predicate.

For a parsed Python file `root` containing `o.f(2)`, these grammar queries work today. The examples use the current recorder verb `where` until it moves to `filter`.

```ts
const nodes = root.$query().$descendants
const calls = nodes.ofType(py.kinds.Call)
calls.where(c => c.callee.eq('o.f'))                         // hit
calls.where(c => c.callee.match(/^f$/))                      // miss
calls.where(c => c.callee.some(t => t.property.eq('f')))     // hit
```

The next conditions require the planned [portable recorder](#5-portable-paths). The selector and the condition methods already exist. The new part is the field available on each eligible form.

```ts
const portableCalls = nodes.ofType(py.kinds.portable.expression.call)
portableCalls.where(c => c.callee.some(t => t.name.eq('f')))
portableCalls.where(c => c.callee.some(t => t.name.match(/^f$/)))
portableCalls.where(c => c.callee.some(t => t.name.eq('f')).not())
```

The first two find `f()`, `o.f()` and `get().f()`. They miss `f.g()`, `o["f"]()` and the outer call of `f()()`. The third asks whether **no** callee item has the name `f`. Moving `not()` inside `some` would ask a different question.

**Names without identifier text.** The [typed name markers](2026-09-13-bindings-and-vocabulary-design.md#when-a-name-has-no-identifier) preserve why a form has no identifier. Neither marker is text. In a mixed selection, the receiver and lambda arms cannot satisfy an identifier name comparison. Negating a comparison does not test for anonymity. Preserve the distinction when compiling the same condition for JavaScript and Rust.

**Invocations have targets.** A call or macro invocation does not itself implement `Named`. The ordinary grammar slots in Rust are `CallExpression.function` and `MacroInvocation.callee`. Today one can test their exact spelling with the following.

```ts
const rustNodes = rustRoot.$query().$descendants
rustNodes.ofType(rs.kinds.CallExpression).where(c => c.function.eq('f'))
rustNodes.ofType(rs.kinds.MacroInvocation).where(m => m.callee.eq('f'))
```

On the planned portable recorder, both use `callee`. The broad call selector includes macro invocations. Narrow to the macro path for the second query.

```ts
const paths = rs.kinds.portable
rustNodes.ofType(paths.expression.call)
  .where(c => c.callee.some(t => t.name.eq('f')))
rustNodes.ofType(paths.expression.call.macro)
  .where(m => m.callee.some(t => t.name.match(/^f$/)))
```

| Rust input | Broad call selection | Macro-only selection |
| --- | --- | --- |
| `f()()` | Inner `f()` only | None |
| `f!()()` | Inner `f!()` only | Inner `f!()` only |
| `super::f!(g)` | `super::f!(g)` | `super::f!(g)` |
| `f::g!(f)` | None | None |
| `a::f::<T>()` | `a::f::<T>()` | None |
| `o.0()` | None | None |

The walk visits inner occurrences independently. Never search qualifiers, arguments, type arguments, token groups or expansions. A macro definition supplies its own declared name. A simple identifier is a terminal value even when stored as a string. The final identifier in `super::f` qualifies despite the keyword qualifier. A keyword alone supplies no name. A raw identifier such as `r#type` keeps its spelling.

**Position and absence.** Today `slot.at(i)` returns a text reference with `eq` and `match`. To test any field of the indexed item, extend that reference with the same nested `some` as the slot. The proposed `n.slot.at(i).some(t => t.name.eq('f'))` selects the original position first, including holes and negative indexing. A hole, an out-of-range position, an empty slot or an unnamed item fails the positive comparison. Never compact a list to its named items before indexing.

Resolve the fields before applying the usual shared-slot and narrowing rules. If no possible arm supports the field, reject it even under negation. Keep an unsupported arm distinct from a present optional field with no value. The existing inner `some` rules above still govern negation until the general narrowing change.

### Other shared fields

The [shared interfaces](2026-09-13-bindings-and-vocabulary-design.md#other-shared-interfaces) cover both physical and projected fields. The [revised vocabulary](../probes/2026-12-29-portable-vocabulary/README.md) uses the canonical `module` slot in both the vocabulary and TypeScript binding. It declares `HasResult` and `HasGenericTarget` in `read/fields.ts` and the owner-specific bindings in `read/index.ts`. The shipping type import still uses `source`. The examples below use existing condition operators and require the planned portable recorder. The declarations alone do not extend the runtime query API.

```ts
// Rust: let g = a::f::<T>
const apps = rustNodes.ofType(paths.expression.instantiation)
apps.where(a => a.genericTarget.eq('a::f').and(a.name.eq('f')))

// TypeScript: import { B } from "m" and type T = import("m").Foo
const tsNodes = tsRoot.$query().$descendants
const tsPaths = ts.kinds.portable
tsNodes.ofType(tsPaths.type.expression.call.import)
  .where(i => i.module.some())
tsNodes.ofType(tsPaths.statement.import)
  .where(i => i.module.some())

// TypeScript: function f(): T and get x(): T
tsNodes.ofType(tsPaths.declaration.function)
  .where(f => f.result.eq('T'))
tsNodes.ofType(tsPaths.declaration.member.accessor.getter)
  .where(g => g.result.eq('T'))
```

`genericTarget` reads the entire applied expression while `name` reaches its final identifier. Both import conditions inspect the ordinary `module` slot. The type import keeps its own `qualifier`. A dynamic import remains a call. The `result` comparisons read the written `returnType` or a getter's `type`. A construct signature (`new (): T`) and a constructor function type (`new () => T`) also supply `T` through `type`. An index signature (`[k: string]: T`) describes a property lookup and supplies no callable result. An absent annotation fails the positive test. A Go `results` list never supplies a scalar `result`, even when it has one item.

### Keywords, and slots a form doesn't have

| the slot, on this form | `eq(true)` | `eq(false)` | `eq(true).not()` |
| --- | --- | --- | --- |
| there, and set | holds | fails | fails |
| there, and not set | fails | holds | holds |
| not on this form | fails | fails | holds |

Three things are kept apart everywhere:

- **Nothing in the slot:** a missing value, an empty list, a keyword that isn't there. It has no items, and `count().eq(0)` holds. An empty string is one item.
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

**Today** a portable path selects occurrences. Conditions still read grammar getters. Rust's `call_expression` has `function`, so `callee` is refused there. Across TypeScript calls the `import` arm lacks `callee`. A window between two selections always acts on its input at that point.

**Planned portable fields.** A portable selection also carries its vocabulary contract into the recorder and nested item recorders. Resolve the winning form's canonical slots, [inherited spellings and local projections](2026-09-13-bindings-and-vocabulary-design.md#inherited-slots-with-boundto) before checking availability and recording the condition. A required shared slot must still be available across the selected forms. A missing slot on an import arm is never invented. Testing a field present only on some arms of a top-level union requires the separate narrowing work. `some` already admits fields supported by some item kinds.

- On a shift, `p.left.eq('x')` and `p.operand.eq('x')` compile to the same guarded test. On a member, `t.name` follows the active declaration to `property` on the eligible arms. On an instantiation it can traverse several steps. Preserve the terminal occurrence and route. Reaching it by two names adds no child, visit or duplicate hit.
- Resolve a shared field by the interface that declares it. Within a mixed portable item condition on `Named.name`, only the [participating forms](2026-09-13-bindings-and-vocabulary-design.md#which-forms-supply-a-name) and the terminal identifier qualify. An unrelated field with the same spelling cannot join that contract. For example, `function local() {}` as an expression can expose its physical `name` on its concrete interface without supplying the name of a callee. Reject ambiguous shared declarations. Do not silently shadow a different physical field.
- Keep grammar-only conditions and returned grammar nodes on their existing accessors. A numeric selection alone never activates portable projections. When a query combines numeric and portable selectors, intersect their occurrence sets and retain the explicit portable contract for later conditions in either order. Recording a later selector never changes an earlier condition. A proven equivalent grammar route may be reused. An incompatible collision must be diagnosed.

The guard and the condition must both hold for the same occurrence. Where one claim refines another, the choice agrees with the portable read even when the chosen form fails the condition. A negated condition still selects only occurrences that pass the guard. Two matching claims do not duplicate a hit. Two occurrences already in the input keep their order and their separate places.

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
- **It is all or nothing.** An error, a conflict or a result the grammar refuses undoes the loop, also when the error came from an inner loop and was caught. What the function did outside sittir isn't undone. Then the nodes read before still work. So they do when nothing was changed.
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
- **A window counted from the end** needs the number of items first. Rust counts them, then reads the window.
- **A plan is compiled once per engine,** its patterns with it, and kept in a cache with a limit. It holds no node and no file.
- **What crosses is numbers and the texts that were given,** not JSON. *Not built: today the plan and the results are JSON.*
- **A change to the code, a release or the end of the engine stops a walk** at its next step, and also hits that have been fetched and not looked at. A change that failed doesn't.

### Where a text comes from

| asked for | its text |
| --- | --- |
| the node's own text (`$text`) | what `$text()` returns |
| a leaf or a word in a slot | its spelling |
| a word the source doesn't spell out | its kind's own text (the user, 2026-12-25), so parsed and built code answer alike. The automatic semicolon after `foo()` in `foo()⏎bar();` is `\n`, the end of a go file is the NUL character. A word the parser adds to repair broken code counts as one of these (the user, 2026-12-25): `terminator.eq(';')` finds a statement whose `;` is missing, and the root's `$errors` lists every added word. Broken code between the tokens of a word doesn't change its text either. This is about queries only: a portable read hands back what holds such a word as the node ([portable API, section 2](2026-12-25-portable-api-design.md#2-what-a-parse-returns)) |
| a node with parts in a slot | the code of that node as it was read, with everything between its parts. In python, `n.callee.match(/^self\./)` finds the calls of `self`'s methods |
| a value nobody read, as in a guard on a built node | what the model knows exactly. If that isn't enough, the test is refused. Nothing is rendered to guess |

## 10. Two evaluators, one meaning

Rust tests conditions for code that was read. The portable guards test the same conditions in JavaScript, for any value in hand, as generated code. The generator has an evaluator of its own besides (`plan-holds.ts`), and the tests hold Rust's answers against it. All of them read the slots by the model's numbers, never by the parser's fields. The generated conditions of the portable paths know a few tests more than `where` offers: the first, the last or the only item of a list, or those after the first. **Every operator has to pass the same cases in Rust and in JavaScript, against results written down independently.**

On a native walk Rust tests the portable path and its condition together before returning hits. A count returns just the number. The guard, the portable read and the walk agree on which form holds, including the required enclosing node once upward steps are available. The same agreement on built and edited trees depends on queries over those live trees and their incoming paths.

Compile every projected field through the same winning bindings as the [portable read](2026-12-25-portable-api-design.md#reading-a-projected-field). Generate the recorder's available fields, JavaScript checks and Rust plans from that one result. Keep the item's kind, guard, child steps and terminal comparison together. For an identifier terminal compare the original token even if a capture keeps only part of it. Check the actual grammar kind, including compact text and keyword exclusions. Testing the current token requires the whole-text operation. Ordinary child, text, pattern and presence tests handle the other cases. Neither evaluator needs a name-specific operator, runtime role table or JavaScript callback per item.

Where the two still differ, each stated in `query-open-differences.test.ts`:

- a test for a trailing comma on a node that wraps its list, as in rust's `g(1u8, 2,)`: JavaScript finds it, Rust doesn't;
- a word the grammar spells in more than one way, as the prefix of python's `UR'a'`: JavaScript reads the one spelling its accessor returns, `ur`, and Rust the text as it is written, which is right.

In one case both differ from the getter: **a hole in a list,** as in typescript's `[a, , b]`. The getter gives `null` for it, so it is an item, and counts and places should include it. Both evaluators skip it. It concerns `Array.elements` in typescript, `ArrayRankSpecifier.expressions` and `ArrayType.rank` in C#, and `Alternation.terms` in regex.

**Why two:** testing in JavaScript alone would send every candidate's text across, or read every candidate. On the measured files that costs up to 1.4 times and up to 16 times as much. The [measurements](../probes/2026-10-08-one-query-evaluator/README.md) have the numbers. Rust alone would cost a guard a call of 1.3 to 19 µs, against about 1 µs in JavaScript.

## 11. Later

- **Parents:** `$ancestors`, siblings, `within` and `containing` wait for links to the parent in Rust.
- **Removing or replacing by value** instead of by place.
- **A shorter way to write a condition,** `n => n == needle`. A function's source doesn't show the values it captured, so nothing reads it at run time. A step before the type check could rewrite such a line. That is an experiment of its own, and `where(needle)` stays.
- **A condition as a tree-sitter query,** for tools that run queries themselves. It is exported only if it finds exactly the same in every supported binding, and otherwise refused by name. sittir itself never runs an exported one.

### What an exported query can hold

- **Not:** a negated text test on a slot with several values, two texts at one such slot, a test for an item by its place, the absence of a slot without a field, anything inside a token, a hidden kind or a node that forwards to its content, and the steps of a view.
- **Patterns** only where Rust's `regex` and JavaScript with and without `u` agree: ASCII characters and classes that aren't negated, `^`, `$`, groups, alternatives and the usual repeats. Not `.`, `\w`, `\d`, `\s`, `\b`, `\p{…}` or characters outside ASCII. `#eq?` is always exact.
- **How it is built.** Each alternative of the condition becomes a pattern of its own. All tests on a slot share one capture, a test stands inside the pattern it belongs to, and it sits only on a capture that is never empty, since the bindings disagree about an empty one.
- **Before it ships:** a test for each refusal, and both bindings compared with sittir's own answer on the measured files.

## 12. What must hold

- `x.slot()` and `[...x.$query().slot]` have the same items. Only for a repeated keyword the accessor gives their number instead.
- A condition selects the same nodes in Rust and in JavaScript.
- A hit is the same node, at the same place, as one reached by hand, whatever the batch size.
- A function of the caller sees the items and numbers of the view as written. No step is moved past it.
- A rejected node is never read: `where('x').count()` makes no node in JavaScript, and `where('x').find()` at most one.
- An edit that fails or changes nothing leaves every view and every begun walk usable. An edit that succeeds ends the walks on that code.
- After a loop of edits there is one change of the tree, and none if nothing was changed.
- On a file whose query took more than a millisecond, a change that makes it more than twice as slow stops the work, and so does any difference in the hits that nobody can explain.

The [plan](../plans/2026-12-22-native-queries.md) lists the test cases.
