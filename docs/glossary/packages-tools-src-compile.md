# `packages/tools/src/compile` — Function Glossary

`semmetree compile`: one executable from a codemod and the grammars it imports. Bun builds it and is inside it, so it runs where neither Node nor Bun is installed.

A grammar package's native addon cannot be reached the way it is on disk. The bundler puts every module at one `import.meta.url`, does not follow the `createRequire` call the generated backend loads its addon with, and unpacks an embedded `.node` file alone, without the engine and std libraries it links from its own directory. So the bundler plugin gives each backend another `createRequire`, whose loader writes the addon and its libraries side by side and opens the addon there.

---

### `packages/tools/src/compile/compile.ts::CompileOptions`

The module to run, the executable to write, and whether Bun compiles it to machine code (`aot`) or, by default, embeds its bytecode. The first is Bun's experimental ahead-of-time compiler: it starts faster and is smaller, and the default is the stable one.

### `packages/tools/src/compile/compile.ts::CompiledExecutable`

Where the executable is, and what is wrong with it although it built: it holds no grammar, or Bun had something to say about the codemod, such as a file it reads or an export it names that the executable does not have. Such an executable fails only when it gets there, so the command prints each warning.

### `packages/tools/src/compile/compile.ts::BundlerPlugin`

The part of Bun's plugin interface this uses. It is written here because the workspace type-checks against Node's types, and Bun's declare conflicting globals.

### `packages/tools/src/compile/compile.ts::BundlerPlugin::setup`

Where a plugin registers which modules it loads and which names it resolves.

### `packages/tools/src/compile/compile.ts::BundlerMessage`

The part of Bun's build message this uses: its text, and the place in the source when it has one.

### `packages/tools/src/compile/compile.ts::Bundler`

The part of the `Bun` global this uses, and the seam a test replaces.

### `packages/tools/src/compile/compile.ts::Bundler::build`

`Bun.build` with the options this sets. Its first output is the executable, and `logs` holds the warnings of a build that succeeded.

### `packages/tools/src/compile/compile.ts::nativeFiles`

The files a grammar package's addon needs for a platform, the addon first and then the libraries it links (`native-pack.ts::linkedCopies`), from wherever the package's own loader would find them (`@semmetree/common/engine::nativeBinaryHome`): a workspace build's `native/`, or the per-platform package an install adds. Throws naming the file and both places when neither holds it, so a compile fails and not the executable it would have written.

### `packages/tools/src/compile/compile.ts::nativeModule`

The text of the module that stands in for `node:module` in one grammar's backend. It embeds the native files and exports a `createRequire` whose result ignores the path it is given and loads them (`unpacked-addon.ts::loadEmbedded`). The digest of their contents names the directory they unpack to, so two builds never share one and one build reuses its own.

### `packages/tools/src/compile/compile.ts::embeddedBackend`

A grammar backend's text with its `node:module` import pointed at `nativeModule`, by the name `nativesOf` gives its package's files, or `undefined` for a module of the same name anywhere but in a grammar's package, which the bundler then loads as it is. It rewrites the import because a plugin is never asked to resolve a built-in module. A backend that does not import `node:module` exactly once is refused: the emitter changed, and the executable would look for its addon on disk.

### `packages/tools/src/compile/compile.ts::embedNative`

The bundler plugin that joins these: it rewrites every grammar backend, in `src` or `dist`, and supplies the module it then imports. That module is named for the package and the digest of its files, because Bun writes a module's name into the executable: the package's directory there would tell whoever receives the file where it was built. Two copies of a package that hold the same files share one module. The modules go into the map it is given, so `run` can tell when a build reached no grammar.

### `packages/tools/src/compile/compile.ts::hostBundler`

The `Bun` global of the process, refused when there is none or it is below the floor (`assertBunFloor`): an older Bun ignores `aot`, reports success and writes an ordinary executable.

### `packages/tools/src/compile/compile.ts::run`

Compiles the entry and returns the absolute path of the executable, as Bun reports it (Bun adds `.exe` on Windows), with the warnings. One is its own: a build that embedded no grammar (`embedNative`) succeeds, but the executable can't parse or build. That happens when every grammar is imported by a computed name, and when the codemod carries semmetree already bundled, whose loader the plugin can't find. The others are Bun's. Those about files of semmetree's own packages are left out: Bun can't see that the plugin replaces the native loader, and nobody compiling a codemod can act on them. An executable that would replace its own entry is refused, since Bun would overwrite the source without asking. It reads no `.env` or `bunfig.toml` when it runs, because it runs in other people's directories. Bun reports a failed build as one error holding many, so the message lists each. On Node it throws; the command starts `bun` instead of calling it.

### `packages/tools/src/compile/unpacked-addon.ts::EmbeddedFile`

One native file inside the executable: the name it must have on disk, its size, and the path that reads its bytes.

### `packages/tools/src/compile/unpacked-addon.ts::EmbeddedAddon`

A grammar's native files, the one to open, the digest naming where they go, and the prefix of a message semmetree writes itself. The prefix is passed in because this module is bundled into the executable and imports nothing from the workspace: importing `@semmetree/common` here could embed a second copy of it beside the codemod's.

### `packages/tools/src/compile/unpacked-addon.ts::unpackDir`

Where an addon is unpacked: `semmetree-<user id>-<digest>` in the temporary directory, which `TMPDIR` moves when the default one forbids loading libraries. The user id keeps two users of one machine from meeting in the same directory.

### `packages/tools/src/compile/unpacked-addon.ts::claimDir`

Creates the directory for its owner alone, or accepts one that is already so. A missing temporary directory is created first with the usual mode, since others may share it. The path is predictable and the temporary directory is shared, so anything else there is refused: a link, a directory another user owns, or one others can write to, any of which would let someone else choose the library that is loaded.

### `packages/tools/src/compile/unpacked-addon.ts::unpack`

Writes each file that is missing or has the wrong size. A file is written under a name of its own and then renamed, so a process or worker starting at the same moment sees either no file or a whole one. A write or rename that fails removes its own file, so a full disk is not left fuller, and is no error when another process has put the whole file there meanwhile: Windows refuses to replace a library that process has loaded. A process killed while writing leaves its file behind. The size is enough to recognise a file because the directory is private and named by the contents.

### `packages/tools/src/compile/unpacked-addon.ts::loadEmbedded`

Unpacks an addon and opens it. A failure is reported as semmetree's own message, with the directory and the reason, because the loader failure report (`nativeLoadFailure`) looks for binaries on disk and would otherwise say only that there are none.
