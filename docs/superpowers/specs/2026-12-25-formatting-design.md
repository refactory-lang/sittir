# Formatting

How sittir decides the whitespace and the optional tokens it writes, what a caller can set, how a style is taken from files, and how whole files are formatted.

**Status:** approved by the user (2026-12-25). What isn't built is marked here and in its section.

The aim: code from a builder looks as the language's own formatter would write it. A caller can choose every gap. A project's style is learned from its files. A repository is formatted without its text passing through JavaScript.

| section | state |
| --- | --- |
| [1. What a render copies and what it writes](#1-what-a-render-copies-and-what-it-writes) | built |
| [2. Options](#2-options) | build-time scalar formatting is proposed. Render options are built, except that a spelling such as `0x` or `0X` is no render option yet, and that a choice isn't taken over through a token or a repetition |
| [3. Addresses](#3-addresses) | built. Some gaps in rust, typescript and scm still have two addresses, and some places in C#, Java, Go and Rust have none |
| [4. What a gap holds by default](#4-what-a-gap-holds-by-default) | built |
| [5. Where several marks meet](#5-where-several-marks-meet) | built |
| [6. Spaces the language needs](#6-spaces-the-language-needs) | built |
| [7. What an option may not do](#7-what-an-option-may-not-do) | built for gaps that take no whitespace and for what a token's own text refuses. Not built for line breaks that mean something |
| [8. Blank lines between groups](#8-blank-lines-between-groups) | built. Only rust declares the addresses |
| [9. Line width](#9-line-width) | built in rust and typescript, with two faults: a copied item of a broken list keeps its other lines at the old depth, and an inner list can break in place of the outer one |
| [10. A trailing separator only when broken](#10-a-trailing-separator-only-when-broken) | built, and rust's default |
| [11. Reformat](#11-reformat) | not built, no plan |
| [12. A style taken from files](#12-a-style-taken-from-files) | `adoptStyle` takes the indentation and the file's two ends. The rest isn't built, no plan |
| [13. Formatting files](#13-formatting-files) | not built ([plan](../plans/2026-11-10-native-file-io-and-format-batch.md), Tasks 8 and 9) |
| [14. How the writer does it](#14-how-the-writer-does-it) | built |

## 1. What a render copies and what it writes

A part of a parsed file that nobody edited is **copied**: its source text stands in the output whatever the options say, a line width included. Two things about it change. Its line ends are spelled as `layout.newline` says, and its lines move with the indentation of the place it stands at. Which parts are copied is in the [TextRef spec](2026-12-16-textref-rendered-text-design.md#formatting-the-changed-region) and the [trivia table](2026-10-09-trivia-table-design.md#4-rendering-and-folding).

Everything else is **written**: built nodes, and what an edit changed. There the options decide every gap.

- **No builder takes layout, and a built node stores none.** What a caller puts beside a node with `$trivia`, a comment or a blank line, is content and is written.
- **From the source, a written part keeps** its comments with their line breaks, the blank lines after an item of a list, and the source's choice where the grammar offers equal forms: a list's separator (the one most of its gaps had, written in all of them, since an item owns none: the user, 2026-11-21), its trailing comma ([section 10](#10-a-trailing-separator-only-when-broken) says when that one goes), a statement's `;`. It remembers no other gap.
- **Some whitespace is content,** and no option reaches it: the inside of a string, a template, a regular expression or a comment, and the gaps between the tokens of a macro (the user, 2026-12-13: "Content, like string text").

## 2. Options

```ts
const engine = await createEngine(rust, { render: { layout: { width: 100 } } });
engine.render(node);
engine.render(node, { layout: { width: 80 } });
```

Both objects use the language's `Options` for formatting at render time. The proposed [build-time spelling choices](#non-structural-formatting) extend only the engine options. Where several sources name the same thing, the first of these wins:

1. the options of the `render` call;
2. the options given to `createEngine`;
3. the style the engine took from a source or from files ([section 12](#12-a-style-taken-from-files));
4. the grammar's defaults.

There is no level for a file or a parse: an engine doesn't know files, and a node doesn't bring a style along (the user, 2026-11-16).

| what is set | example | its values |
| --- | --- | --- |
| the whole render | `layout: { indent: '\t', newline: '\r\n', width: 100 }` | a text, a text, a number of columns |
| one gap | `argumentsElements: { item: { separator: { comma: { after: kinds.Newline } } } }` | the whitespace kinds: tight, space, tab, newline, blank line, two blank lines; indent and dedent where a body opens and closes |
| a choice among equal forms | `statements: { terminator: kinds.AutomaticSemicolon }` | the kinds of the forms; `null` for an optional token that isn't written; a `Delimiter` for a separator before the first or after the last item |

- **A choice is an option only where the grammar declares a `preference` for it.** An arm that a bare value means, `arm.default`, is something else: a bare trait clause is the positive one, and that isn't formatting.
- **A choice belongs to the rule that declares it.** Every rule that refers to that rule takes over its values, its default and what the caller set, also through other rules, a repetition or a token, unless it declares something for its own place (the user, 2026-10-07). Where the other rule is a node of its own, that is so already, because an address belongs to a kind ([section 3](#3-addresses)). *Through a repetition or a token it isn't built. The line ending, the only place that needed it so far, is built in another way.*
- **No option changes what a node is.** A node carries its form as its kind. Turning one statement into another is an edit.
- **No option changes what the code says** ([section 7](#7-what-an-option-may-not-do)).
- **A choice nobody made takes the default.** No builder requires it, and a builder's own argument for it is worth more than any option.
- **What doesn't fit is refused,** by the type and again when the options are read: an unknown key, an address that names nothing, a value its place doesn't take, an indent without its dedent.

**Line ends.** A render writes one line ending, `'\n'` by default or `'\r\n'`. Every break between tokens takes it, in copied text too. The breaks inside a token or a comment stay as they are (the user, 2026-12-21: "Keep token bytes"), because a language can give them a meaning, as C# does in a verbatim string. `'\r'` alone is refused: tree-sitter reads it as part of the comment before it (the user, 2026-11-09).

**Indentation** is a run of spaces or tabs, written once per level. A node rendered on its own starts at column 0 (the user, 2026-11-27).

## 3. Addresses

A grammar declares its formatting in the `options` block of `grammar.sittir.ts`. A key is a path from a kind to a place, in the path language of `edits`:

| address | the place |
| --- | --- |
| `block/"{"/after` | after a token of the kind |
| `binary_expression/operator:/before` | before a slot |
| `arguments/before`, `/after` | the kind's own two edges, wherever it stands |
| `arguments_elements/item:/separator/","/after` | beside the separator of a list |
| `block/statements:/separator` | between the items of a list that has no separator token |
| `source_file/statements:/(function_item)/after`, `/(_)/after` | after an item of that kind, or of any kind, in this list |
| `source_file/statements:/(attribute_item)/run/after`, `/(_)/run/after` | after the last of several items of one kind ([section 8](#8-blank-lines-between-groups)) |
| `struct_pattern_elements/item:/start`, `/end` | the two ends of a list that no token of its own kind encloses |
| `arguments_elements/item:/delimiter` | whether the separator also stands before the first or after the last item |
| `or_pattern_list/leading_vert:`, `import_specs/item:/separator/kind` | a choice: an optional token, or which token separates |
| `_/"("/after` | the same place in every kind |

- **The gap between two items belongs to the item before it.** So a list needs one address for it, and an exception names a kind: blank lines after functions, none after attributes.
- **An address names a place of the grammar, not of a parsed tree.** A gap has no node, and a query can't find it.
- **An address belongs to a kind, never to where the kind stands.** Where a place takes fewer forms than the kind has, the grammar gives the place a kind of its own (the user, 2026-11-20: "Own kinds"): the declaration in the header of typescript's `for` has no `;` of its own, so no option can take that `;` away.
- **The narrower address wins.** A declaration holds for its address and everything below it. Of two that reach the same place, the one that reaches fewer wins; two that overlap without one holding the other are refused.
- **One gap has one address.** Where a token encloses a list, the gap inside it is the token's (`"{"/after`), and the list's `start` and `end` are for lists nothing encloses. An empty list keeps its bare delimiters without an address of its own, because the writer drops an indent that its dedent follows. *Some gaps in rust, typescript and scm still have both, so one setting can lose to the other.*

**Labels.** Bodies open differently: `{` in rust, a slot in typescript's object type, nothing in python. A label gives one name to many addresses. It reads as a place of a kind that the grammar doesn't have, and may not take the name of one it has:

```ts
options: {
	body: { before: preference('indent'), after: preference('dedent') },
	_labels: { 'block/"{"/after': 'body/before', 'block/"}"/before': 'body/after' }
}
```

`_labels` says which addresses belong together. The value is declared once, under the label. An address that belongs to a label can still declare a value of its own: that changes its default and leaves it in the group.

**In TypeScript** an address is a nested object with camel-cased names, a token under its name: `block: { lbrace: { after } }`, `body: { before }`. The generator writes each kind's places once, on the kind's namespace (`T.Block.Hints`), and `Options` is mapped from those, so the types and the native reader come from one table. They stand on the namespace because a member on the node's own type made the type-check of the whole package slower.

### Non-structural formatting

**Proposed extension.** A grammar can use the same `options` block to choose a scalar spelling while preserving the requested portable path, supplied structure and any explicit low-level kind. The target can select among equivalent concrete spellings during construction. The first uses are identifier case and literal spelling. Identifier case can change which name the program refers to. Literal formatting must preserve the exact value and type. Both use one opt-in at construction. The [builder](2026-12-25-portable-api-design.md#non-structural-formatting) stores the resulting text. Reads, queries and rendering then see the same spelling.

**Identifier preferences.** Add `case` as a choice on an identifier or an identifier slot. A Python grammar could declare these defaults.

```ts
options: {
  identifier: { case: preference('snake_case') },
  class_definition: { 'name:/case': preference('PascalCase') }
}
```

The identifier rule supplies the default. The narrower `class_definition/name:/case` address applies when building that slot. Use the destination grammar address and its existing labels. Portable paths need no separate configuration. Generate the typed options from the same declarations. Reject unknown addresses, case values and attempts to apply `case` to non-identifier slots. An absent preference or an explicit `preserve` leaves the spelling alone. The other proposed choices are `camelCase`, `snake_case`, `SCREAMING_SNAKE_CASE` and `PascalCase`.

The shared `coerceScalarFormatting` switch defaults to off. It controls whether portable and loose builders format caller-supplied scalars. The preference determines how. Resolve the choice at construction using the existing engine options and grammar defaults. For example, `render: { identifier: { case: 'camelCase' } }` at engine creation overrides the grammar's identifier default. A slot can still have a more specific preference. No style inference is proposed for scalars.

Generate the engine options and per-render subset from the same declarations. Exclude new build-only choices from the per-render type and reject them at runtime on a render call. Keep existing render options compatible. A per-render override cannot change stored scalar text. Changing a spelling requires building from the original input again. [Section 7](#7-what-an-option-may-not-do) still governs rendering.

#### Literal preferences

Reuse each grammar's existing `preference(...)` addresses. [TypeScript](../../../packages/typescript/grammar.sittir.ts) already declares `number_hex/radix_prefix:`, `number_float_scientific/marker:` and `quotes/style`. [Python](../../../packages/python/grammar.sittir.ts) uses `integer_hex_plain/radix_prefix:`, `float_scientific/marker:` and `string_start/quote:`. Generate the applicable choices from the target grammar. Do not add a portable spelling table or a second toggle.

| Preference | Example before | Example after | Scope |
| --- | --- | --- | --- |
| Radix prefix | `0Xff` | `0xff` | Same base, only where both prefixes are legal |
| Hex digit case | `0xDeadBeef` | `0xDEADBEEF` | Hex digits alone, independent of prefix and suffix |
| Digit grouping | `1234567` | `1_234_567` | Group integer digits from the right, using the separator admitted by the form |
| Exponent marker | `15e2` | `15E2` | Keep the mantissa, exponent, sign and float form |
| String quotes | `'userID'` | `"userID"` | Equivalent ordinary string delimiters, with identical decoded content |

For example, these proposed additions extend existing TypeScript declarations. `digitCase` selects `upper`, `lower` or `preserve`. `digitGrouping` accepts a positive group width, `none` to remove optional separators or `preserve` to keep the builder's input. Omission adds no normalization.

```ts
options: {
  number_hex: {
    'radix_prefix:': preference('0x'),
    digitCase: preference('upper'),
    digitGrouping: preference(4)
  },
  number_float_scientific: { 'marker:': preference('e') },
  quotes: { style: preference('double') }
}
```

With those choices, an eligible `0Xdeadbeef` becomes `0xDEAD_BEEF`. Keep digits exact, including leading zeros. Group only the integer digit run, excluding signs, prefixes, fractions, exponents and suffixes. Never round through a host number. Validate declarations at generation and engine overrides at creation. Reject an unsupported choice such as grouping on a grammar without digit separators.

**Limits.** Apply these choices only within the selected literal form. Preserve both the portable path and the target's type, precision, signed zero, suffix semantics and decoded content. Keep fixed tokens such as Booleans and null under the target builder's normal rules. A valid preference that cannot safely apply to one value leaves that build unchanged. Invalid input still takes the ordinary diagnostic. See the [literal controls](../probes/2026-12-31-literal-lowerings.md#scalar-formatting-controls).

#### String quotes

**Current state.** Ordinary strings already share `literal.string`. A quote preference has two different representations in the six target grammars. The option addresses, accepted values and selection mechanisms differ.

| Target | How it represents a choice |
| --- | --- |
| [TypeScript](../../../packages/typescript/grammar.sittir.ts) | The label `quotes/style` addresses `string/variant`. The [generated option](../../../packages/typescript/src/options.ts) selects `StringSingle` or `StringDouble`. These are distinct concrete kinds. |
| [Python](../../../packages/python/grammar.sittir.ts) | `string_start/quote:` selects an opening spelling. The closing delimiter must match. The [builder tests](../../../packages/python/tests/delimited-content.test.ts) show a single quote preference yielding double quotes for supplied content containing an apostrophe. |
| Rust, Go, Java and C# | Ordinary strings use double quotes. A character, raw string, text block or verbatim string has its own rules. None is an alternative quote style for an ordinary string. |

**Shared behavior for this proposal.** A preference orders legal spellings of an otherwise unconstrained ordinary string. Resolve it through the destination builder before committing to a concrete kind or delimiter pair. A TypeScript builder can choose between two kinds at that point. Python can choose a matching pair. Never change the kind of an existing node, override an explicitly requested variant or reinterpret a strict input. No quote option belongs on the portable structure.

- For a decoded value, select a legal spelling and encode once. Reparse to the same string value, including quotes, backslashes and newlines.
- For supplied parts, keep each text and escape child intact. Prefer a compatible delimiter over inserting escapes or silently changing the child sequence. If neither delimiter works, keep the builder's normal diagnostic.
- Stay within the requested string form. Triple quotes, raw prefixes, templates, interpolation and character literals cannot be selected to satisfy a single or double quote preference.

The [shared delimiter checks](../../../packages/common/src/delimited-check.ts) validate content. A common user-facing option would also have to map a style to the appropriate variant or delimiter spelling. A label alone does not translate these values. The public spelling of that option remains open.

## 4. What a gap holds by default

**A space, unless something is declared** (2026-09-14). A space between two tokens never changes what they are, while two tokens written together can become a third: `a - -b` as `a --b`, or two slashes as a comment. So what nobody thought of is correct, if not pretty, and what is declared is the good looks.

**Tightness is declared on the token, then on the kind.** `_` holds a row for each side of a token that is tight wherever it stands: the inside of brackets, both sides of `.`, the side before `(`, `,` and `;`. The rows that many languages share are written once (`sharedPunctuation`), and a grammar spreads them into its `_` and adds its own. A kind overrides a row for itself.

**A bracket at the edge of a kind passes its default outward, weakly.** The gap before the `(` of an argument list is the edge of `arguments`. It takes `"("/before: tight` from the token, at a strength that any declared neighbour beats:

| written | why |
| --- | --- |
| `f(x)` | nothing is declared after a name, so the `(` decides |
| `if (x)`, `return (x)`, `async (z) =>` | a keyword's sides are a space, declared |
| `y = (x)` | the sides of `=` are declared |
| `return;` | tight before `;` is declared as well, and tight beats a space |

The same holds for a token that comes first only because what stands before it is absent: rust's leading `::` gives way to the space after `use` (`use ::a::B`) and is tight between two segments (the user, 2026-12-12). A template follows its tag without a space (the user, 2026-11-19).

Two fixed tokens beside each other follow the same declarations. There the generator writes the text at once and no option exists.

## 5. Where several marks meet

A render function asks: it hands the writer text, wishes for the gap, and moves of the depth. Whatever was asked for at one gap is weighed when the next text arrives. Strength decides first:

| strength, weakest first | who asks |
| --- | --- |
| fallback | nobody: the space |
| cascade | a token at the edge of its kind (section 4) |
| declared | the grammar's options, a keyword's space, and what the caller's options name |
| slot | a parsed list that kept its source's choice |
| trivia | whitespace or a comment beside a node |

Between equals the rank decides: a space, then tight, then a line break, more breaks above fewer. Tight beats a space because it is meant for this place, while a space only says that no word is glued here.

- **A blank line beside a node** doesn't shrink the gap: the larger of the two stands. So does the line break that a comment needs behind it.
- **A gap lies between two things.** What was asked for before the first text or after the last is dropped, so a node rendered on its own has no whitespace around it. Kept are the two ends of a whole file, a whitespace token of the tree, and the break after a comment that ends only at a line end.
- **A comment that ends its line** holds a line break for whatever follows. Nothing takes it away. Where the line may not end, the comment goes to its end ([below](#a-comment-that-ends-its-line)).
- **Depth** is moved by `indent` and `dedent`, and paid by the first text of a line, at the depth of that moment. So the closing bracket stands at the outer depth. An indent whose dedent comes before any text is dropped with its line break: `{}`.
- **No line ends in a space.** A space held before a line break is dropped.

### A comment that ends its line

*Approved (the user, 2026-12-31): its place is the end of the line, past a following `;` or `,`. In a list it stays beside its item where the line may end behind the `,`, and one on the last item goes to the end. A doc comment never moves. Not built. Today it is written where it was set, so `return // c⏎x` returns nothing.*

`// c` and `# c` run to the end of their line, so whatever follows one stands on the next. The writer decides at the gap the comment was set in, when it knows the text that comes next. Three questions, in this order:

| at the gap | what happens |
| --- | --- |
| 1. Is the next text a `;`, a `,` or a closing `)`, `]` or `}`, with no line break asked for before it? | That text is written first, as often as one follows. Then question 2 is asked of the gap behind it. |
| 2. Does the line end here anyway, or may it? | The comment stays, and its line ends. |
| 3. Otherwise | The comment is **held**, and written where the line ends. |

| edit | written |
| --- | --- |
| `// c` before the value of typescript's `return y;` | `return y; // c` |
| `# c` before `y` in python's `x = y` | `x = y # c` |
| `# c` after `a` in python's `if x: a; b` | `if x: a; b # c`: past the `;`, but the line may not end there either. No bracket is open, and on a line of its own `b` would leave the `if` |
| `// c` before `b` in `f(a, b)`, every language | `f(a, // c⏎b)`: the line may end there, so nothing moves |
| `// c` after `a` in `f(a, b)`, every language | `f(a, // c⏎b)`: past the `,`, and there the line may end |
| `// c` after `b` in `f(a, b);`, with or without a trailing `,` | `f(a, b); // c`: past the `)` and the `;` |
| the same where the list has a line for each item | `b, // c⏎)`: a line break is asked for before the `)`, so the comment stays with its item |
| `// c` after `y` in `{ return y; }` on one line | `{ return y; } // c` |
| `// c` after the `T` of typescript's `interface I { a: T; }` | `a: T; // c` |

**A line ends anyway** where the gap has a line break that the comment didn't bring itself, as between two statements, and at the start and the end of what is rendered. So a comment above a statement stays there, in python too.

**Where the line ends.** A held comment is written before the next line break of the output that stands between two tokens. It doesn't stop at a gap where a line only *may* end: the line ends where something else ends it.

- **A statement over several lines** has the comment on its first line: `return {⏎    a: 1,⏎};` becomes `return { // c⏎    a: 1,⏎};`.
- **A line break inside a token** isn't one: a template or a string over several lines, a block comment, python's `\` with its line break. The comment goes on to the next.
- **A copied piece of source** counts with its own line breaks. `return ` before a copied `{⏎a: 1⏎}` puts the comment behind the `{`.
- **With no line break left,** it stands at the end of what is rendered.
- **Nothing else releases it.** It passes the end of the node it was set in and of every node around that one, and a copied piece of source is no end either.

**Several on one line** stand as they do today, only further along: the first ends the line, and each further one has a line of its own below. Today `// c1` and `// c2` after the value of `return y;` print `return y // c1⏎// c2⏎;`. Each brings the line break behind it, so two never read as one comment. Those below stand at the deeper of the two depths around them:

| edit | written |
| --- | --- |
| `// c1` and `// c2` before the value of `return y;` | `return y; // c1⏎// c2` |
| `// c1` before the value of `return f(a, b);`, `// c2` before `b` | `return f(a, // c1⏎// c2⏎b);`: `// c2` ends the line, so the held one goes first |

A comment that already ends a line of a copied piece counts as the further one, and goes below in the same way.

**What comes with it.** A held comment stands after a space, as any comment behind code does. The line breaks it brought, its own and those the caller put beside it, leave the gap with it, and the gap is weighed as if it had never been there. Its text doesn't count towards the [line width](#9-line-width).

**Whether a line may end at a gap** is one fact, and the options and the line width need the same one ([section 7](#7-what-an-option-may-not-do)). It is never written by hand for the sake of comments. There are two kinds:

| language | the fact |
| --- | --- |
| typescript, go, rust, java, c# | One for each gap, derived as section 7 says. Where a gap's neighbours disagree, it is no. |
| python | Not one for each gap: `a +⏎b` is right inside brackets and wrong outside. A line may end while a `(`, `[` or `{` is open, and nowhere else. The writer counts the brackets it writes and copies. Python's `layout.newline` tells it to, and no other language pays for it. |

- **The fact is only as good as the grammar.** Typescript's and go's have to refuse the breaks their compilers refuse before it is derived from them. Python's rule doesn't wait for its grammar.
- **Rust, java and c#** take a line break nearly everywhere, so there almost nothing moves. Until their fact is derived, a comment stays where it was set, as today. Question 1 holds there from the start.
- **Question 1 needs the fact elsewhere,** since the line has to end somewhere behind the text a comment passes. Without it, typescript's `(a) => b` becomes `(a) // c⏎=> b`, which is refused, and python's `x = f(a), b` becomes `x = f(a), # c⏎b`, which says something else. Until typescript and go have the fact, a comment passes only `;` and `,` there, and until python counts its brackets, nothing.
- **A gap without such a comment pays nothing.** The questions are asked where one is set.

**A doc comment never moves.** It says by its place what it documents: past the `,` of `a: u8 /// d⏎, b: u8`, rust reads it as the documentation of `b`. Rust's and c#'s `///` stay where they were set. Typescript, go and python have no doc comment that ends its line.

**What it costs:** read back, a moved comment belongs to the statement or to the next item, no longer to the value it was set on.

**Prior art:** prettier's `lineSuffix` holds a comment until the next line break, and black moves one to the end of its line. Prettier also goes past a following `;` and `,`. Neither keeps two apart: both write `// c1 // c2`. The writer already holds a node's trailing comments past the tokens its owner writes after it (`SpacingWriter::defer_trailing`); a held comment goes further, to the line break.

## 6. Spaces the language needs

Two things are the writer's own, whatever was declared.

**Two words never touch.** Where a word character would meet another one, a space is written. If they could stand side by side, the lexer would have read one word.

**Two tokens never join into a third** (the user, 2026-11-12). The writer puts a space where the two would be read as another token *at that place*: rust's `& &a` after `return`, not after `=`; `>>` stays tight in nested generics.

Only the writer can decide it: whether an optional neighbour is there depends on the node, and the first character of a copied piece is known only then.

**Where it comes from.** For each place the generator reads the parser's own table: which tokens can follow, and would they lex as one. The table claims too much, so every claim is tried: the parser reads the shortest text with and without the space, and the space stays only where the trees differ (the user, 2026-11-12). Where the parser's states disagree about a place, the space is written (the user, 2026-11-12: "Any state arms it"): a few outputs have a space they don't need, and none reads differently.

**A token whose text varies is marked by its own kind.** A whole number before a `.` would read on into a longer number, so `1.toFixed()` is written `1 .toFixed()`; `1.5` and `0x1` are tokens of other kinds and need no space. The place before the `.` can't carry the mark, because a name that ends in a digit can stand there too, and `a1.b` must stay as it is. The generator therefore tries such a token with one text for each character it can end in, and a place's mark counts only after punctuation.

The result is `.sittir/join-seams.json` in each grammar, one record per line, stamped with the hashes of the parser and of the facts the parser doesn't hold (the user, 2026-11-13). Generation derives it again when a hash differs, and a test derives every grammar anew, because no hash sees a change of the derivation itself.

One table for the whole grammar, without places, isn't enough: tried on the corpora, it repaired nothing and put a space into six outputs that were right.

## 7. What an option may not do

**An option never changes what the code says.** A value that would isn't offered by the type and is refused when the options are read.

| what stands against it | example | state |
| --- | --- | --- |
| any whitespace here is content or an error | after the `"` of a string, between C#'s `$` and `"` | built. The gap has no address at all (the user, 2026-11-27) |
| the token beside it takes the whitespace into its own text | after `// c` only a line break stands | built. Each token's pattern says which whitespace may stand beside it |
| a line break makes another token of its neighbours | rust's `#!⏎[a]` is no attribute, and `1.⏎max(2)` starts with a float | not built |
| a line break ends the statement | typescript's `return⏎x`, python's `x =⏎y` | not built |
| a statement without `;` goes on in the next line | typescript's `a⏎(b)` is a call | not built |

The first fact is derived with the joins of section 6: a space is put into the gap, the text is parsed again, and if the space ends up inside a token, or the parse fails, the gap takes nothing. It is never written by hand in a grammar.

*Not built: line breaks that mean something.* Today `returnStatement: { returnKeyword: { after: kinds.Newline } }` compiles and writes `return⏎x;`, which is two statements. Under `statements: { terminator: kinds.AutomaticSemicolon }` the statements `a;` and `(b);` come out as `a⏎(b)`, which is one. What a grammar has to say about this it says once, in `grammar.sittir.ts` and never as an option (the user, 2026-10-08):

- **Typescript declares the automatic semicolon as the pattern it is:** a line break that no continuing character follows (`(`, `[`, `.`, an operator, a backtick). The rest is derived. Where that token could be read in a gap, the gap takes no line break. Where the next text begins with a continuing character, the writer writes the `;` although the option asks for none.
- **Python declares how a break is spelled:** plain inside `()`, `[]` and `{}`, and with a `\` before it everywhere else. Its key is `layout: { newline: { outside, within } }`. The break between two statements is a token of its own and isn't concerned.
- **The other places are found by trying,** as the first fact is, with a line break in place of the space. Rust's two come out of that.
- **Where the parser takes a line break that the language's compiler refuses,** the grammar is repaired ([shared grammar rules](2026-12-25-grammar-rules-design.md#1-what-a-grammars-layer-is-for)). Typescript has two such places, after `throw` and before `=>`. No option works around it.

## 8. Blank lines between groups

A **run** is several items of one kind in a row: a block of `use` declarations. Its address is the gap after its last item:

```ts
render: {
	sourceFile: {
		statements: {
			_: { run: { after: kinds.Blankline } },
			attributeItem: { run: { after: kinds.Newline } }
		}
	}
}
```

| items | without | with these two |
| --- | --- | --- |
| `use a;` `use b;` `fn f() {}` | `use a;⏎use b;⏎fn f() {}` | `use a;⏎use b;⏎⏎fn f() {}` |
| `#[test]` `fn t() {}` | `#[test]⏎fn t() {}` | the same: an attribute has its own entry |

- **One kind** is the parser's kind. A wrapper that has no entry of its own counts as the node it holds, so typescript's `export` groups by what it exports. A coarser grouping, by role or supertype, separated no better in the corpora.
- **Only the end of a run has an address.** The next item's `before` meets it at the gap and section 5 decides, so a kind that asks for two blank lines before itself gets them, also after a run that asks for one.
- **Unset, nothing changes:** the gap takes the item's own `after`.
- A grammar declares the addresses for its lists of statements. Rust has them. The generator writes the comparison of neighbours only for such lists.

## 9. Line width

`layout.width` is a number of columns. Unset, no list is broken and the writer does no extra work. Set, a list that doesn't fit its line is broken, one item per line:

| built, at width 12 | written |
| --- | --- |
| `send(alpha, beta)` | `send(⏎    alpha,⏎    beta,⏎)` |
| `f(g(a, b), c)` | `f(⏎    g(a, b),⏎    c,⏎)`: the inner list fits its new line |
| `send(alpha, beta)` with the caller's own option for the gap after `,` | `send(⏎    alpha, beta,⏎)`: a gap the caller set isn't touched |

**How a list is judged** (the rule is called `group`):

- The outermost list is judged first. It stays on its line if its text, and what follows it up to the next possible line end, fits. *Where only what follows is too long and the last item ends in a list of its own, that inner list breaks instead ([issue 1682](https://github.com/refactory-lang/sittir/issues/1682)).*
- It is judged by its first line, so the block of a callback doesn't tear the call's arguments apart.
- If it doesn't fit, every gap of it that may break does. Its items stand one level deeper, and each inner list is judged on its new line.
- A list that already has a line break in one of its gaps, from a comment for example, breaks its other gaps too.
- A tab counts as two columns. That is fixed, because an option for it would read as if it changed the output (2026-10-09).

**Which gaps may break:** the one before the first item, the one after a separator, and the one after the last item. A list without separators, such as a file's statements, isn't concerned. The gap has text on both sides, takes a line break, and nobody set it: neither the caller's options nor whitespace beside the node.

A list that no bracket encloses follows the same rule. *So a long `let x = …;` in typescript becomes `let⏎  x = …⏎;`, which no formatter writes ([section 16](#16-later)).*

**What stays long:** a chain of calls, operators between expressions, the contents of a macro, a long string. The width counts characters: a wide or a combining one is one column.

**Which nodes:** everything the writer writes, a node rendered on its own from column 0 included (the user, 2026-12-13). A copied list stays as it is. [Reformat](#11-reformat) breaks it. A copied item of a list that breaks moves one level deeper with it. *Today only its first line does ([issue 1680](https://github.com/refactory-lang/sittir/issues/1680)).*

A grammar takes part by declaring `layout: { newline: 'lists' }`. Python can't yet, because outside brackets its line break needs a `\` ([section 7](#7-what-an-option-may-not-do)). When it does, only its lists inside brackets break: a width never writes a `\` (the user, 2026-10-09).

## 10. A trailing separator only when broken

`Delimiter.TrailingIfBroken` writes the last separator when the list is broken and not when it stands on one line, as rustfmt does. It exists where the grammar allows a trailing separator.

- **Rust's lists take it by default.** The fields of a struct and the variants of an enum always end in a comma. The patterns of a tuple take none by default, because a comma has a meaning there: `(a,)` is a tuple and `(a)` isn't. Nor do struct literals and struct patterns, because rustc refuses a comma after `..base` and `..`.
- **Without a width** a list counts as broken when a line break stands after its opening or after one of its separators. A break before the closing bracket alone comes too late for the comma (the user, 2026-12-14).
- **A parsed list that stood on several lines and ends in a comma** is read as having this delimiter, where its grammar offers it: a writer that puts it on one line leaves the comma out (the user, 2026-12-25). *Not built. Today `g(⏎a,⏎b,⏎)` with another first item is written `g(x, b,)`.*

## 11. Reformat

*Not built. Approved as the goal (the user, 2026-12-25).*

`engine.render(node, { reformat: true })` writes a parsed node anew and copies nothing. Two spellings of one type become equal, and sittir can be compared with a formatter. Without it the render of a parsed file stays as it is.

**It takes from the options** every gap, the indentation, and every choice among equal forms: delimiters, separators, a leading `|`, a trailing comma. With a width set it breaks the lists that are too long (the user, 2026-12-25).

**It takes from the source:**

- every node's kind and form, and every text no option governs;
- the comments, each on its side and with its place: alone on its line, or at the end of one;
- one fact per gap between list items: whether it holds a blank line. Several become one, unless the options ask for more there;
- the text of what didn't parse, as it stands;
- what the caller put beside a node, whitespace included.

It never moves a comment to another side, save past a `;` or a `,` ([section 5](#a-comment-that-ends-its-line)), never joins a comment that stood alone onto code, and never computes any other fact about the source's gaps. An extra that is only whitespace, such as python's `\`, is layout.

**Checks, in both storages:** the output parses to the same tree. Every comment is there once, in order, in the same relation to its line. Formatting the output again changes nothing. Rust's or-pattern over several lines with a leading `|`, and typescript's union, equal their one-line forms. Both storages give the same bytes. `styleFrom` over a file, then `reformat` of that file, gives back its list spacing wherever the file is consistent.

**Measured:** its cost per node against today's render, and against oxfmt on the same files and the same machine. Published numbers come from CI.

## 12. A style taken from files

One detection reads how source is formatted and returns it as options (the user, 2026-12-25: "Both, one detection"). It runs only when someone asks.

| call | the source | state |
| --- | --- | --- |
| `engine.parse(source, { adoptStyle: true })`, and `read` | the one at hand | takes the indentation and the whitespace at the file's two ends |
| `await engine.styleFrom(...paths)` | files, all votes counted together | not built |

Both lay what they found under the options of `createEngine` and over the grammar's defaults. It holds for every later render of the engine, until the next such call. An engine that must keep two styles apart is two engines.

- **`styleFrom` takes paths of files and nothing else.** "A tree is not a concept from an engine's pov anymore" (the user, 2026-12-25). A path's type is `SourcePath<G>`, a text that ends in one of the language's file types, and `engine.isSourcePath(p)` narrows a computed one. There is no other check: a file of another language parses with errors, and little is found in it.
- **It returns** the options now in force, each marked `detected`, `defaulted` or `set`.

**What is detected** is every address a source can show:

| fact | how it is found |
| --- | --- |
| indentation | the step that lines add most often, so deep nesting doesn't vote |
| line ending | the most frequent one |
| the file's two ends | as they are |
| gaps between statements | one vote per gap: after an item of any kind, after a run, and after an item of one kind where that differs from the rest |
| gaps and choices in other lists | one vote per list, however long it is |
| width | the longest line, a tab counted as two, rounded up to the next ten |

- **A tie or no occurrence finds nothing,** and the default stands. An entry for one kind needs at least three gaps (the user, 2026-10-08).
- **It reads gaps as the render does,** with one classification for both.
- **A gap that departs from the file's own pattern is evened out,** where the writer writes it. An untouched part is copied, so it keeps such a gap.
- **What the corpora show:** real files are consistent enough. In rust, 248 of 297 gaps between two `use` lines hold no blank line and 80 of 124 gaps after such a block hold one; 566 of 567 gaps after an attribute hold none. The counts and their scripts are in the [probes](../probes/2026-10-02-layout-table/README.md).

## 13. Formatting files

*Not built.*

| call | what it does |
| --- | --- |
| `await engine.applyStyle(...paths)` | formats each file in place |
| `await engine.checkStyle(...paths)` | says which files would change, and writes nothing |

Both format with [reformat](#11-reformat) and the engine's own options, and take none of their own. Paths are typed as in `styleFrom`. The job is a formatter's, so that it can be measured beside one: no code of the caller runs for a file.

For each file, all in native code: read, parse, write anew, compare, write the file if it changed, release the parse.

- **The result** is one entry per path, in order: `{ path, changed, errors }`, or `{ path, refused }` with the reason, when a file can't be read, isn't UTF-8 or can't be written. One refused file stops no other. A file with parse errors is formatted all the same.
- **One file twice,** also under two spellings of its path, refuses the call before any work.
- **Threads.** `createEngine({ threads })` sets their number; the machine's own is the default. An engine in object storage refuses the option. Each thread has an engine of its own with the caller's options, and they share only the read-only tables. Files are handed out largest first, in chunks of at most 8 files or 128 KiB, and no thread holds more than one parse. JavaScript's thread stays free, and the calling engine isn't touched.
- **The bytes are the same** for any number of threads, and the same as writing each file alone.
- **Refused by name:** object storage, and an engine with a `render`, `parse` or `file` interceptor, because native threads can't call JavaScript.
- **Files are written** as the [file spec](2026-11-10-native-file-io-and-format-batch-design.md#the-native-writer) says: in place, and only when their bytes change.

**Measured** against `oxfmt --write` and `oxfmt --check` with 1, 2, 4 and 8 threads, on the same files with the same line ending: time as a ratio, and peak memory. A probe of read, parse, render and write over matter.js (2,410 files, 17.6 MB) took 1.74 s on one thread and 0.33 s on eight.

Not planned: `worker_threads` as a feature of sittir (a caller can run workers), and splitting one file's render across threads, which gained about 5 % in the same probe.

## 14. How the writer does it

- **The options are resolved once,** when an engine is made or a call brings its own: every declaration goes into one table with one entry per place, the wider ones first. A render reads a place with one index.
- **One writer.** Every generated render function writes through `RenderSink`, and `SpacingWriter` (`rust/crates/sittir-core/src/spacing.rs`) is its one implementation. The writer is made once per render, at the root. A copied piece of source goes through it as well.
- **Two outputs.** Without a width the writer's bytes go straight to the result. With one, a list's line is recorded from its opening to the line's end, judged, and written: one line's record and the open lists are all it holds. The choice falls once, when the writer is made, so a render without a width pays nothing. With one, the prototype's writer took 1.7 to 1.8 times as long, 6 to 7 % of a whole render.
- **Beside a bracket two words can never touch.** The generator could mark such gaps, and the writer would skip its test there. That changes no output, and nobody has measured what it saves.

Considered and dropped:

| idea | why not |
| --- | --- |
| a table of the whole file's rows, laid out at the end | a line is enough, and the file's text needn't be held twice |
| rendering a list twice, flat and broken | inner lists would be rendered again at every level, and a list doesn't see what follows it on its line |
| spaces as rules of the grammar | two optional neighbours can't be told apart there, nor the edge of a copied piece |
| storing how each source gap differs from the options | the user, 2026-11-15: "We are giving too much up just to preserve whitespace" |

## 15. Checks

- **With nothing set, nothing moves.** Every validation row and every generated render stays byte-identical when an option is added, and the paired benchmark stays within its own noise.
- **Breaking never changes the parse.** Breaking every gap that may break, in every validator case, keeps every count.
- **No default is only an accident.** `.sittir/seam-census.json` records for each gap where its default comes from. The number of gaps with the bare fallback is known and falls.
- **How far from the formatter:** `sittir tool default-diff` rebuilds idiomatic source with the default options and names the address behind each difference. `rebuild-gaps` does it for sittir's own generated files.

## 16. Later

- Lists: `fill` (as many items on a line as fit), a single item that hugs its brackets, a single item without brackets that stays on its line, operators first when a long `+` or `&&` breaks. The option that chooses between rules comes with the second rule (the user, 2026-12-13).
- Columns that line up, as in macros and comments.
- Python: a body on one line, `def f(): pass`, as an option.
- Labels and the facts of section 7 as captures in `bindings.scm`, beside the vocabulary's.
