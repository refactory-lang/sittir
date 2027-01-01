# What Python's `x = a` reads as

The trial behind "Python's `x = a` is an assignment" in the [bindings spec](../../specs/2026-09-13-bindings-and-vocabulary-design.md#41-features), run on master `03d0f75b4` in copies of the whole tree. Nothing of it was merged.

| copy | change | `x = a;` into Python | Python's `x = a` into TypeScript |
| --- | --- | --- | --- |
| master | none | `x := a` | refused |
| the claim only | `assignment_untyped` claims `expression.assignment` | `x := a` | `x = a;` |
| **both halves** | the same, and `:=` is no statement | **`x = a`** | **`x = a;`** |
| both halves and the default | also `variant('untyped', { default: true })`, and the generator reads it for the builder by itself | the same; `build.expression.assignment(…)` by itself gives `x = a` | the same |
| only the build | the claims in the other order, and `:=` is no statement | refused by `statements` | refused |

- **The claim alone isn't enough.** While a statement takes both forms, the build tries the narrower one first, and `named_expression` takes only a name.
- **A claim that only builds** has no test and stands below the one that is read. With the test `(identifier)` it was read instead.
- **A slot takes a path only through a kind that reads as it.** That is why "only the build" is refused.
- **The parser** goes from 2,340 to 2,242 states.

**What the trial's grammar gets wrong:** a lone expression as a statement, `f(x)`, read as a raw node, because `expression_statement_tuple` takes one item without a comma. It also drops the witness `x = a as b`, whose reading changes. Python's corpus was not run.

**The census** ([`count.py`](count.py), CPython's library, 47,963 assignments): 52% are a name's first in its scope, 19% assign a name again, 20% an attribute, 5% a tuple, 4% a subscript, 1% are chained.

**A new variable instead of an assignment** ([`loop.rs`](loop.rs)): in a loop over 0, 1 and 2, `x = x + i` ends at 3 and `let x = x + i` at 0.

**Other tools on [`loop.py`](loop.py):** pscript 0.8.1 writes one `var` for `x` at the top of the function and leaves the assignments. py2many 0.9 writes `let mut x` for the first and `x = …` after it.

| file | |
| --- | --- |
| [`both-halves.diff`](both-halves.diff) | the grammar, the claims and the generator lines of the fourth row |
| [`build.mjs`](build.mjs) | reads and builds every example, in both directions |
