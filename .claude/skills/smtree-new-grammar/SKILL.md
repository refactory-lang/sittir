---
name: smtree-new-grammar
description: >
  Add a new tree-sitter grammar to semmetree (a new packages/<name> grammar package plus its
  rust/crates/semmetree-<name> native crate) and iterate it to a clean `gen --all`. Use when the
  user asks to bootstrap, add, onboard or set up a grammar/language (e.g. "set up a grammar for
  regex"), when running `semmetree tool bootstrap-grammar`, or when a freshly bootstrapped grammar's
  codegen fails and you need to tell authoring fixes from codegen-core defects.
---

# Adding a grammar to semmetree

A grammar is registered by existing: every `packages/<name>/` holding a `grammar.smtree.ts` is a
grammar (`packages/codegen/src/grammars.ts`). There is no list of grammar names to edit anywhere.
A grammar joins the default gates (`validate counts`, censuses, baseline ratchets) only when its
`package.json` sets `"semmetree": { "stable": true }`. `regen:all` regenerates every grammar, stable
or not, so it fails while a new grammar's codegen still does.

## 1. Bootstrap

```bash
pnpm exec tsx packages/cli/src/cli.ts tool bootstrap-grammar --name <name> --dry-run   # preview
pnpm exec tsx packages/cli/src/cli.ts tool bootstrap-grammar --name <name> [--upstream <spec>]
```

- `--name` is the semmetree grammar name: package dir, crate suffix, and the `wire({ name })` the
  parser is generated under (so the C symbol is `tree_sitter_<name>`). It may differ from the
  upstream grammar's own name.
- The upstream is always declared as the dependency `tree-sitter-<name>` in the grammar package
  (it is resolved from there, never from codegen's node_modules). `--upstream` picks the source:
  - default: npm `tree-sitter-<name>` at `^latest`;
  - another npm package: `--upstream tree-sitter-foo` → `npm:tree-sitter-foo@^x.y.z` alias;
  - not on npm / stale on npm: a verbatim spec, e.g.
    `--upstream github:tree-sitter-grammars/tree-sitter-query#v0.8.0`.
  Check provenance first (`npm view <pkg> repository.url time`) — an old anonymous npm snapshot
  is worse than a pinned git tag of the maintained repo.
- It writes `package.json`, `tsconfig*.json`, `README.md` and a minimal `grammar.smtree.ts`
  (`grammar(enrichedBase, wire({...}, enrichedBase))` with the three whitespace externals — the same composition as every grammar), inserts a root `tsconfig.json`
  reference, formats with oxfmt and runs `pnpm install`.
- It then fetches the upstream test corpus into `packages/codegen/fixtures/<name>/upstream/`
  (verbatim `test/corpus/*.txt` plus `SOURCE.json`), pinned to the installed version: the tag for
  an npm dependency, the `pnpm-lock.yaml` commit for a git one. The validators read that plus
  `fixtures/<name>/local.txt` (semmetree-authored entries); they throw on an empty corpus. After
  bumping the upstream, refetch with `tool fetch-corpus --grammar <name> --update` (without
  `--update` a version change is refused). Never edit files under `upstream/`.
- It does **not** write the native crate. `gen --all` scaffolds `rust/crates/semmetree-<name>` the
  first time it emits the grammar's render module (template: `emitters/native-crate.ts`, pinned to
  reproduce `semmetree-python` byte-for-byte). A grammar whose codegen still fails therefore never
  leaves a crate behind that breaks `cargo check --workspace` for every other grammar.
- An upstream without an external scanner gets a stub `scanner.c` at transpile time — the
  whitespace externals need the scanner symbols to link.

## 2. Generate, read the failure, classify it

```bash
pnpm exec tsx packages/cli/src/cli.ts gen --grammar <name> --all --output packages/<name>/src
```

**Read `packages/<name>/.smtree/grammar-diagnostics.json` first** — it is the structured record of
every grammar diagnostic the run raised: `code`, `severity`, `ownerKind`, `ruleId`, `message`,
`proposal`, `canProceed` and `details`. Triage from it, not from the console log:

```bash
node -e 'for (const d of require("./packages/<name>/.smtree/grammar-diagnostics.json")) console.log(d.severity, d.code, d.ownerKind ?? "-", d.canProceed ? "" : "BLOCKING")'
```

`canProceed: false` entries are the blockers; `proposal` usually names the authoring fix. A
diagnostic is allowed through with `--allow-diagnostic <code>` for one run, or permanently with
the grammar's `expectDiagnostics:` block — only when the shape is understood and accepted.

Only when the run stops on a raw exception (a stack trace with no matching entry in the file) is
the console output the source — and that is itself a finding: the failure should have been a
diagnostic (report it with the core defect).

Ground truth for "what did tree-sitter see" is `packages/<name>/.smtree/src/grammar.json`; compare a
rule there against the upstream's `src/grammar.json` before reasoning about a failure.

Classify every stop as **authoring** (fix in `packages/<name>/grammar.smtree.ts`) or **core**
(stop, write it up, route to the design owner — see §4). Rule of thumb: if the fix would be the
same for any grammar with that shape, it is core; don't patch around core defects silently.

| Symptom | Class | Fix |
|---|---|---|
| `storagename-collision` / `content-collision`: two positional slots of one type (`seq(x, '.', x)`, `seq(a, '-', a)`) | authoring | `edits: { rule: { 0: field('start'), 2: field('end') } }` — name the roles |
| `shared-slot-choice` in `grammar-diagnostics.json`: arms of a choice hold the same slots and neither a slot's presence nor its kind tells them apart, so a node's slots can't say which arm to render | authoring | `variant()` each arm named in `details.arms` so each is its own form. Arms that share a slot but differ by a slot only one holds, or by the kinds one slot takes, are tested apart automatically |
| `seated in a list but has no kind id` after a patch through an enrich-lifted group; parser `grammar.json` lacks a patch the IR has | composition | `wire(cfg, enrichedBase)` must receive the enriched base (`const enrichedBase = enrich(base); grammar(enrichedBase, wire({...}, enrichedBase))`) — without it a patch through a `<rule>_group` lands in the IR but not the parser, and a `variant()` mint ships orphaned. A test pins the composition for every grammar |
| `multi-slot-nested-seq` in `grammar-diagnostics.json` | authoring | enrich lifts a repeated multi-slot element into a visible `<rule>_group` on its own; the diagnostic means the element escaped the lift (e.g. reached through a rule the lift doesn't see). Register a visible `groups:` entry for the element; an authored `groups:` pattern also takes over an enrich mint with the same body |
| `cargo check --workspace` fails in a crate with no `src/render/` | stale scaffold | delete that crate; the next successful `gen --all` recreates it |

### Patch path addressing

- Keys are `/`-joined member indices into the rule as the upstream grammar.json shows it; `prec*`
  and `token` wrappers are transparent. `choice` arms and `seq` members are indexed from 0;
  `optional(x)` is `choice(x, blank)`, so `x` is at `…/0`.
- Several patch kinds on one rule go in an array of blocks (a duplicate key in one block replaces
  the earlier one): `rule: [{ '1/0': field('a'), … }, { '1/0': variant('v'), … }]`.
- A path may walk through a rule enrich lifts into `<rule>_group` / `<rule>_arm` (the parent's path continues into the lifted body), or the patch may be keyed on the minted name directly.

## 3. Gates

The bootstrap and any codegen change must leave the stable grammars byte-identical:

```bash
pnpm run regen:all                      # every grammar, native builds + workspace check
git diff --stat -- packages rust/crates   # only expected churn
pnpm exec tsx packages/cli/src/cli.ts validate counts && pnpm run validate:history
```

Expected churn is limited to what the change explains. Any other generated diff is a finding — stop and
review it, never revert it away. Run the unit suite as its own Bash call.

A new grammar is promoted by adding `"semmetree": { "stable": true }` to its `package.json` once it
generates, validates, and its numbers are worth ratcheting; the next `validate counts` records its
baseline.

## 4. Routing core defects

Codegen-core design belongs to the design owner (in the peer workflow, `<repo>-brainstorm`):
send the minimal shape, the generated grammar.json fragment, the failing phase and the proposed
fix *before* coding it. Keep grammar packages, plumbing and each codegen fix in separate
commits so each can be reviewed alone. Do not commit until the user approves committing.
