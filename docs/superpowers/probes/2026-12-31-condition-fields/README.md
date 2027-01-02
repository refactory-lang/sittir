# Fields only a condition has

The trial behind [section 3.7 of the bindings spec](../../specs/2026-09-13-bindings-and-vocabulary-design.md#37-fields-only-a-condition-has) and [conditions on a portable path](../../specs/2026-12-25-queries-design.md#conditions-on-a-portable-path). It ran in a copy of the repo with [`declarations.diff`](declarations.diff), which applies to master `0d320aa2c`. Nothing of it was merged.

**Why it is needed.** On master, one condition over calls works in python alone. `ofType(engine.kinds.portable.expression.call).where(c => c.callee.eq('f'))` is refused in typescript ("callee is not a slot of import"), in rust ("not a slot of call_expression") and in c# ("not a slot of constructor_initializer").

| what was tried | result |
| --- | --- |
| 40 lines of declarations for python, rust, typescript, c#, go and java | each field stands once, beside its slot; the paths with a modifier inherit it. The reader finds 34, 200, 146, 219, 69 and 123 fields on the languages' paths, and the checks find nothing wrong |
| the types | `@semmetree/types` and its tests compile. The marker has to be an optional member, as `Modifier` is: as a required one, three tests fail, because an interface used as a data type then asks for a value that nobody can give |
| six mistakes ([`mistakes.mts`](mistakes.mts)) | each is reported with its path and field: a misspelled slot, a list, a field nothing there has, a slot given a new meaning with nothing said, a slot of another feature, no string |
| 68 examples in six languages ([`examples.txt`](examples.txt)) | all right |
| 19,338 calls in real files ([`files.mjs`](files.mjs)) | 19,227 have a name for what they call, 99.4% |

| files | calls | with a name | without, by what is called |
| --- | --- | --- | --- |
| typescript: 60 of semmetree's own | 4,704 | 98.7% | 46 calls, as in `it.each(rows)(…)`; 10 subscripts, as in `READS[mode]()`; 5 in parentheses; 1 `xs[0]!()` |
| python: 60 of the library's `json`, `http`, `email`, `asyncio` | 4,365 | 99.7% | 8 subscripts, 3 calls |
| rust: 40 of `semmetree-core` | 7,897 | 99.8% | 15 in parentheses, as in `(self.listed)(x)` |
| go: 60 of the library's `net`, `encoding` | 2,372 | 99.0% | 8 in parentheses, 8 function literals, 7 calls |

None of the 111 is a name that was missed.

**Why a name takes two steps.** `name: BoundTo<'property'>` would give `F<T>` for c#'s `o.F<T>(1)`, since its `property` is an instantiation. `'property.name'` gives `F`. It also leaves out rust's `o.0`, whose `property` is a number.

**What wasn't tried:** the recorder, the plan in Rust, the types of a condition, and leaving the fields out of the types of structures. [`ask.mjs`](ask.mjs) stands in for the first two. It answers from a parsed structure, so it can't tell `0x10` from `16`, and it joins a qualified name with dots. The packages have no slot `segment` yet; the script renames it after the parse.

**Running it,** from the repo root, with `<copy>` a copy that has the diff and `<built>` any built checkout:

```sh
pnpm exec tsx docs/superpowers/probes/2026-12-31-condition-fields/fields.mts <copy>      # writes fields.json
pnpm exec tsx docs/superpowers/probes/2026-12-31-condition-fields/mistakes.mts <copy>
node docs/superpowers/probes/2026-12-31-condition-fields/examples.mjs <built>
node docs/superpowers/probes/2026-12-31-condition-fields/files.mjs <built> go .go 60 "$(go env GOROOT)/src/net" "$(go env GOROOT)/src/encoding"
```
