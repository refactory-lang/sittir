# Project instructions

Read and follow [CLAUDE.md](CLAUDE.md). It is the shared source of repository instructions for contributors and agents.

## Review guidelines

A pull request must agree with the design spec and the implementation plan that govern it, under `docs/superpowers/specs/` and `docs/superpowers/plans/`. The PR description, its commits or its branch name them, and `.claude/peers.md` names each session's spec and plan. Flag as P1:

- behavior, names, interfaces or values that differ from what the spec or plan decides, including a recorded ruling or constraint the change breaks;
- something the spec or the plan task requires that the change omits, or a step marked done that the change doesn't do;
- work the change adds that neither document asks for;
- a spec or plan edit that contradicts the code, the other document, or an earlier ruling it doesn't explicitly replace.

A departure the change records in the spec or plan is not a finding. An unrecorded one is, even when it looks intentional or looks like naming or wording, because the spec records a decision. Cite the changed line that departs or, for an omission, the spec or plan line that requires it.

<!-- infigraph-instructions -->
## Infigraph — Primary Code Intelligence

Infigraph MCP is indexed. Use Infigraph tools FIRST for all code tasks. Read non-code files directly. If an Infigraph tool is unavailable or errors, tell the user rather than working around the enforcement hook.

### Rules
1. **`search`** for ALL code search — ranked symbols plus every line containing the text, in one call; **`regex=true`** lists every occurrence (e.g. all call sites) rather than the top `limit`. Constants: `get_symbols_in_file`.
2. **`get_doc_context`** before editing any function; **`trace_callers`** for who calls something; **`find_all_references`** and **`transitive_impact`** before refactoring. Never grep for callers or trace call chains by hand. In a linked worktree pass `path` (its root) on every call, or the answer comes from the main checkout.
3. Read files directly only for non-code files (configs, docs, manifests) or Edit tool line-number context.
4. Which tool answers which question, every tool's parameters, subagent and verbose-tool rules: the `infigraph-tool-routing` skill (inlined below where skills aren't supported).

### Session Continuity
- This concise policy supersedes older generated wording that requests full-session narratives or redundant checkpoints.
- On session start, call `get_latest_session`; read its narrative only if the compact fields are insufficient.
- Save meaningful new findings, decisions, completed work, or blockers before responding. One save may cover several simultaneous triggers.
- After compaction or before `/clear`, preserve unsaved context. Do not resave history already on disk.
- Periodic backstop: after 10 user exchanges without a save, save a compact checkpoint if anything changed. Avoid no-change duplicate saves.
- Keep routine saves around 100–250 tokens, expanding only for essential recovery details. Save silently unless there is a failure.
- `summary` and `pending_tasks` are concise current-state snapshots, because they replace prior values. Preserve unresolved work.
- `decisions` appends: send only new decisions, never repeat the accumulated list. `files_touched` unions: send only newly touched files.
- Snapshot fields are replaced even when omitted: resend brief still-active `constraints`, `assumptions`, and `blockers` when they must survive. Do not duplicate resolved history.
- `narrative` is optional: at most 100 words of new reasoning or context not captured by structured fields. Never retell the full session or duplicate prior narrative.
- Use one real save rather than an empty availability probe. If the tool is unavailable, follow the hook's file fallback and do not claim success unless persistence succeeds.

## Infigraph — which tool answers which question

| You want | Use |
|---|---|
| Code related to a name or an idea | `search` |
| Every occurrence of a string or pattern (e.g. all call sites before a rename) | `search` with `regex=true` |
| Constants, statics or fields defined in a file | `get_symbols_in_file` |
| A symbol's source; before editing it, its source, callers and callees together | `get_code_snippet` / `get_doc_context` |
| Who calls a function (direct callers) | `trace_callers` (`depth` follows further) |
| What a function calls | `trace_callees` (`depth` follows further) |
| Everything a change could affect, through indirect callers | `transitive_impact` |
| Every reference to a symbol, not only calls (before a rename) | `find_all_references` |
| Glossary entries that drifted from their code, and what changed | `stale_docs` (read-only) |
| Symbols this work adds that no glossary entry describes | `missing_docs` (read-only; before you commit) |
| Change a glossary entry | `doc_entry` |
| Files matching a glob | `list_files` with `glob` (e.g. `glob="src/**/*.rs"`) |
| Exact lines for an edit | `Read` with `offset` |
| A file that is not source code (docs, config, lockfile, log, markup) | `Read` it directly. To find text across many docs, `search` with `scope="docs"` |

**Text.** `search` returns ranked symbols *and* every line containing the query under "Text matches", each naming the symbol it sits in; symbols holding a match rank first. With `regex=true` the query is a regex and every matching line is listed, not just the top `limit` — that is how to enumerate. `search` does not surface constants; `get_symbols_in_file` lists them with line numbers.

**Linked worktrees.** A linked git worktree (`scratchpad/wt-<name>`) is its own project with its own index, and the server cannot see which directory a session works in. Pass `path` = the worktree's root on every call made about it; a call with no `path` answers from the project the server started in (usually the main checkout), whose files differ, and says so in a footer. Before you edit code by script (`sed -i`, perl, python) or rename a symbol, ask `find_all_references` / `trace_callers` for what uses it, not `grep -n <name>`.

## Infigraph CLI — project lifecycle (run with Bash)

MCP tools answer questions about code; these commands manage the index and its processes. Run them from the project root.

| You want | Run |
|---|---|
| A new git worktree, indexed | `git worktree add -b <branch> <path> <base>`, then `infigraph worktree init <path>` (clones the main checkout's index, reindexes only what differs). In Claude Code, Infigraph's hook runs `worktree init` for you after `git worktree add` in an Infigraph project; other agents run it by hand |
| To remove a worktree | `git worktree remove <path>`, then `infigraph worktree teardown <path>` (stops its daemon over its socket and evicts it from the registry; works after the directory is gone, so order does not matter). In Claude Code, Infigraph's hook runs it for you; `infigraph worktree reconcile` fixes the registry after the fact |
| To catch up the index | `infigraph index` (incremental) |
| A graph that is corrupt, wedged, or refused as too large | `infigraph rebuild` (builds fresh, swaps it in); if the growth was legitimate, `infigraph restamp-baseline` |
| To diagnose | `infigraph doctor` (`--global` for every project); `infigraph verify` checks one index offline |
| To see or stop Infigraph processes | `infigraph ps`; `infigraph kill <pid>` (`--force` for SIGKILL; refuses non-Infigraph pids) |
| To stop or restart this project's daemon | `infigraph daemon-stop` / `infigraph daemon-restart` |
| To undo a bad write or a rebuild | `infigraph restore` lists restore points; `infigraph restore <id>` restores one (the current state is kept first) |
| To drop registry entries for projects that are gone | `infigraph gc` |

Everything else: `infigraph --help`, `infigraph <command> --help`. Most analysis commands (`callers`, `impact`, `search`, …) duplicate MCP tools; prefer the tools.

**When a tool is unavailable or errors,** tell the user — for example, to reconnect the infigraph MCP server (`/mcp` in Claude Code). Do not work around the enforcement hook: it blocks the Grep tool, `find` and Read on indexed code on purpose, and each block message names the tool to use instead. A `grep` or `rg` you run in Bash is not blocked: over the tree it is answered by the text search `search` runs, over named files it runs as written.

<!-- infigraph-instructions -->