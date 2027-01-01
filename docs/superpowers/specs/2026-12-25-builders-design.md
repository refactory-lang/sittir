# Builders

What a builder takes, what a node gives back, and what neither lets you write.

**Status:** approved by the user (2026-12-25). What isn't built is marked here and in its section.

| section | state |
| --- | --- |
| [1. A builder never writes wrong code](#1-a-builder-never-writes-wrong-code) | the principle. Keys, slots and texts are checked today |
| [2. What a builder is given](#2-what-a-builder-is-given) | built, except most of [what a kind may write around a node](#what-a-kind-may-write-around-it), [a name from its parts](#a-name-from-its-parts), [comments](#comments), and the slots of a draft, which still take what a setter takes ([issue 1726](https://github.com/refactory-lang/sittir/issues/1726)) |
| [3. Groups sit on their parent](#3-groups-sit-on-their-parent) | built |
| [4. Optional branches and arms](#4-optional-branches-and-arms) | built, except [a node's type knows its arm](#a-nodes-type-knows-its-arm) ([plan](../plans/2026-12-02-arm-shapes.md)) |
| [5. A parent that is only a choice](#5-a-parent-that-is-only-a-choice) | built |
| [6. Forms](#6-forms) | built, except Rust's `..=b` as an expression, which the grammar doesn't read yet |
| [7. Reading through a wrapper](#7-reading-through-a-wrapper) | built |
| [8. Where a node may stand: contexts](#8-where-a-node-may-stand-contexts) | not built. `wire()` accepts the `contexts` key, and nothing reads it |
| [9. What one node may hold: exclusions](#9-what-one-node-may-hold-exclusions) | not built |
| [10. The order of modifiers, and a build no arm admits](#10-the-order-of-modifiers-and-a-build-no-arm-admits) | built |
| [11. Parentheses](#11-parentheses) | the user writes this section |

## 1. A builder never writes wrong code

Wrong code is text that the language's parser or compiler refuses, or that reads back as another tree than the one that was built.

| who can see it | what happens |
| --- | --- |
| the types | the call doesn't compile |
| only the values: a parsed node, a value of a wide type, untyped code | by default the builder writes what it was given. It looks for nothing and does no extra work |
| an engine created with `verifyStructure: 'runtime'` | the builder throws, and names the kind, the slot and the value |

The user decided this for every rule of the kind on 2026-12-25 ("Write it; 'runtime' throws"), after deciding it for keys a kind doesn't have (2026-11-29: "I just don't want to give up runtime performance for a redundant check") and for parentheses (2026-12-23).

- **One check always runs.** A text is tested against the pattern of the leaf it becomes, because the text decides which leaf that is.
- **An option takes only its own values, in every mode.** A value that is none of the slot's kind ids or texts is refused at the call, with the name of the slot. The refusal is reached only when no case matched, so a right value costs nothing extra, and such a value can't be printed. An option takes the kind id itself: `{ $type: kinds.Semi }` is refused too (the user, 2026-12-26).
- **Checks are code.** The generator writes a kind's checks as tests on kind ids and slots. No generated table is read at run time, and nothing is looked up by a name (the user, 2026-12-23 and 2026-12-25). The keys and slots that `'runtime'` checks today still come from a table, `hooks.structure`; the rules of sections 8 and 9 don't join it.
- **A check that is off costs nothing.** No argument is made for it and no function is called.
- **Reading refuses nothing and marks nothing.** The parser accepted the source, so the node is read. It doesn't say that it breaks a rule, nor whether it was parsed or built. Who wants to know builds it again under `'runtime'`, as the validators do.
- **The grammar stays the language's.** No rule is repeated for a place, no arm is taken away for a combination, and the `contexts` and `exclusions` of a grammar never reach the parser. A form the language's productions exclude is the grammar's to refuse, and a form they admit but the compiler refuses is a builder's.
- **One place per rule.** The loose and the portable builders call the strict ones, so each check stands in one builder. Their types show a rule wherever they know the kind.

**A key a kind doesn't have.** The loose builders' types refuse it at any depth, also in a value held in a variable. What is nested too deep for the types to open is refused as too deep, not let through. The strict builders' types refuse the key in an object written at the call. In a config held in a variable they let it through, and by default the key is dropped. `'runtime'` names it: `function_declaration: undeclared config key 'nme'`.

**More arguments than a builder takes.** JavaScript ignores them, so rust's `build.parameters(...list)` with two parameters writes `(input: &str)` and loses the second, where `build.parameters(list)` keeps both. The types refuse such a call. By default nothing is checked. `'runtime'` refuses it and names the builder and how many arguments it takes (the user, 2026-12-28: "Refuse under 'runtime'"): `parameters: takes 1 argument, not 2`, with both counts as digits and `argument` in the singular only for 1. A builder reached by a route is named by its kind and the route (the user, 2026-12-29: "Kind plus route"): `global_statement.break: takes 0 arguments, not 1`. The name follows the path the caller took, so one builder reached by two paths is refused under each as `list_attribute` or `attribute_list.targeted`. A portable builder is named by its path, and a trivia builder as `trivia.comment` or `trivia.spelled`.

- **A trailing `undefined` doesn't count** (the user, 2026-12-28): the arguments are counted up to the last one that isn't `undefined`. So `globalStatement.break(undefined)`, which the types accept, builds, and code that forwards an optional it didn't get keeps working.
- **There is no exception for a builder of one value** (the user, 2026-12-28: "Refused under 'runtime', as the rule says"). `names.map(build.identifier)` is refused, because `map` passes the index and the array as well; the caller writes `names.map((n) => build.identifier(n))`. With the check off it works as before.
- **A setter is a builder here:** `fn.$with.name(a, b)` keeps `a` and drops `b` by default, and is refused under `'runtime'`.
- **The check is made where the engine hands a builder out** (the user, 2026-12-30: "move both checks to runtime only"). An engine under `'runtime'` reads the number of arguments a builder takes, marked on the builder, when a caller calls a builder the engine handed out. The raw and coerce builders are marked by a generated `factories/counts.ts` that only such an engine imports, so the builder modules hold no statement that would keep every builder in a bundle. A route or a form is marked when its namespace is built, since nothing can name it before. A portable builder takes one structure by its type, which the portable module states for each of its builders as it loads, so the table carries it to whichever engine scopes it. A `$with` setter is checked where the engine takes the setter call, against the setters module's `setterTakes`; a setter that writes through a group takes what the group's setter takes. It covers the default and the strict builders, the routes and forms, the portable builders, the setters of one value, the builders a draft's callback gets, and `engine.trivia`'s comment builders. A call one builder makes to another isn't checked again, except that a setter that writes through a present group is counted a second time by the group's setter, with the same count, so the second refuses nothing the first passed. It doesn't cover the builders `hooks.namespaces` hands out, which run without an engine; `hooks` is for `createEngine` only.
- **No generated builder or setter contains any of it, and none mentions `arguments`.** V8 makes that object on entry, in optimized code too: a check that stood in the builders and passed it on cost 56 bytes on every leaf built with the check off, and a paired run decided five arena rows slower (rust `nonAsciiLiteralFirstTextMs` ×1.106 and `nonAsciiLiteralTextAgainMs` ×1.072, typescript `nonAsciiLiteralAcquireMs` ×1.058 and `literalTextAgainMs` ×1.035, scm `nonAsciiLiteralAcquireMs` ×1.053).
- **What it costs.** With the check off no raw or coerce builder is marked. Some marking still runs then: a route or form builder is marked as its namespace is built, a builder that forwards records what it forwards to, each family namespace records its kind, and the portable module, when it is loaded, marks each of its builders: 165 (go), 183 (python), 194 (java), 307 (typescript), 330 (rust) and 549 (C#) marks; rust's add about 30 KiB to a portable engine's heap and C#'s about 42 KiB (the user's table can be scoped by a strict engine that never makes the portable surface, so the module states the fact itself). Under `'runtime'`, `createEngine` imports `factories/counts.ts` (once for a language, as a module is), makes one function for the builders and one for the setters, and wraps the two trivia builders. A builder is wrapped when its path is first read, as it is with the check off, but kept by path and not by builder: two paths to one builder are then two functions, and the first read of a path costs its own wrapper. A builder call reads the marks and counts its arguments, and a setter call asks `setterTakes`, a switch on the kind id and the setter's name. Measured for rust and csharp against the tree without the check, on a loaded laptop: heap after the first `createEngine` is 0.4 to 0.6 % larger, the upper figure a portable engine's, and the load time is inside the noise; the first `'runtime'` engine takes about 1 to 2 ms and 90 to 110 KB more than one with the check off. With the check off a builder's wrapper is about 50 to 65 bytes larger than in the tree without the check (reading every path of rust's `engine.build` takes 561 KB against 540). Under `'runtime'` a path's first read takes about 2 µs and 2 KB, against 1.6 to 1.8 KB with the check off; reading every path of rust's `engine.build` makes 591 wrappers where 319 are made with the check off (csharp 747 and 437).

**A node of another language, or of none.** The types refuse it: a node's `$type` is a member of its language's own enum, and a plain number is refused as well.

## 2. What a builder is given

There are two surfaces. The strict one takes nodes: each child is built by its own builder. The loose one is the default, and takes texts, numbers, arrays and plain objects as well. Whatever the strict one takes, the loose one takes too: a built node that fits the slot goes in untouched and is never read again as something else.

The loose surface never chooses a kind by looking at a value's shape. The slot decides, the caller names the kind, or the grammar declares a default.

**What a setter takes** (the user, 2026-12-25: "Right - setters stay strict so that the setter doesn't have to call the builder, but (loose) config and drafts coerce"). A setter takes every node, every kind id and every array of them that its slot's builder takes, an empty array and one of unknown length too, and puts each where the builder puts it. Texts, numbers and configs go to a builder, or to a slot of a draft, which takes what the default builder's config takes there. No rule and no type depends on a slot's name.

### What each input becomes

Comments and tests cite these rules by number, so the numbers stay.

| rule | given | becomes | where |
| --- | --- | --- | --- |
| 1 | a string | a text leaf | the slot takes leaves, and the text matches the pattern of one, in the lexer's order |
| 3 | a plain object | a kind's config, with its options beside its slots | the kind is `$type` (a kind id), else the slot's only kind, else an error |
| 4 | an array | a list, each item given to the list's item slot | see [Arrays](#arrays) |
| 5 | a node, a `$type` object or a bare kind id | itself, or a kind that holds it | see [Which kind a node goes into](#which-kind-a-node-goes-into) |
| 6 | a string, a number, a boolean or an array, with no `$type` | the slot's declared default (`arm.default`) | the slot has one candidate or declares a default, else an error |
| 7 | nothing | nothing | whatever the strict surface lets you leave out. A builder whose slots can all be left out is called with no argument |

Rule 2 chose a keyword or an enum member from a text or a number. It is gone.

### A direct value

A builder that needs one slot takes that slot's value itself, beside its config. So does a kind or a form with one slot (the user, 2026-12-22), and one with optional slots beside the needed one (the user, 2026-12-26: "Single slot + optionals should permit a direct parameter"). `importStatement('json')` is `importStatement({ names: 'json' })`, and typescript's `newExpression('Foo')` is `new Foo`.

- **It is one value,** and it becomes what the config's slot makes of it: a text, a number, a node, a kind id or an array.
- **A plain object is always the builder's own config.** A config for what the slot holds stands under the slot's name, so nothing is guessed from an object's keys.
- **The needed slot is the one the grammar requires,** also where a default fills it: rust's `loopExpression(body)`. A slot of fixed text doesn't count, and neither does one the default form fixes. Where the grammar requires more, the builder takes its config, also where defaults would fill the others, since the config's type asks for them.
- **A slot that only opens or closes is never given directly,** as the quote that opens rust's `stringLiteral`. Such a builder takes its config.
- **A literal that reads its own text goes on doing so:** rust's `floatLiteral('1.5f32')` is the whole literal, suffix included.
- **A node of the builder's own kind comes back as it is,** also where the needed slot could hold it. So `newExpression(aNewExpression)` is that node, and `new (new Foo)` needs `{ callee }`.
- **Beside optional slots, only the default builders take it** (the user, 2026-12-26). The strict and the portable ones take their config.

### Enum members, words and numbers

- **An enum member is given by its kind id,** never by its text (the user, 2026-12-15: "take the enum values (kindIds) only - no runtime lookup"), also in a slot that holds nothing else. `typeAnnotation(TSKindId.StringKeyword)` builds the keyword type and `typeAnnotation('string')` doesn't compile. The check in the types is generated from the enum's members and costs nothing at run time (the user, 2026-12-15: "Add the type guard").
- **A word that is no enum member,** in an operator slot for instance, is given by its text or its kind id (the user, 2026-12-22: "Enum members only", and "Keep both forms"). A text that is both, such as rust's `bool` or typescript's `any`, is the word.
- **A reserved word given as text is refused by the types wherever it builds nothing,** as the builder refuses it at run time: `typeAliasDeclaration({ name: 'N', value: 'null' })` doesn't compile and `kinds.Null` does. A reserved word that builds, such as `'this'` there, stays.
- **A member's text that gets past the types** goes through rule 1 like any other: it becomes the leaf it matches, which prints the same text. If no leaf of the slot matches, it is refused in every mode, and the error names the slot and the member's kind id. Under `verifyStructure: 'runtime'` it is always refused.
- **A number that isn't a kind id the slot holds is a number.** Where the slot takes one it builds the literal, so typescript's `arguments(75)` is `(75)`, although 75 is also the id of `super`. Only the types can refuse a kind id there. A member of the caller's own enum is a number.
- **Where the slot takes no number,** a loose builder refuses it at the call and names the slot. A strict one builds the node, which fails when it is printed, or at the call under `'runtime'`.

### Vocabulary-driven coercion

*Approved as the direction (the user, 2026-12-31: "we need to formalize the concept of vocabulary-driven projection down to the low-level api (i.e. whatever is mapped to qualified identifier gains this builder, much like Boolean literals, number literals get special behavior)"), and named by the user the same day: "Vocabulary-driven coercion". The parts that change what a builder takes are marked "Proposed".*

**Vocabulary-driven coercion** is what a default builder does with a JavaScript value because of the vocabulary path its kind claims: the path decides that the builder takes the value, and the grammar how the value is written. It is not projection, which reads a parsed node into the portable form, and it is no part of the portable API: the direct API's default builders do it, and the strict ones coerce nothing.

A grammar's bindings say which kind is which path of the vocabulary. The path says what the kind means, so it also says which JavaScript value stands for the kind. The kind's default builder takes that value. A slot that holds the kind takes a boolean or a number as well; for a name see [below](#a-qualified-name-as-one-text).

| path | what the vocabulary declares there | the builder takes |
| --- | --- | --- |
| `literal.boolean` and what lies beneath it | `$value: boolean` | `true`, `false` |
| `literal.number` and what lies beneath it, except `literal.number.negative` | `$value: number \| bigint`, narrowed to `number` for a float and to `bigint` for a big integer | a number, a bigint |
| `identifier.qualified` under each of its names (`dotted`, `nested`, `scoped`) | a `name` and a `qualifier` | the [whole name as one text](#a-qualified-name-as-one-text) |

`literal.number.negative` declares no `$value`: its number is a node of its own.

**Two facts, each with one source:**

| fact | source |
| --- | --- |
| *which* kinds take the value | the path that the kind's binding claims |
| *how* the value is written | the grammar: a number's base, prefix and parts from its pattern, a boolean's word from its token, a name's mark (`.` or `::`) and its two slots from its rule |

Neither can stand in for the other. A path can't say that go writes `0x` before a hex number. And a pattern can't say that its digits are a number.

Regex has one binding, for its digits, so `decimalDigits(3)` and with it `countQuantifier(3)` take a number (the user, 2026-12-31).

**Open: characters by their octal digits.** An escape or a character such as `\12` takes a number in typescript, python, go and java, although its path is `literal.string.escape` or `literal.character` and not a number's. It stays so until the user decides. *Proposed:* it takes text, as its path says.

**Which kind a bare number at a slot becomes:** of the slot's kinds that take a number, it is the first whose pattern accepts the number as JavaScript prints it, the grammar's default first. So `1` is the decimal integer, never a hex one, and c#'s `1.5f` stays a kind the caller names.

**Where it is stamped.** The generator reads the bindings before it writes the direct API, and puts on each kind of the model the path it claims, under the vocabulary's own name for it (`identifier.scoped` is stamped as `identifier.qualified`), with the slots that hold the path's members. The emitters of the direct API read the stamp. They never open the bindings and never compare a kind's name or its text.

- **A claim that holds for one text of a kind** is stamped with that text: rust's `boolean_literal` is `literal.boolean.true` where it reads `true`.
- **A kind that claims such a path but whose grammar doesn't say how to write the value** stops the generation and is named.
- **A grammar without bindings** has no such path, so its builders take text and nodes only.
- **Bindings that don't claim the grammar's root** only say what the kinds mean: their paths are stamped, and nothing is renamed and no portable API is made. Regex has one line, `(decimal_digits) @literal.number.integer`, and keeps the name `decimalDigits`.

  Only `bindings.scm`, the written source, decides; `grammar.bindings.ts` is generated from it (the user, 2026-12-31: "The grammar.bindings.ts is supposed to be generated").

  | `bindings.scm` | the grammar has | generation stops |
  | --- | --- | --- |
  | claims the root | a generated `grammar.bindings.ts` with the renames, and a portable API | where that file is missing or stale; it names the command that writes it |
  | doesn't claim the root | the stamped paths only | where a `grammar.bindings.ts` is left over |

  `bindings-inventory --write` writes no `grammar.bindings.ts` for bindings without the root.

#### A qualified name as one text

`t.qualifiedIdentifier('A.B.C')` builds what the nested config builds, `{ qualifier: { … }, name: 'C' }` with `A.B` on the left (the user, 2026-12-31: "the name's builder takes it").

| builder | mark | parts |
| --- | --- | --- |
| typescript `qualifiedIdentifier`, java `scopedIdentifier` and `scopedTypeIdentifier`, c# `qualifiedName` | `.` | two or more |
| typescript's qualified name after `typeof` | `.` | two or more |
| python `dottedName` | `.` | one or more |
| rust `qualifiedIdentifier` | `::` | two or more, or a mark in front |
| go `qualifiedType` | `.` | two |
| c# `aliasQualifiedName` | `::` | two |

- **The text is split at the builder's last mark.** What follows goes to the slot of `name`, what comes before to the slot of `qualifier`. There, a text without a mark goes in as it does today, and one with a mark goes to the kind of that slot that this section gives a text. So c#'s `global::B.C` is `global::B` with the name `C`.
- **Each part is what its slot makes of a text.** Rust's `crate`, `self` and `super` need no rule: the left slot already takes them as kinds, so `crate::a` and `super::super::a` hold what the parser reads.
- **A mark in front** means that nothing stands on the left, where the grammar allows that: rust's `::a::b` is `::a` with the name `b`, as parsed.
- **Every part is a plain name.** `A<B>.C`, a part with a space and an empty part are refused, and the error names the part. A part with type arguments is built from nodes.
- **A text without a mark** is refused where the grammar needs one. So rust's `qualifiedIdentifier` refuses `'a'` and takes `'::a'`: that `'a'` would write `::a` is nothing a reader sees in the call (the user, 2026-12-31: "Let's fix this as part of that larger design").
- **A third part where two fit** is refused at run time, and by the types in a text written at the call: go's `qualifiedType('a.b.C')`.
- **A kind that no such text can spell** gets nothing: python's `memberType`, whose left end has type arguments.
- **Default builders only.** The strict ones take nodes and the portable ones structures, as before.

**At a slot** nothing is chosen by a text's shape, as before:

| the slot | takes `'A.B'` |
| --- | --- |
| sends every text to that builder already: python's `import` | yes: `importStatement('os.path')` |
| holds a plain name as well: the name of typescript's generic type | no. The caller names the kind: `genericType({ type: t.qualifiedIdentifier('A.B'), … })` |
| holds many kinds: python's case pattern | no, and a plain `'a'` is refused there too, as today |

#### A name from its parts

*Direction by the user, 2026-12-31: "build.identifier (at the namespace level) would take one or more identifier.simple, and then route the output to identifier.simple or identifier.qualified as needed". Not built. That the direct API gets the call too and that `map(build.identifier)` is refused is the user's decision as well. The rest below is proposed.*

`build.identifier` stands for the family of names. One plain name gives `identifier.simple`, several give `identifier.qualified`:

| call | today | then |
| --- | --- | --- |
| `build.identifier('a')` | `a` | the same |
| `build.identifier('A', 'B', 'C')` | builds `A`; the others are lost without a word | `A.B.C`, in rust `A::B::C` |
| `build.identifier('crate', 'a')` in rust | `crate` | `crate::a` |
| `build.identifier('A.B')` | refused | refused: no mark is read from a text here |
| `build.identifier()` | refused | refused |
| `build.identifier.qualified({ qualifier: 'A', name: 'B' })` | c# and go only | all six languages |

Each name is a text or a node of `identifier.simple`. The language writes its own mark, so one call works in every language. What a plain name can't say is said by the kind's own builder: a leading `::`, type arguments, c#'s `A::B`.

**The number of names decides the type.** One name gives `Identifier.Simple`, as today, and still goes where only a plain name fits. Two or more give `Identifier.Qualified`. A spread `...parts` needs a type that has at least one name in it, and gives the union of the two; a `string[]` doesn't compile.

**A third name where two fit** is refused by the types and by the build: go's `build.identifier('a', 'b', 'c')`. C# isn't concerned, since its name of two parts, `A::B`, is a path of its own (`identifier.qualified.alias`), and this call never builds it.

**Which kind it becomes, the slot decides.** The four languages without the builder today have several kinds on the path, and nothing says which one a name built on its own is:

| language | the kinds, with the slots that hold each today |
| --- | --- |
| typescript | in a type: 147 slots; the name of a module or a decorator: 4; after `typeof`: 3; parts of an import type or an alias: 4 |
| java | a type: 123; the name of a package, a module or an annotation: 17 |
| rust | a path: 280; a type: 181; the type of a struct literal: 2 |
| python | a dotted name: 19 and 2 more, by the place; a type after type arguments: 26, which no plain names can build |

- **On its own** it is the kind whose binding says so, one for each language: typescript's `nested_identifier`, java's `scoped_identifier`, rust's `scoped_identifier`, python's `dotted_name`. The vocabulary marks the default form of a family with `DefaultForm`; this is the same mark for a path of several kinds, in the bindings.
- **At a slot that holds another kind of the same path,** it becomes that kind, with the same parts, on both surfaces that take a name this way. The slot's own code does it, by one more `case` for the kind id, so a slot that fits pays nothing. Only a name of plain parts changes its kind. One with type arguments that the slot's kind has no place for is refused, as now.
- *Today* the direct API lets such a node in, and the render throws: java's `fieldDeclaration({ type: scopedIdentifier(…) })` says `unknown kind id 265 (scoped_identifier) in UnannotatedTypeNode`.
- **In an expression** `a.b` is no qualified name in typescript, python, go, java and c#, but a member access, `build.expression.member`. There the slot refuses the name, as today: `expression.binary.arithmetic.add.left takes no identifier.qualified`. Rust's slots take it.

**`names.map(build.identifier)`** builds each name today, because the index is ignored. With several names allowed, the index would arrive as a second one. So it is refused (the user, 2026-12-31: "Yes"):

| | today | then |
| --- | --- | --- |
| `['a', 'b'].map(build.identifier)` | `a` and `b`; refused under `'runtime'` | refused by the types, and at the call in every mode |
| `['a', 'b'].map((name) => build.identifier(name))` | `a` and `b` | the same |

The signature for one name ends in `...none: never[]`. Tried on a small declaration: `map` is refused, and `identifier('a')`, `identifier('A', 'B', 'C')` and a spread are typed as above. At run time an argument that is neither a text nor a plain name is refused by its position; for one text that costs the check of the number of arguments.

**No array form.** A list's builder takes `args(a, b)` and `args([a, b])`, because its value is the array. A name isn't a list, and an array of names already means several names at a slot.

**The direct API** gets the same call, `t.identifier('A', 'B')`, in the default builders (the user, 2026-12-31: "Yes"). `t.identifier('a')` stays the grammar's plain name.

- *For it:* the number of arguments decides, so no text is read for its shape, and one spelling serves both surfaces.
- *Against it:* there `identifier` is one kind of the grammar, and this makes it build another one. In go the result is a `qualifiedType`, which the call doesn't say.

### Comments

*Not built ([plan](../plans/2026-12-31-comments-in-an-edit.md)). Decided by the user, 2026-12-31, on [issue 1926](https://github.com/refactory-lang/sittir/issues/1926).*

```ts
fn.$update((draft, build) => {
	draft.body.statements[0].$trivia.leading.push(build.comment('keep the order'));
	draft.body.statements[1].expression.$trivia.leading.push(build.comment('why'));
});
```

**The caller says where, `build.comment(text)` picks the form.** The sides `leading`, `trailing` and `inner` say where, as for any comment ("$leading/$trailing/$inner would still be used to determine where to place the block/doc/line comment"). The form follows from the place, which the edit knows ("the builder itself should have that path context \"ambiently\"").

| the side | the form | typescript | python |
| --- | --- | --- | --- |
| `leading` of a part that starts a line | a line comment above it, one for each line of text | `// why⏎return y;` | `# why⏎return y` |
| `trailing`, where the line ends behind the part | a line comment | `return y; // why` | `return y # why` |
| any other, so inside a line | a block comment | `return /* why */ y;`, `f(a /* why */, b)` | the next row |
| the same, but the language has no block comment, or it can't hold the text | the [lowering](2026-12-30-lowerings-design.md#7-the-lowerings-for-comments) for `block-comments`: line comments, at the [end of the line](2026-12-25-formatting-design.md#a-comment-that-ends-its-line) | `return y; // a⏎// b` for a text of two lines | `return y # why`, `while c: # why` |

- **Python has no block comment** (the user: "build.comment calls block.comment which for python lowers to the line comments.....", and for its place "End of the line"). So the same edit works in all six languages.
- **What a block comment can't hold** inside a line: a text with `*/`, and a text of several lines. JavaScript and go take a block comment over two lines for a line end: `return /* a⏎b */ y` returns `undefined`. Such a text becomes line comments. Where a line may end they stay, `f(a, // a⏎// b⏎b)`; elsewhere they go to the end of the line. *Until the writer can move them in typescript and go,* `build.comment` refuses such a text there and names the statement as the place for it.
- **Picked when it is put on the side.** Right after `push`, the side shows the comment in its form. A part that the edit moves later has its comment picked again when the edit ends. A comment kept in a variable has no form yet, and put on two sides it gets one for each.
- **A bare text is the same** (the user: "Yes, the same"): `leading.push('why')` means `leading.push(build.comment('why'))`. A text that brings its mark, `'// why'` or `'/* why */'`, states its form. (Today a bare text becomes `//why` in every place.)
- **One space** stands between the mark and the text, unless the text brings one. The builders of one form, such as `comment.line`, take the text as it is.
- **Outside an edit there is no place yet,** so `build.comment(text)` gives a line comment there, as today.

**A side takes only a comment that can stand there** (the user: "leading/trailing shouldn't accept that as a kind in the slot"). A line comment in front of the value of typescript's `return y;` would end the statement, so that side takes a block comment and no line comment. A draft refuses comments at some places already ("holds no comment of the kind … before it", where the text would not be read as a comment); this is the same refusal for one more reason. The error names the side and `build.comment(text)`.

| who can see it | typescript, go | python |
| --- | --- | --- |
| **the type of the side,** where the slot alone tells | before the value of `return`: no line comment | before and after what a statement holds outside of brackets, as the value of `return` or the condition of `while`: no comment by its form. In a call's arguments: any |
| **the edit,** where only the place tells, when the comment is put there, and again when the edit ends if its part was moved | before the `a` of `return a + b` | before the `a` of `x = a + b`, but not of `x = (a + b)` |
| **only the writer,** where the place isn't known | a node that stands alone | the same |

**What counts as put there:** what a caller puts on a side of a draft, by `push`, `splice` or an assignment, as a node or as a text that states its form (`leading.push('// c')`). A type can't look into a text, so for a text it is always the edit that refuses. A comment is not put there but came with its node in these cases, and none of them refuses it:

| | then |
| --- | --- |
| `node.$trivia.with({ leading: ['// c'] })`, or the root of a `$withEdits` | the result stands alone, so its place isn't known |
| a node with such a comment given to a builder's config, a setter, `$with.slot(…)` or a slot of a draft, or moved within a draft | the comment is carried |

The writer moves a carried comment to the [end of the line](2026-12-25-formatting-design.md#a-comment-that-ends-its-line) where it can't stay. *Until its part for a language is built, such a comment prints as it does today:* `return // c⏎y` in typescript and go. That is then the one way left to that output. Python's part comes first.

An accepted comment is written as the [formatting spec](2026-12-25-formatting-design.md#a-comment-that-ends-its-line) says, so a line comment still goes past a `;` or `,` right behind it.

**Each fact has one source:**

| fact | source |
| --- | --- |
| whether a line may end at a gap | derived once per gap ([formatting, section 7](2026-12-25-formatting-design.md#7-what-an-option-may-not-do)); in python, whether a bracket is open around the place |
| whether a part starts a line, and whether one ends behind it | the source around a part that was read; for a new one, what its list puts between two items |
| whether the language has the form | the claim of `comment.block` in its bindings |

A language's edits hold these as generated code, never as a table.

**The builders of the forms are named by their paths,** and the names come from `bindings.scm`, through the generated `grammar.bindings.ts` (the user: "those paths should be added to grammar.bindings.ts automatically from bindings.scm"). No name of a form is written by hand.

| path claimed in `bindings.scm` | builder | languages | today |
| --- | --- | --- | --- |
| `comment.line` | `comment.line(text)` | all six | `comment.line`; rust `comment.lineComment`, c# `comment.arm1`, java `lineComment`, python `comment` |
| `comment.block` | `comment.block(text)` | all but python | `comment.block`; rust `comment.blockComment`, c# `comment.arm2`, java `blockComment` |
| `comment.block.doc` | `comment.block.doc(text)` | typescript, java, rust, c# | by hand: `comment.block('* …')` |
| `comment.line.doc` | `comment.line.doc(text)` | rust, c# | rust: a builder for each mark; c#: by hand |

- **Java gets `comment`.** Today it has none, so its sides take no comment as text at all: "this grammar has no ir.comment".
- **A doc builder writes its marks:** `comment.block.doc('Adds two numbers.')` gives `/** Adds two numbers. */`, and over several lines the column of `*`. It stands on lines of its own above the part.

*Open: one name, `comment.doc`, for the form a language documents with. No bindings claim such a path.*

**Tried** on 1,846 nodes of real code, with a line comment above what starts a line and a block comment inside a line: typescript, go and python are the same code to their own parsers, and rustfmt reads rust's. Python's end of the line was tried on [issue 1835](https://github.com/refactory-lang/sittir/issues/1835#issuecomment-8237577367): right in 1,116 of 1,119 places, and in the other 3 the comment goes on to the next real line end. The [scripts](../probes/2026-12-31-comment-forms/README.md) of the first test.

**Prior art.** Babel's `addComment(node, side, text, line?)` writes a block comment unless the caller asks for a line; the caller picks the side. LibCST gives a comment to a statement or a bracket and to no expression, so python's rule is in its types. recast puts parentheses around a `return` value with a comment, which would add a node. ts-morph has `addJsDoc(text)` for a declaration. None of them picks the form by the place.

### Which kind a node goes into

The first of these that applies decides, in the types and at run time alike:

1. **Its own kind.** The slot holds it: the node goes in as it is.
2. **The one kind that can hold it,** if it takes a bare node by [what it writes around it](#what-a-kind-may-write-around-it); if not, the node is refused. The arm of a java `switch` that runs statements takes a call, as an expression statement, and refuses `x + 1`, which only a `throw` could hold. A node that several kinds can hold isn't given to one of them because the others are refused: C#'s `a?…` given `b` is neither `a?.b` nor `a?[b]`.
3. **The one that writes nothing of its own,** all the way down, where several can hold it. What prints is then the node's own text. A comment before the node ends its line. So where that kind stays on the line it opens on, and the slot also holds a list that starts on a new one, the node goes into the list: python's `whileStatement({ condition, body: foo })` is `while a: foo`, and with `# note` before `foo` it is a block that holds both.
4. **The slot's declared default,** where it is no list and can hold the node. In java, C# and typescript an expression given where a statement goes becomes an expression statement this way (the user, 2026-12-23): typescript's `ifStatement({ condition, consequence: call })` is `if (c) f();`.
5. **The only item of the list** that an array at the slot builds: `node` means `[node]` (the user, 2026-12-24). Python's `whileStatement({ condition, body: ifStatement })` is a loop with that one statement in it, and go's `returnType: (Map)` is `((Map))`. A slot takes what the list's own builder takes. A kind of the slot that takes one item of its list this way takes every item that no other kind of the slot can hold: go's `ifStatement({ …, alternative: call })` is `else { a() }`, as it is for a name.

Otherwise the types refuse the node, and so does `'runtime'`. By default nothing is checked: the slot keeps the value as it was given and writes its text.

**What "can hold it" means.** The kind's sole required slot takes the node, itself or in a kind of its own.

- Where the slot holds a kind only in a narrower form, what that form's slot takes decides: an embedded go field is `*T` for a type's name, and never `*interface{}`.
- Optional slots may stand beside the required one if the kind then writes nothing of its own: go's `block(identifier)` is `{ a }`, an expression statement in a statement list, and never the label `a:`, whose kind can hold an identifier too but adds the colon.
- The members of an enum that the slot reaches count too, so `returnType: TSKindId.StringKeyword` builds the type annotation.

### What a kind may write around it

A kind takes a bare node only in one of these cases (the user, 2026-12-26):

- **Its marks enclose the node, and hold no word:** `( … )`, `{ … }`, `"…"`, `${ … }`.
- **Everything the slot can hold gets the same text.** A slot of one kind is always such a slot: java's superclass `A` is written `extends A`, and a decorator gets its `@`. A typescript return type gets its `:`.
- **The grammar declares the kind the slot's default.** An expression becomes C#'s method body `=> x` or the end of a query `select x`, python's `print x`, and rust's statement `x;`. A statement given as the alternative of python's `if` becomes its `else`.

Otherwise the types refuse the node, and the caller names the kind. So rust's `{ ..g() }`, python's `{**x}` and go's `default: a()` are never written for a bare `g()`, `x` or `a()`. A line break or an indent that a kind brings with it is layout, not text.

The generator reads all of this from the grammar; no slot or kind is listed by name. A word that a kind folds into itself is never written for a bare node, not even at a slot of one kind: rust's `lineComment` takes no bare doc comment, `visibilityModifier` no bare path, and java's `parenthesizedExpression` no `a.b` for `(a.b.this)` (the user, 2026-11-08: "Approve both", then "Keep it general (Recommended)").

### Texts, numbers and booleans

A text goes into the one kind of the slot that writes nothing (C#'s `collectionExpression('a', 'b')` is `[a, b]`), else into the default (typescript's `statementBlock('x')` is `{ x; }`). Rule 6 comes first. Beyond that, a name goes where its node would go: java's `attributes: ['Override']` is `@Override`, go's `alternative: 'a'` is `else { a }`, and rust's `body: 'T'` on an enum variant is `(T)`. Any other text is refused there, also where its node would be taken (the user, 2026-12-28: only "Names in Go else, Rust variants"): rust's `block({ statements: ['1'] })`, python's `decorators: ['None']`, and the regex text `'alpha'` for `[:alpha:]`. A constant that could pass as a name, such as rust's `self`, is refused with them. A number or a boolean goes where the literal it builds would go: typescript's `statementBlock(1)` is `{ 1; }`. At a slot that holds a name of its own, a text is one of the slot's own leaves or refused (typescript's `typeAnnotation('1')`), so what a built node reads there stays a name.

The types take any text at a slot only where a kind that the slot holds or takes bare is read from a text of its own choosing, such as a name or a number. So python's `dictionary('a')` doesn't compile.

### Arrays

- **Where one is taken:** the slot's only kind is a list, or the only one beside plain text (a name, a keyword, a `;`), or `arm.default` names a list. At any other slot the types refuse an array and the build throws. A kind of one child takes the arrays its child's slot takes. A `repeat` slot takes its items one by one.
- **One value alone** is a list of it where the list is the slot's only kind, or where step 5 above says so.
- **An empty array** at an optional slot builds the kind's empty form where it has one: a place inside it even with nothing there, as between brackets (java's `body: []` is `{ }`), or one where each of its required parts has such a form (typescript's `finalizer: []` is `finally { }`). Anywhere else it is the slot left out: python's `typeParameters: []`, rust's `whereClause: []`, and `ir.arguments([])`, which prints `()`. At a required slot of a list that can't be empty the builder throws and names the slot.
- **An array whose only item is the list it would build** is that list. Where such a list can hold one of its own kind, itself or in a kind that adds no text, it is an item: java's `body: [block]` is a block in the body, and go's `value: [{3}]` is `{{3}}`.
- **What a slot's own list gave stays its item.** A filter that leaves one block of java's `void f() { { a(); } }` keeps both pairs of braces. An array set where the slot already holds that list keeps the list's own settings, its trailing comma among them.

### Options

A kind's options sit flat in its own config, beside its slots, at every depth, and each is optional (`ConfigOf<K> & OptionsOf<K>`; the user, 2026-12-01): `{ $type: 'expression_statement', expression: e, terminator: ';' }`. An item of a list carries its own options, and on a slot of several kinds each kind's config takes that kind's. The strict builder keeps its options as the last parameter, `expressionStatement(e, { terminator: ';' })`. An option given in the config and in that parameter is refused as given twice. A list's spread form takes them as a leading object, `args({ delimiter: Delimiter.Trailing }, a, b)`. The node stores each choice, and the writer reads it there.

### What the loose surface never does

- **Guess a kind from an object's keys.** A config names its kind unless the slot has only one, and rule 6 never applies to it.
- **Choose a form.** The caller names it (`ir.callExpression.call`), on both surfaces alike. A bare call builds the default form the grammar declares.

### It is code

The generated coercers hold all of this as code, never as tables read at run time (the user, 2026-12-23: "I don't like using generated tables at run time", then "Close it, generate code"). Each distinct slot has one function: a `switch` on the kind id, the slot's own texts and patterns, and direct calls to the builders. No kind name is looked up or compared, no option is looked up, and no builder is found by name. Slots with the same answer share a function. The portable builders follow the same rule.

## 3. Groups sit on their parent

A group is a hidden sequence that binds slots to each other: the `(e: T)` of a catch clause, an operator with its operand in a comparison, one of the headers of a `for`. The parser needs it as a rule. Who builds doesn't need to know it: a group's slots belong to the parent, and the types say which of them come together.

**Which rules are groups is stamped, not guessed.** Each step that makes a group stamps `annotations.hoisted` on the rule it makes: a variant lift in `edits`, a `groups:` entry, enrich's clause hoist, and link's group lift. The stamp is the only form of the fact, and every reader takes it from the rule it holds. A hidden rule that no step of sittir made has no stamp and is an ordinary hidden rule. An author who wants it on the parent declares `group()` in `edits` (`'.'` is the rule itself). `flatten()` does the same for a visible wrapper at one reference.

A group keeps its class, its shape and its builder, but has no name on the flat `ir`. The name of a group that enrich made (`_<parent>_group<n>`) shows up only in diagnostics.

**Its place on the parent** is one of five, decided once in the model and written into `node-model.json5`, where the tools read it:

| place | which group | how it is given |
| --- | --- | --- |
| arm | one arm of a choice in a single-valued slot | under the arm's name: `ir.exceptClause.exception.list({ exception: [a, b], body })` |
| flatten | a group that stands at most once and is the slot's only kind | its keys are the parent's keys: `ir.catchClause({ parameter, type, body })` |
| elements | a group in a list | an array of its configs: `ir.comparisonOperator({ left, comparators: [{ operators, primaryExpression }] })` |
| tuple | a group whose own builder takes items | those items as one array: `ir.structPattern({ type, fields: [a, b] })` |
| forwarded | a group that is all its parent holds | the parent takes the group's config |

- **An arm's name** is its variant's name, or its kind without the parent's prefix. It mounts whatever else the parent chooses, so arms of two slots chain. An arm's builder takes the parent's config with the arm's keys in place of the slot. Where they can't stand there, because both have a key of that name or the arm stands inside another arm, the arm's config is given whole under the slot.
- **A group whole, or its keys** (the user, 2026-11-21). A config gives a flattened group as a node under its slot, or gives its keys, or neither, on the strict and the loose surface alike. `catchClause({ body, catchClauseGroup: g, parameter })` is a type error.
- **A flattened key that meets another key** of the parent takes the slot's name in front: the group's `left` in slot `binaryIn` is `binaryInLeft`.
- **A list that enrich lifted** (`_arguments_elements`) is no group here. Its parent takes the items, or options and items, or the list node ([section 7](#7-reading-through-a-wrapper)).

`sittir tool` counts the groups that no place reaches; the count is zero in every grammar.

## 4. Optional branches and arms

### An optional branch

Slots that come together are typed together, with a group or without one (the user, 2026-11-21). A typescript float spells its exponent in one optional branch inside a token, where no group can stand. The builder's arguments are a union of tuples:

```ts
type Present = Base & { exponent: E; exponentSign?: S };
type Absent = Base & { exponent?: never; exponentSign?: never };
type BuildArgs =
	| [config: Present, options?: { marker?: 'e' | 'E' }]
	| [config: Present | Absent, options?: { marker?: never }];
```

`{ integer: 1, exponentSign: '+' }` and `{ integer: 1 }, { marker: 'E' }` are type errors. It is a union of tuples because `ArgsOf` and `Parameters` read only the last signature of an overload. The second tuple takes both shapes, so a config held in a variable still builds. A flag is not a slot and is outside this rule.

The option that spells the branch belongs to the branch (the user, 2026-12-28: "the marker should be co-optional with the exponent.... part of the exponent's 'template'"). A `marker` where there is no exponent is refused under `'runtime'` whatever the input is: `numberFloatPoint(1.5, { marker: 'E' })` and `numberFloatPoint('1.5', { marker: 'E' })` as much as the config above, and `n.$with.marker('E')` on a float without one. With an exponent it spells it: `numberFloatPoint('1.5e3', { marker: 'E' })` writes `1.5E3`. A node without the branch keeps no marker, clearing the branch clears it, and a setter that adds the exponent writes the grammar's default: `n.$with.exponent('3')` gives `1.5e3` (the user, 2026-12-28: "Default `e` is enough"). A caller who wants `E` builds the float with both.

### One config per arm

A kind whose choice holds arms with different slots takes one config per arm (the user, 2026-11-22). Java's cast holds `types` and `value`, or its other arm:

```ts
type BuildArgs =
	| [config: { types: Type[]; value: V; castExpressionArm?: never }]
	| [config: { castExpressionArm: Arm; types?: never; value?: never }];
```

Mixing the arms is a type error, and so is an empty config, unless the choice has an empty arm. A slot every arm holds stands in each tuple. Arms that differ only in flags take one config.

### `$has` tells the shapes apart

`n.$has('exponent')` narrows a node to the shape with the branch, and its false side to the shape without (the user, 2026-11-22). It is one read of the node's own getter, the same in both storages. It narrows only for a name whose presence decides the shape: a slot the branch requires and has no default for, or a flattened group's slot or its one required key. For any other slot it answers a boolean.

A node of such a kind is typed with the branch or without it (the user, 2026-11-21). Without it, its setters take only a slot the branch requires: `n.$with.exponent(2)` gives the node a branch, and `n.$with.exponentSign('+')` is a type error. With it, clearing a required slot clears the whole branch.

### A setter crosses arms

Setting a slot that only another arm holds gives that arm and clears the slots only the old arm held (the user, 2026-11-23): on the `= 1` of rust's `#[a = 1]`, `$with.arguments(x)` gives `(x)`. A slot every arm holds keeps its value. Clearing a slot its arm requires is a type error, unless the choice has an empty arm. By default a setter checks nothing beyond the types. An edit that gets past them and leaves the node in no arm is written as it is, and `'runtime'` throws (the user, 2026-12-26, on the check that every setter of such a choice ran: "That simply shouldn't be there").

This is not an [exclusion](#9-what-one-node-may-hold-exclusions). An arm says which slots a node has. An exclusion forbids two facts that the arm has room for, and there a setter clears nothing.

### A node's type knows its arm

*Not built.* A kind whose arms hold different slots types its node per arm, and `$has` narrows it to an arm (the user, 2026-12-02). A setter that would leave a slot the new arm needs unset, or keep a value the new arm doesn't admit, is missing from the type of the arm it would cross from. Moving a node to such an arm is a build. So go's `n.$with.names(['f'])` on the embedded field `*T` is a type error, and on a node that `n.$has('names')` narrows to the named arm it is offered.

- **What `$has` narrows.** The arms that hold a slot, when each of them requires it. Its false side gives the other arms. An arm that no single slot tells apart is reached by several guards.
- **What counts as set.** A slot the old arm requires. A slot it holds optionally may be unset, so the types can't show that the crossing is complete: go's `$with.capacity(k)` is missing on `a[i:j]`, and `a[i:j:k]` is a build.
- **What the new arm admits.** A kept value is judged by its kind, as the new arm's own content of the slot names it. Spellings inside one kind are outside this rule.
- **One source.** The builder's arguments, the node's shapes and the setters read one fact per arm that the compiler writes for the kind.

## 5. A parent that is only a choice

A kind whose rule is nothing but a choice of its variants is a supertype, and its variants are its subtypes. It has no node of its own, no `content` slot and no builder: the variant stands directly in the slot. `ir.<parent>` remains as the place of its variants' builders, `ir.withClause.bare(…)`, and its type is the union of them.

- **Which parents.** Every arm is a `variant()` or an enrich lift that carries one, and is a kind of its own; the parent is no extra; and no rule uses its name as an alias's value. Any other parent keeps its node.
- **Every variant is a kind,** in the parser and in sittir, also one over a single symbol or a single token. A variant the parser would never show (a hidden rule with no token of its own and at most one named child) is no variant, and its parent isn't only a choice.
- **A copy of a variant under a name of its own** stands beside the variants: typescript's `constructor_declaration` is a subtype of the class body's methods. It has no variant name, and claims on the variant it copies don't reach it.
- **Edits reach through it.** At such a parent, a choice position followed by `/k` is variant `k`, and any other position is that position in every variant. A position that a variant lacks is an error that names the variant.
- **Guards.** Each route `ir.<kind>.<form>` has a guard `is.<kind>.<form>` beside it, made from the same fact. It is true for what the route builds and for a parsed node in that form, and false for a sibling. An arm that stores a token is no form but an enum value, and has no guard.

**Arms told apart by kind** (the user, 2026-11-23). One `variant()` can take several arms: `'*'` names every arm that no other key names. A blank name with `default: true` is the variant `<parent>_default`, which `build.<parent>(…)` builds:

```ts
binary_expression: { 24: variant('in'), '*': variant('', { default: true }) },
```

`a + b` reads as `binary_expression_default` and `#x in y` as `binary_expression_in`. `is.binaryExpression` holds for both. A `conflicts` entry that names the parent means the default kind. Arms that take the same variant name are one kind, at the first arm's place: java's `x++` and `x--` are `postfix`, `++x` and `--x` are `prefix`. A variant name is refused on keys that aren't arms of one choice, and on `'*'` with another key. A blank name needs `default: true`, and is never taken by two keys.

## 6. Forms

A form is a builder of a kind with some of its token choices fixed. The grammar declares it with `refine()`; the parser and the tree don't change.

```ts
edits: {
	member_expression: {
		1: field('operator'),
		'.': refine({ dot: { 'operator:': '.' }, optional: { 'operator:': '?.' } }, { default: 'dot' })
	}
}
```

| call | gives |
| --- | --- |
| `ir.memberExpression.optional({ object, property })` | `a?.b` |
| `ir.memberExpression({ object, property })` | `a.b`: the default form |
| `ir.memberExpression({ object, operator: '?.', property })` | `a?.b` |
| `ir.memberExpression.optional({ object, operator: '.', property })` | a type error: the form fixes `operator` |

- **What a form selects.** An arm by its text, or by its index: a string, or a kind whose text is always the same (`optional_chain`). An arm with content of its own can't be selected; that is `refine-config-invalid`.
- **What a form fixes has no setter:** "the form 'defines'" (the user, 2026-11-15). The form records what was set for placement. The node’s getters follow the kind and any restriction imposed by its position.
- **The default form.** `{ default: 'dot' }` names it. The bare builder then takes the config with the fixed slots or without them, all together; a loose call that gives only some of them is refused. A kind without a declared default needs them all. `T.X.Config` is the bare builder's config.
- **A form is added beside the kind's other routes,** never instead of them. A form with the name of a route or of a place on the kind fails generation.
- **A form that leaves one slot takes that slot's value,** as a kind with one slot does ([a direct value](#a-direct-value)): csharp's `prefixUnaryExpression.bang(x)`, typescript's `objectType.curly(a, b)`. The loose surface takes the config too, and a bare builder whose default leaves one slot takes the value, or the config with the fixed slot. This also holds for the forms named after a token.
- **One name per form.** A token that a declared form fixes gets no second form named after the token (the user, 2026-12-22).
- **An edited kind keeps its place in the rule order.** Naming a kind that a step made in `edits` moves no kind id.

**Rust's ranges** (the user, 2026-12-22). Expressions and patterns are built the same way, and neither needs the operator. The names are the vocabulary's:

| Rust | call, on `ir.rangeExpression` and on `ir.rangePattern` |
| --- | --- |
| `a..b` | `bounded({ start: a, end: b })`, the default, also `bounded.exclusive` |
| `a..=b` | `bounded.inclusive({ start: a, end: b })` |
| `a...b` | `bounded.legacy({ start: a, end: b })` |
| `..b` | `upperBounded(b)`, the default, also `upperBounded.exclusive` |
| `..=b` | `upperBounded.inclusive(b)` |
| `a..` | `lowerBounded(a)` |
| `..`, expressions only | `unbounded()` |

`..=b` isn't in the expression grammar yet. The change that adds it also refines `range_expression_upper_bounded`, and binds `..=` to `expression.range.inclusive`.

## 7. Reading through a wrapper

Some kinds only hold another one between fixed tokens: `type_parameters` is `<`, a list, `>`. A slot that can hold only such a wrapper gives what is inside it: `fn.typeParameters()` is `[T, U]`, and `$with.typeParameters(T, U)` sets it.

### The rule

It holds wherever its three conditions do (the user, 2026-11-15: "The rule wherever it holds", "Hoist all that meet the rule"):

1. the wrapper has one slot, and that slot holds nodes;
2. every other child of the wrapper is a token it always spells, so it has no fact that the holder couldn't rebuild;
3. the holder's slot admits only that wrapper.

- **Tokens that count as always spelled:** a separator between the items; a zero-width token of the parser, such as python's indent; and an optional trailing separator. The last one is a fact, but it stays on the wrapper (the user, 2026-11-16: "Hoist; separator via the tree"), so `c[1,]` and `c[1]` both read `[1]`, and a set through the wrapper keeps the comma.
- **Not when the wrapper's presence says something:** its slot may be empty and the holder's slot is optional, as in `new Foo` and `new Foo()`.
- **Never a leaf.** Rust's `'a` would read as an identifier.
- **It composes.** When the wrapper's slot admits only another wrapper, the read goes through both. It stops at a slot that admits more than one kind, and where a list of wrappers meets a wrapper that holds a list: regex's `a|b` and `ab` would read the same (the user, 2026-11-17: "The chain stops there").

`sittir tool hoist-census` prints every slot the rule holds at, with its chain, and a test pins the counts: rust 107, typescript 113, python 66, regex 8, scm 3. The user approved the change to the surface in 2026-11 from that list.

### One stamp

The model decides the rule once per holder slot and stamps the slot with its chain, the wrapper kinds from the outside in. Getters, setters, builders, guards and the portable reader read the stamp. It is a view of the JavaScript side only (the user, 2026-11-15: "Here this has to be client side only"): the grammar, the tree, the kind ids and the crates don't change, and cursors and queries still meet the wrapper as a node.

- **Get.** The slot's name stays. The read goes through each wrapper and returns the last one's content: a list when any step holds a list. A list without items reads as `[]`. An optional wrapper around a list that is never empty means zero or more items, as `OPTIONAL(REPEAT1(…))` does within one rule, so the slot reads `[]` without the wrapper too: python's `[]` has `elements()` = `[]`, and java's `class A {}` has `implements()` = `[]` (the user, 2026-12-26: "optional over repeat is flattened to repeat", "Multiplicity = zero or more"). Where the wrapper may itself be empty its presence says something, as in `new Foo` and `new Foo()`, and the slot is `undefined` without it. A list that always has an item reads as a non-empty array.
- **Set.** The setter takes what is inside, `$with.parameters(a, b)` or `$with.parameters([a, b])` (the user, 2026-12-17: "Both: items or one array"). One array is the list of items, never one item. When the wrapper is there, the setter replaces what it holds and leaves the wrapper with its own facts: `$with.parameters(a, b, c)` on `def f(a, b,):` gives `def f(a, b, c,):` (the user, 2026-11-15: "Set through the existing wrapper"). When it isn't, the setter builds it with its own builder.
- **[Issue #1876](https://github.com/refactory-lang/sittir/issues/1876) removes both `items()` and `$with` from lists after #1869.** Read a list by index, iteration or `length`. Replace it on its parent with `fn.$with.parameters(a, b)`. Edit a list directly with `$withEdits` or `$update`. For example, `xs.$withEdits((draft) => { draft.push(c); })` appends an item to a copy. Set an option on the draft with `draft.delimiter = Delimiter.Trailing`. The [measurements and slot inventory](https://github.com/refactory-lang/sittir/pull/1869) cover both storages and all eight grammars.
- **The wrapper itself is input too** (the user, 2026-11-18: "Input also admits the wrapper"). A builder and a setter take a wrapper of the chain whole, with what it holds.
- **Build.** A builder takes what is inside, on both surfaces.
- **To reach the wrapper,** go through the tree. No second getter returns it (the user, 2026-11-15).
- **Two lists in one slot.** A slot that holds either of two lists that both build from items takes a node: regex's `pattern` can't know whether `(a, b)` is `a|b` or `ab`.
- **What a form fixes** is never on a chain, since a chain runs only through node slots.
- **The portable reader** stops at a wrapper that is a path of its own or that a binding matches inside: python's `else_clause` reads as `clause.else` (the user, 2026-11-18: "Portable reads the path").

### What a builder result guarantees

The kind of a node is stable. A caller can retain a second handle and change a slot with `$update`. After a strict or loose build, a forwarding call or a `$with` replacement, a getter therefore has the kind’s ordinary return type. This applies to the first read too. A supplied optional slot may later be absent, a literal or keyword may change, a choice may have another form and a list may have a different length. A setter that clears a slot also leaves its getter at the ordinary type. Unchanged slots keep restrictions the grammar gives them.

For example, with Rust builders and a parameter `p`, `const ps = loose.parameters(strict.parametersElements(p, p))` records two inputs for placement. Read `ps.elements()?.length` because another handle can clear the elements. The same rule applies to the result of `$with.items`. A TypeScript pair built with `value: true` can later hold another expression. Its `value()` has the same type as on any pair.

The exact inputs remain available to check a new placement. A Go pointer built from a type name fits an embedded field. One built from a slice is refused. A Rust path ending in `super` is refused in a type position. Once read in a position that requires a type path, the path keeps the grammar’s narrower reads. Enforcing the position when a later edit would violate it is tracked separately in #1870.

The types distinguish the two sources of information. `FoldNode` and setter results use `BuiltWith` to retain the input on the type-only `NarrowingMember`. Forwarding follows the stored input when present. The portable emitter uses `BuiltSurface` for results of restricted forms. A read restricted by the grammar still goes through `Resolve` and `Narrowed`. Neither a runtime marker nor a branch on the slot spelling is required for placement.

### Reading and editing a list

Use `xs.length`, `xs[i]` and iteration on the list itself, for built and parsed nodes alike. Where an item sits in a group, the list shows the content of a bare group and keeps a group that carries extra syntax. For example, a Rust parameter with an attribute keeps its wrapper.

Use `xs.$update` to edit in place or `xs.$withEdits` to make a copy. Index or iterate the draft itself. For a group that can carry extra syntax, a draft always exposes the stored group, even when the corresponding read shows just the content. This lets an edit add the first decoration without changing which object it edits. For a nonempty Rust parameter list, `draft[0]!.attributes.push(attribute)` adds an attribute. Operations such as `draft.reverse()` move whole groups. Transparent wrappers with no decoration keep their ordinary projection.

Group fields take precedence. Reads, writes and `in` checks forward other draft fields one level to the current content. A Rust parameter group with a name supports `if ('name' in group) group.name = build.identifier('renamed')`. Replacing the content changes which fields are available. The group always owns `$type`. For example, a bare parameter reads as `Parameter` at `xs[0]` and edits as `AttributedParameter` at `draft[0]`. Its `$trivia` follows the visible item at the time of access. When indexing the list exposes bare content, its draft routes comments to that content. Once decorated, the group receives them. A plain array slot that exposes groups on ordinary reads also keeps comments on those groups. For example, a Rust call’s `arguments()[0]` reads the argument group, while a standalone `ArgumentsElements` list exposes a bare expression. Use `group.content.$trivia` to address the parameter in either case. A comment added to a bare parameter must be visible through `xs[0].$trivia.leading()` both immediately and after rendering and reparsing.

The eight grammars have 156 list views. Of those, 27 reach the following 14 groups directly or through an outer list. The collision column gives the path to the shadowed field on the content when present.

| Grammar | Group | Content slot | Shadowed field |
| --- | --- | --- | --- |
| Go | `ImportSpec` | `module` | — |
| Java | `EnumConstant` | `name` | — |
| TypeScript | `ImportSpecifier`, `ExportSpecifier`, `ReexportSpecifier`, `TypeParameter` | `name` | — |
| Rust | `AttributedEnumVariant` | `enumVariant` | — |
| Rust | `AttributedFieldDeclaration` | `fieldDeclaration` | — |
| Rust | `AttributedParameter`, `AttributedTypeParameter` | `content` | — |
| Rust | `AttributedOrderedField` | `type` | `type.type` |
| Rust | `TypeArgument` | `content` | `content.content` |
| Rust | `Argument` | `expression` | `expression.expression` |
| C# | `Subpattern` | `pattern` | `pattern.pattern` |

Python, regex and SCM have no such groups.

A builder can use the exact tuple of arguments to check where a list fits. A live list can change through another handle, so its length and the length of its stored items read as `number`. The same rule applies after forwarding the list or editing it through `$withEdits`.

In #1869, the structural list accessor `xs.items()` is deprecated and list setters still work. A list draft has no separate `items` property. Use `draft[i]` to reach the stored group, including a bare one. The follow-up #1876 removes both `xs.items()` and `xs.$with` on lists. Named grammar accessors and ordinary non-list slots named `items` keep their existing reads. Non-list setters are unaffected.

### Slots that read something else

| slot | source | read | a setter |
| --- | --- | --- | --- |
| typescript's `parameters`, at functions and methods | `f()` | `undefined` | fills the parentheses; `undefined` empties them |
| | `f(a, b)` | a list node that iterates over `a` and `b` | replaces what is in the parentheses |
| | `f(this: T, a)` | the form with a receiver: `receiver()`, and the group with the rest | the same |
| typescript's setter `set x(v) {}` | `(v)` or `(v,)` | `parameter()` is `v` | replaces `v` and keeps the comma (the user, 2026-12-08) |
| rust's `parameters` | `f()`, `f(a: u8)`, `f(&self, a: u8)` | as typescript's | the same |
| rust's `externModifier` at an extern block | `extern "C" {}` | the text `"C"` | replaces the ABI |
| | `extern {}` | `undefined` | `undefined` removes the ABI and keeps `extern` |
| typescript's `arguments` at a tagged call | `` tag`a${b}` `` | the parts of the template | replaces them inside the backticks |
| typescript's `elements` at an import's attributes | `with { type: "json" }` | the properties | replaces them inside the braces |

A receiver's group isn't read through: `(this: T,)` is a group with no items, so its presence is a fact. A template, an object or an `extern` at a slot that also admits other kinds stays a node.

## 8. Where a node may stand: contexts

*Not built.* `break` belongs in a loop, `return` in a function, `self` in an associated function. The parser accepts them anywhere, and the language's compiler refuses them. These are the early errors that the [census of what the parsers accept too much](../probes/2026-10-15-grammar-over-acceptance/README.md) left outside the grammars.

A grammar declares its contexts as data for the builders: which kinds need a context, which slots provide it, and which slots nothing passes that still needs it. The compiler resolves the block once, after link, and stamps each kind and slot with what concerns it. The emitters read only the stamps. A name that doesn't resolve stops the generation, never a build.

### The terms

The contexts are names of the vocabulary, declared once in `packages/types/src/vocabulary/builder-contexts.ts` as an ordered tuple. `BuilderContext` is its element type. A grammar's block uses only these names, and one that needs a new name adds it to the vocabulary first.

| term | needed by | provided by |
| --- | --- | --- |
| `Break` | `break` | a loop or a `switch` |
| `Continue` | `continue` | a loop |
| `Return` | `return` | a function body |
| `Await` | `await`, and loops that await | an async function, or a file whose top level may await |
| `Yield` | `yield` | a generator |
| `NewTarget` | `new.target` | a function that is no arrow, or a class body |
| `Abstract` | an abstract member | an abstract class's body |
| `Visibility` | a visibility or accessibility modifier | the places where the language permits one |
| `Receiver` | a receiver (`self`) | an impl or trait body |
| `Variadic` | a C-variadic parameter (`...`) | an extern block, or a function pointer type |
| `Nonlocal` | `nonlocal` | a function body |

### The block

`contexts` is a key of `wire()`'s config, a function of `$` with one entry per term. `wire()` checks its names and hands it to the compiler; the grammar that tree-sitter sees doesn't have it. Five of TypeScript's:

```ts
contexts: ($) => {
	const loops = [$.for_statement, $.for_in_statement, $.while_statement, $.do_statement].map((kind) => slot(kind, 'body'));
	const functions = [$.function_declaration, $.function_expression, $.generator_function_declaration, $.generator_function, $.method_definition_plain];
	const bodies = functions.map((kind) => slot(kind, 'body'));
	const arrow = slot($.arrow_function, 'body');
	const classBodies = [slot($.class_body, 'members'), slot($.class_static_block, 'body')];
	return {
		Break: {
			requiredBy: [$.break_statement],
			providedAt: [...loops, slot($.switch_statement, 'body'), slot($.labeled_statement, 'body')],
			boundedAt: [...bodies, arrow, ...classBodies]
		},
		Return: { requiredBy: [$.return_statement], providedAt: [...bodies, arrow], boundedAt: classBodies },
		Await: {
			requiredBy: [$.await_expression, when($.for_in_statement, 'async')],
			providedAt: [...[...functions, $.arrow_function].map((kind) => slot(when(kind, 'async'), 'body')), slot($.program, 'statements')],
			boundedAt: [...bodies, arrow, ...classBodies]
		},
		Yield: {
			requiredBy: [$.yield_expression, $.yield_expression_delegate],
			providedAt: [slot($.generator_function_declaration, 'body'), slot($.generator_function, 'body'), slot(when($.method_definition_plain, 'generator'), 'body')],
			boundedAt: [...bodies, arrow, ...classBodies]
		},
		NewTarget: { requiredBy: [$.meta_property_new_target], providedAt: [...bodies, ...classBodies], boundedAt: [] }
	};
}
```

- **`requiredBy`** lists kinds. A node of the kind needs the term.
- **`providedAt`** lists slots, `slot(kind, name)`. What stands there no longer needs the term.
- **`boundedAt`** lists slots. A child that stands there and still needs the term is refused. A slot that provides a term provides it first, and the bound sees what is left. So an async function's body, in both lists for `Await`, lets `await` through, and a plain function's refuses it.
- **A slot in no list** passes the need on. `new.target` passes through an arrow function, `yield` doesn't; that is why the lists are kept per term.
- **The root bounds every term it doesn't provide,** without being listed.
- **A fact of the node can decide.** `when(kind, ...atoms)` is the kind when all atoms hold on the node, with the atoms of [section 9](#atoms): `when($.function_declaration, 'async')`. No atom reads another node.

A modifier is a flag of the node it modifies, never a kind of its own (the user, 2026-12-25: "The flag"). So nothing is split for the sake of a context: what was missing a kind reads a flag or an empty slot instead.

| what decides | grammar | written as |
| --- | --- | --- |
| an async function, method or arrow | typescript, python, rust | `when(kind, 'async')` |
| a generator method | typescript | `when($.method_definition_plain, 'generator')` |
| `for await`; python's `async for` and `async with` | typescript, python | `when(kind, 'async')` |
| an abstract field | typescript | `when(kind, 'abstract')` |
| a `break` without a label | rust | `when($.break_expression, absent('label'))` |
| the impl of a trait | rust | `slot(when($.impl_item, present('trait')), 'body')` |
| the constructor, whose parameters may have an accessibility modifier | typescript | its kind, `constructor_declaration` |

Each of these stops the generation:

| code | when |
| --- | --- |
| `context-unknown-term` | a term the vocabulary doesn't declare |
| `context-unknown-kind` | a kind the parser never gives |
| `context-unknown-slot` | a slot the kind doesn't have |
| `context-provided-and-bounded` | one slot provides and bounds one term, both without an atom |
| `context-unrequired` | a term that no kind needs |

An atom has the diagnostics of section 9.

### When a rule can't be stated

Where the grammar lacks the fact that would decide a rule, the block says less: a slot provides the term although it shouldn't always, or isn't listed as a bound. Then some wrong code goes through, but nothing valid is refused. Such a place is listed with its reason in the grammar's block. None is known today.

Outside this rule by its nature: labels in scope (they depend on names), strict mode, duplicate names, and rules on a node's own combination ([section 9](#9-what-one-node-may-hold-exclusions)). TypeScript is always strict.

**The gate.** The validators build every corpus tree again under `'runtime'`. A context refusal there is either an entry the language's compiler rejects for the same reason, or a mistake in the block. The [probe](../probes/2026-10-15-builder-contexts/README.md) ran the tables without atoms: 379 entries of three grammars, 16 refused, each rejected by its compiler for the context the table names.

### In the types

A builder that a needing kind can stand below is generic over its children. Its result says what it still needs, at any depth:

```ts
declare const ContextSet: unique symbol;
export type Needs<N extends BuilderContext> = { readonly [ContextSet]?: N };
export type NeedsOf<X> = X extends { readonly [ContextSet]?: infer N } ? Extract<N, BuilderContext> : never;
type Bounded<B, Provided extends BuilderContext> =
	[Exclude<NeedsOf<B>, Provided>] extends [never] ? unknown : Needs<Provided>;

type When<C, Flag extends PropertyKey, Term> =
	C extends { readonly [F in Flag]: false } ? never : Flag extends keyof C ? Term : never;

declare function buildWhileStatement<const C extends T.WhileStatement.Config>(
	config: C
): T.WhileStatement.Bound & Needs<NeedsOf<C['condition']> | Exclude<NeedsOf<C['body']>, 'Break' | 'Continue'>>;

declare function buildFunctionDeclaration<const C extends T.FunctionDeclaration.Config>(
	config: C & { readonly body: Bounded<C['body'], 'Return' | 'NewTarget' | When<C, 'async', 'Await'>> }
): T.FunctionDeclaration.Bound;
```

- **Only a type.** The node has no such member, and nothing is computed when it is built.
- **What the types can't show, they let through,** also beneath a built node. A parsed node's type shows no need, so every place admits it. The same holds for the plain type a person writes (`const s: T.BreakStatement.Bound = ir.breakStatement()`, or a helper's parameter; the user, 2026-12-25), for a variable of a wider type (`const s: T.Statement`), for what a loose builder makes from plain objects, and for a flag that is only known to be a `boolean`. A need that shows beside such a node is still refused.
- **A helper that wants to refuse says so** with the same marker: a parameter of the type `T.ExpressionStatement.Bound & Needs<never>` takes nothing that is known to need a context.
- **A bound's refusal ends in the missing term:** `Type '"Break"' is not assignable to type '"Return"'`.
- **A setter is a builder** of the same slot and refuses the same. The draft of a callback knows the slots of its node and refuses there too.
- **A generic builder still refuses a key the kind doesn't have,** with the check the setters use today (`RefuseUndeclared`), since TypeScript's own check doesn't look at a generic argument.

*Cost,* from the probe over TypeScript's real node types, which carried the needs on the same builders: about 20 µs of checking per builder call, against 3 to 10 today. A file with 500 calls gains 10 ms. The declarations grow by a type parameter for each slot that a needing kind can stand below, which is measured when the emitter exists.

### Under `'runtime'`

A builder with a bounding slot checks what stands there. The check is generated code: it goes down through what it was given with a `switch` on the kind id, takes a term away at a slot that provides it, and throws at a slot that bounds it:

`function_declaration.body: 'Break' is not provided here (needed by break_statement at body.statements[0].consequence)`

- It checks parsed and built nodes alike, since a node doesn't say which it is. So it also finds a stray `break` inside a parsed function that is put into another file.
- `$with` and a list edit build the node again and are checked as a build. An `$update` is checked from the edited node up to the root of its tree.
- The root's builder checks for all terms.

### How the terms compose

- A provider inside a bound (a loop in a function) provides first, and the bound sees the rest.
- A bound inside a provider (a function in a loop) stops the outer provider: `while (c) { function f() { break; } }` is refused at `f`'s body, as ECMAScript wants.
- What may stand in many places and is forbidden in a few uses the same three lists. TypeScript's accessibility modifiers are provided at each member's own slot and at the constructor's parameters, and bounded by the root, so a modifier on a function's parameter is refused. Rust's visibility is provided at a block's statements and at the root, and bounded in a trait's body, in an enum's variants, and in the impl of a trait.

## 9. What one node may hold: exclusions

*Not built.* Some facts of one node exclude each other: `static abstract` on a class field, an accessibility modifier on a private name (`private #x`), an optional parameter with an initializer (`a? = 1`), `const async fn`. Mostly the parser accepts them and the compiler refuses them. Sometimes the parser refuses them, but the kind still has a slot for each, so a builder could write them.

A grammar declares them as data for the builders, like the contexts: a context says where a node may stand, an exclusion what it may hold. The compiler stamps each kind with its groups (`exclusionGroups`), and the emitters read only the stamps.

- **The grammar stays free of them.** Each modifier is a flag of its own, the same in every arm of a kind, so a read finds one flag per modifier. The grammar never adds an exclusion. Where upstream already has one, through separate arms, it stays.
- **An exclusion reads one node only.**
- **An entry is kinds, groups of atoms and a reason.** A group forbids its atoms together. A group of one atom forbids that atom.

### Atoms

An atom is one fact of the node itself:

| atom | written as | true when | examples |
| --- | --- | --- | --- |
| flag | `'static'` | the flag is set | `static`, `abstract`, `readonly`, `async` |
| value | `is('accessibility_modifier', 'private')` | the slot holds this arm, or a list slot has it among its items | `private`; `?` and `!` |
| kind | `is('name', $.private_property_identifier)` | the slot holds a node of this kind | a private name; a rest pattern |
| present | `present('value')` | an optional slot is filled | an initializer |
| absent | `absent('exception')` | an optional slot is empty, or a flag isn't set | python's `except*` without a type |

A value is named by its text in the grammar's file and becomes a kind id when the grammar is compiled. No atom compares a text the builder was given. "A needs B" is the group `[A, absent(B)]`.

### The block

```ts
exclusions: ($) => {
	const fields = [$.public_field_definition_plain, $.public_field_definition_accessor];
	const privateName = is('name', $.private_property_identifier);
	return [
		exclude(fields, [['static', 'abstract'], [is('accessibility_modifier', 'private'), 'abstract']], 'TS1243'),
		exclude([...fields, $.method_definition_plain, $.method_definition_getter, $.method_definition_setter], [[present('accessibility_modifier'), privateName]], 'TS18010'),
		exclude(fields, [['abstract', present('value')]], 'TS1267'),
		exclude([$.method_definition_plain, $.method_signature_plain], [['readonly']], 'TS1024'),
		exclude([$.optional_parameter], [[present('value')]], 'TS1015')
	];
}
```

The reason is the language's own: a TypeScript code, or rustc's or CPython's message. A group's label is its atoms and the reason, `static with abstract (TS1243)`, and the types and the refusal print the same label.

Each of these stops the generation: `exclusion-unknown-kind`, `exclusion-unknown-slot`, `exclusion-not-a-flag` (a bare string that names no flag), `exclusion-unknown-value` (a value or kind the slot doesn't admit), `exclusion-not-optional` (`present` or `absent` on a required slot), `exclusion-one-slot` (two atoms of one single-valued slot, which never meet) and `exclusion-duplicate`.

### What the grammars declare

The [exclusions probe](../probes/2026-10-19-modifier-exclusions/README.md) built every combination of up to three facts at 32 places of three grammars and asked the languages' compilers. It found 54 groups on 12 TypeScript kinds, 2 in Rust and 1 in Python; its `results/` hold each row. It ran in October 2026, before typescript's index signatures became one kind, so the change that builds this runs it again, and for the other languages for the first time.

| reason | groups |
| --- | --- |
| TS1243 | `private` with `abstract`, `declare` with `override`, `static` with `abstract` |
| TS18010, TS18019 | an accessibility modifier, `abstract` or `declare` with a private name |
| TS1255, TS1263, TS1267, TS1039 | a field's `!` with `abstract`, `declare`, `static` or an initializer; an initializer with `abstract` or `declare` |
| TS1024 | `readonly` on a method |
| TS1222, TS1131 | `*` on a method signature |
| TS1070 | a modifier on a type's member |
| TS1005, TS1015, TS1047, TS1048 | `this` with `?`; `?` with an initializer; `...` with `?` or an initializer |
| TS1187, TS1317, TS2369 | a parameter property that is a rest or a pattern, or stands on a setter |
| TS1131 | an index signature's sign without `readonly` |
| rustc | `const` with `async` on a function; `ref` on a static |
| CPython | `except*` without a type |

A group that holds on one form of a kind is declared on every form that has the slots.

### In the types

The builder takes its config as a `const` type parameter, so a `true` stays `true`, and meets it with the check:

```ts
declare function buildPublicFieldDefinitionAccessor<const C extends T.PublicFieldDefinitionAccessor.Config>(
	config: C & Excluding<C, T.PublicFieldDefinitionAccessor.Exclusions>
): T.PublicFieldDefinitionAccessor.Bound;
```

`Excluding` is `unknown` when no group is broken. Otherwise it is a member that no call has, so the message names the group: `Property '$excluded' is missing in type '{ … static: true; abstract: true }' but required in type '{ readonly $excluded: "static with abstract (TS1243)"; }'`. An atom holds only when the member's type is exactly it. A wide member (`static: boolean`) proves nothing and is let through. The probe's `types.ts` has the encoding, with 11 refusals and 7 calls that pass.

### Under `'runtime'`

The kind's builder tests its groups in generated code and throws with the label: `public_field_definition_accessor: static with abstract (TS1243)`. The check that goes through a given node for its contexts tests the exclusions of each node it meets.

### Setters

A setter changes one slot, and nothing else is cleared for it (October 2026: "Nothing is cleared silently"). Its type doesn't know what the node already holds, so setting `abstract` on a static field compiles and, by default, is written. Under `'runtime'` the changed node is checked as a build. A callback, `$with((d) => { d.static = false; d.abstract = true; })`, changes several slots, and the result is checked once.

### What belongs elsewhere

- **The place decides, not the node:** the kind is valid at another place. That is a [context](#8-where-a-node-may-stand-contexts): modifiers on an object literal's method or an interface's, `const` on an interface's type parameter, a function's `const`, `async` and `unsafe` in a trait or an extern block.
- **Nightly syntax,** such as Rust's `default` and `static` closures, is refused with a feature gate. That is no exclusion.
- **A parser that refuses valid code** is repaired in the grammar. `abstract override` on a field is valid, and sittir's grammar accepts it. The field stays one kind with a flag per modifier (the user, 2026-11-23: "Keep one kind").
- **A rule that needs types,** such as `override` without a base member, is outside every check here.

## 10. The order of modifiers, and a build no arm admits

**A build writes modifiers in the grammar's order.** They are a set: the order in which a caller gives them changes nothing (the user, 2026-12-05). So no order rule of a compiler can reach a built node.

- Where a grammar accepts an order that its compiler refuses, its layer writes the rule as a sequence in the compiler's order, under `accepts-invalid-syntax`. Rust's functions take `default`, `const`, `async`, `unsafe` and `extern` so, each a slot of the function.
- Where the language admits any order, each modifier once, the layer writes a permutation phrase, and a build follows the order in which the phrase lists its parts.
- A typescript field's modifiers follow the order `tsc` itself writes: `declare`, access, `abstract` or `static`, `override`, `readonly` (the user, 2026-11-23: "I'm okay with it"). A rebuilt `readonly abstract x` is `abstract readonly x`.
- A parsed node keeps no record of its source's order. The comparison of trees reads a kind's flags as a set, and still finds a changed set.
- When a later arm of a choice is only the source's other order of an earlier arm's keywords, a build takes the earlier arm, and the choice isn't refused with `shared-slot-choice`.

**A build that no arm admits is wrong code.** Where a choice's arms hold different slots, a slot that only some arms hold is optional in the merged kind. So a caller could leave out all of them: C#'s `recursive_pattern` needs a positional or a property clause, and `{}` would print nothing. The config's type has one member per arm ([section 4](#one-config-per-arm)), so the call doesn't compile, and `'runtime'` names the slots and what each arm needs. A choice that repeats is outside this rule, since each round may take another arm.

## 11. Parentheses

`a + b` as the left operand of `*` needs parentheses to read back as it was built. The user writes this section. Decided so far (the user, 2026-12-23):

- The portable builders add the parentheses, in a build and in a set inside a transform.
- The strict and the loose builders refuse the operand by type where the types know its operator, so a built node's type carries the operator it was given. Where they don't, the operand is written as it is, and `'runtime'` throws.
- A type that can't stand bare in its place, such as a union in an array type, is refused and never wrapped.

To be decided with it (the user, 2026-12-27): whether the loose builders [choose the only kind that fits a bare node](https://github.com/refactory-lang/sittir/issues/1777), so that `g()` in a rust struct body is `..g()`. Until then the caller names the kind, as [section 2](#what-a-kind-may-write-around-it) says.

## 12. The portable surface

The portable builders call the grammar's builders, so the same rules hold. Their types show a context or an exclusion where a call names one language's concrete kind. A call that stays generic over the language shows neither, as with any argument that depends on it. Where every atom of a group is a modifier that a path names, the builder's chain leaves the pair out: after `.static`, a typescript accessor field has no `.abstract` ([bindings spec, section 6](2026-09-13-bindings-and-vocabulary-design.md)).
