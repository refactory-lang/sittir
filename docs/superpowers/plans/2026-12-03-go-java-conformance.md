# Go and Java Read What Their Contracts Declare

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** every Go and Java read fits its vocabulary contract:
- each member a path reads is a member its contract declares;
- each member its contract requires is read;
- each slot holds only kinds its contract admits.

`V.Fits` checks all three, so the type check holds them in every grammar. Names and nesting follow go/ast for Go, and javac and the JLS for Java.

**Authority:**
- the bindings spec (`docs/superpowers/specs/2026-09-13-bindings-and-vocabulary-design.md`):
  - the Decided entry on semantic names (2026-12-01, amended 2026-12-03): names and nesting follow the compiler AST;
  - §3.5, sub-grammars (2026-12-03): a slot that admits two levels takes a gated `AnyWith…` type, and a construct the compiler gives a node of a level is a kind of that level;
  - "a bounds clause is its bounds, read at its holder" (§3.2), and "No claim is placed" (§2.3);
- the user's rulings, relayed by sittir-brainstorm:
  - 2026-12-03, the rule-library plan's Status: the eight vocabulary extensions, Go's variadic variance, Java's labels and the `Fits` gap go to this follow-up;
  - 2026-12-03, items 1–9 of the extensions (§ E), with item 7 reversing the 12-02 read of a Java type pattern;
  - 2026-12-03, sub-grammar kinds mirror the host's namespace (`type.expression.unary.keyof`), with the user's census answers (the spec §3.5; § Mirror);
  - 2026-12-04: "if things are fixed by new vocab/bindings, rule rewrites (I.e. things supported with the existing tooling let's just fix them in place - the only time we have to consider a separate PR is when the tooling has to be changed". Applied: the rule-library branch takes every row the existing tooling supports, and the renames-plan rows Go's and Java's reads need (§ Where each row lands).

**Home:** the rule-library branch (`feat/rule-library`), which brings Go and Java. engine-api executes this plan there, in place. A follow-up PR takes only the tooling rows. The vocabulary-names PR (`plans/2026-12-03-vocabulary-compiler-names.md`, "the renames PR") lands after the branch, so each name a row writes follows § Names.

**Status:** Drafted 2026-12-03 by sittir-design. Items 1–9 are ruled (item 5 is `literal.class{type}`). The user ruled § Open the same day: O7 takes go/ast's shape, and every other row is approved as recommended, Java's constructor `name` included. The mirror census is ruled (§ Mirror). The C# pass (Roslyn as a third yardstick, 2026-12-03; the spec's Decided entry) changes O4, O17, O18, O21 and O23 as their rows now read. O11's `type ( … )` group is ruled: `declaration.type.list{declarators}` on every `type_declaration` (G46). On 2026-12-04 the user's in-place rule moved the plan onto the rule-library branch, with engine-api as its executor (§ Where each row lands, § Names). Also on 2026-12-04 the user ruled that several names and several declarators are features each language's contract knows (E9), and that every language being added composes the features its reads hold, with each term in the feature its holder set names (E10, the feature guard). Open before handoff: none.

**Sources:**
- engine-api's census, read-only: the misfits at `bde7ae516` (`scratchpad/engine-api/misfits/census.md`), and the members read against the members declared at `d1fd8856c` (`fitsgap/fits-gap.md`; generated outputs at `b72ed0f01` are the same);
- Go's and Java's `bindings.scm`, `.sittir/src/node-types.json` and `grammar.sittir.ts`, read at `72a0395c7`.

go/ast, javac and the JLS are from memory and were not checked. "After" and "Edit" are expected, not probed. Task 2 rereads every Today at the base. Bindings line numbers are at `72a0395c7`; the branch has since moved some (Java's line 157 is 167 at `89ec051e2`).

**Already done on the rule-library branch, so no row repeats it:**
- Go's predeclared type names read as `identifier` (114d0e569, the user's ruling), so no Go read throws on a type;
- Java's interfaces read in the class's `implements` (a8b30a2);
- `~pkg.List[int]` nests the tilde over the instantiated type (d1fd8856c).

## Where each row lands (the user, 2026-12-04)

**In place, on the rule-library branch (engine-api):**
- § E: E1–E10 (E5 is already under way there);
- § G: G1–G46;
- § J: J1–J45, except J39's label alias. J39's `label` and `body` captures stay in place;
- § Open: O1–O23, through their G and J rows (O23's `expression.member_reference` is already there);
- § R, § K and § V;
- the renames-plan rows Go's and Java's reads need, with their typescript, python and rust reads (the renames plan's § On the rule-library branch says why each is needed):
  - C1, with python's `for`, `while` and `try` `else` (typescript, python, rust). `clause.else` goes in every grammar;
  - C2 (typescript, python), C3 (python), C4 (typescript), C10 (typescript, python, rust), C18 (typescript);
  - N5 (python), N23 (python, rust), V1 (typescript), Y7 (rust);
  - H17, whole (python, rust);
- Tasks 2–6, as amended below.

**Follow-up, a separate PR (tooling):**
- Task 1: `Fits` checks every member a path reads and every member it requires, with the `reads` that § Expected generated diff names;
- J39's label alias, `alias($.identifier, $.label_name)`, which needs a derive fix in codegen;
- the feature guard's base side: today the guard checks only terms a feature owns, so a base term a language's reads don't hold goes unreported, though the spec moves such core content into a feature. The guard gains that side, with a census of today's base terms first (not checked: how many it finds);
- E9's replaced member: a feature folder declares the member its feature replaces (`IdentifierLists` replaces `name` on E9's five paths, `FieldDeclaratorLists` on `declaration.constant` and `declaration.member.field`; `DeclaratorLists` replaces nothing, since a declarator is itself a `declaration.variable{name}`). Each language's map then marks the member absent in its `$forms` where the language composes that feature, and required where the language lacks such a feature and every claim reads it. The spec's §4.4 gains that third source first. It changes `tool vocabulary-features` and the map's emitter (`mapFormsOf`, which today takes absent and required members only from the tests that choose a path's forms);
- any row that hits stop 7 or 8 because it needs a codegen or bindings-machinery change. It moves here, as J39 did. Not checked: whether E1's alias needs J39's fix (it also aliases a visible rule).

The follow-up's base is master after the renames PR, whose N9 and N26 clear python's last misfits (Task 1 Step 5).

## Names on the rule-library branch

**The rule:** a row writes a path or member the vocabulary already has under today's spelling, and one it lacks under its ruled name (§ Mirror, § Open, or the row's After). The renames PR then renames what exists in every grammar, Go and Java included. It finds what this branch added already named, so nothing the branch adds is renamed twice. The renames-plan rows Go's and Java's reads need land on the branch (§ Where each row lands), so the rows read those members as written.

