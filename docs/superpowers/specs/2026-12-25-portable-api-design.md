# Portable API

One API for every language. The same path names a call, a class or a getter in Python, Rust and TypeScript, the same structure describes it, and the same call builds it. Code written against it needs no knowledge of a grammar.

**Status:** approved by the user (2026-12-25). What isn't built is marked here and in its section.

This document says how the portable API reads, builds and is typed, and how it is generated. Which paths, slots and modifiers there are, what they are called and which language has them is in the [vocabulary spec](2026-09-13-bindings-and-vocabulary-design.md).

| section | state |
| --- | --- |
| [1. The engine](#1-the-engine) | built |
| [2. What a parse returns](#2-what-a-parse-returns) | built |
| [3. What a structure holds](#3-what-a-structure-holds) | built |
| [4. What a build takes](#4-what-a-build-takes) | built, except parentheses and the path above a missing one |
| [5. Modifier steps](#5-modifier-steps) | not built ([plan](../plans/2026-11-13-portable-generated-builders.md), Task 10) |
| [6. The types](#6-the-types) | built, except the engine type over a composition |
| [7. How a build finds its form](#7-how-a-build-finds-its-form) | built |
| [8. Several grammar kinds under one name](#8-several-grammar-kinds-under-one-name) | built |
| [9. The generated code](#9-the-generated-code) | built; go leaves out 95 places and java 70 |

## 1. The engine

```ts
using engine = await createEngine(python, { api: 'portable' });

const file = engine.parse('class C:\n    @property\n    def x(self):\n        return 1\n');

const getter = engine.build.declaration.member.accessor.getter({
	name: 'x',
	statements: [{ $path: 'statement.return', expression: 1 }]
});
engine.render(getter);                    // @property⏎def x(self):⏎    return 1
engine.render(engine.build.file(file));   // the source again
```

The same `getter({ … })` on a typescript engine writes `get x() {⏎  return 1;⏎}`. No language's getter takes `parameters`; the python builder writes `self` by itself.

| call | what it does |
| --- | --- |
| `parse(source)` | reads a source and returns its structure ([section 2](#2-what-a-parse-returns)) |
| `build.<path>(input)` | builds a node of the language from a structure |
| `project(node, carried?)` | gives the structure of a node: one this engine built, or one that another engine of the same language parsed or built. `carried` is called for each node that stayed a node, with the reason |
| `render(node)` | writes a built node |
| `is.<path>(value)` | says whether a value reads as that path or one below it: a node, the id of a grammar kind, or a token's text |
| `kinds.<path>` | names the path for a query |
| `isNode(value)` | tells a node that stayed in a structure from the structures around it |
| `release`, `scope`, `dispose` | as on every engine. A structure holds nothing to release |

- **A structure and a node are two things.** A structure is plain data without a language, and can be stored as JSON as long as no node stayed in it. A build turns it into a node of one language. `render` takes nodes, and `build` takes structures and this engine's nodes. A node of another engine comes over as its structure: `project(node)`.
- **To print a parsed file as it stands,** use an ordinary engine. The portable one writes what it built.
- **Editing and queries are the ordinary engine's.** Its queries take portable paths: `root.$query().$descendants.ofType(engine.kinds.portable.expression.call)`.
- **Guards need no engine.** `python.is.portable.type.primitive.integer(x)` works once the language is imported.
- **A guard asks for what its path names, and for nothing more:** `is.declaration.member.method.public(x)` holds for a public static method too.
- **It sees the value alone,** not what stands around it, so a python method reads as if it had no decorators. That stays until queries run in Rust, where a test can ask the enclosing node (the user, 2026-12-23: "Accept for now").
- **`is` and `kinds` hold the paths the language reads,** each language its own. Another path is a type error. Untyped code that asks a query for one gets nothing.

## 2. What a parse returns

```ts
{ $path: 'file', statements: [
	{ $path: 'declaration.type.class', name: 'C', bases: [], members: [
		{ $path: 'declaration.member.accessor.getter', name: 'x', …,
		  statements: [{ $path: 'statement.return', expression: { $path: 'literal.number.integer', $value: 1 } }] }] }] }
```

**The whole file, at once, as plain data.** Every slot is materialized by the time the read returns. The [planned inherited and projected fields](#reading-an-inherited-slot) can forward to data already present on the structure.

- **Every root reads as `file`,** whatever its grammar calls it. A grammar whose root has no such path isn't generated.
- **What the vocabulary can't express stays in its slot as the node itself:** a kind no path claims, a node a syntax error sits on, a modifier no form builds. A build passes it through. In python's `x = = 1` the `1` stays a node. So does whatever holds a token that the parser only made up, such as a missing `)`: it is never read as if it stood there (the user, 2026-11-08).
- **Nothing is lost silently, except comments.** A parse returns a structure that holds everything of the file but its comments, or it throws `ParseErrors` with the number of errors and the place of the first. It throws when an error sits on the file itself, as in python's `f(`. *Comments are to be carried in the structure (the user, 2026-12-28: "Carry them in the structure"), which ends the exception; not built. A structure carries its own comments in `$trivia`, with the sides `leading`, `trailing` and `inner` (the user, 2026-12-28), and a node without comments has no `$trivia`. The shape is the direct API's, exactly, an empty list's comments included (the user, 2026-12-28: "we can follow the exact shape used in the low-level api"). A comment beside a bare value reads through the value's long form (the user, 2026-12-28: "The value's long form"): in `f(a, /* two */ b)` only the value with a comment reads as `{ $path: 'identifier', $value: 'b', $trivia: { leading: […] } }`. A name is typed as a string or that form in every read already; the few slots that hold only a string keep their type, and a comment beside one goes to the structure that holds it. A build in another language spells that language's marks and keeps the text; where the target lacks a form it takes the nearest one, by the table on [issue 1033](https://github.com/refactory-lang/sittir/issues/1033) (the user, 2026-12-28: "Approve the table"). A comment that can't be written where it stands is handled as the direct API handles it (the user, 2026-12-28: "same as we do in the low-level api - these problems aren't unique to the portable api"). A [translation](2026-12-25-projects-design.md#17-what-it-doesnt-do-and-what-comes-later) from one language to another needs them.* *A second exception, not built: in a language with conditional directives, a parse holds the one reading its symbols choose and nothing of the branches not read (the user, 2026-12-29: "Outside the tree, edits refused"); the [conditional directives design](2026-12-29-conditional-directives-design.md#5-the-portable-api) has the rule.*
- **A read may change a spelling, never a value** (the user, 2026-11-23). `0X1F` reads as 31 and is built as `0x1f`. Python's `f"{a+b = }"` prints its own source text, so it stays a node.
- **Afterwards the parse's memory is freed,** unless a node stayed. Then the engine keeps the tree until it is disposed.
- **A node that is read by itself is read from itself:** what only its surroundings say, `project(node)` doesn't know. A wrapper without a path, such as python's line of statements, comes back as the node.

## 3. What a structure holds

| key | what it is |
| --- | --- |
| `$path` | the path: the kind, and the modifiers that exclude each other, such as `declaration.member.method.static` |
| slots | what the kind consists of. A list is an array, one node a value |
| `$modifiers` | the other modifiers, as names without an order: `['async', 'override']` |
| `$value` | the text or the number, where the path has one |
| `$at` | where a modifier that is written as a decorator stood among the others, and how it was spelled: `{ override: { index: 1, spelling: 'typing.override' } }` |

**A path is defined by its slots and modifiers** (the user, 2026-11-20). Grammar kinds that agree in both read as one path, whichever rule made them: `let i = 0` in a `for` header and as a statement is `declaration.variable.reassignable` both times, and each is built as the kind its place takes. In the [proposed name refinements](2026-09-13-bindings-and-vocabulary-design.md#separate-paths-for-different-name-roles) a key's role is an exclusive fact. An ordinary function or method keeps its existing path. Literal and computed method keys have specific paths even when their declared names agree. The `.computed` path replaces that modifier on these owners.

**The words** (the user, 2026-11-17 and 2026-12-09). A path holds *slots*, *options* and *modifiers*. An option is a slot bound to a preference: which of several equal forms is written. **Options aren't on the path.** The read doesn't mention them, and a portable build writes the default:

| option | read | built |
| --- | --- | --- |
| braces around one statement | `for (;;) x();` and `for (;;) { x(); }` both give `statements: [x()]` | `for (;;) {⏎  x();⏎}` |
| python's body on one line | `def f(): x` and the indented form give the same | indented |
| `0x` or `0X`, `e` or `E`, `;` or `,` in a list | the value, the items | the grammar's choice |

An `else` that holds one `if` is written as the language writes it, `else if (d) {}` or `elif d:` (the user, 2026-11-21). A rust block after `else` is a value and stays one: `alternative: [{ $path: 'statement.block', … }]`. An option still tells the parser's kinds apart: `0o17` and `017` are two kinds, and both read as `literal.number.integer.octal`.

**What a declaration is made of stands directly on it** (the user, 2026-11-19: "Do we gain anything by not flattening the contents of the body into the declaration?"). There is no `body` in between:

- a class, an interface, a trait, an impl and an enum have `members`; a function, a method, a loop, a module, `if` and `try` have `statements`; a struct has `fields`, a switch `cases`, a match `arms`;
- a missing body has no such slot, an empty one gives `[]`: typescript's `declare module "m";` and `namespace M {}`;
- the value at the end of a rust block is `trailingExpression`, beside `statements`;
- an arrow function or a lambda with an expression keeps `body`; with a block it has `statements`.

**Ranges** have `start` and `end`, as an expression and as a pattern (the user, 2026-11-23).

**Lists.** A slot whose items the grammar repeats is a list, and it reads as `[]` when there are none, whether the rule is `REPEAT(…)` or `OPTIONAL(REPEAT(…))` (the user, 2026-12-26: "[] is how we handle all emptyable arrays"; "it's strictly a matter of how we read REPEAT/OPTIONAL(REPEAT("). The reader derives this from the shape of the rule, the same way in every language: java's `enum E {}` and `enum E { ; }` both have `members: []`. An optional part that is never empty is the same shape: java's `implements` clause always names a type, so a class without one has `implements: []`. A list that a path declares and a surrounding node holds reads `[]` in every form of the path that can stand without that node (the user, 2026-12-27): `attributes` is `[]` on python's `def f()`, on the method in typescript's `({ m() {} })` and on the parameter in rust's `|x: u8| x`. A form with no route to the list has no such slot, as typescript's `export { a }`. Where the optional part may itself be empty, there are two different codes: without the part the slot is missing, and with an empty part it reads `[]`, as in typescript's `export *` and `export {}`, python's `@cache` and `@cache()`, a declaration without a body and one with an empty body. A build doesn't fill in such a list either: java's `new int[]{}` is built from `elements: []` and `new int[3]` from `lengths`, and an array with neither is refused (the user, 2026-12-26). A list the grammar never leaves empty has a type that says so, and a build refuses `[]` there. Where the grammar asks for two items, as python's pattern `A | B` does, the type and the build do too. An item that has to stand last, such as rust's `..base`, is the list's last item, and the type says so (the user, 2026-11-20). *The type for the last item isn't built ([plan](../plans/2026-11-13-portable-generated-builders.md), Task 8).*

**Texts.**

- A path that the grammar builds from text alone has `$value: string`, and its structure may be the bare text: `'x'` for `{ $path: 'identifier', $value: 'x' }`. A comment's text is what stands between its marks, an escape's what follows the backslash, a raw string's what stands between the quotes.
- A word that is always the same reads as that text, as python's `pass` does, or as its path alone where the statement could hold more, as typescript's `break` does.
- A slot that takes one of a few words is typed as those words: rust's `suffix` is `'u8' | 'i32' | …`.
- A token reads as its text, never as a number that names its kind. *Kind ids have no meaning in the portable API* (the user, 2026-11-17).

**Numbers.** `$value` is the number the language means: python's old `0377` is 255. What else is written at it has slots of its own, such as rust's `suffix` or python's `imaginary`.

### Reading an inherited slot

**Staged in the vocabulary proposal.** The parent form of a [`BoundTo` declaration](2026-09-13-bindings-and-vocabulary-design.md#inherited-slots-with-boundto) allows two names for one slot on a portable read. For `x << n`, the complete data still has three keys.

```json
{"$path":"expression.binary.shift.left","operand":"x","count":"n"}
```

On that read, `shift.left === shift.operand` and `shift.right === shift.count`. This is identity even when the item is an object. An absent optional slot gives `undefined` through either spelling. A missing slot on a form has no alias. Physical slot presence is checked on the canonical member.

- Only `operand` and `count` are data slots. On portable structures returned by parsing or projection, provide `left` and `right` as read-only, non-enumerable forwarding properties. Both see the current value. This is a narrow exception to the plain-data rule in §2. It needs no deferred tree reads, proxy, second storage location or live engine. Projecting equivalent parsed and built nodes must give the same result.
- Enumerate only canonical slots for child walks, comparison, JSON and edits. `Object.keys` and a spread omit forwarding properties. A spread is shallow. Nested reads can still carry their own getters. A JSON round trip drops them all. A new projection restores them.
- Accept the original read as input. For each forwarding key inspect its **own property descriptor** without invoking it. Ignore only the original non-enumerable, getter-only descriptor issued for that object and key. For example, a private weak map can associate reads with their installed getters. Reject caller data or accessors even when non-enumerable, equal to the canonical value or copied from a genuine read. Reject alias keys in edits, including an edit containing both spellings. Use the canonical route when navigating through a read alias.
- Derive `BuildInput<G, P>` from canonical members before adding read fields, excluding the old blockers for forwarded keys. A read remains assignable. TypeScript cannot express enumerability and can retain a missing getter in the inferred type of a spread. Give copies a canonical input annotation at the boundary, for example `const data: V.BuildInput<G, 'expression.binary.shift.left'> = { ...shift }` for a compatible grammar map `G`. Validate decoded JSON as canonical data. Re-project to access aliases. Preserve the source's presence and narrowed value type on each spelling.

### Reading a projected field

**Proposed declarations.** The [revised vocabulary](../probes/2026-12-29-portable-vocabulary/README.md) contains the handwritten contracts. The fields in `read/fields.ts` and their applications in `read/index.ts` describe which fields a portable read will expose. The owner or its eligible path refinement explicitly extends the shared interface. These interfaces add no kind or child. The `BoundTo` declarations for projected fields, including `HasResult.result` and `HasGenericTarget.genericTarget`, are separate from the physical inputs. Portable read generation and query recording still need to consume them.

The [one-argument binding](2026-09-13-bindings-and-vocabulary-design.md#shared-interfaces-and-projected-fields) adds a read-only field. Follow its path from the owner to one canonical location. For an unchanged terminal return the identical value, including object identity. For a partial capture the binding also specifies how to recover the written value. For a wrapper it selects the relevant child. These rules apply equally to direct and nested reads. Use the same forwarding and validation rules as for an inherited spelling.

For Rust `let g = a::f::<T>`, the following is the relevant part of the proposed portable **data** after migrating the last component of a qualified identifier to `segment`.

```json
{
  "$path": "expression.instantiation",
  "function": { "$path": "identifier.qualified", "qualifier": "a", "segment": "f" },
  "typeArguments": [{ "$path": "element.type_argument", "argument": "T", "bounds": [] }]
}
```

On a projected read of this value called `app`, the following hold when the [example contracts](2026-09-13-bindings-and-vocabulary-design.md#other-shared-interfaces) are enabled.

| Read | Binding | Result |
| --- | --- | --- |
| `app.genericTarget` | `BoundTo<'function'>` | The very same object as `app.function` |
| `app.name` | `BoundTo<'function.name'>` | `"f"`, the identifier supplied by the target |
| `app.function.name` | `BoundTo<'segment.name'>` on the general qualified form | `"f"`, here the simple `segment` itself |
| `member.name` on `o.f` | `BoundTo<'property'>` | The same `"f"` as `member.property` |
| `member.name` on Python `o.__f` | `BoundTo<'property'>` with the private spelling captured by the binding | `"__f"` from `property: "f"` and `privateName` |
| Rust `o.0` | `expression.member.indexed` | No identifier field. The numeric value remains in `property`. |
| `fn.result` on `function f(): T` | `BoundTo<'returnType'>` | The portable type `T` inside the wrapper, absent when omitted |
| `getter.result` on `get x(): T` | `BoundTo<'type'>` | The portable type `T`. The ordinary getter still exposes `: T`. |
| `signature.result` on `new (): T` | `BoundTo<'type'>` | The construct signature's written type when present |
| `ctor.result` on `new () => T` | `BoundTo<'type'>` | The constructor function type's required output `T` |

**Typed names.** A [receiver or anonymous form](2026-09-13-bindings-and-vocabulary-design.md#when-a-name-has-no-identifier) has a required semantic `name` in its vocabulary declaration. The marker carries no identifier, consumes no physical slot and adds no symbol value to the portable object. Keep any written keyword on the original grammar route.

**Canonical module.** The live portable type import still uses `source`. The proposed vocabulary declares `Type.Expression.Call.Import.module` and the TypeScript binding captures the grammar's `source` as `@module`. For `type T = import("m").Foo`, a regenerated portable read uses `typeImport.module` as ordinary data in enumeration, JSON, builder input and editing. Migrate portable inputs from `source` to `module`. There is no forwarding alias. `qualifier` remains `Foo`. The root path `file` and the result of resolving a module are independent of this field.

A compact identifier stays a string. A terminal step returns the identifier itself. The winning binding proves the identifier role before compaction. Never infer the role from a string. A missing step gives `undefined`.

**Declared keys.** `declaration.function` and the ordinary `declaration.member.method` need no `.named` suffix. The former inherits the contract directly and the latter has an unmarked default. A portable `name` remains the physical identifier, literal or expression in its original representation. For `"f"() {}` the method path ends in `.literal.string` and `name` holds the string literal. For `["f"]() {}` it ends in `.computed.literal` with the same child shape. Both [name comparisons](2026-12-25-queries-design.md#declared-member-keys) see `f`. A literal number retains its numeric `$value`. The physical child and path preserve the distinction between `0`, `"0"` and `[0]`.

Rebuild from the selected form and that one child. With the ordinary method builder a compact identifier remains an identifier. A literal key needs its literal structure and the corresponding path. The computed step retains brackets and selects the literal refinement for a direct string or number literal. In an explicit structure reject a path that disagrees with its child. Reclassify after a form-changing edit. Never add a semantic key to JSON, accept a second edit location or synthesize a new identifier.

**After edits or parser disposal.** Compute a partial spelling from the current canonical data using the binding's template. For Python `o.__f`, changing the property to `g` gives `__g`. Removing `privateName` gives `g`. Never cache an obsolete token, retain the parser or hard-code a Python rule in the recorder. A physical private method `name` remains the enumerable stem. Do not install a second getter over it. Its shared identifier test uses the full written spelling. A special method stores `__len__` in full. The winning `__init__` constructor has no identifier. A form-changing edit must reclassify the occurrence before the next projection.

The portable type helpers must separate the canonical members used by `FormsRead` and the input mappings from the validated fields added to the public `Structure` and `Read`. Apply this throughout nested structures. An existing physical `name` (for example a function declaration's) stays enumerable and buildable. A derived `name` is never an independent input or edit location. An existing unrelated field such as a function expression's local `name` remains physical. It does not implement `Named`. [Portable conditions](2026-12-25-queries-design.md#the-name-of-an-item) use the same declarations without constructing these objects.

## 4. What a build takes

**Everything a parse returns.** And it asks for less:

| left out or shortened | when | example |
| --- | --- | --- |
| `$path` | the function names it, or the slot takes one path only | `getter({ name: 'x', statements: [] })` |
| the front of `$path` | the rest names it alone among the paths of this slot | `{ $path: 'arithmetic.add', left: 'a', right: 'b' }` |
| `{ $path, $value }` around a number, `true` or `false` | a path of the slot takes that value | `expression: 1`, `elements: [1.5]` |
| the same around a text | the slot has one kind that is made of text | `name: 'x'` |

- **The shortened path** is the shortest end of the path that no other path of the same slot has. The full path works everywhere, and nothing between the two. In rust's `return`, `add` alone is refused, because `arithmetic.add` and `compound.add` both end in it. A path that is allowed later can make a short form longer, so a full path is what never breaks.
- **A bare number is a number,** and never the id of a kind (the user, 2026-11-17). An integer goes to the plain integer path, not to the hexadecimal one.
- **A text goes only where it reads back as the same text** (the user, 2026-11-29). An f-string's `elements: ['abc']` is refused, since it would become `f"{abc}"`.
- **`null` is a hole** in a list that has holes, `[a,, b]`, and nowhere the null literal, which is `{ $path: 'literal.null' }` (the user, 2026-12-25). A value that is missing in JSON can so never become a `return null;`. Elsewhere it is refused by name, and so are an `undefined` item and a slot that is left out though the path needs it. *In typescript's calls it still writes a hole that no compiler takes, `f(, 1)` ([issue 1549](https://github.com/refactory-lang/sittir/issues/1549)).*
- **A list of one item also fills a place that holds one value** (the user, 2026-11-16): `names: ['*']` writes python's `from a import *`.
- **A node goes where its kind goes.** A node of another language, or of a kind the slot doesn't take, is refused by the type and by the build.
- **What doesn't fit is refused by name, in every mode** (the user, 2026-12-25): a slot, a modifier, a `$at` fact or a `$` key the path doesn't hold, another `$path` than the builder's or than the slot takes, a path the language doesn't have. A path the language can't build is no input in the types. One case only the running program refuses: a `$at` fact whose modifier isn't given (the user, 2026-11-19).
- **An empty list at a slot the language lacks is nothing** (the user, 2026-12-29: "Approve"). A structure that one language read may be built by another whose path has no such slot. Where no grammar tells an empty list from a missing one at that path and slot (the [list rule](#3-what-a-structure-holds) of section 3: `REPEAT(…)` and `OPTIONAL(REPEAT(…))` read alike), the build takes `[]` there as nothing, and it refuses a list with items by naming the feature the language lacks. Typescript reads `client.fetch(url)` with `typeArguments: []`, and python's `build.expression.call.member` builds `client.fetch(url)` from it; the read of `client.fetch<T>(url)` is still refused. Where some grammar has the two codes, as python's `@cache` and `@cache()`, `[]` stays refused, since there it says the part is written. A build in the language that read the structure doesn't change. *Not built.*
- **A path that several forms build** takes the one that the given slots name. Given neither or both, it is refused: rust's `S { a }` has `fields`, `S(a)` has `arguments`.
- *Not built:* a path the language doesn't have is built as the path above it, if nothing is stated that is missing there. Python's special method would build as a typescript method. Today it is refused.

*Parentheses:* an operand that can't stand where it is put gets them from the portable build ([builders spec, section 11](2026-12-25-builders-design.md#11-parentheses)). *Not built: `(a + b) * c` is written `a + b * c` today.*

Contexts and exclusions hold as the [builders spec](2026-12-25-builders-design.md#12-the-portable-surface) says.

## 5. Modifier steps

*Not built. Approved by the user, 2026-12-09.*

```ts
engine.build.declaration.member.method.private.static({ name: 'm', … })
engine.build.declaration.member.method.static.private({ name: 'm', … })   // the same node
```

- **Every modifier is a step after its kind's builder,** in any order, wherever the structure keeps it. Both calls give `declaration.member.method.static.private`. The ordinary name `m` adds no step or path segment. A computed key uses the existing `computed` builder step.
- **Guards have the same steps:** `is.declaration.member.method.async.override(x)`.
- **A step leaves out what no longer goes with it.** After one access level there is no other. A narrower value follows its wider one: `.restricted` is offered only right after `.public`. A slot that a chosen modifier excludes isn't in the input any more, and one that it requires is required.
- **The vocabulary says which values exclude each other.** A value that belongs to a fact extends a marker with the fact's name (`ModifierOf<'receiver'>`), as access levels already do (the user, 2026-12-09: "Marker naming the fact").
- **The chains are generated code:** one getter per modifier, and one `switch` over the chosen ones. The size grows with the modifiers, not with their orders.
- **A plain `build.<path>(…)` stays as it is.**

## 6. The types

**Two readers.** Code for one language sees exactly what each slot holds there: a hover lists the paths. Code for several languages is written against the vocabulary and runs wherever the language has what it uses.

```ts
const one = {
	$path: 'declaration.function', name: 'one', parameters: [],
	statements: [{ $path: 'statement.return', expression: { $path: 'literal.number.integer', $value: 1 } }]
} as const satisfies V.BuildInput<V.Contract<{}>, 'declaration.function'>;

python.build.declaration.function(one);       // def one():⏎    return 1
typescript.build.declaration.function(one);   // function one() {⏎  return 1;⏎}
```

`V.Contract<F>` stands for every language that has the features `F`, here none beyond the base. It holds full paths, and the short forms of [section 4](#4-what-a-build-takes) only where they don't depend on a language. Each language's build then checks what the object holds against its own types.

**How they come from one source.** The vocabulary's interfaces are written by hand and take one parameter `G`, the language's map. The map is generated and says only where the language differs:

| the map holds | for example |
| --- | --- |
| the features the language has | python has `decorators`, typescript has `optional-chaining` |
| per slot, its exact kinds where they are fewer than the vocabulary's | a rust `static` is named by an identifier only |
| per path: its forms, the texts it takes, its modifiers, its facts, the nodes that read as it | |

A language's package exports its map under its name (the user, 2026-12-26), for lines such as `V.BuildInput<PythonMap, 'clause.catch'>`: `import type { PythonMap } from '@sittir/python'`.

- **A read type and an input type.** Only the read type is written. The input type is derived from its canonical slots, so everything that can be read can be built. Inherited read aliases share the value type of the specialized slot and introduce no extra input.
- **A map may narrow, never widen, and never take away.** One that is wider than the vocabulary doesn't compile. What a language lacks is a feature it doesn't have, and the error names that feature.
- **Features are the unit.** A language that has a feature has all of it. Where a language would have only a part, the feature is split. Features extend each other without limit, and a feature that only combines others is a *composition*, such as c-like or object-oriented. There is no language that has everything.
- **What one language has alone** is a feature of its own area, written by hand in the vocabulary (`PythonStatements`). When a second language needs it, it becomes a shared one.
- **Under a composition,** a value outside it keeps its true path, and its type says only what is certain: `` { readonly $path: `expression.${string}` } `` (the user, 2026-12-28: "True path, narrowed by `engine.is`"). Code can keep it, pass it on and build with it. To look into it, code asks the engine: `if (engine.is.expression.call(value)) value.callee` narrows, and comparing `$path` by hand doesn't, since the unknown value might have that path too. A type that named the nearest path inside the composition would be untrue when the code runs.
- **A kind without a path** (`V.Unmapped<'go:send_statement'>`) is the grammar's own node type. A slot can hold it, and the number of such kinds only falls. A kind that a slot can hold and nothing reads stops the generation.
- **A slot that can return a node instead of a structure says so.** The number of kinds this happens to is counted, each once, and only falls.

*Not built:* an engine type over a composition, `WithFeatures<C>`, for code that takes the engine of any language that has `C` (the user, 2026-12-28). A language's engine becomes one by a call, `python.withFeatures<{ classes: true }>()`, which checks the features when the code compiles and returns the same engine under the wider type; `go.withFeatures<{ classes: true }>()` is a compile error. It is a call and not an assignment because neither type fits the other: a language takes short forms a composition can't promise, and a composition's slot may hold more than one language's. A build still throws, naming the slot, where the language takes less than the composition allows. `build` under it has the shape it has on one language, a function at every path; its slots drop the kinds the composition lacks, `withFeatures` completes the flags a feature implies (`Classes` extends `Methods`, so `{ classes: true }` is enough), and `engine.is` takes a structure as well as a node, a kind id or a text (the user, 2026-12-29: "Approve all three"). The type of one language's portable side is renamed from `PortableEngine<API>` to `PortableSurface<API>` (the user, 2026-12-29), because it is a surface over the one engine and not another engine; today's `PortableSurface`, which lists a language package's portable types, becomes `PortableTypes`, and `PortableEngineOptions` becomes `PortableSurfaceOptions`.

The time a type-check takes is measured and doesn't gate.

## 7. How a build finds its form

A path can have several forms in a grammar: a struct with fields or with positions, a string in one kind of quotes or the other. The generator writes the choice as code. It takes the first form whose tests hold, in this order:

1. a fixed text, then the type of `$value`: an integer, a float, a bigint. Per type one form writes it. The old octal `0377` reads as 255, and 255 is written `0o377`;
2. the form an option chooses, by the caller's options or the grammar's default (typescript's quotes);
3. a modifier that the form implies;
4. the slots that are given: everything the form needs, nothing it doesn't have;
5. the kinds of the values in a slot. Of two forms where one takes less, that one first;
6. the grammar's default (`variant(…, { default: true })`, `arm.default`, `preference()`), written only where a tie needs it (the user, 2026-10-28);
7. the place. A form that one place alone takes is built there, and by itself it is refused.

A tie that remains stops the generation. Nothing is guessed at run time, and the bindings declare no default.

**Numbers.** A form that must have an exponent writes a whole mantissa: 1000 is `1e3`, 1500 `15e2`, 0.5 `5e-1` (the user, 2026-11-12: "Integer mantissa"). One that can't hold the point writes the shortest digits after it: 500 is `.5e3`.

**Modifiers that a wrapper spells** are built with the wrapper: python's `static` writes `@staticmethod` around the method. A read hands them down to what the wrapper holds, one level and no further.

**From claims to code.** `bindings.scm` says which grammar kind reads as which path, and the vocabulary says whether a name is a kind, a modifier or a slot. The generator joins the two once, for reading and building alike, and never guesses from a grammar's shape: a keyword or a choice decides nothing. A name that the vocabulary doesn't have is reported, and nothing is generated for it. A modifier that the vocabulary moves between the path and `$modifiers` keeps the names of its guard and its step.

**Default naming rule.** Where a claim names a grammar field, the parser, ordinary builders and portable API normally share the field name. Preserve the following two portable exceptions.

**Scope of the naming rule.** `BoundTo` follows existing binding routes. It never renames the grammar field. The [qualified identifier migration](2026-09-13-bindings-and-vocabulary-design.md#which-forms-supply-a-name) has a different purpose. Keep the existing grammar name and project the final component as the portable data slot `segment`. Its projected `name` gives the final identifier on eligible forms. The [import type](2026-09-13-bindings-and-vocabulary-design.md#36-imports-and-exports) moves from `source` to `module` in the proposal. The grammar keeps `ImportType.source()` and its ordinary builder key. These two local exceptions preserve existing grammar getters and builders. A C# join clause's `source` still supplies `iterable`.

## 8. Several grammar kinds under one name

Rust's grammar has three rules for `a::b`: in an expression, in a type, and in a type that stands in an expression. For everybody outside the generator they are one kind, `qualified_identifier`. This is a **fold**: one `$type` for what was parsed and what was built, one type, one builder. The grammar's own kinds are internal.

- **When.** The kinds agree in their slots (names, how many, which are required) and in their template (the fixed tokens and their order). Three differences are allowed, because one template covers them: a slot that holds one fixed token, a space that depends on what a slot holds, and a separator before a list's first item. A field that holds one unnamed token is a fixed token and no slot (the user, 2026-12-10). A list and a single value under one name are two slots.
- **It is declared:** `merge('qualified_identifier', [...])` in the grammar's layer. The bindings' generator writes most of them, and an author may write one. A name over several rules that nothing declares is refused, and so is a declared one whose kinds don't agree. A copy of a rule that is shown under the rule's own name, `alias(copy(…), $.source)`, is a fold as well (the user, 2026-12-08: "One fold mechanism").
- **The place narrows it.** A rust call can name `x::super`, a field's type can't. So `qualifiedIdentifier({ qualifier: 'x', name: 'super' })` compiles as a callee and not as a type. A node that was read somewhere fits there again without a cast. A value of the whole fold, such as a query's, has to be narrowed first (the user, 2026-12-02).
- **The narrowing is named under its kind** in the grammar package's types: `rust.QualifiedIdentifier.TypePath.Bound` is what a built node holds at a type's place, and `.Parsed` what a parsed one does. A builder that refuses a word names the slot by the kind the node shows as, `QualifiedIdentifier.name`. `bindings.scm` states the name (bindings spec, §2.1).
- **At run time** the place is checked only under `verifyStructure: 'runtime'`.
- **In a portable slot** whose forms narrow a fold differently, the slot takes what all of them take. Where no node fits all of them, it takes a structure only (the user, 2026-12-14).
- **An alias of the identifier rule** is an identifier under its own name (`type_identifier`, `property_identifier`): a text, with the reserved words of its place.

## 9. The generated code

`packages/<lang>/src/portable/` holds the language's portable API as code:

| file | what it is |
| --- | --- |
| `build.ts` | one typed function per path, and one per slot that takes more than a text. They call the language's strict builders |
| `project.ts` | the read: a `switch` over the grammar's kinds, each case writing out its slots |
| `paths.ts` | which path a node reads as, where its kind alone doesn't say |
| `is.ts` | the guards, and the tree behind `kinds` |
| `query.ts` | what `ofType` selects for a path, and the tests of a kind's modifiers and of its slots' |
| `map.ts` | the types' map `G` |
| `index.ts` | the types of the language's guards and kinds |

- **Nothing reads a table at run time.** What the generator knows of forms, routes and reads stays beside the grammar in `.sittir/`, as a record that isn't shipped.
- **A build function works in the engine it is called through:** in its storage, under its `verifyStructure`. Called without one it builds plain objects.
- **The modules may be large as long as they can be left out** (the user, 2026-12-15: "I don't mind as long as we can tree shake"). Importing one does nothing. A program that never makes a portable engine loads none of them, and one that only builds, through `language.load()`, carries no reader. A bundle test holds both.
- **The generator writes them with sittir's own typescript builders,** from the pinned release and never as text. What those can't express stops the generation (`portable-emit-pinned-gap`) and is repaired in `@sittir/typescript`.

- **What this code imports is its own:** `@sittir/common/portable/utils` and `@sittir/common/portable/guards` are for generated code alone. `@sittir/common/portable` lists the vocabulary's paths.

**What stops the generation or is counted:**

| report | cause |
| --- | --- |
| `portable-emit-unplaced-path`, `-arm` | a slot's type admits a path, or a path has a form, that no place builds |
| `portable-emit-unfit-slot` | a slot's route the generator can't write |
| `portable-emit-pinned-gap` | the pinned builders can't express a construct |
| `portable-emit-type` | the generated module doesn't compile |
| `portable-emit-tail-is-path` | the short form of a path is another path's full name. Always stops |

A test counts them per grammar, and the counts only fall. There is no list of paths that must be there (the user, 2026-12-25). On 2026-12-25 python and typescript had none, rust 4 forms that no place builds, go 95 routes that can't be written and java 70.

## 10. Checks

- **Round trip:** over the corpora, a parse's structure is built and read again, and equals the first. The nodes that stay in a structure are counted, and the count only falls. One that stays because of a syntax error doesn't count (the user, 2026-11-08).
- **Types against run time:** what a read returns fits its type, and fits the build's input.
- **Exactness:** no slot's type admits a kind that no read of the grammar gives (`sittir tool portable-admission`). The count is held at 0.
- **Both storages** give the same.
- **`tsrs` alone checks the types** (the user, 2026-11-18); there is no second compiler version.
- **The modules compile** in each package's own type-check, with the tests of what must not compile. *TypeScript 7 lets some of those through, because it takes two deeply nested types as equal ([issue 1276](https://github.com/refactory-lang/sittir/issues/1276)). The build still refuses them.*

## 11. Considered and dropped

| idea | why not |
| --- | --- |
| a structure whose slots are functions, or that is read on demand | it would be no input for a build, and no JSON |
| `attach`: a node that is moved between the two APIs | `project(node)` and `build` cover both ways (the user, 2026-12-25) |
| an interpreter that walks tables of forms and routes | generated code (the user, 2026-12-23) |
| one language that has every feature | code would compile against what no language has |
| types per grammar, or a list of missing paths | the map only narrows, and what is missing is a feature |
| a `body` between a declaration and its contents | it adds a level and says nothing |
| a brand on portable paths | literal types already tell them apart |
