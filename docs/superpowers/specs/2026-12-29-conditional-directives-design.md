# Conditional directives

A C# file with `#if` is several source files in one, one for each choice of branches. sittir reads one of them at a time, in place.

**Status:** the shape is approved by the user (2026-12-29), except how far the refusal of edits reaches ([section 4](#4-edits)). Nothing is built.

This document says how a source with conditional directives (`#if`, `#elif`, `#else`, `#endif`) is parsed, edited and read through the portable API. It is written for C#. C and C++ have the same directives, and what they need beyond it is in [section 7](#7-c-and-c).

The user's words behind it:

- "effectively we should consider a source file with with conditional preprocessor directive multiple independent source files by branch…" (2026-12-28)
- "But #if, like in c can be placed anywhere provided the when evaluated you have valid code, right?" (2026-12-28)
- "And we should in theory have two parsing stages, a preprocessor parser and then the real pipeline?" (2026-12-28)
- Which reading a call without symbols gets: "As if none is defined" (2026-12-29)
- The text of a branch that wasn't read: "Outside the tree, edits refused" (2026-12-29)
- The names: "defined, readings, skipped" (2026-12-29)

## 1. The symbols choose the reading

```ts
csharp.parse(source);                              // no symbol is defined
csharp.parse(source, { defined: ['DEBUG'] });
```

- **A reading is the text outside every `#if` and the text of the branches taken.** `#if DEBUG` in ten places is one choice.
- **Without `defined`, no symbol is defined,** as the C# compiler has it.
- **The file's own `#define` and `#undef` count,** in the order they stand in.
- **A condition is evaluated as C# does it:** `!`, `&&`, `||`, `==`, `!=`, parentheses, `true` and `false`.
- **Conditionals that don't fit together,** such as an `#if` without its `#endif`, are syntax errors at the line that breaks them, and the parse reports them as it reports any other.

```ts
csharp.readings(source);                           // [[], ['DEBUG']]
```

`readings` gives the fewest lists of symbols that together reach every branch. A branch that no list reaches, as in `#if A && !A`, is left out.

## 2. Two stages

1. **The first stage finds the conditionals.** It is a scan in the engine, not a grammar. It knows where the language's strings and comments end, since a `#` inside one is no directive, and it reads the conditional lines, `#define` and `#undef`. A source with no `#` skips it.
2. **The second stage is the language's parser.** It reads the ranges of the source that the choice leaves, which tree-sitter does in place: nothing is copied, and every node has its position in the file.

A conditional may therefore stand anywhere that leaves valid code: around a parameter, between a class's header and its body, inside an expression.

## 3. The tree

- **The conditional lines and the text of the branches not taken aren't in the tree.** No query finds anything there.
- **The other directives stay trivia,** beside the comments, as today: `#region`, `#endregion`, `#define`, `#undef`, `#pragma`, `#line`, `#nullable`, `#error` and `#warning`.
- **A node's text is the source's,** so the text of a node that has a conditional inside it holds the conditional's lines too.
- **C#'s grammar loses its rules for `#if`:** 24 of the 49 rules for directives, among them the copies for attribute lists, enum members, expressions and the top level.

## 4. Edits

An edit never changes, moves or drops text that wasn't read.

*Awaiting the user's confirmation:* the user chose "Outside the tree, edits refused", and the example with that choice was "adding a member to that class". The rule below is narrower: it refuses such an edit only beside the conditional. Nothing is built on it before the answer.

- **An edit that would print the place of a conditional anew is refused,** and the error names its line. That is inserting, removing or reordering items on the two sides of it: whether a new member belongs before or after the `#if` isn't said by the tree.
- **Every other edit goes through,** and the conditional is copied from the source with the text around it: a rename inside a method, a changed member, a member added elsewhere in the class. A parent of the changed node is printed anew only where it changed ([rendered text](2026-12-16-textref-rendered-text-design.md#formatting-the-changed-region)).
- **A node that holds a whole conditional takes it along** when it is moved or copied. One that holds only a part of it, a class with the `#else` and `#endif` of an `#if` that stands before it, can't be moved or copied.
- **Printing a node anew as a whole,** with other render options, is refused where it holds a conditional.

After an edit, the new source is read with the same `defined`.

The narrow rule matters. In the 906 files of the C# corpus that have a conditional and read without an error, 62% of all names stand under a node with a conditional between its children. If a changed name made every parent print anew, all of those renames would be refused, and in 421 of the files every edit.

## 5. The portable API

- **A portable read is of one reading,** and takes `defined` too. A structure is plain data and holds nothing of the text that wasn't read, so a build from it writes that reading's file.
- **The nine directives that are trivia** read through `$trivia`, in the namespace `directive`: `directive.region{text}`, `.end_region{text}`, `.define{name}`, `.undefine{name}`, `.pragma`, `.line`, `.nullable`, `.error{text}`, `.warning{text}`.

## 6. What was measured

C#'s parser at the head that brought its bindings, on the corpus's 944 files with a conditional and text outside it, no symbol defined, through tree-sitter's Rust crate:

| reading | files with a syntax error | time |
| --- | --- | --- |
| the grammar's own `#if` rules | 211 | 1.86 s |
| the ranges of the branches taken | **38** | **1.46 s** |

- The errors left are C# newer than the grammar, and a `#pragma` on a file's last line without a line break. Every second one was looked at, and none came from an `#if`.
- An ordinary parse by the same parser afterwards gives the same tree as before, in all 944.
- 1.7 lists of symbols reach every branch of a file, on average. 30 of 4,138 branches can't be reached.
- A file that is one `#if` from its first line to its last leaves nothing to read when the branch isn't taken (5 files). tree-sitter takes an empty list of ranges as the whole file, so the engine gives the empty file itself.

Not checked:

- a one-line directive right beside a conditional: the parser ends it at another place in 47 of the files;
- whether the engine already copies the text around a change as section 4 needs;
- C and C++.

## 7. C and C++

Their conditions compare values and call macros (`#if VERSION > 3`, `#if defined(X)`), so `defined` needs values there: `{ defined: { VERSION: 4 } }`. `#include` brings in symbols from other files, which a reading of one file doesn't know. Both are left open until a C grammar has bindings.
