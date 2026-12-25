# Preferences have one address

> **Status:** Implemented 2026-09-24 (the amendments included); the render
> context is the sink, which holds the resolved options. Brainstormed 2026-09-09. Supersedes the six-namespace
> option surface described across the punctuation seam spacing and choice
> separator spacing designs — those mechanisms survive; their spellings do
> not. Builds on the path vocabulary already in
> `packages/codegen/src/dsl/transform/transform-path.ts` and on the render
> context left open in the render-views-display plan.

## Problem

A preference answers two questions — *where does it apply* and *what does it
mean* — and today the surface answers them together, six different ways.

A grammar declares one with a bare label (`eq_before`), a kind-scoped address
(`named_imports: { lbrace_after: … }`), a slot-scoped separator
(`<slot>_separator_space_after`), a flank (`<kind>_start`), a delimiter
(`<slot>_delimiter`) or a choice separator (`preference('separator', <kind>)`).
The native side resolves those against six parallel flat tables — `LABELS`,
`FLANK_SITES`, flank-supertypes, `SUPERTYPE_MEMBERS`, `SPACING_SITES`,
`DELIMITER_SITES` — with a special case and an error path each. The generated
TypeScript surface is a seventh spelling: a flat mapped type whose keys are
`<slot>_<label>` strings.

Three consequences, all observed rather than predicted:

- **Scope is all-or-nothing.** A label is grammar-wide and a site is one kind;
  nothing sits between. rust's `colon_after: 'space'`, declared for ordinary
  code, reaches macro metavariable patterns and renders `$a:ident` as
  `$a: ident`, while `#[bar(contexts: $)]` genuinely wants the space.
- **A fact gets restated per site.** `block_body_before`/`block_body_after` is
  written twenty times across rust and typescript — five kinds each, two sides
  — every one repeating both the label and the arm.
- **Position and token are conflated.** `lbrace_after` names a body's opening
  gap by its delimiter, so typescript's `object_type` (whose delimiters are
  `opening`/`closing`) needs a different address for the same concept, and
  python — whose bodies have no delimiter token at all — cannot use that
  spelling.

## The address

**One path grammar, shared with `edits:`.** A preference is keyed by a path
from a kind to a position:

```
block/body:/before
token_tree_punctuation/","/after
token_repetition_pattern/(token_tree_punctuation)/":"/after
source_file/statements:/(_)/after
```

Segments are the existing `parsePath` vocabulary — index (`0`, `-1`),
wildcard (`_`), kind match (`(name)`), field traversal (`name:`) — plus one
addition, the **literal segment** `"text"`, which names an anonymous token or
an enum arm by its text. The first segment is the kind. `/` separates.

**Sides are segments, not sigils.** `before`, `after` and `separator` are
ordinary terminal segments. There is no `+`/`-` suffix vocabulary, so a path and
the nested TypeScript object are the same address in two layouts rather than two
conventions needing a projection rule.

