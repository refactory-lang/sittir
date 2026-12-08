# One shared attribute shape (proposal, 2026-12-05)

**Status:** ruled 2026-12-07. The user chose option B, "B: a name wherever there is one", with python's decorator edit. The bindings spec's Decided section carries the ruling. The renames plan's C7 and Y7 and the Go/Java plan's J1 and § E10's features apply it. Three lines below were wrong when written:
- §4.2's synonyms spell path segments and flags, not members. So `decorators` and `annotations` are not synonyms of `attributes`: each holder captures `@attributes`.
- The facts that read a decorator's name don't keep their meaning on their own. Under the edit they need a field's absence tested at the decorator, which the pinned reader refused. The user allowed it on 2026-12-07 ("Allow negated fields"; the rule-library plan's tooling item 23).
- "`attributes`, `attribute` and `path`: every language" is the concept's holder set. The feature guard checks `attributes` path by path, so each path that holds it is cut by its own holder set (the Go/Java plan's § E10's features).

The user, 2026-12-05: "Decorators are expressions? Attributes/annotations all should be one shared concept."

Today the vocabulary holds two concepts:
- **`Decorators`**, "a function applied to a declaration where it is declared": `decorators: [expression]`, held by typescript and python.
- **`Attributes`**, "annotations on a declaration that are not evaluated": `attributes: [attribute]`, with `attribute{path, arguments}` from `AttributeContent`. Rust and Java hold it.

Both options below make one path, `attribute`, and one member on every declaration, `attributes`, with `decorators` and `annotations` as its synonyms (the bindings spec §4.2). They differ in where a decorator's content goes. "Not checked" marks a cell nobody built, probed or read.

## What each compiler holds

| language | compiler AST | content |
|---|---|---|
| typescript | tsc `Decorator{expression}`. ECMA-262's grammar splits DecoratorMemberExpression and DecoratorCallExpression (a member chain, with arguments) from DecoratorParenthesizedExpression, `( Expression )` | an expression |
| python | ast `decorator_list: [expr]`; any expression since PEP 614 | an expression |
| rust | syn `Attribute{style, meta}`: `Meta::Path`, `Meta::List{path, delimiter, tokens}`, `Meta::NameValue{path, value}` | a path, with unparsed tokens or `= value` |
| Java | javac `JCAnnotation{annotationType, args}`; `max = 5` is a `JCAssign` | a name and arguments |
| C# | Roslyn `AttributeSyntax{name, argumentList}`, with `AttributeArgument{nameEquals?, nameColon?, expression}` | a name and arguments |
| Swift | SwiftSyntax `AttributeSyntax{attributeName, arguments}` | a name and arguments |
| C++ | Clang's attribute: a scope (`gnu::`), a name and arguments | a name and arguments |

## Arguments, in either option

