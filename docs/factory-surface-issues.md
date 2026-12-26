# Factory surface — open issues

Measured state of the two construction surfaces, per grammar. Supersedes the
class-A/B/C/D grouping in the 2026-08-25 dogfood gap worklist, most of whose
rows were calling mistakes rather than surface limits.

**The two surfaces.** The *strict* surface is the factory layer, the strict engine's
builder table (`strict` below is `(await createEngine(lang, { api: 'strict' })).build`):
`strict.<kind>(…)` and `strict.<kind>.<form>(…)`, every node spelled explicitly. The *loose*
surface is the coercion layer, the default engine's table: `ir.<kind>(…)` and `ir.<kind>.<form>(…)`, which
resolves plain objects, strings and arrays into nodes before calling the
factory. A shape that fails on one and works on the other tells you which layer
owns the defect.

**How each row was verified.** By probing the exact input the issue names, after
reading the kind's generated factory signature in
`packages/<lang>/src/factories/raw.ts`. A failure diagnosed without reading that
signature is not evidence — see [Reading a failure](#reading-a-failure).

---

## Strict surface

### S1 — A list envelope given a config object is refused at the factory — RESOLVED

An
envelope whose one slot is a separated list takes the list's own calling
convention, `(...elements)` / `(options, ...elements)`, or the built list
itself. Spelling the slot as a config key is the wrong shape, and the typed
surface says so at the call site:

```ts
strict.enumBody(ir.identifier('A'), ir.identifier('B'))          // → "{\n    A,\n    B,\n}"
strict.enumBody(strict.enumBodyElements(a, b))                 // → same
strict.enumBody({ enumBodyElements: strict.enumBodyElements(a, b) })
// error TS2769: No overload matches this call.
```

A call that bypasses the types (`ir.enumBody as any`, a probe script) is
refused by the strict factory, which names the argument:

```
EnumBodyElements.items: a strict factory takes a built node, not a object at index 0
```

---

### S2 — A no-argument form call is rejected — RESOLVED

Was: `strict.visibilityModifier.pub()` rejected with `TS2554: Expected 1 arguments, but got 0`, and the rebuild printed `strict(undefined)` for the empty slot.
One cause with S3. The `pub` wrapper declares its own surface first, `(value?: T.VisibilityModifierGroup)`, and the group's surface after it, `(value: TSKindId.Self | … | T.VisibilityModifierPubInPath)`; `ArgsOf<F>` inferred the parameter tuple from a plain call signature, which matches only the LAST overload, so the form's type kept the required group member and lost the optional own-surface the runtime accepts. `ArgsOf` is now the union of every declared overload's tuple, and the rebuild prints a form's arguments only up to the last defined one, so an empty optional slot spells `strict()`.

### S3 — A prebuilt node is refused where a wrapper's seat forwards to its target — RESOLVED

Was: python `strict.classDefinition.block({ body: [strict.block(…)] })` rejected with `TS2322: Type 'Built' is not assignable to type 'SimpleStatements | CompoundStatement'` at six sites of the rebuild; the earlier spelling of this entry (a statement slot naming the hidden `_statement` wrappers) had already gone with the supertype expansion, and the surviving error was this one.
The seat's config key is typed `ArgsOf<typeof F.buildSuiteBlock>`; that wrapper declares `(value: T.Block)` first and the block's `(...children: (SimpleStatements | CompoundStatement)[])` after it, and `ArgsOf` kept only the last, so the type admitted the statements but not the `Block` the read tree holds and the runtime wrapper accepts by its `$type`. With `ArgsOf` the union of every overload's tuple, `body: [strict.block(…)]` and `body: [stmt, stmt]` are both admitted. The generated rebuilds type-check with no errors in all three grammars.

### S4 — The validators' config vocabulary is not the strict config's — RESOLVED

Two causes, both in `nodeToConfig`. The read stores an unnamed slot under the child's kind (`_parameter`, `_impl_item_body`); the factory map now stamps those spellings as the slot's `wireKeys` (the set the wrap accepts) and the projection resolves a read key to its slot through them. And the projection stamped a `$variant` and promoted a "variant child's" surface into the parent whenever a child kind appeared in some polymorph's map, which projected a `declaration_list` under an impl body as `foreignModItem.body`; no generated code reads `$variant` (polymorphs were retired into transforms), so the inference and its promotion are gone. `strict.implItem({ traitClause: strict.implItem.positiveClause(…), content: strict.implItem.body(strict.declarationList(…)) })` now prints as the hand-written strict example spells it.

### S5 — An attributed single-slot wrapper projects to `{}` — RESOLVED

Resolved with S4's slot keys: `strict.attributedParameter({ content: strict.selfParameter({ reference: true }) })` now prints, as do the argument, type-argument and import wrappers.

### S6 — Verbatim text in an expression or pattern position has no leaf to wrap — RESOLVED

Was: typescript `"boundary"` where a pattern is expected, `"0"` and `"offset"` in `arguments`, python a bare string where an `Identifier` is expected.
The factory-source emitter wraps every text leaf through the public text kind the slot declares (`wrapTextLeaves`, `printVerbatimText`), so the rebuilds spell `ir.identifier("boundary")`, `ir.number("0")`, `ir.identifier("offset")`; no bare text remains in a node position in any of the three generated rebuilds.

### S7 — A layout keyword arrives as a kind id where a presence flag is expected — RESOLVED

Was: typescript `TSKindId.AutomaticSemicolon` rejected for a statement terminator slot typed `BooleanKeyword<"\n">`.
The terminator is a declared choice slot whose values are kind ids (`terminator: KindEnum<'\n' | ';', TSKindId.AutomaticSemicolon | TSKindId.Semi>`), so both spellings build and render (`packages/typescript/tests/strict-surface-seats.test.ts`); the rebuild has no such site left.

### S9 — A config-shaped parent does not build its hoisted group from a config — RESOLVED

Was: the group's config under the slot key (`content: { kind, left }`) rejected, `comparators: [{ operators, primaryExpression }]` rejected, and rust's render throwing on a list seat handed one node.
Resolved by group seating on the parent: a hoisted group is reached through the parent's mount route, which merges the group's keys into the call (`strict.forInStatement.letConstKind({ kind, left, operator, right, body })`); an element group in a list slot takes each element as the group's config (`strict.comparisonOperator({ left, comparators: [{ operators, primaryExpression }] })`); a spliced group keeps its own arity (`strict.matchBlock({ matchArm, lastArm })`, `strict.matchBlock()` for the empty block) and a list seat handed one node is refused at compile time, so the render throw is behind a type error. The config-under-slot-key spelling this row asked for is refused on purpose: the plain route takes the built group, the mount route takes its keys. Witnesses: `strict-surface-seats.test.ts` in each grammar package.

### S8 — Form names the read data reaches are not on `ir` — RESOLVED

Generated: python `strict.assignment.eq(…)`, `ir.comparisonOperatorComparator(…)`; typescript `TSKindId.<Member>` where `ImportClause | …` is expected.
Error: `TS2339: Property 'eq' does not exist on type …`; at render: `Cannot read properties of undefined (reading 'strict')`; typescript at render: `unknown kind id 390 in StatementNode on ProgramNode._statements`.

The python half closed when the example emitter began consuming seats, which
put `ir.assignment.eq` and `ir.comparisonOperator` on the printed surface.

The typescript half was a different mechanism wearing the same symptom, and
`unseated` in the hoisted census was the misleading signal. A hoisted compound
has NO flat `ir` binding — hoisting is precisely what keeps it out of the
bundle — yet the emitter spelled every unseated one as `ir.<irKey>`, a path
that by construction never exists. The five typescript residues all reach `ir`
by a route the census does not measure: the variant form their parent declares,
where the entry is the CHILD's own builder namespaced under the parent
(`strict.importStatement.clauseFrom` is `F.buildImportStatementClauseFrom`),
yielding the child kind for the caller to seat. That is the alias-form
convention.

| kind | declared form |
| --- | --- |
| `_binary_expression_in` | `ir.binaryExpression.in` |
| `_class_body_member` | `ir.classBody.member` |
| `_class_body_method` | `ir.classBody.method` |
| `_class_body_method_sig` | `ir.classBody.methodSig` |
| `_import_statement_clause_from` | `ir.importStatement.clauseFrom` |

`irPathResolver` now composes that path for a hoisted kind, walking up while
each parent is itself hoisted and stopping at the first kind that owns a flat
binding. The form alone cannot decide it: non-hoisted kinds are declared under
variant forms too (`export_statement.default`, `import_clause.named_imports`)
and their flat spelling is the canonical one, so hoistedness is the
discriminator.

The typescript rebuild now constructs and renders; its `examples-verify`
"renders" row is a plain `it`, and its type-error ceiling is **0**.

### S11 — Two arm slots cannot both be named in one call — RESOLVED

Arms of one slot now chain onto arms of another, so a caller names both:
`strict.exceptClause.exception.list.block({ exception: [a, b], suite: [block] })`
renders `except a, b:` with its block suite. A later slot's arms are emitted
again under each earlier arm, applied to it, and the validators' projection
composes the mounts in slot order rather than refusing the second.

### S12 — A separated list's separator is printed as an element — RESOLVED

Generated: typescript `strict.arguments("result", TSKindId.Comma, "format")`.
Error at render: `unknown kind id 14 in ArgumentsArgumentsNodeSlot`. The
comma is the list's separator, which the list factory supplies itself, and the
two operands print as bare text where an expression node is wanted.

The wrap layer already answers this: a slot's contents are filtered to the
kinds the slot admits, so `arguments._arguments` reads as `["result","format"]`
with the comma in `$other`, and `nodeToConfig` handles that shape correctly.
The example emitter did not use it — it re-read each child raw through
`handle.read`, which hands the separator back as an element.

The emitter now builds from `materialize`, the same input
`factory-storage` builds from, and applies the seat key-move as a plain
walker over the result. Four defects had to fall with it, and the first is why
an earlier attempt at the switch alone fixed typescript while regressing rust:

- **`resolveChild` re-read every materialized child.** Materialized nodes keep
  `$parentHandle` and `$childIndex`, and `hydrateForConfig` re-reads on those two
  keys alone, so the raw parse node came back one level down and the slot
  filter was discarded again. A node that carries its own contents — text, slot
  keys, `$children` or `$other` — is no longer re-read. The emitter is the only
  caller that passes a tree handle, so nothing else changes shape.
- **A fixed-text leaf stores its kind id in place of its text.** A
  `_token_tree_punctuation` node arrives with `$text: 137`, the id of `comma`,
  and the raw-node printer handled only a string `$text`, so it fell through to
  the generic object print and emitted `{}`. A numeric `$text` is a kind id.
- **Only two of the four factory shapes wrapped their text arguments.** `direct`
  and `config` route a bare string through `printVerbatimText`; `spread`,
  `elements` and the mount route handed it straight to `printValue`, which
  spells it as a string literal. That, not supertype resolution, is why
  `"Debug"` stayed bare in `strict.delimTokenTree.paren(…)` — the existing
  resolution had never been asked. All four shapes wrap now.
- **A tuple seat carries the child's options bag.** It hands the parent's slot
  the child's WHOLE argument list, so a separated list's options object reaches
  the generic array printer, where a `delimiter` of `0` was read as a kind id
  and threw. Recognising an options bag is one predicate (`isListOptions`) used
  by both the `elements` shape and the array printer.

Rebuild ceiling 10 / 23 / 14 → 6 / 1 / 7, with no syntax errors masking the
count. The single remaining typescript error is S9's census residue
(`importStatementClauseFrom` is not on `ir`), and it is the only thing left
between the typescript rebuild and rendering.

Neither validator would have caught any of this: `read-render-parse` never
constructs, and `factory-storage` passes no tree handle, so `resolveChild`
halts and its children are never rebuilt. The example emitter is the only
consumer that rebuilds a tree bottom-up, and the rebuild ceiling is its only
signal.

## Loose surface

### The contract: loose = strict + six coercions

Rule 2 (a bare scalar guessed into a keyword or enum member) is retired:
an enum member is given by its kind id, which spares the caller the target
language's spelling, and nothing looks a member up by its text at run time
(the user, 2026-12-15: "take the enum values (kindIds) only - no runtime
lookup"). The ruling reaches every slot that holds enum members, including a
slot holding nothing else, where a member's spelling is unambiguous: the
member is given by its kind id there too, and its spelling is refused at the
type level and at run time. A slot holding keyword or punctuation tokens that
are not enum members, an operator slot for instance, keeps taking the token's
spelling (the user, 2026-12-22: "Enum members only", and for operators "Keep both
forms": the text or the kind id). In a slot that holds enum members beside a
node, the types alone refuse a member's spelling, as a literal, and that costs
nothing at run time. A spelling that reaches run time anyway, held in a variable
typed `string` or given by untyped code, goes through rule 1 like any other
text: it becomes the leaf its pattern matches, which renders as the same text.
An engine built with `verifyStructure: 'runtime'` refuses it, naming the slot.
A spelling that no leaf of the slot matches is refused in either mode, and the
error names the slot and the member's kind id. A text that is a member of an
enum and also a keyword the slot holds in its own right (rust's `bool`,
typescript's `any`) is that keyword, so its spelling stays accepted. Run time
looks no kind id up: a number that is not a kind id the slot holds is a number.
Where the slot takes one it builds the literal, so typescript's `arguments(75)`
is `(75)`, although 75 is also a kind id of the text `super`. There only the types
can refuse a kind id: an enum's own, the other id of a member's text (python's
`Underscore` beside `WildcardPattern`), or an unrelated one (`TSKindId.Plus`).
A member of the caller's own enum is a number.
Where the slot takes no number, a loose builder refuses it at the call and
names the slot; a strict one builds the node, which fails when it renders, or
at the call under `verifyStructure: 'runtime'`. Numbering below is kept
stable for the open rows that cite rules 3/4/5/7 by number.

The loose surface never chooses a kind by looking at a value's shape. The
slot chooses, the caller names it, or the grammar declares a default. Every
coercion below is value-level and driven by a classification the strict
surface already owns — a leaf's pattern, a keyword's text, the `forwarded`
factory shape, the list envelope, `arm.default`, slot multiplicity. A node
carries its own kind, so where it goes among several candidates follows the
order given under the table, and nothing else picks among them.

Strict ⊆ loose: a prebuilt node that fits the slot passes through untouched
and is never re-interpreted.

The generated coercers hold all of this as code, never as tables read at run
time (the user, 2026-12-23: "I don't like using generated tables at run time",
then "Close it, generate code"). Each distinct slot has one function: a
`switch` on the kind id, the slot's own texts and patterns, and direct calls to
the builders. No kind name is looked up or compared, and no builder is found by
name. Slots with the same answer share a function. The portable builders follow
the same rule.

| # | input | becomes | condition (all slot-driven) |
| --- | --- | --- | --- |
| 1 | string | a text leaf | the slot admits leaf kinds; matched by the leaf's own pattern |
| ~~2~~ | ~~string / number / boolean~~ | ~~a keyword or enum member~~ | **retired**: an enum member is given by its kind id, never by its text. A string literal equal to the text of a member of an enum the slot admits is a type error, so `typeAnnotation('string')` does not compile and `typeAnnotation(TSKindId.StringKeyword)` builds the keyword type. The guard is generated from the enum's members and costs nothing at run time; a string held in a variable typed `string` passes it and goes through rule 1 like any other (the user, 2026-12-15: "Add the type guard") |
| 3 | plain object | a kind's config; its options, if any, are keys of that config beside its slots, each optional | the kind is `$type:` (a kind id), else the slot's only kind, else an error |
| 4 | array, or one bare element | a list envelope, one entry per array item (where the list is the slot's only kind, a non-array value is one entry), each coerced recursively | a list is the slot's only kind, or the only one beside plain text (a name, a keyword, a `;`), or `arm.default` names one; at any other slot the types refuse an array and the build throws. A kind of one child takes the arrays its child's slot takes. A node alone is one entry where step 5 of the order below says so. A `repeat` slot coerces per element. An empty array (or empty spread) at an **optional** slot builds the kind's empty form where it has one, that is, a place inside it even with nothing there, as between brackets (java's `body: []` is `{ }`), or where each of its required parts has one (typescript's `finalizer: []` is `finally { }`). Anywhere else it is the slot left out (python's `typeParameters: []`, rust's `whereClause: []`, and `ir.arguments([])`, which renders `()`). An array whose only item is the list it would build is that list, except where such a list can hold one of its own kind, itself or in a kind that adds no text: java's `body: [block]` is a block in the body, and go's `value: [{3}]` is `{{3}}`. A setter takes every node, every kind id and every array of them that its slot's builder takes, an empty one and one of unknown length too, and puts each where the builder puts it (the user, 2026-12-25); texts, numbers and configs go to the builder alone. A node the slot's own list gave stays that list's item, so a filter that leaves one block of java's `void f() { { a(); } }` keeps both pairs of braces. An array set where the slot already holds that list keeps the list's own settings, its trailing comma among them. At a **required** list slot the list factory's non-empty guard throws, naming the slot |
| 5 | kind-identified value (node data, a `$type:` object, or a bare kind id) | wrapped by a kind that can hold it | the slot has a kind whose sole required slot admits the value: a wrapper of that one slot (the same `forwarded` classification the strict factory's target overload uses), or a kind with optional slots beside it that writes nothing of its own (python's `dotted_name`, for an identifier). Which one, where the slot has several, is said under the table; a wrapper's admitted set includes the members of any enum its slot reaches, so `returnType: TSKindId.StringKeyword` builds the `type_annotation` |
| 6 | bare non-object (string / number / boolean / array) | the field's declared `arm.default` | the slot has one candidate or declares a default; else an error |
| 7 | omission | nothing | whatever strict lets you omit; all slots omittable ⇒ callable with no argument |

**Which kind a node goes into.** The first of these that applies decides, in the types and at run time alike:

1. The slot holds the node's own kind: it goes in as it is.
2. One kind of the slot can hold it: it goes into that one. A kind that writes text of its own gives way to the slot's declared default where both hold some of the same nodes: there the default says which of them stand in the slot, and the others are refused. The arm of a java `switch` that runs statements takes a call, as an expression statement, and refuses `x + 1`, which only a `throw` could hold.
3. Several can, and one of them writes nothing of its own, all the way down: it goes into that one, so what prints is the node's own text. A comment before the node ends its line, so where that kind stays on the line it opens on and the slot also holds a list that starts on a new one, the node goes into the list: python's `whileStatement({ condition, body: foo })` is `while a: foo`, and with `# note` before `foo` it is a block that holds both.
4. The slot declares a default (`arm.default`) that is no list and can hold it: it goes into the default. In java, C# and typescript an expression given where a statement goes becomes an expression statement this way (the user, 2026-12-23), so typescript's `ifStatement({ condition, consequence: call })` is `if (c) f();`.
5. An array at the slot builds a list, and that list's items take the node: it is the list's only item, so `node` means `[node]` (the user, 2026-12-24). Python's `whileStatement({ condition, body: ifStatement })` is a loop with that one statement in it, and go's `returnType: (Map)` is `((Map))`. A slot takes what the list's own builder takes. A kind of the slot that takes one item of its list this way takes every item that no other kind of the slot can hold: go's `ifStatement({ …, alternative: call })` is `else { a() }`, as it is for a name.

Otherwise the types refuse it, and so does an engine built with `verifyStructure: 'runtime'`. By default nothing is checked: the slot keeps the value as it was given and writes its text. A kind can hold the node when its sole required slot takes it, whether that slot holds the node itself or puts it into a kind of its own. The marks such a kind is always written with come with it: a typescript return type gets its `:`, and an expression in a template string its `${…}`. A kind that a word of its own tells from its siblings never holds a node given bare, where the slot has other kinds beside it, since the word would be there without anyone having written it: java's `a.b.this` is a kind that holds the name `a.b`, so `parenthesizedExpression` given such a name, an import's say, is refused, not written `(a.b.this)`. Where the slot holds a kind only in a narrower form, what that form's slot takes decides: an embedded go field is `*T` for a type's name, and never `*interface{}`. Optional slots may stand beside the required one if the kind then writes nothing of its own: go's `block(identifier)` is `{ a }`, an expression statement in a statement list, and never the label `a:`, whose kind can hold an identifier too but adds the colon. A line break or an indent that the kind brings with it is layout, not text.

**What a kind may write around a node given bare** (the user, 2026-12-26). The kind chosen by the list above takes the node only in one of these cases:

- **Its marks enclose the node, and hold no word:** `( … )`, `{ … }`, `"…"`, `${ … }`.
- **Everything the slot can hold gets the same text.** A slot of one kind is always such a slot: java's superclass `A` is written `extends A`, and a decorator gets its `@`. A typescript return type gets its `:`.
- **The grammar declares the kind the slot's default.** An expression becomes C#'s method body `=> x` or the end of a query `select x`, python's `print x`, and rust's statement `x;`. A statement given as the alternative of python's `if` becomes its `else`.

Otherwise the types refuse the node, and the caller names the kind. So rust's `{ ..g() }`, python's `{**x}` and go's `default: a()` are never written for a bare `g()`, `x` or `a()`. The generator reads all of this from the grammar; no slot or kind is listed by name. Not every builder follows it yet ([the work](https://github.com/refactory-lang/sittir/issues/1710)).

A text goes where a node of the leaf it reads as would go: into the one kind that writes nothing (C#'s `collectionExpression('a', 'b')` is `[a, b]`), else into the default (typescript's `statementBlock('x')` is `{ x; }`). Rule 6 still comes first, and otherwise the text is refused, as the node is. A number or a boolean goes where the literal it builds would go, so typescript's `statementBlock(1)` is `{ 1; }`. At a slot that holds a name of its own, a text is one of the slot's own leaves or refused (typescript's `typeAnnotation('1')`), so what a built node reads there stays a name.

A kind's options sit flat in its own config, beside its slots, at every depth, and every option is optional (`ConfigOf<K> & OptionsOf<K>`, in the ruling's words): `{ $type: 'expression_statement', expression: e, terminator: ';' }`. A list element's config carries its own options, as a built node carries its own, and on a union slot each kind's arm takes that kind's options. Each kind's generated coercer reads its option keys by name; nothing looks an option up at run time. The strict builder keeps its trailing options parameter, `expressionStatement(e, { terminator: ';' })`, and a choice given both in the config and in that parameter is refused as given twice. The builder stores each choice on the node as it always has, in an object node's field or an arena record's cell, and render reads the stored choice. A list wrapper's rest form keeps its flat leading options object, `args({ delimiter: Delimiter.Trailing }, a, b)`, where `delimiter` is the flank bitflag. A config with no options builds as it did before, on the default and strict surfaces alike (the user, 2026-12-01, replacing the reserved `$options` block of 2026-11-30).

Deliberately outside the contract:

- Structural inference — "this object's keys look like kind K". Retired.
- Rule 2, a keyword or enum member chosen from a scalar's value. Retired: a
  member is given by its kind id, so the caller never writes the target
  language's spelling and no run-time lookup reads a member's text.
- Wrapping a bare value through a kind whose fold holds a fixed word that
  tells it from its siblings. Rule 5's closure stops at such a kind (a folded
  fielded member, not layout, as the fold stamps it), so a bare value never
  gains the word in silence and the holder names the kind: rust's
  `lineComment` takes no bare doc comment, `visibilityModifier`, `.pub` and
  `.pub.scope` take no bare path (one used to insert `in`), and typescript's
  `typeQueryCallExpression` takes its arguments directly (the user,
  2026-11-08: "Approve both", then "Keep it general (Recommended)").
- Default-arm hoisting for a kindless config object. A config names its kind
  unless the slot is single-kind (rule 3); only bare values hoist (rule 6).
- Form selection. Naming an alternative (`ir.callExpression.call`) chooses a
  form, on both surfaces alike; a grammar-declared default variant routes a
  bare call, and nothing else does.
- Argument conventions shared with strict (the options object's position on a
  list wrapper). Those are fixed or documented on both surfaces together.

Each open row below names the rule it falls under.

### The loose rebuild is the loose gate

`sittir tool emit-factory-source --surface loose` prints the same file the
strict emitter prints, through the default engine's builders (`ir.<key>(…)`),
with every coercion the contract admits spelled bare: a text
leaf as its string where the slot admits one pattern kind (rule 1), a list
envelope as its array where the slot's one branch kind or its declared
default is the envelope (rules 4 and 6), a single-slot wrapper dropped
where exactly one arm admits its inner value (rule 5), an empty config as
a bare call (rule 7). `--nested configs` prints nested compounds as config
objects, keyless at a one-kind slot and `$type: kinds.<Member>` elsewhere
(rule 3); the default keeps the builder calls. Each grammar's loose rebuild
is checked in beside the strict one (`examples/<n>-dogfood-<g>-loose.generated.ts`,
`pnpm run gen:examples`), type-checked under the same ceiling, and held by
the package verify tests to the target's tree — so a coercion the runtime
refuses, or a spelling the loose types reject, is a diff and a count here.

The printer decides each spelling from stamped facts (`node-model.json5`:
`bareAccepts`, a slot value's `default`, a list's `defaultDelimiter`, the
supertypes' `subtypes`), never by re-walking the grammar.

Rule 1's "matched by the leaf's own pattern" is what the runtime
implements: a slot's function tests a bare string against the anchored regex
of each pattern leaf the slot takes, in the lexer's order, before it builds
one, so a string never lands on the first pattern kind in the slot's leaf
order by default.

What the three loose rebuilds measure today (rust `dogfood-rust.rs`, typescript
`format.ts`, python `python-4space.py`): all three render, re-parse to the
target's tree and render the target's bytes, and the type ceiling is zero for
every generated rebuild, strict and loose alike. The loose list call types its
options bag the way the strict one does (options first and optional, L2), so a
list whose read delimiter is not the declared default is a plain call.

Elements inside a bare array loosen the way a slot's value does: each is
hoisted out of its seat config and resolved at the list's element kinds, so
`arguments: ["source"]` and `typeArguments: ["String", "SpliceError"]` print
bare, and a kind id under a single-slot wrapper drops the wrapper
(`returnType: TSKindId.StringKeyword`). A call survives only where the text is
ambiguous among the slot's leaf patterns, or where a tuple seat's array is one
argument list the envelope builder takes as given.

### L1 — The stamped kind enum is rejected as a bag's tag — RESOLVED

A discriminated config accepts the raw grammar string but not the numeric enum
the package exports for the purpose.

```ts
ir.matchArm({ pattern: { pattern: { $type: 'struct_pattern', … } } })      // → "T{a}=>{}"
ir.matchArm({ pattern: { pattern: { $type: kinds.StructPattern, … } } })   // rejected
```

`kinds.StructPattern` is `305`; the resolver matched on names only, so every
config re-spelled a name the enum already holds.

The tag is now the kind id and only the id, under the bag's `$type` key:
`_fromOfTag` (from.ts) resolves it once for every resolver site, and a name string
or a kind outside the slot's admitted kinds throws naming the candidates.

### L2 — List options are honoured only in first argument position — RESOLVED

**Intended.** The options object is first so the elements stay a rest
parameter and a spread, and it is optional because the grammar's `options:`
block declares every default a list needs. A trailing options object is not
a spelling. What the optionality buys is on the loose surface: a list slot
takes its elements bare, `T | T[]` —
`docs/archive/superpowers/specs/2026-09-17-factory-ergonomics-minor.md`, item 2.

A public strict list wrapper pins the options object to the first parameter;
the elements-only overload takes no options object at all. Passing options in
last position is a compile-time overload-resolution error, not a runtime
throw.

```ts
strict.enumVariantList({ delimiter: Delimiter.Trailing }, variantA)  // → "{A,}"
strict.enumVariantList(variantA, { delimiter: Delimiter.Trailing })  // type error
```

Affects rust, typescript, python.

The loose list coercer and the seated overlay type their parameters the same way,
`[first?: element | options, ...rest: element[]]`, so the options object is
accepted first on the loose surface as on the strict one and a trailing one is a
type error. The loose printer no longer needs an options overload that did not
exist: `ir.fieldDeclarationListElements({ delimiter: Delimiter.None }, …)` type-checks.

### L3 — A two-branch list slot takes no array — RESOLVED

Where a slot accepts either of two list kinds, the coercer resolves neither from
an array; the list node must be built explicitly. Under rule 4 the array
builds the list that is the slot's only kind, or its only kind beside plain
text, or the one `arm.default` names. Any other slot of several kinds takes no
array, in the types and at run time, also where only one of its kinds is a
list. The fix is to declare the default in the grammar, not to pick one.

```ts
ir.enumVariant({ name: 'V', body: [ir.fieldDeclaration({ … })] })              // → "V{a:u32}"
ir.enumVariant({ name: 'V', body: ir.fieldDeclaration({ … }) })                // → "V{a:u32}"
```

A single element goes through the bare-accept tables: a list admits its content
slot's kinds and those of a transparent wrapper it holds, so a `field_declaration`
is an element of `field_declaration_list` even though the list's own content is
`_attributed_field_declaration`.

Affected rust (`enum_variant.body`: `field_declaration_list |
ordered_field_declaration_list`). `arm.default` is now declared on the
braced, named-field form (`packages/rust/grammar.sittir.ts`, position
`2/0/0/0`) — the shape a bare array of field configs means; the
parenthesized, ordered-tuple form stays reachable by building it explicitly.
Combined with L6's array-to-envelope fix, `ir.enumVariant({ name, body: [...] })`
now builds the field list correctly.

### L4 — A visible wrapper must be spelled by hand — RESOLVED by seating

Where a slot holds a wrapper whose own required slot admits the value, the
coercer takes no bare inner value. The condition is the wrapper's `forwarded`
factory shape (the classification behind the strict factory's target
overload), not a coincidence of field names.

```ts
ir.matchArm.withComma({ pattern: { $type: kinds.StructPattern, … } })              // → "T{a}=>{},"
ir.matchArm.withComma({ pattern: { pattern: { $type: kinds.StructPattern, … } } })   // still builds
```

Affects rust (`match_arm.pattern` → `match_pattern`).

**Resolved.** `splice()` at the `pattern` field of `match_arm` and `last_match_arm`
(`packages/rust/grammar.sittir.ts`) declares `match_pattern` spliced onto its parent:
the reference carries `annotations.spliced`, the seat is recorded as `splice` in
`node-model.json5` on `last_match_arm`, `match_arm_with_comma` and
`match_arm_block_ending`, and the seated overlay passes a value that is already the
wrapper (built, or a config of its own keys) through untouched. Wrapping a bare value in a single-slot wrapper stays limited
to wrappers whose factory shape is `forwarded`.

The investigation that led there, kept for the reasoning: `forwardedTargetKind(match_pattern, nodeMap)`
returns `null` empirically (verified directly against the compiled node map):
`match_pattern`'s sole field `pattern` targets `_pattern`, a hidden
`AssembledSupertype` with ~19 subtypes and no `rawFactoryName` of its own, so
`forwardedTargetKind`'s `target?.rawFactoryName` check fails.
`classifyFactoryShape`/`isWrapChildrenKind` agree: `match_pattern` is not a
wrap-children kind — its raw factory (`buildMatchPattern`) is genuinely
config-shaped (`{pattern, condition}`), not positionally callable. The
existing `_wrapKindIds`/`_wrapWithChildren` infrastructure (reused for L6)
does not apply here. A real fix needs either (a) a new, narrow runtime fact
(sole-required-field config key + its accepted-kind closure, computed the
way `bareAcceptClosure` already walks slots) used only by
`_resolveOneBranch`'s kind-identified-value path, or (b) extending
`forwardedTargetKind` to admit a supertype target by checking subtype
membership instead of requiring `rawFactoryName` — the latter is the "true
root" fix but touches 7 existing callers across factories.ts/sub-factories.ts/
factory-map.ts and needs its own re-verification pass. Deferred pending that
design decision.

**Direction.** Neither. This is a seating question, not a coercion one: the
wrapper is spliced onto `match_arm` (and `last_match_arm`) so its keys are
the parent's, and the value at `pattern` resolves against `_pattern` by
rule 3. Wrapping a bare value in a single-slot wrapper stays limited to `forwarded` wrappers.
Design: `docs/archive/superpowers/specs/2026-09-17-factory-ergonomics-minor.md`, item 1.

### L5 — Whole-alternative arms need their form named — intended, outside the contract

A kind whose rule is a choice of complete alternatives cannot be built from the
bare kind; the arm's form has to be named, even on the loose surface.

```ts
ir.callExpression({ function: 'f', arguments: strict.arguments() })      // rejected
ir.callExpression.call({ function: 'f', arguments: strict.arguments() }) // → "f()"
```

This is the surface, not a gap: naming an alternative chooses a form, on both
surfaces alike. A grammar-declared default variant routes the bare call; a
kind without one is named. Closed as documentation.

Affects typescript (`call_expression`, `variable_declarator`, `import_statement`,
`export_statement`).

---

### L6 — A list envelope's array collapses to its first string — RESOLVED

A loose config that hands a list-envelope slot an array of texts stores the
FIRST text as the envelope itself, dropping the rest; the envelope's node
admits no text, so the native render refuses it.

```ts
ir.genericType({ type: 'Vec', typeArguments: ['Edit'] })                 // envelope slot holds "Edit"
ir.genericType({ type: 'Result', typeArguments: ['String', 'SpliceError'] }) // holds "String"; SpliceError is gone
ir.callExpression({ function: 'Ok', arguments: ['buf'] })                // envelope slot holds "buf"
strict.typeArguments(strict.typeArgumentsElements({ delimiter: Delimiter.None }, { content: 'Edit' })) // → "<Edit>"
strict.arguments(strict.argumentsElements({ delimiter: Delimiter.None }, 'buf'))                       // → "(buf)"
```

The slot carrier used to echo the stored text, so the first form rendered
`<Edit>` and the second rendered `<String>` without complaint; the carrier now
takes text only where a kind renders from text, so the loss surfaces as a
render error. The loose coercer should build the envelope with one element
per array entry.

Affected rust (`generic_type.type_arguments`, `call_expression.arguments`;
the hand-written rust rebuild, since retired, marked five sites). A new `_wrapArray` runtime
helper (from.ts, alongside `_wrapKindIds`/`_wrapWithChildren`) recurses into
the envelope's own list target before wrapping: a 'direct'-surface kind
(one positional child) whose sole child is itself a wrap-children kind
builds that inner list from the WHOLE array first, then wraps the single
built list — instead of handing the raw array straight to the envelope's
own one-argument factory. Verified against rust at runtime: both
`typeArguments: ['Edit']` and `typeArguments: ['String', 'SpliceError']`
now keep every element.

---

### L7 — A bare number inside a list-envelope array is dropped in silence — RESOLVED

Was: `ir.callExpression({ function: 'f', arguments: [1] })` rendered `f()`, and
`ir.letDeclaration({ pattern: 'x', value: 1 })` rendered `let x =;`, with no
error either time. Two halves of one cause: the separated-list coercer spread
the caller's elements raw into the strict factory, where a number is a kind
id, while the repeated-children coercer already resolved each element through
its slot; and the kind-enum resolver at a single slot took any number as the
slot's discriminant. The list coercer now resolves every fresh element
through the element slot (the transparent wrapper's content slot when the
list holds one, the wrapper's own config building through the wrapper), the
array-wrap helper hands an array to that coercer instead of carrying a second
element resolver, and a number is a discriminant only when it is a stored
kind id, so `[1]` and `value: 1` are integer literals and `2.5` a float on
both paths. A bare enum member id inside an array (`typeArguments:
[TSKindId.StringKeyword]`) stays the member it is, admitted where its enum
is, instead of being offered to every wrapper that now accepts it.

Rule 1 holds inside arrays as well: `'a'` is an identifier node and `'1'` an
integer literal, where before both were verbatim text the strict factory
stored unexamined. A string no leaf accepts at a multi-arm slot is named
explicitly, the same answer a single slot gives.

---

### L8 — A bare boolean is not a boolean literal — RESOLVED

Was: `ir.letDeclaration({ pattern: 'x', value: true })` and `arguments: [true]`
reached the node as a raw boolean and failed there. `_resolveScalar`
looked the boolean up in the leaf registry under the name `boolean_literal`,
and no such row exists: rust's `boolean_literal` is an enum of two keywords,
which the registry never carries, and typescript and python have no kind of
that name at all, so the branch was not even emitted for them. The boolean
kinds now come from the model rather than a name (`scalarLeafKinds`): the
enum whose two member texts are `true` and `false` in any case, or the two
keyword kinds with those texts. A boolean resolves to the member's kind id,
which the slot admits as a stored id, and `LeafScalarMap` widens the enum
or both keywords to `boolean`, so `value: true` and `[true, false]` build
on all three grammars.

---

## Both surfaces

### X1 — An unrecognised config key is dropped in silence

**Accepted; not a defect to fix.** The check that matters fires where nodes are
actually constructed — at the call site, on the object literal — and it names
the real slots:

```ts
strict.attribute({ path, arguments: tokenTree })
// error TS2353: 'arguments' does not exist in type
//   '{ readonly input?: AttributeInput; readonly path: … }'
```

Construction at the site is the surface's normal shape, so a caller writing a
config inline is told immediately, by name, what the slot really is.

Two things follow, and both are worth stating because the earlier inventory got
them wrong.

**The silent drop is only reachable when types are bypassed.** Every false
finding this issue caused was probed through `ir as any`; none would have
survived a typed call. It was filed as a product defect and is not one.

**The by-reference hole is known and accepted.** Excess-property checking
applies only to fresh literals, so a config built separately and passed by
reference — or spread — is structurally assignable and its extra key is dropped
at runtime:

```ts
const cfg = { path, arguments: tokenTree };
strict.attribute(cfg);        // accepted, `arguments` dropped
strict.attribute({ ...cfg }); // spread defeats freshness
```

An exact-type encoding closes this — `type Exact<T, C> = C &
Record<Exclude<keyof C, keyof T>, never>` was verified to reject the extra key
by reference while regressing no valid call across nine kinds, including
union-shaped configs. It is deliberately NOT applied: it costs a generic
parameter on every config-shaped factory in three packages, this codebase has
already hit instantiation-depth limits in the loose-type work, and the
literal-site check covers the way the surface is used.

Revisit only if by-reference config construction becomes a common pattern.

### X2 — No-argument construction is inconsistent on the loose surface — RESOLVED

A factory whose slots are all omittable should be callable with no argument. The
strict surface now derives this from slot multiplicity, so `strict.tryBlock()`
renders `try{}`. The loose surface still requires `{}` in these cases:

| grammar | count | kinds |
| --- | --- | --- |
| rust | 17 | `typeParameters` `scopedUseList` `forLifetimes` `tupleType` `typeArguments` `loopExpression` `constBlock` `unsafeBlock` `asyncBlock` `genBlock` `tryBlock` `async` `gen` `loop` `scopedList` `tuple` `unsafe` |
| typescript | 12 | `tryStatement` `catchClause` `finallyClause` `class` `functionExpression` `generatorFunction` `classStaticBlock` `typeArguments` `callSignature` `typeParameters` `constructSignature` `try` |
| python | 11 | `simpleStatements` `importStatement` `matchBlock` `lambdaParameters` `typeParameter` `classPattern` `set` `withClauseParen` `futureImportStatementParen` `printStatementPlain` `import` |

The `repeat1` kinds in these lists overlap S1 and should be excluded rather than
fixed — an empty one is not legal. The remainder is the same coercion-side
plumbing the strict side already has.

**Resolved the coercion-side gap.** `emitBranchFrom`'s loose optionality
(from.ts) computed `opt` from a shallow, LOCAL "does this node have a
required slot" scan, diverging from the strict surface's own recursive
`argumentOptional` (node-map.ts) whenever a required field forwards to a
target that is itself constructible with no argument (a wrapper around an
empty-constructible compound, e.g. `try_block.body: Block`). `opt` is now
derived from `node.argumentOptional(nodeMap)` directly — the same fact
`factories.ts`'s strict-surface `targetTakesNoArgs` already uses — and the
`canDirectFactoryCall` code path now defaults an omitted required field via
`canDefaultToEmpty` (previously only the config-object path did). Verified
on rust: `constBlock`, `unsafeBlock`, `tryBlock`, `unsafe` now build with no
argument.

`canDefaultToEmpty` was also extended to a list-envelope's own list target
(it previously excluded `AssembledList` outright), checked through the same
`argumentOptional` — a separated list's own `argumentOptional` is
unconditionally true (an empty separated list is a legal JS construction
regardless of a `repeat1` grammar constraint), so `typeParameters`,
`forLifetimes`, `tupleType`, `typeArguments` and `tuple` build empty with no
argument too, matching what `strict.<kind>()` already does today.

**Root-caused and fixed the remaining kinds.** `scopedUseList`,
`loopExpression`, `genBlock`, `async`, `gen`, `loop`, `scopedList` threw on
omission on both surfaces, because `argumentOptional` (node-map.ts) itself
undercounted this shape: it only recognized "every slot optional" or
"exactly one slot total," missing a node with an optional sibling slot
alongside its one required forwarding slot (e.g. `async_block`'s optional
`move` next to its required `body: Block`). Generalized
`argumentOptional` to the correct rule — a required slot only blocks the
no-argument call when it has no forwarding target of its own that is
argument-optional; any number of additional slots is fine as long as they
are all optional. Since both the strict raw factory (`factories.ts`'s
`resolveFactorySurface`) and the loose coercer (`from.ts`'s `emitBranchFrom`)
already derive their own optionality from this one shared fact, the fix
reached both surfaces without touching either emitter's own logic beyond
threading the (now correct) result through: `factories.ts`'s
`slotStorageExpr` was also given the same `canDefaultToEmpty` fallback the
loose surface already had, so a config that supplies nothing for the
one required-but-defaultable field constructs the empty target instead of
storing `undefined`. Verified on rust: `asyncBlock`, `genBlock`,
`loopExpression`, `scopedUseList` (and their aliases) now build with no
argument on both surfaces.

---

## Reading a failure

Every issue above was filed only after reading the kind's generated factory
signature. Several plausible-looking defects turned out to be calling mistakes:

```bash
awk '/export function build<Kind>\(/{c=8} c&&c--' packages/<lang>/src/factories/objects.ts
```

That line states whether the factory is positional, variadic or config-shaped,
and names the real slot keys. Four conventions account for most confusion:

- **A thin wrapper is positional.** `strict.typeAnnotation(type)`, not
  `strict.typeAnnotation({ type })`. A config bag there yields
  `$type property missing in <X>NodeSlot`, which reads like a node
  bug.
- **A form is `strict.<kind>.<form>(…)`.** `ir.<kind>.<form>(…)` is its
  coercing twin.
- **An alias form yields its own kind, not the parent's.**
  `strict.importStatement.clauseFrom(…)` builds the arm; the caller seats it in
  `import_statement.fromClause`. Rendered alone it lacks the `import` keyword
  because that is the parent's template text.
- **A seat holding an argument tuple takes an array, and that array is the
  child's argument list.** `strict.functionDefinition.block({ body: [line] })`
  — the statements go in directly, not pre-wrapped in a block. A bare node
  there is a type error; bypassing the types gives
  `seated is not iterable` or `Spread syntax requires ...iterable`.

## Where the examples stand

The dogfood targets have no hand-written rebuilds. The generated strict and
loose rebuilds below prove each target on both surfaces with no hand-authored
second derivation.

### The generated rebuilds

`pnpm run gen:examples` (`packages/tools/src/scripts/gen-examples.ts`, over the
target table in `packages/tools/src/emit/dogfood-targets.ts`) prints a strict
and a loose rebuild of each dogfood target, `examples/<n>-dogfood-<g>.generated.ts`
and `examples/<n>-dogfood-<g>-loose.generated.ts`, plus the strict keyword-opener
fixtures, with `sittir tool emit-factory-source`; their type errors are counted
under `examples/generated-typecheck-ceiling.json` (a ceiling that only shrinks
for a given emitter; when the emitter reaches more of a target, as the slot-key
fix did, the count is re-baselined and the commit says so), and the package
verify tests hold each to its target's tree. The python target is the 4-space
format fixture.
