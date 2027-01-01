# @semmetree/typescript

Typed factories, guards, kind ids, a reader and a native renderer for TypeScript, generated from the tree-sitter-typescript grammar by `@semmetree/codegen`. The package exports the language descriptor and its types; everything you call is reached through an engine.

A [portable surface](../common/README.md#the-portable-surface), selected with `api: 'portable'`, parses this language into structures of a cross-language vocabulary and builds nodes from them. Queries and edits use the grammar-specific engine shown below.

## Installation

Install the language package with your preferred package manager; for example:

```bash
npm install @semmetree/typescript
```

## Quick start

```ts
import typescript from '@semmetree/typescript';

using ts = await typescript.createEngine();

const iface = ts.build.interfaceDeclaration({
	name: 'User',
	body: ts.build.interfaceBody()
});

iface.$render(); // "interface User {}"
ts.render(iface).toString(); // "interface User {}"
```

A node belongs to the engine that built or read it, and renders, edits and takes trivia through that engine. `ts.build` is the only way to make nodes; a node made anywhere else has no engine, and `$render()` says so.

## Reading

`parse` returns a lazily hydrated tree: a child is read the first time an accessor reaches it. Nothing you leave alone is re-spelled, so an untouched tree renders back to its own source, byte for byte.

```ts
import typescript from '@semmetree/typescript';

using ts = await typescript.createEngine();
const source = 'let x:   number = 1; // keep me\n';

const program = ts.parse(source);
program.$render() === source; // true
```

## Comments

`$trivia.with` gives a copy of a node with other comments around it; `$update` changes them on the node itself. A loose string is built into the grammar's default comment.

```ts
import typescript from '@semmetree/typescript';

using ts = await typescript.createEngine();

const iface = ts.build.interfaceDeclaration({
	name: 'User',
	body: ts.build.interfaceBody()
});

iface.$trivia.with({ leading: ['// the user'] }).$render(); // "// the user\ninterface User {}"
```

## Guards

The guards narrow to this engine's language: a node of another engine of the language passes, a node of another language does not, and a value with no engine never does.

```ts
import typescript from '@semmetree/typescript';

using ts = await typescript.createEngine();
const built = ts.build.interfaceDeclaration({
	name: 'User',
	body: ts.build.interfaceBody()
});

ts.isNode(built); // true
ts.isNode({ $type: built.$type }); // false
```

## Types

The package index exports types only, besides the descriptor.

```ts
import type { TypescriptAPI, InterfaceDeclaration, FunctionDeclaration } from '@semmetree/typescript';
```

`TypescriptAPI` is the language's type-level shape, from which every engine type is derived (`Engine<TypescriptAPI>`).

## Regenerating

Everything under `src/` is generated. Change the grammar or the codegen, never the output:

```bash
pnpm exec tsx packages/cli/src/cli.ts gen --grammar typescript --all --output packages/typescript/src
```

## License

MIT
