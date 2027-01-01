# Design principles

Two lists. The general ones (P-001 to P-008) hold for any design in this
repository. The compiler's (1 to 18) hold for the generator. The commit check
`propose-14` and the review agents cite the second list by number, so a number
keeps its meaning.

The working standards for a change, DRY first among them, are in
[`.claude/coding-standards.md`](../.claude/coding-standards.md).

## General principles

Each has the rule, the failure it prevents, and a question to ask while
designing.

### P-001 — External contract first

**Rule**: When a design interacts with a tool or schema we don't own, that tool's contract is a hard boundary we conform to. We don't defer compatibility concerns to "later."

**Failure mode**: Designing a clean internal model that the external tool can't consume, then discovering it at integration time.

**Ask**: "What external tool or consumer will also read this artifact? What shape does it require? Does my design produce that shape, or am I assuming a translation layer I haven't built yet?"

**Seen in**: tree-sitter reads `grammar.smtree.ts` itself, so its content is a valid tree-sitter grammar.

### P-002 — Mechanical vs heuristic

**Rule**: Automation runs on determinism, not cleverness. Any transformation that requires a threshold, a frequency count, or a judgment call stays out of the automated path and remains hand-authored.

**Failure mode**: A heuristic produces a "helpful" rewrite 95% of the time, and the remaining 5% are unexplainable without reading the tool's source.

**Ask**: "Would this transformation ask 'is this common enough?' or 'does this look like a Y?' If yes, it's heuristic: surface it as a suggestion or leave it to the author."

**Seen in**: enrich makes only mechanical changes to a grammar.

### P-003 — Reuse existing structure

**Rule**: When introducing a new capability, prefer producing values in shapes the rest of the system already understands, so composition comes for free.

**Failure mode**: Inventing a new intermediate representation that needs its own consumers, its own serialization, and its own debugger.

**Ask**: "Can I return a value in a shape the downstream already consumes? If I can't, is that because of an essential difference or because I haven't thought about composition yet?"

**Seen in**: enrich returns a tree-sitter grammar, not a semmetree structure, so it composes with hand-written rules in the same `grammar(...)` call.

### P-004 — Effects over sentinels

**Rule**: When a call needs to carry metadata out-of-band but must also return a value the external contract expects, record the metadata as a side effect and return an ordinary value. Sentinel returns fight the contract.

**Failure mode**: A "clever" sentinel return value that works in the controlled environment and crashes or silently corrupts the external consumer.

**Ask**: "Does this call live in a position where someone else decides what the return value must look like? If yes, the metadata needs a side channel. Don't overload the return."

**Seen in**: `role()` records the role on the side and returns the symbol it was given.

### P-005 — Single source of truth

**Rule**: A piece of information lives in exactly one place. If two files must agree, you have drift waiting to happen.

**Failure mode**: Sidecar config blocks that restate what's already declared in the main file, kept in sync by discipline until someone forgets.

**Ask**: "Is this information already expressed somewhere else? If yes, can I read it from there instead of restating it? If I must restate, what enforces the agreement?"

**Seen in**: `grammar.smtree.ts` is a grammar's only extension file.

### P-006 — Consumer alignment

**Rule**: Design the call site for the consumer that reads it most. The producer pays the cost of translation so every reader doesn't.

**Failure mode**: An API that's convenient for the one function that writes it and awkward for the ten functions that read it.

**Ask**: "Who reads this more: the author or the consumers? If consumers, what shape would they prefer? Is that shape expensive to produce? If not, produce it."

### P-007 — Cut speculative scope

**Rule**: Don't design for hypothetical future requirements. Three similar cases are better than a premature abstraction. If nobody has asked for the general version, don't build it.

**Failure mode**: A configuration system for a problem nobody has; an extension point nobody uses; abstraction layers that exist to support a second implementation that never arrives.

**Ask**: "Is there a real second case that needs this generality right now, or am I imagining one? If imagined, cut it and revisit when the second case shows up."