The terminals are `before`, `after` and `separator`. A list that nothing
delimits has an address for each of its own ends, `<slot>:/start` and
`<slot>:/end` (rust's `'statements:/end'`), and the gap after a run of items of
one kind is `<slot>:/(<kind>)/run/after`. Everywhere else a list's inside edges
are the seams of whatever delimits it.

That works because the writer, not a conditional address, keeps an empty body
bare: an indent immediately followed by a dedent cancels, so `lbrace_after:
indent` with `rbrace_before: dedent` renders `{}` for an empty block and an
indented body for a full one, from the same unconditional pair. A flank address
on a delimited list would be a second address for a gap the seams already
reach.

Where a non-indent arm would otherwise emit whitespace into an empty list —
`space` after an opening paren rendering `f( )` — that is a property of the
arm, not a second address: whitespace that should not survive having nothing
beside it. It belongs as a writer rule, the same shape as the indent/dedent
cancel.

An index stays what it is today: a **static** member of a rule, a seq's second
or a choice's last, resolved against the grammar shape at compile time. It
never names a rendered element, whose count is unknown until render.

Named positions on a slot:

| segment | position |
| --- | --- |
| `separator` | the separator token, where the grammar offers a choice of them; the gap between items, where the list has no separator token |
| `separator/before`, `separator/after` | the gaps flanking a separator token |
| `before`, `after` | on a kind, its own leading and trailing edges |
| `start`, `end` | the two ends of a list nothing delimits |
| `(<kind>)/run/after` | the gap after a run of items of that kind |

**A sibling gap belongs to the child before it.** The gap between two elements
is the preceding child's `after` edge, scoped to where that child sits:
`(source_file)/statements:/(_)/after` is the slot's default gap and
`(source_file)/statements:/(attribute_item)/after` is an exception to it,
matching a strict subset. `(_)` matches any kind and `_` any segment, as in
scm.

A list with no separator token has nothing between its elements but that gap,
and `<slot>:/separator` names it for the whole list (python's
`'block/statements:/separator'`). The child-scoped form says more: with the
list's gap alone, a blank line between an attribute item and the item it
decorates couldn't be declared.

Where a list has a separator token, `separator` names the token, if the grammar
offers a choice of them, and `separator/before` and `separator/after` name the
gaps beside it. Those two cannot become child edges: a kind edge is part of a child's own
render body and fires on every occurrence, so a child's `before` cannot tell
the head of a list from the position after a separator. Only the separator
knows which gaps sit beside a token.

A trailing gap needs no special case. The writer drops a seam payload with
nothing after it, so the last element's `after` at the end of a render
disappears rather than trailing whitespace onto the output.

**Addresses are model-addressed, not tree-addressed.** A literal segment names
an arm of the model's enum, which is well defined even where the parse tree
shows only an aliased parent — rust's token-tree punctuation is one node whose
text is the literal, with the anonymous token aliased away. Preference paths
borrow scm's segment syntax; they do not share its semantics, and no
preference path is required to match a tree query. This is the write-side half
of the boundary the role-interfaces design draws: scm addresses visible nodes,
sub-visible facts stay in `grammar.sittir.ts`, and whitespace is sub-visible —
a seam has no node.

**A body's edges are its delimiter's seams.** With flanks retired there is one
address for the gap inside an opening delimiter, and it names the delimiter.
That the delimiter differs per grammar — `"{"` in rust, `opening:` in
typescript's `object_type`, nothing at all in python — is what the binding
layer is for: unlike addresses bind to one label, so `body/before` is declared
once and reaches all three.

## Declaring: `options:`

Preferences have a block of their own. `edits:` holds structural rewriting,
such as `field()`, `variant()`, `alias()` and positional edits, and `options:`
holds every `preference()`.

`options:` has two halves, following the `_`-prefix convention: bare keys are
the public surface, `_`-prefixed keys are storage.

```ts
options: {
  body:       { before: preference('indent'), after: preference('dedent') },
  assignment: { before: preference('space') },

  keyword_argument: { '"="/before': preference('tight') },

  _labels: {
    'block/"{"/after':                  'body/before',
    'block/"}"/before':                 'body/after',
    'object_type/opening:/after':       'body/before',
    'field_declaration_list/"{"/after': 'body/before',
    'lexical_declaration/"="/before':   'assignment/before',
    'keyword_argument/"="/before':      'assignment/before',
  }
}
```

**The top level is kind-keyed, as `edits:` is** — a bare identifier, whose
value is a map of paths relative to it. One block's structure teaches the
other's.

**A label's first segment is a virtual kind.** `body/before` is `before` under
`body`, and `body` is a kind the grammar does not have. So the top level needs
no discrimination by shape: every key is a kind, some real and some virtual,
and every value is a map of relative paths. `block_body_before` — a path
encoded as an underscore string — becomes a path under a kind that names the
concept.

Virtual kinds share the namespace with real ones, which is what makes the
collision rule necessary and also what makes it easy to state: a virtual kind
may not take a real kind's name.

**Declared labels win**: a virtual kind taking a real kind's name is rejected at
load time. Real kinds are derived from the grammar and virtual ones are
written, so the collision is always the author's to resolve and the error can
name the kind that was shadowed.

**Membership and default are declared separately, in the two halves.**
`_labels` says an address belongs to a label; a declaration under the
address's kind says what its arm is. `keyword_argument`'s assignment gap is
bound to `assignment/before` and declared `tight`, so a consumer setting
`assignment/before` still moves it while its own default differs — which is
exactly today's behaviour, where that override keeps the `eq_before` label and
changes only its default id. Today the two facts are welded into one
`preference(label, arm)` call repeated at every site; here each is written
once, in the half that owns it.

An address that belongs to no label needs no binding: it is a declaration under
its kind and nothing else, and subset specificity already ranks it above any
broader path that also reaches it.

### The generated surface

`_labels` is the single source for both faces of the TypeScript `Options`
type. A binding's value becomes a flat named key; its key becomes a nested
path:

```ts
export type Options = {
  body?:                   { before?: Spacing; after?: Spacing };   // virtual
  assignment?:             { before?: Spacing };
  block?:                  { '{': { after?: Spacing } };            // real
  keyword_argument?:       { '=': { before?: Spacing } };
  token_tree_punctuation?: { ',': { after?: Spacing } };
};
```

One map, not two intersected halves, because a label is a path under a virtual
kind and needs no separate face. A consumer sets a virtual kind's path to move
every address bound to it, or a real kind's path to move one site. The site-set
rule adjudicates without a second mechanism: an address matches a subset of
what its label matches, so the address wins. This is today's `eq_before` versus
`keyword_argument: { eq_before }`, with nesting mirroring the path rather than
flattening it into a `<slot>_<label>` string.

`LABELS` stops being a table derived by scanning repeated label strings and
becomes what was written.

`_labels` keys are full paths, so the block is flat and its keys are distinct
by construction. Both blocks reject a duplicate key at load time rather than
letting the object literal silently keep the last one.

## What an option is

- **Every value is a kind id.** An option's type is the union of its arms'
  kind ids: `TSKindId.Semi | TSKindId.AutomaticSemicolon` for a terminator, the
  whitespace kinds for a gap. There is no enum per label. The one exception is
  a list's leading or trailing separator, whose values are the `Delimiter`
  members the list's own builder takes.
- **A real choice is an option only where the grammar declares a `preference`
  for it.** `arm.default` is something else: what a bare value means, such as
  a bare trait clause being the positive one. It isn't formatting, and no
  option changes it.
- **No option changes what a parsed node is.** A node carries its form as its
  kind. Options govern layout, separators and optional tokens; turning one
  statement kind into another is an edit.
- **A call's options win over the engine's, and those over the grammar's
  defaults.** All three are objects of the same `Options` type, and an unknown
  key is refused.
- **Whitespace kinds are externals the scanner never emits.** `_tight`,
  `_space`, `_tab`, `_newline`, `_blankline`, `_double_blankline`, `_indent`
  and `_dedent` have ids from the parser and appear in no rule, so no parse
  state admits them. Python uses its own `_newline`. A gap beside a separator
  is a kind of its own; nothing compounds a token with its whitespace.
- **`options.ts` holds types only.** What resolves an options object is
  emitted into the code that uses it.

## Resolving: scope by site set

A declaration applies to its address and everything beneath it. Where two
declarations reach the same site, **the one matching a strict subset of the
other's sites wins**:

```
token_tree_punctuation/","/after                                → space
token_repetition_pattern/(token_tree_punctuation)/":"/after      → tight
```

That single rule replaces the site → label → fallback ladder. A grammar-wide
fact matches many sites; an exception matches few; nothing sits outside the
ordering.

Specificity is defined on the site set rather than on path length, because two
paths can reach one site from different roots — `token_tree_punctuation/","/after`
and `delim_token_tree_paren/delim_tokens:/separator/after` can both reach one
gap — and neither is a prefix of the other. Two declarations whose
site sets overlap without either containing the other are a conflict, reported
at load time. Within a single root the rule degenerates to the longer path
winning.

Runtime options are the same addresses in nested form, and resolve the same
way — shallow paths applied before deep ones, last write wins.

An address naming no site is an error, at load time and at runtime. A typo must
not resolve to a silent no-op.

**A bare field address on an option names the option alone.** On a slot
registered as an option, `sign:` names the option, and its spacing sites are
reached only as `sign:/before` and `sign:/after`, so no declaration names both
an option and a spacing site, and registration and emit resolve it alike. A
choice field that is not registered keeps its seams under a bare `x:`. A
registered choice of several spellings is named by its field: the sign of
typescript's mapped-type modifiers takes `sign:/after`, and its spellings `"-"/after` and
`"+"/after` still address their own seams.

## Storing: sorted numbering, runs, one dense vector

Sites are **numbered by canonical sorted path order**, which makes the flat
site vector and an ordered map the same structure viewed two ways: every
descendant of a prefix occupies a contiguous index range, found by binary
search. Sorting compares parsed segments, not the raw string, because a literal
segment may contain the separator — rust's token-tree punctuation includes `/`
and `/=` as arms.

Sites are derived from the model, never from declarations, so declaring a
preference cannot mint one and a site-count ratchet stays meaningful. Site
granularity is per (owning kind, path), which for an enum arm reached through a
slot means per (parent kind, slot, arm, side). That granularity costs vector
slots addressed as `base + ordinal`, not named struct fields, so it is a few
kilobytes rather than a thousand generated fields.

Resolution works on **runs** — `(start, end, arm)` over the index space — because
the value set is sparse and prefix-shaped: one run for the fallback, one per
declaration. Applying a user's declaration splits at most two runs.

Rendering reads a **dense vector**, expanded from the runs once per options
change. The expansion is the cache: it costs one linear pass over a few
thousand `u16`, it happens where the values stop changing, and it keeps the
table genuinely immutable — a lazily populated cache would need interior
mutability under the `&` that every render holds, and pay an atomic on each of
the tens of thousands of lookups a large document makes.

Three forms, three lifetimes, each conversion happening once: nested object
while authoring, runs while resolving, dense vector while rendering.

## Reading: accessor structs and a render context

Generated per-kind accessor structs mirror the nodes, so no site index
appears in a render body:

```rust
pub struct DelimTokenTreeParenOptions<'a>(&'a [u16]);
impl<'a> DelimTokenTreeParenOptions<'a> {
    #[inline] pub fn lparen_after(&self) -> u16 { self.0[SITE_DELIM_TOKEN_TREE_PAREN_LPAREN_AFTER] }
}
```

The accessor is the node-mirroring shape; the vector is an implementation
detail behind it, so storage layout and reading shape are no longer forced to
be the same thing.

Options reach a render function through a **render context**:
`impl Display for XNode` becomes `impl Render for XNode { fn render(&self, ctx, f) }`,
`View::new` gains a `ctx`, and `Display` stays as the bridge. This is the
extension the render-views-display plan left open for exactly this case.

With options delivered by context, the adapter that existed only because
`Display::fmt` has nowhere to put a second parameter is deleted:

- every `Option<u16>` spacing field on every node
- the `fill_options` walk, which runs once per render over every node
- `FillOptions` and its blanket impls in `sittir-core`

Per-node spacing overrides go with them. The wire could carry one — the fields
carry `napi(js_name = "_lparen_after")` — but the generated TypeScript surface
never exposes them, so no caller can set one and none does.

## What this retires

| retired | replaced by |
| --- | --- |
| `<tok>_<side>` seam labels | a literal or structural segment in the path |
| `<slot>_separator_space` (empty separator) | `<slot>:/separator` for the list, `<slot>:/(<kind>)/after` for one kind of item |
| `<slot>_<tok>_separator_space_<side>` | `<slot>:/separator/<side>` |
| `<kind>_start` / `_end` flanks | the delimiter's seams; `<slot>:/start` and `<slot>:/end` where nothing delimits the list |
| `<kind>_before` / `_after` kind edges | `<kind>/before` / `/after` |
| flank-supertype fan-out, `SUPERTYPE_MEMBERS` | a `(supertype)` segment expanding to its members |
| `LABELS` as a derived scan | `options._labels` as written |
| `FillOptions`, per-node option fields | the render context |

`DEPTH_SITES` validation is unchanged: indent/dedent balance is checked against
the resolved vector and does not care how addresses are spelled.

Labels survive, written as paths and declared rather than inferred. A
preference has two independent questions and an address answers only the first;
collapsing them would force `body/before` to be restated at every braced kind,
which is the duplication this design exists to remove.

Writing labels as paths also dates the binding block. `body/before` is already
shaped like a role-scoped address and simply cannot be resolved as one yet, so
`_labels` enumerates its members by hand. The role-interfaces design already
captures `@body`; when roles land, the same label path becomes a query and the
enumeration deletes itself. `_labels` is scaffolding with a known removal
date, not a permanent namespace.

## Non-goals

- **Formatting decisions.** Line width, wrapping and whether a body is inline
  are not preferences; this design addresses the gaps a rendered form already
  has.
- **Reshaping the writer.** Seam coalescing keeps its current rule. Where a
  declared `tight` loses to a declared `space` today, the fix is that the two
  are now distinct addresses with an ordering, not a change to how marks merge.
- **Implementing roles.** Role-scoped addresses are named as the destination
  for bound preferences; nothing here depends on `roles.scm` existing.

## Resolved: the binding value

A `_labels` value is a label path. Nothing else: an address with a differing
default declares it under its kind, and an address in no group is only a
declaration. The union of value shapes an earlier draft carried was the
membership and the default fighting for one slot.

## Amendments (2026-09-21)

Reviewed against what landed. Both surfaces materialized the site set once
per site — as generated type tables on the TypeScript side and as named
fields on the Rust side — where this design derives it. Four corrections,
each a conformance to a section above rather than a new mechanism.

### Kind edges live in the node base

Every node carries `before` and `after` once, in the shared base beside
its trivia field. They are the kind's own edges (`<kind>/before`,
`<kind>/after`), so a per-kind field named after the kind is the same fact
spelled 400 times.

