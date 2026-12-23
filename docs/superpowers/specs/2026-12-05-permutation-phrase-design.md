# Permutation phrases: parts in any order, each at most once

**Status:** approved by the user, 2026-12-05, with the threshold at 64. The name is the user's (2026-12-05: "permutation"). The concept is a **permutation phrase**, and the DSL function is `permutation(…)`, beside `seq`, `choice` and `repeat`.

## The problem

Java's `modifiers` is `repeat1(choice(_annotation, public, protected, private, abstract, static, final, strictfp, default, synchronized, native, transient, volatile, sealed, non-sealed))`, a kind that 18 declaration rules hold.

- **What the language admits.** javac 21 accepts the modifiers in any order, with annotations anywhere among them (`final static int x`, `static public final int x`, `public @Deprecated static int x`). It refuses a repeated keyword (`static static int x`: "repeated modifier") and two accesses (`public private int x`: "illegal combination of modifiers: public and private").
- **Where the JLS says so.** JLS §8.1.1 writes `{ClassModifier}` and adds in prose: "It is a compile-time error if the same keyword appears more than once as a modifier for a class declaration, or if a class declaration has more than one of the access modifiers public, protected, and private." The other declarations' sections say the same of theirs.
- **What the repeat does wrong.** It accepts the repeated keyword and the two accesses. It also models each keyword as an item of a list on a node of its own. The builder-exclusions spec rules instead that each modifier is its own optional flag field, so a read finds one flag per modifier.
- **Why a seq can't say it.** A seq fixes the order. That is right where the compiler fixes it too: rust's function modifiers are a seq in rustc's order (builder-exclusions spec, "Order"). The only way today to accept a second order is to spell it as another arm, as typescript's class field does with `(static|abstract)? override? readonly? | readonly? abstract?`.

The user, 2026-12-05: "a construct we (and treesitter) is missing is a orderless seq/exclusive repeat". Applying it "would be a permitted rule rewrite". The parts go onto the object they modify ("we can hoist the sequence up on to the object it modifies right?"). The lowering depends on size: it "should lower to repeat choice or choice of seqs depending on length (number of permutations)".

## Prior art

Brainstorm checked these:
- Cameron, "Extending Context-Free Grammars with Permutation Phrases", ACM LOPLAS 2(1–4):85–94, 1993, with C declarations as its case study.
- "LR Parsing of Permutation Phrases", 2024 (arXiv 2410.06769).
- SGML's `&` "and connector", where every part is required. XML dropped it.
- Language specs name no construct; the JLS writes a repeat and prose, as above.

## The phrase

`permutation(part, …)` stands in the seq of the rule whose modifiers it holds. Java's field declaration, for example, takes `permutation(…)` where `optional($.modifiers)` stood.

