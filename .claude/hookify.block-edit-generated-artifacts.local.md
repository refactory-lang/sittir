---
name: block-edit-generated-artifacts
enabled: true
event: file
conditions:
  - field: file_path
    operator: regex_match
    pattern: 'packages/(?!(?:cli|codegen|common|model|tools|types)/)[^/]+/(src/|\.smtree/|factory-map\.json5$|overrides\.suggested\.ts$)|rust/crates/semmetree-(?!(?:core|engine|node-macros|parity-tests)/)[^/]+/src/'
action: block
---

🚫 **Refusing to edit a generated artifact** — this file is derived output, not a source.

Hand-editing it will be overwritten on the next regen and diverges from the source of truth. Instead:

1. Fix the codegen — `packages/codegen/src/**` — or the grammar overrides — `packages/<lang>/grammar.smtree.ts` (note: `grammar.smtree.ts` is editable; `overrides.suggested.ts` is generated).
2. Regenerate: `pnpm exec tsx packages/cli/src/cli.ts gen --grammar <lang> --all --output packages/<lang>/src`

(Editable by design: `packages/codegen/src/**`, `packages/<lang>/grammar.smtree.ts`, and the hand-written packages `packages/{cli,codegen,common,model,tools,types}` and crates `rust/crates/semmetree-{core,engine,node-macros,parity-tests}`. Blocked, for every grammar package: `packages/<lang>/{src,.smtree}`, `factory-map.json5`, `overrides.suggested.ts`, `rust/crates/semmetree-<lang>/src/**` — including inside `.claude/worktrees/`.)
