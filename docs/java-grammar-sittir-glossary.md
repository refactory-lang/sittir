# Java Overrides Glossary

Per-rule reference for `packages/java/grammar.sittir.ts`: each patch the layer
makes to the upstream grammar, the language production it follows, and what
would break without it.

---

### `_multiline_string_literal` — the opening line (`packages/java/grammar.sittir.ts`, `rules:`)

Reauthored with `accepts-invalid-syntax`. The JLS TextBlock production is
`"""` {TextBlockWhiteSpace} LineTerminator {TextBlockCharacter} `"""`: the
opening delimiter is followed by optional spaces, tabs or form feeds, then a
line terminator, before any content. Upstream puts the content right after
`"""`, so it reads `""""""` and `"""x"""` as text blocks, which javac rejects
("illegal text block open delimiter sequence, missing line terminator").

The rule keeps upstream's members and inserts, after the opening `"""`:

- `white_space`: an optional `text_block_white_space`;
- the line terminator: `_line_terminator`, `token.immediate(/\r?\n|\r/)`,
  aliased to the anonymous `"\n"`.

Both are immediate, so a comment between the delimiter and the line terminator
is an error, as in javac. One token holds every JLS LineTerminator, so `\r\n`
lexes whole. The content no longer holds the opening line break, so a fragment
starts after it. The content is a list of `elements`: fragments, escape
sequences and interpolations, each a node of its own, so an escape that Java
doesn't have is refused here as in any other string.

The line terminator is a fixed `\n` to the render, not a slot: the render
writes every line break in the render's line ending (`layout.newline`), so
`build.stringLiteral.textBlock()` renders `"""\n"""`, or `"""\r\n"""` under
`newline: '\r\n'`. `_line_terminator` is authored because enrich lifts a token
inside an alias into a rule of its own, and a layer must be enrich's fixpoint.

### `text_block_white_space` (`packages/java/grammar.sittir.ts`, `rules:`)

The JLS TextBlockWhiteSpace run between the opening `"""` and its line
terminator: `token.immediate(/[ \t\f]+/)`. It is authored as a kind because
enrich would promote the pattern in the `white_space` field to a kind of its
own, and a layer must be enrich's fixpoint. `bindings.scm` marks it
`@unclaimed` as a layout token: the white space before the line terminator is
no part of the string's value.

### Number literals (`packages/java/grammar.sittir.ts`, `rules:`)

Each number kind is one token whose parts are slots: the digits, the suffix
(`suffix`, `l` or `f` and the like) and, where Java has one, the radix prefix
(`radix_prefix`), whose letter case is a preference. Digits follow the JLS: any
number of underscores between two of them, none at either end.

- `decimal_integer_literal` is one pattern, `0` or digits that don't start with
  one, so it has one form and `0` builds as any other number does.
- `octal_integer_literal` starts with a bare `0`. Upstream also takes `0o17`,
  which is no Java.
- `decimal_floating_point_literal` has four forms, after what makes it a float:
  a point after digits (`point`, the default), a point before them
  (`leading_point`), an exponent alone (`scientific`), or a suffix alone
  (`suffixed`). Its digits may start with a zero, so `01e5` and `09f` are floats,
  as javac reads them.