### A sibling gap is the preceding element's own `after` edge

"A sibling gap belongs to the child before it" is a statement about
storage as much as addressing. With edges in every node's base, a
seated site (`arguments/elements/as_expression/after`) fills the element's
own base `after`; the element carrier gains nothing. What the generated
`prepare` does today by matching on each element's kind and descending into
nested polymorph content becomes one loop over the elements and a generated
per-slot table from element kind id to seated site index. The reader's
classifier keeps stamping one majority class per list into the list
node's two separator fields, which stay: they are list facts, not
token seams.

### A token seam has no per-node carrier

`arguments/lparen/after` is a site — the only owner of the gap between `(`
and the first element, which is why the flanks were retired in its favour —
but nothing writes it per node: the classifier does not, and the TypeScript
surface never exposed the key. The field, its `prepare` fill and the
`fill_options` walk go, as "What this retires" already said; render reads
the resolved vector at the site, which is what it does today whenever the
field is `None`. A token that is its kind's first or last member has no
outward seam; that gap is the kind edge.

Reading is by site index over the resolved vector, not through nested
per-address `Option<u16>` structs. An options object is read once, through a
static address trie each grammar emits (`ADDRESSES`), into the sites it sets;
resolving it over a base table checks each value against the site's admitted
arms and records the arm with the strength it writes at, so a render reads a
site with one index (`w.site_at(SITE_X)`). A kind's edge row and a list's
seat table are dense tables indexed by kind id, one array read each.

