---
name: sittir-backlog
description: >
  Read and change sittir's backlog board (GitHub project 2 of refactory-lang): what to work on
  next, what waits for what, and in which order. Use it on start and after a restart to see your
  queue, when you begin, finish or put aside a piece of work, when something it waited for has
  landed, when you find work that isn't for now, and when the user asks what is planned, open,
  next or waiting.
---

# The backlog board

https://github.com/orgs/refactory-lang/projects/2, private to the organization. It says what sittir
works on now, what comes next, and what waits for what. What a piece of work *is* stands in its
issue, spec or plan. The board holds only its state, its place in the order, its owner, and what it
waits for.

| Column | What stands there |
|---|---|
| Needs you | a decision only the user makes: a merge, a change to the API or to behaviour, a ceiling, a deletion, a priority |
| In progress | someone is working on it now |
| Next | ready to start |
| Waiting | decided, but held behind something else; "Waits for" says what |
| Later | valid, not scheduled |
| Done | merged or answered |

**Order counts.** An owner takes their topmost entry in Next. The user moves entries on the board,
and that order wins over any other list.

## Commands

From the repo root:

```bash
node .claude/skills/sittir-backlog/board.mts mine design          # your queue, in order
node .claude/skills/sittir-backlog/board.mts list waiting         # one column, or all of them
node .claude/skills/sittir-backlog/board.mts show 1583            # one entry with its text
node .claude/skills/sittir-backlog/board.mts overview             # how much is open: by month, by owner, by spec or plan
node .claude/skills/sittir-backlog/board.mts query --oldest --before 2026-11-01   # what has been open longest
node .claude/skills/sittir-backlog/board.mts query --owner design --format markdown
node .claude/skills/sittir-backlog/board.mts query --plan native-queries          # everything that belongs to one spec or plan
node .claude/skills/sittir-backlog/board.mts set 1583 --status 'In progress'
node .claude/skills/sittir-backlog/board.mts add --issue 1590 --status Later --owner tooling
node .claude/skills/sittir-backlog/board.mts add --title '…' --body '…' --spec <url> --status Next --owner design --after 1583
node .claude/skills/sittir-backlog/board.mts move 1580 --after 1583
```

`query` prints each entry's age, column and owner, and links to its issue or PR, its spec or plan,
the PR that closes it, and the issues and PRs its text or "Waits for" names. `--status`, `--owner`,
`--text`, `--plan` and `--before` narrow it and combine; `--format` is `text`, `markdown` or `json`.
When the user asks what is open, start with `overview`, and take the rows from `query`.

An entry is named by its issue or PR number, or by a part of its title that no other entry has. It
needs a `gh` login with the `project` scope. A session without one (the cloud session) asks
sittir-brainstorm.

## Who changes what

- **The user** moves anything.
- **An owner** moves their own entries between Next, In progress and Waiting, sets "Waits for", and
  adds what they find. On a merge, the entry goes to Done.
- **sittir-brainstorm** keeps the whole board current: order, owners, Needs you, and Done.
- **Another owner's entry** changes through its owner or sittir-brainstorm.
- **An issue is closed** by the PR that fixes it. Any other closing is the user's word, and so is
  dropping a piece of approved work.

## An entry

- **No entry** for what you can put right at once. Fix it in the change at hand.
- **An issue** for a defect, a question, or work someone may want to discuss. **A note** for a piece
  of a plan. Never both: one piece of work is one entry.
- **The title** says in plain words what changes for the person who uses sittir or works on it, with
  a small code example where that is shorter. No plan or task numbers alone.
- **A note's text** is one to three sentences and a link to its spec or plan. Rulings, designs and
  steps go into those documents, not here.
- **Links.** Give every entry that belongs to a spec or plan its `--spec`, PRs included. A PR that
  fixes an issue says `Closes #N` in its text, so `query` finds the PR from the issue and the merge
  closes the issue.
- **Waits for** names what must land first, so that whoever lands it knows whom it frees. When you
  land something, look for entries that waited for it (`list waiting`) and tell their owners.
- **Needs you** says the question itself, with the recommendation. The entry doesn't replace asking:
  the question still goes to the user in a question box.
