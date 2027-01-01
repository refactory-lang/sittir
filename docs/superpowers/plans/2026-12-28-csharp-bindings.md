# C# Reads and Builds Through the Vocabulary

**Status:** Built on `feat/csharp-bindings` (2026-12-28, smtree-design), checked on this machine, before CI. The user's answers are built (§ Rulings). Every name below is an API row the user sees with the pull request.

**Goal:** `packages/csharp/bindings.scm`, so that C# has the portable API and its own builders take the vocabulary's slot names.

**Authority:** the bindings spec (`docs/superpowers/specs/2026-09-13-bindings-and-vocabulary-design.md`): the C# pass of 2026-12-03, §4.3's C# column and the table of access levels, §6 Names. The reference compiler is Roslyn; its node names are from memory and were not checked against its source.

**Composition:** `CsharpFeatures` is C#'s own list of features, no longer every feature. The feature guard counts C# and finds nothing.

## Rulings

| date | question | the user's words | built as |
| --- | --- | --- | --- |
| 2026-12-28 | `class C : B, I { }` | "bases - but let's put this behavior behind a feature common to Python and C#, so we can eventually implement a lowering targeting this" | `bases`, owned by `base-lists`, which python and C# compose |
| 2027-01-01 | the same, and `C() : base(1) { }`, `class P(int x) : B(x) { }` | "the shape of the rule really ought to be more like seq(…optional(field(extends,$…),field(implements, repeat(…"; "initializer + arguments (Recommended)" | replaces `bases` and both calls: `extends`, `implements`, `initializer` and `arguments`, built by the [kind names plan](2027-01-01-kind-names.md) |
| 2026-12-28 | `protected internal`, `private protected`, `file` | "Nested but we should consider whether there are common cross language terms that we can alias from/to" | `.protected.internal`, `.private.protected`, `.private.file` |
| 2026-12-28 | java's `protected`, which its package sees too | the approved split, in the user's comment on the pull request; "Can you address codex's recommendations on 1800?" (2026-12-29) | `union-visibility` owns `.protected.internal` (C# and java), `intersection-visibility` owns `.private.protected` (C#); java's 15 `protected` claims read `.protected.internal` |
| 2026-12-28 | another language's word for a level | "Add fileprivate", then the path "`.private.fileprivate` (Recommended)" | `fileprivate` is a synonym of the segment `file`, so a claim may write `private.fileprivate` for `private.file` |
| 2026-12-28 | `#if`, `#region`, … | "Definitely another namespace think we open an issue for it" | no directive is claimed; each stands in the inventory with its reason |
| 2026-12-27 | a Go field's tag | "Backquotes" | the default of go's `field_declaration` tag, carried by this branch with the three defaults below |

## What C# reads

Each reading is the built reader's output, with empty lists and the parts a row isn't about left out.

### Declarations

| source | reads as |
| --- | --- |
| `class P(int x) : B(x) { }` | `declaration.type.class{name, parameters, bases: [expression.call.construct{callee: "B", arguments}]}` |
| `record P(int X);`, `record struct Q(int X);` | `declaration.type.class.record`, `declaration.type.struct.record`, with `parameters` |
| `interface I : J`, `struct S : I`, `enum E : byte` | `extends`, `implements`, `underlyingType` |
| `delegate int F(int x);` | `declaration.type.delegate{returnType, name, parameters, bounds}` |
| `where T : B, new()` | `bounds: [element.predicate{bounded: "T", bounds: ["B", "new()"]}]` |
| `event H E;`, `event H E { add { } remove { } }` | `declaration.member.field.event{type, declarators}`, `declaration.member.event{type, name, accessors}` with `accessor.adder` and `.remover` |
| `int X { get; private set; } = 1;` | `declaration.member.property{type, name, accessors: [getter.signature, setter.signature.private], value}` |
| `int X => 1;` | the slot `body` beside `statements` |
| `int this[int i] { get; }` | `declaration.member.index{type, parameters, accessors}` |
| `operator +`, `implicit operator B` | `declaration.member.operator.arithmetic.add`, `declaration.member.operator.conversion.implicit` |
| `~C() { }` | `declaration.member.destructor` |
| `C() : base(1) { }` | `initializer: expression.call{callee: "base", arguments}` |
| `void I.M() { }` | the slot `interface: "I"` on the member |
| `ref int a`, `out int b`, `params int[] c`, `this string s` | `declaration.parameter.input_output`, `.output`, `.variadic`, and the modifier `extension` |
| `namespace A { }`, `namespace A;` | `declaration.module{name, statements}`, `declaration.module.file_scoped{name}` |
| `[X]`, `[return: X]`, `[assembly: X]` | `attribute{path}`; with a target, `attribute.list{target, attributes}` |
| `using System.Text;`, `using A = X.Y;`, `using static System.Math;` | `statement.import{argument}`: `clause.import.wildcard{path}`, `declaration.import.specifier{name, path}`, and `static` on the statement |
| `extern alias A;` | `declaration.import.package{module}` |

### Statements

| source | reads as |
| --- | --- |
| `using (var r = o) { }`, `using var r = o;` | `statement.resource{resources, statements}`; a declaration with the modifier `disposable` |
| `lock (x) { }`, `fixed (int* p = a) { }` | `statement.lock{value, statements}`, `statement.fixed{declaration, statements}` |
| `checked { }`, `checked(x)` | `statement.block.checked`, `expression.checked` |
| `goto l;`, `goto case 1;` | `statement.goto{label}`, `statement.goto.case{expression}`; `goto default;` and `yield break;` hold nothing and read as their text |
| `yield return x;` | `expression.yield{expression}` |
| `case 1:`, `case 2 when y:`, `default:` | `clause.case.switch{labels, statements, guard?}` |
| `catch (E e) when (f) { }` | `clause.catch{type, name, guard, statements}` |

### Expressions and patterns

| source | reads as |
| --- | --- |
| `y switch { 1 => a }` | `expression.switch{value, cases: [clause.case.match{pattern, value}]}` |
| `from a in b where c orderby d select a` | `expression.comprehension.query{clauses, body, continuations}`; the clauses are `clause.comprehension.for`, `.if`, `.sort`, `.join`, `.let` and `.group` |
| `new T(1)`, `new T { A = 1 }`, `new(1)`, `new { A = 1 }` | `expression.call.construct{callee, arguments, initializers}`, `.construct.inferred`, `expression.collection.object{properties}` |
| `new int[3][]`, `new[] { 1 }`, `[1, ..y]`, `stackalloc int[3]` | `expression.collection.list{type, lengths, dimensions, elements}`, `.list.inferred`, `.list`, `.list.stack_allocated` |
| `y is T`, `y as T`, `(T)y`, `a!` | `expression.binary.membership.instanceof`, `expression.cast.conditional`, `expression.cast`, `expression.cast.non_null` |
| `y with { A = 1 }`, `^1`, `a..b` | `expression.with{object, fields}`, `expression.unary.from_end`, `expression.range.exclusive` |
| `typeof(T)`, `default(T)`, `sizeof(T)`, `__makeref(y)` | `literal.class`, `literal.default`, `expression.unary.sizeof`, `expression.makeref` |
| `@"…"`, `"""…"""`, `"…"u8`, `$"a{b,3:N2}"` | `literal.string.verbatim`, `.raw`, `.bytes`, `.interpolated` with `expression.interpolation{expression, alignment, formatSpec}` |
| `F(max: 5, ref y)` | `argument.named{parameter, value}`, `argument.input_output{value}` |
| `*p`, `&p`, `p->q` | `expression.unary.deref`, `expression.reference` with `raw`, `expression.member.pointer` |
| `T?`, `ref T`, `T*`, `delegate*<int, void>`, `(int a, T b)` | `type.expression.instantiation.nullable`, `type.expression.reference`, `.reference.raw`, `type.expression.function.pointer`, `type.expression.collection.tuple` |
| `is > 5 and not null or 1` | `pattern.expression.binary.comparison.greater`, `pattern.expression.unary.not`, and `.logical.and` and `.logical.or`, each with one flat list `patterns` |
| `is P(1, 2) { A: 1 } q`, `is [1, .. var z]` | `pattern.expression.call.construct{type, arguments, fields, name}`, `pattern.expression.collection.list` with `pattern.element.spread` |

## Grammar changes that fix a parse

- **Joined patterns.** `a and b or c` nested the wrong way: a repetition has no rank of its own in tree-sitter, so the rank stands on the first step and inside the repetition.
- **Arrays.** Brackets go from the outside in. The first pair is the array's own `lengths`; each later pair is a `type.element.dimension`.
- **An argument** kept the rank it has upstream.
- Over 3,990 files, master's parser refuses 265 and this one 258, with none newly refused. Every remaining difference from upstream's tree is one where ours follows the language.

## Changes in the vocabulary the merge with master asked for

- **A required slot a claim may not read stops the generation.** C#'s `delegate { }` has no parameter list, which differs from `delegate() { }`: the first converts to any delegate. So `expression.function` declares `parameters` optional, and `function-expression-parameters` restates it required for JavaScript, TypeScript and Go.
- **A property pattern's part before the colon is one slot, `member`,** a name or an expression. It stood as two, `member` and `label`.
- **A comment inside `class ?`** is kept when the constraint is written from its template: a flag's keyword counts as a token of the node.

## Carried whole

These build back as written and have no portable reading of their own yet: an element access with several indexes (`a[1, 2]`), `static abstract` interface members, extern operators and constructors with a body, raw interpolated strings with more than one `$`, a function pointer's `unmanaged[A, B]`, and an unclaimed word in a modifier list.

## Riding along

- **Four defaults that take a bare node:** go's `import_spec` module, go's `field_declaration` tag, a rust match arm's `attributes`, and the content of python's `parenthesized_list_splat`.
- **A TypeScript return type takes a bare type,** as a parameter's does: `returnType: 'A'` is an annotation, never `asserts x` or `x is T`.
- **Nested types and overloading.** C# composes `nested-types`, so a query for `declaration.member` finds a type declared in a class. The alias goes by kind alone, so the query also finds a type declared at the top level; Java stays without the feature until a query can tell the two apart. Java and C# both compose `overloading`.

## Checks

- `validate counts`, object and arena storage, every grammar: exit 0. C#: from 242 of 242, read-render-parse 172 of 173 (the entry left out reserves `double`), portable round trip 171 of 173 (the two left are "Literals" and "Define and undefine directives").
- Python, java, rust, typescript and go round-trip the counts they did before.
- The input census lists nothing new, the feature guard is at 0 for all six grammars, and type-check, lint and the glossary keys pass.

## Left

- [ ] CI on the draft pull request.
- [ ] Issues: `a[1, 2]` and `static abstract`; codegen gives no type to an optional branch beside a seat; the tool that compares our parser's trees with upstream's; options on merged kinds; the size of C#'s generated `portable/build.ts` (14.7 MB) and `map.ts` (10.2 MB), which comes from a path for every access level.
- Directives have a design of their own, after this.
