# Python receiver census

What a python method's first parameter is, for the vocabulary plan's § R rows (`docs/superpowers/plans/2026-12-03-vocabulary-compiler-names.md`): `self` and `cls` are implicit in a method, a method's receiver is an axis (`declaration.member.method`, `.class`, `.static`), and a `def` whose first parameter fails the name test reads as a function declared in the class body.

`census.py` walks every class in a python source tree with Python's own `ast` and puts each `def` a class body states into exactly one row, named for the plan row that decides it. It walks every class, nested ones included, and counts each `def` its body states, directly or under an `if`, `try` (`except*` too), `with`, `for`, `while` or `match` (R5). A `def` inside a method's own body is not counted.

```bash
python3 docs/superpowers/probes/2026-12-09-python-receiver-census/census.py            # the running interpreter's stdlib
python3 docs/superpowers/probes/2026-12-09-python-receiver-census/census.py <directory> # any tree
```

`results.txt` is the run on CPython 3.15.2's standard library, `site-packages` and test directories excluded: 13,761 methods in 760 files.
