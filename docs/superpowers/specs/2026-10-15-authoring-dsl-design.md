# The authoring DSL: layers, the `edits` section and the verbs

A grammar package states its grammar in layers. Every layer is the same expression, `grammar(enrich(base), wire(config))`: tree-sitter's own `grammar`, given the layer below and the layer's config. Inside a layer, one declarative section, `edits`, holds the per-site edits as data, keyed kind → path → entry. The same verbs can be called inside `rules:` bodies.

This spec defines:
- the layer shape, and where its two halves meet;
- the `edits` section;
- every verb, both existing and new;
- the copy primitive, `narrow` and the `lead` helper.

It replaces three things: the `bindings({ hash, patches, renames, leads, splits })` record, `bindGrammar`, and `semmetreeGrammar`.

The rewrite is staged in `docs/superpowers/plans/2026-10-15-authoring-dsl-rewrite.md`. Its first stage reshapes every layer and must be byte-identical to the 2b head, except that three provenance keys leave `grammar.json`.

Status: built, except three parts: renames that reach the parser (§ 2.4, § 3.3), the proof of a regrouping (§ 3.4), and a blank stored as a blank. The maintainer answered the open questions on 2026-10-15. §12 lists the mechanisms this design chose within those rulings. Where the text says "today", it means the code before the rewrite.

## Rulings

Maintainer, 2026-10-15:
- **Layers.** Every layer is `grammar(enrich(base), wire(config))`, with tree-sitter's stock `grammar`, in the same shape at every layer. No semmetree function shadows `grammar`. grammar.bindings.ts extends grammar.smtree.ts: `grammar(enrich(semmetree), wire({ … }))`.
- **Two levels.**
  - One declarative section per layer, keyed kind → path → entry. It replaces `patches:` and the bindings record's patches, leads and splits.
  - The verbs sit underneath, and the section lowers to the same verb applications.
- **Inline verbs.** Verbs may be called inside `rules:` bodies. This reverses the 2026-09-02 ruling that kept `transform()` out of rules.
  - An inline call stamps the same effects as its declarative form.
  - A declarative entry and an inline call that target the same site are a diagnostic.
- **Generated layers write the section as data,** so the staleness hash and the existence checks carry over. The section is named `edits`.
- **Replace.** Declaratively, a bare rule or `($, member) => rule` at a path replaces the member. Inline, `replace(previous, path, rule)`.
- **Copy.** `copy(source, path?)`, or `copy(source, { path?, name? })`, returns a reference to a new hidden rule, aliased back to its source, with the copy effect and the form-of fact.
  - Naming is `alias(copy(…), $.name)`, and editing is `replace(copy(…), path, rule)`.
  - Copy takes no name and no edits.
- **Lead** is a helper composed of general verbs. Its facts derive from the copy effects, and its refusals are the verbs' refusals.
- **Rename** is a real verb the parser sees.
- **The derived kind renames** reach the parser, as `rename` entries of the generated layer (the user, 2026-11-20, over the first ruling that kept them out of the grammar tree-sitter sees). Not built (§2.4).
- **Provenance keys.** `splitFrom`, `leadFrom` and `bindingEffects` leave `grammar.json` in the first stage.
- **Enrich over created rules.** Created rules are built with enrich's primitives, and completion checks the enrich fixpoint.
- **Approved as proposed:**
  - `edit(rule, sets)`;
  - paths that enter rules, with `(kind as name)`;
  - `variant(name, rule, options?)`;
  - `refine(forms)` as an entry;
  - `export const hash`;
  - `injects:` and the record form of `groups:` go.
- **Order of work.** The first stage is gated byte-identical against the 2b head, 946114382, once wire's visible-externals rewrite is idempotent (§10). 2b waits for the rewrite.

Carried forward unchanged:
- One copy primitive serves splits, contextual aliases, literal splits and the receiver lead.
- A visible copy that options address needs a name of its own. Aliased back, it gives its kind a second site, and the render options refuse an address that names two sites.
- A shared visible kind is narrowed in place rather than copied when every site may change.
- A literal split's literal must lex as a keyword at its position.
- Kinds semmetree synthesizes from structure are minted by enrich, and `variant()` supplies their names.
- Registered variant families survive field authoring.
- The enrich fixpoint check is strict and carries enrich's three sidecars.
- Pipeline functions take `(target, ctx)`.

Maintainer, 2026-10-19:
- **`eof()`** is legal only as the last step of the start rule, outside any repetition. Last in the root it changes nothing, so the rule keeps `eof()` inert until a grammar needs more, and the terminator pattern is refused until then. Neither eof code can be expected (§13).

User, 2026-11-07 (question box), "Narrow it out (Recommended)":
- **Typescript's `typeof` takes a call only for `typeof import("m")`.** tsc rejects `typeof f()`, `typeof f().g` and `let y: typeof f()` (TS1005) and accepts `typeof o.a`, `typeof o["a"]` and `typeof f<string>`, so `_type_query_call_expression` is reauthored `accepts-invalid-syntax` with its function narrowed to `import`, and upstream's corpus entries for the rejected forms get corrected local entries.

Design, 2026-12-23, under the rule that a difference from the compiler is a grammar patch:
- **A typescript type inside a type stands only where tsc puts it without parentheses.** Upstream lists the union, the intersection and the conditional type under `primary_type`, so it parses `A & | B` and `A | | B`, which tsc refuses (TS1110), and an array or an intersection built over a union prints other code. The grammar has tsc's layers: a union member is an intersection or tighter, an intersection member and the operand of `keyof` and `readonly` a type operator or tighter, and `primary_type` loses the three. Their two rules are hidden helpers that stand beside `type` in the precedence levels and are not declared supertypes, since a declared one is a builder group.

User, 2026-11-12 (question box):
- **A token rule's reauthor refines upstream's token before enrich.** A `rules:` entry that reauthors a token rule, declared `reauthored` with a cause, applies to upstream's token at intake, so enrich splits the refined arms and the layer's `edits` name them as upstream's own (§1.3). This narrows the 2026-10-13 ruling that an authored rule is written in enrich's final form: that holds for every rule that is not a token. Python's `integer` and typescript's `number` gain their legacy octal arms this way.

## 1. Layers

### 1.1 The chain

| layer | file | form |
| --- | --- | --- |
| 0, upstream | `node_modules/tree-sitter-<lang>/grammar.js` | re-exported by `packages/<lang>/base.ts` |
| 1, authored | `packages/<lang>/grammar.smtree.ts` | `export default grammar(enrich(base), wire({ … }))` |
| 2, generated | `packages/<lang>/grammar.bindings.ts` | `export default grammar(enrich(semmetree), wire({ edits }))` |
| entry | `packages/<lang>/.smtree/grammar.js` | `export { default } from '../grammar.bindings.ts'` |

- **`grammar` is the runtime's own function.** That is tree-sitter's under the CLI and semmetree's `grammarFn` under `evaluate()`; each runtime installs it as a global, and layer files call the global.
  - `authoring-globals.d.ts` declares its type, generic over the base.
  - TypeScript infers `wire`'s base type from the call's contextual return type, so `wire(config)` is checked against the base. A `$.name` that the base lacks is a type error, as a reduced type probe confirmed, and so is an `edits` path that a base kind lacks (§2.1).
- **`enrich(base)` is the base half, and `wire(config)` is the options half.** Neither sees the other when it is called; §1.2 says where they meet.
- **`name`** defaults to the base's. `wire` sets `options.name` when it completes the layer, before the runtime reads it.
- **Imports run upward.** Each layer imports the one below it, so grammar.smtree.ts no longer imports grammar.bindings.ts.
- **`.smtree/grammar.js` re-exports the top layer.** That is grammar.bindings.ts where the package has one, and grammar.smtree.ts otherwise.
  - One function, `topLayerPath`, names the top layer.
  - Both the transpiler that writes this file and every consumer that evaluates the full grammar use it.
- **Every layer file uses erasable syntax only,** and so does every module it imports, because Node strips the types when tree-sitter's CLI loads them. A generated layer holds imports, the `hash` and `renames` constants, and data.

### 1.2 Where the halves meet

The runtime's `grammar(base, options)` reads in this order (tree-sitter 0.27.1's `dsl.js`):
1. the base's `name`;
2. the base's `externals`, which it passes to `options.externals`;
3. the keys of `options.rules` and of the base's rules, from which it builds `$`. The externals come first because `$` must know their names;
4. each rule callback, given the base's rule of that name;
5. `reserved`, `extras`, `word`, `conflicts`, `inline`, `supertypes` and `precedences`, each given the base's list.

Semmetree's `grammarFn` must read in the same order. Today it reads the base's rules before it calls the externals callback; that changes.

The externals callback is therefore the one point where a layer sees its base before the runtime fixes the rule names, and a rule the layer creates must be a key of `options.rules` by then. The layer uses that point:
- **`enrich(base)` returns a pending base.**
  - Its `name` and `externals` are set. The `externals` array carries a non-enumerable handle to the pending layer.
  - Its rules and other lists are filled when the layer completes it. Reading them earlier throws, so a runtime that reads out of order fails at once.
  - Its `reserved` is a fresh object. Tree-sitter writes a layer's reserved word sets into the base's `reserved`, and that write must never reach the layer below.
- **`wire(config)` returns options whose `externals` callback is the layer's entry.** The callback is always present. It takes the handle from the base externals it is given, then:
  1. completes the base (intake, §1.3);
  2. runs the layer pass (§1.3);
  3. fills `options.rules` with one callback per rule the layer defines or changes, plus one for its start rule (§1.6), in the order §1.3 gives, and sets `options.name` when the config gives none;
  4. returns the layer's externals.
- **Every other callback returns what the pass computed,** and evaluates nothing.

The two halves share only that handle. No state is ambient: two layers evaluated in one process, or one layer evaluated twice, never share a pending base.

**Guards.** The hook rests on the order in which tree-sitter's `dsl.js` calls the callbacks. That order is internal to tree-sitter, so a change to it must fail loudly, never skip the pass:
- `options.rules` throws if it is read before the pass has run. The message names the tree-sitter version the order was verified against (0.27.1).
- The handle is consumed once. The externals callback refuses a handle it has already consumed, so the pass cannot run twice.
- `enrich(base)` refuses a base that carries a handle no pass consumed.
- A test runs the pinned CLI over a fixture chain and asserts the pass ran once, before `$` was built. Bumping tree-sitter's version fails that test until the order is verified again.

