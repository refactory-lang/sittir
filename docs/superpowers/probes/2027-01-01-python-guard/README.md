# Python's `case` guard is a kind of its own

A prototype of Task 1, Step 9 in [Kind names](../../plans/2027-01-01-kind-names.md). `python.patch` applies to `10289b9e9`, the branch `fix/python-assignment`, whose `expressionOrNamed` it needs.

Run: `gen --all` without the native build, 2,374 states, and the package type-checks. `[i for i in a if x := i]` and `[i for i in a if lambda: 0]` are refused. `[i for i in a if (x := i)]`, `[i for i in a if (lambda: 0)]` and `case b if x := i:` parse.

The plan's sketch had `serves: 'case_clause'` on the rule `guard`. The generator refuses it (`vocabulary-serves-unrelated`), and the rule works without it. Not run: the validators, the unit tests. Not written: the witnesses for `if_clause`.