- **`arguments` lists what a call passes:** expressions, and a named argument as python's `argument.keyword{name, value}` reads it. Java's `max = 5` and C#'s `X = 1` read the same way. Typescript, python, Java, C#, Swift and C++ hold it.
- **Rust's input isn't parsed.** syn keeps it as tokens with their delimiter, so rust reads it as `tokens` (syn's `Meta::List.tokens`). That's a rust member beside `value` (`#[a = "x"]`) and `inner` (`#![…]`), and Y7's `arguments` becomes `tokens`. A token tree isn't a list of arguments, and one member has one shape.
- **Not checked:** the argument nodes of tree-sitter-c-sharp, -swift and -cpp. Those languages hold the concept on paper.

## Option A: the content each compiler AST holds

Typescript and python read `attribute{expression}`. The other languages read `attribute{path, arguments?}`, and rust's members besides.

| source | read | build |
|---|---|---|
| ts `@a.b` | `attribute{expression: expression.member{a, b}}` | renders `@a.b` |
| ts `@f(x)` | `attribute{expression: expression.call{function: f, arguments: [x]}}` | renders `@f(x)` |
| ts `@(g)` | `attribute{expression: expression.parenthesized{g}}` | renders `@(g)` |
| ts `@(a[0])` | `attribute{expression: expression.parenthesized{expression.subscript{…}}}`; it parses after 1a | renders `@(a[0])`. A bare `expression.subscript` builds no decorator form, so the user writes the parentheses |
| py `@property` | `attribute{expression: property}` | renders `@property` |
| py `@app.route("/")` | `attribute{expression: expression.call{function: expression.member{app, route}, arguments: ["/"]}}` | renders the same |
| py `@buttons[0].clicked` | `attribute{expression: expression.member{expression.subscript{…}, clicked}}` | renders the same |
| rust `#[derive(Debug)]` | `attribute{path: derive, tokens: (Debug)}` | renders the same |
| rust `#[a = "x"]` | `attribute{path: a, value: "x"}` | renders the same |
| rust `#![inner]` | `attribute{path: inner, inner}` | renders the same |
| Java `@Override` | `attribute{path: Override}` | renders the same |
| Java `@Size(max = 5)` | `attribute{path: Size, arguments: [argument.keyword{name: max, value: 5}]}` | renders the same |
| C# `[Obsolete("x")]` | `attribute{path: Obsolete, arguments: ["x"]}` | renders the same |
| Swift `@available(iOS 13, *)` | `attribute{path: available, arguments: […]}`; not checked | renders the same |
| C++ `[[nodiscard]]` | `attribute{path: nodiscard}` | renders the same |

## Option B: a name and its arguments everywhere, and an expression only where the content is no name (recommended)

A decorator that is a name, or a call of a name, reads as every other language's attribute does. Any other content reads `attribute{expression}`. Typescript's split is ECMA-262's own. Python's is the shared concept's.

| source | read | build |
|---|---|---|
| ts `@a.b` | `attribute{path: a.b}`: `decorator_member_expression` reads `identifier.qualified` | renders `@a.b` |
| ts `@f(x)` | `attribute{path: f, arguments: [x]}`: `decorator_call_expression` is read through | renders `@f(x)` |
| ts `@(g)` | `attribute{expression: g}` | an `expression` builds the parenthesized form: `@(g)` |
| ts `@(a[0])` | `attribute{expression: expression.subscript{…}}`; it parses after 1a | renders `@(a[0])`; any expression builds |
| py `@property` | `attribute{path: property}` | renders `@property` |
| py `@app.route("/")` | `attribute{path: app.route, arguments: ["/"]}`, through python's decorator edit below | renders the same |
| py `@buttons[0].clicked` | `attribute{expression: expression.member{expression.subscript{…}, clicked}}` | renders the same; python needs no parentheses |
| rust, Java, C#, Swift, C++ | as in option A | as in option A |

**Python's grammar edit.** Python's `decorator` holds one expression, and its name chain parses as `attribute` (`expression.member`). So a name and its arguments need a form of their own. That's a member-level edit: `decorator`'s content becomes `choice(seq(field('path', $.dotted_name), optional(field('arguments', $.argument_list))), field('expression', $.expression))`, with the name form preferred by precedence. `dotted_name` already reads `identifier.dotted`, and no new kind is minted. The edit changes the parse and authors a vocabulary shape without a variance cause. The user's 2026-10-25 rule ("no whole-rule rewrite authors a vocabulary shape without a cause") is about whole-rule rewrites, so this member-level edit needs the user's word.

## Costs, API rows and item 1's rows

| | option A | option B |
|---|---|---|
| item 1's 267 `portable-emit-unplaced-arm` rows | 1a clears the 89 `expression.parenthesized.expression` rows. The 178 stay: the decorator's call and member kinds stay narrow arms of `expression.call` and `.member` | **all go:** no decorator kind claims an expression path. 1a still lands, since `@(a[0])` must parse |
| read, per decorator | typescript and python read the decorator through today, so they gain one node, the `attribute` | **about the same:** the `attribute` node is added, typescript's call node is read through, and python reads `dotted_name` where it read `call` and `attribute` |
| build, per decorator | one more builder call | **about the same** |
| parse | **unchanged** | python's decorator gains a conflict between its two forms, settled by precedence: a GLR fork per decorator with a dotted head. Not measured |
| grammar edits | **1a only** | 1a, and python's decorator edit, which needs the user |
| shared reading | `@Override`, `#[test]` and `[Obsolete]` read `{path}`, while `@property` and `@Injectable()` read `{expression}` | **every name form reads `{path}`.** Only a general expression reads `{expression}` |
| follows the compiler AST | **yes, every language** | typescript follows ECMA-262's grammar, not tsc's node. Python follows neither its grammar nor ast; it follows the user's shared concept |

API rows, in both options:
- python on master: `decorators: [expression]` on functions, classes and methods becomes `attributes: [attribute{…}]`, with `(decorator) @attribute`. The facts that read a decorator's name (`@staticmethod`, `@override`; bindings lines 25–29) keep their meaning.
- typescript: C7's branch shape `decorators: [expression.member | .call | .parenthesized]` becomes `attributes: [attribute]`.
- Java: J16's `annotations` becomes `attributes`, and `element_value_pair` reads `argument.keyword`.
- rust: Y7's `arguments` becomes `tokens`.
- features: `Decorators`, `FunctionDecorators`, `MemberDecorators`, `Attributes` and `AttributeContent` are recut by holder set.
  - `attributes`, `attribute` and `path`: every language.
  - `arguments`: every language but rust.
  - `expression`: typescript and python.
  - `tokens`, `value` and `inner`: rust.

Option B's extra API rows:
- typescript's bindings lines 427–429 go, and `decorator_member_expression` reads `identifier.qualified`;
- python's decorator parses with `path`, `arguments` and `expression` fields, and the facts' patterns follow it.

## Recommendation

**Option B.** One concept is one reading for the common case: `@Override`, `@property`, `#[test]` and `[Obsolete]` all read `attribute{path}`. The 267 rows go, at about today's read and build cost. Its price is python's decorator edit, which needs the user's word.

If the user declines that edit, python's name forms have no path without tooling. The read can't turn an `expression.member` chain into a name: that's a value map, which the bindings lack.
