# Go Overrides Glossary

Per-rule reference for `packages/go/grammar.sittir.ts`: each patch the layer
makes to the upstream grammar, the language production it follows, and what
would break without it.

---

### `source_file` — the terminator (`packages/go/grammar.sittir.ts`, `edits:`)

Upstream's `source_file` repeats a statement or a top-level declaration, each
followed by a line break, `;` or `\0`. Enrich lifts the two forms into the
hoisted arms `source_file_arm1` (`statement`) and `source_file_arm2`
(`topLevelDeclaration`), and names the trailing slot after the kind it holds,
`source_file_text`. The edits at `0/0/0/0/1` and `0/0/0/1/1` name that slot
`terminator`, its role: the word the code already uses for a statement's `;`
or automatic semicolon. A source file's config takes each arm's config among
its `elements`, the arm told apart by its keys (`elementsSeatOf`):

```ts
go.build.sourceFile({
	elements: [
		{ topLevelDeclaration: go.build.packageClause({ identifier: 'main' }), terminator: go.build.sourceFileText('\n') },
		{ statement: go.build.breakStatement(), terminator: go.build.sourceFileText('\n') }
	]
});
```

### `const_declaration` / `var_declaration` — the group in parentheses (`packages/go/grammar.sittir.ts`, `edits:`)

Each declares one spec, or a group of specs in parentheses. An array can only mean the group, so the group is the
default: `[a, b]` is `const ( a; b )`, and `[a]` is the group of one, not the bare spec.

### `special_argument_list_group` — the type and the expressions (`packages/go/grammar.sittir.ts`, `edits:`)

Upstream's `special_argument_list`, the arguments of `make` and `new`, holds a
type, then comma-separated expressions, then an optional trailing comma. Enrich
lifts that sequence into the visible `special_argument_list_group`. A type and
an expression can both be the word `identifier` (`make(T, n)`), so the two
positional slots would hold the same kind and nothing would tell them apart
(`untagged-slot-ambiguous`). The edits name the type at `0` `type` and each
expression at `1/0/1` `expression`; the edit at `2/0` names the trailing comma.

### `unary_expression` and `binary_expression` — the longest token (`packages/go/grammar.sittir.ts`, `rules:`)

Go's compiler takes the next token as the longest sequence of characters that
forms one, so `--y` is the token `--` and `y`, which no expression allows.
Upstream's lexer only looks for the tokens its state expects, and where `--` is
not expected it takes `-` twice. Each rule gets one more operator arm: the
two-character tokens its operator could be split from, then `_longest_token`, an
external the scanner never emits. The arm makes the lexer take the longer token
there and the parse fail. `binary_expression` carries it at `||`, the lowest
precedence, so `a * b--` and `a == b--` read as before. A space keeps two tokens
apart, so `- -y` reads, and a rebuild writes it. The arm needs a sentinel, so it
is for the parser only and the model never has it
(`dsl/primitives/role.ts::needsSentinel`).

### `expectDiagnostics` (`packages/go/grammar.sittir.ts`)

The `portable-kind-unclaimed` floor: the kinds a route seats that no claim or container reads, so a portable read of one carries the raw node. The floor only shrinks: once a claim reads a kind, its entry matches nothing, and generation stops until the entry goes. They are seated by forms the vocabulary has no claim for yet: every file's top level (`source_file_arm1`, `source_file_arm2`), the type forms `interface_type_group` and `map_type`, `for_clause` and `range_clause`, the spec groups and arms (`const_spec_group`, `var_spec_arm`, `field_declaration_arm`, `import_spec_list_group`, `type_declaration_group`), `literal_value`, `send_statement`, `communication_case`, `statement_list_arm`, `field_declaration_list_group` and `call_expression_arm1`. Each leaves when a claim reads it.