### The TypeScript `Options` type is derived, not tabulated

The generated `options.ts` was a site table (`AddressRoot`, `AddressBranch`,
`AddressLeaf`) with a mapped tail. Under this design the table does not
exist. The addresses a kind carries are one fact the generator already
holds, the same site table the Rust address trie is emitted from, so the
generator writes it once per kind as a phantom member, **`__optionsHint__`**,
on the kind's namespace, nested the way the address trie is nested, each leaf
typed as the arm union the site admits:

```ts
export namespace Arguments {
	export interface Hints {
		readonly __optionsHint__?: {
			readonly lparen?: { readonly after?: WhitespaceArm };
			readonly rparen?: { readonly before?: WhitespaceArm };
			readonly elements?: {
				readonly separator?: { readonly comma?: { readonly before?: SpacingArm; readonly after?: SpacingArm } };
				readonly spreadElement?: { readonly after?: WhitespaceArm };
			};
		};
	}
}
```

Every level is optional, so the hint is the shape a caller writes. The rule
is the same for every kind that has sites: a struct kind, a supertype (whose
own sites, such as `string`'s `variant`, are its own; its members keep
theirs) and an enum leaf whose arms carry token seams. Each namespace merges
with the kind's interface or type alias. `types.ts` lists the kinds that
have sites in one map, `OptionsHintMap` (camel kind key → `X.Hints`), and
`Options` is one generic in `packages/types`:

