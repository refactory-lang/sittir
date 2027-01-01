# Usage guide

These examples target `master` and are type-checked and executed by the documentation acceptance test. Larger runnable modules are indexed in [examples](../examples/README.md).

## Engine and language

Install the language package with your preferred package manager (for example, `npm install @semmetree/rust`). It exports generated types and a descriptor with its own `createEngine()` factory. Use the resulting engine's `build`, `is`, `kinds`, `parse`, and `render` surface. A node's rendering and query operations depend on its engine. A `using` declaration disposes the engine when its scope exits, including when an exception is thrown; keep the node operations inside that scope.

At module scope, `using` disposes the engine when module evaluation finishes, so exported engines or callbacks that run later need an explicitly managed, longer-lived engine.

```ts
import rust from '@semmetree/rust';

using rs = await rust.createEngine();
const name = rs.build.identifier('value');
name.$render(); // "value"
rs.isNode(name); // true
```

## Construction and coercion

The default engine's builder resolves ergonomic inputs according to the slot's grammar-derived type. An engine created with `api: 'strict'` builds with the explicit constructor shape. A lexical builder still takes text, and fixed syntax may be represented by a kind ID rather than a node factory.

```ts
import rust from '@semmetree/rust';

using strict = await rust.createEngine({ api: 'strict' });
const fn = strict.build.statement.function({
	name: strict.build.identifier('main'),
	parameters: undefined,
	body: strict.build.block()
});
fn.$render(); // "fn main() {}"
```

A default builder also takes the JavaScript value its kind stands for: a number for a number literal, a boolean for a boolean literal, and the whole text of a qualified name. This is **vocabulary-driven coercion**: the kind's path in the language's bindings (`literal.number`, `literal.boolean`, `identifier.qualified`) decides that the builder takes the value, and the grammar how it is written.

```ts
import rust from '@semmetree/rust';
import typescript from '@semmetree/typescript';

using rs = await rust.createEngine();
using ts = await typescript.createEngine();
ts.build.qualifiedIdentifier('A.B.C').$render(); // "A.B.C"
rs.build.qualifiedIdentifier('std::fmt::Display').$render(); // "std::fmt::Display"
rs.build.qualifiedIdentifier('::std').$render(); // "::std"
```

Each part is a plain name. A text without the mark, or with a part such as `Vec<T>`, is refused; build that name from its nodes. A slot that also holds a plain name doesn't guess from a dot in the text, so name the builder there: `genericType({ type: ts.build.qualifiedIdentifier('A.B'), … })`. The strict builders coerce nothing.

Where the names are separate already, `identifier` takes them one by one, and one call works in every language, since each writes its own mark:

```ts
import python from '@semmetree/python';
import rust from '@semmetree/rust';

using py = await python.createEngine();
using rs = await rust.createEngine();
py.build.identifier('os', 'path').$render(); // "os.path"
rs.build.identifier('std', 'fmt', 'Display').$render(); // "std::fmt::Display"
rs.build.identifier('x').$render(); // "x"
```

Each name is a text or a node of a plain name. The portable API's `build.identifier` does the same. Since every argument is a name, write `names.map((name) => rs.build.identifier(name))`, not `names.map(rs.build.identifier)`, which is refused.

Builders expose the grammar's forms, not a uniform object constructor for every kind. Lists may be variadic; forms may have separate named paths; required slots remain required. Use the generated signature rather than guessing an omitted field or a default arm. Lexical validation does not establish semantic validity of the resulting program.

## Parsing and errors

`parse` returns the typed root. Accessors materialize children on demand. An untouched root retains its source spelling.

```ts
import typescript from '@semmetree/typescript';

using ts = await typescript.createEngine();
const source = 'const answer: number = 42; // retained\n';
const root = ts.parse(source, { errors: 'throw' });
root.$errors.length === 0; // true
root.$render() === source; // true
```

`parse` also takes the UTF-8 bytes of a source, such as `await Bun.file(path).bytes()` or a Node `Buffer`. For a file on disk, `await ts.read(path)` reads it in native code. Neither makes a JavaScript string of the whole source.

