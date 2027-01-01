# `packages/codegen/src/util` — Function Glossary

Per-function reference for `packages/codegen/src/util/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---


### `packages/codegen/src/util/identifier-shape.ts::isAsciiIdentifier`

```text
/**
 * True when `value` is a single bare ASCII identifier — letter or underscore
 * start, then letters / digits / underscores, whole-string. Grammar-independent.
 */
```

### `packages/codegen/src/util/word-matcher.ts::compileWordMatcher`

```text
/**
 * Compile the grammar's `word` rule into a full-match RegExp so callers can
 * check whether an arbitrary string matches the grammar's identifier shape
 * (e.g. "does `match` look like an identifier under python's soft-keyword
 * rules?").
 *
 * Returns `undefined` when:
 * - `word` is null / missing / not a known rule name.
 * - The rule's tree references shapes the walker doesn't understand (e.g. a
 *   symbol ref into another rule). Callers should route through
 *   {@link matchesWordShape}, which applies the `/^\w+$/` fallback in that case.
 *
 * @remarks
 *   First tries the `u` flag (needed for `\p{...}` property escapes); if that
 *   fails, retries flag-less so older grammars keep working.
 */
```

### `packages/codegen/src/util/word-matcher.ts::matchesWordShape`

```text
/**
 * The canonical "does this literal lex as a word?" predicate — i.e. whether
 * tree-sitter will lex it as a word token under the grammar's `word` rule.
 *
 * Single source of truth for the keyword/word-shape test: pass the grammar's
 * compiled matcher (from {@link compileWordMatcher}) when available; when it is
 * `undefined` (no `word` declaration, or the rule shape isn't expressible as a
 * single regex), this falls back to the conservative `/^\w+$/` heuristic.
 * Call sites MUST route through this rather than re-spelling the fallback.
 *
 * @param value - The literal text from the grammar (e.g. `"if"`, `"+"`, `"->"`).
 * @param wordMatcher - The compiled word-rule pattern, or `undefined`.
 * @returns `true` when `value` has word shape (→ `AssembledKeyword`); `false`
 *   for punctuation / operators (→ `AssembledPunctuation`).
 */
```

### `packages/codegen/src/util/word-matcher.ts::wordCharClass`

The one word-character predicate on the codegen side, the twin of the render
sink's per-character `WordMatcher::is_word`: does `c` continue a word token
under the Link-pinned `wordMatcher`? Derived by asking the matcher whether it
consumes two characters when `c` sits beside a plain letter, so the predicate
follows the grammar's own identifier pattern rather than a fixed class. The
emitted ASCII table (`wordCharAsciiTable`) and the fixed-literal join
(`collectFixedLiteral`) both read it; nothing else decides word-ness. Without a
matcher the class is `\w+`.

### `packages/codegen/src/util/word-matcher.ts::wordCharAsciiTable`

```text
/**
 * Derive a 128-entry ASCII word-class table from the grammar's pinned
 * `wordMatcher` regex (`RawGrammar.wordMatcher`, carried on `LinkedGrammar`
 * and later phases — no new configuration).
 *
 * Per-char classification uses the PAIR test rather than a single-char
 * match: a char is word-class iff it would EXTEND a word match ('a'+c
 * matches longer than 'a') or START one that the next word char joins
 * (c+'a' matches longer than c). This is grammar-faithful where a naive
 * single-char test fails — digits are word-INTERIOR for identifier-shaped
 * word patterns without being valid word STARTS.
 */
```

Materialises `wordCharClass` over the 128 ASCII code points; it owns no regex probe of its own, so the table and the fixed-literal join can never disagree about a character.

### `packages/codegen/src/util/word-matcher.ts::ruleToRegexSource`

```text
/**
 * Convert a Rule subtree to a regex source fragment. Returns `null`
 * for shapes that can't be expressed as a single regex — notably
 * symbol references (which would need another rule lookup) and
 * anything outside the supported text-terminal shapes.
 *
 * This walker runs in BOTH the semmetree pipeline and the tree-sitter CLI path
 * (where enrich() sees the native DSL objects), and both use UPPERCASE
 * discriminants (`'PATTERN'`, `'TOKEN'`, `'IMMEDIATE_TOKEN'`, …), so no case
 * normalization is needed. Both paths compile the grammar's own word rule:
 * a path that fell back to `/^\w+$/` would let keyword promotion diverge
 * between parser and IR.
 */
