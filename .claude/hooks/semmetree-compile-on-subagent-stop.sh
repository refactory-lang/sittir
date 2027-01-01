#!/usr/bin/env bash
# SubagentStop hook — auto-initiate the semmetree regen + covPass compile when a
# sub-agent left codegen source NEWER than the last regen (i.e. it edited
# packages/codegen/src/** or overrides but didn't regen, or we want the gate to
# run off the LLM loop). Non-blocking: launches the compile in the BACKGROUND so
# it never hits the hook timeout. The controller reads semmetree-gate.log /
# semmetree-gate.result in the git dir (`git rev-parse --git-dir`, which is not
# .git in a worktree) to gate covPass and revert on regression.
#
# Self-guards so it is a fast no-op for every sub-agent that didn't touch codegen.
set -euo pipefail

repo="$(git rev-parse --show-toplevel 2>/dev/null || true)"
[ -n "$repo" ] || exit 0
cd "$repo" || exit 0

gitdir="$(git rev-parse --absolute-git-dir 2>/dev/null || true)"
[ -n "$gitdir" ] || exit 0

# Staleness check (mtime), reading the regen manifests alone so that no process
# starts: is any codegen source .ts newer than the oldest grammar's last regen?
# A tree with no manifest was never generated, so there is nothing to compare.
manifests=(node_modules/.cache/semmetree/generated-manifest/*.json)
[ -e "${manifests[0]}" ] || exit 0
oldest="${manifests[0]}"
for manifest in "${manifests[@]}"; do
  if [ "$manifest" -ot "$oldest" ]; then oldest="$manifest"; fi
done
stale="$(find packages/codegen/src -name '*.ts' -newer "$oldest" -print -quit 2>/dev/null || true)"
[ -n "$stale" ] || exit 0   # codegen unchanged since the oldest regen → nothing to compile

# Don't stack runs.
lock="$gitdir/semmetree-gate.lock"
[ -f "$lock" ] && { echo "semmetree: compile gate already running — skipping" >&2; exit 0; }

# Fire-and-forget the native covPass gate. Captures per-grammar covPass into
# semmetree-gate.result in the git dir for the controller to gate against the baseline.
GITDIR="$gitdir" nohup bash -c '
  set +e
  log="$GITDIR/semmetree-gate.log"; result="$GITDIR/semmetree-gate.result"
  touch "$GITDIR/semmetree-gate.lock"
  : > "$log"
  : > "$result"
  # Full native gate via the canonical script, which regenerates first and only
  # the grammars its own regen records call stale, so the artifacts (incl.
  # test-fixtures.json) match the codegen. Capture covPass + RT pass + AST match
  # (AST match is the real fidelity metric — covPass alone can hold while AST regresses).
  echo "=== pnpm run validate:native ===" >> "$log"
  pnpm run validate:native 2>&1 \
    | tee -a "$log" \
    | grep -E "covPass|read-render-parsePass|read-render-parseAstMatchPass" >> "$result"
  echo "DONE $(date)" >> "$result"
  rm -f "$GITDIR/semmetree-gate.lock"
' >/dev/null 2>&1 &

echo "semmetree: codegen newer than last regen → regen+covPass gate launched in background. Result: $gitdir/semmetree-gate.result (log: $gitdir/semmetree-gate.log)" >&2
exit 0