### 1.3 One layer

The layer pass runs five steps. They are the same at every depth and in both runtimes.

1. **Intake.**
   - Over an upstream base, which carries no layer record, enrich runs with the config's enrich inputs: `groups:` bodies, authored extras, and the field sites that `edits` names. This is today's semmetree layer.
   - Before that enrich, a `rules:` entry that reauthors a token rule refines upstream's token: its callback runs on upstream's body, and enrich runs over the refined body. Wire then passes the refined rule through with its declared cause. Every other `rules:` entry runs at evaluation (step 3), on the enriched base.
   - Over a completed layer, the layer takes the enrichment that its base's completion checked (step 5) and does not enrich again.
   - Over a completed layer, the config's enrich inputs reach no enrich. A rule that one of them would have changed is reported by this layer's own check.
2. **Lowering.** Each `edits` entry becomes a verb application on its kind's rule.
   - Kind K's callback is its own `rules:` callback if it has one, followed by `edit(result, edits[K])`. This is today's patched-parent composition.
   - An entry whose effect reaches other rules is queued for the whole-grammar phase: a path that enters a rule (§4.2), `narrow` (§5.1), `lead` (§5.2) and `rename` (§3.3).
3. **Evaluation.**
   - Every callback of the config is evaluated once.
   - Its `$` knows the base's rules, the config's rule names, the externals and every name the entries declare. As in tree-sitter, an unknown name gives the undefined-symbol value: `alias()` accepts it as a new name, and every other use reports it.
   - Inline verb calls run here, and their whole-grammar parts are queued. A rule that an inline call creates is reached through the call's result (§4.1), not through `$`.
4. **The whole-grammar phase,** in this order:
   1. lift-name resolution;
   2. pattern injection (`groups:` and authored hidden rules);
   3. edits along paths that enter rules (§4.2), and `narrow` entries (§5.1);
   4. leads (§5.2);
   5. renames (§3.3).

   Every verb records its effects in the layer's effect log (§1.7).
5. **Completion.** Nothing runs after the runtime's `grammar()` returns, so completion is part of the pass, and what it changes reaches the runtime through the callbacks. In order:
   1. automatic variants are stamped on the rules this layer created or changed;
   2. enrich mints that nothing reaches are blanked: their callbacks return `blank()`, and the `inline` and `supertypes` callbacks leave them out;
   3. the layer's conflict sets are computed for the `conflicts` callback (§6);
   4. **the fixpoint check:**
      - enrich runs once over the layer's result, with its sidecars;
      - any rule it would add, remove or change is `layer-not-enrich-fixpoint`, naming the layer and the rules;
      - the checked enrichment goes into the record, for the layer above;
      - the check runs at most once per layer, where the layer is produced (below);
   5. text tokens are recorded;
   6. inherited records are rewritten through the effect log (§1.7);
   7. the layer record is attached (§1.6).

   Every layer is checked where it is produced, and no layer checks its base again.
   - An authored layer is produced by its author. It runs the check at completion, and the compile reports the diagnostic.
   - A generated layer carries `generated: true`, which its generator writes: `bindings-inventory --write` prints it into `grammar.bindings.ts`. The generator runs the check: `bindings-inventory --write` refuses a layer it wrote that is not enrich's fixpoint, and `--check` reports it. `gen`, which regenerates from the layer, runs it too, so CI's regeneration and `validate:native` check it. A compile that only evaluates the layer leaves the check unrun.
   - A layer above that takes a generated layer as its base runs that layer's check for the checked enrichment.

**Rule order.**
- The runtime appends the rules a layer creates in the order of `options.rules`' keys.
- The layer lists them in the order wire and `bindGrammar` add them today: wire's placeholder rules first, then the whole-grammar phase's, in phase order. At 946114382, rust's four lead rules follow `_kw_raw` as its last rules.
- Rule order fixes symbol ids, so it is part of every byte-identical gate.

### 1.4 Both runtimes see every edit

Tree-sitter's CLI serializes the default export of `.smtree/grammar.js` into `grammar.json`, and that file is the ground truth for what the parser sees. Semmetree's `evaluate()` reads the same object.

**The rule.** Every step that changes a rule runs in the layer pass, inside wire's externals callback, and reaches the runtime only through the callbacks. The runtime's `grammar()` only interprets: tree-sitter normalizes and records, and semmetree's `grammarFn` records.

Today the rule is broken in four places:
- **`semmetreeGrammar` completes each layer after `grammar()` returns.**
  - It writes the conflict sets, blanks dead mints and stamps variants on the runtime's result object, which tree-sitter then serializes.
  - The stock shape has no step after `grammar()`, so these steps move into the pass.
- **`bindGrammar` runs after `grammar()`.**
  - Its splits and leads do reach `grammar.json`, because `semmetreeGrammar` returns the rewritten object. But they skip tree-sitter's normalization and the checks `grammar()` makes of the rule lists.
  - It also writes `splitFrom`, `leadFrom` and `bindingEffects` as enumerable keys, which tree-sitter serializes.
  - The pass moves the edits before the runtime, and the records move into the layer record, out of `grammar.json`.
- **`evaluate()` keeps its own copies of four wire passes:**
  - synthetic-rule injection;
  - `groups:` body evaluation, with a swallowed `catch`;
  - pattern replacement;
  - the visible-externals rewrite.

  `desugarDivergences` exists only to report where these copies and wire disagree, and a production invariant asserts that it stays empty. The pass runs each step once, for both runtimes, so the copies, the divergence record and its diagnostic all go.
- **Wire's rule hook evaluates every callback lazily,** on the runtime's first call. The pass evaluates eagerly, inside the externals callback.

Compile-time passes after `evaluate()`, from link onward, must not mint a kind the parser should have. A kind name with no parser-issued kind id is a phantom, and the existing phantom-kind ratchet counts it.

### 1.5 Evaluating up to a layer

To evaluate up to layer N, load layer N's module.
- Semmetree's `evaluate()` imports it.
- A tree-sitter CLI run that needs a lower layer gets a scratch `grammar.js` that re-exports that layer. The source parser already works this way.

The consumers that need a lower layer select its module:
- the conflict driver's run per layer;
- the bindings inventory, which derives against layer 1;
- the unbound source parser;
- `compile` with `unbound`.

`SMTREE_UNBOUND`, `UNBOUND_ENV` and evaluate's `?unbound` re-import go.

Both evaluations share layer 1's module instance, so **no layer mutates its base**. Verbs build new rule objects, and the layer record is copied, never edited in place.

### 1.6 The layer record: one home for what crosses layers

Today, facts cross from one layer to the next by five routes:
- enrich's three sidecars, re-attached by `withEnrichSidecarsOf`;
- non-enumerable keys that `completeLayer` copies from the previous grammar: dead mints, text tokens and derivation records;
- evaluate's inherit helpers (`inheritedRecord`, `inheritedMap`, `inheritedPatchSites`), which merge groups, refine forms, render-as, visible externals, options, rule causes, patch sites and the expectations;
- `semmetreeGrammar` merging the bindings layer's lift names into the semmetree layer's wire context, so that derivation records see them;
- enumerable provenance keys: `bindGrammar` writes `splitFrom`, `leadFrom` and `bindingEffects`, and `renameGrammar` writes `renamedFrom`.

Instead, a completed layer's result carries one non-enumerable **layer record**. Its schema, `LayerRecord`, is the single list of what crosses layers.

**Where it rides.**
- The runtime's result is a fresh object, and nothing runs after the runtime builds it.
- Both runtimes keep a rule callback's return value by identity: tree-sitter's `normalize` and semmetree's `ruleOf` return a rule object unchanged.
- So the layer's callback for its start rule, the grammar's first rule, returns a fresh copy of that rule's body that carries the record under a symbol key. `layerRecordOf(result)` reads it there.
- JSON serialization skips symbol keys, so `grammar.json` never sees the record. An upstream grammar has none.
- **The pass owns the start rule's callback.**
  - When `rules:` overrides the start rule, or an entry edits it, the pass evaluates both as it does for any rule. It then attaches the record to the final body.
  - The pass returns every body already normalized. A bare string or pattern becomes its `STRING` or `PATTERN` object first, so the runtime keeps the object it is given.
  - `rename` refuses the start rule (§3.3), so the first rule is always the start rule.

| field | contents | across layers |
| --- | --- | --- |
| `depth` | 1 for grammar.smtree.ts, one more per layer above | — |
| `upstream` | the layer-0 grammar | kept from layer 1; derivation records stay keyed to it |
| `enrichment` | enrich's checked run over this layer's result (§1.3, step 5), with its three sidecars: rule origins, whitespace and automatic variants | the layer above takes it as its base |
| `resolutions` | the conflict resolutions file | from layer 1; each layer applies its own section (§6) |
| `deadMints`, `textTokens` | as today | union |
| `liftNames` | every lift rename | union; derivation records read the union |
| `effects` | the effect log (§1.7) | appended |
| `records` | options and `_labels`, groups, render-as, visible externals, reparse hosts, refine forms, rule causes and undeclared rules, patch sites, external roles, the expectations, contexts, stages, protected rule names, whitespace collisions, body-pattern zero matches | inherited entries are rewritten (§1.7), then a layer's own entry wins |

- `splitFrom`, `leadFrom`, `renamedFrom` and `bindingEffects` become projections of `effects` (§1.7). The evaluated grammar still exposes them under those names, so their readers do not change. `grammar.json` no longer carries them.
- Semmetree's `grammarFn` becomes the exact counterpart of `dsl.js`'s `grammar()`, over evaluate's rule types. It stops draining the wire context and merging inherited metadata. `importAndExtractGrammar` reads the record.

### 1.7 Effects: edits follow into inherited records

Each verb application records its effects:
- `field`: a field-segment rename (owner, old segment, new segment), as `recordFieldEffect` records today;
- `alias`: an alias (from, to), where `from` is the member's displayed name;
- `rename`: a kind rename (from, to);
- `copy`: the copy, its source, the part copied, its context, its displayed name, and its **origin**, which names the entry or call that made it. A copy that a helper makes names the helper's entry as its origin.

