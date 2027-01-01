# @semmetree/java

Typed Java IR builders generated from the `tree-sitter-java` grammar by `@semmetree/codegen`.

Regenerate:

```bash
pnpm exec tsx packages/cli/src/cli.ts gen --grammar java --all --output packages/java/src
```

This grammar is not yet part of the default validation gates. Once it matures, add
`"semmetree": { "stable": true }` to `package.json`.
