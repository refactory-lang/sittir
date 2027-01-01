# @semmetree/types

Shared TypeScript contracts and type projections for Semmetree engines, generated language APIs, node families, queries, and rendering.

```sh
pnpm add @semmetree/types
```

| Type | Contract |
| --- | --- |
| `Language<API>` | A grammar descriptor with a lazily loaded implementation |
| `LanguageAPI` | A grammar's builders, guards, kind IDs, root/node types, and options |
| `Engine<API>` | The bound construction, parse, query, read, and render surface |
| `PortableLanguageAPI`, `PortableSurface<API>` | An engine over the cross-language vocabulary: parse, project, build, render, kinds and guards by path |
| `EngineOptions<API>` | API selection, grammar render options, and interceptors |
| `Rendered` | A render result with `toString`, `print`, and `save` |
| `Types<Engine>` | The engine's grammar-indexed node type map |
| `EngineDiagnostics`, `ParsedRead` | Low-level read diagnostics for tooling |

```ts
import type { Engine } from '@semmetree/types';
import rust, { type RustAPI } from '@semmetree/rust';

function identifier(rs: Engine<RustAPI>, name: string) {
	return rs.build.identifier(name);
}

using rs = await rust.createEngine();
identifier(rs, 'value').$render(); // "value"
```

These types describe syntax and engine contracts, not the target language's semantic type system. Vocabulary declarations also live here. The engine selected with `api: 'portable'` parses into them and builds from them. See the [usage guide](../../docs/use-cases-and-examples.md) and [architecture](../../.claude/architecture.md).
