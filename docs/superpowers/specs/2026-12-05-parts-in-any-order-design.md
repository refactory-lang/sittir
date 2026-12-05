# Parts in any order, each at most once

**Status:** draft for the user, 2026-12-05. The construct's name is the user's to pick (§ Name). Until then this spec calls it "the construct".

## The problem

Java's `modifiers` is `repeat1(choice(_annotation, public, protected, private, abstract, static, final, strictfp, default, synchronized, native, transient, volatile, sealed, non-sealed))`.

- **What the language admits.** javac 21 accepts the modifiers in any order, with annotations anywhere among them (`final static int x`, `static public final int x`, `public @Deprecated static int x`). It refuses a repeated keyword (`static static int x`: "repeated modifier") and two access keywords (`public private int x`: "illegal combination of modifiers: public and private"). The JLS states both refusals in prose beside its productions, and the productions themselves repeat (`{FieldModifier}`), so the refusals are early errors.
- **What the repeat does wrong.** It accepts the repeated keyword and the two accesses, and it models each keyword as an item of a list. The builder-exclusions spec rules that each modifier is its own optional flag field, so a read finds one flag per modifier.
- **Why a seq can't say it.** A seq fixes the order, which is right where the compiler fixes it too: rust's `function_modifiers` is a seq in rustc's order (builder-exclusions spec, "Order"). The only way today to accept a second order is to spell it as another arm. Typescript's class field does that, as `(static|abstract)? override? readonly? | readonly? abstract?`, and the arms needed grow with the permutations of the parts.

The user, 2026-12-05: "a construct we (and treesitter) is missing is a orderless seq/exclusive repeat", and applying it "would be a permitted rule rewrite".

## The construct

A grammar-layer rule that lists parts, read in any order, each at most once.