```

Besides word shapes, `nodelessExtrasRun` resolves a grammar's hidden SYMBOL extras through it, and the token-form split (`distributeTokenForms`) matches one arm against another arm's fixed text with it. It takes any rule with a string `type`, the shape both pipelines share. A choice with a blank arm and an `optional` write one source (`alternationSource`): enrich sees an optional as the blank-armed choice tree-sitter's DSL builds, link sees semmetree's `OPTIONAL`, and both must pin the same word matcher.

#### body

```text
/* No TERMINAL case: the Rule union has no TerminalRule variant.
			   (IMMEDIATE_TOKEN is a tree-sitter-native shape that never appears in
			   semmetree's AnyRule union, so no case is needed for it either.) */
```

#### body

```text
/* symbol / field / variant / supertype / enum / indent / dedent /
			   newline — none of these have a single regex representation
			   without additional context. */
```

### `packages/codegen/src/util/word-matcher.ts::escapeRegexLiteral`

A literal's text as a RegExp source that matches exactly that text: every RegExp metacharacter is backslash-escaped. `ruleToRegexSource` spells a STRING through it, and `nodelessExtrasRun` spells a grammar's literal extras through it.

### `packages/codegen/src/util/word-matcher.ts::module`

```text
/**
 * util/word-matcher.ts - grammar-aware word/identifier-shape matching.
 *
 * Foundational utility layer: depends only on the Rule IR (`types/`), so it can
 * be shared by dsl, compiler, and emitters without a layering cycle
 * (`types <- util <- dsl <- compiler <- emitters`). Relocated from the former
 * `compiler/common.ts` so the dsl layer can consume it too.
 *
 * Single source of truth for "does this string lex as a word under the
 * grammar's `word` rule?": `compileWordMatcher` builds the grammar-derived
 * RegExp; `matchesWordShape` is the canonical predicate that bakes the
 * `/^\w+$/` fallback so call sites never re-spell it.
 *
 * PIN CONTRACT: within the main compiler pipeline, `compileWordMatcher`
 * is called EXACTLY ONCE per grammar (and per evaluation stage), in
 * `compiler/canonical-rules.ts`'s `canonicalGrammar()`, over the canonical
 * rules (the evaluate-view rule tree, where the `word` rule's authored
 * wrappers, notably a trailing `REPEAT`, are still intact). The result is
 * carried forward unchanged as `wordMatcher` on `RawGrammar`, `LinkedGrammar`,
 * `NormalizedGrammar`, `SimplifiedGrammar` and `NodeMap`; every downstream
 * consumer (`link()`, the rule-causes judge, `AssembleCtx.from`, `assemble()`,
 * `TemplateEmitter`) reads the carried field, and none may call
 * `compileWordMatcher` again over a post-link rules view
 * (`normalizedRules`/`rules`). Recompiling from a post-normalize
 * view is unsound in general: wrapper-deletion collapses `REPEAT`/`OPTIONAL`
 * wrappers into leaf `multiplicity` attributes that `ruleToRegexSource`
 * doesn't consult, so a post-link recompile can silently undercount the
 * regex (confirmed regression on typescript's `identifier` word rule, which
 * loses its trailing `REPEAT` under this hazard). The separate `dsl/enrich.ts`
 * caller runs during Evaluate's DSL-authoring pass, over the base it receives
 * (its own `rulesBag`): a distinct, earlier compilation of the base's word
 * rule, not part of the pin-and-carry chain described here.
 */
```

### `packages/codegen/src/util/word-matcher.ts::alternationSource`

The regex source of a choice: its arms' sources as one non-capturing alternation, followed by `?` when the choice may match nothing, so `optional(x)` and `choice(x, blank())` write the same source. `null` when any arm has none.

### `packages/codegen/src/util/identifier-shape.ts::ASCII_IDENTIFIER_RE`

```text
/**
 * util/identifier-shape.ts — fixed ASCII identifier predicate, grammar-INDEPENDENT.
 *
 * Answers "is `value` a valid identifier in EMITTED code (TS / Rust) or in
 * authored config (grammar.smtree.ts paths / discriminators)?" — a fixed lexical
 * shape (`/^[A-Za-z_][A-Za-z0-9_]*$/`: letter/underscore start, no leading
 * digit), independent of any grammar.
 *
 * NOT to be confused with the grammar-AWARE word check: "does this lex as a word
 * under the grammar's `word` rule?" is `matchesWordShape` (util/word-matcher.ts),
 * which respects unicode `\p{...}` identifier grammars. Use THIS one only for
 * target-language / tooling identifiers, where the ASCII shape is the actual
 * contract.
 */
