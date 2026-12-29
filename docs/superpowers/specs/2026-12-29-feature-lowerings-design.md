# Lowering a portable feature

**Status** — Proposed. The [portable API](2026-12-25-portable-api-design.md) already projects and builds a language's structures. This document proposes how to rewrite one unsupported construct. [Translation](2026-12-29-portable-translation-design.md) decides whether a whole input can be delivered. The [projects design](2026-12-25-projects-design.md) owns resolution, names, edits and publication.

## One rule for a feature

A lowering produces portable structures which use fewer or different features. The same rule applies when targeting an older version of the source language and when targeting a different language. It must work from the selected contracts. A test on a language's name belongs in neither a rule nor the playground.

The source feature owns the rewrite. For example, the object-literals feature knows what it means to turn data properties into map entries. The target map-literals feature says which entries it can build. The binding that flattens a wrapper, the generator that chooses a spelling, and the predicate that reads a projected name continue to do those jobs. None is a semantic rewrite.

Keep the vocabulary declarations free of runtime dependencies. Author executable rules in the shared transforms implementation, indexed by the existing feature identities, with fixtures beside them. Generate their registration and input checks from those identities. Reject a misspelled path, absent slot, undeclared feature dependency, ambiguous dispatch or invalid result shape when generating. Ordinary parsing, building and querying pay no cost to load the rules.

## Generated facts

Use the same resolved grammar bindings and build alternatives that produce `packages/<lang>/src/portable/{project,build,map,is,paths,query}.ts`. Generate a callable check for each build alternative, sharing the builder's decision logic. A runtime inspector can request a description of the selected alternative and the reason others fail. Keep this side output optional. Do not ship `.sittir` or inspect TypeScript declarations at runtime.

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

### A field with no target slot

The generated TypeScript read of `client.fetch(url)` includes `typeArguments: []`. The Python call builder rejects the field, even empty. The source binding must establish that this is the materialized default for an absent syntactic list. Only a rule with that evidence can omit it. Record its route and disposition. A nonempty `client.fetch<T>(url)` or a comment owned by that list prevents the omission. Apply the same test to empty parameter attributes. Never delete arbitrary empty arrays.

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
