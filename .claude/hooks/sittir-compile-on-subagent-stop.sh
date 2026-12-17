#!/usr/bin/env bash
# SubagentStop hook — auto-initiate the sittir regen + covPass compile when a
# sub-agent left codegen source NEWER than the last regen (i.e. it edited
# packages/codegen/src/** or overrides but didn't regen, or we want the gate to
# run off the LLM loop). Non-blocking: launches the compile in the BACKGROUND so
# it never hits the hook timeout. The controller reads sittir-gate.log /
# sittir-gate.result in the git dir (`git rev-parse --git-dir`, which is not
# .git in a worktree) to gate covPass and revert on regression.
#
# Self-guards so it is a fast no-op for every sub-agent that didn't touch codegen.
set -euo pipefail

repo="$(git rev-parse --show-toplevel 2>/dev/null || true)"
[ -n "$repo" ] || exit 0
cd "$repo" || exit 0

gitdir="$(git rev-parse --absolute-git-dir 2>/dev/null || true)"
[ -n "$gitdir" ] || exit 0

grammars="$(pnpm exec tsx packages/tools/src/scripts/list-grammars.ts all 2>/dev/null || true)"
[ -n "$grammars" ] || exit 0

# Staleness check (mtime): any codegen source .ts newer than any grammar's last regen?
stale=""
for g in $grammars; do
  manifest="node_modules/.cache/sittir/generated-manifest/$g.json"
  [ -f "$manifest" ] || continue
  stale="$(find packages/codegen/src -name '*.ts' -newer "$manifest" 2>/dev/null | head -1 || true)"
  [ -n "$stale" ] && break
done
[ -n "$stale" ] || exit 0   # codegen unchanged since last regen → nothing to compile

# Don't stack runs.
lock="$gitdir/sittir-gate.lock"
[ -f "$lock" ] && { echo "sittir: compile gate already running — skipping" >&2; exit 0; }

# Fire-and-forget the regen + native covPass gate. Captures per-grammar covPass
# into sittir-gate.result in the git dir for the controller to gate against the baseline.
GITDIR="$gitdir" GRAMMARS="$grammars" nohup bash -c '
  set +e
  log="$GITDIR/sittir-gate.log"; result="$GITDIR/sittir-gate.result"
  touch "$GITDIR/sittir-gate.lock"
  : > "$log"
  : > "$result"
  # Regen every grammar so the artifacts (incl. test-fixtures.json) match the codegen.
  for g in $GRAMMARS; do
    echo "=== regen $g ===" >> "$log"
    pnpm exec tsx packages/cli/src/cli.ts gen --grammar "$g" --all --output "packages/$g/src" >> "$log" 2>&1
  done
  # Full native gate via the canonical script. Capture covPass + RT pass + AST match
  # (AST match is the real fidelity metric — covPass alone can hold while AST regresses).
  echo "=== pnpm run validate:native ===" >> "$log"
  pnpm run validate:native 2>&1 \
    | tee -a "$log" \
    | grep -E "covPass|read-render-parsePass|read-render-parseAstMatchPass" >> "$result"
  echo "DONE $(date)" >> "$result"
  rm -f "$GITDIR/sittir-gate.lock"
' >/dev/null 2>&1 &

echo "sittir: codegen newer than last regen → regen+covPass gate launched in background. Result: $gitdir/sittir-gate.result (log: $gitdir/sittir-gate.log)" >&2
exit 0
