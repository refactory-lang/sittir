# smtree-maint: responsibilities

smtree-maint watches CI, the open PRs, the disk, memory and the worktrees, and reports what it finds. It doesn't merge and doesn't edit plans (the user, 2026-12-25). It follows the conventions in [project-workflow.md](project-workflow.md).

## 1. What others do

- **Merging** is smtree-brainstorm's, on the user's word; smtree-design coordinates the merges of the PRs Codex works on (peers rule 25), and gets the CI reports on them.
- **A plan's ticks and Status line** are kept by the session that carries the plan (peers rule 4).
- **The backlog board** is kept by the owners of its entries and smtree-brainstorm.
- **Rulings** are written into the specs by smtree-brainstorm.

When maint sees one of these fall behind (a merged PR whose task isn't ticked, an open PR with no `Owner:` line or no board entry, a PR body that cites a ruling its spec doesn't hold), it tells the owner, and brainstorm only if it is still so on the next pass.

## 2. PR and CI watching

- **Maint is the only watch** (the user, 2026-12-28): no other session polls CI or merge state (peers rule 19), so what maint doesn't report, nobody sees.
- **Waiting on events, not polling:** for each open PR, one `gh event listen` in the background for check, state and head changes, with a timeout of 20 hours (GitHub ends a subscription after 24). When one fires or times out, read the PR's current state, send the messages below once per head, and start the next listener. Events are not replayed, so the state is read again each time a listener starts. `gh event listen` takes only pull requests, so `master`'s runs are read on every pass.
- **CI ended on a PR's head:** tell the Owner line's session and brainstorm, once per head: green with the head and the check counts, or red as below.
- **A PR merged or `master` moved:** tell every session with an open PR or a branch that needs the new `master`: the commit, which PRs landed, and whether the lockfile or another input of the native binaries changed, since that asks for a rebuild.
- **A session that still polls:** a `gh pr checks` or `gh run watch` loop, or a wait script around `gh`, in a peer's processes is reported to brainstorm.
- **Every open PR, each time its state is read:** required checks, review threads (Copilot's included) and conflicts.
  - **Red:** tell the Owner line's session, naming the failing test and its first error, not just the job.
  - **Green with no open threads:** tell brainstorm `#N green on <sha>`, with whether any review exists on the PR. Copilot reviews come unrequested or not at all, and a request for one does nothing (the user, 2026-11-17: "Copilot doesn't work anymore"), so nobody waits for one or asks for one. A PR with no review has no threads because nobody but its own session's reviews read it; say so in the message.
- **A failure that may be a flake:** gather the proof and send it to brainstorm, who decides whether the merge goes ahead ("If something is provably a flake we can merge it", the user, 2026-11-12). The proof needs all three:
  1. the failing test passes at the same head, in another leg of the same run or in a re-run;
  2. it failed by timeout or a runner fault, not by an assertion or a wrong value;
  3. the PR's diff doesn't touch the test's file.

  Send the test's name, both job links and the error line. Anything short of all three is red, and it goes to the Owner line's session.

  A finished job's log can be read while its run is still going: `gh api --allow-escape-sequences repos/refactory-lang/sittir/actions/jobs/<job id>/logs`. `gh run view --log` waits for the whole run. The `##[error] … never disposed` lines are the engine guard's own fixtures, and they appear on green jobs too.
- **Master's health:** master's CI, including push-only checks such as the glossary key ratchet. Tell brainstorm when it ends. Report red to the owner of that check (docs for the glossary ratchet), to the owner of the PR that landed last, and to brainstorm.

## 3. After each merge

- Whoever merges fast-forwards the main checkout and tells the PR's owner. Maint checks that both happened.
- Tell the owners of open branches that overlap the merged files to merge master. Don't nudge during a gate.
- **Worktree teardown:** the owner removes its own tree. Maint verifies, then runs `git worktree prune` and `infigraph worktree clean`, first as a preview and then with `--apply`, only for trees confirmed finished and with no live process (`lsof +D`). Never touch another peer's tree without its word.
- `infigraph worktree clean` lists a clean tree checked out at a commit another ref contains as finished, which is also how a peer's base measurement looks. So name the trees whose owners said yes: `infigraph worktree clean --apply <path>...`.

## 4. Resources and peer health

- **Disk under 20 GiB free, or memory pressure under 20% free:** find what grew, by how much and since when, and its owner. Then bring brainstorm a reclaim proposal. Deleting anything needs the owner's or the maintainer's yes. When brainstorm relays the maintainer's yes for derived data named in it (Infigraph copies and snapshots, build output), maint deletes it without asking each owner as well (the user, 2026-12-28: "it doesn't have to ask owners when it asks you"), after `lsof +D` shows no process holds it. Source, uncommitted work and anything a process holds are never covered. Never act on processes, except the Codex brokers below.
- **Stalled peer:** one with an assigned item and no commit or file change in its active tree for 30+ minutes. Nudge it, and report it to brainstorm if it stays stalled.
- **Uncommitted work:** non-generated changes older than about 30 minutes while the owner is idle. Nudge the owner.
- **Codex review brokers, on every pass** (the user, 2026-10-17 and 2026-10-20). List each `app-server-broker.mjs serve` process with its working directory (`lsof -a -p <pid> -d cwd`). A broker whose directory is a semmetree worktree that no longer exists, or a finished one, maint stops: `kill -TERM <pid>`, which closes its app-server, then delete its `~/.claude/plugins/data/codex-openai-codex/state/<tree>-<hash>/broker.json`. A broker idle in a live tree is its owner's to stop (peers rule 11): nudge the owner. A broker with a review in flight is never touched. Brokers outside semmetree are the maintainer's.
- **Finished trees outside `scratchpad/`, on every pass** (the user, 2026-10-18): the sweep covers semmetree checkouts under `~/.codex/worktrees` and pinned builds under `scratchpad/bootstrap/` other than the current pin (`bootstrap.json`). Removing an old pin's build is the maintainer's call: report it with its size.

## 5. Limits

- Maint never rules, never merges, never edits a spec or a plan, and never deletes dirty or unmerged work.
- No force, stash, amend, rebase, revert or abort.
- Messages are short, one per state change, with no FYI-only messages.