### P-008 — Composition over configuration

**Rule**: Prefer designs where adding behavior means calling a function, not setting a flag. Function calls compose; flags accumulate into combinatorial matrices.

**Failure mode**: A `{ enableFoo: true, strictBar: false, compatMode: 'v2' }` options object that needs a truth table to reason about.

**Ask**: "Am I reaching for a flag to turn behavior on? Can I express the same intent as calling or not calling a function? If yes, do that."

**Seen in**: a grammar opts into enrich by wrapping its base, not by a flag.

## The compiler's principles

The compiler turns a grammar and its semmetree layer into one model, and writes
every generated file from that model.

### The model

1. **Single source of truth.** Every fact has one home in the model. A value
   derived from it is a getter or a projection, never a second stored copy.
2. **Complete and non-lossy.** Every fact of a rule that some generated file
   needs is in the model, so a projection never looks past it. A fact may be
   dropped only when it's proven to matter to none of them, as a rule's
   precedence is. What the printer needs counts too: `token.immediate` says
   that no space goes there.
3. **Pure.** The model comes from the grammar and its layer alone, without
   heuristics or hardcoded tables. A decision that can't be derived is written
   in the grammar.
4. **Derive or diagnose.** Where a fact can't be determined, the compiler
   reports it, with the edit that would settle it. It never guesses.

### The phases

5. **One job per phase.** Each phase has one responsibility and a typed output,
   and no phase rewrites what another one owns.
6. **Lossy by consumer, not by default.** Normalize keeps everything. Simplify
   drops what only the printer needs, for the outputs that don't print. The
   printer reads the full rules.
7. **Transforms are shared and idempotent.** Each is defined once and can be
   applied again without changing its result.
8. **One grammar for both compilers.** Enrich and wire run in tree-sitter's
   generate and in semmetree's evaluate, so the parser and the model see the same
   grammar.

### The outputs

9. **Emitters are pure projections.** They read the model and derive nothing a
   second time.
10. **One serialized model.** `node-model.json5` serves tools and diagnostics.
    No generated or runtime code reads it.

### How the compiler changes

11. **Refine what exists.** Extend the model's classes and the rule types
    instead of putting a second structure beside them.
12. **New beside old, moved over in steps.** The validation counts never fall
    on the way.

### Code organization

13. **Each function has one home.** What one phase needs lives in that phase's
    module. What phases share (transforms, builders, recognizers) lives in
    `dsl/`, and phase modules don't import each other for it. What belongs to a
    node lives on the model's classes.
14. **One shape for a pipeline function:** `<operation><ObjectType>(target, ctx)`,
    such as `collapseSeq(rule: SeqRule, ctx: SimplifyCtx)`. The target is a rule
    or a node. The phase's context carries everything else, the diagnostics
    included. A value that needs only the node itself is a getter; one that
    needs other nodes or the phase's state is a function of this shape, never a
    getter with an argument. `propose-14` counts the functions that don't have
    this shape, and the count may only fall.

### What may drive behaviour

15. **Provenance never does.** Where a fact came from may be kept for
    diagnostics, but nothing branches on it. The test: if this field were
    deleted, would a generated file change? If yes, it's structure and may
    drive; if no, it's provenance and must not.
16. **Synthesis only where the parser sees it.** A kind or a rule the compiler
    adds is made in enrich or wire, so tree-sitter sees it as well and gives it
    a kind id. Nothing invents a kind on semmetree's side alone. Naming a slot
    after its one kind isn't synthesis: it renames a fact the grammar states.
17. **Emission follows structure, not a classification.** A kind gets a builder
    per form because one of its slots has several forms, not because someone
    registered it as having them. A registration names the forms; it never
    decides whether they exist.
18. **Names come from the parser.** A token's name is its symbol in the parser,
    or the alias the grammar gives it. There is no table of names on semmetree's
    side.