- **Parts.** A part is one of:
  - a keyword, or a rule that is one fixed token, which becomes a flag of the holder;
  - a choice of keywords, which becomes one slot, as typescript's `accessibility_modifier` is (java's access);
  - a repeated rule, `repeat(x)`, which becomes a list slot whose items may stand anywhere among the other parts (java's annotations).

  A part is optional or required.
- **The model.** Each part is its own field, as a seq's is: a flag, a slot whose kinds are fixed text, or a list slot.
  - Tree-sitter's node types list each field as multiple, since the lowering repeats.
  - The construct's stamp says each part is singular, except a repeated part. Link reads the stamp where the rule is resolved (standard 3) and never re-reads the rule by name.
- **The read.** Parts are read in any order.
  - A part read twice sets the node's `Excluded` bit (builder-exclusions spec, §7). The read keeps the first and never refuses, and the bit records what the language rejects.
  - An untouched node renders as its source slice.
- **The build.** A builder can't hold a part twice, since each part has one slot.
  - The render body writes the parts in the order the construct lists them. So a build's order is the listed order, as a seq's is (builder-exclusions spec, "Order").
  - This replaces the build table's place stamp for a repeated choice. Once java's `modifiers` uses the construct, no list carries places, and the stamp and its two readers, the interpreter and the generated builder, go (standard 2).
- **The validators.** The AST comparison reads a construct's parts as a set and tolerates a reorder among them, taking this from the construct's stamp. That one fact replaces today's tolerance for "a kind's flag tokens".
- **Other conflicts are exclusions.** javac's `abstract final` ("illegal combination of modifiers: abstract and final") is an entry in the grammar's `exclusions:` block (builder-exclusions spec), not part of the construct.

A java field, as an example:

| source | read | build from that read |
|---|---|---|
| `final static int x;` | `static`, `final` | `static final int x;` |
| `public @A static int x;` | access `public`, annotations `[@A]`, `static` | `@A public static int x;` |
| `static static int x;` | `static`, with the `Excluded` bit | none holds `static` twice |

### The lowering to tree-sitter

- The construct lowers to `repeat1(choice(part, …))`, each part under its field, so a read finds each part by field. The holder wraps it in `optional` where it may be absent, since tree-sitter refuses a rule that matches the empty string.
- The lowering accepts a part twice, and two arms of a choice part. Refusing them in the parse would mean spelling out every order, which grows factorially with the parts (java has 14 keywords). So the user's 2026-12-04 exception applies, as for typescript's reserved-word shorthand: the parse's acceptance is a recorded variance with its witnesses, and the builders refuse. That also keeps these early errors out of the parser, as the rule library's constraints require.
- The construct's facts ride the lowered rule in `grammar.json` as an annotation, as `variantOf` rides a choice arm. The grammar runs twice: tree-sitter's run sees the plain `repeat1(choice(…))`, and sittir's `evaluate()` sees the annotation.

### Applying it: a permitted rule rewrite

- A grammar's layer reauthors a rule with the construct under the cause `accepts-invalid-syntax`.
- Java's witnesses are `static static int x` ("repeated modifier") and `public private int x` ("illegal combination of modifiers: public and private").
- The witnesses are recorded as variance, as the reserved-word shorthand's are: upstream's parser and the grammar's own both accept them, and the builders refuse them.
- The rewrite counts toward the reauthoring ratchet with its cause, so the count of rules reauthored without a cause doesn't rise.

## Reach

Design's census covered every repeat of a choice holding two or more keywords, in every grammar on the rule library at `e559e1920`. The compilers were run on 2026-12-05.

| grammar | rule | parts | the compiler | reach |
|---|---|---|---|---|
| java | `modifiers`, on every declaration that has modifiers | annotations (repeated); access (`public`, `protected` or `private`); `abstract`, `static`, `final`, `strictfp`, `default`, `synchronized`, `native`, `transient`, `volatile`, `sealed`, `non-sealed` | javac 21: any order, annotations anywhere; a repeated keyword and two accesses refused | first |
| java | `requires_module_directive`'s repeated `requires_modifier` | `transitive`, `static` | javac 21: either order; `requires static static` is a "repeated modifier" | first |
| csharp | `modifier`, repeated in 18 rules (`_class_declaration_initializer`, `accessor_declaration`, `event_field_declaration`, …) | access; `abstract`, `async`, `const`, `extern`, `file`, `fixed`, `new`, `override`, `readonly`, `required`, `sealed`, `static`, `unsafe`, `virtual`, `volatile`; `partial` | csc (.NET SDK 11.0.100): any order except `partial`, which stands just before the type keyword (CS0267); a duplicate refused (CS1004); two protection modifiers refused (CS0107), except `protected internal` and `private protected` in either order | when C# gets a build table: `seq(<the construct>, optional('partial'))`. Its access pairs are decided then: access keywords as flags with an exclusion that admits only the two pairs, or a choice part whose pair arms are the construct |
| typescript | the class field | `abstract` and `readonly`; `declare` and access | tsc 7.1: each pair in either order; the other modifiers ordered (TS1029, "'public' modifier must precede 'static' modifier") | possible, later. It would replace the field's spelled-out second arm, and the "Order" rule that a later arm is only the source's other order |
| rust | none | | `function_modifiers` is a seq in rustc's order | — |
| go, python, regex, scm | none | | | — |

## What applying it to java changes

- **The grammar layer:** java's `modifiers` and `requires_modifier`, reauthored as above.
- **The model and the builders:** `modifiers` takes one field per part: the keyword flags, the access slot and the annotations list. Its builder's `elements` list becomes those slots, which is an API row. Java is unstable, but the row is listed.
- **The bindings:** the flag claims (`(field_declaration (modifiers "static" @static))` and the rest) keep matching, since the keywords are still the node's children.
- **The build table:** the place stamp goes, with its readers (§ The build).
- **The builder-exclusions spec's "Order":** a repeated choice's listing order gives way to the construct's listed order.
- **The validators:** the tolerance comes from the construct's stamp (§ The validators).

## Name

The user picks the name. The DSL's function takes the same name.

| name | from | fit |
|---|---|---|
| **orderless seq** | the user | Names what differs from a seq, the order. The parts become fields as a seq's do. |
| exclusive repeat | the user | Names what differs from the lowering: no part twice. "Exclusive" also reads as a choice's either-or. |
| unordered group | Xtext and Langium (`a & b`) | Sittir's "group" already names a lifted kind (`<rule>_group`). |
| all | XSD (`xs:all`) | Each child at most once, in any order. XSD 1.0 admits no repeated part. |
| interleave | RELAX NG (`a & b`) | Lets repeated patterns interleave, which is broader than at most once. |
| permutation phrase | Cameron (1993); Baars, Löh and Swierstra (2004) | The parsing literature's term for parts in any order, each at most once. |

Recommended: **orderless seq**. It is the user's own words, and it says the model is a seq's with the order dropped. The prior-art rows are cited from memory, not fetched.

## Not checked

- Whether tree-sitter's CLI accepts an annotation on a `REPEAT1` in `grammar.json`, as it does on a choice arm.
- How the reauthoring witness test marks a recorded variance (a witness both parsers accept).
- C#'s `file` beside an access keyword: CS0107 or another code.
- Whether typescript's two pairs, once the construct holds them, leave its field's later-arm rule with no other case.
