# Shared grammar rules

How a grammar's layer changes the rules it gets from upstream, and how grammars share those changes.

**Status:** approved by the user (2026-12-25).

| section | state |
| --- | --- |
| [1. What a grammar's layer is for](#1-what-a-grammars-layer-is-for) | in force |
| [2. A library rule](#2-a-library-rule), [3. Adopting one](#3-adopting-one), [5. The seed report](#5-the-seed-report) | not built. No library rule exists yet ([plan](../plans/2026-11-20-grammar-rule-library.md), from its Task 2) |
| [4. Kind renames reach the parser](#4-kind-renames-reach-the-parser) | not built. It comes first |
| [6. Permutation phrases](#6-permutation-phrases) | not built ([plan](../plans/2026-12-05-permutation-phrase.md)) |

## 1. What a grammar's layer is for

Each grammar of semmetree is a layer (`grammar.smtree.ts`) on an upstream tree-sitter grammar. The layer changes upstream's rules by edits, or writes a rule anew with its cause and witnesses.

- **The goal is correct lexing and parsing,** "not identical parsing/minimal changes to the upstream" (the user, 2026-11-20). A rule is written to the language's own grammar, its lexical part included. Where upstream is wrong, the layer differs from it.
- **The line is the language's grammar productions** ("Grammar rules only", the user, 2026-11-20). Early errors stay out of the parser: strict mode, duplicate names, a label's context, a modifier that excludes another. The builders refuse those ([builders](2026-12-25-builders-design.md)).
- **A declaration is one node,** with its decorators, its attributes and `declare` (the user, 2027-01-01: "One node, in the grammar (Recommended)", and for rust's items "Yes, like the others (Recommended)"). Tsc, python's `ast`, rustc, Roslyn and javac have one node there. Where upstream has a second one around the declaration, as python's `decorated_definition` and typescript's `ambient_declaration`, or in front of it, as rust's `attribute_item`, the layer moves its content into the declaration's rule. With two nodes the outer one knows the decorator, a guard and a query take the inner one, and neither is the whole declaration. This goes against an earlier line for these cases, that the direct API needn't be flattened (2026-10-30). *Not built ([plan](../plans/2027-01-01-one-node-per-declaration.md)).*
- **One early error is the parser's: what can be assigned to.** Every compiler refuses `f()++` and `a + b = c`, and a grammar names the set in a hidden rule of its own, `_target_expression` ([bindings, section 4.5](2026-09-13-bindings-and-vocabulary-design.md#45-slots-are-typed-by-kind-sets)) (the user, 2027-01-01, in place of refusing them in the types alone).
- **The language's compiler is the judge.** Where our parser and the compiler read code differently, the grammar is patched, in either direction, and no upstream issue is filed (the user, 2026-11-27: "A variance between tree-sitter and a language's standard compiler is always a grammar patch"). The render never works around such a difference, and it is never made an option.
- **Two rules of the language are two kinds.** Where upstream has one kind for two rules that take different things, each gets its own kind, named as the language's grammar names it. Python's `case b if c` has CPython's `guard: 'if' named_expression`, and a comprehension's `if` takes a `disjunction`; upstream calls both `if_clause`. To keep one kind and narrow it at one place would need a narrowed copy and a type for it, and types aren't made to get around a problem (the user, 2027-01-01: "I'm not of a mind to create types to work around issues").
- **Every rule written anew declares its cause,** with witnesses where the cause takes them: the forms it accepts and refuses, each with the production that decides it, and the valid neighbours that must still parse.
- **A helper names the rule it serves** (the user, 2026-11-27): `vocabulary({ serves: 'block' }, body)`. The gate checks that the served rule's causes are witnessed and that the helper is reached from it. A checked helper doesn't count toward the ceiling of hand-written rules.
- **Scanners.** A grammar may have a scanner of its own, preferably one that several grammars share (the user, 2026-11-23). Upstream's package is never edited, and no upstream grammar is forked. Where upstream's scanner reads code wrong, the fault doesn't wait for a release: the grammar keeps a changed copy of the scanner and repairs it there (the user, 2026-12-25). The copy's header names the version it was made from and lists each change with its cause and a witness, and the generator refuses a copy made from another version. Rust's `scanner.c` and typescript's `common/scanner.h` are such copies.
- **Positions that hold nothing but tokens are a count.** C#'s `new[,,]` and `typeof(D<,>)` hold the number of their commas (the user, 2026-11-24, over a list of empty positions).

**Unstable grammars.** C#, Go and Java are on `master` marked unstable: their `package.json` doesn't set `"semmetree": { "stable": true }`, so the default gates leave them out (the user, 2026-11-23). C waits for a design of preprocessor directives, since a conditional can wrap any run of tokens.

## 2. A library rule

Every grammar with C's syntax needs the same repairs: the `for` header with its own declaration, a statement's end, a number's sign and radix. A library rule is such a rule, written once.

- **It is a tree-sitter rule** (the user, 2026-11-20: "Rule shapes are rules"), not a function that a grammar calls with its symbols. It is written in the names of the vocabulary: `statement.loop.counted` is the kind `counted_loop_statement`, and its fields have the vocabulary's slot names. `boundKindName` gives a path's kind name, and the library's check holds each rule to it.
- **It is one construct,** not a language family's repairs ("By concept"), so families share it. A rule that holds a fact of one language is a library rule too, with its witnesses, and only that language's grammars adopt it. A rule that only one grammar can use stays in that grammar's layer.
- **It is used as written** ("in theory we shouldn't have to compose rules from the library using our transformations"): no translation, no edit, no variant per language. Where languages differ, the part has a name and each grammar defines it: the counted loop has a header declaration, `let i = 0` here and `int i = 0` there.
- **It brings:** the path it binds, or none for something below a path (a terminator, a separated list); its witnesses; and any conflict or precedence it needs.
- **It says what the vocabulary says.** The vocabulary is the one source of a path's slots and flags. The library's check refuses a rule that doesn't produce exactly those.
- **It is written by hand.** The seed report proposes, and nothing generates a library rule.
- **It is plain tree-sitter syntax** in erasable TypeScript and needs nothing of semmetree, since a grammar runs in tree-sitter's CLI as well as in semmetree. The library is a package of its own from the start, so it can be published later.

## 3. Adopting one

A grammar's layer names the library rule in place of the rule it replaces, one rule at a time.

- **The rule brings its names.** The path it carries is the grammar's binding for the kind, its fields carry the slot names, and `bindings.scm` doesn't repeat them. This is the one exception to the rule that a grammar claims its names in `bindings.scm` (the user, 2026-12-25). A claim or capture there on an adopted kind is refused.
- **Every other kind it names must exist** in the grammar under that name. A kind that the grammar's bindings don't name, often a hidden helper such as `_expressions`, is a gap in the bindings, and the adoption is refused with its name.
- **The bindings leave it alone.** The derivation skips an adopted kind and refuses a patch, rename, field or split that targets one.
- **The old name stays known.** An adoption that replaces an upstream rule of another name (`for_statement` by `counted_loop_statement`) records it in `renamedFrom`, so the conflict derivation and the fixtures follow.
- **It is checked against the language, not against upstream.** Its witnesses go through the grammar and through the compiler (`tsc`, `rustc`, CPython's `compile()`, and the like), and both agree. Each validation row it moves is named with the reason. A corpus case that now reads differently because upstream was wrong is replaced by a corrected local entry. Only moving a rule of ours into the library unchanged may move nothing at all: its generated output is byte-identical.

## 4. Kind renames reach the parser

A kind has one name at every level (the user, 2026-11-20: "Kind renames reach the parser", confirmed 2026-12-25). Every kind that the bindings claim takes the name of its path in the parser, as field names do today. Only then can a library rule name another kind and be understood by every grammar.

- The generated bindings write each kind's rename as a `rename` entry of the layer, and export no list of renames beside it. What the derivation gives is applied, whoever made the kind, upstream or the grammar's own layer (the user, 2026-12-31: "it should be applied regardless of provenance.... if we don't want to rename a name, don't include it in bindings.ts..."). `GrammarBindings.renames` stays the derivation's output.
- A renamed rule keeps its place in the grammar. Between two tokens that match the same text tree-sitter takes the one that stands first, so a rule moved to the end could change what is parsed. The start rule keeps the first place and is renamed like every other: `program`, `source_file`, `module` and `compilation_unit` are `file`.
- A rename onto a kind that exists is a merge, and is refused. A name the tree shows only through an alias exists too: c#'s `unary_expression` is such a name. All renames of a grammar are applied together, so a name that another rename frees is free.
- Which of several kinds on one path has the path's name is the [bindings spec's](2026-09-13-bindings-and-vocabulary-design.md#45-slots-are-typed-by-kind-sets) to say.
- A rename carries down to the kind's variants, at every level; a variant that has a claim of its own keeps the claim's name (the user, 2026-12-15: "Cascade; a claim wins").
- `renamedFrom`, `boundNameOf` and `baseNamesOf` keep the way back to upstream's names, for the conflict derivation and the corpus trees.
- The inventory checks captures against what the derivation gives, not against the last generated grammar, so a capture that renames a field passes at once.

It is one mechanical change per grammar. It lists every low-level kind name it changes.

## 5. The seed report

A probe that reads every grammar with bindings, C from its branch included, and sets the rules of each path side by side that two or more of them bind, in bound names:

- the shape they share, and where each grammar differs;
- the kinds a shared shape names that some grammar's bindings don't;
- which of today's repairs the path covers.

A repair of typescript, rust or python moves into the library when two or more grammars spell its construct alike. A shared path isn't enough: number literals share a path everywhere and are spelled differently in each. The user sees the list before any rule moves. If most shared shapes name kinds without a path, how those are named is the user's decision first. Go, Java and C feed the report and adopt library rules later, and C# joins when it has bindings.

## 6. Permutation phrases

Java's modifiers may stand in any order, each at most once. Tree-sitter's DSL has no word for that. `permutation(part, …)` is one, beside `seq`, `choice` and `repeat` (the user, 2026-12-05: "permutation").

Java writes `repeat1(choice(…))` today. That accepts `static static int x` and `public private int x`, which javac refuses, and makes each keyword an item of a list on a node of its own, where [each modifier is a flag](2026-12-25-builders-design.md#9-what-one-node-may-hold-exclusions) of what it modifies. A `seq` fixes the order, which is right only where the compiler fixes it too, as rustc does for a function.

### The phrase

`permutation(…)` stands in the sequence of the rule whose modifiers it holds: java's field declaration has it where `optional($.modifiers)` stood.

- **A part** is a keyword, which becomes a flag; a choice of keywords, which becomes one slot of fixed texts, as typescript's `accessibility_modifier` is; or `repeat(x)`, a list whose items may stand anywhere among the others, as java's annotations do. A part is optional or required.
- **"Not more than one of"** is one choice part: java's access, and its `final`, `sealed` and `non-sealed`. Any other rule about combinations (`abstract final`) is an [exclusion](2026-12-25-builders-design.md#9-what-one-node-may-hold-exclusions).
- **In the model** each part is a slot of the holder. No node of modifiers remains.
- **A read** takes the parts in any order. Where the parse admits a part twice, the read keeps the first and marks nothing (the user, 2026-12-05: "Keep first, mark nothing"). An untouched node prints its source; a rebuilt one has the part once.
- **A build** can't have a part twice, and writes the parts in the order the phrase lists them.
- **The comparison of trees** reads a phrase's parts as a set. It takes that from the phrase's stamp, in place of today's rule for "a kind's flag tokens".

| java source | read | built from that read |
| --- | --- | --- |
| `final static int x;` | `static`, `final` | `static final int x;` |
| `public @A static int x;` | access `public`, annotations `[@A]`, `static` | `@A public static int x;` |
| `static static int x;` | `static`, once | `static int x;` |

### What the parser gets

There are two forms, named for the word they become: `seq`, a choice of sequences, and `repeat`, `repeat(choice(…))`. The phrase's stamp says which, and the witness test and the variance record read the stamp.

**The count decides.** It is the number of token sequences that the `seq` form lists: for each set of parts the phrase admits, the factorial of the set's size times the arms of each choice part, summed. For 2 to 6 single keywords that is 4, 15, 64, 325 and 1,956. Up to 64 the phrase becomes `seq`, above it `repeat` (the user, 2026-12-05). A phrase with a repeated part always becomes `repeat`.

- **`seq`** lists each sequence once, with shared beginnings joined: `choice(seq(a, optional(choice(seq(b, optional(c)), seq(c, optional(b))))), seq(b, …), seq(c, …))`. The next token always picks one arm. The parser itself refuses a part twice, so nothing is left for the builders. Holders with the same parts share one hidden rule.
- **`repeat`** accepts a part twice, and two arms of a choice part. That is a recorded variance with its witnesses, and the builders refuse it (the exception the user made on 2026-12-04 for typescript's reserved words). Tree-sitter calls the fields multiple; the stamp makes them single.

Measured with tree-sitter 0.27.1 on a holder with a few tokens behind the phrase:

| parts | count | `seq`: states | `seq`: compiled | `repeat`: states | `repeat`: compiled |
| --- | --- | --- | --- | --- | --- |
| 2 | 4 | 24 | 34 KB | 15 | 34 KB |
| 4 | 64 | 264 | 34 KB | | |
| 5 | 325 | 1,308 | 100 KB | 18 | 34 KB |
| 6 | 1,956 | 7,832 | 463 KB | 19 | 34 KB |
| 14 | | | | 27 | 34 KB |

A list between the keywords makes `seq` grow fast (5,071 states for four keywords), which is why such a phrase becomes `repeat`. Five parts in three holders took 3,592 states written out and 353 through one shared rule.

### Where it is used

It is written under the cause `accepts-invalid-syntax`. As `seq`, the grammar's own parser refuses the witnesses. As `repeat`, both parsers accept them and they are recorded as a variance: `static static int x` ("repeated modifier"), `public private int x` ("illegal combination of modifiers").

Java, each rule with what its JLS production admits:

| rules | parts | form |
| --- | --- | --- |
| class, enum and record declarations | annotations; access; `abstract`; `static`; one of `final`, `sealed`, `non-sealed`; `strictfp` | `repeat` |
| interface and annotation type declarations | annotations; access; `abstract`; `static`; one of `sealed`, `non-sealed`; `strictfp` | `repeat` |
| `field_declaration` | annotations; access; `static`; `final`; `transient`; `volatile` | `repeat` |
| `method_declaration`, for classes and interfaces | annotations; access; `abstract`; `static`; `final`; `synchronized`; `native`; `strictfp`; `default` | `repeat` |
| `constant_declaration` | annotations; `public`; `static`; `final` | `repeat` |
| constructors | annotations; access | `repeat` |
| `annotation_type_element_declaration` | annotations; `public`; `abstract` | `repeat` |
| local variables, parameters, resources, the enhanced `for` | annotations; `final` | `repeat` |
| `requires_module_directive` | `transitive`; `static` | `seq` |

An enum constant has annotations only: a list, no phrase. The keywords were tried one by one against javac 21. Where it refuses one that its production admits (an enum's `abstract`, a member class's `non-sealed`), the JLS says so in prose: an exclusion or a context, no part.

- **Java:** the `modifiers` kind and its builder go, and each declaration's builder takes the parts as slots. Each claim in `bindings.scm` moves onto the declaration: `(field_declaration (modifiers "static" @static))` becomes `(field_declaration "static" @static)`.
- **TypeScript's class field:** `permutation(abstract?, readonly?)` and `permutation(declare?, access?)`, both `seq`, in place of the arm it spells out today. The other modifiers have a fixed order.
- **C#:** any order except `partial`, which stands just before the type's keyword; two protection modifiers are refused, except `protected internal` and `private protected`. It follows when C# has bindings.
- **Rust** has rustc's order and needs none. Go, python, regex and scm have nothing of the kind.

### Not checked yet

- Whether link reads a shared hidden rule's fields onto each holder, as tree-sitter's node types do.
- Whether tree-sitter's CLI accepts the stamp on the lowered rule in `grammar.json`, as it accepts `variantOf`.
- How the witness test marks a witness that both parsers accept.
- How the comparison with upstream's corpus trees reads the `modifiers` kind that is gone (52 nodes in 3 files).
- What reads the portable `modifier` path that `(modifiers) @modifier` claims.

## 7. What was not taken

- **Edits keyed by a construct.** An edit's positions belong to one upstream rule, so it doesn't travel to another grammar, and can't be published without that rule.
- **A library generated from the seed report.** It couldn't be edited by hand.
- **A base grammar that all extend.** A tree-sitter grammar has one base, and each layer already has upstream's.
