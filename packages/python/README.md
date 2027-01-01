# @semmetree/python

Typed factories, guards, kind ids, a reader and a native renderer for Python, generated from the tree-sitter-python grammar by `@semmetree/codegen`. The package exports the language descriptor and its types; everything you call is reached through an engine.

A [portable surface](../common/README.md#the-portable-surface), selected with `api: 'portable'`, parses this language into structures of a cross-language vocabulary and builds nodes from them. Queries and edits use the grammar-specific engine shown below.

## Installation

Install the language package with your preferred package manager; for example:

```bash
npm install @semmetree/python
```

## Quick start

```ts
import python from '@semmetree/python';

using py = await python.createEngine();

const fn = py.build.functionDefinition({
	name: 'greet',
	parameters: [],
	body: py.build.suiteBlock(py.build.passStatement)
});

fn.$render(); // "def greet():\n    pass\n"
py.render(fn).toString(); // "def greet():\n    pass\n"
py.parse(fn.$render(), { errors: 'throw' }).$errors.length === 0; // true
```

A node belongs to the engine that built or read it, and renders, edits and takes trivia through that engine. `py.build` is the only way to make nodes; a node made anywhere else has no engine, and `$render()` says so.

## Reading

`parse` returns a lazily hydrated tree: a child is read the first time an accessor reaches it. Nothing you leave alone is re-spelled, so an untouched tree renders back to its own source, byte for byte.

```ts
import python from '@semmetree/python';

using py = await python.createEngine();
const source = 'def greet(name):\n    # say hello\n    print( name )\n';

const module = py.parse(source);
module.$render() === source; // true
```

## Comments

`$trivia.with` gives a copy of a node with other comments around it; `$update` changes them on the node itself. A loose string is built into the grammar's default comment.

```ts
import python from '@semmetree/python';

using py = await python.createEngine();

const fn = py.build.functionDefinition({
	name: 'greet',
	parameters: [],
	body: py.build.suiteBlock(py.build.passStatement)
});

fn.$trivia.with({ leading: ['# entry point'] }).$render(); // "# entry point\ndef greet():\n    pass\n"
```

## Guards

The guards narrow to this engine's language: a node of another engine of the language passes, a node of another language does not, and a value with no engine never does.

```ts
import python from '@semmetree/python';

using py = await python.createEngine();
const built = py.build.functionDefinition({
	name: 'greet',
	parameters: [],
	body: py.build.suiteBlock(py.build.passStatement)
});

py.isNode(built); // true
py.isNode({ $type: built.$type }); // false
```

## Types

The package index exports types only, besides the descriptor.

```ts
import type { PythonAPI, FunctionDefinition, ClassDefinition } from '@semmetree/python';
```

`PythonAPI` is the language's type-level shape, from which every engine type is derived (`Engine<PythonAPI>`).

## Regenerating

Everything under `src/` is generated. Change the grammar or the codegen, never the output:

```bash
pnpm exec tsx packages/cli/src/cli.ts gen --grammar python --all --output packages/python/src
```

## License

MIT
