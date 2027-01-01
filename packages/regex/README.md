# @semmetree/regex

Typed Regex IR builders generated from the `tree-sitter-regex` grammar by `@semmetree/codegen`.

## Quick start

Install the language package with your preferred package manager; for example:

```bash
npm install @semmetree/regex
```

```ts
import regex from '@semmetree/regex';

using rx = await regex.createEngine();
const source = '[a-z]+';
rx.parse(source, { errors: 'throw' }).$render() === source; // true
```

## Regenerating

```bash
pnpm exec tsx packages/cli/src/cli.ts gen --grammar regex --all --output packages/regex/src
```

This grammar is included in the workspace's stable grammar and validation sets.
