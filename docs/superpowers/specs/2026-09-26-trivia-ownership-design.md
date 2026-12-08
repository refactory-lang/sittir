# Trivia ownership: leading, trailing and inner trivia

## Goal

Every comment (every grammar `extras` node that is not whitespace) has exactly
one owner and one position:

- the same position when it is read from source and when it is built with a factory;
- rendered back to the same place;
- held in one entry shape.

Authors attach comments through `$trivia`, including inside an otherwise empty
body, which cannot be expressed today.

On the factory surface, every extra can be attached this way, not only comments:
- the grammar's other non-whitespace extras (e.g. python `line_continuation`);
- the whitespace vocabulary (`newline`, `blankline`, and `indent`/`dedent` where
  the grammar has them). For example, "a blank line before this statement" is a
  `blankline` leading entry.

The reader records extra NODES only. Whitespace read from source stays with the
source coordinates, as today.

## How tree-sitter places a comment

Sittir's placement rule restates tree-sitter's own tree, so the facts it rests
on come first:

1. **Extras are ordinary children.** A comment can appear between any two
   tokens. It is kept in the tree as a named child, in source order, among its
   parent's other children.
2. **Extras never carry a field.** A comment between two field-tagged children
   has no field id. Field lookups skip it; plain child iteration includes it.
3. **An extra belongs to the smallest node whose own tokens surround it.** When
   the parser reduces a rule, extras at the top of the stack are left out of the
   new node and re-pushed after it. Extras before a node's first token sit at the
   parent's level. So:
   - `{ // TODO }` is `(block (line_comment))`;
   - a comment between two statements is a child of the block, between them;
   - a comment after a file's last statement is a child of `source_file`.

A comment's position in the tree is therefore **(parent, index among the
parent's children)**. It is never inside a field.

## Model

### Owners and positions

A comment is attached to one node, in one of three positions:

| position | meaning | when |
| --- | --- | --- |
| `leading` | before the owner | the comment has a following named sibling and is not on the previous sibling's line |
| `trailing` | after the owner | the comment starts on the line where its previous named sibling ends, or it has no following named sibling |
| `inner` | inside the owner, which has no named children around the comment | the comment's parent has no named non-extra sibling on either side of it |

