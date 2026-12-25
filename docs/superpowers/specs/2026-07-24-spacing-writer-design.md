# SpacingWriter — Render-Time Word-Boundary Spacing

**Status**: Landed. The typed `RenderSink` is the writer's end state — every render function writes through it, and there is no other writer.
**Goal**: Replace compile-time conditional-spacing logic (the four-case absorb matrix the old templates emitter carried) with a single render-time invariant: insert a space at any write seam where a word character would collide with a word character.

---

## The invariant

If two word-class characters from different tokens were ever legally adjacent in output, the lexer would have merged them into one token. Therefore, at every seam between consecutive writes:

```
last character written is word-class  AND  first character of incoming write is word-class
→ emit " " before the incoming write
```

This is not a heuristic — it is the definition of tokenization. `pub` + `fn` → space required (`pubfn` is one token). `pub` + `(` → no space. `)` + `foo` → no space.

The word class is the Link-pinned `wordMatcher` already carried on `LinkedGrammar` — no new configuration.

---

## Why render-time, not compile-time

1. **The compile-time version is the most opaque code in the emitter.** The seq-boundary handler in `packages/codegen/src/emitters/templates.ts` is a four-case matrix (prev/curr conditional × conditional) with "outer-absent space ownership," `absorbTrailingSpaceIntoConditional`, `absorbLeadingSpaceIntoConditional`, and a three-position lookback (`emitted[i-2]`). All of it exists because a space's presence depends on whether optional neighbors render — which is runtime information being simulated at compile time.

2. **Adjacent optionals are statically undecidable.** `optional(A) optional(B)` with both words needs "A B" / "A" / "B". No static space placement produces all three. At render time it is trivial: whoever actually writes, collides or doesn't.

3. **Source splices make static spacing impossible in the arena model.** An unexpanded node renders as original source bytes; the compile-time tree cannot know a splice's first or last character. A rendered `pub` followed by a splice beginning `fn` needs a space; the same splice beginning `(` doesn't. The arena world requires a render-time boundary check regardless — making it universal is the simpler system, not the more dynamic one.

---

## The writer

`SpacingWriter` (`rust/crates/sittir-core/src/spacing.rs`) is the one
implementation of the `RenderSink` trait (`rust/crates/sittir-core/src/render.rs`).
A render function never decides spacing: it hands the sink text, what it asks
for at a gap, and depth moves, and the writer decides what reaches the output.
The trait's doc comments say what each call does. This section says the rules
the calls share.

**A space between two writes.** The writer puts a space in where two word
characters would meet (`WordMatcher`: an ASCII table, and a function for the
characters above it), and where two tokens would lex as a third one (Key
properties, "Two tokens never join into a third"). It does so also where both
sides asked for no space.

**What meets at one gap.** Whitespace a render asks for is held until the next
text arrives, so everything asked for at one gap is weighed together. Strength
decides first, then rank. Text is never weighed, also where it is whitespace,
such as the inside of a string.

Strength is how firmly a request holds its gap:

```
fallback < cascade < declared < slot < trivia
```

- **declared:** a grammar row's default (a preference, a literal default, a
  keyword's word default), or a value the caller's options or the node set.
- **cascade:** what a kind's edge takes from the token that stands there. A
  literal token that can be its kind's first, because every member before it
  in the kind can be absent, asks for its literal default at cascade too:
  there it faces outward, as a kind's edge does. A keyword's word default and
  an explicit preference stay declared. So rust's leading `::` yields to the
  space after `use` (`use ::a::B`), the `::` that joins two segments stays
  tight, since the word before it asks for nothing, and a `)` or `:` after an
  optional slot keeps its default, since a required member stands before it
  (the user, 2026-12-12: "D: edge strength"). Codegen stamps the strength on
  the site; nothing about it is decided at render time.
- **slot:** a list slot's stored layout, which beats every option.
- **trivia:** a whitespace trivia entry, which replaces the gap's default. A
  blank-line entry leaves a wider gap standing, and the gap takes the larger
  of the two. So does the line break a comment needs after it: the two blank
  lines python writes after a function stay where a comment follows the
  function on its line.

Between requests of one strength the rank decides (`seam_rank`):

```
space < tight < a line break (more breaks rank higher)
```

A declared `tight` says "glue here", so it beats a `space` of the same
strength, and a line break beats both.

**A gap lies between two things.** What is held before any text has been
written, or still held when the render ends, is dropped, so a node rendered on
its own carries no whitespace around it. Three things are kept: a whitespace
token, which is part of the node; the first and last gap of a whole file; and
the line break after a comment that ends only at one, unless the render is a
whole file.

**A line that must end.** A node whose text ends its line, such as a line
comment, holds a line break for the text after it (`hold_line_end`). Nothing
asked for later takes that break away; it can only be widened.