```

### `packages/codegen/src/util/reachable-rules.ts::rootRuleName`

```text
/**
 * The rule map's two graph-level facts: its root (the start symbol every
 * traversal begins at) and reachability from there. Reachability is the single
 * derivation behind pruning unreferenced hidden rules from BOTH pipelines'
 * final rule sets
 * (`transpile/prune-grammar-json.ts` for the tree-sitter CLI's grammar.json,
 * `dsl/evaluate.ts` for the semmetree-evaluated rule map). The two prunes
 * MUST agree or the model diverges from the parser (the phantom-kind class),
 * which is why the traversal lives here once.
 *
 * Rules are duck-typed: any object tree whose SYMBOL nodes carry
 * `{ type: 'SYMBOL', name }` — both grammar.json's JSON shape and
 * `Rule<'evaluate'>` satisfy this.
 */
```

```text
/**
 * The grammar's root kind: tree-sitter treats the FIRST declared rule as the
 * start symbol, so insertion order of the rule map is the fact. `undefined`
 * only for an empty rule map.
 */
```

### `packages/codegen/src/util/reachable-rules.ts::grammarRootNames`

The rules tree-sitter keeps a grammar's reachability from: the start rule (`rootRuleName`) and every rule an extras SYMBOL entry names. The symbol-table predictor (`liveRuleNames`) walks from exactly these, and `canonicalGrammar` adds semmetree's own protections to them for its orphan prune and rule catalog, so a hidden rule referenced only from the extras (a `_ws` whitespace token) survives in semmetree's grammar as it does in the parser's.

### `packages/codegen/src/util/reachable-rules.ts::collectSymbolRefs`

```text
/** Every `{type:'SYMBOL', name}` reference inside `node`, added to `into`. */
```

### `packages/codegen/src/util/reachable-rules.ts::collectOrphanedRules`

Rules nothing reaches from the grammar's roots. The roots are every visible
rule with a body plus `protectedNames` (the names the grammar machinery
references outside rule bodies). A visible rule whose body is empty
(`isBlank`: a pre-registered placeholder nothing deposited into) is not
a root, so it survives only while something references or protects it.
Reachability rather than reference counting, so a rule kept alive only by
other dead rules (or by itself) is still reported.

### `packages/codegen/src/util/reachable-rules.ts::pruneOrphanedRules`

A grammar without its orphaned rules (`collectOrphanedRules`): the rules
map, and the `inline` and `conflicts` lists without the dead names, plus the
pruned names. `compiler/canonical-rules.ts::canonicalGrammar` and
`transpile/prune-grammar-json.ts::pruneOrphanedPlaceholderRules` both call
it, so the evaluated grammar and grammar.json drop the same names from the
same lists. `inline` and `conflicts` do not root: an orphaned mint would
otherwise keep itself alive through its own entries.

### `packages/codegen/src/util/reachable-rules.ts::OrphanPrune`

`pruneOrphanedRules`' result.

### `packages/codegen/src/util/content-hash.ts::sha256`

The hex SHA-256 of `data`: a string by its UTF-8 bytes, or the bytes given.

### `packages/codegen/src/util/content-hash.ts::sha256File`

The hex SHA-256 of the file at `path`, read whole (`sha256`).

### `packages/codegen/src/util/content-hash.ts::contentHashes`

The SHA-256 of each of `files` under `root` that exists (`sha256File`), by repo-relative path, once each and sorted. A missing file is left out, so adding or removing one changes the result.

### `packages/codegen/src/util/write-file-atomic.ts::writeFileAtomic`

Writes `text` to `path`, creating its directory. The text goes to a scratch file beside `path`, named for the process, and is renamed into place, so a reader never sees a half-written file and two processes writing at once leave one of their files whole.

### `packages/codegen/src/util/string-literal.ts::rustStringLiteral`

A string as a Rust string literal: quoted, with backslash, double quote and control characters escaped. A control character with no short escape, and every character past ASCII, becomes a `\u{...}` escape, so the literal is ASCII and holds the same text. Every emitter of a Rust string literal writes it here.

### `packages/codegen/src/util/pattern-pieces.ts::patternParts`

Splits a pattern into literal runs and named groups. Escapes of punctuation and the control escapes `\n \r \t \f \v \0` are literal text; any class escape, class, quantifier, alternation or unnamed group at the top level means the pattern is not literal text around named groups, and nothing is returned. The token-interior pass reads a named-group pattern through it (`compiler/token-interior.ts::namedGroupParts`), and `patternLiteral` reads a pattern's one string through it.

### `packages/codegen/src/util/pattern-pieces.ts::FollowedText`

A token whose text is fixed but counts only before certain text: `text`, and `followedBy`, the pattern source of what has to come next. The next text is not part of the token.

### `packages/codegen/src/util/pattern-pieces.ts::followedText`

`source` as a `FollowedText`, when it is a fixed text with one `(?=…)` at its end; nothing for any other pattern.

### `packages/codegen/src/util/pattern-pieces.ts::looksAround`

Whether `source` has a lookahead or a lookbehind. The pattern automaton reads neither, so such a pattern has to be taken apart (`followedText`) before anything asks what it matches.

### `packages/codegen/src/util/pattern-pieces.ts::patternLiteral`

The one string a pattern's language holds, when `patternParts` reads it as a single literal run (`\n` is a newline, `\/\/` is `//`); nothing for any other pattern. A rule whose body is such a pattern is a literal kind with that text (`dsl/symbol-table.ts::literalRuleValue`).

