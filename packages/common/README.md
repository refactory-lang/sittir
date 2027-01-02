# @semmetree/common

The shared runtime boundary for Semmetree: language loading, engine ownership, node operations, query evaluation, and native integration.

```ts
import { createEngine } from '@semmetree/common';
import rust from '@semmetree/rust';

using rs = await createEngine(rust);
rs.build.identifier('value').$render(); // "value"
```

The language descriptor supplies the generated API and native binding. There is no JavaScript renderer fallback. Use the engine's builders and readers rather than constructing raw node storage.

## The portable surface

For a language with bindings, `api: 'portable'` returns an engine over the cross-language vocabulary. It parses source into plain structures, each named by its vocabulary path in `$path`, and builds nodes from them with one function per path:

```ts
import python from '@semmetree/python';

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
- `kinds` and `is` classify nodes by path. They hold the paths the language reads, and work before an engine exists. A guard takes a node of the language, a kind id of it, or a token's text. A keyword leaf is a kind id (rust's `u8`, `true` or `self`), classified by its kind and its fixed text: `rust.is.portable.type.primitive.boolean(rust.kinds.BoolKeyword)` is true.

The engine takes the options every engine takes. An `intercept` hook sees the language's own nodes: `parse` gets the root before it is projected, and `render` gets the node a builder made. Queries and edits belong to the grammar-specific engine.

A kind's modifiers are steps behind its guard and behind its build function, in any order:

```ts
ts.build.declaration.member.method.async.private({ name: 'm', parameters: [], statements: [] }); // private async m() {}
ts.is.declaration.member.method.private.async(method); // a private method that is async
```

A guard reads a node by itself. What stands around it, such as the decorators of a Python method, doesn't count. Some modifiers are written by a node around the declaration, and a guard doesn't find them on any node: `is.declaration.type.class.ambient` is false for every class node, since TypeScript's `declare` stands outside it, until the grammar makes them one node. The same holds for Python's `@override`. The `;` of Rust's `m!();` belongs to the statement around the call, so no call node is `terminated`. A structure from `parse` or `project` lists such a modifier, so the same guard works on it.

A condition on the language's own engine asks for the same modifiers by name, whether a structure lists them or the path keeps them:

```ts
const methods = engine.parse(source).$query().$descendants.ofType(engine.kinds.portable.declaration.member.method);
methods.where((m) => m.is('static').and(m.is('async'))); // the static async methods
```

A name asks for one value, and a wider access finds the narrower ones too. Over C#, `is('private')` finds `private` and `private protected`, and `is('private.protected')` finds only the second. Over Rust, `is('public')` finds `pub`, `pub(crate)` and `pub(in …)`, and `is('public.restricted')` finds only the last. A modifier that stands outside the node can't be asked for: a decorator makes a Python method static, so `is('static')` is refused there.

See the [usage guide](../../docs/use-cases-and-examples.md), [architecture](../../.claude/architecture.md), and [development guide](../../DEVELOPMENT.md).
