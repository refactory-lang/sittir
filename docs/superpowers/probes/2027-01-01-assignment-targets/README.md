# What can be assigned to: the grammar layers

A prototype of Steps 1 to 3 of Task 2 in [Slots take what builds](../../plans/2027-01-01-slots-take-what-builds.md): `_target_expression` in six languages, and the claims in `bindings.scm` that follow from it. One patch per language, each on master at `98b452517`.

```sh
git apply docs/superpowers/probes/2027-01-01-assignment-targets/go.patch
docs/superpowers/probes/2027-01-01-assignment-targets/tools/generate.sh go
```

## What was run

| | states | files compared with today's parser | different | samples |
|---|---|---|---|---|
| c# | 9,455 → 11,487 | 1,200 of Jellyfin | 0 | 20 of 20 |
| rust | 5,139 → 5,649 | 1,200 of crates | 0 | 17 of 17 |
| go | 2,064 → 2,108 | 1,500 of the standard library | 2 | 11 of 11 |
| java | 1,218 → 1,278 | 600 of the JDK | 0 | 7 of 7 |
| typescript | 9,262 → 9,273 | 300 of matter.js | 0 | 8 of 8 |
| python | 2,395 → 2,400 | 400 of the standard library | 0 | 6 of 6 |

- Trees were compared node by node, with the new forms' names put back (`unary_expression_deref` as `unary_expression`).
- Go's two files: `iota++`, where `iota` now reads as the name it is, and the compiler's own test that `<-c = 0` is an error.
- `gen --all` runs through for each, without the native build. Each generated package and each grammar layer type-checks without an error.

**Not run:** the native build, the validators, the unit tests, all six together. **Not written:** assignment as a form of `binary_expression` (Step 4), the vocabulary and its alias (Step 5), the types `Target` and `AnyWithTarget` (Step 6), and the claim on the hidden rule. `trial/` holds the scripts that tried Step 4 on a generated `grammar.json`: it generates for all but c#, and its trees weren't compared.

## What the layers showed

- **Go: `*p` needs the rank of a unary expression as a target too.** `_target_expression` has `prec(6, $.unary_expression_deref)`. Without it `*p++` is refused. The comparison of 800 files didn't show that, the samples did.
- **Go: the list of targets is an edited copy of `expression_list`.** Written out as a rule and aliased, it gets the name `target_list`.
- **C#: the group of a name, a member, a subscript and `this` has to be named, not copied.** `_primary_expression` made with `narrow.except` repeated two of them, and 379 of 600 files read differently. The group doesn't belong in `supertypes`: there it gives `ir.ts` a route to an empty group, which doesn't type-check.
- **C#: most samples can't be witnesses.** Upstream takes an `lvalue_expression` only, so `a + b = c` and `-a = 1` were refused there already. `(a, b) += t` is the one that upstream takes.
- **Typescript: a rule can't change its name.** `_target_expression` is a copy of `_augmented_assignment_lhs`, and `augmented_assignment_expression` names the copy.

## What changes for users

- New kinds: `unary_expression_deref` and `unary_expression_operator` in go and rust, `assignment_expression_plain` and `assignment_expression_compound` in c#.
- Two type tests say it: java's `operand-kinds.test-d.ts` refuses `a++` as the operand of `++`, and rust's `strict-row-own-node.test-d.ts` has a row for `unaryExpressionDeref`. Both are in the patches.

## Tools

From the root of a checkout that has the patch:

- `tools/generate.sh <grammar>`: the parser, the generated bindings layer, then everything else `gen` writes.
- `python3 tools/samples.py targets`: what has to parse and what has to be refused. `samples.py nodes` has the samples of [one node per declaration](../2027-01-01-one-node-per-declaration/README.md).
- `python3 tools/compare.py <old checkout> <new checkout> <grammar> <extension> <folder> <files> [new-name=old-name …] [-wrapper …]`: both parsers on the same files, tree by tree.
- `python3 tools/show-rule.py packages/<grammar>/.smtree/src/grammar.json <rule …>`: a generated rule on one line.

The scripts in `trial/` name folders of the session that wrote them. They show how the numbers in the plan came about and don't run as they are.