### `packages/codegen/src/util/pattern-pieces.ts::PatternPart`

One part of a pattern `patternParts` reads: a literal run (`lit`) or a named group with its name and inner pattern.

### `packages/codegen/src/util/generated-source.ts::GENERATED_HEADER_TEXT`

The text of the line every generated TypeScript module opens with, for an emitter whose comment builder writes the `//` itself.

### `packages/codegen/src/util/generated-source.ts::GENERATED_HEADER`

The line every generated TypeScript module opens with: `//` and `GENERATED_HEADER_TEXT`. Every emitter of a TypeScript module writes it from here.

### `packages/codegen/src/util/generated-source.ts::asciiJson`

`JSON.stringify`, with each character past ASCII written as a `\u` escape (a character past the Basic Multilingual Plane as its two surrogate escapes), so the text is ASCII and `JSON.parse` reads back the same value. Every value an emitter writes into a generated TypeScript or JSON module goes through it, `stringLiteral` and `printRecordLines` included. A value the emitters only compare or key a map by keeps `JSON.stringify`, and so does a diagnostic, so a message shows the character. Like `JSON.stringify`, it gives `undefined` for a value JSON has no text for.

### `packages/codegen/src/util/generated-source.ts::isAscii`

Whether `text` holds only ASCII characters: the one test of what a generated module may hold, which `assertAsciiSource` refuses past and `regexLiteral` and the portable build emitter choose an escaped form by.

### `packages/codegen/src/util/generated-source.ts::unicodeEscape`

The escape of one UTF-16 code unit without its backslash, `u` and four lowercase hex digits (`u00e9`): what `asciiJson` writes after a backslash for each character past ASCII, and what the portable build emitter hands its escape-sequence builder.

### `packages/codegen/src/util/generated-source.ts::assertAsciiSource`

Refuses generated text that holds a character past ASCII, naming the file, the line and column, and the code point. V8 keeps a module's source for as long as the module is loaded, at one byte a character only when every character is Latin-1, so a single other character anywhere in the text, a comment's included, doubles the memory the source takes. `writeFile` and `writeVocabularyPaths` check every module they write, after formatting and before comparing or writing.

### `packages/codegen/src/util/record-lines.ts::module`

The one text format of the committed generated records (`node-model.json5`, `resolutions.json`, the validation report): one record per line, so a diff shows whole changed records.

### `packages/codegen/src/util/record-lines.ts::printRecordLines`

