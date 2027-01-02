# Which form a comment takes at a place

The test behind [comments in the builders spec](../../specs/2026-12-25-builders-design.md#comments), run on master `a2bd1af8f` with real edits (`$update`), so what is checked is what semmetree prints.

- **A node that starts a line** gets a line comment above it. A line ends in front of it already, so one more changes nothing.
- **Any other node** gets a block comment before it. On one line it is a space to every language that has one.
- **Without block comments** (python), the line comment goes above the nearest node around it that starts a line.

| language | files | places | the same code | judged by |
| --- | --- | --- | --- | --- |
| typescript, `packages/common/src` | 52 | 558 | **558** | TypeScript 6's syntax tree |
| go, `net` of its library | 60 | 741 | **741** | Go's tokens, with the semicolons it adds itself, and its parser |
| python, `asyncio` | 22 | 283 | **283** | CPython's syntax tree |
| rust, `semmetree-core/src` | 28 | 264 | **264** | rustfmt reads it |

Places inside strings, templates and patterns were refused by the engine, as today (31 in all). Java and c# were run on single examples only.

**What the approved design changes for python:** there the comment goes to the end of the line and not above it (the user, 2026-12-31). The numbers for that place are on [issue 1835](https://github.com/refactory-lang/sittir/issues/1835#issuecomment-8237577367). "Above the nearest node around it that starts a line" serves comments that a portable build carries, until the writer can move them.

**A block comment over two lines is no space:** `return /* a⏎b */ y` returns `undefined` in node.

| script | |
| --- | --- |
| [`place.mjs`](place.mjs) | puts the comments and writes the files |
| [`typescript.cjs`](typescript.cjs), [`python.py`](python.py), [`go-tokens.go`](go-tokens.go) | compare them with their sources |