**Which records are rewritten.**
- At completion, a layer rewrites the records it **inherited** through its effects, in the order the effects were recorded.
- The records a layer authors itself are written against its own result, so they are not rewritten.
- Layer 1 inherits no records, so its effects rewrite nothing. That is why only the bindings layer's patch sets record effects today, under the `BINDING_SET` mark. The mark goes, and every layer records.

One table states what each effect rewrites. It replaces `renameGrammar`'s three field lists, `carryHiddenFacts` and `rewriteBindingOptions`:

| record | field segment | alias | kind rename | copy |
| --- | --- | --- | --- | --- |
| option paths | the segment, on that owner | `(from)` segments | heads and `(kind)` segments | by origin, below |
| `_labels` addresses | the segment | `(from)` segments | heads | by origin, below |
| reparse hosts | — | — | keys, priority, gated | — |
| render-as, visible externals, groups | — | — | keys | — |
| rule causes, refine forms, external roles, test-failure expectations | — | — | keys | — |
| protected and undeclared rule names, body-pattern zero matches | — | — | names | — |
| diagnostic expectations | — | — | the kinds each code lists | — |
| patch sites, whitespace collisions | — | — | each entry's owner kind or name | — |
| stages | — | — | — | — |
| supertypes, inline, factory-inline | — | — | names | a whole copy joins every list its source is in |
| rule bodies, `word`, conflicts, precedences, reserved | — | — | names | — |

A rename leaves the old name only as an unreachable blank rule (§3.3), so a fact still keyed to it would describe nothing. Every record that holds a kind name therefore follows the rename, as a key or as a name. The one exception is `stages`, the layer's evaluation snapshots, which stay as they were recorded.

An option under the shared owner `_` holds on every kind that has its segments (brainstorm's call, 2026-12-14). So when a rename reaches a field on some of its owners, the option holds under the new segment on those and under the old one on the rest. An inherited option that matched a kind before the rewrite and matches none after it is refused, so a rename never drops one silently. Typescript's `_: { 'decorator:/(_)/after': newline }` is the case: the bindings rename `decorator` to `attributes` on each class and field holder, and the line break follows them there.

How a copy is treated depends on its origin:
- **A path that enters a rule, or `copy()`.** The copy inherits its source's options and `_labels` entries, layout included, as split copies do today (`inheritSplitOptions`).
- **`narrow`, or a `lead`.** The copy has a new shape and inherits nothing, as the lead's forms do today.

**Projections.**
- Every layer projects. Layer 1, which inherits no record, projects the `splitFrom` of its own copies and no binding effects, so a copy it makes is a form of its source like a copy made above it. A layer that inherits a record appends its own effects' projections to the inherited ones, under today's presence rules: `splitFrom` and `bindingEffects` on every such layer, `leadFrom` only when a lead made a copy, and `renamedFrom` only when a rename exists.
- `splitFrom` maps each copy whose origin is a path or `copy()` to its source.
- `leadFrom` maps each copy whose origin is a `lead` to its source.
- `renamedFrom` maps each rename's target to its source. It is absent when the layer renames nothing.
- `bindingEffects` is the segment and alias effects in recording order, then one entry per lead:
  - its list, item, field and admits come from the lead entry;
  - its receiver and head forms come from the displayed names of its copies;
  - its group and rest field come from the receiver form's body.

  This reproduces what `bindGrammar` writes today.

## 2. The `edits` section

### 2.1 Shape

```ts
edits: {
	[kind: string]: EditSet | readonly EditSet[];   // EditSet = { readonly [path: string]: Entry }
}
```

- It has the same shape in every layer. It replaces `patches:` in layer 1, and the record's `patches`, `leads` and `splits` in layer 2.
- A list of sets applies in order, each set to the result of the one before, as patch sets do today.
- **An entry** is one of:
  - a verb call without its target (§3), for example `field('name')`, `alias('name')`, `variant('name')`, `narrow(…)`, `lead(…)` or `rename('to')`. Such entries are placeholders, which is why a generated layer can be plain data;
  - a rule, or `($, member) => rule`, which replaces the member (§3.2).
- **Paths are type-checked** at every layer, through the base type that `wire` infers (§1.1). A key that names a kind of that type has each path checked against the kind, and a path the kind lacks is a type error. `EditsCheck` is today's `PatchesCheck`, renamed.
  - A key that the type lacks is not checked, because it may name a kind the type does not carry: a rule of the layer's `rules:`, or a kind that enrich or the layer mints.
  - A key that names no rule when the layer evaluates is `edit-site-missing`.
- **A key names a rule** of the layer's base (enrich's mints included), of its own `rules:`, or a kind the layer itself mints (the rule of a `variant` or `alias` entry). A copy takes its edits where it is made: `replace(copy(…), path, rule)` or `edit(copy(…), sets)` (§4.1).

### 2.2 Addressing

There is one path model, transform's (`transform-path.ts`). Every verb shares it, and so do `edit()` and `replace()`.
- **Segments:**
  - `.` addresses the rule itself;
  - `N` or `-N` addresses a member by index;
  - `_` addresses every member;
  - `"text"` addresses the member whose fixed text is `text`;
  - `(kind)` addresses every reference to `kind` in the subtree, skipping references that are already fielded;
  - `name:` addresses the field `name`.
- **Lifts.** A path sees through its rule's own enrich lifts (group lifts and content aliases), because a lift is part of its owner.
- **Entering a rule.**
  - A `(kind)` segment followed by more segments continues inside the referenced rule's body.
  - Hidden rules between visible kinds are entered implicitly, so a path is written in tree terms, the way a query sees the tree.
  - Each rule a path enters is copied for the context that the key names (§4.2), so the edit is context-specific.
  - `(kind as name)` stands for `alias(copy(kind), $.name)` at that reference: it names the copy.
  - A path that ends at `(kind)` still addresses the reference itself, as it does today.
- **Missing sites.** A path that matches nothing is `edit-site-missing`, a diagnostic naming the kind and path. Today this case is the bindings wire's "patch applies nowhere" refusal or transform's `ApplyPathSkip`.

### 2.3 Inline: `edit` and `replace`

Inside a `rules:` callback or a replacing function:
- `edit(previous, { [path]: entry })` applies entries to a rule the callback holds. It takes the same entries and the same path model as the section. It replaces `transform()`, whose one grammar user today is python's `tuple_pattern`.
- `replace(previous, path, rule)` replaces the member at `path` with `rule`, which is a rule or `($, member) => rule`. It is the inline spelling of a replacing entry.
- Both apply to a copy's body when `previous` is a reference that `copy()` returned (§4.1).
- **Direct forms.** Three verbs also have forms that build rules:
  - `field(name, rule)` and `alias(rule, name)`, which are tree-sitter's;
  - `variant(name, rule)`, which is new (§3.2).
- An inline application records the same effects and patch sites as the matching entry.
- **The same-site check.** `edit-site-conflict` is blocking. It fires when an inline application and an `edits` entry resolve to the same member of the same kind. Members are compared by their resolved position in the callback's result, not by how the path is spelled, so `1` and `body:` naming one member conflict.
- **Order.** A kind's callback runs first, with its inline applications. Its `edits` entries then apply to the result, as patches apply after `rules:` today.

### 2.4 Generated layers

```ts
// Generated from bindings.scm and the vocabulary by `pnpm exec tsx packages/cli/src/cli.ts tool bindings-inventory --write`. Do not edit.
/// <reference path="../codegen/src/dsl/authoring-globals.d.ts" />
import semmetree from './grammar.smtree.ts';
import { enrich, field, lead, match, rename, wire } from '../codegen/src/dsl/dsl-authoring.ts';

export const hash = '…';

export default grammar(
	enrich(semmetree),
	wire({
		edits: {
			function_item: { '.': rename('function_declaration') },
			struct_item: { '.': rename('struct_declaration') },
			attribute_item: { '2': field('content') },
			parameters_elements: {
				'.': lead('attributed_parameter', 'receiver', match('attributed_parameter', [match('self_parameter'), match('parameter', { name: [match('self')] }, 'receiver_parameter_declaration')]))
			}
		}
	})
);
```

- **The staleness hash** is the named export `hash`. `assertBindingsFresh` reads it from there, never from the grammar config.
  - `compile` checks freshness before it evaluates the top layer. A stale layer then reports the regenerate command, not a missing site.
  - The hash covers bindings.scm and the vocabulary, not grammar.smtree.ts. A layer-1 change that moves a site is caught when the layer evaluates (`edit-site-missing`, and the alias check in §3.2) and by the regeneration drift check.
- **The derived kind renames are `rename` entries** (§3.3): each kind the bindings claim takes its bound name in the parser, as field names do ("Kind renames reach the parser", 2026-11-20). The layer exports no `renames` map. Not built: the generated layers still export `renames`, and rust's parser still says `function_item`; the rule-library plan changes it.
  - A rename the derivation refuses is reported by the inventory with its reason: a merge (onto an existing kind, or one another rename already gives), the start rule, a `factoryInline` kind, or a change of hiddenness.
  - A variant the bindings claim takes its claim's name. A kind they don't claim keeps its base name, except a variant of a renamed kind, which follows its parent (§3.3). Kinds of different shape on one path are no merge: each keeps its rule, and its name says its form (bindings spec, §4.5).
- **Paths are derived against layer 1's result.** The inventory derives every path there, and the existence and alias checks run when the layer evaluates, as today.
- **The printer prints entries, never a record.**
- **Splits stay off until the wiring plan's contextual-alias stage turns them on.** Until then the generator computes and reports split entries but does not print them. Today this switch is grammar.smtree.ts passing `splits: []`.
- **One implementation of the field edit.** The deriver finds each field edit's site directly and writes the entry. `fieldRenameGrammar` and `fieldWrapGrammar` go: they apply the same edit a second way only so that the deriver can diff the two grammars.

## 3. The verbs

### 3.1 Every verb

The "parser" column says whether tree-sitter sees the edit, or only the model does, through an annotation or the layer record. Every verb can be used in every layer, and every entry can also be applied inline through `edit()`.

