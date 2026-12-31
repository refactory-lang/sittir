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
| `project(node, carried?)` | gives the structure of a node: one this engine built, or one that another engine of the same language parsed or built. `carried` reports each node that stayed a node and why. A move to another engine follows the [transfer rule](#moving-between-engines) |
| `render(node)` | writes a built node |
| `is.<path>(value)` | says whether a value reads as that path or one below it: a node, the id of a grammar kind, or a token's text |
| `kinds.<path>` | names the path for a query |
| `isNode(value)` | tells a node that stayed in a structure from the structures around it |
| `release`, `scope`, `dispose` | as on every engine. A structure holds nothing to release |

- **A structure and a node are two things.** A structure is plain data without a language, and can be stored as JSON as long as no node stayed in it. A build turns it into a node of one language. `render` takes nodes, and `build` takes structures and this engine's nodes. When a node of another engine is imported or attached, [the transfer](#moving-between-engines) uses the source's public `project(node)` and rebuilds from the resulting structure.
- **To print a parsed file as it stands,** use an ordinary engine. The portable one writes what it built.
- **Editing and queries are the ordinary engine's.** Its queries take portable paths: `root.$query().$descendants.ofType(engine.kinds.portable.expression.call)`.
- **Guards need no engine.** `python.is.portable.type.primitive.integer(x)` works once the language is imported.
- **A guard asks for what its path names, and for nothing more:** `is.declaration.member.method.public(x)` holds for a public static method too.
- **It sees the value alone,** not what stands around it, so a python method reads as if it had no decorators. That stays until queries run in Rust, where a test can ask the enclosing node (the user, 2026-12-23: "Accept for now").
- **`is` and `kinds` hold the paths the language reads,** each language its own. Another path is a type error. Untyped code that asks a query for one gets nothing. At run time a portable surface also has a guard and a kind for the other paths of the vocabulary, for code written over `WithFeatures<C>` (section 6).

### Non-structural formatting

**Decision.** Format identifiers and literals at build time. Identifier casing is mechanical and binding-unaware. Literal preferences preserve the exact value and type. The destination grammar declares [scalar preferences in its existing options block](2026-12-25-formatting-design.md#non-structural-formatting). The engine switch, `coerceScalarFormatting`, defaults to off. It covers portable and default (loose) low-level builders. Strict construction preserves the spelling it receives.

With a `snake_case` default, both portable calls below store `parse_http_response2`. A query sees that spelling before the first render.

```ts
using target = await createEngine(python, {
  api: 'portable',
  coerceScalarFormatting: true
})
target.build.identifier('parseHTTPResponse2')
target.build.identifier({ $value: 'parseHTTPResponse2' })
```

For a Rust grammar with the same proposed default, the caller can also supply a plain string to a low-level builder.

```ts
using loose = await rust.createEngine({ coerceScalarFormatting: true })
loose.build.identifier('parseHTTPResponse2') // parse_http_response2
loose.build.statement.function({
  name: 'parseHTTPResponse2', // parse_http_response2
  parameters: [],
  body: loose.build.block()
})

using strict = await rust.createEngine({ api: 'strict', coerceScalarFormatting: true })
strict.build.identifier('parseHTTPResponse2') // parseHTTPResponse2
```

**Choose the identifier first.** Ordinary argument handling selects the kind and slot. Formatting never decides which arm a string selects or makes a new input shape legal. Where a loose builder already accepts text for an identifier, apply the same rule to positional, config and shorthand values. A standalone identifier takes the grammar default or engine override. A parent building a name from text can use its narrower slot preference. For example, with the [Python options](2026-12-25-formatting-design.md#non-structural-formatting), `http_client` in a class name becomes `HttpClient`. Placing a previously built local identifier in that slot preserves its stored spelling.

**Format once.** Portable `build.identifier()` and loose identifier construction share one spelling function. It takes the original spelling and the resolved case, then the ordinary target builder validates and stores the result. The loose path works without loading portable bindings. A portable call that delegates to strict construction passes the already formatted spelling. Test invocation counts even where applying the same case twice would produce identical text.

Portable parent builders and lowerings pass the original spelling through the public identifier builder. Bare text, the long form and `build.identifier.simple` converge there. A translation or foreign attachment uses the destination settings during its top-down rebuild. Never cache a formatted spelling on a path's callable or mutate the source. A qualified name formats its individual identifier parts. Identifier keys and member names qualify. Identifier casing never reaches literal content, including string keys. Leave comments and syntax markers alone.

Parsing, reading, projection and rendering never apply this option. The setting lives on the engine. The node stores the result and carries no formatting policy.

**Mechanical means binding-unaware.** The operation looks only at the identifier text and the syntactic position the builder already knows. Never look up a declaration, infer a role from a reference, follow an alias or reserve a fresh name. A use may receive a different convention from its declaration. Two names may converge. See [translation examples and limits](2026-12-29-portable-translation-design.md#applying-identifier-conventions).

**Literal construction.** Use the same switch for [literal preferences](2026-12-25-formatting-design.md#literal-preferences). For an already accepted loose literal spelling, identify its form and value first. For a portable value, use the normal target form selection. Resolve preferences once in the target builder as it produces the final spelling, before storing the result. Explicit form choices win. For [string quotes](2026-12-25-formatting-design.md#string-quotes), apply the preference while selecting an eligible spelling. One grammar may select a concrete variant where another selects delimiter tokens. Encode a decoded value once and preserve explicit parts. Never parse an arbitrary string argument as a literal to discover a formatting opportunity.

| Input | Switch off | Switch on |
| --- | --- | --- |
| Caller-supplied loose spelling | Existing behavior | Format eligible identifier or literal text |
| Portable value without source spelling | Existing target defaults and choices | Resolve applicable scalar preferences during the same encoding |
| Strict input or already built local node | Preserve supplied spelling | Preserve supplied spelling |

Turning the switch off or choosing `preserve` skips the extra normalization. It cannot recover spelling discarded by projection. A direct build, a translated node and the final call of a nested lowering all use the same public destination builder. An unavailable literal form still requires the ordinary lowering decision.

### Moving between engines

**Decided 2026-12-31.** Fully materialize the requested input in the source engine before an engine move, [translation](2026-12-29-portable-translation-design.md) or [lowering](2026-12-30-lowerings-design.md#2-what-a-lowering-is). The rule applies to two instances of the same grammar even when storage and process match. Translation and lowering also require it within one engine. A direct mapping, a named preference or disabling structure verification cannot bypass it.

**A transfer rebuilds the selected root top down in the destination.** Engine identity decides this, even for two engines of the same grammar, feature set and storage. A different surface over the same engine is not by itself a transfer. Cross-language translation uses the same rebuild and adds correspondence and verification. The source tree stays owned by its engine.

**When to start.** Check ownership at the existing public operation that actually imports or attaches a node. Import here means bringing a node into the destination, never importing a module. Attachment includes supplying a child to a builder, assigning a slot or inserting list items in an edit. There is no separate caller-managed conversion step.

| Incoming value | Action at placement |
| --- | --- |
| A node of this engine | Ordinary placement and its ownership checks. No projection, transfer or lowering just because a node is attached. |
| A live node of a different engine | Use the source's public portable projection and rebuild only that incoming subtree, in the requested destination slot. |
| A plain portable structure | Enter the normal public portable build directly. There is no owner to discover and no source projection to repeat. |
| An already imported destination node | Ordinary local placement. Do not import it again. |
| An expired node or an inaccessible source | Report the failing site. Never read a stale handle or reconstruct from printed text. |

The boundary obtains the source's public projection while the source is live. Only prepared data reaches the destination builder. The caller need not know particular grammars. When the engines cannot share live values, prepare on the source side and send the data. Do not expose a raw foreign handle to the destination's native operations. Reading, selecting, inspecting or loading a grammar initiates no transfer.

1. **Finish the structure.** Resolve every deferred field and list item, including modifiers, options, holes and trivia. Preserve the distinction between absent and explicitly empty. Each compound has all the children its binding declares. A whole source range, cached rendering, live handle or callback cannot stand in for them. Bare values allowed by the binding stay valid.
2. **Finish the text.** Materialize every source-backed value, including leaves, escape contents and comments. Follow [TextRef ownership](2026-12-16-textref-rendered-text-design.md#textref-ownership-and-encoding). The original tree can keep its TextRefs. The prepared input must be independent of the source bytes, even for one leaf. Already independent text can be reused by value. Transfer text values across engines, never backing entries, descriptors, borrowed buffers or owner references. Ranges may remain as provenance only.
3. **Warn and recover.** If a move encounters a carried node or unresolved source dependency, report its route and reason. While the source is available, finish materializing it and continue automatically. A warning alone never cancels a successful move. Apply this rule to preparation for translation and lowering too. Preparing a normal parsed input need not issue one warning per leaf.
4. **Check before use.** Verify completeness at the source and on admission of externally supplied structures. A successfully prepared value remains usable after immediate source disposal. No later operation may fetch missing structure or text. Dispose of temporary holds on every exit.
5. **Rebuild from the root.** Call the destination's public portable builder for the requested root on the prepared structure. It chooses its form or lowering, then calls the same public destination build surface for each child it needs in the actual slot and list position. A parent lowering may consume, group or rearrange source occurrences before choosing its child calls. Avoid building the original children eagerly. A direct parent can have a lowered child. Translation and lowering use only public calls. They must never implement a parallel grammar walk or call the helpers behind a builder. Check the returned kind against the slot before finishing the parent.
6. **Commit once.** An attachment to a draft belongs to the existing edit. Keep the rebuilt value provisional until the enclosing operation commits. Do not open an independent edit or rebuild the host tree for the transfer. In a mixed list, prepare the foreign inputs only. If any required input fails, leave the entire assignment unchanged. Calls descend from root to children. Children can finish before their parent. Publish only the completed destination root with its own identity, ownership and routes. Never graft a foreign record, reuse a source handle or round-trip through source code as the transfer mechanism. If a child fails, unwind provisional placements and holds. Nothing is removed from the source. Diagnostics and source routes are evidence only.

For a fully materialized portable file, the entire destination operation is `target.build.file(structure)`. There is no language-specific transfer loop. For a selection use its public path builder, subject to the usual placement rules.

If a part still cannot be represented, mark the warning unresolved and return no moved value for that input. Preserve the source and destination unchanged. A preview can show the gap and independently prepared siblings. Never silently drop the part, insert its spelling as a substitute or publish a partial tree as complete.

The warning belongs to the import, attachment or translation. Automatic preparation belongs at the public boundary. The underlying strict builder still refuses an unconverted foreign node. Ordinary same-engine projection and rebuilding can still carry nodes as described below. This leaves the public structure, local TextRef sharing, by-value placement of standalone built leaves and unrelated lazy reads unchanged.

## 2. What a parse returns

```ts
{ $path: 'file', statements: [
	{ $path: 'declaration.type.class', name: 'C', bases: [], members: [
		{ $path: 'declaration.member.accessor.getter', name: 'x', …,
		  statements: [{ $path: 'statement.return', expression: { $path: 'literal.number.integer', $value: 1 } }] }] }] }
```

**The whole file, at once, as plain data.** It isn't lazy: a lazy slot would have to be a getter, a proxy or a function, and then a structure would be no input for a build and no JSON.

- **Every root reads as `file`,** whatever its grammar calls it. A grammar whose root has no such path isn't generated.
- **What the vocabulary can't express stays in its slot as the node itself:** a kind no path claims, a node a syntax error sits on, a modifier no form builds. An ordinary build in the same engine may pass it through. A [move between engines](#moving-between-engines) warns and attempts to finish its decomposition. In python's `x = = 1` the `1` stays a node. So does whatever holds a token that the parser only made up, such as a missing `)`: it is never read as if it stood there (the user, 2026-11-08).
- **Nothing is lost silently, except comments.** A parse returns a structure that holds everything of the file but its comments, or it throws `ParseErrors` with the number of errors and the place of the first. It throws when an error sits on the file itself, as in python's `f(`. *Comments are to be carried in the structure (the user, 2026-12-28: "Carry them in the structure"), which ends the exception; not built. A structure carries its own comments in `$trivia`, with the sides `leading`, `trailing` and `inner` (the user, 2026-12-28), and a node without comments has no `$trivia`. The shape is the direct API's, exactly, an empty list's comments included (the user, 2026-12-28: "we can follow the exact shape used in the low-level api"). A comment beside a bare value reads through the value's long form (the user, 2026-12-28: "The value's long form"): in `f(a, /* two */ b)` only the value with a comment reads as `{ $path: 'identifier.simple', $value: 'b', $trivia: { leading: […] } }`. A name is typed as a string or that form in every read already; the few slots that hold only a string keep their type, and a comment beside one goes to the structure that holds it. A build in another language spells that language's marks and keeps the text; where the target lacks a form it takes the nearest one, by the table on [issue 1033](https://github.com/refactory-lang/sittir/issues/1033) (the user, 2026-12-28: "Approve the table"). A comment that can't be written where it stands is handled as the direct API handles it (the user, 2026-12-28: "same as we do in the low-level api - these problems aren't unique to the portable api"). A [translation](2026-12-25-projects-design.md#17-what-it-doesnt-do-and-what-comes-later) from one language to another needs them.* *A second exception, not built: in a language with conditional directives, a parse holds the one reading its symbols choose and nothing of the branches not read (the user, 2026-12-29: "Outside the tree, edits refused"); the [conditional directives design](2026-12-29-conditional-directives-design.md#5-the-portable-api) has the rule.*
- **A read may change a spelling, never a value** (the user, 2026-11-23). `0X1F` reads as 31 and can build as `0x1f` under the target defaults. Python's `f"{a+b = }"` prints its own source text, so it stays a node.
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

**The words** (the user, 2026-11-17 and 2026-12-09). A path holds *slots*, *options* and *modifiers*. An option is a slot bound to a preference: which of several equal forms is written. **Options aren't on the path.** The read doesn't mention them, and a portable build uses the resolved option or its default:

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

- A path that the grammar builds from text alone has `$value: string`, and its structure may be the bare text: `'x'` for `{ $path: 'identifier.simple', $value: 'x' }`. A comment's text is what stands between its marks, an escape's what follows the backslash, a raw string's what stands between the quotes.
- A word that is always the same reads as that text, as python's `pass` does, or as its path alone where the statement could hold more, as typescript's `break` does.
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
- **A node goes where its resulting kind goes.** At a public attachment, a transferable foreign input goes through [the transfer rule](#moving-between-engines) first. This supersedes blanket rejection by source language at that boundary. Type the input against the possible target results and require the actual rebuilt kind in that slot. Keep raw foreign handles out of strict builders.
- **What doesn't fit is refused by name, in every mode** (the user, 2026-12-25): a slot, a modifier, a `$at` fact or a `$` key the path doesn't hold, another `$path` than the builder's or than the slot takes, a path the language doesn't have. A path the language cannot build directly or through an admitted lowering is no input in the types. This direct check applies to the resulting form after any [lowering](2026-12-30-lowerings-design.md#9-how-it-is-built). One case only the running program refuses: a `$at` fact whose modifier isn't given (the user, 2026-11-19).
- **An empty list at a slot the language lacks is nothing** (the user, 2026-12-29: "Approve"). A structure that one language read may be built by another whose path has no such slot. Where no grammar tells an empty list from a missing one at that path and slot (the [list rule](#3-what-a-structure-holds) of section 3: `REPEAT(…)` and `OPTIONAL(REPEAT(…))` read alike), the build takes `[]` there as nothing, and it refuses a list with items by naming the feature the language lacks. Typescript reads `client.fetch(url)` with `typeArguments: []`, and python's `build.expression.call.member` builds `client.fetch(url)` from it; the read of `client.fetch<T>(url)` is still refused. Where some grammar has the two codes, as python's `@cache` and `@cache()`, `[]` stays refused, since there it says the part is written. A build in the language that read the structure doesn't change.
- **A path that no kind reads as builds its value as the path under it that takes it.** `{ $path: 'literal.number', $value: 42 }` builds python's `literal.number.integer`, and `1.5` its float.
- **A family builds its default form.** The vocabulary marks one path under a family's head as its default form (`DefaultForm`), and the head's path stands for it wherever a build takes a structure: `build.identifier('x')`, `build.identifier({ $value: 'x' })`, and `{ $path: 'identifier', $value: 'x' }` in any slot that takes a plain name, all build `identifier.simple`. A read says `$path: 'identifier.simple'` where it writes the long form. `identifier` is the one family with a default form; a family without one builds nothing by its head's path.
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

- **Every modifier is a step after its kind's builder,** in any order, wherever the structure keeps it. The two calls above build one node, whose `$path` is `declaration.member.method.static.private`.
- **Guards have the same steps:** `is.declaration.member.method.async.override(x)`.
- **A step leaves out what no longer goes with it.** After one access level there is no other. A narrower value follows its wider one: `.restricted` is offered only right after `.public`. A slot that a chosen modifier excludes isn't in the input any more, and one that it requires is required.
- **The vocabulary says which values exclude each other.** A value that belongs to a fact extends a marker with the fact's name (`ModifierOf<'receiver'>`), as access levels already do (the user, 2026-12-09: "Marker naming the fact").
- **The chains are generated code:** one getter per modifier, and one `switch` over the chosen ones. The size grows with the modifiers, not with their orders.
- **A plain `build.<path>(…)` stays as it is.**

## 6. The types

**Build inputs and read paths.** Generate build inputs from the paths the target can construct, including those admitted through [nested lowerings](2026-12-30-lowerings-design.md#nested-calls-and-cycles). A lowered input returns the target result type. If several results are possible, include only the alternatives valid in that position. A required runtime fact can still cause a located refusal. Do not widen readable paths, guards, queries or the feature set just because a builder accepts a lowered input. A callable parent retains its nested methods. Recheck a slot against the result even when the input path has no native kind there.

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
7. the place. A form that one place alone takes is built there, and by itself it is refused.

A tie that remains stops the generation. Nothing is guessed at run time, and the bindings declare no default.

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
| `build.ts` | typed entries per admitted path and helpers for slots. All nested paths use the [same target entries](2026-12-30-lowerings-design.md#first-invocation). Direct cases end in the language's strict builders |
| `project.ts` | the read: a `switch` over the grammar's kinds, each case writing out its slots |
| `paths.ts` | which path a node reads as, where its kind alone doesn't say |
| `is.ts` | the guards, and the tree behind `kinds` |
| `structures.ts` | the guards' tests of a structure's `$path`, and the guards and kinds of the paths the language never reads, which only a portable surface loads |
| `query.ts` | what `ofType` selects for a path, and the tests of a kind's modifiers and of its slots' |
| `map.ts` | the types' map `G` |
| `index.ts` | the types of the language's guards and kinds |

- **First invocation binds a function.** Use the existing public build surface for every call. Only the per-target callable is cached, never a structure, source route or call-specific choice. What the generator knows of forms, routes and reads stays beside the grammar in `.sittir/`, as a record that isn't shipped.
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
