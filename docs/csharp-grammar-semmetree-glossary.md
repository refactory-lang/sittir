# C# Overrides Glossary

Per-rule reference for `packages/csharp/grammar.smtree.ts`: each patch the
layer makes to the upstream grammar, the language production it follows, and
what would break without it.

---

### `character_literal` — the closing quote (`packages/csharp/grammar.smtree.ts`, `edits:`)

The closing `'` is `token.immediate("'")`. The C# character literal is a
single lexical token: `'` Character `'`, where Character is one single
character or one simple, hexadecimal or Unicode escape. Upstream's closing
`'` is an ordinary token, so the extras may stand before it, and it reads
`'a '`, `'\n '`, `'\x41 '` and `'  '` as `'a'`, `'\n'`, `'\x41'` and `' '`,
which csc rejects. A space after the opening `'` is already an error
upstream, because the content and escape tokens are immediate.

The patch is an `edits:` entry, not a `reauthored` rule: the narrowed form has
the same members as the valid one, and only the extras between them differ,
which a witness form cannot state. `packages/csharp/tests/character-literal.test.ts`
pins the case in its place: the four forms above error, and `'a'`, `'\n'`,
`'\x41'` and `' '` parse. The immediate `'` is a token of its own,
which the parser folds onto `'` as `squote2`.

### `global` — keywords are no names (`packages/csharp/grammar.smtree.ts`, `reserved:`)

Reauthored with `accepts-invalid-syntax`. C# Identifiers: an available identifier is an identifier or keyword that
is not a keyword, and only the verbatim `@` prefix makes a keyword a name (`@class`). Upstream declares no reserved
set and reads `identifier` through its hidden `_identifier_token`, so `int class = 1;` parses with `class` as the
name. The set holds the keywords; the contextual keywords stay names (`_identifier`). The witness names
`identifier`, the grammar's word, with the one text it spells.

### `base_list` — a class, then interfaces (`packages/csharp/grammar.smtree.ts`, `rules:`)

Reauthored with `accepts-invalid-syntax`. The standard's `class_base` is a class type, a class type with arguments, or
interface types. Upstream takes any types in any order, each with or without arguments, so `class A : int[] { }` and
`class A : I, B(x) { }` parse. The list has two forms: `base_list_class` (`extends`, then `implements`) and
`base_list_interfaces` (`implements` alone).

Nothing in the source says whether the first name is a class or an interface. A name that starts with exactly two
capitals, the first an `I`, reads as an interface's (`IFoo`, `IList<int>`, `System.IDisposable`), and any other as the
class (`IOException`, `Item`, `I`). The name is taken as it is spelled, so `@IFoo` and `I\u0046oo` read as the class,
and are built as one. A base with arguments is always the class, `IFoo(x)` too, since only a class takes arguments. Of
the built-in types only `object` and `string` can stand there, as in the standard's `class_type`. In about 38,000 bases
of EF Core, ASP.NET Core, Newtonsoft.Json and System.CommandLine, some 35 interfaces whose name goes on with a capital
(`IJSRuntime`) read as the class.

- `_interface_identifier` is the token of an interface's name, shown as `identifier`. Its lexical precedence makes it a
  contextual keyword of the word, so it counts only where a rule takes it. A keyword of tree-sitter's starts with a
  letter: with an optional `@` in front the token would be none, and would cut `IOException` after `IO`. Every other
  name takes both tokens (`_identifier`), and the model reads both as `identifier`.
- `_class_type` and its copies `_class_generic_name`, `_class_qualified_name` and `_class_alias_qualified_name` are the
  names a class can have. Both readings of a base share their symbols up to the token that tells them apart, and where
  both still fit, the precedence `CLASS_TYPE` takes the class. So `generic_name` takes `_class_identifier` by name: with
  `_identifier` there, the parser would decide at `<`, and `Base<T>(x)` and `List<int>.Inner` would be errors. Its two
  arms stand in the other order than in `_identifier`, because a body equal to that rule's is folded back into it.
- The reserved set `class_name` on the name after `:` holds the keywords and that token. It changes nothing for the
  parser; from it the builders refuse `extends: 'IFoo'`, which would read back as `implements`.

`interface_base` (structs, record structs, interfaces) and `enum_base` are kinds of their own, as in the standard's
`struct_interfaces`, `interface_base` and `enum_base`. An enum takes a built-in type or a name, and no `int[]` or `int?`.

### `_expression_statement_expression` — what can be a statement (`packages/csharp/grammar.smtree.ts`, `rules:`)

Reauthored with `accepts-invalid-syntax`. The standard's `statement_expression` is an invocation, an object creation,
an assignment, `++` or `--`, or `await`. Upstream takes any prefix or postfix operator and a parenthesized expression
too, so `-a;`, `a!;` and `(f());` parse (csc: CS0201). `new int[1];` was one as well: upstream reads it as an object
creation of the type `int[1]`. `object_creation_expression` takes no array type, so it is an `array_creation_expression`
everywhere. The initializers and the iterators of a `for` are
lists of the same expressions, one rule for both as in the standard (`statement_expression_list`), with no comma after
the last.
`non_lvalue_expression` held the rule as a member, so it names the members it had.
