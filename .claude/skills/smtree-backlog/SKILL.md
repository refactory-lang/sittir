---
name: smtree-backlog
description: >
  Read and change semmetree's backlog board (GitHub project 2 of refactory-lang): what to work on
  next, what waits for what, and in which order. Use it on start and after a restart to see your
  queue, when you begin, finish or put aside a piece of work, when something it waited for has
  landed, when you find work that isn't for now, and when the user asks what is planned, open,
  next or waiting.
---

# The backlog board

https://github.com/orgs/refactory-lang/projects/2, private to the organization. It says what semmetree
works on now, what comes next, and what waits for what. What a piece of work *is* stands in its
issue, spec or plan. The board holds only its state, its place in the order, its owner, and what it
waits for.

| Column | What stands there |
|---|---|
| Needs you | a decision only the user makes: a merge, a change to the API or to behaviour, a ceiling, a deletion, a priority |
| In progress | someone is working on it now, and its draft PR is open (rule 23 of `.claude/peers.md`) |
| Next | ready to start |
| Waiting | decided, but held behind something else; "Waits for" says what |
| Later | valid, not scheduled |
| No plan | an epic whose spec has work left and no plan for it yet |
| Done | merged or answered |

**Order counts.** An owner takes their topmost entry in Next. The user moves entries on the board,
and that order wins over any other list.

## Epics

An epic is one theme of the work, such as how built code is formatted, and it has one spec that says
what semmetree should do there (the user, 2026-12-25). It is an issue with the label `epic`; its pieces
are its sub-issues, so GitHub shows how many are done.

- **Every spec and every plan with work left belongs to exactly one epic.** Plans are steps of an
  epic, and it can have several. Where a theme still has several specs, they are merged into one.
- **Its text** is one or two sentences on the goal and the links to its spec and plans. Steps, rulings
  and designs stay in those documents.
- **Its column** says where the work stands. An epic whose spec has work left and no plan for it
  stands in "No plan". When a plan is written, it takes the plan's link and moves on.
- **New work** goes into the epic it fits. A new epic is for a theme that none of them has, and the
  user decides on it.
- **It closes** when its spec has nothing left to build. The spec stays: it says how semmetree works.
- **Every issue has an epic** (the user, 2026-12-31). An enhancement goes into the epic of its theme.
  A bug that belongs to no theme goes into the bug epic of its area: parsing, printing, comments,
  builders, portable reads and queries, speed and memory, the generator, or tools and CI
  (`overview` lists them as "Bugs: …"). A bug epic has no spec and stays open.
- **A pull request** can't be a sub-issue. It belongs to the epic whose spec or plan its `--spec`
  names, and it closes a piece with `Closes #N`.

## Commands

From the repo root:

```bash
node .claude/skills/smtree-backlog/board.mts mine design          # your queue, in order
node .claude/skills/smtree-backlog/board.mts list waiting         # one column, or all of them
node .claude/skills/smtree-backlog/board.mts show 1583            # one entry with its text
node .claude/skills/smtree-backlog/board.mts overview             # how much is open: by month, by owner, by epic
node .claude/skills/smtree-backlog/board.mts query --oldest --before 2026-11-01   # what has been open longest
node .claude/skills/smtree-backlog/board.mts query --owner design --format markdown
node .claude/skills/smtree-backlog/board.mts query --epic 1605     # an epic and its pieces
node .claude/skills/smtree-backlog/board.mts set 1583 --status 'In progress'
node .claude/skills/smtree-backlog/board.mts add --issue 1590 --status Later --owner tooling
node .claude/skills/smtree-backlog/board.mts add --title '…' --body '…' --epic 1605 --status Next --owner design --after 1583
node .claude/skills/smtree-backlog/board.mts set 1580 --epic 1605  # puts an entry into an epic; '' takes it out
node .claude/skills/smtree-backlog/board.mts add --as-epic --title '…' --body '…' --spec <url> --status 'No plan' --owner design
node .claude/skills/smtree-backlog/board.mts move 1580 --after 1583
```

`query` prints each entry's age, column and owner, and links to its issue or PR, its epic, its spec or
plan, the PR that closes it, and the issues and PRs its text or "Waits for" names. `--status`, `--owner`,
`--text`, `--epic`, `--plan` and `--before` narrow it and combine; `--format` is `text`, `markdown` or `json`.
When the user asks what is open, start with `overview`, and take the rows from `query`.

An entry is named by its issue or PR number, or by a part of its title that no other entry has. It
needs a `gh` login with the `project` scope. A session without one (the cloud session) asks
smtree-brainstorm.

## Who changes what

- **The user** moves anything.
- **An owner** moves their own entries between Next, In progress and Waiting, sets "Waits for", and
  adds what they find. On a merge, the entry goes to Done.
- **smtree-brainstorm** keeps the whole board current: order, owners, Needs you, and Done.
- **Another owner's entry** changes through its owner or smtree-brainstorm.
- **An issue is closed** by the PR that fixes it. Any other closing is the user's word, and so is
  dropping a piece of approved work.

## An entry

- **No entry** for what you can put right at once. Fix it in the change at hand.
- **An issue** for a defect, a question, or a piece of an epic. **A note** for what belongs to no epic
  and needs no discussion. Never both: one piece of work is one entry. A note that joins an epic
  becomes an issue by itself.
- **The title** says in plain words what changes for the person who uses semmetree or works on it, with
  a small code example where that is shorter. No plan or task numbers alone.
- **The text** of a piece or a note is one to three sentences and a link to its spec or plan. Rulings, designs and
  steps go into those documents, not here.
- **Links.** Give every PR and every epic its `--spec`. A PR that
  fixes an issue says `Closes #N` in its text, so `query` finds the PR from the issue and the merge
  closes the issue.
- **Waits for** names what must land first, so that whoever lands it knows whom it frees. When you
  land something, look for entries that waited for it (`list waiting`) and tell their owners.
- **Needs you** says the question itself, with the recommendation. The entry doesn't replace asking:
  the question still goes to the user in a question box.