A named sibling is an owner only when it spans at least one byte: a zero-width
node (typescript's `automatic_semicolon`) is never written around, so it owns
nothing, and `{ /* empty */ }` keeps its comment inner.

`inner` exists only for a node whose optional and repeat slots are all empty
(see "Empty kinds"). In every other case a comment has a neighbour, and leading
or trailing on that neighbour expresses it.

### Placement rule (read)

For an extra child `c` of parent `P`:

- `prev` is the nearest preceding named sibling that is not an extra;
- `next` is the nearest following named sibling that is not an extra;
- anonymous tokens (`{`, `,`, `;`) are skipped.

The rule, first match wins:

1. `prev` exists and `c` starts on the row where `prev` ends: trailing of `prev`,
   same line. Further extras on that row chain onto `prev`'s trailing list in
   order.
2. `next` exists: leading of `next`.
3. `prev` exists: trailing of `prev`, own line.
4. Otherwise: inner of `P`, in the gap `c` occupies (see "Gaps").

A comment that follows an item's separator and is last on its row (`a: string; // c`, `f(a, // c⏎ b)`, an enum variant, an array item, the right side of an operator or `=`) is leading of the next item, by rule 2: the skipped separator lies between it and `prev`, so rule 1 does not reach across it. Replacing the next item therefore takes the comment with it. That loss is known and left as it is (the maintainer, 2026-11-17: "Preserve master's behavior - let's not solve this one right now"). The same holds where the two storages differ over a comment beside a replaced value: from `fn f() /* b */ {}`, replacing the name and then the parameters with a nonempty list renders `fn w(a: i32) /* b */ {}` in arena and `fn w(a: i32) {}` in object storage, though one replacement of the parameters alone renders the same in both. The parity records list such a case as an exception, not a failure (the maintainer, 2026-12-08: "Trivia discrepancies are a known tradeoff"). Giving the comment to the item it follows was built and measured the same day and withdrawn: it kept the comment on a replace, but a comment written back, or a tree rebuilt through its factories, was then written before the separator, and holding it after the separator needed a fact on the stored entry that nothing else uses.

A sibling with an empty span that holds nothing is passed over when `owner` looks for `prev` and `next` (the maintainer, 2026-11-18). It is not a separator in the source: an automatic semicolon the TypeScript scanner places before a same-line comment has no text, so `a: string // c` keeps `c` trailing of `a`. Measured on matter.js and next.js with the scanner's same-line comment scan: the 29 member comments of `object_type` and `interface_body` that the scan alone would move to the next member stay trailing, byte-equal to before; 408 statement comments move from the statement's inner expression to the statement, with or without the pass-over; 0 validation rows move; the pass-over without the scan changes 0 owners.

- **One decision for both storages.** The owner is decided in one function that the object read's placer and the arena parse walk both reach.

Rule 1 differs from today's reader. Today every comment between two siblings
becomes leading of `next`, so `a; // note` re-renders on the following line in a
detached render. Rule 4 is new: today a comment with no named sibling is not
recorded anywhere, and it is lost.

### Entry shape

A trivia entry is one of two things:
- a **node entry**: an extra kind's node data (comments, other extras), read or
  built;
- a **whitespace entry**: an item of the grammar's `_whitespace` vocabulary,
  built only (the reader never produces one).

A node entry:

- the same shape a slot child of that kind has;
- read, wrapped and transported by the same code as slot children, so a comment
  kind's token-interior slot is populated (`_content`, not a bare `$text`);
- the only metadata trivia adds is `$sameLine?: true`, which records a comment
  on its anchor's line. Read stamps it from rule 1. A builder may pass it.

This closes the current mismatch: read trivia entries carry `$text`, while the
node expects the comment kind's `_content`. That mismatch is what leaves
the two rust "Comments degenerate cases" fixtures out today.

### Storage

```ts
interface NodeTrivia {
	readonly leading?: readonly TriviaEntry[];
	readonly trailing?: readonly TriviaEntry[];
	readonly inner?: Readonly<Partial<Record<GapKey, readonly TriviaEntry[]>>>;
}
```

`TriviaEntry` is the node data of one of the grammar's extra kinds, or a
whitespace vocabulary item (the same `_whitespace` members render options use,
stored by kind id). The bare-string form that `TriviaEntry` allows today is replaced
by the builder surface below. `$_trivia` stays the storage key.

### Empty kinds and gaps

A kind is **inner-capable** when its render body has at least one optional or
repeat slot, or when it has no slots but its render body has at least two tokens
(the unit `()`).

A node of an inner-capable kind is **empty** when none of its optional or repeat
slots holds a value. Required slots cannot be empty, and a node with any required
slot filled has a neighbour for every comment. So only kinds whose slots are all
optional or repeat can be empty.

A **gap** is where an inner comment sits:

- `GapKey` is the name of the empty optional or repeat slot whose position (the
  span between the tokens around it) contains the comment;
- a slotless kind has exactly one gap, keyed `interior`, between its first and
  last token.

When one span between two tokens holds several empty slots, the comment belongs
to the first of them in render order. A comment the reader finds in a gap it
cannot key raises a read diagnostic, and the entry counts in the trivia
validation row. One example is a slotless kind with more than two tokens.

## Factory and type surface

### Leading and trailing

Leading and trailing are unchanged in use and gain getters:

```ts
node.$trivia(...items);              // leading
node.$trivia.leading(...items);      // returns the node
node.$trivia.trailing(...items);     // returns the node
node.$trivia.leading();              // readonly TriviaEntry[]
node.$trivia.trailing();             // readonly TriviaEntry[]
```

### Inner, behind a type guard

`inner` is on the type only where it can hold something. Slot accessors are
unchanged: `block.statements()` is `readonly Statement[]`, `[]` when the block is
empty, whether or not the block holds an inner comment.

```ts
interface Block { statements(): readonly Statement[]; $trivia: TriviaSetter<Block> }
interface EmptyBlock extends Block { $trivia: TriviaSetter<EmptyBlock> & InnerTrivia<EmptyBlock, 'statements'> }

export function isEmpty(node: Block): node is EmptyBlock;

ir.block().$trivia.inner(ir.lineComment(' TODO'));   // a factory call with no children returns EmptyBlock
if (isEmpty(parsed)) parsed.$trivia.inner();           // readonly TriviaEntry[]: the default gap's entries
```

`InnerTrivia<N, Gap>`:

- `inner(...items): N` attaches to the kind's first gap in render order;
- `inner(): readonly TriviaEntry[]` reads the first gap;
- `innerAt(gap: Gap, ...items): N` and `innerAt(gap: Gap)` address a named gap.
  They are typed only for kinds with more than one gap.

Emission:

- Each inner-capable kind emits `Empty<Kind>` and an `isEmpty` guard overload for
  it.
- A factory whose call supplies no optional or repeat value is typed to return
  `Empty<Kind>`, so building doesn't need a guard.
- `isEmpty` at runtime tests that every optional and repeat slot is empty. The
  guard is a type-level gate over storage that exists on every node of the kind.

### Refusals

The runtime refuses what the types forbid, so loose input and casts can't place
a comment where it can't render:

- `inner(...)` / `innerAt(...)` on a node that is not empty throws. The message
  names the neighbour positions to use instead (`leading` / `trailing` on a slot
  child).
- `innerAt` with a gap key the kind does not have throws.
- Once a node has inner entries, adding a slot value to it throws: the comment
  would gain a neighbour. The message says to move the entries to leading or
  trailing on the new child.

### Strict and loose items

This follows the existing bare-text rules:

- **Strict:** items are nodes built with the grammar's extra-kind factories
  (`ir.lineComment(…)`, `ir.blockComment(…)`, `ir.lineContinuation()`), or
  whitespace items (`ir.whitespace.blankline()`, `ir.whitespace.newline()`).
- **Loose:** items may also be strings.
  - A string is classified against the grammar's extra kinds by the
    anchored-pattern test in lexical-rank order (the rule loose bare text
    already uses for text slots).
  - A whitespace-only string maps to the whitespace item whose text it equals
    (`'\n'` → newline, `'\n\n'` → blankline), through the same
    `whitespaceTextOf` fact render options use.
  - A string nothing accepts throws.

## Render

Trivia is written through the same spacing writer as everything else. Placement
decides the break:

- **leading:** each entry, then a line break (or a space when `$sameLine`), then
  the owner;
- **trailing:** the owner, then a space when `$sameLine`, otherwise a line break
  at the owner's indentation, then each entry;
- **inner:** inside the gap, the gap's entries between the gap's surrounding
  tokens:
  - at one indentation level deeper when the gap is a block body (the owner
    kind's block-body seams already declare indent/dedent);
  - separated by a space otherwise;
  - separators of an empty list are not written.
- **whitespace entries:** a whitespace entry at a position REPLACES the spacing
  default at that gap for this node, rather than adding to it. So a `blankline`
  leading entry gives exactly one blank line before the owner, whatever the
  seam default was. Consecutive whitespace entries coalesce by rank, as the
  spacing writer already does (the strongest wins).
- **line-terminated extras:** the break after a line comment is an ordinary
  kind-edge render option, not a special render rule:
  - an extra kind whose token cannot contain a line break (`lineTerminated`)
    gets its `<kind>_after` edge default set to `newline`, stamped once from the
    fact through the existing render-defaults channel;
  - that edge admits only line-breaking arms (`newline`, `blankline`, and
    `dedent` where the grammar indents), so it can't be set to `space`/`tight`,
    which would let the comment swallow the next token;
  - users override it the way they override any edge (e.g. `blankline`).

Read → render keeps using source coordinates and stays byte-exact. These rules
govern detached and built trees.

## Model additions

These are additions to the node model or to runtime data. They are listed here
for design review:

1. `NodeTrivia.inner` (runtime data), keyed by `GapKey`.
2. `$sameLine?: true` on trivia entries (runtime data).
3. **`lineTerminated`** on extra kinds (node model, a stamped fact):
   - computed at link from the kind's token rule: can the token's pattern match
     a line break;
   - consumed only by the render-defaults stamp (the `<kind>_after` edge default
     and its admitted arms).
4. **`innerGaps`** on inner-capable kinds (node model, a derived getter):
   - the ordered gap keys, from the kind's optional/repeat slots, or `interior`
     for a slotless kind;
   - consumed by type emission (`Empty<Kind>`, `innerAt`), the factory, wrap and
     render.

5. Whitespace trivia entries (runtime data): a trivia array may hold a
   `_whitespace` item (stored by kind id, like a whitespace option value)
   alongside extra-kind node data. `TriviaNode` gains the whitespace
   variants.

No annotation is read by the compiler for any of this. Trivia stays outside the
rule model.

## Comment builders take the interior

A comment kind's builder takes its token interior (the `content` slot), not its
spelled text: the delimiters are the kind's own literals.
- `ir.lineComment(' note')` renders `// note`; `ir.blockComment(' x ')` renders
  `/* x */`.
- Loose also accepts the full spelled text (`'// note'`): the string is
  classified to its kind by the anchored-pattern rule and its interior
  extracted by the kind's token-interior structure. Strict takes the interior
  only.
- The source emitter prints the interior form.

## Source emitter

The factory-source emitter (`packages/tools/src/emit/factory-source.ts`, the
code that prints a parsed tree as factory calls) prints every trivia entry as its
kind's builder, never as a bare string:
- node entries: `ir.lineComment(' note')`, `ir.blockComment(' x ')`,
  `ir.lineContinuation()`;
- whitespace entries: `ir.whitespace.blankline()`.

This holds for leading, trailing and `inner` (`.$trivia.inner(...)` on an
`Empty<Kind>`), in both the strict and loose spellings.

## Reader and wrap

- The sittir-core reader (`compute_trivia` and its caller) implements the
  placement rule. A comment is recorded once, on its owner.
  - Today a node collects its own leading/trailing from its siblings. That
    changes to the parent assigning each extra child to an owner. A comment then
    can't be recorded twice or not at all.
  - Inner entries are collected on the parent, keyed by gap. The gap comes from
    the comment's byte position against the slot spans the reader already
    tracks.
- Trivia entries go through the same read → wrap path as slot children of their
  kind (the token-interior drill included).
- The wrap layer exposes `$trivia` getters over `$_trivia`. It exposes `inner`
  under the `Empty` type only.

## Validation

- The trivia row (entries whose only difference is trivia) keeps its own ceiling.
  This work must tighten it in all three grammars.
- rust "Comments degenerate cases" (`source_file`, `let_declaration`) must pass
  and leave the left-out list.
- Every other validate row holds or tightens.
- Targeted probes, each read → wrap → render and built → render, byte-exact:
  - rust `fn f() { // TODO\n}`, `foo(/* none */)`, `struct S { /* empty */ }`,
    `a; // note`, and a file containing only comments;
  - ts `function f() { /* empty */ }`, `for (/*a*/;;) {}`;
  - python `def f():\n    # only a comment\n    pass` (leading of `pass`) and a
    comment after the last statement of an indented block (see Risks).

## Risks

- **Python indentation.** tree-sitter-python can place a comment that follows a
  block's last statement outside the block, depending on its indentation and the
  dedent the scanner emits. The placement rule takes the tree as it is. The probe
  measures what it does, and any mismatch with the author's intent is reported,
  not patched in the reader.
- **Multi-token gaps.** Slotless kinds with more than two tokens produce a read
  diagnostic instead of an entry. The census in the first implementation task
  counts them per grammar. If any exists, the gap-key rule comes back for a
  decision before code.

- **Slotless leaf interior gaps.** A slotless kind whose tokens simplify merges
  into one literal (rust `unit_expression` `()`) no longer records where its
  tokens split, so a comment between them has no gap. It is a read diagnostic and
  a trivia-row count until the model keeps the split. The census finds 0 such
  comments in the three corpora.

## Out of scope

- The reader recording whitespace (blank lines) as trivia entries. Built
  whitespace entries are in scope; read whitespace stays with source
  coordinates. A follow-up can have the reader record blank lines (two or more
  line breaks) as `blankline` entries once the entry shape is proven.
- Reflowing or re-indenting comment text.
- Doc-comment semantics (rust `///` as attributes, python docstrings, which are
  expression statements, not extras).
