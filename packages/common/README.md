# @sittir/common

The shared runtime boundary for Sittir: language loading, engine ownership, node operations, query evaluation, and native integration.

```ts
import { createEngine } from '@sittir/common';
import rust from '@sittir/rust';

using rs = await createEngine(rust);
rs.build.identifier('value').$render(); // "value"
```

The language descriptor supplies the generated API and native binding. There is no JavaScript renderer fallback. Use the engine's builders and readers rather than constructing raw node storage.

## The portable engine

For a language with bindings, `api: 'portable'` returns an engine over the cross-language vocabulary. It parses source into plain structures, each named by its vocabulary path in `$path`, and builds nodes from them with one function per path:

```ts
import python from '@sittir/python';

using py = await python.createEngine({ api: 'portable' });
const file = py.parse('a = 1\n');
file.$path; // "file"

const loop = py.build.statement.loop.while({ condition: 'a', statements: ['b'] });
py.render(loop).toString(); // "while a:\n    b\n"
py.is.statement.loop.while(loop); // true
```

- `parse(source)` reads the whole source once. It returns a structure that loses nothing of the file but its comments, or it throws `ParseErrors`, when a syntax error sits on the file itself. It frees its tree before it returns, unless a node of the tree stayed in the structure.
- `project(node)` gives the structure of a node another engine of the language parsed or built. A node the vocabulary can't express stays in its slot as the node itself, which `isNode` tells apart, and a callback receives each one with the reason.
- `build` has a function for each path the language can build. Python, Rust and TypeScript build what they read. Java and Go build only some of their paths so far.
- `release` and `scope` free what `build` returned, as on any engine. What is never released lasts until the engine is disposed.
- `kinds` and `is` classify nodes by path. A language's guards take a node of the language or a kind id of it. A keyword leaf is a kind id (rust's `u8`, `true` or `self`), classified by its kind and its fixed text: `rust.is.portable.type.primitive.boolean(rust.kinds.BoolKeyword)` is true. Reading a kind id needs the language's rows, so it throws until an engine of the language exists.

The engine takes the options every engine takes. An `intercept` hook sees the language's own nodes: `parse` gets the root before it is projected, and `render` gets the node a builder made. Queries and edits belong to the grammar-specific engine.

The shared guards in `@sittir/common/portable` read nodes of every bound language and answer false for a bare kind id, which names no language. A kind whose reading depends on where it sits reads by its next reading there: a method inside an impl or class body reads as a function, and a closure parameter as no parameter.

See the [usage guide](../../docs/use-cases-and-examples.md), [architecture](../../.claude/architecture.md), and [development guide](../../DEVELOPMENT.md).