```ts
export type DerivedOptions<HintMap> = {
	readonly [K in keyof HintMap]?: OptionsHintOf<HintMap[K]>;
} & { readonly indent?: string };
```

with `Options = DerivedOptions<T.OptionsHintMap> & LabelOptions`. Labels are
not kinds and have no namespace, so their sites are the one residual table,
`LabelOptions`, derived from the label roots of the same address tables.

Every option key is camel-cased (`spreadElement`, `automaticSemicolon`), the
casing the rest of the typed surface uses, and it is the same key on both
sides: one helper writes the TypeScript hint keys and the keys of the Rust
address trie, so the key a caller writes is the key the trie matches. The
canonical addresses (the `options:` block, error messages, the paths a site
reports) keep the grammar's snake-cased kind and slot names.

The hint is the only fact emitted for the type that is not already in the
declarations, and it is emitted from the same site table the Rust trie is
numbered from: one source, two projections, and nothing for the type system
to parse. A per-kind template type was considered as the source instead (the
rule's members in order, with the sites re-derived at the type level) and
set aside: it is a second derivation of the site table, done by the type
checker, where the hint is the table itself. The grammar type in
`grammar.ts` was also considered and set aside, since node-types omits
every unfielded token and lists a separator only when the field wraps the
repeat. A factory's preference bag (a kind's per-construction `Options`,
keyed flat by slot) is not yet a projection of the hint: the two are
different shapes, and making it one changes the factories' runtime surface.

