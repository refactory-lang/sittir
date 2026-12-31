# Translating between portable surfaces

Tracked in [Sittir issue 1658](https://github.com/refactory-lang/sittir/issues/1658).

**Status** — Proposed. Builds on [portable structures](2026-12-25-portable-api-design.md), [Lowerings](2026-12-30-lowerings-design.md) and the [project contract](2026-12-25-projects-design.md). This is the translation work reserved by the projects design. Rename, inline and extract retain their own plan.

The first result is a partial preview. Missing portable comment support blocks any claim of lossless translation for affected input. Declaration correspondence and fresh names require project facts. Follow [TextRef ownership](2026-12-16-textref-rendered-text-design.md) across engines. Transfer plain projected values and source routes between workers. A lowering can succeed for a selected object while its parent call still has an unsupported slot.

## Decided for the playground

Account for every source node and slot. Show a direct mapping, a lowering or a warning at that occurrence. Both low-level and portable inspection must tell the same translation story.

Each contract specifies the selected features and slot constraints. The driver takes both contracts, the input revision, any named preferences, facts supplied by the caller and any required declaration correspondences. A route identifies one occurrence by its parent, slot and list index where applicable. Evidence records the binding, caller or project fact that justifies a decision. A successful result contains the verified target structure, rendered text, source and target ranges, decisions and diagnostics. An incomplete result carries the same evidence where available and a **partial preview**. No project is changed. Saving or applying translated code is outside this operation.

## Where each decision happens

A whole-file translation and a single foreign attachment both use the destination's public build. The latter starts at the incoming subtree in its actual slot. Unrelated source and host branches stay outside that transfer. Translation observes one top-down destination build. It supplies correspondence and observes decisions exposed through the public surface of [the target's bound functions](2026-12-30-lowerings-design.md#9-how-it-is-built). It neither pre-lowers the whole tree nor builds it again after choosing paths. The [portable transfer rule](2026-12-25-portable-api-design.md#moving-between-engines) applies before the first translation decision, including a direct match. The input is the requested file or explicitly selected subtree. Fully decompose that input even when source and target share an engine. Materialize source-backed text, including TextRef slices, while the owner is live.

A warning during preparation permits the operation to continue once the source dependency is resolved. If a carried node or its text remains unavailable, report that route and keep the input in the source engine. Independently prepared siblings may supply a partial preview. Never pass the target an incomplete file, an invented hole or source text in place of structure. Distinguish this from a fully materialized input with unsupported target forms.

```mermaid
flowchart TD
    A[Project source and record routes] --> M{Independent of source?}
    M -->|No| R[Warn and materialize at source]
    R -->|Recovered| B
    R -->|Unresolved| H
    M -->|Yes| B{Build from target root}
    B -->|Accepted directly| C[Record direct mapping]
    B -->|Lowered| D[Record chosen name and origins]
    B -->|Refused| E[Locate warning and continue with siblings]
    C --> F[Check coverage and correspondence]
    D --> F
    F -->|Complete| G[Render, reparse and verify]
    F -->|Gap| H[Partial preview]
    E --> H
    G -->|Mismatch| H
    G -->|Verified| I[Complete preview]
```

1. **Prepare the input.** Use the public source engine to parse and its portable `project` to obtain a structure. Record occurrence routes and spans before flattening. Finish all structural reads, including lists and trivia. Use the carried-value callback for diagnostics. Report a parse error, recovery token, unclaimed kind or opaque node at its route. An unresolved warning blocks the affected input. Check structures supplied by callers too. Never give a source-engine handle to a target builder or UI serializer.
2. **Enumerate the input.** For each canonical occurrence, record its portable path, parent slot, list position where applicable, form and source range. Include bare text leaves, flags, modifiers, options, holes, defaulted values, trivia on empty lists and conditional material. Count distinct occurrences of equal text separately. A bare string gets its interpretation from its binding and parent slot.
3. **Build in context.** Enter the target's public portable builder at the selected root. Use only the public surface, including for projection and any nested construction. Let the chosen form or lowering request its children through the same surface. The generated strict builder checks the resulting form in the actual parent slot. Check every supplied field and every required target field together. Direct mapping requires compatible meaning, placement, cardinality, modifiers and content. A read alias grants no write access. Record an omitted default only with binding evidence. The [portable build](../specs/2026-12-25-portable-api-design.md#4-what-a-build-takes) decides whether an empty list at a missing slot means absence.
4. **Record the build's choice or refusal.** Delegate selection to [Lowerings](2026-12-30-lowerings-design.md#3-which-one-applies). For a missing path, record its shortest missing prefix and the feature it identifies. For each lowering, record the required target features and the name actually used. The builder can also [refuse the text of a supported form](2026-12-30-lowerings-design.md#5-when-the-target-has-the-form-but-refuses-the-text). In that case, record the refusal and any change from the preferred form. Never infer a missing feature from an arbitrary exception. Follow [nested calls](2026-12-30-lowerings-design.md#nested-calls-and-cycles) on original children and on newly created forms. Record the ordered steps against their original source routes. Check the final result in its destination slot. A cycle is a located failure with the participating paths. A missing fact or unresolved reference stays a warning. Locate it at the smallest relevant occurrence, retain related sites, mark the parent incomplete and continue through children and siblings.
5. **Verify the result.** Use the public target engine to render the completed root, parse the result and compare the new projection against the intended target including paths, slots, order, multiplicity, modifiers, literal values and references. Normalize only registered representation choices. Tie navigation to actual printed ranges with the printer's correspondence data. Never locate a target by searching for the same spelling.
6. **Show a preview.** A complete preview requires total coverage, no unresolved assumptions, a successful target round trip and the required resolution checks. Incomplete output may show an explicitly marked gap at the nearest independently printable statement. Preserve source text beside the gap. Any placeholder exists only in the display. Never substitute an identifier, a null value, an empty block or a comment in a purportedly complete target.

## Formatting literals

Pass the exact value and any explicit structure through the target's public builders. The shared [`coerceScalarFormatting` switch](2026-12-25-formatting-design.md#literal-preferences) enables target spelling preferences at construction. For example, `0Xdeadbeef` can become `0xDEAD_BEEF` without a lowering. If a lowering changes the form, record that decision separately from the final builder's spelling choice.

When evidence is requested, retain the target route, resolved preference and stored spelling. Include the original spelling only if available. Verify the decoded value, type and intended target form independently of the spelling. A quoted key may change delimiters while its text stays identical. Identifier case never applies to the contents of a string.

## Applying identifier conventions

Translation passes the original spelling to the destination’s public `build.identifier()`. The [non-structural formatting switch](2026-12-25-portable-api-design.md#non-structural-formatting) enables the same mechanical formatting at construction as in loose low-level builds. The stored target name is the spelling that reads, queries and rendering see. Conventions can run on an isolated identifier, before any project exists. A supported target path can still apply a convention. This step never selects a lowering or invokes a rename. There is no second traversal.

### Word boundaries

Proposed starting rules for all targets use `_` between words, a lowercase letter or digit followed by uppercase, and the last capital of an acronym before a lowercase run. Keep trailing digits with the preceding word. For example, `parseHTTPResponse2` splits into `parse`, `HTTP` and `Response2`. Preserve leading and trailing underscores. Use the target's existing identifier validation for the result. For the first implementation preserve a name unchanged if its body contains characters outside ASCII letters, digits and underscore, if it consists only of underscores or if the grammar declares `preserve`. The sets of supported cases and their spellings are proposed.

| Target convention | Result for `parseHTTPResponse2` |
| --- | --- |
| `camelCase` | `parseHttpResponse2` |
| `snake_case` | `parse_http_response2` |
| `SCREAMING_SNAKE_CASE` | `PARSE_HTTP_RESPONSE2` |
| `PascalCase` | `ParseHttpResponse2` |

Normalize words to lowercase before joining, capitalizing the initial of each required word. Join with one underscore for either snake case and no separator for either joined case. Uppercase all words for `SCREAMING_SNAKE_CASE`. For an invalid result, including a reserved word the target cannot represent, use the existing located build diagnostic. Do not invent a suffix or silently retry with different casing.

### What the toggle can change

With a `snake_case` default, `getUserID(userID)` becomes `get_user_id(user_id)`. The string argument in `log("userID", userID)` stays `"userID"`. In a shorthand property, a single identifier is one occurrence. Recasing it can also change the resulting property key. If a lowering creates a text key and an identifier value instead, only the latter is eligible.

- `userID` and `user_id` both become `user_id`. Do not deduplicate, disambiguate or claim the absence of a collision.
- A declaration slot configured for `SCREAMING_SNAKE_CASE` can turn `maxRetries` into `MAX_RETRIES` while a use in a default slot becomes `max_retries`. Only a syntactic rule at the use site can change that selection.
- `client.getUserID` can become `client.get_user_id` even for an external API. The switch cannot tell which API the name denotes.

Record the original spelling, chosen convention, final spelling and route for changed identifiers when translation evidence is requested. Compare the reparsed identifier with the stored target spelling without formatting it again. It proves no reference correspondence. Existing checks for a semantically verified translation remain independent and must still pass. An unresolved reference can block that claim without blocking mechanical conversion.

## Evidence carried with a result

Each revision keeps an ordered list of decisions. A route is relative to a revision and a file. Changing either contract, the target, `coerceScalarFormatting` or its resolved scalar options, preferences, available lowerings, supplied facts or the project revision invalidates the result. The browser receives data by value.

| Information | What to retain |
| --- | --- |
| Input | File revision, UTF-8 byte range, occurrence route, path, slot or modifier, index and original value category |
| Direct | Target route and selected build form, plus the binding evidence for any absent default |
| Lowered | Missing and required features, preference or override, actual name, facts used, consumed routes, introduced values and every destination route |
| Warning | Source occurrence, requirement, reason, resolved or unresolved status, related routes and any preview gap |
| Verification | Target revision and printed ranges, reprojected shape, resolution outcome and whether publication is blocked |

A route can have several destinations. Several inputs can contribute to one destination. Classify each source occurrence and slot exactly once as direct, consumed by a lowering, or unresolved. Nested rewrites of one occurrence contribute ordered evidence to the same decision. Intermediate forms add no source occurrences. Every resulting target value needs an origin or a declared default. A resolved warning annotates a decision without counting as another mapping. Count nodes and slots separately. A directly compatible parent with a failed child cannot be reported as fully translated. Do not count an inherited read projection twice.

## Scope and semantic limits

- The source of structural support is generated portable code. A feature-composed type is an authoring check. It cannot prove an arbitrary target value is valid. Portable predicates and their read aliases do not grant write access.
- The user or project supplies correspondence between declarations. Identical names do not establish that a target library implements the same behavior. Keep unverified external calls visibly conditional. Resolution, fresh temporaries, control flow and project-wide checks belong to the project. Refuse a lowering needing those services in single-file mode unless they are present.
- Verify projected coverage against the source records, including comments and directives. Missing material blocks admission. Apply the same check to the target reparse before comparing structures.
- The proposed worker uses the same generated portable build as a native caller. Start with structured refusals (path, slot and reason). The inspector consumes diagnostics from that public operation. If routes or detailed decisions are missing, extend the public reporting contract first. Translation never reconstructs private builder decisions. The extra generated bytes per language are unmeasured.
- [Comment lowering](2026-12-30-lowerings-design.md#7-the-lowerings-for-comments) runs in the build. Preserve the source routes of every comment in a group and report any change in what it documents. Follow [when a lowering runs](2026-12-30-lowerings-design.md#6-when-it-runs). For an automatic rewrite, record which facts the structure, caller or resolver supplied. For a change of meaning, record the explicit choice and show its effect even if the target reparses.

## Start with a literal

For a target without raw strings, take Rust `r"a\b"`. The [literal inventory](../probes/2026-12-31-literal-lowerings.md) proposes writing an ordinary string with an escaped backslash. The raw form's value can be one owned text leaf because that is what its binding declares. The ordinary form needs a text part, an escape and a second text part. A slice covering the entire quoted input cannot replace those parts. Verify the target reads the three characters `a`, backslash and `b`. A detached copy of the source spelling alone proves nothing about its structure.

## What one preview can prove

As a later example, for `client.request({url: path})`, suppose the target lacks `object-literals`, supports `map-literals` and accepts a map in the argument slot. Under the proposed `map` lowering, the caller or project resolver must establish plain-data use. Without that fact, warn at the object even if the caller selected `map`. When all conditions hold, lower automatically and show how the Python preview `client.request({"url": path})` was built.

| Source | Target | Evidence still needed |
| --- | --- | --- |
| Object argument | Map in the same argument position | The destination admits that form and the data contract holds |
| `properties[0]` | `elements[0]` | Entry order and evaluation count are preserved |
| Key `url` | String key `"url"` | The key is literal and the target builder can spell it |
| Value `path` | One use of `path` | The reference still denotes the intended value |
| Enclosing call | Member call | The declarations correspond and the target accepts every argument |

For shorthand `{url}`, one source occurrence supplies both the text key and the value reference. Record both destinations and evaluate the value once. Even a verified map leaves the call partial if the declaration correspondence is missing.

## Paired tests

| Source | Required observation |
| --- | --- |
| A direct call with two raw multiline arguments targeting ordinary strings | Enter the call first. For each argument, record both string rewrites against its own route. Reuse the bound functions, never their results. |
| A nested lazy list with a source-backed escape | Finish all items and text, dispose the source, then verify the same target bytes as the owned input. |
| A carried child the source can decompose | Preserve a resolved warning at its route and produce the same complete result. |
| `client.fetch(url)` | Match the member call and its arguments. Record `typeArguments: []` as direct absence where no grammar distinguishes the two cases at that path and slot. Check external declaration correspondence separately. |
| `client.fetch<T>(url)` | On a target without type arguments, name the missing feature at `typeArguments[0]`. Never omit the supplied type. |
| Python `@cache()` versus `@cache` | A target lacking that slot cannot drop the explicit empty argument list. |
| Rust `/// a` followed by `/// b` on the same side of a declaration, targeting TypeScript | Retain both origins for one preferred doc block. With the `line` override, record two line comments. |
| Rust `/// see */x` targeting TypeScript | Record the refused doc block and the actual `line` choice for the same input. |
| `client?.ping(url)` followed by a valid call | Retain the unsupported modifier and original range, show the next mapping, mark the output partial. |
| Python `client.ping(url=url)` | Refuse to invent positional arguments when the target declaration is unknown. |
| Two identical calls, empty-list comments and non-ASCII text | Preserve separate occurrence routes, trivia and byte ranges. |
| A malformed child inside an otherwise supported call | Warn at the child. While unresolved, keep the file local. Verify a fully materialized sibling independently. |

See the [prototype and native probe](../probes/2026-12-29-browser-playground/README.md) for the distinction between UI examples and verified engine behavior, and the [implementation plan](../plans/2026-12-29-browser-playground.md) for acceptance gates.