| verb | `edits` entry | inline form | parser | decision |
| --- | --- | --- | --- | --- |
| `field` | `field(name)` | `field(name, rule)` | yes | stays |
| `alias` | `alias(name)` | `alias(rule, name)` | yes | stays; one entry form (§3.2) |
| `variant` | `variant(name, { default?, absent? })` | `variant(name, rule, options?)` | yes where it mints, else a label | stays; gains the direct form |
| `rule` | `rule(name, body)` | write the rule in `rules:` | yes | stays |
| replace | a rule, or `($, member) => rule` | `replace(rule, path, rule)` | yes | stays as today's literal entry; gains the function form and the inline form |
| `copy` | used inside a replacement | `copy(source, path? \| { path?, name? })` | yes | new; the copy primitive (§4) |
| `narrow` | `narrow(...admits)`, `narrow.except(...admits)` | through `edit()` | yes | new (§5.1) |
| `merge` | `merge(...)` (`dsl/verbs/merge.ts`), used by the generated layers | — | yes | a declared merge of kinds onto one display (§3.2) |
| `lead` | `lead(item, field, ...admits)` at a list's `.` | — | yes | moves from the bindings record; a helper over `copy`, `narrow`, `replace` and `alias` (§5.2) |
| `match` | the admit builder of `narrow` and `lead` | — | — | stays (§5.3) |
| `rename` | `rename(to)` at `.` | — | yes | moves from the bindings record; the derived kind renames use it once they reach the parser (§2.4, §3.3) |
| `arm.default` | `arm.default` | — | no: an annotation | stays |
| `group` | `group()` | — | no: the `hoisted` annotation | stays |
| `flatten` | `flatten()` | — | no: the `flattened` annotation | stays |
| `regex` | `regex(re)` | — | yes: the pattern | stays |
| `refine` | `refine(forms)` at `.` | `refine(rule, forms)` | no: forms in the record | stays; gains the entry form |
| `transform` | — | becomes `edit(rule, sets)` | — | goes |

### 3.2 Notes

- **`field`.**
  - Effect: a field-segment rename when the member was already a field, a symbol or a token (`recordFieldEffect`).
  - Refusals: an element slot that is named differently (`assertElementSlotName`), and `edit-site-missing`.
  - Authoring a plain field may drop a parent's forwarding shortcuts. It never drops a registered variant family, such as `suite.inline/block/empty`.
- **`alias(name)`.** One entry form. What it does depends on the member:
  - a symbol member is aliased in place: `alias(member, $.name)`;
  - an alias member keeps its content and takes the new name as its face;
  - structure is registered as `_name` and aliased (`resolveAliasPlaceholder`);
  - a reference that `copy()` returned keeps its copy and takes the new name in place of the alias back to its source.

  The effect `(from, to)` is recorded for every form; today only the literal `alias(sym(a), sym(b))` value records it. That literal form goes, and the generator writes `alias(name)`.

  **The alias check.** In a layer above the first, `alias` refuses a target the base already has, and an alias that flips hiddenness (`alias-target-invalid`).
  - The check reads the member's displayed name, so naming a copy of a visible kind with another visible name flips nothing.
  - Over a completed grammar, such an alias is a merge or a hiddenness change.
  - A merge the layer declares is a display family, not an overload. Enrich splits a display that a grammar overloads by accident; its detector (`unaliasOverloadedDisplays`) never matches a display family a layer declared. This narrows what the detector matches; it is not a skip set or a decline.
  - The declared families, read from the layer's alias effects, are an input to enrich and to the completion check (§1.3), so a declared merge passes the fixpoint check.
  - Layer 1 is exempt, because it writes tree-sitter's own aliases. The exemption covers showing a member under a name the base has. It never covers replacing that name's rule.
  - **A minted name.** An `alias` over structure, a `variant`, a `field` over a text and a `groups:` entry each mint a rule, and a mint never replaces another rule, nor does another rule silently replace a mint:
    - two `alias` or `variant` entries of one layer that mint one name share the rule when their bodies are equal, and are `edit-site-conflict` when they differ. Two `field` texts that spell one name differ, and the second is `rule-name-taken`;
    - a name that the layer authors in `rules:`, or that the base has, is shared when the bodies are equal and is `rule-name-taken` when they differ, in layer 1 too. The body compared is the one that rule has in this layer, with the layer's own edits;
    - a `groups:` entry is compared with those rules once, before the layer's rules are read. One that is refused mints no rule and matches no site of the layer. One that shares a rule leaves it as it was written. One whose name is free has it like an authored rule, so an `alias`, a `variant` or a `field` that mints the name with another body is refused at its own site;
    - a mint and a copy of one layer never share a name, whatever the bodies: the later one is `rule-name-taken`. A field's keyword rule keeps its spelled name where a copy holds the short one;
    - in each refusal the rule already there stays, and the refused entry is dropped;
    - above layer 1, an `alias` that would mint a rule the base already has is `alias-target-invalid`, whatever the body, as the check above says.
  - Today this is `checkBindingPatches`, run on the bindings layer only.
- **`variant`.**
  - The entry form is unchanged. A variant at a hoisted site only names enrich's mint; elsewhere, transform mints it as an aliased variant.
  - The direct form `variant(name, rule, options?)` returns `rule` labelled as the arm `name`. The layer mints it exactly as the entry form would at that arm, and it is valid where the entry form is valid.
  - The acceptance plan's re-authored arms are written in this form: the kind-gap arms for the builder contexts.
- **`rule(name, body)`.** Unchanged. A name the grammar already has is `rule-name-taken` (today the check in `injectPlaceholderHiddenRules`).
- **Replace.**
  - A rule as an entry replaces the member, as today's literal patch value does, including the case that aliases the member's own symbol and keeps the member's metadata.
  - `($, member) => rule` receives the member, so the replacement can keep it.
  - `replace(previous, path, rule)` is the inline spelling.
- **`refine`.** The entry `refine(forms)` at `.` records the same forms as today's inline `refine(original, forms)`. The forms are still validated at codegen.
- **`regex`, `group`, `flatten`, `arm.default`.** Unchanged.

### 3.3 `rename`

`kind: { '.': rename(to) }` renames the rule. The runtime's `grammar()` can append a rule but never remove one, so a rename:
- appends a rule `to` with the kind's body;
- rewrites every reference to the kind, in every rule and in `word`, `extras`, `externals`, `inline`, `supertypes`, `conflicts`, `precedences` and `reserved`;
- leaves the old name as an unreachable blank rule, as a dead enrich mint is left;
- carries down to the kind's variants: each takes the new name followed by its own label, at every level, unless the layer renames that variant itself (the user, 2026-12-15: "Cascade; a claim wins"). So `export_statement`'s rename reaches `export_statement_default_from_named` through each level between them;
- records the rename effect. The effect rewrites every kind name an inherited record holds, as a key or as a name, except in `stages`, which stays as recorded (§1.7). It also gives `renamedFrom`.

It is refused with `rename-invalid` when:
- the source is not a rule or an external;
- the source is the start rule, which must stay first;
- the rename flips hiddenness;
- the grammar already has the target name, the target of a carried variant name included. That makes it a merge, which an `alias` to the existing display declares (§3.2).
- the layer is the first. The first layer records no provenance, so a rename there could not give `renamedFrom`, and the conflict derivation would read its sources in first-layer names. The first grammar that needs a first-layer rename designs the mapping from first-layer names to upstream names.
- the source is a `factoryInline` kind. `factoryInline` is metadata only semmetree reads, and a rename does not rewrite it.