- `hex_floating_point_literal` is one pattern for the whole number up to its
  suffix. The binary exponent is required (JLS 3.10.2); upstream makes it
  optional and so reads `0x5.4` and `0x5.`, which javac rejects ("malformed
  floating-point literal"). With no exponent the digits are also those of a hex
  integer, and nothing would decide between the two. The exponent's digits are
  JLS Digits, so `0x1p01` and `0x1p1__0` are taken. A choice inside the token
  would split it into forms nobody picks between, so the pattern holds them all.

Upstream's corpus entry "floating point literals" holds `0x5.4;`, which parses
with an error, so the validators leave the entry out. The local entry "floating
point literals, each hex one with its binary exponent" is that entry with
`0x5.4p0;` in its place.

### `escape_sequence` (`packages/java/grammar.sittir.ts`, `rules:`)

The four escapes of the JLS are its forms: one letter (`simple`, the default),
`octal`, `unicode_fixed` (four hex digits after any number of `u`) and
`line_break`, which only a text block holds, so `_string_literal` leaves it out.

### The two switches (`packages/java/grammar.sittir.ts`, `rules:`)

A switch that runs statements and one that gives a value are two kinds,
`switch_statement` and `switch_expression`, each with a block and an arrow rule
of its own. After the arrow `switch_expression_rule` holds the value itself and
writes the semicolon behind it; `switch_statement_rule` holds a statement, whose
own semicolon ends it. A `case …:` group has the same shape in both, so
`switch_block_statement_group` stays one kind. It holds one label, since javac
makes a case of each `case …:`, and one with no statements where another follows.

`case_label` holds the labels in one list. The `default` of `case null, default`
is a slot of its own, `default_label`, behind a comma the slot brings with it: a
last element of the list would leave its comma behind where it is absent. The
parser also takes `case 1, default`, which javac refuses, since it allows
`default` only after `null`.

### `empty_statement` (`packages/java/grammar.sittir.ts`, `rules:`)

`;` alone, as a statement and as a member of a class, interface or annotation
body, where upstream has a bare token. As a kind it has a builder and a portable
name.

### Parameters without a receiver (`packages/java/grammar.sittir.ts`, `rules:`)

A receiver (`C this`) stands only in the header of a method or a constructor. So
records and lambdas take `_formal_parameters_without_receiver`, a copy of
`formal_parameters` whose list leaves `receiver_parameter` out and which shows
as `formal_parameters` in a parse.

### `explicit_constructor_invocation` (`packages/java/grammar.sittir.ts`, `rules:`)

`this(…)` and `super(…)` are its `unqualified` form. `a.super(…)` is its
`qualified` form, whose callee is a kind of its own,
`qualified_super_constructor`, as the callee of `a.f(…)` is.

### `dimensions`, `dimension`, `array_type` (`packages/java/grammar.sittir.ts`, `rules:`)

Each `[]` is one node, so the number of brackets and the annotations before each
can be read. In a type they nest, as in javac: `int[][]` is an `array_type`
whose element is the `array_type` `int[]`. Each node holds the annotations
written before its own brackets, so in `int @A [] @B []` the outer node holds
`@B`. Java gives `@A` to the whole array and `@B` to its elements (JLS 9.7.4);
nodes that each cover one stretch of text cannot nest that way. After a name, a
method header or an array creation the brackets stand side by side as
`dimension`s of one `dimensions`.

### `wildcard` and `wildcard_bound` (`packages/java/grammar.sittir.ts`, `rules:`)

`? extends T` and `? super T` hold one `wildcard_bound`, with the type in the
slot `upper_bound` or `lower_bound`, as javac's `JCWildcard` has them. Upstream
writes both in a hidden rule: `extends T` leaves a bare type in the wildcard,
and `super T` the expression `super` beside a type. The gap is declared on
`wildcard`, the visible kind it shows on.

### Slot names (`packages/java/bindings.scm`, `packages/java/grammar.sittir.ts`)

A slot has the vocabulary's name in both APIs. Where upstream's field has
another name, a claim captures the slot itself: `(class_declaration superclass:
(_) @extends)` renames `superclass` in the builders too, while a capture behind
the kind the slot holds, `superclass: (superclass type: (_) @extends)`, names
only the portable slot. A position upstream leaves without a field gets its name
in `rules:` or `edits:`: a call's `callee`, a `for`'s `initializers`, the `body`
of a `finally`. So does one inside a hidden rule, which enrich doesn't label:
the types after `throws` are the `thrown` of `_method_header`.

### `cast_expression` and `update_expression` (`packages/java/grammar.sittir.ts`, `rules:`)

A postfix `++` binds closer than a cast or a unary operator, so `(byte) a++`
casts `a++` and `-a++` negates it. Its rank is one above the prefix form's, and
its operand is a primary or another postfix expression. A cast takes one type,
which may be an `intersection_type`.

### `_unqualified_object_creation_expression` — type arguments before annotations (`packages/java/grammar.sittir.ts`, `rules:`)

Reauthored with `accepts-invalid-syntax`. In JLS 15.9 an
UnqualifiedClassInstanceCreationExpression is `new` [TypeArguments]
ClassOrInterfaceTypeToInstantiate `(` [ArgumentList] `)` [ClassBody], and a
ClassOrInterfaceTypeToInstantiate begins with the annotations on the type, so
the constructor's type arguments come before them. Upstream admits annotations
on both sides of the type arguments, so it reads `new @C <B> D()`,
`new @C <B> @E D()` and `a.new @C <B> Inner()`, which javac rejects
("<identifier> expected"). It also
gathers both runs into the one `annotations` list, so the template, which
writes the list before the type arguments, turned `new <B> @C D()` into
`new @C <B> D()` wherever a creation was written through it: a build, or a read
written through its templates.

The rule keeps upstream's members without the choice between them: `new`, the
optional `type_arguments`, the `annotations`, the type, the arguments and the
optional class body. A build and a read written through its templates both give
`new <B> @C @E D()`, the annotations in list order, which javac accepts, as it
does the form with a class body and the qualified `a.new <B> @C Inner()`, whose
arm takes the same rule. With one form, neither the unqualified creation nor
the qualified arm raises `unclassifiable-shape`.

### `_variable_initializer` / `_element_value` (`packages/java/grammar.sittir.ts`, `edits:`)

A variable's value is an expression or an array initializer, and an annotation's is an expression, an annotation or an
array of values. An array can only mean the braces, so each group's braced arm is its default: `int[] x = { 1, 2 }`,
`@A(k = { "a", "b" })`.

### `expectDiagnostics` (`packages/java/grammar.sittir.ts`)

`union-slot-routed-repeated` on `annotation_argument_list`: its rule holds either
named arguments (`@A(max = 5)`) or one value (`@A(5)`), and the kinds of both
share one list.

### `global` — keywords and literals are no names (`packages/java/grammar.sittir.ts`, `reserved:`)

Reauthored with `accepts-invalid-syntax`. JLS 3.8: an Identifier is IdentifierChars that is not a ReservedKeyword,
BooleanLiteral or NullLiteral. Upstream declares no reserved set, so where a name stands it reads any of them as
`identifier`: `int class = 1;` and `int null;` parse. The set holds the reserved keywords and `true`, `false` and
`null`; the word refuses them wherever the grammar reads a name, and the builders refuse them as a name's text. The
witnesses name `identifier` itself, the grammar's word, with the one text each spells.
