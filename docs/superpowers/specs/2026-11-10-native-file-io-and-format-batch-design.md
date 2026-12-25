# Native file input and output

Status: approved by the maintainer (2026-11-10). Plan: `docs/superpowers/plans/2026-11-10-native-file-io-and-format-batch.md`.

**Query amendment approved 2026-12-22.** The [queries spec](2026-12-25-queries-design.md#9-how-a-query-runs) governs evaluation. The [native query plan](../plans/2026-12-22-native-queries.md) owns the query changes below, including guard updates. File I/O can ship independently.

**Formatting files on several threads,** `engine.applyStyle` and `engine.checkStyle`, is in the [formatting spec](2026-12-25-formatting-design.md#13-formatting-files).

## Why

- **Text crosses the JavaScript–native boundary where no caller asked for it.**
  - In arena storage, the default, `render(node).save(path)` renders into JavaScript and writes with `writeFileSync`. Only object storage writes natively (`renderToFile`).
  - `parse` returns its result as a JSON string, which JavaScript then parses.
  - `$query()` sends its plan and its addresses to native as JSON strings on every batch (`descendants`, `planHolds`).
- **The file verbs are declared but not built.** `engine.read(path)`, `engine.write(path, root)` and `engine.create(path, fn)` throw "file verb … is not implemented".

## Decided by the maintainer

- **A thorough cleanup,** so that nothing crosses the native boundary where it doesn't have to.
- **`root.$save(path)` is a wrapper over `engine.write`.**
- **`Pending` carries the path only, and `diff()` is the one way to the text.**
- **`write` and `create` admit what `render` admits** (2026-11-12): `write(path, root: Renderable<root kind>)` and `create(path, fn: (build) => Renderable<root kind>)`, the same admission `render`, builder slots and `$with` setters use, so an edited root is accepted. This replaces the earlier `API['root'] | API['rootBound']` pick, which refused an edited root, and `LanguageAPI.rootBound` is removed.
- **"Remove the build hook only"** (2026-11-12). The build interceptor hook goes. The `parse`, `render` and `file` hooks stay.
- **A `parse` interceptor calls `source()` for the text** (2026-12-22), as a `file` interceptor calls `diff()`. The method replaces the `source` property for `parse` and `read` alike, so nothing is loaded for an interceptor that doesn't ask, and no getter is needed.

Earlier rulings this design keeps:
- optimizations may be arena-only;
- a parsed tree's source bytes and strings never cross to JavaScript in bulk;
- no getters, setters or `defineProperty`;
- explicit release is the contract;
- tree-sitter's parser and tree never outlive the `parse` call in arena storage.

## Goals

- A file goes in as a path and comes out as a file, with no source or rendered text in JavaScript on the way.
- One native writer for every way of writing a file.
- A guard that keeps unrequested crossings from coming back.

## Non-goals

- The `Project` surface (staged multi-file changes), which has a [spec of its own](2026-12-25-projects-design.md).

## Anti-goals

- A second writer: any write path that doesn't go through the one native writer.
- A new lock on a read or render path.
- Text filled into a result "in case" a caller reads it.
- An existing file left truncated or half-written by an error.

## The end state

### File verbs

- **`engine.read(path)`** reads and parses the file natively, so the source never enters JavaScript. It returns the root, as `parse` does.
  - A file that can't be read or isn't valid UTF-8 rejects, naming the path and the cause.
  - A `parse` interceptor receives `{ source() }`. The file's text enters JavaScript only when the interceptor calls `source()`, before or after `next()`, and it is the text that was parsed even if the file has changed since.
- **`engine.write(path, root)`** returns a `Pending`.
  - Committing renders the root natively and writes it through the one native writer.
  - Commit semantics are unchanged: awaiting it commits once, `await using` commits at the end of the scope, and one that is neither awaited nor disposed writes nothing.
- **`engine.create(path, fn)`** builds with the engine's builders, then writes through the same path as `write`.
- **`root.$save(path)`** is `engine.write(path, root)`, on a node of the grammar's root kind, parsed or built.
- **`render(node).save(path)`** stays as the lower-level route, and writes through the same native writer in every storage: object nodes, arena record views and built nodes alike. The `writeFileSync` fallback in the render handle goes.

### `Pending` and the file interceptor

- **`Pending`** is `{ path }`, plus `PromiseLike<void>`, `AsyncDisposable` and `diff(): FileChange`.
  - `diff()` renders natively and reads the file's current text. Only then does text cross.
  - `FileChange` keeps `path`, `before` and `after`, as the value `diff()` returns.
- **`Interceptor.file`** receives `{ path, verb, diff() }` in place of a `FileChange`. A file interceptor that never calls `diff()` costs no crossing.

### The native writer

- One writer serves `write`, `create`, `$save`, `Rendered.save` and the formatting of files.
- **It writes the file in place,** as oxfmt, prettier and rustfmt do (the maintainer, 2026-11-10). The file is never replaced, so everything stored on it survives: its owner, mode, ACL, extended attributes, flags and hard links. A symlink writes its target.
- **It renders in full before it opens the file.** If the write then fails partway, for example on a full disk, it rewrites the original bytes, which it already holds, and the error names the path. A process killed mid-write can still leave a partial file; that is accepted, as it is by every formatter.
- **It doesn't sync to disk.**
- **A file whose rendered bytes equal its current bytes isn't rewritten.**
- **`create` opens with `create_new`,** so it never clobbers an existing file, and writes in place like any other write. A create whose write fails partway leaves the new file partly written, and the error says so, as oxfmt's `fs::write` does (the maintainer, 2026-11-11). The writer never removes a file by path, since another program may have put its own file there meanwhile. Only a project's save, which undoes a whole batch, removes a file it created, and only if it is provably still that file ([projects spec](2026-12-25-projects-design.md#11-edits-staged-changes-and-saving); the user, 2026-12-25).
- **It refuses a path that isn't a regular file,** such as a directory, a pipe or a socket, and a missing directory. It never creates one.

### Crossings removed

| Today | End state |
|---|---|
| `parse` returns a JSON string, which JavaScript parses | `parse` returns a plain object: the tree id, the tree's options layer, and the error regions |
| `descendants` and `planHolds` take JSON strings | one typed `QueryPlan` with numeric operations and addresses, compiled once while resident in a bounded per-engine cache |
| arena `save` brings the text into JavaScript | the native writer |
| `read`, `write` and `create` use native I/O | Keep the same file API |

On live arena roots, including those from `read(path)`, native code evaluates the declarative query up to the first opaque JavaScript callback. Only the routes needed by the consumer (including original slot and list positions), direct slot values or terminal results cross. Candidates rejected by that prefix and source buffers stay native. An explicit callback can ask for a node's text under the usual rules. An evicted handle cannot alias a new plan, and disposal releases the cache.

### A guard against new crossings

A test lists every napi function that takes or returns a string, JSON string or bulk buffer. Each entry needs a reason.

- Text the caller requested (`render`, `text(span)`)
- Caller inputs including `parse(source)`, query operands and patterns, a file path or text a render interceptor produced
- Requested query results including numeric routes, direct slot values and terminal results
- A built node's buffers, which JavaScript owns by design
- A parsed tree's record words lent to JavaScript (`chunk`), distinct from source bytes
- An error message

An unlisted crossing fails. An entry that no longer exists fails too. The list only shrinks except when replacing the legacy query JSON calls with tested query inputs and results. Track each surviving legacy call by name until its replacement lands.

### Text ownership at the native boundary (2026-12-22)

Use the same rules for both storage modes and both Node and Bun. A path selects input and output. It confers no identity on a root, declaration or project.

| Operation | What crosses | Who owns the bytes |
| --- | --- | --- |
| `parse(source)` | The supplied string | JavaScript already has the string. The parser sees UTF-8. |
| `parse(bytes)` | The supplied UTF-8 bytes, a `Uint8Array` | Rust copies them, validates the copy and holds it as it holds a file it read. The caller can change its bytes once `parse` returns. Invalid UTF-8 is an `Error`, not `ParseErrors`. |
| `read(path)` | Path in, opaque snapshot handle, then the usual parse metadata | Rust validates and holds UTF-8. An ordinary parse consumes the snapshot. An interceptor can retain the snapshot to inspect it after `next()`. |
| `$text()` on a file-backed leaf | A string for the span, with limited read-ahead for repeated arena lookups | Rust checks byte offsets and character boundaries. A returned string holds no borrowed arena memory. |
| `write`, `create` and root save | Path and write result | The native writer consumes the render unless a hook or diff explicitly requests text. |
| `toString()`, `$render()` and other requested output | A JavaScript string | A completed, independently owned allocation can pass to the runtime. Borrowed text always copies. |

A file read keeps the complete source in Rust. If a hook calls `call.source()`, subsequent span reads reuse that string. Otherwise the first three arena lookups request exact spans. Later lookups can share one window per source of up to 4 KiB or one quarter of the file, whichever is smaller. A longer span is requested exactly. Read-ahead stops at a UTF-8 character boundary and never changes the bounds a caller requested. Freeing the source chunk clears the window.

A final owned ASCII buffer of at least 4 KiB is eligible for Node-API's external Latin-1 string operation. The threshold is an implementation choice. UTF-8 coincides with Latin-1 only for ASCII. Decode other output as UTF-8 and copy short strings. A host can copy immediately, retain the buffer until collection, or refuse external storage. In the first two cases the host calls the finalizer exactly once. On refusal the caller retains ownership and copies. Before publishing a pointer, the addon pins the module so the finalizer survives worker exit and shrinks buffers with at least 25% spare capacity relative to their length. The finalizer owns only the output allocation and can run after the engine has been disposed. It never needs a live engine, tree, TextRef, or arena. A substring retained by the runtime can therefore keep at most that output allocation alive.

This contract also applies when the storage behind a TextRef changes. A reader asks for a byte span while the entry is live. It never exports a shared source buffer. The public file API needs no runtime-specific types.

### What still crosses, by design

- `toString()`, `$render()` and `print()`, which exist to return text.
- `$text()` returns one leaf’s text. Nearby reads may share the bounded window described above.
- `$snapshot()`, which returns plain data. It is refused in arena storage until the snapshot rule is unified.
- Trivia sides read and written through `$trivia`.
- The source handed to `parse`, a string or UTF-8 bytes.
- Query inputs and requested results as described above.
- Whatever an interceptor asks for.

## Constraints

- The lock-free census doesn't rise: no new lock or atomic.
- Every crossing that remains is listed in the guard with its reason.

## Left to the builder

- The wording of refusals, as long as each names its cause.

## Calls I made, for the maintainer to check

1. Writes go in place, restoring the original bytes on a failed write, with no sync to disk, and an unchanged file isn't rewritten.
2. `Interceptor.file` receives `{ path, verb, diff() }`.
3. `read(path)` loads the source into JavaScript only when a `parse` interceptor calls `source()`.
4. `$save` exists only on nodes of the grammar's root kind.
5. `parse` returns an object, query plans go by handle, and a guard lists every remaining crossing.
6. `Project` is out of scope.
7. With the build hook gone, master's refusals while a build runs stay: the two at entry (`engine.scope()`, and `render(fn)` or `create`), and their exit twin (a scope's close). Each has a test whose input is a getter. There's no replay guard, and a rollback step stays only where a plain call reaches it. The JSDoc says an input accessor that changes engine state during a build is unsupported.
