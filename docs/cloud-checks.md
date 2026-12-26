# Exhaustive checks in the cloud

Every slot with every node, type counts over a whole grammar, before and after records: checks like these run in a cloud container, started by an agent on a small model (rule 18 in [peers.md](../.claude/peers.md)). The container uses the native addons and compiled packages that CI built, so it compiles nothing.

**Tried on 2026-12-25** with Sonnet at `2be6eb744`: all eight languages ran, in both storages. Setting up took 93 seconds on a clean clone, and up to 4 minutes the first time. A command of 700 seconds in the background finished. The machine is x86_64 with 4 cores, 15 GiB of memory, no swap and 57 GB of free disk. A small probe of one language peaks at 250 to 300 MB.

## What you hand to sittir-brainstorm

`sittir-brainstorm` starts every run, so that each one has the same setup and none gets the user's connected accounts.

1. **What to check:** a commit on `master`, or the number of a pull request whose CI has finished its build job. A pull request with a conflict gets no CI run. For a comparison, name both sides.
2. **The script, on a pushed branch:** `check/<topic>`, made from that commit, with the script added under `scratchpad/` (`git add -f`). The branch is deleted after the run, and never merged.
3. **The commands,** one for each language or part, so that four can run at once. Each prints a short table and exits non-zero on a finding. A long one runs in the background and prints where it is.
4. **What counts as a finding,** and what is known and doesn't.

The answer comes back through a log that cuts a message at about 1,800 characters. So let the script print counts and the first few cases of each finding, not every case.

**Not for the cloud:** timings (rule 9), and a branch with Rust changes that CI hasn't built. Building the addons in the container hasn't been tried.

## How a run is started

A scheduled task that runs once, in the repository's cloud environment, on `claude-sonnet-5-6` or a Haiku model, **always with `clear_mcp_connections: true`** (the user, 2026-12-25: "Yes, without accounts"). Its prompt holds the setup below, the commands, what a finding is, and these rules:

- Push nothing, open or comment on nothing, change no product file, start no subagent, send no push notification.
- Start every shell call with `source /opt/nvm/nvm.sh; nvm use 26`.
- `gh auth status` says that the token is invalid. It works for reading and for the download. GitHub's GraphQL, and so `gh pr view`, is refused there: `gh api repos/…` works.
- Report the findings first, in messages of at most 1,500 characters. Say what was not run.

```bash
#!/usr/bin/env bash
# setup.sh <commit or pull request number>: checks out what CI built and puts CI's addons and compiled packages into it
set -euo pipefail
repo=refactory-lang/sittir; what="$1"; got=$(mktemp -d)
source /opt/nvm/nvm.sh; nvm install 26 >/dev/null; nvm use 26 >/dev/null
npm i -g pnpm@10.32.1 >/dev/null 2>&1
if [[ "$what" =~ ^[0-9]{1,6}$ ]]; then
  head=$(gh api "repos/$repo/pulls/$what" -q .head.sha)
  git fetch -q origin "refs/pull/$what/merge"; commit=$(git rev-parse FETCH_HEAD)
  git cat-file -p "$commit" | grep -q "^parent $head" || { echo "GitHub's merge commit isn't of the head $head"; exit 1; }
else
  git fetch -q origin; head=$(git rev-parse "$what"); commit=$head
fi
run=$(gh api "repos/$repo/actions/runs?head_sha=$head&per_page=50" -q '[.workflow_runs[]|select(.path|endswith("/ci.yml"))][0]|"\(.id) \(.created_at)"')
read -r id created <<<"$run"
[ -n "${id:-}" ] && [ "$id" != null ] || { echo "no CI run for $head"; exit 1; }
[ "$(date -d "$created" +%s)" -ge "$(git show -s --format=%ct "$commit")" ] || { echo "the merge commit is newer than CI's run $id: master moved, CI built something else"; exit 1; }
git checkout -q --detach "$commit"
pnpm install --frozen-lockfile >/dev/null
gh run download "$id" -R $repo -n workspace-build -D "$got"
cp -R "$got"/. ./
echo "ready: $(git rev-parse HEAD), addons and packages of CI run $id"; ls packages/*/native/*.node
```

For a pull request CI builds the merge with `master`, not the branch alone, and so does the script. It stops if `master` has moved since CI's run.