- **Parts.** A part is one of:
  - a keyword, which becomes a flag of the holder;
  - a choice of keywords, which becomes one slot whose kinds are fixed text, as typescript's `accessibility_modifier` is;
  - a repeated rule, `repeat(x)`, which becomes a list slot whose items may stand anywhere among the other parts (java's annotations).

  A part is optional or required.
- **Choice parts.** A language rule of the form "more than one of …" is one choice part: java's access, and its `final`, `sealed` and `non-sealed` on a class (JLS §8.1.1.2, cited from memory). Any other rule about combinations, such as javac's `abstract final` ("illegal combination of modifiers: abstract and final"), is an entry in the grammar's `exclusions:` block (builder-exclusions spec).
- **The model.** Each part is its own field of the holder: a flag, a slot whose kinds are fixed text, or a list slot. No modifiers node remains.
- **The read.** Parts are read in any order. Where the parse admits a part twice (the `repeat` lowering, below), the read keeps the first and marks nothing (the user, 2026-12-05: "Keep first, mark nothing"). It never refuses. The variance record and its witnesses are the record that the parse admits it. An untouched node renders as its source slice, and a rebuilt node holds the part once. The `Excluded` bit (builder-exclusions spec, §7) comes with the exclusions primitive, which isn't built yet.
- **The build.** A builder can't hold a part twice, since each part has one slot. The render body writes the parts in the order the phrase lists them, so a build's order is the listed order, as a seq's is.
- **The validators.** The AST comparison reads a phrase's parts as a set and tolerates a reorder among them, taking this from the phrase's stamp. That one fact replaces today's tolerance for "a kind's flag tokens".

A java field, as an example:

| source | read | build from that read |
|---|---|---|
| `final static int x;` | `static`, `final` | `static final int x;` |
| `public @A static int x;` | access `public`, annotations `[@A]`, `static` | `@A public static int x;` |
| `static static int x;` | `static`, once | `static int x;` |

## The lowering

The phrase has two lowerings to tree-sitter and one model, with one field per part in both. Each is named for the DSL word it lowers to (the user: "why not seq vs repeat?"): `seq`, a choice of seqs, and `repeat`, a `repeat(choice(…))`. The phrase's stamp records `seq` or `repeat`, and the reauthoring witness test and the variance record read that stamp; neither works it out again.

### Which form: the count

- **The count** is the number of token sequences the `seq` lowering lists. Each set of parts the phrase admits holds every required part and at least one part. For each such set, multiply the factorial of its size by the arm count of each choice part in it, then sum over the sets.
- For n optional single-keyword parts, the counts are 4, 15, 64, 325 and 1,956 for n = 2 to 6. Typescript's `declare` with a three-keyword access gives 1 + 3 + 2·3 = 10.
- **The threshold** is one constant in `permutation`'s lowering. A phrase whose count is at most the threshold lowers to `seq`; a larger one lowers to `repeat`. A phrase with a repeated part always lowers to `repeat`.
- **The threshold is 64** (the user, 2026-12-05). It covers every `seq` reach today (4, 4 and 10) with room to spare, and in the measurements the compiled parser doesn't grow at 64.

### The `seq` lowering

- **The shape.** A choice of seqs that lists each sequence once, factored by shared prefix. Each part leads one arm, followed by an optional phrase of the remaining parts: `choice(seq(a, optional(choice(seq(b, optional(c)), seq(c, optional(b))))), seq(b, …), seq(c, …))`.
  - Seqs of optional parts are not used, since they overlap: `seq(a?, b?)` and `seq(b?, a?)` both match `a`.
  - With the prefix shared, the next token always picks one arm.
- **What tree-sitter makes of it.** Each part's field is single in tree-sitter's node types, and the parser itself refuses a part twice: `public private x;` is an `ERROR`. So the rewrite has no variance to record.
- **Sharing.** Parents that take the same parts share one hidden rule holding the `seq` lowering, used as `optional($._…)`. It is not empty, so tree-sitter accepts it, and tree-sitter puts its fields on each parent.

### The `repeat` lowering

- **The shape.** `repeat(choice(part, …))` inside the holder's seq. The holder isn't empty, so the repeat may be.
- **What tree-sitter makes of it.** Tree-sitter's node types call each field multiple, and the phrase's stamp makes it single. The parse accepts a part twice, and two arms of a choice part.
- **Why it's acceptable.** Refusing those in the parse is the `seq` lowering, past the threshold. So the user's 2026-12-04 exception applies, as for typescript's reserved-word shorthand: the acceptance is a recorded variance with its witnesses, and the builders refuse. That also keeps these early errors out of the parser, as the rule library's constraints require.

### Measured

Tree-sitter 0.27.1, on scratch grammars with one holder of the form `item: seq(<parts>, 'fn', identifier, ';')`. The compiled parser was built with `cc -O2`; 34 KB is the smallest that build makes. Each row generated with no conflicts.

| parts | count | `seq`: states | `seq`: `parser.c` | `seq`: compiled | `repeat`: states | `repeat`: compiled |
|---|---|---|---|---|---|---|
| 2 | 4 | 24 | 14 KB | 34 KB | 15 | 34 KB |
| 3 | 15 | 68 | 26 KB | 34 KB | — | — |
| 4 | 64 | 264 | 86 KB | 34 KB | — | — |
| 5 | 325 | 1,308 | 418 KB | 100 KB | 18 | 34 KB |
| 6 | 1,956 | 7,832 | 2.6 MB | 463 KB | 19 | 34 KB |
| 14 | — | — | — | — | 27 | 34 KB |

- **Sharing.** With five parts and three holders, the `seq` lowering spread into each holder took 3,592 states and 216 KB compiled. One shared hidden rule took 353 states and 67 KB.
- **A repeated part.** A `seq` lowering with an annotation list in every gap between keywords generates without conflicts, but it grows fast: 111, 639 and 5,071 states for 2, 3 and 4 keywords, against 24, 68 and 264 without the annotations. That is why a phrase with a repeated part lowers to `repeat`.
- **A choice part.** `declare` beside a three-keyword access, lowered to `seq`, took 19 states. Its fields are single, and the parser refuses `public private x;`.

## Applying it: a permitted rule rewrite

- A grammar's layer reauthors a rule with the phrase under the cause `accepts-invalid-syntax`.
- **Witnesses.**
  - Lowered to `seq`, the grammar's own parser refuses the witnesses, which is the cause's usual check.
  - Lowered to `repeat`, the witnesses are recorded as variance, as the reserved-word shorthand's are: upstream's parser and the grammar's own both accept them, and the builders refuse them.
  - Java's witnesses are `static static int x` ("repeated modifier") and `public private int x` ("illegal combination of modifiers: public and private").
- The rewrite counts toward the reauthoring ratchet with its cause, so the count of rules reauthored without a cause doesn't rise.

## Reach

Design's census covered every repeat of a choice holding two or more keywords, in every grammar on the rule library at `e559e1920`. The compilers were run on 2026-12-05.

### Java

Each declaration rule takes the parts its JLS production admits. Where one rule serves two productions, it takes both: `method_declaration` serves classes and interfaces alike.

| rule | JLS production | parts | form |
|---|---|---|---|
| `class_declaration`, `enum_declaration`, `record_declaration` | ClassModifier | annotations; access; `abstract`; `static`; one of `final`, `sealed`, `non-sealed`; `strictfp` | `repeat` |
| `interface_declaration`, `annotation_type_declaration` | InterfaceModifier | annotations; access; `abstract`; `static`; one of `sealed`, `non-sealed`; `strictfp` | `repeat` |
| `field_declaration` | FieldModifier | annotations; access; `static`; `final`; `transient`; `volatile` | `repeat` |
| `method_declaration` | MethodModifier and InterfaceMethodModifier | annotations; access; `abstract`; `static`; `final`; `synchronized`; `native`; `strictfp`; `default` | `repeat` |
| `constant_declaration` | ConstantModifier | annotations; `public`; `static`; `final` | `repeat` |
| `constructor_declaration`, `compact_constructor_declaration` | ConstructorModifier | annotations; access | `repeat` |
| `annotation_type_element_declaration` | AnnotationInterfaceElementModifier | annotations; `public`; `abstract` | `repeat` |
| `local_variable_declaration`, `formal_parameter`, `spread_parameter`, `catch_formal_parameter`, `resource_arm`, `enhanced_for_statement` | VariableModifier | annotations; `final` | `repeat` |
| `enum_constant` | EnumConstantModifier | annotations only, so a list, not a phrase | — |
| `requires_module_directive` | RequiresModifier | `transitive`; `static` | `seq`, count 4 |

**Checked against javac 21.** Each of the 14 keywords was tried alone at a typical place for each rule but `spread_parameter` and `enum_constant`:
- Javac admitted exactly the production's keywords and refused the rest with "modifier … not allowed here".
- Where it refused a keyword its production admits, the JLS refuses it in prose for that kind or place. Those are exclusions or builder contexts, not parts:
  - an enum's `abstract`, `final`, `sealed` and `non-sealed`;
  - a record's `abstract`, `sealed` and `non-sealed`;
  - an annotation interface's `sealed` and `non-sealed`;
  - a member class's `non-sealed` with no sealed supertype;
  - a local class's access and `static`;
  - an interface method's `protected`, `final`, `synchronized` and `native`.
- `requires static transitive` and `requires transitive static` both compile, and `requires static static` is a "repeated modifier".

### The other grammars

| grammar | rule | the compiler | form |
|---|---|---|---|
| csharp | `modifier`, repeated in 18 rules | csc (.NET SDK 11.0.100): any order except `partial`, which stands just before the type keyword (CS0267); a duplicate refused (CS1004); two protection modifiers refused (CS0107), except `protected internal` and `private protected` in either order | `repeat`, when C# gets a build table, as `seq(permutation(…), optional('partial'))`. Its access pairs are settled then |
| typescript | the class field's `abstract` and `readonly` (count 4), and `declare` and access (count 10) | tsc 7.1: each pair in either order; the other modifiers ordered (TS1029, "'public' modifier must precede 'static' modifier") | `seq`. The field's spelled-out second arm is then the `seq` lowering of `permutation(abstract?, readonly?)` |
| rust | none: the function modifiers are a seq in rustc's order | | — |
| go, python, regex, scm | none | | — |

## What applying it to java changes

- **The DSL:** `permutation` and its two lowerings, with the threshold and the stamp, get their glossary entries in the same PR.
- **The grammar layer:** the 18 declaration rules and `requires_module_directive` each take a `permutation(…)` of their parts, and the `modifiers` kind goes.
- **The model and the builders:** each declaration's builder takes its parts as slots: the keyword flags, the access slot and the annotations list. The `modifiers` builder goes, which is an API row. Java is unstable, but the row is listed.
- **The bindings:** each claim moves onto the declaration. `(field_declaration (modifiers "static" @static))` becomes `(field_declaration "static" @static)`, and the refinements, such as `((field_declaration (modifiers "public")) @declaration.member.field.public)`, move the same way. The `(modifiers) @modifier` claim goes with the kind.
- **Builds:** java's four field paths, interpreter-built in `$modifiers` order until then, build in the phrase's order through both builders.
- **The builder-exclusions spec's "Order":** it already names the permutation phrase for any-order modifiers.
- **The validators:** the tolerance comes from the phrase's stamp (§ The phrase).

## Not checked

- Whether sittir's link reads a shared hidden rule's fields onto each parent, as tree-sitter's node types do.
- Whether tree-sitter's CLI accepts the phrase's stamp, an annotation on the lowered rule in `grammar.json`, as it accepts `variantOf` on a choice arm.
- How the reauthoring witness test marks a recorded variance (a witness both parsers accept).
- How the validators that compare a parse with an upstream corpus tree read the removed `modifiers` kind: 52 nodes in the expected trees of 3 corpus files. The same question stands for rust's `function_modifiers` (rule-library plan, Task 1c Step 1).
- What reads the portable `modifier` path that `(modifiers) @modifier` claims.
- C#'s `file` beside an access keyword: CS0107 or another code.
- The `seq` lowering of a choice part beside other parts, past the one case measured.
