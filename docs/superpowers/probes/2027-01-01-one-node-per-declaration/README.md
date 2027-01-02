# One node per declaration: the grammar layers

A prototype of [One node per declaration](../../plans/2027-01-01-one-node-per-declaration.md) for python, typescript and rust, each patch on master at `98b452517`. The tools are those of [assignment targets](../2027-01-01-assignment-targets/README.md#tools).

| patch | task | states | files compared | surrounding nodes gone | other nodes that differ | samples | `gen --all` |
|---|---|---|---|---|---|---|---|
| `python.patch` | 1 | 2,395 → 2,517 | 600 of the standard library | 2,750 | 0 | 6 of 6 | stops at the portable builders |
| `typescript.patch` | 2 and 4 | 9,262 → 9,547 | 106 `.d.ts` of typescript, 600 of matter.js | 1,019 | 0 | 14 of 14 | runs through, the package has type errors |
| `rust-fields-and-variants.patch` | 3, in part | 5,139 → 5,157 | 500 of crates | 4,060 | 0 | | runs through, the package type-checks |
| `rust-items.patch`, on top of it | 5 | 5,157 → 7,517 | 600 of crates | 4,842, those of the first patch included | 0 | 13 of 13 | stops at the vocabulary |

"Other nodes that differ" counts a node whose kind or whose end isn't there before and after. In typescript the `automatic_semicolon` after a method is left out of the count: it belonged to the surrounding node and goes with it, in 45 of the 600 files. In rust an `attributed_element`, which now also stands around an expression outside an array, is left out.

**Not run:** the native build, the validators, the unit tests. **Not written:** rust's parameters and type parameters, `attribute` joining `attribute_item`, the distances that a printed attribute or `declare` keeps.

The typescript patch and that of the assignment targets add lines at the same place, and both blocks stay. The patches of python and rust apply on top of the other prototype's as they are.

## What is missing for each

**Python: the generator has to learn that a node says something about itself.** `@staticmethod`, `@classmethod`, `@property`, `@x.setter` and `@override` are facts that a container states about the node it holds (`PortableFact`), since the decorators stood on the surrounding node. Now they stand on the method. The generator stops twice:

- `cannot test method_declaration as declaration.member.accessor.setter: eq does not compare one capture with one text`. The setter's claim compares the decorator's object with the method's name, and a test on the node itself compares with a fixed text only.
- Without that comparison: `method_declaration as declaration.member.method.class.private_name compares parameters and name with texts beside a test a build of declaration.member.method cannot make`.

The claims are written as they should be (`packages/python/bindings.scm` in the patch). With this, `where((m) => m.is('override'))` has a plan on the method and no longer depends on its context.

**Typescript: an object literal's methods.** A method takes decorators, and an object literal holds a narrower copy of each form without them. It can't be the other way round: `shown-copy-not-narrowing` refuses a copy with more slots than its source. Two faults remain in what is generated:

- `src/factories/overlays/routes.ts` declares `object$items` three times, once per copied form. The same error stops `tool vocabulary-features`.
- `src/portable/build.ts` has 98 type errors where an object's properties take a method.

Without the three copies the package's own source has no type error. 37 errors more are in tests. Most name `ambientDeclaration` or `classBodyMemberMethod`. **Some show a change of the API:** `ir.variableDeclaration(a, b)` takes its declarators as arguments today, because they are its only slot. With `declare` it has two, so it takes an object (`sole-slot-spread.test.ts`). `global { }` without `declare` outside a module parses in this layer. Two copies, one with and one without `declare`, are refused with `alias-envelope-storage-count`.

**Rust: eleven paths lack `attributes`.** The features `ClassAttributes`, `ConstantAttributes`, `FunctionAttributes`, `StructAttributes` and `TypeAttributes` are added to rust's composition in the patch. What is left: `declaration.extension`, `declaration.import.package`, `declaration.macro`, `declaration.module`, `declaration.module.foreign`, `declaration.type.type_alias`, `declaration.type.type_alias.associated`, `declaration.type.union`, `declaration.variable`, `expression.call.macro` and `statement.import`.

- `macro_invocation` takes attributes as an item, and with the same rule as a pattern and as a type, where they make no sense. Those two places need the narrower copy.
- An expression with attributes is an `attributed_element` wherever it stands: in an array, as a statement (`#[a] x;`, `#[a] if b { }`) and as a block's last expression. With `attributes` on the statement itself, every `if` and every block that is a statement would get a node around it that it doesn't have today.
- `{ #[a] }` is refused now, as rustc does. Today it parses.

## Rust's parser

Compiled with `-O2`, today's parser beside the one of `rust-items.patch`, four runs each in turn, processor time:

| | today | with attributes on the items |
|---|---|---|
| compiled | 1.9 MB | 2.8 MB |
| 1,500 files, 20.6 MB | 1.37 to 1.42 s | 1.37 to 1.47 s |
| a file of 388 kB, 40 times | 1.40 to 1.45 s | 1.38 to 1.42 s |
| an empty file, with the start of the program | 0.05 s | 0.05 s |

The scripts in `trial/` tried the same on a generated `grammar.json` before the layers. They name folders of the session that wrote them and don't run as they are. `reads.test.ts` shows which guards fail today.