**Depth.** `indent` and `dedent` move the depth the next line is paid at, and
stand above the whole scale, so a `space` beside a block's `indent` gives the
indent. Indentation is paid at the first text after a line break, at the depth
of that moment, so a dedent between the break and a closing delimiter puts the
delimiter at the outer depth. Text joined to the text before it pays nothing:
a template writes the two with a tight gap, or the text admits no whitespace
before it, as the pieces of a string do. A line break such a text ends in is
content, so the text after it is indented only where its own gap asks for a
line break. An `indent` whose `dedent` arrives before any text is dropped with
the gap it held, so an empty body renders as its bare delimiters.

Every render wraps its destination exactly once, at the root call
(`render_to_string` in `render.rs`), and finishes it exactly once after
the last write:

```rust
pub fn render_to_string(
    value: &dyn Render,
    word: &WordMatcher,
    table: &WhitespaceTable,
    indent: &str,
) -> Result<String, RenderError> {
    let mut out = Vec::new();
    let mut w = SpacingWriter::new(&mut out, word)
        .with_table(table)
        .with_indent(indent);
    value.render(&mut w)?;
    w.finish()?;
    drop(w);
    Ok(crate::utf8::into_string(out))
}
```

Wrapping per nesting level instead of once at the root monomorphizes
recursive render paths into an infinitely growing wrapper type (E0275) —
every generated `render_<kind>` takes the same `&mut dyn RenderSink`.
Because static text also updates `last`, there is no stale-context
problem and no view or template struct changes.

### Key properties

- **Per-seam, not per-character.** The check fires once per `text` call, testing only the boundary between consecutive writes. Internal spaces in generated literals like `"fn "` or `" -> "` are content, not seams.
- **Inert when a literal already carries its space.** At a seam following `"fn "`, `last` is `' '` (not word-class) → no insert.
- **Absent optionals are free.** A missing optional's render is a no-op call → context untouched → the next seam tests against whatever actually preceded. The adjacent-optionals case needs zero special handling.
- **Style vs required separation falls out.** Style spaces (around `->`, after `,`) are baked into generated literal text, visible and unconditional. The writer supplies only lexically-required spaces at dynamic boundaries.
- **Two tokens never join into a third** (the maintainer, 2026-11-12: "We insert space wherever the two sides joined together were themselves a token"). A pair gets the space when its join is itself a token the parser lexes at that seam, token-tree punctuation included (rust's `& &`, `. .`, `< <` inside a macro's tokens). The fact is per seam, and it comes from the parser's own parse table, read from the built parser at emit time (the maintainer, 2026-11-12: "Parse table"). One walk of the table gives the grammar's join-pair table and, for each seam before a token, an arm bit; the writer tests a pair against the table only at an armed seam. That one derivation replaces the literal walk and the same-character rule. A doubled symbol stays tight where no state at its seam lexes the join: nested generics' `>>`, turbofish `::<`.
  - **A seam whose states disagree is armed** (the maintainer, 2026-11-12: "Any state arms it"). Rust lexes `||` as one token at a closure statement that follows a block and as two elsewhere at the same seam, so the seam takes the space: a render never re-parses differently, and a few gain a space they didn't need. An empty closure's parameters are that seam, so they render `| |` in every position, a `let` value and a call argument included (the maintainer, 2026-11-30, accepting it over a delimiter rule that would collapse them).
  - **An arm is kept only where the parser proves it** (the maintainer, 2026-11-12, on "Parse-checked arms now"). The parse table says where a join could be lexed, and it over-reports: typescript's tight `A<B<C>>` re-parses to the same tree in every context, because the parser holds a generic and a binary reading and keeps the generic one, while tight `f<T>>x` at the same seam does re-parse differently. No key from the table separates the two. So at codegen, each armed seam's minimal tight and spaced texts are parsed, and the arm stays only where the two trees differ. A check builds its texts from the cheapest path the parse table gives to its state; when that text doesn't reach the state, it tries the next paths to the state, up to 16, before it counts as unbuilt (the maintainer, 2026-11-14: "Approve"). A seam carries two arms, each proved on its own: its token may join the one after it, and its token may join the one before it. The arm toward the next token goes to the first token written for the member, and it depends on the place: rust's `& &a` needs its space after `return`, where `&&` is a token, and not after `=`. So the arm sits on the member of the surrounding rule. A rule's own first token has an arm only where the space is needed wherever the rule can stand, as in java's `- -i`, so that a node written alone keeps it too. The writer tests the join table only where the left token's first arm and the right token's second are both set, which is what tells the outer `>` of a type-argument list from a binary `>` after the same inner `>`. The arms are a core value, `JoinArm { previous, next }`, that a render function hands the sink before a write (`RenderSink::join_arm`) and a list carries for its items (`ListView.join`). A slot that can hold one of several tokens takes the arms of all of them, since it is written once whichever it holds. A verbatim write leaves `next` armed, since its last token isn't known (the maintainer, 2026-11-13: "Approve all", "Keep always armed"). A slice of unchanged source takes its right edge from its node's kind: the per-kind flag `KindFlags::JOINS_NEXT` is set when some position that can end the kind holds a `next` arm, so a slice and a fresh render of the same kind agree, and a slice whose kind is unknown is armed (the maintainer, 2026-11-13: "From the derivation, per kind"). Arming every slice put a space inside python's `f"a {{{b}"`. The table is `WordMatcher`'s join pairs. The check uses the grammar's own parser, and no seam is named by hand. An arm is keyed by its position in the parser's `grammar.json`, and generation maps each position to the rule ids of the evaluated node it becomes at the compile boundary. The boundary's own canonicalization decides that: each `grammar.json` node is tagged, `canonicalRuleTree` keeps the tag on the node it turns into, and the canonical tree pairs with the evaluated rule position by position. A node canonicalization folds away, such as the fields of a merged field choice or a blank member, takes its parent's ids. Matching by shape instead pairs a node with a look-alike elsewhere in the rule, such as a field in the other arm of a merged field choice (the maintainer, 2026-11-14: "Fix with B before merging"). The derived arms and join table are a committed artifact, `.sittir/join-seams.json` in each grammar, one record per line. Its stamp is the parser's two hashes and a hash of the sittir-side inputs the parser doesn't hold (declared external roles, the word pattern, the whitespace and line-ending kinds). `gen` re-derives when the file is missing or its stamp differs; any other generation fails on a stale stamp by name, and a package with no file derives in memory. One test re-derives each grammar and expects the committed file, since no hash catches a change to the derivation itself, and another takes each arm alone and expects it in what a render writes (the maintainer, 2026-11-13: "Committed artifact, keyed by hashes", "Approve with both additions"). Deriving on every generation cost typescript about 23 seconds and timed out CI's generation-heavy tests.
  - **A grammar-wide table is not enough.** Measured on the corpora, it fixed no render and spaced six rust renders that already parsed the same (`move | | {`, `E< <F as E>::G>`).
  - **The rust cast** `d as *mut E<<F as E>::G>`, where the table says `<<` could be lexed and lexical precedence splits it, is settled by the same parse check. If the check can't build that seam's instance, the render gains a space there (the maintainer, 2026-11-12: "Accept, file the probe").

