# Record deduplication and common text references: design

**Status:** built and merged on 2026-12-14. The user ruled the representation, 2026-12-08 (§ Rulings; the brief's §15). The rendered-text design (`2026-12-16-textref-rendered-text-design.md`, approved by the user on 2026-12-20) replaces its § Ownership and lifetime when the switch lands: each TextRef then has one owner, and only the text behind it is counted. The plan: `docs/archive/superpowers/plans/2026-12-08-record-deduplication.md`. The brief: `docs/superpowers/notes/2026-12-07-record-deduplication-brief.md`. The evidence: the census, `docs/superpowers/probes/2026-12-07-textref-census/`, and the candidates, `docs/superpowers/probes/2026-12-07-textref-candidates/`.

## Intent

The brief: "converge parsed and built storage, eliminating duplicated information and unnecessary representations rather than merely reducing the width of individual records", through a common text reference for interned strings, source-backed substrings, typed text leaves, captured interior strings and source spans.

The direction the brief sets: cells describe structural relationships; text references describe text and its geometry; holder and site describe occurrence identity; replacement ranges describe edits to original source; navigation metadata exists only where those cannot supply a fact.

## Today

Measured on master `ffe35c80b`, after the one-word parsed cell and the five-word link.

- **A built cell** is `address:30 | changed edges:2`, and the chunk its address lies in gives its form (`Cell::decode_built`): chunk 0, a unit, its kind the address's word; a word chunk, a record, whose header gives its kind (a header with the link flag is a five-word link, which names a read's node by its holder, its site and its span); a string chunk, a leaf entry, a head word `length | kind` and then the text's UTF-8 bytes, interned per kind and text, the blank kind (`KindId::BLANK`, 0) for captured text.
- **A parsed cell** is one word whose low two bits name its form (`parsed_tag`): 0, the built cell's word, for a child with a record or a unit; 1, a leaf, naming its row; 2, a unit that is or holds `MISSING`, naming its row; 3, captured text, `length << 2 | 3` and then its start, the one form that takes two words.
- **A parsed leaf's row** is 4 words in its holder's navigation run, 5 when aliased: its facts word (kind, field, named, extra, missing, holds error, abuts next), start, end and inner. It holds the decided kind.
- **Every parsed record has a side record**, about 12 words on average: its navigation run (41 to 43% of the side record's words), its `at` (kind and span), its node facts, its flags, its read's source and its parent. Side records are 70% of a well-formed read's words; records are 23 to 24%, and list runs 5%. Reads share an engine's word chunks, so with every read of a corpus live in one engine 0.1% of the word chunks' words are unwritten.
- **A read's source** is a string chunk entry. A source that fits takes room in a 16 KiB string chunk that other sources share, and a longer one takes a chunk of its own. JavaScript reads it through one `SourceText` per source entry.
- **A parsed leaf's kind and span** take 3 chunk lookups and 9 to 12 word loads before its bytes (`decodeParsedCell` and `cellRow`, `packages/common/src/record-cell.ts`, and their native twin `SideFacts::cell_row`).
- **A kept first `$text()`** of a parsed leaf is a slice of its read's source string, and a slice of 13 characters or more names that string: one 20-character identifier kept 1.8 MB of a 2 MB source after its tree's release (4.1 MB for a two-byte source).
- **Parsed and built record layouts** agree word for word for every kind except the 16 whose captured-text cell takes two parsed words.
- **A kind id** is tree-sitter's symbol, a `u16` (`KindId`): `ERROR` is `u16::MAX`, the blank kind 0.

## Rulings

The user, 2026-12-08 (the brief's §15). The representation is an approved architectural decision; its added descriptor storage and indirection are accepted trade-offs. It is not reopened for another representation comparison, an experiment to reconfirm it, conditional kind storage, grammar-specific head widths, another approval cycle, an intermediate abstraction kept only to preserve an obsolete storage format, or an isolated operation that becomes marginally slower. The head widths are the TextRef head's (the user, 2026-12-08, asked whether record headers were meant: "Text-reference head only"). A record header keeps its grammar's kind width (`EngineGrammar::KIND_BITS`) until the record layouts converge (ruling 4). The converged header takes 16 bits for its kind in every grammar, the TextRef head's width (the user, 2026-12-09: "I'm fine with keeping that bit width consistent between textRef and elsewhere"). Its word holds the kind in bits 0–15, the four 3-bit layout codes in bits 17–28 and the released bit in bit 31; bit 16 is free (ruling 10). The per-grammar kind width goes: `EngineGrammar::KIND_BITS`, the generated constant, `RecordSpace::kind_bits`, `TriviaStore::with_kind_bits` and every width argument. `KIND_BITS` stays exported by every native package as the core's one kind width, 16 from `KindId`, and `CellFormat.kindBits` keeps reading it (the user, 2026-12-09: "Keep it, one value").

1. **The string pool owns bytes.** A pool entry holds a length and UTF-8 bytes, with no grammatical kind, and is interned by its text alone. A read's source and a constructed string use the same storage.
2. **A TextRef identifies typed text**: a kind id, the address of its backing pool entry and, for a substring, an offset and a length, under one head word `kind:16 | length:16` for every grammar. Whole: `[kind | WHOLE, address]`. Slice: `[kind | length, address, offset]`. A substring too long for the length field takes the extended form. Captured text takes the blank kind.
3. **TextRefs sit in chunks that reads share**, independently of their backing strings, and each names its backing string itself. There are no dedicated source chunks, no source-group directories and no text references relative to a holder. Whole strings and substrings resolve by one mechanism, not split into parsed and built, and either storage can reference either form. Reuse across sources shares or transfers the TextRef and retains its backing string; it copies no bytes and keeps no originating holder alive just to resolve text.
4. **Structure.** Cells stay one word wherever possible. Grammatical identity, occurrence identity, placement, trivia and replacement ranges stay separate from text resolution. Link records go entirely: a TextRef names every placed leaf (ruling 10). Identity keeps none: `$equals` between a placed leaf and the read's node it came from is not kept (the user, 2026-12-08), and neither is the NodeId or the query address they share (the user, 2026-12-11: "Yes, Task 11 in this PR"). Trivia keeps none either: a text leaf keeps its occurrence-specific trivia at its site, as a unit does (ruling 9). Redundant navigation rows go, and parsed and built record layouts, offsets, codecs and traversal converge. A composite's source span uses the same text-reference form without repeating its kind.
5. **Rendering.** Source-as-template rendering, immutable original source coordinates and replacement ranges are kept. No ancestor edited flag is reintroduced.
6. **First text.** A first `$text()` copies a slice of 13 characters or more (the ruling of 2026-12-07). The copy holds whatever the paired runner's first-text row reads; a row above the object storage's is a material regression the implementation fixes (the user, 2026-12-08).
7. **Implementation.** Phases 3 to 6 implement this representation directly. Each change runs the correctness, ownership, rendering and parity tests. The integrated implementation is measured on the paired runner, on ARM64, not each representation decision on its own. A material regression is fixed in the implementation and does not reopen the representation.
8. **UTF-8 is checked once** (the user, 2026-12-10: "we should check utf-8ness for the source one time only", then "C in the dedup PR", "UTF-8 once, no option" and "Same default"). There is no ASCII default and no engine option, in either storage.
   - **A source** is checked once, where the read writes its entry, by napi's string conversion.
   - **Built text** is UTF-8 by construction and is not checked: the Arena encodes it with `TextEncoder` into a builder chunk, through a writable view that only the Arena can obtain. The Arena proves itself with an object made privately in `packages/common`, and any other caller is refused (the user, 2026-12-10: "let's lend it non-writably", then "JS, gated view", then "Keep the gate"). The engine's own interface has no method for builder bytes: `grantBuilderBytes` hands the writable view to the Arena's records alone, and `Arena.chunks()` answers words only. Nothing is checked or detached when a builder chunk seals. An engine made from the raw addon, not through `createEngine`, lends its own builder chunks, and a bad write into one gives wrong text in that engine.
   - **Reads take no view.** No string chunk is lent to JS for reading: native decodes each entry's text to UTF-16 once (`readEntryText`), and JS keeps the string (the user, 2026-12-10: "we have to decode the text to utf-16 anyway, for JS to read it, right?", confirmed by the pick that followed). `readWords` lends a sources chunk's meta only, and a parse's result carries its source's length in bytes.
   - **Native reads text as bytes.** Native never makes a `&str` from bytes JS can write: the render and `readEntryText` work on bytes, and a JS string comes from napi's own UTF-8 conversion, where V8 replaces an invalid sequence. A bad write therefore gives wrong text and never undefined behaviour, with no check (the user, 2026-12-10: "Bytes path in this PR"). Text native owns as a `str`, such as a tree's source in the object storage, is read as one, and a `String` taken from it is a copy with no check. Each backer names its source's form as a `utf8::Text`, and a read carries it. Native makes a `String` with a check only where its text comes from a chunk's bytes (brainstorm's call, 2026-12-10, from "one time only").
   - **Render bodies keep their text calls** (the user, 2026-12-10: "Generic text method"). Generated bodies still call `w.text("fn")` for a fixed token and `w.text(t.text())` for leaf text. A generic `text<T: AsRef<[u8]>>` on `dyn RenderSink` takes either, resolved at compile time, and the trait's own method takes `&[u8]`. A node's `text()` returns `utf8::Text`, which names the text's form: `Bytes` for a chunk's bytes, from the record view the derive and `records_codec!` generate, and `Str` for a node struct's own `str`. The spacing writer decodes only the characters at a join's edges, a bad byte as U+FFFD. Codegen emitting byte literals (`w.text(b"fn")`) was declined.
9. **Recordless nodes keep their trivia one way** (the user, 2026-12-11, when a later trivia write to a placed leaf was found lost): "Approve placement copies. Mirror the existing unit-slot trivia semantics for text leaves. Generalize the existing site-based trivia machinery to cover all recordless nodes. Units and text leaves differ in what their cells contain, not in how their occurrence-specific trivia is stored, transferred or modified. Share the TextRef, carry existing sides according to the established placement rules, and associate subsequent trivia writes with the destination site. Reuse the existing unit-side machinery rather than introducing a parallel leaf-side mechanism. Rename/generalize unit-specific abstractions where appropriate. Do not introduce link records, standalone leaf records or original-holder dependencies to support trivia". § Links and § Ownership and lifetime state the design.
10. **Link records go entirely** (the user, 2026-12-11, picking "Remove in this PR" for the three cases links still served, none of which occurs in the fixtures): "Own-node sites copy the record's sides; a kind mismatch writes a TextRef of the placed kind; past the limit is refused like a built leaf. Then the link format and every path reading it are deleted in JS and native." § Links states the design.

Brainstorm's calls on the encoding, relayed with the ruling: the extended form is a second reserved length value followed by a fourth word holding the length; a composite's span is the slice form with the blank kind, since the record's header holds the kind.

The user, 2026-12-08, on a kept row's position (§ Navigation): the row records its cell's position in its own inner word when it holds no entries inside it, and in one word after the row when it does; the inner word's two top bits tell the two apart. This adds words only to rows that hold entries inside them (in the read census: python 4 in all, regex 18, rust 1, scm and typescript none). Finding a node's site from its record then scans the holder's run where it was a direct read. That cost is measured on the paired runner, arena against object on ARM64, in the change that switches the cells, and a regression is fixed in that change.

This supersedes the rulings of 2026-12-07 on the cell and entry forms (a substring entry's source supplied by its chunk), the per-grammar head widths, and a read's own substring-entry chunks sized after the parse, and the box ruling of 2026-12-08 that took a substring's source from what it is read through. The standing rulings kept: a leaf cell holds no kind, and the decided kind is the TextRef's (2026-12-02); the arena storage is never slower than the object storage, ARM64 the reference.

## Design

### The string pool

A pool entry is a length word and then the text's UTF-8 bytes, padded to a word. It holds no kind. The pool interns entries by their text, in two tables: native's and JavaScript's. JavaScript writes a built leaf's kind-free entry and its whole TextRef itself, as it writes entries today, with no native call, in TextRef chunks of its own that native keeps open while JavaScript appends. Each writer counts a string chunk once per TextRef chunk that names it. When a TextRef chunk's count reaches zero, native walks its written TextRefs and drops one count of each distinct string chunk they name: one free path for both writers, run once per chunk. So each side holds one entry per distinct text, and a text both sides hold has two entries. That costs bytes only, and it is not measured (the user, 2026-12-08, choosing "JS writes its own" over one table both sides probe and a native call per text). An entry that fits shares a 16 KiB string chunk, and a longer one takes a chunk of its own, as a read's source does today.

A pool entry is bytes and nothing else. Replacement ranges, edits, trivia and every other fact of a read stay with the read: two reads of one text share its entry and nothing else, so sharing identical source bytes never shares an edit. A read's identity is its read side record: each of its records' side records names it, and the read's errors, trivia and release are keyed by it, never by its source entry.

### TextRefs

| form | words |
|---|---|
| whole | head `kind:16 \| WHOLE`, then the pool entry's address |
| slice | head `kind:16 \| length:16`, then the pool entry's address, then the offset of the text's first byte in the entry |
| extended slice | head `kind:16 \| EXTENDED`, then the address, then the offset, then the length |

`WHOLE` and `EXTENDED` are the two highest length values, `0xFFFF` and `0xFFFE`. A slice holds up to 65,533 bytes; a longer one takes the extended form. A whole string's length is its pool entry's, never stored again. The kind is the decided kind, the one a leaf's row holds today; 16 bits hold every kind id a grammar issues, `ERROR` included, with no mapping. Captured text has the blank kind.

The example: `startTestApp` in `startTestApp("AllClusters…")` (matter.js, `chip-testing/src/AllClustersTestApp.ts`), an `identifier` (kind 1), bytes 450 to 462 of its source. Its TextRef is `0x0001000C` (kind 1, length 12), the source entry's address, then 450. A block comment's captured content, bytes 22 to 117, is `0x0000005F` (the blank kind, length 95), the address, then 22. A built `identifier` spelled `foo` is `0x0001FFFF`, then the address of the pool entry `foo`.

A built whole TextRef is interned per kind and pool entry, as a built leaf entry is interned per kind and text today; a parsed TextRef is the read's own.

### TextRef chunks

TextRefs sit in TextRef chunks: word chunks whose metadata marks them as holding TextRefs, at most 2^14 words each. They are the engine's, shared by every read and every build: a read writes its leaves' and captured texts' TextRefs into the engine's current TextRef chunk, and a full chunk gives way to a new one. No chunk belongs to one read, one source or one holder, and no read takes a chunk number of its own for its text. Ownership is therefore per chunk (§ Ownership and lifetime).

### The cell

Every cell, parsed or built, is one word, `address:30 | changed edges:2`. A parsed cell is written with no changed edges; a site's changed edges are a built holder's, as today. The parsed form tag goes, and with it the parsed cell forms (a leaf naming its row, a missing unit naming its row, two-word captured text) and their decoders; `Cell::decode_built` and its TypeScript twin become the one cell decoder. Captured text takes one word, so every kind's parsed and built layouts agree.

What an address names, by its chunk:

| chunk | names | its kind is in |
|---|---|---|
| chunk 0 | a unit | the cell: the address's word |
| a word chunk | a record: a composite node | the record's header |
| a TextRef chunk | a TextRef: a leaf or captured text, parsed or built | the TextRef's head |

A cell never names a pool entry; only a TextRef does.

### Resolving text

One resolver, in Rust and in TypeScript, resolves every TextRef:

1. the TextRef's chunk, from the chunk table: its kind and base;
2. the head (1 load): the kind, and the length or a reserved value;
3. the pool entry's address (1 load), and its chunk's base;
4. a whole string: the entry's length word and bytes; a slice: the offset (1 load) and the bytes from the entry's start plus the offset; an extended slice: the offset and the length (2 loads).

A leaf's kind takes steps 1 and 2. Its span in its source takes the offset besides, and no pool lookup. JavaScript reads a source entry's bytes through its `SourceText`, one per pool entry, as today.

The native query behind `$query()`, `$descendants` among its walks, names each leaf it yields by its holder, its site and its TextRef, where it named the holder, the site, the start, the end and the kind. So the leaf's span, kind and source come from its TextRef, one resolution per leaf, and never from a lookup through its holder (the user, 2026-12-10, "(a) Query passes TextRef", over an arena-side map from holder to source entry). It changes what a native addon export returns, an API change the dedup PR lists.

The resolver gives original or constructed bytes. It applies no replacement range (§ Rendering).

### Records and spans

A composite record's span is a slice TextRef with the blank kind, `[BLANK | length, source entry, offset]`, held in its side record where `at` (kind, start, end) is today. The side record's `read` word names its read side record, whose `source` word names the read's source entry (§ The string pool). A side record holds a field only where its mask sets the field's bit: a record's side record holds `read` and no `source`, and a read side record `source` and no `read`. Its kind is the record header's. A composite of 65,534 bytes or more, a root among them, takes the extended form. A record's read source is the pool entry its span names.

### Navigation

A record keeps a navigation run only where its cells cannot state a fact. Where each fact comes from:

| fact | from |
|---|---|
| a leaf's kind | its TextRef's head |
| a leaf's span and source | its TextRef: the offset, the length and the pool entry |
| a record's kind | its header |
| a record's span and source | its side record's span TextRef |
| a child's field | the slot (`CellShape::field`) |
| a child's named flag | the slot (`CellShape::listed`) and the grammar's kind |
| child records, in document order | the holder's cells, in its render body's order (`RecordShape::order`); the run's record entries go |
| extra | trivia records, as today; a trivia row stays in its holder's run |
| missing, holds error, unnamed rows, inner | the holder's run, kept |
| abuts next | the two tokens' spans where the next one's is in hand; else a kept row |

A record keeps its navigation run, rows and facts as today when it holds an error, a missing node, a trivia row or an unnamed row. A kept run's row records the position of the cell it describes in its holder, and a reader finds a cell's row by that position, never by span alone: a missing node and a zero-width node can share a holder's coordinates. A cell that names its holder's own node records its position in a side field of the holder's own row, written only for that cell. A missing node's cell takes its kind's form: a unit cell for a unit, a zero-length slice at its position for a leaf. Every other record has no run, and its side record keeps its node facts only when it is aliased, extra or an error.

### Links

A built cell that places a read's leaf names the leaf's TextRef, in every case: there are no link records (ruling 10). The TextRef names its backing string, so nothing keeps the read's holder alive to resolve it.

- **Identity** (the user, 2026-12-11, applying the ruling of 2026-12-08 on `$equals`). A placed leaf's identity against the read's node may change: its NodeId, its `$equals` and its query address.
- **Trivia** (ruling 9). A placed text leaf keeps its trivia as a placed unit does. Placing it carries its existing sides into the built holder's site rows by the placement rules units already follow, and a later trivia write on the placed leaf goes to that destination site. A write on the read's leaf stays in the read and does not reach a placement made before it, as with a unit; in the object storage, where the placement shares the read's node, it shows there too. Units and text leaves use one site-side mechanism, its unit-specific names generalized where they name units only.
- **The cases a link once served** (ruling 10). A leaf whose site is its own node's has its record's sides copied, as trivia is. A placed kind that is not its TextRef's gets a TextRef of the placed kind over the same backing entry. A list item past the site limit (2^18 items) has no site and is refused, as a built leaf past it is.

The link format, its header flag and every path that reads a link are removed, in JavaScript and native alike. Each placement path is classified by a parity test, and a placed leaf's render after a neighbour changes equals the object storage's.

### First text

A leaf's first `$text()` returns a copy of its slice when the slice is 13 characters or more, the copy the second ask makes today (`(' ' + slice).slice(1)`), and its slice otherwise, which V8 already copies. No answer names its read's source string, so a kept text keeps about its own bytes. A first-text row above the object storage's is fixed in the implementation; the first ask does not return the slice.

### Ownership and lifetime

- **A TextRef lives as long as its chunk.** A read's side record holds one count on each TextRef chunk the read writes into, and each of the read's records' side records holds a count on the read side record, so a read's node that a view keeps after the root's release keeps its read's TextRefs alive. A built record holds a count on each TextRef chunk its cells name, as it holds each string chunk its texts lie in today (the shared-arena spec's § Reclamation). A chunk frees when no read side record or built record counts it.
- **Ownership is per chunk, not per TextRef.** While a TextRef chunk lives, it holds every string chunk its TextRefs' entries lie in, a released read's source among them: a read's TextRefs free with their chunk, once every read and build that counts the chunk is released. A TextRef's address is an interior address of its chunk, and the chunk is the allocation retained.
- **A pool entry lives as long as anything names it.** A TextRef chunk holds a count on each string chunk its TextRefs' entries lie in, and a read's side record holds one on its source's. The pool drops an interned entry when its chunk frees, as it drops a built leaf entry today.
- **Reuse shares text, never copies it.** Placing a leaf of one source under a holder of another shares its TextRef and counts its chunk. No bytes are copied, and the originating holder is not retained to resolve the text. Its sides are copied into the destination site's rows, as a unit's are (§ Links).
- **Trivia retains no holder.** A placed leaf's copied sides name the read's trivia records and keep them alive, as a unit's carried sides do. No link record, standalone leaf record or dependency on the read's holder exists for trivia (ruling 9).
- **A released view refuses at once**, as today. A text a view returned before its release is a JavaScript string and keeps only its own bytes (§ First text).
- The design keeps NodeId and `$equals` (a placed leaf's identity against its read's node as § Links states), plain unplaced built leaves, per-kind functions, tombstones and backing-allocation identity, protection against reused chunk numbers, adoption, scopes and site-specific changed edges. It adds no JavaScript ownership tracking.

Text identity is not node identity. Two leaves of one spelling share a pool entry and may share a TextRef, and still differ in grammatical role, source provenance and occurrence: holder and site name the occurrence.

### Rendering

A TextRef locates original bytes, and rendering applies replacements: `resolveText(ref)` gives a node's original or constructed bytes, and `renderSource(span, replacements)` gives the source bytes with the replacement ranges that apply. A source's bytes and offsets never change; a replacement shifts no original coordinate; nested, adjacent and zero-width replacements keep their order; and no ancestor flag is reintroduced. A record's span is its side record's span TextRef, so a source-backed render of a composite reads its geometry from it.

## Requirements

- **Parity before removal.** Before any record's node facts go, parity tests show, on every fixture, that a node's field is its parent cell's slot's and that its named flag follows from its kind. Before any run goes, the readers that walk runs answer as today: edge levels, depth moves, list delimiters and separators, line starts, placed sides, and query results as (kind, span) sequences, units included. Before any link goes, the placement path's trivia and changed edges answer as today; its NodeId, `$equals` and query address against the read's node may change, and a trivia write on the read's leaf after a placement does not reach it (§ Links).
- **Error regions keep their rows**, on every grammar, with malformed source in the fixtures.
- **Regression tests** for: whole-string and substring resolution; the extended form; typed leaves and captured text; ASCII, non-ASCII and astral UTF-8; empty and zero-width spans; chunk-address and chunk-number limits; decided kinds, folded symbols and aliases; parsed and built structural parity; traversal order, fields and query filtering; missing nodes, malformed source and error regions; trivia placement and replacement-range rendering; a placed text leaf's sides carried to its destination site, a later trivia write on it landing there, and a write on the read's leaf not reaching an earlier placement, as for a unit; the cases a link once served: an own-node site, a placed kind other than its TextRef's, and a list item past the site limit, refused; a placed leaf's render after a neighbour changes; leaves moved or reused across holders and sources; two reads of one text sharing a pool entry and no edit; roots released while a placed leaf is kept; a released read's source kept by a live TextRef chunk, and freed with it; a missing node and a zero-width node at one coordinate; repeated placement, sharing and release; failed construction and rollback; freed chunks and reused addresses; invalid references, out-of-range spans and interior addresses; Rust and TypeScript codec parity, on one shared fixture; generated record-layout consistency.
- **Corpus validation and source round trips** unchanged (`semmetree validate history`, every grammar, per row). Binary goldens change only after logical parity holds and the expected physical differences are listed.
- **Codecs from one definition.** The cell form, the TextRef head and forms, and the chunk kinds are stated once and derived in Rust and TypeScript.

## Measured at Phase 6

The integrated implementation, on the paired runner (ARM64), against a prebuilt master reference: parse, deep read, view acquisition, first and repeated text, captured and placed text, render preparation, queries, structural edits, release and reclamation, and whole-arena memory. Besides those rows, Phase 6 reports: the native chunks' residency; whether the chunk table keeps a chunk's kind beside its base; placed leaves under edit workloads; malformed python and rust sources; the cost of interning a read's source by its text; and the source bytes live TextRef chunks keep after their reads' release.

## Phases

1. **Phase 3, common resolution.** A read's identity on its read side record, then the TextRef forms, TextRef chunks and the one resolver, then the string pool's kind-free entries and the one cell form together, in Rust and TypeScript, the codecs derived from one definition.
2. **Phase 4, navigation.** The parity tests first, then the runs, record entries, side record words and node facts the navigation table removes. Error regions keep their rows.
3. **Phase 5, links and layout convergence.** Link records removed: every placed leaf named by its TextRef, its sides carried to the destination site as a unit's are (§ Links); the link format, and superseded readers, flags, offsets, caches and codegen paths, removed.
4. **Phase 6, validation and performance.** Correctness and storage parity, goldens, and the integrated measurement (§ Measured at Phase 6).

## Non-goals

- General structural `$set`; this design keeps its intended semantics possible.
- Object storage.
