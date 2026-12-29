# Lowering a portable feature

Tracked in [Sittir issue 1855](https://github.com/refactory-lang/sittir/issues/1855).

**Status** — Proposed. The [portable API](2026-12-25-portable-api-design.md) already projects and builds a language's structures. This document proposes how to rewrite one unsupported construct. [Translation](2026-12-29-portable-translation-design.md) decides whether a whole input can be delivered. The [projects design](2026-12-25-projects-design.md) owns resolution, names, edits and publication.

## One rule for a feature

A lowering produces portable structures which use fewer or different features. The same rule applies when targeting an older version of the source language and when targeting a different language. It must work from the selected contracts. A test on a language's name belongs in neither a rule nor the playground.

The source feature owns the rewrite. For example, the object-literals feature knows what it means to turn data properties into map entries. The target map-literals feature says which entries it can build. The binding that flattens a wrapper, the generator that chooses a spelling, and the predicate that reads a projected name continue to do those jobs. None is a semantic rewrite.

Keep the vocabulary declarations free of runtime dependencies. Use shared TypeScript for the executable rules. The proposed home is a separate entry point under `packages/common/src/transforms/`, keyed by existing feature identities, subject to vocabulary and package review. A feature owns the semantics. Its declaration folder gains no runtime imports. Generate a switch and direct calls with input checks. No runtime rule registry is needed. Reject a misspelled path, absent slot, undeclared feature dependency, ambiguous dispatch or invalid result shape when generating. Ordinary parsing, building and querying pay no cost to load the rules.

### Using Sittir on the rules themselves

Node, Bun and the browser worker can run the same TypeScript. Native execution is optional. First test a pure function that decides whether an object property may become a map entry given explicit plain-data, ordering and key facts. Project its TypeScript with the generated bindings, translate Boolean types and supported expressions, build and reparse Rust, compile it and compare every input with the source function. Reject unrecognized paths and slots. This tests the guard only. The dispatcher, property construction, comments and diagnostic routes remain TypeScript. Consider generated Rust for larger rules only after measuring a benefit and checking result, refusal and origin parity. Never compile user input as part of the playground.

In this proposal an obligation is a source path or slot to account for. Its disposition is the resulting path, explicit omission or warning. Evidence means the binding, feature or project fact justifying that choice. A witness is a test input. An occurrence route identifies one placement by parent, slot and list index. A feature rank is an order used to stop repeated rewrites. A partial preview is incomplete output with warnings. A contract here means the selected features and their slot constraints.

## Generated facts

Use the same resolved grammar bindings and build alternatives that produce `packages/<lang>/src/portable/{project,build,map,is,paths,query}.ts`. Start by exposing structured refusals from the generated strict builder, with path, slot and reason. For all-failure reporting, generate one decision function per alternative used by both checking and building. Fail generation on disagreement. The extra byte cost is unmeasured. One projector should optionally report source routes and spans. A runtime inspector can request a description of the selected alternative and the reason others fail. Keep this side output optional. Do not ship `.sittir` or inspect TypeScript declarations at runtime.

For each alternative, check the path in its parent slot, form, required and forbidden child paths, singular and list cardinality, order, holes, concrete vocabulary values, modifiers, options, feature prerequisites and defaults. Include what a grammar can read but cannot build. Respect distinctions between an absent slot, an empty list, an explicitly supplied sentinel and a present value. Recognize inherited fields using their winning binding. A projected field may read the same slot as another field. Visit the canonical storage occurrence once and expose the aliases as reads.

A shared feature type limits what code can ask for. It cannot establish that a particular structure builds. The generated check explains a refusal before construction. The strict target build and reparse remain authoritative. Fail generation or report a conformance defect if the check and builder disagree. Never catch an arbitrary exception to try a second interpretation.

## Rule contract

A rule declares the input feature, path or slot, the reason direct construction failed, required target support, a well-founded decrease and its output forms. Its implementation receives a source occurrence with its containing slot, the destination slot, feature evidence, policy choices and, when needed, project services. It returns either a candidate with source correspondences and conditions, or a refusal with the failing occurrence and an explanation. All of this is internal. No new public node method is required.

1. Prefer an exact mapping after validating the entire destination alternative. Compute dependent slots together. If one slot fails, let its containing feature inspect the original children before reporting failure. A parent may need to lower several children together.
2. Choose a rule by the exact unsupported feature, owning path and preconditions. Reject multiple viable rules unless the caller chose an applicable policy. Evaluate against the unchanged input. A failed rule leaves no effects.
3. Require every source occurrence, field, item, modifier and trivia location to be accounted for. Record the destination occurrences, a verified empty/default omission, or a diagnostic. Every introduced value has a reason. Where a key and a value both come from one identifier, retain both destinations.
4. Recursively check the replacement against its actual destination slot. Reject cyclic feature dependencies at registration. At runtime reject re-entry into the same unresolved obligation on the same source route and target alternative. A rule producing further lowerings must decrease its declared feature rank. Descending an existing child decreases source depth remaining. Refuse exhausted budgets with a diagnostic.
5. Preserve evaluation order, evaluation count, short-circuit behavior, reference identity, side effects and trivia. Only the project resolver can supply a fresh name. If that proof requires project context and there is none, refuse. A lossy alternative needs an explicit user policy and stays marked as a semantic change.

## Worked cases

### A missing destination slot is a binding question

The TypeScript read of `client.fetch(url)` includes `typeArguments: []`. Python refuses the field, even empty. Preserve the direct API's list behavior. Until the build policy is settled, report the refused slot. Do not introduce a lowering to delete it. A proposed generated build check may accept the empty list only where grammar facts establish that no participating grammar distinguishes that empty part from absence. A nonempty list, comments, or a meaningful explicit empty spelling require separate treatment. This proposal changes acceptance and needs a ruling before implementation. Keep the negative case `client.fetch<T>(url)`.

### Object-literals to map-literals

The feature declarations live under `packages/types/src/vocabulary/features/` in `object-literals/expression.ts` and `map-literals/expression.ts`. A first narrow rule requires an explicit plain-data use contract, a target accepting text keys and ordered map elements, and evidence that no prototype, property access, identity or mutation behavior is relied on. The inspector may preview a conditional mapping. It cannot certify the contract from the literal alone.

For the argument in `client.request({url: path})`, the target shape is as follows.

```ts
{
  $path: 'expression.collection.map',
  elements: [{
    $path: 'element.pair',
    key: {
      $path: 'literal.string',
      elements: [{ $path: 'literal.string.text', $value: 'url' }]
    },
    value: 'path'
  }]
}
```

The object becomes a map. `properties[0]` becomes `elements[0]`. The literal key becomes text, and the value keeps its original reference. For shorthand `{url}`, synthesize the text key and reuse the value exactly once. Escape using the target builder. Require an applicable key rule for the reverse direction. A computed name, duplicate key, special prototype key, spread, getter, setter or method has no first-rule mapping. Reject even a simple pair when the destination slot admits no map.

### Features needing more evidence

- `optional-chaining/expression.ts` and its optional-call feature require preserving receiver binding and short-circuiting. `next()?.send(expensive())` must evaluate `next()` once and skip the argument under the same condition. A rewrite that duplicates the receiver or evaluates the argument early is invalid. With no proven rule, attach a warning to the unsupported modifier.
- `named-arguments/argument.ts` needs resolved parameter correspondence, evaluation order, default handling and any required temporaries. Never infer order by sorting names.
- A target without the syntax for an existing feature may still admit the feature's lowered form. Exercise the same dispatcher with one language and two feature sets, including a disabled rule and a missing prerequisite.

## Acceptance

Run the [native witnesses](../probes/2026-12-29-browser-playground/README.md) and the [implementation plan](../plans/2026-12-29-browser-playground.md). Check direct success, a slot-only refusal, a grouped lowering, a cycle, ambiguity, one-to-many origins and a failed strict build. Compare the same results in both hosts and storage modes. Warn on every unsupported occurrence, even when several occur in one statement.
