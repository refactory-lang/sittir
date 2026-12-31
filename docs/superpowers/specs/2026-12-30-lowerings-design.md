# Lowerings

A lowering rewrites a construct that a language lacks into one it has. Rust's `/// n` becomes `/** n */` in TypeScript, and `// n` in Go.

**Status:** the model is approved by the user (2026-12-30: "For lowerings, yes but we should have a proper lowerings spec"): [sections 2 to 5](#2-what-a-lowering-is) and the table of forms in [section 7](#7-the-lowerings-for-comments). That a build lowers comments by itself was approved with the table (2026-12-28, [issue 1033](https://github.com/refactory-lang/sittir/issues/1033#issuecomment-8169216971)). The user approved [when code lowers automatically](#6-when-it-runs) on 2026-12-31. The individual code examples and implementation remain proposals.

The user's words behind it (2026-12-30):

- "A lowering is effectively a delta between feature A and a collection of features B, it doesn't belong A or B..... but is probably identified by A x subset of B"
- "I think multiple named lowerings can apply to A x B it's a preference as to which one to use"

This document covers one construct at a time. [Translation](2026-12-29-portable-translation-design.md) accounts for the whole file, including the evidence for each mapping and any gaps.

## 1. At a glance

| source | target | what the target lacks | written as |
| --- | --- | --- | --- |
| TypeScript `/* n */` | Python | `block-comments` | `# n` |
| Rust `/// n` | TypeScript, Java | `line-doc-comments` | `/** n */` |
| Rust `/// n` | Go | `line-doc-comments` | `// n` |
| Go `0x1.8p2` | a target with an exact decimal float form | `hexadecimal-floats` | `6.0` (proposed) |

A target is a set of features. So the same lowering serves another language, an older version of the same language, and a composition of features. No lowering names a language, and none names a pair of languages.

## 2. What a lowering is

A thing of its own beside the features, with four parts:

- **lacks:** the feature A that the target doesn't have
- **needs:** the features of the target that replace A, a subset of the target's features B. It is empty when the lowering writes only what every language has, such as `comment.line`
- **name:** a word from the path it writes, such as `line`, `doc` or `conditional`
- **delta:** from the paths of A to paths the target has

**It belongs to neither side.** The feature it removes doesn't own it, and neither does a feature it writes with. It is identified by what it lacks and what it needs together.

**Several can stand under the same key,** told apart by their names.

**It works on fully decomposed portable structures.** Apply the [portable transfer rule](2026-12-25-portable-api-design.md#moving-between-engines) before invoking any lowering, including automatic comment lowering and a named override. This applies in one engine too. Every child is already present as portable data. Resolve source-backed text as well as structure. Warn and finish materializing at the source. A recovered input proceeds normally. An unresolved dependency prevents dispatch and cannot select a fallback.

*Not settled: two lowerings that write the same path in different ways, such as two spellings of a null test. A word from the path can't tell those apart. No row in this document has that problem.*

## 3. Which one applies

1. **What is lacking.** The shortest part of the path that the target lacks decides A. `comment.line.doc.inner` is a `comment.line.doc` first. TypeScript has no `comment.line.doc`, so a lowering for `line-doc-comments` applies, and `inner` goes with it. Python has no `comment.block`, so `comment.block.doc` goes by `block-comments` there, not by `doc-comments`. C# has `comment.line.doc`, so only `inner` is missing there.
2. **What fits.** Keep the lowerings for A that take this path and whose needs the target has. For automatic selection, exclude code lowerings that can change meaning. Only the caller can select one of those by name. Check the facts for the actual occurrence under [when it runs](#6-when-it-runs).
3. **Which of them:** If only meaning-changing alternatives remain and the caller has named none, refuse and list the names with their effects. Otherwise use the table below.

| how many fit | what happens |
| --- | --- |
| one | it is used |
| several | the target language's preference decides, and a caller can choose another by name |
| several, and no preference | generation stops and names them |
| none | the build refuses the structure, naming its path and the feature the target lacks |

The choice is never made by an order the rules stand in, by how specific they are, or by a number.

**One step is always enough.** A lowering names only features the target has, so its result needs no other lowering, and there are no cycles to look for. One that would write something the target lacks as well is a row of its own. The fully decomposed parts it uses unchanged, such as the `a` of `a?.b`, are looked at each on its own.

## 4. The preference

A preference is what it is everywhere in sittir: a declared choice among forms that all fit. The grammar of the target states the default, and the caller's options override it.

*Proposed form, not built:*

```ts
// grammar.sittir.ts of typescript
lowerings: { 'line-doc-comments': preference('doc') }

// a caller who wants plain comments: rust's `/// n` becomes `// n`, not `/** n */`
{ lowerings: { 'line-doc-comments': 'line' } }
```

- A name that no fitting lowering has is refused, in the grammar and in the options, with the names that fit.
- A language states a preference only where several fit for automatic use. An explicit caller choice can also name a fitting alternative that changes meaning.

## 5. When the target has the form but refuses the text

`/* a /* x */ b */` is one comment in Rust. TypeScript has block comments, but this text can't stand in one, since it ends at the first `*/`. The target's builder refuses it. **For this one structure, A counts as lacking,** and the same row applies. Nothing new is stated for it.

When the builder refuses the preferred result, another fitting lowering can use the original input. The same conditions for [automatic selection](#6-when-it-runs) still apply. For example, the builder can change the form of a comment.

| source | target | A | written as |
| --- | --- | --- | --- |
| Rust `/* a /* x */ b */` | TypeScript, Go, Java, C# | `block-comments` | `// a /* x */ b` |
| Rust `/// see /*/x` | TypeScript, Java | `line-doc-comments`, where `doc` is refused | `// see /*/x` |

The builder's own check decides. A lowering doesn't test the text a second time.

## 6. When it runs

- **Comments are lowered by the build itself.** *Approved.* A comment runs nothing, so writing it in another form can't change what the code does. `python.build.file(typescript.parse(source))` works without a further call. Only structures that carry `$trivia` are looked at. In `$trivia`, a build's types take every comment path in every language, since each has a lowering that ends in a form the language has.
- **Code lowers automatically when the build can establish that the rewrite preserves meaning.** *Approved.* Try the direct build first. When it lacks a form, use the [selection rules](#3-which-one-applies) and check the chosen lowering at this occurrence. The caller need not enable it separately.

| What the build knows | Action |
| --- | --- |
| The target accepts the original form and value | Build directly. |
| The lowering preserves meaning from the structure alone | Apply it automatically. |
| Preservation depends on extra facts | Apply it automatically once the caller supplies those facts or the project resolver establishes them. |
| A required fact is missing | Refuse at the occurrence and name the missing fact, even if the caller named the lowering. |
| The lowering can change meaning | Require the caller to choose it explicitly by name and still check its preconditions. |
| No lowering fits | Refuse at the occurrence and name the missing feature. |

A preference chooses among alternatives. It supplies no facts. A meaning-changing alternative can never become a default, even if it is the sole candidate or the preferred result failed to build. For example, when `a` is `0`, `a?.b` reads the property, while `a && a.b` returns `0` without reading it.

Where a comment stands is not a lowering's business. A structure has no lines, so the writer decides that ([formatting, section 5](2026-12-25-formatting-design.md#5-where-several-marks-meet)).

## 7. The lowerings for comments

The user, 2026-12-30: "Need to be rigorous... list each lowering individually by target feature and the features that replace it". The languages and results below were run with the portable reads and builds of [PR 1877](https://github.com/refactory-lang/sittir/pull/1877), not derived from the table by hand.

### The features

| feature | paths it adds | builds on | TypeScript | Rust | Python | Go | Java | C# |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| none, every language has it | `comment.line` | | yes | yes | yes | yes | yes | yes |
| `block-comments` | `comment.block` | | yes | yes | – | yes | yes | yes |
| `doc-comments` | `comment.block.doc` | `block-comments` | yes | yes | – | – | yes | yes |
| `line-doc-comments` | `comment.line.doc` | `doc-comments` | – | yes | – | – | – | yes |
| `inner-doc-comments` | `comment.line.doc.inner`, `comment.block.doc.inner` | `line-doc-comments` | – | yes | – | – | – | – |
| `html-comments` | `comment.html` | | yes | – | – | – | – | – |

### The seven lowerings

*Approved: these seven, and no others for comments (the user, 2026-12-31).*

| | the target lacks | replaced by | name | from | to | used for |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `block-comments` | what every language has | `line` | `comment.block`, `.doc`, `.doc.inner` | `comment.line` | Python |
| 2 | `doc-comments` | what every language has | `line` | `comment.block.doc`, `.inner` | `comment.line` | Go |
| 3 | `line-doc-comments` | `doc-comments` | `doc` | `comment.line.doc`, `.inner` | `comment.block.doc` | TypeScript, Java |
| 4 | `line-doc-comments` | what every language has | `line` | `comment.line.doc`, `.inner` | `comment.line` | Python, Go |
| 5 | `inner-doc-comments` | `line-doc-comments` | `doc` | `comment.line.doc.inner` | `comment.line.doc` | C# |
| 6 | `inner-doc-comments` | `doc-comments` | `doc` | `comment.block.doc.inner` | `comment.block.doc` | TypeScript, Java, C# |
| 7 | `html-comments` | what every language has | `line` | `comment.html` | `comment.line` | Rust, Python, Go, Java, C# |

- **Two fit in TypeScript and Java:** 3 and 4. Their grammars prefer `doc`. This is the only preference needed.
- **1, 2 and 4 also serve a language that has the form** when its builder refuses the text ([section 5](#5-when-the-target-has-the-form-but-refuses-the-text)).
- **Together they give the approved table:** of its 42 cells, 20 are forms the target has and 22 are lowered: 3 by the first, then 2, 4, 4, 1, 3 and 5.

| form | TypeScript | Rust | Python | Go | Java | C# |
| --- | --- | --- | --- | --- | --- | --- |
| `comment.line` | `//` | `//` | `#` | `//` | `//` | `//` |
| `comment.block` | `/* */` | `/* */` | `#` ¹ | `/* */` | `/* */` | `/* */` |
| `comment.line.doc` | `/** */` ³ | `///` | `#` ⁴ | `//` ⁴ | `/** */` ³ | `///` |
| `comment.block.doc` | `/** */` | `/** */` | `#` ¹ | `//` ² | `/** */` | `/** */` |
| `comment.line.doc.inner` | `/** */` ³ | `//!` | `#` ⁴ | `//` ⁴ | `/** */` ³ | `///` ⁵ |
| `comment.block.doc.inner` | `/** */` ⁶ | `/*! */` | `#` ¹ | `//` ² | `/** */` ⁶ | `/** */` ⁶ |
| `comment.html` | `<!--` | `//` ⁷ | `#` ⁷ | `//` ⁷ | `//` ⁷ | `//` ⁷ |

**Left out:** in Go `/** n */` could also become `/* n */`, replaced by `block-comments`. Go documents with `//`, so no lowering is stated for it.

### Each one, with its text

What happens to the text is *approved (the user, 2026-12-31)*. "Today" is what is printed before that is built.

**1. `block-comments` → line comments (Python).** One comment for each line of text. Blank lines at the start and the end are dropped, and so are spaces at the end of a line. The column of `*` is dropped if every line after the first has it at the same place, which is the rule of Rust's compiler ([`beautify_doc_string`](https://github.com/rust-lang/rust/blob/master/compiler/rustc_ast/src/comments.rs)).

| source | today | then |
| --- | --- | --- |
| `/* n */` | `# n ` | `# n` |
| `/*⏎ * a⏎ * b⏎ */` | `#⏎# * a⏎# * b⏎# ` | `# a⏎# b` |
| `/*⏎plain⏎  deeper⏎*/` | `#⏎#plain⏎#  deeper⏎#` | `#plain⏎#  deeper` |
| `/*⏎ * a⏎ b⏎ */`, one line without `*` | `#⏎# * a⏎# b⏎# ` | `# * a⏎# b` |

**2. `doc-comments` → line comments (Go).** The text as in 1. *Lost:* that it is a doc comment. Go reads the lines before a declaration as its documentation anyway.

| source | today | then |
| --- | --- | --- |
| `/**⏎ * a⏎ * b⏎ */` | `//⏎// * a⏎// * b⏎// ` | `// a⏎// b` |

**3. `line-doc-comments` → a doc block (TypeScript, Java).** All `///` that follow each other on one side of a node become one block. TypeScript and Java take only the last block before a declaration, so one block for each line would lose the others. A plain comment between two of them ends the run, and what stands before it no longer counts.

| source | today | then |
| --- | --- | --- |
| `/// n` | `/** n*/` | `/** n */` |
| `/// a⏎/// b` | `/** a*/ /** b*/`, of which only `b` counts | `/**⏎ * a⏎ * b⏎ */` |

*Lost for `//! n`:* it documents what it stands in, and the block documents what comes after it.

**4. `line-doc-comments` → line comments (Python, Go).** One for one, the text as it is: `/// n` → `# n`. *Lost:* that it is a doc comment. In TypeScript and Java this one is used when the text holds a `*/`: `/// see */x` → `// see */x`.

**5. `inner-doc-comments` → a line doc comment (C#).** One for one, the text as it is: `//! n` → `/// n`. *Lost:* what it documents, as in 3.

**6. `inner-doc-comments` → a doc block (TypeScript, Java, C#).** One for one, the text as it is: `/*! n */` → `/** n */`. *Lost:* what it documents, as in 3.

**7. `html-comments` → a line comment (all but TypeScript).** The text of `comment.html` holds its mark, since the path stands for both `<!--` and `-->`. The lowering drops it.

| source | today | then |
| --- | --- | --- |
| `<!-- n` | Rust `//<!-- n` | `// n` |

### The doc mark is not part of the text

*Approved:* TypeScript's `/** doc */` is `{ $path: 'comment.block.doc', $value: ' doc ' }`. A language's bindings that find the form by matching the whole comment would give the mark with the text, which fits no other language's builder:

| source | matched as a whole | the text |
| --- | --- | --- |
| Rust `/** n */` | ` n ` | ` n ` |
| TypeScript, Java, C# `/** n */` | `* n ` | ` n ` |
| C# `/// n` | `/ n` | ` n` |

### When nothing is lacking, but the text reads as another path

This is not a lowering: source and target both have the path. It comes from a feature the target has and the source lacks. A plain comment then prints as a doc comment, today without a word:

| the target has | path | text starts with | reads there as | languages | example |
| --- | --- | --- | --- | --- | --- |
| `doc-comments` | `comment.block` | `*` | `comment.block.doc` | TypeScript, Rust, Java, C# | Go `/** x */` |
| `line-doc-comments` | `comment.line` | `/` | `comment.line.doc` | Rust, C# | Go `///x` |
| `inner-doc-comments` | `comment.line` | `!` | `comment.line.doc.inner` | Rust | Python `#!x` |
| `inner-doc-comments` | `comment.block` | `!` | `comment.block.doc.inner` | Rust | JavaScript `/*! jquery */` |

*Approved (the user, 2026-12-31):* the portable build puts a space in front of the text, so `/*! jquery */` becomes `/* ! jquery */`. The target's own bindings say what a text reads as, so the rule names no characters. It also holds for a plain comment that a lowering writes.

### Not covered

Two doc blocks in a row, `/** a */⏎/** b */`, both count in Rust, and only the last counts in TypeScript and Java. Both languages have the path, so nothing is lowered, and `a` is lost.

## 8. Lowerings for code

**Review literals first, then unary and binary expressions.** The [six-language literal inventory](../probes/2026-12-31-literal-lowerings.md) separates direct builds, candidates and cases to refuse. The approved [invocation rule](#6-when-it-runs) applies once a row is adopted. The rows here are proposals only. Require the destination slot to accept the output and verify the value after rendering and reparsing.

| lacks | needs | name | delta | condition |
| --- | --- | --- | --- | --- |
| `hexadecimal-floats` | base float | `float` | `0x1.8p2` → `6.0` | exact value and compatible precision, no lost suffix or imaginary part |
| `raw-strings` | base string, text and escapes | `string` | `r"a\b"` → `"a\\b"` | plain text, same character sequence |
| `multiline-strings` | base string, text and escapes | `string` | a text line break → an escaped line break | indentation and line endings already resolved |
| `implicit-concatenation` | base string | `string` | `"a" "b"` → `"ab"` | constant text with no lost boundary trivia |

The grammar's builder handles alternative spellings of one path. Do not introduce a lowering for `True` versus `true`. A suffix that carries a type is never discarded just because the numeric magnitude fits.

### Later examples

Before adopting an expression row, list its exact prerequisite features and the effect of each operand, including evaluation count. The sketches below do not establish those facts. Keep them out of the first literal changes.

| lacks | needs | name | delta |
| --- | --- | --- | --- |
| `optional-chaining` | `conditional-expressions` | `conditional` | `a?.b` → `a == null ? undefined : a.b` |
| `optional-chaining` | nothing | `and` | `a?.b` → `a && a.b` |
| `object-literals` | `map-literals` | `map` | `{ url: path }` → a map with the text key `'url'` |

**What a lowering of code has to keep:** which parts are evaluated, how often and in what order, where evaluation stops early, and the comments. So `next()?.send(expensive())` can't become a conditional that calls `next()` twice. If the rewrite needs a fresh name, the project resolver must establish that it cannot clash. Without that proof the build refuses.

**Where the meaning can differ,** the lowering says so in its row and is never a language's default. The caller chooses it by name.

**Where a fact is missing,** the lowering refuses and names the fact. For the proposed `map` lowering, the builder checks the literal for methods, accessors, spreads and computed keys. The caller or project resolver must establish plain-data use, including that nothing relies on the prototype. When all the conditions hold, the build converts the object automatically. Naming `map` alone proves nothing about its uses.

**It refuses rather than guesses.** A refusal names the place in the source, the feature and what is missing. A refused lowering changes nothing.

## 9. How it is built

*Proposed:*

- **One source.** The lowerings are written once in shared TypeScript, beside the vocabulary's features and not inside a feature's folder. The vocabulary's declarations stay free of run-time imports.
- **Generated code decides, not a table.** For each language the generator knows which features are lacking, which lowerings fit and what is preferred. It writes that as a switch with direct calls into the language's portable build. Nothing is looked up at run time.
- **Generation stops** at a feature or a path that doesn't exist, a lowering that writes a path the target can't build, and several that fit without a preference.
- **Direct builds bypass lowerings.** A build that accepts every path and value runs no lowering. Generate only the alternatives that can apply to that target, including cases where the builder can refuse particular text.

## 10. Prior art

| | what it does | here |
| --- | --- | --- |
| [MLIR's dialect conversion](https://mlir.llvm.org/docs/DialectConversion/) | a pattern names the operation it replaces and those it writes; the target says what is legal | lacks, needs and delta |
| the same, dynamic legality | only some instances of an operation are legal | [section 5](#5-when-the-target-has-the-form-but-refuses-the-text) |
| the same, several patterns | sorted by the shortest chain, then by a number | not taken over: the choice would be hidden in an order |
| the same, chains | a pattern may write something that isn't legal yet | not needed, since one step is enough |
| [LLVM's `TargetLowering`](https://llvm.org/docs/doxygen/classllvm_1_1TargetLowering.html) | the target states what happens to an operation it lacks | the target language's default |
| [Babel's assumptions](https://babeljs.io/docs/assumptions) | the caller picks between output forms by name | the caller's choice by name |
| Rust's `beautify_doc_string` | drops the column of `*` of a doc block if every line has it at one place | the text of lowerings 1 and 2 |
| TypeScript 6's doc comments | drops the `*` line by line, also where only some lines have one | not taken over: a line that starts with `*` can be a list item |
| wasm-bindgen | writes Rust's `///` lines as one `/**⏎ * a⏎ * b⏎ */` | lowering 3 |
| rust-analyzer's "convert comment block" | merges a run of comments of one kind; a blank line ends the run | lowering 3, but for the blank line: a structure has no lines, and in Rust both parts document the item |
| rustfmt's `normalize_comments` | writes `/* */` as `//` where possible | lowering 1 |
| sittir's own `preference(…)` | the grammar states a default, the options override it | how both are written |

## 11. What must hold

- A recoverable child deep inside a list warns and proceeds after materialization. A still opaque child yields a warning and no transferred value or lowering calls. A source-backed leaf must be independent of the source before dispatch. Test between two engines of one grammar as well as across languages.
- Every cell of the table in [section 7](#7-the-lowerings-for-comments) is a test, built in the target and read back by its own parser.
- Every text named there and in [section 5](#5-when-the-target-has-the-form-but-refuses-the-text) is a test too, and each reads back under the path it was built with.
- Every lowering has a source that needs it, the result in each target it fits, and one refusal.
- For code, test a direct build, an automatic rewrite requiring no extra facts, and the same conditional rewrite with facts supplied by the caller, established by the resolver, and missing. Naming the rewrite must still fail in the last case.
- A meaning-changing rewrite requires an explicit name even when it is the only candidate or a preferred result was refused. Exercise both refusals and the named choice.
- For lowerings of code, the source and the result are run and compared, the early stops and the number of calls included.
- A target that has every feature of the source gets exactly the structure it was given.
- Object and arena storage give the same result.