Prints a JSON value one record per line, ending in a newline. Each array element is a record. The top-level object, and any object holding an array, is a section: one key per line, in the writer's key order, with each value printed by the same rules. Any other object is a map: one entry per line, sorted by key. A record or map entry prints compactly on its line. The writer orders array elements; the printer sorts only map keys. Every value prints through `asciiJson`, so the text is ASCII, and `JSON.parse` reads back the value printed.

### `packages/codegen/src/util/record-lines.ts::printBlock`

One value at a nesting depth, by `printRecordLines`' rules: an array as its records, a section key by key, a map entry by entry, and anything else compactly.

### `packages/codegen/src/util/record-lines.ts::printLines`

Lines between an opening and a closing bracket, each indented one tab past the depth and joined by commas. With no lines, the brackets print together.

### `packages/codegen/src/util/record-lines.ts::isObject`

Whether a JSON value is an object (a section or a map), as opposed to a scalar or `null`.

### `packages/codegen/src/util/record-lines.ts::Json`

A JSON value as the printer walks it.

### `packages/codegen/src/util/identifier-shape.ts::isValidIdent`

```text
/** True when `s` is a valid unquoted TypeScript identifier. */
```

### `packages/codegen/src/util/ordinal.ts::compareOrdinal`

```text
Code-unit ordering, the same comparator generated bytes are sorted with
everywhere a stable, locale-independent order matters. `localeCompare`
orders `_` and case differently from code units and varies by runtime ICU
data — neither is acceptable for output that must be byte-identical across
machines.
```

### `packages/codegen/src/util/rust-identifier.ts::RUST_KEYWORDS`

```text
// ----------------------------------------------------------------------
// Rust identifier safety
// ----------------------------------------------------------------------
```

### `packages/codegen/src/util/rust-identifier.ts::rustFieldIdent`

```text
/** A Rust keyword cannot itself be a field identifier (`pub`, `type`,
 *  `crate`, …); a trailing `_` is the escape (`pub_`, `type_`, `crate_`).
 *  Every non-keyword id passes through unchanged. */
```

### `packages/codegen/src/util/pattern-loop.ts::unboundedLoop`

The one place a pattern repeats a body without bound, used by every composer of a token's pattern (`composeTokenText`, `ruleToRegexSource`, `nodelessExtrasSource`). It reads the body with its groups that do not matter taken off and rewrites the shapes that nest one unbounded repetition in another, each to a pattern that accepts the same texts and reads each in one way: a lone `X+` or `X*` repeated is `X+` when both are `+` and `X*` otherwise; a run `X+` followed by an optional separator `s?`, with `X` and `s` single characters no text reads as both, repeated with `+` is `X(?:s?X)*s?` (with `*`, that in an optional group), and the separator first, `(?:s?X+)+`, is `(?:s?X)+`; and alternation arms that are single characters, pairwise disjoint, some of them `X+`, lose their `+` (`(?:A+|B)+` is `(?:A|B)+`), as does an arm that does not accept the empty text and whose texts are all runs of the other arms' texts. The arm rules stop at disjoint single characters because the next pattern a loop feeds may take what it left: with overlapping arms the rewrite can change which text a later capture takes, though not which texts the whole accepts. Every rewrite is kept only when the automaton shows the rewritten loop and the written one accept the same texts, and a body with a numeric escape is never rewritten, since removing its group could fuse the escape with the digit after it, nor is a body with a capture group or a backreference, since the language check cannot see a capture and the rewrite would drop it. Any other body is wrapped as it was written, and the backtracking check decides whether it is safe.

### `packages/codegen/src/util/pattern-pieces.ts::groupForm`

A pattern with every group that has no top-level alternation and no quantifier after it taken off. `sameUpToGroups` compares two patterns by it, and `unboundedLoop` reads a body through it.

### `packages/codegen/src/util/string-literal.ts::singleQuotedLiteral`

`stringLiteral` in single quotes: the same escapes, with each single quote escaped and each double quote left as it is. For a generated module written without the formatter, whose strings are single-quoted (`emitVocabularyPaths`).

### `packages/codegen/src/util/string-literal.ts::rustCharLiteral`

A character as a Rust character literal, by the escapes `rustStringLiteral` uses, with the single quote escaped in place of the double quote.


### `packages/codegen/src/util/identifier-shape.ts::quoteKey`

An object or type key as source writes it: bare where `isValidIdent` accepts it, else a quoted string.