The generated grammar bindings use it: each derived kind rename (§2.4) is a `rename` entry, so a kind has its converged name in the parser as well as in the node model (the maintainer, 2026-11-20: "Kind renames reach the parser", replacing the ruling that low-level kind names stay upstream's).

### 3.4 Declarations that are not edits

- **`reauthored` and `vocabulary`.** `reauthored(cause, body)`, `reauthored(cause, witnesses, body)`, `reauthored([[cause, witnesses], …], body)` and `vocabulary(body)` declare why a `rules:` entry replaces or adds a rule.
  - They tag the callback and change nothing in it. Rule causes are judged against the enriched stage.
  - A `reauthored` rule declares at least one cause. One that declares none is refused, is never witness-verified, and counts toward the hand-written rule ratchet.
  - A rule with two or more causes lists each with its own witnesses, and each cause is judged on its own. A rule is witness-verified when every one of its causes is a witnessed cause.
  - The witnessed causes take witness arrays. `accepts-invalid-syntax` and `ruled-narrowing` make the same claim: upstream derives each witness form and the authored rule does not. An `accepts-invalid-syntax` witness cites the production that excludes the form. A form the compiler admits only behind an unstable feature (rustc's E0658) is valid syntax, as the builder exclusions hold it, and is never such a witness (the user, 2026-12-21: "Nightly stays valid"). A `ruled-narrowing` witness states, in words, the maintainer ruling's constraint that excludes it, never a PR, spec or task number.
  - `rejects-valid-syntax` and `misreads-valid-syntax` claim that upstream's parser refuses valid source, or reads it as another tree. The gate parses each `rejects-valid-syntax` witness's text with upstream's own parser, `.smtree/upstream.wasm`, and the witness holds when that parse has an error (the user, 2026-12-15). Upstream's rules may still derive the witness form: tree-sitter decides which keywords a word may be, which reserved set applies and which precedence wins by parse state, which a derivation from the rules cannot see, so the parse is the check. A misread's form may likewise be one upstream derives, where precedence alone picks the other tree. A misread witness names `read`, the kind upstream reads it as. Where both readings nest one kind in itself, as python's `a ^ b & c` does, it names `nodeText` instead: the text of a node of its `kind` that the grammar's own parser has and upstream's has not, which stands at one place in the witness's text. It gives one of the two, never both.
  - `useless-in-parser` marks an upstream arm that conflict resolution never lets the parser reduce, which is bison's name for such a rule (the user, 2026-12-13). Its witness is `{ text, form, kind, read }`: upstream derives `form` for `text` through the arm, and the parser yields `read` for that text, never `kind`. It is the cause by which a rule drops such an arm, since no parse holds the arm for another cause's witness to show.
  - A `reserved` set declares its cause as a rule does: `reserved: { global: reauthored('accepts-invalid-syntax', witnesses, ($) => [...]) }`. A set with no cause is refused as a rule with none is. A set's cause is `accepts-invalid-syntax` or `ruled-narrowing`, and its witnesses face the same judge: upstream derives the form, the authored set refuses it. The judge follows tree-sitter's scope for a set: it covers the words written inside its own rule, and a symbol's body is judged under `global`.
  - **Known limit of a witnessed cause.** Witnesses prove the cause: each form they cite is one upstream derives and the rule does not, or the reverse. They do not prove the body changes nothing else. A rule reauthored for one witnessed cause verifies as clean even when its body, or an `edits:` entry applied to the redefinition, also makes an unrelated change, such as narrowing another slot no witness covers. Only the regrouping proof checks that nothing else changed, and it judges `alias-shape` alone. A reviewer checks a witnessed reauthoring's diff against upstream's rule for changes its cause does not explain.
  - `vocabulary({ serves: rule }, body)` declares a helper that serves a witnessed reauthoring. It is verified on its own when two things hold:
    - the rule `serves` names is `reauthored` with witnessed causes only, each judged clean (otherwise `vocabulary-serves-unwitnessed`);
    - the helper's body references that rule, or another helper that serves it (otherwise `vocabulary-serves-unrelated`). The link runs from the helper to the served rule only. It passes through minted rules and copies by their own bodies' references: a copy does not stand for its source, since its body may no longer reach what its source reaches.

    Rust's `block` is reauthored with `accepts-invalid-syntax` to drop the label rustc rejects on a body. `labeled_block` serves it: the labelled block the reauthoring moves out of `block`. `_block_or_labeled_block` serves it too, admitting both where an expression ends with a block.
  - **Not built:** an `alias-shape` reauthoring may be proved a regrouping: its language is upstream's, regrouped into helpers. The proof both justifies the cause and verifies the rule.
    - **Justified.** A rule no `PROVOKING_CODES` code provokes is justified by a passing proof. A failing proof leaves `rule-reauthored-without-cause`, and its message says the proof failed. A provoked rule is justified by its codes as before. It raises nothing either way.
    - **Verified.** A passing proof verifies the rule. A failing one leaves it counted by the hand-written rule ratchet.
    - **What is compared.** The rule's final body, its `edits:` applied, against the enriched upstream body of the same rule. The enriched upstream is one snapshot, taken with no edits and before the first layer's token redefinitions apply, so a redefined token is compared with upstream's own. `copy.base` reads the same snapshot.
    - **Expansion.** The authored side is expanded through the hidden rules it references.
      - A helper, a copy or a mint is expanded by its final body, a copy's own edits included. A variant an edit placed is expanded by its body.
      - A hidden rule upstream also has is expanded by its upstream body, on both sides: its own changes are its own declaration's to justify.
      - A visible helper is not expanded. It shows its arms as a kind of its own, so it stays a symbol and fails the match.

      Both sides are then flattened through nested choices and nested seqs. So arms a narrowing on a copy splits between helpers, and the items of a sequence a helper holds, read as upstream's.
    - **What may differ.** Labels nobody wrote by hand. An alias, field or variant an edit placed carries the edit's site, the owner kind and path stamped where the edit resolves, whether the entry gives the label directly or a replacing function returns it; a field enrich derived is marked as enrich's. Both stamps record the label they placed, and either reads as its content only while the node still carries that label. A node built by spreading a stamped one under another name keeps the stamp but not the label, so it reads as written by hand. A copy's name reads as its source's. So an alias edit on an arm that moved into a copy reads as the arm it wraps.
    - **What must match.** Everything else, arm for arm, as a set in any order:
      - aliases and fields written by hand in a redefinition or a helper, since they name kinds and slots, public surface no witness covers;
      - precedence wrappers, token and immediate-token wrappers, strings, patterns and symbols. A `prec` dropped or moved in the regrouping fails.

      Whether the regrouping adds conflicts is the conflict-resolution gate's question, not this one's.
    - **Known limit.** An edit that replaces an alias or field upstream already has fails the proof, since the upstream side keeps the old label. The failure is conservative: the rule counts.
    - **Shape, not parse.** The proof compares shapes, not parses. A hidden helper adds a reduction, and a mint can move where a precedence is compared, so a body with upstream's shape can still parse differently. A passing proof is not a parse guarantee; parse neutrality comes from the corpus and the validation rows.
  - A `vocabulary` entry without `serves` is verified when every authored or upstream rule that reaches it is a witness-verified `reauthored` rule or a verified helper. The hand-written rule ratchet counts every other entry and every undeclared rule.
  - They are layer-1 only, since a generated layer has no `rules:`.
- **`role(symbol, 'indent' | 'dedent' | 'newline' | 'sentinel' | 'lookahead')`,** in the `externals` callback, is unchanged but for the two roles of a zero-width token: the scanner never emits a `sentinel`, so what needs one is not modelled, and it emits a `lookahead`, so what holds one is. A scanner emits a `lookahead` from the text ahead alone: wherever the token is valid, the same text gets it, so a text read after one in one parse state is read after it in every state that takes it. The pass calls that callback, so it records the roles in the layer record.
- **`preference(arm)`,** in `options:`, is unchanged. `options:` stays its own key:
  - its paths address render sites (separators, delimiters, token flanks, and `_` for every kind), not rule members;
  - nothing in it reaches the parser.
- **`contexts`.** `contexts: ($) => ({ [term]: { requiredBy, providedAt, boundedAt } })`, with `slot(kind, name)` and `when(kind, ...atoms)`, is builder-only ([builders](2026-12-25-builders-design.md#8-where-a-node-may-stand-contexts)). `exclusions`, with `exclude`, `is`, `present` and `absent`, is its twin for what one node may hold ([section 9](2026-12-25-builders-design.md#9-what-one-node-may-hold-exclusions)).
  - `wire` puts it in the layer record and leaves it out of the options it returns.
  - Its kinds and slots resolve after link.

### 3.5 Config keys

| key | decision |
| --- | --- |
| `name` | stays; defaults to the base's |
| `rules` | stays; callbacks may call verbs inline |
| `edits` | new; replaces `patches` |
| `patches` | goes, to `edits` |
| `bindings` | goes: grammar.bindings.ts is a layer |
| `resolutions` | stays on layer 1, which passes the file; the record carries it, and each layer applies its own section (§6) |
| `supertypes`, `inline`, `extras`, `externals`, `word`, `conflicts`, `precedences`, `reserved` | stay: tree-sitter's own callbacks, which the pass calls with the base's lists |
| `groups` | stays in its function form; the record form goes, since no grammar uses it |
| `injects` | goes: no grammar uses it, and `groups:` and authored hidden rules cover injection |
| `options`, `renderAs`, `visibleExternals`, `reparseHosts`, `factoryInline` | stay |
| `expectDiagnostics`, `expectTestFailures` | stay |
| `contexts`, `exclusions` | new, from the [builders spec](2026-12-25-builders-design.md); not built |
| `generated` | new: the bindings printer marks the layer it writes (§2.4). That layer's enrich-fixpoint check stays out of its own diagnostics and runs when a generated-layer check asks for it |

A key outside this table is refused. The layer pass records `config-key-unknown` (fail), naming the key and every key the table keeps, and the key has no effect. One list of the kept keys gives both the refusal and the message, and the type check holds that list equal to the config type's keys.

## 4. The copy primitive

### 4.1 `copy(source, path? | { path?, name? })`

A copy is a rule made from a source rule for one context. Every rule a verb makes from another one is a copy: the copies that paths entering rules make, `copy()` itself, `narrow`'s copies, and the lead's forms.

- **Arguments.**
  - `source` names a rule: `'name'` or `$.name`.
  - `path` selects the part copied. It is omitted, or `.`, for the whole rule; `'2'` copies the third member, one arm of a choice. A part is reached by index and field segments only.
  - `name` gives the copy its own name, in place of the name from its context. It is passed with `path` as an options object: `copy('_pattern', { name: '_pattern_no_top_alt' })`.
- **Context.** The kind whose `edits` entry or `rules:` callback makes the copy. A helper sets its own: the lead copies in the context of its field or its item (§5.2).
- **Body.** The source's body, or the selected part. `copy()` reads the layered body, a `rules:` redefinition included.
- **`copy.base(source, path? | { path?, name? })`** reads the source's base body instead: the enriched upstream rule as upstream gave it, with no layer's edits and before any `rules:` redefinition, the first layer's token redefinitions included. In a layer above the first it is still upstream's, not the layer below's. Its naming, reference and options are `copy`'s. It lets a rule's redefinition seed a copy from the body it replaces. A source with no upstream rule has no base, and `copy.base` of it is `edit-entry-invalid`.
- **Edits stay with the rule they name.** A rule's `edits:` entries apply to its body after any `rules:` redefinition, as they always have, so they address the redefinition's paths. They don't travel into a copy. An edit for an arm that a copy holds is written on the copy, `edit(copy.base('_pattern', …), { '-1': … })`, with the base body's paths.
  - **Variant edits are the one exception** (the user, 2026-12-07): a copy carries its source's variant edits, because a form is part of what a kind is, not an edit to one site. The copy mints only the forms its own edits change, each shown under its source form's name, and every other form is the source's own, so no copy name reaches a kind, builder, route or type.
- **Name.** A copy is always hidden.
  - A whole copy is `_<source>_<context>`, with the source's and the context's own leading underscores dropped. So `_declaration_statement` copied in `impl_item_body` gives `_declaration_statement_impl_item_body`, as split clones and lead mints are named today, and `formal_parameters` copied in `_get_accessor_signature` gives `_formal_parameters_get_accessor_signature`.
  - A part copy puts the part's segments between the two: `_<source>_<part>_<context>`, so arm 2 of `_declaration` in `impl_item_body` gives `_declaration_2_impl_item_body`.
  - A copy given a `name` takes that name instead. A `rules:` entry whose callback returns a copy named for the entry is that copy: the entry holds the copy's body itself, with no rule between it and its source, and a copy of a supertype's member joins the supertype's list under that name. Rust's reference has one PatternNoTopAlt for function parameters, `let` and closure parameters. `_pattern_no_top_alt: () => edit(copy('_pattern', { name: '_pattern_no_top_alt' }), { '.': narrow.except(match('or_pattern')) })` is that one rule, where a name taken from its context would have made `_pattern_pattern_no_top_alt` and a second rule passing through to it.
  - A name that some other rule already has is `rule-name-taken`.
- **The reference.** `copy()` returns `alias($._<copy>, $.<source>)` when the source is visible, so the tree shows the source's kind. A copy of a hidden rule returns `$._<copy>`.
- **Naming.** `alias(copy(…), $.name)` shows the copy as `name`. The alias replaces the alias back to the source, and the alias effect records `(source, name)`.
  - **A slot that holds a copy takes the copy's own shape** (the maintainer, 2026-11-21: "this should be picked up at compile time"; the user, 2026-12-07: the compile-time narrowing is the portable API's). Where the copy is shown as a kind it narrows, its source or another kind the grammar has, the slot's portable input type is the copy's body, not the whole kind's. Go's embedded field holds a copy of `pointer_type` whose `type` is the field's own type choice; the copy shows as its source, which declares the family `pointer_type` and its copy, so enrich's overload check leaves it (an alias of another rule's copy to `pointer_type` would be an overload, which enrich splits). The field's portable input takes a `type.expression.reference` whose `type` is one of the field's three type names, so building `struct{ *[]int }` through the portable API is a type error, not a parse failure after render. The low-level API narrows it too, because a copy shown as its source is a fold (the user, 2026-12-08, "One fold mechanism", superseding the 12-07 sentence that a built node's type does not record its contents): the position's slot type is `pointer_type` narrowed to the field's three type names, a built `pointerType` is typed by its input, so `*[]int` is a type error there, and its placement is checked at run time only in the `'runtime'` admit mode, as every fold's is ([portable API spec, section 8](2026-12-25-portable-api-design.md#8-several-grammar-kinds-under-one-name)).
  - **No API name comes from a hidden copy** (the user, 2026-12-07, "Types too"). A hidden copy gets no type, kind-id entry or guard of its own. A slot that holds one is typed as its source narrowed to what the copy keeps, so a declaration slot holding typescript's `_declaration_without_using` takes `Exclude<Declaration, UsingDeclaration>`. A copy shown as its source reads as its source's kind.
  - **A copy re-shown under its own name is its own kind.** It keeps its source's options, whole or part, since options describe the structure the copy shares. It reads none of its source's claims: it's read through its own claim, or, as a list kind, through its holder. Being a form of the source follows from the display, not from being a copy: typescript's `object_properties`, a copy of `object`'s element list, doesn't read as `expression.collection.object`. A clone the grammar bindings make along a claim's path is not such a copy: the claims written on its source along that path made it, and it reads through them (bindings spec, § A clone is named by its place).
  - **A copy shown as its source either narrows it or is named.** It folds into its source when it has the source's slots in order and the source's layout, adds no option, and each slot admits only kinds the source slot admits: the author's `alias(copy(…), $.source)` declares the fold, and it is decided, checked and stamped where every fold is. Go's embedded `pointer_type` copy folds. A copy that adds to its source takes its own visible name, `alias(copy(…), $.name)`. A slot the copy requires where its source's is optional narrows it too, since it admits fewer forms: the fold reads the slot as required, and the copy's row is checked when structure is checked at run time. So does an optional slot of its source the copy leaves out, with whatever the source writes beside it: Go's one unnamed result is a parameter with no names, and there the fold reads `names` as an empty list, or another left-out slot as absent. So does a list slot the copy holds to fewer items, as rust's `&dyn A` holds a list of bounds to one: it is still the source's list, typed at that place with the items it may hold (`readonly [Bound]`), and its length is checked only when structure is checked at run time. It has the source's layout when the source, given that many items, writes what the copy writes. A copy that drops a comma its source writes after a lone item doesn't, so it takes a name of its own. The fold holds wherever the copy is held: a slot, a list's elements, or a supertype's listing, declared or inferred. A copy that stands beside its source in every place that holds it is the parser's alone: a node read as it is a node of its source, whole, and no type, guard, builder or kind id tells the two apart. This holds though the copy narrows its source: every place that takes it takes its source too, so no place can promise a caller the narrower shape, and a kind of its own would add only a kind id that depends on which rule the parser took. Rust's brace macro that ends a statement is one: the parser needs the rule so that `m! { a } *c;` ends at the brace, and what it reads is a macro call like any other. The places are every slot, every list's elements and every supertype's listing, declared or inferred, as they stand when the folds are linked. A narrowing copy that stands beside its source in one place and without it in another stops the generation (`shown-copy-beside-source-in-part`), since one text would read as either kind where both stand; each of the two places then holds a copy of its own. A copy takes its source's model type, so an undeclared copy of an envelope's source is an envelope too, and it folds into the source's envelope. A slot that splices the copy splices the source's envelope, admitting it narrowed to the copy's arms. A copy of a recursive rule may hold itself, and folds where its slots admit the same kinds as the source's and only its words are fewer, as a dotted name that refuses reserved words does: at the place where it holds itself it counts as its source. Its words are the parser's to refuse. A build checks a word once, where text becomes it, against the source's words, and doesn't check a built name again where the copy stands (the alias-identity spec, "Where the sets are checked"). One that admits fewer kinds through itself is refused, since its narrowing would have to name itself. A folded copy is read as its source wherever it is held, so it gets no IR key of its own. A fold's narrowed read may hold members of other folds, each checked against that member's narrowing. The holder's own row places it, except where another kind shares the member's kind id, as a shown copy of the same source does, or a merge's other member. There the narrowed read lists each held fold with the member's narrowing, the pair a fold placement carries (the user, 2026-12-14: "Add the 4th element", "Keep it", then "Hold a list"). Rust's macro token slots hold several at once, since their paren, bracket and brace trees are each a fold of their own. Typescript's setter list holds exactly one parameter and adds a trailing comma, so it is `setter_parameters` (the user, 2026-12-08): one kind holding its `parameter` and the optional trailing comma, with no element list inside. That low-level shape departs from tsc's `SetAccessorDeclaration`, whose `parameters` is an array.
  - **Setters follow the narrowing** (the user, 2026-12-22). Two places read a copy shown as its source, and each has its own rule. *A holder's setter takes what its slot holds:* where the slot holds the copy, the setter's arguments come from the copy's narrowed slots, never from the source's builder, so a list held to one item refuses a second argument at compile time. *A setter on the held node takes what the source takes, and its result keeps the exact type of the value given,* as a fold's builder does. The edited node may be placed anywhere the source goes, so the place decides: in go, a pointer read from an embedded field and set to a type name goes back into the field, the same pointer set to a slice is a type error there, and it still goes where any pointer does.
- **Editing.** `replace(copy(…), path, rule)` and `edit(copy(…), sets)` edit the copy's body, and return the same reference.
- **When copy runs.** Only during the layer pass: in a `rules:` callback, in a replacing function `($, member) => …`, or in a helper. A call anywhere else is `edit-entry-invalid`.
- **Second sites.** An unnamed copy of a visible rule gives its kind a second site.
  - Where an option addresses that kind, the options refuse the address ("names 2 sites"), so the copy must be named.
  - Where every site of a shared visible kind may change, the kind is narrowed in place instead, as the lead's rest side narrows `parameter`.
- **Form-of fact.** A copy is a form of its source, and the copy effect records this. Today it is `splitFrom` or `leadFrom`.
- **Lists.** A whole copy joins every supertype and inline list its source is in. A copy of a supertype keeps its members' `variantOf` stamps, and they are never narrowed.
- **One copy per source, part and context.** A second call through the same context returns the same reference, and its edits apply to the same copy. Python's decorated class-body method reuses the class-body copies.
- **Options.** As §1.7 says: copies whose origin is a path or `copy()` inherit their source's options; `narrow`'s copies and the lead's do not.

### 4.2 Paths that enter rules

- When an entry's path enters rules, each entered rule is copied for the context the key names, and the entry applies inside the copies.
  - Hidden rules are copied unnamed.
  - `(kind as name)` names a visible rule's copy, as `alias(copy(kind), $.name)`.
  - Without `as`, a visible rule's copy aliases back, and its kind gets a second site (§4.1).
- This holds for every verb. The edit at the end of the path applies inside the last copy.

### 4.3 What the primitive serves

```ts
// today's rust split, as the bindings record states it: function_item becomes method_declaration in impl bodies
impl_item_body: {
	'body:/(declaration_list as extension_declaration_body)/(function_item)': ($) => alias(copy('function_item'), $.method_declaration)
},

// the ruled contextual alias: the ancestors are copied, and the target is aliased in place
impl_item_body: { 'body:/(declaration_list as extension_declaration_body)/(function_item)': alias('method_declaration') },
trait_item: { 'body:/(declaration_list as trait_interface_declaration_body)/(function_signature_item)': alias('signature_method_declaration') },

// typescript's literal split: a named copy beside its source, its name replaced by the literal
class_body: {
	'(method_definition)': ($, member) =>
		choice(member, alias(replace(copy('method_definition'), 'name:', alias('constructor', $.property_identifier)), $.constructor_declaration))
}
```

| work | how it uses the primitive |
| --- | --- |
| today's bindings `split` | a path through named visible ancestors and unnamed hidden ones, ending in `alias(copy(target), $.name)` |
| contextual aliases (2c, ruled) | the same path, ending in `alias(name)`: the target is not copied |
| literal splits (2c) | `replace(copy(…), path, literal)`, named with `alias`, beside the member |
| one split per site (2e) | one copy per source, part and context |
| clones are forms (2e) | the copy effect's form-of fact feeds `formsOf` |
| the receiver lead | `narrow`'s copies, and the receiver form: a copy of the list with its body replaced (§5.2) |

## 5. `narrow` and the `lead` helper

### 5.1 `narrow`

`K: { path: narrow(...admits) }` and `K: { path: narrow.except(...admits) }` narrow the choice at the site.
- The site is a choice of arms, directly or through hidden rules.
- An admit with `within` reaches into a kind's field, or its unfielded child (§5.3).

The entry applies in the whole-grammar phase, with the paths that enter rules and before the leads (§1.3). It narrows its site over the rules as the layer's own edits leave them, so whether a rule is the site's own, what is copied and what is narrowed in place all take those edits into account.

The two forms differ in what they may change:
- **`narrow(...)` makes the site a form** that holds only the admitted arms. It changes no rule that another site reaches:
  - each rule it changes on the way is copied for the context;
  - a visible kind narrowed within an admit is copied and shown as the admit's `as`, or as `<kind>_<context>`.
- **`narrow.except(...)` restricts the site** so that it cannot hold the admitted arms:
  - a hidden rule that only this site reaches is narrowed in place;
  - a hidden rule that other rules also reach is copied for the context;
  - a visible kind narrowed within an admit is narrowed in place. The restriction then holds everywhere the kind appears, so every site of the kind may change.

A choice narrowed to one arm is that arm. Where the arm is a group enrich lifted out of the choice, the site holds the group's own body: the lift told arms apart, and no other arm is left. The group rule is then reached by nothing and is blanked (§1.3).

Copies are named as `copy` names them (§4.1). Their effects give as origin the narrow, or the helper entry that applied it.

**Through a supertype.** Both forms narrow a supertype the site references by placing its narrowed body at the site, inside any precedence around the reference, as tree-sitter's `inline` would at that one site. The supertype is not changed and nothing is copied: narrowing it in place would change its subtypes at every site, and copying it would mint a supertype per context.
- This holds for every supertype, whatever its name, since tree-sitter hides them all, unless an admit names the supertype itself.
- A supertype kept whole stays a reference; one excluded whole goes.
- Inside it, a nested supertype, or a hidden rule partly admitted, is placed the same way, its arms joining the one choice.
- **A placed body holds only** choices, blanks, strings, symbols of rules that are not `inline`, and aliases of a string or of such a symbol. Anything else is refused (below). A symbol of a rule that is not `inline` keeps that rule's own production.
- **A placed string** keeps its effect only where no token can tie it. A string outranks a pattern by implicit precedence, unless the pattern sits under two or more `token.immediate` wrappers, each of which raises it by one. Two different strings never match the same text, and identical strings are one token, unless a `token(…)` or `token.immediate(…)` wraps the same string. Where none of these exists, a string's place in token order decides nothing.
- **A placed alias** of a symbol or string X applies to one position of one production. It still counts toward the default alias tree-sitter gives X when X never appears unaliased: the alias it appears under most often, which names X in recovered trees. So it keeps its effect only where X appears unaliased, or every alias of X is the placed one, counting the rules reachable from the start rule or the extras, outside tokens; an `inline` X has no default alias. An alias is its name together with whether it is named, and an occurrence of X takes the nearest alias around it, through any field or precedence between them, since tree-sitter carries the alias down to the step. A repetition stops it: tree-sitter makes a repetition a production of its own, which an alias around it names, so X inside counts as unaliased unless an alias inside the repetition wraps it.
- **When they are judged.** Both conditions are facts of the rules tree-sitter receives, which later layers and passes can still change, so they are judged once on the evaluated grammar. The evaluated grammar holds no token precedence, so the string condition ignores a token's explicit precedence: a token with a nonzero one beats or loses to the string whatever the token order, so ignoring it only refuses more. The narrow stamps each placed string and alias with the entry that placed it and the supertype (`placement` in the node's metadata, which reaches `grammar.json`). The compiler raises a failed condition as `narrow-invalid` on that entry, and the placement stays in the rules.

What placement keeps and what it changes:
- **The named tree is unchanged** for every admitted text: a supertype shows no node, and the placed body holds the same kinds and aliases.
- **The parser's decisions can change.** The site no longer reduces through the supertype, so the parser can meet, in one state, choices that upstream met in separate states. Tree-sitter reports such a choice as a new conflict when no precedence ranks its sides; when the site sits inside its owner's own precedence, that precedence can decide the choice with no report.
- **Queries naming the supertype don't match at the site.** `(expr)` or `(expr/a)` finds no `expr` there, and the site's field is typed by the admitted kinds rather than by the supertype.

**The consumer's probe.** A grammar that narrows through a supertype proves the parser's new decisions with a probe table: texts parsed by both the grammar and its upstream, with the trees compared. It covers each new conflict its placements cause, and each placed site inside its owner's precedence, whether or not a conflict is reported. Only the witnesses of the site's cause may parse differently from upstream.

**Refusals.** Each is `narrow-invalid`, naming the site and the reason:
- an admit names a kind twice;
- the narrowing leaves the site, or a field it reaches into, no arm;
- a `within` names no position in its kind, several positions, or one under a repeat;
- an admitted kind sits where the narrowing cannot divide it;
- a kind admitted `within` has no rule;
- a visible kind narrowed in place sits at several positions of the site;
- an admit with a `within` on a supertype: a narrowing keeps or excludes a supertype only whole (above);
- through a supertype: a kind admitted `within`, since that would copy it; a rule that holds itself; or a body that would be placed holding anything other than what a placed body may hold, since nothing else is shown to keep its effect: a precedence would move into the site's production and be compared with precedences upstream never compares with it, a field would override the site's, a pattern or token would change its place in token order, which breaks lexical ties for every site, and an `inline` rule's body would be copied into the site's production with whatever it holds; and, judged on the evaluated grammar, a placed string a token can tie, or a placed alias that can move a default alias.

A refusal raised through a supertype names the supertype.

A narrowing that changes, in place, a rule that an earlier narrowing reached, or changes one rule two ways, is `edit-site-conflict`.

### 5.2 `lead`, a helper

`L: { '.': lead(item, field, ...admits) }` applies to `L`, a separated list of field `item`: `seq(field(item, X), repeat(seq(sep, field(item, X))))` with at most an optional trailing separator, as `fieldedHeadListOf` recognizes it.

The helper records no effect of its own and has no refusal of its own. In the whole-grammar phase, after the paths that enter rules, it applies:
1. **The head.** `narrow(...admits)` of `X`, in the context `field`. Its copies are `_<rule>_<field>`. Its visible forms are each admit's `as`, or `<kind>_<field>`.
2. **The rest.** `narrow.except(...admits)` at `L`'s items, in the context `item`, so that no item can be an admitted head.
3. **The receiver form.** `alias(replace(copy(L), '.', seq(field(field, head), optional(group))), $.<L>_<field>)`.
   - The copy is in the context `field`, so it is `_<L>_<field>`.
   - The group is `seq(sep, field(<owner field>, L))`, with the field optional when the list allows a trailing separator.
   - Enrich's automatic-group primitive mints the group as `<L>_<field>_group`, so the layer's output keeps enrich's shape and a lone separator survives a round trip.
4. **The owners.** In every other rule, the one field that holds `L` is replaced through `($, member) => choice(member, receiver form)`.

Names in a lead entry are the base's. The helper resolves them through the layer's own field effects, as `boundFieldNameOf` does today.

**Facts.** `bindings/lead-facts.ts` projects claims from the copy effects whose origin is the lead entry:
- the receiver is the displayed name of the list's copy;
- each head form is the displayed name of its kind's copy;
- the entry gives the admits;
- the receiver form's body gives the group and the rest field.

The `leadFrom` and `bindingEffects` projections read the same effects (§1.7). `LeadEffect` goes.

**Refusals.** Today's `LeadRefusal`s become the verbs' refusals, and `lead-refused` goes:

| today's refusal | now |
| --- | --- |
| the list is no rule of the grammar | `edit-site-missing` |
| the list is not a separated list of field `item`; it takes a leading separator, or a mandatory trailing one | `edit-entry-invalid`: `lead` applies only to such a list |
| the list sits in no field of another rule, in several fields, or other than as a field's content | `edit-entry-invalid`: the owners' replacement needs one field |
| the receiver group cannot be named | `edit-entry-invalid` |
| it admits a kind twice; it admits no item; it leaves the list no item; a restriction names no position, several, or one under a repeat; an admitted kind sits where the split cannot divide it; a kind has no rule to narrow; a kind narrowed in place sits at several positions | `narrow-invalid` |
| a rule that another lead holds would be narrowed in place; one rule is narrowed two ways | `edit-site-conflict` |
| a name the grammar already has would be minted | `rule-name-taken` |

### 5.3 Admits

`match(kind, within?, as?)` admits a kind.
- `within` narrows it further: within one of its fields, as `{ field: [admits] }`, or within its unfielded child, as `[admits]`.
- `as` names the form's visible kind, for a claim's name such as `this_parameter`. Otherwise the form is `<kind>_<context>`.

## 6. Conflict resolutions per layer

- **Sections.** `resolutions.json` holds one section per layer: the top level for layer 1, and `bound` for layer 2.
  - Layer N applies sections 1 through N. Today that is `applyConflictResolutions` followed by `applyBoundConflictResolutions`.
  - The file's shape stays; a third layer would add a section.
- **Through the `conflicts` callback.** A layer's conflict sets reach the parser only through its `conflicts` callback.
  - Layer 1's callback returns its section's sets in place of the list it is given, as `applyConflictResolutions` sets them today.
  - Each layer above returns the list it is given followed by its own section's sets, as `applyBoundConflictResolutions` appends them.
  - At 946114382 the result is the layer-1 sets followed by the bound sets, as today.
- **Derivation.** The conflict driver derives each section on that layer's evaluation, selected by module (§1.5). Each section is keyed by the hash of that evaluation.
- **What is hashed.** Today the hash covers the whole evaluated grammar, provenance records included. Any record change invalidates a section, even when the parser input has not changed.
  - **In the first stage,** the evaluated grammar's content stays equal, through the projections in §1.7. Both sections are reused, and `resolutions.json` is byte-identical.
  - **In a later stage,** the hash narrows to what the derivation reads: the parser input, the derivation records (source edges, base names, upstream conflicts) and the tree-sitter version. That stage changes every hash once. Its gate is identical resolution arrays, and a second regeneration that reuses every section.

## 7. Shape predicates and pipeline functions

- **One set of shape predicates.** Verbs read rule shapes only through the shared predicates in `rule-patterns.ts`: `unwrapPrec`, `flattenChoiceMembers`, `hiddenChoiceClass`, `optionalContentOf`, `fieldedHeadListOf`, `rulesEqual` and `isParserHiddenName`. `bind.ts`'s private copies (`unprecedenced`, `refRule`, `refKind` and its record walkers) fold into them.
- **Precedence wrappers.** Verbs see DSL rules, where a lifted arm keeps its `prec.left`. Link sees resolved rules, where that wrapper is gone. A predicate that classifies by shape therefore reads through precedence wrappers, so that both sides classify a rule alike.
- **Pipeline functions.** Each verb's application is a pipeline function `apply<Verb>(target, ctx: LayerCtx)`, with one phase context for the layer pass, under the `(target, ctx)` ratchet.
- **Where the code lives.**
  - The pending base and the layer pass are in `dsl/layer.ts`, and the record in `dsl/layer-record.ts`. `enrich()` returns its pending base through `layer.ts`, and wire's externals callback runs the pass.
  - `copy`, `narrow`, the `lead` helper and `rename` are in `dsl/verbs/`.
  - The placeholders stay in `dsl/primitives/`.
  - The existing verbs, replace among them, keep their application in `transform.ts`.

## 8. Coordinate's twelve points

| # | point | where answered |
| --- | --- | --- |
| 1 | Dual execution: a verb after `grammar()`, and `grammar.json` as ground truth | §1.2 to §1.4: every rule change runs in the layer pass, inside wire's externals callback, before the runtime builds `$`. Completion reaches the runtime through the callbacks. Today's `bindGrammar` edits do reach `grammar.json`, but skip normalization and leak records; evaluate's four duplicate passes go. |
| 2 | Three sidecars across layers | §1.3 intake and completion; §1.6 `enrichment` |
| 3 | Non-enumerable layer metadata | §1.6: one `LayerRecord` replaces the five routes, and rides on the start rule's body |
| 4 | Option paths follow edits | §1.7: one effect table; effects rewrite inherited records only |
| 5 | Lead facts are stamped | §5.2 facts: the copy effects, with the lead entry as their origin; `leadFrom` is a projection |
| 6 | Split facts and carried options | §4.1 and §1.7: the form-of fact, options by origin, lists, `variantOf` |
| 7 | Bound resolutions keyed by hash | §6: per-layer sections through the `conflicts` callback; the first stage keeps the hash input equal, and a later stage narrows it |
| 8 | Evaluate up to layer N | §1.5: select the layer's module; `SMTREE_UNBOUND` goes |
| 9 | Generated-layer provenance | §2.4: `edits` data, `export const hash`, paths derived against layer 1, existence and alias checks at evaluation |
| 10 | Wire context across layers | §1.6: the `liftNames` union; §1.3: completion stamps each layer's own automatic variants |
| 11 | Shape predicates; `PREC_LEFT` on lifted arms | §7 |
| 12 | Registered variant families; the `(target, ctx)` ratchet | §3.2 `field`; §7 |

## 9. What later plans build on

| plan | builds on |
| --- | --- |
| wiring plan, 2b | The rewrite's first stage **is** 2b's activation in the new form: the patches and receiver leads apply, and splits stay off. 2b's open boundary, the claims that follow split kinds, continues on top of it. |
| wiring plan, 2c with 2e | These build on the rewrite stage for paths that enter rules. Contextual aliases are `alias(name)` at the end of such a path. Literal splits are `replace(copy(…))`, named with `alias`. One split per site comes from one copy per source, part and context. "Clones are forms" reads the copy effect into `formsOf`, and the copy's origin says whether a form is a lead's. |
| acceptance authoring | Its first stage, witness arrays and the new cause, has no DSL dependency and can land at any time. The kind-gap stage writes its re-authored arms with `variant(name, rule)`, from the rewrite stage for inline verbs. |
| builder contexts | `contexts:` and `slot()` go into the layer record, from the rewrite stage that moves evaluate onto the record. |
| runtime bindings generator, vocabulary synonyms | No verb. |

## 10. The reshape gate (first stage)

- **The baseline.**
  - The rewrite branches from master, with the 2b head merged in.
  - Master has since changed 22 generated files, all downstream of the grammar: the packages' `api.ts`, `portable.ts`, `types.ts`, `utils.ts` and `node-model-portable.json5`, and the crates' `lib.rs`.
  - So the baseline is recorded after that merge. Before it is recorded, the merge's grammar-level outputs are checked against 946114382's blobs: `grammar.json`, `parser.c`, `node-types.json`, `parser.wasm`, `resolutions.json` and the generated layers.
  - It is recorded once wire's visible-externals rewrite is idempotent. At 946114382 the bindings layer wraps layer 1's aliases a second time, `alias(alias($._newline, newline), newline)`, which enrich cannot run over again. The idempotent rewrite collapses those aliases in `grammar.json` (python 10, rust 8, typescript 8), restores the whitespace factory entries the nesting had dropped, and moves only the grammar hashes in `resolutions.json`. `parser.c`, `node-types.json` and `parser.wasm` do not move.
- **Generated files.** Every file in the baseline manifest matches its blob, except:
  - grammar.bindings.ts, which is rewritten as a layer;
  - `.smtree/grammar.js` for rust, typescript and python, which re-exports the top layer;
  - `grammar.json` for rust, typescript and python, which drops `splitFrom`, `leadFrom` and `bindingEffects`. The rest of `grammar.json`, and `parser.c`, `node-types.json` and `parser.wasm`, stay byte-identical.
- **Validation rows.** `validate:native` rows equal the baseline's rows. Those are `reshape-gate-rows-946114382.txt`, unless the merge moved a row, and any moved row is reported before the baseline is accepted.
- **Evaluated grammars.** Each layer's evaluated grammar, including the record's projections, deep-equals the baseline's. A snapshot is taken at the baseline. Equality keeps both conflict sections reused.
- **The standing gates:**
  - the full unit suite;
  - workspace type-check and lint;
  - the cargo workspace;
  - `bindings-inventory --check`;
  - the Codex adversarial review before the PR.

## 11. What goes

| goes | replaced by |
| --- | --- |
| `bindings()`, the `Bindings` record, the printer's record and `loadBindingsModule`'s default-export read | the layer form, and the `hash` and `renames` exports |
| `bindGrammar`; `splitGrammar`, `leadGrammar` and `rewriteBindingOptions` as whole-grammar passes; `LeadEffect` and `LeadRefusal` | `copy`, `narrow`, the `lead` helper and the effect table: their logic moves, and the passes go |
| `renameGrammar` | the `rename` verb |
| `checkBindingPatches` | `alias` in a layer above the first |
| `BINDING_SET`, `markBindingSet`, `isBindingSet` and the effect gating in `wireWithBindingEffects` | every layer records effects |
| `semmetreeGrammar`, `completeLayer`, and `assertEnrichFixpoint` as a `semmetreeGrammar` step | the stock `grammar(enrich(base), wire(config))`, the pending base, and the completion check |
| `wireBindings` | the same lowering at every depth |
| the lift-name merge into the semmetree wire context | the record's `liftNames` |
| `UNBOUND_ENV`, `SMTREE_UNBOUND`, `importUnbound` | module selection |
| evaluate's synthetic injection, `groups:` body evaluation, pattern replacement and visible-externals rewrite; `desugarDivergences` and its diagnostic | the layer pass |
| evaluate's inherit helpers and wire-context draining | the record |
| wire's lazy `wrapRuleHook` | the eager pass in the externals callback |
| `transform` as an authoring export | `edit` |
| the literal `alias(sym(a), sym(b))` entry | `alias(name)` |
| `fieldRenameGrammar`, `fieldWrapGrammar` | the deriver writes `field` entries at sites it finds |
| `injects:`, and the record form of `groups:` | nothing: no grammar uses them |
| `bind.ts`'s private shape helpers | the shared predicates |
| the generated layer's `rename(…)`, `lead(…)` and `split(…)` lists | the `renames` export, `lead` entries and, from 2c, path entries |

## 12. Mechanisms chosen within the rulings

The rulings left these to the design. Each is stated in its section; this list is for review.

1. **How `wire` reaches its base** (§1.2). `enrich(base)` returns a pending base, and wire's externals callback completes it and runs the pass. That callback is the only one the runtime calls before it fixes the rule names.
2. **How completion reaches the parser** (§1.3, §6). Completion runs inside the pass, and its results return through the callbacks: rule bodies, the list callbacks, and the `conflicts` callback for the conflict sets.
3. **Where the record rides** (§1.6). On the start rule's body, the only value both runtimes keep by identity in their result.
4. **Where the fixpoint check runs** (§1.3). In every layer's completion, since a layer cannot know whether it is the top. The layer above reuses the checked enrichment instead of checking its base again.
5. **`narrow` rather than copies of the kept arms** (§5.1). Copies of arms would mint one rule per arm, and could not restrict a visible kind in place. The lead's rest side needs that restriction to stay byte-identical.
6. **Part copies carry their path in their name** (§4.1), so that a whole copy and a part copy of one source in one context never collide.
7. **`rename` leaves the old rule blank and unreachable** (§3.3), because the runtime's `grammar()` cannot remove a base rule. The start rule cannot be renamed.
8. **A copy's origin decides** whether it inherits options and which lead it belongs to (§1.7).

## 13. `eof()`

`eof()` is an authoring global, beside `blank()`. It builds `{ type: 'EOF' }`, which matches the end of the input and consumes nothing. Tree-sitter keeps a production that holds an `eof()` only when the `eof()` ends it: that production then needs end-of-input lookahead, and any other is dropped.

- **Where it is legal.** Only as the last step of one of the start rule's own productions, over the grammar's flattened productions. A repetition's productions are its repeat helper's, not the start rule's, so an `eof()` inside a repetition is refused even when the start rule holds the repetition.
- **Why so narrow.** The start rule always runs to the end of the input, so an `eof()` last in it changes nothing. The rule keeps `eof()` inert until a grammar has a use for it, and it widens when one does. The first candidate is the terminator pattern, `choice(';', '\n', eof())` ending each statement of a repetition, which is refused until then.
- **What is refused.** Each refusal is a blocking diagnostic, one per authored rule that holds a refused `eof()`. A repetition's refusal is reported on the rule that holds the repetition. A rule enrich mints from an authored one, such as a hoisted choice arm or a token's text, counts as part of the rule it was minted from, so a hoisted arm of the start rule keeps the start rule's position. A mint that an authored layer references by name is a rule of the grammar that layer composes, and a refusal inside it names that mint, except a token's text, which enrich itself references by name, so a refusal inside one names the rule that references it. Neither code can be expected: `expectDiagnostics` may not name `eof-not-last` or `eof-in-token`, since the fix is always to move the `eof()` or remove it.
  - `eof-not-last`: an `eof()` anywhere else: in a rule other than the start rule, inside a repetition, or followed by more steps in its production.
  - `eof-in-token`: an `eof()` inside `token` or `token.immediate`, since a token cannot match the end of input.
- **The compiler.** Normalize lowers `EOF` to blank, so `seq($.x, eof())` assembles as `seq($.x)` does.