The hint lives on the namespace rather than on the node interface because
the instantiation gate requires it. The gate compares the typescript
package after the change with the same entries before it, on the same
branch, within 0.2%: an entry that imports only `src/options.ts`, and one
that includes all of `src` (`tsc -p` over a tsconfig extending the package's
with `noEmit` and `files: ["src/options.ts"]` or `include: ["src"]`, with
`--extendedDiagnostics`). Measured before: 4,126,667 and 10,608,812.

| where the hint lives, how `Options` maps it | options.ts-only | src-only |
|---|---|---|
| node-interface member, key-filtered mapped type | 4,180,601 (+1.31%) | 10,701,084 (+0.87%) |
| node-interface member, plain mapped type | 4,162,929 (+0.88%) | 10,675,447 (+0.63%) |
| namespace `Hints`, key-filtered mapped type | 4,148,226 (+0.52%) | 10,631,634 (+0.22%) |
| namespace `Hints`, plain mapped type | 4,132,302 (+0.14%) | 10,608,781 (−31) |

A member on the ~200 node interfaces is re-examined by every surface derived
from them (`Built`, `Loose`, `Tree`, the namespace map) however its type is
spelled; on the namespace it costs nothing until `Options` is read. A
key-filtered mapped type evaluates every key's hint up front, where the plain
mapped type resolves each property when it is read. The usage
`arguments: { lparen: { after }, elements: { separator: { comma: { after } }, spreadElement: { after } } }`
(kind, slot, site, exactly as the trie does) type-checks against the derived
type, and a missing token, a non-whitespace arm and an unknown kind are
refused.

## Amendment: references inherit preferences (2026-10-07)

**Maintainer ruling: references inherit the preferences of their targets.**
This is the contract for subsequent implementation; propagation through
composed, tokenized layout rules has not yet been verified or implemented.

A reference keeps the target preference's identity, admitted arms, declared
default and runtime option resolution. The target owns those facts; a caller
reads them through the reference instead of copying them or redeclaring them.
Inheritance is transitive. Multiple references to the same preferred choice
use the same resolved selection unless an explicit use-site declaration
applies under the existing site-specificity rule.

Inlining, tokenization and repetition must preserve this preference identity
in the render model. Parser lowering may expand terminal expressions, but it
must not erase the facts needed to resolve the reference during rendering.
No layout-specific preference propagation mechanism is introduced.

For the proposed line-ending model, `newline` owns the CR/LF/CRLF choice and
its global preference. `blankline` references it twice; `double_blankline`
references it three times. Neither declares its own line-ending preference.
The parser accepts admitted spellings at grammar-build time; rendering selects
the preferred spelling at runtime. Parser repetition must preserve CRLF as one
logical break, so terminal lowering cannot turn one CRLF into two independent
CR and LF choices.

The owning model must represent the referenced choice and repetition before
emitters project them. The current fixed-string layout vocabulary and
projection do not yet implement this composition. Tests for implementation
must cover direct and transitive references, repeated references, explicit
site overrides, token lowering, all three spellings and CRLF break counting.

