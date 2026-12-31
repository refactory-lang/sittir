# A whole-file playground for Sittir

Tracked in [Sittir issue 1854](https://github.com/refactory-lang/sittir/issues/1854).

**Status** — Proposed. [Reference prototype and probes](../probes/2026-12-29-browser-playground/README.md) · [Browser engine](2026-12-29-browser-engine-design.md) · [Implementation plan](../plans/2026-12-29-browser-playground.md)

## Interaction contract

The user specified whole files, selection-driven queries, two panes for before and after, one for builders, editable parameters in the middle and a persistent tree or JSON inspector. Language selection is at the top and updates on paste. Use Daikonic Transit and the light Jury Room palette from Rune Studio. Keep actual text selectable, show focus on keyboard navigation, give every colored marker a text status and preserve the inspector when the panes stack.

The example opens without an account or a repository. Source stays on the device. The page loads versioned application assets. It does not send pasted text, queries, diagnostics or timing data to a server. A session export is an explicit action. No source in a shared link by default. The initial examples run through known Sittir operations. Do not evaluate pasted code, callback source or shared JavaScript inside the page or engine worker.

| Workflow | Whole files above | Editable parameters | Result beside the persistent inspector |
| --- | --- | --- | --- |
| Explore | Source | Selection, immediate children or descendants | Kind, slot, provenance and source range |
| Query | Source | Matched root, receiver, method, argument constraints, positive and excluded examples | Executable query, matches and first failed condition |
| Transform | Before and authored After, with a separate preview toggle | Matched root, reused values, new values, scope and ambiguity choices | Query, edits, changed occurrences and refusals |
| Build | Source | File or selection, parameter sites, portable or direct builders | Builder recipe, rendered source and reparse comparison |
| Translate | Source and read-only target | Target contract, scalar formatting, lowering preferences, caller facts and diagnostic filters | Per-node and per-slot decisions from [translation](2026-12-29-portable-translation-design.md) |
| Compare | Two revisions | Structural or text, alignment and trivia | Changed routes and ambiguous alignments |
| Validate | Source | Query, diagnostic message and severity | Located violations and reusable rule |
| Extract | Source | Query, fields and output format | Projection with occurrence ranges, JSON or CSV |

Here Extract exports a query inventory. Extracting a function, migration and refactoring with symbol identity use the [project operations](2026-12-25-projects-design.md). A single-file spelling match cannot promise a safe symbol rename. Defer cross-file and architecture views until the project supplies the required facts.

## One selection in two views

- Give each editor a file ID and revision. A selection records the side, range, occurrence route and kind. A caret finds the smallest meaningful enclosing construct. An explicit selection chooses the smallest covering node, with a breadcrumb to widen it. Do not infer a single node for disjoint siblings without marking that widening. Offer exact range and list scope where available.
- Selecting a node or diagnostic highlights its source and the reverse action selects that occurrence in the tree. JSON displays serializable data, with explicit markers for unavailable material. It is never a writable clone of a live node. Lazily expand large subtrees. Preserve the original range through a projected wrapper, alias or flattened slot. If a route has no unique counterpart, show the alternatives. If it disappeared, invalidate the selection.
- Portable and low-level inspection share one ordinary root. The ordinary engine's query can select `engine.kinds.portable.expression.call.member`. The TypeScript direct selector `engine.kinds.CallExpressionCall` also admits free calls, so constrain its callee. Both use the public `arguments` slot. Preserve the abstract operation and compare actual matched spans across views. When the other surface cannot express a condition, keep the intent visible and label that recipe unavailable.
- Use generated portable projection for portable data and the ordinary API for editable hits. A portable parse returns a structure. It has no live `$query` or `$update`. The matched view supplies its draft and the builder scoped to that draft. No inserting a value built by a different engine. A projected read alias needs an unambiguous writable backing location before it can drive an edit.
- Detect language from a supplied filename, distinctive syntax and bounded parse candidates when a document is pasted. Surface the choice. Keep the current compatible language when several parse equally well. Preserve a manual override and separate buffers. A pasted expression must not destroy an unrelated file. Transform requires one language on both sides. Translation uses separate source and target selectors. In the prototype JavaScript uses the TypeScript grammar for Sittir snippets.

## Inferring a query

Use one internal description of the selected pattern to run the preview and emit code. Replay generated examples against the real engine in tests. A playground preference is not a new public query operator. Use the [query contract](2026-12-25-queries-design.md) and spellings available on the selected version. On the tested revision `where` records conditions and `filter` runs JavaScript. The query design moves recorded conditions to `filter`. Its replacement name for JavaScript predicates remains open. Emit only verbs supported by the selected version.

Start with the chosen positive occurrence. Preserve kind, slot placement, cardinality, modifiers and selected values. Show any suggested generalization explicitly. Align additional positives by kind and slot. The most specific shared shape keeps equal constraints and widens a differing leaf to its common admitted kind. Widen a differing child to a slot alternative only if every positive still matches. A spread or named argument is not automatically a positional expression. Reject an ambiguous alignment or ask the user to select corresponding sites. For repeated values, compare occurrence roles rather than extrapolating equality from one spelling.

Apply negative examples after each widening. If an unwanted backup receiver now matches, retain the receiver condition or show the contradictory examples. Never silently invent a condition on a filename, line number or sample-specific literal. Keep synonym reads, subtree text, symbol identity and feature lowerings distinct. If no recorded condition captures a required check, emit a visible getter filter or decline the recipe.

This selection finds the initial TypeScript examples on the checked API. The [original native probe](../probes/2026-12-29-browser-playground/native.mjs) executes both selectors, the recorded conjunction through argument count and the first-hit draft edit below. The last identifier filter is checked separately in the native and worker comparisons. Pattern inference and replay of arbitrary examples remain proposed. The Python argument-count discrepancy is recorded separately there.

```ts
const hits = root.$query().$descendants
  .ofType(engine.kinds.portable.expression.call.member)
  .where(c => c.callee.some(m =>
    m.object.eq('client')
      .and(m.property.eq('fetch'))
      .and(m.is('optionalChain').not())
  ).and(c.arguments.count().eq(1)))
  .filter(c => engine.is.portable.identifier(c.arguments()[0]))
```

## Inferring an edit

Keep the original Before, authored After and generated candidate as separate revisions. Only explicit edits or marked examples contribute evidence. Unchanged surrounding calls are context until marked negative. A changed receiver elsewhere in the file must not be silently treated as part of a method rename.

Compare aligned source and destination subtrees. Preserve unchanged children, identify moves by correspondence, and synthesize changed constants and constructors. Record reusable values by occurrence route. Distinguish the value of an identifier from its text used as a key. Prefer a local draft read to a new public capture API when the value is reachable from the selected root.

| Evidence | Remaining interpretation |
| --- | --- |
| `client.fetch(url)` becomes `client.request({ url })` | Fixed key, shorthand following the identifier, or a literal-only rule |
| `client.fetch(path)` becomes `client.request({ url: path })` | Fixed key and variable value |
| Instead the second result is `client.request({ path })` | Key follows an identifier. Ask again for a computed expression. |
| Instead the second call is explicitly excluded | Keep the original literal constraint or report a conflicting positive |

For a fixed key, a single matching TypeScript call can be edited as follows. Using an explicit pair may print `{ url: url }`. Preserve shorthand when required by the example and supported by the target builder. Check the difference in the preview.

```ts
hits.at(0)?.$update((draft, build) => {
  const value = draft.arguments[0]
  draft.callee.property = 'request'
  draft.arguments[0] = build.object(
    build.pair({ key: build.identifier('url'), value })
  )
})
```

Before applying to more than one occurrence, freeze the original match set. Reject overlapping edits lacking a proven composition, discarded arguments, changed evaluation count, lost comments or unknown effects. For a public batch use the query plan's grouped iteration only once that capability is present. Until then use an isolated candidate, validate each original site after reparsing, and refuse untrackable routes. Never keep using a view from an earlier revision. A repeat-until-no-match preview is only suitable for an operation that strictly removes one original hit, introduces none, and is bounded by the initial count. The mockup illustrates a rename with this limitation. Run no general unbounded rewrite.

Verify every positive, negative, untouched interval and expected reparse. Wrong output, unsupported evidence, stale source or a failed builder cancels the candidate. Keep the original and the authored example available. Generated text is for review. A semantic refactor also needs project resolution, preservation of bindings and one verified transaction.

## Build, translate and replay

Build the entire input by default or explicitly scope to a selected node. Derive parameters from selected occurrences. Distinguish one occurrence from all same-spelled names and from resolved references. Use the generated language builders or `portable.build.file` over portable input. Show exact source, normalized output, and the first structural or trivia mismatch. Mark carried or unbuildable material rather than printing a recipe that cannot run.

Translation requires [complete decomposition](2026-12-25-portable-api-design.md#moving-between-engines) before the target build. Highlight the source route for any warning. Distinguish automatic recovery from a remaining gap. A resolved warning does not block a complete result. A separately selected, fully decomposed subtree can still be previewed. The API switch only changes inspection. Keep direct and lowered branches, warning locations and the per-slot record even when a parent fails. A partial preview cannot be promoted to a verified target.

Offer **Apply target scalar formatting** in Translate, off by default. Show the target's identifier and literal preferences and a short notice that names change mechanically and may collide or break references. Pass the [`coerceScalarFormatting` switch](2026-12-25-portable-api-design.md#non-structural-formatting) through the same worker request. Use the same setting for portable and loose low-level build examples. Strict examples preserve the input spelling. The AST inspector and rendered output must agree. Leave spelling choices to the engine. Rebuild from the original input on each change. Show the resulting spelling and the original when available at changed routes. Keep a formatting change distinct from a lowering or a verified rename.

Show the target's default and the applicable names from [Lowerings](2026-12-30-lowerings-design.md#4-the-preference). Display what the builder actually used and why a preferred form failed. For example, Rust `/// n` becomes a TypeScript doc block by default. Choosing `line` gives `// n`. A change of preference reruns the preview against the original source. Show [automatic code lowerings](2026-12-30-lowerings-design.md#6-when-it-runs) with the facts that justified them. Ask only for missing facts. In the proposed map example, a resolver that establishes plain-data use removes the need for a checkbox. Choosing `map` alone never establishes plain-data use. Explain any change of meaning and require the user to choose that lowering by name.

Store a replayable example as versioned data containing language and contract identities, sources, selections, before/after pairs, explicit exclusions, `coerceScalarFormatting` and its scalar preferences, named overrides, supplied facts and expected spans, outputs or refusals. Resolve ranges only against their recorded revision. Include the engine and binding stamp. Reject incompatible saved examples explicitly. Never serialize callbacks, process state, memory offsets or live node IDs. Use the same examples for documentation, bug reports and browser/native tests.