---

## Validation gate

Round-trip parity across all three grammars is the acceptance test — byte-identical `packages/{rust,typescript,python}/src` output under regeneration, and `pnpm run validate:native` / `pnpm run validate:history` numbers unchanged. Cases to eyeball in diffs first:

1. Rust lifetimes: `'a` followed by `mut` / `>` (`'` is not word-class — verify the matcher agrees).
2. Python f-string/raw prefixes: `f"..."`, `rb'...'` (prefix is word-class, quote is not — no seam issue, but confirm the prefix and quote arrive in the expected writes).
3. Keyword-adjacent-to-keyword optionals: `pub async fn`, `default const`, python `async def`.
4. Contextual keywords adjacent to identifiers in TS (`type`, `as`, `satisfies`).

Audit before trust (2026-07-24 review): one-time grammar audit for `token.immediate` pairs where BOTH sides are word-class — the invariant's "lexer would have merged them" premise is exactly what `immediate` circumvents. Believed absent in all three grammars (string prefixes live inside string tokens, numeric suffixes inside numeric tokens), but verify, don't assume.

---

## Relationship to other specs

- **Shared arena** (`2026-10-01-shared-arena-design.md`): a source slice writes through the same `SpacingWriter`, as `RenderSink::slice`. The slice case (statically unknowable edges) is the strongest argument for this design. The shared-arena design changes how nodes reach the render functions, not the writer.
- **Render options** (`2026-09-09-preference-address-design.md`): style whitespace (indentation, separators, flanks) is a site's resolved arm, which the render function hands to the writer through the sink's site calls. Lexically-required spaces are the writer's own. Disjoint responsibilities — required spaces are exactly the ones a formatter may never delete. The format-context approach of the exploratory arena-formatting note was not adopted.
- **Rejected alternative — `space()` as a rule**: reifying spaces as rule nodes (parallel to the existing `IndentRule`/`NewlineRule`) was considered. It makes spacing inspectable in the tree but cannot handle adjacent optionals statically, cannot handle splices at all, and adds a Link insertion pass plus tree noise. The render-time invariant subsumes it. (`blank()` specifically must not be repurposed — in tree-sitter DSL it means "match empty string"; `optional(x)` is sugar for `choice(x, blank())`.)