Read against the branch's vocabulary at `89ec051e2`, the rule gives:
- **Paths kept as today's:** `type.function`, `type.union`, `type.intersection`, `type.object`, `type.array`, `type.generic`, `pattern.wildcard`, and `type.reference` for Go's `*T` (§ Mirror's third column).
- **Paths under their ruled names:** `pattern.declaration.variable` and `.constant` (E7), `type.expression.unary.underlying` (E8), `type.declaration.interface`, `type.expression.collection.map` and `type.channel` (O10), `type.element.attributed` (O23), `pattern.expression.call.construct` (H17, on the branch whole), and every path § Open adds.
- **Members the moved rows bring, for every language:** `alternative: [statement]` (C1), `finalizer: [statement]` (C2), `resources` (C3), `target` and `iterable` (N23, C4), `types` (C10), `labels` with `clause.case.switch.rule` and the `clause.case.label` kinds (C18), `condition` and `message` (N5), `arguments` (Y7, H17). J8's `handlers?` and `finalizer?` take `statement.try`'s shapes. `type.generic.name` (G44, J45) and `attribute.path` (J1) already have today's spelling.

## Open before handoff, and the shapes ruled

These are shapes and names that items 1–9 don't cover. Writing the rows turned them up: § G, § J and § K need a path or member the vocabulary doesn't have. A new name follows go/ast, javac or the JLS. "Build" is the portable input.

**Ruled by the user (2026-12-03):** O1–O6, O8–O23 as recommended, and O7 as go/ast's shape. The C# pass then changed O4, O17, O18, O21 and O23. The read column states each ruled shape. O11's `type ( … )` group was ruled the same day: `declaration.type.list{declarators}`, present on every `type_declaration`. **Open:** none.

| # | source | today | recommended read | build | alternative |
|---|---|---|---|---|---|
| O1 | `type Celsius float64` | the root `declaration`, which no contract has | `declaration.type.definition{name, typeParameters?, value}` (the Go spec's "type definition"; go/ast `TypeSpec` without `Assign`). `value` as on `declaration.type.type_alias` | `{$path: 'declaration.type.definition', name: 'Celsius', value: 'float64'}` | none found that reuses a path |
| O2 | `interface { io.Reader; M(); ~int \| string }` | `type` (the whole interface) | `members: [declaration.member.method.signature{name: M}]`, `extends: [io.Reader, type.union{types: [type.operator.underlying{type: int}, string]}]`. The Go spec calls an embedded element "embedding", as typescript's `extends` | `{…, extends: ['io.Reader', {$path: 'type.union', types: [...]}]}` | go/ast's nesting: every element in `members`, with a member path for an embedded element (new) |
| O3 | `` X int `json:"x"` `` | `tag` (no contract member) | `declaration.member.field{names: [X], type: int, tag: '`json:"x"`'}`: `tag?` (go/ast `Field.Tag`), gated on Go | `{…, tag: '`json:"x"`'}` | — |
| O4 | `case 1, 2:` (Go), `case 1, 2 ->` (Java) | Go `statementList`, `types`; Java `switchLabels`; `value` unread | ruled with O17 (the C# pass; `clause.case` is a namespace, §3.3 and §3.4): two value labels, `clause.case.switch{labels: [clause.case.label.value{value: 1}, clause.case.label.value{value: 2}], statements}` (go/ast `CaseClause.List`, javac `JCConstantCaseLabel`s, Roslyn `CaseSwitchLabelSyntax`es). A Go type switch's types are value labels, each `value` typed `V.Expression.AnyWithType<G>` (§3.5: go/ast reuses its expression node) | `{$path: 'clause.case.switch', labels: [{$path: 'clause.case.label.value', value: '1'}, …], statements: […]}` | not taken: `values: [1, 2]` |
| O5 | `switch v := x.(type) { case int: … }` | `statement.switch` with `alias` | `statement.switch.type{name: v, value: x, cases}` (go/ast `TypeSwitchStmt`). `.(type)` is the refinement's fixed text | `{$path: 'statement.switch.type', name: 'v', value: 'x', cases: […]}` | — |
| O6 | `a, b = b, a`; `return a, b` | `left`, `right`; `expressionList` | `expression.assignment{targets: [a, b], values: [b, a]}`; `statement.return{values: [a, b]}`. Go's lists are always lists, as E9's. `targets` is the spec's own word for an assignment target, and go/ast's is `Lhs`; `values` is E9's (go/ast `Rhs` and `Results`). The compound forms (`a += 1`) keep `left`/`right`, since Go allows one operand there | `{$path: 'expression.assignment', targets: ['a', 'b'], values: ['b', 'a']}` | — |
| O7 | `for k, v := range m`; `for k, v = range m`; `for range ch` | `content` | ruled: go/ast's `RangeStmt{Key, Value, Tok, X}`. `statement.loop.for_each{key?, value?, iterable, statements}`, with the flag `define` for `:=`; each position's meaning is a named slot, gated on Go | `{$path: 'statement.loop.for_each', key: 'k', value: 'v', iterable: 'm', $flags: ['define'], statements: […]}` | not taken: C4's `target: declaration.variable{names}` with `targets` for `=` |
| O8 | `<-ch`; `a &^ b`; `a &^= b`; `ch <- v` | `expression.unary` with `operator`; unclaimed; `operator`; unclaimed | `expression.unary.receive`; `expression.binary.bitwise.and_not`; `expression.assignment.compound.bitwise_and_not`; `statement.send{channel, value}` (the Go spec's "receive operator", "bit clear (AND NOT)" and "send statement"; go/ast `ARROW`, `AND_NOT`, `SendStmt{Chan, Value}`) | `{$path: 'statement.send', channel: 'ch', value: 'v'}` | — |
| O9 | `go f()`; `defer f()`; `select { case v := <-ch: … }`; `goto L`; `fallthrough` | unclaimed | `statement.go{call}`; `statement.defer{call}`; `statement.select{cases}` with `clause.case.select{communication, statements}`; `statement.goto{label}`; `statement.fallthrough` (go/ast `GoStmt{Call}`, `DeferStmt{Call}`, `SelectStmt`, `CommClause{Comm, Body}`, `BranchStmt`) | `{$path: 'statement.defer', call: {$path: 'expression.call', …}}` | — |
| O10 | `map[K]V`; `chan T`, `chan<- T`, `<-chan T`; `interface { M() }` as a type | unclaimed | `type.map{key, value}`; `type.channel{element}` with `.send_only` and `.receive_only` (the grammar layer's variants); `type.interface{members, extends}` (go/ast `MapType`, `ChanType{Dir, Value}`, `InterfaceType`). The mirror census renames all three | `{$path: 'type.map', key: 'K', value: 'V'}` | — |
| O11 | `var ( a = 1; b = 2 )`; `const ( … )`; `type ( A int; B = C )` | unclaimed groups | `declaration.variable{declarators: [declaration.variable{names: [a], values: [1]}, …]}`, as typescript reads `let a = 1, b = 2` (go/ast `GenDecl.Specs`). A single `var a = 1` reads the same, as go/ast keeps the `GenDecl`. `const (…)` is `declaration.constant{declarators}`. `type ( A int; B = C )` and a single `type A int` are `declaration.type.list{declarators: [declaration.type.definition{name: A, value: int}, declaration.type.type_alias{name: B, value: C}]}` (G46): `declaration.type` is a namespace, so the holder takes the vocabulary's `.list`, as `clause.import.list` does (the Go spec's "declaration list") | `{$path: 'declaration.variable', declarators: [{…}]}`; `{$path: 'declaration.type.list', declarators: [{$path: 'declaration.type.definition', name: 'A', value: 'int'}]}` | for the type group: a holder only for the parenthesized form, which names a form (the spec, §2.1); a splice of one node into several list elements (stop 7); or `declaration.type{declarators}`, which makes the namespace a kind whose member reaches every type declaration beneath it (the spec, §3.4) |
| O12 | `a[1:2:3]` | `operand`, `end`, `capacity` | `expression.slice{object, start?, stop?, capacity?}` (go/ast `SliceExpr{X, Low, High, Max}`). `end` → `stop`; `object` and `capacity` are gated on Go | `{$path: 'expression.slice', object: 'a', start: '1', stop: '2', capacity: '3'}` | — |
| O13 | `package main`; `package a.b;` | unclaimed | `file{package?, statements}` (go/ast `File.Name`, javac's compilation unit package) | `{$path: 'file', package: 'main', statements: […]}` | — |
| O14 | `{ … L: }` (a label at a block's end) | `empty_labeled_statement`, unclaimed | `statement.labeled{label: L}`, with `body?` optional for Go (go/ast's implicit `EmptyStmt`) | `{$path: 'statement.labeled', label: 'L'}` | — |
| O15 | `final synchronized void f(final int x)` | `modifiers` | flags named for javac's `Flags`: `final` on methods and classes; `synchronized`, `native`, `transient`, `volatile`, `strictfp`, `sealed`, `nonSealed`, gated on Java. Annotations go in `attributes`. `final` on a parameter, a catch parameter or a for-each variable is the refinement `.constant`, as 12-02 reads `final` locals (`declaration.parameter.constant`). A field's `final` stays `readonly` (bindings line 32) | `{…, final: true, synchronized: true, parameters: [{$path: 'declaration.parameter.constant', …}]}` | — |
| O16 | `int[][] a`; `int a[]`; `int f()[]`; `new int[3][4]` | `dimensions` | **(a)** `type.array` nests once per `[]`, as javac's `JCArrayTypeTree` does. That's a reauthor of `array_type` (`misreads-valid-syntax`): tree-sitter reads flat what javac nests. A `[]` after a name can't join the type (bindings have no join), so it stays a gated `dimensions` count. `new int[3][4]` is `expression.collection.list{type: int, lengths: [3, 4]}` (javac `JCNewArray.dims`) | `{$path: 'type.array', element: {$path: 'type.array', element: 'int'}}` | (b) flat `type.array{element, dimensions}` |
| O17 | `case 1 ->`; `case Circle c when c.r > 0 ->`; `case 1: case 2:`; `default:` | `clause.case.match` for every arrow, and `clause.case.switch` for every colon | ruled (the C# pass): a case holds its labels, as javac's `JCCase.labels` and Roslyn's `SwitchSectionSyntax.Labels` do. `clause.case.switch{labels: [clause.case.label.value{value} \| clause.case.label.pattern{pattern, guard?} \| clause.case.label.default], statements \| body}`, and an arrow case is `clause.case.switch.rule` (javac `CaseTree.CaseKind.RULE`). `case 1: case 2:` is one case with two labels. The vocabulary lands with the renames plan's C18, on the rule-library branch, where typescript's cases join | `{$path: 'clause.case.switch.rule', labels: [{$path: 'clause.case.label.pattern', pattern: …, guard: …}], body: …}` | not taken: the labels deciding the case's path |
| O18 | `try (var r = open(); s) { … } catch (E e) { … } finally { … }` | `statement.resource{body, catchClauses, finallyClause, resources}` | ruled (the C# pass, the user's refinement): `statement.resource{resources: [declaration.variable{…}, s], statements, handlers?, finalizer?}`. JLS §14.20.3.2 defines the form with a catch or a finally as a basic try-with-resources inside an ordinary try, so the resource scope is the construct. `handlers` and `finalizer` are gated on Java and named as `statement.try`'s. `resources` is the member in every language: python's `with` (the renames plan's C3) and C#'s `using` too | `{$path: 'statement.resource', resources: [{$path: 'declaration.variable', name: 'r', value: …}, 's'], statements: […], handlers: […]}` | not taken: `statement.try{resources}` |
| O19 | `void f() throws E`; `sealed class A permits B` | `throws`, `permits` | `thrown: [type]` (javac `JCMethodDecl.thrown`) on methods and constructors; `permitting: [type]` (javac `JCClassDecl.permitting`) on classes and interfaces | `{…, thrown: ['E']}` | the source keywords, `throws` and `permits` |
| O20 | `enum E { A(1) { void f() {} } }` | `arguments`, `body`, `modifiers` | `declaration.member.enum_member{name: A, arguments: [1], members: [...]}` (javac `JCNewClass{args, def}`) | `{…, arguments: ['1'], members: […]}` | — |
| O21 | `record P(int x, int y) {}`; `P { … }` | `declaration.type.class` with `parameters`; a constructor | `declaration.type.class.record{name, parameters: [declaration.parameter{type: int, name: x}, …], implements, members}` (javac `Flags.RECORD`; `parameters`, as Roslyn's record and primary-constructor `ParameterList` and javac's canonical constructor name them: the C# pass). A compact constructor is `declaration.member.constructor.compact` (javac `COMPACT_RECORD_CONSTRUCTOR`) | `{$path: 'declaration.type.class.record', name: 'P', parameters: […]}` | not taken: the JLS's `components` |
| O22 | `for (i = 0, j = 0; …; i++, j--)` | `content`, `updates` | `initializers: [...]` and `increments: [...]`, always lists, gated on Java (javac `JCForLoop{init, step}` are lists; Java has no comma operator). A declaring init, `for (int i = 0, j = 0; …)`, is one `declaration.variable` in `initializers` | `{…, initializers: [...], increments: [...]}` | — |
| O23 | `synchronized (l) { … }`; `yield v;`; `A::b`; `@A String`; `@interface A {}`; `requires transitive m;` | unclaimed | `statement.lock{value, statements}`, with `synchronized` its synonym (C#'s `lock`; the C# pass); `statement.break{expression: v}`, a break leaving its switch expression with a value, as rust's `break v` (`valued-blocks`; the C# pass); `expression.member_reference{object, name}` (lands on the rule-library branch, engine-api, at the user's direction, with Java's member reads; this plan only checks it); `type.annotated{attributes, type}`; `declaration.type.interface.annotation`; `clause.module.requires{name, transitive?, static?}`, with `.exports`, `.opens`, `.uses` and `.provides` (javac `JCSynchronized`, `JCYield`, `JCMemberReference`, `JCAnnotatedType`, `Flags.ANNOTATION`, `JCRequires`…) | `{$path: 'statement.break', expression: 'v'}` | not taken: `statement.synchronized`, `statement.yield` |

Not checked: whether a kind no path claims, once a flattened slot holds it, is a misfit `Fits` reports (`V.Unmapped` against the slot's default). If it isn't, O8–O10, O13 and O23 still stand, since today those kinds read raw.

### Mirror

The user's mirror ruling and census answers (2026-12-03; the bindings spec §3.5, the renames plan's § H) name this plan's `type` and `pattern` paths. The rows above and below use the names they were written with. The rule-library branch writes the third column (§ Names), and the renames PR leaves the fourth:

| row | written | the branch writes | the renames PR leaves | from |
|---|---|---|---|---|
| E7, J36's components, R6 | `pattern.binding`, `.constant` | `pattern.declaration.variable`, `.constant` (javac's `JCBindingPattern` holds a `JCVariableDecl`; Roslyn's `DeclarationPatternSyntax`) | the same | B4.7 |
| E8 | `type.operator.underlying` | `type.expression.unary.underlying` | the same | A |
| E3, G14 | `type.function` | `type.function` | `type.expression.function` | B4.1 |
| G8, O2, J6 | `type.union{types}` | `type.union{types}` | `type.expression.binary.logical.or{types}`; `type.union` is its alias | B4.2 |
| J26 | `type.intersection{types}` | `type.intersection{types}` | `type.expression.binary.logical.and{types}`; `type.intersection` is its alias | B4.2 |
| G15 | `type.object` | `type.object` | `type.expression.collection.object` | B4.4 |
| O10 | `type.interface` | `type.declaration.interface{members, extends}` (the user's pick). go/ast holds `InterfaceType` as a type expression, as it holds `StructType`. But it can't share `type.expression.collection.object` with the struct type, since `struct{}` and `interface{}` would read alike, and an interface declaration's body is the host construct with its content. Beneath `type`, a host `declaration.type.X` path drops its repeated `type` segment (the spec, §3.5) | the same | the user, 2026-12-03 |
| O10 | `type.map`; `type.channel` | `type.expression.collection.map`; `type.channel`, beneath the root | the same | A; B3 |
| J44, O16 | `type.array` | `type.array`, nested per `[]` as O16 rules | `type.expression.collection.list`. C#'s `int[,]` will add a gated `rank?` (CS2) | A |
| G44, J45 | `type.generic` | `type.generic` | `type.expression.instantiation` | A |
| O23 | `type.annotated` | `type.element.attributed` | the same | A |
| G16, G17 | `pattern.wildcard` | unchanged, beneath the root | the same | B3 |
| J36 | `pattern.struct` | `pattern.expression.call.construct` (H17 lands on the branch whole; J36 reads it) | the same | CS8 |
| Go's `*T` (no row; `pointer_type` claims `type.pointer` today) | `type.pointer` | `type.reference{type}`, today's plain reference: Go's `&x` is a plain `expression.reference` (Go's bindings line 129), and go/ast has one pointer kind. Rust's `*const T` stays `type.pointer`. Edit: line 146 becomes `(pointer_type) @type.reference`, `(pointer_type type: (_) @type)` | `type.expression.reference{type}`; rust's `type.pointer` becomes `.raw` | B4.5's reason, the user, 2026-12-03 |

## Global Constraints

- **Generated outputs are never hand-edited:**
  - `packages/*/src/*` and `packages/*/.sittir/*`;
  - `packages/*/grammar.bindings.ts`;
  - `rust/crates/sittir-*/src/*`;
  - `packages/types/src/vocabulary/augment.ts` and `features/index.ts`.

  Regenerate with `pnpm exec tsx packages/cli/src/cli.ts tool vocabulary-features --write && pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --write && pnpm run regen:all`. A new field rename needs the inventory, then gen, then the inventory again (a8b30a2).
- **Where an edit goes:**
  - a member rename is a capture in `packages/<g>/bindings.scm` on the upstream field, `(<node> <field>: (_) @<member>)`;
  - a flatten is a deeper capture, `(<node> <field>: (<container> <list field>: (_) @<member>))`, as rust line 222 does;
  - a path is the claim's capture;
  - a vocabulary path, member or flag is authored in the feature folder (under `packages/types/src/vocabulary/features/`) whose holder set is the languages whose reads hold it, among python, rust, typescript, Go, Java and C# (the spec's cut by holder set; E10). The base takes only a term every one of them holds. A term only Go or only Java holds goes in a feature that language composes, never in the base;
  - a grammar edit is member-level in `packages/<g>/grammar.sittir.ts`; a reauthor carries its cause and witnesses (`reauthored(…)`), as `generic_type` and `instanceof_expression` do.
- **No claim is placed** (the spec, §2.3). A kind that depends on where its node sits is an alias the grammar layer writes at that site (E1, J-label).
- **History and commits.** No stash, amend, rebase, revert or force-push. Never `--no-verify`. Commit by pathspec. Check in one call, then commit in a separate call.
- **Glossary, not comments.** No explanatory comments in `packages/{codegen,common,tools,types}/src`. Glossary edits go through `mcp__infigraph__doc_entry`, and a new exported declaration gets its entry in the same commit.
- **Naming.** No spec, plan, PR or task numbers in code, comments or docs, and no new jargon. Every new name is a row here.
- **Tooling.** Use `tsrs` for type checks. grep inside a Bash command is blocked: use Infigraph `search` (`regex=true`), or python.
- **API.** Every row is an API change. The rule-library PR's body lists them all, source → before → after. Some change existing reads, and the body says so first:
  - **E2 changes typescript's and Java's** (`statement.switch.value` holds the expression inside the parentheses);
  - **the renames-plan rows on the branch change typescript's, python's and rust's**, each in the grammars § Where each row lands names.
- **A failed gate stops the work.** Keep the failing state, with no revert, and report to sittir-design and sittir-brainstorm.
- **The PR.** No merge and no arming without the user's word. The rows go in the rule-library PR, whose owner is engine-api.

## Stop rules

Stop, keep the tree as it is, and send sittir-design (copy sittir-brainstorm) the file, the step and the output, when any of these happens:
1. Task 2's census differs from a row's Today, or a field a row's Edit names is missing from `packages/<g>/.sittir/src/node-types.json` (fields an inventory rename changed are read under their upstream name, as `result` at Go's line 12).
2. `Fits` reports an entry no row covers, or still reports one after its row.
3. A capture doesn't take: the member keeps its old name, the deeper pattern doesn't win over a general one, or an anchored pattern (`.`) or a negated field (`!name`) isn't supported by the bindings.
4. A grammar edit changes the parse of an upstream or local corpus entry beyond the row's own fields.
5. A generated hunk outside § Expected generated diff.
6. A validation pass count falls, or a ceiling would rise.
7. A row needs machinery the bindings don't have: a join, a split of one node into several, a value map, or a flag pushed from a holder to a child.
8. A reauthored or edited rule doesn't generate: a tree-sitter conflict, or a rule-cause diagnostic.
9. The sub-grammar check (`tool vocabulary-features --check`) reports an alias or a slot no row resolves.
10. A step's output differs from its Expected line.

## The rules

engine-api's census sorts the Go and Java gaps into five rules. Each row names its rule.
- **r1, a rename:** the member reads under its field's name, and the contract has another name for it. Go `expression.unary.operand` → `argument`.
- **r2, a container read as one member:** the contract's member is the container's list. A deeper capture flattens it. Go `body` → `statements`.
- **r3, grouped names:** go/ast holds several names in one node (E9).
- **r4, a member the contract lacks:** a gated member named by go/ast or javac (an API row), a flag, or a refinement. Go `tag`, Java `throws`.
- **r5, a member the path already spells:** the member goes (the renames plan's N26). Java's constructor `name` is not r5: it's the class's name, variable text the build needs, so it stays, gated on Java.

## § E: the ruled extensions (items 1–9, 2026-12-03)

| # | source | today → after | edit |
|---|---|---|---|
| E1 | `map[int]map[int]int{0: {1: 2}}`; `{1, 2}`; `{{0}: 2}` | the inner literal reads as its keyed element, or raw → `expression.collection.elided{elements: [element.pair{key: 1, value: 2}]}` ("elided" is the Go spec's word; go/ast `CompositeLit{Type: nil}`) | grammar: `literal_element`'s `literal_value` arm becomes `alias($.literal_value, $.elided_literal_value)`. The site decides, so no claim is placed. Bindings: `(elided_literal_value) @expression.collection.elided`, `(elided_literal_value elements: (literal_value_elements item: (_) @elements))`, and `(literal_element (_) @element)` |
| E2 | `switch {`; `switch x + 1 {`; ts `switch (x) {`; java `switch (x) {` | `value: Expression.Parenthesized`, required → `value?: Expression.Any`, in every language; typescript and Java read through the parentheses | the `Statement.Switch` interface. Ts: `(switch_statement value: (parenthesized_expression (_) @value))`. Java: `(switch_expression condition: (parenthesized_expression (_) @value))` |
| E3 | `func h() int`; `func g() (n int, err error)`; the same on methods, interface methods, function literals and function types | `returnType` → `results: [declaration.parameter]` on `declaration.function`, `declaration.member.method` and `.signature`, `expression.function` and `type.function`, gated on Go (go/ast `FuncType.Results`). `func h() int` reads `results: [declaration.parameter{type: int}]`, a nameless parameter, as the renames plan's Y6 reads rust's `fn(u8)`. `returnType` stays for the other languages | grammar: each `result` member's bare-type arm becomes `alias(field('type', $._simple_type), $.parameter_declaration)` on `function_declaration`, `method_declaration`, `method_elem`, `func_literal` and `function_type`. Bindings: lines 12, 18, 22 and 90 become `(<node> result: (parameter_declaration) @results)` and `(<node> result: (parameter_list elements: (parameter_list_elements item: (_) @results)))` |
| E4 | `func(xs ...int) {}` | the read throws → `expression.function{parameters: [declaration.parameter.variadic{name: xs, type: int}], …}` | the `Expression.Function` interface's `parameters` admits `Declaration.Parameter.Variadic`, as `Declaration.Function`'s does |
| E5 | `String[].class.getName()`; `int.class` | the type reads through into the expression slot, and the member's object is lost → `literal.class{type: type.array{element: String}}` (JLS §15.8.2). `literal` belongs to no level, so `type` is `V.Type.Any<G>`, and `expression.member.object` isn't widened | `(class_literal) @literal.class`, `(class_literal unannotated_type: (_) @type)`. A `Literal.Class` interface, gated on Java |
| E6 | `return switch (i) { case 1 -> "a"; default -> "b"; };` | `statement.switch` in an expression slot, which the contract refuses → the alias `expression.switch` → `statement.switch`, gated on Java's expressions feature, as rust's `expression.if` → `statement.if` | the alias in the owning feature, as rust's `Expression.If = gate.In<RustExpressions, V.Statement.If>`. Bindings unchanged (line 82) |
| E7 | `x instanceof String s`; `x instanceof final String s`; `case P(int c, int d) ->` | `declaration.variable` (`.constant`) and raw components → `pattern.binding{type, name}`, with `final` as `pattern.binding.constant` (javac `JCBindingPattern`). `instanceof.right` takes `V.Expression.AnyWithPattern<G>`: `Expression.Any`, `Type.Any` and `Pattern.Any`, gated on Java's pattern feature and off for typescript (javac `JCInstanceOf.pattern`). The record components read as patterns (R6) | bindings lines 158–159: `(type_pattern) @pattern.binding`, `((type_pattern final: "final") @pattern.binding.constant)`, `(type_pattern type: (_) @type name: (_) @name)`. The `AnyWith…` type joins the spec's §4.5 table, and the mirror amendment lands it |
| E8 | `interface { ~[]byte \| ~string }` | the tilde is lost (`type.array`) → `type.operator.underlying{type: type.array{element: byte}}` (the Go spec's `UnderlyingType`; go/ast `UnaryExpr{Op: TILDE}`) | `(negated_type) @type.operator.underlying`, `(negated_type type: (_) @type)` |
| E9 | `func f(a, b int)`; `[K, V any]`; `struct { X, Y int }`; `var a, b = 1, 2`; `const ( a = iota; b )` | `names` read where the contract has `name` → `names: [identifier]` on `declaration.parameter`, `declaration.type_parameter`, `declaration.member.field`, `declaration.variable` and `declaration.constant`, and `values` on the last two, always a list, as go/ast's (`Field.Names`, `ValueSpec{Names, Values}`). Both belong to a new feature, `IdentifierLists` (the Go spec's `IdentifierList`), which only Go composes (E10). `name` stays for the other languages. Several names and several declarators are features, and each language's contract knows which one replaces `name` (the user, 2026-12-04). `declaration.constant`'s `name` becomes optional in the base, `name?`, as the other four paths have it (an API row, with J9), because an augmentation can't vary a member's optionality by language (the spec, §4.4). The language's map says it instead, through its `$forms`: `name` is absent where the language composes a feature that replaces it (all five paths in Go; J9 and J12 in Java), and required where the language lacks such a feature and every claim reads it (rust's constants). Deriving that is the follow-up's (§ Where each row lands); until it lands, `name` is optional in every language's constant. `const ( a = iota; b )` reads `b` with no `values`, as go/ast leaves it | the interfaces; G4–G7, G9 and G10 |
| E10 | every Go, Java and C# source | `GoFeatures`, `JavaFeatures` and `CsharpFeatures` extend `ProbeAllFeatures`, every feature, so no gate tells these languages apart from each other or from the rest → each language composes the features its reads hold, and each term belongs to the feature its holder set names (the user, 2026-12-04; the spec's cut by holder set: "a sub-feature is the content of one feature that one holder set holds, and core content a grammar lacks moves into a feature the same way"). The proof is the feature guard (`packages/tools/src/portable/feature-guard.ts`) at 0 rows for Go and Java, as for python, rust and typescript. C#'s count is recorded as its ceiling, since no row here fixes C#'s reads. A guard row resolves one way. `claimed-not-composed`: where the language holds the whole feature, its composition takes it; where it holds part, the feature splits along the part it holds, as `DeclaratorLists` leaves `JavaScriptBindings`; where the language has no such construct (go/ast, the JLS, Roslyn), the claim is wrong (stop 10). `composed-not-claimed`: the composition drops the feature, or the feature splits the same way. A `$missing` type error is a `claimed-not-composed` row. The starting lists are the go, java and csharp columns of `docs/superpowers/notes/2026-11-05-portable-features-matrix.tsv` (go measured, java and csharp on paper). The new features: `IdentifierLists` (E9) for Go. `DeclaratorLists` (the JLS's `VariableDeclaratorList`, ECMAScript's `VariableDeclarationList`) takes `declarators` on `declaration.variable` from `JavaScriptBindings`, which extends it, so typescript's composition is unchanged. Its sub-feature `FieldDeclaratorLists` (the JLS's field and constant declarations, §8.3 and §9.3) owns `declarators` on `declaration.member.field` (J12) and `declaration.constant` (J9). Not checked: how many rows the guard gives each language at the start | `compositions.ts`; the feature folders `identifier-lists/`, `declarator-lists/` and `declarator-lists/field-declarator-lists/`; the guard test's `CEILINGS` (`packages/tools/tests/feature-guard.test.ts`) gain go 0, java 0 and csharp as measured |

## § G: Go

| # | path (rule) | source | today → after | edit |
|---|---|---|---|---|
| G1 | `declaration.function`, `.private`, `.public`, `.signature` (r2) | `func f() { g() }` | `body` → `statements` | the Go statement list, R1, at `(function_declaration body: …)` |
| G2 | `declaration.member.method`, `.private`, `.public` (r2, r1) | `func (r *T) M() {}` | `body` → `statements`; `receiver` reads the list → `receiver: declaration.parameter{name: r, type: *T}` | R1 at `body`; `(method_declaration receiver: (parameter_list elements: (parameter_list_elements item: (_) @receiver)))` in place of line 17. A variadic receiver is V2 |
| G3 | `expression.function` (r2) | `func() { g() }` | `body` → `statements` (unread today) | R1 at `(func_literal body: …)` |
| G4 | `declaration.parameter` (r3) | `func f(a, b int)` | E9 | `(parameter_declaration name: (_) @names)` |
| G5 | `declaration.type_parameter` (r3) | `[K, V any]` | E9 | `(type_parameter_declaration name: (_) @names)`; bounds are G8 |
| G6 | `declaration.member.field`, `.private`, `.public` (r3, r4, R3) | `X, Y int`; `*T`; `` X int `json:"x"` `` | `names`, `fieldDeclarationArm`, `tag` → `names`, `type` (an embedded field has no names, as go/ast's `Field{Names: nil}`), `tag?` (O3) | `(field_declaration name: (_) @names)`; `(field_declaration (field_declaration_arm type: (_) @type))`; `tag` stays as read once O3 adds it |
| G7 | `declaration.variable`, `.private`, `.public` (r3, R2) | `var a, b int = 1, 2`; `a, b := 1, 2` | `content`, `left`, `names`, `right` → `names`, `type`, `values` (E9), within O11's group | `(var_spec name: (_) @names)`; `(var_spec value: (expression_list expression: (_) @values))`; `(var_spec (var_spec_arm type: (_) @type))`; `(var_spec (var_spec_arm value: (expression_list expression: (_) @values)))`; `(short_var_declaration left: (expression_list expression: (_) @names))`; `(short_var_declaration right: (expression_list expression: (_) @values))` |
| G8 | `clause.bounds` (the spec's §3.2 rule) | `[T any]`; `[T int \| string]` | `bounds: [clause.bounds{types}]` → `bounds: [any]`; `bounds: [type.union{types: [int, string]}]` (a constraint's terms are a union; go/ast `BinaryExpr{Op: OR}`, read n-ary as the renames plan's C10 reads typescript's) | line 58 goes. `((type_constraint "\|") @type.union)`, `(type_constraint type: (_) @types)`; `(type_parameter_declaration type: (type_constraint . (_) @bounds .))` for one term, and `(type_parameter_declaration type: ((type_constraint "\|") @bounds))` for several. The same for `type_elem` in O2 |
| G9 | `declaration.constant`, `.private`, `.public` (r3) | `const a, b = 1, 2`; `const c int = 3` | `constSpecGroup`, `names`; `name` unread → `names`, `type`, `values` (E9) | `(const_spec name: (identifier) @names)` (the field also holds `,`); `(const_spec (const_spec_group type: (_) @type))`; `(const_spec (const_spec_group value: (expression_list expression: (_) @values)))` |
| G10 | `declaration` (O1) | `type Celsius float64` | the root `declaration` with `name`, `type`, `typeParameters` → `declaration.type.definition{name, typeParameters?, value}` | line 35 becomes `(type_spec) @declaration.type.definition`, with `(type_spec type: (_) @value)` under it. The struct and interface claims (lines 36–41) stay deeper |
| G11 | `declaration.type.type_alias`, `.private`, `.public` (r1) | `type A = B` | `type` → `value` | `(type_alias type: (_) @value)` |
| G12 | `declaration.type.struct`, `.private`, `.public` (r2) | `type P struct { X int }` | `type` → `fields` | `(type_spec type: (struct_type field_declaration_list: (field_declaration_list (field_declaration_list_group (field_declarations item: (_) @fields)))))`. Task 2 reads the group's exact children |
| G13 | `declaration.type.interface` (r2, O2) | `type I interface { M(); io.Reader }` | `type`; `members` unread → `members`, `extends` | `(type_spec type: (interface_type (interface_type_group (interface_elems item: (method_elem) @members))))`; `… item: (type_elem) @extends`, and `type_elem` as G8 |
| G14 | `type.function` | `func(int) (string, error)` | `result` → `results` (E3) | E3 |
| G15 | `type.object` (r2) | `struct { X int }` | `fieldDeclarationList` → `members` | `(struct_type field_declaration_list: (field_declaration_list … (field_declarations item: (_) @members)))`, as G12 |
| G16 | `statement.import` (r2), `clause.import` | `import "fmt"`; `import ( "fmt"; f "os"; . "x"; _ "y" )` | `content`; the spec reads `name`, `path` on `clause.import`, which declares no members → `statement.import{names: ["fmt", clause.import.alias{name: "os", rename: f}, clause.import.wildcard{path: "x"}, clause.import.alias{name: "y", rename: _}]}`, as Python's `import a, b as c` (go/ast `GenDecl.Specs`). A spec without a name is transparent | `(import_declaration (import_spec) @names)`, `(import_declaration (import_spec_list (import_spec_list_group (import_specs item: (_) @names))))`; line 52 becomes `((import_spec !name path: (_) @element))`; `(import_spec name: (blank_identifier)) @clause.import.alias`. `names` admits `Literal.String` under Go, as the wildcard's `path` does |
| G17 | `clause.import.alias` (r1) | `import f "os"` | `path`; `rename` unread → `name: "os"`, `rename: f` | `(import_spec name: (_) @rename path: (_) @name)`. `name` admits `Literal.String` under Go. `_`'s rename is `pattern.wildcard` (line 143), which the slot admits under Go |
| G18 | `clause.import.wildcard.path` (census (b)) | `` import . `fmt` `` | `literal.string.raw` doesn't fit → the slot admits `V.Literal.String.Raw<G>` beside `Literal.String` | the wildcard interface (f3c3a07df's) |
| G19 | `clause.case.switch` (r2, O4) | `case 1, 2: f()`; `case int, string:` | `statementList`, `types`; `value` unread → `clause.case.switch{labels, statements}`, a value label per expression or type | grammar: each item of `expression_case`'s value list and `type_case`'s type list becomes `alias(<item>, $.constant_case_label)` (javac's `JCConstantCaseLabel`; Roslyn and javac hold a node per label, which tree-sitter-go doesn't: `misreads-valid-syntax`). Bindings: `(expression_case) @clause.case.switch`, `(type_case) @clause.case.switch`, `(constant_case_label) @clause.case.label.value`, `(constant_case_label (_) @value)`, `(expression_case (expression_list (constant_case_label) @labels))` and the same for `type_case`; R1 at `statement_list` |
| G20 | `clause.case.default` (r2) | `default: f()` | `statementList` → `clause.case.switch{labels: [clause.case.label.default], statements}` | grammar: `default_case`'s `default` token becomes `alias('default', $.default_case_label)`. Bindings: `(default_case) @clause.case.switch`, `(default_case_label) @clause.case.label.default`, `(default_case (default_case_label) @labels)`; R1 |
| G21 | `statement.switch` (r1, r4, E2, O5) | `switch v := f(); v { … }`; `switch x := y.(type) { … }` | `alias`, `elements`, `initializer`; `cases` unread → `cases`, `value?`, `initializer?` (go/ast `SwitchStmt.Init`; the member `statement.loop.counted` already names, here gated on Go); the type switch is O5 | `(expression_switch_statement elements: (_) @cases)`, the same on `type_switch_statement`; line 69 becomes `(type_switch_statement) @statement.switch.type`, with `alias: (expression_list expression: (_) @name)` |
| G22 | `statement.if` (r2, r4, the renames plan's C1) | `if v := f(); v > 0 { … } else if … else { … }` | `consequence`, `initializer` → `statements`, `initializer?` (go/ast `IfStmt.Init`, gated on Go), `alternative: [statement]` (C1; go/ast `IfStmt.Else`) | R1 at `consequence`; `(if_statement alternative: (block …R1… @alternative))`, `(if_statement alternative: (if_statement) @alternative)` in place of line 64 |
| G23 | `statement.block` (r2) | `{ f() }` | `statementList` → `statements` | R1 at `(block statement_list: …)` itself |
| G24 | `statement.loop` (r2) | `for { … }`; `for x < 10 { … }` | `body`, `content` → `statement.loop{statements}`; `for cond {}` is `statement.loop.while{condition, statements}` (the Go spec's "for statement with single condition"; javac and tsc name the while loop) | grammar: the `for_statement` arm holding a bare `_expression` takes `field('condition', …)`. Bindings: `(for_statement condition: (_) @condition) @statement.loop.while`; R1 at `body` |
| G25 | `statement.loop.counted` (r1, r2) | `for i := 0; i < n; i++ { … }` | `body`, `content`; `condition`, `initializer` unread → `initializer`, `condition`, `increment`, `statements` | `(for_statement (for_clause initializer: (_) @initializer))`, `condition: (_) @condition`, `update: (_) @increment`; R1 at `body` |
| G26 | `statement.loop.for_each` (r2, O7) | `for k, v := range m { … }` | `body`, `content` → `key?`, `value?`, `define`, `iterable`, `statements` (O7) | `(for_statement (range_clause right: (_) @iterable))`; `(for_statement (range_clause (receive_statement_group left: (expression_list . (_) @key))))` and `(… left: (expression_list (_) . (_) @value .))`; `":=" @define` on the clause. Task 2 reads where the `:=` token sits |
| G27 | `statement.labeled` (r1) | `L: for { … }` | `statement` → `body` | `(labeled_statement statement: (_) @body)` |
| G28 | `statement.return` (r1, O6) | `return a, b` | `expressionList` → `values` | `(return_statement expression_list: (expression_list expression: (_) @values))` |
| G29 | `expression.assignment` and `.compound.*` (O6) | `a, b = b, a`; `a += 1` | `operator`, a list in `left`/`right` → the plain form pins `=` and reads `targets`, `values`; the compound forms read `left`, `right` | line 130 becomes `(assignment_statement operator: "=") @expression.assignment`, with `left: (expression_list expression: (_) @targets)` and `right: … @values`. The compound claims add `left: (expression_list . (_) @left .)` and the same for `right` |
| G30 | `expression.call`, `expression.call.member` (r2) | `f(x)`; `make([]int, n)` | `content` → `function`, `arguments`, `typeArguments` | `(call_expression (call_expression_arm2 function: (_) @function arguments: (argument_list elements: (argument_list_elements (_) @arguments))))`; arm 1 (`make`, `new`) the same through `special_argument_list`. The arguments slot takes `V.Expression.AnyWithType<G>` (the spec's §4.5) |
| G31 | `expression.cast` (r1) | `x.(T)` | `operand`, `type` → `expression`, `type` (Task 2 reads which `expression.cast` refinement declares `type`; a root that lacks it is an r4 row) | `(type_assertion_expression operand: (_) @expression)` |
| G32 | `expression.cast.conversion` (r1, the renames plan's E1) | `T(x,)` | `operand`, `trailingComma`; `expression` unread → `expression`, `type`; the comma is a preference (already `preference('blank')`) | `(type_conversion_expression operand: (_) @expression)`; `trailing_comma` captured `@dropped` with a reason, as E1 |
| G33 | `expression.instantiation` (r1) | `f[int, string]` | `type`, `types` → `function`, `typeArguments` | `(type_instantiation_expression type: (_) @function)`, `(type_instantiation_expression (types item: (_) @typeArguments))` |
| G34 | `expression.collection.list`, `.map` (r2, r4) | `[]int{1, 2}`; `map[string]int{"a": 1}` | `body`, `type` → `elements`, `type?` (go/ast `CompositeLit.Type`; an API row on the family, gated on Go and Java, J24) | `(composite_literal body: (literal_value elements: (literal_value_elements item: (_) @elements)))` |
| G35 | `expression.collection.struct` (r1, r2) | `P{X: 1}` | `body`, `type`; `fields`, `name` unread → `name`, `fields` | `(composite_literal type: (_) @name)` under the struct claims; `body` → `@fields` as G34 |
| G36 | `expression.member` (r1) | `a.b` | `field`, `operand` → `property`, `object` | `(selector_expression operand: (_) @object field: (_) @property)` |
| G37 | `expression.subscript` (r1) | `a[i]` | `operand` → `object` | `(index_expression operand: (_) @object)` |
| G38 | `expression.slice` (r1, O12) | `a[1:2:3]` | `operand`, `end`, `capacity` → `object`, `stop`, `capacity` | `(slice_expression operand: (_) @object end: (_) @stop)` |
| G39 | `expression.unary`, its refinements, `expression.reference` (r1, O8) | `-x`, `&x`, `<-ch` | `operand`, `operator` → `argument`; `<-` is O8's `expression.unary.receive` | `(unary_expression operand: (_) @argument)`; line 123's root claim pins no operator once every operator has a refinement |
| G40 | `expression.update.increment`, `.decrement` (r1) | `i++` | `expression` → `argument` | `(inc_statement expression: (_) @argument)`, `dec_statement` the same |
| G41 | `file` (r2, R4, O13) | `package main; import "fmt"; func main() {}` | `elements`, `topLevelDeclaration` → `package?`, `statements` | R4 |
| G42 | `identifier.qualified` (r1) | `pkg.T` | `package` → `qualifier` | `(qualified_type package: (_) @qualifier)` |
| G43 | `literal.string.multiline` (r1) | `` `a\nb` `` | `rawStringLiteralContent` → `elements` | `(raw_string_literal (raw_string_literal_content) @elements)` |
| G44 | `type.generic` (the renames plan's U2) | `List[int]` | `type` → `name` | `(generic_type type: (_) @name)` |
| G45 | `iota` | `const ( a = iota )` | unclaimed → `identifier`, as the predeclared type names (114d0e569: go/ast reads predeclared names as identifiers) | `(iota) @identifier` |
| G46 | `declaration.type.list` (O11; a new kind, an API row gated on Go) | `type A int`; `type ( A int; B = C )` | `type_declaration` reads raw (§ K) → `declaration.type.list{declarators: [declaration.type.definition{name: A, value: int}, declaration.type.type_alias{name: B, value: C}]}`. `declarators` admits the definition, alias, struct and interface kinds and their visibilities, never the list itself. Visibility stays on each declarator (G10–G13), as go/ast keeps it on each name | `(type_declaration) @declaration.type.list`; `(type_declaration (type_spec) @declarators)`; `(type_declaration (type_alias) @declarators)`; `(type_declaration (type_declaration_arm (type_declaration_group elements: (type_declaration_elements item: (_) @declarators))))`. Task 2 reads the group's exact children, as G12. Which form render picks for one declarator, `type A int` or `type ( A int )`, is not checked, as for O11's var and const |

## § J: Java

| # | path (rule) | source | today → after | edit |
|---|---|---|---|---|
| J1 | `attribute` (r1; the renames plan's Y7) | `@A(x = 1)` | `name`, `arguments` → `path`, `arguments` | `(annotation name: (_) @path)`, `(marker_annotation name: (_) @path)` |
| J2 | `clause.bounds` (the spec's §3.2 rule) | `<T extends A & B>` | `bounds: [clause.bounds{types}]` → `bounds: [A, B]` (javac `TypeParameter.bounds`) | line 68 goes; line 42 becomes `(type_parameter bounds: (type_bound type: (_) @bounds))` |
| J3 | `clause.extends` (r2) | `class A extends B` | `extends: [clause.extends{type}]` → `extends: [B]`, as a8b30a2 placed `implements` | line 62 goes; line 10 becomes `(class_declaration superclass: (superclass type: (_) @extends))` |
| J4 | `clause.extends.type` (r2) | `interface I extends A, B` | `typeList`; `types` unread → `extends: [A, B]` on the interface | line 63 goes; `(interface_declaration extends_interfaces: (extends_interfaces type_list: (type_list type: (_) @extends)))` |
| J5 | `clause.case.switch`, `clause.case.match`, `clause.case.default` (O17, O4, R5) | see O17 | `switchLabels`, `switchLabel`, `content`; `value`, `pattern` unread → O17 | grammar: each item of `switch_label_arm`'s expression list becomes `alias(<item>, $.constant_case_label)`, as G19. Bindings: lines 64–65 become `(switch_block_statement_group) @clause.case.switch` and `(switch_rule) @clause.case.switch.rule`; `(constant_case_label) @clause.case.label.value`, `(constant_case_label (_) @value)`; `((switch_label_arm (pattern)) @clause.case.label.pattern)`, `(switch_label_arm (pattern) @pattern)`, `(switch_label_arm (guard expression: (_) @guard))`; `((switch_label "default") @clause.case.label.default)`. Each case gathers every label beneath its `switch_label`s into `@labels`. A rule's body: `(switch_rule (block statements: (_) @statements))`, `(switch_rule (expression_statement expression: (_) @body))`, `(switch_rule (throw_statement) @statements)`. Task 2 reads the nesting |
| J6 | `clause.catch` (r1, r2) | `catch (final A \| B e) { … }` | `body`, `catchFormalParameter` → `name`, `type`, `statements`; a multi-catch type is `type.union{types}` (javac `JCTypeUnion`); `final` is O15 | `(catch_clause body: (block statements: (_) @statements))`; `(catch_clause catch_formal_parameter: (catch_formal_parameter name: (_) @name))`; `catch_type` as G8, `\|` pinning `type.union` |
| J7 | `clause.finally` (the renames plan's C2) | `try { … } finally { … }` | `block` → the clause goes; `statement.try{finalizer: [statement]}` | line 61 goes; `(try_statement_finally (finally_clause block: (block statements: (_) @finalizer)))` |
| J8 | `clause.resource`, `.item`, `statement.resource` (O18) | `try (var r = open()) { … } catch (E e) { … }` | `resources`, `content`, `body`, `catchClauses`, `finallyClause` → O18 | lines 66 and 67 go; line 91 stays; `(try_with_resources_statement resources: (resource_specification (resources … (_) @resources)))`, `(try_with_resources_statement body: (block statements: (_) @statements))`, `(try_with_resources_statement (catch_clause) @handlers)`, `(try_with_resources_statement finally_clause: (finally_clause block: (block statements: (_) @finalizer)))`; `resource_arm` (R7) is a `declaration.variable` |
| J9 | `declaration.constant`, `.private`, `.public` (r4) | `int A = 1, B = 2;` in an interface | `declarators`, `modifiers`; `name` unread → `declaration.constant{type, declarators: [declaration.variable{name, value}]}`, as typescript reads a declaration list. javac splits it into one variable per name; bindings can't split (stop 7). `declarators` on `declaration.constant` is an API row, a member of `FieldDeclaratorLists` (E10), which Java composes. `name` becomes optional there (E9), so a Java constant leaves no required member unread; the follow-up makes it absent in Java's map, since `FieldDeclaratorLists` replaces it | `(constant_declaration declarator: (_) @declarators)`, `(variable_declarator) @declaration.variable` |
| J10 | `declaration.member.constructor`, its visibilities (r2, r4) | `public C(int x) throws E { super(x); }` | `body`, `modifiers`, `name`, `throws` → `statements` (the `super(x)` call first, as javac's `stats`), `name` (stays, gated on Java: the class's name, variable text the build needs), `thrown` (O19), flags (O15) | `(constructor_declaration body: (constructor_body statements: (_) @statements))`, `(constructor_body explicit_constructor_invocation: (_) @statements)`; `compact_constructor_declaration` is O21 |
| J11 | `declaration.member.enum_member` (O20) | `A(1) { … }` | `arguments`, `body`, `modifiers` → `arguments`, `members`, `attributes` | `(enum_constant arguments: (argument_list expression: (_) @arguments))`, `(enum_constant body: (class_body class_body_declarations: (_) @members))` |
| J12 | `declaration.member.field` and its visibilities (r4) | `private int a = 1, b;` | `declarators` → `declarators: [declaration.variable{name, value?}]`, an API row on the field, a member of `FieldDeclaratorLists` (E10; J9's reason). The follow-up makes the field's `name` absent in Java's map | `(field_declaration declarator: (_) @declarators)` |
| J13 | `declaration.member.method`, its visibilities, `.signature`, `.signature.abstract` (r2, r4, O15, O16, O19) | `@A public int[] f() throws E { … }` | `annotations`, `body`, `dimensions`, `throws` → `attributes`, `statements`, O16, `thrown` | `(method_declaration body: (block statements: (_) @statements))`; `(method_declaration annotations: (_) @attributes)` |
| J14 | `declaration.member.static_block` (r2) | `static { … }` | `block`; `statements` unread → `statements` | `(static_initializer block: (block statements: (_) @statements))` |
| J15 | `declaration.module` (r2, O23) | `open module m { requires a; }` | `annotations`, `body` → `attributes`, `statements` holding O23's directives | `(module_declaration body: (module_body module_directives: (_) @statements))` |
| J16 | `declaration.parameter`, `.variadic`, `.receiver` (r1, O15, O16) | `final int x`; `String... xs`; `@A C this` | `dimensions`, `modifiers`, `annotations`, `unannotatedType`, `variableDeclarator`, `identifiers` → `type`, `name`, `attributes`, `.constant` (O15), O16 | `(spread_parameter unannotated_type: (_) @type)`, `(spread_parameter variable_declarator: (variable_declarator name: (_) @name))`, `(receiver_parameter unannotated_type: (_) @type)`; the receiver's qualifier identifiers are read by Task 2 into `name` |
| J17 | `declaration.type.class` (r2, O15, O19, O21) | `public sealed class A permits B { … }` | `body`, `modifiers`, `parameters`, `permits`; `members` unread → `members`, flags, `permitting`; the record is O21 | `(class_declaration body: (class_body class_body_declarations: (_) @members))` |
| J18 | `declaration.type.enum` and its visibilities (r2, r4) | `enum E implements I { A, B; void f() {} }` | `body`, `interfaces`, `modifiers`; `members` unread → `members` (the constants, then the body's declarations), `implements` (an API row on the enum, gated on Java; javac `implementing`) | `(enum_declaration body: (enum_body (enum_constants item: (_) @members)))`, `(… (enum_body_declarations class_body_declarations: (_) @members))`, `(enum_declaration interfaces: (super_interfaces type_list: (type_list type: (_) @implements)))` |
| J19 | `declaration.type.interface` (r2, J4) | `interface I extends A { void f(); }` | `body`, `extendsInterfaces`, `modifiers`, `permits`; `members` unread → `members`, `extends`, `permitting` | `(interface_declaration body: (interface_body elements: (_) @members))` |
| J20 | `declaration.type_parameter` (r1) | `<@A T extends B>` | `annotations`, `typeIdentifier` → `attributes`, `name` | `(type_parameter (type_identifier) @name)`, `(type_parameter annotations: (_) @attributes)` |
| J21 | `declaration.variable`, `.constant` (O15) | `@A final int x = 1;` | `modifiers` → `attributes`; `final` stays the refinement (line 40) | the modifiers recipe (O15) |
| J22 | `expression.assignment` (r1) | `a = b` | `operator` → pinned | line 142 becomes `(assignment_expression operator: "=") @expression.assignment` |
| J23 | `expression.call`, `.member` (r2; a reauthor) | `a.b(x)`; `a.<T>b()`; `super.b()` | `content`; `function` unread → `expression.call{function: expression.member{object: a, property: b}, arguments: [x], typeArguments?}` (javac `JCMethodInvocation{meth: JCFieldAccess}`) | grammar: `method_invocation`'s `object '.' name` members are reauthored as an aliased `field_access` (`misreads-valid-syntax`: tree-sitter flattens what javac nests), with `type_arguments` left on the call. Bindings: `(method_invocation (field_access) @function)`, `(method_invocation name: (_) @function)` for a bare call, `(method_invocation arguments: (argument_list expression: (_) @arguments))` |
| J24 | `expression.call.construct` (r1, r4) | `new @A T<>(x) { … }`; `o.new I()` | `annotations`, `classBody`, `content`, `type`; `function` unread → `function`, `arguments`, `members` (an API row: an anonymous class's body, javac `JCNewClass.def`), `attributes`; the qualified form's object is R7 | `(unqualified_object_creation_expression type: (_) @function)`, `(… (class_body class_body_declarations: (_) @members))` |
| J25 | `expression.call.template` (r1) | `` STR."a \{b}" `` | `templateArgument`, `templateProcessor` → `arguments`, `function`, as typescript's tagged template | `(template_expression template_processor: (_) @function template_argument: (_) @arguments)` |
| J26 | `expression.cast` (r1, R7) | `(A & B) x`; `(T) () -> 1` | `castExpressionArm`, `types`, `value`; `expression` unread → `type` (an intersection reads `type.intersection{types}`, the renames plan's C10), `expression` | `(cast_expression value: (_) @expression)`; `((cast_expression "&") …)` pins the intersection as G8 pins a union; `(cast_expression (cast_expression_arm type: (_) @type value: (_) @expression))` |
| J27 | `expression.collection.list` (r2, O16) | `new int[]{1, 2}`; `{1, 2}`; `new int[3][4]` | `annotations`, `content`, `type`, `variableInitializers` → `type?` (G34), `elements`, `lengths` (O16), `attributes` | `(array_initializer (variable_initializers item: (_) @elements))`; `(array_creation_expression (array_creation_expression_arm2 value: (array_initializer …) ))` through to `@elements` |
| J28 | `expression.member` (r1) | `a.b` | `field` → `property` | `(field_access field: (_) @property)` |
| J29 | `expression.subscript` (r1) | `a[i]` | `array` → `object` | `(array_access array: (_) @object)` |
| J30 | `expression.unary.*`, `expression.update.*` (r1) | `-x`; `++i`; `i--` | `operand`, `expression` → `argument`; the prefix form is the flag `prefix` (the contract's), not the path `expression.update.prefix` | `(unary_expression operand: (_) @argument)`; lines 136–141 keep the increment and decrement claims, and the prefix node captures `@prefix` as typescript's update expression does (Task 2 reads typescript's line) |
| J31 | `file` (r1, O13) | `package a; import b; class C {}` | `toplevelStatements` → `statements`, `package?` | `(program toplevel_statements: (_) @statements)` |
| J32 | `identifier.qualified` (r1, O23) | `a.b.C`; `a.@A B` | `scope`, `annotations` → `qualifier`; an annotated part is O23's `type.annotated` | `(scoped_identifier scope: (_) @qualifier)` |
| J33 | `literal.number.float` (R7) | `1.5e3` | `content` (a raw arm) → the literal's text | claim each `decimal_floating_point_literal_arm*` `@literal.number.float`, or read the supertype as text (Task 2 picks the one `node-model.json5` allows) |
| J34 | `modifier` (O15) | `public static final` | `modifier{elements}` → flags, refinements and `attributes` on the holder | line 177 goes; the modifiers recipe (O15) on every holder with a `modifiers` field |
| J35 | `pattern` | `case Circle c ->` | `pattern{content}`, which declares no members → transparent | line 156 becomes `(pattern (_) @element)` |
| J36 | `pattern.struct`, `pattern.struct.field` (r2, R6) | `P(int c, Q(var d))` | `content`, `recordPatternBody`; `fields`, `name` unread → `pattern.expression.call.construct{type: P, arguments: [pattern.declaration.variable{type: int, name: c}, pattern.expression.call.construct{…}]}` (javac `JCRecordPattern{deconstructor, nested}`; the C# pass's CS8; H17 lands on the branch). The component claim goes | line 157 becomes `(record_pattern) @pattern.expression.call.construct`; `(record_pattern (_) @type record_pattern_body: (record_pattern_body element: (_) @arguments))`; line 160 goes |
| J37 | `statement.assert` (R7; the renames plan's N5) | `assert x > 0 : "m";` | `content` → `condition`, `message?` | `(assert_statement (assert_statement_arm condition: (_) @condition message: (_) @message))` |
| J38 | `statement.if` (r2, the renames plan's C1) | `if (c) { a(); } else b();` | `consequence` → `statements`, `alternative: [statement]` | as typescript's lines 202–203: `(if_statement consequence: (block statements: (_) @statements))`, `(if_statement consequence: (_) @statements)`; the alternative the same way into `@alternative` |
| J39 | `statement.labeled`, `statement.break`, `statement.continue` (r1; Java's labels) | `l: for (;;) { break l; }` | `identifier`, `statement`; `label` reads a plain `identifier`, which `Identifier.Label` refuses → `label: identifier.label`, `body` | grammar (the follow-up's: § Where each row lands): the label `identifier` of `labeled_statement`, `break_statement` and `continue_statement` is `alias($.identifier, $.label_name)`, tree-sitter-go's word, so the site decides. Bindings: `(label_name) @identifier.label` (the follow-up's); `(labeled_statement identifier: (_) @label)` and `(labeled_statement statement: (_) @body)` (in place), so `label` is read on the branch. Until the alias lands, `label` holds a plain `identifier`, which `Identifier.Label` refuses: a misfit the ratchet keeps. The alias-identity branch types label members `V.Identifier<G> \| V.Identifier.Label<G>`, which may clear this misfit at rebase, when both branches meet (not checked) |
| J40 | `statement.loop.counted` (r1, r2, O22) | `for (int i = 0; i < n; i++) { … }` | `body`, `content`, `updates`; `initializer` unread → `initializers`, `condition`, `increments`, `statements` | `(for_statement init: (_) @initializers)`, `(for_statement (for_statement_arm init: (_) @initializers))`, `(for_statement update: (_) @increments)`; the body as J38 |
| J41 | `statement.loop.do_while`, `.while` (r2) | `while (c) { … }` | `body` → `statements` | as J38 |
| J42 | `statement.loop.for_each` (r2; a reauthor; the renames plan's N23 and C4) | `for (final String s : xs) { … }` | `body`, `dimensions`, `modifiers`, `name`, `type`, `value` → `target: declaration.variable.constant{type: String, name: s}`, `iterable: xs`, `statements` (javac `JCEnhancedForLoop{var: JCVariableDecl}`) | grammar: `enhanced_for_statement`'s modifiers, type, name and dimensions members are reauthored as an aliased `enhanced_for_variable` (`misreads-valid-syntax`: javac nests a variable). Bindings: `(enhanced_for_variable) @declaration.variable`, `((enhanced_for_variable (modifiers "final")) @declaration.variable.constant)`, `(enhanced_for_statement (enhanced_for_variable) @target value: (_) @iterable)` |
| J43 | `statement.switch` (r1, E2) | `switch (x) { … }` | `body`, `condition` → `cases`, `value` | `(switch_expression body: (switch_block (_) @cases))`; E2 |
| J44 | `type.array` (O16) | `int[][]` | `dimensions` → O16 | O16 |
| J45 | `type.generic` (r1; the renames plan's U2) | `List<String>` | `content` → `name`, `typeArguments` | `(generic_type (_) @name type_arguments: (type_arguments (_) @typeArguments))` |

## § V: Go's variadic variance (grammar patches)

Each patch removes syntax tree-sitter-go accepts and the Go compiler rejects: a `reauthored('accepts-invalid-syntax', <witnesses>, …)` of the parameter list at that site, as the census tags it (b). A local corpus entry records the compiler's refusal. Not checked: whether `copy` can derive the variant lists from `parameter_list` without a whole-rule rewrite. If it can't, stop 8.
- **V1, a variadic result:** `func h() (...int)`. Result lists admit no `variadic_parameter_declaration`.
- **V2, a variadic receiver:** `func (r ...T) m() {}`. The receiver list admits no variadic parameter.
- **V3, a variadic parameter before the last:** `func f(a ...int, b int)`. A parameter list admits a variadic parameter only last.

## § R: raw arms

Each of these lifted or upstream arms reads raw today. Its fields are captured through to the holder.

| # | arm | edit |
|---|---|---|
| R1 | Go's statement list: `block` → `statement_list` → `statement_list_arm` → `statements`/`statement_list_group` | the recipe for each holder field `F` that holds a block: `(<holder> F: (block statement_list: (statement_list (statement_list_arm (statements item: (_) @statements)))))`, plus `(… (statement_list_arm (statement_list_group (empty_labeled_statement) @statements)))` and `(… (statement_list (empty_labeled_statement) @statements))`. `(empty_labeled_statement) @statement.labeled` (O14). Task 2 reads the exact chain from `node-types.json` |
| R2 | Go `var_spec_arm` | G7 |
| R3 | Go `field_declaration_arm` | G6 |
| R4 | Go `source_file_arm1`, `source_file_arm2` | `(source_file (source_file_arm1 (_) @statements))`, `(source_file (source_file_arm2 [(function_declaration) (method_declaration) (import_declaration)] @statements))`, `(source_file (source_file_arm2 (package_clause (package_identifier) @package)))`. `terminator` is captured `@dropped` with a reason (the layout preference `source_file_text`) |
| R5 | Java `switch_label_arm` | J5 |
| R6 | Java `record_pattern_component_arm` | grammar: `record_pattern_component`'s arm is aliased `type_pattern` (JLS: a component pattern is a pattern), so it reads `pattern.binding` (E7); `record_pattern_component` is transparent |
| R7 | Java `method_invocation_arm`, `object_creation_expression_arm`, `cast_expression_arm`, `assert_statement_arm`, `for_statement_arm`, `resource_arm`, `decimal_floating_point_literal_arm*` | J23, J24, J26, J37, J40, J8 and J33. The qualified creation `o.new I()` reads `object: o` on `expression.call.construct` (javac `JCNewClass.encl`), an API row gated on Java |

## § K: kinds no path claims

A flattened slot (R1, J15, J38) holds kinds that read raw today: Go's `go_statement`, `defer_statement`, `select_statement`, `goto_statement`, `fallthrough_statement`, `send_statement`, `var_declaration`, `const_declaration`, `type_declaration`, `channel_type`, `map_type` and `interface_type` as a type; Java's `synchronized_statement` (`statement.lock`), `yield_statement` (`statement.break`), `method_reference`, `annotated_type`, `annotation_type_declaration`, `package_declaration` and the five module directives. O8–O11, O13 and O23 name their paths: `type_declaration` is `declaration.type.list` (G46). Each claim follows its O row's read.

## Expected generated diff

- `packages/go/**` and `packages/java/**`: `src/*`, `.sittir/*` and `grammar.bindings.ts`;
- `packages/types/src/vocabulary/augment.ts` and `features/index.ts`;
- typescript's `src/portable/*`: E2's switch read;
- the renames-plan rows on the branch: `packages/{typescript,python,rust}/**` and their native crates, at those rows' kinds and at the parse-tree fields of their grammar edits.

The follow-up's Task 1 adds `reads` to every grammar's `src/portable/map.ts`.

Anything else is stop 5.

## Tasks

### Task 1: `Fits` checks every member, tests first

**The follow-up PR** (tooling; § Where each row lands), on master after the renames PR.

**Files:** `packages/types/src/vocabulary/map.ts` (`GrammarMap`, `Fits`); `packages/codegen/src/emitters/overlays/portable/grammar-map.ts` (`emitGrammarMap`); `packages/types/tests/vocabulary-consumers.test-d.ts`; `packages/codegen/src/emitters/overlays/portable/__tests__/grammar-map.test.ts`.

**Today:** `Fits` walks `G['overrides']` only. `mapSlots` drops a read slot the path's contract lacks (its `slotted` filter), so the map never shows it. A path with no override is never checked, and nothing compares a required contract member with what is read.

- [ ] **Step 1: Write the failing tests.** In `vocabulary-consumers.test-d.ts`, three fixture maps over one contract path:
  - one whose `reads` names a member the contract lacks: `// @ts-expect-error` on `Assert<Fits<…>>`;
  - one whose `reads` leaves out a member every form of the contract requires: `// @ts-expect-error`;
  - one that matches: `Assert<Fits<…>>` holds.

  In `grammar-map.test.ts`, a case asserting that `emitGrammarMap` writes `reads` for a path with no override, holding a slot its contract lacks.
- [ ] **Step 2: Run** `pnpm run type-check:tests` and `pnpm exec vitest run packages/codegen/src/emitters/overlays/portable/__tests__/grammar-map.test.ts`. Expected: the two `@ts-expect-error` lines are unused (TS2578), and the emitter case fails.
- [ ] **Step 3: Implement.**
  - `GrammarMap` gains `readonly reads: { readonly [path: string]: string }`, and `Contract` sets it `{}`.
  - `emitGrammarMap` writes `readonly reads: { readonly '<path>': '<m>' | … }` for every path the build table holds arms for. The members are every arm's `slots`, `readOnly`, `content` and `sole` route names, without `$` members: the census's own measure. They are taken before `mapSlots`' `slotted` filter.
  - `Fits` gains two checks over `G['reads']`:
    - a member not in `keyof Defaults<G>[P]` is `Misfit<P, M>`;
    - a member every union member of `Defaults<G>[P]` requires (no `$` member, and not one `G['decided']` decides for `P`) that `G['reads'][P]` lacks is `Misfit<P, M>`.

    A path not in `Defaults<G>` is `Misfit<P, '$path'>`.
- [ ] **Step 4: Run** Step 2's commands. Expected: both pass.
- [ ] **Step 5: Regenerate** (the Global Constraints command), then type-check each grammar package with `tsrs --noEmit --noErrorTruncation`. Expected:
  - typescript and rust: no misfit;
  - python: none (the renames plan's N9, N26 and C3 resolved its three);
  - go and java: only the follow-up's rows (J39's label, and any row moved here).

  A typescript, rust or python misfit is stop 2.
- [ ] **Step 6: Commit** (`feat(types): Fits checks every member a path reads and every member it requires`).

### Task 2: Census at the base

- [ ] **Step 1:** Record the branch's misfit ratchet lists for Go and Java in the plan's Status, and map each entry to its row (§ E, § G, § J, § R, § K). An entry with no row is stop 2. A row with no entry gets its Today reread.
- [ ] **Step 2:** For every Edit, confirm the fields it names in `node-types.json` (stop 1), and read the chains the rows leave to this step: G12's group, R1's statement list, J16's receiver qualifier, J30's typescript prefix line and J33's float arms. For C1, record the path rust's `block` claims (the renames plan's Task 1 Step 3).
- [ ] **Step 3:** Commit the Status (`docs(plan): go/java conformance — census at the base`).

### Task 3: The vocabulary

- [ ] **Step 1:** Name each path and member by § Names: today's spelling where the vocabulary has it, the ruled name where it doesn't.
- [ ] **Step 2:** Author each new path, member and flag in its owning feature folder, gated on the Go or Java feature the row names: § E, the r4 rows, the members § Names adds, and § Open as ruled. E2 changes `Statement.Switch` for every language; E4 widens `Expression.Function.parameters`; E6 adds the alias; E7's `V.Expression.AnyWithPattern<G>` follows the spec's §4.5 entry. The renames-plan rows on the branch author their vocabulary as that plan states them; `clause.else` goes with C1. E10 writes `GoFeatures`, `JavaFeatures` and `CsharpFeatures` from the matrix's columns, and the three feature folders. Each new term goes in the feature its holder set names (§ Global Constraints). Task 6 Step 3's feature guard settles the lists.
- [ ] **Step 3:** `pnpm exec tsx packages/cli/src/cli.ts tool vocabulary-features --write`, then `--check`. Expected: no finding (stop 9).
- [ ] **Step 4:** Commit (`feat(types): the Go and Java vocabulary extensions`).

### Task 4: Go

- [ ] **Step 1:** The grammar edits, member-level, in `packages/go/grammar.sittir.ts`: E1's alias, E3's result alias, G24's condition field, and § V's three reauthors with their witnesses and local corpus entries.
- [ ] **Step 2:** The bindings rows: § E's Go rows, § G, R1–R4 and § K's Go kinds.
- [ ] **Step 3:** Run the inventory, gen, then the inventory again, then `regen:all`. Expected: gen succeeds (stop 8); the misfit ratchet's Go list keeps only the follow-up's entries, and its Go ceiling is lowered to match.
- [ ] **Step 4:** `pnpm exec vitest run packages/go/tests`. Expected: green. Add to `packages/go/tests/typed-read-portable.test.ts` one read per row group, each reading the row's After in both storages.
- [ ] **Step 5:** Commit by pathspec (`feat(go): Go reads what its contracts declare`).

### Task 5: Java

- [ ] **Step 1:** The grammar edits in `packages/java/grammar.sittir.ts`: J23's and J42's reauthors, R6's alias and O16's `array_type` reauthor (O16 is ruled (a)). J39's label alias is the follow-up's.
- [ ] **Step 2:** The bindings rows: § E's Java rows, § J (J39's `label` and `body` captures, not its alias), R5–R7, the O15 modifiers recipe and § K's Java kinds.
- [ ] **Step 3:** As Task 4 Step 3, for Java.
- [ ] **Step 4:** `pnpm exec vitest run packages/java/tests`, with one read per row group added to `packages/java/tests/portable-read.test.ts`. Expected: green.
- [ ] **Step 5:** Commit by pathspec (`feat(java): Java reads what its contracts declare`).

### Task 6: The other languages, the gates and the PR body

- [ ] **Step 1:** E2 in `packages/typescript/bindings.scm`; regen. Expected: typescript's portable round trip unchanged in pass count, and its switch reads hold the inner expression.
- [ ] **Step 1b:** The renames-plan rows on the branch, as that plan states them: their bindings, and their grammar edits with witnesses (C1's python `if`/`elif`, C4's layer field, C10's three reauthors (ts `union_type`, `intersection_type`, rust `or_pattern`, each witnessed by one source of two operands and one of three, with tsc's or syn's reading as `read`) and python's pair edit, C18's two aliases, N5's `assert`, V1's flow arm with its local corpus entry); regen. Then that plan's Task 3 Step 1 parse check over the grammars they edit, and its Task 4 tests for their sources. Expected: the S-expressions are equal once the renamed fields are mapped, except that python's `if`/`elif` entries nest, unions, intersections and or-patterns of three or more operands are flat, and V1's entry carries tsc's refusal as an ERROR (stop 4); each row's source reads its After in each grammar it names.
- [ ] **Step 2:** The three-way verification: targeted reads (Tasks 4 and 5); `sittir validate history` across every stable grammar, numbers compared (typescript, rust and python +0 −0; Go's and Java's counts recorded beside the rule-library plan's); the full unit suite, with any new failure isolated before it's accepted.
- [ ] **Step 3:** The workspace type check (`pnpm run type-check`), the misfit ratchet and the feature guard (`pnpm vitest run packages/tools/tests/feature-guard.test.ts`, from the root), with go, java and csharp added to its `CEILINGS`. Each guard row and each `$missing` error resolves as E10 says, then the step reruns. Expected: 0 type errors; Go's and Java's misfit lists keep only the follow-up's entries, and their ceilings are lowered to match; the guard at 0 for python, rust, typescript, go and java, and csharp at the ceiling it records.
- [ ] **Step 4:** The rule-library PR's body lists E2's and the renames-plan rows' changes to existing reads first, then every row's API change, source → before → after.
