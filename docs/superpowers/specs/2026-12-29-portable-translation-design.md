# Translating between portable surfaces

Tracked in [Sittir issue 1658](https://github.com/refactory-lang/sittir/issues/1658).

**Status** — Proposed. Builds on [portable structures](2026-12-25-portable-api-design.md), the separate [feature lowering rules](2026-12-29-feature-lowerings-design.md) and the [project contract](2026-12-25-projects-design.md). This is the translation work reserved by the projects design. Rename, inline and extract retain their own plan.

The first result is a partial preview. Missing portable comment support blocks any claim of lossless translation for affected input. Project facts block declaration correspondence and fresh names. Follow [TextRef ownership](2026-12-16-textref-rendered-text-design.md) across engines. Transfer plain projected values and source routes between workers. A rule can succeed for a selected object while its parent call still has an unsupported slot.

## Decided for the playground

The user, 2026-12-29, requires that “every node and it's slots should map from the source portable surface to the target's either directly or a feature-level lowering” and that an untranslatable node should be shown as a warning. Both low-level and portable inspection must tell the same translation story.

The driver accepts source and target contracts, an input revision, explicit declaration correspondence where needed, and accepted feature policies. A successful result contains the verified target structure, rendered text, source and target ranges, decisions and diagnostics. An incomplete result carries the same evidence where available and a **partial preview**. No project is changed. Saving or applying translated code is outside this operation.

## Where each decision happens

The worker runs this flow with the same generated modules as a native caller.

```mermaid
flowchart TD
    A[Live source tree] --> B[Project with source bindings]
    B --> C{Accepted by target slot and form?}
    C -->|Yes| D[Record direct mapping]
    C -->|No| E{Applicable feature rule?}
    E -->|Yes| F[Lower and recheck target shape]
    E -->|No| W[Located warning]
    F -->|Verified| G[Build with target engine]
    F -->|Refused| W
    D --> G
    G --> H[Render, reparse and check]
    H -->|Mismatch| W
    H -->|All obligations met| I[Complete output]
    W --> J[Partial preview only]
```

1. **Read once.** Parse into an ordinary tree. Project the same-language live node with the generated portable projector. Use its carried-value callback. Request occurrence routes and spans as an optional generated side output, before flattening. A parse error, unclaimed kind or opaque engine node produces a located warning. Never give a source-engine handle to a target builder or a UI serializer.
2. **Enumerate the input.** For each canonical occurrence, record its portable path, parent slot, list position where applicable, form and source range. Include bare text leaves, flags, modifiers, options, holes, defaulted values, trivia on empty lists and conditional material. Count distinct occurrences of equal text separately. A bare string gets its interpretation from its binding and parent slot.
3. **Match in context.** Consult the generated destination build alternatives. Check both directions. Every supplied field must fit and every required target field must be satisfied. Direct mapping requires compatible meaning, placement, cardinality, modifiers and content. Matching a path name or a read guard alone is insufficient. A conventional target syntax choice can be direct when the binding proves the same meaning.
4. **Lower or warn.** Ask the owning feature for any failed obligation. Record the rule, preconditions and affected source and target routes. Check any generated children. An unsupported node never hides issues in its siblings or children. Diagnose the first unsupported slot on the smallest meaningful occurrence, retain related sites and mark the parent incomplete. Aggregate identical messages in the UI while retaining all affected sites.
5. **Verify the result.** Build using the selected target's own engine. Render with its printer, parse again with its grammar and compare the new projection against the intended target including paths, slots, order, multiplicity, modifiers, literal values and references. Normalize only registered representation choices. Tie navigation to actual printed ranges with the printer's correspondence data. Never locate a target by searching for the same spelling.
6. **Publish a preview.** A complete preview requires total coverage, no unresolved assumptions, a successful target round trip and the required resolution checks. Incomplete output may show an explicitly marked gap at the nearest independently printable statement. Preserve source text beside the gap. Any placeholder exists only in the display. Never substitute an identifier, a null value, an empty block or a comment in a purportedly complete target.

## Evidence carried with a result

Each revision keeps an ordered list of decisions. A route is relative to a revision and a file. Changing the target, rule set or either contract invalidates the result. The browser receives data by value.

| Information | What to retain |
| --- | --- |
| Input | File revision, UTF-8 byte range, occurrence route, path, slot or modifier, index and original value category |
| Direct | Target route and selected build form, plus the binding evidence for any absent default |
| Lowered | Feature, rule and policy, consumed routes, introduced values and every destination route |
| Warning | Source occurrence, exact failing requirement, reason, related routes, alternatives and the nearest preview gap |
| Verification | Target revision and printed ranges, reprojected shape, resolution outcome and whether publication is blocked |

A route can have several destinations. Several inputs can contribute to one destination. Test that every source obligation is covered exactly once as direct, consumed by one lowering, or unresolved, and that every resulting target value has an origin or declared default. Count nodes and slots separately. A directly compatible parent with a failed child cannot be reported as fully translated. Do not count an inherited read projection twice.

## Scope and semantic limits

- The source of structural support is generated portable code. A feature-composed type is an authoring check. It cannot prove an arbitrary target value is valid. Portable predicates and their read aliases do not grant write access.
- The user or project supplies correspondence between declarations. Identical names do not establish that a target library implements the same behavior. Keep unverified external calls visibly conditional. Resolution, fresh temporaries, control flow and project-wide checks belong to the project. Refuse a rule needing those services in single-file mode unless they are present.
- The portable API currently may carry nodes and lose trivia. Compare projected coverage to the source side records, including directives and comments. If evidence cannot establish coverage, warn and prohibit complete output. A lossless result is gated on trivia support.
- In the first browser release the same feature rules run in the worker. Rust handles parsing, reading, querying and rendering. Generated TypeScript and shared transforms supply projection, rule dispatch, target construction and correspondence. No second browser grammar or pairwise translator is permitted.

## First paired tests

| Source | Required observation |
| --- | --- |
| `client.fetch(url)` | Match the member call and its arguments. Record the proven treatment of the empty type argument list. Check external declaration correspondence separately. |
| `client.fetch<T>(url)` | Warn at `typeArguments[0]` without an applicable rule. Never use the empty-list treatment. |
| `client.request({url: path})` | With a declared data-use policy, show the object, entry, key and value mappings to a Python dictionary. Without it, show the missing evidence. |
| `client?.ping(url)` followed by a valid call | Retain the unsupported modifier and original range, show the next mapping, mark the output partial. |
| Python `client.ping(url=url)` | Refuse to invent positional arguments when the target declaration is unknown. |
| Two identical calls, empty-list comments, a malformed child and non-ASCII text | Preserve separate routes and ranges. Account for every comment, error and hole or warn at its source. |

See the [prototype and native probe](../probes/2026-12-29-browser-playground/README.md) for the distinction between UI examples and verified engine behavior, and the [implementation plan](../plans/2026-12-29-browser-playground.md) for acceptance gates.