Without `errors: 'throw'`, inspect `root.$errors` before assuming a complete parse. `depth` controls eager hydration; increasing it is not a repair for an invalid grammar or source.

## Accessors, guards, and immutable updates

Accessors return their declared slot values. A guard narrows a grammar kind; it is not a structural test for an arbitrary object with a matching `$type`.

```ts
import rust from '@semmetree/rust';

using rs = await rust.createEngine();
const root = rs.parse('fn old_name() {}\n');
const statements = root.statements().map((node) =>
	rs.is.functionItem(node)
		? node.$with.name(rs.build.identifier('new_name'))
		: node
);
const updated = root.$with.statements(...statements);
updated.$render(); // "fn new_name() {}\n"
root.$render(); // "fn old_name() {}\n"
```

Rebuilding a child leaves its ancestors unchanged. Return or render the updated root when transforming an entire file. Source-preserving edits retain untouched child bytes; rebuilt syntax follows the grammar's render rules.

## Querying parsed syntax

A parsed node's `$query()` exposes typed slot views and structural walks. `ofType` narrows kinds; `where` predicates operate on query facets rather than eagerly materialized node accessors.

```ts
import python from '@semmetree/python';

using py = await python.createEngine();
const root = py.parse('load(1)\nstore(2)\n');
const calls = Array.from(
	root.$query().$descendants.ofType(py.kinds.Call)
		.where((call) => call.callee.eq('load'))
);
calls.length === 1; // true
```

Queries require parsed structure. A newly constructed node or draft is not a parsed tree; render the updated root and parse the result again before querying it. [Read/query/update examples](../examples/23-read-query-with.ts) show slot views, traversal, and ancestor reconstruction together.

## Rendering

`node.$render()` returns source text. `engine.render(node)` returns a render result with `toString()`, `print()`, and `save(path)`. Render options are typed by the selected grammar.

```ts
import rust from '@semmetree/rust';

using rs = await rust.createEngine();
const name = rs.build.identifier('value');
rs.render(name).toString(); // "value"
```

Parsed nodes can reuse their source bytes. A fresh build is rendered from its structure. Neither path promises that every grammar construct is covered without exclusions; the native validation baseline records that coverage.

## Comments and layout

Use `$trivia` rather than editing raw layout storage. Leading and trailing trivia belong to the node. Inner trivia requires an appropriate empty node; the grammar and engine determine eligibility. `$trivia.with` gives a changed copy, and `$update` changes the node where it stands: in its draft each side is an array to assign or change, `draft.$trivia.leading.push('// note')`. After an update, read the nodes of that tree again from its root.

```ts
import rust from '@semmetree/rust';

using rs = await rust.createEngine();
const fn = rs.build.statement.function({
	name: 'main',
	parameters: [],
	body: rs.build.block()
});
fn.$trivia.with({ leading: ['// entry point'] }).$render(); // "// entry point\nfn main() {}"

fn.$update((draft) => {
	draft.name = 'start';
	draft.$trivia.leading = ['// entry point'];
});
fn.$render(); // "// entry point\nfn start() {}"
```

## Types and engine selection

Use per-kind exported types for language-specific code, or `Engine<LanguageAPI>` and the engine type map for generic utilities. Create an engine with `api: 'strict'` for strict construction; it loads only the strict builder namespace.

## The portable surface

`api: 'portable'` selects an engine over a vocabulary shared by every language with bindings. Its `parse` gives the source as plain structures named by vocabulary path, so one tool can read Python, Rust and TypeScript with the same code; its `build` has one function per path, and its `render` writes what they return. A node the vocabulary can't express stays in its slot as the node itself, and a build puts it back as it is.

Use the grammar-specific engine for queries, edits and anything a single language's syntax decides, and `project` to read one of its nodes as a structure. The [runtime example](../packages/common/README.md#the-portable-surface) shows both halves, and which languages build what they read.

See [shared types](../packages/types/README.md), the generated declarations, and [architecture](../.claude/architecture.md) for the type families and runtime boundaries.
