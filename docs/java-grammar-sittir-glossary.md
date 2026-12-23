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
starts after it.

The line terminator is a fixed `\n` to the render, not a slot: the render
writes every line break in the render's line ending (`layout.newline`), so
`build.stringLiteralTextBlock()` renders `"""\n"""`, or `"""\r\n"""` under
`newline: '\r\n'`. `_line_terminator` is authored because enrich lifts a token
inside an alias into a rule of its own, and a layer must be enrich's fixpoint.

### `text_block_white_space` (`packages/java/grammar.sittir.ts`, `rules:`)

The JLS TextBlockWhiteSpace run between the opening `"""` and its line
terminator: `token.immediate(/[ \t\f]+/)`. It is authored as a kind because
enrich would promote the pattern in the `white_space` field to a kind of its
own, and a layer must be enrich's fixpoint. `bindings.scm` marks it
`@unclaimed` as a layout token: the white space before the line terminator is
no part of the string's value.

### `hex_floating_point_literal` (`packages/java/grammar.sittir.ts`, `rules:`)

Reauthored with two causes. In JLS 3.10.2 a HexadecimalFloatingPointLiteral is
HexSignificand BinaryExponent [FloatTypeSuffix], a BinaryExponent is
BinaryExponentIndicator SignedInteger, and a SignedInteger is [Sign] Digits.

- `accepts-invalid-syntax`: upstream makes the binary exponent optional, so it
  reads `0x5.4`, `0x5.` and `0x.4` as literals, which javac rejects
  ("malformed floating-point literal"). With no exponent, the significand of
  digits with an optional point is also integer text such as `0xFF`, so a
  portable integer value would build as either that form or a decimal integer
  literal, and no default decides between them.
- `rejects-valid-syntax`: upstream spells the exponent's digits as a decimal
  integer literal's, which allow no leading zero and only one underscore after
  the first digit, so it rejects `0x1p01` and `0x1p1__0`, which javac accepts.

The rule keeps upstream's prefix, significand, sign and float type suffix. Its
exponent is required, and the exponent's digits are JLS Digits,
`seq(/[0-9]+/, repeat(seq(/_+/, /[0-9]+/)))`, as one token with no choice in
it. A choice there would split each form of the literal in two, so the literal
keeps its two forms: `hex_floating_point_literal_arm1`, digits with an optional
point after them, and `hex_floating_point_literal_arm2`, digits after a point.

Upstream's corpus entry "floating point literals" holds `0x5.4;`, which parses
with an error, so the validators leave the entry out. The local entry "floating
point literals, each hex one with its binary exponent" is that entry with
`0x5.4p0;` in its place.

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

The `portable-kind-unclaimed` floor: the kinds a route seats that no claim or container reads, so a portable read of one carries the raw node. The floor only shrinks: once a claim reads a kind, its entry matches nothing, and generation stops until the entry goes. They are seated by forms the vocabulary has no claim for yet: `package_declaration`, the module directives (`exports`, `opens`, `provides`, `requires`, `uses`), `annotation_type_declaration`, `annotated_type`, `variable_declarator`, `formal_parameters_list`, `constructor_body`, `enum_body`, `synchronized_statement`, `try_statement_catches`, `catch_formal_parameter`, the annotation element forms (`element_value_pair`, `element_value_array_initializer`), `wildcard`, and the arms of array and object creation, assert, cast, record pattern components, resources and switch labels. Each leaves when a claim reads it.

### `global` — keywords and literals are no names (`packages/java/grammar.sittir.ts`, `reserved:`)

Reauthored with `accepts-invalid-syntax`. JLS 3.8: an Identifier is IdentifierChars that is not a ReservedKeyword,
BooleanLiteral or NullLiteral. Upstream declares no reserved set, so where a name stands it reads any of them as
`identifier`: `int class = 1;` and `int null;` parse. The set holds the reserved keywords and `true`, `false` and
`null`; the word refuses them wherever the grammar reads a name, and the builders refuse them as a name's text. The
witnesses name `identifier` itself, the grammar's word, with the one text each spells.
