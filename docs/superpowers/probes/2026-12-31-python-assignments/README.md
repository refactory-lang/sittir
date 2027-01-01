# What Python's `x = a` reads as

The trial behind "Python's `x = a` is an assignment" in the [bindings spec](../../specs/2026-09-13-bindings-and-vocabulary-design.md#41-features), run in copies of the whole tree. Nothing of it was merged. The first five rows ran on master `03d0f75b4`, the last one on `ca3db05de`, which has the mark `(#set! default)` in the bindings.

| copy | change | `x = a;` into Python | Python's `x = a` into TypeScript |
| --- | --- | --- | --- |
| master | none | `x := a` | refused |
| the claim only | `assignment_untyped` claims `expression.assignment` | `x := a` | `x = a;` |
| **both halves** | the same, and `:=` is no statement | **`x = a`** | **`x = a;`** |
| both halves and the default | also `variant('untyped', { default: true })`, and five lines in the generator that read it for the builder by itself | the same; `build.expression.assignment(…)` by itself gives `x = a` | the same |
| only the build | the claims in the other order, and `:=` is no statement | refused by `statements` | refused |
| **both halves and the mark** | the claim has `(#set! default)`, the generator is unchanged, and the grammar is corrected (below) | **`x = a`**, also from the builder by itself | **`x = a;`** |

- **The claim alone isn't enough.** While a statement takes both forms, the build tries the narrower one first, and `named_expression` takes only a name.
- **A claim that only builds** has no test and stands below the one that is read. With the test `(identifier)` it was read instead.
- **A slot takes a path only through a kind that reads as it.** That is why "only the build" is refused.
- **The mark does what the generator's lines did.** Of all the paths python builds, only `expression.assignment` changes: the builder by itself writes `x = a`, and `x := a` is left to the 54 places inside expressions.
- **`{ default: true }` isn't needed then.** With it as well, the direct API's `assignment(…)` becomes a function of its own, and each build of a `declaration.variable` tests more.

**What the first grammar got wrong, and the last one corrects:**

| source | first | corrected |
| --- | --- | --- |
| `with open(f) as g:` | has no rule: the one it shares with the statements has no `as` | `with_item` takes that rule or an `as_pattern` |
| `f(x)` as a statement | a raw node: a bare tuple took one item without a comma | a call, and `x,` is the tuple |
| `x, y := a, b`, `x = a, y := b` | accepted, as on master | refused, as CPython does |
| states of the parser, 2,340 before | 2,242 | 2,352 |

Two things are still open. The build table names the tuple's builder `expressionStatementTuple` instead of `expressionStatement.tuple`, because the trial writes the rule anew. And `return x := a` is still accepted, which CPython refuses. The witness `x = a as b` is dropped in the trial, since its reading changes. Python's corpus was not run.

**The census** ([`count.py`](count.py), CPython's library, 47,963 assignments): 52% are a name's first in its scope, 19% assign a name again, 20% an attribute, 5% a tuple, 4% a subscript, 1% are chained.

**A new variable instead of an assignment** ([`loop.rs`](loop.rs)): in a loop over 0, 1 and 2, `x = x + i` ends at 3 and `let x = x + i` at 0.

**Other tools on [`loop.py`](loop.py):** pscript 0.8.1 writes one `var` for `x` at the top of the function and leaves the assignments. py2many 0.9 writes `let mut x` for the first and `x = …` after it.

| file | |
| --- | --- |
| [`both-halves.diff`](both-halves.diff) | the grammar, the claims and the generator lines of the fourth row |
| [`mark.diff`](mark.diff) | the claims and the corrected grammar of the last row |
| [`statements.mjs`](statements.mjs) | what reads and what is written with them, `with … as` and the builder by itself included |
| [`build.mjs`](build.mjs) | reads and builds every example, in both directions |