Related issue: [#608 — exact source-gap spelling, including CRLF](https://github.com/refactory-lang/sittir/issues/608). This contract informs its line-ending model; it does not implement preservation of arbitrary source-gap bytes.

### Addendum: the line ending (2026-10-08)

**Maintainer ruling.** The line ending is one global preference, owned by
`newline`'s choice over `'\n' | '\r\n' | '\r'` and set as the render option
`newline`, text-valued like `indent`. Every layout line break a render writes
takes it: the writer's own breaks and the layout breaks it copies from source.
The bytes inside a token, string literals included, and inside a comment keep
their line breaks under every setting (the user, 2026-12-21, "Keep token
bytes"), because a grammar's literal can give them meaning: a C# verbatim
string keeps its source line breaks in its value, per the C# language
specification. A render therefore has one layout line ending, and a token or
comment whose source breaks differ keeps them.

- **No site overrides.** A file has one line ending, so the "explicit site
  overrides" item of the test list above does not apply to it.
- **Transitive references and token lowering do not arise.** Inside the
  whitespace vocabulary, every reference names `newline` directly, and no
  member is lowered to a parser token (see Parser lowering). Those two items
  of the test list stay with the general reference mechanism; the line
  ending tests references, all three spellings and break counting.
- **References.** `blankline` is `seq(newline, newline)` and
  `double_blankline` is `seq(newline, newline, newline)`. They keep their
  names as layout arms. There is no general whitespace-count primitive.
- **Spelling.** The spelling is applied where the render's text leaves it:
  a `fmt::Write` adapter treats `\r\n`, `\r` and `\n` as one logical break
  each, including a CR and LF that arrive in separate pieces, and writes the
  preferred ending. Everything before it works in one internal spelling.
- **Parser lowering.** The whitespace members are externals no scanner
  emits, so parser lowering never splits a CRLF made of them. A source token
  whose pattern swallows the CR (python's `#.*` comment) is the case that
  matters: the adapter joins that CR with the break after it.

Inferring a tree's own line ending belongs to the layout-inference design,
which supplies the option's value.

**Amended by the maintainer, 2026-11-09:** "Drop '\r' where it breaks", then "Drop it
on regex too". A grammar admits a line ending only if every token that runs
to the end of a line ends at it, and its own parser reads the arm as a line
break. The admitted arms are stamped once at link, and `LineEnding`, the
newline arms and the line ends read that stamp. All five grammars admit
`'\n' | '\r\n'`, and `newline: '\r'` is refused. The reason: tree-sitter
lexes `.` as `[^\n]`, so a comment that runs to the end of a line swallows a
lone `\r`, and the next rendered line would parse into the comment.

## Amendment: a position that admits fewer forms has its own kinds (2026-11-20)

**Maintainer ruling: "Own kinds", with `;` staying on the statements.** A site
belongs to a kind, never to where the kind sits, so a kind reused in another
position takes the same choice there. Where a position admits fewer forms than
the kind does, the grammar is too permissive there, and the fix is the
grammar's, not a seat in the render.

Typescript's classic `for` header reused the statement kinds
`lexical_declaration`, `variable_declaration` and `using_declaration`, whose
terminator is `;` or an automatic semicolon. ECMAScript never inserts either
of a `for` header's two semicolons automatically, yet the parser took
`for (let i = 0⏎i < 3; i++) {}`, and under `statements.terminator =
AutomaticSemicolon` a rebuilt header rendered that way. The header's
declarations are their own kinds, as the `for`-in header's already are,
holding the keyword and declarators only. The `;` is the loop's own token,
written after any non-empty initializer as it already is after an expression
initializer, so the loop's existing spacing for it covers every form (the
maintainer, 2026-11-20: "The loop owns the `;`"). This is ECMAScript's own
`var` header form, a declaration list plus the loop's `;`, and the shape Java,
C# and Go give their headers. The parse refuses the invalid form. A built or rebuilt header renders `;` under either option,
and `let x = 1` outside a header still takes the option. Public types change:
`ForStatement`'s initializer holds the header kinds.

The terminator stays on the statements rather than becoming a separator of
their holders: ECMAScript puts `;` in each statement production, compound
statements take none, and typescript's twelve statement holders (four lists,
eight single seats) would each need to restate which kinds take one.
Python's `;` is already a separator between simple statements on one line.

A seated site stays a parent's decision of a child's trailing gap; it does not
decide a child's choice.
