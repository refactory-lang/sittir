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
| [9. The generated code](#9-the-generated-code) | built, except that functions and types are written several times; go leaves out 95 places and java 70 |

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
- **`is` and `kinds` hold the paths the language reads,** each language its own. Another path is a type error. Untyped code that asks a query for one gets nothing. At run time a portable surface also has a guard and a kind for the other paths of the vocabulary, for code written over `WithFeatures<C>` (section 6).

## 2. What a parse returns

```ts
{ $path: 'file', statements: [
	{ $path: 'declaration.type.class', name: 'C', extends: [], members: [
		{ $path: 'declaration.member.accessor.getter', name: 'x', …,
		  statements: [{ $path: 'statement.return', expression: { $path: 'literal.number.integer', $value: 1 } }] }] }] }
```

**The whole file, at once, as plain data.** It isn't lazy: a lazy slot would have to be a getter, a proxy or a function, and then a structure would be no input for a build and no JSON.

- **Every root reads as `file`,** whatever its grammar calls it. A grammar whose root has no such path isn't generated.
- **What the vocabulary can't express stays in its slot as the node itself:** a kind no path claims, a node a syntax error sits on, a modifier no form builds. A build passes it through. In python's `x = = 1` the `1` stays a node. So does whatever holds a token that the parser only made up, such as a missing `)`: it is never read as if it stood there (the user, 2026-11-08).
- **Nothing is lost silently.** A parse returns a structure that holds everything of the file, its comments included, or it throws `ParseErrors` with the number of errors and the place of the first. It throws when an error sits on the file itself, as in python's `f(`. *Comments are carried in the structure (the user, 2026-12-28: "Carry them in the structure"). A structure carries its own comments in `$trivia`, with the sides `leading`, `trailing` and `inner` (the user, 2026-12-28), and a node without comments has no `$trivia`. The shape is the direct API's, exactly, an empty list's comments included (the user, 2026-12-28: "we can follow the exact shape used in the low-level api"). A comment beside a bare value reads through the value's long form (the user, 2026-12-28: "The value's long form"): in `f(a, /* two */ b)` only the value with a comment reads as `{ $path: 'identifier.simple', $value: 'b', $trivia: { leading: […] } }`. A name is typed as a string or that form in every read already; the few slots that hold only a string keep their type, and a comment beside one goes to the structure that holds it. A build in another language spells that language's marks and keeps the text; where the target lacks a form, or its builder refuses the text, the comment is lowered into one it takes, by the [lowerings design](2026-12-30-lowerings-design.md#7-the-lowerings-for-comments) (the user, 2026-12-30). A comment that can't be written where it stands is handled as the direct API handles it (the user, 2026-12-28: "same as we do in the low-level api - these problems aren't unique to the portable api"). One case is the portable build's own until the writer places such comments: a line comment that would end a line where the language doesn't allow it goes above the nearest item around it that starts a line ([a comment that ends its line](2026-12-25-formatting-design.md#a-comment-that-ends-its-line)). A [translation](2026-12-25-projects-design.md#17-what-it-doesnt-do-and-what-comes-later) from one language to another needs them. A comment moves outward only where its value has no long form, and then on the same side: one beside a bare token, such as rust's `&mut /*c*/ self`, goes to the structure around it. Python's `pass`, `break` and `continue` have no long form yet ([issue 1895](https://github.com/refactory-lang/sittir/issues/1895)): a comment on one goes to the neighbouring item on the comment's side, else out of the body. An expression statement's comment is written after its terminator, as in `x = a; // c`, so one a source writes between the two moves past the `;`. In a declaration or a `return`, a comment before the `;` belongs to the value and stays. A comment on a body's last bare word goes to the structure around the body: after it where the body is its last part, else above it, so it passes no later statement. A known limit: no header holds a comment in python. One between a header and the first line of its body, as in `def f():  # c`, goes into the body where that line reads as an object, and above the header where it is bare, as a name or `pass` is, so `# noqa` and `# type: ignore` stop working there. A value built on its own takes no comment, as in the direct API: it holds one once it is placed, so a build of a commented leaf that nothing places is refused (the user, 2026-12-30: "Refuse"). `inner` is refused on a structure whose own node takes the comment and has content, as in the direct API (the user, 2026-12-30: "Refuse"), such as rust's `file` and a macro's braces. A structure whose node takes none gives the comment to an empty node under it that does, and where there is none, writes it leading, as with C#'s `stackalloc int[ /* c */ ] { … }`, whose list has content. A known limit: a function's `inner` also holds a comment from its empty parameter list, because the direct API doesn't show that place yet ([issue 1836](https://github.com/refactory-lang/sittir/issues/1836)). With a comment in each, `fn f(/* p */) { /* b */ }` is written as `fn f() { /* p */ /* b */ }`: no comment is lost, one moves. Of about 38,700 comments counted for that issue, none stood in an empty parameter or argument list.* *A second exception, not built: in a language with conditional directives, a parse holds the one reading its symbols choose and nothing of the branches not read (the user, 2026-12-29: "Outside the tree, edits refused"); the [conditional directives design](2026-12-29-conditional-directives-design.md#5-the-portable-api) has the rule.*
- **A comment makes a portable read dearer: a known limitation** (the user, 2026-12-30: "i'm okay with optimizing further, but it can be a known limitation"), since the portable mapping runs in JavaScript. A file without comments costs what it did. Measured locally on an ARM64 machine, TypeScript, a 3,300-line file: one comment adds 7 to 8 % in object storage and 9 to 20 % in arena storage; 1,200 comments add 42 to 47 % and 39 to 59 %. Arena storage still finds the commented nodes by walking them all ([issue 1880](https://github.com/refactory-lang/sittir/issues/1880)). The direct API's parse and reads don't do any of this.
- **A field that only a condition has isn't in it.** A query can ask for the `name` of `o.f` or the `result` of a getter ([vocabulary spec, section 3.7](2026-09-13-bindings-and-vocabulary-design.md#37-fields-only-a-condition-has)). The structure has the slot that answers, `property` or `type`, and a build takes that one alone.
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

**A path is defined by its slots and modifiers** (the user, 2026-11-20). Grammar kinds that agree in both read as one path, whichever rule made them: `let i = 0` in a `for` header and as a statement is `declaration.variable.reassignable` both times, and each is built as the kind its place takes.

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

**Lists.** A slot whose items the grammar repeats is a list, and it reads as `[]` when there are none, whether the rule is `REPEAT(…)` or `OPTIONAL(REPEAT(…))` (the user, 2026-12-26: "[] is how we handle all emptyable arrays"; "it's strictly a matter of how we read REPEAT/OPTIONAL(REPEAT("). The reader derives this from the shape of the rule, the same way in every language: java's `enum E {}` and `enum E { ; }` both have `members: []`. An optional part that is never empty is the same shape: java's `implements` clause always names a type, so a class without one has `implements: []`. A list that a path declares and a surrounding node holds reads `[]` in every form of the path that can stand without that node (the user, 2026-12-27): `attributes` is `[]` on python's `def f()`, on the method in typescript's `({ m() {} })` and on the parameter in rust's `|x: u8| x`. A form with no route to the list has no such slot, as typescript's `export { a }`. Where the optional part may itself be empty, the language decides. If the code with the empty part means something else than the code without it, the two read differently: without the part the slot is missing, and with an empty part it reads `[]`, as in typescript's `export *` and `export {}`, python's `@cache` and `@cache()`, C#'s `delegate {}` and `delegate() {}`, a method without a body and one with an empty body. If both mean the same, they may read alike, as `[]` (the user, 2027-01-01: "Same meaning may read alike"): typescript's `import j from 'm'` and `import j from 'm' with {}`, python's `class A:` and `class A():`, go's `func f()` and `func f() ()`. Source that isn't edited keeps its empty part, and code built from the read leaves it out. The generator can't see the meaning. It keeps the two apart where the empty part has a path of its own, so some pairs with the same meaning differ too, as `new A` and `new A()` do. A pair that reads alike and means two things is a defect. A build doesn't fill in such a list either: java's `new int[]{}` is built from `elements: []` and `new int[3]` from `lengths`, and an array with neither is refused (the user, 2026-12-26). A list the grammar never leaves empty has a type that says so, and a build refuses `[]` there. Where the grammar asks for two items, as python's pattern `A | B` does, the type and the build do too. An item that has to stand last, such as rust's `..base`, is the list's last item, and the type says so (the user, 2026-11-20). *The type for the last item isn't built ([plan](../plans/2026-11-13-portable-generated-builders.md), Task 8).*

**Texts.**

- A path that the grammar builds from text alone has `$value: string`, and its structure may be the bare text: `'x'` for `{ $path: 'identifier.simple', $value: 'x' }`. A comment's text is what stands between its marks, an escape's what follows the backslash, a raw string's what stands between the quotes.
- **A word that has a path reads as a structure, always** (the user, 2027-01-01: "leaves including unit leaves, always get structure…", and on which ones: "Every word, names stay text (Recommended)"). `this` reads `{ $path: 'identifier.receiver' }`, typescript's `string` `{ $path: 'type.primitive.string' }`, rust's `u8` `{ $path: 'type.primitive.integral.int8.unsigned' }` and python's `pass` `{ $path: 'statement.empty' }`, as `null` and `true` do already. The path says which word it is. Where one path has several words, `$value` says it: typescript's `{ $path: 'expression.meta', $value: 'new.target' }`. *Not built: today most of them read as text ([plan](../plans/2026-11-13-portable-generated-builders.md), Task 15).*
  - **The same word can have two paths.** In typescript's `m(): this { return this; }` the type reads `{ $path: 'type.receiver' }` and the value `{ $path: 'identifier.receiver' }`. As text both were `'this'`.
  - **Why:** the text means nothing in another language. A `type: 'string'` read from typescript and built in rust is a type *named* `string`, without an error. A path is built as the word of the target.
  - **A name stays text,** and takes its long form, `{ $path: 'identifier.simple', $value: 'b' }`, only with a comment. As structures, names would make a read about 46 % larger, with 80 % more objects. The words add 1 to 5 %.
  - **A word carries its own comment.** `f(node, /*isFlags*/ false)` reads the comment in the `$trivia` of `{ $path: 'literal.boolean.false', $value: false }`, and a build writes it beside the word. A word without a path, such as a modifier or rust's `=>`, leaves its comment to the structure that holds it: in java's `private /* c */ static int b` that is the field.
  - **A build takes the text as well,** `'this'` or `'string'`, in the language that has the word.
- A slot that takes one of a few words is typed as those words: rust's `suffix` is `'u8' | 'i32' | …`.
- A token reads as its text, never as a number that names its kind. *Kind ids have no meaning in the portable API* (the user, 2026-11-17).

**Numbers.** `$value` is the number the language means: python's old `0377` is 255. What else is written at it has slots of its own, such as rust's `suffix` or python's `imaginary`.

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
- **What doesn't fit is refused by name, in every mode** (the user, 2026-12-25): a slot, a modifier, a `$at` fact or a `$` key the path doesn't hold, another `$path` than the builder's or than the slot takes, a path the language doesn't have. The name is the portable one, also for a reserved word: `expression.cast.assertion.expression: 'class' is a reserved word` (the user, 2026-12-31; today `AsExpression.expression: …`). A path the language can't build is no input in the types. One case only the running program refuses: a `$at` fact whose modifier isn't given (the user, 2026-11-19).
- **An empty list at a slot the language lacks is nothing** (the user, 2026-12-29: "Approve"). A structure that one language read may be built by another whose path has no such slot. Where no grammar tells an empty list from a missing one at that path and slot (the [list rule](#3-what-a-structure-holds) of section 3: `REPEAT(…)` and `OPTIONAL(REPEAT(…))` read alike), the build takes `[]` there as nothing, and it refuses a list with items by naming the feature the language lacks. Typescript reads `client.fetch(url)` with `typeArguments: []`, and python's `build.expression.call.member` builds `client.fetch(url)` from it; the read of `client.fetch<T>(url)` is still refused. Where some grammar has the two codes, as python's `@cache` and `@cache()`, `[]` stays refused, since there it says the part is written. A build in the language that read the structure doesn't change.
- **A path that no kind reads as builds its value as the path under it that takes it.** `{ $path: 'literal.number', $value: 42 }` builds python's `literal.number.integer`, and `1.5` its float.
- **A family builds its default form.** The vocabulary names one path right under a family's head as its default form (`DefaultForm` in the head's namespace), and the head's path stands for it wherever a build takes a structure: `build.identifier('x')`, `build.identifier({ $value: 'x' })`, and `{ $path: 'identifier', $value: 'x' }` in any slot that takes a plain name, all build `identifier.simple`. A read says `$path: 'identifier.simple'` where it writes the long form. `identifier` is the one family with such a path; a family without one builds nothing by its head's path.
- **A path that several forms build** takes the one that the given slots name. Given neither or both, it is refused: rust's `S { a }` has `fields`, `S(a)` has `arguments`.
- *Not built:* a path the language doesn't have is built as the path above it, if nothing is stated that is missing there. Python's special method would build as a typescript method. Today it is refused.

*Parentheses:* an operand that can't stand where it is put gets them from the portable build ([builders spec, section 11](2026-12-25-builders-design.md#11-parentheses)). *Not built: `(a + b) * c` is written `a + b * c` today.*

Contexts and exclusions hold as the [builders spec](2026-12-25-builders-design.md#12-the-portable-surface) says.

## 5. Modifier steps

*Not built. Approved by the user, 2026-12-09.*

```ts
engine.build.declaration.member.method.private.static({ name: 'm', … })
engine.build.declaration.member.method.static.private({ name: 'm', … })   // the same node
engine.build.declaration.member.method.async.static({ name: 'm', … })     // static in the path, async in $modifiers

engine.is.declaration.member.method.async.private(x)                       // a private method that is async
```

- **Every modifier is a step after its kind's builder,** in any order, wherever the structure keeps it. The first two calls build one node, whose `$path` is `declaration.member.method.static.private`. The steps add to the `$modifiers` that the structure states.
- **Guards have the same steps,** and each asks for its own modifier. A guard that fails doesn't rule out the kind: where `is.declaration.member.method.async(x)` is false, `x` may still be a method, and its type says so.
- **A step leaves out what no longer goes with it.** After one access level there is no other. A narrower value follows its wider one: `.restricted` is offered once `.public` is chosen. What only one language excludes, such as `static` with `abstract` on a typescript field or a value after `.optional`, the steps leave out as soon as the grammars declare it ([builders spec, section 9](2026-12-25-builders-design.md#9-what-one-node-may-hold-exclusions), not built). Until then such a build writes what it was given.
- **The vocabulary says which values exclude each other.** A value that belongs to a fact extends a marker with the fact's name (`ModifierOf<'receiver'>`), as access levels already say theirs (the user, 2026-12-09: "Marker naming the fact"). It is needed where two facts meet in one path, as `static` and `private` do. A segment without one is a kind and keeps its place: there is `method.signature.private` and no `method.private.signature`.
- **The steps are generated code:** per kind one function, with one getter per modifier and one `switch` over the values kept in the path. The size grows with the modifiers, not with their orders. A step keeps the function it made. Kept in a variable, that function costs what the plain call does; a chain that is written out in a loop costs about 0.05 µs more per step.
- **`kinds` has no steps,** since a path names one kind for a query. A condition asks: `where((m) => m.is('static').and(m.is('async')))`. It takes a value that is kept in the path like any other modifier.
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

A language's package exports its map under its name (the user, 2026-12-26), for lines such as `V.BuildInput<PythonMap, 'clause.catch'>`: `import type { PythonMap } from '@semmetree/python'`.

- **A read type and an input type.** Only the read type is written. The input type is derived from it, so everything that can be read can be built.
- **A map may narrow, never widen, and never take away.** One that is wider than the vocabulary doesn't compile. What a language lacks is a feature it doesn't have, and the error names that feature.
- **Features are the unit.** A language that has a feature has all of it. Where a language would have only a part, the feature is split. Features extend each other without limit, and a feature that only combines others is a *composition*, such as c-like or object-oriented. There is no language that has everything.
- **What one language has alone** is a feature of its own area, written by hand in the vocabulary (`PythonStatements`). When a second language needs it, it becomes a shared one.
- **Under a composition,** a value outside it keeps its true path, and its type says only what is certain: `` { readonly $path: `expression.${string}` } `` (the user, 2026-12-28: "True path, narrowed by `engine.is`"). Code can keep it, pass it on and build with it. To look into it, code asks the engine: `if (engine.is.expression.call(value)) value.callee` narrows, and comparing `$path` by hand doesn't, since the unknown value might have that path too. A type that named the nearest path inside the composition would be untrue when the code runs.
- **A kind without a path** (`V.Unmapped<'go:send_statement'>`) is the grammar's own node type. A slot can hold it, and the number of such kinds only falls. A kind that a slot can hold and nothing reads stops the generation.
- **A slot that can return a node instead of a structure says so.** The number of kinds this happens to is counted, each once, and only falls.

An engine over a composition is `WithFeatures<C>`, for code that takes the engine of any language that has `C` (the user, 2026-12-28). A language's engine becomes one by a call, `python.withFeatures<{ classes: true }>()`, which checks the features when the code compiles and returns the same engine under the wider type; `go.withFeatures<{ classes: true }>()` is a compile error. It is a call and not an assignment because neither type fits the other: a language takes short forms a composition can't promise, and a composition's slot may hold more than one language's. A build still throws, naming the slot, where the language takes less than the composition allows. A structure is taken by the guards of both surfaces, one language's and `WithFeatures<C>`, and answers as the node it was read from does; `language.is.portable` takes none. It answers by its `$path` alone, on every surface: the `$path`s at or under the guard's path, and what an alias of the guard's own language places there, so a `csharp` struct answers `python`'s `is.declaration.type` (the user, 2026-12-30: "Approve"). `X.Any<G>` is everything the vocabulary has at a level, so what a place holds is named by indexing the place. `build` under it has a function at every path that every language with `C` builds; a path that only some of them build is withheld and counted, and the count only falls (the user, 2026-12-30: "Approve"). A guard under it narrows the structures of the value's type and leaves its node members, and its text members where a language with `C` takes a text at the guard's path, so a value that can be one asks for `!engine.isNode(value)` or a `typeof` check before a member is read; a false guard rules a structure out only where `$path` names the guard's structures exactly; and it has a guard and a kind at every path of the tree, the guard holding for no node or text on a language that reads the path's facts nowhere (the user, 2026-12-30: "Approve"). Its slots drop the kinds the composition lacks, `withFeatures` completes the flags a feature implies (`Classes` extends `Methods`, so `{ classes: true }` is enough), and `engine.is` takes a structure as well as a node, a kind id or a text (the user, 2026-12-29: "Approve all three"). The type of one language's portable side is renamed from `PortableEngine<API>` to `PortableSurface<API>` (the user, 2026-12-29), because it is a surface over the one engine and not another engine; today's `PortableSurface`, which lists a language package's portable types, becomes `PortableTypes`, and `PortableEngineOptions` becomes `PortableSurfaceOptions`.

The time a type-check takes is measured and doesn't gate.

## 7. How a build finds its form

A path can have several forms in a grammar: a struct with fields or with positions, a string in one kind of quotes or the other. The generator writes the choice as code. It takes the first form whose tests hold, in this order:

1. a fixed text, then the type of `$value`: an integer, a float, a bigint. Per type one form writes it. The old octal `0377` reads as 255, and 255 is written `0o377`;
2. the form an option chooses, by the caller's options or the grammar's default (typescript's quotes);
3. a modifier that the form implies;
4. the slots that are given: everything the form needs, nothing it doesn't have;
5. the kinds of the values in a slot. Of two forms where one takes less, that one first;
6. the grammar's default (`variant(…, { default: true })`, `arm.default`, `preference()`), written only where a tie needs it (the user, 2026-10-28);
7. the place. A form that one place alone takes is built there, and by itself it is refused, unless it is the path's default form ([bindings spec, section 3.2](2026-09-13-bindings-and-vocabulary-design.md#32-path-and-kind-set)). Python writes `expression.binary.assignment` as `x = a` where a statement stands and at the right of another `=`, and as `x := a` inside an expression. By itself it is `x = a` (the user, 2026-12-31). That node is a statement's, so a call refuses it as an argument, and the structure gives `f(x := a)`. *Python's two forms aren't built ([plan](../plans/2026-11-13-portable-generated-builders.md), Task 14).*

A tie that remains stops the generation. Nothing is guessed at run time.

**Numbers.** A form that must have an exponent writes a whole mantissa: 1000 is `1e3`, 1500 `15e2`, 0.5 `5e-1` (the user, 2026-11-12: "Integer mantissa"). One that can't hold the point writes the shortest digits after it: 500 is `.5e3`.

**Modifiers that a wrapper spells** are built with the wrapper: python's `static` writes `@staticmethod` around the method. A read hands them down to what the wrapper holds, one level and no further.

**From claims to code.** `bindings.scm` says which grammar kind reads as which path, and the vocabulary says whether a name is a kind, a modifier or a slot. The generator joins the two once, for reading and building alike, and never guesses from a grammar's shape: a keyword or a choice decides nothing. A name that the vocabulary doesn't have is reported, and nothing is generated for it. A modifier that the vocabulary moves between the path and `$modifiers` keeps the names of its guard and its step.

**A claim's slot name is the grammar's name too.** Where a claim names a slot that is a field of the grammar, the field takes the name in the parser, in the ordinary builders and here (the user, 2026-11-20 and 2026-12-25).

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
| `project.ts`, to be renamed `read.ts` (the user, 2026-12-31) | the read: a `switch` over the grammar's kinds, each case writing out its slots |
| `paths.ts` | which path a node reads as, where its kind alone doesn't say |
| `is.ts` | the guards, and the tree behind `kinds` |
| `structures.ts` | the guards' tests of a structure's `$path`, and the guards and kinds of the paths the language never reads, which only a portable surface loads |
| `query.ts` | what `ofType` selects for a path, and the tests of a kind's modifiers and of its slots' |
| `map.ts` | the types' map `G` |
| `index.ts` | the types of the language's guards and kinds |

- **Nothing reads a table at run time.** What the generator knows of forms, routes and reads stays beside the grammar in `.smtree/`, as a record that isn't shipped.
- **Each function and each type is written once.** *Not built ([plan](../plans/2026-11-13-portable-generated-builders.md), Task 13).* Today every path and form has its own function for each of its slots, and each writes out all that the slot can hold: 134 of typescript's are the same `switch` over all expressions. Two slots share a function when the generator's answer for them is the same, as in the loose builders (`SlotFunctions`). The slot's name, which only an error needs, is an argument:

	```ts
	// today
	declaration_member_enum_member$323_value(input.value)
	// then: the function is shared by all slots that take any expression
	_slot12(input.value, 'declaration.member.enum_member.value')
	```

	The same holds for the reader's functions and for the types of the map. A type that several places share is a member of an interface that the module doesn't export, never a `type` alias: a hover and a compile error show the name of an alias (`callee: _M70`) instead of what the slot holds. A [trial](../probes/2026-12-31-portable-shared-functions/README.md) took typescript's `build.js` from 7.7 to 1.2 MB and c#'s from 15.4 to 2.3.
- **A build function works in the engine it is called through:** in its storage, under its `verifyStructure`. Called without one it builds plain objects.
- **The modules may be large as long as they can be left out** (the user, 2026-12-15: "I don't mind as long as we can tree shake"). Importing one does nothing. A program that never makes a portable engine loads none of them, and one that only builds, through `language.load()`, carries no reader. A bundle test holds both.
- **The generator writes them with semmetree's own typescript builders,** from the pinned release and never as text. What those can't express stops the generation (`portable-emit-pinned-gap`) and is repaired in `@semmetree/typescript`.

- **What this code imports is its own:** `@semmetree/common/portable/utils` and `@semmetree/common/portable/guards` are for generated code alone. `@semmetree/common/portable` lists the vocabulary's paths.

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
- **Exactness:** no slot's type admits a kind that no read of the grammar gives (`semmetree tool portable-admission`). The count is held at 0.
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
