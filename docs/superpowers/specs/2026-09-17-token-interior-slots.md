# A token's interior is its slot structure

**TextRef amendment (2026-12-21).** The [hydration rule](2026-12-16-textref-rendered-text-design.md#model-slots-after-hydration)
supersedes the coordinate-only read, extraction on wrap and native matcher
restrictions described below. Hydration projects each structured token once
into the same scalar fields as a build. Wrappers may still be lazy. The model
rules, greedy capture order and portable scanner contract continue to apply.

**Original status.** Implemented for every kind in the census. Generalizes item 3 of the minor factory-ergonomics
page (`docs/archive/superpowers/specs/2026-09-17-factory-ergonomics-minor.md`), which becomes its first
application. Builds on the text-content design
(`docs/archive/superpowers/specs/2026-08-26-text-content-vs-source-provenance.md`): a read node is a
coordinate, a built node is a native node.

---

## Problem

A text leaf's factory takes the token's whole text, and its `$text` is the
whole text on read. Where the token always carries a fixed affix, the
caller writes it and the model does not know it is there:

```ts
ir.charLiteral("'a'")   // → 'a'
ir.charLiteral('a')     // → a — nothing tests it; invalid output
ir.shebang('#!/usr/bin/env rust-script\n')
ir.metavariable('$x')
```

The parser knows more than the model uses. `char_literal` is
`token(seq(optional('b'), "'", …, "'"))`; the delimiters and the optional
byte prefix are members of the rule, flattened to one text only because the
model treats a token as opaque. And where a token is one regex — `shebang`
`/#!.*/`, `metavariable` `/\$[a-zA-Z_]\w*/` — the regex has structure the
author could name and nothing reads.

Meanwhile `renderAs` gives an external symbol a semmetree-side rule body because
the parser has none. It is the right idea applied only where it was forced.

## Decision

**A token's interior is its model rule.** The model does not flatten a token
to one text. Inside `token(…)` / `token.immediate(…)`:

- a **string member** is template text — written on render, stripped on
  read, never stored;
- a **pattern member** is a text slot;
- an **`optional(string)`** is a presence flag, as any optional keyword
  (`{ b: true }` — the name is the text of the flag, as any unwrapped optional keyword would derive it);
- a **`field(name, …)`** names the slot it wraps; an unnamed pattern member
  in a token with exactly one pattern is the kind's content.

**A capture group is a field inside a regex.** Where a token is a single
pattern, a named group names a slot: `/#!(?<content>[^\n]*)\n/`,
`/\$(?<name>[a-zA-Z_]\w*)/`. The text outside the groups is template text;
the groups are slots. The lexer does not distinguish a capturing group from
a non-capturing one, so the group is parse-side inert and model-side a
field. A pattern with no group stays whole-text — `identifier`, `integer`
— which is where the line falls: the author draws it with a `(?<…>)`,
and the compiler never guesses.

Every consumer follows the one rule: the factory takes the slots
(`ir.charLiteral('a')`, `ir.charLiteral({ content: 'a', b: true })`, `ir.metavariable('x')`),
the type is the slots, the template writes the literal runs around them,
the guard tests each slot's own pattern, and the reader projects the token's
text through the same structure into the same slots. `$text` of a read
leaf is its content, not the token.

Content is the body as written: an escape stays escaped (`\n` is two
characters). Structure is the affixes and flags, nothing else.

**`renderAs` keeps its one job.** A model rule where the parser has none —
an external symbol. A token that has a parse rule never needs it; its
structure is read from the rule.

## The projection is a closed set

The reader realizes a parse node into the model rule's slots by exactly one
of these, classified at compile time from the pair (parse shape, model
shape). Anything else is a compile-time diagnostic.

| parse → model | on read | examples |
| --- | --- | --- |
| token → literals only | nothing stored; the text is fixed | `_automatic_semicolon`, doc-comment markers (`renderAs`) |
| token → literals around one slot | strip prefix and suffix, store content | `char_literal`, `shebang`, `#name`, `escape_sequence`, python `comment` |
| token → literals and several slots | anchored match of the model rule's patterns, slots left to right, each greedy | rust `integer_literal` (content and an optional suffix enum) |
| compound → text | store the whole span | `raw_string_literal` (the hybrid kind of the text-content design) |
| compound → compound, same slots | none; a render-only difference | separator and seam spacing, already derived rather than authored |

The second row needs no regex engine on the native side: the affixes are
literals of known length. The third row is one anchored expression with a named group per slot,
serialized once (`interiorOf`) and matched by `projectInterior` in the wrap
layer; the native crates keep the token whole and carry no regex dependency.

The match is the regex's own: slots take their text left to right, each greedy, which
is the longest match the lexer applies to the whole token. Rust `1u8` is content
`1` and suffix `u8`; `0x1f32` is content `0x1f32` and no suffix, because the hex
digits take `1f32` before a suffix can, as rustc reads it. Every split of a token
re-renders to the same bytes, so byte-identity never depends on the split; only the
accessor value does, and greedy is its definition. The compile-time diagnostic is
for the one case a reader cannot decide: an optional literal followed by a literal
that the two cannot be told apart at their first differing character.

## Two nodes, one fact

A read leaf is a coordinate until it is edited: untouched, it renders by
folding its span, affixes and all. A factory-built or edited node renders
through the kind's typed node, which holds the slots and writes the
literal runs from the rule. The two agree only because the reader strips
exactly the literals the template writes — one rule, read by both. Hence:

- `$text` of a read node is content, and every projection that builds a
  native node from a read node — the wrap accessor, `nodeToConfig`,
  `materializeWrappedNodeData`, the strict-rebuild emitter — sees content
  and never hands the typed node an affixed string, where the affixes
  would double.
- A `$with` setter or `markEdited` detaches the coordinate; from then on the
  typed native node renders the node from its slots.
- The Verbatim arm is never built from a factory node (it has no
  coordinate) and the typed arm is never fed a read node's whole text. Slot
  node enums already hold a Verbatim arm beside the typed leaf arm for
  text kinds; a structured token is that same pair.
- The reader's text-capture classification has one more case beside
  verbatim-whole and structured: content-with-affixes, stripped on read.

## Where it applies

The census is `.smtree/src/grammar.json`: a `token(seq(…))` whose first or
last member is a string, or a single pattern whose regex opens or closes on
a literal. Nine kinds across the three grammars:

| kind | parse rule today | what the model reads |
| --- | --- | --- |
| rust `char_literal` | `token(seq(optional('b'), "'", …, "'"))` | flag `b`, content, affixes `'` `'` — nothing to author |
| rust `escape_sequence`, typescript `escape_sequence`, python `escape_sequence` | `token(seq('\\', …))` | prefix `\`, content — nothing to author |
| typescript `private_property_identifier` | `token(seq('#', …))` | prefix `#`, content — nothing to author |
| python `comment` | `token(seq('#', /.*/))` | prefix `#`, content — nothing to author |
| rust `shebang` | `/#![\r\f\t\v ]*([^\[\n].*)?\n/` | re-authored: `/#!(?<content>[\r\f\t\v ]*(?:[^\[\n].*)?)\n/` |
| typescript `hash_bang_line` | `/#!.*/` | re-authored: `/#!(?<content>.*)/` |
| rust `metavariable` | `/\$[a-zA-Z_]\w*/` | re-authored: `/\$(?<name>[a-zA-Z_]\w*)/` |

Six kinds need nothing: their parse rules already carry the structure.
Three are single regexes and are re-authored with a named group. A regex
re-authoring is a `patches:` entry at the rule's path, like every other
authored fact — the `rules:` block is retired, and a placeholder that
replaces a pattern's regex is the spelling.

Rust's `lifetime` (`seq("'", identifier)`) and its line-comment markers
(`renderAs` externals beside a content leaf) are the existing precedents;
this design makes their shape the rule for tokens too.

### Comments

Comments are the case where all three token shapes meet, and the three
grammars already hold one each:

| grammar | parse rule | under this design |
| --- | --- | --- |
| python `comment` | `token(seq('#', /.*/))` | one content slot behind the `#` affix: `ir.comment(' note')` → `# note` |
| typescript `comment` | `token(choice(seq('//', /.*/), seq('/*', …, '*/')))` | the choice is hoisted above the token, so the parser has two token kinds, `comment_line` and `comment_block`, and `comment` is the supertype over them: `ir.comment.line(' note')` and `ir.comment.block(' note ')`, each arm literals around one slot |
| rust `line_comment`, `block_comment` | already structured — marker externals through `renderAs`, content leaves `line_comment_content`, `line_doc_content`, `block_comment_content` | unchanged; the shape the other two now take |

**A `choice` inside a token is a choice of tokens.** `variant()` in `patches:` on the arms of a token's top-level
choice hoists the choice above the token — `token(choice(A, B))` becomes `choice(token(A), token(B))` — before the
variants are minted, in the DSL layer both pipelines run. Each arm is then its own token kind with its own kindId and
its own interior (marker and content), and the parent is the supertype over them, so the forms need no dispatch of
their own: the reader sees the kind the parser issued. An arm that is not a seq led by a string is an error. The
parent, being an extra, is replaced in `extras` by its arms. Python's string prefixes (`f"`, `rb'`)
are the same shape on `string_start` and take the same treatment.

**Trivia is not touched.** A comment carried as trivia on another node
(`$trivia({ leading: […] })`) is verbatim text on the read side and the
render side alike, and stays so; this design covers a comment built or
read *as a node*. Typing trivia entries as comment nodes is a separate
design.

## Constraints verified

- tree-sitter 0.26.9 `generate` accepts `(?<name>…)`, preserves the pattern
  verbatim in `src/grammar.json`, and the generated lexer parses identically
  to the same pattern without the group (checked on a scratch grammar with
  `\$(?<name>…)` and `#!(?<content>…)`).
- `grammar.json` is therefore a sufficient source for the group names; the
  compiler reads them from the ground-truth artifact, not the DSL source.

## Gates

- `ir.charLiteral('a')` renders `'a'`; `ir.charLiteral({ content: 'a', b: true })`
  renders `b'a'`; a read `'a'` projects to content `a` with `b` absent; the
  rebuilt node is byte-identical to the read one. The same for each kind in
  the census.
- The guard rejects `ir.charLiteral("'a'")` by name.
- `read-render-parse`, `factory-render-parse` and `ir-render-parse` counts
  unchanged in all three grammars; the byte axis stays green.
- The generated strict rebuilds spell char literals, shebangs and
  metavariables by their content.
- The seam census does not change: template text inside a token is written
  by the leaf's own render function, and no seam is minted inside a token.

## Out of scope

- Decoding or encoding escapes. Content is the source spelling.
- A regex engine in the native crates; the multi-slot row waits for a grammar
  that needs it.
- Typing trivia entries as comment nodes.

## Amendments

### Three shapes, kept distinct

The design covers leaves the parser emits as one childless node, and it
takes their interior structure from exactly one place per shape:

| shape | parse node | where the interior comes from | examples |
| --- | --- | --- | --- |
| `token(…)` / `token.immediate(…)` over a rule | one node, no children | the rule's own members: strings are template text, patterns are slots, `optional(string)` is a flag, a choice is forms | typescript `comment`, `private_property_identifier`; rust `char_literal`; every `escape_sequence`; python `comment` |
| bare pattern | one node, no children | named groups the author draws in the regex; a pattern with no group has no interior and stays whole-text | rust `metavariable`, `shebang`; typescript `hash_bang_line` |
| structured rule with external pieces | a node with children | the parse tree itself; `renderAs` gives an external a body because the parser has none | rust `line_comment`, `block_comment` |

The first two are the subject of this design and share one read rule: the
node is stored whole and projected lazily. The third is the existing
compound path and is not changed; it is listed only because it is what the
first two come to resemble. Whole-text leaves — `identifier`, numbers,
string fragments — are the first two shapes with no interior, and nothing
about them changes.

### The model type follows the interior

The classifier reads a token's interior as if the wrapper were absent. A
single pattern, string or choice of strings keeps the leaf class it would
have unwrapped. A sequence of strings and patterns is a lexed pattern:
`AssembledLexedPattern`, model type `lexedPattern`, a compound class of its
own whose string members are immediate faces and whose pattern members are
its slots. Every seam inside it is immediate, and it is read as one text.

| interior | model type | as it would be unwrapped |
| --- | --- | --- |
| one pattern | `pattern` | `identifier`, `number` |
| one string | `keyword` or `punctuation` by word shape | `_automatic_semicolon` |
| a choice of strings | `enum` | rust `mutable_specifier` |
| strings and patterns in a sequence | `lexedPattern` | `char_literal`, `private_property_identifier`, python `comment` |
| a choice of such sequences | one `lexedPattern` per arm, hoisted into forms | typescript `comment` |

Consumers follow the class: what is particular to a lexed token is decided by
`instanceof AssembledLexedPattern`, and its factory, types, guard, render body
and lazy projection are those of a compound whose leaves are immediate. A bare
pattern with named groups is the fourth row, with the groups as its pattern
members.

A lexed pattern is one token, so its slots are text facets of that token. The
leaf rule already covers them, since a slot that holds text alone routes
nothing, so a lexed pattern needs no exception to it. A lexed identifier's
portable text is its content (`x`, not `$x`): its affix comes from its
vocabulary path or from the flag that reads it.

### The read side does not drill

**Current rule.** A childless token can have scalar slots. Wrapping, queries
and rebuilding read the hydrated values without matching the token again.
If projection fails, [opaque token storage](2026-12-16-textref-rendered-text-design.md#opaque-token-storage)
preserves the spelling and kind. This adds no portable arm for a grammar-owned
token. Its projection failure still raises a defect at the portable boundary.

**Historical behavior, superseded by the TextRef amendment.**

A token is one parse node with no children; the typescript parser gives
`// hello` and `/* block */` as childless `comment` nodes spanning the
markers. The reader therefore stores a token whole: `$text` is the token's
text, the node is a coordinate, and no projection runs on read. This
supersedes "`$text` of a read leaf is its content" above.

The interior rule shapes the construction side only. A factory-built node
holds the slots and no `$text`; the renderer takes the coordinate's span
when `$text` is present and the interior template, with immediate faces on
the string members, when it is not. Both spellings render the same bytes,
so the parse gates do not move.

The projection runs when a read node is wrapped, which is itself lazy: a
node nobody drills into is never wrapped. `wrap` matches `$text` against the
kind's `TOKEN_INTERIORS` entry and seats the slots as stored values, and
`nodeToConfig`, `materializeWrappedNodeData` and the strict-rebuild emitter
read them through the accessors. A read node and a built node satisfy one
shape, because the accessors answer the same questions on both; the
difference is where the answer is stored.

### Slot names come from the ordinary derivation

An interior member is named exactly as it would be outside the token: a
`field()` names its slot, and an unnamed member takes the name the
derivation gives any bare member of a sequence. No token-specific naming
rule exists; "content" above is what that derivation happens to yield for a
single bare pattern, not a rule of its own.

### Census, verified against `grammar.json`

No token in any of the three grammars has a non-terminal underneath: every
`token(…)` / `token.immediate(…)` interior is strings and patterns only
(22 rules: rust 6, typescript 11, python 5). Of these, the interiors that
mix a string marker with a pattern, and so gain structure, are:

| grammar | kind | interior |
| --- | --- | --- |
| typescript | `comment` | `//` + pattern, or `/*` + pattern + `/` |
| typescript | `private_property_identifier` | `#` + pattern |
| typescript, rust, python | `escape_sequence` | `\` + one of several patterns |
| python | `comment` | `#` + pattern |
| rust | `char_literal` | optional `b`, `'`, escape or pattern, `'` |
| rust | `integer_literal` | pattern + optional suffix string |

A bare pattern rule is a lexer token too — one childless node — so the same
read rule holds, and its structure comes from a named group in the regex
rather than from token members:

| grammar | kind | parse rule | authored structure |
| --- | --- | --- | --- |
| rust | `metavariable` | `/\$[a-zA-Z_]\w*/` | `/\$(?<name>[a-zA-Z_]\w*)/` |
| rust | `shebang` | `/#![\r\f\t\v ]*([^\[\n].*)?\n/` | `/#!(?<content>[\r\f\t\v ]*(?:[^\[\n].*)?)\n/` |
| typescript | `hash_bang_line` | `/#!.*/` | `/#!(?<content>.*)/` |

The rest (identifiers, numbers, string fragments, regex flags) are lexical
shape with no marker and stay whole-text. Rust's own comments are not
tokens: `line_comment` and `block_comment` are sequences of a marker string
and scanner externals in the upstream grammar, so the parser already emits
their pieces as children and the reader fills their slots from the tree;
`renderAs` there gives the externals a body, and nothing re-parses a token.
They are the shape the token-wrapped comments now take, not a precedent
for the reader.

### Realization

- **Link.** `compiler/token-interior.ts` rewrites a structured token into a seq of literals and FIELD-named slots.
  A presence flag is a slot-promoted literal (`nonterminal: true`), which flatten preserves. A bare pattern with
  named groups becomes a seq stamped `lexed`; the `regex()` patch placeholder authors the group, and a group beside
  non-literal top-level regex is an error.
- **Gate.** A token gains structure only when a string, flag or enum member sits beside a slot that contains a
  pattern. Admitted: rust `char_literal`, `integer_literal`, `escape_sequence`, `metavariable`, `shebang`;
  typescript `escape_sequence`, `private_property_identifier`, `hash_bang_line`, `comment_line`, `comment_block`; python `comment`,
  `escape_sequence`. Rejected by the gate (no pattern slot, or no literal member): python `line_continuation`, the
  whole-text leaves (`identifier`, numbers, string fragments, regex flags) and typescript `regex_pattern`, which
  has no top-level affix. Not reached: rust line and block comments (`renderAs` externals over content leaves).
- **One derivation.** `interiorOf` serializes the entries, the anchored expression and the slot config keys. Its
  consumers are `node-model.json5`, the `TOKEN_INTERIORS` table in `consts.ts`, the wrap projection, the leaf
  registry that resolves whole-token text in a loose position, and the per-slot guards. An optional member the
  neighbouring pattern could absorb is a compile-time error naming the kind and both members.
- **Consumers.** The raw builder guards each text slot with its own anchored pattern and names kind and slot on
  failure. The loose coercer accepts a bare string as the sole required text slot. The render template glues the
  members with adjacency marks and a lexed kind owns no seams and no kind edges, so the interior addresses that the
  old text leaf never used are gone from the options surface. The strict rebuild prints a text slot as its content.
- **Node.** A text slot is a `String` field of the typed node; the reader keeps `$text` for a lexed kind.

### Interior enums are text; forms are hoisted

- An interior enum is text-stored and typed as the union of its spellings; an interior flag is a boolean. Neither carries a kind id, because tree-sitter issues no symbol for a literal inside a token. Rust's `integer_literal.suffix` previously borrowed the ids of `primitive_type`'s tokens; it no longer does.
- A token whose body holds an alternation of forms is not one lexed compound: the DSL layer hoists the outermost alternation into one token kind per arm (see the token-form hoist design), and each arm is then a lexed compound of its own.

### String delimiters are derived, not read

A string's delimiters are mostly spelling. The one part that carries meaning is a Python string's prefix. Python's
`string_start` and `string_end` and Rust's `raw_string_literal_start` and `_end` are scanner tokens, so their
`renderAs` bodies are semmetree-only. Each body is a structured token whose fields name the facets:

| token | facets |
| --- | --- |
| python `string_start` | `prefix` (optional enum), `quote` (enum) |
| python `string_end` | `content` (the pattern `(?:\\[\s\S]\r?\n?)*`: escape pairs, each with the line break the scanner passes straight after it), `quote` (enum) |
| rust `raw_string_literal_start` | `prefix` (enum `r`, `br`, `cr`), `hashes` (the pattern `#*`), the literal `"` |
| rust `raw_string_literal_end` | the literal `"`, `hashes` (the pattern `#*`) |

**An enum facet groups its spellings under canonical members.** The grammar authors the canonical members and the
language's closure rule as data, never the spellings. `spellings()` expands them to a `CHOICE` of `STRING` over every
spelling, which is what tree-sitter would see. The grouping travels as authored metadata through the wire context,
as `refine()`'s forms do, and link stamps member → spellings on the enum. The guard, the read projection, the
builder type and the preference arms all derive from that stamp.

- Python's prefix:
  - canonical members `r`, `b`, `f`, `t`, `u`, `rb`, `rf`, `rt`, any case and either order of a pair (`rb` also
    reads `br`, `Rb`, `BR`);
  - `ur`, case variants only, read-only.
- Python's quote: `"""`, `'''`, `"`, `'`, and a read-only backtick.
- Rust's raw prefix: `r`, `br`, `cr`, whose members are their spellings.

A read-only member reads, because the parser accepts it, but the reference (CPython 3) rejects it. It is in neither
the builder type nor the preference arms.

`spellings()` also authors the two line facts the validator needs: `singleLine` on each quote member that cannot
enclose a line break (`"` and `'`), and `escape` on the choice whose content pairs a character with the one after it
(python's `\`). Link stamps both on the enum beside member → spellings.

**The end token can hold content.** In a raw string, the scanner steps over a backslash and the character after it
without counting either as content (tree-sitter-python 0.25.0 `src/scanner.c`, the `is_raw(delimiter)` branch of the
`STRING_CONTENT` loop). A raw string whose content is only such pairs reaches its quote with nothing consumed, so
`STRING_END` takes the pairs: `r"\\"`, `r"\""`, `r'\''`, `rb"\\"`, `r"""\\"""` and `r"\\\\"` all parse with an
empty `string_content` and the pairs in `string_end`. Those characters are content, as CPython's `Constant` value
says. The read appends the end's `content` facet to the string's content, and the closing quote's length is the
start's `quote` member. A string has one content fact on the portable surface, wherever the scanner put it.

**Meaning is read from the claims and the prefix enum; delimiters are not read.**

- The `literal.string.*` claims stay `#match?` tests on `string_start`'s text, which tree-sitter's own `Query`
  compiles. The bindings inventory compiles every claim that way, so a facet cannot appear as query structure.
- A guard test keeps the claims and the enum from drifting:
  - every spelling in a member's closure, read-only ones included, selects the same claims as the member's
    canonical spelling;
  - every spelling a claim can match is in the enum.
- A spelling the parser accepts outside the enum (`bf`, `rr`, `ub`) reads opaque: the start token's text fails its
  interior, so the token reads whole and verbatim, its facets read as absent, and its holder is carried whole with a
  stated (kind, reason) pair. The low-level read type is the union of the faceted and the opaque shape; the builder
  type is the faceted one only. An opaque token renders its source bytes unchanged, also when its holder is edited.
  The claims still test its text, so the first claim that matches it holds: `bf` reads as
  `literal.string.interpolated`, `rr` as `literal.string.raw`, `ub` as `literal.string.bytes`.
- Only a token whose text can fail its interior reads opaque (2026-12-13): an external scanner's token whose
  interior the grammar layer authors (`renderAs`), as python's `string_start` and rust's `raw_string_literal_start`
  are. A token the grammar writes as its own rule has that rule as its interior, so any text the parser lexes as it
  fits, and the slots of its holders carry no opaque arm. That holds when the grammar's externals list also holds
  the token, as typescript's `escape_sequence` is listed only so its scanner can see where the token is valid.
  Codegen stamps each lexed token with where its interior comes from, and only an authored interior adds the arm.
  The read never returns a raw node where its slot's type has no raw arm: if a scanner ever emits a token with
  text its rule refuses, the read raises a defect error naming the grammar, the token and the text.
- A t-string is `literal.string.interpolated.deferred`, with crossings `.raw`, `.multiline` and `.raw.multiline`.
  Its value is a `Template`, not a `str`; CPython's AST has `TemplateStr` beside `JoinedStr`.
- A u-string is `literal.string.unicode`, the `unicode-strings` feature, with no crossings.

**The low-level builder takes meaning, never a delimiter.**

- `py.build.string({ prefix: 'rb', content })` and `rs.build.rawStringLiteral({ prefix: 'br', content })`.
- `prefix` is typed as the enum's canonical members. A non-canonical spelling (`'Rb'`, `'br'` for python) does not
  type-check.
- Interpolation is typed by the prefix (the user, 2026-11-05: "Yes, in the types"; 2026-11-12: "Both surfaces"). `build.string`'s config is a union over `prefix`: an interpolating member (`f`, `t`, `rf`, `rt`, the enum's `interpolating` stamp) admits interpolations among its `contents`, and any other member, or none, admits text only. The loose config splits the same way, its `prefix` typed as the prefix's spellings and no longer any string (the user, 2026-11-12: "loose splits too"). The portable paths decide the prefix too, so a non-interpolating `literal.string` path's `elements` admits no `expression.interpolation`. That includes `literal.string.concatenated`, whose f-strings are in its `strings` (the user, 2026-11-13). A flattened facet on the loose surface takes the facet's spellings in every grammar, so rust's loose `rawStringLiteral` `prefix` is `'r' | 'br' | 'cr'`. The render refuses wherever the type can't decide: a `stringStart` node, a held string's `$with`, and `{{`, which shares `literal.string.escape` with `\n`.
- The delimiter tokens have no builders on the public surface. Each one seats on its composite as an always-built
  flatten seat keyed by its input facets: the composite's config takes `prefix` directly and builds the token from it.
  The key is optional where the facet is.
- The quote is the composite's registered preference: the builder's trailing options take it (`{ quote: "'" }`), and
  Prepare keeps it while the content fits it. Rust's hash run has no preference, so its builder takes no options.
- The factory-source emitter writes the canonical member from a read, so `BR"x"` rebuilds as `prefix: 'rb'`, and it
  writes the quote preference only where the read's quote differs from the default. The built lanes judge ruled
  spelling (prefix case and order, quote) by the reference AST, as a named normalized class rather than a mismatch.

**A delimiter facet is derived, a compile-time fact stamped on the model**, when:
- it has a registered preference (the quote, through `options:`, as `radix_prefix` does);
- it is a repeat run its closer mirrors (rust `hashes`, the shortest valid run);
- or it is the closer's mirror of either.

A delimiter facet that is neither input nor derivable is a compile-time diagnostic.

**Native Prepare fills every derived facet, and JS computes none.** One generic validator in `semmetree-core`, driven
by the stamped facts, checks every delimiter against the content, whether the delimiter was filled or carried from a
read.

- The content is the content children rendered.
- A candidate closer is invalid when it occurs in the content outside an escape pair. The escape is python's `\`;
  rust raw strings have none.
- A single quote is also invalid when the content holds a line break.
- Python raw content ending in an odd run of backslashes fails by the same pair rule: the last backslash would pair
  with the closer.
- A quote inside an f-string interpolation counts as occurring.
- Candidates are the preferred arm first, then the other arms (never a read-only member), or the shortest run.
- A carried delimiter that the content invalidates falls back to the derivation:
  - a carried `'` whose content gains `'` becomes `"`;
  - a carried `r#"` whose content gains `"#` becomes `r##"`.
- When no candidate fits, the build refuses, naming the kind and why no delimiter fits. Prepare returns the refusal
  as `RenderError::Delimiter`, so a render fails with `<kind>: no delimiter fits its content: <why>`; it never falls
  back to a delimiter the content invalidates.

The composites with fixed delimiters (rust `block_comment`, typescript `comment_block`, the regex kinds) are the
one-candidate case and join this validator later; until then the parse-back check covers them.

**Gates.**
- Round trips, in both directions, for each raw string whose content is only escape pairs (the six above, plus
  `r"a\\"`): the read gives content X; building from X renders the pairs in content and reparses to the same tree.
- Each fallback case above, and each refusal.
- The claims-and-enum guard.
- A type test rejecting a non-canonical prefix.
- `grammar.json` and `parser.c` byte-identical, apart from python `relative_import`'s field, named `dots` so that
  `prefix` names one class of value.
- `vocabulary-features --check`.
- After these fixes, a corpus guard in the portable round trip.
